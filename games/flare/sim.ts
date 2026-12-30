import { Match, type MatchMeta } from "../../core/shared/match.ts";
import { botOrder } from "./bots.ts";
import { addOrder, merge, type Draft, type Hop, type Layers } from "./drafts.ts";
import { battles, parts, snap, type Film } from "./film.ts";
import { planAhead } from "./foresight.ts";
import { defaultContent } from "./library.ts";
import { AROUND, SIZE, buildGalaxy, isOpen, wedgeOf } from "./map.ts";
import { placeOf, relocate, resolve, type Claim, type Edge } from "./resolve.ts";
import { spread, stormAt } from "./storms.ts";
import { BUILD, WRECK, budget, friends, isStorm, powerCache, reach, shielded, type Extra, type Order, type World } from "./rules.ts";
import { burnReach, burst, burstOf, chooseCard, dealCards, fireOf, isLate, kindle, firstSun, DOUBT, reborn, settle, tuned } from "./suns.ts";
import { BOLD, MINDS, type Mind } from "./minds.ts";
import { Breakthrough, FlareState, Player, type Fx, type Note, type Plan } from "./schema.ts";
import type { CardId, Content } from "./spec.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { Slot } from "../../core/shared/schema.ts";

const LAYERS = ["owners", "ships", "builds", "wrecks"] as const, PLANNED = [...LAYERS, "done"] as const;
/** At least this many seconds between rounds, to see what happened. */
const PAUSE = 1.6;
/** What one empire is planning, with everything needed to undo and to show it. */
export interface Planning extends Draft { locked: boolean; log: Hop[]; history: (Layers & { energy: number; minerals?: number; card?: Draft["card"]; from: Map<number, number>; log: number })[]; wait: number; moves: number; /** What a bot that plans ahead has decided. */ decided?: Order[] }
/** Seconds that the computer waits before it plays for somebody who left. A reload is quicker than that. */
const AWAY_GRACE = 10;

/** The authoritative galaxy. It has no networking or graphics, so tests can run it directly. */
export class FlareSim extends Match<Player, Content, MatchMeta> {
  readonly state = new FlareState();
  content: Content;
  readonly rng: () => number;
  protected emit: (f: Fx) => void;
  protected tell: (id: string, type: string, data: unknown) => void;
  /** Called `note` everywhere else, but the campaign has its own with that name. */
  private remark?: (f: Note) => void;
  /** The galaxy as plain lists, because those are much faster to read than the synced ones. */
  land: number[] = Array(SIZE).fill(0);
  lanes: number[] = Array(SIZE).fill(0);
  /** Who owned what when planning began. The same list until the next round, so bots can remember what they saw. */
  protected began: number[] = [];
  /** The galaxy has to be made again before the next tick. */
  protected stale = true;
  /** By seat. */
  protected drafts = new Map<number, Planning>();
  /** Empires of people who left or sit out, by seat. */
  protected kept = new Map<string, number>();
  protected away = new Map<string, number>();
  /** Wrecks from last round, which now become storms. */
  protected old = new Set<number>();
  /** Storms that are too new to spread. */
  protected young = new Set<number>();
  protected clock = 0;
  private age = 0;
  /** Seconds that the film of the last round takes. */
  protected film = 0;
  /** The settings with what the mode changes, see suns.ts. */
  protected tuned!: Content;
  /** The cards to choose from, by seat. They stay until you play one or get new ones. */
  protected hands = new Map<number, CardId[]>();
  private fire: Map<number, number> | undefined;
  /** How many ties of Dreadnoughts every owner lost in a row. */
  private unlucky = new Map<number, number>();

  constructor(opts: { content?: Content; emit?: (f: Fx) => void; tell?: (id: string, type: string, data: unknown) => void; note?: (f: Note) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.tell = opts.tell ?? (() => {});
    this.remark = opts.note;
    this.rng = opts.rng ?? Math.random;
    for (const k of ["land", "lanes", "suns", "calm", ...LAYERS] as const) for (let i = 0; i < SIZE; i++) this.state[k].push(0);
    this.contentChanged();
    this.toLobby();
  }

  /** What everybody can see. Changes to this copy do not change the game. */
  get world(): World {
    const s = this.state;
    return this.worldOf({ owners: [...s.owners], ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks], done: Array(SIZE).fill(0) }, [...s.owners]);
  }
  override contentChanged(): void { super.contentChanged(); this.tuned = tuned(this.content, this.state.mode); }
  worldOf(d: Layers & { card?: Draft["card"] }, start = this.began): World {
    return {
      board: { land: this.land, lanes: this.lanes, owner: d.owners, ship: d.ships, done: d.done, build: d.builds, wreck: d.wrecks },
      content: this.tuned, lit: this.state.lit, start,
      extra: this.extra(d), suns: this.mode.suns ? this.state.suns : undefined, fire: this.fire, calm: this.state.calm,
      breakthroughs: this.state.breakthroughs.length ? [...this.state.breakthroughs] : undefined,
      ...(d.card?.id === "overcharge" ? { strong: d.card.by } : d.card?.id === "bulwark" ? { hard: new Set([d.card.by]) } : {}),
      cls: (o) => this.empire(o)?.cls ?? "", team: (o) => this.teamOf(o),
    };
  }
  // What the mode Campaign changes, see campaign-sim.ts. In all other modes these do nothing.
  protected teamOf(owner: number): number { return this.teams ? this.empire(owner)?.team ?? 0 : 0; }
  protected extra(_d: Layers & { minerals?: number }): Extra | undefined { return undefined; }
  protected mineralsOf(_seat: number): number | undefined { return undefined; }
  protected spent(_seat: number, _d: Draft): void {}
  protected edge(): Edge | undefined { return undefined; }
  protected get flareEvery(): number { return Math.round(this.mode.flareEvery); }
  /** All battles of this round are over. */
  protected next(): void { this.beginPlanning(); }
  /** The player behind an owner number on the board. */
  empire(owner: number): Player | undefined { return owner ? this.state.players.get(this.state.seats[owner - 1]) : undefined; }
  /** Is this seat planning now? */
  private plans(seat: number): boolean { return !!this.empire(seat + 1)?.alive && (this.mode.together || seat === this.state.turn); }
  draftOf(id: string): Planning | undefined { return this.drafts.get(this.state.seats.indexOf(id)); }
  active(p: Player): boolean { return p.alive; }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }

  // ---------------------------------------------------------------- players

  protected newPlayer(): Player {
    const p = new Player();
    p.a = new Slot();
    p.b = new Slot();
    return p;
  }
  protected newMeta(cls: string): MatchMeta { return { respawnIn: 0, nextClass: cls }; }

  /** Only counts before the system is made. Later arrivals watch until the next match. */
  spawn(id: string): void {
    const p = this.state.players.get(id);
    if (!p) return;
    p.alive = this.stale || this.state.phase === "lobby";
    if (p.alive) this.stale = true;
  }
  loadLevel(): void {
    this.stale = true;
    for (const id of this.away.keys()) super.removePlayer(id);
    this.away.clear();
    this.kept.clear();
  }

  override setClass(id: string, cls: string): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!m || !p || !Object.hasOwn(this.content.classes, cls)) return;
    m.nextClass = cls;
    // Your faction is fixed while your empire exists.
    if (this.state.phase === "lobby" || !this.state.seats.includes(id)) this.equip(p, cls);
  }

  override setBots(count: number): void {
    // Bots cannot come or go halfway: the empires are already on the board.
    if (this.state.phase !== "lobby") this.state.botCount = count;
    else super.setBots(count);
  }
  override toLobby(): void {
    super.toLobby();
    super.setBots(this.state.botCount);
  }

  /** The empire of somebody, also when they are away. */
  seatOf(id: string): number | undefined {
    const seat = this.state.seats.indexOf(id);
    return seat >= 0 ? seat : this.kept.get(id);
  }
  /** Lets somebody who reconnected take over their empire again, with enter(). */
  keepSeat(id: string, seat: number): void { if (this.away.has(this.state.seats[seat])) this.kept.set(id, seat); }

  override enter(id: string): void {
    const seat = this.kept.get(id), p = this.state.players.get(id);
    this.kept.delete(id);
    const stand = seat === undefined ? undefined : this.state.seats[seat], old = stand ? this.state.players.get(stand) : undefined;
    if (!p || !stand || !old || !this.away.has(stand)) return super.enter(id);
    const color = p.color;
    Object.assign(p, { inGame: true, alive: old.alive, cls: old.cls, color: old.color, team: old.team, energy: old.energy, kos: old.kos, wins: old.wins });
    for (const q of this.state.players.values()) if (q !== p && q !== old && q.color === p.color) q.color = color;
    this.state.seats[seat!] = id;
    p.locked = old.locked;
    this.away.delete(stand);
    super.removePlayer(stand);
    this.sync(id);
  }

  /** The computer continues the empire of somebody who goes away. */
  private standIn(id: string): number | undefined {
    const p = this.state.players.get(id), seat = this.state.seats.indexOf(id);
    if (!p || seat < 0 || !p.alive || this.stale || this.state.phase === "lobby") return undefined;
    const stand = `away${this.nextId++}`, q = this.newPlayer();
    Object.assign(q, { name: p.name, cls: p.cls, color: p.color, skin: p.skin, team: p.team, energy: p.energy, kos: p.kos, wins: p.wins, bot: true, inGame: true, alive: true, locked: p.locked });
    this.meta.set(stand, this.newMeta(p.cls));
    this.state.players.set(stand, q);
    this.state.seats[seat] = stand;
    this.away.set(stand, AWAY_GRACE);
    return seat;
  }
  override removePlayer(id: string): void {
    this.standIn(id);
    this.kept.delete(id);
    super.removePlayer(id);
    if (this.state.phase === "lobby") this.stale = true;
  }
  override leaveMatch(id: string): void {
    if (this.state.phase === "lobby") return;
    const seat = this.standIn(id);
    if (seat !== undefined) this.kept.set(id, seat);
    super.leaveMatch(id);
  }

  // ---------------------------------------------------------------- the board

  /** Makes a new galaxy with a Capital for everybody who plays. */
  protected layout(): void {
    const s = this.state, ids = [...s.players].filter(([, p]) => p.inGame && p.alive).map(([id]) => id);
    this.stale = false;
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    this.tuned = tuned(this.content, s.mode);
    const level = this.tuned.levels[s.level] ?? Object.values(this.tuned.levels)[0];
    const { land, lanes, starts } = buildGalaxy(level, ids.length, rngFrom(Math.floor(this.rng() * 1e9)));
    this.land = land;
    this.lanes = lanes;
    land.forEach((v, i) => { s.land[i] = v; s.lanes[i] = lanes[i]; });
    for (const k of [...LAYERS, "suns", "calm"] as const) for (let i = 0; i < SIZE; i++) s[k][i] = 0;
    this.fire = undefined;
    this.film = 0; this.verdict = undefined;
    this.hands.clear();
    this.unlucky.clear();
    if (s.breakthroughs.length) s.breakthroughs.clear();
    s.seats.splice(0, s.seats.length);
    s.seats.push(...ids);
    ids.forEach((id, n) => {
      const home = starts[n], p = s.players.get(id)!;
      for (const j of [home, ...AROUND[home]]) if (j >= 0 && isOpen(land[j])) s.owners[j] = n + 1;
      s.builds[home] = BUILD.CORE;
      for (const j of AROUND[home].filter((j) => j >= 0 && isOpen(land[j])).slice(0, this.mode.suns ? Math.round(this.content.nova.main.fleets) : 1)) s.ships[j] = 1;
      // One by one, whoever moves later gets a little more to start with.
      p.energy = Math.round(this.tuned.world.main.startEnergy) + (this.mode.together ? 0 : Math.min(10, n * 2));
    });
    this.old.clear();
    this.young.clear();
    // Homes start without storms, and so do the systems around them.
    const calm = new Set(starts.flatMap((h) => [h, ...AROUND[h]]).flatMap((i) => (i < 0 ? [] : [i, ...AROUND[i]])));
    for (let i = 0; i < SIZE; i++) if (isOpen(land[i]) && !calm.has(i) && this.rng() < level.storms * this.tuned.world.main.stormShare) s.wrecks[i] = stormAt(land, i);
    s.round = 1;
    s.turn = s.lit = 0;
    this.aimFlare();
    this.tally();
    this.heat();
    this.beginPlanning();
  }

  /** With burning suns: which ones start to swell this round, and who gets cards. */
  protected heat(): void {
    if (!this.mode.suns) return;
    const s = this.state, n = this.content.nova.main, last = Math.round(this.mode.finalRound), alive = [...s.seats.keys()].filter((i) => this.empire(i + 1)?.alive), turn = s.round - Math.round(n.firstSun);
    if (turn >= 0 && turn % Math.round(n.sunEvery) === 0 && (!last || s.round + n.fuse - 1 <= last)) {
      const end = s.round + Math.round(n.fuse) - 1, more = Math.ceil(alive.length / n.perSun) + (isLate(end, last) ? Math.round(n.lastSuns) : 0);
      for (let k = 0; k < more; k++) { const reach = burnReach(this.content, end, last), at = turn ? kindle(this.world, s.suns, reach, n.greed, this.rng) : firstSun(this.world, s.suns, reach, this.rng); if (at >= 0) s.suns[at] = Math.round(n.fuse); }
    }
    // The final round is a gamble: more suns flicker than will burst, and nobody knows which.
    if (last && s.round === last) for (let k = 0; k < Math.round(n.doubts * Math.max(1, Math.sqrt(alive.length / 4))); k++) { const at = kindle(this.world, s.suns, 0, n.doubtGreed, this.rng); if (at >= 0) s.suns[at] = DOUBT; }
    this.fire = fireOf(s.suns, (left) => burnReach(this.content, s.round + left - 1, last));
    const deal = s.round - Math.round(n.firstCard);
    if (deal < 0 || deal % Math.round(n.cardEvery)) return;
    const size = (i: number) => s.owners.filter((o) => o === i + 1).length, order = alive.map((i) => [i, size(i)] as const).sort((x, y) => y[1] - x[1]);
    order.forEach(([i, v]) => {
      const behind = alive.length > 1 ? order.filter(([, w]) => w > v).length / (alive.length - 1) : 0.5, hot = [...this.fire!.keys()].some((j) => s.owners[j] === i + 1);
      this.hands.set(i, dealCards(Math.round(n.cards), behind, n.mercy, hot, this.rng, !last || s.round + n.fuse <= last));
    });
  }

  protected aimFlare(): void {
    const s = this.state, every = this.flareEvery;
    s.flareIn = every;
    if (every) s.flareDir = (s.flareDir + 1 + Math.floor(this.rng() * 5)) % 6;
  }

  /** Counts systems. A side that is alone has all of it. */
  protected tally(): void {
    const s = this.state, count = Array<number>(s.seats.length + 1).fill(0);
    let open = 0;
    for (let i = 0; i < SIZE; i++) if (isOpen(this.land[i])) { open++; count[s.owners[i]]++; }
    const left = [...s.seats].map((_, n) => n + 1).filter((o) => this.empire(o)?.alive), w = this.world;
    const alone = this.contestants > 1 && left.length > 0 && left.every((o) => friends(w, o, left[0]));
    // When the last ones fall together nobody is left, and that is a draw.
    const none = this.contestants > 1 && !left.length;
    s.seats.forEach((_, n) => { const p = this.empire(n + 1); if (p) p.kos = none ? 100 : !p.alive ? 0 : alone ? 100 : this.mode.suns ? count[n + 1] : Math.floor((count[n + 1] / Math.max(1, open)) * 100); });
  }

  /** Pays income and upkeep, and gives everybody who may plan a fresh copy of the galaxy. */
  protected beginPlanning(pay = true): void {
    const s = this.state, w = this.world, power = powerCache(w), seats = [...s.seats.keys()].filter((n) => this.plans(n));
    if (pay && s.round > 1) for (const n of seats) {
      const p = this.empire(n + 1)!, mine = power(n + 1);
      p.energy += budget(w, n + 1, mine).net;
      const broke = p.energy < 0;
      if (broke) p.energy = 0;
      // Fleets that are cut off from the Capital wither. Without pay, all of them are lost.
      for (let i = 0; i < SIZE; i++) if (s.owners[i] === n + 1 && s.ships[i] && (broke || (this.tuned.world.main.wither && !mine.has(i)))) this.weaken(i, broke ? s.ships[i] : 1);
      if (broke) this.emit({ k: "broke", id: s.seats[n] });
    }
    for (let i = 0; i < SIZE; i++) if (s.wrecks[i] === WRECK.WRECK) this.old.add(i);
    s.serial++;
    this.drafts.clear();
    this.clock = this.mode.turnTime > 0 ? (this.mode.suns && s.round === 1 ? Math.max(this.mode.turnTime, this.content.nova.main.firstTurn) : this.mode.turnTime) + this.film : 0;
    s.clock = Math.ceil(this.clock);
    this.age = 0;
    this.began = [...s.owners];
    const base = this.world.board as unknown as { owner: number[]; ship: number[]; build: number[]; wreck: number[] };
    s.seats.forEach((id, n) => {
      const p = s.players.get(id);
      if (p) p.locked = false;
      if (!seats.includes(n)) return;
      this.drafts.set(n, { owners: [...base.owner], ships: [...base.ship], builds: [...base.build], wrecks: [...base.wreck], done: Array(SIZE).fill(0), energy: p!.energy, locked: false, minerals: this.mineralsOf(n), from: new Map(), log: [], history: [], wait: this.mode.together ? 0.4 : 0.9, moves: 0 });
      this.sync(id);
    });
    for (const n of seats) this.tell(s.seats[n], "fx", [{ k: "turn", id: s.seats[n] }] satisfies Fx[]);
  }
  /** Sends somebody their own plan. */
  protected sync(id: string): void {
    const d = this.draftOf(id), p = this.state.players.get(id);
    if (!d || !p || p.bot) return;
    const { owners, ships, done, builds, wrecks, energy, locked, minerals, log, card } = d;
    this.tell(id, "plan", { serial: this.state.serial, owners, ships, done, builds, wrecks, energy, minerals, locked, moves: log, hand: this.hands.get(this.state.seats.indexOf(id)) ?? [], card: card ?? null, canUndo: this.mode.undo && !locked && d.history.length > 0 } satisfies Plan);
  }

  private weaken(i: number, by = 1): void {
    const s = this.state;
    if ((s.ships[i] -= by) > 0) return;
    if (!s.builds[i]) s.wrecks[i] = 1;
    this.emit({ k: "wreck", at: i });
  }

  /** Storms spread, and then the wrecks of last round become storms. */
  private storms(): void {
    const s = this.state, r = this.tuned.world.main;
    if (this.mode.suns) return;
    const flat = { land: this.land, ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks] };
    const room = Math.floor(this.land.filter(isOpen).length * r.stormLimit) - flat.wrecks.filter(isStorm).length;
    if (room > 0) {
      const growth = [...spread(flat, this.young, r.stormGrow, r.stormRim, this.rng)];
      // Sample without replacement when the last few spaces are contested.
      while (growth.length > room) {
        const i = Math.floor(this.rng() * growth.length);
        growth[i] = growth[growth.length - 1]; growth.pop();
      }
      for (const [i, kind] of growth) s.wrecks[i] = kind;
    }
    this.young.clear();
    for (const i of this.old) if (s.wrecks[i] === WRECK.WRECK) { s.wrecks[i] = stormAt(this.land, i); this.young.add(i); }
    this.old.clear();
  }

  private endOfRound(): void {
    const s = this.state;
    this.storms();
    s.round++;
    s.lit = 0;
    if (!s.flareIn || --s.flareIn > 0) return;
    const w = this.world, power = powerCache(w), safe = new Set<number>();
    for (let i = 0; i < SIZE; i++) if (s.ships[i] && shielded(w, i, power(s.owners[i]))) safe.add(i);
    this.emit({ k: "flare", dir: s.flareDir });
    for (let i = 0; i < SIZE; i++) if (s.ships[i] && wedgeOf(i) === s.flareDir && !safe.has(i)) this.weaken(i);
    s.lit = s.flareDir + 1;
    this.aimFlare();
  }

  /** Dreadnoughts that tied can win the next tie there. Whoever lost before has a better chance, so nobody keeps losing. */
  private markTies(w: World, ties: Claim[][]): void {
    const s = this.state, r = this.tuned.world.main;
    if (s.breakthroughs.length) s.breakthroughs.clear();
    if (!this.mode.together || this.mode.chapters) return;
    const weight = (c: Claim) => [1, r.tieOnce, r.tieTwice][Math.min(2, this.unlucky.get(c.by) ?? 0)];
    for (const tied of ties) tied.sort((a, b) => a.by - b.by);
    for (const tied of ties.sort((a, b) => a[0].to - b[0].to || a[0].from - b[0].from)) {
      const lane = tied[0].to !== tied[1].to;
      // A Capital can fall, settlers can claim a target or a sun can burst in the very same round.
      const rivals = tied.filter((c) => this.empire(c.by)?.alive && isOpen(this.land[c.to]) && !friends(w, c.by, s.owners[c.to]) && (!lane || s.owners[c.from] === c.by));
      if (rivals.length < 2) continue;
      const all = rivals.reduce((n, c) => n + weight(c), 0);
      for (const c of rivals) s.breakthroughs.push(Object.assign(new Breakthrough(), { from: lane ? c.from : -1, to: c.to, by: c.by, chance: (weight(c) / all) * (1 - r.tieDraw) }));
    }
  }

  /** Carries out all plans at the same moment, and starts the next round. */
  finish(): void {
    const s = this.state, now: Layers = { owners: [...s.owners], ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks], done: Array(SIZE).fill(0) }, w = this.worldOf(now), claims: Claim[] = [];
    for (const [n, d] of this.drafts) {
      const me = n + 1, p = this.empire(me);
      if (!p?.alive) continue;
      p.energy = d.energy;
      this.spent(n, d);
      for (const m of d.log) if (!m.fresh) this.emit({ k: "move", from: m.from, to: m.to, by: me });
      for (let i = 0; i < SIZE; i++) if (s.owners[i] === me && isStorm(s.wrecks[i]) && !d.wrecks[i]) this.emit({ k: "salvage", at: i });
      claims.push(...merge(this.began, now, d, me));
    }
    const cards = [...this.drafts.values()].flatMap((d) => (d.card ? [d.card] : [])), played = (id: CardId) => cards.filter((c) => c.id === id);
    w.hard = new Set(played("bulwark").map((c) => c.by));
    const flights = this.shows ? [...this.drafts].flatMap(([n, d]) => d.log.map((h) => ({ by: n + 1, ...h }))) : [], before = this.shows ? { snap: snap(s), world: this.worldOf({ ...now, owners: [...now.owners], ships: [...now.ships], builds: [...now.builds] }) } : null;
    if (before) before.world.hard = w.hard;
    // Every place gets its number first, so that the order of the claims does not matter.
    const luck = new Map<string, number>();
    for (const b of s.breakthroughs) { const at = placeOf(b, b.from >= 0); if (!luck.has(at)) luck.set(at, this.rng()); }
    const { gains, fallen, fx, fates, ties, broken } = resolve(w, claims, this.edge() ?? { strong: (o) => cards.some((c) => c.id === "overcharge" && c.by === o), rank: () => 0, attack: true }, (at) => luck.get(at) ?? 0);
    for (const { won, tied } of broken) for (const c of tied) this.unlucky.set(c.by, c === won ? 0 : (this.unlucky.get(c.by) ?? 0) + 1);
    for (const f of fx) this.emit(f);
    if (this.remark) for (const f of fx) if (f.k === "take" && this.throughGate(claims.find((c) => c.by === f.by && c.to === f.at))) this.remark({ k: "gate", at: f.at, by: f.by });
    const loot = [...fallen].map(([o, by]) => [by, Math.floor(this.empire(o)!.energy * this.tuned.world.main.coreLoot)] as const);
    for (const [o, n] of [...gains, ...loot]) this.empire(o)!.energy += n;
    const falls: Film["falls"] = [];
    for (const [o, by] of fallen) {
      const victim = this.empire(o)!, at = claims.find((c) => c.by === by && s.owners[c.to] === o && s.builds[c.to] & BUILD.CORE)?.to ?? 0;
      victim.energy = this.mode.suns ? victim.energy - Math.floor(victim.energy * this.tuned.world.main.coreLoot) : 0;
      const to = relocate(w, o, this.rng), out = to < 0 && !this.mode.suns;
      if (out) { victim.alive = false; victim.falls++; }
      this.emit({ k: "fall", out, id: s.seats[o - 1], by: s.seats[by - 1], at });
      falls.push({ of: o, by, at, to });
    }
    // The battles show what they were about before a sun swallows the place.
    const fights = before ? battles(before.world, claims, fates, now.owners, (o) => played("overcharge").some((c) => c.by === o)) : [], settled: Film["settled"] = [], bursts: Film["bursts"] = [];
    if (this.mode.suns) this.nova(w, now, cards, settled, bursts, falls);
    for (const k of LAYERS) now[k].forEach((v, i) => { if (s[k][i] !== v) s[k][i] = v; });
    if (before) {
      const film: Film = { round: s.round, before: before.snap, after: snap(s), fights, bursts, cards, settled, falls, flights: flights.map((f) => {
        const claim = claims.find((c) => c.by === f.by && c.to === f.to), fate = claim && fates.get(claim), last = !!claim;
        return { by: f.by, from: f.from, to: f.to, strength: f.n, claim: last, left: last ? fate?.left ?? 0 : f.n, won: !last || !!fate?.won, ...(f.jump ? { jump: true } : {}), ...(f.fresh ? { fresh: true } : {}) };
      }) };
      // As long as the longest film that anybody gets to see.
      this.film = Math.max(...s.seats.map((id, n) => (s.players.get(id)?.bot ? 0 : parts(film, this.content, n + 1).all)), parts(film, this.content).all);
      this.emit({ k: "film", ...film });
    }

    this.markTies(w, ties);
    if (this.mode.together) this.endOfRound();
    else for (let n = 0; n < s.seats.length; n++) {
      s.turn = (s.turn + 1) % s.seats.length;
      if (s.turn === 0) this.endOfRound();
      if (this.empire(s.turn + 1)?.alive) break;
    }
    this.tally();
    const last = Math.round(this.mode.finalRound);
    if (this.reign()) { /* The match is over. */ }
    else if (last && s.round > last && this.contestants > 1) this.collapse();
    else this.heat();
    this.next();
  }

  /** A bot that plans ahead plays bolder against a single enemy, in a long match. */
  mood(me: number, mind: Mind): Mind {
    const s = this.state, w = this.world, foes = [...s.seats.keys()].filter((n) => this.empire(n + 1)?.alive && !friends(w, me, n + 1));
    return foes.length === 1 && !this.mode.suns && !this.mode.chapters ? { ...mind, ...BOLD } : mind;
  }

  /** Did this fleet need a hypergate to get there? */
  private throughGate(c?: Claim): boolean {
    // The galaxy of the plan just before the fleet arrived there. New fleets are launched along a lane.
    const d = c && this.drafts.get(c.by - 1), h = d?.history.findLast((x) => x.owners[c!.to] !== c!.by);
    // A plan of a campaign that goes on after a restart has no history.
    if (!c || !d || !h) return false;
    const m = d.log[h.log], w = this.worldOf(h);
    return m?.to === c.to && m.from === c.from && !reach(w, c.from, powerCache(w), false).has(c.to);
  }

  /** Does this mode show each round as a film? A campaign has its own way. */
  protected get shows(): boolean { return true; }

  /** The rest of a round with burning suns: cards, bursts, and a new home for whoever needs one. */
  private nova(w: World, now: Layers, cards: NonNullable<Draft["card"]>[], settled: Film["settled"], bursts: Film["bursts"], falls: Film["falls"]): void {
    const s = this.state, n = this.content.nova.main, last = Math.round(this.mode.finalRound), suns = [...s.suns], size = (o: number) => now.owners.filter((x) => x === o).length;
    // Smaller empires first, so that settlers never depend on who sits where.
    for (const c of [...cards].sort((x, y) => size(x.by) - size(y.by) || x.by - y.by)) {
      if (c.id === "settlers") for (const at of settle(w, c.by, Math.round(n.settlers), this.rng)) settled.push([at, c.by]);
      if (c.id === "stoke" && !suns[c.at] && !s.calm[c.at] && !(now.builds[c.at] & BUILD.CORE)) suns[c.at] = Math.round(n.fuse) + 1;
      if (c.id === "cool") { suns[c.at] = 0; s.calm[c.at] = 1; }
      if (c.id === "pirates") {
        const rich = s.seats.map((_, i) => i + 1).filter((o) => !friends(w, o, c.by) && this.empire(o)?.alive).sort((x, y) => size(y) - size(x))[0], got = rich ? Math.min(Math.round(n.pirates), this.empire(rich)!.energy) : 0;
        if (rich) { this.empire(rich)!.energy -= got; this.empire(c.by)!.energy += got; c.at = -1 - rich; }
      }
    }
    for (const seat of this.drafts) if (seat[1].card) this.hands.delete(seat[0]);
    const doubts = suns.flatMap((v, i) => (v === DOUBT ? [i] : [])), yes = Math.round((doubts.length * n.doubtful) / Math.max(1, n.doubts));
    for (let k = 0; doubts.length; k++) { const i = doubts.splice(Math.floor(this.rng() * doubts.length), 1)[0]; suns[i] = k < yes ? 1 : 0; }
    const all = suns.flatMap((left, i) => (left === 1 ? [burstOf(w, i, burnReach(this.content, s.round, last))] : []));
    for (const x of all) { burst(w, x); bursts.push(x); }
    suns.forEach((left, i) => { const v = isOpen(this.land[i]) ? Math.max(0, left - 1) : 0; if (s.suns[i] !== v) s.suns[i] = v; });
    if (all.length) this.land.forEach((v, i) => { if (s.land[i] !== v) s.land[i] = v; if (s.lanes[i] !== this.lanes[i]) s.lanes[i] = this.lanes[i]; });
    this.fire = fireOf(s.suns, (left) => burnReach(this.content, s.round + left, last));
    // Nobody is ever out.
    s.seats.forEach((_, i) => {
      if (!this.empire(i + 1)?.alive || now.builds.some((b, j) => b & BUILD.CORE && now.owners[j] === i + 1)) return;
      const to = reborn(w, i + 1, this.rng), fall = falls.find((f) => f.of === i + 1), p = this.empire(i + 1)!;
      p.energy = Math.max(p.energy, Math.round(n.startEnergy));
      if (fall) fall.to = to;
    });
  }

  /** The end of the galaxy: only the largest side survives. When that is a tie, the one with the most energy. */
  /** Who won after the last round, or "draw". */
  private verdict: string | undefined;
  protected override forced(): string | undefined { return this.verdict; }
  /** Ends the match when an empire or a team holds enough of the galaxy. Everybody keeps their systems, so second place counts. */
  private reign(): boolean {
    const s = this.state, w = this.world, goal = this.mode.dominion / 100, open = this.land.filter(isOpen).length;
    if (!goal || this.mode.chapters || this.mode.suns || this.contestants < 2) return false;
    const held = (o: number) => s.owners.filter((x) => x && friends(w, x, o)).length;
    const best = [...s.seats.keys()].filter((n) => this.empire(n + 1)?.alive).sort((a, b) => held(b + 1) - held(a + 1))[0];
    if (best === undefined || held(best + 1) < goal * open) return false;
    this.verdict = s.seats[best];
    this.emit({ k: "reign", by: best + 1 });
    return true;
  }

  private collapse(): void {
    const s = this.state, w = this.world, alive = [...s.seats].map((_, n) => n + 1).filter((o) => this.empire(o)?.alive);
    const size = (o: number) => alive.filter((a) => friends(w, a, o)).reduce((n, a) => n + s.owners.filter((x) => x === a).length + this.empire(a)!.energy / 1e6, 0);
    const top = Math.max(...alive.map(size));
    const best = alive.filter((o) => size(o) === top), one = best.every((o) => friends(w, o, best[0]));
    // With burning suns nobody is knocked out: the others keep their systems, so second place counts.
    if (this.mode.suns) this.film += this.content.film.main.story;
    if (this.mode.suns) this.verdict = one ? s.seats[best[0] - 1] : "draw";
    else for (const o of alive) if (!one || !best.includes(o)) { this.empire(o)!.alive = false; this.empire(o)!.falls++; }
    this.emit({ k: "end" });
    this.tally();
  }

  /** Adds an order to somebody's plan. Returns false when it is not allowed. */
  order(id: string, o: Order): boolean {
    const s = this.state, p = s.players.get(id), d = this.draftOf(id), me = s.seats.indexOf(id) + 1;
    if (!o || typeof o !== "object" || !p?.alive || !d || this.stale || s.phase !== "playing") return false;
    if (o.k === "sync") { this.sync(id); return true; }
    if (o.k === "end" || o.k === "open") {
      d.locked = p.locked = o.k === "end";
      this.sync(id);
      return true;
    }
    if (d.locked) return false;
    if (o.k === "undo") {
      const last = this.mode.undo ? d.history.pop() : undefined;
      if (!last) return false;
      for (const k of PLANNED) d[k] = last[k];
      d.energy = last.energy; d.card = last.card; d.minerals = last.minerals; d.from = last.from; d.log.length = last.log;
      this.tell(id, "fx", [{ k: "undo" }] satisfies Fx[]);
      this.sync(id);
      return true;
    }
    const remember = () => d.history.push({ owners: [...d.owners], ships: [...d.ships], builds: [...d.builds], wrecks: [...d.wrecks], done: [...d.done], energy: d.energy, card: d.card, minerals: d.minerals, from: new Map(d.from), log: d.log.length });
    if (!addOrder(this.worldOf(d), d, me, o, remember, d.log, { cards: this.hands.get(me - 1) ?? [], suns: s.suns })) return false;
    this.tell(id, "fx", [o.k === "move" ? { k: "move", from: o.from, to: o.to, by: me } : { k: "place", at: (o as { at: number }).at, by: me }] satisfies Fx[]);
    this.sync(id);
    return true;
  }

  // ---------------------------------------------------------------- time

  apply(): void { /* Orders come in as messages. */ }

  tick(dt: number): void {
    const s = this.state;
    if (this.stale) this.layout();
    this.stepPhase(dt);
    // The results wait for the last film.
    if (s.phase === "results" && this.film) { if ([...s.players.values()].some((q) => !q.bot)) s.timer += this.film; this.film = 0; }
    if (this.stale || s.phase !== "playing" || !this.drafts.size) return;
    for (const [id, left] of this.away) if (left > 0) this.away.set(id, left - dt);
    const skill = this.content.bots[s.botLevel] ?? Object.values(this.content.bots)[0];
    let busy = false;
    for (const [n, d] of this.drafts) {
      const id = s.seats[n], p = s.players.get(id);
      if (!p?.bot || d.locked || (this.away.get(id) ?? 0) > 0) continue;
      d.wait -= dt;
      if (d.wait > 0) continue;
      d.wait = 0.03;
      const hand = this.hands.get(n);
      if (hand && !d.card && !d.moves) { d.moves++; const c = chooseCard(this.worldOf(d), n + 1, hand, s.suns, burnReach(this.content, s.round + 2, Math.round(this.mode.finalRound)), this.rng); if (c) this.order(id, { k: "card", ...c }); }
      if (skill.plans > 1 && !d.decided) {
        // Planning ahead takes a while, so only one bot does it per tick.
        if (busy) continue;
        busy = true;
        const start: Draft = { owners: this.began.slice(), ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks], done: Array(SIZE).fill(0), energy: 0, minerals: d.minerals, from: new Map() };
        if (d.card?.id === "volunteers") start.ships = d.ships.slice();
        d.decided = planAhead({ world: (x) => this.worldOf(x), start, energyOf: (o) => this.empire(o)?.energy ?? 0, danger: s.flareIn === 1 ? s.flareDir : -1, rng: this.rng }, d, n + 1, this.mood(n + 1, MINDS[skill.mind]), Math.round(skill.plans));
      }
      const o = ++d.moves > 70 ? null : d.decided ? d.decided.shift() ?? null : botOrder(this.worldOf(d), n + 1, d.energy, skill, this.rng, s.flareIn === 1 ? s.flareDir : -1);
      if (!o || !this.order(id, o)) this.order(id, { k: "end" });
    }
    this.age += dt;
    if (this.mode.turnTime > 0) {
      this.clock -= dt;
      const shown = Math.max(0, Math.ceil(this.clock));
      if (shown !== s.clock) s.clock = shown;
    }
    // Nobody can press Done before their own film is over, so only people who are out may still be watching.
    const people = [...s.players.values()].filter((q) => !q.bot), wait = !people.length ? 0 : people.some((q) => !q.alive) ? Math.max(PAUSE, this.film) : PAUSE;
    if ([...this.drafts.values()].every((d) => d.locked) ? this.age >= wait : this.mode.turnTime > 0 && this.clock <= 0) this.finish();
  }
}

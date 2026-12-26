import { Match, type MatchMeta } from "../../core/shared/match.ts";
import { botOrder } from "./bots.ts";
import { defaultContent } from "./library.ts";
import { AROUND, SIZE, buildGalaxy, isOpen, wedgeOf } from "./map.ts";
import { relocate, resolve, type Claim } from "./resolve.ts";
import { spread, stormAt } from "./storms.ts";
import { BIT, BUILD, BUILDABLES, WRECK, budget, costOf, friends, isShip, isStorm, powerCache, reach, shielded, sites, type Improvement, type Order, type World } from "./rules.ts";
import { FlareState, Player, type Fx, type Plan } from "./schema.ts";
import type { Content } from "./spec.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { Slot } from "../../core/shared/schema.ts";

const LAYERS = ["owners", "ships", "builds", "wrecks"] as const, PLANNED = [...LAYERS, "done"] as const;
/** At least this many seconds between rounds, to see what happened. */
const PAUSE = 1.6;
type Layers = Record<(typeof PLANNED)[number], number[]>;
/** What one empire is planning. Fleets that enter another system remember where they came from. */
interface Draft extends Layers { energy: number; locked: boolean; from: Map<number, number>; log: { from: number; to: number }[]; history: (Layers & { energy: number; from: Map<number, number>; log: number })[]; wait: number; moves: number }
/** Seconds that the computer waits before it plays for somebody who left. A reload is quicker than that. */
const AWAY_GRACE = 10;

/** The authoritative galaxy. It has no networking or graphics, so tests can run it directly. */
export class FlareSim extends Match<Player, Content, MatchMeta> {
  readonly state = new FlareState();
  content: Content;
  readonly rng: () => number;
  private emit: (f: Fx) => void;
  private tell: (id: string, type: string, data: unknown) => void;
  /** The galaxy as plain lists, because those are much faster to read than the synced ones. */
  land: number[] = Array(SIZE).fill(0);
  lanes: number[] = Array(SIZE).fill(0);
  /** The galaxy has to be made again before the next tick. */
  private stale = true;
  /** By seat. */
  private drafts = new Map<number, Draft>();
  /** Empires of people who left or sit out, by seat. */
  private kept = new Map<string, number>();
  private away = new Map<string, number>();
  /** Wrecks from last round, which now become storms. */
  private old = new Set<number>();
  /** Storms that are too new to spread. */
  private young = new Set<number>();
  private clock = 0;
  private age = 0;

  constructor(opts: { content?: Content; emit?: (f: Fx) => void; tell?: (id: string, type: string, data: unknown) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.tell = opts.tell ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    for (const k of ["land", "lanes", ...LAYERS] as const) for (let i = 0; i < SIZE; i++) this.state[k].push(0);
    this.contentChanged();
    this.toLobby();
  }

  /** What everybody can see. Changes to this copy do not change the game. */
  get world(): World {
    const s = this.state;
    return this.worldOf({ owners: [...s.owners], ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks], done: Array(SIZE).fill(0) });
  }
  worldOf(d: Layers): World {
    return {
      board: { land: this.land, lanes: this.lanes, owner: d.owners, ship: d.ships, done: d.done, build: d.builds, wreck: d.wrecks },
      content: this.content, lit: this.state.lit, start: [...this.state.owners],
      cls: (o) => this.empire(o)?.cls ?? "", team: (o) => (this.teams ? this.empire(o)?.team ?? 0 : 0),
    };
  }
  /** The player behind an owner number on the board. */
  empire(owner: number): Player | undefined { return owner ? this.state.players.get(this.state.seats[owner - 1]) : undefined; }
  /** Is this seat planning now? */
  private plans(seat: number): boolean { return !!this.empire(seat + 1)?.alive && (this.mode.together || seat === this.state.turn); }
  draftOf(id: string): Draft | undefined { return this.drafts.get(this.state.seats.indexOf(id)); }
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
  private layout(): void {
    const s = this.state, ids = [...s.players].filter(([, p]) => p.inGame && p.alive).map(([id]) => id);
    this.stale = false;
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const level = this.content.levels[s.level] ?? Object.values(this.content.levels)[0];
    const { land, lanes, starts } = buildGalaxy(level, ids.length, rngFrom(Math.floor(this.rng() * 1e9)));
    this.land = land;
    this.lanes = lanes;
    land.forEach((v, i) => { s.land[i] = v; s.lanes[i] = lanes[i]; });
    for (const k of LAYERS) for (let i = 0; i < SIZE; i++) s[k][i] = 0;
    s.seats.splice(0, s.seats.length);
    s.seats.push(...ids);
    ids.forEach((id, n) => {
      const home = starts[n], p = s.players.get(id)!;
      for (const j of [home, ...AROUND[home]]) if (j >= 0 && isOpen(land[j])) s.owners[j] = n + 1;
      s.builds[home] = BUILD.CORE;
      s.ships[AROUND[home].find((j) => j >= 0 && isOpen(land[j]))!] = 1;
      // One by one, whoever moves later gets a little more to start with.
      p.energy = Math.round(this.content.world.main.startEnergy) + (this.mode.together ? 0 : Math.min(10, n * 2));
    });
    this.old.clear();
    this.young.clear();
    // Homes start without storms, and so do the systems around them.
    const calm = new Set(starts.flatMap((h) => [h, ...AROUND[h]]).flatMap((i) => (i < 0 ? [] : [i, ...AROUND[i]])));
    for (let i = 0; i < SIZE; i++) if (isOpen(land[i]) && !calm.has(i) && this.rng() < level.storms) s.wrecks[i] = stormAt(land, i);
    s.round = 1;
    s.turn = s.lit = 0;
    this.aimFlare();
    this.tally();
    this.beginPlanning();
  }

  private aimFlare(): void {
    const s = this.state, every = Math.round(this.mode.flareEvery);
    s.flareIn = every;
    if (every) s.flareDir = (s.flareDir + 1 + Math.floor(this.rng() * 5)) % 6;
  }

  /** Counts systems. A side that is alone has all of it. */
  private tally(): void {
    const s = this.state, count = Array<number>(s.seats.length + 1).fill(0);
    let open = 0;
    for (let i = 0; i < SIZE; i++) if (isOpen(this.land[i])) { open++; count[s.owners[i]]++; }
    const left = [...s.seats].map((_, n) => n + 1).filter((o) => this.empire(o)?.alive), w = this.world;
    const alone = this.contestants > 1 && left.length > 0 && left.every((o) => friends(w, o, left[0]));
    // When the last ones fall together nobody is left, and that is a draw.
    const none = this.contestants > 1 && !left.length;
    s.seats.forEach((_, n) => { const p = this.empire(n + 1); if (p) p.kos = none ? 100 : !p.alive ? 0 : alone ? 100 : Math.floor((count[n + 1] / Math.max(1, open)) * 100); });
  }

  /** Pays income and upkeep, and gives everybody who may plan a fresh copy of the galaxy. */
  private beginPlanning(): void {
    const s = this.state, w = this.world, power = powerCache(w), seats = [...s.seats.keys()].filter((n) => this.plans(n));
    if (s.round > 1) for (const n of seats) {
      const p = this.empire(n + 1)!, mine = power(n + 1);
      p.energy += budget(w, n + 1, mine).net;
      const broke = p.energy < 0;
      if (broke) p.energy = 0;
      // Fleets that are cut off from the Capital wither. Without pay, all of them are lost.
      for (let i = 0; i < SIZE; i++) if (s.owners[i] === n + 1 && s.ships[i] && (broke || !mine.has(i))) this.weaken(i, broke ? s.ships[i] : 1);
      if (broke) this.emit({ k: "broke", id: s.seats[n] });
    }
    for (let i = 0; i < SIZE; i++) if (s.wrecks[i] === WRECK.WRECK) this.old.add(i);
    s.serial++;
    this.drafts.clear();
    this.clock = this.mode.turnTime;
    s.clock = Math.ceil(this.clock);
    this.age = 0;
    const base = this.world.board as unknown as { owner: number[]; ship: number[]; build: number[]; wreck: number[] };
    s.seats.forEach((id, n) => {
      const p = s.players.get(id);
      if (p) p.locked = false;
      if (!seats.includes(n)) return;
      this.drafts.set(n, { owners: [...base.owner], ships: [...base.ship], builds: [...base.build], wrecks: [...base.wreck], done: Array(SIZE).fill(0), energy: p!.energy, locked: false, from: new Map(), log: [], history: [], wait: this.mode.together ? 0.4 : 0.9, moves: 0 });
      this.sync(id);
    });
    for (const n of seats) this.tell(s.seats[n], "fx", [{ k: "turn", id: s.seats[n] }] satisfies Fx[]);
  }
  /** Sends somebody their own plan. */
  private sync(id: string): void {
    const d = this.draftOf(id), p = this.state.players.get(id);
    if (!d || !p || p.bot) return;
    const { owners, ships, done, builds, wrecks, energy, locked } = d;
    this.tell(id, "plan", { serial: this.state.serial, owners, ships, done, builds, wrecks, energy, locked, canUndo: this.mode.undo && !locked && d.history.length > 0 } satisfies Plan);
  }

  private weaken(i: number, by = 1): void {
    const s = this.state;
    if ((s.ships[i] -= by) > 0) return;
    if (!s.builds[i]) s.wrecks[i] = 1;
    this.emit({ k: "wreck", at: i });
  }

  /** Storms spread, and then the wrecks of last round become storms. */
  private storms(): void {
    const s = this.state, r = this.content.world.main;
    const flat = { land: this.land, ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks] };
    for (const [i, kind] of spread(flat, this.young, r.stormGrow, r.stormRim, this.rng)) s.wrecks[i] = kind;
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

  /** Carries out all plans at the same moment, and starts the next round. */
  finish(): void {
    const s = this.state, now: Layers = { owners: [...s.owners], ships: [...s.ships], builds: [...s.builds], wrecks: [...s.wrecks], done: Array(SIZE).fill(0) }, w = this.worldOf(now), claims: Claim[] = [];
    for (const [n, d] of this.drafts) {
      const me = n + 1, p = this.empire(me);
      if (!p?.alive) continue;
      p.energy = d.energy;
      for (const m of d.log) this.emit({ k: "move", ...m, by: me });
      for (let i = 0; i < SIZE; i++) {
        if (d.owners[i] !== me) continue;
        if (s.owners[i] !== me) { claims.push({ by: me, to: i, from: d.from.get(i)!, strength: d.ships[i] }); continue; }
        if (isStorm(s.wrecks[i]) && !d.wrecks[i]) this.emit({ k: "salvage", at: i });
        now.ships[i] = d.ships[i]; now.builds[i] = d.builds[i]; now.wrecks[i] = d.wrecks[i];
      }
    }
    const { gains, fallen, fx } = resolve(w, claims);
    for (const f of fx) this.emit(f);
    const loot = [...fallen].map(([o, by]) => [by, Math.floor(this.empire(o)!.energy * this.content.world.main.coreLoot)] as const);
    for (const [o, n] of [...gains, ...loot]) this.empire(o)!.energy += n;
    for (const [o, by] of fallen) {
      const victim = this.empire(o)!;
      victim.energy = 0;
      const out = relocate(w, o, this.rng) < 0;
      if (out) { victim.alive = false; victim.falls++; }
      this.emit({ k: "fall", out, id: s.seats[o - 1], by: s.seats[by - 1], at: claims.find((c) => c.by === by && s.owners[c.to] === o && s.builds[c.to] & BUILD.CORE)?.to ?? 0 });
    }
    for (const k of LAYERS) now[k].forEach((v, i) => { if (s[k][i] !== v) s[k][i] = v; });

    if (this.mode.together) this.endOfRound();
    else for (let n = 0; n < s.seats.length; n++) {
      s.turn = (s.turn + 1) % s.seats.length;
      if (s.turn === 0) this.endOfRound();
      if (this.empire(s.turn + 1)?.alive) break;
    }
    this.tally();
    const last = Math.round(this.mode.finalRound);
    if (last && s.round > last && this.contestants > 1) this.collapse();
    this.beginPlanning();
  }

  /** The end of the galaxy: only the largest side survives. When that is a tie, the one with the most energy. */
  private collapse(): void {
    const s = this.state, w = this.world, alive = [...s.seats].map((_, n) => n + 1).filter((o) => this.empire(o)?.alive);
    const size = (o: number) => alive.filter((a) => friends(w, a, o)).reduce((n, a) => n + s.owners.filter((x) => x === a).length + this.empire(a)!.energy / 1e6, 0);
    const top = Math.max(...alive.map(size));
    const best = alive.filter((o) => size(o) === top), one = best.every((o) => friends(w, o, best[0]));
    for (const o of alive) if (!one || !best.includes(o)) { this.empire(o)!.alive = false; this.empire(o)!.falls++; }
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
      d.energy = last.energy; d.from = last.from; d.log.length = last.log;
      this.tell(id, "fx", [{ k: "undo" }] satisfies Fx[]);
      this.sync(id);
      return true;
    }
    const w = this.worldOf(d), power = powerCache(w), ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < SIZE;
    const remember = () => d.history.push({ owners: [...d.owners], ships: [...d.ships], builds: [...d.builds], wrecks: [...d.wrecks], done: [...d.done], energy: d.energy, from: new Map(d.from), log: d.log.length });
    /** A fleet from `from` arrives. */
    const arrive = (from: number, to: number, strength: number, tired: boolean) => {
      if (d.owners[to] !== me) { d.owners[to] = me; d.ships[to] = d.wrecks[to] = 0; d.builds[to] &= ~BUILD.CORE; d.from.set(to, from); tired = true; }
      // Joining a fleet that has not moved yet leaves that fleet its move.
      else if (d.ships[to]) tired = false;
      // Clearing a storm in your own space pays at once, and takes the rest of the round.
      if (isStorm(d.wrecks[to])) { d.energy += Math.round(this.content.world.main.stormReward); tired = true; }
      d.wrecks[to] = 0;
      d.ships[to] += strength;
      if (tired) d.done[to] = 1;
    };
    if (o.k === "move") {
      if (!ok(o.from) || !ok(o.to) || d.owners[o.from] !== me || !d.ships[o.from] || d.done[o.from] || !reach(w, o.from, power).has(o.to)) return false;
      remember();
      const strength = d.ships[o.from];
      d.ships[o.from] = 0;
      arrive(o.from, o.to, strength, true);
      d.log.push({ from: o.from, to: o.to });
      this.tell(id, "fx", [{ k: "move", from: o.from, to: o.to, by: me }] satisfies Fx[]);
    } else if (o.k === "build") {
      if (!BUILDABLES.includes(o.what) || !ok(o.at)) return false;
      const cost = costOf(w, me, o.what), from = sites(w, me, o.what, power).get(o.at);
      if (d.energy < cost || from === undefined) return false;
      remember();
      d.energy -= cost;
      if (isShip(o.what)) arrive(from, o.at, Number(o.what[4]), false);
      else {
        d.builds[o.at] |= BIT[o.what as Improvement];
        if (o.what === "fort") d.builds[o.at] &= ~BUILD.SHIELD;
      }
      this.tell(id, "fx", [{ k: "place", at: o.at, by: me }] satisfies Fx[]);
    } else return false;
    this.sync(id);
    return true;
  }

  // ---------------------------------------------------------------- time

  apply(): void { /* Orders come in as messages. */ }

  tick(dt: number): void {
    const s = this.state;
    if (this.stale) this.layout();
    this.stepPhase(dt);
    if (this.stale || s.phase !== "playing" || !this.drafts.size) return;
    for (const [id, left] of this.away) if (left > 0) this.away.set(id, left - dt);
    const skill = this.content.bots[s.botLevel] ?? Object.values(this.content.bots)[0];
    for (const [n, d] of this.drafts) {
      const id = s.seats[n], p = s.players.get(id);
      if (!p?.bot || d.locked || (this.away.get(id) ?? 0) > 0) continue;
      d.wait -= dt;
      if (d.wait > 0) continue;
      d.wait = 0.03;
      const o = ++d.moves > 70 ? null : botOrder(this.worldOf(d), n + 1, d.energy, skill, this.rng, s.flareIn === 1 ? s.flareDir : -1);
      if (!o || !this.order(id, o)) this.order(id, { k: "end" });
    }
    this.age += dt;
    if (this.mode.turnTime > 0) {
      this.clock -= dt;
      const shown = Math.max(0, Math.ceil(this.clock));
      if (shown !== s.clock) s.clock = shown;
    }
    const watched = [...s.players.values()].some((q) => !q.bot);
    if ([...this.drafts.values()].every((d) => d.locked) ? this.age >= (watched ? PAUSE : 0) : this.mode.turnTime > 0 && this.clock <= 0) this.finish();
  }
}

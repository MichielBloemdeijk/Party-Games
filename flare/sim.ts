import { Match, type MatchMeta } from "../shared/match.ts";
import { rngFrom } from "../shared/level.ts";
import { Slot } from "../shared/schema.ts";
import { botOrder } from "./bots.ts";
import { defaultContent } from "./library.ts";
import { AROUND, SIZE, buildSystem, isOpen, wedgeOf } from "./map.ts";
import { BUILD, BUILDABLES, budget, costOf, faction, friends, powerCache, reach, shielded, sites, type Board, type Order, type World } from "./rules.ts";
import { FlareState, Player, type Fx } from "./schema.ts";
import type { Content } from "./spec.ts";

const LAYERS = ["owners", "ships", "done", "builds", "wrecks"] as const;
/** Seconds that the computer waits before it plays for somebody who left. A reload is quicker than that. */
const AWAY_GRACE = 10;

/** The authoritative star system. It has no networking or graphics, so tests can run it directly. */
export class FlareSim extends Match<Player, Content, MatchMeta> {
  readonly state = new FlareState();
  content: Content;
  readonly rng: () => number;
  private emit: (f: Fx) => void;
  /** The system has to be made again before the next tick. */
  private stale = true;
  private history: { cells: number[][]; energy: number }[] = [];
  /** Empires of people who left or sit out, by seat. */
  private kept = new Map<string, number>();
  private away = new Map<string, number>();
  private wait = 0;
  private clock = 0;
  private moves = 0;

  constructor(opts: { content?: Content; emit?: (f: Fx) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    for (const k of ["land", ...LAYERS] as const) for (let i = 0; i < SIZE; i++) this.state[k].push(0);
    this.contentChanged();
    this.toLobby();
  }

  get world(): World {
    const s = this.state;
    return {
      board: { land: s.land, owner: s.owners, ship: s.ships, done: s.done, build: s.builds, wreck: s.wrecks } as unknown as Board,
      content: this.content, lit: s.lit,
      cls: (o) => this.empire(o)?.cls ?? "", team: (o) => (this.teams ? this.empire(o)?.team ?? 0 : 0),
    };
  }
  /** The player behind an owner number on the board. */
  empire(owner: number): Player | undefined { return owner ? this.state.players.get(this.state.seats[owner - 1]) : undefined; }
  get current(): string { return this.state.seats[this.state.turn] ?? ""; }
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
    this.away.delete(stand);
    super.removePlayer(stand);
  }

  /** The computer continues the empire of somebody who goes away. */
  private standIn(id: string): number | undefined {
    const p = this.state.players.get(id), seat = this.state.seats.indexOf(id);
    if (!p || seat < 0 || !p.alive || this.stale || this.state.phase === "lobby") return undefined;
    const stand = `away${this.nextId++}`, q = this.newPlayer();
    Object.assign(q, { name: p.name, cls: p.cls, color: p.color, skin: p.skin, team: p.team, energy: p.energy, kos: p.kos, wins: p.wins, bot: true, inGame: true, alive: true });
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

  /** Makes a new system with a Core for everybody who plays. */
  private layout(): void {
    const s = this.state, ids = [...s.players].filter(([, p]) => p.inGame && p.alive).map(([id]) => id);
    this.stale = false;
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const level = this.content.levels[s.level] ?? Object.values(this.content.levels)[0];
    const { land, starts } = buildSystem(level, ids.length, rngFrom(Math.floor(this.rng() * 1e9)));
    land.forEach((v, i) => { s.land[i] = v; });
    for (const k of LAYERS) for (let i = 0; i < SIZE; i++) s[k][i] = 0;
    s.seats.splice(0, s.seats.length);
    s.seats.push(...ids);
    ids.forEach((id, n) => {
      const home = starts[n], p = s.players.get(id)!;
      for (const j of [home, ...AROUND[home]]) if (j >= 0 && isOpen(land[j])) s.owners[j] = n + 1;
      s.builds[home] = BUILD.CORE;
      s.ships[AROUND[home].find((j) => j >= 0 && isOpen(land[j]))!] = 1;
      // Whoever moves later gets a little more to start with.
      p.energy = Math.round(this.content.world.main.startEnergy) + Math.min(10, n * 2);
    });
    s.round = 1;
    s.turn = s.lit = 0;
    this.aimFlare();
    this.tally();
    this.beginTurn(true);
  }

  private aimFlare(): void {
    const s = this.state, every = Math.round(this.mode.flareEvery);
    s.flareIn = every;
    if (every) s.flareDir = (s.flareDir + 1 + Math.floor(this.rng() * 5)) % 6;
  }

  /** Counts sectors. A side that is alone has all of it. */
  private tally(): void {
    const s = this.state, count = Array<number>(s.seats.length + 1).fill(0);
    let open = 0;
    for (let i = 0; i < SIZE; i++) if (isOpen(s.land[i])) { open++; count[s.owners[i]]++; }
    const left = [...s.seats].map((_, n) => n + 1).filter((o) => this.empire(o)?.alive), w = this.world;
    const alone = this.contestants > 1 && left.length > 0 && left.every((o) => friends(w, o, left[0]));
    s.seats.forEach((_, n) => { const p = this.empire(n + 1); if (p) p.kos = !p.alive ? 0 : alone ? 100 : Math.floor((count[n + 1] / Math.max(1, open)) * 100); });
  }

  private beginTurn(first = false): void {
    const s = this.state, p = s.players.get(this.current), me = s.turn + 1;
    this.history = [];
    s.canUndo = false;
    this.moves = 0;
    this.wait = 0.6;
    this.clock = this.mode.turnTime;
    s.clock = Math.ceil(this.clock);
    if (!p) return;
    if (!first) {
      const w = this.world, power = powerCache(w)(me);
      p.energy += budget(w, me, power).net;
      const broke = p.energy < 0;
      if (broke) p.energy = 0;
      for (let i = 0; i < SIZE; i++) {
        if (s.owners[i] !== me || !s.ships[i]) continue;
        s.done[i] = 0;
        // Ships without supplies fall apart: cut off from the Core, or not paid for.
        if (broke || !power.has(i)) this.weaken(i);
      }
    }
    this.emit({ k: "turn", id: this.current });
  }

  private weaken(i: number): void {
    const s = this.state;
    if (--s.ships[i] > 0) return;
    s.done[i] = 0;
    // Nothing can be built on a wreck, so it does not land on buildings.
    if (!s.builds[i]) s.wrecks[i] = 1;
    this.emit({ k: "wreck", at: i });
  }

  endTurn(): void {
    const s = this.state;
    if (!s.seats.length) return;
    for (let i = 0; i < SIZE; i++) if (s.done[i]) s.done[i] = 0;
    for (let n = 0; n < s.seats.length; n++) {
      s.turn = (s.turn + 1) % s.seats.length;
      if (s.turn === 0) this.endOfRound();
      if (s.players.get(this.current)?.alive) return this.beginTurn(s.round === 1);
    }
  }

  private endOfRound(): void {
    const s = this.state;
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

  /** Takes a sector for `me`. Losing your Core ends your empire. */
  private take(at: number, me: number): void {
    const s = this.state, old = s.owners[at], by = this.empire(me)!, victim = this.empire(old), core = s.builds[at] === BUILD.CORE;
    if (old) {
      by.energy += Math.round(faction(this.world, me).raidEnergy);
      this.emit({ k: "take", at, by: me, lost: s.ships[at] });
    }
    s.owners[at] = me;
    s.ships[at] = s.builds[at] = 0;
    if (core && victim) {
      by.energy += Math.floor(victim.energy * this.content.world.main.coreLoot);
      victim.energy = 0;
      victim.alive = false;
      victim.falls++;
      for (let i = 0; i < SIZE; i++) {
        if (s.owners[i] !== old) continue;
        s.owners[i] = 0;
        if (s.ships[i]) s.wrecks[i] = 1;
        s.ships[i] = s.done[i] = s.builds[i] = 0;
      }
      this.emit({ k: "fall", id: s.seats[old - 1], by: this.current, at });
    }
  }
  private arrive(at: number, strength: number, me: number): void {
    const s = this.state;
    const conquered = s.owners[at] !== me;
    if (conquered) this.take(at, me);
    if (s.wrecks[at]) {
      s.wrecks[at] = 0;
      this.empire(me)!.energy += Math.round(this.content.world.main.salvage);
      this.emit({ k: "salvage", at });
    }
    s.ships[at] += strength;
    if (conquered) s.done[at] = 1;
  }

  /** Carries out an order. Returns false when it is not allowed. */
  order(id: string, o: Order): boolean {
    const s = this.state, p = s.players.get(id);
    if (!o || typeof o !== "object" || !p?.alive || this.stale || s.phase !== "playing" || id !== this.current) return false;
    if (o.k === "end") { this.endTurn(); return true; }
    if (o.k === "undo") {
      const last = this.history.pop();
      if (!last) return false;
      LAYERS.forEach((k, n) => last.cells[n].forEach((v, i) => { if (s[k][i] !== v) s[k][i] = v; }));
      p.energy = last.energy;
      s.canUndo = this.history.length > 0;
      this.emit({ k: "undo" });
      this.tally();
      return true;
    }
    const w = this.world, me = s.turn + 1, power = powerCache(w), ok = (i: unknown): i is number => Number.isInteger(i) && (i as number) >= 0 && (i as number) < SIZE;
    if (o.k === "move") {
      if (!ok(o.from) || !ok(o.to) || s.owners[o.from] !== me || !s.ships[o.from] || s.done[o.from] || !reach(w, o.from, power).has(o.to)) return false;
      this.remember(p);
      const strength = s.ships[o.from], merged = s.ships[o.to] > 0 && s.owners[o.to] === me;
      s.ships[o.from] = 0;
      this.emit({ k: "move", from: o.from, to: o.to, by: me });
      this.arrive(o.to, strength, me);
      // Joining a ship that has not moved yet leaves that ship its move.
      if (!merged) s.done[o.to] = 1;
    } else if (o.k === "build") {
      if (!BUILDABLES.includes(o.what) || !ok(o.at)) return false;
      const cost = costOf(w, me, o.what);
      if (p.energy < cost || !sites(w, me, o.what, power).has(o.at)) return false;
      this.remember(p);
      p.energy -= cost;
      this.emit({ k: "place", at: o.at, by: me });
      if (o.what.startsWith("ship")) this.arrive(o.at, Number(o.what[4]), me);
      else s.builds[o.at] = o.what === "extractor" ? BUILD.EXTRACTOR : o.what === "shield" ? BUILD.SHIELD : BUILD.GATE;
    } else return false;
    // The end of an empire cannot be taken back.
    if ([...s.seats].some((x) => !s.players.get(x)?.alive && this.history.at(-1)!.cells[0].includes(s.seats.indexOf(x) + 1))) this.history = [];
    s.canUndo = this.mode.undo && this.history.length > 0;
    this.tally();
    return true;
  }
  private remember(p: Player): void {
    if (this.mode.undo) this.history.push({ cells: LAYERS.map((k) => [...this.state[k]]), energy: p.energy });
  }

  // ---------------------------------------------------------------- time

  apply(): void { /* Orders come in as messages. */ }

  tick(dt: number): void {
    const s = this.state;
    if (this.stale) this.layout();
    this.stepPhase(dt);
    if (this.stale || s.phase !== "playing") return;
    for (const [id, left] of this.away) if (left > 0) this.away.set(id, left - dt);
    const p = s.players.get(this.current);
    if (!p?.alive) return this.endTurn();
    if (p.bot) {
      if ((this.away.get(this.current) ?? 0) > 0) return;
      this.wait -= dt;
      if (this.wait > 0) return;
      const skill = this.content.bots[s.botLevel] ?? Object.values(this.content.bots)[0];
      // Nobody wants to watch bots think once all people are out.
      const watched = [...s.players.values()].some((q) => !q.bot && q.alive);
      this.wait = skill.delay * (watched ? 1 : 0.3);
      const o = ++this.moves > 70 ? null : botOrder(this.world, s.turn + 1, p.energy, skill, this.rng, s.flareIn === 1 ? s.flareDir : -1);
      if (!o || !this.order(this.current, o)) this.endTurn();
      return;
    }
    if (this.mode.turnTime <= 0) return;
    this.clock -= dt;
    const shown = Math.max(0, Math.ceil(this.clock));
    if (shown !== s.clock) s.clock = shown;
    if (this.clock <= 0) this.endTurn();
  }
}

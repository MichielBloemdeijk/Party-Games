import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { Slot } from "../../core/shared/schema.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { Cargo } from "./cargo.ts";
import { Contacts } from "./contacts.ts";
import { Purse } from "./coins.ts";
import { countryOf, YARD, type Country, type Depot } from "./country.ts";
import { dockAt, gradeOf, gripOf, ropeOf, stepRig, tame, type DriveWorld, type Parking } from "./drive.ts";
import { Jobs } from "./jobs.ts";
import { defaultContent } from "./library.ts";
import { better, IDLE, priceFor, Player, Tale, TruckState, type Command, type Fx, type Stage, type Trailer, type Weather } from "./schema.ts";
import type { Content, LoadDef, Rules } from "./spec.ts";
import { Traffic } from "./traffic.ts";
import { Wayside } from "./wayside.ts";

export interface Meta extends MatchMeta {
  cmd: Command;
  was: { hook: boolean; honk: boolean };
  /** What the hitch button was pressed for, and how long ago. */
  task: { what: "steal" | "drop" | "dump"; whom: string; t: number } | null;
  /** Seconds of pushing without moving, of standing still in a bay, and until it is put back on the road. */
  stuck: number; still: number; sink: number; x: number; y: number; wx: number; wy: number; lost: number;
  /** Until when a bump does not count again, by the clock of the match. */
  bumped: number;
  /** The last who touched you, for who gets the blame. */
  hitBy: string; hitAt: number;
  /** Whoever robbed you, and until when you may take it back sooner than others. */
  grudge: string; grudgeTill: number;
  /** Until when a thief who was shaken off can do nothing, and when money can be knocked out of you again. */
  tired: number; knocked: number;
  /** Seconds of standing across the road, and who ran into that. */
  across: number; blocked: string[];
  /** Was robbed, and has nothing new yet. */
  sore: boolean;
  /** Is nearly in a bay, and seconds of trying in this yard. */
  tries: boolean; busy: number;
  /** Where you were a while ago, and for how long you have not got away from there. */
  nx: number; ny: number; round: number;
  /** Seconds without anything happening, what a guest still wants to pay, and until the goose in the cab hoots, and the horn or the soup works again. */
  quiet: number; tip: number; quack: number; toot: number; /** Which way the wheel went last, how often it went the other way, and when. */ wag: number; wags: number; wagAt: number;
  /** Was there from the start, or came in later and got something to begin with. */
  began: boolean;
  brain: Brain;
}
const WEATHERS = ["dusk", "night", "storm", "rush"];
export interface Opts { content?: Content; rng?: () => number; emit?: (f: Fx) => void }
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/**
 * The rules. What belongs to one thing has its own file: drive.ts moves a truck, jobs.ts has the loads that wait and the money,
 * cargo.ts what a load does on the way, contacts.ts trucks that touch each other, traffic.ts the small cars, and wayside.ts geese, hitchhikers and cameras.
 */
export class TruckSim extends Match<Player, Content, Meta> {
  readonly state = new TruckState();
  content: Content;
  readonly rng: () => number;
  readonly emit: (f: Fx) => void;
  country!: Country;
  readonly jobs = new Jobs(this);
  readonly cargo = new Cargo(this);
  readonly contacts = new Contacts(this);
  readonly traffic = new Traffic(this);
  readonly wayside = new Wayside(this);
  readonly purse = new Purse(this);
  /** What somebody had who went away in this match, for when they come back. */
  private readonly left = new Map<string, Partial<Player>>();
  /** In practice a giraffe wakes up once, and that is enough. */
  gentle = false;
  /** Nobody can push a truck around, but some laws have to know when it is over, and when nobody is driving. */
  readonly law: LawHooks = { push: () => 0, left: () => (this.state.shift < this.mode.shifts ? Infinity : this.state.clock), calm: () => !this.frozen };
  /** Seconds since the start of this match. */
  now = 0;
  private over = false;
  private gust = 0;
  private days: Weather[] = [];
  private readonly drive: DriveWorld;

  constructor(opts: Opts = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.rng = opts.rng ?? Math.random;
    this.emit = opts.emit ?? (() => {});
    const sim = this;
    this.drive = {
      get rules() { return sim.rules; }, get country() { return sim.country; }, get frozen() { return sim.frozen; }, get loads() { return sim.content.loads; }, get gear() { return sim.content.gear; },
      get grip() { return gripOf(sim.state.weather); }, get wind() { return sim.state.wind; }, rope: 0,
    };
    this.contentChanged();
    this.startMatch();
  }

  tvCue(): TVCue | undefined {
    if (this.stage === "rest") return "break";
    if (this.state.clock <= 15) return this.state.shift >= this.mode.shifts ? "finish" : "action";
  }

  get rules(): Rules { return this.content.world.main; }
  get stage(): Stage { return this.state.stage as Stage; }
  get frozen(): boolean { return this.state.phase !== "playing" || this.stage !== "shift"; }
  loadDef(kind: string): LoadDef { return this.content.loads[kind] ?? Object.values(this.content.loads)[0]; }
  fx(k: Exclude<Fx["k"], "paid">, id: string, at: { x: number; y: number }, n = 0, by = ""): void {
    this.emit({ k, id, by, x: at.x, y: at.y, n } as Fx);
    // Whatever happens to you, nothing else has to.
    if (k !== "honk" && k !== "slip" && k !== "stage" && k !== "gone" && k !== "coin") for (const who of [id, by]) { const m = this.meta.get(who); if (m) m.quiet = Math.min(m.quiet, 0); }
  }
  people(): [string, Player][] { return [...this.state.players].filter(([, p]) => p.inGame && p.alive); }
  trailerOf(p: Player): Trailer | undefined { return p.trailer ? this.state.trailers.get(p.trailer) : undefined; }

  // ---------------------------------------------------------------- what the core asks for

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); p.tale = new Tale(); return p; }
  protected newMeta(cls: string): Meta { return { respawnIn: 0, nextClass: cls, cmd: IDLE, was: { hook: false, honk: false }, task: null, stuck: 0, still: 0, sink: 0, x: 0, y: 0, wx: 0, wy: 0, lost: 0, bumped: 0, hitBy: "", hitAt: -99, grudge: "", grudgeTill: 0, sore: false, tries: false, busy: 0, tired: 0, knocked: 0, across: 0, blocked: [], nx: 0, ny: 0, round: 0, quiet: 0, tip: 0, quack: 0, toot: 0, wag: 0, wags: 0, wagAt: 0, began: false, brain: newBrain() }; }
  active(p: Player): boolean { return p.alive; }
  override contentChanged(): void {
    if (!Object.hasOwn(this.content.bots, this.state.botLevel)) this.state.botLevel = Object.keys(this.content.bots)[0];
    super.contentChanged();
  }
  setBotLevel(level: string): void { if (Object.hasOwn(this.content.bots, level)) this.state.botLevel = level; }
  override removePlayer(id: string): void { this.keep(id); this.jobs.letGo(id); super.removePlayer(id); }
  private keep(id: string): void {
    const p = this.state.players.get(id);
    if (!p?.inGame || this.state.phase !== "playing") return;
    const { gear, loads, perfects, stolen, lost, shaves, dents, best, earned, falls } = p, { hoots, woke, woken, dumps, dips } = p.tale;
    this.left.set(id, { gear, loads, perfects, stolen, lost, shaves, dents, best, earned, falls, tale: Object.assign(new Tale(), { hoots, woke, woken, dumps, dips }) });
  }
  /** Whoever comes in later starts with a bit less than the one in the middle has, and not far above the poorest, so nobody plays for nothing. */
  override enter(id: string): void {
    super.enter(id);
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m) return;
    const had = this.left.get(id);
    if (had && this.state.phase === "playing") { this.left.delete(id); m.began = true; Object.assign(p, had); return; }
    if (m.began) return;
    m.began = true;
    const all = [...this.state.players.values()].filter((q) => q !== p && q.inGame && q.kos > 0).map((q) => q.kos).sort((a, b) => a - b);
    if (this.state.phase === "playing" && !p.kos && all.length) p.kos = Math.floor(Math.min(0.8 * all[all.length >> 1], all[0] + 300));
  }
  override leaveMatch(id: string): void { this.jobs.letGo(id); super.leaveMatch(id); }

  loadLevel(): void {
    const s = this.state;
    this.country = countryOf(this.content.levels[s.level] ?? Object.values(this.content.levels)[0]);
    this.over = false; this.now = 0; this.gust = 0; this.left.clear();
    for (const p of s.players.values()) Object.assign(p, { kos: 0, falls: 0, loads: 0, perfects: 0, stolen: 0, lost: 0, shaves: 0, dents: 0, best: 0, earned: 0, place: 0, gear: "", picked: 0, back: 0, honkCd: 0, safe: 0, grade: 0, dock: -1, goose: 0, guest: 0, tow: "", trailer: "", tale: new Tale() });
    // The match clock starts at zero again. Its cooldowns and remembered inputs must start fresh too.
    for (const [id, m] of this.meta) Object.assign(m, this.newMeta(m.nextClass), { began: !!s.players.get(id)?.inGame });
    s.spills.clear(); s.gold = ""; s.goldIn = 0; s.wind = 0; s.shop.clear();
    s.shift = 1; s.stage = "shift"; s.clock = this.long; this.days = this.mode.order.split(/\s+/).flatMap((w) => { const all = w.split("|").filter((x) => WEATHERS.includes(x)); return all.length ? [all[Math.floor(this.rng() * all.length)] as Weather] : []; });
    s.weather = this.weatherOf(1); s.next = this.weatherOf(2);
    this.jobs.reset();
    this.cargo.reset();
    this.traffic.reset();
    this.wayside.reset();
    this.purse.newShift();
  }
/** What this shift is like. Where the order leaves a choice, luck decides once per match. */
  weatherOf(shift: number): Weather { return this.days[(shift - 1) % Math.max(1, this.days.length)] ?? "dusk"; }

  /** Everybody begins right in front of a load, a few together in the same yard. */
  spawn(id: string, start = false): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m) return;
    const all = [...this.state.players].filter(([, q]) => q.inGame).map(([k]) => k), n = Math.max(0, all.indexOf(id)), yards = Math.min(this.jobs.open.length, Math.max(1, Math.ceil(all.length / 2.4)));
    const d = this.country.depots[this.jobs.open[n % yards]], at = d.stands[Math.floor(n / yards) % d.stands.length], free = start || this.state.phase !== "playing";
    const spot = free ? { x: at.x + Math.cos(at.a) * 2.4, y: at.y + Math.sin(at.a) * 2.4, a: at.a } : this.besideRoad(this.country.nodes[d.node].x, this.country.nodes[d.node].y, 0, d.n);
    this.put(p, spot.x, spot.y, spot.a);
    p.alive = true; p.tank = 1; p.tow = p.trailer = ""; p.stun = p.slip = 0; p.tug = 0; p.can = p.what = p.thief = "";
    m.task = null; m.stuck = m.still = m.sink = m.round = m.across = 0;
  }
  /** Stands still here, looking that way, with the trailer straight behind it. */
  put(p: Player, x: number, y: number, a: number): void {
    // The nearest of all angles that are the same, so that nobody sees it spin.
    const dir = p.dir + tame(a - p.dir), tail = p.tail + tame(a - p.tail);
    Object.assign(p, { x, y, dir, aim: a, v: 0, u: 0, yaw: 0, steer: 0, tail, tw: 0, ox: 0, oy: 0, sway: 0, swayV: 0, burn: false, draft: 0 });
  }
  /** A free place on the right side of the nearest road, pointing where you go. */
  besideRoad(x: number, y: number, dir: number, depot: number): { x: number; y: number; a: number } {
    const g = this.country.nearest(x, y), r = this.country.roads[g.road];
    const to = this.country.guide(this.country.at(r, g.s).x, this.country.at(r, g.s).y, dir, depot, 1, 0), t = this.country.at(r, g.s), way = to.dx * t.dx + to.dy * t.dy >= 0 ? 1 : -1;
    for (let i = 0; i < 12; i++) {
      const s = clamp(g.s + way * (i % 2 ? -1 : 1) * Math.ceil(i / 2) * 12, 4, r.len - 4), q = this.country.at(r, s), px = q.x - q.dy * way * r.half * 0.45, py = q.y + q.dx * way * r.half * 0.45;
      if (this.people().every(([, o]) => Math.hypot(o.x - px, o.y - py) > 9 || (o.x === x && o.y === y))) return { x: px, y: py, a: Math.atan2(q.dy * way, q.dx * way) };
    }
    return { x: t.x, y: t.y, a: Math.atan2(t.dy * way, t.dx * way) };
  }

  // ---------------------------------------------------------------- one step

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p?.inGame || !m) return;
    m.cmd = cmd;
    this.drive.onHit = (hard, x, y, part) => this.contacts.crash(id, hard, { x, y }, part, "");
    this.drive.rope = ropeOf(this.trailerOf(p));
    if (m.sink <= 0) stepRig(p, cmd, this.drive, dt);
    p.aim = p.dir;
    if (cmd.honk && !m.was.honk) this.honk(id, p);
    if (cmd.hook && !m.was.hook && !this.frozen) this.jobs.press(id, p, m);
    if (this.stage === "rest" && cmd.pick > 0 && cmd.pick <= this.state.shop.length && p.picked !== cmd.pick) { p.picked = cmd.pick; this.fx("buy", id, p, cmd.pick); }
    m.was = { hook: cmd.hook, honk: cmd.honk };
  }

  tick(dt: number): void {
    const s = this.state;
    if (s.phase === "playing") this.now += dt;
    for (const [id, p] of s.players) if (p.bot && p.inGame) this.apply(id, s.botMode === "still" ? IDLE : botThink(this, id, p, this.meta.get(id)!.brain, dt), dt);
    this.stepPhase(dt);
    if (s.phase !== "playing") return;
    this.stages(dt);
    if (this.frozen) return;
    this.weather(dt);
    this.traffic.step(dt);
    this.contacts.step(dt);
    this.wayside.step(dt);
    this.purse.step(dt);
    for (const [id, p] of this.people()) this.each(id, p, this.meta.get(id)!, dt);
    this.jobs.step(dt);
    this.cargo.step(dt);
  }

  private each(id: string, p: Player, m: Meta, dt: number): void {
    p.safe = Math.max(0, p.safe - dt); p.honkCd = Math.max(0, p.honkCd - dt); p.back = Math.max(0, p.back - dt);
    if (m.sink > 0) { m.sink -= dt; p.v = p.u = 0; if (m.sink <= 0) this.putBack(id, p); return; }
    const g = this.country.ground(p.x, p.y);
    if (!g.hard && g.h < -0.9) { m.sink = 0.7; p.tale.dips++; this.fx("splash", id, p); const t = this.trailerOf(p); if (t) this.cargo.lose(t, 0.12); return; }
    // Pushing against something that does not give way.
    // Wheels that turn say nothing, only whether the truck gets anywhere.
    const real = Math.hypot(p.x - m.x, p.y - m.y) / dt; m.x = p.x; m.y = p.y;
    m.stuck = Math.abs(m.cmd.gas) > 0.3 && real < 0.9 && p.stun <= 0 ? m.stuck + dt : Math.max(0, m.stuck - dt * 3);
    // Going to and fro between two houses is stuck as well.
    if (g.hard || Math.hypot(p.x - m.wx, p.y - m.wy) > 12) { m.wx = p.x; m.wy = p.y; m.lost = 0; } else if (Math.abs(m.cmd.gas) > 0.3) m.lost += dt;
    if (m.stuck > this.rules.stuck || m.lost > this.rules.stuck * 3) { m.stuck = m.lost = 0; this.fx("back", id, p); this.putBack(id, p); return; }
    // So is driving around in the same few metres of road for a long time, with a load that has to go somewhere.
    if (!p.trailer || g.depot >= 0 || Math.hypot(p.x - m.nx, p.y - m.ny) > 26) { m.nx = p.x; m.ny = p.y; m.round = 0; } else if (Math.abs(m.cmd.gas) > 0.3 && (m.round += dt) > 7) { m.round = 0; this.fx("back", id, p); this.putBack(id, p); return; }
    const road = p.trailer && g.depot < 0 && g.road >= 0 ? this.country.at(this.country.roads[g.road], this.country.nearest(p.x, p.y).s) : null;
    if (road && Math.abs(p.v) < 1.2 && Math.abs(Math.sin(p.tail) * road.dx - Math.cos(p.tail) * road.dy) > 0.65) m.across += dt; else { m.across = 0; if (m.blocked.length) m.blocked = []; }
    m.toot = Math.max(0, m.toot - dt);
    this.wayside.each(id, p, m, dt);
    this.park(id, p, m, dt);
    this.jobs.offer(id, p, m, dt);
  }
  putBack(id: string, p: Player): void {
    const t = this.trailerOf(p), at = (t && this.again(p, t.to)) ?? this.besideRoad(p.x, p.y, p.dir, t?.to ?? this.nearestYard(p.x, p.y).n);
    this.put(p, at.x, at.y, at.a);
    p.back = 1.6; p.safe = Math.max(p.safe, 2.5); p.falls++;
    this.fx("back", id, p, 1);
  }
  /** Stuck while parking: in front of the same bay again, but not so neat that it is worth doing on purpose. */
  private again(p: Player, to: number): { x: number; y: number; a: number } | null {
    const C = this.country, d = C.depots[to], c = Math.cos(d.a), s = Math.sin(d.a);
    if (!this.inYard(d, p.x, p.y)) return null;
    const vOf = (q: { x: number; y: number }) => (q.y - d.y) * c - (q.x - d.x) * s, rear = { x: p.x - Math.cos(p.tail) * 8, y: p.y - Math.sin(p.tail) * 8 }, k = d.docks.reduce((a, b) => (Math.abs(vOf(b) - vOf(rear)) < Math.abs(vOf(a) - vOf(rear)) ? b : a)), way = vOf(rear) > vOf(k) ? 1 : -1, at = C.out(d, 13, vOf(k) + way * 2.5);
    return this.people().some(([, q]) => q !== p && Math.hypot(q.x - at.x, q.y - at.y) < 15) ? null : { ...at, a: d.a - way * 0.22 };
  }
  nearestYard(x: number, y: number): Depot { return this.country.depots.reduce((a, b) => (Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a)); }
  inYard(d: Depot, x: number, y: number, more = 0): boolean { const c = Math.cos(d.a), s = Math.sin(d.a), dx = x - d.x, dy = y - d.y; return Math.abs(dx * c + dy * s) < YARD.deep / 2 + more && Math.abs(dy * c - dx * s) < YARD.wide / 2 + more; }

  /** Drove into a bay the way you drive into a garage. It counts, but nobody claps. */
  private nosed(p: Player): boolean {
    const d = this.country.depots[this.trailerOf(p)?.to ?? -1];
    if (!d || p.v < -0.5 || p.v > 9 || !this.rules.nose || Math.abs(p.x - d.x) + Math.abs(p.y - d.y) > 60) return false;
    return d.docks.some((k) => { const c = Math.cos(k.a), s = Math.sin(k.a), dx = p.x - k.x, dy = p.y - k.y; return dx * c + dy * s < 7.5 && Math.abs(dy * c - dx * s) < 3.4 && Math.cos(p.dir - k.a) < -0.8; });
  }
  /** The bay you are backing into, how good it looks, and whether you are there. */
  private park(id: string, p: Player, m: Meta, dt: number): void {
    if (p.trailer && this.nosed(p)) { this.jobs.deliver(id, p, null, true); return; }
    const t = this.trailerOf(p), at = t && !p.ox && !p.oy ? dockAt(p, this.country) : null, near = !!at && at.depot === t!.to && at.deep < 12 && Math.abs(at.side) < 4.5 && Math.abs(at.turn) < 1.1;
    p.dock = at && at.depot === t!.to ? at.n : -1;
    // Pulled in on a rope is fine, but nobody calls it perfect.
    p.grade = near ? clamp(gradeOf(at!), 1, t!.rope > 1 ? this.rules.perfectAt - 1 : 100) : 0;
    if (near && at!.deep < 8) m.tries = true;
    // It did not fit, or it takes for ever: the dock helps.
    m.busy = t && this.country.ground(p.x, p.y).depot === t.to ? m.busy + dt : 0;
    const missed = !near && m.tries, more = this.rules.rope && t && t.rope < 2 && (missed || m.busy > this.rules.rope * (1 + t.rope * 0.6));
    if (!near) m.tries = false;
    if (more && ++t.rope > 1) this.fx("rope", id, p);
    if (!near) { m.still = 0; return; }
    m.still = Math.abs(p.v) < 0.5 && at!.deep < 2.2 ? m.still + dt : 0;
    if ((at!.deep < 0.75 && Math.abs(at!.side) < 3.3) || m.still > 0.35) this.jobs.deliver(id, p, at as Parking);
  }

  honk(id: string, p: Player): void {
    if (p.honkCd > 0) return;
    p.honkCd = 0.7; if (this.state.phase === "playing") p.tale.hoots++;
    this.fx("honk", id, p);
    if (this.frozen) return;
    this.cargo.hear(id, p); this.traffic.hear(p); this.wayside.hear(id, p);
    const G = this.content.gear[p.gear], m = this.meta.get(id)!;
    if (m.toot > 0) return;
    if (G?.horn) { m.toot = 2.2; this.contacts.blow(id, p, G.horn); }
    if (G?.soup) { m.toot = 1.6; this.cargo.leak(p); }
  }

  // ---------------------------------------------------------------- shifts

  /** Seconds next to somebody until their load is yours. */
  get stealTime(): number { return this.rules.stealTime * (this.state.weather === "night" ? this.rules.nightSteal : 1); }
  /** What a thing in the shop costs somebody. `n` is from 1. */
  priceOf(n: number, p: Player): number {
    const gear = this.state.shop[n - 1];
    return priceFor(this.content.gear[gear]?.price ?? 0, p, this.state.players.values(), gear);
  }

  private weather(dt: number): void {
    const s = this.state;
    if (s.weather !== "storm") { s.wind = 0; return; }
    this.gust += dt;
    // Gusts that you can feel coming.
    s.wind = Math.sin(this.gust * 0.7) * Math.max(0, Math.sin(this.gust * 0.23 + 1)) * 1.1;
  }
  /** Seconds of a shift. As a round in Party or War it gets no more than it is given. */
  get long(): number { const { shift, timeLimit } = this.mode; return this.single && timeLimit > 0 ? Math.min(shift, timeLimit) : shift; }
  private stages(dt: number): void {
    const s = this.state, mode = this.mode;
    s.clock -= dt;
    // Nobody waits for a shop where everybody is done.
    if (this.stage === "rest" && s.shop.length && s.clock > 2.5 && s.clock < mode.rest - 4.5 && [...s.players.values()].every((p) => !p.inGame || p.picked)) s.clock = 2.5;
    if (s.clock > 0) return;
    if (this.stage === "shift") {
      this.wayside.close();
      this.jobs.lastPay();
      if (s.shift >= mode.shifts) { this.finish(); return; }
      s.stage = "rest"; s.clock = mode.rest;
      const all = Object.keys(this.content.gear);
      s.shop.clear();
      if (mode.shop) for (let i = 0; i < 3 && all.length; i++) s.shop.push(all.splice(Math.floor(this.rng() * all.length), 1)[0]);
      for (const [id, p] of s.players) { p.picked = 0; p.v = p.u = p.yaw = 0; this.meta.get(id)!.task = null; p.tug = 0; p.thief = ""; }
    } else {
      const costs = new Map([...s.players].map(([id, p]) => [id, p.picked ? this.priceOf(p.picked, p) : 0]));
      for (const [id, p] of s.players) { if (p.picked && s.shop[p.picked - 1]) { p.kos = Math.max(0, p.kos - costs.get(id)!); p.gear = s.shop[p.picked - 1]; } p.earned = 0; }
      s.shift++; s.stage = "shift"; s.clock = this.long; s.weather = this.weatherOf(s.shift); s.next = this.weatherOf(s.shift + 1);
      this.jobs.newShift(); this.traffic.fill(); this.wayside.newShift(); this.purse.newShift(); s.spills.clear();
      // Everybody starts together again, in another corner of the country.
      for (const [id, p] of s.players) if (p.inGame) { this.spawn(id, true); p.safe = 2; p.grade = 0; p.dock = -1; this.meta.get(id)!.brain.goal = "look"; }
    }
    this.fx("stage", s.stage, { x: 0, y: 0 }, s.shift);
  }

  // ---------------------------------------------------------------- the end

  ranking(): [string, Player][] { return [...this.state.players].filter(([, p]) => p.inGame).sort((a, b) => better(a[1], b[1])); }
  private finish(): void {
    this.over = true; this.state.stage = "end"; this.state.clock = 0;
    const all = this.ranking();
    // People share a place only when nothing at all is different.
    for (const [, p] of all) p.place = 1 + all.filter(([, q]) => better(q, p) < 0).length;
  }
  protected override forced(): string | undefined { return this.over ? this.ranking()[0]?.[0] ?? "" : ""; }
  protected override result(): MatchResult {
    const r = super.result(), all = this.ranking();
    for (const p of r.players) { const me = this.state.players.get(p.id)!; p.place = 1 + all.filter(([, q]) => better(q, me) < 0).length; }
    r.players.sort((a, b) => a.place - b.place);
    return r;
  }
}

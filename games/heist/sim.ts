import { TEAM_NAMES } from "../../core/shared/config.ts";
import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { Slot } from "../../core/shared/schema.ts";
import { fits, gripFor, gripSpot, round, stepBody, type Body } from "./body.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { Getaway } from "./getaway.ts";
import { Ground, doorAt } from "./ground.ts";
import { Guards } from "./guards.ts";
import { keySpots } from "./keys.ts";
import { defaultContent } from "./library.ts";
import { stepPlayer, type Lump, type MoveWorld } from "./move.ts";
import { DOOR, buildPlace, packPlace, readPlace, shuffle } from "./place.ts";
import { better, Bit, FLY, HELD, HeistState, IDLE, LIE, Loot, Player, type Command, type Fx, type Stage } from "./schema.ts";
import { canBoard, seatsFor } from "./seats.ts";
import type { Content, LootDef, Rules } from "./spec.ts";

export interface Meta extends MatchMeta {
  cmd: Command;
  /** Which buttons were down in the last step. */
  was: { a: boolean; b: boolean; c: boolean };
  /** Something that takes a while. It stops when you walk away. */
  task: { what: "open" | "steal" | "phone" | "fuse" | "pull"; n: number; t: number; need: number } | null;
  /** Brought something during the alarm, so the next belt is tighter. */
  gift: boolean;
  /** Time of the last heave or throw during this robbery. */
  heaved: number;
  wriggled: boolean;
  /** People and guards that this dash has hit already. */
  hit: Set<unknown>;
  slosh: number;
  /** Given to other crews. Nobody can take that away. */
  tips: number;
  brain: Brain;
}
/** What a car has in the back. `by` says who carried it, as parts of 1. */
export interface Stock { kind: string; prize: boolean; value: number; by: Map<string, number> }
interface Thing { body: Body; stolen: boolean; trail: Map<string, number>; last: Map<string, number>; bumpCd: number; slosh: number; next: number; flight: { t: number; by: string } | null; first: number }
export interface Opts {
  content?: Content; rng?: () => number; emit?: (f: Fx) => void;
  /** A building that is there already, as packPlace writes it, instead of a new one. */
  place?: string;
}

const CREWS = 4, wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
/** Distance from a thief's centre to the small item in their hands. */
const HAND = 0.5;

/** The rules of a robbery. guards.ts has the guards and cameras, and getaway.ts the cars and who sits in them. */
export class HeistSim extends Match<Player, Content, Meta> {
  readonly state = new HeistState();
  content: Content;
  readonly rng: () => number;
  readonly emit: (f: Fx) => void;
  ground!: Ground;
  readonly guards = new Guards(this);
  readonly getaway = new Getaway(this);
  readonly things = new Map<string, Thing>();
  /** Per car. */
  stock: Stock[][] = [];
  /** How many people each crew had at the start of the getaway. */
  crew: number[] = [];
  /** Seconds since the start of this robbery. */
  now = 0;
  private over = false;
  private made = 0;
  private flip = false;
  private beat = 0;
  private rushed = false;
  /** The original deadline while every player is safely seated. */
  private deadline = 0;
  /** Which crew had its hands on the prize last. */
  private wanted = 0;
  private readonly given: string;

  constructor(opts: Opts = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.rng = opts.rng ?? Math.random;
    this.emit = opts.emit ?? (() => {});
    this.given = opts.place ?? "";
    this.contentChanged();
    this.startMatch();
  }

  tvCue(): TVCue | undefined {
    const { stage, clock, heist } = this.state;
    if (stage === "plan" || stage === "tally") return "break";
    if (stage === "chase" && heist >= Math.floor(this.mode.heists) && clock <= 15) return "finish";
    if (stage === "door" || stage === "chase" || clock <= 8) return "action";
  }

  get rules(): Rules { return this.content.world.main; }
  get stage(): Stage { return this.state.stage as Stage; }
  /** With more crews the building takes more noise. */
  get loudest(): number { return this.rules.alarmAt * Math.max(1, this.state.cars.length / 2); }
  get running(): boolean { return this.state.phase === "playing" && this.stage !== "plan" && this.stage !== "tally" && this.stage !== "door"; }
  lootDef(kind: string): LootDef { return this.content.loot[kind] ?? Object.values(this.content.loot)[0]; }
  fx(k: Exclude<Fx["k"], "say">, id: string, x: number, y: number, n = 0, a = 0): void { this.emit({ k, id, x, y, n, a } as Fx); }
  say(p: { x: number; y: number }, text: string, good: boolean, id = ""): void { this.emit({ k: "say", x: p.x, y: p.y, text, good, id }); }
  people(): [string, Player][] { return [...this.state.players].filter(([, p]) => p.inGame && p.alive); }
  /** Stand still after loading a bag and the door must also be in reach. */
  get doorReach(): number { return this.rules.loadReach + HAND; }

  // ---------------------------------------------------------------- what the core asks for

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string): Meta {
    return { respawnIn: 0, nextClass: cls, cmd: IDLE, was: { a: false, b: false, c: false }, task: null, gift: false, heaved: -Infinity, wriggled: false, hit: new Set(), slosh: 0, tips: 0, brain: newBrain() };
  }
  active(p: Player): boolean { return p.alive; }
  /** What laws need to know. Whoever sits in a car, hangs on it or wears handcuffs stays there. */
  readonly law: LawHooks = {
    push: () => 7,
    rank: (id) => { const p = this.state.players.get(id)!; return [p.kos, this.brought(id)]; },
    left: () => { const s = this.state, m = this.mode; return s.clock + (this.stage === "quiet" ? m.getaway + m.door + m.chase : this.stage === "alarm" ? m.door + m.chase : this.stage === "door" ? m.chase : 0); },
    // Not when the cars are about to leave, because then everything is about where you are.
    calm: () => this.stage === "quiet" || (this.stage === "alarm" && this.state.clock > 14),
    free: (id) => { const p = this.state.players.get(id)!; return this.running && !p.seat && !p.bumper && p.cuffs <= 0; },
    // A bag comes along. A piano does not.
    moved: (id) => { const p = this.state.players.get(id)!, l = this.state.loot.get(p.hold), m = this.meta.get(id)!; if (l && this.isBig(l)) this.letGo(id); m.task = null; p.busy = 0; },
  };
  /** What somebody carried to a car so far, in thousands. */
  brought(id: string): number { return this.stock.flat().reduce((sum, i) => sum + i.value * (i.by.get(id) ?? 0), 0); }
  override contentChanged(): void {
    if (!Object.hasOwn(this.content.bots, this.state.botLevel)) this.state.botLevel = Object.keys(this.content.bots)[0];
    super.contentChanged();
  }
  setBotLevel(level: string): void { if (Object.hasOwn(this.content.bots, level)) this.state.botLevel = level; }

  override removePlayer(id: string): void { this.letGo(id); super.removePlayer(id); }
  override leaveMatch(id: string): void {
    this.letGo(id);
    super.leaveMatch(id);
    // Spectators stay in the room, but their old seat must show as free.
    const p = this.state.players.get(id);
    if (p && !p.inGame) p.seat = p.bumper = p.pulls = p.row = p.belt = 0;
  }

  loadLevel(): void {
    this.over = false;
    for (const p of this.state.players.values()) { p.kos = 0; p.falls = 0; if (!p.inGame) p.team = 0; }
    this.startHeist(1);
  }

  /** The next building, with new crews. */
  private startHeist(n: number): void {
    const s = this.state, levels = Object.keys(this.content.levels), first = Math.max(0, levels.indexOf(s.level));
    s.heist = n;
    s.building = levels[(first + n - 1) % levels.length];
    const level = this.content.levels[s.building], playing = [...s.players].filter(([, p]) => p.inGame);
    const pair = playing.filter(([, p]) => !p.bot).length === 2;
    const crews = Math.min(CREWS, pair ? 1 + Math.ceil((playing.length - 2) / this.rules.crewSize)
      : Math.max(playing.length >= 4 ? 2 : 1, Math.ceil(playing.length / this.rules.crewSize)));
    if (n === 1 || this.rules.crews !== "stay") this.deal(playing, crews);
    const place = this.given ? readPlace(this.given) : buildPlace(level, this.rng, crews, (kind) => { const d = this.content.loot[kind]; return d && { long: d.long, wide: d.wide, people: d.people, value: d.value }; });
    this.ground = new Ground(place);
    s.place = packPlace(place);
    s.locks.clear(); s.bins.clear(); s.cars.clear(); s.loot.clear(); s.bits.clear(); s.broken.clear(); s.slow = 1; this.rushed = false;
    for (const d of place.doors) s.locks.push(d.kind === DOOR.OPEN ? 0 : 100);
    for (const _ of place.bins) s.bins.push(0);
    this.things.clear(); this.made = 0; this.now = 0;
    this.stock = place.cars.map(() => []);
    this.crew = place.cars.map((_, i) => Math.max(1, playing.filter(([, p]) => p.team === i + 1).length));
    this.swings.clear();
    this.getaway.reset(place);
    if (!this.given) keySpots(place, (kind) => this.content.loot[kind]).forEach(({ x, y }, i) => {
      s.cars[i].keyX = x; s.cars[i].keyY = y;
    });
    this.guards.reset(place);
    this.refresh();
    for (const i of place.items) { const id = this.addLoot(i.kind, i.x, i.y, i.a, this.lootDef(i.kind).value); if (i.prize) s.loot.get(id)!.prize = true; }
    s.got = 0; this.wanted = 0;
    s.heat = s.dark = s.phone = 0;
    // The clock starts at zero in each building. Old taps and throws would now be in the future.
    for (const m of this.meta.values()) { m.heaved = -Infinity; m.task = null; m.tips = 0; m.gift = false; m.brain = newBrain(); }
    // Before the first robbery there is the countdown, to look around.
    s.stage = n === 1 ? "quiet" : "plan";
    s.clock = n === 1 ? this.mode.quiet : this.mode.plan;
    if (n > 1) for (const [id] of playing) this.spawn(id);
  }
  /** Who is in which crew. */
  protected deal(playing: [string, Player][], crews: number): void {
    const humans = shuffle(this.rng, playing.filter(([, p]) => !p.bot)), bots = shuffle(this.rng, playing.filter(([, p]) => p.bot));
    // Two friends should still get to play together with the default opponents enabled.
    if (humans.length === 2 && crews > 1) {
      const team = 1 + Math.floor(this.rng() * crews);
      for (const [, p] of humans) p.team = team;
      bots.forEach(([, p], i) => { p.team = 1 + (team + i % (crews - 1)) % crews; });
    } else [...humans, ...bots].forEach(([, p], i) => { p.team = 1 + i % crews; });
  }
  refresh(): void { this.ground.update((n) => this.state.locks[n] ?? 0, (n) => !!this.state.cars[n]?.gone, this.state.broken); }

  spawn(id: string): void {
    const p = this.state.players.get(id), m = this.meta.get(id), s = this.state, crews = s.cars.length;
    if (!p || !m) return;
    if (p.team < 1 || p.team > crews) {
      const size = (t: number) => [...s.players.values()].filter((q) => q !== p && q.inGame && q.team === t).length;
      p.team = Array.from({ length: crews }, (_, i) => i + 1).sort((a, b) => size(a) - size(b))[0];
    }
    const mates = [...s.players].filter(([, q]) => q.inGame && q.team === p.team).map(([k]) => k), n = mates.indexOf(id);
    const at = this.ground.near(...xy(this.ground.dock(p.team - 1, (n - (mates.length - 1) / 2) * 1.15)));
    Object.assign(p, { x: at.x, y: at.y, vx: 0, vy: 0, mx: 0, my: 0, dashT: 0, dashCd: 0, stun: 0, pace: 1, full: false, fixed: false, hold: "", can: "", busy: 0, cuffs: 0, safe: 0, seat: 0, belt: 0, pulls: 0, row: 0, bumper: 0, shortcut: false, whistleCd: 0, take: 0, end: "" });
    // The others are gone already, so there is only the uniform left.
    p.guard = p.cut = p.bonus = 0;
    p.left = this.stage === "chase";
    p.aim = Math.atan2(this.ground.place.h / 2 - p.y, this.ground.place.w / 2 - p.x);
    p.alive = true;
    m.task = null;
  }

  // ---------------------------------------------------------------- loot

  addLoot(kind: string, x: number, y: number, a: number, value: number): string {
    const id = `l${++this.made}`, d = this.lootDef(kind), l = new Loot();
    Object.assign(l, { kind, x, y, a, value });
    this.state.loot.set(id, l);
    this.things.set(id, { stolen: false, body: { x, y, a, vx: 0, vy: 0, w: 0, long: d.long / 2, wide: d.wide / 2 }, trail: new Map(), last: new Map(), bumpCd: 0, slosh: 0, next: 3, flight: null, first: value });
    return id;
  }
  carriers(id: string): [string, Player][] { return [...this.state.players].filter(([, p]) => p.hold === id); }
  isBig(l: Loot): boolean { return this.lootDef(l.kind).people > 1; }

  grab(id: string, p: Player, loot: string): void {
    const l = this.state.loot.get(loot), t = this.things.get(loot);
    if (!l || !t || p.hold) return;
    const d = this.lootDef(l.kind);
    if (d.people <= 1) for (const [, q] of this.carriers(loot)) { q.hold = ""; q.full = q.fixed = false; }
    p.hold = loot; p.full = true;
    if (d.people > 1) { p.fixed = true; p.grip = gripFor(t.body, t.body.long, t.body.wide, p.x, p.y); }
    if (d.trick === "goose") l.awake = true;
    l.state = HELD; t.flight = null; t.body.w = 0;
    this.fx("grab", loot, l.x, l.y, d.people);
    if (l.prize && this.wanted !== p.team) { this.wanted = p.team; this.fx("prize", id, l.x, l.y, 0, p.team); }
  }
  /** Lets go of whatever somebody holds. */
  letGo(id: string, quiet = false): void {
    const p = this.state.players.get(id);
    if (!p?.hold) return;
    const loot = p.hold, l = this.state.loot.get(loot), t = this.things.get(loot);
    p.hold = ""; p.full = p.fixed = false; p.pace = 1;
    const at = this.ground.near(p.x, p.y);
    p.x = at.x; p.y = at.y;
    if (!l || !t || this.carriers(loot).length) return;
    l.state = LIE;
    if (this.lootDef(l.kind).people <= 1) { t.body.x = at.x; t.body.y = at.y; t.body.vx = t.body.vy = 0; l.x = at.x; l.y = at.y; }
    if (!quiet) this.fx("drop", loot, l.x, l.y);
  }
  private toss(id: string, p: Player): void {
    const loot = p.hold, l = this.state.loot.get(loot)!, t = this.things.get(loot)!, R = this.rules;
    this.letGo(id, true);
    l.state = FLY; l.x = p.x; l.y = p.y;
    t.body.x = p.x; t.body.y = p.y; t.body.vx = Math.cos(p.aim) * R.throwSpeed; t.body.vy = Math.sin(p.aim) * R.throwSpeed;
    t.flight = { t: R.throwTime, by: id };
    p.dashCd = Math.max(p.dashCd, 0.5);
    this.fx("throw", id, p.x, p.y, 0, p.aim);
  }
  /** Something hits something. It gets cheaper, and somebody may hear it. */
  hurt(id: string, hard: number): void {
    const l = this.state.loot.get(id), t = this.things.get(id);
    if (!l || !t || t.bumpCd > 0) return;
    const d = this.lootDef(l.kind), power = Math.min(1.5, hard / 3), loss = Math.min(l.value - t.first * 0.15, t.first * d.fragile * power);
    t.bumpCd = 0.7;
    if (loss > 0.05) { l.value -= loss; this.say(l, `-$${Math.max(1, Math.round(loss))}k`, false); }
    this.fx("bump", id, l.x, l.y, power);
    this.noise(l.x, l.y, d.loud * (0.5 + power / 2));
    if (d.trick === "tank") t.slosh += 4;
    if (d.trick === "sleeper" && !l.awake && hard > this.rules.bump * 1.25) { l.awake = true; this.guards.wake(l.x, l.y); this.fx("wake", id, l.x, l.y); }
  }
  noise(x: number, y: number, loud: number): void {
    if (loud <= 0 || !this.running) return;
    const far = loud * this.rules.noise;
    if (this.stage === "quiet") this.state.heat = Math.min(1, this.state.heat + far * (this.ground.inside(x, y) ? 1.1 : 0.3) / this.loudest);
    this.guards.hear(x, y, far);
  }
  stow(car: number, id: string): void {
    const l = this.state.loot.get(id), t = this.things.get(id);
    if (!l || !t) return;
    const all = [...t.trail.values()].reduce((a, b) => a + b, 0) || 1;
    if (l.prize) { this.state.got = car + 1; this.fx("prize", id, l.x, l.y, 1, car + 1); }
    // Whoever still works while the others sit gets the best belt.
    if (this.stage === "alarm") for (const [k, v] of t.trail) { const p = this.state.players.get(k); if (!p || v < 0.2) continue; const m = this.meta.get(k)!; if (p.seat) p.belt = Math.max(p.belt, 1); else m.gift = true; if (this.now - (t.last.get(k) ?? -9) < 3) this.fx("belt", k, p.x, p.y, p.seat ? 1 : 0); }
    this.stock[car].push({ kind: l.kind, prize: l.prize, value: l.value, by: new Map([...t.trail].map(([k, v]) => [k, v / all])) });
    for (const [, p] of this.carriers(id)) { p.hold = ""; p.full = p.fixed = false; p.pace = 1; Object.assign(p, this.ground.near(p.x, p.y)); }
    this.state.loot.delete(id); this.things.delete(id);
    this.count(car);
    if (this.state.cars[car].gone) this.getaway.protectLoad(car);
    this.fx("load", String(car + 1), l.x, l.y, l.value, Math.max(0, Object.keys(this.content.loot).indexOf(l.kind)));
    this.say(this.ground.place.cars[car], `+$${Math.round(l.value)}k`, true);
  }
  /** Is some end of something big at the car? */
  private touches(car: number, b: Body): boolean {
    for (let u = -1; u <= 1; u += 0.25) if (this.ground.gap(car, b.x + Math.cos(b.a) * u * b.long, b.y + Math.sin(b.a) * u * b.long) < (Math.abs(u) === 1 ? 0.5 : b.wide + 0.5)) return true;
    return false;
  }
  /** A thief can see the best thing that fits under one arm. Only drag bulky loot if there is nothing else. */
  private haul(car: number): Stock | undefined {
    let light: Stock | undefined, heavy: Stock | undefined;
    for (const item of this.stock[car]) {
      if (this.lootDef(item.kind).people <= 1) { if (!light || light.value < item.value) light = item; }
      else if (!heavy || heavy.value < item.value) heavy = item;
    }
    return light ?? heavy;
  }
  count(car: number): void {
    const c = this.state.cars[car], s = this.stock[car];
    c.things = Math.min(255, s.length); c.total = c.gateCash + s.reduce((a, i) => a + i.value, 0); c.haul = this.haul(car)?.value ?? 0;
    const cargo = new Map<string, { count: number; value: number }>();
    for (const item of s) {
      const group = cargo.get(item.kind) ?? { count: 0, value: 0 };
      group.count++; group.value += item.value;
      cargo.set(item.kind, group);
    }
    c.cargo = JSON.stringify([...cargo].map(([kind, group]) => [kind, group.count, Math.round(group.value * 10) / 10]));
  }

  private stepLoot(dt: number): void {
    const R = this.rules, g = this.ground, s = this.state;
    for (const [id, l] of [...s.loot]) {
      const t = this.things.get(id)!, b = t.body, d = this.lootDef(l.kind), who = this.carriers(id), big = d.people > 1;
      t.bumpCd = Math.max(0, t.bumpCd - dt);
      for (const [k] of who) { t.trail.set(k, (t.trail.get(k) ?? 0) + dt); t.last.set(k, this.now); }
      if (t.flight) { this.fly(id, l, t, dt); if (!s.loot.has(id)) continue; }
      else if (who.length && !big) {
        const p = who[0][1];
        b.x = p.x + Math.cos(p.aim) * HAND; b.y = p.y + Math.sin(p.aim) * HAND; b.a = d.long > 1 ? p.aim + Math.PI / 2 : p.aim;
        if (d.trick === "goose" && (t.next -= dt) <= 0) { t.next = 2.6 + this.rng() * 2.6; const a = this.rng() * 7; p.vx += Math.cos(a) * 4; p.vy += Math.sin(a) * 4; this.fx("honk", id, l.x, l.y); this.noise(l.x, l.y, d.loud); }
      } else if (big && (who.length || Math.hypot(b.vx, b.vy) > 0.05)) this.drag(id, t, d, who, dt);
      else if (d.trick === "goose" && l.awake) this.goose(id, l, t, dt);
      l.x = b.x; l.y = b.y; l.a = b.a;
      // Close to your own car, it goes in by itself. When two crews pull at it, the one with fewer hands gets nothing.
      const hands = (team: number) => who.filter(([, p]) => p.team === team).length, most = Math.max(0, ...who.map(([, p]) => hands(p.team)));
      for (const [, p] of who) {
        const car = p.team - 1;
        if (hands(p.team) < most || (s.cars[car].gone && !this.getaway.pickup(p, car))) continue;
        // Reaching the loading zone counts, even when backing in with the far end of a piano.
        if (g.gap(car, p.x, p.y) >= R.loadReach && !(big ? this.touches(car, b) : g.gap(car, b.x, b.y) < R.loadReach)) continue;
        this.stow(car, id);
        break;
      }
    }
  }

  private drag(id: string, t: Thing, d: LootDef, who: [string, Player][], dt: number): void {
    const R = this.rules, g = this.ground, b = t.body, wheels = d.trick === "wheels", ovx = b.vx, ovy = b.vy;
    let n = 0, ix = 0, iy = 0, twist = 0;
    for (const [k, p] of who) {
      const c = this.meta.get(k)!.cmd, len = Math.hypot(c.mx, c.my);
      if (len < 0.15 || p.stun > 0) continue;
      const f = len > 1 ? 1 / len : 1, x = c.mx * f, y = c.my * f;
      n++; ix += x; iy += y;
      twist += ((p.x - b.x) * y - (p.y - b.y) * x) / Math.max(b.long, b.wide);
    }
    const help = n >= d.people ? 1 + 0.08 * (n - d.people) : R.alone ** (d.people - n);
    if (n) {
      const speed = R.speed * d.pace * help, dx = ix / n * speed - b.vx, dy = iy / n * speed - b.vy, dv = Math.hypot(dx, dy), most = (wheels ? 4.5 : 17) * dt, k = dv > most ? most / dv : 1;
      b.vx += dx * k; b.vy += dy * k;
      // Long things turn the way they go by themselves, as when everybody walks behind each other.
      const go = Math.hypot(ix, iy) / n, off = go > 0.3 ? wrap(2 * (Math.atan2(iy, ix) - b.a)) / 2 : 0, want = (twist / n * 0.5 + Math.max(-1, Math.min(1, off * 2.2)) * Math.min(1, b.long / b.wide - 0.6)) * R.turn * Math.min(1, help * 1.6);
      b.w += (want - b.w) * Math.min(1, dt * 9);
    } else { const f = Math.exp(-(wheels ? 1.1 : 8) * dt); b.vx *= f; b.vy *= f; b.w *= Math.exp(-6 * dt); }
    const hard = stepBody(b, g.solid, dt);
    if (hard > R.wreck) for (const [u, v] of [[1, -0.7], [1, 0.7], [-1, -0.7], [-1, 0.7], [0, -1], [0, 1]]) { const x = u * (b.long + 0.3), y = v * (b.wide + 0.3), cell = g.desk(b.x + x * Math.cos(b.a) - y * Math.sin(b.a), b.y + x * Math.sin(b.a) + y * Math.cos(b.a)); if (cell >= 0) { this.smash(cell, ovx, ovy); break; } }
    if (hard > R.bump) this.hurt(id, hard);
    if (d.trick === "tank") {
      t.slosh = Math.max(0, t.slosh + Math.hypot(b.vx - ovx, b.vy - ovy) - 1.5 * dt);
      if (t.slosh > 9) { t.slosh = 3; const l = this.state.loot.get(id)!; if (l.value > t.first * 0.3) { l.value -= t.first * 0.05; this.puddle(b.x, b.y); this.fx("splash", id, b.x, b.y); } }
    }
    // With too few people it scrapes over the floor, and that can be heard.
    if (n && n < d.people && (t.next -= dt) <= 0) { t.next = 1.3; this.noise(b.x, b.y, 3.2); }
    // Whoever holds on shuffles around it when there is a wall in the way.
    const all = round(b.long, b.wide), step = 3.8 * dt / all;
    who.forEach(([k, p], i) => {
      const others = who.filter((_, j) => j < i).map(([, q]) => q.grip), bad = (at: number) => {
        const q = gripSpot(b, b.long, b.wide, at);
        return !g.clear(q.x, q.y, 0.3) || others.some((o) => { const e = Math.abs(o - at) % 1; return Math.min(e, 1 - e) * all < 0.72; });
      };
      if (bad(p.grip)) for (let o = 1; o <= 20; o++) { const way = !bad(p.grip + o / 40) ? 1 : !bad(p.grip - o / 40) ? -1 : 0; if (way) { p.grip = (((p.grip + way * Math.min(step, o / 40)) % 1) + 1) % 1; break; } }
      const at = gripSpot(b, b.long, b.wide, p.grip);
      p.x = at.x; p.y = at.y; p.fixed = p.full = true;
      const c = this.meta.get(k)!.cmd;
      if (Math.hypot(c.mx, c.my) < 0.15) p.aim = Math.atan2(b.y - p.y, b.x - p.x);
    });
  }
  private heave(id: string, p: Player): void {
    const t = this.things.get(p.hold)!, m = this.meta.get(id)!, d = this.lootDef(this.state.loot.get(p.hold)!.kind);
    if (p.dashCd > 0) return;
    const with_ = this.carriers(p.hold).filter(([k]) => k !== id && this.now - this.meta.get(k)!.heaved < 0.5).length, power = this.rules.heave / d.people * (1 + with_ * 0.6);
    t.body.vx += Math.cos(p.aim) * power; t.body.vy += Math.sin(p.aim) * power;
    const v = Math.hypot(t.body.vx, t.body.vy), most = this.rules.speed * 1.7;
    if (v > most) { t.body.vx *= most / v; t.body.vy *= most / v; }
    p.dashCd = this.rules.dashCooldown; m.heaved = this.now;
    this.fx("heave", id, t.body.x, t.body.y, with_ + 1, p.aim);
  }
  /** A desk in pieces: a lot of noise, a way through, and sometimes somebody hid something in it. */
  smash(cell: number, vx: number, vy: number): void {
    const s = this.state, w = this.ground.place.w, x = cell % w + 0.5, y = Math.floor(cell / w) + 0.5;
    if (s.broken.includes(cell)) return;
    // The big piece in the middle of a room breaks as a whole.
    const isle = this.ground.place.islands.find((i) => x > i.x && x < i.x + i.w && y > i.y && y < i.y + i.h);
    if (isle) { for (let v = isle.y; v < isle.y + isle.h; v++) for (let u = isle.x; u < isle.x + isle.w; u++) s.broken.push(v * w + u); } else s.broken.push(cell);
    this.refresh();
    this.fx("smash", String(cell), x, y, isle ? 3 : 1, Math.atan2(vy, vx));
    this.noise(x, y, this.rules.wreckNoise * (isle ? 1.5 : 1));
    if (Object.hasOwn(this.content.loot, "bag") && this.rng() < this.rules.wreckCash) this.addLoot("bag", x, y, 0, Math.max(1, Math.round(this.lootDef("bag").value / 2)));
  }
  puddle(x: number, y: number): void { const b = new Bit(); Object.assign(b, { kind: "water", x, y, r: 0.85 }); this.state.bits.set(`b${++this.made}`, b); }

  private fly(id: string, l: Loot, t: Thing, dt: number): void {
    const b = t.body, f = t.flight!, g = this.ground, own = this.state.players.get(f.by);
    f.t -= dt;
    b.x += b.vx * dt; b.y += b.vy * dt; b.a += dt * 7;
    const fast = Math.hypot(b.vx, b.vy);
    let hard = 0;
    if (g.tall(b.x, b.y)) { b.x -= b.vx * dt; b.y -= b.vy * dt; b.vx *= -0.25; b.vy *= -0.25; f.t = Math.min(f.t, 0.12); hard = 4; }
    for (let i = 0; i < this.state.cars.length; i++) if (own && i === own.team - 1 && !this.state.cars[i].gone && g.gap(i, b.x, b.y) < 0.5) { l.x = b.x; l.y = b.y; return this.stow(i, id); }
    for (const [k, p] of this.people()) {
      if (k === f.by || Math.hypot(p.x - b.x, p.y - b.y) > 0.75) continue;
      const mate = own && p.team === own.team && this.stage !== "chase";
      if (mate && !p.hold && !p.fixed && !p.stun) { t.flight = null; l.state = LIE; this.grab(k, p, id); return this.fx("catch", k, p.x, p.y); }
      if (!mate && fast > 3 && !p.fixed) { this.shove(k, p, Math.atan2(b.vy, b.vx), 6); b.vx *= -0.2; b.vy *= -0.2; hard = 3; f.t = Math.min(f.t, 0.1); }
    }
    if (fast > 3 && this.guards.bonk(b.x, b.y, 0.7)) { b.vx *= -0.2; b.vy *= -0.2; f.t = Math.min(f.t, 0.1); hard = 3; }
    if (f.t > 0) { if (hard) { this.hurt(id, hard); } return; }
    t.flight = null; l.state = LIE;
    const at = g.near(b.x, b.y);
    b.x = at.x; b.y = at.y; b.vx = b.vy = 0;
    this.hurt(id, 3);
  }
  /** Walks after whoever is close, people and guards, and bites. */
  private goose(id: string, l: Loot, t: Thing, dt: number): void {
    const b = t.body;
    t.next -= dt;
    let best: { x: number; y: number } | null = null, near = 5;
    for (const [, p] of this.people()) { const d = Math.hypot(p.x - b.x, p.y - b.y); if (d < near && !p.fixed && p.safe <= 0) { near = d; best = p; } }
    for (const q of this.state.guards) { const d = Math.hypot(q.x - b.x, q.y - b.y); if (d < near) { near = d; best = q; } }
    if (!best || t.next > 1.6) return;
    b.a = Math.atan2(best.y - b.y, best.x - b.x);
    const x = b.x + Math.cos(b.a) * 2.7 * dt, y = b.y + Math.sin(b.a) * 2.7 * dt;
    if (this.ground.clear(x, b.y, 0.25)) b.x = x;
    if (this.ground.clear(b.x, y, 0.25)) b.y = y;
    if (near > 0.6 || t.next > 0) return;
    t.next = 3.4;
    this.fx("bite", id, b.x, b.y);
    this.noise(b.x, b.y, 4);
    for (const [k, p] of this.people()) if (p === best) return this.shove(k, p, b.a, 6);
    this.guards.bonk(b.x, b.y, 0.8);
  }

  // ---------------------------------------------------------------- what people do

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m) return;
    dt *= this.state.slow;
    const { a, b, c } = m.was, dashing = p.dashT > 0;
    m.cmd = { mx: cmd.mx, my: cmd.my, a: cmd.a, b: cmd.b, c: cmd.c };
    m.was = { a: cmd.a, b: cmd.b, c: cmd.c };
    if (!p.inGame || !p.alive) return;
    // A sneeze or the end of the music blows you off a piano.
    if (p.fixed && p.hold && Math.hypot(p.vx, p.vy) > 2) this.letGo(id);
    const world = this.moveWorld(), throws = this.running && cmd.b && !b && p.full;
    stepPlayer(p, cmd, world, dt);
    if (!dashing && p.dashT > 0) m.hit.clear();
    if (!this.running) return;
    if (p.cuffs > 0) { if ((cmd.a && !a) || (cmd.b && !b) || (cmd.c && !c)) { m.wriggled = true; p.cuffs = Math.max(0, p.cuffs - this.rules.wriggle); this.fx("wriggle", id, p.x, p.y); } return; }
    if (cmd.c && !c) {
      // Getting out must never share a button with boarding or defending.
      if (p.seat && this.state.cars[p.seat - 1].gone) this.getaway.openGate(id, p);
      else if (this.stage === "alarm" && p.seat) { this.getaway.leave(id, p); return; }
      else if (this.stage === "chase" && p.left) { if (p.shortcut) this.getaway.cutAhead(id, p); }
      else if (!p.bumper) this.whistle(id, p);
    }
    if (m.task?.what === "pull" && !cmd.a) { m.task = null; p.busy = 0; p.pulls = p.row = 0; }
    if (cmd.a && p.stun <= 0) {
      if (this.stage === "chase" && this.getaway.rejoining(p)) this.getaway.cling(id, p);
      else if (!a) this.act(id, p, m);
      else if (this.stage === "alarm" && !p.seat && !m.task && p.can === "pull") {
        // Keep holding through a kick. Never trigger a different action when you get back.
        const o = this.offer(id, p);
        if (o.what === "pull") m.task = { what: "pull", n: o.n, t: 0, need: 1 };
      }
    }
    if (cmd.b && !b && p.seat) this.getaway.defend(id, p);
    if (throws && p.hold && p.stun <= 0) { if (this.isBig(this.state.loot.get(p.hold)!)) this.heave(id, p); else this.toss(id, p); }
    if (p.dashT > 0) this.dashHits(id, p, m);
    if (m.task && ((Math.hypot(cmd.mx, cmd.my) > 0.3 && this.walksOff(p, m.task, cmd)) || p.stun > 0 || p.hold)) { m.task = null; p.busy = 0; }
  }
  /** Pulling goes on until you walk away from the car, because everybody leans on the stick then. */
  private walksOff(p: Player, t: NonNullable<Meta["task"]>, cmd: Command): boolean {
    if (t.what !== "pull" && t.what !== "steal") return true;
    const c = this.ground.place.cars[t.n], flat = c.side % 2 === 0, dx = flat ? 0 : c.x - p.x, dy = flat ? c.y - p.y : 0, d = Math.hypot(dx, dy) || 1;
    return (cmd.mx * dx + cmd.my * dy) / d < -0.35 || this.ground.gap(t.n, p.x, p.y) > (t.what === "steal" ? 1.15 : this.doorReach);
  }
  private lumps: Lump[] = [];
  private wet: { x: number; y: number; r: number }[] = [];
  moveWorld(): MoveWorld { const s = this.state; return { rules: this.rules, frozen: s.phase === "countdown" || (s.phase === "playing" && (s.stage === "plan" || s.stage === "door")), solid: this.ground.solid, lumps: this.lumps, wet: this.wet }; }

  /** What the first button does for this person right now, and with what. */
  offer(id: string, p: Player): { what: string; n: number; loot: string } {
    const s = this.state, g = this.ground, R = this.rules, none = { what: "", n: 0, loot: "" }, late = this.stage === "alarm";
    if (p.cuffs > 0) return { ...none, what: "wriggle" };
    if ((p.seat || p.bumper) && s.cars[(p.seat || p.bumper) - 1].escaped) return none;
    if (p.seat) {
      const car = s.cars[p.seat - 1];
      if (car.gone) return { ...none, what: car.duo && car.driver === id && this.getaway.inside(p.seat).length > 1 ? "switch" : "junk" };
      return { ...none, what: car.duo ? "cover" : "hold" };
    }
    if (p.bumper) return { ...none, what: "brace" };
    if (this.stage === "chase") {
      if (this.getaway.rejoining(p)) return { ...none, what: "climb" };
      return this.getaway.behind(p) >= 0 ? { ...none, what: "cling" } : { ...none, what: "cone" };
    }
    const cars = s.cars.map((c, n) => ({ c, n, gap: g.gap(n, p.x, p.y) })).filter(o => !o.c.gone).sort((x, y) => x.gap - y.gap);
    const car = cars.find(o => o.gap < 1.15);
    const door = g.place.doors.findIndex((d, n) => (s.locks[n] ?? 0) > 0 && !this.swings.has(n) && Math.hypot(doorAt(d).x - p.x, doorAt(d).y - p.y) < 1.5);
    const master = s.cars[p.team - 1]?.hasKey;
    if (p.hold && master && door >= 0) return { ...none, what: "unlock", n: door };
    if (p.hold) return car && car.n !== p.team - 1 && !this.things.get(p.hold)?.stolen && !this.isBig(s.loot.get(p.hold)!) ? { ...none, what: "give", n: car.n } : { ...none, what: "drop" };
    for (const [, q] of this.people()) if (q !== p && q.cuffs > 0 && Math.hypot(q.x - p.x, q.y - p.y) < 1.4) return { ...none, what: "free" };
    if (late) {
      const home = p.team - 1;
      if (this.getaway.pickup(p, home) && g.gap(home, p.x, p.y) < this.doorReach) return { ...none, n: home, what: "zip" };
      const ride = cars.find(o => o.gap < this.doorReach && canBoard(s, p, o.n + 1));
      if (ride && this.getaway.inside(ride.n + 1).length < ride.c.seats) return { ...none, n: ride.n, what: "sit" };
      if (ride && !ride.c.duo) return { ...none, n: ride.n, what: "pull" };
    }
    let best = "", near = R.reach;
    for (const [k, l] of s.loot) {
      if (l.state === FLY || (l.state === HELD && !this.isBig(l))) continue;
      const b = this.things.get(k)!.body, c = Math.cos(b.a), v = Math.sin(b.a), dx = p.x - b.x, dy = p.y - b.y, d = Math.hypot(Math.max(0, Math.abs(dx * c + dy * v) - b.long), Math.max(0, Math.abs(dy * c - dx * v) - b.wide)) - (Math.cos(Math.atan2(-dy, -dx) - p.aim) > 0.5 ? 0.25 : 0);
      // Not through a wall.
      if (d < near && g.sees(p.x, p.y, b.x, b.y)) { near = d; best = k; }
    }
    // A lock in front of you goes before what lies next to it.
    const at = door >= 0 ? doorAt(g.place.doors[door]) : p;
    if (best && (door < 0 || Math.cos(Math.atan2(at.y - p.y, at.x - p.x) - p.aim) < 0.55)) return { ...none, what: "grab", loot: best };
    if (door >= 0) return { ...none, what: master ? "unlock" : "open", n: door };
    if (car && car.n !== p.team - 1 && car.c.things > 0 && car.c.beep <= 0) return { ...none, what: "steal", n: car.n };
    if (s.phone <= 0 && Math.hypot(g.place.phone.x - p.x, g.place.phone.y - p.y) < 1.2) return { ...none, what: "phone" };
    if (s.dark <= 0 && Math.hypot(g.place.fuse.x - p.x, g.place.fuse.y - p.y) < 1.2) return { ...none, what: "fuse" };
    return none;
  }
  private act(id: string, p: Player, m: Meta): void {
    const o = this.offer(id, p), R = this.rules, start = (what: NonNullable<Meta["task"]>["what"], need: number) => { if (m.task?.what !== what || m.task.n !== o.n) m.task = { what, n: o.n, t: 0, need }; };
    if (o.what === "grab") this.grab(id, p, o.loot);
    else if (o.what === "drop") this.letGo(id);
    else if (o.what === "give") {
      const l = this.state.loot.get(p.hold)!, tip = l.value * R.tip;
      m.tips += tip; p.take += tip;
      this.say(p, `+$${Math.round(tip)}k for you`, true, id);
      this.stow(o.n, p.hold);
    } else if (o.what === "free") {
      for (const [k, q] of this.people()) if (q !== p && q.cuffs > 0 && Math.hypot(q.x - p.x, q.y - p.y) < 1.4) { this.uncuff(k, q); break; }
    } else if (o.what === "brace") this.getaway.guard(id, p);
    else if (o.what === "switch") this.getaway.switchLane(p);
    else if (o.what === "cover" && p.whistleCd <= 0) {
      this.whistle(id, p);
      for (const [k, q] of this.people()) if (q.team === p.team && !q.seat) {
        if (q.cuffs > 0) this.uncuff(k, q);
        q.safe = Math.max(q.safe, R.cover);
        this.fx("cover", k, q.x, q.y, p.seat);
      }
    }
    else if (o.what === "junk") this.getaway.junk(id, p);
    else if (o.what === "sit" || o.what === "zip") this.getaway.sit(id, p, o.n + 1);
    else if (o.what === "cling") this.getaway.cling(id, p);
    else if (o.what === "cone") this.getaway.throwCone(id, p);
    else if (o.what === "pull") start("pull", 1);
    else if (o.what === "unlock") this.pick(o.n, 100);
    else if (o.what === "open") start("open", 1);
    else if (o.what === "steal" && m.task?.what !== "steal") { start("steal", R.stealTime); this.fx("steal", String(o.n + 1), p.x, p.y, 0); }
    else if (o.what === "phone") start("phone", R.phoneTime);
    else if (o.what === "fuse") start("fuse", R.fuseTime);
  }

  private stepPeople(dt: number): void {
    const s = this.state;
    this.beat++;
    for (const [i, [id, p]] of this.people().entries()) {
      const m = this.meta.get(id)!;
      const car = s.cars[p.team - 1];
      if (car && car.keyX >= 0 && !car.hasKey && !p.seat && !p.cuffs && !p.stun && this.stage !== "chase" &&
          Math.hypot(car.keyX - p.x, car.keyY - p.y) <= this.rules.keyReach && this.ground.sees(p.x, p.y, car.keyX, car.keyY) && s.locks.some(n => n > 0)) {
        car.hasKey = true;
        this.fx("master", id, car.keyX, car.keyY, p.team);
      }
      p.guard = Math.max(0, p.guard - dt);
      p.safe = Math.max(0, p.safe - dt);
      p.whistleCd = Math.max(0, p.whistleCd - dt);
      if (p.cuffs > 0 && !m.wriggled) p.cuffs = Math.max(0, p.cuffs - dt); else if (p.cuffs > 0) p.cuffs = Math.max(0, p.cuffs - dt * 0.6);
      if (p.fixed && p.cuffs <= 0 && !p.hold && !p.seat && !p.bumper) {
        // Whoever only waited is brought to the street.
        if (!m.wriggled) { const at = this.ground.near(...xy(this.ground.dock(p.team - 1))); p.x = at.x; p.y = at.y; }
        this.uncuff(id, p);
      }
      const l = p.hold ? s.loot.get(p.hold) : undefined;
      p.pace = l && !this.isBig(l) ? this.lootDef(l.kind).pace : m.task?.what === "pull" ? 0.15 : 1;
      if (m.task?.what !== "pull") p.pulls = p.row = 0;
      p.fixed = p.cuffs > 0 || p.seat > 0 || p.bumper > 0 || (!!l && this.isBig(l));
      p.full = !!l;
      const t = m.task;
      if (t) this.work(id, p, m, t, dt);
      if (!m.task) p.busy = 0;
      // Only for the button, so not in every step.
      if ((this.beat + i) % 3 === 0) {
        p.can = this.offer(id, p).what;
        p.shortcut = p.left && this.stage === "chase" && this.getaway.shortcut(id, p) >= 0;
      }
    }
  }
  private work(id: string, p: Player, m: Meta, t: NonNullable<Meta["task"]>, dt: number): void {
    const s = this.state, R = this.rules, g = this.ground, o = this.offer(id, p);
    if (t.what === "open" && o.what === "unlock" && o.n === t.n) { m.task = null; return this.pick(t.n, 100); }
    if (t.what === "pull" && o.what === "sit" && o.n === t.n) return this.getaway.sit(id, p, t.n + 1);
    if (o.what !== t.what || o.n !== t.n) { m.task = null; return; }
    if (t.what === "open") {
      const d = g.place.doors[t.n], left = s.locks[t.n];
      t.t += dt * 100 / (d.kind === DOOR.VAULT ? R.vaultTime : R.lockTime);
      if (t.t >= 1) { const n = Math.floor(t.t); t.t -= n; this.pick(t.n, n); }
      p.busy = Math.min(1, 1 - (left - t.t) / 100);
      return;
    }
    t.t += dt;
    // See getaway.ts: everybody who pulls works on the same person.
    if (t.what === "pull") { const c = g.place.cars[t.n]; p.aim = c.side % 2 === 0 ? Math.atan2(c.y - p.y, 0) : Math.atan2(0, c.x - p.x); return; }
    p.busy = Math.min(1, t.t / Math.max(0.01, t.need));
    if (t.t < t.need) return;
    m.task = null;
    if (t.what === "steal") {
      const all = this.stock[t.n], i = this.haul(t.n);
      if (!i) return;
      this.noise(p.x, p.y, R.stealNoise);
      s.cars[t.n].beep = R.beep;
      all.splice(all.indexOf(i), 1);
      this.count(t.n);
      const big = this.lootDef(i.kind).people > 1, at = big ? g.dock(t.n) : p, loot = this.addLoot(i.kind, at.x, at.y, t.n % 2 ? Math.PI / 2 : 0, i.value), b = this.things.get(loot)!.body;
      if (big && !fits(b, g.solid)) { const n = g.dock(t.n, 0); b.x = n.x; b.y = n.y; stepBody(b, g.solid, 0.001); }
      // A stolen item is never a fresh delivery for a tip, even if passed to somebody else.
      this.things.get(loot)!.stolen = true;
      if (i.prize) { s.got = 0; s.loot.get(loot)!.prize = true; }
      if (this.lootDef(i.kind).trick === "sleeper") s.loot.get(loot)!.awake = true;
      this.grab(id, p, loot);
      this.say(g.place.cars[t.n], `-$${Math.round(i.value)}k`, false);
      this.fx("steal", String(t.n + 1), p.x, p.y, 1);
    } else if (t.what === "phone") {
      s.phone = R.phoneWait;
      this.fx("phone", id, p.x, p.y, this.guards.call(p));
    } else if (t.what === "fuse") { s.dark = R.darkTime; this.fx("dark", id, p.x, p.y); }
  }
  /** Vaults that are opening: seconds until you can walk in. */
  private swings = new Map<number, number>();
  private pick(door: number, by: number): void {
    const s = this.state;
    if (!s.locks[door] || this.swings.has(door)) return;
    s.locks[door] = Math.max(0, s.locks[door] - by);
    if (s.locks[door] > 0) return;
    const at = doorAt(this.ground.place.doors[door]);
    // The door of the vault is heavy: everybody has to wait and look.
    if (this.ground.place.doors[door].kind === DOOR.VAULT) { s.locks[door] = 1; this.swings.set(door, this.rules.vaultSwing); } else this.refresh();
    this.fx("open", String(door), at.x, at.y, this.ground.place.doors[door].kind);
  }

  cuff(id: string, p: Player): void {
    const m = this.meta.get(id)!;
    this.letGo(id);
    p.cuffs = this.rules.cuffs; p.fixed = true; p.busy = 0; p.dashT = 0; p.falls++;
    m.task = null; m.wriggled = false;
    this.fx("caught", id, p.x, p.y);
  }
  private uncuff(id: string, p: Player): void { p.cuffs = 0; p.fixed = false; p.safe = 2.6; this.fx("free", id, p.x, p.y); }
  whistle(id: string, p: Player): void {
    if (p.whistleCd > 0 || p.cuffs > 0) return;
    p.whistleCd = this.rules.whistleWait;
    // Next to something heavy it means: come and help.
    const l = this.isBigNear(p);
    this.fx("whistle", id, p.x, p.y, p.seat ? 1 : l ? 2 : 0);
    if (l) for (const [k, q] of this.people()) if (q.bot && k !== id && q.team === p.team && !q.hold && !q.seat && q.cuffs <= 0) Object.assign(this.meta.get(k)!.brain, { goal: "help", loot: l, next: 3 });
    if (this.stage !== "chase") this.guards.whistle(p, this.rules.whistleRange);
  }
  /** Something heavy within reach that needs more hands. */
  private isBigNear(p: Player): string {
    if (this.stage !== "quiet" && this.stage !== "alarm") return "";
    for (const [k, l] of this.state.loot) if (this.isBig(l) && Math.hypot(l.x - p.x, l.y - p.y) < 2.3 && this.carriers(k).length < this.lootDef(l.kind).people) return k;
    return "";
  }
  /** Pushes somebody over: whatever he was doing stops, and what he had in his hands falls. */
  shove(id: string, p: Player, a: number, power: number): void {
    const m = this.meta.get(id)!;
    if (p.seat || p.cuffs > 0) return;
    if (p.bumper) this.getaway.fall(id, p);
    if (p.hold) this.letGo(id);
    m.task = null; p.busy = 0; p.pulls = p.row = 0;
    p.stun = Math.max(p.stun, 0.55); p.dashT = 0;
    p.vx = Math.cos(a) * power; p.vy = Math.sin(a) * power;
    this.fx("shove", id, p.x, p.y, 0, a);
  }
  private dashHits(id: string, p: Player, m: Meta): void {
    for (const [k, q] of this.people()) {
      if (q === p || m.hit.has(q) || Math.hypot(q.x - p.x, q.y - p.y) > 0.85) continue;
      m.hit.add(q);
      // Your own crew only stumbles, until there are too few seats.
      if (q.team === p.team && this.state.cars[p.team - 1]?.duo) continue;
      if (q.team === p.team && this.stage === "quiet") { if (!q.fixed) { q.vx += p.dashX * 3; q.vy += p.dashY * 3; } continue; }
      if (q.safe > 0 && q.cuffs <= 0 && this.stage === "quiet") continue;
      this.shove(k, q, Math.atan2(p.dashY, p.dashX), 7);
    }
    const desk = this.ground.desk(p.x + p.dashX * 0.6, p.y + p.dashY * 0.6);
    if (desk >= 0) this.smash(desk, p.dashX, p.dashY);
    if (this.guards.bonk(p.x, p.y, 0.95)) { p.safe = Math.max(p.safe, 0.6); p.dashT = Math.min(p.dashT, 0.03); }
    const door = this.ground.place.doors.findIndex((d, n) => (this.state.locks[n] ?? 0) > 0 && Math.hypot(doorAt(d).x - p.x, doorAt(d).y - p.y) < 1.45 && (d.flat ? Math.abs(doorAt(d).y - p.y) : Math.abs(doorAt(d).x - p.x)) < 0.95);
    if (door >= 0 && !m.hit.has(door)) {
      m.hit.add(door);
      const vault = this.ground.place.doors[door].kind === DOOR.VAULT, at = doorAt(this.ground.place.doors[door]);
      this.fx("ram", String(door), at.x, at.y);
      this.noise(at.x, at.y, vault ? 12 : 9);
      this.pick(door, Math.ceil(100 / this.rules.ram / (vault ? 3 : 1)));
    }
  }

  // ---------------------------------------------------------------- time

  tick(dt: number): void {
    const s = this.state;
    this.lumps = [];
    for (const [id, l] of s.loot) if (l.state === LIE && this.isBig(l)) this.lumps.push(this.things.get(id)!.body);
    this.wet = [...s.bits.values()].filter((b) => b.kind === "water");
    if (s.phase === "playing" && s.botMode !== "still") {
      const list = [...this.meta], turn = (this.flip = !this.flip) ? list : list.reverse();
      for (const [id, m] of turn) { const p = s.players.get(id); if (p?.bot && p.inGame) this.apply(id, this.running ? botThink(this, id, p, m.brain, dt) : IDLE, dt); }
    }
    if (s.phase === "playing") this.step(dt * s.slow);
    this.stepPhase(dt);
  }
  private step(dt: number): void {
    const s = this.state, mode = this.mode, before = Math.ceil(s.clock);
    if (this.stage !== "plan") this.now += dt;
    s.clock = Math.max(0, s.clock - dt);
    if (this.running) {
      for (const c of s.cars) c.beep = Math.max(0, c.beep - dt);
      s.dark = Math.max(0, s.dark - dt); s.phone = Math.max(0, s.phone - dt);
      if (this.stage === "quiet") s.heat = Math.max(0, s.heat - this.rules.calm * dt / this.rules.alarmAt);
      this.stepLoot(dt);
      for (const [n, t] of this.swings) if (t > dt) this.swings.set(n, t - dt); else { this.swings.delete(n); s.locks[n] = 0; this.refresh(); }
      this.guards.step(dt);
      this.getaway.step(dt);
      this.stepPeople(dt);
      if (this.stage !== "chase" && s.clock > 0 && s.clock < 10 && Math.ceil(s.clock) !== before) this.fx("tick", "", 0, 0, Math.ceil(s.clock));
      if (this.stage === "quiet" && s.heat > 0.99) s.clock = 0;
      if (this.stage === "alarm") {
        // A safe crew can leave promptly. Getting out to switch jobs restores only the time still owed.
        const allIn = this.people().every(([, p]) => p.seat);
        if (allIn && s.clock > this.rules.boarded) {
          this.deadline = this.now + s.clock;
          s.clock = this.rules.boarded;
        } else if (!allIn && this.deadline) {
          s.clock = Math.max(s.clock, this.deadline - this.now);
          this.deadline = 0;
        }
        if (!allIn && !this.rushed && [...s.cars].every((c, i) => this.getaway.inside(i + 1).length >= c.seats)) {
          this.rushed = true;
          if (s.clock > this.rules.rush) { s.clock = this.rules.rush; this.fx("full", "", 0, 0); }
        }
        s.slow = !allIn && s.clock < this.rules.slowAt && s.clock > 0 ? this.rules.slow : 1;
      }
    }
    // Somebody else may have decided how long this can take.
    if (mode.timeLimit > 0 && s.timer > mode.timeLimit - 0.5 && this.stage !== "tally") { if (this.stage !== "chase") this.getaway.go(); s.slow = 1; this.tally(); this.over = true; }
    if (s.clock > 0) return;
    if (this.stage === "plan") { s.stage = "quiet"; s.clock = mode.quiet; }
    else if (this.stage === "quiet") this.alarm();
    else if (this.stage === "alarm" && !s.cars.some(c => c.gone) && mode.door > 0) {
      s.stage = "door"; s.clock = mode.door; s.slow = 1;
      for (const [id, p] of this.people()) { const m = this.meta.get(id)!; m.task = null; p.busy = 0; p.pulls = p.row = 0; p.can = ""; p.end = p.seat ? "seat" : "left"; }
      for (const c of s.cars) { c.who = ""; c.tug = 0; }
      this.fx("shut", "", 0, 0);
    } else if (this.stage === "door" || this.stage === "alarm") {
      s.slow = 1; s.stage = "chase"; s.clock = this.getaway.go() ? mode.chase : 0.5;
    }
    else if (this.stage === "chase") this.tally();
    else if (s.heist >= Math.floor(mode.heists) || (mode.timeLimit > 0 && s.timer > mode.timeLimit - 1)) this.over = true;
    else this.startHeist(s.heist + 1);
  }
  alarm(): void {
    const s = this.state;
    this.deadline = 0;
    s.stage = "alarm"; s.clock = this.mode.getaway; s.heat = 1;
    this.crew = [...s.cars].map((_, i) => Math.max(1, this.people().filter(([, p]) => p.team === i + 1).length));
    [...s.cars].forEach((c, i) => { c.seats = seatsFor(this.crew[i]); c.duo = this.crew[i] === 2; });
    this.guards.alarm();
    this.fx("alarm", "", this.ground.place.w / 2, this.ground.place.h / 2);
  }
  /** What everybody gets. */
  private tally(): void {
    const s = this.state, R = this.rules;
    s.stage = "tally"; s.clock = this.mode.tally;
    [...s.cars].forEach((c, i) => {
      if (!c.gone) return;
      const share = c.total / this.crew[i];
      for (const [, p] of this.people()) {
        if (p.seat === i + 1) p.cut = share;
        else if (p.bumper === i + 1) p.cut = share * R.bumperShare;
        else if (p.team === i + 1 && !p.seat && !p.bumper) p.cut = share * R.leftShare;
      }
      for (const item of this.stock[i]) for (const [id, part] of item.by) {
        const p = s.players.get(id);
        if (p) p.bonus += item.value * part * R.carryShare * (p.seat || p.bumper ? 1 : R.leftCarry);
      }
    });
    for (const [id, p] of s.players) {
      if (!p.inGame) continue;
      this.letGo(id, true);
      p.take += p.cut + p.bonus;
      p.end = p.seat ? "seat" : p.bumper ? "bumper" : "left";
      p.kos = Math.min(65535, p.kos + Math.round(p.take));
      p.can = ""; p.cuffs = 0;
    }
    this.fx("tally", "", 0, 0, s.heist);
  }

  /** Everybody in order: most money, then the best seat, then whoever was caught least. */
  ranking(): [string, Player][] { return [...this.state.players].filter(([, p]) => p.inGame).sort((a, b) => better(a[1], b[1])); }
  protected override forced(): string | undefined { return this.over ? this.ranking()[0]?.[0] ?? "" : ""; }
  protected override result(): MatchResult {
    const r = super.result(), all = this.ranking();
    // Two people share a place only when nothing at all is different.
    for (const p of r.players) { const me = this.state.players.get(p.id)!; p.place = 1 + all.filter(([, q]) => better(q, me) < 0).length; }
    r.players.sort((a, b) => a.place - b.place);
    return r;
  }
}
const xy = (p: { x: number; y: number }): [number, number] => [p.x, p.y];
export const crewName = (team: number): string => `${TEAM_NAMES[team] ?? ""} crew`;

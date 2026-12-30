import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import { Slot } from "../../core/shared/schema.ts";
import { botThink, cruise, newBrain, straightOf, type Brain } from "./bots.ts";
import { touch } from "./contact.ts";
import { cupOf, levelAt } from "./cups.ts";
import { hitCar, lapAt, put, speedOf, stepCar, type Road } from "./drive.ts";
import { Items } from "./items.ts";
import { defaultContent } from "./library.ts";
import { Order } from "./order.ts";
import { Player, RaceState, type Command, type Fx } from "./schema.ts";
import { MAX_RACES, pointsFor, type BotDef, type Content } from "./spec.ts";
import { trackOf, type Track } from "./track.ts";
import { TRACKS } from "./tracks/index.ts";

interface PlayerMeta extends MatchMeta {
  brain: Brain | null;
  boost: boolean; item: boolean;
  /** Seconds since the boost key went down, to see who jumped the lights. */
  pressed: number;
  /** Seconds between the lights and the boost. Below 0: too early. */
  react: number;
  /** Places in the races of this match so far. */
  places: number[];
  /** Pushes that everybody has seen already do not need a sound again. */
  bumped: number;
  /** Seconds of the race until which nobody can shove this one. */
  shoved: number;
}
/** One more light every this many seconds. */
const LIGHT = 0.5;
/** Boosting this soon after the lights is a perfect start, or a good one. */
export const PERFECT = 0.22, GOOD = 0.5;
/** Metres per second that somebody drives a whole race, stops and corners included. Only to see how many laps fit in a round of another game. */
const CRUISE = 47;
/** A press this shortly before the lights go out is too early. */
const EARLY = 0.5;
/** How fast a car goes whose driver is away for a moment, in metres per second. */
const AWAY = 38;

/** The authoritative game. It has no networking or rendering, so tests can run it directly. */
export class RaceSim extends Match<Player, Content, PlayerMeta> {
  readonly state = new RaceState();
  content: Content;
  readonly rng: () => number;
  readonly emit: (fx: Fx) => void;
  track!: Track;
  ranks!: Order;
  readonly items: Items;
  /** Who starts where, the first one in front. */
  grid: string[] = [];
  /** Drivers who asked to join while the last finisher still sees the flag. */
  private arriving = new Set<string>();
  private hold = 1; private winner = ""; private world: Road;
  /** Where everybody was a moment ago, for the law that swaps people. */
  private spots = new Map<string, { x: number; y: number; far: number; lapFrom: number; car: object }>();
  readonly law: LawHooks = {
    push: () => 5,
    rank: (id) => [-(this.state.players.get(id)?.place ?? 99)],
    left: () => { const first = this.ranks.runs.get(this.ranks.list[0]); return this.state.stage === "race" && first ? (this.ranks.goal - first.far) / CRUISE : 0; },
    calm: () => this.state.stage === "race" && this.ranks.time > 5,
    free: (id) => { const p = this.state.players.get(id); return !!p && !p.time && !p.back; },
    // You get everything of that place: the road, the speed and the laps.
    moved: (id) => {
      const p = this.state.players.get(id)!, r = this.ranks.runs.get(id), at = [...this.spots.values()].find((o) => o.x === p.x && o.y === p.y);
      if (!r || !at) return;
      Object.assign(p, at.car, { drift: 0, spark: 0, yaw: 0, ghost: 1.5 }); p.far = r.far = at.far; r.last = lapAt(this.track, p); r.lapFrom = r.sectorFrom = at.lapFrom; r.sector = Math.max(0, Math.floor((at.far / this.track.length) * 3));
    },
  };

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.items = new Items(this);
    const sim = this;
    this.world = { get track() { return sim.track; }, get rules() { return sim.content.drive.main; }, car: Object.values(this.content.classes)[0], frozen: false, draft: 0, wing: false, slow: 1, help: 0, use: 1 };
    this.contentChanged();
    this.startMatch();
  }

  // ---------------------------------------------------------------- lookups

  tvCue(): TVCue | undefined {
    const s = this.state;
    if (s.stage === "table" || s.stage === "intro") return "break";
    if (s.stage === "flag") return s.left <= 15 ? "finish" : "action";
    if (s.stage !== "race") return;
    const first = s.players.get(this.ranks.list[0]), second = s.players.get(this.ranks.list[1]);
    if (!first || first.lap < s.laps || first.far <= 0) return;
    // A car parked before the line must not hold the TV indefinitely.
    if (!first.back && this.ranks.goal - first.far < Math.min(CRUISE, speedOf(first)) * 15) return "finish";
    if (second && second.gap < 1) return "action";
  }

  get rules() { return this.content.world.main; }
  /** Nobody may drive yet. */
  get frozen(): boolean { const s = this.state; return s.phase === "countdown" || (s.phase === "playing" && (s.stage === "intro" || s.stage === "lights")); }
  /** Is there a race that counts right now? */
  get racing(): boolean { const s = this.state; return s.phase === "playing" && (s.stage === "race" || s.stage === "flag"); }
  active(p: Player): boolean { return p.inGame; }
  skillOf(_p: Player): BotDef { return this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0]; }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }
  /** The level of a race: the chosen one, or in a Grand Prix the tracks of its cup in their order. */
  levelOf(race: number): string { return levelAt(this.content.levels, this.state.level, race, this.state.races); }

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string, bot: boolean): PlayerMeta { return { respawnIn: 0, nextClass: cls, brain: bot ? newBrain(this.rng) : null, boost: false, item: false, pressed: 9, react: 0, places: [], bumped: 0, shoved: 0 }; }

  // ---------------------------------------------------------------- races

  loadLevel(): void {
    const s = this.state;
    s.race = 0; s.races = Math.max(1, Math.min(MAX_RACES, Math.floor(this.mode.races)));
    this.winner = ""; this.arriving.clear();
    for (const m of this.meta.values()) m.places = [];
    this.grid = [...s.players].filter(([, p]) => p.inGame).map(([id]) => id);
    for (let i = this.grid.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [this.grid[i], this.grid[j]] = [this.grid[j], this.grid[i]]; }
    this.prepare();
  }
  /** Gets everything ready for race number `state.race`. */
  private prepare(): void {
    const s = this.state;
    s.track = this.levelOf(s.race);
    const level = this.content.levels[s.track];
    this.track = trackOf(TRACKS[level.track as keyof typeof TRACKS] ?? Object.values(TRACKS)[0]);
    s.laps = Math.max(1, Math.min(50, Math.round(level.laps * this.mode.lapsScale)));
    // A round of another game has its own length.
    if (this.single && this.mode.timeLimit > 0) s.laps = Math.max(1, Math.min(s.laps, Math.round((this.mode.timeLimit - 10) / (this.track.length / CRUISE))));
    for (const p of s.players.values()) { p.came = 0; p.time = 0; }
    s.clock = s.left = s.lights = s.record = 0; s.recordBy = ""; s.final = false; s.stage = "lights";
    this.hold = this.rules.lightsHold + this.rng() * this.rules.lightsMore;
    this.ranks = new Order(this);
    this.items.reset();
  }
  override removePlayer(id: string): void { super.removePlayer(id); this.gone(id, true); }
  override leaveMatch(id: string): void { this.arriving.delete(id); const was = this.state.players.get(id)?.inGame; super.leaveMatch(id); if (was && !this.state.players.get(id)?.inGame) this.gone(id, false); }
  /** Nothing in the race waits for somebody who is not there, or drives after them. */
  private gone(id: string, all: boolean): void {
    this.ranks?.drop(id, all); this.items?.forget(id);
    if (all) { this.arriving.delete(id); this.grid = this.grid?.filter((o) => o !== id) ?? []; this.spots?.delete(id); }
  }
  /** On the grid, or behind everybody for whoever comes in halfway. */
  spawn(id: string): void {
    const s = this.state, p = s.players.get(id), m = this.meta.get(id);
    if (!p || !m) return;
    // Returning from the menu after points were awarded must keep the result until the next grid.
    if (s.stage === "table" && p.came) { p.alive = true; return; }
    const live = this.racing && this.ranks.time > 0, was = live ? this.ranks.runs.get(id) : undefined;
    // After everyone crossed the line, spawning behind the last car would start beyond the finish.
    if (s.stage === "flag" && !was && this.ranks.list.every((o) => s.players.get(o)?.time)) {
      p.inGame = false; this.arriving.add(id); return;
    }
    let s0: number, far: number, lat: number;
    if (live) {
      const last = this.ranks.list.filter((o) => o !== id && this.ranks.runs.has(o)).at(-1);
      far = (last ? this.ranks.run(last).far : 0) - 12; lat = 0;
      // Sitting out for a moment never brings you further.
      if (was) far = was.finished ? was.far : Math.min(was.far, last ? far : Infinity);
      s0 = far;
    } else {
      if (!this.grid.includes(id)) this.grid.push(id);
      const n = this.grid.indexOf(id); far = s0 = -7 - n * 6.5; lat = n % 2 ? 3 : -3;
    }
    const R = this.content.drive.main;
    p.alive = true;
    // Computer players got a car of their own when they came in.
    if (p.cls !== m.nextClass) this.equip(p, m.nextClass);
    const keeps = was ? { power: Math.min(p.power, R.startCharge), best: p.best, time: p.time } : {};
    Object.assign(p, { power: R.startCharge, surge: 0, safe: 0, ghost: live ? R.ghostTime * 1.5 : 0, held: false, bog: 0, draft: 0, wing: false, slow: 1, help: 0, lap: 1, gap: 0, ahead: 0, lapTime: 0, best: 0, time: 0, item: "", roll: 0, bag: 0, place: 0, tow: 0, came: 0 }, keeps);
    put(p, this.track, s0, lat, live ? R.backSpeed : 0);
    m.boost = m.item = false; m.pressed = 9; m.shoved = m.bumped = 0; if (!was) m.react = 0;
    if (p.bot) m.brain = newBrain(this.rng, m.brain);
    this.ranks.add(id, p, far);
    if (p.time && was) p.lap = s.laps;
    if (!live && s.stage !== "table") p.place = this.grid.indexOf(id) + 1;
  }

  /** Called when somebody has driven all laps. */
  finished(id: string, n: number): void {
    const s = this.state, p = s.players.get(id)!;
    this.emit({ k: "finish", id, n, t: p.time });
    if (s.stage === "race") { s.stage = "flag"; s.left = this.rules.finishTime; s.clock = 0; }
  }
  private go(): void {
    const s = this.state;
    s.stage = "race"; s.clock = 0; s.lights = 0;
    this.emit({ k: "go" });
    for (const [id, m] of this.meta) {
      const p = s.players.get(id);
      if (!p?.inGame || !(m.boost || m.pressed < EARLY)) continue;
      p.bog = 0.7; m.react = -1; this.emit({ k: "start", id, t: -1 });
    }
  }
  private endRace(): void {
    const s = this.state, list = this.ranks.list.filter((id) => s.players.get(id)?.inGame && this.meta.has(id));
    // With no drivers left to win the match, the final table would otherwise start an extra race.
    if (!this.single && !list.length && s.race + 1 >= s.races) return this.toLobby();
    // Nobody hears that they were too late: whoever is still driving gets the time that they were going to have.
    this.ranks.close();
    list.forEach((id, n) => {
      const p = s.players.get(id)!, m = this.meta.get(id)!;
      p.came = p.came < 0 ? -n - 1 : n + 1;
      p.kos += pointsFor(n + 1, s.recordBy === id);
      m.places.push(n + 1);
    });
    for (const p of s.players.values()) { p.item = ""; p.roll = 0; }
    this.emit({ k: "points", race: s.race });
    // The table shows the race (came) and then the standings (place), with the same tie-break as the next grid.
    const order = this.standings();
    // Whoever never passed the start line has the same place as the others who did not.
    const drove = order.filter((id) => (this.ranks.runs.get(id)?.far ?? 0) > 0), still = s.races === 1 ? drove.length : order.length;
    order.forEach((id, n) => { s.players.get(id)!.place = still < order.length && !drove.includes(id) ? still + 1 : n + 1; });
    s.stage = "table"; s.clock = 0;
    if (s.race + 1 >= s.races) this.winner = order[0] ?? "";
  }
  /** Everybody by points. Whoever has the better races is first with as many points. */
  standings(): string[] {
    const s = this.state, best = (id: string) => [...(this.meta.get(id)?.places ?? [])].sort((a, b) => a - b);
    return [...s.players].filter(([, p]) => p.inGame).map(([id]) => id).sort((a, b) => {
      const d = s.players.get(b)!.kos - s.players.get(a)!.kos;
      if (d) return d;
      const pa = best(a), pb = best(b);
      for (let i = 0; i < Math.max(pa.length, pb.length); i++) if (pa[i] !== pb[i]) return (pa[i] ?? 99) - (pb[i] ?? 99);
      return (this.meta.get(a)?.places.at(-1) ?? 99) - (this.meta.get(b)?.places.at(-1) ?? 99);
    });
  }
  private nextRace(): void {
    const s = this.state;
    s.race++;
    const order = this.standings();
    this.grid = this.mode.reverse ? order.reverse() : order;
    this.prepare();
    s.stage = "intro";
    for (const id of this.grid) this.spawn(id);
  }
  /** "" while there are races left. */
  protected override forced(): string | undefined { return this.mode.winBy === "none" ? undefined : this.winner; }

  // ---------------------------------------------------------------- driving

  apply(id: string, cmd: Command, dt: number): void {
    const s = this.state, p = s.players.get(id), m = this.meta.get(id);
    if (!p?.inGame || !m) return;
    if (s.phase === "lobby") return;
    m.pressed += dt;
    if (cmd.boost && !m.boost) {
      m.pressed = 0;
      if (this.racing && !m.react && this.ranks.time < GOOD && this.ranks.time >= 0) {
        m.react = Math.max(0.01, this.ranks.time);
        p.kick = Math.max(p.kick, this.ranks.time < PERFECT ? 1.2 : 0.7);
        this.emit({ k: "start", id, t: m.react });
      }
    }
    // The page always says gas, so without it nobody is there: a phone that sleeps, or a page that loads again. The car goes on by itself, and nobody can hit it.
    if (!p.bot && !cmd.gas && this.racing && !p.time) { p.ghost = Math.max(p.ghost, 0.3); this.move(id, p, cruise(this, p, AWAY), dt); return; }
    if (cmd.item && !m.item && this.racing && !p.time) this.items.use(id, p);
    m.boost = cmd.boost; m.item = cmd.item;
    // Whoever is there drives on by itself: see tick().
    if (p.time || s.phase === "results" || s.stage === "table") return;
    this.move(id, p, cmd, dt);
  }
  private move(id: string, p: Player, cmd: Command, dt: number): void {
    const w = this.world, m = this.meta.get(id);
    w.car = this.classOf(p); w.frozen = this.frozen; w.draft = p.draft; w.wing = p.wing; w.slow = p.slow * (m?.brain ? straightOf(this.skillOf(p), m.brain, this.content.levels[this.state.track]?.bots) : 1); w.help = p.help * this.rules.catchUp; w.use = this.state.final ? this.rules.lastUse : 1;
    stepCar(p, cmd, w, dt, (h) => {
      if (h.k === "fall") p.falls++;
      this.emit({ ...h, id } as Fx);
    });
  }

  tick(dt: number): void {
    const s = this.state;
    if (s.phase === "countdown" && !s.practice) this.shine(Math.ceil(this.rules.lights - s.timer / LIGHT));
    if (s.phase === "countdown" && s.practice > 1) this.shine(Math.ceil(this.rules.lights - s.timer / LIGHT));
    if (s.phase === "playing") this.flow(dt);
    if (s.phase === "lobby") return this.stepPhase(dt);
    const over = s.phase === "results" || s.stage === "table";
    for (const [id, p] of s.players) {
      const m = this.meta.get(id);
      if (!p.inGame || !m) continue;
      if (p.time || over) this.move(id, p, cruise(this, p), dt);
      else if (m.brain) this.apply(id, s.botMode === "still" ? { steer: 0, gas: false, brake: true, drift: false, boost: false, item: false, help: false } : botThink(this, id, p, m.brain, dt), dt);
    }
    if (!this.frozen) this.contacts(dt);
    if (this.racing) {
      this.ranks.tick(dt);
      this.items.tick(dt);
      this.ending(dt);
    }
    if (this.single) for (const [id, p] of s.players) { const r = this.ranks.runs.get(id); if (r) this.spots.set(id, { x: p.x, y: p.y, far: r.far, lapFrom: r.lapFrom, car: { z: p.z, path: p.path, s: p.s, lat: p.lat, aim: p.aim, vx: p.vx, vy: p.vy } }); }
    this.stepPhase(dt);
    // The TV and the lobby show this line as it is.
    const cup = s.phase === "results" && s.races > 1 ? cupOf(s.level) : undefined; if (cup) s.winner = s.winner.replace(/ wins the match!$/, ` wins the ${cup.name}!`);
    // Only after stepPhase has recorded the result, so joining cannot earn a place or delay the finish.
    if (s.stage === "table" && this.arriving.size) {
      for (const id of this.arriving) this.enter(id);
      this.arriving.clear();
    }
    if (this.mode.winBy === "none" && s.phase === "playing" && s.stage === "lights") this.go();
  }
  private shine(n: number): void {
    const s = this.state, to = Math.max(0, Math.min(this.rules.lights, n));
    if (to > s.lights) { s.lights = to; this.emit({ k: "light", n: to }); }
  }
  private flow(dt: number): void {
    const s = this.state;
    s.clock += dt;
    if (s.stage === "intro") { if (s.clock >= this.rules.introTime) { s.stage = "lights"; s.clock = 0; } }
    else if (s.stage === "lights") {
      if (s.lights < this.rules.lights) { this.shine(Math.floor(s.clock / LIGHT)); if (s.lights >= this.rules.lights) s.clock = 0; }
      else if (s.clock >= this.hold) this.go();
    } else if (s.stage === "table" && !this.winner && s.clock >= this.rules.tableTime) this.nextRace();
  }
  /** Not everybody has to be there: a while after the first one, it is over. */
  private ending(dt: number): void {
    const s = this.state, most = this.mode.timeLimit + 12;
    // In a round, somebody waits for this.
    if (this.single && this.mode.timeLimit > 0 && s.stage === "race" && this.ranks.time > most) return this.endRace();
    if (s.stage !== "flag") return;
    s.left = Math.max(0, s.left - dt);
    const busy = [...s.players.values()].filter((p) => p.inGame && !p.time);
    // Nobody has to wait for computer players only.
    // Whoever comes in last gets a moment too, before the points cover it.
    let last = 0; for (const p of s.players.values()) if (p.inGame && !p.bot) last = Math.max(last, p.time);
    if (!busy.some((p) => !p.bot) && s.clock > 4 && this.ranks.time - last > this.rules.lastLook) s.left = Math.min(s.left, busy.length ? 2 : 0);
    if (s.left <= 0) this.endRace();
  }
  private contacts(dt: number): void {
    const s = this.state, all = [...s.players].filter(([, p]) => p.inGame && !p.back && !p.ghost), push = this.rules.bumpPush;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ia, a] = all[i], [ib, b] = all[j];
      if (a.time && b.time) continue;
      const va = this.into(a, b), vb = this.into(b, a), hard = touch(a, b, this.classOf(a).weight, this.classOf(b).weight, push, dt);
      if (hard < 2.5) continue;
      const m = this.meta.get(ia)!, n = this.meta.get(ib)!, now = this.ranks.time;
      // Whoever comes in harder does the shoving.
      if (this.racing && !a.time && !b.time && (va >= vb ? this.shove(ia, a, ib, b, n, va) : this.shove(ib, b, ia, a, m, vb))) { m.bumped = n.bumped = now; continue; }
      if (now - m.bumped > 0.25 || now - n.bumped > 0.25) { m.bumped = n.bumped = now; this.emit({ k: "bump", id: ia, by: ib, p: Math.min(1, hard / 14) }); }
    }
  }
  /** How fast `a` moves sideways into the side of `b`, or 0 when it comes from behind or from the front. */
  private into(a: Player, b: Player): number {
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, c = Math.cos(b.aim), n = Math.sin(b.aim), side = Math.abs(dy * c - dx * n);
    return side < 1.1 || Math.abs(dx * c + dy * n) > 3.4 ? 0 : Math.max(0, ((a.vx - b.vx) * -n + (a.vy - b.vy) * c) * Math.sign(dy * c - dx * n)) * Math.min(1, side / d + 0.3);
  }
  /** With a boost or a push on, you throw somebody aside and take some of their battery. Heavy cars do it better. */
  private shove(by: string, a: Player, id: string, b: Player, n: PlayerMeta, hard: number): boolean {
    const R = this.rules, now = this.ranks.time;
    if (hard < R.shoveFrom || !(a.boosting || a.kick > 0) || now < n.shoved || b.safe > 0 || b.spin > 0) return false;
    const c = Math.cos(b.aim), s = Math.sin(b.aim), way = Math.sign((b.y - a.y) * c - (b.x - a.x) * s) || 1, v = R.shoveSpeed * Math.max(0.6, Math.min(1.5, this.classOf(a).weight / this.classOf(b).weight)), took = Math.min(b.power, R.shoveSteal);
    // Loose tyres make it a real slide, and whoever shoves keeps their line.
    b.vx -= s * way * v; b.vy += c * way * v; b.loose = 1; b.drift = 0; b.spark = 0; b.power -= took; a.power = Math.min(100, a.power + took); n.shoved = now + R.shoveSafe;
    this.emit({ k: "shove", id, by }); return true;
  }
  /** For laws and tests. */
  spin(id: string): void { const p = this.state.players.get(id); if (p) hitCar(p, this.content.drive.main); }
  speed(id: string): number { const p = this.state.players.get(id); return p ? speedOf(p) : 0; }
}

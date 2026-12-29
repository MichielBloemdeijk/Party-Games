import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import { Slot } from "../../core/shared/schema.ts";
import { newBrain, think, type Brain } from "./bots.ts";
import { defaultContent } from "./library.ts";
import { brakeTime, buttonAt, buttonsFor, groundOf, halfOf, seatAt, step, type Ground } from "./move.ts";
import { BusState, HANDLE, IDLE, LIT, Player, REST, STOP, Wheel, mirrored, type Command, type Fx } from "./schema.ts";
import type { Content, Rules } from "./spec.ts";
import { titles, type Deeds } from "./titles.ts";

export interface RiderMeta extends MatchMeta {
  brain: Brain | null;
  a: boolean;
  /** Who knocked them over last, and when. */
  pushedBy: string; pushedAt: number;
  /** When they last let go of a pole. */
  letGo: number;
  /** Already hit somebody with this shove. */
  hit: boolean;
  /** When they may honk again. */
  honk: number;
  did: Deeds;
}
/** Everything that can be different in a ride. */
export const TWISTS = ["ice", "wheels", "poles", "open"] as const;
export type Twist = (typeof TWISTS)[number];
/** What the shapes of the bus are for so many people. */
export const sizeFor = (n: number, crowd: number): { long: number; wide: number } => (n <= FEW ? { long: 9.6, wide: 4.4 } : n < crowd ? { long: 12.5, wide: 5.2 } : { long: 17.5, wide: 6 });

/** This many people are few: a small bus, and slower points because the wheel changes hands less often. */
const FEW = 3;
const noDeeds = (): Deeds => ({ drove: 0, stint: 0, stops: 0, thrown: 0, best: 0, holds: 0, falls: 0, splats: 0, shoves: 0, whiffs: 0, drops: 0, slips: 0, swung: 0 });

/** One night bus. Everybody wants the wheel, and somebody presses STOP. The rules, without a screen. */
export class BusSim extends Match<Player, Content, RiderMeta> {
  readonly state = new BusState();
  content: Content;
  readonly emit: (fx: Fx) => void;
  readonly rng: () => number;
  private winner = ""; private draw = false; private lastButton = -1; private deck: Twist[] = [];

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.contentChanged();
    this.startMatch();
  }

  tvCue(): TVCue | undefined {
    const s = this.state;
    if (s.pause > 0) return "break";
    if (this.length - s.time <= 12) return s.ride + 1 === this.rides ? "finish" : "action";
  }

  get W() { return this.content.world.main; }
  get D() { return this.content.wheel.main; }
  get B() { return this.content.bell.main; }
  /** The settings of now. A twist changes them for one ride. */
  get rules(): Rules { return rulesOf(this.content, this.state.twist); }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }
  active(p: Player): boolean { return p.alive; }
  readonly law: LawHooks = {
    push: () => 5,
    left: () => this.mode.timeLimit - this.state.timer,
    rank: (id) => { const p = this.state.players.get(id)!; return [p.kos, this.meta.get(id)?.did.drove ?? 0]; },
    calm: () => this.state.what !== STOP && this.state.pause <= 0,
    free: (id) => { const p = this.state.players.get(id)!; return !p.seat && !p.up && !p.air && this.state.pause <= 0; },
    moved: (id) => { const p = this.state.players.get(id)!; p.held = 0; p.pull = 0; },
  };
  get in(): [string, Player][] { return [...this.state.players].filter(([, p]) => p.inGame); }
  /** Everybody whom the brakes would throw out right now. */
  get loose(): [string, Player][] { return this.in.filter(([, p]) => !p.up && !p.held); }
  get rides(): number { return ridesIn(this.mode); }
  /** Seconds that one ride takes. */
  get length(): number { return rideLength(this.mode); }
  /** How far this ride is, from 0 to 1. */
  get far(): number { return Math.min(1, this.state.time / this.length); }

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string, bot: boolean): RiderMeta { return { respawnIn: 0, nextClass: cls, brain: bot ? newBrain(this.rng) : null, a: false, pushedBy: "", pushedAt: -9, letGo: -9, hit: false, honk: 0, did: noDeeds() }; }

  // ---------------------------------------------------------------- rides

  loadLevel(): void {
    const s = this.state;
    s.ride = 0; s.pause = 0; s.hat = ""; s.twist = "";
    this.winner = ""; this.draw = false;
    this.deck = this.mode.twists.split(",").map((w) => w.trim()).filter((w): w is Twist => (TWISTS as readonly string[]).includes(w));
    // With a wheel for everybody there is nothing to fight for, and a long bus has two already.
    if (this.in.length >= this.B.crowd || this.in.length <= FEW) this.deck = this.deck.filter((w) => w !== "wheels");
    s.next = this.draw1();
    for (const p of s.players.values()) { p.place = 0; p.title = ""; }
    for (const m of this.meta.values()) m.did = noDeeds();
    this.build();
  }
  private draw1(): string { return this.deck.length ? this.deck.splice(Math.floor(this.rng() * this.deck.length), 1)[0] : ""; }
  /** The bus for this ride. */
  private build(): void {
    const s = this.state, n = Math.max(2, this.in.length), size = sizeFor(n, this.B.crowd), two = n >= this.B.crowd || s.twist === "wheels";
    s.seed = 1 + Math.floor(this.rng() * 1e6);
    s.time = s.since = s.hits = s.stage = 0; s.what = REST; s.lit = s.lit2 = s.pressed = -1; s.by = ""; s.last = false; this.lastButton = -1;
    s.long = size.long; s.wide = size.wide;
    while (s.wheels.length) s.wheels.pop();
    for (let i = 0; i < (two ? 2 : 1); i++) s.wheels.push(new Wheel());
    const k = s.twist === "poles" ? Math.max(1, Math.round(n / 5)) : Math.max(2, Math.round(n * this.W.poles)), front = s.long / 2 - 0.85 - 2.3, back = two ? -front : -s.long / 2 + 2, at: string[] = [];
    // From the front to the back, left and right in turn.
    for (let i = 0; i < k; i++) at.push(`${(k === 1 ? (front + back) / 2 : front + ((back - front) * i) / (k - 1)).toFixed(2)} ${(k === 1 ? 0 : (i % 2 ? 1 : -1) * s.wide * 0.25).toFixed(2)}`);
    s.poles = at.join(",");
  }
  /** Everybody on the floor, just as far from the wheel. */
  spawn(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id);
    this.stand(id, p); p.kos = p.falls = p.place = 0; p.title = "";
    if (m) { m.did = noDeeds(); if (m.brain) m.brain = newBrain(this.rng); }
  }
  private stand(id: string, p: Player): void {
    const s = this.state, all = this.in, i = Math.max(0, all.findIndex(([k]) => k === id)), row = Math.min(6, all.length), k = (i + s.ride * 2) % Math.max(1, all.length), m = this.meta.get(id);
    p.alive = true; p.t = s.time; p.x = (s.wheels.length > 1 ? 0 : -s.long * 0.12) + (all.length > row ? (k < row ? 0.5 : -0.5) : 0); p.y = row < 2 ? 0 : ((k % row) / (row - 1) - 0.5) * (s.wide - 1.2); p.aim = 0;
    p.vx = p.vy = p.stun = p.tough = p.dash = p.wall = p.held = p.air = p.seat = p.up = p.pull = p.dashCd = 0; p.grip = 1; p.slide = false;
    if (m) { m.pushedBy = ""; m.pushedAt = m.letGo = -9; }
  }
  enter(id: string): void {
    super.enter(id);
    const p = this.state.players.get(id), m = this.meta.get(id);
    // Whoever comes in halfway drops in from above.
    if (p?.inGame && this.state.phase === "playing" && this.state.pause <= 0 && m) { p.alive = false; p.up = this.W.hang; }
  }
  leaveMatch(id: string): void { this.free(id); super.leaveMatch(id); }
  removePlayer(id: string): void { this.free(id); super.removePlayer(id); }
  private free(id: string): void {
    // A swing already on its way still lands, but the driver is gone.
    for (const w of this.state.wheels) {
      if (w.driver === id) w.driver = "";
      if (w.by === id) w.by = "";
    }
    const p = this.state.players.get(id); if (p) p.seat = p.held = p.up = p.air = 0;
  }

  /** A button lights up where nobody stands, and never twice in the same place. So it does not help to wait next to one. */
  private light(): void {
    const s = this.state, two = s.wheels.length > 1, all = Array.from({ length: buttonsFor(s.wheels.length) }, (_, i) => i), people = this.in.filter(([, p]) => !p.up && !p.seat);
    const score = (b: number) => { const [x, y] = buttonAt(b, s.long, s.wide, s.wheels.length); return Math.min(6, ...people.map(([, p]) => Math.hypot(p.x - x, p.y - y))) + this.rng() * 1.2 - (b === this.lastButton ? 9 : 0); };
    const best = all.map((b) => [score(b), b]).sort((a, b) => b[0] - a[0]).map(([, b]) => b);
    if (s.what !== LIT) { s.lit = best[0]; s.lit2 = -1; s.what = LIT; s.since = s.time; }
    if (s.stage || two) s.lit2 = best.find((b) => b !== s.lit && (!two || b % 2 !== s.lit % 2)) ?? -1;
    this.emit({ k: "lit" });
  }

  // ---------------------------------------------------------------- what people do

  ground(id: string): Ground { return groundOf(this.state, this.rules, id); }
  apply(id: string, cmd: Command, dt: number): void {
    const s = this.state, p = s.players.get(id), m = this.meta.get(id);
    if (!p || !m || !p.inGame) return;
    if (this.W.mirror && !p.bot) cmd = mirrored(cmd);
    if (s.phase === "lobby" || s.phase === "results") cmd = IDLE;
    const G = this.ground(id), was = { dash: p.dash, held: p.held, grip: p.grip, wall: p.wall, air: p.air };
    // Everybody has a clock of their own, a moment behind or ahead of the bus.
    if (G.frozen || Math.abs(p.t - s.time) > 0.15) p.t = s.time;
    step(p, cmd, G, dt);
    if (G.frozen) { p.t = s.time; m.a = cmd.a; return; }
    const fresh = cmd.a && !m.a; m.a = cmd.a;
    if (p.dash > was.dash) m.hit = false;
    if (p.up > 0) { if (fresh && p.up < this.W.hang - 0.15 && p.up > 0.25) p.up = 0.25; return; }
    if (p.seat) return this.drive(id, p, m, cmd, fresh);
    if (!was.held && p.held) this.emit({ k: "grab", id, x: p.x, y: p.y });
    if (was.held && !p.held) { m.letGo = s.time; if (p.stun > 0) { m.did.slips++; this.emit({ k: "slip", id, x: p.x, y: p.y }); } }
    if (p.wall && !was.wall) { const w = s.wheels[halfOf(p.x, s.wheels.length)]; m.did.splats++; const d = this.meta.get(w?.by ?? ""); if (d && w!.by !== id) d.did.swung++; this.emit({ k: "splat", id, by: w?.by ?? "", x: p.x, y: p.y, way: p.wall }); }
    if (was.air && !p.air) this.land(id, p, 0);
    // The red button: it is enough to be there with your hand on HOLD.
    if (cmd.a && !p.held && !p.dash && !p.stun && !p.air && s.what === LIT) { const b = this.buttonNear(p); if (b >= 0) this.press(id, b); }
    this.reach(id, p, m, dt, Math.hypot(cmd.mx, cmd.my) > 0.2);
  }
  buttonNear(p: { x: number; y: number }): number {
    const s = this.state; let best = -1, near = this.W.reach + 0.1;
    for (const b of [s.lit, s.lit2]) if (b >= 0) { const [x, y] = buttonAt(b, s.long, s.wide, s.wheels.length), d = Math.hypot(p.x - x, p.y - y); if (d < near) { near = d; best = b; } }
    return best;
  }
  private press(id: string, b: number): void {
    const s = this.state, p = s.players.get(id)!;
    p.held = HANDLE + b + 1; p.pull = 0; this.meta.get(id)!.did.stops++;
    s.what = STOP; s.since = s.time; s.by = id; s.pressed = b; s.hits = 0; s.lit = s.lit2 = -1; s.last = false; this.lastButton = b; this.earned = 0; this.braked = false;
    // Whoever let go last has something to be angry about.
    let late = "", ago = 9;
    for (const [i] of this.loose) { const t = s.time - this.meta.get(i)!.letGo; if (i !== id && t < ago) { ago = t; late = i; } }
    this.emit({ k: "ding", id, button: b, late: ago < 0.8 ? late : "", ago: Math.max(0.1, ago) });
  }
  private earned = 0; private braked = false;

  // ---------------------------------------------------------------- the wheel

  /** Next to a wheel: take it when it is empty, and pull whoever is in it. */
  private reach(id: string, p: Player, m: RiderMeta, dt: number, wants: boolean): void {
    const s = this.state, D = this.rules.D, i = s.wheels.findIndex((_, n) => { const [x, y] = seatAt(n, s.long); return Math.hypot(p.x - x, p.y - y) < D.seat; }), w = s.wheels[i];
    if (!w || !wants || p.stun > 0 || p.held || p.air || p.slide || p.dash > 0) { p.pull = Math.max(0, p.pull - dt * 4); return; }
    if (!w.driver) { if (!this.closed) this.sit(id, i); return; }
    if (s.time - w.sat < D.belt) { p.pull = 0; return; }
    let top = 6; for (const q of s.players.values()) top = Math.max(top, q.kos);
    p.pull = Math.min(1, p.pull + (dt / D.pull) * (1 + D.behind * (1 - p.kos / top)));
    if (p.pull >= 1) this.sit(id, i);
    void m;
  }
  /** Nobody takes the wheel while the bus brakes. */
  private get closed(): boolean { return this.state.what === STOP && this.state.time > this.state.since + this.B.warn; }
  private sit(id: string, i: number): void {
    const s = this.state, w = s.wheels[i], p = s.players.get(id)!, was = w.driver, q = s.players.get(was);
    if (q) {
      // In an arc over everybody, to the middle of the bus.
      const T = this.D.toss, back = i ? -1 : 1, far = Math.min(s.long * 0.42, 5.2);
      q.seat = 0; q.air = T; q.vx = (-back * far) / T; q.vy = ((this.rng() - 0.5) * s.wide * 0.6) / T; q.stun = 0; q.pull = 0;
      const m = this.meta.get(was)!; m.pushedBy = id; m.pushedAt = s.time;
    }
    w.driver = id; w.sat = s.time; w.charge = this.D.start;
    p.seat = i + 1; p.pull = p.dash = p.stun = p.wall = p.vx = p.vy = 0;
    const [x] = seatAt(i, s.long); for (const o of s.players.values()) if (Math.hypot(o.x - x, o.y) < 3) o.pull = 0;
    const m = this.meta.get(id)!; m.a = true; m.did.stint = 0;
    this.emit({ k: "seat", id, from: was, wheel: i });
  }
  private drive(id: string, p: Player, m: RiderMeta, cmd: Command, fresh: boolean): void {
    const s = this.state, D = this.rules.D, w = s.wheels[p.seat - 1];
    if (!w) return;
    if (Math.abs(cmd.my) > 0.5 && w.charge >= D.least && s.time - w.at > D.warn + D.swingTime && !this.closed) {
      w.way = cmd.my > 0 ? 1 : -1; w.power = w.charge; w.at = s.time; w.by = id; w.charge = 0;
      this.emit({ k: "swing", id, way: w.way, power: w.power, wheel: p.seat - 1 });
    }
    if (fresh && s.time > m.honk) { m.honk = s.time + 0.6; this.emit({ k: "honk", id }); }
  }
  private points(id: string, n: number, why: "wheel" | "stay" | "shove" | "swing", to = "", at?: { x: number; y: number }): void {
    const p = this.state.players.get(id); if (!p || !n) return;
    p.kos += n; const o = at ?? p; this.emit({ k: "points", id, n, to, why, x: o.x, y: o.y });
  }

  // ---------------------------------------------------------------- every tick

  tick(dt: number): void {
    const s = this.state;
    if (s.phase === "playing" || s.phase === "countdown") this.runBots(dt);
    if (s.phase === "playing") {
      if (s.pause > 0) this.rest(dt); else this.go(dt);
      this.rank();
    }
    this.stepPhase(dt);
  }
  /** Between two rides. */
  private rest(dt: number): void {
    const s = this.state, was = s.pause;
    s.pause = Math.max(0, s.pause - dt);
    // Halfway the next bus is there, and everybody stands in it for 3, 2, 1.
    if (was > 3.4 && s.pause <= 3.4) { s.ride++; s.twist = s.next; s.next = this.draw1(); this.build(); for (const [id, p] of this.in) this.stand(id, p); }
    if (!s.pause) this.emit({ k: "ride", n: s.ride, twist: s.twist });
  }
  private go(dt: number): void {
    const s = this.state, B = this.B;
    s.time += dt;
    const u = this.far, stage = s.twist === "open" || u >= B.open ? 1 : 0;
    // Wait for the brakes, but never for somebody to press a button.
    if (stage !== s.stage && s.what !== STOP) {
      s.stage = stage;
      if (stage && s.what === LIT && s.lit2 < 0) this.light();
      this.emit({ k: "stage", n: stage });
    }
    this.bus(dt);
    this.bodies(dt);
    this.crown();
  }
  private bus(dt: number): void {
    const s = this.state, B = this.B, D = this.rules.D, long = brakeTime(s.long, B), end = this.length - B.warn - long - 0.3;
    for (const [i, w] of [...s.wheels].entries()) {
      const p = s.players.get(w.driver); if (!p) { w.driver = ""; continue; }
      // It loads while the wheel is straight.
      if (s.time - w.at > D.warn + D.swingTime) w.charge = Math.min(1, w.charge + dt / D.load);
      const m = this.meta.get(w.driver)!, pay = D.pay * (this.in.length <= FEW ? D.few : 1), was = Math.floor(m.did.drove / pay); m.did.drove += dt; m.did.stint += dt; m.did.best = Math.max(m.did.best, m.did.stint);
      if (Math.floor(m.did.drove / pay) > was) this.points(w.driver, 1, "wheel");
      void i;
    }
    const t = s.time - s.since;
    if (s.what !== STOP && s.time >= end) { s.what = STOP; s.since = s.time; s.last = true; s.by = ""; s.pressed = -1; s.hits = 0; s.lit = s.lit2 = -1; this.braked = false; this.earned = 0; this.emit({ k: "ding", id: "", button: -1, late: "", ago: 0 }); }
    else if (s.what === REST && t >= B.rest + (B.end - B.rest) * this.far && s.time < end - 1.2) this.light();
    else if (s.what === STOP) {
      if (t >= B.warn && !this.braked) {
        this.braked = true; this.emit({ k: "brake", last: s.last });
        // Whoever drives has nothing to hold on to.
        for (const w of s.wheels) { const p = s.players.get(w.driver); if (p) { p.seat = 0; this.meta.get(w.driver)!.pushedBy = ""; this.driven.add(w.driver); } w.driver = ""; }
      }
      if (t >= B.warn + long) {
        for (const [id, p] of this.in) { if (p.held && p.held <= HANDLE) { this.meta.get(id)!.did.holds++; this.points(id, B.stay, "stay"); } if (p.held > HANDLE) p.held = 0; p.slide = false; }
        this.driven.clear();
        this.emit({ k: "stop", id: s.by, n: s.hits, points: this.earned });
        s.what = REST; s.since = s.time;
        if (s.last) this.arrive();
      }
    }
  }
  private driven = new Set<string>();
  /** The end of a ride. */
  private arrive(): void {
    const s = this.state;
    s.last = false; s.lit = s.lit2 = -1;
    this.emit({ k: "over", n: s.ride });
    if (s.ride + 1 < this.rides) { s.pause = Math.max(3.6, this.mode.pause); return; }
    const top = this.sorted();
    for (const [id, title] of titles(top.map(([id]) => ({ id, did: this.meta.get(id)!.did })))) s.players.get(id)!.title = title;
    if (!top.length || (top[1] && !this.better(top[0], top[1]))) {
      // A tie ends on the clock. Finish it here too, before another last bell can ring.
      this.draw = true;
      s.timer = Math.max(s.timer, this.mode.timeLimit);
    } else this.winner = top[0][0];
  }

  private bodies(dt: number): void {
    const s = this.state, { W, B } = this.rules, all = this.in, hx = s.long / 2, hy = s.wide / 2, brake = s.what === STOP && this.braked;
    for (const [id, p] of all) {
      const m = this.meta.get(id)!;
      if (p.up > 0) {
        // Nobody lands while the bus brakes.
        const next = p.up - dt; p.up = brake && next <= 0.25 && p.up > 0.25 ? p.up : Math.max(0, next);
        if (p.up <= 0) { p.alive = true; p.vx = p.vy = p.stun = 0; p.grip = 1; m.did.drops++; this.land(id, p, W.tough); }
        continue;
      }
      if (p.seat || p.air > 0) continue;
      // A shove: the first one in front of you.
      if (p.dash > 0 && !m.hit) for (const [i, q] of all) {
        const dx = q.x - p.x, dy = q.y - p.y;
        if (i === id || q.up > 0 || q.seat || q.air > 0 || q.tough > 0 || Math.hypot(dx, dy) > W.body * 2 + 0.14 || Math.cos(p.aim) * dx + Math.sin(p.aim) * dy < -0.1) continue;
        m.hit = true; p.dash = 0; p.vx *= 0.15; p.vy *= 0.15; m.did.shoves++;
        this.emit({ k: "shove", id, to: i, x: q.x, y: q.y, a: p.aim, off: q.held > 0, how: "shove" });
        this.knock(i, id, Math.cos(p.aim) * W.push, Math.sin(p.aim) * W.push);
        break;
      }
      if (p.dash <= 0 && !m.hit && p.dashCd > 0) { m.hit = true; if (!p.held && !p.slide) { p.stun = Math.max(p.stun, W.dashMiss); m.did.whiffs++; this.emit({ k: "whiff", id, x: p.x, y: p.y }); } }
      if (Math.abs(p.x) > hx + 0.35 || Math.abs(p.y) > hy + 0.35) this.fly(id, p, m);
    }
    void B;
    // Nobody stands inside somebody else.
    const seats = s.wheels.map((_, n) => seatAt(n, s.long)), near = (o: Player) => seats.some(([x, y]) => Math.hypot(o.x - x, o.y - y) < this.D.seat + 0.6);
    for (let i = 0; i < all.length; i++) for (let k = i + 1; k < all.length; k++) {
      const p = all[i][1], q = all[k][1];
      if (p.up || q.up || p.air || q.air || p.slide || q.slide) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), gap = W.body * 2 * (near(p) && near(q) ? this.D.ring : 1) - d;
      if (gap <= 0) continue;
      const nx = d > 1e-4 ? dx / d : 0, ny = d > 1e-4 ? dy / d : 1, fixed = (o: Player) => o.held > 0 || o.seat > 0, a = fixed(p) ? 0 : fixed(q) ? 1 : 0.5, b = fixed(q) ? 0 : fixed(p) ? 1 : 0.5, g = gap * 0.35;
      p.x -= nx * g * a; p.y -= ny * g * a; q.x += nx * g * b; q.y += ny * g * b;
    }
  }
  /** Somebody made you lose your grip, or pushed you. */
  private knock(id: string, by: string, vx: number, vy: number): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!, W = this.W;
    if (p.held) m.letGo = this.state.time;
    p.held = p.dash = p.pull = 0; p.vx = vx; p.vy = vy; p.stun = Math.max(p.stun, W.stun); p.tough = W.tough;
    m.pushedBy = by; m.pushedAt = this.state.time;
  }
  /** Out of the bus. */
  private fly(id: string, p: Player, m: RiderMeta): void {
    const s = this.state, B = this.B, brake = p.slide, pusher = m.pushedBy !== id && s.time - m.pushedAt < B.memory && s.players.has(m.pushedBy) ? m.pushedBy : "", drove = this.driven.has(id);
    const w = s.wheels[halfOf(p.x, s.wheels.length)], swing = !brake && w && s.time - w.at < 1 && w.by !== id ? w.by : "";
    p.falls++; m.did.falls++; p.alive = false; p.held = p.pull = p.stun = p.dash = p.wall = 0; p.slide = false; p.up = this.W.fly + this.W.hang; p.grip = 1; p.vx = p.vy = 0;
    p.way = brake ? 0 : p.y < 0 ? 1 : 2;
    let by = "", points = 0;
    if (brake) { s.hits++; by = s.by !== id && s.players.has(s.by) ? s.by : ""; points = by ? Math.min(drove ? B.driver : B.each, Math.max(0, B.most - this.earned)) : 0; this.earned += points; const o = s.players.get(by); if (o) { o.kos += points; this.meta.get(by)!.did.thrown++; } }
    this.emit({ k: "out", id, by: by || swing, n: brake ? s.hits : 0, points, took: pusher, way: p.way, x: p.x, y: p.y, drove });
    if (pusher && pusher !== by) this.points(pusher, B.shove, "shove", id, p);
    else if (swing) { this.points(swing, B.each, "swing", id, p); this.meta.get(swing)!.did.swung++; }
    m.pushedBy = "";
    // Back above the middle of the bus, and not all in the same place.
    p.x = (s.wheels.length > 1 ? 0 : -s.long * 0.12) + (this.rng() - 0.5) * s.long * 0.36; p.y = Math.max(-s.wide / 2 + 0.6, Math.min(s.wide / 2 - 0.6, p.y));
  }
  /** Whoever comes down on somebody knocks them over. */
  private land(id: string, p: Player, tough: number): void {
    const W = this.W; p.tough = Math.max(p.tough, tough);
    this.emit({ k: "land", id, x: p.x, y: p.y });
    for (const [i, q] of this.in) {
      if (i === id || q.up || q.seat || q.air || q.tough > 0) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d > W.drop) continue;
      const a = d > 0.05 ? Math.atan2(dy, dx) : this.rng() * 6.28;
      this.emit({ k: "shove", id, to: i, x: q.x, y: q.y, a, off: q.held > 0, how: "drop" });
      this.knock(i, id, Math.cos(a) * W.push * 0.7, Math.sin(a) * W.push * 0.7);
    }
  }
  private runBots(dt: number): void {
    const B = this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0];
    for (const [id, p] of this.in) {
      const b = this.meta.get(id)?.brain;
      if (!b) continue;
      if ((b.wait -= dt) <= 0) { b.wait = B.reaction * (0.7 + this.rng() * 0.6); if (this.state.phase === "playing") think(this, id, p, b, B.skill); }
      this.apply(id, { mx: b.mx, my: b.my, a: b.a, b: b.b }, dt);
      b.b = false;
    }
  }

  // ---------------------------------------------------------------- who is ahead

  private better([a, p]: [string, Player], [b, q]: [string, Player]): boolean { const d = (this.meta.get(a)?.did.drove ?? 0) - (this.meta.get(b)?.did.drove ?? 0); return p.kos !== q.kos ? p.kos > q.kos : Math.abs(d) > 1e-6 && d > 0; }
  /** By points, and then by the time at the wheel. */
  private sorted(): [string, Player][] { return this.in.sort((a, b) => (this.better(a, b) ? -1 : this.better(b, a) ? 1 : 0)); }
  private rank(): void { const all = this.in; for (const x of all) x[1].place = 1 + all.filter((y) => this.better(y, x)).length; }
  private crown(): void {
    const s = this.state, top = this.sorted(), id = top[0] && top[0][1].kos >= 3 && (!top[1] || top[0][1].kos > top[1][1].kos) ? top[0][0] : top[0]?.[1].kos >= 3 && s.players.get(s.hat)?.kos === top[0][1].kos ? s.hat : "";
    if (id !== s.hat) { s.hat = id; if (id) this.emit({ k: "hat", id }); }
  }
  /** Nobody wins before the last stop. */
  protected forced(): string | undefined { return this.mode.timeLimit > 0 && !this.draw ? this.winner : undefined; }
}

type Plan = { timeLimit: number; rides: number; pause: number; longest: number };
/** How many rides fit in the time of this mode. Party and War give a round more time than one ride should take. */
export const ridesIn = (m: Plan): number => Math.max(1, Math.floor(m.rides), Math.ceil(((m.timeLimit || 70) + m.pause) / (m.longest + m.pause) - 0.001));
/** Seconds that one ride of this mode takes. */
export const rideLength = (m: Plan): number => { const n = ridesIn(m); return Math.max(15, ((m.timeLimit || 70) - (n - 1) * m.pause) / n); };
/** The settings, with what is different in this ride. */
export function rulesOf(content: Content, twist: string): Rules {
  const W = content.world.main, D = content.wheel.main, B = content.bell.main;
  return { W: twist === "ice" ? { ...W, accel: Math.min(W.accel, W.ice), brake: Math.min(W.brake, W.ice * 0.45) } : W, D, B };
}

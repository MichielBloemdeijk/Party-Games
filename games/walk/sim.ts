import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { Slot } from "../../core/shared/schema.ts";
import { heartsOf, offer } from "./acts.ts";
import { newBrain, think, type Brain } from "./bots.ts";
import { defaultContent } from "./library.ts";
import { DECAY, groundOf, step, tired, type Ground } from "./move.ts";
import { BARRIER, SPLIT, apart, inSplit, sideOf, TITLE, choices, finish, makeRoute, parts, spot, within, type Kind } from "./road.ts";
import { CAR, CROW, FAN, IDLE, Player, Thing, WalkState, mirrored, type Command, type Fx, type Sound, type ThingKind } from "./schema.ts";
import * as moments from "./moments.ts";
import type { Content } from "./spec.ts";

export interface WalkMeta extends MatchMeta {
  brain: Brain | null;
  /** When they had to get on the bus, by the clock of this round. Infinity while they walk. */
  outAt: number;
  a: boolean; b: boolean; c: boolean;
  /** Who pushed them last, and when. */
  pushedBy: string; pushedAt: number;
  /** When this person last got a heart for helping somebody, by who that was. */
  thanks: Map<string, number>;
  /** Seconds of help that is not a whole heart yet. */
  help: number;
  /** Already hit by this car, or already had a high five from this fan. */
  done: Set<string>;
  /** Pushed the piano for so many seconds. */
  piano: number; /** Got off again for helping. */ back: boolean; /** The bus scared them once. */ spared: boolean;
}
const BUSY: Command = { ...IDLE };

/** Friends who missed the last bus with room for everybody. The rules, without a screen. */
export class WalkSim extends Match<Player, Content, WalkMeta> {
  readonly state = new WalkState();
  content: Content;
  readonly emit: (fx: Fx) => void;
  readonly rng: () => number;
  /** Seconds since the start, also during the countdown. */
  time = 0;
  /** Seconds of walking in this round. */
  clock = 0;
  ids = 0;
  /** How many parts of the road have their things. */
  made = 0;
  /** The part where the news was last about. */
  told = -1;
  busStop = 0;
  /** Seconds until the driver honks again, and how many hearts he took so far. */
  calm = 0; hits = 0; private twice = false; private heartsTaken = 0;
  /** Everybody who got on the bus, in order. */
  private boarded = 0;
  /** What the moments keep for themselves. */
  notes: moments.Notes = moments.notes();
  private grounds = 0;
  private ground!: Ground;
  private winner = "";

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.contentChanged();
    this.startMatch();
  }

  get W() { return this.content.world.main; }
  get B() { return this.content.bus.main; }
  get skill(): number { return (this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0]).skill; }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }
  active(p: Player): boolean { return p.alive; }
  /** What laws need to know. Nobody knows when a walk ends, but nobody gets to the door faster than this. */
  readonly law: LawHooks = {
    push: () => DECAY * this.W.push,
    rank: (id) => { const p = this.state.players.get(id)!; return [p.alive ? 1 : 0, p.x]; },
    left: () => (this.finish - Math.max(0, ...this.up().map(([, p]) => p.x))) / (this.W.pace * this.W.top),
    // Whoever is carried goes where the other one goes.
    free: (id) => !this.state.players.get(id)?.by,
    moved: (id) => { const p = this.state.players.get(id)!; this.loose(id); p.safe = Math.max(p.safe, 1.5); },
  };
  /** Everybody who still walks. */
  up(): [string, Player][] { return [...this.state.players].filter(([, p]) => p.inGame && p.alive); }
  get finish(): number { return finish(this.state.route, this.W, this.mode); }
  spotOf(x: number) { return spot(this.state.route, this.W, x); }
  /** The last stretch has begun: from now on the driver has no patience. */
  get last(): boolean { return this.notes.last; }
  do(what: Sound, id: string, x: number, y: number, to = "", n = 0): void { this.emit({ k: "do", what, id, to, x, y, n }); }
  news(text: string, sub = "", good = true): void { this.emit({ k: "news", text, sub, good }); }

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  protected newMeta(cls: string, bot: boolean): WalkMeta {
    return { respawnIn: 0, nextClass: cls, brain: bot ? newBrain(this.rng) : null, outAt: Infinity, a: false, b: false, c: false, pushedBy: "", pushedAt: -9, thanks: new Map(), help: 0, done: new Set(), piano: 0, back: false, spared: false };
  }

  spawn(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!, seat = [...this.state.players].filter(([i, q]) => q.inGame && i !== id && q.alive).length, wide = this.W.half * 2 - 1.2;
    this.reset(p, m);
    p.x = 2 - Math.floor(seat / 6) * 1.6; p.y = ((seat % 6) / 5 - 0.5) * wide * (Math.floor(seat / 6) % 2 ? -1 : 1);
    p.legs = 100; m.back = m.spared = false; p.good = p.cards = p.hearts = p.tickets = p.place = p.kos = 0; p.bag = ""; p.stride = 0;
    m.thanks.clear();
  }
  private reset(p: Player, m: WalkMeta): void {
    p.alive = true; p.form = 0;
    p.z = p.vx = p.vy = p.vz = p.v = p.s = p.tilt = p.down = p.aim = p.groove = p.missed = p.lead = p.load = p.snake = p.eat = p.safe = p.cd2 = p.near = p.dashCd = p.barrierCd = 0;
    p.slow = 1; p.arm = p.hold = p.by = "";
    m.outAt = Infinity; m.pushedBy = ""; m.help = m.piano = 0; m.done.clear();
  }
  loadLevel(): void {
    const s = this.state, level = this.content.levels[s.level] ?? Object.values(this.content.levels)[0];
    s.things.clear();
    s.seed = 1 + Math.floor(this.rng() * 1e6);
    s.route = makeRoute(level, this.mode, this.rng).join(",");
    s.side = 0; s.bus = -this.B.start; s.busV = 0; s.angry = s.wind = s.gust = s.hunt = 0; s.prey = "";
    this.clock = this.busStop = this.hits = 0; this.calm = this.B.first; this.made = 0; this.told = -1; this.boarded = 0; this.winner = "";
    this.notes = moments.notes();
    for (const p of s.players.values()) p.place = 0;
  }
  enter(id: string): void {
    super.enter(id);
    const p = this.state.players.get(id);
    if (p?.inGame && !p.alive) { this.meta.get(id)!.outAt = -1; this.board(id, p); }
  }
  leaveMatch(id: string): void { this.free(id); super.leaveMatch(id); const p = this.state.players.get(id); if (p) p.form = 0; }
  removePlayer(id: string): void { this.free(id); super.removePlayer(id); }
  toLobby(): void { super.toLobby(); for (const p of this.state.players.values()) p.form = 0; }

  // ---------------------------------------------------------------- holding on

  /** Lets go of everybody and everything that has to do with this person. */
  free(id: string): void {
    this.loose(id);
    this.putDown(id);
    const p = this.state.players.get(id);
    if (p?.by) this.putDown(p.by);
    for (const t of this.state.things.values()) if (t.owner === id) t.owner = "";
  }
  loose(id: string): void {
    const p = this.state.players.get(id), q = p?.arm ? this.state.players.get(p.arm) : undefined;
    if (q?.arm === id) q.arm = "";
    if (p) p.arm = "";
  }
  putDown(id: string): void {
    // Off the back of a bicycle
    const bike = this.state.things.get(id);
    if (bike) { const r = this.state.players.get(bike.owner); if (r?.by === id) { r.by = ""; r.z = 0; r.v = this.W.pace; } bike.owner = ""; bike.n = 1; return; }
    const p = this.state.players.get(id);
    if (!p?.hold) return;
    const q = this.state.players.get(p.hold), t = this.state.things.get(p.hold);
    if (q) { q.by = ""; q.z = 0; q.x = p.x + 0.1; q.y = p.y + (p.y > 0 ? -0.9 : 0.9); }
    if (t) { t.owner = ""; t.z = 0; }
    p.hold = ""; p.load = 0;
  }

  // ---------------------------------------------------------------- falling, helping and betraying

  fall(id: string, side = 0, forward = 0, time = this.W.down): void {
    const p = this.state.players.get(id);
    if (!p?.alive || p.down > 0) return;
    const partner = p.arm;
    if (p.by) this.putDown(p.by);
    this.putDown(id);
    this.loose(id);
    p.down = time; p.falls++;
    p.vz = 3.2; p.z = Math.max(p.z, 0.03);
    p.vx += p.v * 0.5 + forward; p.vy += side * 2.4;
    p.v = 0; p.groove = 0; p.legs = Math.max(0, p.legs - 3);
    this.do("fall", id, p.x, p.y, "", side);
    // Arm in arm you go down together.
    const q = this.state.players.get(partner);
    if (q?.alive && q.down <= 0) { q.tilt += side * 0.75; if (this.rng() < 0.45) this.fall(partner, side, 0); }
    // Something falls out of your pockets.
    if (p.bag) { const what = p.bag[0]; p.bag = p.bag.slice(1); this.put(what === "w" ? "water" : "food", p.x + 0.8, p.y + (p.y > 0 ? -0.9 : 0.9)); }
    const m = this.meta.get(id)!;
    if (m.pushedBy && this.time - m.pushedAt < 2.2) { this.betrayed(m.pushedBy, id); m.pushedBy = ""; }
  }
  /** Everybody sees what you did. */
  betrayed(by: string, to: string): void {
    const p = this.state.players.get(by), q = this.state.players.get(to);
    if (!p || !q || by === to) return;
    if (!p.alive) { p.tickets++; return; }
    p.snake = this.W.snake;
    if (p.hearts) p.hearts--;
    this.loose(by);
    this.emit({ k: "betray", id: by, to, x: p.x, y: p.y });
  }
  /** Helping gives you new legs, and a heart when it was right in front of the bus. Not twice in a row for the same person. */
  thank(by: string, to: string, wait = 25): void {
    const p = this.state.players.get(by), m = this.meta.get(by);
    if (!p || !m || by === to) return;
    if (!p.alive) { p.tickets++; return; }
    if (this.time - (m.thanks.get(to) ?? -99) < wait) return;
    m.thanks.set(to, this.time);
    p.legs = Math.min(100, p.legs + this.W.thanks);
    if (p.hearts >= this.B.hearts || p.x - this.state.bus > this.B.rescue || !this.state.players.has(to)) return;
    p.hearts++;
    this.emit({ k: "heart", id: by, n: p.hearts, x: p.x, y: p.y });
  }

  put(kind: ThingKind, x: number, y: number, n = 0, a = 0): string {
    const t = new Thing(), id = `t${this.ids++}`;
    Object.assign(t, { kind, x, y, n, a });
    this.state.things.set(id, t);
    return id;
  }

  // ---------------------------------------------------------------- the bus

  /** The bus reached somebody. */
  private touch(id: string, p: Player): void {
    const B = this.B, s = this.state, x = p.x, y = p.y;
    if (p.by) this.putDown(p.by);
    const mercy = this.last ? B.ease : B.mercy;
    // In the last stretch it does not stop for anybody. Your hearts still count.
    this.hits++;
    // One at a time, but with a lot of people he drives on for the next one.
    if (!this.last && s.hunt > 0 && this.short(this.far()) > 1.6 * ++this.heartsTaken) s.hunt = Math.min(s.hunt, B.honk + B.chase * 0.7);
    else { this.caught(); if (!this.last) this.busStop = Math.max(this.busStop, B.pause); }
    if (p.hearts > 0) {
      p.hearts--; p.safe = mercy; p.vx = B.shove * 1.3; p.v = this.W.pace;
      this.emit({ k: "spared", id, x, y });
      return;
    }
    // At the start he only wants to scare you: the first time is free, and nobody has to get on yet.
    const soft = this.clock < B.grace && !this.last, m = this.meta.get(id)!, free = soft && (!m.spared || p.cards + 1 >= this.mode.warnings);
    if (soft) m.spared = true;
    if (!free) p.cards++;
    if (p.cards >= this.mode.warnings) return this.takeOut(id);
    if (free) this.emit({ k: "spared", id, x, y }); else this.emit({ k: "card", id, n: heartsOf(p, this.mode.warnings), x, y });
    this.free(id);
    m.pushedBy = "";
    // The flight itself takes almost a second. Leave time to steer before mercy ends.
    p.tilt = 0; p.down = this.last ? B.tumble : 1; p.vz = 5.5; p.z = 0.1; p.vx = B.shove * 1.05; p.vy = -p.y * 0.4; p.v = 0;
    p.safe = mercy; p.legs = Math.max(p.legs, 28);
  }
  /** Something black in front of his eyes: he brakes, and starts all over. */
  blind(): void { this.caught(); this.state.busV *= 0.3; this.busStop = Math.max(this.busStop, this.B.pause * 0.6); }
  /** Somebody on the bus helped. After a few times they get off again, once. */
  helped(id: string): void {
    const p = this.state.players.get(id), m = this.meta.get(id); if (!p || !m || p.alive) return;
    p.tickets++; p.good++;
    if (this.B.deeds > 0 && p.good >= this.B.deeds && !m.back && !this.last) { m.back = true; this.comeBack(id); }
  }
  /** The chase is over: the next one comes after a while. A furious driver waits less, and so does one who should have more people by now: sometimes he comes straight back. */
  private caught(): void {
    const s = this.state, far = this.far(), short = this.short(far); s.hunt = 0; s.prey = "";
    const again = short >= 1 && !this.twice; this.twice = again; this.heartsTaken = 0;
    this.calm = again ? this.B.pause + 1 : this.B.every * (s.angry > 0 || this.behind(far) ? 0.5 : this.few ? 2.2 : 1) * (0.85 + this.rng() * 0.3);
  }
  /** How far the road is behind the bus, from 0 to 1 at the last stretch. */
  private far(): number { return Math.min(1, Math.max(0, this.state.bus / (this.finish - this.mode.stretch))); }
  private get all(): number { let n = 0; for (const p of this.state.players.values()) if (p.inGame) n++; return n; }
  /** Enough people on the bus already: the others may walk to the last stretch, if they keep going. */
  private get few(): boolean { const all = this.all, keep = this.keep; return this.up().length <= keep && (all > keep || this.hits >= this.plan(all, 1)); }
  private get keep(): number { return Math.min(this.mode.left, Math.max(2, this.all - 1)); }
  /** Hearts that he wants to have by now. */
  private plan(all: number, far: number): number { const most = this.mode.warnings, keep = this.keep; return (Math.max(0, all - keep) * most + keep * (most - 1) * 0.7) * Math.min(1, far * 1.15); }
  /** How many people the driver still misses. He wants a few to be left for the last stretch. */
  private short(far: number): number {
    const all = this.all, up = this.up().length;
    return this.few ? 0 : (all - this.keep) * Math.min(1, Math.max(0, far * 2 - 0.15)) - (all - up);
  }
  /** Is he behind on his plan, in people or in hearts? */
  private behind(far: number): boolean {
    return !this.few && (this.short(far) > 0 || this.hits + 0.6 < this.plan(this.all, far));
  }
  /** On the other side of the ditch, where the bus is not. */
  beyond(p: { x: number; y: number }): boolean { const side = this.state.side; return side !== 0 && sideOf(p.y) !== side && inSplit(this.spotOf(p.x), this.W); }
  takeOut(id: string): void {
    const p = this.state.players.get(id)!, x = p.x, y = p.y;
    this.free(id);
    // Never two at the same moment, so that there is always an order.
    this.meta.get(id)!.outAt = this.clock + ++this.boarded * 1e-5;
    this.emit({ k: "out", id, x, y });
    this.board(id, p);
  }
  /** Onto the bus. From there you come back as a crow. */
  private board(id: string, p: Player): void {
    const m = this.meta.get(id)!, cards = p.cards, kos = p.kos, outAt = m.outAt;
    this.reset(p, m);
    m.outAt = Math.min(outAt, this.clock + 1);
    p.alive = false; p.form = CROW; p.cards = cards; p.kos = kos; p.bag = "";
    p.x = this.state.bus - 2; p.y = 0; p.z = 3; p.v = this.W.pace; p.barrierCd = 2; p.cd2 = 3; p.dashCd = 6;
  }
  /** Somebody gets off the bus and walks on, with one warning left. */
  comeBack(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!;
    this.reset(p, m);
    p.cards = Math.max(0, this.mode.warnings - 1); p.hearts = 1; p.legs = 75; p.tickets = 0; p.bag = "w";
    p.x = this.state.bus + 5; p.y = this.W.half - 1; p.safe = this.B.mercy + 2;
    this.emit({ k: "back", id, x: p.x, y: p.y });
  }

  private drive(dt: number): void {
    const s = this.state, B = this.B, up = this.up(), start = parts(s.route).length * this.W.part - this.W.part;
    if (!up.length) return;
    // Where the road splits he takes the side of whoever is last, and the other side has a free road.
    const fork = this.spotOf(s.bus + 2), split = fork.kind === "fork" && fork.u > SPLIT[0] * this.W.part - 6 && fork.u < SPLIT[1] * this.W.part;
    if (!split) s.side = 0;
    else if (!s.side) { s.side = sideOf(up.reduce((a, b) => (b[1].x < a[1].x ? b : a))[1].y); this.news(s.side < 0 ? "The bus goes left!" : "The bus goes right!", "The others have the road to themselves", false); this.do("horn", "", s.bus, 0, "", 1); }
    const mine = up.filter(([, p]) => !this.beyond(p)), those = mine.length ? mine : up;
    const last = those.reduce((a, b) => (b[1].x < a[1].x ? b : a)), rear = last[1].x, front = Math.max(...up.map(([, p]) => p.x)), far = this.far();
    if (!this.notes.last && front >= start) { this.notes.last = true; s.hunt = 0; s.prey = ""; this.news(...TITLE.last); this.do("horn", "", s.bus, 0, "", 2); }
    const pace = this.W.pace * (1 + this.mode.faster * far) * (s.angry > 0 ? 1.08 : 1), space = rear - s.bus;
    s.angry = Math.max(0, s.angry - dt); this.busStop = Math.max(0, this.busStop - dt);
    let want = pace;
    if (this.last) {
      const f = Math.min(1, Math.max(0, (s.bus - start + B.gap) / this.mode.stretch));
      want = this.W.pace * (1 + this.mode.faster + (B.last - 1 - this.mode.faster) * f);
    } else if (this.busStop > 0) want = 0;
    else if (s.hunt > 0) {
      // He honks first. Then he is right behind the last one, and stays there for as long as he wants.
      s.hunt += dt; const prey = s.players.get(s.prey);
      // He keeps his eyes on one person, until somebody else is clearly behind.
      if (!prey?.alive || this.beyond(prey) || prey.x > rear + 0.7) s.prey = last[0];
      const t = s.hunt - B.honk, needs = this.behind(far);
      if (t > B.chase + (needs ? B.more : 0)) this.caught();
      else if (t > 0) want = space > B.near && t < B.chase * 0.6 ? pace * 3 : pace * (needs ? B.fast + (B.fastest - B.fast) * Math.min(1, t / B.chase) : this.few ? B.easy * this.W.pace / pace : B.fast);
    } else {
      // At a bus stop there is more time to rest.
      this.calm -= dt * (within(this.spotOf(rear), "stop", this.W) ? 0.45 : 1);
      want = space < B.calm + 1 ? pace * 0.5 : pace;
      if (this.calm <= 0) { s.hunt = dt; s.prey = last[0]; this.do("horn", last[0], s.bus, 0, "", 3); }
    }
    s.busV += Math.max(-14 * dt, Math.min((s.hunt > B.honk ? 12 : 3) * dt, want - s.busV));
    const was = s.bus; s.bus += s.busV * dt;
    const gap = this.last ? B.gap * 0.6 : B.gap;
    if (rear - s.bus > gap) s.bus += Math.min(rear - s.bus - gap, 6 * dt);
    // The barriers are down for a bus too. But he rolls on until he touches whoever stands in front of them.
    for (const t of s.things.values()) if (t.kind === "train" && t.n === 2) { const stop = t.x - BARRIER - (this.few ? 4 : 0.3); if (was <= stop && s.bus > stop) { s.bus = stop; s.busV = 0; } else if (was <= stop && s.bus > t.x - 11) s.bus = Math.min(s.bus, was + 2.4 * dt); }
    // One at a time, from the back. The last one who walks has won, so the bus never takes everybody.
    for (const [id, p] of up.sort((a, b) => a[1].x - b[1].x)) {
      if (p.x > s.bus + 0.5 || p.safe > 0 || !p.alive || this.beyond(p)) continue;
      if (this.contestants > 1 && this.up().length <= 1) break;
      this.touch(id, p);
      if (!this.last) break;
    }
  }

  // ---------------------------------------------------------------- buttons

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m || !p.inGame) return;
    if (this.W.mirror && !p.bot) cmd = mirrored(cmd);
    if (this.state.phase === "lobby" || this.state.phase === "results") cmd = BUSY;
    if (this.grounds !== this.time || !this.ground) { this.ground = groundOf(this.state, this.W, () => true, "", this.state.timer); this.grounds = this.time; }
    const o = offer(this.state, id, p, this.W), was = p.groove;
    this.ground.steps = o.a === "step";
    this.ground.frozen = this.state.phase !== "playing";
    step(p, cmd, this.ground, dt);
    const a = cmd.a && !m.a, b = cmd.b && !m.b, c = cmd.c && !m.c;
    m.a = cmd.a; m.b = cmd.b; m.c = cmd.c;
    if (this.state.phase !== "playing") return;
    if (!p.alive) return moments.passenger(this, id, p, m, a, b, c);
    if (p.groove > was) moments.together(this, id, p);
    // Pushing a piano is holding the button, everything else is one press.
    if (o.a === "push" && cmd.a) { const t = this.state.things.get(o.aTo); if (t) { this.notes.pushing.add(id); m.piano += dt; } }
    if (a) this.help(id, p, m, o.a, o.aTo);
    if (b && p.dashCd <= 0) this.shove(id, p, o.b, o.bTo);
    if (c) {
      if (o.c === "loose") { this.loose(id); this.do("loose", id, p.x, p.y); }
      const q = o.c === "arm" ? this.state.players.get(o.cTo) : undefined;
      if (q) { p.arm = o.cTo; q.arm = id; this.do("arm", id, p.x, p.y, o.cTo); }
    }
  }

  private help(id: string, p: Player, m: WalkMeta, what: string, to: string): void {
    const q = this.state.players.get(to), t = this.state.things.get(to);
    if (what === "help" && q) {
      q.down = 0; q.z = 0; q.tilt = 0; q.safe = Math.max(q.safe, 0.8); q.v = p.v * 0.7; p.v *= 0.35; p.legs = Math.max(0, p.legs - 2);
      this.do("up", id, q.x, q.y, to);
      this.thank(id, to);
      // You help them up, and they hold on to you.
      if (!p.arm && !p.hold && !q.arm && p.snake <= 0) { p.arm = to; q.arm = id; }
    } else if (what === "carry" && q) {
      this.loose(id);
      p.hold = to; q.by = id; p.load = 1; q.groove = 0; m.help = 0;
      this.do("lift", id, p.x, p.y, to);
    } else if (what === "putdown") { this.putDown(id); this.do("loose", id, p.x, p.y); }
    else if (what === "jump") { const by = p.by; this.putDown(by); p.vz = 3; p.z = 0.6; p.vx = 1.5; this.do("loose", id, p.x, p.y); }
    else if (what === "lamp" && t && !t.owner) { t.owner = id; p.hold = to; p.load = 0.22; this.do("lamp", id, p.x, p.y); }
    else if (what === "umbrella" && t && !t.owner) { t.owner = id; p.hold = to; p.load = 0.12; this.do("umbrella", id, p.x, p.y); }
    else if (what === "bike" && t && t.n === 0) { this.free(id); t.owner = id; t.n = 2; p.by = to; p.tilt = 0; this.notes.ride.set(to, this.W.ride); this.do("bike", id, p.x, p.y); }
    else if ((what === "shake" || what === "shoo") && t) moments.shoo(this, id, t, what === "shoo");
  }

  private shove(id: string, p: Player, what: string, to: string): void {
    const W = this.W, q = this.state.players.get(to), side = q ? Math.sign(q.y - p.y) || (p.y > 0 ? 1 : -1) : 0;
    if (!what) return;
    p.dashCd = W.pushCooldown;
    if (what === "throw") {
      const t = this.state.things.get(p.hold);
      if (q) {
        const m = this.meta.get(to)!;
        this.putDown(id);
        // Over your shoulder, to where the bus comes from.
        m.pushedBy = id; m.pushedAt = this.time;
        q.z = 1.2; q.vx = -5 * W.push; q.down = 0;
        this.fall(to, side || 1, -1);
        q.vz = 4;
        this.do("throw", id, p.x, p.y, to);
      } else if (t) { this.putDown(id); t.x = p.x + 6; this.do("throw", id, p.x, p.y); }
      return;
    }
    if (what === "trip" && q) {
      const m = this.meta.get(to)!;
      this.loose(id);
      m.pushedBy = id; m.pushedAt = this.time;
      this.do("trip", id, p.x, p.y, to);
      this.fall(to, side, -1);
      p.v *= 1.05;
      return;
    }
    p.vx += 0.6; p.legs = Math.max(0, p.legs - 2);
    this.do("push", id, p.x, p.y, q ? to : "", side);
    if (!q) return;
    const m = this.meta.get(to)!, braced = q.arm ? 0.6 : 1;
    m.pushedBy = id; m.pushedAt = this.time;
    if (q.eat > 0) { p.eat = Math.min(W.eating, q.eat + 0.8); q.eat = 0; this.do("grab", id, p.x, p.y, to); }
    q.vy += side * 4.2 * W.push * braced; q.vx -= 0.7 * W.push; q.v *= 0.75;
    q.tilt += side * (0.62 + 0.55 * tired(q.legs)) * W.push * braced;
    if (q.hold) q.tilt += side * 0.35;
  }

  // ---------------------------------------------------------------- every tick

  tick(dt: number): void {
    this.time += dt;
    const s = this.state;
    if (s.phase === "playing") {
      this.clock += dt;
      this.walkers(dt);
      moments.run(this, dt);
      this.runBots(dt);
      this.drive(dt);
      const door = this.finish;
      if (!this.winner) for (const [id, p] of this.up().sort((a, b) => b[1].x - a[1].x)) if (p.x >= door) { this.winner = id; break; }
    } else if (s.phase === "countdown") this.runBots(dt);
    const before = s.phase;
    if (before === "playing") this.rank();
    this.stepPhase(dt);
  }

  /** Company, arms, carrying, falling and what is in your pockets. */
  private walkers(dt: number): void {
    const up = this.up(), W = this.W, mean = up.reduce((n, [, p]) => n + p.x, 0) / Math.max(1, up.length);
    for (const [id, p] of up) {
      const m = this.meta.get(id)!;
      p.dashCd = Math.max(0, p.dashCd - dt); p.snake = Math.max(0, p.snake - dt); p.safe = Math.max(0, p.safe - dt);
      let near = 0;
      for (const [i, q] of up) if (i !== id && Math.abs(q.x - p.x) < 3.4 && Math.abs(q.y - p.y) < 3.2 && !apart(this.state.route, W, p, q)) near++;
      p.near = near; p.lead = up.length > 1 ? Math.max(0, p.x - mean) : 0; p.kos = Math.max(0, Math.floor(p.x));
      if (p.arm) {
        const q = this.state.players.get(p.arm);
        if (!q?.alive || q.arm !== id) p.arm = "";
        else if (id < p.arm) this.linked(id, p, m, p.arm, q, dt);
      }
      if (p.hold) {
        const q = this.state.players.get(p.hold), t = this.state.things.get(p.hold);
        if (q) {
          q.x = p.x - 0.15; q.y = p.y; q.z = p.z + 0.95; q.aim = p.aim;
          m.help += dt;
          if (m.help > 7) { m.help = 0; this.thank(id, p.hold, 5); }
        } else if (t) { t.x = p.x + (t.kind === "umbrella" ? 0.15 : 0.4); t.y = p.y + 0.35; t.z = 1.1; } else { p.hold = ""; p.load = 0; }
      }
      // It takes a while to eat, and until then it is anybody's.
      if (p.eat > 0) { p.eat = Math.max(0, p.eat - dt); p.legs = Math.min(100, p.legs + W.kebab / W.eating * dt); }
      if (Math.abs(p.tilt) > 1 && p.down <= 0) this.fall(id, Math.sign(p.tilt));
      // You drink by yourself when your legs ask for it. Arm in arm you share.
      if (p.bag && p.legs < 45 && p.down <= 0 && !p.by) {
        const what = p.bag[0], much = what === "w" ? W.water : W.food, q = this.state.players.get(p.arm);
        p.bag = p.bag.slice(1);
        if (q?.alive) { p.legs = Math.min(100, p.legs + much * 0.65); q.legs = Math.min(100, q.legs + much * 0.65); this.do("share", id, p.x, p.y, p.arm); this.thank(id, p.arm, 12); }
        else { p.legs = Math.min(100, p.legs + much); this.do("drink", id, p.x, p.y, "", what === "w" ? 0 : 1); }
      }
    }
    for (const p of this.state.players.values()) if (p.inGame && !p.alive) { p.dashCd = Math.max(0, p.dashCd - dt); p.barrierCd = Math.max(0, p.barrierCd - dt); p.cd2 = Math.max(0, p.cd2 - dt); }
    this.bump(up);
  }
  /** Two people arm in arm: they walk equally fast, and the strong one pulls the tired one along. */
  private linked(a: string, p: Player, m: WalkMeta, b: string, q: Player, dt: number): void {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
    if (d > 3.2 || p.snake > 0 || q.snake > 0 || apart(this.state.route, this.W, p, q)) { this.loose(a); this.do("loose", a, p.x, p.y); return; }
    const pull = Math.max(-1.4, Math.min(1.4, (d - 0.74) * 5)) * dt, w = 0.5;
    p.x += dx / d * pull * w; p.y += dy / d * pull * w; q.x -= dx / d * pull * (1 - w); q.y -= dy / d * pull * (1 - w);
    // Side by side, not behind each other.
    const row = Math.max(-1, Math.min(1, dx)) * dt * 0.9;
    p.x += row; q.x -= row;
    const mid = (p.tilt + q.tilt) / 2, k = 1 - Math.exp(-2 * dt);
    p.tilt += (mid - p.tilt) * k; q.tilt += (mid - q.tilt) * k;
    const more = p.legs - q.legs, strong = more > 0 ? a : b, weak = more > 0 ? b : a;
    if (Math.abs(more) > 6) {
      const give = Math.min(2.6, Math.abs(more) * 0.05) * dt;
      // What it takes from one is less than what it gives the other, so two get further than one and one.
      if (more > 0) { p.legs -= give * 0.6; q.legs = Math.min(100, q.legs + give); } else { q.legs -= give * 0.6; p.legs = Math.min(100, p.legs + give); }
    }
    if (Math.abs(more) > 12) { const h = this.meta.get(strong)!; h.help += dt; if (h.help > 9) { h.help = 0; this.thank(strong, weak, 20); } }
  }
  private bump(up: [string, Player][]): void {
    const r = this.W.room / 2;
    for (let i = 0; i < up.length; i++) for (let k = i + 1; k < up.length; k++) {
      const p = up[i][1], q = up[k][1];
      if (p.by || q.by || p.z > 1 || q.z > 1) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy), gap = r * 2 - d;
      if (gap <= 0) continue;
      const linked = p.arm === up[k][0], nx = d > 1e-4 ? dx / d : 0, ny = d > 1e-4 ? dy / d : 1, g = Math.max(0, gap - (linked ? 0.12 : 0)) * 0.25;
      p.x -= nx * g; p.y -= ny * g; q.x += nx * g; q.y += ny * g;
      // Whoever walks into somebody on the ground trips over them.
      const [over, who] = p.down > 0 ? [q, up[k][0]] : [p, up[i][0]];
      if ((p.down > 0) !== (q.down > 0) && over.v > this.W.pace * 0.75 && over.down <= 0 && over.safe <= 0) { over.tilt += (ny || 1) * 0.16; if (Math.abs(over.tilt) > 0.9) this.do("bump", who, over.x, over.y); }
    }
  }
  private runBots(dt: number): void {
    const B = this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0];
    for (const [id, p] of [...this.state.players]) {
      const b = this.meta.get(id)?.brain;
      if (!b || !p.inGame) continue;
      if ((b.wait -= dt) <= 0) { b.wait = B.reaction * (0.7 + this.rng() * 0.6); if (this.state.phase === "playing") think(this, id, p, b, B.skill); }
      this.apply(id, { mx: b.mx, my: b.my, a: b.a, b: b.b, c: b.c }, dt);
      b.a = b.hold && b.a; b.b = b.c = false;
    }
  }

  // ---------------------------------------------------------------- the end

  protected forced(): string | undefined {
    if (this.winner) return this.winner;
    const limit = this.mode.timeLimit;
    if (limit > 0 && this.state.timer >= limit) {
      const up = this.up().sort((a, b) => b[1].x - a[1].x);
      if (up.length && (up.length === 1 || up[0][1].x - up[1][1].x > 0.3)) return up[0][0];
    }
    return undefined;
  }
  /** Who is where right now: first whoever walks, by how far, and then who got on the bus last. */
  private rank(): void {
    const all = [...this.state.players].filter(([, p]) => p.inGame), score = ([id, p]: [string, Player]) => (p.alive ? 1e6 + p.x : (this.meta.get(id)?.outAt ?? -1));
    const scores = all.map(score);
    all.forEach(([id, p], i) => { p.place = id === this.winner ? 1 : 1 + scores.filter((v, k) => v > scores[i] || (all[k][0] === this.winner)).length; });
  }
  protected result(): MatchResult {
    const r = super.result();
    // More than one round counts the rounds.
    if (this.mode.winsNeeded > 1 && !this.single) return r;
    for (const p of r.players) p.place = this.state.players.get(p.id)?.place || p.place;
    r.players.sort((a, b) => a.place - b.place);
    return r;
  }
  /** The two moments to choose from in this part, if it is a fork. */
  offered(part: number): [Kind, Kind] { return choices(this.content.levels[this.state.level] ?? Object.values(this.content.levels)[0], this.state.seed, part); }
}

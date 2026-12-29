import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { newBrain } from "./bots.ts";
import { YARD } from "./country.ts";
import { IDLE, Trailer, type Command, type Fx, type Player, type TruckState } from "./schema.ts";
import { TruckSim } from "./sim.ts";
import type { Content } from "./spec.ts";

// Practice before a match: a giraffe stands right behind you on the road, a yard is close in front of you, and you park it there backwards.
// That is the whole game once, in half a minute. Then somebody with a load waits outside, for you to steal it, and after that the others drive too.
// See "Practice" in CONTRIBUTING.md.

/** Metres of road between you and the yard, and how much of the road has to be straight. */
const AWAY = 58, STRAIGHT = 40;
/** The trailer that waits for you. */
const FIRST = "first";
/** The trailer of the first victim. It stands this far past the gate, waits until you are this close, and then crawls away with this speed. */
const PREY = "prey", PAST = 15, CLOSE = 26, CRAWL = 6.5;
interface Place { x: number; y: number; a: number }

export class PracticeSim extends TruckSim {
  /** You parked one, so now comes the second thing: stealing. */
  awake = false;
  /** You did that too, so from now on everybody plays. */
  mean = false;
  /** The victim saw you, and drives off. */
  private off = false;
  /** Where you bring it. */
  yard = 0;
  override gentle = true;
  private me = ""; private place: Place = { x: 0, y: 0, a: 0 };
  /** Seconds since your trailer is gone without having been parked. */
  private gone = 0;
  /** You want to go, but the giraffe is not on the hook yet. */
  eager = false; private astray = 0;

  begin(me: string): void {
    this.me = me; this.awake = this.mean = this.off = false; this.gone = 0;
    this.startMatch();
    this.state.botMode = "still";
    this.place = this.quiet();
    const p = this.state.players.get(me)!, t = new Trailer(), { x, y, a } = this.place, kind = Object.entries(this.content.loads).find(([, l]) => l.trick === "sleeps")?.[0] ?? Object.keys(this.content.loads)[0];
    this.put(p, x + Math.cos(a) * 2.4, y + Math.sin(a) * 2.4, a);
    Object.assign(t, { kind, x, y, a, to: this.yard, pay: 200, home: this.yard, stand: -1 });
    this.state.trailers.set(FIRST, t);
  }
  /** Without the giraffe there is nowhere to go. Whoever steps on it too soon only turns the wheels, and hears what comes first. */
  override apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id);
    if (id === this.me && !this.awake && p?.inGame && !p.trailer && this.state.trailers.has(FIRST)) {
      this.eager = cmd.gas !== 0 || (this.eager && cmd.steer !== 0);
      p.v = 0; cmd = { ...cmd, gas: 0, boost: false };
      // It always stands right behind you, also after you let it go somewhere.
      this.astray = p.can === "hitch" || p.back > 0 ? 0 : this.astray + dt;
      if (this.astray > 0.8) { const t = this.state.trailers.get(FIRST)!; this.astray = 0; this.put(p, t.x + Math.cos(t.a) * 2.4, t.y + Math.sin(t.a) * 2.4, t.a); }
    } else if (id === this.me) this.eager = false;
    else if (this.awake && !this.mean && p) cmd = p.trailer === PREY && this.off ? { ...cmd, gas: p.v > CRAWL ? 0 : cmd.gas, boost: false, hook: false } : { ...IDLE };
    // Standing still is what it has to do, so that is no reason to try the other way.
    if (this.awake && !this.mean && !this.off && id !== this.me) { const b = this.meta.get(id)?.brain; if (b) b.jam = b.flip = 0; }
    super.apply(id, cmd, dt);
  }
  wake(): void {
    this.awake = true; this.state.botMode = "fight";
    for (const [id, m] of this.meta) if (id !== this.me) m.brain = newBrain();
    this.tempt();
  }
  /** Whoever you can rob now, with something you can not miss. */
  get prey(): Player | null { return this.awake && !this.mean ? this.state.players.get(this.state.trailers.get(PREY)?.by ?? "") ?? null : null; }
  /** Somebody without a hurry waits right outside the gate, just when you know how it works. */
  private tempt(): void {
    const C = this.country, q = [...this.state.players].find(([id, p]) => id !== this.me && p.inGame && !p.trailer), D = C.depots[this.yard];
    const to = C.depots.filter((d) => d.n !== this.yard && this.state.want[d.n] !== 0).sort((m, n) => C.between(this.yard, n.n) - C.between(this.yard, m.n))[0], kind = Object.entries(this.content.loads).find(([, l]) => l.looks === "jelly")?.[0] ?? Object.keys(this.content.loads)[0];
    if (!q || !to) return;
    const gate = C.out(D, YARD.deep / 2 + 4, 0), g = C.guide(gate.x, gate.y, D.a, to.n, PAST, 3), a = Math.atan2(g.dy, g.dx);
    const t = new Trailer(); Object.assign(t, { kind, x: g.x, y: g.y, a, to: to.n, pay: 320, home: this.yard, stand: -1 }); this.state.trailers.set(PREY, t);
    this.off = false; this.put(q[1], g.x, g.y, a); this.jobs.hitch(q[0], PREY); q[1].safe = 0;
  }
  /** It was dumped or it is under water: once more, after you saw why. */
  get lost(): boolean { return !this.awake && this.gone > 1.4; }
  override tick(dt: number): void {
    super.tick(dt);
    // Nobody has to hurry here.
    this.state.clock = Math.max(this.state.clock, this.mode.shift * 0.7);
    if (this.awake && !this.mean) {
      const p = this.state.players.get(this.me)!, t = this.state.trailers.get(PREY), q = this.prey;
      if (t?.by === this.me) this.mean = true;
      // It got away, or it broke: there is always another one.
      else if (!q || q === p) { if (t) this.state.trailers.delete(PREY); this.tempt(); }
      else { q.safe = 0; this.off ||= !p.trailer && Math.hypot(q.x - p.x, q.y - p.y) < CLOSE; }
    }
    this.gone = this.state.trailers.has(FIRST) || this.state.players.get(this.me)?.trailer ? 0 : this.gone + dt;
  }

  /** A straight piece of road towards a yard where nobody is. */
  private quiet(): Place {
    const C = this.country, busy = new Set([...this.state.players].filter(([id, p]) => id !== this.me && p.inGame).map(([, p]) => this.nearestYard(p.x, p.y).n));
    let best = -Infinity, out: Place = { x: 0, y: 0, a: 0 };
    for (const d of C.depots) for (const r of C.roads) for (const stop of r.stops) if (stop.node === d.node) for (const way of [1, -1]) {
      const s = stop.s - way * AWAY;
      if (s < 8 || s > r.len - 8) continue;
      const here = C.at(r, s), ahead = C.at(r, s + way * STRAIGHT), a = Math.atan2(here.dy * way, here.dx * way), bend = Math.abs(here.dx * ahead.dx + here.dy * ahead.dy - 1) * 30 + Math.abs(ahead.h - here.h);
      const lane = Math.min(3, r.half * 0.45), score = -bend - (busy.has(d.n) ? 20 : 0) - (r.kind === "dirt" ? 15 : 0) - (here.bridge || ahead.bridge ? 10 : 0) - Math.abs(C.guide(here.x, here.y, a, d.n, 1).left - AWAY);
      if (score > best) { best = score; this.yard = d.n; out = { x: here.x - here.dy * way * lane, y: here.y + here.dx * way * lane, a }; }
    }
    return out;
  }
}

/** What to do now, as a short word for the page. */
export function stepOf(sim: PracticeSim, me: string, backing: boolean): "hitch" | "first" | "near" | "drive" | "round" | "back" | "straight" | "steal" | "grab" | "done" {
  const p = sim.state.players.get(me)!, t = sim.trailerOf(p);
  if (sim.awake) return sim.mean ? "done" : p.can === "steal" ? "grab" : "steal";
  if (!t) return p.can !== "hitch" ? "near" : sim.eager ? "first" : "hitch";
  if (p.grade) return "straight";
  return backing ? "back" : sim.country.ground(p.x, p.y).depot === t.to ? "round" : "drive";
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: TruckState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const { name, skin, color, cls } = live.players.get(me)! as Player, copy = structuredClone(content), { mode, level } = live;
  Object.assign(copy.modes[mode], { winBy: "none", teams: 0, countdown: 0, timeLimit: 0, respawn: true, shifts: 1, order: "dusk", goldAt: 0, orderAt: 0, shop: false });
  // An empty road, no rush orders, and nobody who steals the very first load.
  Object.assign(copy.world.main, { cars: 0, geese: 0, hikers: 0, coin: 0 });
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      const sim = used ?? new PracticeSim({ content: copy, rng: rngFrom(42), emit });
      if (!used) {
        sim.toLobby();
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color, cls });
        sim.setBots(3); sim.setBotLevel("easy"); sim.state.mode = mode; sim.state.level = level;
      }
      sim.begin(me);
      return sim;
    },
    over: (sim) => sim.lost,
    // With the nose first is not how it should be, but whoever does that knows where it goes.
    got(sim, fx) {
      const did = sim.now > LOOK && fx.some((f) => f.k === "paid" && f.id === me && f.grade !== -1);
      if (did) sim.wake();
      return did;
    },
  }, show);
}

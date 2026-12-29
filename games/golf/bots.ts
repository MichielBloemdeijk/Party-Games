import { effectsOf, hitSpeed, lies, roll, type Ball, type Bump } from "./ball.ts";
import { CELL, cellAt, clear, farFrom, middle, type Hole, type Point } from "./course.ts";
import type { Command, Player } from "./schema.ts";
import { IDLE } from "./schema.ts";
import type { GolfSim } from "./sim.ts";
import type { Rules } from "./spec.ts";
import { GRAB, powerOf, targetOf } from "./powers.ts";

/** Longest shot that a bot imagines, in seconds, and how many it imagines in one step. */
const AHEAD = 4, EACH = 2;
/** What the water costs, in units of way, and not knowing where the ball goes after a second bounce. */
const WATER = 14, UNSURE = 3;
/** What a present on the way is worth, in units of way. */
const PRESENT = 2.5;
/** After a bump while aiming it takes at least this many seconds to aim again. */
const AGAIN = 0.8;
/** Something that moves counts when it comes this close to the way of the ball. */
const NARROW = 1;

/**
 * Where a shot ends, as the way that is left to the cup. Lower is better, and below 0 it is in. `when` is the clock of the hole at the shot.
 * Like somebody who only has the dotted line, it knows nothing after the second bounce.
 */
export function outcome(from: Player | Ball, aim: number, power: number, h: Hole, R: Rules, when = from.t, presents: readonly Point[] = []): number {
  const v = hitSpeed(power, R), b: Ball = { x: from.x, y: from.y, vx: Math.cos(aim) * v, vy: Math.sin(aim) * v, t: when, shots: from.shots + 1, wet: 0, sunk: false, bx: from.x, by: from.y, ...effectsOf(from), sticky: from.sticky === 1 ? 2 : 0 };
  let t = 0, bounces = 0, extra = 0;
  const count: Bump = (what) => { if (what === "wall" || what === "bumper") bounces++; };
  for (; t < AHEAD; t += 1 / 30) {
    b.t += 1 / 30; roll(b, h, R, 1 / 30, count);
    if (!extra) for (const p of presents) if (Math.hypot(p.x - b.x, p.y - b.y) < GRAB) extra = PRESENT;
    if (bounces > 1) return farFrom(h, b.x, b.y) + UNSURE - extra;
    if (b.sunk) return -10 + t;
    if (b.wet > 0) return farFrom(h, from.x, from.y) + WATER;
    if (Math.abs(b.vx) + Math.abs(b.vy) < R.restSpeed / 2) break;
  }
  return farFrom(h, b.x, b.y) - extra;
}

/** Is there something that moves between here and the furthest place on the way that you can see? */
export function timed(h: Hole, from: Point): boolean {
  if (!h.mills.length && !h.sliders.length) return false;
  const to = ways(h, from).at(-1) ?? h.cup, dx = to.x - from.x, dy = to.y - from.y, long = dx * dx + dy * dy || 1;
  const off = (x: number, y: number) => { const k = Math.min(1, Math.max(0, ((x - from.x) * dx + (y - from.y) * dy) / long)); return Math.hypot(from.x + dx * k - x, from.y + dy * k - y); };
  return h.mills.some((m) => off(m.x, m.y) < m.long + NARROW) || h.sliders.some((s) => [0, 0.5, 1].some((k) => off(s.ax + (s.bx - s.ax) * k, s.ay + (s.by - s.ay) * k) < Math.max(s.w, s.h) / 2 + NARROW));
}

/** The places on the way to the cup that you can see from here. */
export function ways(h: Hole, from: Point): Point[] {
  const seen: Point[] = [];
  let i = cellAt(h, from.x, from.y);
  for (let n = 0; n < 60 && i >= 0; n++) {
    const c = i % h.cols, r = Math.floor(i / h.cols); let next = -1;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const x = c + u, y = r + v, k = y * h.cols + x;
      if (x < 0 || y < 0 || x >= h.cols || y >= h.rows || !(h.far[k] < (next < 0 ? h.far[i] : h.far[next])) || !clear(h, middle(h, i), middle(h, k))) continue;
      next = k;
    }
    // The way can also go through a pipe.
    const pipe = next < 0 ? undefined : h.pipes.find((p) => cellAt(h, p.x, p.y) === next);
    if (next < 0) break;
    const at = pipe ?? middle(h, next);
    if (clear(h, from, at)) seen.push(at);
    if (pipe) break;
    i = next;
  }
  return seen;
}

/** Does it make sense to use what they hold now? */
function sensible(sim: GolfSim, p: Player): boolean {
  const power = powerOf(p.item), h = sim.hole; if (!power) return false;
  if (power === "sticky") return !p.sticky && lies(p, sim.rules);
  if (power === "magnet") return !p.magnet && farFrom(h, p.x, p.y) < 14;
  if (power === "heavy") return !p.ghost && [...sim.state.players.values()].some((q) => q !== p && !q.ghost && sim.active(q) && Math.hypot(q.x - p.x, q.y - p.y) < 6);
  return !!targetOf(h, sim.rules, sim.state.players, p, power);
}
/** What somebody holds, and when they think of using it. */
export class Pocket {
  private item = 0; private wait = 0;
  /** True at the moment that they use it. `slow` is about how many seconds they need to see what it is and to choose the moment. */
  step(sim: GolfSim, p: Player, dt: number, slow: number): boolean {
    if (!p.item || p.sunk) { this.item = 0; return false; }
    if (this.item !== p.item) { this.item = p.item; this.wait = slow * (0.7 + sim.rng() * 0.8); }
    if ((this.wait -= dt) > 0) return false;
    if (sensible(sim, p)) return true;
    this.wait = 0.4; return false;
  }
}

/** Imagines a few shots, picks the best, and then does not hit it perfectly. It takes about as long as a person for it. */
export class Brain {
  /** 0..1, the same for the whole match. */
  readonly skill: number;
  /** Seconds until they hit, or below 0 when their ball did not lie still yet. */
  private wait = -1; private left = 0;
  /** So many seconds too late, which they do not know. */
  private late = 0;
  private fresh = true;
  private best: { aim: number; power: number; end: number } | null = null;
  private pocket = new Pocket();
  private goal: Point | null = null;
  constructor(skill: number) { this.skill = skill; }
  /** A new hole begins. */
  reset(): void { this.wait = -1; this.best = null; this.goal = null; this.fresh = true; }

  think(sim: GolfSim, p: Player, dt: number): Command {
    // Their own ball rolls in another way then, so they aim again.
    if (this.pocket.step(sim, p, dt, sim.bot.think)) { this.best = null; this.left = 0; if (this.wait >= 0) this.wait = Math.max(this.wait, AGAIN); return { ...IDLE, use: true }; }
    return this.shoot(sim, p, dt);
  }
  private shoot(sim: GolfSim, p: Player, dt: number): Command {
    const B = sim.bot, R = sim.rules, h = sim.seen(p), rng = sim.rng, worse = 1 + B.spread * (1 - this.skill * 2), off = () => (rng() + rng() + rng() - 1.5) * worse, look = () => { this.left = Math.max(1, Math.round(B.tries / worse)); this.best = null; };
    if (!lies(p, R)) {
      // Somebody bumped them while they were aiming.
      if (this.wait >= 0 && p.wet <= 0) { this.wait = Math.max(this.wait, AGAIN); this.best = null; this.left = 0; } else this.wait = -1;
      return IDLE;
    }
    // The cup that they aimed for has closed.
    if (this.wait >= 0 && this.goal && this.goal !== h.cup && Math.hypot(this.goal.x - h.cup.x, this.goal.y - h.cup.y) > 1) { this.wait = Math.max(this.wait, AGAIN); this.best = null; this.left = 0; }
    this.goal = h.cup;
    if (this.wait < 0) {
      this.wait = Math.max(B.least, B.think * (0.4 + worse * 0.6) * (0.75 + rng() * 0.5)) + (this.fresh ? B.first : 0) + (timed(h, p) ? B.timing : 0);
      this.late = off() * B.late; this.fresh = false; look();
    } else if (!this.best && !this.left) look();
    this.wait = Math.max(0, this.wait - dt);
    if (this.left > 0) {
      const seen = ways(h, p), near = Math.hypot(h.cup.x - p.x, h.cup.y - p.y), presents = p.item ? [] : sim.pads;
      for (let k = 0; k < EACH && this.left > 0; k++, this.left--) {
        // Mostly towards something on the way, further along is better, and sometimes any direction, for a bounce.
        const goal = seen.length ? seen[seen.length - 1 - Math.floor(rng() ** 2 * seen.length)] : null, wild = !goal || rng() < 0.25;
        const aim = wild ? rng() * Math.PI * 2 : Math.atan2(goal.y - p.y, goal.x - p.x) + (rng() - 0.5) * 0.12;
        const power = Math.min(1, Math.max(0.03, near < CELL * 5 && !wild ? 0.12 + rng() * 0.55 : 0.25 + rng() * 0.75));
        const end = outcome(p, aim, power, h, R, p.t + this.wait - this.late, presents);
        if (!this.best || end < this.best.end) this.best = { aim, power, end };
      }
    }
    if (this.wait > 0 || !this.best) return IDLE;
    const { aim, power } = this.best;
    this.wait = -1; this.best = null;
    return { aim: aim + off() * B.wobble, power: Math.min(1, Math.max(0, power * (1 + off() * B.sloppy))), hit: true };
  }
}

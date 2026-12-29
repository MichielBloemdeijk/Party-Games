import { hitSpeed, lies, roll, type Ball } from "./ball.ts";
import { CELL, cellAt, clear, farFrom, middle, type Hole, type Point } from "./course.ts";
import type { Command, Player } from "./schema.ts";
import { IDLE } from "./schema.ts";
import type { GolfSim } from "./sim.ts";
import type { Rules } from "./spec.ts";

/** Longest shot that a bot imagines, in seconds, and how many it imagines in one step. */
const AHEAD = 4, EACH = 2;
/** What the water costs, in units of way. */
const WATER = 14;

/** Where a shot ends, as the way that is left to the cup. Lower is better, and below 0 it is in. */
export function outcome(from: Player | Ball, aim: number, power: number, h: Hole, R: Rules): number {
  const v = hitSpeed(power, R), b: Ball = { x: from.x, y: from.y, vx: Math.cos(aim) * v, vy: Math.sin(aim) * v, t: from.t, shots: 0, wet: 0, sunk: false, bx: 0, by: 0 };
  let t = 0;
  for (; t < AHEAD; t += 1 / 30) {
    b.t += 1 / 30; roll(b, h, R, 1 / 30);
    if (b.sunk) return -10 + t;
    if (b.wet > 0) return farFrom(h, from.x, from.y) + WATER;
    if (Math.abs(b.vx) + Math.abs(b.vy) < R.restSpeed / 2) break;
  }
  return farFrom(h, b.x, b.y);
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

/** Imagines a few shots, picks the best, and then does not hit it perfectly. */
export class Brain {
  /** 0..1, the same for the whole match. */
  readonly skill: number;
  private wait = -1; private left = 0;
  private best: { aim: number; power: number; end: number } | null = null;
  constructor(skill: number) { this.skill = skill; }
  reset(): void { this.wait = -1; this.best = null; }

  think(sim: GolfSim, p: Player, dt: number): Command {
    const B = sim.content.bots.main, R = sim.rules, h = sim.hole, worse = 1 + B.spread * (1 - this.skill * 2);
    if (!lies(p, R)) { this.reset(); return IDLE; }
    if (this.wait < 0) { this.wait = B.think * worse * (0.6 + sim.rng() * 0.8); this.left = Math.max(1, Math.round(B.tries / worse)); this.best = null; }
    this.wait -= dt;
    if (this.left > 0) {
      const seen = ways(h, p), near = Math.hypot(h.cup.x - p.x, h.cup.y - p.y);
      for (let k = 0; k < EACH && this.left > 0; k++, this.left--) {
        // Mostly towards something on the way, further along is better, and sometimes any direction, for a bounce.
        const goal = seen.length ? seen[seen.length - 1 - Math.floor(sim.rng() ** 2 * seen.length)] : null, wild = !goal || sim.rng() < 0.25;
        const aim = wild ? sim.rng() * Math.PI * 2 : Math.atan2(goal.y - p.y, goal.x - p.x) + (sim.rng() - 0.5) * 0.12;
        const power = Math.min(1, Math.max(0.03, near < CELL * 5 && !wild ? 0.12 + sim.rng() * 0.55 : 0.25 + sim.rng() * 0.75));
        const end = outcome(p, aim, power, h, R);
        if (!this.best || end < this.best.end) this.best = { aim, power, end };
      }
    }
    if (this.wait > 0 || !this.best) return IDLE;
    const off = () => (sim.rng() + sim.rng() + sim.rng() - 1.5) * worse, { aim, power } = this.best;
    this.reset();
    return { aim: aim + off() * B.wobble, power: Math.min(1, Math.max(0, power * (1 + off() * B.sloppy))), hit: true };
  }
}

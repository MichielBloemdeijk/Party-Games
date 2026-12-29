import { CELL, CUP, PIPE, SLOPES, THIN, farFrom, groundAt, inWind, type Hole, type Point } from "./course.ts";
import { lies } from "./ball.ts";
import type { Rules } from "./spec.ts";

// Power-ups: presents on the grass with something in them that you use once. What they do to a rolling ball is in ball.ts, because your own
// browser has to know it too. Here is where they lie, what comes out, and whom it hits.

export const POWERS = ["heavy", "sticky", "magnet", "egg", "freeze", "swap"] as const;
export type Power = (typeof POWERS)[number];
/** `item` of a player is 0 for nothing, and otherwise one of these. */
export const powerOf = (item: number): Power | null => POWERS[item - 1] ?? null;
export const itemOf = (power: Power): number => POWERS.indexOf(power) + 1;
/** Does it do something to somebody else? */
export const against = (power: Power | null): boolean => power === "egg" || power === "freeze" || power === "swap";

export const ABOUT: Record<Power, { name: string; about: string }> = {
  heavy: { name: "Heavy ball", about: "Knocks everybody aside" },
  sticky: { name: "Sticky ball", about: "Next shot sticks to what it hits" },
  magnet: { name: "Magnet", about: "The hole pulls your ball" },
  egg: { name: "Egg", about: "Makes a ball roll crooked" },
  freeze: { name: "Freeze", about: "Puts a ball on ice" },
  swap: { name: "Swap", about: "Trade places" },
};

/** How often each one comes out, and how much more often for whoever has the fewest points. */
const LUCK: Record<Power, [number, number]> = { heavy: [1, 0], sticky: [1, 0], magnet: [1, 0.6], egg: [1, 0], freeze: [1, 0], swap: [0.6, 0.6] };
/** `behind` is the part of the others that has more points, 0..1. Alone there is nobody to do something to. */
export function draw(rng: () => number, behind: number, alone: boolean): Power {
  const list = POWERS.filter((p) => !alone || !against(p)), odds = list.map((p) => LUCK[p][0] + LUCK[p][1] * behind);
  let k = rng() * odds.reduce((a, b) => a + b, 0);
  return list[odds.findIndex((o) => (k -= o) < 0)] ?? list[0];
}

// ---------------------------------------------------------------- where they lie

/** How close the middle of a ball has to come. */
export const GRAB = 1;
/** At most this many, in twos at three places along the way. */
const ALONG = [0.72, 0.48, 0.26], BESIDE = 2, APART = 2.6;
const kept = new WeakMap<Hole, Point[]>();
/** The same places every time, so that nobody has to send them. On dry grass, and never at a tee, the cup, a pipe or something in the way. */
export function padsOf(h: Hole): Point[] {
  let out = kept.get(h); if (out) return out;
  const spots: (Point & { far: number })[] = [], longest = Math.max(...h.tees.map((t) => farFrom(h, t.x, t.y)).filter(Number.isFinite), 1);
  for (let y = 1; y < h.h; y += 0.5) for (let x = 1; x < h.w; x += 0.5) if (roomy(h, x, y)) { const far = farFrom(h, x, y); if (Number.isFinite(far)) spots.push({ x, y, far }); }
  out = [];
  for (const part of ALONG) for (let n = 0, first: Point | null = null; n < BESIDE; n++) {
    const off = (s: Point & { far: number }) => Math.abs(s.far - longest * part) + (first ? Math.abs(Math.hypot(s.x - first.x, s.y - first.y) - 3.5) * 0.5 : 0);
    let best: (typeof spots)[number] | null = null;
    for (const s of spots) if (off(s) < (best ? off(best) : 3) - 1e-9 && out.every((p) => Math.hypot(p.x - s.x, p.y - s.y) > APART)) best = s;
    if (!best) break;
    first ??= best; out.push({ x: best.x, y: best.y });
  }
  kept.set(h, out); return out;
}
const line = (x: number, y: number, s: { ax: number; ay: number; bx: number; by: number }): number => {
  const dx = s.bx - s.ax, dy = s.by - s.ay, k = Math.min(1, Math.max(0, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - s.ax - dx * k, y - s.ay - dy * k);
};
/** Does something that moves come by here, with this much room next to it? */
const swept = (h: Hole, x: number, y: number, room: number): boolean => h.mills.some((m) => Math.hypot(m.x - x, m.y - y) < m.long + THIN + room) || h.sliders.some((s) => line(x, y, s) < Math.hypot(s.w, s.h) / 2 + room);
function roomy(h: Hole, x: number, y: number): boolean {
  const near = (p: Point, r: number) => Math.hypot(p.x - x, p.y - y) < r;
  if (near(h.cup, CUP + 3) || h.tees.some((t) => near(t, 3))) return false;
  if (groundAt(h, x, y) !== "." || [0, 1, 2, 3, 4, 5, 6, 7].some((a) => groundAt(h, x + Math.cos((a * Math.PI) / 4) * 0.9, y + Math.sin((a * Math.PI) / 4) * 0.9) !== ".")) return false;
  if (h.walls.some((w) => line(x, y, w) < w.r + 0.9) || h.posts.some((p) => near(p, p.r + 1)) || swept(h, x, y, 0.7)) return false;
  if (h.boosts.some((b) => near(b, CELL)) || h.fans.some((f) => inWind(f, x, y) > 0)) return false;
  return !h.pipes.some((p) => near(p, PIPE + 1.2) || near({ x: p.tx, y: p.ty }, PIPE + 1.2));
}

// ---------------------------------------------------------------- whom it hits

export interface Target { x: number; y: number; vx: number; vy: number; t: number; wet: number; sunk: boolean; ghost: boolean; alive: boolean; inGame: boolean; /** Nobody can do anything to them before this moment of their clock. */ safe: number }
/** Would a ball that is put here stay here? A block that slides by could push it into the water. */
const calm = (h: Hole, p: Point): boolean => { const k = groundAt(h, p.x, p.y); return (k === "." || k === "," || k === "i") && !SLOPES[k] && !swept(h, p.x, p.y, 0.5) && !h.fans.some((f) => inWind(f, p.x, p.y) > 0) && !h.boosts.some((b) => Math.abs(b.x - p.x) < CELL / 2 && Math.abs(b.y - p.y) < CELL / 2); };
/** Trading places only pays when they are this much closer. */
const WORTH = 2;
/**
 * Always the ball closest to the hole that isn't yours. Not somebody who can't be bumped yet, who is in the water or who was just hit by another one.
 * To trade places both balls have to lie still on flat ground, and theirs has to be closer. Null when there is nobody.
 */
export function targetOf<P extends Target>(h: Hole, R: Rules, players: Iterable<readonly [string, P]>, me: P, power: Power): [string, P] | null {
  if (!against(power) || me.ghost || me.sunk || me.wet > 0) return null;
  const swap = power === "swap"; if (swap && (!lies(me, R) || !calm(h, me))) return null;
  let best: [string, P] | null = null, least = swap ? farFrom(h, me.x, me.y) - WORTH : Infinity;
  for (const [id, p] of players) {
    if (p === me || !p.alive || !p.inGame || p.sunk || p.ghost || p.wet > 0 || p.safe > p.t || (swap && (!lies(p, R) || !calm(h, p)))) continue;
    const far = farFrom(h, p.x, p.y); if (far < least) { least = far; best = [id, p]; }
  }
  return best;
}

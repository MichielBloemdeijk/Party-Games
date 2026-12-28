import type { Piece } from "./schema.ts";
import { UNIT, rotate, turnOf, type Turn, type Vec } from "./pieces.ts";

// How a piece stands on whatever you put it on, for building by hand. The server only checks the result.

/** First b, then a. */
export const both = ([a, b, c, w]: Turn, [x, y, z, q]: Turn): Turn => [w * x + a * q + b * z - c * y, w * y - a * z + b * q + c * x, w * z + a * y - b * x + c * q, w * q - a * x - b * y - c * z];
export const undone = ([a, b, c, w]: Turn): Turn => [-a, -b, -c, w];
/** A turn around one of the axes: 0 tilts forwards, 1 rolls over, 2 turns around. */
export const about = (axis: 0 | 1 | 2, a: number): Turn => { const q: Turn = [0, 0, 0, Math.cos(a / 2)]; q[axis] = Math.sin(a / 2); return q; };
/** The shortest way to turn straight up into this direction. */
export function towards([x, y, z]: Vec): Turn {
  if (z < -0.9999) return [1, 0, 0, 0];
  const l = Math.hypot(-y, x, 1 + z);
  return [-y / l, x / l, 0, (1 + z) / l];
}
/** The straight direction that is closest: what a piece most likely stands on. */
export function straight(v: Vec): Vec {
  const i = v.map(Math.abs).reduce((m, a, k, l) => (a > l[m] + 1e-6 ? k : m), 2), out: Vec = [0, 0, 0];
  out[i] = Math.sign(v[i]) || 1;
  return out;
}
/** A piece in your hand: where it touches, which way is away from there, how high above it, and how it is turned on it. */
export interface Hand { at: Vec; n: Vec; high: number; rest: Turn }
/** `n` is for a round planet, where away from the ground is another way everywhere. */
export function pickUp(p: Pick<Piece, "x" | "y" | "z" | "qx" | "qy" | "qz" | "qw">, n?: Vec): Hand {
  const q = turnOf(p);
  n ??= straight(rotate(q, [0, 0, 1]));
  return { at: [p.x / 1000, p.y / 1000, p.z / 1000], n, high: 0, rest: both(undone(towards(n)), q) };
}
/** Where that puts the piece, the way the server wants it. */
export function poseOf(h: Hand): Pick<Piece, "x" | "y" | "z" | "qx" | "qy" | "qz" | "qw"> {
  const q = both(towards(h.n), h.rest), l = Math.hypot(...q) || 1, [qx, qy, qz, qw] = q.map((v) => Math.round((v / l) * UNIT)), [x, y, z] = h.at.map((v, i) => Math.round((v + h.n[i] * h.high) * 1000));
  return { x, y, z, qx, qy, qz, qw };
}
/** Rounds a place to a quarter of a metre, but not the way out of the surface that it is on. */
export function snapped(at: Vec, n: Vec, step = 0.25): Vec {
  const flat = Math.max(...n.map(Math.abs)) > 0.98, to = at.map((v, i) => (flat && Math.abs(n[i]) > 0.5 ? v : Math.round(v / step) * step)) as Vec;
  // On a slope it slides back to the surface, or it would sink in.
  const deep = at.reduce((sum, v, i) => sum + (v - to[i]) * n[i], 0);
  return to.map((v, i) => v + n[i] * deep) as Vec;
}

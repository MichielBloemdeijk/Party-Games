import { BARRIER_HALF_THICK as T } from "./config.ts";

/** The fittings on a slightly turned obstacle are hit on the side where they are drawn. */
export function obstacleTurn(look: string, x: number, y: number): number {
  return look === "pillar" ? 0 : look === "rock" ? x * 2.3 + y * 1.7 : Math.sin(x * 7.1 + y * 3.3) * 0.16;
}

export interface Wall { x: number; y: number; a: number; len: number; r?: undefined }
export interface Round { x: number; y: number; r: number }
/** Anything that stands in the way. */
export type Solid = Wall | Round;

/** Circle against a barrier or obstacle: the push-out normal and depth, or null. Most are far away, so that is checked first. */
export function circleHitsWall(x: number, y: number, r: number, w: Solid): { nx: number; ny: number; depth: number } | null {
  if (w.r !== undefined) {
    const dx = x - w.x, dy = y - w.y, most = r + w.r + 1e-6;
    if (dx * dx + dy * dy > most * most) return null;
    const d = Math.hypot(dx, dy), depth = r + w.r - d;
    return depth <= 0 ? null : d > 1e-9 ? { nx: dx / d, ny: dy / d, depth } : { nx: 1, ny: 0, depth };
  }
  const L = w.len / 2;
  const dx = x - w.x, dy = y - w.y, most = r + T + L + 1e-6;
  if (dx * dx + dy * dy > most * most) return null;
  const c = Math.cos(w.a), s = Math.sin(w.a);
  const u = dx * c + dy * s, v = -dx * s + dy * c;
  const cu = Math.max(-T, Math.min(T, u)), cv = Math.max(-L, Math.min(L, v));
  let nu = u - cu, nv = v - cv;
  const d = Math.hypot(nu, nv);
  if (d >= r) return null;
  let depth: number;
  if (d > 1e-9) { nu /= d; nv /= d; depth = r - d; }
  else { nu = u >= 0 ? 1 : -1; nv = 0; depth = r + T - Math.abs(u); }
  return { nx: nu * c - nv * s, ny: nu * s + nv * c, depth };
}

/** Does the segment p→q cross the barrier or obstacle? */
export function segmentHitsWall(px: number, py: number, qx: number, qy: number, w: Solid): boolean {
  if (w.r !== undefined) {
    const dx = qx - px, dy = qy - py, t = Math.max(0, Math.min(1, ((w.x - px) * dx + (w.y - py) * dy) / (dx * dx + dy * dy || 1)));
    return Math.hypot(px + dx * t - w.x, py + dy * t - w.y) < w.r;
  }
  const c = Math.cos(w.a), s = Math.sin(w.a);
  const local = (x: number, y: number) => [(x - w.x) * c + (y - w.y) * s, -(x - w.x) * s + (y - w.y) * c];
  const p = local(px, py), q = local(qx, qy), half = [T, w.len / 2];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 2; i++) {
    const d = q[i] - p[i];
    if (Math.abs(d) < 1e-9) { if (Math.abs(p[i]) > half[i]) return false; continue; }
    const a = (-half[i] - p[i]) / d, b = (half[i] - p[i]) / d;
    t0 = Math.max(t0, Math.min(a, b));
    t1 = Math.min(t1, Math.max(a, b));
    if (t0 > t1) return false;
  }
  return true;
}

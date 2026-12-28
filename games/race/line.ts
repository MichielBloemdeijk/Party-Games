import { along, nearest, type Path, type Track } from "./track.ts";
import type { Drive } from "./spec.ts";

// The ideal line: as wide as possible round every corner, and how fast you can go on it. Bots drive on it, and the road gets dark from tyres there.

export interface Line {
  /** Metres to the right of the middle, per point of the lap. */
  lat: Float64Array;
  /** 1 / radius of the line itself. */
  bend: Float64Array;
  /** The fastest speed without drifting that still lets you brake in time for what comes. */
  fast: Float64Array;
  /** The same for somebody who drifts. */
  slide: Float64Array;
}
/** Keep this far from the edge: half a car and a little. */
const MARGIN = 1.7;

function bendOf(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d = Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay);
  return d > 1e-9 ? (2 * cross) / d : 0;
}

/** Every point moves to where the line bends as much as the average of the points before and after it, first in large steps and then in small ones. */
function ideal(p: Path): Float64Array {
  const n = p.n, lat = new Float64Array(n), x = new Float64Array(n), y = new Float64Array(n), sin = p.a.map(Math.sin), cos = p.a.map(Math.cos);
  const put = (i: number, v: number) => { const m = Math.max(0, p.half[i] - MARGIN); lat[i] = Math.max(-m, Math.min(m, v)); x[i] = p.x[i] - sin[i] * lat[i]; y[i] = p.y[i] + cos[i] * lat[i]; };
  for (let i = 0; i < n; i++) put(i, 0);
  const at = (i: number) => ((i % n) + n) % n;
  for (let step = 64; step >= 1; step >>= 1) {
    for (let pass = Math.round(60 * Math.sqrt(step)); pass > 0; pass--) for (let i = 0; i < n; i += step) {
      const a = at(i - step), aa = at(i - 2 * step), b = at(i + step), bb = at(i + 2 * step);
      const want = (bendOf(x[aa], y[aa], x[a], y[a], x[i], y[i]) + bendOf(x[i], y[i], x[b], y[b], x[bb], y[bb])) / 2, was = lat[i];
      // How much one metre to the side changes the bend here.
      const now = bendOf(x[a], y[a], x[i], y[i], x[b], y[b]); put(i, was + 0.05);
      const slope = (bendOf(x[a], y[a], x[i], y[i], x[b], y[b]) - now) / (lat[i] - was || 0.05);
      put(i, Math.abs(slope) > 1e-9 ? was + Math.max(-1.5, Math.min(1.5, (want - now) / slope)) * 0.7 : was);
    }
    if (step > 1) for (let i = 0; i < n; i += step) { const j = at(i + step), long = i + step < n ? step : n - i; for (let k = 1; k < Math.min(step, long); k++) put(i + k, lat[i] + ((lat[j] - lat[i]) * k) / long); }
  }
  for (let pass = 0; pass < 6; pass++) { const was = lat.slice(); for (let i = 0; i < n; i++) put(i, was[i] * 0.5 + (was[at(i - 1)] + was[at(i + 1)]) * 0.25); }
  return lat;
}

/** How fast you can be everywhere, when you can slow down by `brake` per second. */
function speeds(p: Path, bend: Float64Array, grip: number, top: number, brake: number): Float64Array {
  const n = p.n, v = new Float64Array(n);
  for (let i = 0; i < n; i++) v[i] = Math.min(top, Math.sqrt((grip * bank(p, i)) / Math.max(1e-6, Math.abs(bend[i]))));
  for (let k = 2 * n - 1; k >= 0; k--) { const i = k % n, j = (i + 1) % n; v[i] = Math.min(v[i], Math.sqrt(v[j] ** 2 + 2 * brake * p.step)); }
  return v;
}
/** A corner that leans in holds you better. */
export const bank = (p: Path, i: number): number => 1 + Math.max(-0.2, Math.min(0.5, -p.tilt[i] * Math.sign(p.bend[i]) * 1.6));

const made = new WeakMap<Track, { key: string; line: Line }>();
export function lineOf(t: Track, R: Pick<Drive, "grip" | "driftGrip" | "top" | "brake">): Line {
  const key = [R.grip, R.driftGrip, R.top, R.brake].join(), old = made.get(t);
  if (old?.key === key) return old.line;
  const p = t.paths[0], lat = old?.line.lat ?? ideal(p), n = p.n, bend = new Float64Array(n);
  const x = (i: number) => p.x[i] - Math.sin(p.a[i]) * lat[i], y = (i: number) => p.y[i] + Math.cos(p.a[i]) * lat[i];
  for (let i = 0; i < n; i++) { const a = (i + n - 3) % n, b = (i + 3) % n; bend[i] = bendOf(x(a), y(a), x(i), y(i), x(b), y(b)); }
  const line = { lat, bend, fast: speeds(p, bend, R.grip * 0.93, R.top + 14, R.brake * 0.8), slide: speeds(p, bend, R.driftGrip * 0.8, R.top + 14, R.brake * 0.8) };
  made.set(t, { key, line });
  return line;
}
/** Where the line is at a place on the lap. */
export const lineAt = (t: Track, line: Line, s: number): number => along(t.paths[0], line.lat, s);
export const speedAt = (t: Track, list: Float64Array, s: number): number => list[nearest(t.paths[0], s)];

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
  corners: Corner[];
  /** The fastest speed on every shortcut, along its middle and without drifting. */
  cuts: Float64Array[];
  /** How many metres every shortcut runs over the lap before it leaves it. */
  leaves: number[];
}
/** A place where the line really bends. */
export interface Corner {
  /** Metres along the lap where it begins and how long it is. */
  s: number; long: number;
  /** 1 to the right, -1 to the left. */
  dir: number;
  /** How far it turns in all, in radians. */
  angle: number;
  /** The most it bends: 1 / radius. */
  tight: number;
}
/** Bots never drift on a shortcut, and there is little room to slide on it. */
const CUT = 1.1;
/** Keep this far from the edge: half a car and a little. */
const MARGIN = 1.7;

function bendOf(ax: number, ay: number, bx: number, by: number, cx: number, cy: number): number {
  const cross = (bx - ax) * (cy - ay) - (by - ay) * (cx - ax), d = Math.hypot(bx - ax, by - ay) * Math.hypot(cx - bx, cy - by) * Math.hypot(cx - ax, cy - ay);
  return d > 1e-9 ? (2 * cross) / d : 0;
}

/** The line that bends least in all. Every point moves to where that is so, given its neighbours, first with a few points far apart and then with more. */
function ideal(p: Path): Float64Array {
  const n = p.n, lat = new Float64Array(n), most = p.half.map((h) => Math.max(0, h - MARGIN));
  for (const step of [16, 8, 4, 2, 1]) {
    const m = Math.floor(n / step), at = Array.from({ length: m }, (_, k) => Math.round((k * n) / m)), nx = at.map((i) => -Math.sin(p.a[i])), ny = at.map((i) => Math.cos(p.a[i])), l = at.map((i) => lat[i]), x = at.map((i, k) => p.x[i] + nx[k] * l[k]), y = at.map((i, k) => p.y[i] + ny[k] * l[k]);
    for (let pass = 0; pass < 500; pass++) for (let k = 0; k < m; k++) {
      const a = (k + m - 1) % m, b = (k + 1) % m, aa = (k + m - 2) % m, bb = (k + 2) % m, i = at[k];
      const gx = 6 * x[k] - 4 * (x[a] + x[b]) + x[aa] + x[bb], gy = 6 * y[k] - 4 * (y[a] + y[b]) + y[aa] + y[bb];
      l[k] = Math.max(-most[i], Math.min(most[i], l[k] - ((gx * nx[k] + gy * ny[k]) / 6) * 1.5)); x[k] = p.x[i] + nx[k] * l[k]; y[k] = p.y[i] + ny[k] * l[k];
    }
    for (let k = 0; k < m; k++) { const from = at[k], long = (at[(k + 1) % m] - from + n) % n || n; for (let j = 0; j < long; j++) lat[(from + j) % n] = l[k] + ((l[(k + 1) % m] - l[k]) * j) / long; }
  }
  return lat;
}

/** The fastest you can leave this edge and still be slow enough for the road where you come down. With some room, because you often hop once more. */
function leap(p: Path, v: Float64Array, edge: number, top: number, gravity: number): number {
  const up = (p.z[edge] - p.z[Math.max(0, edge - 1)]) / p.step;
  for (let go = top; go > 20; go -= 1) {
    let i = edge + 1; const high = (d: number) => p.z[edge] + up * d - (gravity / 2) * (d / go) ** 2;
    while (i < p.n - 1 && (p.hole[i] || high((i - edge) * p.step) > p.z[i])) i++;
    let ok = true; for (let k = i; k < p.n && (k - i) * p.step < go * 0.6; k++) if (v[k] < go * 1.25) ok = false;
    if (ok) return go;
  }
  return 20;
}

/** How fast you can be everywhere, when you can slow down by `brake` per second. With `gravity`, a leap is also no faster than what comes after the landing allows. */
function speeds(p: Path, bend: Float64Array, grip: number, top: number, brake: number, gravity = 0): Float64Array {
  const n = p.n, v = new Float64Array(n), air = new Uint8Array(n);
  // Nobody brakes in the air, and you land a good bit after the hole.
  for (let i = 0; i < n; i++) if (p.hole[i]) for (let k = 0; k * p.step < 16; k++) air[p.closed ? (i + k) % n : Math.min(n - 1, i + k)] = 1;
  for (let i = 0; i < n; i++) v[i] = Math.min(top, Math.sqrt((grip * bank(p, i)) / Math.max(1e-6, Math.abs(bend[i]))));
  // Come out of a bend slowly when a leap follows, so that there is time to get to the middle.
  if (gravity) for (let i = 1; i < n; i++) if (p.hole[i] && !p.hole[i - 1]) for (let k = 1; k * p.step < 32 && k < i; k++) if (v[i - k] < top) v[i - k] *= 0.8;
  if (gravity) for (let i = 1; i < n; i++) if (p.hole[i] && !p.hole[i - 1]) v[i - 1] = Math.min(v[i - 1], leap(p, v, i - 1, top, gravity));
  for (let k = p.closed ? 2 * n - 1 : n - 2; k >= 0; k--) { const i = k % n, j = (i + 1) % n; v[i] = Math.min(v[i], p.hole[j] || air[j] ? v[j] : Math.sqrt(v[j] ** 2 + 2 * brake * p.step)); }
  return v;
}
/** A corner that leans in holds you better. */
export const bank = (p: Path, i: number): number => 1 + Math.max(-0.2, Math.min(0.5, -p.tilt[i] * Math.sign(p.bend[i]) * 1.6));

/** Corners start where the line bends more than a car at full speed really notices. */
const BENDS = 0.011;
function cornersOf(p: Path, bend: Float64Array): Corner[] {
  const n = p.n, out: Corner[] = [], sign = (i: number) => (Math.abs(bend[i % n]) > BENDS ? Math.sign(bend[i % n]) : 0);
  let start = 0; while (start < n && sign(start)) start++;
  for (let k = start; k < start + n; k++) {
    const dir = sign(k); if (!dir) continue;
    let end = k, angle = 0, tight = 0, calm = 0;
    // A short straight bit in the middle does not make it two corners.
    for (let j = k; j < start + n && calm < 7 && sign(j) !== -dir; j++) { if (sign(j)) { calm = 0; end = j; } else calm++; }
    for (let j = k; j <= end; j++) { angle += Math.abs(bend[j % n]) * p.step; tight = Math.max(tight, Math.abs(bend[j % n])); }
    out.push({ s: (k % n) * p.step, long: (end - k + 1) * p.step, dir, angle, tight });
    k = end;
  }
  return out;
}

/** Where the middle of a shortcut is no longer on the road of the lap. */
function leaves(main: Path, q: Path, from: number): number {
  let at = nearest(main, from);
  for (let i = 0; i < q.n; i++) {
    const far = (k: number) => Math.hypot(main.x[k] - q.x[i], main.y[k] - q.y[i]);
    while (far((at + 1) % main.n) < far(at)) at = (at + 1) % main.n;
    if (far(at) > main.half[at]) return i * q.step;
  }
  return 0;
}

const made = new WeakMap<Track, { key: string; line: Line }>();
export function lineOf(t: Track, R: Pick<Drive, "grip" | "driftGrip" | "top" | "brake" | "gravity">): Line {
  const key = [R.grip, R.driftGrip, R.top, R.brake, R.gravity].join(), old = made.get(t);
  if (old?.key === key) return old.line;
  const p = t.paths[0], lat = old?.line.lat ?? ideal(p), n = p.n, bend = new Float64Array(n);
  const x = (i: number) => p.x[i] - Math.sin(p.a[i]) * lat[i], y = (i: number) => p.y[i] + Math.cos(p.a[i]) * lat[i];
  for (let i = 0; i < n; i++) { const a = (i + n - 3) % n, b = (i + 3) % n; bend[i] = bendOf(x(a), y(a), x(i), y(i), x(b), y(b)); }
  const line: Line = { lat, bend, corners: cornersOf(p, bend), cuts: t.paths.slice(1).map((c) => speeds(c, c.bend, R.grip * CUT, R.top + 14, R.brake * 0.8, R.gravity)), leaves: t.cuts.map((c, i) => leaves(p, t.paths[i + 1], c.from)), fast: speeds(p, bend, R.grip * 0.93, R.top + 14, R.brake * 0.8), slide: speeds(p, bend, R.driftGrip * 0.88, R.top + 14, R.brake * 0.85) };
  made.set(t, { key, line });
  return line;
}
/** Where the line is at a place on the lap. */
export const lineAt = (t: Track, line: Line, s: number): number => along(t.paths[0], line.lat, s);
export const speedAt = (t: Track, list: Float64Array, s: number): number => list[nearest(t.paths[0], s)];

// The race track through the office: one round line that never crosses itself. The rules, the prediction in the browser and the picture all use this.
const LINE = [[0, -12], [9, -12.3], [18, -11], [22, -4.5], [18, 2], [12.5, 4.5], [11.5, 11], [4, 14], [-3, 11], [-4.5, 3.5], [-10.5, 1.5], [-14.5, 8.5], [-20.5, 8.5], [-24, 1.5], [-21, -8], [-10, -11.8]];
/** How many points the line has. Point 0 is the start. */
export const POINTS = 240;
/** Size for which the numbers above are metres. */
const SIZE = 24;
/** Where the doors are, 0..1 along the line, and how much room is left there. Both streams have to go through. */
export const DOORS = [{ u: 0.2375, w: 2.05 }, { u: 0.5, w: 2.15 }, { u: 0.782, w: 2.05 }];

/** Where there is room to overtake: here the track is wider. */
const ROOMY = [{ u: 0, far: 9 }, { u: 0.67, far: 6 }];
/** The short cut through the meeting room: from which point of the line to which, how far it bends along with the track at both ends, and how far in the doors are. */
const CUT = { from: 71, to: 131, bend: 6, parts: 28, door: 6 };

/** The short cut, as a line of its own. `a` and `b` = how many metres along it the doors stand, `w` = half its width. */
export interface Cut { at: { x: number; y: number; dx: number; dy: number }[]; long: number; w: number; a: number; b: number; /** The two points of the track that it joins, 0..1. */ from: number; to: number; box: [number, number, number, number] }
export interface Course { /** Of every point: x, y, the way it goes (dx, dy), and half the width. */ at: { x: number; y: number; dx: number; dy: number; w: number }[]; long: number; cut: Cut }
type P = [number, number];
const even = (q: P[]): P[] => {
  const n = q.length, far = [0]; for (let i = 0; i < n; i++) far.push(far[i] + Math.hypot(q[(i + 1) % n][0] - q[i][0], q[(i + 1) % n][1] - q[i][1]));
  const out: P[] = []; for (let i = 0, k = 0; i < POINTS; i++) { const t = (i / POINTS) * far[n]; while (far[k + 1] < t) k++; const f = (t - far[k]) / (far[k + 1] - far[k]), a = q[k], b = q[(k + 1) % n]; out.push([a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f]); }
  return out;
};
let base: P[] | null = null;
function line(): P[] {
  if (base) return base;
  const n = LINE.length, raw: P[] = [];
  for (let i = 0; i < n * 60; i++) { const k = Math.floor(i / 60), f = (i % 60) / 60, [a, b, c, d] = [-1, 0, 1, 2].map((o) => LINE[(k + o + n) % n]), v = (j: number) => 0.5 * (2 * b[j] + (c[j] - a[j]) * f + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * f * f + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * f * f * f); raw.push([v(0), v(1)]); }
  let q = even(raw);
  for (let i = 0; i < 30; i++) q = q.map((p, k) => { const a = q[(k + POINTS - 1) % POINTS], b = q[(k + 1) % POINTS]; return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4]; });
  return (base = even(q));
}
const made = new Map<number, Course>();
export function course(r: number): Course {
  let c = made.get(r); if (c) return c;
  const k = r / SIZE, q = line().map(([x, y]) => [x * k, y * k]);
  let long = 0; for (let i = 0; i < POINTS; i++) { const b = q[(i + 1) % POINTS]; long += Math.hypot(b[0] - q[i][0], b[1] - q[i][1]); }
  // The width never gets so small that two chairs don't fit, also in a small office.
  const thin = Math.max(2.5, 2.62 * k), roomy = Math.max(2.6, 3.05 * k);
  c = { long, at: q.map(([x, y], i) => {
    const a = q[(i + POINTS - 1) % POINTS], b = q[(i + 1) % POINTS], l = Math.hypot(b[0] - a[0], b[1] - a[1]); let w = thin;
    for (const d of ROOMY) { const f = Math.min(1, Math.max(0, (Math.abs(((i / POINTS - d.u + 1.5) % 1) - 0.5) * long - d.far) / 5)); w = Math.max(w, roomy + (thin - roomy) * f * f * (3 - 2 * f)); }
    const wide = w; for (const d of DOORS) { const off = Math.abs(((i / POINTS - d.u + 1.5) % 1) - 0.5) * long, s = Math.min(1, Math.max(0, (off - 0.7) / 3.2)); w = Math.min(w, Math.max(2, d.w * Math.min(1.1, k + 0.1)) + (wide - d.w) * s * s * (3 - 2 * s)); }
    return { x, y, dx: (b[0] - a[0]) / l, dy: (b[1] - a[1]) / l, w };
  }), cut: null! };
  c.cut = short(c, k);
  if (made.size > 20) made.clear();
  made.set(r, c);
  return c;
}
function short(c: Course, k: number): Cut {
  const p = c.at[CUT.from], q = c.at[CUT.to], b = CUT.bend * k, X = [p.x, p.x + p.dx * b, q.x - q.dx * b, q.x], Y = [p.y, p.y + p.dy * b, q.y - q.dy * b, q.y], at: Cut["at"] = [];
  for (let i = 0; i <= CUT.parts; i++) { const t = i / CUT.parts, u = 1 - t, v = (P: number[]) => u * u * u * P[0] + 3 * u * u * t * P[1] + 3 * u * t * t * P[2] + t * t * t * P[3], d = (P: number[]) => u * u * (P[1] - P[0]) + 2 * u * t * (P[2] - P[1]) + t * t * (P[3] - P[2]), l = Math.hypot(d(X), d(Y)); at.push({ x: v(X), y: v(Y), dx: d(X) / l, dy: d(Y) / l }); }
  let long = 0; for (let i = 0; i < CUT.parts; i++) long += Math.hypot(at[i + 1].x - at[i].x, at[i + 1].y - at[i].y);
  const xs = at.map((o) => o.x), ys = at.map((o) => o.y);
  return { at, long, w: 1.45, a: CUT.door * k, b: long - CUT.door * k, from: CUT.from / POINTS, to: CUT.to / POINTS, box: [Math.min(...xs) - 3, Math.min(...ys) - 3, Math.max(...xs) + 3, Math.max(...ys) + 3] };
}
export interface Side { /** Metres along the short cut. */ m: number; /** How far to the right of its middle. */ off: number; dx: number; dy: number }
/** Where (x, y) is in the short cut, or null when it is nowhere near. */
export function inCut(c: Course, x: number, y: number, to: Side = { m: 0, off: 0, dx: 1, dy: 0 }): Side | null {
  const q = c.cut, B = q.box; if (x < B[0] || y < B[1] || x > B[2] || y > B[3]) return null;
  const step = q.long / (q.at.length - 1); let far = 1e9;
  for (let i = 0; i < q.at.length - 1; i++) {
    const a = q.at[i], b = q.at[i + 1], ex = b.x - a.x, ey = b.y - a.y, l = ex * ex + ey * ey, f = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / l)), dx = x - a.x - ex * f, dy = y - a.y - ey * f, d = dx * dx + dy * dy; if (d >= far) continue;
    far = d; const s = Math.sqrt(l); to.m = (i + f) * step; to.dx = ex / s; to.dy = ey / s; to.off = dx * -to.dy + dy * to.dx;
  }
  return to;
}
/** The spot `m` metres along the short cut. */
export function cutAt(c: Course, m: number, off = 0): { x: number; y: number; dx: number; dy: number } { const q = c.cut, t = Math.max(0, Math.min(0.9999, m / q.long)) * (q.at.length - 1), i = Math.floor(t), f = t - i, a = q.at[i], b = q.at[i + 1], dx = a.dx + (b.dx - a.dx) * f, dy = a.dy + (b.dy - a.dy) * f, l = Math.hypot(dx, dy); return { x: a.x + (b.x - a.x) * f - (dy / l) * off, y: a.y + (b.y - a.y) * f + (dx / l) * off, dx: dx / l, dy: dy / l }; }

/** The spot at `u` (0..1 is one round) along the line, and `off` metres to the right of it. */
export function spotOn(c: Course, u: number, off = 0): { x: number; y: number; dx: number; dy: number; w: number } {
  const t = (((u % 1) + 1) % 1) * POINTS, i = Math.floor(t) % POINTS, f = t - Math.floor(t), a = c.at[i], b = c.at[(i + 1) % POINTS], dx = a.dx + (b.dx - a.dx) * f, dy = a.dy + (b.dy - a.dy) * f, l = Math.hypot(dx, dy);
  return { x: a.x + (b.x - a.x) * f - (dy / l) * off, y: a.y + (b.y - a.y) * f + (dx / l) * off, dx: dx / l, dy: dy / l, w: a.w + (b.w - a.w) * f };
}
export interface Near { /** Where along the line, 0..1. */ u: number; /** How far to the right of it. */ off: number; dx: number; dy: number; w: number }
/** The place on the line that is closest to (x, y). */
export function nearest(c: Course, x: number, y: number, to: Near = { u: 0, off: 0, dx: 1, dy: 0, w: 1 }): Near {
  // First roughly, then exactly. Two parts of the line are never close enough to mix up.
  let best = 0, far = 1e9;
  for (let k = 0, first = 0; k < POINTS / 6 + 11; k++) {
    if (k === POINTS / 6) first = best + POINTS - 5;
    const i = k < POINTS / 6 ? k * 6 : (first + k - POINTS / 6) % POINTS, p = c.at[i], d = (p.x - x) ** 2 + (p.y - y) ** 2; if (d < far) { far = d; best = i; }
  }
  const p = c.at[best], next = (x - p.x) * p.dx + (y - p.y) * p.dy >= 0, i = next ? best : (best + POINTS - 1) % POINTS, a = c.at[i], b = c.at[(i + 1) % POINTS], ex = b.x - a.x, ey = b.y - a.y, f = Math.max(0, Math.min(1, ((x - a.x) * ex + (y - a.y) * ey) / (ex * ex + ey * ey)));
  const dx = a.dx + (b.dx - a.dx) * f, dy = a.dy + (b.dy - a.dy) * f, l = Math.hypot(dx, dy), mx = a.x + ex * f, my = a.y + ey * f;
  to.u = ((i + f) / POINTS) % 1; to.dx = dx / l; to.dy = dy / l; to.off = (x - mx) * -to.dy + (y - my) * to.dx; to.w = a.w + (b.w - a.w) * f;
  return to;
}
/** From a to b along the line, -0.5..0.5. */
export const gap = (a: number, b: number) => ((b - a + 1.5) % 1) - 0.5;

/** Where the n-th (1..) to finish parks: next to the line, over the wall, in a row that grows on both sides. */
export function stand(c: Course, n: number): { x: number; y: number } { const k = Math.floor(n / 2) * (n % 2 ? -1 : 1); return spotOn(c, (k * 1.3) / c.long, spotOn(c, 0).w + 1.2); }

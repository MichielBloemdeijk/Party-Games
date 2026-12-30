// A track as numbers: where the road goes, how wide, how high, and what lies on it. The rules, the bots and the drawing all use this.
// No graphics here. How to describe a track is at the top of tracks/index.ts.

/** What is next to the road, and how fast you get there. `drop` is nothing at all. */
export type Ground = "road" | "kerb" | "tarmac" | "grass" | "sand" | "snow" | "drop";

/** `at` says where along the lap: 3 is the middle of corner 3, and 3.5 is halfway to corner 4. It stays right when other corners move. */
type At = number;
export interface Piece { from: At; to: At }
export interface TrackDef {
  name: string;
  /** The corners of the road before they are rounded: x and y in metres, and the radius of the round. y goes to the right of x. */
  corners: [x: number, y: number, radius: number][];
  /** Where the start line is. Leave at least 120 m of straight road behind it. */
  start: At;
  /** Road from edge to edge, in metres. */
  width: number;
  widths?: [At, number][];
  /** Height of the middle of the road. It goes over smoothly from one to the next. */
  heights?: [At, number][];
  /** Degrees that the outside of a corner lies higher. */
  banks?: [At, number][];
  /** What is next to the road: how many metres until the wall, and what it is made of. */
  verge: { wide: number; ground: Ground };
  verges?: (Piece & { /** -1 is left, 1 is right, 0 both. */ side: -1 | 0 | 1; wide: number; ground: Ground; /** No wall at the end: you fall off. */ open?: boolean })[];
  /** Ramps. `long` metres of slope up to `high`, and then nothing at all for `hole` metres. */
  jumps?: { at: At; long: number; high: number; hole?: number }[];
  /** Straights where the wing opens for whoever is close behind somebody. */
  wings: Piece[];
  /** Strips that push you. `side` from -1, the left edge, to 1. */
  pads: { at: At; side: number }[];
  /** Rows of item boxes across the road. */
  boxes: { at: At; count: number; /** Around where in the road. */ side?: number; /** How far apart, in metres. */ apart?: number }[];
  /** The Surge lane: off the ideal line, and slower ground. Give it a place with enough verge, or a wide road. */
  surges: { at: At; side: number; long: number }[];
  /** Other ways. They leave the road at `from` and come back at `to`, through these corners. */
  cuts?: { from: At; to: At; name: string; /** In which part of their laps bots go this way, 0..1. For a fork, where both ways are as good. Left out: now and then, and the better ones more. */ often?: number; corners: [x: number, y: number, radius: number][]; width: number; verge: { wide: number; ground: Ground; open?: boolean }; ground?: Ground; heights?: [part: number, height: number][]; jump?: { part: number; long: number; high: number; hole?: number }; pads?: { part: number; side: number }[]; boxes?: { part: number; count: number }[] }[];
}

/** Metres between two points of a path. */
export const STEP = 2;
export const KERB = 1.4;
const GROUNDS: Ground[] = ["road", "kerb", "tarmac", "grass", "sand", "snow", "drop"];

/** One road: the lap itself (closed) or a shortcut. All arrays have one value per STEP. */
export interface Path {
  n: number; length: number; step: number; closed: boolean;
  x: Float64Array; y: Float64Array; z: Float64Array;
  /** Direction, which keeps counting: it never jumps from pi to -pi. */
  a: Float64Array;
  /** 1 / radius. Above 0 is a corner to the right. */
  bend: Float64Array;
  /** Half of the road. */
  half: Float64Array;
  /** Metres higher per metre to the right. */
  tilt: Float64Array;
  /** Metres next to the road, left and right, what is there, and whether you fall off at the end. */
  left: Float64Array; right: Float64Array; leftGround: Uint8Array; rightGround: Uint8Array; leftOpen: Uint8Array; rightOpen: Uint8Array;
  /** No road here: you have to be in the air. */
  hole: Uint8Array;
  ground: Ground;
}
export interface Pad { path: number; s: number; side: number; x: number; y: number; z: number; a: number }
export interface Box { path: number; s: number; x: number; y: number; z: number; row: number }
/** A small battery on the road, `lat` metres right of the middle. */
export interface Cell { s: number; lat: number; x: number; y: number; z: number; a: number }
export interface Surge { s: number; long: number; lat: number }
export interface Cut { from: number; to: number; name: string; often?: number }
export interface Track {
  def: TrackDef;
  /** Metres of one lap. */
  length: number;
  /** 0 is the lap, the others are the shortcuts. */
  paths: Path[];
  /** By path number minus one. */
  cuts: Cut[];
  pads: Pad[]; boxes: Box[]; cells: Cell[]; surges: Surge[];
  wings: { from: number; to: number }[];
  jumps: { path: number; s: number; long: number; high: number; hole: number }[];
  /** Metres from the start line for a place such as 3.5. */
  where(at: At): number;
}

const wrap = (s: number, L: number) => ((s % L) + L) % L;
const smooth = (t: number) => t * t * (3 - 2 * t);
export const turn = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** Rounds the corners of a line. Gives points about STEP apart, and how far along each corner is. */
function round(corners: readonly [number, number, number][], closed: boolean): { pts: [number, number][]; mids: number[]; length: number } {
  const n = corners.length, line: [number, number][] = [], midIndex: number[] = [];
  const put = (x: number, y: number) => { const p = line.at(-1); if (!p || Math.hypot(p[0] - x, p[1] - y) > 1e-6) line.push([x, y]); };
  for (let i = 0; i < n; i++) {
    const [x, y, r] = corners[i], prev = corners[(i + n - 1) % n], next = corners[(i + 1) % n];
    if (!closed && (i === 0 || i === n - 1)) { put(x, y); midIndex.push(line.length - 1); continue; }
    const l1 = Math.hypot(prev[0] - x, prev[1] - y), l2 = Math.hypot(next[0] - x, next[1] - y), u = [(prev[0] - x) / l1, (prev[1] - y) / l1], v = [(next[0] - x) / l2, (next[1] - y) / l2];
    const open = Math.acos(Math.max(-1, Math.min(1, u[0] * v[0] + u[1] * v[1]))), bend = Math.PI - open;
    if (bend < 0.01) { put(x, y); midIndex.push(line.length - 1); continue; }
    // How far from the corner the round begins. Never past the middle of the way to the next corner.
    const room = Math.min(l1, l2) * 0.499, cut = Math.min(room, r / Math.tan(open / 2)), R = cut * Math.tan(open / 2);
    const mx = u[0] + v[0], my = u[1] + v[1], m = Math.hypot(mx, my), far = Math.hypot(cut, R), cx = x + (mx / m) * far, cy = y + (my / m) * far;
    const from = Math.atan2(y + u[1] * cut - cy, x + u[0] * cut - cx), sweep = turn(Math.atan2(y + v[1] * cut - cy, x + v[0] * cut - cx) - from), parts = Math.max(2, Math.ceil(Math.abs(sweep) * R / 0.5));
    for (let k = 0; k <= parts; k++) { put(cx + Math.cos(from + (sweep * k) / parts) * R, cy + Math.sin(from + (sweep * k) / parts) * R); if (k === parts >> 1) midIndex.push(line.length - 1); }
  }
  if (closed) line.push([...line[0]]);
  const along = [0];
  for (let i = 1; i < line.length; i++) along.push(along[i - 1] + Math.hypot(line[i][0] - line[i - 1][0], line[i][1] - line[i - 1][1]));
  const length = along.at(-1)!, count = Math.max(4, Math.round(length / STEP)), pts: [number, number][] = [];
  for (let i = 0, k = 0; i < count + (closed ? 0 : 1); i++) {
    const s = (i / count) * length;
    while (k < line.length - 2 && along[k + 1] < s) k++;
    const t = (s - along[k]) / Math.max(1e-9, along[k + 1] - along[k]);
    pts.push([line[k][0] + (line[k + 1][0] - line[k][0]) * t, line[k][1] + (line[k + 1][1] - line[k][1]) * t]);
  }
  return { pts, mids: midIndex.map((i) => along[i]), length };
}

function lay(points: [number, number][], closed: boolean, ground: Ground): Path {
  const n = points.length, idx = (i: number) => (closed ? (i + n) % n : Math.max(0, Math.min(n - 1, i)));
  let pts = points;
  // A round that begins at once feels like a jerk in the wheel, so every corner gets a little way in and out.
  for (let pass = 0; pass < 14; pass++) pts = pts.map((p, i) => (!closed && (i < 2 || i > n - 3) ? p : [p[0] * 0.5 + (pts[idx(i - 1)][0] + pts[idx(i + 1)][0]) * 0.25, p[1] * 0.5 + (pts[idx(i - 1)][1] + pts[idx(i + 1)][1]) * 0.25]));
  const f = () => new Float64Array(n), b = () => new Uint8Array(n);
  let length = 0;
  for (let i = 0; i < (closed ? n : n - 1); i++) length += Math.hypot(pts[idx(i + 1)][0] - pts[i][0], pts[idx(i + 1)][1] - pts[i][1]);
  const p: Path = { n, length, step: length / (closed ? n : n - 1), closed, x: f(), y: f(), z: f(), a: f(), bend: f(), half: f(), tilt: f(), left: f(), right: f(), leftGround: b(), rightGround: b(), leftOpen: b(), rightOpen: b(), hole: b(), ground };
  let last = 0;
  for (let i = 0; i < n; i++) {
    const [x0, y0] = pts[idx(i - 1)], [x1, y1] = pts[idx(i + 1)], a = Math.atan2(y1 - y0, x1 - x0);
    p.x[i] = pts[i][0]; p.y[i] = pts[i][1];
    p.a[i] = last = i ? last + turn(a - last) : a;
  }
  for (let i = 0; i < n; i++) p.bend[i] = turn(p.a[idx(i + 1)] - p.a[idx(i - 1)]) / (p.step * (closed || (i > 0 && i < n - 1) ? 2 : 1));
  return p;
}

/** A value for every point, from a few of them. Smooth from one to the next. */
function spread(out: Float64Array, keys: [number, number][], L: number, step: number, closed: boolean): void {
  if (!keys.length) return;
  const k = [...keys].sort((a, b) => a[0] - b[0]);
  if (closed) { k.unshift([k.at(-1)![0] - L, k.at(-1)![1]]); k.push([k[1][0] + L, k[1][1]]); }
  for (let i = 0, j = 0; i < out.length; i++) {
    const s = i * step;
    while (j < k.length - 2 && k[j + 1][0] <= s) j++;
    const [a, va] = k[j], [b, vb] = k[Math.min(k.length - 1, j + 1)];
    out[i] = va + (vb - va) * smooth(Math.max(0, Math.min(1, (s - a) / Math.max(1e-6, b - a))));
  }
}

function build(def: TrackDef): Track {
  const { pts, mids, length: raw } = round(def.corners, true), n = def.corners.length;
  const rawAt = (at: number) => { const i = Math.floor(at), a = mids[((i % n) + n) % n], b = mids[(((i + 1) % n) + n) % n], gap = wrap(b - a, raw) || raw; return wrap(a + gap * (at - i), raw); };
  // The first point is the start line.
  const first = Math.round((rawAt(def.start) / raw) * pts.length) % pts.length, shift = (first / pts.length) * raw;
  const main = lay([...pts.slice(first), ...pts.slice(0, first)], true, "road"), L = main.length;
  const where = (at: number) => wrap(((rawAt(at) - shift) / raw) * L, L), at = (s: number) => Math.round(wrap(s, L) / main.step) % main.n;
  const over = (p: Piece, f: (i: number) => void) => { const a = where(p.from), long = wrap(where(p.to) - a, L); for (let s = 0; s <= long; s += main.step) f(at(a + s)); };
  spread(main.half, def.widths?.length ? def.widths.map(([a, w]) => [where(a), w / 2]) : [[0, def.width / 2]], L, main.step, true);
  if (def.heights) spread(main.z, def.heights.map(([a, h]) => [where(a), h]), L, main.step, true);
  if (def.banks) { spread(main.tilt, def.banks.map(([a, d]) => [where(a), Math.tan((d * Math.PI) / 180)]), L, main.step, true); const way = main.bend.map((_, i) => { let sum = 0; for (let k = -8; k <= 8; k++) sum += main.bend[(i + k + main.n) % main.n]; return Math.max(-1, Math.min(1, (sum / 17) * 60)); }); for (let i = 0; i < main.n; i++) main.tilt[i] *= -way[i]; }
  main.left.fill(def.verge.wide); main.right.fill(def.verge.wide);
  main.leftGround.fill(GROUNDS.indexOf(def.verge.ground)); main.rightGround.fill(GROUNDS.indexOf(def.verge.ground));
  for (const v of def.verges ?? []) over(v, (i) => {
    const g = GROUNDS.indexOf(v.ground), open = v.open ? 1 : 0;
    if (v.side <= 0) { main.left[i] = v.wide; main.leftGround[i] = g; main.leftOpen[i] = open; }
    if (v.side >= 0) { main.right[i] = v.wide; main.rightGround[i] = g; main.rightOpen[i] = open; }
  });
  // Walls that come closer do so over a few metres, never all at once.
  for (const side of [main.left, main.right]) for (let pass = 0; pass < 10; pass++) { const was = side.slice(); for (let i = 0; i < main.n; i++) side[i] = was[i] * 0.5 + (was[(i + 1) % main.n] + was[(i + main.n - 1) % main.n]) * 0.25; }
  const jumps: Track["jumps"] = [];
  const leap = (path: Path, number: number, s: number, j: { long: number; high: number; hole?: number }) => {
    const hole = j.hole ?? 0, i0 = Math.round((s - j.long) / path.step), i1 = Math.round(s / path.step), i2 = Math.round((s + hole) / path.step), k = (i: number) => (path.closed ? (i + path.n * 2) % path.n : Math.max(0, Math.min(path.n - 1, i)));
    for (let i = i0; i <= i1; i++) path.z[k(i)] += j.high * ((i - i0) / Math.max(1, i1 - i0)) ** 1.35;
    for (let i = i1 + 1; i < i2; i++) path.hole[k(i)] = 1;
    jumps.push({ path: number, s, long: j.long, high: j.high, hole });
  };
  for (const j of def.jumps ?? []) leap(main, 0, where(j.at), j);

  const paths = [main], cuts: Cut[] = [], pads: Pad[] = [], boxes: Box[] = [];
  let row = 0;
  const point = (path: number, s: number, lat: number) => { const q = paths[path], w = spot(q, s), h = heightAt(q, s, lat); return { x: w.x - Math.sin(w.a) * lat, y: w.y + Math.cos(w.a) * lat, z: h, a: w.a }; };
  const addPad = (path: number, s: number, side: number) => { const q = paths[path], half = q.half[Math.min(q.n - 1, Math.round(s / q.step) % q.n)]; pads.push({ path, s, side: side * (half - 1.8), ...point(path, s, side * (half - 1.8)) }); };
  const addBoxes = (path: number, s: number, count: number, side = 0, apart?: number) => { const q = paths[path], half = q.half[Math.min(q.n - 1, Math.round(s / q.step) % q.n)], gap = apart ?? Math.min(3.4, (half * 2 - 2.4) / count); for (let i = 0; i < count; i++) boxes.push({ path, s, row, ...point(path, s, side * half + (i - (count - 1) / 2) * gap) }); row++; };
  for (const p of def.pads) addPad(0, where(p.at), p.side);
  for (const b of def.boxes) addBoxes(0, where(b.at), b.count, b.side, b.apart);
  for (const c of def.cuts ?? []) {
    const from = where(c.from), to = where(c.to), a = spot(main, from), b = spot(main, to), lead = 14;
    const line: [number, number, number][] = [[a.x, a.y, 0], [a.x + Math.cos(a.a) * lead, a.y + Math.sin(a.a) * lead, 40], ...c.corners, [b.x - Math.cos(b.a) * lead, b.y - Math.sin(b.a) * lead, 40], [b.x, b.y, 0]];
    const q = lay(round(line, false).pts, false, c.ground ?? "road"), g = GROUNDS.indexOf(c.verge.ground), number = paths.length;
    q.half.fill(c.width / 2); q.left.fill(c.verge.wide); q.right.fill(c.verge.wide); q.leftGround.fill(g); q.rightGround.fill(g);
    if (c.verge.open) { q.leftOpen.fill(1); q.rightOpen.fill(1); }
    const za = main.z[at(from)], zb = main.z[at(to)];
    spread(q.z, [[0, za], [lead, za], ...(c.heights ?? []).map(([t, h]) => [t * q.length, h] as [number, number]), [q.length - lead, zb], [q.length, zb]], q.length, q.step, false);
    paths.push(q); cuts.push({ from, to, name: c.name, often: c.often });
    if (c.jump) leap(q, number, c.jump.part * q.length, c.jump);
    for (const p of c.pads ?? []) addPad(number, p.part * q.length, p.side);
    for (const p of c.boxes ?? []) addBoxes(number, p.part * q.length, p.count);
  }
  const surges = def.surges.map((z) => { const s = where(z.at); return { s, long: z.long, lat: z.side }; });
  return { def, length: L, paths, cuts, pads, boxes, cells: cellsOf(main, pads, boxes, surges), surges, wings: def.wings.map((p) => ({ from: where(p.from), to: where(p.to) })), jumps, where };
}

/** Metres between two small batteries, how many are in a row, and how much room there is between rows. */
const CELL = 15, ROW = 6, REST = 70;
/** On long straights there is a snake of small batteries, so there is something to steer for. They stay away from everything else on the road. */
function cellsOf(q: Path, pads: Pad[], boxes: Box[], surges: Surge[]): Cell[] {
  const list: Cell[] = [], long = q.length, gap = (a: number, b: number) => Math.abs(((a - b + long * 1.5) % long) - long / 2);
  const free = (s: number) => !q.hole[nearest(q, s)] && !q.hole[nearest(q, s + 14)] && !q.hole[nearest(q, s - 14)] && Math.abs(q.bend[nearest(q, s)]) < 0.0075 && !pads.some((p) => !p.path && gap(p.s, s) < 7) && !boxes.some((b) => !b.path && gap(b.s, s) < 12) && !surges.some((z) => gap(z.s, s) < z.long / 2 + 8);
  let side = 1;
  for (let s = 100; s < long - 60; s += 5) {
    if (!Array.from({ length: ROW }, (_, i) => s + i * CELL).every(free)) continue;
    for (let i = 0; i < ROW; i++) { const at = s + i * CELL, w = spot(q, at), lat = side * Math.sin((i / (ROW - 1)) * Math.PI * 2 + 0.5) * (along(q, q.half, at) - 2.2) * 0.62; list.push({ s: at, lat, x: w.x - Math.sin(w.a) * lat, y: w.y + Math.cos(w.a) * lat, z: heightAt(q, at, lat), a: w.a }); }
    side = -side; s += (ROW - 1) * CELL + REST;
  }
  return list;
}

const built = new Map<string, Track>();
/** The same description gives the same track, so it is only made once. */
export function trackOf(def: TrackDef): Track {
  const key = JSON.stringify(def);
  let t = built.get(key);
  if (!t) built.set(key, (t = build(def)));
  return t;
}

export interface Spot { x: number; y: number; a: number }
/** A point on the middle of a path. */
export function spot(p: Path, s: number, out: Spot = { x: 0, y: 0, a: 0 }): Spot {
  const q = p.closed ? wrap(s, p.length) : Math.max(0, Math.min(p.length, s)), i = Math.min(p.n - 1, Math.floor(q / p.step)), t = q / p.step - i, j = p.closed ? (i + 1) % p.n : Math.min(p.n - 1, i + 1);
  out.x = p.x[i] + (p.x[j] - p.x[i]) * t; out.y = p.y[i] + (p.y[j] - p.y[i]) * t; out.a = p.a[i] + turn(p.a[j] - p.a[i]) * t;
  return out;
}
/** Any of the values of a path at a place along it. */
export function along(p: Path, list: Float64Array, s: number): number {
  const q = p.closed ? wrap(s, p.length) : Math.max(0, Math.min(p.length, s)), i = Math.min(p.n - 1, Math.floor(q / p.step)), t = q / p.step - i, j = p.closed ? (i + 1) % p.n : Math.min(p.n - 1, i + 1);
  return list[i] + (list[j] - list[i]) * t;
}
export const nearest = (p: Path, s: number): number => { const i = Math.round((p.closed ? wrap(s, p.length) : Math.max(0, Math.min(p.length, s))) / p.step); return p.closed ? i % p.n : Math.min(p.n - 1, i); };
/** How high the road is. Beyond the edge it goes on level. */
export function heightAt(p: Path, s: number, lat: number): number {
  const half = along(p, p.half, s), side = Math.max(-half - KERB, Math.min(half + KERB, lat));
  return along(p, p.z, s) + along(p, p.tilt, s) * side;
}
/** Where a point is along a path, starting from a good guess. `lat` is metres to the right of the middle. */
export function locate(p: Path, x: number, y: number, guess: number, out: { s: number; lat: number }): void {
  let s = guess, lat = 0;
  for (let k = 0; k < 3; k++) {
    const w = spot(p, s, scratch), dx = x - w.x, dy = y - w.y, c = Math.cos(w.a), n = Math.sin(w.a), ahead = dx * c + dy * n;
    lat = dy * c - dx * n;
    const bend = p.bend[nearest(p, s)], f = Math.max(0.4, 1 - lat * bend);
    s += Math.max(-20, Math.min(20, ahead / f));
    if (!p.closed) s = Math.max(0, Math.min(p.length, s));
    if (Math.abs(ahead) < 0.02) break;
  }
  out.s = p.closed ? wrap(s, p.length) : s; out.lat = lat;
}
const scratch: Spot = { x: 0, y: 0, a: 0 };
/** The nearest place on the lap, when nothing is known yet. */
export function search(t: Track, x: number, y: number): { s: number; lat: number } {
  const p = t.paths[0]; let best = 0, least = Infinity;
  for (let i = 0; i < p.n; i += 3) { const d = (p.x[i] - x) ** 2 + (p.y[i] - y) ** 2; if (d < least) { least = d; best = i; } }
  const out = { s: 0, lat: 0 }; locate(p, x, y, best * p.step, out);
  return out;
}

/** What is below a car there, and how far it may go to each side. */
export function groundAt(p: Path, s: number, lat: number): Ground {
  const i = nearest(p, s), half = p.half[i];
  if (p.hole[i]) return "drop";
  if (Math.abs(lat) <= half) return p.ground;
  const right = lat > 0, wide = right ? p.right[i] : p.left[i], over = Math.abs(lat) - half;
  if (over > wide && (right ? p.rightOpen[i] : p.leftOpen[i])) return "drop";
  const g = GROUNDS[right ? p.rightGround[i] : p.leftGround[i]];
  return over <= KERB && g !== "drop" ? "kerb" : g;
}

/** Metres along the lap for a place on any path. A shortcut counts from where it leaves to where it comes back. */
export function lapOf(t: Track, path: number, s: number): number {
  if (!path) return s;
  const c = t.cuts[path - 1], L = t.length;
  return wrap(c.from + (s / t.paths[path].length) * wrap(c.to - c.from, L), L);
}
/** For somebody near one of the ends of a shortcut: about where they are on the lap itself. */
export function sideways(t: Track, path: number, s: number): number {
  const c = t.cuts[path - 1], long = t.paths[path].length;
  return s < long / 2 ? c.from + s : c.to - (long - s);
}
/** The difference between two places on the lap, the short way: above 0 when `b` is ahead of `a`. */
export function ahead(t: Track, a: number, b: number): number { const L = t.length; return wrap(b - a + L / 2, L) - L / 2; }

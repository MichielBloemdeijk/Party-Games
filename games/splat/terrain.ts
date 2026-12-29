import { CELL, covered, nodeAt, type Field } from "./level.ts";
import { floorAt } from "./move.ts";
import { castRay } from "./solids.ts";
import { wallBetween } from "./squares.ts";

/** Eyes and the middle of a crouched player, above the floor. */
const HEAD = 1.4, LOW = 0.8;

/** What somebody knows about a field after playing there a few times. Worked out once per field, and the same for every bot. */
export interface Terrain {
  field: Field;
  /** Number of places. The links of the field say how they connect. */
  n: number;
  x: Float32Array; y: Float32Array; z: Float32Array;
  /** Can somebody stand there? */
  ok: Uint8Array;
  /** How far you can see on average, and in the best direction. */
  open: Float32Array; far: Float32Array;
  /** Per place: which places have a view of it. Filled in when somebody needs it. */
  high: (Uint8Array | undefined)[]; low: (Uint8Array | undefined)[];
}

const known = new WeakMap<Field, Terrain>();
export function terrainOf(f: Field): Terrain {
  let t = known.get(f);
  if (t) return t;
  const n = f.links.length, cells = n / 2;
  t = { field: f, n, x: new Float32Array(n), y: new Float32Array(n), z: new Float32Array(n), ok: new Uint8Array(n), open: new Float32Array(n), far: new Float32Array(n), high: [], low: [] };
  for (let i = 0; i < n; i++) {
    const cell = i % cells, r = Math.floor(cell / f.cols), c = cell % f.cols;
    t.x[i] = (c + 0.5) * CELL - f.hx;
    t.y[i] = (r + 0.5) * CELL - f.hy;
    t.ok[i] = f.links[i].length ? 1 : 0;
    if (!t.ok[i]) continue;
    t.z[i] = covered(f, cell) && i < cells ? 0 : floorAt(f.solids, t.x[i], t.y[i], 99, 0.05, 0);
    let sum = 0;
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2, dx = Math.cos(a), dy = Math.sin(a);
      const edge = Math.min(dx ? (f.hx - Math.sign(dx) * t.x[i]) / Math.abs(dx) : 99, dy ? (f.hy - Math.sign(dy) * t.y[i]) / Math.abs(dy) : 99);
      const d = Math.min(edge, 60 * (castRay(f.solids, t.x[i], t.y[i], t.z[i] + HEAD, dx * 60, dy * 60, 0)?.t ?? 1));
      sum += d;
      t.far[i] = Math.max(t.far[i], d);
    }
    t.open[i] = sum / 16;
  }
  known.set(f, t);
  return t;
}

/** For every place: can somebody standing there see somebody at `node`? With `low`, somebody who crouches at the other end. */
export function viewOf(t: Terrain, node: number, low = false): Uint8Array {
  const list = low ? t.low : t.high;
  let v = list[node];
  if (v) return v;
  v = list[node] = new Uint8Array(t.n);
  const z = t.z[node] + HEAD, up = low ? LOW : HEAD;
  for (let i = 0; i < t.n; i++) if (t.ok[i]) v[i] = wallBetween(t.field, t.x[node], t.y[node], z, t.x[i], t.y[i], t.z[i] + up) ? 0 : 1;
  return v;
}

export const placeOf = (t: Terrain, p: { x: number; y: number; z: number }): number => {
  const i = nodeAt(t.field, p.x, p.y, p.z);
  if (t.ok[i]) return i;
  // On top of a barrel or halfway a wall: the closest real place.
  let best = i, near = Infinity;
  for (let k = 0; k < t.n; k++) {
    const d = t.ok[k] ? Math.hypot(t.x[k] - p.x, t.y[k] - p.y) + Math.abs(t.z[k] - p.z) * 2 : Infinity;
    if (d < near) { near = d; best = k; }
  }
  return best;
};

/** How many of these people are close to each place: nearer than `reach`, straight or by the squares they walk. */
export function crowds(t: Terrain, people: { x: number; y: number }[], reach: number, straight: boolean): Uint8Array {
  const f = t.field, cells = t.n / 2, out = new Uint8Array(t.n);
  for (const q of people) {
    const c0 = Math.max(0, Math.floor((q.x - reach + f.hx) / CELL)), c1 = Math.min(f.cols - 1, Math.floor((q.x + reach + f.hx) / CELL)), r0 = Math.max(0, Math.floor((q.y - reach + f.hy) / CELL)), r1 = Math.min(f.rows - 1, Math.floor((q.y + reach + f.hy) / CELL));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
      const i = r * f.cols + c, dx = q.x - t.x[i], dy = q.y - t.y[i];
      if ((straight ? Math.hypot(dx, dy) : Math.abs(dx) + Math.abs(dy)) < reach) { out[i]++; out[i + cells]++; }
    }
  }
  return out;
}

/** Every place with the price of getting there, and where you come from. */
export interface Routes { from: number; price: Float32Array; entry: Float64Array; prev: Int32Array; jump: Uint8Array }
export const newRoutes = (n: number): Routes => ({ from: -1, price: new Float32Array(n), entry: new Float64Array(n), prev: new Int32Array(n), jump: new Uint8Array(n) });

const heap: number[] = [], keys: number[] = [];
function add(node: number, key: number): void {
  let i = heap.length;
  while (i > 0) {
    const up = (i - 1) >> 1;
    if (keys[up] <= key) break;
    heap[i] = heap[up]; keys[i] = keys[up];
    i = up;
  }
  heap[i] = node; keys[i] = key;
}
function take(): number {
  const top = heap[0], node = heap.pop()!, key = keys.pop()!, n = heap.length;
  if (!n) return top;
  let i = 0;
  for (;;) {
    let k = i * 2 + 1;
    if (k >= n) break;
    if (k + 1 < n && keys[k + 1] < keys[k]) k++;
    if (keys[k] >= key) break;
    heap[i] = heap[k]; keys[i] = keys[k];
    i = k;
  }
  heap[i] = node; keys[i] = key;
  return top;
}

/** The cheapest way from one place to all others. `price` says what entering a place costs, 1 for an ordinary one. It does not look further than `limit`. */
export function explore(t: Terrain, r: Routes, from: number, price: (node: number) => number, limit = Infinity): void {
  r.from = from;
  r.price.fill(Infinity);
  // Cover, teammates and strikes are the same from every direction, but can change by the next search.
  r.entry.fill(NaN);
  r.prev.fill(-1);
  r.price[from] = 0;
  heap.length = keys.length = 0;
  add(from, 0);
  while (heap.length) {
    const key = keys[0], at = take();
    if (key > limit) break;
    if (key > r.price[at]) continue;
    for (const l of t.field.links[at]) {
      if (Number.isNaN(r.entry[l.to])) r.entry[l.to] = price(l.to);
      const cost = r.price[at] + r.entry[l.to] + (l.jump ? 1 : 0);
      if (cost >= r.price[l.to] - 1e-6) continue;
      r.price[l.to] = Math.fround(cost);
      r.prev[l.to] = at;
      r.jump[l.to] = l.jump ? 1 : 0;
      add(l.to, r.price[l.to]);
    }
  }
}
/** The places on the way, without the first one. */
export function routeTo(r: Routes, to: number): number[] {
  const way: number[] = [];
  if (!Number.isFinite(r.price[to])) return way;
  for (let n = to; n !== r.from && n >= 0; n = r.prev[n]) way.push(n);
  return way.reverse();
}

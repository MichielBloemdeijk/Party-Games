// Turns the squares of a map into round shapes: walls that bend around corners, and ponds, bunkers and ice with a soft edge.
// The rules, the bots and the drawing all ask here, so what you see is what you hit.
import type { Hole, Point, Wall } from "./course.ts";

const CELL = 2;
/** How far the edge of water, sand and ice wanders from the squares, in units. */
const WANDER = 0.2;
/** How much more a path of one cell between two ponds counts. Round corners would make it thinner than on the map, and it is hard enough. */
const PATH = 1.45;
/** Ground that wanders. Slopes don't, because conveyor belts and roofs are straight. */
const LOOSE = "~,i";
/** How far a ball can be from a wall and still touch it, with some room. */
const REACH = 1.1;

/** Everything that is worked out once for a hole. */
interface Shape {
  /** For every square of `DOT` which of the `KINDS` it is, plus one. 0 when nobody asked yet. */
  dots: Uint8Array;
  /** Per cell its ground, when all cells around it are the same, and otherwise "". */
  plain: string[];
  /** The edge of the grass, as rings. The grass is on the left when you walk along it. */
  rings: Point[][];
  /** The walls that are close to each cell. */
  near: Wall[][]; count: number;
}
const known = new WeakMap<Hole, Shape>();
const group = (k: string): string => (k === " " || k === "#" ? "" : "./\\TOB".includes(k) ? "." : k);
const soft = (t: number): number => t * t * (3 - 2 * t);
const cell = (h: Hole, c: number, r: number): string => (c < 0 || r < 0 || c >= h.cols || r >= h.rows ? " " : h.cells[r * h.cols + c]);
/** 0 where there is nothing, 1 on the grass, and a slanted corner is half. */
const full = (k: string): number => (k === " " || k === "#" ? 0 : k === "/" || k === "\\" ? 0.5 : 1);

/** How much grass there is around here. The wall stands where this is 0.5: exactly on the edge of the squares, except in corners. */
export function greenAt(h: Hole, x: number, y: number): number {
  const u = x / CELL - 0.5, v = y / CELL - 0.5, c = Math.floor(u), r = Math.floor(v), a = soft(u - c), b = soft(v - r);
  return (full(cell(h, c, r)) * (1 - a) + full(cell(h, c + 1, r)) * a) * (1 - b) + (full(cell(h, c, r + 1)) * (1 - a) + full(cell(h, c + 1, r + 1)) * a) * b;
}
/** The place on the map that decides whether there is water, sand or ice here. */
const wander = (x: number, y: number): Point => ({ x: x + WANDER * (0.7 * Math.sin(y * 1.13 + 0.7) + 0.3 * Math.sin(y * 2.3 + x * 0.9)), y: y + WANDER * (0.7 * Math.sin(x * 1.07 + 2.1) + 0.3 * Math.sin(x * 2.5 - y * 0.8 + 1)) });

/** How much of the ground around here is of this kind, compared with all other ground: above 0.5 it wins when there are two kinds. */
export function shareOf(h: Hole, kind: string, x: number, y: number): number {
  // Far from any edge it is quick.
  const same = shape(h).plain[Math.floor(y / CELL) * h.cols + Math.floor(x / CELL)]; if (same && x >= 0 && x < h.w && y >= 0) return same === kind ? 1 : 0;
  let own = 0, most = 0;
  const all: Record<string, number> = weigh(h, x, y, LOOSE.includes(kind));
  for (const k in all) if (k === kind) own = all[k]; else most = Math.max(most, all[k]);
  return own + most > 0 ? own / (own + most) : 0;
}
/** Is this cell between two pieces of water? */
const path = (h: Hole, c: number, r: number): boolean => (cell(h, c - 1, r) === "~" && cell(h, c + 1, r) === "~") || (cell(h, c, r - 1) === "~" && cell(h, c, r + 1) === "~");
/** How much each kind of ground counts here. Ponds, bunkers and ice listen to more cells around them, and so they get rounder corners. */
function weigh(h: Hole, x: number, y: number, loose: boolean): Record<string, number> {
  const p = loose ? wander(x, y) : { x, y }, u = p.x / CELL - 0.5, v = p.y / CELL - 0.5, c = Math.floor(u), r = Math.floor(v), a = soft(u - c), b = soft(v - r), out: Record<string, number> = {}, add = (c: number, r: number, w: number) => { const k = group(cell(h, c, r)); if (k && w > 0) out[k] = (out[k] ?? 0) + (loose && k === "." && path(h, c, r) ? w * PATH : w); };
  for (let i = 0; i < 4; i++) add(c + (i & 1), r + (i >> 1), (i & 1 ? a : 1 - a) * (i >> 1 ? b : 1 - b));
  if (loose) { const cc = Math.round(u), rr = Math.round(v), A = bell(u - cc), B = bell(v - rr); for (let j = 0; j < 3; j++) for (let i = 0; i < 3; i++) add(cc + i - 1, rr + j - 1, A[i] * B[j]); }
  return out;
}
/** The share of the cells before, at and after a place that is `t` from the middle of its cell. */
const bell = (t: number): number[] => [0.5 * (0.5 - t) ** 2, 0.75 - t * t, 0.5 * (0.5 + t) ** 2];
const winner = (all: Record<string, number>): string => { let best = "", most = 0; for (const k in all) if (all[k] > most) { most = all[k]; best = k; } return best; };

/** What the ball rolls on here: "." for all grass, and "" for nothing at all. */
export function kindAt(h: Hole, x: number, y: number): string {
  const u = Math.floor(x / DOT), v = Math.floor(y / DOT), wide = Math.round(h.w / DOT); if (u < 0 || v < 0 || u >= wide || v >= Math.round(h.h / DOT)) return "";
  // The bots ask this thousands of times a second, so every little square is worked out once.
  const s = shape(h), i = v * wide + u; if (!s.dots[i]) s.dots[i] = KINDS.indexOf(look(h, (u + 0.5) * DOT, (v + 0.5) * DOT)) + 1;
  return KINDS[s.dots[i] - 1];
}
const KINDS = ["", ".", "~", ",", "i", "<", ">", "^", "v"], DOT = 0.1;
function look(h: Hole, x: number, y: number): string {
  if (greenAt(h, x, y) < 0.5) return "";
  // First whether it is one of those that wander, and otherwise what lies between them.
  const loose = winner(weigh(h, x, y, true)); if (LOOSE.includes(loose) && loose) return loose;
  const rest = weigh(h, x, y, false), firm = Object.keys(rest).filter((k) => !LOOSE.includes(k)); if (!firm.length) return loose || winner(rest);
  let best = firm[0]; for (const k of firm) if (rest[k] > rest[best]) best = k;
  return best;
}

/** Two holes that only differ in their cups share everything here. */
export const sameShape = (of: Hole, as: Hole): void => { known.set(as, shape(of)); };
export const ringsOf = (h: Hole): Point[][] => shape(h).rings;
/** The walls that a ball here could touch. */
export function wallsNear(h: Hole, x: number, y: number): readonly Wall[] {
  const c = Math.floor(x / CELL), r = Math.floor(y / CELL), s = shape(h);
  // Somebody may have added walls since.
  if (s.count !== h.walls.length) { s.count = h.walls.length; s.near = h.cells.map((_, i) => close(h, i)); }
  return c < 0 || r < 0 || c >= h.cols || r >= h.rows ? h.walls : s.near[r * h.cols + c];
}
const close = (h: Hole, i: number): Wall[] => { const x = (i % h.cols) * CELL, y = Math.floor(i / h.cols) * CELL; return h.walls.filter((w) => Math.min(w.ax, w.bx) - w.r - REACH < x + CELL && Math.max(w.ax, w.bx) + w.r + REACH > x && Math.min(w.ay, w.by) - w.r - REACH < y + CELL && Math.max(w.ay, w.by) + w.r + REACH > y); };

function shape(h: Hole): Shape {
  let s = known.get(h); if (s) return s;
  const plain = h.cells.map((k, i) => { const c = i % h.cols, r = Math.floor(i / h.cols), g = group(k); for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) if (group(cell(h, c + u, r + v)) !== g) return ""; return g; });
  known.set(h, (s = { plain, dots: new Uint8Array(Math.round(h.w / DOT) * Math.round(h.h / DOT)), rings: [], near: [], count: -1 })); s.rings = trace(h);
  return s;
}
/** Walls along the edge of the grass. A straight piece is one wall, so a ball never trips over a seam. */
export function wallsAround(h: Hole): Wall[] {
  return ringsOf(h).flatMap((ring) => ring.map((a, i) => {
    const b = ring[(i + 1) % ring.length], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
    return { ax: a.x, ay: a.y, bx: b.x, by: b.y, nx: dy / d || 0, ny: -dx / d || 0, r: 0 };
  }));
}

const trace = (h: Hole): Point[][] => contour(h, (x, y) => greenAt(h, x, y));
/** Follows the line where `f` is 0.5, all the way round everything that is above it. */
export function contour(h: Hole, f: (x: number, y: number) => number, STEP = 0.25): Point[][] {
  // Not on the middle of a cell, where a slanted corner is exactly 0.5.
  const FROM = -1 + 0.013, cols = Math.ceil((h.w + 2) / STEP) + 1, rows = Math.ceil((h.h + 2) / STEP) + 1, at = (i: number) => FROM + i * STEP, v = new Float64Array(cols * rows);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) v[r * cols + c] = f(at(c), at(r));
  const tidy = (n: number) => (Math.abs(n - Math.round(n)) < 0.003 ? Math.round(n) : n), points = new Map<number, Point>(), next = new Map<number, number>();
  /** Where the line crosses between two points of the grid. Every edge of the grid has its own number. */
  const cross = (c: number, r: number, down: boolean): number => {
    const id = (r * cols + c) * 2 + +down; if (points.has(id)) return id;
    let lo = 0, hi = STEP; const x = at(c), y = at(r), first = v[r * cols + c] >= 0.5;
    for (let i = 0; i < 16; i++) { const m = (lo + hi) / 2; if ((down ? f(x, y + m) : f(x + m, y)) >= 0.5 === first) lo = m; else hi = m; }
    points.set(id, down ? { x: tidy(x), y: tidy(y + lo) } : { x: tidy(x + lo), y: tidy(y) }); return id;
  };
  for (let r = 0; r + 1 < rows; r++) for (let c = 0; c + 1 < cols; c++) {
    const i = r * cols + c, code = +(v[i] >= 0.5) | (+(v[i + 1] >= 0.5) << 1) | (+(v[i + cols + 1] >= 0.5) << 2) | (+(v[i + cols] >= 0.5) << 3); if (!code || code === 15) continue;
    const top = () => cross(c, r, false), bottom = () => cross(c, r + 1, false), left = () => cross(c, r, true), right = () => cross(c + 1, r, true), go = (a: number, b: number) => next.set(a, b);
    // The grass is always on the same side of the line.
    switch (code) {
      case 1: go(top(), left()); break; case 2: go(right(), top()); break; case 3: go(right(), left()); break; case 4: go(bottom(), right()); break;
      case 5: go(top(), left()); go(bottom(), right()); break; case 6: go(bottom(), top()); break; case 7: go(bottom(), left()); break; case 8: go(left(), bottom()); break;
      case 9: go(top(), bottom()); break; case 10: go(right(), top()); go(left(), bottom()); break; case 11: go(right(), bottom()); break; case 12: go(left(), right()); break;
      case 13: go(top(), right()); break; case 14: go(left(), top()); break;
    }
  }
  const rings: Point[][] = [];
  while (next.size) {
    const start = next.keys().next().value!, ring: Point[] = [];
    for (let k: number | undefined = start; k !== undefined && next.has(k);) { ring.push(points.get(k)!); const to: number = next.get(k)!; next.delete(k); k = to; }
    if (ring.length > 6) rings.push(simple(ring));
  }
  return rings;
}
/** Leaves out the points that don't matter: straight walls get two, and corners a few. */
function simple(ring: Point[]): Point[] {
  const n = ring.length, line = (i: number, j: number) => { const a = ring[i % n], b = ring[j % n]; return Number.isInteger(a.x) && a.x === b.x ? 1 : Number.isInteger(a.y) && a.y === b.y ? 2 : 0; };
  // Begin at the end of a straight piece, so that it is not cut in two.
  let first = 0; for (let i = 0; i < n; i++) if (line(i, i + 1) && line(i + 1, i + 2) !== line(i, i + 1)) { first = i + 1; break; }
  const out: Point[] = [], bend = (i: number, j: number): void => {
    const a = ring[i % n], b = ring[j % n], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1; let far = 0, at = -1;
    for (let k = i + 1; k < j; k++) { const p = ring[k % n], e = Math.abs((p.x - a.x) * dy - (p.y - a.y) * dx) / d; if (e > far) { far = e; at = k; } }
    // A round island has no straight piece at all.
    if (i % n === j % n && j - i > 2) { const half = (i + j) >> 1; bend(i, half); bend(half, j); return; }
    if (far > 0.02) { bend(i, at); bend(at, j); } else out.push(a);
  };
  for (let i = first; i < first + n;) { const kind = line(i, i + 1); let j = i + 1; while (j < first + n && line(j, j + 1) === kind) j++; if (kind) out.push(ring[i % n]); else bend(i, j); i = j; }
  return out;
}
/** The outlines of all water, sand or ice of a hole, for whoever draws it. They go a little below the walls. */
export const poolsOf = (h: Hole, kind: "~" | "," | "i"): Point[][] => (h.cells.includes(kind) ? contour(h, (x, y) => Math.min(shareOf(h, kind, x, y), greenAt(h, x, y) + 0.3), 0.3) : []);

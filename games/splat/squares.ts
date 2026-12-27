import { CELL, type Field } from "./level.ts";
import { rayHit, type Solid } from "./solids.ts";

/** The solids of a field per square, so that a line only has to look at what is near it. */
interface Squares { cols: number; rows: number; hx: number; hy: number; in: Solid[][]; near: (Solid[] | undefined)[] }
const squares = new WeakMap<readonly Solid[], Squares>();
function squaresOf(f: Field): Squares {
  let q = squares.get(f.solids);
  if (q) return q;
  q = { cols: f.cols, rows: f.rows, hx: f.hx, hy: f.hy, in: Array.from({ length: f.cols * f.rows }, () => []), near: [] };
  for (const s of f.solids) {
    const c = Math.abs(Math.cos(s.a)), n = Math.abs(Math.sin(s.a)), w = s.kind === "can" ? s.w / 2 : (s.w * c + s.d * n) / 2, d = s.kind === "can" ? s.w / 2 : (s.w * n + s.d * c) / 2, e = 1e-6;
    for (let r = Math.max(0, Math.floor((s.y - d + e + f.hy) / CELL)); r <= Math.min(f.rows - 1, Math.floor((s.y + d - e + f.hy) / CELL)); r++)
      for (let k = Math.max(0, Math.floor((s.x - w + e + f.hx) / CELL)); k <= Math.min(f.cols - 1, Math.floor((s.x + w - e + f.hx) / CELL)); k++) q.in[r * f.cols + k].push(s);
  }
  squares.set(f.solids, q);
  return q;
}
/** Is there a wall of the field, or the ground, on this line? The same answer as `castRay`, but faster. */
export function wallBetween(f: Field, ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  if (bz < 0 && dz < 0) return true;
  const q = squaresOf(f);
  // Walks from square to square along the line.
  let c = Math.floor((ax + q.hx) / CELL), r = Math.floor((ay + q.hy) / CELL);
  const c1 = Math.floor((bx + q.hx) / CELL), r1 = Math.floor((by + q.hy) / CELL), sc = dx > 0 ? 1 : -1, sr = dy > 0 ? 1 : -1;
  const tc = dx ? Math.abs(CELL / dx) : Infinity, tr = dy ? Math.abs(CELL / dy) : Infinity;
  let nc = dx ? ((c + (dx > 0 ? 1 : 0)) * CELL - q.hx - ax) / dx : Infinity, nr = dy ? ((r + (dy > 0 ? 1 : 0)) * CELL - q.hy - ay) / dy : Infinity;
  for (let k = Math.abs(c1 - c) + Math.abs(r1 - r); k >= 0; k--) {
    if (c >= 0 && r >= 0 && c < q.cols && r < q.rows) {
      const list = q.in[r * q.cols + c];
      for (let i = 0; i < list.length; i++) if (rayHit(list[i], ax, ay, az, dx, dy, dz)) return true;
    }
    if (nc < nr) { c += sc; nc += tc; } else { r += sr; nr += tr; }
  }
  return false;
}

/** Which square is this in? Outside the field it is the closest one. */
export const squareOf = (f: Field, x: number, y: number): number =>
  Math.max(0, Math.min(f.rows - 1, Math.floor((y + f.hy) / CELL))) * f.cols + Math.max(0, Math.min(f.cols - 1, Math.floor((x + f.hx) / CELL)));
/** Every solid within REACH of a square, in the order of the field. */
export const REACH = CELL;
export function solidsNear(f: Field, square: number): Solid[] {
  const q = squaresOf(f);
  let near = q.near[square];
  if (near) return near;
  const r = Math.floor(square / f.cols), c = square % f.cols, found = new Set<Solid>();
  for (let y = Math.max(0, r - 1); y <= Math.min(f.rows - 1, r + 1); y++) for (let x = Math.max(0, c - 1); x <= Math.min(f.cols - 1, c + 1); x++) for (const s of q.in[y * f.cols + x]) found.add(s);
  near = q.near[square] = f.solids.filter((s) => found.has(s));
  return near;
}

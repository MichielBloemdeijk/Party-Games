import * as THREE from "three";

export interface Clash { at: number[]; out: number[]; area: number }
interface Side { p: number[][]; n: number[]; d: number; paint: string }
/**
 * Faces of another colour that lie less than `gap` apart, look the same way and overlap. On the screen those two flicker through each other.
 * Every geometry needs a `color`, and where it hangs is already in its corners.
 */
export function clashes(list: THREE.BufferGeometry[], gap = 0.0006): Clash[] {
  const sides: Side[] = [], found: Clash[] = [];
  for (const g of list) {
    const q = g.index ? g.toNonIndexed() : g, P = q.getAttribute("position"), C = q.getAttribute("color");
    for (let i = 0; i < P.count; i += 3) {
      const p = [0, 1, 2].map((k) => [P.getX(i + k), P.getY(i + k), P.getZ(i + k)]), [u, w] = [1, 2].map((k) => p[k].map((v, a) => v - p[0][a]));
      const c = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]], l = Math.hypot(...c);
      if (l < 1e-8) continue;
      const n = c.map((v) => v / l), paint = [0, 1, 2].map((k) => [C.getX(i + k), C.getY(i + k), C.getZ(i + k)].map((v) => Math.floor(v * 50)).join()).sort()[1];
      sides.push({ p, n, d: n[0] * p[0][0] + n[1] * p[0][1] + n[2] * p[0][2], paint });
    }
  }
  sides.sort((a, b) => a.d - b.d);
  sides.forEach((a, i) => {
    for (let j = i + 1; j < sides.length && sides[j].d - a.d < gap; j++) {
      const b = sides[j];
      if (a.paint === b.paint || a.n[0] * b.n[0] + a.n[1] * b.n[1] + a.n[2] * b.n[2] < 0.99995) continue;
      const area = overlap(a, b);
      if (area > 1e-6) found.push({ at: [0, 1, 2].map((k) => (a.p[0][k] + a.p[1][k] + a.p[2][k]) / 3), out: a.n, area });
    }
  });
  return found;
}
/** What two triangles in one plane share, in square metres: the first one is cut along the edges of the second. */
function overlap(a: Side, b: Side): number {
  const size = a.n.map(Math.abs), k = size.indexOf(Math.max(...size)), flat = (p: number[][]) => p.map((q) => q.filter((_, i) => i !== k)), knife = flat(b.p);
  const side = (A: number[], B: number[], q: number[]) => (B[0] - A[0]) * (q[1] - A[1]) - (B[1] - A[1]) * (q[0] - A[0]), way = Math.sign(side(knife[0], knife[1], knife[2]));
  let shape = flat(a.p);
  for (let e = 0; e < 3 && shape.length; e++) {
    const A = knife[e], B = knife[(e + 1) % 3], next: number[][] = [];
    shape.forEach((q, i) => {
      const r = shape[(i + 1) % shape.length], x = way * side(A, B, q), y = way * side(A, B, r);
      if (x >= 0) next.push(q);
      if (x * y < 0) next.push(q.map((v, z) => v + (r[z] - v) * (x / (x - y))));
    });
    shape = next;
  }
  return Math.abs(shape.reduce((sum, q, i) => { const r = shape[(i + 1) % shape.length]; return sum + q[0] * r[1] - r[0] * q[1]; }, 0)) / 2 / size[k];
}

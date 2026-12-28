import { RADIUS } from "./move.ts";

/** Something big that people drag through a building. `long` and `wide` are half of its size, `w` is how fast it turns. */
export interface Body { x: number; y: number; a: number; vx: number; vy: number; w: number; long: number; wide: number }
interface Hit { nx: number; ny: number; depth: number; px: number; py: number }
type Solid = (x: number, y: number) => boolean;

/** Where a box is deepest in a wall, and which way is out. */
function deepest(b: Body, solid: Solid): Hit | null {
  const c = Math.cos(b.a), s = Math.sin(b.a), ex = Math.abs(c) * b.long + Math.abs(s) * b.wide, ey = Math.abs(s) * b.long + Math.abs(c) * b.wide;
  let worst: Hit | null = null;
  for (let cy = Math.floor(b.y - ey); cy <= Math.floor(b.y + ey); cy++) for (let cx = Math.floor(b.x - ex); cx <= Math.floor(b.x + ex); cx++) {
    if (!solid(cx, cy)) continue;
    const dx = b.x - cx - 0.5, dy = b.y - cy - 0.5, half = (Math.abs(c) + Math.abs(s)) / 2;
    let least = Infinity, nx = 0, ny = 0, own = false;
    const tryAxis = (ax: number, ay: number, overlap: number, box: boolean, open: boolean) => { if (overlap < least && (open || overlap <= 0)) { least = overlap; nx = ax; ny = ay; own = box; } };
    const sx = dx < 0 ? -1 : 1, sy = dy < 0 ? -1 : 1, u = dx * c + dy * s, v = dy * c - dx * s, su = u < 0 ? -1 : 1, sv = v < 0 ? -1 : 1;
    tryAxis(sx, 0, ex + 0.5 - Math.abs(dx), false, !solid(cx + sx, cy));
    tryAxis(0, sy, ey + 0.5 - Math.abs(dy), false, !solid(cx, cy + sy));
    tryAxis(c * su, s * su, b.long + half - Math.abs(u), true, true);
    tryAxis(-s * sv, c * sv, b.wide + half - Math.abs(v), true, true);
    if (least <= 1e-4 || (worst && least <= worst.depth)) continue;
    // The point that touches: a corner of the box against a wall, or the corner of a wall against the box.
    let px: number, py: number;
    if (own) { px = cx + 0.5 + 0.5 * Math.sign(nx); py = cy + 0.5 + 0.5 * Math.sign(ny); }
    else { const k = nx * c + ny * s, l = ny * c - nx * s, pu = Math.abs(k) < 0.05 ? 0 : -Math.sign(k) * b.long, pv = Math.abs(l) < 0.05 ? 0 : -Math.sign(l) * b.wide; px = b.x + pu * c - pv * s; py = b.y + pu * s + pv * c; }
    worst = { nx, ny, depth: least, px, py };
  }
  return worst;
}

/** Moves a box, and slides and turns it along the walls. It never ends up in a wall. Says how hard it hit something. */
export function stepBody(b: Body, solid: Solid, dt: number): number {
  const x = b.x, y = b.y, a = b.a;
  let hard = 0;
  for (const [move, turn] of [[1, 1], [1, 0], [0, 1]] as const) {
    b.x = x + b.vx * dt * move; b.y = y + b.vy * dt * move; b.a = a + b.w * dt * turn;
    let hit: Hit | null = null;
    for (let i = 0; i < 9 && (hit = deepest(b, solid)); i++) {
      const rx = hit.px - b.x, ry = hit.py - b.y, arm = rx * hit.ny - ry * hit.nx, I = (b.long ** 2 + b.wide ** 2) * 0.7, k = (hit.depth + 1e-3) / (1 + arm * arm / I);
      const into = -((b.vx - b.w * ry) * hit.nx + (b.vy + b.w * rx) * hit.ny);
      if (into > 0) { hard = Math.max(hard, into); const f = into / (1 + arm * arm / I); b.vx += hit.nx * f; b.vy += hit.ny * f; b.w += arm * f / I; }
      b.x += hit.nx * k; b.y += hit.ny * k; b.a += arm * k / I;
    }
    if (!hit && Math.hypot(b.x - x, b.y - y) < 0.6) return hard;
  }
  b.x = x; b.y = y; b.a = a; b.vx = b.vy = b.w = 0;
  return hard;
}
export const fits = (b: Body, solid: Solid): boolean => !deepest(b, solid);

const OFF = RADIUS + 0.04;
/** Where the hands are: `g` goes around the thing from 0 to 1, starting at a corner. In the thing's own directions. */
export function gripAt(long: number, wide: number, g: number): { u: number; v: number } {
  const L = 2 * (long + OFF), W = 2 * (wide + OFF);
  let s = (((g % 1) + 1) % 1) * 2 * (L + W);
  if (s < L) return { u: s - L / 2, v: -W / 2 };
  if ((s -= L) < W) return { u: L / 2, v: s - W / 2 };
  if ((s -= W) < L) return { u: L / 2 - s, v: W / 2 };
  return { u: -L / 2, v: W / 2 - (s - L) };
}
export const round = (long: number, wide: number): number => 4 * (long + wide + 2 * OFF);
/** The place around the thing that is closest to somebody. */
export function gripFor(b: { x: number; y: number; a: number }, long: number, wide: number, x: number, y: number): number {
  const c = Math.cos(b.a), s = Math.sin(b.a), u = (x - b.x) * c + (y - b.y) * s, v = (y - b.y) * c - (x - b.x) * s;
  let best = 0, near = Infinity;
  for (let g = 0; g < 1; g += 1 / 64) { const p = gripAt(long, wide, g), d = Math.hypot(p.u - u, p.v - v); if (d < near) { near = d; best = g; } }
  return best;
}
export function gripSpot(b: { x: number; y: number; a: number }, long: number, wide: number, g: number): { x: number; y: number } {
  const { u, v } = gripAt(long, wide, g), c = Math.cos(b.a), s = Math.sin(b.a);
  return { x: b.x + u * c - v * s, y: b.y + u * s + v * c };
}

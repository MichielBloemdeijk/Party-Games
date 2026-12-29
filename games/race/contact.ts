import type { Player } from "./schema.ts";

// Cars that touch: they push each other aside a little. Nobody spins or stops from it.

/** Half the length of a car without its round ends, and how round those are. */
export const LONG = 1.2, ROUND = 1;
const REACH = 2 * (LONG + ROUND);

/** The nearest points of two cars, as how far along each of them. */
function closest(ax: number, ay: number, ac: number, as: number, bx: number, by: number, bc: number, bs: number): [number, number] {
  const dx = ax - bx, dy = ay - by, b = ac * bc + as * bs, d = ac * dx + as * dy, e = bc * dx + bs * dy, den = 1 - b * b, cl = (v: number) => Math.max(-LONG, Math.min(LONG, v));
  let u = den > 1e-6 ? cl((b * e - d) / den) : 0;
  const w = cl(b * u + e);
  u = cl(b * w - d);
  return [u, w];
}

/** Pushes two cars apart. Gives how fast they came together, or 0 when they did not touch. */
export function touch(a: Player, b: Player, massA: number, massB: number, push: number, dt: number): number {
  const dx = b.x - a.x, dy = b.y - a.y;
  if (Math.abs(dx) > REACH || Math.abs(dy) > REACH || Math.abs(a.z - b.z) > 1.6) return 0;
  const ac = Math.cos(a.aim), as = Math.sin(a.aim), bc = Math.cos(b.aim), bs = Math.sin(b.aim), [u, w] = closest(a.x, a.y, ac, as, b.x, b.y, bc, bs);
  let nx = b.x + bc * w - a.x - ac * u, ny = b.y + bs * w - a.y - as * u, d = Math.hypot(nx, ny);
  if (d >= 2 * ROUND) return 0;
  if (d < 1e-4) { nx = -as; ny = ac; d = 1; } else { nx /= d; ny /= d; }
  const over = 2 * ROUND - Math.min(d, 2 * ROUND), all = massA + massB, pa = massB / all, pb = massA / all, soft = Math.min(1, dt * 14) * over;
  a.x -= nx * soft * pa; a.y -= ny * soft * pa; b.x += nx * soft * pb; b.y += ny * soft * pb;
  const close = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny, hit = Math.max(0, close) * (0.7 + push * 0.5) + over * push * 5 * dt * 10;
  a.vx -= nx * hit * pa; a.vy -= ny * hit * pa; b.vx += nx * hit * pb; b.vy += ny * hit * pb;
  return Math.max(0, close);
}

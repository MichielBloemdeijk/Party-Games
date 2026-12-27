import { H, THINGS, type ThingKind } from "./parts.ts";
import { ceiling, keep, roomAt, windAt, type Deck } from "./deck.ts";
import type { Player, Thing } from "./schema.ts";

/** How a loose thing moves. Whatever lies still costs nothing. */
export interface Roll { vx: number; vy: number; vz: number; awake: number; x: number; y: number; z: number }
export const rollOf = (x: number, y: number, z: number, v: readonly [number, number, number] = [0, 0, 0]): Roll => ({ vx: v[0], vy: v[1], vz: v[2], awake: 1, x, y, z });
export const wake = (r: Roll, dx: number, dy: number, dz: number): void => { r.vx += dx; r.vy += dy; r.vz += dz; r.awake = 1; };

/** Rolls and bounces. Returns where an egg or some cake broke, with the direction of the wall. */
export function roll(t: Thing, r: Roll, d: Deck, people: Player[], dt: number): { nx: number; ny: number; who?: Player } | null {
  const T: { r: number; bounce: number; drag?: number } = THINGS[t.kind as ThingKind], breaks = t.kind === "egg" || t.kind === "cake";
  for (const p of people) {
    const dx = r.x - (p.x - d.ox), dy = r.y - p.y, l = Math.hypot(dx, dy), hit = l < 0.3 + T.r && r.z > p.z - 0.1 && r.z < p.z + 1.6;
    if (!hit || l === 0) continue;
    if (breaks && Math.hypot(r.vx, r.vy) > 5) return { nx: 0, ny: 0, who: p };
    if (r.z < p.z + 0.8) wake(r, (dx / l) * 1.5, (dy / l) * 1.5, 0);
  }
  if (r.awake <= 0) return null;
  const room = roomAt(d, r.x, r.y)?.[1], bounce = room?.part === "castle" ? 0.93 : T.bounce;
  const [wx, wy] = windAt(d, r.x, r.y, r.z);
  r.vx += wx * 9 * dt; r.vy += wy * 9 * dt;
  r.vz -= 12 * (room?.part === "balloon" ? 0.25 : 1) * dt;
  r.x += r.vx * dt; r.y += r.vy * dt; r.z += r.vz * dt;
  const [x, y] = keep(d, r.x, r.y, T.r), wall = x !== r.x || y !== r.y;
  if (breaks && ((wall && Math.hypot(r.vx, r.vy) > 3.5) || (r.z < T.r && r.vz < -4))) {
    const n = wall ? [Math.sign(x - r.x), Math.sign(y - r.y)] : [0, 0];
    if (n[0] && n[1]) n[Math.abs(x - r.x) > Math.abs(y - r.y) ? 1 : 0] = 0;
    r.x = x; r.y = y; r.z = Math.max(0, r.z);
    return { nx: n[0], ny: n[1] };
  }
  if (x !== r.x) { r.vx *= -bounce; r.x = x; }
  if (y !== r.y) { r.vy *= -bounce; r.y = y; }
  let floor = 0;
  for (const s of d.blocks) {
    const dx = r.x - s.x, dy = r.y - s.y, l = Math.hypot(dx, dy);
    if (l >= s.r + T.r || l === 0 || r.z + T.r < s.low) continue;
    if (r.z > s.h - 0.05) { if (l < s.r) floor = Math.max(floor, s.h); continue; }
    const nx = dx / l, ny = dy / l, v = r.vx * nx + r.vy * ny;
    r.x = s.x + nx * (s.r + T.r); r.y = s.y + ny * (s.r + T.r);
    if (v < 0) { r.vx -= (1 + T.bounce) * v * nx; r.vy -= (1 + T.bounce) * v * ny; }
  }
  [r.x, r.y] = keep(d, r.x, r.y, T.r);
  if (r.z < floor + T.r) {
    r.z = floor + T.r;
    if (r.vz < 0) r.vz = r.vz < -0.8 ? -r.vz * bounce : 0;
    const q = Math.exp(-dt * (T.drag ?? 1.7));
    r.vx *= q; r.vy *= q;
  }
  if (r.z > H - T.r && ceiling(d, r.x, r.y) === H) { r.z = H - T.r; r.vz = -Math.abs(r.vz) * 0.4; }
  r.awake = Math.hypot(r.vx, r.vy, r.vz) > 0.12 ? 1 : r.awake - dt * 2;
  if (r.awake <= 0) r.vx = r.vy = r.vz = 0;
  return null;
}

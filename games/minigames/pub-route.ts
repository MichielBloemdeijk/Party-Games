import { yard } from "./pub-layout.ts";
import type { PartyState } from "./schema.ts";

export type Spot = { x: number; y: number };

/** A detour round the first table in the way. Take the inside aisle if the nearer side runs into a wall. */
export function detour(p: Spot, to: Spot, s: Pick<PartyState, "things" | "r">, radius: number): Spot | undefined {
  let first = Math.hypot(to.x - p.x, to.y - p.y);
  if (!first) return;
  const x = (to.x - p.x) / first, y = (to.y - p.y) / first;
  let next: Spot | undefined;
  for (const t of s.things.values()) if (t.kind === "table" && (t.x !== to.x || t.y !== to.y)) {
    const dx = t.x - p.x, dy = t.y - p.y, ahead = x * dx + y * dy, across = x * dy - y * dx;
    const gap = t.r + radius;
    if (ahead <= 0 || ahead >= first || Math.abs(across) >= gap) continue;
    first = ahead;
    const { hx, hy } = yard(s.r);
    const side = (d: number) => ({ x: t.x - y * d, y: t.y + x * d });
    const wide = gap + 0.4, offset = (across > 0 ? -1 : 1) * wide;
    next = side(offset);
    if (Math.abs(next.x) + radius > hx || Math.abs(next.y) + radius > hy) next = side(-offset);
    // If already squeezed between a table and a wall, back out on the same side.
    if (Math.abs(t.x) + wide + radius >= hx && Math.abs(p.x) > Math.abs(t.x)) next = { x: t.x, y: t.y + (dy > 0 ? -1 : 1) * wide };
    if (Math.abs(t.y) + wide + radius >= hy && Math.abs(p.y) > Math.abs(t.y)) next = { x: t.x + (dx > 0 ? -1 : 1) * wide, y: t.y };
  }
  return next;
}

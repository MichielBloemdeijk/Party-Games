import type { Seen } from "./rules/mini.ts";
import type { Player, Thing } from "./schema.ts";
import type { Entry } from "./spec.ts";

type Rules = Entry<"cheers">;
type Floor = Pick<Seen, "things">;
type Spot = { x: number; y: number };
type Tray = Pick<Player, "tray" | "meter">;
export { yard } from "./pub-layout.ts";
// A giant server needs to stand farther from both the counter and the table.
export function spout(t: Spot & { r?: number }, C?: Rules) {
  // Leave room for three players in a triangle, even with the Huge law.
  const body = t.r ?? 0;
  return { x: t.x, y: t.y + Math.max(1, 1.6 * body), r: Math.max(C?.tapRange ?? 1, 1.2 * body) };
}
export const serveReach = (t: Pick<Thing, "r" | "a">, C: Rules) => t.r + Math.max(C.serveRange, t.a);
export const distance = (a: Spot, b: Spot) => Math.hypot(a.x - b.x, a.y - b.y);

/** Every tap can serve several people at once. */
export function nearestTap(s: Floor, p: Spot, C?: Rules): Thing | undefined {
  let nearest: Thing | undefined, best = Infinity;
  for (const t of s.things.values()) if (t.kind === "tap") {
    const at = spout(t, C), d = distance(p, at);
    if (d <= best && (!C || d <= at.r)) { nearest = t; best = d; }
  }
  return nearest;
}

export function nearTap(s: Floor, p: Spot, C: Rules): Thing | undefined {
  return nearestTap(s, p, C);
}

export const orderSize = (t: Pick<Thing, "v">) => t.v;
export const points = (size: number, C: Rules) => Math.round(size === 1 ? C.single : size === 2 ? C.double : size === 3 ? C.triple : 0);

/** One bit for each size. Serving one flips just that pair of tables. */
function tableNumber(tag: number, size: number): number {
  return 2 * size - 1 + ((tag >> (size - 1)) & 1);
}
export function goalTable(s: Floor, p: Pick<Player, "tag" | "tray">, size = p.tray || 1): Thing | undefined {
  const target = tableNumber(p.tag, size);
  for (const t of s.things.values()) if (t.kind === "table" && t.n === target) return t;
}

/** Partially poured extras never change which order can be served. */
export function readyToServe(p: Tray, C: Rules): boolean {
  return p.tray > 0 && p.meter >= p.tray - 1 + C.minimum;
}
export function canServe(t: Thing, p: Tray & Spot & Pick<Player, "tag">, C: Rules): boolean {
  return t.kind === "table" && t.n === tableNumber(p.tag, p.tray) && orderSize(t) === p.tray
    && distance(p, t) <= serveReach(t, C) && readyToServe(p, C);
}

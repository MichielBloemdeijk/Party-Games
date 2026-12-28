import { SIDES } from "./deck.ts";
import { GRID } from "./deck.ts";

// The bridge: the room that every ship has. It shows how the war goes, and the captain sits there.

/** Which way its big window looks: forwards when nothing is in front of it, and else the first side that is free. */
export function bowOf(r: { x: number; y: number }, has: (x: number, y: number) => boolean): readonly [number, number] | null { return SIDES.find(([dx, dy]) => !has(r.x + dx, r.y + dy)) ?? null; }
/** The best free square for a bridge: far in front, with nothing before it, and as much open space around it as there is. */
export function squareFor(rooms: readonly { x: number; y: number }[]): { x: number; y: number } | null {
  const at = new Set(rooms.map((r) => `${r.x},${r.y}`)), has = (x: number, y: number) => at.has(`${x},${y}`);
  let best: { x: number; y: number } | null = null, most = -1e9;
  for (let x = -GRID; x <= GRID; x++) for (let y = -GRID; y <= GRID; y++) {
    if (has(x, y) || !SIDES.some(([dx, dy]) => has(x + dx, y + dy))) continue;
    const free = SIDES.filter(([dx, dy]) => !has(x + dx, y + dy)).length, k = y * 3 + (has(x, y + 1) ? -8 : 0) + free - Math.abs(x) * 0.8 + (has(x, y - 1) ? 2 : 0);
    if (k > most) { most = k; best = { x, y }; }
  }
  return best;
}

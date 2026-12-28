import { GRID, SIDES } from "./deck.ts";
import { C, H } from "./parts.ts";
import type { Piece, Room, Ship } from "./schema.ts";

// The bridge: the room that every ship has. It shows how the war goes, and the captain sits there.
// It costs nothing: it does not count as a room, weighs nothing, and nobody can fold it up or steal it.

type Square = { x: number; y: number };
export const isBridge = (r: { part: string } | undefined): boolean => r?.part === "bridge";
export const bridgeOf = (ship: Pick<Ship, "rooms">): Room | undefined => [...ship.rooms.values()].find(isBridge);
/** The rooms that count for all limits. */
export const counted = (ship: Pick<Ship, "rooms">): Room[] => [...ship.rooms.values()].filter((r) => !isBridge(r));
/** Which way its big window looks: forwards when nothing is in front of it, and else the first side that is free. */
export function bowOf(r: Square, has: (x: number, y: number) => boolean): readonly [number, number] | null { return SIDES.find(([dx, dy]) => !has(r.x + dx, r.y + dy)) ?? null; }
/** How far the furniture turns, in parts of a circle, so that the chair looks out of the window. */
export function turnOfBow(r: Square, rooms: readonly Square[]): number { const b = bowOf(r, (x, y) => rooms.some((q) => q.x === x && q.y === y)); return b ? [0, 0.75, 0.5, 0.25][SIDES.findIndex((s) => s[0] === b[0] && s[1] === b[1])] : 0; }
/** The best free square for a bridge: far in front, with nothing before it, as much open space around it as there is, and nothing in its way. */
export function squareFor(rooms: readonly Square[], outside: readonly Piece[] = []): Square | null {
  const at = new Set(rooms.map((r) => `${r.x},${r.y}`)), has = (x: number, y: number) => at.has(`${x},${y}`);
  let best: Square | null = null, most = -Infinity;
  for (let x = -GRID; x <= GRID; x++) for (let y = -GRID; y <= GRID; y++) {
    if (has(x, y) || !SIDES.some(([dx, dy]) => has(x + dx, y + dy))) continue;
    const free = SIDES.filter(([dx, dy]) => !has(x + dx, y + dy)).length, k = y * 3 + (has(x, y + 1) ? -8 : 0) + free - Math.abs(x) * 0.8 + (has(x, y - 1) ? 2 : 0) - (free ? 0 : 500) - outside.filter((p) => inWay(p, { x, y })).length * 100;
    if (k > most) { most = k; best = { x, y }; }
  }
  return best;
}
/** Is something that hangs on the outside in the middle of this square? */
export const inWay = (p: Piece, q: Square): boolean => p.out && Math.abs(p.x / 1000 - q.x * C) < C / 2 - 0.05 && Math.abs(p.y / 1000 - q.y * C) < C / 2 - 0.05 && p.z / 1000 < H + 1.2 && p.z / 1000 > -0.6;
/** What is written on a sign: one line, without anything strange in it. */
export const words = (v: unknown): string => (typeof v === "string" ? [...v.replace(/[\p{C}\p{Z}]+/gu, " ").trim()].slice(0, 14).join("").trim() : "");

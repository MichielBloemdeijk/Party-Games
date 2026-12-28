import type { Ship, ShipState } from "../schema.ts";
import { HOME, HOMES as MANY, RADIUS, homeAt, spotOf } from "../home.ts";
import { inDock } from "../flight.ts";
import { PLACES, berth } from "../places.ts";

// The rules fly on a flat map. In the picture space also goes up and down: every place hangs at its own height, and a ship climbs or dives on its way there.

/** How high every place hangs, in metres, in the order of places.ts. */
const HIGH = [-15, 30, 46, -34, 16, -9, -30, 11, 13, 25, 40];
/** The same for the planets of players, by the number of their place. */
const HOMES = [9, -20, 27, -6, 38, -32, 17, -13, 33, 3, -26, 21];
const SPOTS = Array.from({ length: MANY }, (_, i) => spotOf(i));
export const highOf = (i: number): number => HIGH[i] ?? 0;
export const highOfHome = (slot: number): number => HOMES[((slot % HOMES.length) + HOMES.length) % HOMES.length];
/** How high it is where somebody stands. */
export const levelOf = (on: number): number => (on >= HOME ? highOfHome(on - HOME) : on ? highOf(on - 1) : 0);
/** Far away from everything ships fly at zero. This is how far the pull of a place goes, in metres. */
const FREE = 1 / 42 ** 2;
/** How high a ship flies here. Next to a place that is exactly as high as the place. */
export function heightAt(x: number, y: number, state: ShipState): number {
  let sum = 0, all = FREE;
  const add = (px: number, py: number, near: number, high: number) => { const d = Math.max(0, Math.hypot(px - x, py - y) - near), k = 1 / (d + 1.2) ** 2; sum += k * high; all += k; };
  for (let i = 0; i < PLACES.length; i++) { const p = PLACES[i]; add(p.x, p.y, berth(p), HIGH[i]); }
  for (const h of state.homes.values()) { const p = SPOTS[h.slot] ?? spotOf(h.slot); add(p.x, p.y, RADIUS + 6.5, highOfHome(h.slot)); }
  return sum / all;
}
/** Above the ships that wait in rows, whoever leaves flies over them. */
export const overOthers = (s: Ship): number => (!s.at && s.goes && inDock(s.x, s.y) ? 9.5 : 0);
/** Where a ship on its way will stand, for whoever draws only what matters. */
export const isGoing = (state: ShipState, s: Ship | undefined, id: string): boolean => !!s && (homeAt(state, s.at)?.id === id || homeAt(state, s.goes)?.id === id);

import { CELL, type Cave } from "./cave.ts";
import type { Rules } from "./spec.ts";

/** Something that happens while everybody prepares, and when. */
export interface Happening { at: number; what: "quake" | "vein" }

/** Everything at another moment every round, in turns, and never so late that you can't use it. */
export function schedule(events: Rules["events"], prepare: number, rng: () => number): Happening[] {
  if (events === "off" || prepare < 30) return [];
  const kinds = events === "both" ? ["quake", "vein"] as const : [events], n = kinds.length * Math.max(1, Math.round(prepare / 75)), slot = prepare * 0.6 / n, first = rng() < 0.5 ? 0 : 1;
  return Array.from({ length: n }, (_, i) => ({ at: prepare * 0.2 + slot * (i + rng() * 0.9), what: kinds[(i + first) % kinds.length] }));
}

/** The land as it was dug at the start, which is the same for everybody. x and y count from the outer edges. */
const first = (cave: Cave, x: number, y: number) => { const i = cave.index(1, x, y); return i < 0 ? CELL.BEDROCK : cave.cells[i]; };

/** Where an earthquake opens the rock: one tunnel that starts at the hall, and one further away. */
export function crack(cave: Cave, rng: () => number): [number, number][] {
  const { lw, lh, mid } = cave, corners = cave.h > lh, spots: [number, number][] = [];
  for (const near of [true, false]) {
    let x = 0, y = 0;
    // The other one starts in solid rock.
    for (let n = 0; n < 50 && (!n || (!near && first(cave, x, y) !== CELL.DIRT)); n++) { x = near ? 9 : Math.floor(lw * (0.3 + rng() * 0.5)); y = near ? mid - 2 + Math.floor(rng() * 5) : 2 + Math.floor(rng() * (lh - 4)); }
    // Away from home, and from the closest edge.
    const a = near ? (corners ? rng() * 1.2 : (rng() - 0.5) * 2) : (y < lh / 2 ? 1 : -1) * (0.3 + rng() * 2), dx = Math.cos(a), dy = Math.sin(a);
    for (let n = Math.round((lw + lh) * 0.3); n > 0; n--) {
      spots.push([x, y]);
      let most = -Infinity, to = [x, y];
      for (const [sx, sy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const c = first(cave, x + sx, y + sy);
        if (c >= CELL.WALL || c === CELL.IRON || c === CELL.GEM || spots.some(([ox, oy]) => ox === x + sx && oy === y + sy)) continue;
        // Mostly straight on, and rather through dirt than through a cave or something you could have used.
        const worth = sx * dx + sy * dy + rng() * 1.2 + (c === CELL.DIRT ? 0.6 : c === CELL.FLOOR ? -0.6 : 0);
        if (worth > most) { most = worth; to = [x + sx, y + sy]; }
      }
      if (most === -Infinity) break;
      [x, y] = to;
    }
  }
  return spots;
}

/** Where a gem vein appears: far from home, in a place where every clan still has rock. */
export function lode(cave: Cave, cells: Uint8Array, rng: () => number): [number, number][] {
  const { lw, lh, teams } = cave, corners = cave.h > lh;
  const rock = (x: number, y: number) => { for (let t = 1; t <= teams; t++) { const i = cave.index(t, x, y); if (i < 0 || cells[i] < CELL.DIRT || cells[i] > CELL.WOOD) return false; } return true; };
  for (let n = 0; n < 200; n++) {
    const x = 1 + Math.floor(rng() * (lw - 1)), y = 1 + Math.floor(rng() * (lh - 2));
    if (Math.max(x / lw, corners ? y / lh : 0) < 0.5 || !rock(x, y)) continue;
    const spots = ([[0, 0], [1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, -1]] as const).map(([dx, dy]): [number, number] => [x + dx, y + dy]).filter(([a, b]) => rock(a, b)).slice(0, 4);
    if (spots.length === 4) return spots;
  }
  return [];
}

/** The wall falls: does everybody stand still and look? The controls of all players and bots stop for this moment. */
export const heldByWall = (s: { phase: string; timer: number }, prepare: number, R: Rules): boolean => s.phase === "playing" && s.timer > prepare - R.wallBefore && s.timer < prepare + R.wallAfter;
/** Can nobody be hurt, because the wall has only just come down? */
export const calm = (s: { phase: string; timer: number }, prepare: number, R: Rules): boolean => s.phase === "playing" && s.timer > prepare - R.wallBefore && s.timer < prepare + R.wallCalm;
/** Seconds that no blow can hurt them any more: they only just came back, or the wall has only just come down. The rules and the glow on the screen both ask this. */
export const safeFor = (p: { guard: number }, s: { phase: string; timer: number }, prepare: number, R: Rules): number => Math.max(0, p.guard, calm(s, prepare, R) ? prepare + R.wallCalm - s.timer : 0);

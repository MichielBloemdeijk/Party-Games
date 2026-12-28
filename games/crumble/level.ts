import { rngFrom } from "../../core/shared/random.ts";
import { COLS, ROWS, gridOf } from "./grid.ts";
import type { LevelDef, ObstacleDef } from "./spec.ts";
import { TILE } from "./schema.ts";

/** What the characters in a level's map mean. Any other letter or digit is an obstacle, which stands on solid floor. */
export const LEGEND: Record<LevelDef["grid"], Record<string, number>> = {
  hex: { "#": TILE.SOLID, x: TILE.CRACKED, ".": TILE.GONE },
  square: { "#": TILE.WALL, ".": TILE.SOLID, x: TILE.CRACKED, _: TILE.GONE },
};
const empty = (level: LevelDef) => (level.grid === "square" ? "_" : ".");

/** The character of every tile in the hand-drawn map, or null when the level has none. */
function readMap(level: LevelDef): string[] | null {
  const rows = level.map.split("\n").map((r) => r.replace(/\s/g, "")).filter(Boolean);
  if (!rows.length) return null;
  const midRow = Math.floor(rows.length / 2), midCol = Math.floor(Math.max(...rows.map((r) => r.length)) / 2), none = empty(level);
  const chars = gridOf(level).tiles.map((t) => rows[t.r + midRow]?.[(level.grid === "square" ? t.q : t.q + (t.r - (t.r & 1)) / 2) + midCol] ?? none);
  return chars.some((c) => c !== none && c !== (level.grid === "square" ? "#" : "")) ? chars : null;
}

/** Writes the character of every tile as a map text. The opposite of readMap. */
export function writeMap(level: LevelDef, chars: string[]): string {
  const grid = gridOf(level), square = level.grid === "square", none = empty(level);
  const mid = square ? [(COLS - 1) / 2, (ROWS - 1) / 2] : [12, 12], rows = Array.from({ length: mid[1] * 2 + 1 }, () => Array<string>(mid[0] * 2 + 1).fill(none));
  grid.tiles.forEach((t, i) => { rows[t.r + mid[1]][(square ? t.q : t.q + (t.r - (t.r & 1)) / 2) + mid[0]] = chars[i]; });
  return rows.map((r) => r.join("")).join("\n");
}

/** A building with random rooms. Every wall gets doors, and no wall ends in front of one, so you can always walk everywhere. */
function building(level: LevelDef): number[] {
  const rng = rngFrom(level.seed), h = Math.min((ROWS - 1) / 2, level.rings + 1), w = Math.min((COLS - 1) / 2, Math.round(level.rings * 1.4) + 1), door = 2;
  const wall = new Set<string>(), gaps = new Set<string>();
  const split = (x0: number, y0: number, x1: number, y1: number): void => {
    const dx = x1 - x0 + 1, dy = y1 - y0 + 1, upright = dx > dy || (dx === dy && rng() < 0.5), long = upright ? dx : dy, across = upright ? dy : dx, min = Math.max(3, level.roomSize);
    if (long < min * 2 + 1 || across < 2) return;
    const lo = upright ? x0 : y0, from = upright ? y0 : x0, key = (a: number, b: number) => (upright ? `${a},${b}` : `${b},${a}`);
    // Not opposite a door in the walls around this part.
    const spots = Array.from({ length: long - min * 2 }, (_, i) => lo + min + i).filter((a) => !gaps.has(key(a, from - 1)) && !gaps.has(key(a, from + across)));
    if (!spots.length) return;
    const at = spots[Math.floor(rng() * spots.length)], doors = across > 9 ? 2 : 1;
    for (let b = from; b < from + across; b++) wall.add(key(at, b));
    for (let d = 0; d < doors; d++) {
      const part = across / doors, start = from + Math.floor(part * d + rng() * Math.max(1, part - door));
      for (let b = start; b < Math.min(from + across, start + door); b++) { wall.delete(key(at, b)); gaps.add(key(at, b)); }
    }
    if (upright) { split(x0, y0, at - 1, y1); split(at + 1, y0, x1, y1); }
    else { split(x0, y0, x1, at - 1); split(x0, at + 1, x1, y1); }
  };
  split(1 - w, 1 - h, w - 1, h - 1);
  return gridOf(level).tiles.map((t) => {
    const hole = rng() < level.randomHoles, crack = rng() < level.randomCracks, c = Math.abs(t.q), r = Math.abs(t.r);
    if (c > w || r > h) return TILE.GONE;
    if (c === w || r === h || wall.has(`${t.q},${t.r}`)) return TILE.WALL;
    return hole ? TILE.GONE : crack ? TILE.CRACKED : TILE.SOLID;
  });
}

const small = new WeakMap<LevelDef, LevelDef>();
/** The level as it is played with this many people: some have a smaller map for a small group. */
export function sized(level: LevelDef, few: boolean): LevelDef {
  if (!few || !level.smallMap.trim()) return level;
  let s = small.get(level); if (!s) small.set(level, (s = { ...level, map: level.smallMap, smallMap: "" })); return s;
}
/** Below this many people, a level with a small map uses it. */
export const FEW = 8;

/** The starting state of every tile. */
export function buildLevel(level: LevelDef): number[] {
  const map = readMap(level), legend = LEGEND[level.grid], tiles = gridOf(level).tiles;
  if (map) return map.map((c) => legend[c] ?? (/[a-z0-9]/i.test(c) ? TILE.SOLID : TILE.GONE));
  if (level.grid === "square") return building(level);
  const rng = rngFrom(level.seed);
  const states = tiles.map((t) => {
    // Always draw both numbers, so a change of shape or size keeps the rest of the layout.
    const hole = rng() < level.randomHoles, crack = rng() < level.randomCracks;
    if (t.ring > level.rings || t.ring < level.centerHole || hole) return TILE.GONE;
    const axis = Math.min(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r));
    if (level.shape === "petals" && axis === 0 && t.ring > 2) return TILE.GONE;
    if (level.shape === "star" && axis > 1) return TILE.GONE;
    return crack ? TILE.CRACKED : TILE.SOLID;
  });
  return states.some((s) => s !== TILE.GONE) ? states : tiles.map((t) => (t.ring <= 2 ? TILE.SOLID : TILE.GONE));
}

/** Which obstacle starts on which tile. */
export function buildObstacles(level: LevelDef, obstacles: Record<string, ObstacleDef>): Map<number, string> {
  const out = new Map<number, string>(), map = readMap(level), legend = LEGEND[level.grid];
  if (map) {
    const bySymbol = new Map(Object.entries(obstacles).reverse().map(([id, o]) => [o.symbol.trim()[0], id]));
    map.forEach((c, i) => { const id = c in legend ? undefined : bySymbol.get(c); if (id) out.set(i, id); });
  } else if (level.randomObstacles > 0 && Object.hasOwn(obstacles, level.obstacle)) {
    const { tiles } = gridOf(level), states = buildLevel(level), rng = rngFrom(level.seed + 5000);
    // Doors stay free.
    const door = (i: number) => level.grid === "square" && tiles[i].neighbors.filter((n) => states[n] === TILE.WALL).length > 0;
    tiles.forEach((_, i) => { if (rng() < level.randomObstacles && states[i] < TILE.FALLING && !door(i)) out.set(i, level.obstacle); });
  }
  return out;
}

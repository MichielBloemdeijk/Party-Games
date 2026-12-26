import type { LevelDef, ObstacleDef } from "./content/spec.ts";
import { TILES } from "./hex.ts";
import { TILE } from "./schema.ts";

export function rngFrom(seed: number): () => number {
  let a = (seed * 2654435761) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The character of every tile in the hand-drawn map, or null when the level has none. */
function readMap(level: LevelDef): string[] | null {
  const rows = level.map.split("\n").map((r) => r.replace(/\s/g, "")).filter(Boolean);
  if (!rows.length) return null;
  const midRow = Math.floor(rows.length / 2);
  const midCol = Math.floor(Math.max(...rows.map((r) => r.length)) / 2);
  const chars = TILES.map((t) => rows[t.r + midRow]?.[t.q + (t.r - (t.r & 1)) / 2 + midCol] ?? ".");
  return chars.some((c) => c !== ".") ? chars : null;
}

/** The starting state of every tile. */
export function buildLevel(level: LevelDef): number[] {
  const map = readMap(level);
  // Letters are obstacles, which stand on solid floor.
  if (map) return map.map((c) => (c === "x" ? TILE.CRACKED : c === "#" || /[a-z0-9]/i.test(c) ? TILE.SOLID : TILE.GONE));
  const rng = rngFrom(level.seed);
  const tiles = TILES.map((t) => {
    // Always draw both numbers, so a change of shape or size keeps the rest of the layout.
    const hole = rng() < level.randomHoles, crack = rng() < level.randomCracks;
    if (t.ring > level.rings || t.ring < level.centerHole || hole) return TILE.GONE;
    const axis = Math.min(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r));
    if (level.shape === "petals" && axis === 0 && t.ring > 2) return TILE.GONE;
    if (level.shape === "star" && axis > 1) return TILE.GONE;
    return crack ? TILE.CRACKED : TILE.SOLID;
  });
  return tiles.some((s) => s !== TILE.GONE) ? tiles : TILES.map((t) => (t.ring <= 2 ? TILE.SOLID : TILE.GONE));
}

/** Which obstacle starts on which tile. */
export function buildObstacles(level: LevelDef, obstacles: Record<string, ObstacleDef>): Map<number, string> {
  const out = new Map<number, string>(), map = readMap(level);
  if (map) {
    const bySymbol = new Map(Object.entries(obstacles).reverse().map(([id, o]) => [o.symbol.trim()[0], id]));
    map.forEach((c, i) => { const id = c === "x" || c === "#" ? undefined : bySymbol.get(c); if (id) out.set(i, id); });
  } else if (level.randomObstacles > 0 && Object.hasOwn(obstacles, level.obstacle)) {
    const tiles = buildLevel(level), rng = rngFrom(level.seed + 5000);
    TILES.forEach((_, i) => { if (rng() < level.randomObstacles && tiles[i] !== TILE.GONE) out.set(i, level.obstacle); });
  }
  return out;
}

import { TILES, tileAt, type Tile } from "./hex.ts";
import { rngFrom } from "./random.ts";

/** What can happen to the tiles of a floor that breaks. Games can add their own states after these. */
export const TILE = { SOLID: 0, CRACKED: 1, FALLING: 2, GONE: 3 } as const;

/** How a floor is divided into tiles. */
export interface FloorGrid {
  readonly kind: string;
  readonly tiles: readonly Tile[];
  /** Index of the tile under a point, or -1 outside the floor. */
  at(x: number, y: number): number;
}
export const HEX_FLOOR = { kind: "hex", tiles: TILES, at: tileAt } as const satisfies FloorGrid;

/** The settings that shape a floor of hexagons. */
export interface FloorShape { shape: string; rings: number; centerHole: number; randomHoles: number; randomCracks: number; seed: number }

/** The starting state of every hexagon. */
export function buildFloor(level: FloorShape): number[] {
  const rng = rngFrom(level.seed);
  const states: number[] = TILES.map((t) => {
    // Always draw both numbers, so a change of shape or size keeps the rest of the layout.
    const hole = rng() < level.randomHoles, crack = rng() < level.randomCracks;
    if (t.ring > level.rings || t.ring < level.centerHole || hole) return TILE.GONE;
    const axis = Math.min(Math.abs(t.q), Math.abs(t.r), Math.abs(t.q + t.r));
    if (level.shape === "petals" && axis === 0 && t.ring > 2) return TILE.GONE;
    if (level.shape === "star" && axis > 1) return TILE.GONE;
    return crack ? TILE.CRACKED : TILE.SOLID;
  });
  return states.some((s) => s !== TILE.GONE) ? states : TILES.map((t) => (t.ring <= 2 ? TILE.SOLID : TILE.GONE));
}

import { TILES, tileAt, type Tile } from "../../core/shared/hex.ts";
import { TILE } from "./schema.ts";
import type { LevelDef } from "./spec.ts";

/** How a level is divided into tiles. Hexagons for floors that fall apart, squares for rooms with walls. */
export interface Grid {
  readonly kind: LevelDef["grid"];
  readonly tiles: readonly Tile[];
  /** Index of the tile under a point, or -1 outside the grid. */
  at(x: number, y: number): number;
  /** Ghosts can wander off this far from the middle. */
  readonly reach: number;
}

export const HEX: Grid = { kind: "hex", tiles: TILES, at: tileAt, reach: 24 };

/** Square tiles are this wide. Two of them make a comfortable door. */
export const SQUARE_SIZE = 1.5;
export const COLS = 41, ROWS = 29;
const MID_C = (COLS - 1) / 2, MID_R = (ROWS - 1) / 2, HALF = SQUARE_SIZE / 2;

/** Here q is the column and r the row, both counted from the middle. */
const squares: Tile[] = Array.from({ length: COLS * ROWS }, (_, i) => {
  const c = i % COLS, r = Math.floor(i / COLS), neighbors: number[] = [];
  if (c > 0) neighbors.push(i - 1);
  if (c < COLS - 1) neighbors.push(i + 1);
  if (r > 0) neighbors.push(i - COLS);
  if (r < ROWS - 1) neighbors.push(i + COLS);
  return { q: c - MID_C, r: r - MID_R, ring: Math.max(Math.abs(c - MID_C), Math.abs(r - MID_R)), x: (c - MID_C) * SQUARE_SIZE, y: (r - MID_R) * SQUARE_SIZE, neighbors };
});
const col = (x: number) => Math.floor(x / SQUARE_SIZE + 0.5) + MID_C, row = (y: number) => Math.floor(y / SQUARE_SIZE + 0.5) + MID_R;
const cell = (c: number, r: number) => (c < 0 || r < 0 || c >= COLS || r >= ROWS ? -1 : r * COLS + c);

export const SQUARE: Grid = { kind: "square", tiles: squares, at: (x, y) => cell(col(x), row(y)), reach: 38 };

export const gridOf = (level: LevelDef | undefined): Grid => (level?.grid === "square" ? SQUARE : HEX);
/** The state always holds this many tiles. Smaller grids leave the rest empty. */
export const MAX_TILES = Math.max(TILES.length, squares.length);

type States = ArrayLike<number>;

/** The deepest contact of a circle with the walls of a level, or null. Taking the deepest first lets you slide along a row of blocks. */
export function circleHitsBlock(grid: Grid, tiles: States, x: number, y: number, radius: number): { nx: number; ny: number; depth: number } | null {
  if (grid.kind !== "square") return null;
  let best: { nx: number; ny: number; depth: number } | null = null;
  for (let r = row(y - radius); r <= row(y + radius); r++) {
    for (let c = col(x - radius); c <= col(x + radius); c++) {
      const i = cell(c, r);
      if (i < 0 || tiles[i] !== TILE.WALL) continue;
      const t = squares[i], dx = x - t.x, dy = y - t.y, ox = dx - Math.max(-HALF, Math.min(HALF, dx)), oy = dy - Math.max(-HALF, Math.min(HALF, dy)), d = Math.hypot(ox, oy);
      let nx: number, ny: number, depth: number;
      if (d > 1e-9) { nx = ox / d; ny = oy / d; depth = radius - d; }
      else {
        // The middle is inside the block: leave through the nearest side that is open.
        const sides = [[1, 0, HALF - dx], [-1, 0, HALF + dx], [0, 1, HALF - dy], [0, -1, HALF + dy]] as const;
        const open = sides.filter(([sx, sy]) => { const n = cell(c + sx, r + sy); return n >= 0 && tiles[n] !== TILE.WALL; });
        const [sx, sy, out] = [...(open.length ? open : sides)].sort((a, b) => a[2] - b[2])[0];
        nx = sx; ny = sy; depth = out + radius;
      }
      if (depth > 1e-9 && depth > (best?.depth ?? 0)) best = { nx, ny, depth };
    }
  }
  return best;
}

/** Is there a wall between two points? The tile that the line ends on does not count, so that walls themselves can be seen. */
export function wallBetween(grid: Grid, tiles: States, x0: number, y0: number, x1: number, y1: number): boolean {
  if (grid.kind !== "square") return false;
  let c = col(x0), r = row(y0);
  const c1 = col(x1), r1 = row(y1), dx = x1 - x0, dy = y1 - y0, sc = Math.sign(dx), sr = Math.sign(dy);
  const stepX = dx ? SQUARE_SIZE / Math.abs(dx) : Infinity, stepY = dy ? SQUARE_SIZE / Math.abs(dy) : Infinity;
  let tx = dx ? ((c - MID_C) * SQUARE_SIZE + sc * HALF - x0) / dx : Infinity, ty = dy ? ((r - MID_R) * SQUARE_SIZE + sr * HALF - y0) / dy : Infinity;
  for (let n = COLS + ROWS; n > 0 && (c !== c1 || r !== r1); n--) {
    const i = cell(c, r);
    if (i >= 0 && tiles[i] === TILE.WALL) return true;
    if (tx < ty) { c += sc; tx += stepX; } else { r += sr; ty += stepY; }
  }
  return false;
}

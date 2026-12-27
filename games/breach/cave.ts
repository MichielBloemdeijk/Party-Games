import type { LevelDef } from "./spec.ts";

/** What a block of the map can be. Buildings are 16 times the team, plus one of BUILT. */
export const CELL = { FLOOR: 0, DIRT: 1, STONE: 2, WOOD: 3, IRON: 4, GEM: 5, CHEST: 6, WALL: 7, BEDROCK: 8, UNKNOWN: 255 } as const;
/** The entry in content.blocks of each kind of rock. */
export const BLOCKS = ["", "dirt", "stone", "wood", "iron", "gem", "chest"] as const;
export const BUILT = { barricade: 0, spikes: 1, turret: 2, forge: 3, core: 4 } as const;
export const built = (team: number, what: keyof typeof BUILT): number => team * 16 + BUILT[what];
/** The clan that a building belongs to, or 0. */
export const teamOf = (c: number): number => (c === CELL.UNKNOWN ? 0 : c >> 4);
export const isBuilt = (c: number, what: keyof typeof BUILT): boolean => teamOf(c) > 0 && (c & 15) === BUILT[what];
/** Can somebody of this clan walk through it? Your own barricades and turrets let you pass. */
export function passable(c: number, team: number): boolean {
  if (c === CELL.FLOOR) return true;
  const t = teamOf(c), what = c & 15;
  return t > 0 && (what === BUILT.spikes || (t === team && what !== BUILT.forge && what !== BUILT.core));
}

export interface Spot { x: number; y: number }
export interface Cave {
  w: number; h: number;
  /** How many clans live here. */
  teams: number;
  /** The size of the land of one clan. */
  lw: number; lh: number;
  /** The row of the core, counted from the outer edge like everything in `spot`. */
  mid: number;
  cells: Uint8Array;
  /** The clan whose land it is, NOBODY for the empty corner, or 0 for the wall and the edge. */
  land: Uint8Array;
  /** The middle of each core and forge, by team. */
  cores: Spot[]; forges: Spot[];
  /** The blocks of the wall, and those that turn out to hold treasure. */
  wall: number[]; chests: number[];
  /** Turns a place counted from the outer edges into the same place on the land of a clan. */
  spot(team: number, x: number, y: number): Spot;
}
export const NOBODY = 5;

/** Digs a new mountain: two halves, or four corners with a cross of walls in between. All land is the same, only mirrored. */
export function buildCave(level: LevelDef, rng: () => number, teams = 2): Cave {
  const corners = teams > 2, lw = Math.round(corners ? level.cornerWidth : level.half), thick = 2;
  const lh = Math.round(corners ? level.cornerHeight : level.height), w = lw * 2 + thick, h = corners ? lh * 2 + thick : lh, mid = corners ? 6 : lh / 2 | 0;
  // With three clans, chance decides who gets the empty corner next to them.
  const place = [0, 1, 2, 3, 4];
  if (teams === 3) for (let i = 4; i > 1; i--) { const j = 1 + Math.floor(rng() * i); [place[i], place[j]] = [place[j], place[i]]; }
  const spot = (team: number, x: number, y: number): Spot => { const q = place[team] - 1; return { x: q & 1 ? w - x : x, y: q & 2 ? h - y : y }; };
  const at = (team: number, x: number, y: number) => { const s = spot(team, x + 0.5, y + 0.5); return Math.floor(s.y) * w + Math.floor(s.x); };

  // The land of one clan. x and y count from the outer edges, so the walls are at the far ends.
  const own = new Uint8Array(lw * lh).fill(CELL.DIRT), last = corners ? lh - 1 : lh - 2;
  const put = (x: number, y: number, c: number) => { if (x > 0 && y > 0 && x < lw && y <= last) own[y * lw + x] = c; };
  const between = (a: number, b: number) => a + rng() * (b - a);
  /** A lump of the same stuff that wanders off a little. */
  const vein = (c: number, [x, y]: [number, number], size: number) => {
    for (let n = 0; n < size; n++) {
      put(Math.round(x), Math.round(y), c);
      if (rng() < 0.5) x += rng() < 0.5 ? -1 : 1; else y += rng() < 0.5 ? -1 : 1;
    }
  };
  // The best stuff is far from home: near a wall, and in the corners.
  const row = () => between(2, last - 1), edge = () => (rng() < 0.5 ? between(1, lh * 0.25) : between(lh * 0.75, last));
  /** Somewhere between these parts of the way to a wall. */
  const out = (a: number, b = 1): [number, number] => (!corners || rng() < lh / (lw + lh) ? [between(lw * a, lw * b - 1), row()] : [between(2, lw - 2), between(lh * a, lh * b - 1)]);
  const much = (n: number) => Math.round(n * lw * lh / (level.half * level.height));
  for (let i = 0; i < much(level.stones); i++) vein(CELL.STONE, [between(2, lw - 1), row()], 9);
  for (let i = 0; i < much(level.timbers); i++) vein(CELL.WOOD, [between(4, lw * 0.75), row()], 6);
  for (let i = 0; i < much(level.irons); i++) vein(CELL.IRON, out(0.4), 5);
  for (let i = 0; i < much(level.gems); i++) vein(CELL.GEM, i % 2 && !corners ? [between(lw * 0.35, lw - 1), edge()] : out(0.8), 3);
  for (let i = 0; i < much(level.caves); i++) vein(CELL.FLOOR, out(0.45, 0.95), 14);
  // Home: an open hall with the core at the back and the forge in the corner.
  for (let y = mid - 3; y <= mid + 3; y++) for (let x = 2; x <= 8; x++) if (Math.abs(y - mid) < 3 || (x > 2 && x < 8)) put(x, y, CELL.FLOOR);

  const cells = new Uint8Array(w * h).fill(CELL.WALL), land = new Uint8Array(w * h), cores: Spot[] = [], forges: Spot[] = [], hall = (x: number, y: number) => (x === 3 || x === 4) && (y === mid - 1 || y === mid);
  for (let team = 1; team <= (corners ? 4 : 2); team++) {
    const home = team <= teams;
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = at(team, x, y), rim = x === 0 || y === 0 || (!corners && y === lh - 1);
      cells[i] = rim ? CELL.BEDROCK : hall(x, y) ? (home ? built(team, "core") : CELL.CHEST) : home && x === 6 && y === mid - 3 ? built(team, "forge") : own[y * lw + x];
      land[i] = rim ? 0 : home ? team : NOBODY;
    }
    if (home) { cores[team] = spot(team, 4, mid); forges[team] = spot(team, 6.5, mid - 2.5); }
  }
  for (let x = 0; x < w; x++) cells[x] = cells[(h - 1) * w + x] = CELL.BEDROCK;
  for (let y = 0; y < h; y++) cells[y * w] = cells[y * w + w - 1] = CELL.BEDROCK;

  const wall: number[] = [], chests: number[] = [], n = Math.round(level.chests);
  cells.forEach((c, i) => { if (c === CELL.WALL) wall.push(i); });
  const treasure = (x: number, y: number) => { for (let k = 0; k < thick; k++) chests.push(y * w + x + k); };
  if (corners) {
    // One in the middle, and the others on the four arms of the cross.
    for (let k = 0; k < thick; k++) treasure(lw, h / 2 - 1 + k);
    if (n > 1) for (const [x, y] of [[lw, lh >> 1], [lw, h - 1 - (lh >> 1)]]) treasure(x, y);
    if (n > 1) for (const x of [lw >> 1, w - 1 - (lw >> 1)]) for (let k = 0; k < thick; k++) chests.push((h / 2 - 1 + k) * w + x);
  } else for (let k = 0; k < n; k++) treasure(lw, Math.round((k + 1) * h / (n + 1)));
  return { w, h, teams, lw, lh, mid, cells, land, cores, forges, wall, chests: [...new Set(chests)], spot };
}

/** Is this place still standing when only this part of the cave is left? */
export const isSafe = (x: number, y: number, w: number, h: number, safe: number): boolean => Math.abs(x - w / 2) <= safe * w / 2 && Math.abs(y - h / 2) <= safe * h / 2;

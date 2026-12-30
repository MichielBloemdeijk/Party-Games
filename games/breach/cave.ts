import { course } from "./rails.ts";
import type { Build, LevelDef } from "./spec.ts";

/** What a block of the map can be. Buildings are 16 times the team, plus one of BUILT. */
export const CELL = { FLOOR: 0, DIRT: 1, STONE: 2, WOOD: 3, IRON: 4, GEM: 5, CHEST: 6, WALL: 7, BEDROCK: 8, HAZARD: 9, KEG: 10, UNKNOWN: 255 } as const;
/** The entry in content.blocks of each kind of rock. */
export const BLOCKS = ["", "dirt", "stone", "wood", "iron", "gem", "chest"] as const;
export const BUILT = { barricade: 0, spikes: 1, turret: 2, forge: 3, core: 4, bridge: 5 } as const;
export const built = (team: number, what: keyof typeof BUILT): number => team * 16 + BUILT[what];
/** The clan that a building belongs to, or 0. */
export const teamOf = (c: number): number => (c === CELL.UNKNOWN ? 0 : c >> 4);
export const isBuilt = (c: number, what: keyof typeof BUILT): boolean => teamOf(c) > 0 && (c & 15) === BUILT[what];
/** Can somebody walk through it, and can a sword or an arrow? Barricades and turrets stop everybody, also the clan that built them. A hazard only hurts. */
export function passable(c: number): boolean {
  if (c === CELL.FLOOR || c === CELL.HAZARD) return true;
  const what = c & 15;
  return teamOf(c) > 0 && (what === BUILT.spikes || what === BUILT.bridge);
}
/** Something that stands up and that people build: a barricade or a turret. */
export const upright = (c: number): boolean => isBuilt(c, "barricade") || isBuilt(c, "turret");
/** Does it stop a turret of this clan? A turret shoots over what its own clan built. */
export const stopsTurret = (c: number, team: number): boolean => !passable(c) && !(teamOf(c) === team && upright(c));
/** Can the cart of this clan roll over it with somebody in it? Not over what an enemy built there, and not through rock or a barricade. */
export const rolls = (c: number, team: number): boolean => c === CELL.FLOOR || (teamOf(c) === team && passable(c));
/** And when it is empty? Then their own barricades let it through. */
export const rollsEmpty = (c: number, team: number): boolean => rolls(c, team) || (teamOf(c) === team && isBuilt(c, "barricade"));
/** Why the ground rules out a building, both for the preview and at the forge. */
export function whyNotHere(kind: Build, cell: number, i: number, rails: readonly number[]): "room" | "track" | "" {
  if (cell !== CELL.FLOOR && !(kind === "barricade" && cell === CELL.HAZARD)) return "room";
  return kind === "turret" && rails.includes(i) ? "track" : "";
}
/** Does somebody stand in the way of a building at this block? An enemy only has to touch it. Your own clan, and you, are only in the way of something solid, and step aside when they just touch it. */
export function inTheWay(kind: Build, cell: number, x: number, y: number, p: { x: number; y: number }, radius: number, mine: boolean): boolean {
  const near = mine ? kind === "spikes" || cell === CELL.HAZARD ? -1 : 0.51 : 0.5 + radius;
  return Math.abs(p.x - x - 0.5) < near && Math.abs(p.y - y - 0.5) < near;
}
/** Does nothing stand between these two places? */
export function openLine(cells: Uint8Array, w: number, ax: number, ay: number, bx: number, by: number, stops: (c: number) => boolean = (c) => !passable(c)): boolean {
  const n = Math.ceil(Math.hypot(bx - ax, by - ay) / 0.2);
  for (let i = 1; i < n; i++) if (stops(cells[Math.floor(ay + (by - ay) * i / n) * w + Math.floor(ax + (bx - ax) * i / n)])) return false;
  return true;
}
/** How far a shot gets before something stops it, and never further than `far`. */
export function freeWay(x: number, y: number, angle: number, far: number, stops: (x: number, y: number) => boolean): number {
  for (let d = 0; d < far; d += 0.1) if (stops(x + Math.cos(angle) * d, y + Math.sin(angle) * d)) return d;
  return far;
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
  /** The cells of the old railway of each clan, by team, from its hall to a wall. */
  rails: number[][];
  /** Turns a place counted from the outer edges into the same place on the land of a clan. */
  spot(team: number, x: number, y: number): Spot;
  /** The cell in that place, or -1 when that is not on the land. */
  index(team: number, x: number, y: number): number;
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
  carve(level, own, { lw, lh, last, mid, corners }, { rng, between, vein, out, much });
  // Kegs of powder that somebody forgot, never close to home.
  for (let i = 0; i < much(level.kegs); i++) { const [x, y] = out(0.36, 0.98), a = Math.floor(x), b = Math.floor(y); if (own[b * lw + a] === CELL.DIRT && (a > 11 || b > mid + 5 || b < mid - 5)) put(a, b, CELL.KEG); }
  // Every land has enough of the ordinary things, and some of it right next to the hall, so nobody starts with a search.
  const plain: [number, number, number][] = [[CELL.STONE, 26, 6], [CELL.WOOD, 18, 5], [CELL.IRON, 10, 4]];
  for (const [n, [c]] of plain.slice(0, 2).entries()) vein(c, [between(9.5, 11.5), mid + (n ? 1 : -1) * between(1, 3)], 5);
  for (const [c, least, size] of plain) for (let tries = 0; tries < 30 && own.reduce((n, o) => n + Number(o === c), 0) < least; tries++) {
    const [x, y] = [between(c === CELL.IRON ? lw * 0.4 : 9, lw - 1), row()];
    if (own[Math.round(y) * lw + Math.round(x)] === CELL.DIRT) vein(c, [x, y], size);
  }
  // Home: an open hall with the core at the back and the forge in the corner.
  for (let y = mid - 3; y <= mid + 3; y++) for (let x = 2; x <= 8; x++) if (Math.abs(y - mid) < 3 || (x > 2 && x < 8)) put(x, y, CELL.FLOOR);

  const cells = new Uint8Array(w * h).fill(CELL.WALL), land = new Uint8Array(w * h), cores: Spot[] = [], forges: Spot[] = [], rails: number[][] = [[]], track = course(own, lw, last, mid * lw + 6, corners), hall = (x: number, y: number) => (x === 3 || x === 4) && (y === mid - 1 || y === mid);
  for (let team = 1; team <= (corners ? 4 : 2); team++) {
    const home = team <= teams;
    for (let y = 0; y < lh; y++) for (let x = 0; x < lw; x++) {
      const i = at(team, x, y), rim = x === 0 || y === 0 || (!corners && y === lh - 1);
      cells[i] = rim ? CELL.BEDROCK : hall(x, y) ? (home ? built(team, "core") : CELL.CHEST) : home && x === 6 && y === mid - 3 ? built(team, "forge") : own[y * lw + x];
      land[i] = rim ? 0 : home ? team : NOBODY;
    }
    if (home) { rails[team] = track.map((i) => at(team, i % lw, Math.floor(i / lw))); cores[team] = spot(team, 4, mid); forges[team] = spot(team, 6.5, mid - 2.5); }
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
  return { w, h, teams, lw, lh, mid, cells, land, cores, forges, rails, wall, chests: [...new Set(chests)], spot, index: (team, x, y) => (x > 0 && y > 0 && x < lw && y <= last ? at(team, x, y) : -1) };
}

interface Land { lw: number; lh: number; last: number; mid: number; corners: boolean }
interface Tools { rng: () => number; between(a: number, b: number): number; vein(c: number, at: [number, number], size: number): void; out(a: number, b?: number): [number, number]; much(n: number): number }
/** What makes one mountain different from another. All of it is optional, and an old mountain takes nothing from the dice here. */
function carve(level: LevelDef, own: Uint8Array, { lw, lh, last, mid, corners }: Land, { rng, between, vein, out, much }: Tools): void {
  const inside = (x: number, y: number) => x > 0 && y > 0 && x < lw && y <= last, cy = corners ? lh : lh / 2;
  const each = (f: (x: number, y: number, i: number) => void) => { for (let y = 1; y <= last; y++) for (let x = 1; x < lw; x++) f(x, y, y * lw + x); };
  const lost = [0, 0, 0, 0, 0, 0], open = (i: number) => { if (own[i] >= CELL.STONE) lost[own[i]]++; own[i] = CELL.FLOOR; };
  // Small caves in rows, every other row shifted by half, with thin walls in between.
  const comb = level.honeycomb;
  if (comb >= 3) for (let y = comb / 2, row = 0; y < last + 1; y += comb * 0.87, row++) for (let x = row % 2 ? comb : comb / 2; x < lw; x += comb) {
    const mx = x + between(-0.5, 0.5), my = y + between(-0.5, 0.5), r = between(comb * 0.26, comb * 0.42);
    each((a, b, i) => { if (Math.hypot(a + 0.5 - mx, b + 0.5 - my) < r) open(i); });
  }
  // Every clan has its own part of the large cave in the middle, with a few pillars to hide behind.
  if (level.cavern > 0) {
    const turn = between(0, 6), rx = lw * level.cavern, ry = Math.min(corners ? lh * level.cavern : lh / 2 * level.cavern * 1.35, cy - 2);
    each((x, y, i) => { const dx = (lw - x - 0.5) / rx, dy = (cy - y - 0.5) / ry; if (Math.hypot(dx, dy) < 1 + 0.07 * Math.sin(Math.atan2(dy, dx) * 9 + turn)) open(i); });
    for (let i = 0; i < much(level.pillars); i++) { const a = between(0, 1.57), d = between(0.3, 0.85); vein(CELL.STONE, [lw - 1 - Math.cos(a) * d * rx, cy - 1 - Math.sin(a) * d * ry * (corners || rng() < 0.5 ? 1 : -1)], 3); }
  }
  // Most of what was in those caves ends up in the rock around them.
  for (const c of [CELL.STONE, CELL.WOOD, CELL.IRON, CELL.GEM]) for (let n = Math.round(lost[c] * 0.6 / 3), tries = 0; n > 0 && tries < 200; tries++) {
    const x = Math.floor(between(4, lw - 1)), y = Math.floor(between(1, last)), spots = [[x, y], [x + 1, y], [x, y + 1], [x + 1, y + 1]].filter(([a, b]) => inside(a, b) && own[b * lw + a] === CELL.DIRT);
    if (spots.length < 2 || (x < 11 && Math.abs(y - mid) < 6)) continue;
    for (const [a, b] of spots) own[b * lw + a] = c;
    n--;
  }
  // Streams run around home from one edge to the other. Here and there the rock was left, to walk or dig through.
  if (level.streams < 1 && level.pools < 1) return;
  const danger = (x: number, y: number) => { x = Math.floor(x); y = Math.floor(y); if (inside(x, y) && (x > 10 || Math.abs(y - mid) > 5) && Math.hypot(lw - x - 0.5, cy - y - 0.5) > 5) own[y * lw + x] = CELL.HAZARD; };
  for (let n = 0; n < Math.floor(level.streams); n++) {
    const far = 0.42 + 0.5 * (n + 0.5) / Math.floor(level.streams), X = Math.max(12, lw * far), Y = Math.max(mid + 6, lh * far), long = corners ? X + Y : last + 1, turn = between(0, 6);
    const fords = Math.max(1, Math.round(long / 13)), ford = Array.from({ length: fords }, (_, i) => (i + between(0.25, 0.75)) * long / fords);
    for (let t = 0; t < long; t += 0.5) {
      if (ford.some((f) => Math.abs(f - t) < 1.2)) continue;
      const side = 1.6 * Math.sin(t * 0.35 + turn);
      for (const wide of [0, 1]) if (!corners || t < Y) danger(X + side + wide, t); else danger(X - (t - Y), Y + side * 0.6 + wide);
    }
  }
  for (let i = 0; i < much(level.pools); i++) { let [x, y] = out(0.35, 0.95); for (let k = 0; k < 9; k++) { danger(x, y); if (rng() < 0.5) x += rng() < 0.5 ? -1 : 1; else y += rng() < 0.5 ? -1 : 1; } }
  // Nobody may be locked in, so every bit of rock can be reached from home without a bridge.
  for (;;) {
    const from = new Int32Array(own.length).fill(-1), start = mid * lw + 5, queue = [start];
    let cut = -1;
    from[start] = start;
    const spread = (list: number[], hot: boolean) => { for (const i of list) for (const j of [i - 1, i + 1, i - lw, i + lw]) if (cut < 0 && inside(j % lw, Math.floor(j / lw)) && from[j] < 0) { if (own[j] !== CELL.HAZARD || hot) { from[j] = i; list.push(j); if (hot && own[j] !== CELL.HAZARD) cut = j; } } };
    spread(queue, false);
    spread(queue, true);
    if (cut < 0) return;
    for (let i = cut; i !== start; i = from[i]) if (own[i] === CELL.HAZARD) own[i] = CELL.DIRT;
  }
}

/** Is this place still standing when only this part of the cave is left? */
export const isSafe = (x: number, y: number, w: number, h: number, safe: number): boolean => Math.abs(x - w / 2) <= safe * w / 2 && Math.abs(y - h / 2) <= safe * h / 2;
/** Is all of this block in the part that came down? Nobody can walk back into it. */
export const fallen = (x: number, y: number, w: number, h: number, safe: number): boolean => Math.abs(Math.floor(x) + 0.5 - w / 2) - 0.5 > safe * w / 2 || Math.abs(Math.floor(y) + 0.5 - h / 2) - 0.5 > safe * h / 2;

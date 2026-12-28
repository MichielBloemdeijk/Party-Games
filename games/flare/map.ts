import { MAX_RINGS, TILES, tileAt } from "../../core/shared/hex.ts";
import type { LevelDef } from "./spec.ts";

/** Every tile is a star system. VOID is empty space, HOLE the black hole in the middle. */
export const LAND = { VOID: 0, SUN: 1, NEBULA: 2, GIANT: 3, HOLE: 4, DWARF: 5 } as const;
export const LAND_NAMES = ["", "Yellow star", "Nebula", "Blue giant", "Black hole", "Red dwarf"];
/** How many planets a system has, by kind. Each planet has room for one improvement. */
export const PLANETS = [0, 2, 1, 3, 0, 1];
export const SIZE = TILES.length;
/** The tile in each of the 6 directions, or -1. Direction k points at k * 60 degrees. */
export const AROUND: number[][] = TILES.map((t) => Array.from({ length: 6 }, (_, k) => tileAt(t.x + 2 * Math.cos((k * Math.PI) / 3), t.y + 2 * Math.sin((k * Math.PI) / 3))));
export const isOpen = (land: number) => land !== LAND.VOID && land !== LAND.HOLE;
/** A flare sweeps one of six directions, seen from the black hole. */
export const wedgeOf = (i: number): number => (Math.round(Math.atan2(TILES[i].y, TILES[i].x) / (Math.PI / 3)) + 6) % 6;
export const distance = (a: number, b: number): number => {
  const q = TILES[a].q - TILES[b].q, r = TILES[a].r - TILES[b].r;
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
};
const A = ["Vel", "Or", "Tha", "Kes", "Mir", "Zan", "Ely", "Dro", "Cas", "Ny", "Ul", "Bre", "Sol", "Ixa", "Fen", "Qua"], B = ["ora", "une", "dar", "ios", "eth", "ara", "ovan", "ix", "elle", "um", "ani", "os", "ira"];
export const systemName = (i: number): string => { const n = (i * 7919 + 131) % (A.length * B.length); return A[n % A.length] + B[Math.floor(n / A.length)] + (i % 3 ? "" : ` ${["Prime", "Minor", "Reach"][(i / 3) % 3]}`); };

export interface Layout {
  land: number[];
  /** For every system 6 bits: is there a hyperspace lane in direction k? */
  lanes: number[];
  starts: number[];
}

/**
 * Makes a galaxy with a fair starting place for everybody. Terrain repeats every 120 degrees.
 * Some settings leave no room for that. Then the black hole shrinks, and after that the galaxy grows.
 */
export function buildGalaxy(level: LevelDef, empires: number, rng: () => number): Layout {
  for (;;) {
    for (let attempt = 0; attempt < 24; attempt++) {
      const out = attemptGalaxy(level, empires, rng, attempt < 12 ? 1 : 0);
      if (out) return out;
    }
    if (level.holeSize >= 0.5) level = { ...level, holeSize: level.holeSize - 1 };
    else if (level.rings < MAX_RINGS) level = { ...level, rings: level.rings + 1 };
    else throw new Error(`There is no room for ${empires} empires`);
  }
}
/** The same place, a third of the way around the galaxy. */
const turned = (i: number): number => { const { q, r } = TILES[i], s = -q - r; return tileAt(2 * (r + s / 2), Math.sqrt(3) * s); };

function attemptGalaxy(level: LevelDef, empires: number, rng: () => number, holes: number): Layout | null {
  const rings = Math.min(MAX_RINGS, Math.round(level.rings + Math.max(0, empires - 3) * 0.7)), hole = Math.round(level.holeSize);
  const land = Array<number>(SIZE).fill(-1), turn = rng() * Math.PI * 2;
  for (let i = 0; i < SIZE; i++) {
    const t = TILES[i];
    if (land[i] >= 0) continue;
    if (t.ring > rings) { land[i] = LAND.VOID; continue; }
    if (t.ring <= hole) { land[i] = LAND.HOLE; continue; }
    const far = t.ring / rings, a = Math.atan2(t.y, t.x);
    let gap = level.voids;
    if (level.shape === "spiral") gap += Math.cos(3 * a - far * 5 + turn) < -0.45 && far > 0.35 ? 0.75 : 0;
    if (level.shape === "rings") gap += t.ring === Math.round(rings * 0.55) ? 0.6 : 0;
    if (level.shape === "clusters") gap += Math.sin(t.x * 0.62 + turn) * Math.sin(t.y * 0.62) * 0.75;
    const x = rng(), n = level.nebulas, g = n + level.giants, d = g + level.dwarfs;
    const kind = rng() < gap * holes ? LAND.VOID : x < n ? LAND.NEBULA : x < g ? LAND.GIANT : x < d ? LAND.DWARF : LAND.SUN;
    for (let j = i, k = 0; k < 3; k++, j = turned(j)) land[j] = kind;
  }

  const starts: number[] = [], crowded = empires > 9;
  for (let n = 0; n < empires; n++) {
    const a = turn + (n / empires) * Math.PI * 2, d = (rings - 1) * 2 * (crowded && n % 2 ? 0.48 : 0.84);
    let best = -1, near = Infinity;
    TILES.forEach((t, i) => {
      if (t.ring >= rings || t.ring <= hole + 1 || starts.some((s) => distance(s, i) < 3)) return;
      const off = Math.hypot(t.x - Math.cos(a) * d, t.y - Math.sin(a) * d);
      if (off < near) { near = off; best = i; }
    });
    if (best < 0) return null;
    starts.push(best);
  }
  // Everybody gets the same home: yellow stars and one blue giant, on the side of the black hole.
  for (const s of starts) {
    for (const j of [s, ...AROUND[s]]) land[j] = LAND.SUN;
    land[AROUND[s].reduce((a, b) => (TILES[a].ring <= TILES[b].ring ? a : b))] = LAND.GIANT;
  }

  // ---- hyperspace lanes
  const lanes = Array<number>(SIZE).fill(0), rest: [number, number][] = [], seen = new Set<string>();
  const link = (i: number, k: number) => { const j = AROUND[i][k]; if (j < 0 || !isOpen(land[i]) || !isOpen(land[j])) return; lanes[i] |= 1 << k; lanes[j] |= 1 << ((k + 3) % 6); };
  const key = (i: number, j: number) => `${Math.min(i, j)},${Math.max(i, j)}`;
  for (let i = 0; i < SIZE; i++) for (let k = 0; k < 3; k++) {
    if (AROUND[i][k] < 0 || seen.has(key(i, AROUND[i][k]))) continue;
    const open = rng() < level.lanes;
    for (let n = 0, a = i, b = AROUND[i][k]; n < 3; n++, a = turned(a), b = turned(b)) {
      seen.add(key(a, b));
      if (open) link(a, AROUND[a].indexOf(b)); else rest.push([a, AROUND[a].indexOf(b)]);
    }
  }
  for (const s of starts) for (let k = 0; k < 6; k++) link(s, k);
  // Closed lanes open where they are needed to reach every system.
  const root = Array.from({ length: SIZE }, (_, i) => i), find = (i: number): number => (root[i] === i ? i : (root[i] = find(root[i])));
  for (let i = 0; i < SIZE; i++) AROUND[i].forEach((j, k) => { if (lanes[i] >> k & 1) root[find(i)] = find(j); });
  for (let n = rest.length - 1; n > 0; n--) { const m = Math.floor(rng() * (n + 1)); [rest[n], rest[m]] = [rest[m], rest[n]]; }
  for (const [i, k] of rest) { const j = AROUND[i][k]; if (isOpen(land[i]) && isOpen(land[j]) && find(i) !== find(j)) { link(i, k); root[find(i)] = find(j); } }
  if (!starts.length) return { land, lanes, starts };

  const home = find(starts[0]);
  let size = 0;
  for (let i = 0; i < SIZE; i++) if (isOpen(land[i]) && find(i) === home) size++;
  if ((starts.some((s) => find(s) !== home) || size < empires * 14) && holes) return null;
  for (let i = 0; i < SIZE; i++) if (isOpen(land[i]) && find(i) !== home) { land[i] = LAND.VOID; lanes[i] = 0; }
  // Once connected, keep Narrow Lanes sparse but give every choke point a way around.
  if (level.detours) {
    const stars = land.flatMap((kind, i) => isOpen(kind) ? [i] : []);
    for (const blocked of stars) {
      // Join the remaining lanes with this star removed. Adding links can never undo an earlier detour.
      for (const i of stars) root[i] = i;
      let groups = stars.length - 1;
      const join = (i: number, k: number) => {
        const j = AROUND[i][k];
        if (i === blocked || j === blocked || !isOpen(land[i]) || !isOpen(land[j])) return false;
        const a = find(i), b = find(j);
        if (a === b) return false;
        root[a] = b; groups--; return true;
      };
      for (const i of stars) for (let k = 0; k < 3; k++) if (lanes[i] & (1 << k)) join(i, k);
      if (groups === 1) continue;
      for (const [i, k] of rest) {
        if (join(i, k)) link(i, k);
        if (groups === 1) break;
      }
      if (groups > 1) return null; // A gap in the terrain itself. Retry with fewer holes.
    }
  }
  return { land, lanes, starts };
}

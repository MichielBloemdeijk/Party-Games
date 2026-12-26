import { MAX_RINGS, TILES, tileAt } from "../shared/hex.ts";
import type { LevelDef } from "./spec.ts";

export const LAND = { VOID: 0, SPACE: 1, ASTEROIDS: 2, NEBULA: 3, STAR: 4 } as const;
export const SIZE = TILES.length;
/** The tile in each of the 6 directions, or -1. Direction k points at k * 60 degrees. */
export const AROUND: number[][] = TILES.map((t) => Array.from({ length: 6 }, (_, k) => tileAt(t.x + 2 * Math.cos((k * Math.PI) / 3), t.y + 2 * Math.sin((k * Math.PI) / 3))));
export const CENTER = tileAt(0, 0);
export const isOpen = (land: number) => land !== LAND.VOID && land !== LAND.STAR;
/** A flare sweeps one of six directions, seen from the star. */
export const wedgeOf = (i: number): number => (Math.round(Math.atan2(TILES[i].y, TILES[i].x) / (Math.PI / 3)) + 6) % 6;
export const distance = (a: number, b: number): number => {
  const q = TILES[a].q - TILES[b].q, r = TILES[a].r - TILES[b].r;
  return Math.max(Math.abs(q), Math.abs(r), Math.abs(q + r));
};

export interface Layout { land: number[]; starts: number[] }

/** Makes a star system with a fair starting place for everybody. Terrain repeats every 120 degrees. */
export function buildSystem(level: LevelDef, empires: number, rng: () => number): Layout {
  for (let attempt = 0; ; attempt++) {
    const out = attemptSystem(level, empires, rng, attempt < 12 ? 1 : 0);
    if (out) return out;
  }
}

function attemptSystem(level: LevelDef, empires: number, rng: () => number, holes: number): Layout | null {
  const rings = Math.min(MAX_RINGS, Math.round(level.rings + Math.max(0, empires - 3) * 0.7)), star = Math.round(level.star);
  const land = Array<number>(SIZE).fill(LAND.VOID), turn = rng() * Math.PI * 2;
  for (let i = 0; i < SIZE; i++) {
    const t = TILES[i];
    if (t.ring > rings || land[i] !== LAND.VOID) continue;
    if (t.ring <= star) { land[i] = LAND.STAR; continue; }
    const far = t.ring / rings, a = Math.atan2(t.y, t.x);
    let hole = level.voids;
    if (level.shape === "spiral") hole += Math.cos(3 * a - far * 5 + turn) < -0.45 && far > 0.35 ? 0.75 : 0;
    if (level.shape === "belts") hole += t.ring === Math.round(rings * 0.55) ? 0.6 : 0;
    if (level.shape === "islands") hole += Math.sin(t.x * 0.62 + turn) * Math.sin(t.y * 0.62) * 0.75;
    const x = rng();
    const kind = rng() < hole * holes ? -1 : x < level.asteroids ? LAND.ASTEROIDS : x < level.asteroids + level.nebulas ? LAND.NEBULA : LAND.SPACE;
    // The same on the other two thirds.
    let { q, r } = t;
    for (let k = 0; k < 3; k++) {
      const j = tileAt(2 * (q + r / 2), Math.sqrt(3) * r);
      if (j >= 0) land[j] = kind;
      for (let n = 0; n < 2; n++) [q, r] = [-r, q + r];
    }
  }
  for (let i = 0; i < SIZE; i++) if (land[i] < 0) land[i] = LAND.VOID;

  const starts: number[] = [], crowded = empires > 9;
  for (let n = 0; n < empires; n++) {
    const a = turn + (n / empires) * Math.PI * 2, d = (rings - 1) * 2 * (crowded && n % 2 ? 0.48 : 0.84);
    let best = -1, near = Infinity;
    TILES.forEach((t, i) => {
      if (t.ring >= rings || t.ring <= star + 1 || starts.some((s) => distance(s, i) < 3)) return;
      const off = Math.hypot(t.x - Math.cos(a) * d, t.y - Math.sin(a) * d);
      if (off < near) { near = off; best = i; }
    });
    if (best < 0) return null;
    starts.push(best);
  }
  // Everybody gets the same home: open space and one nebula, on the side of the star.
  for (const s of starts) {
    land[s] = LAND.SPACE;
    const ring = AROUND[s].filter((j) => j >= 0 && land[j] !== LAND.STAR);
    for (const j of ring) land[j] = LAND.SPACE;
    land[ring.reduce((a, b) => (TILES[a].ring <= TILES[b].ring ? a : b))] = LAND.NEBULA;
  }
  if (!starts.length) return { land, starts };
  const seen = new Set([starts[0]]), queue = [starts[0]];
  for (const i of queue) for (const j of AROUND[i]) if (j >= 0 && isOpen(land[j]) && !seen.has(j)) { seen.add(j); queue.push(j); }
  if (starts.some((s) => !seen.has(s)) || seen.size < empires * 14) { if (holes) return null; }
  for (let i = 0; i < SIZE; i++) if (isOpen(land[i]) && !seen.has(i)) land[i] = LAND.VOID;
  return { land, starts };
}

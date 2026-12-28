import { makeSolid, type Solid } from "./solids.ts";
import type { LevelDef } from "./spec.ts";

export const CELL = 2;
/** Height of one block level. You can jump onto one, not onto two. */
export const UNIT = 1.25;
const BRIDGE = 2 * UNIT, DECK = 0.3;
/** Trunks are this high. The branches start above everybody's head and stop nothing. */
export const TREE = 5;

export interface Spot { x: number; y: number }
export interface Field {
  cols: number; rows: number;
  /** Half the size of the field. Its middle is (0, 0). */
  hx: number; hy: number;
  grid: string[];
  solids: Solid[];
  /** Start cells by team number. */
  starts: Spot[][];
  /** All floor cells. */
  open: Spot[];
  /** Where the map wants checkpoints and flags. */
  marks: Spot[]; flags: Spot[];
  /** Walkable places: the ground or block top of every cell, then the bridge decks. See `nodeAt`. */
  links: { to: number; jump: boolean }[][];
}

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const, SLOPES = ">v<^";
const TURNED: Record<string, string> = { ">": "<", "<": ">", "^": "v", v: "^", A: "B", B: "A", C: "D", D: "C" };

function readGrid(level: Pick<LevelDef, "map" | "mirror">): string[] {
  let rows = level.map.split("\n").map((r) => r.replace(/\s/g, "")).filter(Boolean).slice(0, 40);
  if (!rows.length) rows = Array<string>(8).fill(".".repeat(16));
  const cols = Math.min(64, Math.max(6, ...rows.map((r) => r.length)));
  rows = rows.map((r) => r.slice(0, cols).padEnd(cols, "."));
  while (rows.length < 4) rows.push(".".repeat(cols));
  if (level.mirror) rows = [...rows, ...[...rows].reverse().map((r) => [...r].reverse().map((c) => TURNED[c] ?? c).join(""))];
  return rows;
}

export function buildField(level: Pick<LevelDef, "map" | "mirror">): Field {
  const grid = readGrid(level), rows = grid.length, cols = grid[0].length, hx = (cols * CELL) / 2, hy = (rows * CELL) / 2;
  const at = (c: number, r: number) => grid[r]?.[c] ?? "", solids: Solid[] = [];
  const cx = (c: number) => (c + 0.5) * CELL - hx, cy = (r: number) => (r + 0.5) * CELL - hy;
  const flat = (ch: string) => (/[1-9]/.test(ch) ? Math.min(5, Number(ch)) * UNIT : "=H#".includes(ch) && ch ? BRIDGE : 0);

  // Slopes run from the height before them to the height after them.
  const slope = new Map<number, { lo: number; hi: number; dir: number }>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const dir = SLOPES.indexOf(at(c, r));
    if (dir < 0) continue;
    const [dx, dy] = DIRS[dir], ch = at(c, r);
    if (at(c - dx, r - dy) === ch) continue;
    let n = 1;
    while (at(c + dx * n, r + dy * n) === ch) n++;
    const lo = flat(at(c - dx, r - dy)), end = flat(at(c + dx * n, r + dy * n)), hi = end > lo ? end : lo + n * UNIT;
    for (let i = 0; i < n; i++) slope.set((r + dy * i) * cols + c + dx * i, { lo: lo + ((hi - lo) * i) / n, hi: lo + ((hi - lo) * (i + 1)) / n, dir });
    const mid = (n - 1) / 2;
    solids.push(makeSolid({ kind: "ramp", x: cx(c + dx * mid), y: cy(r + dy * mid), z1: hi, lo, w: n * CELL, d: CELL, a: (dir * Math.PI) / 2, look: "accent" }));
  }

  // Equal neighbours become one big block, so there are no seams to get stuck on.
  const done = new Set<number>();
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const ch = at(c, r), x = cx(c), y = cy(r);
    if (/[1-9=H#]/.test(ch) && !done.has(r * cols + c)) {
      let w = 1, h = 1;
      const same = (a: number, b: number) => at(a, b) === ch && !done.has(b * cols + a);
      while (same(c + w, r)) w++;
      while (Array.from({ length: w }, (_, i) => same(c + i, r + h)).every(Boolean)) h++;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) done.add((r + j) * cols + c + i);
      const z1 = flat(ch);
      solids.push(makeSolid({ x: cx(c + (w - 1) / 2), y: cy(r + (h - 1) / 2), z0: ch === "=" ? z1 - DECK : 0, z1, w: w * CELL, d: h * CELL, look: ch === "=" ? "accent" : ch === "H" ? "hedge" : "block" }));
    } else if (ch === "o" || ch === "O") solids.push(makeSolid({ kind: "can", x, y, z1: ch === "o" ? UNIT : 2 * UNIT, w: 1.5, d: 1.5, look: "accent" }));
    else if (ch === "T") solids.push(makeSolid({ kind: "can", x, y, z1: TREE, w: 0.9, d: 0.9, look: "trunk" }));
    else if (ch === "x") solids.push(makeSolid({ x, y, z1: 1.1, w: 1.4, d: 1.4, look: "crate" }));
    else if (ch === "W") {
      const beside = /[W1-9=H#]/.test(at(c - 1, r)) || /[W1-9=H#]/.test(at(c + 1, r)) || !/[W1-9=H#]/.test(at(c, r - 1) + at(c, r + 1)), a = beside ? Math.PI / 2 : 0;
      const slab = (z0: number, z1: number, d: number, off = 0) => solids.push(makeSolid({ x: x + (beside ? off : 0), y: y + (beside ? 0 : off), z0, z1, w: 0.4, d, a }));
      slab(0, 1, CELL); slab(2, 2 * UNIT, CELL);
      for (const s of [-1, 1]) slab(1, 2, 0.3, s * (CELL / 2 - 0.15));
    }
  }

  const starts: Spot[][] = [[], [], [], [], []], open: Spot[] = [], marks: Spot[] = [], flags: Spot[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const team = "ABCD".indexOf(at(c, r)) + 1, spot = { x: cx(c), y: cy(r) };
    if (team) starts[team].push(spot);
    if (at(c, r) === "P") marks.push(spot);
    if (at(c, r) === "F") flags.push(spot);
    if (team || ".PF".includes(at(c, r))) open.push(spot);
  }

  // Which places connect, for bots.
  const N = rows * cols, blocked = (ch: string) => ch === "" || "oOxWTH#".includes(ch);
  /** Height of a place at its edge in direction `d`. */
  const edge = (node: number, d: number) => {
    if (node >= N) return BRIDGE;
    const s = slope.get(node), ch = grid[Math.floor(node / cols)][node % cols];
    if (s) return s.dir === d ? s.hi : (s.dir + 2) % 4 === d ? s.lo : (s.lo + s.hi) / 2;
    return ch === "=" ? 0 : flat(ch);
  };
  const links = Array.from({ length: N * 2 }, (_, node) => {
    const out: { to: number; jump: boolean }[] = [], cell = node % N, r = Math.floor(cell / cols), c = cell % cols;
    if (blocked(at(c, r)) || (node >= N && at(c, r) !== "=")) return out;
    DIRS.forEach(([dx, dy], d) => {
      const ch = at(c + dx, r + dy), next = (r + dy) * cols + c + dx, from = edge(node, d);
      if (blocked(ch)) return;
      for (const to of ch === "=" ? [next, next + N] : [next]) {
        const up = edge(to, (d + 2) % 4) - from;
        // Nobody can drop through a bridge.
        if (up > UNIT + 0.05 || (ch === "=" && to < N && from > 1)) continue;
        out.push({ to, jump: up > 0.35 });
      }
    });
    return out;
  });
  return { cols, rows, hx, hy, grid, solids, starts, open, marks, flags, links };
}

export function nodeAt(f: Field, x: number, y: number, z: number): number {
  const c = Math.max(0, Math.min(f.cols - 1, Math.floor((x + f.hx) / CELL))), r = Math.max(0, Math.min(f.rows - 1, Math.floor((y + f.hy) / CELL)));
  return r * f.cols + c + (f.grid[r][c] === "=" && z > BRIDGE - 0.6 ? f.rows * f.cols : 0);
}
/** What the map says about the place of a node. */
export const cellAt = (f: Field, node: number): string => { const cell = node % (f.rows * f.cols); return f.grid[Math.floor(cell / f.cols)][cell % f.cols]; };
export function nodeSpot(f: Field, node: number): Spot {
  const cell = node % (f.rows * f.cols);
  return { x: ((cell % f.cols) + 0.5) * CELL - f.hx, y: (Math.floor(cell / f.cols) + 0.5) * CELL - f.hy };
}

/** The first steps of the shortest way, or null when there is none. */
export function findPath(f: Field, from: number, to: number): { to: number; jump: boolean }[] | null {
  if (from === to) return [];
  const came = new Map<number, { from: number; jump: boolean }>([[from, { from: -1, jump: false }]]), queue = [from];
  for (let i = 0; i < queue.length; i++) {
    for (const l of f.links[queue[i]]) {
      if (came.has(l.to)) continue;
      came.set(l.to, { from: queue[i], jump: l.jump });
      if (l.to !== to) { queue.push(l.to); continue; }
      const path = [];
      for (let n = to; n !== from; n = came.get(n)!.from) path.push({ to: n, jump: came.get(n)!.jump });
      return path.reverse();
    }
  }
  return null;
}

/** Keeps the last few fields, since the same level is asked for many times. */
const cache = new Map<string, Field>();
export function fieldOf(level: Pick<LevelDef, "map" | "mirror">): Field {
  const key = `${level.mirror}|${level.map}`;
  let f = cache.get(key);
  if (!f) {
    if (cache.size > 40) cache.clear();
    cache.set(key, (f = buildField(level)));
  }
  return f;
}

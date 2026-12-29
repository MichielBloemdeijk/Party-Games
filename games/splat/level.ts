import { makeSolid, type Solid } from "./solids.ts";
import type { LevelDef } from "./spec.ts";

export const CELL = 2;
/** Height of one block level. You can jump onto one, not onto two. */
export const UNIT = 1.25;
const BRIDGE = 2 * UNIT, DECK = 0.3;
/** Trunks are this high. The branches start above everybody's head and stop nothing. */
export const TREE = 5;

export interface Spot { x: number; y: number }
export interface Pane extends Spot { alongX: boolean }
export const WINDOW = { sill: 1, top: 2, post: 0.3 };
export const CRATE = { width: 1.4, height: 1.1, trim: 0.12 };
export interface Field {
  cols: number; rows: number;
  /** Half the size of the field. Its middle is (0, 0). */
  hx: number; hy: number;
  grid: string[];
  solids: Solid[];
  /** Glass in a window opening, keyed by cell. It stops nothing. */
  windows: Map<number, Pane>;
  /** Start cells by team number. */
  starts: Spot[][];
  /** All floor cells. */
  open: Spot[];
  /** Where the map wants checkpoints and flags. */
  marks: Spot[]; flags: Spot[];
  /** Other places where a team can come back when home is not safe. Squares that touch belong together. */
  havens: Spot[][];
  /** Squares that you can stand on and walk under: bridges, and the roofs of rooms. */
  roof: Uint8Array;
  /** Is the other half a reflection, left to right? Otherwise it is turned around. */
  flip: boolean;
  /** Walkable places: the ground or block top of every cell, then the bridge decks. See `nodeAt`. */
  links: { to: number; jump: boolean }[][];
}

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]] as const, SLOPES = ">v<^";
const TURNED: Record<string, string> = { ">": "<", "<": ">", "^": "v", v: "^", A: "B", B: "A", C: "D", D: "C" };

type Drawn = Pick<LevelDef, "map" | "mirror"> & Partial<Pick<LevelDef, "flip">>;
function readGrid(level: Drawn): string[] {
  let rows = level.map.split("\n").map((r) => r.replace(/\s/g, "")).filter(Boolean).slice(0, 40);
  if (!rows.length) rows = Array<string>(8).fill(".".repeat(16));
  const cols = Math.min(level.mirror && level.flip ? 32 : 64, Math.max(6, ...rows.map((r) => r.length)));
  rows = rows.map((r) => r.slice(0, cols).padEnd(cols, "."));
  while (rows.length < 4) rows.push(".".repeat(cols));
  if (level.mirror && level.flip) return rows.map((r) => r + [...r].reverse().map((c) => (c === "^" || c === "v" ? c : TURNED[c] ?? c)).join(""));
  if (level.mirror) rows = [...rows, ...[...rows].reverse().map((r) => [...r].reverse().map((c) => TURNED[c] ?? c).join(""))];
  return rows;
}

export function buildField(level: Drawn): Field {
  const grid = readGrid(level), rows = grid.length, cols = grid[0].length, hx = (cols * CELL) / 2, hy = (rows * CELL) / 2;
  const at = (c: number, r: number) => grid[r]?.[c] ?? "", solids: Solid[] = [], windows = new Map<number, Pane>();
  const cx = (c: number) => (c + 0.5) * CELL - hx, cy = (r: number) => (r + 0.5) * CELL - hy;
  const flat = (ch: string) => (/[1-9]/.test(ch) ? Math.min(5, Number(ch)) * UNIT : "=H#".includes(ch) && ch ? BRIDGE : 0);
  // A room has a roof, and so has everything that stands in it or around it.
  const N = rows * cols, beside = (c: number, r: number) => DIRS.filter(([x, y]) => at(c + x, r + y) === ",").length, roof = new Uint8Array(N);
  const inside = (c: number, r: number) => at(c, r) === "," || (!!at(c, r) && "PFSxo".includes(at(c, r)) && beside(c, r) > 1), indoors = (c: number, r: number) => inside(c, r) || (/[1-9]/.test(at(c, r)) && beside(c, r) > 1);
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const ch = at(c, r), near = [-1, 0, 1].some((x) => [-1, 0, 1].some((y) => indoors(c + x, r + y)));
    roof[r * cols + c] = ch === "=" || inside(c, r) || ("wWd".includes(ch) && near) ? 1 : 0;
  }
  const roofed = (c: number, r: number) => c >= 0 && c < cols && !!roof[r * cols + c];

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
    if ((/[1-9H#]/.test(ch) || roofed(c, r)) && !done.has(r * cols + c)) {
      let w = 1, h = 1;
      const deck = roofed(c, r), same = (a: number, b: number) => (deck ? roofed(a, b) && !!at(a, b) && (ch === "=") === (at(a, b) === "=") : at(a, b) === ch) && !done.has(b * cols + a);
      while (same(c + w, r)) w++;
      while (Array.from({ length: w }, (_, i) => same(c + i, r + h)).every(Boolean)) h++;
      for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) done.add((r + j) * cols + c + i);
      const z1 = deck ? BRIDGE : flat(ch);
      solids.push(makeSolid({ x: cx(c + (w - 1) / 2), y: cy(r + (h - 1) / 2), z0: deck ? z1 - DECK : 0, z1, w: w * CELL, d: h * CELL, look: deck ? "accent" : ch === "H" ? "hedge" : "block" }));
    }
    if (ch === "o" || ch === "O") solids.push(makeSolid({ kind: "can", x, y, z1: ch === "o" ? UNIT : 2 * UNIT, w: 1.5, d: 1.5, look: "accent" }));
    else if (ch === "T") solids.push(makeSolid({ kind: "can", x, y, z1: TREE, w: 0.9, d: 0.9, look: "trunk" }));
    else if (ch === "x") solids.push(makeSolid({ x, y, z1: CRATE.height, w: CRATE.width, d: CRATE.width, look: "crate" }));
    else if (ch === "W" || ch === "d") {
      const beside = /[wWd1-9=H#]/.test(at(c - 1, r)) || /[wWd1-9=H#]/.test(at(c + 1, r)) || !/[wWd1-9=H#]/.test(at(c, r - 1) + at(c, r + 1)), a = beside ? Math.PI / 2 : 0, top = roofed(c, r) ? BRIDGE - DECK : BRIDGE;
      const slab = (z0: number, z1: number, d: number, off = 0) => solids.push(makeSolid({ x: x + (beside ? off : 0), y: y + (beside ? 0 : off), z0, z1, w: 0.4, d, a }));
      if (ch === "W") {
        windows.set(r * cols + c, { x, y, alongX: beside });
        const { sill, top: lintel, post } = WINDOW;
        slab(0, sill, CELL); slab(lintel, top, CELL);
        for (const s of [-1, 1]) slab(sill, lintel, post, s * (CELL - post) / 2);
      }
      else { slab(2.05, top, CELL); for (const s of [-1, 1]) slab(0, 2.05, 0.2, s * (CELL / 2 - 0.1)); }
    }
  }
  // Thin walls run from the middle of a square to the middle of the next one, and to everything they can stand against.
  for (const down of [false, true]) for (let i = 0; i < (down ? cols : rows); i++) {
    let from = NaN, to = NaN, tall = 0;
    const end = () => {
      if (to - from > 0.5) { const mid = (from + to) / 2, line = down ? cx(i) : cy(i); solids.push(makeSolid({ x: down ? line : mid, y: down ? mid : line, z1: tall, w: 0.4, d: to - from, a: down ? 0 : Math.PI / 2 })); }
      from = NaN;
    };
    for (let k = 0; k <= (down ? rows : cols); k++) {
      const get = (n: number) => (down ? at(i, n) : at(n, i)), c = down ? i : k, r = down ? k : i, mid = down ? cy(k) : cx(k);
      if (get(k) !== "w") { end(); continue; }
      const back = /[wWd1-9H#]/.test(get(k - 1)), on = /[wWd1-9H#]/.test(get(k + 1)), top = roofed(c, r) ? BRIDGE - DECK : BRIDGE, side = down ? at(i - 1, k) + at(i + 1, k) : at(k, i - 1) + at(k, i + 1);
      if (top !== tall) { const open = !Number.isNaN(from); end(); tall = top; if (open) from = mid - CELL / 2; }
      // A wall that stands alone is a post.
      if (!back && !on && (down || /[wWd1-9H#]/.test(side))) { end(); continue; }
      if (Number.isNaN(from)) from = back ? mid - CELL / 2 : mid - 0.2;
      to = on ? mid + CELL / 2 : mid + 0.2;
      if (!back && !on) to = mid + 0.4;
      if (!on) end();
    }
  }

  const starts: Spot[][] = [[], [], [], [], []], open: Spot[] = [], marks: Spot[] = [], flags: Spot[] = [], havens: Spot[][] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
    const team = "ABCD".indexOf(at(c, r)) + 1, spot = { x: cx(c), y: cy(r) };
    if (team) starts[team].push(spot);
    if (at(c, r) === "P") marks.push(spot);
    if (at(c, r) === "F") flags.push(spot);
    if (at(c, r) === "S") {
      const near = (h: Spot[]) => h.some((s) => Math.abs(s.x - spot.x) < CELL * 1.5 && Math.abs(s.y - spot.y) < CELL * 1.5), beside = havens.filter(near), rest = havens.filter((h) => !beside.includes(h));
      havens.splice(0, havens.length, ...rest, [...beside.flat(), spot]);
    }
    if (team || ".,PFS".includes(at(c, r))) open.push(spot);
  }

  // Which places connect, for bots.
  const blocked = (ch: string) => ch === "" || "oOxwWTH#".includes(ch);
  /** Height of a place at its edge in direction `d`. */
  const edge = (node: number, d: number) => {
    if (node >= N) return BRIDGE;
    const s = slope.get(node), ch = grid[Math.floor(node / cols)][node % cols];
    if (s) return s.dir === d ? s.hi : (s.dir + 2) % 4 === d ? s.lo : (s.lo + s.hi) / 2;
    return roof[node] ? 0 : flat(ch);
  };
  const links = Array.from({ length: N * 2 }, (_, node) => {
    const out: { to: number; jump: boolean }[] = [], cell = node % N, r = Math.floor(cell / cols), c = cell % cols;
    if (node < N ? blocked(at(c, r)) : !roof[cell]) return out;
    DIRS.forEach(([dx, dy], d) => {
      const ch = at(c + dx, r + dy), next = (r + dy) * cols + c + dx, from = edge(node, d);
      if (!ch) return;
      for (const to of [...(blocked(ch) ? [] : [next]), ...(roof[next] ? [next + N] : [])]) {
        const up = edge(to, (d + 2) % 4) - from;
        // Nobody can drop through a bridge.
        if (up > UNIT + 0.05 || (roof[next] && to < N && from > 1)) continue;
        out.push({ to, jump: up > 0.35 });
      }
    });
    return out;
  });
  return { cols, rows, hx, hy, grid, solids, windows, starts, open, marks, flags, havens, roof, flip: !!level.flip, links };
}

export function nodeAt(f: Field, x: number, y: number, z: number): number {
  const c = Math.max(0, Math.min(f.cols - 1, Math.floor((x + f.hx) / CELL))), r = Math.max(0, Math.min(f.rows - 1, Math.floor((y + f.hy) / CELL)));
  return r * f.cols + c + (f.roof[r * f.cols + c] && z > BRIDGE - 0.6 ? f.rows * f.cols : 0);
}
/** Is there something above your head here that is not the floor: a roof, or the top of a doorway? */
export const covered = (f: Field, cell: number): boolean => !!f.roof[cell] || cellAt(f, cell) === "d";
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
export function fieldOf(level: Drawn): Field {
  const key = `${level.mirror}|${level.flip}|${level.map}`;
  let f = cache.get(key);
  if (!f) {
    if (cache.size > 40) cache.clear();
    cache.set(key, (f = buildField(level)));
  }
  return f;
}

const counted = new WeakMap<object, number>();
/** How many teams have a place to start on it. Asked in every frame of the lobby. */
export function homesOf(level: Drawn): number {
  let n = counted.get(level);
  if (n === undefined) counted.set(level, (n = fieldOf(level).starts.filter((s) => s.length).length));
  return n;
}

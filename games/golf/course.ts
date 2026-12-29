// Turns the text of a hole into shapes. The rules, the bots, the menu and the drawing all use the result, so what you see is what you hit.
// README.md explains how to write a hole.

export interface Point { x: number; y: number }
/** A straight wall. `nx`, `ny` points away from the grass, or is 0 for a thin wall with grass on both sides. */
export interface Wall { ax: number; ay: number; bx: number; by: number; nx: number; ny: number; r: number }
export interface Post extends Point { r: number; bouncy: boolean }
/** Arms that turn around a point: `turn` radians a second. */
export interface Mill extends Point { long: number; turn: number; arms: number }
/** A block that slides from one place to the other and back in `time` seconds. */
export interface Slider { ax: number; ay: number; bx: number; by: number; w: number; h: number; time: number }
/** In at `x`, `y`, and out at `tx`, `ty` in the direction `dx`, `dy`. */
export interface Pipe extends Point { tx: number; ty: number; dx: number; dy: number }
export interface Boost extends Point { dx: number; dy: number }
/** Blows balls away as far as `long`, on and off: see gustAt. */
export interface Fan extends Point { dx: number; dy: number; long: number }
/** A round piece of sand or ice on top of the grass. */
export interface Patch extends Point { r: number; k: string }

export interface Hole {
  cols: number; rows: number; w: number; h: number;
  /** What is in each cell, row by row. " " and "#" have no grass, and "/" and "\" have half. */
  cells: string[];
  /** For a cell with half its grass: which side has it, as a direction. Otherwise null. */
  half: (Point | null)[];
  tees: Point[]; cup: Point;
  walls: Wall[]; posts: Post[]; mills: Mill[]; sliders: Slider[]; pipes: Pipe[]; boosts: Boost[]; fans: Fan[]; patches: Patch[];
  /** How often boosts and bumpers may throw a ball after one shot, so that it always comes to rest. 0 is no limit. */
  throws: number;
  /** The way to the cup from the middle of each cell, in units. Infinity where you can't get there. */
  far: number[];
  /** What is wrong with the text. Such a hole can still be loaded, but not be shared. */
  errors: string[];
}

/** The size of a cell. */
export const CELL = 2;
export const CUP = 0.7;
export const BUMPER = 0.75;
/** Half the thickness of thin walls, arms and sliders' edges. */
export const THIN = 0.16;
export const PIPE = 0.8;
/** The foot of a fan, how far it blows, and half the width of the wind. */
export const FAN = 0.6, BLOWS = 7, WIDE = 1.3;
/** Seconds that all fans blow, and then rest. Whoever lies in the wind can always play on in the quiet. */
const GUST = 2.2, QUIET = 1.8;
/** Players at the tee stand this far apart. */
const APART = 1;
/** So many people can play. */
const SEATS = 12;
const HALF = Math.SQRT1_2;
const DIRS: Record<string, Point> = { n: { x: 0, y: -1 }, e: { x: 1, y: 0 }, s: { x: 0, y: 1 }, w: { x: -1, y: 0 }, ne: { x: HALF, y: -HALF }, se: { x: HALF, y: HALF }, sw: { x: -HALF, y: HALF }, nw: { x: -HALF, y: -HALF } };
export const SLOPES: Record<string, Point> = { "<": DIRS.w, ">": DIRS.e, "^": DIRS.n, v: DIRS.s };
const KNOWN = " #./\\TO~,i<>^vB";

const known = new Map<string, Hole>();
/** The same text always gives the same hole, so that it is only worked out once. */
export function holeFrom(text: string): Hole {
  let h = known.get(text);
  if (!h) { if (known.size > 200) known.clear(); known.set(text, (h = parse(text))); }
  return h;
}

export const cellAt = (h: Hole, x: number, y: number): number => {
  const c = Math.floor(x / CELL), r = Math.floor(y / CELL);
  return c < 0 || r < 0 || c >= h.cols || r >= h.rows ? -1 : r * h.cols + c;
};
export const middle = (h: Hole, i: number): Point => ({ x: ((i % h.cols) + 0.5) * CELL, y: (Math.floor(i / h.cols) + 0.5) * CELL });
/** What the ball rolls on here. "" is nothing at all. */
export function groundAt(h: Hole, x: number, y: number): string {
  const i = cellAt(h, x, y);
  if (i < 0) return "";
  const k = h.cells[i], side = h.half[i];
  if (k === " " || k === "#") return "";
  if (side) { const m = middle(h, i); if ((x - m.x) * side.x + (y - m.y) * side.y < 0) return ""; }
  if (k === "." || side) { for (const p of h.patches) if (Math.hypot(x - p.x, y - p.y) < p.r) return p.k; return "."; }
  return k;
}
/** How far it still is to the cup from any place. */
export function farFrom(h: Hole, x: number, y: number): number {
  const c = Math.floor(x / CELL), r = Math.floor(y / CELL);
  let best = Infinity;
  for (let v = r - 1; v <= r + 1; v++) for (let u = c - 1; u <= c + 1; u++) {
    if (u < 0 || v < 0 || u >= h.cols || v >= h.rows) continue;
    const i = v * h.cols + u;
    if (h.far[i] === Infinity) continue;
    const m = middle(h, i), here = u === c && v === r;
    if (here || clear(h, { x, y }, m)) best = Math.min(best, h.far[i] + Math.hypot(m.x - x, m.y - y));
  }
  // Right in front of it the grid is too rough.
  const d = Math.hypot(h.cup.x - x, h.cup.y - y);
  return d < CELL * 2 && clear(h, { x, y }, h.cup) ? d : best;
}

/** On which side of the line from p to q this place is. */
export const side = (px: number, py: number, qx: number, qy: number, x: number, y: number): number => (qx - px) * (y - py) - (qy - py) * (x - px);
const crosses = (a: Point, b: Point, w: Wall): boolean => side(a.x, a.y, b.x, b.y, w.ax, w.ay) * side(a.x, a.y, b.x, b.y, w.bx, w.by) < 0 && side(w.ax, w.ay, w.bx, w.by, a.x, a.y) * side(w.ax, w.ay, w.bx, w.by, b.x, b.y) < 0;
/** Is there no wall between these places? Things that move do not count. */
export const clear = (h: Hole, a: Point, b: Point): boolean => !h.walls.some((w) => crosses(a, b, w));

function parse(text: string): Hole {
  const errors: string[] = [], [grid, ...rest] = text.replace(/\r/g, "").split(/^---.*$/m), rows = grid.split("\n").map((l) => l.trimEnd());
  while (rows.length && !rows[0]) rows.shift();
  while (rows.length && !rows.at(-1)) rows.pop();
  // Somebody can empty the text in the console, and then there still has to be something to stand on.
  if (!rows.length) { errors.push("There is no map"); rows.push(" O ", "...", "TTT"); }
  const cols = Math.max(...rows.map((l) => l.length)), cells = rows.flatMap((l) => [...l.padEnd(cols)]);
  const h: Hole = { cols, rows: rows.length, w: cols * CELL, h: rows.length * CELL, cells, half: [], tees: [], cup: { x: 0, y: 0 }, walls: [], posts: [], mills: [], sliders: [], pipes: [], boosts: [], fans: [], patches: [], throws: 0, far: [], errors };
  cells.forEach((k, i) => { if (!KNOWN.includes(k)) { errors.push(`Nobody knows what "${k}" is, in row ${Math.floor(i / cols) + 1}`); cells[i] = "."; } });

  const full = (c: number, r: number): boolean => c >= 0 && r >= 0 && c < cols && r < h.rows && !" #/\\".includes(cells[r * cols + c]);
  h.half = cells.map((k, i) => {
    if (k !== "/" && k !== "\\") return null;
    const c = i % cols, r = Math.floor(i / cols), s = Math.SQRT1_2, up = +full(c, r - 1), down = +full(c, r + 1), left = +full(c - 1, r), right = +full(c + 1, r);
    // The grass is on the side where the neighbours have it too.
    if (k === "/") return up + left > down + right ? { x: -s, y: -s } : { x: s, y: s };
    return up + right > down + left ? { x: s, y: -s } : { x: -s, y: s };
  });
  /** Does this cell have grass at its edge in this direction? */
  const grassy = (c: number, r: number, dx: number, dy: number): boolean => {
    if (c < 0 || r < 0 || c >= cols || r >= h.rows) return false;
    const side = h.half[r * cols + c];
    return side ? side.x * dx + side.y * dy > 0 : full(c, r);
  };

  // Walls along every edge between grass and nothing. Pieces in one line become one wall, so a ball never trips over a seam.
  const line = (count: number, at: (k: number) => number, make: (from: number, to: number, out: number) => Wall) => {
    let from = 0, was = 0;
    for (let k = 0; k <= count; k++) {
      const now = k < count ? at(k) : 0;
      if (now === was) continue;
      if (was) h.walls.push(make(from, k, was));
      from = k; was = now;
    }
  };
  for (let r = 0; r <= h.rows; r++) line(cols, (c) => { const a = grassy(c, r - 1, 0, 1), b = grassy(c, r, 0, -1); return a === b ? 0 : a ? 1 : -1; },
    (a, b, out) => ({ ax: a * CELL, ay: r * CELL, bx: b * CELL, by: r * CELL, nx: 0, ny: out, r: 0 }));
  for (let c = 0; c <= cols; c++) line(h.rows, (r) => { const a = grassy(c - 1, r, 1, 0), b = grassy(c, r, -1, 0); return a === b ? 0 : a ? 1 : -1; },
    (a, b, out) => ({ ax: c * CELL, ay: a * CELL, bx: c * CELL, by: b * CELL, nx: out, ny: 0, r: 0 }));
  h.half.forEach((side, i) => {
    if (!side) return;
    const x = (i % cols) * CELL, y = Math.floor(i / cols) * CELL, rising = cells[i] === "/";
    h.walls.push({ ax: x, ay: rising ? y + CELL : y, bx: x + CELL, by: rising ? y : y + CELL, nx: -side.x, ny: -side.y, r: 0 });
  });

  cells.forEach((k, i) => { if (k === "B") h.posts.push({ ...middle(h, i), r: BUMPER, bouncy: true }); });
  things(h, rest.join("\n"));

  // The wind stops at the first wall.
  for (const f of h.fans) f.long = windFrom(h, f.x, f.y, f.dx, f.dy);

  const cups = cells.flatMap((k, i) => (k === "O" ? [i] : [])), tee = cells.flatMap((k, i) => (k === "T" ? [i] : []));
  if (cups.length !== 1) errors.push(`There has to be one cup (O), not ${cups.length}`);
  const cup = cups[0] ?? cells.findIndex((k) => !" #/\\~".includes(k));
  h.cup = middle(h, Math.max(0, cup));
  measure(h, Math.max(0, cup));

  if (tee.length * 4 < SEATS) errors.push(`Twelve people need 3 cells of tee (T), and there are ${tee.length}`);
  const spots = (list: number[]) => list.flatMap((i) => { const m = middle(h, i); return [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => ({ x: m.x + (x * APART) / 2, y: m.y + (y * APART) / 2 })); });
  h.tees = spots(tee);
  // Without enough tee the rest of the grass has to do, so that nobody is left without a place.
  if (h.tees.length < SEATS) h.tees.push(...spots(cells.flatMap((k, i) => (k === "." ? [i] : []))));
  if (!h.tees.length) h.tees.push({ ...h.cup });
  h.tees.sort((a, b) => farFrom(h, a.x, a.y) - farFrom(h, b.x, b.y));
  if (tee.some((i) => h.far[i] === Infinity)) errors.push("There is no way from the tee to the cup");
  return h;
}

/** The lines below the map. Places are in columns and rows, counted from 0, and 2.5 is the middle of column 2. */
function things(h: Hole, text: string): void {
  for (const raw of text.split("\n")) {
    const words = raw.replace(/#.*/, "").trim().split(/\s+/), [what, ...args] = words;
    if (!what) continue;
    const n = args.map(Number), bad = (why: string) => h.errors.push(`"${raw.trim()}": ${why}`);
    /** The first `count` words have to be numbers. */
    const numbers = (count: number) => { const ok = n.length >= count && n.slice(0, count).every(Number.isFinite); if (!ok) bad(`needs ${count} numbers`); return ok; };
    const dir = (word: string | undefined) => { const d = DIRS[word ?? ""]; if (!d) bad("the direction is n, e, s or w, or two of them like ne"); return d; };
    if (what === "wall") { if (numbers(4)) h.walls.push({ ax: n[0] * CELL, ay: n[1] * CELL, bx: n[2] * CELL, by: n[3] * CELL, nx: 0, ny: 0, r: THIN }); }
    else if (what === "post") { if (numbers(3)) h.posts.push({ x: n[0] * CELL, y: n[1] * CELL, r: Math.max(0.1, n[2] * CELL), bouncy: false }); }
    else if (what === "mill") {
      if (!numbers(4)) continue;
      if (Math.abs(n[3]) < 1) { bad("one turn takes at least a second"); continue; }
      h.mills.push({ x: n[0] * CELL, y: n[1] * CELL, long: n[2] * CELL, turn: (Math.PI * 2) / n[3], arms: Math.min(6, Math.max(1, Math.round(n[4] || 2))) });
    } else if (what === "slide") {
      if (!numbers(7)) continue;
      if (n[6] < 1) { bad("there and back takes at least a second"); continue; }
      h.sliders.push({ ax: n[0] * CELL, ay: n[1] * CELL, bx: n[2] * CELL, by: n[3] * CELL, w: n[4] * CELL, h: n[5] * CELL, time: n[6] });
    } else if (what === "pipe") { const d = numbers(4) && dir(args[4]); if (d) h.pipes.push({ x: n[0] * CELL, y: n[1] * CELL, tx: n[2] * CELL, ty: n[3] * CELL, dx: d.x, dy: d.y }); }
    else if (what === "boost") { const d = numbers(2) && dir(args[2]); if (d) h.boosts.push({ x: n[0] * CELL, y: n[1] * CELL, dx: d.x, dy: d.y }); }
    else if (what === "bumper") { if (numbers(2)) h.posts.push({ x: n[0] * CELL, y: n[1] * CELL, r: BUMPER, bouncy: true }); }
    else if (what === "sand" || what === "ice") { if (numbers(3)) h.patches.push({ x: n[0] * CELL, y: n[1] * CELL, r: Math.max(0.1, n[2] * CELL), k: what === "sand" ? "," : "i" }); }
    else if (what === "fan") {
      const d = numbers(2) && dir(args[2]);
      if (d) { h.fans.push({ x: n[0] * CELL, y: n[1] * CELL, dx: d.x, dy: d.y, long: BLOWS }); h.posts.push({ x: n[0] * CELL, y: n[1] * CELL, r: FAN, bouncy: false }); }
    }
    else bad("nobody knows this word");
  }
}

/** Fills in how far every cell is from the cup, around walls and water. */
function measure(h: Hole, cup: number): void {
  const { cols, rows, cells } = h, open = (i: number) => !" #~".includes(cells[i]) && !h.half[i], done = new Set<number>();
  h.far = cells.map(() => Infinity);
  h.far[cup] = 0;
  for (;;) {
    let i = -1;
    h.far.forEach((d, k) => { if (d < Infinity && !done.has(k) && (i < 0 || d < h.far[i])) i = k; });
    if (i < 0) break;
    done.add(i);
    const c = i % cols, r = Math.floor(i / cols), from = middle(h, i);
    const reach = (k: number, d: number) => { if (d < h.far[k]) h.far[k] = d; };
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) {
      const x = c + u, y = r + v, k = y * cols + x;
      if ((!u && !v) || x < 0 || y < 0 || x >= cols || y >= rows || !open(k)) continue;
      // Not across a corner that has no grass.
      if (u && v && (!open(r * cols + x) || !open(y * cols + c))) continue;
      if (clear(h, from, middle(h, k))) reach(k, h.far[i] + Math.hypot(u, v) * CELL);
    }
    for (const p of h.pipes) if (cellAt(h, p.tx, p.ty) === i) { const k = cellAt(h, p.x, p.y); if (k >= 0) reach(k, h.far[i] + 1); }
  }
}

/** The angle of the first arm at this moment. */
export const millAt = (m: Mill, t: number): number => m.turn * t;
/** Where the middle of a slider is, and how fast it goes. */
export function sliderAt(s: Slider, t: number): { x: number; y: number; vx: number; vy: number } {
  const w = (Math.PI * 2) / s.time, k = (1 - Math.cos(w * t)) / 2, v = (Math.sin(w * t) * w) / 2, dx = s.bx - s.ax, dy = s.by - s.ay;
  return { x: s.ax + dx * k, y: s.ay + dy * k, vx: dx * v, vy: dy * v };
}
/** How hard all fans blow at this moment, 0..1. */
export function gustAt(t: number): number { const k = ((t % (GUST + QUIET)) + GUST + QUIET) % (GUST + QUIET); return k > GUST ? 0 : Math.min(1, k / 0.25, (GUST - k) / 0.25); }
/** How far a fan blows from here. */
export function windFrom(h: Hole, x: number, y: number, dx: number, dy: number): number { let long = BLOWS; while (long > FAN && !clear(h, { x, y }, { x: x + dx * long, y: y + dy * long })) long -= 0.25; return long; }
/** Is this place in the wind of a fan? 0 is no, and 1 right in front of it. */
export function inWind(f: Fan, x: number, y: number): number {
  const along = (x - f.x) * f.dx + (y - f.y) * f.dy, side = Math.abs((x - f.x) * f.dy - (y - f.y) * f.dx);
  return along > 0 && along < f.long && side < WIDE ? 1 - (along / BLOWS) * 0.5 : 0;
}

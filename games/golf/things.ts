import { BUMPER, CELL, CUP, FAN, PIPE, THIN, cellAt, clear, farFrom, groundAt, holeFrom, inWind, middle, side, type Hole, type Point } from "./course.ts";

// What people put on a hole in Sabotage: what there is, where it fits, and the hole with all of it. The server and every page use the same code.
// A thing becomes lines of text below the map, like the ones in courses/, so the ball, the bots and the dotted line need to know nothing about it.

export type Kind = "fan" | "bumper" | "mill" | "sand" | "ice" | "boost" | "wall" | "block";
/** `turn` is in eighths of a circle, 0 is to the right and 2 is down. `by` is the id of whoever put it there. */
export interface Thing { kind: Kind; x: number; y: number; turn: number; by: string }
/** `turns`: how many directions it has, or 1 when it has none. */
export const KINDS: Record<Kind, { name: string; about: string; turns: number }> = {
  fan: { name: "Fan", about: "Blows balls away, then rests", turns: 8 },
  bumper: { name: "Bumper", about: "Kicks every ball away", turns: 1 },
  mill: { name: "Windmill", about: "Its arms hit balls away", turns: 1 },
  sand: { name: "Sand", about: "Balls get stuck in it", turns: 1 },
  ice: { name: "Ice", about: "Balls can't stop on it", turns: 1 },
  boost: { name: "Boost", about: "Shoots balls the wrong way", turns: 8 },
  wall: { name: "Wall", about: "Stands right in their way", turns: 4 },
  block: { name: "Block", about: "Slides there and back", turns: 4 },
};
const ALL = Object.keys(KINDS) as Kind[], WAYS = ["e", "se", "s", "sw", "w", "nw", "n", "ne"];

/** Sizes in units. */
export const MILL = 1.7, PATCH = 1.6, WALL = 1.5, SLIDE = 1.5, BLOCK = 1.1;
/** How often boosts and bumpers still throw a ball after one shot. */
const THROWS = 6;
export const direction = (turn: number): Point => ({ x: Math.cos((turn * Math.PI) / 4), y: Math.sin((turn * Math.PI) / 4) });

// ---------------------------------------------------------------- as text

export const write = (list: readonly Thing[]): string => list.map((t) => `${t.kind} ${t.x} ${t.y} ${t.turn} ${t.by}`).join("\n");
export const read = (text: string): Thing[] => (text ? text.split("\n").map((line) => { const [kind, x, y, turn, by] = line.split(" "); return { kind: kind as Kind, x: +x, y: +y, turn: +turn, by }; }) : []);

/** The line of a hole that does what this thing does. */
function lineOf({ kind, x, y, turn }: Thing): string {
  const n = (...list: number[]) => list.map((v) => +(v / CELL).toFixed(4)).join(" "), d = direction(turn), at = n(x, y);
  switch (kind) {
    case "mill": return `mill ${at} ${n(MILL)} 4 4`;
    case "sand": case "ice": return `${kind} ${at} ${n(PATCH)}`;
    case "wall": return `wall ${n(x - d.x * WALL, y - d.y * WALL, x + d.x * WALL, y + d.y * WALL)}`;
    case "block": return `slide ${n(x - d.x * SLIDE, y - d.y * SLIDE, x + d.x * SLIDE, y + d.y * SLIDE, BLOCK, BLOCK)} 3.2`;
    case "bumper": return `bumper ${at}`;
    default: return `${kind} ${at} ${WAYS[turn % 8]}`;
  }
}
const known = new Map<string, Hole>();
/** The hole of this map with these things on it. The same texts always give the same hole. */
export function holeWith(map: string, things: string): Hole {
  if (!things) return holeFrom(map);
  const key = `${map}\n---\n${things}`; let h = known.get(key);
  if (!h) {
    if (known.size > 50) known.clear();
    h = { ...holeFrom(`${map}\n---\n${read(things).map(lineOf).join("\n")}`), throws: THROWS };
    known.set(key, h);
  }
  return h;
}

// ---------------------------------------------------------------- where it fits

/** Everything that stands or moves is a line with a thickness here: what it covers, or could cover later. */
interface Shape { ax: number; ay: number; bx: number; by: number; r: number; solid: boolean; moves: boolean }
const round = (p: Point, r: number, solid = true, moves = false): Shape => ({ ax: p.x, ay: p.y, bx: p.x, by: p.y, r, solid, moves });
export function shapeOf(t: Thing): Shape {
  const d = direction(t.turn), long = (l: number, r: number, moves: boolean): Shape => ({ ax: t.x - d.x * l, ay: t.y - d.y * l, bx: t.x + d.x * l, by: t.y + d.y * l, r, solid: true, moves });
  switch (t.kind) {
    case "fan": return round(t, FAN);
    case "bumper": return round(t, BUMPER);
    case "mill": return round(t, MILL + THIN, true, true);
    case "wall": return long(WALL, THIN, false);
    case "block": return long(SLIDE, BLOCK * Math.SQRT1_2, true);
    case "boost": return round(t, CELL * Math.SQRT1_2, false);
    default: return round(t, PATCH, false);
  }
}
const toLine = (x: number, y: number, s: Shape): number => {
  const dx = s.bx - s.ax, dy = s.by - s.ay, k = Math.min(1, Math.max(0, ((x - s.ax) * dx + (y - s.ay) * dy) / (dx * dx + dy * dy || 1)));
  return Math.hypot(x - s.ax - dx * k, y - s.ay - dy * k);
};
/** How far a place is from the edge of a shape. Below 0 it is inside. */
export const distance = (x: number, y: number, s: Shape): number => toLine(x, y, s) - s.r;
/** The room between two shapes. This and `reaches` run thousands of times at once, so they make no functions of their own. */
function between(a: Shape, b: Shape): number {
  const cross = side(a.ax, a.ay, a.bx, a.by, b.ax, b.ay) * side(a.ax, a.ay, a.bx, a.by, b.bx, b.by) < 0 && side(b.ax, b.ay, b.bx, b.by, a.ax, a.ay) * side(b.ax, b.ay, b.bx, b.by, a.bx, a.by) < 0;
  return (cross ? 0 : Math.min(toLine(a.ax, a.ay, b), toLine(a.bx, a.by, b), toLine(b.ax, b.ay, a), toLine(b.bx, b.by, a))) - a.r - b.r;
}

/** Something that moves stays this far from everything hard, so that a ball fits in between and is never squeezed. */
const ROOM = 1;
/** Nothing comes closer to the middle of the cup, to a ball at the tee, or to the end of a pipe. */
export const OFF_CUP = CUP + 1.5;
const OFF_TEE = 1.3, OFF_PIPE = PIPE + 0.8;
/** The way to the cup is looked for in steps of this size, for a ball that needs this much room around its middle. */
const GRID = 0.5, WIDTH = 0.9;
/** That way stays further from what people put down: from everything hard, so that a narrow passage is never almost closed, and a bit from
 * sand, ice and arrows, so that there is always a clean way too. `APART`: the room between two things. */
const CLEAR = 2.1, SOFT = 0.5, APART = 1.5;

interface Ground { hard: Shape[]; cols: number; rows: number; shut: Uint8Array; starts: number[]; ends: Uint8Array; pipes: { from: number[]; to: number }[]; /** The things that have a place here at all. */ room: Kind[] | null }
const grounds = new WeakMap<Hole, Ground>();
/** What matters of a hole without things, worked out once. */
function groundOf(h: Hole): Ground {
  let g = grounds.get(h); if (g) return g;
  const hard: Shape[] = [
    ...h.walls.map((w) => ({ ...w, solid: true, moves: false })), ...h.posts.map((p) => round(p, p.r)), ...h.mills.map((m) => round(m, m.long + THIN, true, true)),
    ...h.sliders.map((s) => ({ ax: s.ax, ay: s.ay, bx: s.bx, by: s.by, r: Math.hypot(s.w, s.h) / 2, solid: true, moves: true })),
  ];
  const cols = Math.round(h.w / GRID) + 1, rows = Math.round(h.h / GRID) + 1, shut = new Uint8Array(cols * rows), ends = new Uint8Array(cols * rows), still = hard.filter((s) => !s.moves);
  const node = (p: Point) => Math.round(p.y / GRID) * cols + Math.round(p.x / GRID), pipes = h.pipes.map((p) => ({ from: [] as number[], to: node({ x: p.tx, y: p.ty }) }));
  for (let i = 0; i < shut.length; i++) {
    const x = (i % cols) * GRID, y = Math.floor(i / cols) * GRID, k = groundAt(h, x, y);
    if (!k || k === "~" || still.some((s) => distance(x, y, s) < WIDTH)) shut[i] = 1;
    if (Math.hypot(x - h.cup.x, y - h.cup.y) < CUP) ends[i] = 1;
    h.pipes.forEach((p, n) => { if (Math.hypot(x - p.x, y - p.y) < PIPE) pipes[n].from.push(i); });
  }
  g = { hard, cols, rows, shut, ends, pipes, starts: [], room: null };
  // From every tee, and from every pipe, because a ball can come out there. Only where there is a way without any things.
  g.starts = [...new Set([...h.tees.map(node), ...pipes.map((p) => p.to)])].filter((i) => reaches({ ...g!, starts: [i] }, []));
  grounds.set(h, g); return g;
}
/** Is there a way to the cup from everywhere that it is needed? What moves counts as if it is everywhere at once. */
function reaches(g: Ground, things: readonly Shape[]): boolean {
  const { cols, rows } = g, shut = things.length ? g.shut.slice() : g.shut, seen = new Uint8Array(shut.length);
  for (const s of things) {
    const wide = s.solid ? CLEAR : SOFT, far = s.r + wide, c0 = Math.max(0, Math.floor((Math.min(s.ax, s.bx) - far) / GRID)), c1 = Math.min(cols - 1, Math.ceil((Math.max(s.ax, s.bx) + far) / GRID)), r0 = Math.max(0, Math.floor((Math.min(s.ay, s.by) - far) / GRID)), r1 = Math.min(rows - 1, Math.ceil((Math.max(s.ay, s.by) + far) / GRID));
    for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) if (distance(c * GRID, r * GRID, s) < wide) shut[r * cols + c] = 1;
  }
  // 1 is a place from which there is a way, because we stop as soon as there is none. 2 is what we look at now.
  for (const start of g.starts) {
    if (seen[start]) continue;
    const todo = [start], now = [start]; let found = false; seen[start] = 2;
    while (todo.length) {
      const i = todo.pop()!, c = i % cols;
      if (g.ends[i]) found = true;
      for (let n = 0; n < 4; n++) {
        const to = n === 0 ? i - 1 : n === 1 ? i + 1 : n === 2 ? i - cols : i + cols;
        if ((n === 0 && !c) || (n === 1 && c === cols - 1) || to < 0 || to >= shut.length || seen[to] === 2 || shut[to]) continue;
        // Close to a wall a start lies outside of what an earlier one found, but it can still get there.
        if (seen[to] === 1) { found = true; continue; }
        seen[to] = 2; todo.push(to); now.push(to);
      }
      for (const p of g.pipes) if (p.from.includes(i)) { if (seen[p.to] === 1) found = true; else if (!seen[p.to]) { seen[p.to] = 2; todo.push(p.to); now.push(p.to); } }
    }
    if (!found) return false;
    for (const i of now) seen[i] = 1;
  }
  return true;
}

/** May this stand here, next to these other things? Not on the tee, close to the cup, on top of something, or where it closes the hole. */
export function fits(h: Hole, others: readonly Thing[], t: Thing): boolean {
  const s = shapeOf(t), g = groundOf(h), solid = KINDS[t.kind] && s.solid;
  if (distance(h.cup.x, h.cup.y, s) < OFF_CUP) return false;
  for (const p of h.tees) if (distance(p.x, p.y, s) < OFF_TEE) return false;
  for (const p of h.pipes) if (distance(p.x, p.y, s) < OFF_PIPE || distance(p.tx, p.ty, s) < OFF_PIPE || distance(p.tx + p.dx * 1.5, p.ty + p.dy * 1.5, s) < OFF_PIPE / 2) return false;
  for (const b of h.boosts) if (distance(b.x, b.y, s) < CELL * 0.8) return false;
  for (const o of g.hard) if (between(s, o) < (solid && (s.moves || o.moves) ? ROOM : 0.05)) return false;
  // On dry grass with all of it.
  for (let k = 0; k <= 4; k++) for (let a = 0; a < 12; a++) {
    const x = s.ax + ((s.bx - s.ax) * k) / 4 + Math.cos((a * Math.PI) / 6) * s.r, y = s.ay + ((s.by - s.ay) * k) / 4 + Math.sin((a * Math.PI) / 6) * s.r, on = groundAt(h, x, y);
    if (solid ? !on || on === "~" : on !== ".") return false;
  }
  if (!solid && groundAt(h, t.x, t.y) !== ".") return false;
  // Nobody is blown away before they can hit.
  if (t.kind === "fan") { const d = direction(t.turn), wind = { x: t.x, y: t.y, dx: d.x, dy: d.y, long: 99 }; for (const p of h.tees) for (const [u, v] of [[0, 0], [0.6, 0], [-0.6, 0], [0, 0.6], [0, -0.6]]) if (Math.hypot(p.x - t.x, p.y - t.y) < 9 && inWind(wind, p.x + u, p.y + v)) return false; }
  const all = others.map(shapeOf);
  for (const o of all) if (between(s, o) < (solid && o.solid && (s.moves || o.moves) ? Math.max(ROOM, APART) : APART)) return false;
  return reaches(g, [...all, s]);
}

/** Places around the middle, the closest first. */
const AROUND = (() => { const out: Point[] = []; for (let y = -60; y <= 60; y++) for (let x = -60; x <= 60; x++) out.push({ x: x * GRID, y: y * GRID }); return out.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y)); })();
/** The same thing at the closest place where it fits, or null when there is none at all. */
export function near(h: Hole, others: readonly Thing[], t: Thing): Thing | null {
  // Some things only fit the other way around, or just where `handFor` found a place.
  for (const [x, y, turn] of [[t.x, t.y, t.turn], [h.w / 2, h.h / 2, 0]]) for (const o of AROUND) {
    const at = { ...t, turn, x: Math.round((Math.min(h.w, Math.max(0, x)) + o.x) * 20) / 20, y: Math.round((Math.min(h.h, Math.max(0, y)) + o.y) * 20) / 20 };
    if (at.x >= 0 && at.y >= 0 && at.x <= h.w && at.y <= h.h && fits(h, others, at)) return at;
  }
  return null;
}
/** From a place where it fits as close to `to` as it gets in small steps, so along the edge of where it may not be. */
function slide(h: Hole, from: Thing, to: Point): Thing {
  let at = from, left = Math.hypot(at.x - to.x, at.y - to.y);
  for (const step of [1, 0.5, 0.2, 0.05]) for (let n = 0, on = true; on && n < 40; n++) {
    on = false;
    for (let a = 0; a < 16; a++) {
      const x = Math.round((at.x + Math.cos((a * Math.PI) / 8) * step) * 20) / 20, y = Math.round((at.y + Math.sin((a * Math.PI) / 8) * step) * 20) / 20, d = Math.hypot(x - to.x, y - to.y);
      if (d < left - 0.001 && x >= 0 && y >= 0 && x <= h.w && y <= h.h && fits(h, [], { ...at, x, y })) { at = { ...at, x, y }; left = d; on = true; break; }
    }
  }
  return at;
}
/** How much closer another place has to be before a thing jumps there. */
const JUMP = 1;
/** Where a thing goes that somebody drags. Where it doesn't fit it slides along the edge, and it doesn't jump back and forth between two places. */
export function drag(h: Hole, last: Thing, to: Point): Thing {
  const want = { ...last, x: Math.round(Math.min(h.w, Math.max(0, to.x)) * 20) / 20, y: Math.round(Math.min(h.h, Math.max(0, to.y)) * 20) / 20 };
  if (fits(h, [], want)) return want;
  const far = (t: Point) => Math.hypot(t.x - want.x, t.y - want.y), along = fits(h, [], last) ? slide(h, last, want) : null;
  if (along && far(along) <= JUMP) return along;
  const other = near(h, [], want);
  // It only fits the other way around: then it stays where it was.
  if (!other || (along && (other.turn !== last.turn || far(other) > far(along) - JUMP))) return along ?? last;
  return slide(h, other, want);
}
/** Everything that people chose, one after the other. What doesn't fit moves to the closest place where it does, and what fits nowhere is gone. */
export function settle(map: string, wanted: readonly Thing[]): Thing[] {
  const h = holeFrom(map), list: Thing[] = [];
  for (const t of wanted) {
    const at = near(h, list, t);
    // The bots look for their way in larger steps, and a wall may not hide that from them either.
    if (at && (at.kind !== "wall" || h.tees.every((p) => farFrom(holeWith(map, write([...list, at])), p.x, p.y) < Infinity))) list.push(at);
  }
  return list;
}

// ---------------------------------------------------------------- what to do with it

/** Three different things that have a place on this hole. */
export function handFor(h: Hole, rng: () => number): Kind[] {
  const g = groundOf(h), all = [...(g.room ??= ALL.filter((kind) => near(h, [], { kind, x: h.w / 2, y: h.h / 2, turn: 0, by: "" })))], out: Kind[] = [];
  while (all.length && out.length < 3) out.push(...all.splice(Math.floor(rng() * all.length), 1));
  return out;
}
/** Somewhere that makes sense: on the way that most people take, and turned against them. It is not perfect, because bots use it too. */
export function sensible(h: Hole, kind: Kind, by: string, rng: () => number): Thing | null {
  const way = wayOf(h, h.tees[Math.floor(rng() * h.tees.length)]), n = Math.floor((0.2 + rng() * 0.6) * way.length), at = way[n] ?? middle(h, 0), next = way[n + 1] ?? h.cup, ahead = Math.round(Math.atan2(next.y - at.y, next.x - at.x) / (Math.PI / 4));
  const aside = rng() < 0.5 ? 2 : -2, turn = kind === "wall" || kind === "block" ? ahead + 2 : kind === "boost" || kind === "fan" ? ahead + (rng() < 0.5 ? 4 : aside) : 0, off = () => (rng() - 0.5) * 3;
  return near(h, [], { kind, x: at.x + off(), y: at.y + off(), turn: (((turn + (rng() < 0.2 ? 1 : 0)) % 8) + 8) % 8, by });
}
/** The cells on the way to the cup. */
function wayOf(h: Hole, from: Point): Point[] {
  const out: Point[] = []; let i = cellAt(h, from.x, from.y);
  for (let n = 0; n < 80 && i >= 0; n++) {
    out.push(middle(h, i));
    const c = i % h.cols, r = Math.floor(i / h.cols), m = middle(h, i), pipe = h.pipes.find((p) => cellAt(h, p.x, p.y) === i); let next = -1;
    for (let v = -1; v <= 1; v++) for (let u = -1; u <= 1; u++) { const x = c + u, y = r + v, k = y * h.cols + x; if (x >= 0 && y >= 0 && x < h.cols && y < h.rows && h.far[k] < h.far[next < 0 ? i : next] && clear(h, m, middle(h, k))) next = k; }
    i = next < 0 && pipe ? cellAt(h, pipe.tx, pipe.ty) : next;
  }
  return out;
}

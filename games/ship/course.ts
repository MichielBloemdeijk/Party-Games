import { rngFrom } from "../../core/shared/random.ts";

/** Where the race goes. Everything follows from the number of the course, so the page works it out by itself and nothing has to be sent. */
export interface Course {
  name: string;
  /** A point every STEP metres, with the direction there. */
  line: { x: number; y: number; a: number }[];
  /** Metres from the start to the toilet. */
  long: number;
  /** Things to fly around. The first `planets` are planets, the rest are rocks. */
  rocks: { x: number; y: number; r: number }[]; planets: number;
  rings: { x: number; y: number; a: number; at: number }[];
  boxes: { x: number; y: number; at: number }[];
  cuts: Cut[];
  toilet: { x: number; y: number; r: number };
  /** Further out than this there is nothing to see. */
  size: number;
}
/** A way that is shorter. The narrow one is for small ships, and the pipe only opens now and then. */
export interface Cut { kind: "narrow" | "pipe"; x: number; y: number; a: number; long: number; /** Where it leaves the course and comes back, in metres. */ from: number; to: number }

export const STEP = 6, LENGTH = 3420, RING = 8.5, NARROW = 8, PIPE = 7;
/** The lid of a pipe opens for a part of this many seconds. */
export const LID = { every: 6, open: 3.6 };
export const lidOpen = (t: number): boolean => t % LID.every < LID.open;

/** Round shapes with dents: how many bumps there are and how deep they are. The way never crosses itself. */
const SHAPES: { name: string; waves: [n: number, deep: number, at: number][] }[] = [
  { name: "The Long Way Round", waves: [[3, 0.3, 0.4], [7, 0.05, 1]] },
  { name: "Weak Bladder", waves: [[4, 0.24, 2], [2, 0.12, 0.3], [9, 0.035, 0]] },
  { name: "Hold It", waves: [[5, 0.24, 1.1], [11, 0.022, 2]] },
];
/** Every shape also goes the other way round. */
export const COURSES = SHAPES.length * 2;
const kept = new Map<number, Course>();
export function courseOf(n: number): Course {
  let c = kept.get(n % COURSES);
  if (!c) kept.set(n % COURSES, (c = make(n % COURSES)));
  return c;
}
/** A place beside the course: `side` is to the left of where it goes. */
export function beside(c: Course, at: number, side: number): [number, number] {
  const p = pointAt(c, at);
  return [p.x + Math.cos(p.a) * side, p.y - Math.sin(p.a) * side];
}
/** The course at so many metres from the start. Before the start it goes on straight. */
export function pointAt(c: Pick<Course, "line">, at: number): { x: number; y: number; a: number } {
  const i = Math.max(0, Math.min(c.line.length - 2, Math.floor(at / STEP))), p = c.line[i], q = c.line[i + 1], k = at < 0 ? at / STEP : Math.min(1, at / STEP - i), da = Math.atan2(Math.sin(q.a - p.a), Math.cos(q.a - p.a));
  return { x: p.x + (q.x - p.x) * k, y: p.y + (q.y - p.y) * k, a: p.a + da * Math.max(0, k) };
}

function make(n: number): Course {
  const shape = SHAPES[n % SHAPES.length], back = n >= SHAPES.length, rng = rngFrom(n + 31), many = 3600, ring: [number, number][] = [];
  for (let i = 0; i <= many; i++) { const q = ((back ? -1 : 1) * i * Math.PI * 2) / many, r = shape.waves.reduce((a, [k, deep, at]) => a + deep * Math.cos(k * q + at), 1); ring.push([Math.cos(q) * r, Math.sin(q) * r]); }
  // It stops a little before it is round, because there is the toilet.
  let round = 0;
  const far = ring.map((p, i) => (i ? (round += Math.hypot(p[0] - ring[i - 1][0], p[1] - ring[i - 1][1])) : 0)), scale = (LENGTH + 95) / round, line: Course["line"] = [];
  for (let at = 0, i = 1; at <= LENGTH; at += STEP) {
    while (far[i] * scale < at) i++;
    const k = (at / scale - far[i - 1]) / (far[i] - far[i - 1]), x = (ring[i - 1][0] + (ring[i][0] - ring[i - 1][0]) * k) * scale, y = (ring[i - 1][1] + (ring[i][1] - ring[i - 1][1]) * k) * scale;
    line.push({ x, y, a: 0 });
  }
  line.forEach((p, i) => { const q = line[Math.min(line.length - 1, i + 1)], o = line[Math.max(0, i - 1)]; p.a = Math.atan2(q.x - o.x, q.y - o.y); });
  const long = (line.length - 1) * STEP, end = line.at(-1)!, c: Course = { name: shape.name + (back ? " Back" : ""), line, long, rocks: [], planets: 0, rings: [], boxes: [], cuts: [], toilet: { x: end.x, y: end.y, r: 13 }, size: Math.max(...line.map((p) => Math.hypot(p.x, p.y))) + 160 };
  const clear = (x: number, y: number) => line.reduce((m, p) => Math.min(m, Math.hypot(p.x - x, p.y - y)), Infinity);
  c.cuts = shortcuts(c, clear);
  const free = (x: number, y: number, r: number) => c.cuts.every((q) => { const dx = x - q.x, dy = y - q.y, along = Math.max(-25, Math.min(q.long + 25, dx * Math.sin(q.a) + dy * Math.cos(q.a))); return Math.hypot(dx - Math.sin(q.a) * along, dy - Math.cos(q.a) * along) > r + NARROW + 9; }) && c.rocks.every((o) => Math.hypot(o.x - x, o.y - y) > o.r + r + 14) && Math.hypot(end.x - x, end.y - y) > r + 45;
  // A planet on the inside of every bend, and some for the view.
  for (let i = 20; i < line.length - 20; i += 6) {
    const bend = Math.atan2(Math.sin(line[i + 12].a - line[i - 12].a), Math.cos(line[i + 12].a - line[i - 12].a));
    if (Math.abs(bend) < 0.5) continue;
    for (const r of [26, 21, 16, 12]) {
      const [x, y] = beside(c, i * STEP, (bend > 0 ? -1 : 1) * -1 * (r + 16 + rng() * 9));
      if (clear(x, y) > r + 15 && free(x, y, r)) { c.rocks.push({ x, y, r }); break; }
    }
  }
  for (let tries = 0; tries < 500 && c.rocks.length < 34; tries++) { const r = 11 + rng() * 17, [x, y] = beside(c, rng() * long, (rng() < 0.5 ? -1 : 1) * (r + 26 + rng() * 60)); if (clear(x, y) > r + 24 && free(x, y, r)) c.rocks.push({ x, y, r }); }
  c.planets = c.rocks.length;
  // Rocks on the course, never in its middle.
  for (let at = 190, tries = 0; at < long - 160 && tries < 400; tries++) { const r = 2.2 + rng() * 2.6, [x, y] = beside(c, at, (rng() < 0.5 ? -1 : 1) * (15 + rng() * 17)); if (free(x, y, r)) { c.rocks.push({ x, y, r }); at += 40 + rng() * 70; } }
  for (const q of c.cuts) if (q.kind === "narrow") for (let l = 0; l <= q.long; l += 8.5) for (const s of [-1, 1]) c.rocks.push({ x: q.x + Math.sin(q.a) * l + Math.cos(q.a) * s * (NARROW + 3.6), y: q.y + Math.cos(q.a) * l - Math.sin(q.a) * s * (NARROW + 3.6), r: 3.2 + rng() * 0.8 });
  let side = rng() < 0.5 ? -1 : 1;
  for (let at = 130; at < long - 90; at += 225) { side = -side; const p = pointAt(c, at), [x, y] = beside(c, at, side * (4 + rng() * 6)); c.rings.push({ x, y, a: p.a, at }); }
  for (let at = 245; at < long - 150; at += 290) for (const s of [-20, -7, 7, 20]) { const [x, y] = beside(c, at, s); c.boxes.push({ x, y, at }); }
  // Nothing lies on top of a box or a ring.
  c.rocks = c.rocks.filter((o, i) => i < c.planets || (clear(o.x, o.y) > o.r + 11 && c.boxes.every((b) => Math.hypot(b.x - o.x, b.y - o.y) > o.r + 7) && c.rings.every((b) => Math.hypot(b.x - o.x, b.y - o.y) > o.r + RING + 4)));
  return c;
}

/** Looks for two places where a straight line saves a few seconds: one narrow way that saves a little, and a pipe that saves more. */
function shortcuts(c: Course, clear: (x: number, y: number) => number): Cut[] {
  const out: Cut[] = [];
  for (const [kind, want] of [["pipe", 105], ["narrow", 62]] as const) {
    let best: Cut | null = null, score = Infinity;
    for (let i = 70; i < c.line.length - 70; i += 3) for (let j = i + 22; j < Math.min(c.line.length - 50, i + 95); j += 3) {
      const p = c.line[i], q = c.line[j], long = Math.hypot(q.x - p.x, q.y - p.y), saves = (j - i) * STEP - long;
      if (Math.abs(saves - want) > 25 || out.some((o) => o.from < j * STEP + 260 && i * STEP < o.to + 260)) continue;
      const a = Math.atan2(q.x - p.x, q.y - p.y), off = (b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))), turn = Math.max(off(p.a), off(q.a));
      // The middle of it has to be away from the course, or it is no other way.
      const mid = clear((p.x + q.x) / 2, (p.y + q.y) / 2), points = Math.abs(saves - want) + turn * 40 + (mid < 42 ? (42 - mid) * 4 : 0);
      if (points < score) {
        score = points;
        // The mouth and the end lie at the edge of the course.
        let l0 = 0, l1 = long;
        while (l0 < long / 3 && clear(p.x + Math.sin(a) * l0, p.y + Math.cos(a) * l0) < 25) l0 += 3;
        while (l1 > (long * 2) / 3 && clear(p.x + Math.sin(a) * l1, p.y + Math.cos(a) * l1) < 25) l1 -= 3;
        best = { kind, x: p.x + Math.sin(a) * l0, y: p.y + Math.cos(a) * l0, a, long: l1 - l0, from: i * STEP, to: j * STEP };
      }
    }
    if (best) out.push(best);
  }
  return out;
}

/** The strip behind the start line holds three rows of ships. */
export const GRID = 10 * STEP;

/** How far somebody is, never far from where they just were. `off` is how far they are from the middle of the course. */
export function follow(c: Course, x: number, y: number, was: number): { at: number; off: number } {
  let best = 0, d = Infinity;
  const i0 = Math.max(0, Math.floor(was / STEP) - 10), i1 = Math.min(c.line.length - 1, Math.floor(was / STEP) + 12);
  for (let i = i0; i <= i1; i++) { const l = Math.hypot(c.line[i].x - x, c.line[i].y - y); if (l < d) { d = l; best = i; } }
  const p = c.line[best], dx = x - p.x, dy = y - p.y, along = dx * Math.sin(p.a) + dy * Math.cos(p.a);
  // Negative metres do not count as progress, but the grid is still road.
  if (!best && along < 0) d = Math.hypot(dx * Math.cos(p.a) - dy * Math.sin(p.a), Math.min(0, GRID + along));
  return { at: Math.max(0, Math.min(c.long, best * STEP + Math.max(-STEP, Math.min(STEP, along)))), off: d };
}
/** Where somebody is in a shortcut: along it and beside it. */
export function within(q: Cut, x: number, y: number): { along: number; side: number } {
  const dx = x - q.x, dy = y - q.y;
  return { along: dx * Math.sin(q.a) + dy * Math.cos(q.a), side: dx * Math.cos(q.a) - dy * Math.sin(q.a) };
}

/** What stands in the scrapyard. The last bit of the yard is always free. */
export function junkOf(n: number): { x: number; y: number; r: number }[] {
  const rng = rngFrom(n + 7), out: { x: number; y: number; r: number }[] = [], turn = rng() * 7, many = 4 + (n % 3);
  for (let i = 0; i < many; i++) { const a = turn + ((i + rng() * 0.4) / many) * Math.PI * 2, d = 37 + rng() * 8; out.push({ x: Math.sin(a) * d, y: Math.cos(a) * d, r: 3 + rng() * 2.4 }); }
  return out;
}

import { TRAILER, YARD, type Country, type Depot } from "./country.ts";
import { dockAt, tame, type Rig } from "./drive.ts";

// The last bit: how to drive around a yard so that your tail ends up in front of a bay, and when it is time to back up.
export interface Step { x: number; y: number; dx: number; dy: number }
/** How tight the loop is, and where it ends: metres from the middle of the yard towards the road. */
const R = 11.5, END = 1, OUT = 11;
const mod = (a: number) => ((a % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);

/** The shortest way from one place to another that a truck can drive: a bend, a straight bit and a bend, in four kinds. */
function* bends(x: number, y: number, a: number, tx: number, ty: number, ta: number): Generator<Step[]> {
  for (const one of [1, -1]) for (const two of [1, -1]) {
    // 1 is to the right. The middle of a bend is on that side of you.
    const ax = x - Math.sin(a) * one * R, ay = y + Math.cos(a) * one * R, bx = tx - Math.sin(ta) * two * R, by = ty + Math.cos(ta) * two * R, far = Math.hypot(bx - ax, by - ay), line = Math.atan2(by - ay, bx - ax);
    if (one !== two && far < 2 * R) continue;
    const go = one === two ? line : line + one * Math.asin((2 * R) / far), len = one === two ? far : Math.sqrt(far * far - 4 * R * R);
    const all: Step[] = [], first = mod((go - a) * one), last = mod((ta - go) * two), put = (px: number, py: number, h: number) => all.push({ x: px, y: py, dx: Math.cos(h), dy: Math.sin(h) });
    for (let d = 0; d < first * R; d += 3) { const h = a + (one * d) / R; put(ax + Math.sin(h) * one * R, ay - Math.cos(h) * one * R, h); }
    const sx = ax + Math.sin(go) * one * R, sy = ay - Math.cos(go) * one * R;
    for (let d = 0; d < len; d += 3) put(sx + Math.cos(go) * d, sy + Math.sin(go) * d, go);
    for (let d = 0; d < last * R; d += 3) { const h = go + (two * d) / R; put(bx + Math.sin(h) * two * R, by - Math.cos(h) * two * R, h); }
    yield all;
  }
}
/** Metres of a way that go where a trailer should not be: into the building, over the loads that wait, or far into the grass. */
function bad(C: Country, d: Depot, all: Step[]): number {
  const c = Math.cos(d.a), s = Math.sin(d.a);
  let n = 0;
  for (const q of all) {
    const u = (q.x - d.x) * c + (q.y - d.y) * s, v = (q.y - d.y) * c - (q.x - d.x) * s;
    if (u < -YARD.deep / 2 + 9 || (u < -1 && v > 3)) n += 9;
    else if (!C.ground(q.x, q.y).hard) n += 2.2;
  }
  return n;
}
/** A way around the yard to stand with your tail in front of a bay. `taken` are bays where somebody is busy. */
export function loop(C: Country, depot: number, p: { x: number; y: number; dir: number }, taken: ReadonlySet<number> = new Set()): { bay: number; way: Step[] } | null {
  const d = C.depots[depot];
  let best: { bay: number; way: Step[] } | null = null, least = 1e9;
  for (const k of d.docks) {
    if (taken.has(k.n) && taken.size < d.docks.length) continue;
    const c = Math.cos(d.a), s = Math.sin(d.a), v = (k.y - d.y) * c - (k.x - d.x) * s, to = C.out(d, END, v);
    for (const way of bends(p.x, p.y, p.dir, to.x, to.y, d.a)) {
      const cost = way.length * 3 + bad(C, d, way) * 3;
      if (cost >= least) continue;
      least = cost; best = { bay: k.n, way };
    }
  }
  if (!best) return null;
  const k = d.docks[best.bay], c = Math.cos(d.a), s = Math.sin(d.a), v = (k.y - d.y) * c - (k.x - d.x) * s;
  // Straight ahead at the end, so the trailer comes in line.
  for (let u = END; u <= OUT; u += 3) { const q = C.out(d, u, v); best.way.push({ x: q.x, y: q.y, dx: c, dy: s }); }
  return best;
}
/** Is this a good moment to go backwards? The tail is in front of a bay of this yard, and points at it more or less. */
export function backNow(p: Pick<Rig, "x" | "y" | "tail" | "ox" | "oy" | "dir">, C: Country, depot: number, been = false): number {
  const at = dockAt(p, C), k = been ? 1.9 : 1;
  if (!at || at.depot !== depot || at.deep > (been ? 34 : 27) || Math.abs(at.side) > Math.min(5, 1.6 + at.deep * 0.22) * k || Math.abs(at.turn) > 0.5 * k || Math.abs(tame(p.dir - p.tail)) > 0.75 * k) return -1;
  return at.n;
}
/** From the tail into the bay, for arrows that point backwards. */
export function into(p: Pick<Rig, "x" | "y" | "tail" | "ox" | "oy">, C: Country, depot: number, bay: number): Step[] {
  const k = C.depots[depot].docks[bay], x = p.x + p.ox - Math.cos(p.tail) * TRAILER.back, y = p.y + p.oy - Math.sin(p.tail) * TRAILER.back, c = Math.cos(k.a), s = Math.sin(k.a), deep = (x - k.x) * c + (y - k.y) * s, side = (y - k.y) * c - (x - k.x) * s, turn = Math.tan(Math.max(-0.9, Math.min(0.9, tame(p.tail - k.a)))), all: Step[] = [];
  for (let d = 1.5; d < deep - 0.8; d += 2.6) {
    // A curve that starts the way the trailer points, and ends straight in the middle.
    const f = d / deep, g = 1 - f, v = side * g * g * (1 + 2 * f) - turn * deep * f * g * g, dv = side * (-6 * f * g) / deep - turn * g * (1 - 3 * f), u = deep - d, len = Math.hypot(1, dv);
    all.push({ x: k.x + c * u - s * v, y: k.y + s * u + c * v, dx: (-c - s * dv) / len, dy: (-s + c * dv) / len });
  }
  return all;
}

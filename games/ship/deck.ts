import { C, H, partOf } from "./parts.ts";
import { blocksOf, rotate, turnOf, type Block } from "./pieces.ts";
import type { Piece, Room, Ship } from "./schema.ts";

/** How far apart the ships are on the ground. */
export const GAP = 100;
/** The thickness of the posts in the corners. */
export const POST = 0.13;
/** Parts fit in squares from -GRID to GRID. */
export const GRID = 2;

/** What walking needs to know about a ship. */
export interface Deck { ox: number; rooms: Map<string, [uid: number, Room]>; blocks: Block[]; fans: Piece[]; posts: [number, number][]; /** The square of a room that hangs in the air. Its doors are closed. */ apart: string }
type Square = { x: number; y: number };

const AROUND = [[-0.5, -0.5], [0.5, -0.5], [-0.5, 0.5], [0.5, 0.5]] as const;
export const SIDES = [[0, 1], [1, 0], [0, -1], [-1, 0]] as const;
const key = (x: number, y: number) => `${x},${y}`;

/** Posts stand in every corner that is not in the middle of four rooms. In squares. */
export function postsOf(rooms: Iterable<{ x: number; y: number }>, has: (x: number, y: number) => boolean): [number, number][] {
  const seen = new Set<string>(), out: [number, number][] = [];
  for (const c of rooms) for (const [a, b] of AROUND) {
    const x = c.x + a, y = c.y + b;
    if (seen.has(key(x, y)) || AROUND.every(([p, q]) => has(x + p, y + q))) continue;
    seen.add(key(x, y));
    out.push([x, y]);
  }
  return out;
}

export function deckOf(ship: Ship): Deck {
  const rooms = new Map<string, [number, Room]>(), inside = [...ship.pieces.values()].filter((p) => !p.out);
  for (const [id, r] of ship.rooms) rooms.set(key(r.x, r.y), [Number(id), r]);
  const up = ship.lift ? ship.rooms.get(String(ship.lift)) : undefined;
  return {
    apart: up ? key(up.x, up.y) : "", ox: ship.slot * GAP, rooms, blocks: inside.flatMap(blocksOf), fans: inside.filter((p) => p.what === "fan"),
    posts: postsOf([...rooms.values()].map(([, r]) => r), (x, y) => rooms.has(key(x, y))).map(([x, y]) => [x * C, y * C]),
  };
}
/** The room at a place on the ship, measured from its middle square. */
export const roomAt = (d: Deck, x: number, y: number): [uid: number, Room] | undefined => d.rooms.get(key(Math.round(x / C), Math.round(y / C)));
/** Does a wall that is only there for now stand between these two places? */
export const parted = (d: Deck, x: number, y: number, x2: number, y2: number): boolean => !!d.apart && (key(Math.round(x / C), Math.round(y / C)) === d.apart) !== (key(Math.round(x2 / C), Math.round(y2 / C)) === d.apart);
/** How hard the fans blow here, as a direction. */
export function windAt(d: Deck, x: number, y: number, z: number): [number, number] {
  let wx = 0, wy = 0;
  for (const f of d.fans) {
    if (!f.on) continue;
    const [fx, fy] = rotate(turnOf(f), [0, 1, 0]), dx = x - f.x / 1000, dy = y - f.y / 1000, far = dx * fx + dy * fy, k = f.size / 100;
    if (far > 0 && far < 2.4 * k && Math.abs(dx * fy - dy * fx) < 0.9 * k && Math.abs(z - f.z / 1000) < 2 * k) { wx += fx; wy += fy; }
  }
  return [wx, wy];
}

/** Keeps something with radius `r` between the walls and out of the posts. */
export function keep(d: Deck, x: number, y: number, r: number): [number, number] {
  const ix = Math.round(x / C), iy = Math.round(y / C), m = C / 2 - r, alone = d.apart === key(ix, iy), has = (a: number, b: number) => !alone && d.rooms.has(key(ix + a, iy + b)) && d.apart !== key(ix + a, iy + b);
  let lx = x - ix * C, ly = y - iy * C;
  if (!has(1, 0)) lx = Math.min(lx, m);
  if (!has(-1, 0)) lx = Math.max(lx, -m);
  if (!has(0, 1)) ly = Math.min(ly, m);
  if (!has(0, -1)) ly = Math.max(ly, -m);
  x = ix * C + lx; y = iy * C + ly;
  for (const [px, py] of d.posts) {
    const dx = x - px, dy = y - py, l = Math.hypot(dx, dy), q = r + POST;
    if (l < q && l > 0) { x = px + (dx / l) * q; y = py + (dy / l) * q; }
  }
  return [x, y];
}
/** How high the ceiling is. Under a dome there is more room. */
export function ceiling(d: Deck, x: number, y: number): number {
  const p = roomAt(d, x, y)?.[1], dome = p && partOf(p.part).dome;
  return dome && Math.hypot(x - p.x * C, y - p.y * C) < 1.1 ? H + dome + 0.8 : H;
}
/** Can somebody stand here? */
export const isFree = (d: Deck, x: number, y: number, r = 0.34): boolean => {
  if (!roomAt(d, x, y)) return false;
  const [a, b] = keep(d, x, y, r);
  return a === x && b === y && d.blocks.every((s) => s.low > 1.6 || Math.hypot(s.x - x, s.y - y) >= s.r + r);
};
/** All places to stand, half a metre apart. */
export function spots(d: Deck, r = 0.36): [number, number][] {
  const out: [number, number][] = [];
  for (const [, p] of d.rooms.values()) for (let i = 0; i < 49; i++) {
    const x = p.x * C + ((i % 7) - 3) * 0.4, y = p.y * C + (Math.floor(i / 7) - 3) * 0.4;
    if (isFree(d, x, y, r)) out.push([x, y]);
  }
  return out;
}

type Spot = readonly [x: number, y: number];
/** How nice it is to stand here and look this way: far, and to both sides. Somebody else in front of you is a wall too. */
function sight(d: Deck, x: number, y: number, a: number, people: readonly Spot[]): number {
  const long = (q: number): number => { let l = 0; while (l < 7) { const px = x + Math.cos(q) * (l + 0.3), py = y + Math.sin(q) * (l + 0.3); if (!isFree(d, px, py, 0.2) || people.some(([u, v]) => Math.hypot(u - px, v - py) < 0.5)) break; l += 0.3; } return l; };
  return long(a) + 0.6 * (Math.min(3, long(a - 0.45)) + Math.min(3, long(a + 0.45)));
}
const WAYS = Array.from({ length: 16 }, (_, i) => (i * Math.PI) / 8);
/** The best way to look from a place. */
export function outlook(d: Deck, x: number, y: number, people: readonly Spot[] = []): number { let best = 0, most = -1; for (const a of WAYS) { const k = sight(d, x, y, a, people); if (k > most) { most = k; best = a; } } return best; }
/** Where somebody comes in: close to this place, not against anybody, and with the longest clear view into the ship instead of a nose against the wheel. */
export function foyer(d: Deck, x: number, y: number, people: readonly Spot[] = []): [x: number, y: number, aim: number] | null {
  const all: { at: [number, number, number]; k: number }[] = [], rooms = [...d.rooms.values()].map(([, r]) => r);
  for (const [px, py] of spots(d, 0.42)) {
    const off = Math.hypot(px - x, py - y);
    if (off > 2.2 || people.some(([u, v]) => Math.hypot(u - px, v - py) < 1.2)) continue;
    for (const a of WAYS) all.push({ at: [px, py, a], k: sight(d, px, py, a, people) - off * 0.6 });
  }
  // Never in a pocket behind the furniture.
  return all.sort((a, b) => b.k - a.k).find((q) => reach(rooms, d.blocks, [q.at[0], q.at[1]], 0.34, 3).size === rooms.length)?.at ?? null;
}

const STEP = 0.06, WIDE = 4096;
/** Which rooms can be reached from this place, by somebody with this radius? The first step is at most `near0` times STEP away. */
export function reach<R extends Square>(rooms: R[], blocks: readonly Block[], from: readonly [number, number], r: number, near0 = 20): Set<R> {
  const at = new Map(rooms.map((c) => [key(c.x, c.y), c])), has = (x: number, y: number) => at.has(key(x, y)), posts = postsOf(rooms, has);
  const done = new Set<R>(), seen = new Set<number>(), todo: [number, number][] = [];
  // You step on what is low, and walk under what hangs high. With the distance to keep squared.
  const round = blocks.filter((b) => b.h > 0.36 && b.low < 1.6).map((b) => [b.x, b.y, b.r + r]).concat(posts.map(([x, y]) => [x * C, y * C, r + POST]));
  const near = new Map(rooms.map((c) => [c, round.filter(([x, y, q]) => Math.abs(x - c.x * C) < C / 2 + q && Math.abs(y - c.y * C) < C / 2 + q).map(([x, y, q]) => [x, y, q * q])]));
  const free = (x: number, y: number): R | null => {
    const ix = Math.round(x / C), iy = Math.round(y / C), c = at.get(key(ix, iy)), lx = x - ix * C, ly = y - iy * C, m = C / 2 - r;
    if (!c || (lx > m && !has(ix + 1, iy)) || (lx < -m && !has(ix - 1, iy)) || (ly > m && !has(ix, iy + 1)) || (ly < -m && !has(ix, iy - 1))) return null;
    for (const [a, b, q] of near.get(c)!) if ((x - a) ** 2 + (y - b) ** 2 < q) return null;
    return c;
  };
  const add = (i: number, j: number): boolean => {
    const q = (i + WIDE / 2) * WIDE + j + WIDE / 2;
    if (seen.has(q)) return false;
    const c = free(i * STEP, j * STEP);
    if (!c) return false;
    seen.add(q);
    todo.push([i, j]);
    // Only counts once you are really inside.
    if (Math.abs(i * STEP - c.x * C) < 1.1 && Math.abs(j * STEP - c.y * C) < 1.1) done.add(c);
    return true;
  };
  const i0 = Math.round(from[0] / STEP), j0 = Math.round(from[1] / STEP);
  start: for (let d = 0; d < near0; d++) for (let a = -d; a <= d; a++) for (let b = -d; b <= d; b++) if (add(i0 + a, j0 + b)) break start;
  while (todo.length) {
    const [i, j] = todo.pop()!;
    add(i + 1, j); add(i - 1, j); add(i, j + 1); add(i, j - 1);
  }
  return done;
}

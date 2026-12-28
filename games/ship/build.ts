import { GRID, SIDES, reach } from "./deck.ts";
import { bowOf, bridgeOf, counted, inWay, isBridge, squareFor, turnOfBow, words } from "./bridge.ts";
import { C, H, THEMES, isPart, partOf, type PartId } from "./parts.ts";
import { ENGINES, MATERIALS, PAINT, PIECES, ROOF, UNIT, ballsOf, blocksOf, fitsShip, isFixed, isPiece, isSeat, massOf, rotate, spun, turnOf, type Turn } from "./pieces.ts";
import { Piece, Room, type Placing, type Ship } from "./schema.ts";
import type { Entry, Rules } from "./spec.ts";

export interface Square { part: string; x: number; y: number }
const next = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y) === 1;
/** The ship that everybody starts with. */
export const FIRST_SHIP: Square[] = [{ part: "bathtub", x: 0, y: 0 }, { part: "rocket", x: 0, y: -1 }, { part: "plank", x: 0, y: 1 }, { part: "shed", x: -1, y: 0 }, { part: "sheep", x: 1, y: 0 }, { part: "crate", x: 1, y: 1 }];

// ---------------------------------------------------------------- the quick way: whole rooms

/** All rooms that still hang on to the first one. */
export function connected<S extends { x: number; y: number }>(list: S[], from: S | undefined = list[0]): S[] {
  const seen = new Set(from ? [from] : []);
  for (const p of seen) for (const q of list) if (next(p, q)) seen.add(q);
  return list.filter((p) => seen.has(p));
}
/** Why this room can't go there, or "" when it can. A seat replaces the one that you have. */
export function whyNot(ship: Ship, part: PartId, x: number, y: number, rules: Rules): string {
  if (part === "bridge") return "Every ship has one bridge.";
  if (partOf(part).kind === "seat") return "";
  const list = [...ship.rooms.values()];
  if (Math.abs(x) > GRID || Math.abs(y) > GRID) return "The ship can't get any bigger on this side.";
  if (list.some((p) => p.x === x && p.y === y)) return "There is a room already.";
  if (counted(ship).length >= rules.rooms) return `A ship has ${rules.rooms} rooms at most. Fold one up first.`;
  if (partOf(part).kind === "engine" && enginesOf(ship).length >= rules.engines) return `${rules.engines} engines at most.`;
  if (!list.some((p) => next(p, { x, y }))) return "A room has to touch another room.";
  if (looseOf(ship) + partOf(part).set.length + 1 > rules.pieces) return `A ship has ${rules.pieces} pieces at most.`;
  return "";
}
/** The pieces that count: everything but what belongs to the bridge. */
export const looseOf = (ship: Ship): number => [...ship.pieces.values()].filter((p) => !isFixed(p.what)).length;
/** Why this room can't move there, or "" when it can. */
export function whyStay(ship: Ship, room: Room, x: number, y: number): string {
  const list = [...ship.rooms.values()], there = { x, y };
  if (Math.abs(x) > GRID || Math.abs(y) > GRID) return "The ship can't get any bigger on this side.";
  if (list.some((r) => r.x === x && r.y === y)) return "There is a room already.";
  const next = [...list.filter((r) => r !== room), there];
  return connected(next, there).length === next.length ? "" : "Then the ship falls in two. Move another room first.";
}
/** Moves a room with everything in it, on it and against it. */
export function moveRoom(ship: Ship, room: Room, x: number, y: number): void {
  const dx = (x - room.x) * C * 1000, dy = (y - room.y) * C * 1000, list = [...ship.rooms.values()];
  // What is outside belongs to the room it is closest to.
  const far = (r: Room, p: Piece) => Math.hypot(Math.max(0, Math.abs(p.x / 1000 - r.x * C) - C / 2), Math.max(0, Math.abs(p.y / 1000 - r.y * C) - C / 2));
  for (const p of ship.pieces.values()) if (list.reduce((a, b) => (far(b, p) < far(a, p) ? b : a)) === room) { p.x += dx; p.y += dy; }
  room.x = x; room.y = y;
}
/** The rooms of a random ship that always flies. */
export function shake(rng: () => number, may: PartId[], rules: Rules): Square[] {
  const any = <T>(a: readonly T[]) => a[Math.floor(rng() * a.length)], of = (k: string) => may.filter((p) => partOf(p).kind === k);
  const list: Square[] = [{ part: any(of("seat")), x: 0, y: 0 }], most = Math.min(rules.rooms, 5 + Math.floor(rng() * 5)), extras = of("extra");
  let engines = 0;
  for (let tries = 0; list.length < most && tries < 400; tries++) {
    const p = any(list), [dx, dy] = any(SIDES), x = p.x + dx, y = p.y + dy;
    if (Math.abs(x) > GRID || Math.abs(y) > GRID || list.some((q) => q.x === x && q.y === y)) continue;
    const engine = !engines || (engines < rules.engines && rng() < 0.2);
    // Rather something that is not there yet.
    const fresh = extras.filter((e) => !list.some((q) => q.part === e));
    if (engine) engines++;
    list.push({ part: engine ? any(of("engine")) : any(fresh.length ? fresh : extras), x, y });
  }
  return list;
}
export function newRoom(s: Square): Room { const r = new Room(); r.part = s.part; r.x = s.x; r.y = s.y; return r; }
/** The furniture of a new room, and what stands on its roof. */
export function furnish(s: Square, turn = 0): Piece[] {
  const def = partOf(s.part), list = def.set.map((_, i) => { const p = new Piece(); p.what = def.set[i][0]; p.auto = i + 1; return settle(p, s, 1, turn); });
  if (def.roof) {
    const p = new Piece(), low = def.roof === "disco" ? 1.3 : 0;
    Object.assign(p, { what: def.roof, out: true, x: s.x * C * 1000, y: s.y * C * 1000, z: Math.round((ROOF + low) * 1000), size: 100 });
    list.push(p);
  }
  return list;
}
/** Puts furniture where it belongs in its room, at a part of its size. */
function settle(p: Piece, s: Square, k: number, round = 0): Piece {
  const [, x0, y0, z = 0, turn = 0, size = 1] = partOf(s.part).set[p.auto - 1], q = spun((turn + round) * Math.PI * 2), c = [1, 0, -1, 0][round * 4], n = [0, 1, 0, -1][round * 4], x = x0 * c - y0 * n, y = x0 * n + y0 * c;
  p.x = Math.round((s.x * C + x * k) * 1000); p.y = Math.round((s.y * C + y * k) * 1000); p.z = Math.round((z === H ? H : z * k) * 1000);
  p.size = Math.floor(size * k * 100);
  [p.qx, p.qy, p.qz, p.qw] = q.map((v) => Math.round(v * UNIT));
  return p;
}
/** Gives a ship its bridge when it has none, for ships from before there were any. `was` is the one that it had a moment ago. Returns false when there is no place. */
export function ensureBridge(ship: Ship, uid: () => string, was?: { x: number; y: number; color: number; look: number; theme: number }): boolean {
  const rooms = [...ship.rooms.values()], has = (x: number, y: number) => rooms.some((r) => r.x === x && r.y === y), now = bridgeOf(ship);
  // There is never more than one, and it always has a window.
  if (now) return !!bowOf(now, has);
  const at = was && !has(was.x, was.y) && rooms.some((r) => next(r, was)) && bowOf(was, has) ? was : squareFor(rooms, [...ship.pieces.values()]);
  if (!at) return false;
  const r = newRoom({ part: "bridge", x: at.x, y: at.y });
  if (was) { r.color = was.color; r.look = was.look; r.theme = was.theme; }
  for (const [k, p] of [...ship.pieces]) if (isFixed(p.what) || inWay(p, at)) ship.pieces.delete(k);
  ship.rooms.set(uid(), r);
  for (const p of furnish({ part: "bridge", x: at.x, y: at.y }, turnOfBow(at, [...rooms, at]))) ship.pieces.set(uid(), p);
  return true;
}
const RADIUS = 0.36;
/** Next to the seat, where everybody comes in. */
export function entry(ship: Ship): [number, number] {
  const s = [...ship.pieces.values()].find((p) => !p.out && isSeat(p.what));
  if (!s) return [0, 0];
  const [dx, dy] = rotate(turnOf(s), [-0.95, 0.75, 0]);
  return [s.x / 1000 + dx, s.y / 1000 + dy];
}
/**
 * Makes sure that everybody can walk to every room. Furniture that still stands where it came gets smaller when it is in the way,
 * what somebody put down by hand stays as it is. Returns false when that is not enough.
 */
export function refit(ship: Ship): boolean {
  const rooms = [...ship.rooms.values()], inside = [...ship.pieces.values()].filter((p) => !p.out), size = new Map(rooms.map((r) => [r, 1]));
  const home = (p: Piece) => rooms.find((r) => r.x === Math.round(p.x / 1000 / C) && r.y === Math.round(p.y / 1000 / C)), own = new Map(inside.filter((p) => p.auto).map((p) => [p, home(p)]));
  const turns = new Map(rooms.map((r) => [r, isBridge(r) ? turnOfBow(r, rooms) : 0]));
  for (const [p, r] of own) if (!r || !partOf(r.part).set[p.auto - 1]) { p.auto = 0; own.delete(p); } else settle(p, r, 1, turns.get(r));
  for (let n = 0; n < 16; n++) {
    const ok = reach(rooms, inside.flatMap(blocksOf), entry(ship), RADIUS);
    if (ok.size === rooms.length) return true;
    let smaller = false;
    for (const c of rooms) if (!ok.has(c)) for (const r of [c, ...rooms.filter((o) => ok.has(o) && next(o, c))]) {
      const k = Math.max(0.5, size.get(r)! * 0.92);
      if (k < size.get(r)!) { size.set(r, k); smaller = true; }
    }
    if (!smaller) return false;
    for (const [p, r] of own) settle(p, r!, size.get(r!)!, turns.get(r!));
  }
  return false;
}

// ---------------------------------------------------------------- the free way: pieces

export const SIZES = [30, 250] as const;
/** How far from the middle a piece can be, in metres, and how high. */
const FAR = 11, HIGH = 8, LOW = -4, WIDE = 30;
const whole = (v: unknown, lo: number, hi: number, scale = 1): number | null => (typeof v === "number" && v >= lo * scale && v <= hi * scale ? Math.round(v) : null);
/** Checks what somebody wants with a piece. `now` is what it is until now, `home` is for a planet instead of a ship. Returns null when anything is wrong. */
export function readPiece(o: Record<string, unknown>, now?: Placing, home = false, own = false): Placing | null {
  const v = { ...now, ...o } as Record<string, unknown>, q = [v.qx, v.qy, v.qz, v.qw].map((a) => whole(a, -1, 1, UNIT)) as Turn, l = Math.hypot(...q) || 1;
  const p = {
    what: isPiece(v.what) && (home || own || fitsShip(v.what)) ? v.what : null, out: typeof v.out === "boolean" ? v.out : null, flip: typeof v.flip === "boolean" ? v.flip : null,
    x: whole(v.x, home ? -WIDE : -FAR, home ? WIDE : FAR, 1000), y: whole(v.y, home ? -WIDE : -FAR, home ? WIDE : FAR, 1000), z: whole(v.z, home ? -WIDE : LOW, home ? WIDE : HIGH, 1000), size: whole(v.size, ...SIZES),
    color: whole(v.color, 0, PAINT.length - 1), look: whole(v.look, 0, MATERIALS.length - 1),
    text: isPiece(v.what) && PIECES[v.what].text ? words(v.text) : "",
    qx: Math.round((q[0] / l) * UNIT), qy: Math.round((q[1] / l) * UNIT), qz: Math.round((q[2] / l) * UNIT), qw: Math.round((q[3] / l) * UNIT),
  };
  return Object.values(p).includes(null) || q.includes(null as never) || l < UNIT * 0.5 ? null : (p as Placing);
}
const ON = 0.16;
/** Does a piece touch the outside of the ship itself? */
export function touchesHull(ship: Ship, p: Piece): boolean {
  return ballsOf(p).some(([[x, y, z], r]) => [...ship.rooms.values()].some((c) => {
    const dx = Math.max(0, Math.abs(x - c.x * C) - C / 2 - 0.1), dy = Math.max(0, Math.abs(y - c.y * C) - C / 2 - 0.1), dz = Math.max(0, z - ROOF, -0.3 - z), dome = partOf(c.part).dome;
    if (Math.hypot(dx, dy, dz) < r + ON) return true;
    return !!dome && Math.hypot(x - c.x * C, y - c.y * C, ((z - H) * 1.2) / dome) < 1.25 + r + ON && z > H;
  }));
}
/** The pieces on the outside that hold on to nothing any more. */
export function adrift(ship: Ship): string[] {
  const all = [...ship.pieces].filter(([, p]) => p.out).map(([id, p]) => ({ id, balls: ballsOf(p), held: touchesHull(ship, p) })), held = all.filter((a) => a.held);
  for (const a of held) for (const b of all) if (!b.held && a.balls.some(([u, r]) => b.balls.some(([v, q]) => Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) < r + q + ON))) { b.held = true; held.push(b); }
  return all.filter((a) => !a.held).map((a) => a.id);
}
/** Is the middle of this piece in a room, and at least this far from its walls? */
export const isInside = (ship: Ship, x: number, y: number, z: number, deep = 0): boolean => [...ship.rooms.values()].some((r) => Math.abs(x - r.x * C) <= C / 2 - deep && Math.abs(y - r.y * C) <= C / 2 - deep && z >= -0.1 && z <= H + (partOf(r.part).dome ? 1 : 0.1));
/** In kilos. */
export const weightOf = (ship: Ship): number => counted(ship).length * 60 + [...ship.pieces.values()].reduce((n, p) => n + massOf(p), 0);
export const enginesOf = (ship: Ship): Piece[] => [...ship.pieces.values()].filter((p) => p.out && ENGINES.includes(p.what));

/** What the way a ship is built does to how it flies: how hard it pushes, and how much it pulls to the left. */
export interface Trim { engines: number; push: number; lean: number }
/** Finds the balance point, and how far the engines are off it. A strange ship flies a little strange, but it always flies. */
export function trimOf(ship: Ship, F: Entry<"flight">): Trim {
  let m = 0, mx = 0, straight = 0, turn = 0;
  for (const r of counted(ship)) { m += 60; mx += 60 * r.x * C; }
  for (const p of ship.pieces.values()) { const k = massOf(p); m += k; mx += (k * p.x) / 1000; }
  const engines = enginesOf(ship);
  for (const p of engines) {
    const [, fy] = rotate(turnOf(p), [0, 1, 0]), k = Math.sqrt(p.size / 100);
    straight += fy * k;
    turn += (p.x / 1000 - mx / m) * fy * k;
  }
  const limit = (v: number, a: number) => Math.max(-a, Math.min(a, v));
  // An engine on the left pushes the ship to the right.
  return { engines: engines.length, push: engines.length ? Math.max(0.35, Math.min(1.2, (straight / engines.length) * Math.sqrt(Math.min(1.4, 700 / m)))) : 0, lean: engines.length ? limit((-turn / engines.length) * F.balance * 0.35, F.balance) : 0 };
}

// ---------------------------------------------------------------- as text

/** A whole ship without the things of its owner, for undo, designs and saving. */
export interface Plan { rooms: [id: number, part: string, x: number, y: number, color: number, look: number, loan?: number, theme?: number][]; pieces: (Placing & { id: number; auto: number; on: boolean })[] }
const PLACING = ["what", "out", "x", "y", "z", "qx", "qy", "qz", "qw", "size", "flip", "color", "look", "text"] as const;
export const plainPiece = (p: Piece): Placing => Object.fromEntries(PLACING.map((f) => [f, p[f]])) as unknown as Placing;
export function planOf(ship: Ship): Plan {
  return { rooms: [...ship.rooms].map(([id, r]) => [Number(id), r.part, r.x, r.y, r.color, r.look, ...(r.theme ? [r.loan, r.theme] : r.loan ? [r.loan] : [])] as Plan["rooms"][number]), pieces: [...ship.pieces].map(([id, p]) => ({ ...plainPiece(p), id: Number(id), auto: p.auto, on: p.on })) };
}
/** Checks a plan from a file. Whatever is wrong with it is left out. */
export function readPlan(o: unknown): Plan | null {
  const plan = o as Plan | null;
  if (typeof plan !== "object" || !plan || !Array.isArray(plan.rooms) || !Array.isArray(plan.pieces)) return null;
  const rooms = plan.rooms.filter((r) => Array.isArray(r) && isPart(r[1]) && [r[0], r[2], r[3]].every(Number.isInteger) && Math.abs(r[2]) < 40 && Math.abs(r[3]) < 40 && !!PAINT[r[4] ?? 0]?.concat("x") && !!MATERIALS[r[5] ?? 0] && Number.isInteger(r[6] ?? 0) && !!THEMES[r[7] ?? 0]).filter((r, i, all) => r[1] !== "bridge" || all.findIndex((q) => q[1] === "bridge") === i).slice(0, 26);
  const pieces = plan.pieces.flatMap((q) => { const p = q && typeof q === "object" && Number.isInteger(q.id) ? readPiece(q as unknown as Record<string, unknown>, undefined, false, true) : null; return p ? [{ ...p, id: q.id, auto: Number.isInteger(q.auto) ? q.auto : 0, on: q.on !== false }] : []; }).slice(0, 200);
  const whole = connected(rooms.map((r) => ({ x: r[2], y: r[3], r }))).map(({ r }) => r);
  return whole.length && pieces.some((p) => !p.out && isSeat(p.what)) ? { rooms: whole, pieces } : null;
}

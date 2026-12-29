import { CELL, cellAt, type Field } from "./level.ts";

// Which rooms and houses a field has. The map only says where walls, doors and roofs are.

/** A part of the field behind doors and walls, with or without a roof. */
export interface Room { cells: number[]; doors: number; roofed: boolean; x: number; y: number }
export interface Rooms {
  list: Room[];
  /** Number of the house, for every square with a roof, and -1 for the rest. */
  houses: Int16Array;
  /** The room at a point in metres, or -1. Half of a wall belongs to the room on that side of it. */
  at(x: number, y: number): number;
  /** The house at a point, or -1. */
  house(x: number, y: number): number;
}

const known = new WeakMap<Field, Rooms>(), ROUND = [[1, 0], [-1, 0], [0, 1], [0, -1]] as const;
/** More of the field than this is a yard, not a room. */
const BIG = 0.12;

export function roomsOf(f: Field): Rooms {
  let found = known.get(f);
  if (found) return found;
  const cells = f.cols * f.rows, list: Room[] = [], owner = new Int16Array(cells).fill(-1), been = new Uint8Array(cells), houses = new Int16Array(cells).fill(-1);
  const wall = (n: number) => /[wWd#H2-9]/.test(cellAt(f, n)), step = (n: number, dx: number, dy: number) => { const c = (n % f.cols) + dx, r = Math.floor(n / f.cols) + dy; return c < 0 || r < 0 || c >= f.cols || r >= f.rows ? -1 : r * f.cols + c; };
  const middle = (n: number) => [((n % f.cols) + 0.5) * CELL - f.hx, (Math.floor(n / f.cols) + 0.5) * CELL - f.hy];
  for (let n = 0; n < cells; n++) {
    if (been[n] || wall(n)) continue;
    const room = [n], doors = new Set<number>(); been[n] = 1;
    for (let i = 0; i < room.length; i++) for (const [dx, dy] of ROUND) {
      const m = step(room[i], dx, dy); if (m < 0) continue;
      if (cellAt(f, m) === "d") doors.add(m); else if (!been[m] && !wall(m)) { been[m] = 1; room.push(m); }
    }
    if (!doors.size || room.length < 2 || room.length > cells * BIG) continue;
    const mid = room.map(middle); for (const m of room) owner[m] = list.length;
    list.push({ cells: room, doors: doors.size, roofed: room.some((m) => cellAt(f, m) === ","), x: mid.reduce((s, p) => s + p[0], 0) / mid.length, y: mid.reduce((s, p) => s + p[1], 0) / mid.length });
  }
  let count = 0;
  const under = (n: number) => !!f.roof[n] && cellAt(f, n) !== "=";
  for (let n = 0; n < cells; n++) {
    if (houses[n] >= 0 || !under(n)) continue;
    const house = [n]; houses[n] = count;
    for (let i = 0; i < house.length; i++) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) { const m = step(house[i], dx, dy); if (m >= 0 && houses[m] < 0 && under(m)) { houses[m] = count; house.push(m); } }
    count++;
  }
  const cell = (x: number, y: number) => { const c = Math.floor((x + f.hx) / CELL), r = Math.floor((y + f.hy) / CELL); return c < 0 || r < 0 || c >= f.cols || r >= f.rows ? -1 : r * f.cols + c; };
  found = {
    list, houses,
    at(x, y) {
      const n = cell(x, y); if (n < 0) return -1;
      if (!wall(n)) return owner[n];
      const [mx, my] = middle(n), dx = x < mx ? -1 : 1, dy = y < my ? -1 : 1;
      for (const [a, b] of [[dx, 0], [0, dy], [dx, dy]]) { const m = step(n, a, b); if (m >= 0 && !wall(m)) return owner[m]; }
      return -1;
    },
    house: (x, y) => { const n = cell(x, y); return n < 0 ? -1 : houses[n]; },
  };
  known.set(f, found);
  return found;
}

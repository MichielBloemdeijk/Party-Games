import { CELL } from "./cave.ts";

/** One cell of an old mine railway: where it comes in and where it goes out, as steps of one cell. */
export interface Rail { i: number; x: number; y: number; from: [number, number]; to: [number, number] }
const WAYS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];
/** Always the same number between 0 and 1 for the same place. */
const some = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5; return v - Math.floor(v); };

/**
 * The railway on the land of a clan, from the hall to a wall. It was there before the rock came down, so it goes straight through:
 * you see it where the ground is open, and more of it when you dig along. It says nothing about the ore, because it doesn't avoid it.
 * All places count from the outer edges, so the railway of every clan is the same one, mirrored.
 */
export function course(own: Uint8Array, lw: number, last: number, start: number, corners: boolean): number[] {
  const dear = (i: number): number => { const k = own[i]; return k === CELL.FLOOR ? 2 : k === CELL.HAZARD ? 0 : k === CELL.KEG ? 9 : 3 + Math.floor(some(i * 1.7) * 3); };
  // From cell to cell, the cheapest first. Turning costs something too, so it does not zigzag.
  const cost = new Int32Array(own.length * 4).fill(1e9), back = new Int32Array(own.length * 4).fill(-1), waiting: number[][] = [[]];
  const reach = (at: number, c: number, prev: number) => { if (c < cost[at]) { cost[at] = c; back[at] = prev; (waiting[c] ??= []).push(at); } };
  reach(start * 4, 0, -1);
  for (let c = 0; c < waiting.length; c++) for (const at of waiting[c] ?? []) {
    if (cost[at] !== c) continue;
    const i = at >> 2, d = at & 3, x = i % lw, y = Math.floor(i / lw);
    if (x === lw - 1 || (corners && y === last)) {
      const steps: number[] = [];
      for (let k = at; k >= 0; k = back[k]) steps.unshift(k >> 2);
      return steps;
    }
    for (let e = 0; e < 4; e++) {
      if ((e + 2) % 4 === d) continue;
      const X = x + WAYS[e][0], Y = y + WAYS[e][1], n = Y * lw + X;
      if (X < 1 || Y < 1 || X >= lw || Y > last) continue;
      const much = dear(n);
      if (much) reach(n * 4 + e, c + much + (e === d ? 0 : 4), at);
    }
  }
  return [];
}
/** The pieces of a railway through these cells. */
export function railsOf(steps: readonly number[], w: number): Rail[] {
  const way = (a: number, b: number): [number, number] => [b % w - a % w, Math.floor(b / w) - Math.floor(a / w)];
  return steps.map((s, n) => { const to = n + 1 < steps.length ? way(s, steps[n + 1]) : way(steps[n - 1] ?? s, s), from = n ? way(steps[n - 1], s) : to; return { i: s, x: s % w + 0.5, y: Math.floor(s / w) + 0.5, from, to }; });
}
/** A place on a railway: `s` is in cells from its start. */
export function along(rails: readonly Rail[], s: number, out: { x: number; y: number; a: number }): void {
  const n = Math.max(0, Math.min(rails.length - 1, Math.floor(s))), t = s - n, r = rails[n], [ax, ay] = r.from, [bx, by] = r.to;
  if (ax === bx && ay === by) { out.x = r.x + ax * (t - 0.5); out.y = r.y + ay * (t - 0.5); out.a = Math.atan2(ay, ax); return; }
  // Around the corner that it turns to.
  const mx = r.x + (bx - ax) / 2, my = r.y + (by - ay) / 2, k = t * Math.PI / 2, c = Math.cos(k) / 2, d = Math.sin(k) / 2;
  out.x = mx - bx * c + ax * d; out.y = my - by * c + ay * d; out.a = Math.atan2(ay * Math.cos(k) + by * Math.sin(k), ax * Math.cos(k) + bx * Math.sin(k));
}

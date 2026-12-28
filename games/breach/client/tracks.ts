import type * as THREE from "three";
import { CELL } from "../cave.ts";
import { block, box, can, hoop, mesh, slab, some, type Three } from "./looks/shapes.ts";

/** One cell of an old mine railway: where it comes in and where it goes out, as steps of one cell. */
export interface Rail { i: number; x: number; y: number; from: [number, number]; to: [number, number] }
const WAYS: [number, number][] = [[1, 0], [0, 1], [-1, 0], [0, -1]];

/**
 * The railway of a clan, from its core to the wall. It was there before the rock came down, so it goes straight through:
 * you see it where the ground is open, and more of it when you dig along. It only knows what the player knows.
 */
export function course(cells: Uint8Array, w: number, h: number, core: { x: number; y: number }): Rail[] {
  const dear = (i: number): number => { const k = cells[i]; return k === CELL.FLOOR ? 2 : k === CELL.DIRT || k === CELL.UNKNOWN ? 3 + Math.floor(some(i * 1.7) * 3) : k === CELL.WALL || k === CELL.BEDROCK || k === CELL.HAZARD || k >= 16 ? 0 : 7; };
  let start = -1, best = 1e9;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const dx = x + 0.5 - core.x, dy = y + 0.5 - core.y, far = Math.hypot(dx, dy), i = y * w + x; if (cells[i] !== CELL.FLOOR || far < 2.2) continue; const off = Math.abs(far - 2.6) + (dx * (w / 2 - core.x) < 0 ? 2 : 0) + Math.abs(dy) * 0.3; if (off < best) { best = off; start = i; } }
  if (start < 0) return [];
  // From cell to cell, the cheapest first. Turning costs something too, so it does not zigzag.
  const cost = new Int32Array(w * h * 4).fill(1e9), back = new Int32Array(w * h * 4).fill(-1), waiting: number[][] = [[]];
  const reach = (at: number, c: number, prev: number) => { if (c < cost[at]) { cost[at] = c; back[at] = prev; (waiting[c] ??= []).push(at); } };
  for (let d = 0; d < 4; d++) reach(start * 4 + d, 0, -1);
  for (let c = 0; c < waiting.length; c++) for (const at of waiting[c] ?? []) {
    if (cost[at] !== c) continue;
    const i = at >> 2, d = at & 3;
    if (WAYS.some(([x, y]) => cells[i + x + y * w] === CELL.WALL)) {
      const steps: number[] = []; for (let k = at; k >= 0; k = back[k]) if (steps[0] !== k >> 2) steps.unshift(k >> 2);
      const way = (a: number, b: number): [number, number] => [b % w - a % w, Math.floor(b / w) - Math.floor(a / w)];
      return steps.map((s, n) => { const to = n + 1 < steps.length ? way(s, steps[n + 1]) : way(steps[n - 1] ?? s, s), from = n ? way(steps[n - 1], s) : to; return { i: s, x: s % w + 0.5, y: Math.floor(s / w) + 0.5, from, to }; });
    }
    for (let e = 0; e < 4; e++) { if ((e + 2) % 4 === d) continue; const n = i + WAYS[e][0] + WAYS[e][1] * w, much = dear(n); if (much) reach(n * 4 + e, c + much + (e === d ? 0 : 4), at); }
  }
  return [];
}
/** Which way a piece lies. A bend is made for coming in from the left and going down, or the other way around. */
export function lies(r: Rail): { bend: boolean; turn: number } {
  if (r.from[0] === r.to[0] && r.from[1] === r.to[1]) return { bend: false, turn: r.to[0] ? 0 : Math.PI / 2 };
  const sides = [[-r.from[0], -r.from[1]], r.to].map(([x, y]) => (x < 0 ? "W" : x > 0 ? "E" : y > 0 ? "S" : "N")).sort().join("");
  return { bend: true, turn: { SW: 0, ES: Math.PI / 2, EN: Math.PI, NW: Math.PI * 1.5 }[sides] ?? 0 };
}
/** A place on a railway: `s` is in cells from its start. */
export function along(rails: readonly Rail[], s: number, out: { x: number; y: number; a: number }): void {
  const n = Math.max(0, Math.min(rails.length - 1, Math.floor(s))), t = s - n, r = rails[n], [ax, ay] = r.from, [bx, by] = r.to;
  if (ax === bx && ay === by) { out.x = r.x + ax * (t - 0.5); out.y = r.y + ay * (t - 0.5); out.a = Math.atan2(ay, ax); return; }
  // Around the corner that it turns to.
  const mx = r.x + (bx - ax) / 2, my = r.y + (by - ay) / 2, k = t * Math.PI / 2, c = Math.cos(k) / 2, d = Math.sin(k) / 2;
  out.x = mx - bx * c + ax * d; out.y = my - by * c + ay * d; out.a = Math.atan2(ay * Math.cos(k) + by * Math.sin(k), ax * Math.cos(k) + bx * Math.sin(k));
}

const old = { roughness: 0.9 }, metal = { metalness: 0.75, roughness: 0.38 };
export function straight(g: THREE.Group, wood: string, iron: string): void {
  for (const [x, a, k] of [[-0.25, 0.05, 0.8], [0.25, -0.04, 0.74]]) mesh(g, slab, wood, [x, 0.03, 0], [0.16, 0.06, k], old, [0, a, 0]);
  for (const s of [-1, 1]) { mesh(g, box, iron, [0, 0.095, s * 0.24], [1.01, 0.06, 0.05], metal); for (const x of [-0.25, 0.25]) mesh(g, box, iron, [x, 0.065, s * 0.24], [0.08, 0.03, 0.13], metal); }
}
export function bend(g: THREE.Group, wood: string, iron: string): void {
  const at = (r: number, a: number): Three => [-0.5 + Math.sin(a) * r, 0.095, 0.5 - Math.cos(a) * r], N = 6;
  for (const a of [0.3, 0.785, 1.27]) { const p = at(0.5, a); mesh(g, slab, wood, [p[0], 0.03, p[2]], [0.15, 0.06, 0.76], old, [0, -a, 0]); }
  for (const r of [0.26, 0.74]) for (let n = 0; n < N; n++) { const a = (n + 0.5) / N * Math.PI / 2; mesh(g, box, iron, at(r, a), [r * Math.PI / 2 / N + 0.025, 0.06, 0.05], metal, [0, -a, 0]); }
}
/** Where the line ends. */
export function buffer(g: THREE.Group, wood: string, iron: string): void {
  for (const s of [-1, 1]) { mesh(g, block, wood, [0.12, 0.27, s * 0.27], [0.15, 0.56, 0.14], old); mesh(g, block, wood, [0.3, 0.16, s * 0.27], [0.1, 0.5, 0.1], old, [0, 0, 0.8]); mesh(g, can, iron, [-0.03, 0.42, s * 0.24], [0.085, 0.09, 0.085], metal, [0, 0, Math.PI / 2]); }
  mesh(g, slab, wood, [0.07, 0.42, 0], [0.12, 0.2, 0.82], old); for (const z of [-0.12, 0.12]) mesh(g, slab, "#e8b13a", [0.0, 0.42, z], [0.03, 0.19, 0.1], { roughness: 0.6 }, [0.6, 0, 0]);
}
/** A mine cart full of ore. */
export function cart(g: THREE.Group, wood: string, iron: string, ore: string): void {
  for (const x of [-0.24, 0.24]) for (const s of [-1, 1]) { mesh(g, can, iron, [x, 0.21, s * 0.25], [0.115, 0.05, 0.115], metal, [Math.PI / 2, 0, 0]); mesh(g, can, "#3a3f4b", [x, 0.21, s * 0.285], [0.04, 0.03, 0.04], metal, [Math.PI / 2, 0, 0]); }
  mesh(g, block, "#3a3f4b", [0, 0.26, 0], [0.8, 0.07, 0.42], metal);
  for (const s of [-1, 1]) { mesh(g, slab, wood, [0, 0.49, s * 0.27], [0.84, 0.4, 0.07], old, [s * 0.16, 0, 0]); mesh(g, slab, wood, [s * 0.4, 0.49, 0], [0.07, 0.4, 0.56], old, [0, 0, -s * 0.16]); mesh(g, box, iron, [0, 0.68, s * 0.305], [0.92, 0.05, 0.06], metal); mesh(g, box, iron, [s * 0.44, 0.68, 0], [0.06, 0.05, 0.64], metal); for (const x of [-0.26, 0.26]) mesh(g, box, iron, [x, 0.48, s * 0.312], [0.06, 0.42, 0.03], metal, [s * 0.16, 0, 0]); }
  for (let n = 0; n < 9; n++) mesh(g, block, n % 3 ? "#5d5a62" : ore, [-0.26 + (n % 3) * 0.26, 0.66 + some(n) * 0.09, -0.15 + Math.floor(n / 3) * 0.15], [0.23, 0.2, 0.2], n % 3 ? old : { metalness: 0.5, roughness: 0.35 }, [n, n * 2, n * 3]);
  mesh(g, hoop, iron, [0.5, 0.33, 0], [0.06, 0.06, 0.06], metal, [Math.PI / 2, 0, 0]);
}

import type * as THREE from "three";
import type { Rail } from "../rails.ts";
import { block, box, can, hoop, mesh, slab, some, type Three } from "./looks/shapes.ts";

/** Which way a piece lies. A bend is made for coming in from the left and going down, or the other way around. */
export function lies(r: Rail): { bend: boolean; turn: number } {
  if (r.from[0] === r.to[0] && r.from[1] === r.to[1]) return { bend: false, turn: r.to[0] ? 0 : Math.PI / 2 };
  const sides = [[-r.from[0], -r.from[1]], r.to].map(([x, y]) => (x < 0 ? "W" : x > 0 ? "E" : y > 0 ? "S" : "N")).sort().join("");
  return { bend: true, turn: { SW: 0, ES: Math.PI / 2, EN: Math.PI, NW: Math.PI * 1.5 }[sides] ?? 0 };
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
/** A mine cart, still empty. */
export function cart(g: THREE.Group, wood: string, iron: string): void {
  for (const x of [-0.24, 0.24]) for (const s of [-1, 1]) { mesh(g, can, iron, [x, 0.21, s * 0.25], [0.115, 0.05, 0.115], metal, [Math.PI / 2, 0, 0]); mesh(g, can, "#3a3f4b", [x, 0.21, s * 0.285], [0.04, 0.03, 0.04], metal, [Math.PI / 2, 0, 0]); }
  mesh(g, block, "#3a3f4b", [0, 0.26, 0], [0.8, 0.07, 0.42], metal);
  for (const s of [-1, 1]) { mesh(g, slab, wood, [0, 0.49, s * 0.27], [0.84, 0.4, 0.07], old, [s * 0.16, 0, 0]); mesh(g, slab, wood, [s * 0.4, 0.49, 0], [0.07, 0.4, 0.56], old, [0, 0, -s * 0.16]); mesh(g, box, iron, [0, 0.68, s * 0.305], [0.92, 0.05, 0.06], metal); mesh(g, box, iron, [s * 0.44, 0.68, 0], [0.06, 0.05, 0.64], metal); for (const x of [-0.26, 0.26]) mesh(g, box, iron, [x, 0.48, s * 0.312], [0.06, 0.42, 0.03], metal, [s * 0.16, 0, 0]); }
  mesh(g, hoop, iron, [0.5, 0.33, 0], [0.06, 0.06, 0.06], metal, [Math.PI / 2, 0, 0]);
}
/** What lies in it. It rises when there is more. */
export function heap(g: THREE.Group, ore: string): void {
  for (let n = 0; n < 9; n++) mesh(g, block, n % 3 ? "#5d5a62" : ore, [-0.26 + (n % 3) * 0.26, 0.66 + some(n) * 0.09, -0.15 + Math.floor(n / 3) * 0.15], [0.23, 0.2, 0.2], n % 3 ? old : { metalness: 0.5, roughness: 0.35 }, [n, n * 2, n * 3]);
}

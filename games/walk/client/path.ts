import * as THREE from "three";
import { DITCH, SPLIT, height, parts, rails, spot, within, type Kind } from "./road.ts";
import type { Entry } from "../spec.ts";
import type { World } from "./road.ts";

const STEP = 2, BEFORE = 120;
const smooth = (t: number) => { const k = Math.max(0, Math.min(1, t)); return k * k * (3 - 2 * k); };
/** Smooth noise between -1 and 1. */
export const noise = (x: number, y: number): number => Math.sin(x * 0.051 + Math.sin(y * 0.043) * 1.7) * 0.5 + Math.sin(y * 0.067 + x * 0.023 + 2.1) * 0.3 + Math.sin(x * 0.131 - y * 0.117) * 0.2;
/** Always the same number between 0 and 1 for the same place. */
export const luck = (n: number, k = 0): number => { const s = Math.sin(n * 127.1 + k * 311.7) * 43758.5453; return s - Math.floor(s); };

/** The rules know a straight road. This bends it through the landscape: only what you see, never what happens. */
export class Path {
  private table: { x: number; z: number; a: number }[] = [];
  route: string;
  readonly seed: number;
  private W: World;
  readonly plants: Entry<"levels">["plants"];

  constructor(seed: number, route: string, W: World, plants: Entry<"levels">["plants"]) { this.seed = seed; this.route = route; this.W = W; this.plants = plants; }

  private node(i: number) {
    while (this.table.length <= i) {
      const n = this.table.length, x = n * STEP - BEFORE, l = this.table[n - 1], a = Math.sin(x * 0.0067 + this.seed) * 0.42 + Math.sin(x * 0.0151 + this.seed * 1.7) * 0.2;
      this.table.push(l ? { x: l.x + Math.cos(l.a) * STEP, z: l.z + Math.sin(l.a) * STEP, a } : { x: 0, z: 0, a });
    }
    return this.table[i];
  }
  /** The direction of the road, as an angle from the x-axis to the z-axis. */
  turn(x: number): number { const t = Math.max(0, (x + BEFORE) / STEP), i = Math.floor(t), a = this.node(i).a; return a + (this.node(i + 1).a - a) * (t - i); }
  /** How far the two halves of the road are apart, on each side. */
  split(x: number): number { const s = spot(this.route, this.W, x), L = this.W.part; return s.kind === "fork" ? WIDE * smooth((s.u / L - SPLIT[0] - 0.005) * 9) * smooth((SPLIT[1] - 0.005 - s.u / L) * 9) : 0; }
  /** From a place on the road to a place in the world. */
  at(x: number, y: number, z = 0, out = new THREE.Vector3()): THREE.Vector3 {
    const wide = this.split(x); if (wide > 0) y += wide * Math.max(-1, Math.min(1, y / EDGE));
    const t = (x + BEFORE) / STEP, i = Math.max(0, Math.floor(t)), n = this.node(i), a = this.turn(x), d = (t - i) * STEP;
    return out.set(n.x + Math.cos(n.a) * d - Math.sin(a) * y, this.h(x) + z, n.z + Math.sin(n.a) * d + Math.cos(a) * y);
  }
  h(x: number): number { return height(this.route, this.W, Math.max(0, x)); }
  kind(x: number): Kind { return spot(this.route, this.W, x).kind; }

  /** 0 on normal ground, 1 where the river is. */
  river(x: number): number { const s = spot(this.route, this.W, x), L = this.W.part; return s.kind === "bridge" ? smooth((s.u - 0.28 * L + 1) / 5) * smooth((0.72 * L + 1 - s.u) / 5) : 0; }
  /** 0 outside, 1 inside of a tunnel. */
  dark(x: number, soft = 3): number { const s = spot(this.route, this.W, x), L = this.W.part; return s.kind === "tunnel" ? smooth((s.u - 0.2 * L + soft) / (soft * 2)) * smooth((0.86 * L + soft - s.u) / (soft * 2)) : 0; }
  inTunnel(x: number): boolean { return within(spot(this.route, this.W, x), "tunnel", this.W); }

  /** 1 where the canal runs along the right side of the road, 0 where it does not. It ends in a round pond. */
  canal(x: number): number {
    if (this.plants === "coast") return 0;
    const L = this.W.part, s = spot(this.route, this.W, Math.max(0, x)), all = parts(this.route), here = this.has(s.part, all);
    if (!here) return 0;
    return smooth(this.has(s.part + 1, all) ? 1 : (L - 5 - s.u) / 9) * (s.part === 0 || this.has(s.part - 1, all) ? 1 : smooth((s.u - 5) / 9));
  }
  private has(part: number, all: readonly Kind[]): boolean { const k = all[part]; return !!k && CANAL.includes(k) && (this.plants === "field" || luck(this.seed + part * 3, 4) < 0.4); }

  /** Where the water of the sea begins, to the right of the middle of the road. */
  shore(x: number): number { return this.W.half + this.W.verge + 11 + noise(x * 1.7, 40) * 3.4 + noise(x * 6, 9) * 0.7; }
  /** How high the land is, next to the road too. Relative to the road itself. */
  land(x: number, y: number): number {
    const a = Math.abs(y), out = a - this.W.half - this.W.verge, side = y > 0 ? 1 : -1, open = 1 - this.river(x), wild = this.plants === "forest" ? 2.6 : 1;
    let h = out > 0 ? smooth((out - 4) / 40) * (noise(x, y) * 1.5 + 0.35) * wild + smooth((out - 50) / 50) * (noise(x * 0.6, y * 0.6) * 5 + 3) + noise(x * 5, y * 5) * 0.14 * smooth(out / 4) : -0.02;
    const wide = this.split(x); if (wide > 0 && a < EDGE) h -= Math.min(1.5, wide * 0.7) * (1 - (a / EDGE) ** 2);
    // A ditch on the left, and a canal on the right.
    if (side < 0 && this.plants !== "coast") h -= 0.55 * Math.exp(-(((a - 9.4) / 0.7) ** 2)) * (1 - this.dark(x, 2.5));
    const wet = side > 0 ? this.canal(x) : 0;
    if (wet > 0) { const mid = Math.abs(a - (NEAR + FAR) / 2) / ((FAR - NEAR) / 2), k = wet * smooth((1.28 - mid * (1.9 - 0.9 * wet)) / 0.34); h = h * (1 - smooth((26 - Math.abs(a - 17)) / 14) * wet) - k * 1.7; }
    // Down through the dunes to a beach, and into the sea.
    if (this.plants === "coast" && side > 0 && out > -0.5) { const t = a - this.shore(x), beach = SEA + (t < 0 ? Math.min(1.1, -t * 0.17) : -t * 0.22), k = smooth((out + 0.4) / Math.max(2.5, this.shore(x) - 6.5 - this.W.half - this.W.verge)); h = (beach - this.h(x)) * k + noise(x * 4, y * 3) * 0.32 * k * (1 - k) * 4 + noise(x * 5, y * 5) * 0.06; }
    // Rails need flat land, all the way to the horizon.
    const s = spot(this.route, this.W, x); if (s.kind === "crossing") h *= smooth((Math.abs(x - rails(s.part, this.W)) - 2.6) / 12);
    if (a > this.W.half + 0.5) h += this.dark(x, 2.5) * smooth((a - this.W.half - 0.5) / 2.4) * (9 + noise(x * 2, y) * 2);
    return h * (0.4 + 0.6 * open) - (1 - open) * 9;
  }
}
/** How far apart the two roads of a fork get, and where in the rules their inner edges are. */
const WIDE = 4.4; export const EDGE = DITCH - 0.2;
/** Where the canal is, to the right of the middle of the road, and how high the water stands. */
export const SEA = -3.3, NEAR = 11.4, FAR = 20.6, WATER = -0.62;
const CANAL: readonly Kind[] = ["road", "cows", "mud", "storm", "rain", "fork", "piano", "bike", "kebab"];
/** The trees on the other side of the canal: how big number `i` is, or 0 for none. The same ones come back after 256 metres, because the water draws them too. */
export const bankTree = (i: number): number => { const k = ((i % 32) + 32) % 32; return luck(k, 41) < 0.24 ? 0 : 0.8 + luck(k, 42) * 0.55; };

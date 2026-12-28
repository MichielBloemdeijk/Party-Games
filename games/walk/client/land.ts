import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../core/client/device.ts";
import { flowers, grass, thin, type PlantSpot } from "../../../core/client/nature.ts";
import { LANE, LANES, SPLIT, YARD, ZONE, dry, holesIn, parts, rails, type Kind } from "./road.ts";
import type { Entry } from "../spec.ts";
import type { World } from "./road.ts";
import { dress, type Piece } from "./dressing.ts";
import { flora, type Flora, type Plant } from "./flora.ts";
import { BANK, bank, colours, foam, mist, pooled, road, soil, water } from "./ground.ts";
import { EDGE, FAR, NEAR, SEA, Path, WATER, bankTree, luck, noise } from "./path.ts";
import { release } from "./release.ts";
import { G, drawn, mat, put, still } from "./shapes.ts";

export const CHUNK = 30;
const ROW = 2;
/** Where the land gets its corners, from the middle of the road outwards. */
const LEFT = [0, 0.18, 0.37, 0.55, 2.6, 5, 7.6, 8.6, 9.4, 10.2, 11.5, 15, 21, 29, 40, 54, 72, 96, 130], RIGHT = [0.18, 0.37, 0.55, 2.6, 5, 7.6, 9.6, 11, 12, 13, 16, 19, 20, 21.2, 22.6, 26, 32, 42, 56, 74, 98, 130];
const YS = [...LEFT.slice().reverse().map((y) => -y), ...RIGHT];

interface Chunk { g: THREE.Group; key: string; age: number; near: THREE.Group | null; share: number; fine: boolean; /** Are the bushes there, or are they lost in the haze? */ tiny: boolean }
type Strip = (x: number) => [number, number];
/** The landscape around the road: made in pieces, a few in front of you and none behind the bus. Close to you it gets grass. */
export class Land {
  readonly root = new THREE.Group();
  path!: Path;
  private chunks = new Map<number, Chunk>();
  private made = "";
  private plants: Flora | null = null;
  private L!: Entry<"levels">; private W!: World; private stretch = 0; private light = false; private route = "";
  /** What turns: the sails of the windmills. */
  readonly spin = new Set<THREE.Object3D>();
  private sea = new THREE.Mesh(sheet(), water);
  constructor(scene: THREE.Object3D) { this.sea.frustumCulled = false; scene.add(this.root, this.sea); }

  /** Another road: everything has to be made again. */
  private start(seed: number, L: Entry<"levels">, W: World, route: string, light: boolean): void {
    for (const i of [...this.chunks.keys()]) this.drop(i);
    this.L = L; this.W = W; this.light = light;
    this.path = new Path(seed, route, W, L.plants);
    this.plants?.free(); this.plants = flora(L, light); colours(L, W.half);
    const t = bank.value.image.data as Uint8Array;
    for (let i = 0; i < BANK * 2; i++) { let h = 0; for (let k = -2; k <= 2; k++) { const n = Math.floor(i / 16) + k, s = bankTree(n), d = Math.abs(i / 2 - n * 8 - 4 - (luck(((n % 32) + 32) % 32, 43) - 0.5) * 3); if (s) h = Math.max(h, d < 0.35 * s ? 4.4 * s : d < 1.15 * s ? s * (4.3 - (d / s) ** 2 * 1.5) : 0); } t[i * 4] = Math.min(255, (h / 14) * 255); t[i * 4 + 3] = 255; }
    bank.value.needsUpdate = true;
  }
  private drop(i: number): void {
    const c = this.chunks.get(i)!;
    for (const g of [c.g, c.near]) if (g) { release(g); g.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); if (o.userData.own) (o as THREE.Mesh).geometry.dispose(); this.spin.delete(o); }); g.removeFromParent(); }
    this.chunks.delete(i);
  }

  /** `at` is where the camera looks. At most one piece per frame, except at the start. */
  update(seed: number, route: string, L: Entry<"levels">, W: World, stretch: number, at: number, light: boolean, offered: (part: number) => [string, string], dt: number): void {
    const key = [seed, L.name, L.plants, L.grassColor, L.roadColor, L.treeColor, W.part, W.half, W.verge, stretch, light].join(), fresh = key !== this.made;
    if (fresh) { this.made = key; this.stretch = stretch; this.start(seed, L, W, route, light); }
    this.path.route = this.route = route;
    this.sea.visible = L.plants === "coast" && this.path.dark(at) < 0.9;
    if (this.sea.visible) { this.path.at(at, 0, 0, this.sea.position); this.sea.position.y = SEA; }
    const kinds = parts(route), first = Math.floor((at - 40) / CHUNK), count = light ? 6 : 7;
    for (const i of [...this.chunks.keys()]) if (i < first || i >= first + count + 1) this.drop(i);
    let made = 0;
    for (let i = first; i < first + count && (fresh || made < 1); i++) {
      const part = Math.max(0, Math.min(kinds.length - 1, Math.floor((i * CHUNK + CHUNK / 2) / W.part))), look = `${kinds[part - 1]} ${kinds[part]} ${kinds[part + 1]}`, old = this.chunks.get(i);
      if (old?.key === look) continue;
      if (old) this.drop(i);
      this.chunks.set(i, { g: this.build(i, light, offered), key: look, age: old ? 0 : 9, near: null, share: 1, fine: false, tiny: true });
      made++;
    }
    for (const [i, c] of this.chunks) {
      const far = i * CHUNK - at;
      if (!c.near && far < (light ? 40 : 72) && far > -CHUNK - 14 && (fresh || !made)) { c.near = this.close(i, light); made++; c.share = 1; }
      // Trees with all their leaves, and their shadows, only where you can see them.
      const fine = far < 38; if (fine !== c.fine) { c.fine = fine; for (const o of c.g.children) { const f = o.userData.plant as { p: Plant; shadow: boolean; small: boolean } | undefined; if (f) { (o as THREE.InstancedMesh).geometry = fine ? f.p.geo : f.p.low; o.castShadow = fine && f.shadow; } } }
      // Less of it further away.
      const tiny = far < 105; if (tiny !== c.tiny) { c.tiny = tiny; for (const o of c.g.children) if (o.userData.plant?.small) o.visible = tiny; }
      const share = far > 45 ? 0.45 : 1; if (c.near && share !== c.share) { c.share = share; thin(c.near, share); }
      // A part that was only just chosen grows out of the ground.
      if (c.age < 1) { c.age = Math.min(1, c.age + dt * 1.1); c.g.position.y = -4 * (1 - c.age) ** 2; if (c.near) c.near.position.y = c.g.position.y; }
    }
    for (const o of this.spin) o.rotation.x += dt * (o.userData.speed ?? 0.5);
  }

  private kindOf(i: number): { kind: Kind; at: number; part: number } { const all = parts(this.route), x0 = i * CHUNK, part = Math.max(0, Math.min(all.length - 1, Math.floor((x0 + CHUNK / 2) / this.W.part))); return { part, at: part * this.W.part, kind: x0 < 0 ? "road" : this.path.kind(x0 + CHUNK / 2) }; }
  /** May something grow here? Not on tarmac, rails, water, and not in front of doors. */
  private free(x: number, y: number, kind: Kind, at: number, tall: boolean): boolean {
    // The camera hangs above the right side of the road. Nothing may stand in its way there.
    if (tall && y > 0 && y < 24) return false;
    const P = this.path, u = x - at, L = this.W.part;
    if (P.river(x) > 0.05 || (P.dark(x) > 0.02 && Math.abs(y) < 9)) return false;
    if (y > NEAR - 0.4 && y < FAR + 0.8 && P.canal(x) > 0.02) return false;
    if (kind === "station" && y > 0 && y < (tall ? 24 : 21) && Math.abs(u - 0.5 * L) < 0.25 * L) return false;
    if (kind === "crossing" && Math.abs(x - rails(at / L, this.W)) < (tall ? 7 : 2.4)) return false;
    if (tall && (kind === "stop" || kind === "dog" || kind === "last") && Math.abs(y) < 16) return false;
    if (kind === "last" && x > at + 3 && x < at + this.stretch + 12 && Math.abs(y) < this.W.half + this.W.verge + 2.6) return false;
    if (kind === "gap" && y > 0 && y < LANES + (tall ? 3 : 0.4) && u > 0.2 * L && u < 0.86 * L) return false;
    return true;
  }

  private build(i: number, light: boolean, offered: (part: number) => [string, string]): THREE.Group {
    const g = new THREE.Group(), P = this.path, W = this.W, L = this.L, x0 = i * CHUNK, x1 = x0 + CHUNK, { kind, at, part } = this.kindOf(i), L_ = W.part;
    this.root.add(g);
    // ---- the land
    const xs = Array.from({ length: CHUNK / ROW + 1 }, (_, r) => x0 + r * ROW);
    this.grid(g, xs, YS, (x, y) => P.land(x, y), soil);
    const has = (from: number, to: number): [number, number] | null => (to > x0 && from < x1 ? [Math.max(from, x0), Math.min(to, x1)] : null);
    const line = (from: number, to: number, y: Strip, m: THREE.Material, up = 0.02, step = 1.5) => { const n = Math.max(1, Math.ceil((to - from) / step)); return this.grid(g, Array.from({ length: n + 1 }, (_, r) => from + ((to - from) * r) / n), [0, 0.5, 1], () => up, m, y); };
    // ---- the road on top of it, with its edges
    const wide: Strip = (x) => { const w = P.dark(x, 4) > 0.01 ? W.half + 0.35 : P.river(x) > 0.01 ? W.half + 0.7 : 7.5; return [-w, w]; };
    const tarmac = (from: number, to: number) => { if (to > from) line(from, to, wide, road, 0.03); };
    if (kind === "bridge") {
      const [a, b] = [at + ZONE.bridge[0] * L_, at + ZONE.bridge[1] * L_];
      tarmac(x0, Math.min(x1, a)); tarmac(Math.max(x0, b), x1);
      const r = has(a - 8, b + 8);
      if (r) this.wet(g, Array.from({ length: 7 }, (_, k) => r[0] + ((r[1] - r[0]) * k) / 6), -96, 96, -6.2, 900);
    } else if (kind === "fork") {
      // Two roads: with a ditch in between where they are apart.
      const a = at + SPLIT[0] * L_ - 0.5, b = at + SPLIT[1] * L_ + 0.5, r = has(a, b); tarmac(x0, Math.min(x1, a)); tarmac(Math.max(x0, b), x1);
      if (r) { for (const s of [-1, 1]) { line(r[0], r[1], () => (s < 0 ? [-7.5, -EDGE] : [EDGE, 7.5]), road, 0.03); line(r[0], r[1], (x) => { const w = 0.16 + luck(Math.round(x * 2), 90) * 0.12; return s < 0 ? [-EDGE - w, -EDGE + 0.02] : [EDGE - 0.02, EDGE + w]; }, DRY, 0.05); } const n = Math.ceil((r[1] - r[0]) / 1.5); this.wet(g, Array.from({ length: n + 1 }, (_, k) => r[0] + ((r[1] - r[0]) * k) / n), -0.4, 0.4, -0.75, 5); }
    } else tarmac(x0, x1);
    if (P.plants !== "coast" && [x0, x0 + 15, x1].some((x) => P.canal(x) > 0.01)) this.wet(g, xs, NEAR - 1, FAR + 1, WATER);
    // Waves that roll up the sand, and pull back again.
    if (P.plants === "coast" && !P.inTunnel(x0) && !software) { const m = this.grid(g, Array.from({ length: 21 }, (_, r) => x0 + r * 1.5), [-3.4, -1.7, 0, 3.5, 7], () => 0, foam, (x) => { const s = P.shore(x); return [s, s + 1]; }), q = m.geometry.attributes.position; for (let k = 0; k < q.count; k++) q.setY(k, SEA + 0.05 + Math.max(0, -[-3.4, -1.7, 0, 3.5, 7][k % 5] * 0.17)); m.receiveShadow = false; m.renderOrder = 1; }
    if (kind === "mud") {
      const r = has(at + ZONE.mud[0] * L_, at + ZONE.mud[1] * L_);
      if (r) { const mid = (x: number) => dry(P.seed, W, x - at); line(r[0], r[1], (x) => [-W.half - 0.4, mid(x) - 1.05], MUD, 0.055); line(r[0], r[1], (x) => [mid(x) + 1.05, W.half + 0.4], MUD, 0.055); line(r[0], r[1], (x) => [mid(x) - 1.15, mid(x) + 1.15], DRY, 0.07); }
    }
    if (kind === "gap") { const r = has(at + ZONE.gap[0] * L_, at + ZONE.gap[1] * L_); if (r) line(r[0], r[1], () => [LANE - 0.1, LANES + 0.4], PLANKS, 0.06); }
    if (kind === "station") { const r = has(at + 0.27 * L_, at + 0.73 * L_); if (r) line(r[0], r[1], (x) => { const u = (x - at) / L_, k = Math.min(1, Math.max(0, Math.min(u - 0.27, 0.73 - u) * 12)); return [W.half - 0.2, W.half + 0.2 + (YARD + 8 - W.half) * k]; }, YARDS, 0.045); }
    if (kind === "last") { const r = has(at + 4, at + this.stretch + 14); if (r) for (const s of [-1, 1]) { const w = W.half + 0.42, out = W.half + W.verge + 3; line(r[0], r[1], () => (s < 0 ? [-out, -w] : [w, out]), PAVES, 0.11, 3); line(r[0], r[1], () => (s < 0 ? [-w, -w + 0.2] : [w - 0.2, w]), KERB, 0.13, 3); } }
    if (P.inTunnel(x0 + 1) || P.inTunnel(x1 - 1) || P.inTunnel(x0 + CHUNK / 2)) this.tunnel(g, at, has);
    // ---- mist
    if (!software && !P.inTunnel(x0) && !P.inTunnel(x1)) {
      const veil = new THREE.Group(); for (const [h, side] of [[0.75, -1], [0.75, 1], [1.7, -1], [1.7, 1]]) this.grid(veil, xs.filter((_, k) => k % 3 === 0), side < 0 ? [-110, -40, -18, -7.4] : [7.4, 18, 40, 110], (x, y) => h + Math.max(0, P.land(x, y) * 0.9), mist);
      const m = new THREE.Mesh(mergeGeometries(veil.children.map((o) => (o as THREE.Mesh).geometry)), mist); for (const o of veil.children) (o as THREE.Mesh).geometry.dispose(); m.renderOrder = 3; m.userData.own = true; g.add(m);
    }
    // ---- trees and bushes
    const F = this.plants!, o = new THREE.Object3D(), c = new THREE.Color(), v = new THREE.Vector3(), mid = new THREE.Vector3(), edge = W.half + W.verge;
    const plant = (p: Plant, all: [x: number, y: number, s: number][], shadow = true, away = false, small = false) => {
      const spots = all.filter(([x, y]) => this.free(x, y, kind, at, true) && !(L.plants === "coast" && y > P.shore(x) - 5.5));
      if (!spots.length) return;
      const m = new THREE.InstancedMesh(p.low, p.mat, spots.length); if (!away) m.userData.plant = { p, shadow, small };
      spots.forEach(([x, y, s], k) => { P.at(x, y, P.land(x, y) - 0.05, v); o.position.copy(v); o.rotation.y = luck(i * 97 + k, 20) * 6.28; o.scale.set(s, s * (0.92 + luck(k + i, 21) * 0.2), s); o.updateMatrix(); m.setMatrixAt(k, o.matrix); const t = 0.86 + luck(i * 31 + k, 22) * 0.24; m.setColorAt(k, c.setRGB(t, t * (0.95 + luck(k, 23) * 0.1), t * 0.95)); });
      m.castShadow = false; m.receiveShadow = !light; m.computeBoundingSphere(); g.add(m);
    };
    const side = (k: number, s = 0) => (luck(i * 53 + k, 24 + s) < 0.5 ? -1 : 1), n = (k: number) => Math.round(k * (light ? 0.55 : 1)), some = <T,>(all: T[], k: number) => all[Math.abs(i * 3 + k) % all.length];
    if (L.plants === "forest") {
      for (let k = 0; k < 2; k++) plant(some(F.big, k), Array.from({ length: n(17) }, (_, q) => [x0 + luck(i * 11 + q, 1 + k * 5) * CHUNK, side(q + k * 30) * (9.5 + luck(i * 7 + q, 2 + k * 5) ** 1.2 * 44), 1.5 + luck(q + i, 3) * 1.1]));
      plant(some(F.other, 0), Array.from({ length: n(5) }, (_, q) => [x0 + luck(i * 17 + q, 4) * CHUNK, side(q, 1) * (10 + luck(i * 3 + q, 5) * 26), 1.6 + luck(q + i, 6) * 0.9]));
    } else {
      // In rows along the road and the ditches, like people plant them, with room to look between.
      const row = luck(Math.floor(i / 3), 30), y = -13 - luck(Math.floor(i / 3), 31) * 3;
      plant(some(F.big, i), [...(row < 0.62 ? Array.from({ length: 4 }, (_, q): [number, number, number] => [x0 + 3.7 + q * 7.5 + luck(i * 5 + q, 32), y, 1.7 + luck(i + q, 33) * 0.35]) : []), ...(P.canal(x0 + 15) ? [] : Array.from({ length: 2 }, (_, q): [number, number, number] => [x0 + 6 + q * 15 + luck(i * 5 + q, 35) * 4, 15 + luck(i + q, 34) * 12, 1.6 + luck(q + i, 36) * 0.5]))]);
      plant(some(F.big, i + 1), Array.from({ length: n(12) }, (_, q): [number, number, number] => { const s = side(q, 3), far = Math.floor(luck(i * 7 + q, 37) * 3); return [x0 + luck(i * 11 + q, 38) * CHUNK, s * ((s < 0 ? 27 : 27) + far * 26 + luck(q, 39) * 2), 1.8 + luck(q + i, 40) * 0.9]; }), false, true);
      if (P.plants === "field") {
        const all: [number, number, number][] = [];
        for (let k = Math.floor(x0 / 8); k * 8 < x1; k++) { const s = bankTree(k), x = k * 8 + 4 + (luck(((k % 32) + 32) % 32, 43) - 0.5) * 3; if (s && x >= x0 && x < x1) all.push([x, FAR + 1.5, s]); }
        plant(F.other[0], all.filter(([x]) => P.canal(x) > 0.3)); plant(F.other[1], Array.from({ length: 2 }, (_, q) => [x0 + 5 + q * 13 + luck(i + q, 44) * 5, -8 - luck(i * 3 + q, 45) * 0.5, 0.7 + luck(q + i, 46) * 0.25]));
      } else plant(some(F.other, 0), Array.from({ length: n(6) }, (_, q) => [x0 + luck(i * 17 + q, 4) * CHUNK, -(10 + luck(i * 3 + q, 5) * 40), 1.4 + luck(q + i, 6) * 0.8]));
    }
    plant(F.bush[0], Array.from({ length: n(14) }, (_, q) => [x0 + luck(i * 19 + q, 7) * CHUNK, side(q, 2) * (edge + 1.6 + luck(i * 5 + q, 8) ** 1.5 * 24), 0.8 + luck(q + i, 9) * 0.9]), !light, false, true);
    plant(F.bloom[0], Array.from({ length: n(L.plants === "field" ? 22 : 9) }, (_, q) => { const s = side(q, 4); return [x0 + luck(i * 23 + q, 10) * CHUNK, s * (edge + 0.9 + luck(i * 9 + q, 11) ** 1.7 * 17), 0.55 + luck(q + i, 12) * 0.75]; }), !light, false, true);
    const D: Piece = { g, P, W, L, x0, x1, kind, at, part, light, stretch: this.stretch, last: parts(P.route).length - 1, offered, spin: this.spin };
    dress(D);
    P.at(x0 + 15, 0, 0, mid);
    return g;
  }

  /** Grass, reeds and flowers: only close to you. */
  private close(i: number, light: boolean): THREE.Group {
    const g = new THREE.Group(), P = this.path, W = this.W, L = this.L, x0 = i * CHUNK, { kind, at } = this.kindOf(i), v = new THREE.Vector3(), ball = new THREE.Sphere(P.at(x0 + 15, 0, 0).clone(), 34);
    const spots = (n: number, k0: number, where: (q: number) => [y: number, s: number] | null): PlantSpot[] => {
      const all: PlantSpot[] = [];
      for (let q = 0; q < n; q++) { const w = where(q), x = x0 + luck(i * 23 + q, k0) * CHUNK; if (!w || !this.free(x, w[0], kind, at, false) || (L.plants === "coast" && w[0] > P.shore(x) - 5)) continue; P.at(x, w[0], P.land(x, w[0]) - 0.03, v); all.push({ x: v.x, y: v.y, z: v.z, s: w[1] }); }
      return all;
    };
    const add = (m: THREE.Mesh) => { if (!software) { m.geometry.boundingSphere = ball; m.frustumCulled = true; } m.receiveShadow = !light; g.add(m); };
    const sideOf = (q: number, k: number) => (luck(i * 29 + q, k) < 0.5 ? -1 : 1), base = new THREE.Color(L.grassColor).lerp(new THREE.Color(L.treeColor), 0.45), tint = (h: number, s: number, l: number) => `#${base.clone().offsetHSL(h, s, l).getHexString()}`, dryish = L.plants === "coast" ? "#e6cf92" : L.plants === "forest" ? "#a9b860" : "#d9bd72";
    const low = spots(light ? 420 : 1500, 50, (q) => { const d = luck(i * 31 + q, 51) ** 1.5; return [sideOf(q, 52) * (W.half + 0.35 + d * 15), 0.65 + d * 0.9 + luck(q, 53) * 0.35]; });
    if (low.length) add(grass(low, { color: tint(0.01, 0.12, -0.06), tip: dryish, high: 0.42, blades: light ? 4 : 6, wide: 0.035, seed: i + 9 }));
    // Reeds along the ditch and the canal, in clumps.
    const wet = P.plants !== "coast", clump = (x: number, k: number) => noise(x * 9 + k * 50, k * 30) > -0.1;
    const tall = wet ? spots(light ? 90 : 330, 54, (q) => { const x = x0 + luck(i * 23 + q, 54) * CHUNK, r = luck(q + i, 55), c = P.canal(x) > 0.4; if (!clump(x, r < 0.4 ? 1 : 2)) return null; return r < 0.4 || !c ? [-9.4 + (luck(q, 56) - 0.5) * 1.1, 0.62 + luck(q, 57) * 0.4] : null; }) : [];
    if (wet) for (let q = 0; q < (light ? 80 : 300); q++) { const x = x0 + luck(i * 41 + q, 58) * CHUNK, far = luck(q, 59) < 0.35, y = far ? FAR - 0.1 + luck(q, 60) * 0.8 : NEAR - 0.2 + luck(q, 60) ** 1.5 * 1.3; if (P.canal(x) < 0.6 || !clump(x, far ? 3 : 4)) continue; P.at(x, y, Math.max(WATER - 0.1, P.land(x, y) - 0.05), v); tall.push({ x: v.x, y: v.y, z: v.z, s: 0.75 + luck(q, 61) * 0.55 }); }
    // And in the ditch of a fork.
    for (let q = 0; q < (light ? 60 : 260) && kind === "fork"; q++) { const x = x0 + luck(i * 43 + q, 91) * CHUNK, y = (luck(q + i, 92) - 0.5) * 2 * EDGE * 0.85; if (P.split(x) < 1.6 || Math.abs(y) < 0.12) continue; P.at(x, y, P.land(x, y) - 0.05, v); tall.push({ x: v.x, y: v.y, z: v.z, s: 0.35 + luck(q, 93) * 0.45 }); }
    if (tall.length) add(grass(tall, { color: "#5d6a35", tip: "#d8b06a", high: 1.75, blades: 5, wide: 0.04, seed: i + 3 }));
    if (!light && !software) {
      const colors = L.plants === "coast" ? ["#f4a9bd", "#fff3d8", "#ffd76a"] : L.plants === "forest" ? ["#f6efe0", "#c9a2f2", "#ffcf5a"] : ["#c85ad8", "#e58af0", "#8f5ae0", "#fff0d2", "#ff7a5a"];
      const f = spots(190, 62, (q) => { const y = sideOf(q, 63) * (W.half + 1.1 + luck(i * 7 + q, 64) ** 1.4 * 9); return noise(x0 * 3 + q * 0.4, y * 9) > -0.15 ? [y, 0.9 + luck(q, 65) * 0.7] : null; });
      f.forEach((s, q) => { s.color = colors[Math.floor(luck(Math.floor(q / 9) + i * 5, 66) * colors.length)]; });
      if (f.length) add(flowers(f, 0.34));
    }
    this.root.add(g);
    return g;
  }

  /** A piece of water between two lines along the road. */
  private wet(g: THREE.Group, xs: number[], from: number, to: number, up: number, bankAt = 0): void {
    const m = this.grid(g, xs, [from, to], () => up, water), n = xs.length * 2, side = new Float32Array(n * 4);
    xs.forEach((x, r) => { const a = this.path.turn(x); for (const k of [0, 1]) side.set([Math.cos(a), Math.sin(a), bankAt || FAR, bankAt ? -bankAt : NEAR], (r * 2 + k) * 4); });
    m.geometry.setAttribute("side", new THREE.BufferAttribute(side, 4)); m.receiveShadow = false;
  }

  /** Points at every x and y, at the height that you say. `y` gives the outer lines when `ys` runs from 0 to 1. */
  private grid(g: THREE.Group, xs: number[], ys: number[], high: (x: number, y: number) => number, m: THREE.Material, strip?: Strip): THREE.Mesh {
    const P = this.path, n = ys.length, N = xs.length * n, pos = new Float32Array(N * 3), way = new Float32Array(N * 2), wild = new Float32Array(N), uv = new Float32Array(N * 2), idx: number[] = [], v = new THREE.Vector3(), col = software && m === soil ? new Float32Array(N * 3) : null, grass_ = new THREE.Color(this.L.grassColor), c = new THREE.Color();
    xs.forEach((x, r) => { const s = strip?.(x), rock = P.river(x) * 0.85 + P.dark(x) * 0.5; ys.forEach((y0, k) => { const i = r * n + k, y = s ? s[0] + (s[1] - s[0]) * y0 : y0; P.at(x, y, high(x, y), v); pos.set([v.x, v.y, v.z], i * 3); way.set([x, y], i * 2); uv.set([x / 8, y0], i * 2); wild[i] = Math.min(1, rock); if (col) { c.copy(grass_).multiplyScalar(0.85 + luck(x * 3 + y, 5) * 0.25); col.set([c.r, c.g, c.b], i * 3); } }); });
    for (let r = 0; r < xs.length - 1; r++) for (let k = 0; k < n - 1; k++) { const a = r * n + k; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    const geo = new THREE.BufferGeometry(), F = (name: string, a: Float32Array, s: number) => geo.setAttribute(name, new THREE.BufferAttribute(a, s));
    F("position", pos, 3); F("way", way, 2); F("wild", wild, 1); F("uv", uv, 2); if (col) F("color", col, 3); geo.setIndex(idx); geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, m); mesh.receiveShadow = true; mesh.userData.own = true; g.add(mesh);
    return mesh;
  }

  /** Stones on the inside, grass on the roof, and a gate on both sides. */
  private tunnel(g: THREE.Group, at: number, has: (a: number, b: number) => [number, number] | null): void {
    const W = this.W, P = this.path, from = at + ZONE.tunnel[0] * W.part, to = at + ZONE.tunnel[1] * W.part, r = has(from, to);
    const arch = (k: number, wide: number, high: number): [number, number] => { const a = Math.PI * k; return [-Math.cos(a) * wide, Math.sin(a) ** 0.7 * high]; }, N = 14, v = new THREE.Vector3();
    if (r) for (const [wide, high, inner] of [[W.half + 0.35, 8.2, true], [W.half + 1.9, 10.4, false]] as const) {
      const p: number[] = [], uv: number[] = [], id: number[] = [], m = Math.max(1, Math.round((r[1] - r[0]) / 2));
      for (let s = 0; s <= m; s++) for (let k = 0; k <= N; k++) { const x = r[0] + ((r[1] - r[0]) * s) / m, [y, z] = arch(k / N, wide, high); P.at(x, y, z - 0.1 + (inner ? 0 : noise(x * 3, k * 4) * 0.5), v); p.push(v.x, v.y, v.z); uv.push(x / 5, (k / N) * 4); }
      for (let s = 0; s < m; s++) for (let k = 0; k < N; k++) { const a = s * (N + 1) + k; if (inner) id.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); else id.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
      const geo = new THREE.BufferGeometry(); geo.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); geo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(id); geo.computeVertexNormals();
      const mesh = new THREE.Mesh(geo, inner ? STONES : ROOF); mesh.receiveShadow = true; mesh.castShadow = !inner; mesh.userData.own = true; g.add(mesh);
    }
    // The gate: wedges of stone that lean on each other, with mortar between them, one big one at the top, and moss.
    for (const x of [from, to]) if (has(x - 0.01, x + 0.01)) {
      const gate = new THREE.Group(), way = x === from ? -1 : 1, M = 17, w0 = W.half + 0.2, h0 = 8.05; P.at(x, 0, 0, gate.position); gate.rotation.y = -P.turn(x);
      const ring = (a: number, b: number, inn: number, out: number, from_: number, to_: number, m: THREE.Material) => {
        const q = (k: number, r: number): [number, number] => { const [y, z] = arch(k, w0 + r, h0 + r * 1.05); return [y, z]; }, [p0, p1, p2, p3] = [q(a, inn), q(b, inn), q(b, out), q(a, out)], c = [from_, to_].flatMap((d) => [p0, p1, p2, p3].map(([y, z]) => [d, z, y])), f = [[4, 5, 6, 7], [1, 0, 3, 2], [0, 1, 5, 4], [2, 3, 7, 6], [1, 2, 6, 5], [3, 0, 4, 7]], pos: number[] = [];
        for (const [A, B, C, D] of f) for (const k of [A, B, C, A, C, D]) pos.push(...c[k]);
        const g2 = new THREE.BufferGeometry(); g2.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g2.computeVertexNormals(); put(gate, g2, m, 0, 0, 0, 1);
      };
      const dark = mat("#4a4450"), tones = ["#a59a9c", "#978c92", "#b0a49e", "#8c838c"].map((c) => mat(c)), top = (M - 1) / 2;
      for (let k = 0; k < M; k++) { const key = k === top, gap = 0.0035, out = key ? 2.15 : 1.75 + luck(k, x) * 0.14; ring(k / M, (k + 1) / M, 0.06, 1.62, -0.55, 0.55, dark); ring(k / M + gap, (k + 1) / M - gap, key ? -0.22 : 0, out, way > 0 ? -0.5 : -0.72 - luck(k, 5) * 0.1 - (key ? 0.2 : 0), way > 0 ? 0.72 + luck(k, 5) * 0.1 + (key ? 0.2 : 0) : 0.5, tones[Math.floor(luck(k, x + 3) * 4)]); }
      for (let k = 0; k < 16; k++) { const u = 0.12 + luck(k, x + 8) * 0.76, [y, z] = arch(u, w0 + 1.7, h0 + 1.8); put(gate, G.low, mat(k % 3 ? "#6d7a3c" : "#55662f"), way * (0.1 + luck(k, 9) * 0.6), z, y, [0.35 + luck(k, 10) * 0.5, 0.14, 0.3 + luck(k, 11) * 0.5]); }
      g.add(still(gate));
    }
    for (const h of holesIn(P.seed, Math.round(at / W.part), W)) if (has(h.x, h.x)) {
      const hole = new THREE.Mesh(G.spot, HOLE), rim = new THREE.Mesh(G.flat, RIM);
      for (const [o, up, s] of [[hole, 0.05, h.r], [rim, 0.06, h.r * 1.12]] as const) { P.at(h.x, h.y, up, o.position); o.scale.setScalar(s); g.add(o); }
    }
  }
}
/** The sea: one big flat piece. It has no other side. */
function sheet(): THREE.BufferGeometry { const g = new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), n = g.attributes.position.count, way = new Float32Array(n * 2), side = new Float32Array(n * 4); for (let i = 0; i < n; i++) side.set([1, 0, 1e4, -1e4], i * 4); g.setAttribute("way", new THREE.BufferAttribute(way, 2)); g.setAttribute("side", new THREE.BufferAttribute(side, 4)); g.setAttribute("wild", new THREE.BufferAttribute(new Float32Array(n), 1)); return g; }
const stripes = (color: string, line: string, n: number, rough: number) => { const map = drawn(256, (g, s) => { g.fillStyle = color; g.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? "#ffffff10" : "#00000012"; g.fillRect((i * s) / n, 0, s / n, s); g.fillStyle = line; g.fillRect((i * s) / n, 0, 3, s); } }); map.wrapS = map.wrapT = THREE.RepeatWrapping; return solid({ map, roughness: rough }); };
const PLANKS = stripes("#9a744d", "#3a2618", 10, 0.8);
const STONES = (() => { const map = drawn(256, (g, s) => { g.fillStyle = "#4b4754"; g.fillRect(0, 0, s, s); for (let r = 0; r < 8; r++) for (let k = 0; k < 5; k++) { g.fillStyle = `hsl(${255 + luck(r * 5 + k) * 25} 9% ${34 + luck(r * 7 + k, 2) * 12}%)`; g.fillRect((k + (r % 2) / 2) * (s / 5) + 2 - (r % 2 && k === 4 ? s : 0), r * (s / 8) + 2, s / 5 - 4, s / 8 - 4); if (r % 2 && k === 4) g.fillRect((k + 0.5) * (s / 5) + 2, r * (s / 8) + 2, s / 5, s / 8 - 4); } }); map.wrapS = map.wrapT = THREE.RepeatWrapping; return solid({ map, roughness: 0.9 }); })();
const PAVES = (() => { const map = drawn(256, (g, s) => { g.fillStyle = "#5a4c58"; g.fillRect(0, 0, s, s); for (let r = 0; r < 8; r++) for (let k = 0; k < 8; k++) { g.fillStyle = `hsl(${(330 + luck(r * 9 + k) * 40) % 360} 14% ${46 + luck(r * 7 + k, 2) * 14}%)`; g.fillRect((k + (r % 2) / 2) * (s / 8) + 2 - (r % 2 && k === 7 ? s : 0), (r * s) / 8 + 2, s / 8 - 4, s / 8 - 4); if (r % 2 && k === 7) g.fillRect(-s / 16 + 2, (r * s) / 8 + 2, s / 8 - 4, s / 8 - 4); } }); map.wrapS = map.wrapT = THREE.RepeatWrapping; map.repeat.set(2.5, 1.2); return solid({ map, roughness: 0.85 }); })(), KERB = solid({ color: "#cfc6c4", roughness: 0.8 });
const ROOF = solid({ color: "#5f6148", roughness: 1 });
/** Mud and the dry path through it: tyre tracks, clods and wet places. */
const dirt = (base: string, darker: string, lighter: string, rough: number, seed: number) => { const map = drawn(512, (g, s) => { g.fillStyle = base; g.fillRect(0, 0, s, s); const blob = (x: number, y: number, w: number, h: number, c: string) => { g.fillStyle = c; for (const q of [-s, 0, s]) { g.beginPath(); g.ellipse(x + q, y, w, h, 0, 0, 7); g.fill(); } }; for (let i = 0; i < 260; i++) blob(luck(i, seed) * s, luck(i, seed + 1) * s, 8 + luck(i, seed + 2) * 42, 3 + luck(i, seed + 3) * 9, i % 3 ? darker : lighter); for (let i = 0; i < 160; i++) blob(luck(i, seed + 4) * s, luck(i, seed + 5) * s, 3 + luck(i, seed + 6) * 7, 2 + luck(i, seed + 7) * 5, i % 2 ? lighter : darker); }); map.wrapS = map.wrapT = THREE.RepeatWrapping; return solid({ map, roughness: rough }); };
const MUD = dirt("#5a3a26", "#3c251a88", "#7a523666", 0.42, 71), DRY = dirt("#b8966a", "#96764e88", "#d8ba8a77", 0.95, 81), YARDS = stripes("#77717e", "#5e5866", 4, 0.8);
const HOLE = new THREE.MeshBasicMaterial({ color: "#08070b" }), RIM = solid({ color: "#a39cae", roughness: 0.9, side: THREE.DoubleSide });
for (const m of [MUD, DRY, YARDS, PLANKS, PAVES, KERB]) pooled(m);
if (software) { soil.vertexColors = true; soil.color.set("#ffffff"); }

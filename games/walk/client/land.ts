import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../core/client/device.ts";
import { BRIDGE, LANE, LANES, ZONE, dry, holesIn, parts } from "../road.ts";
import type { Entry, World } from "../spec.ts";
import { Path, luck, noise } from "./path.ts";
import { dress } from "./dressing.ts";
import { release } from "./release.ts";
import { G, drawn, shade } from "./shapes.ts";

export const CHUNK = 30;
const ROW = 2;
/** Where the land gets its corners, from the middle of the road outwards. */
const ACROSS = [0, 1.9, 3.5, 4.4, 6.1, 7.6, 10, 14, 20, 29, 42, 60, 88];

type Bit = [geo: THREE.BufferGeometry, color: string, x: number, y: number, z: number, sx: number, sy: number, sz: number, tilt?: number];
/** Simple shapes with their colours baked in, as one shape. A darker foot makes them stand on the ground. */
function plant(bits: Bit[], foot = 0.45): THREE.BufferGeometry {
  const all = bits.map(([geo, color, x, y, z, sx, sy, sz, tilt]) => {
    const g = geo.index ? geo.toNonIndexed() : geo.clone(), m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, tilt ?? 0)), new THREE.Vector3(sx, sy, sz));
    g.applyMatrix4(m);
    const n = g.attributes.position.count, c = new Float32Array(n * 3), base = new THREE.Color(color);
    for (let i = 0; i < n; i++) { const v = g.attributes.position.getY(i), k = foot + (1 - foot) * Math.min(1, Math.max(0, v / 3)); c.set([base.r * k, base.g * k, base.b * k], i * 3); }
    g.setAttribute("color", new THREE.BufferAttribute(c, 3));
    g.deleteAttribute("uv");
    // Grass takes its light from the sky, otherwise half of it is black.
    if (geo === blade) for (let i = 0; i < n; i++) g.attributes.normal.setXYZ(i, 0, 1, 0);
    return g;
  });
  return mergeGeometries(all)!;
}
const blade = new THREE.ConeGeometry(0.07, 1, 3).translate(0, 0.5, 0);
const tuft = (color: string, tip: string, n = 5): Bit[] => Array.from({ length: n }, (_, i) => [blade, i % 2 ? color : tip, (luck(i, 1) - 0.5) * 0.5, 0, (luck(i, 2) - 0.5) * 0.5, 1, 0.45 + luck(i, 3) * 0.45, 1, (luck(i, 4) - 0.5) * 0.9]);
const PLANTS: Record<Entry<"levels">["plants"], (tree: string, grass: string) => { tree: THREE.BufferGeometry; other: THREE.BufferGeometry; bush: THREE.BufferGeometry; tuft: THREE.BufferGeometry }> = {
  field: (tree, grass) => ({
    tree: plant([[G.tube, "#5a4336", 0, 1.3, 0, 0.2, 2.6, 0.2], [G.low, tree, 0, 4, 0, 1.9, 1.7, 1.9], [G.low, shade(tree, 0.04), 1.1, 3.3, 0.4, 1.2, 1, 1.2], [G.low, shade(tree, -0.03), -1, 3.5, -0.5, 1.3, 1.1, 1.3]]),
    other: plant([[G.tube, "#5a4336", 0, 0.8, 0, 0.14, 1.6, 0.14], [G.low, shade(tree, -0.02), 0, 4.6, 0, 0.8, 3.7, 0.8]]),
    bush: plant([[G.low, "#7a4a86", 0, 0.25, 0, 0.7, 0.42, 0.7], [G.low, "#9b62a4", 0.5, 0.2, 0.3, 0.5, 0.34, 0.5], [G.low, shade(tree, 0.02), -0.4, 0.18, -0.3, 0.5, 0.3, 0.5]], 0.6),
    tuft: plant(tuft(shade(grass, -0.06), "#c69a6a"), 0.75),
  }),
  forest: (tree, grass) => ({
    tree: plant([[G.tube, "#4c382e", 0, 0.9, 0, 0.2, 1.8, 0.2], [G.cone, tree, 0, 2.7, 0, 1.75, 2.8, 1.75], [G.cone, shade(tree, 0.025), 0, 4.4, 0, 1.35, 2.5, 1.35], [G.cone, shade(tree, 0.05), 0, 6, 0, 0.9, 2.2, 0.9]]),
    other: plant([[G.tube, "#d9cfc0", 0, 2, 0, 0.11, 4, 0.11], [G.low, "#b98a3e", 0, 4.4, 0, 1.1, 1.5, 1.1], [G.low, "#c99d4d", 0.5, 3.6, 0.3, 0.75, 0.9, 0.75]]),
    bush: plant([[G.low, shade(tree, 0.05), 0, 0.3, 0, 0.8, 0.5, 0.8], [G.low, shade(tree, -0.02), 0.6, 0.22, 0.2, 0.55, 0.4, 0.55], [G.tube, "#e9ddcc", -0.6, 0.12, 0.5, 0.05, 0.24, 0.05], [G.half, "#c5533d", -0.6, 0.22, 0.5, 0.17, 0.14, 0.17]], 0.6),
    tuft: plant([...tuft(shade(grass, -0.05), shade(grass, 0.1)), [G.low, shade(grass, 0.02), 0.2, 0.05, 0.1, 0.25, 0.16, 0.25]], 0.75),
  }),
  coast: (tree, grass) => ({
    tree: plant([[G.tube, "#6b5446", 0.25, 1.4, 0, 0.17, 2.9, 0.17, -0.18], [G.low, tree, 1.1, 3.1, 0, 2, 0.75, 1.5], [G.low, shade(tree, 0.04), 0.4, 3.6, 0.3, 1.3, 0.6, 1.1]]),
    other: plant([[G.low, "#8b8392", 0, 0.35, 0, 1.3, 0.9, 1], [G.low, "#766f80", 0.9, 0.15, 0.4, 0.8, 0.6, 0.7]]),
    bush: plant([[G.low, "#6f7c58", 0, 0.2, 0, 0.7, 0.4, 0.7], [G.low, "#d98ba0", 0.35, 0.3, 0.2, 0.24, 0.2, 0.24], [G.low, "#d98ba0", -0.3, 0.28, -0.2, 0.2, 0.18, 0.2]], 0.7),
    tuft: plant(tuft(shade(grass, 0.02), "#dcc48e", 6), 0.75),
  }),
};

/** The landscape around the road: made in pieces, a few in front of you and none behind the bus. */
export class Land {
  readonly root = new THREE.Group();
  path!: Path;
  private chunks = new Map<number, { g: THREE.Group; key: string; age: number }>();
  private made = "";
  private plants!: ReturnType<(typeof PLANTS)["field"]>;
  private leaf = new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide });
  private ground = new THREE.MeshLambertMaterial({ vertexColors: true });
  private road!: THREE.Material;
  private asphalt: THREE.CanvasTexture | null = null;
  private L!: Entry<"levels">;
  private W!: World;
  private stretch = 0;
  private sea = new THREE.Mesh(new THREE.PlaneGeometry(900, 900).rotateX(-Math.PI / 2), WATER);
  constructor(scene: THREE.Object3D) { scene.add(this.root, this.sea); }

  /** Another road: everything has to be made again. */
  private start(seed: number, L: Entry<"levels">, W: World, route: string): void {
    for (const i of [...this.chunks.keys()]) this.drop(i);
    this.L = L; this.W = W;
    this.path = new Path(seed, route, W, L.plants === "coast");
    if (this.plants) for (const g of Object.values(this.plants)) g.dispose();
    this.plants = PLANTS[L.plants](L.treeColor, L.grassColor);
    this.asphalt?.dispose(); (this.road as THREE.Material | undefined)?.dispose();
    this.asphalt = drawn(512, (g, s) => {
      g.fillStyle = L.roadColor; g.fillRect(0, 0, s, s);
      for (let i = 0; i < 2600; i++) { g.fillStyle = luck(i) > 0.5 ? "#ffffff0b" : "#00000014"; g.fillRect(luck(i, 1) * s, luck(i, 2) * s, 3 + luck(i, 3) * 5, 2 + luck(i, 4) * 4); }
      // Repairs and cracks
      for (let i = 0; i < 5; i++) { g.fillStyle = "#00000018"; g.fillRect(luck(i, 5) * s, luck(i, 6) * s * 0.8, 60 + luck(i, 7) * 80, 40 + luck(i, 8) * 50); }
      g.strokeStyle = "#00000038"; g.lineWidth = 2;
      for (let i = 0; i < 6; i++) { let x = luck(i, 9) * s, y = luck(i, 10) * s; g.beginPath(); g.moveTo(x, y); for (let k = 0; k < 7; k++) g.lineTo((x += (luck(i * 9 + k, 11) - 0.5) * 46), (y += (luck(i * 9 + k, 12) - 0.3) * 40)); g.stroke(); }
      // The lines: u goes along the road, v across it.
      g.fillStyle = "#efe6d2cc"; g.fillRect(0, s / 2 - 7, s * 0.3, 14); g.fillRect(s * 0.5, s / 2 - 7, s * 0.3, 14);
      g.fillStyle = "#efe6d288"; g.fillRect(0, 20, s, 8); g.fillRect(0, s - 28, s, 8);
      const edge = g.createLinearGradient(0, 0, 0, s); edge.addColorStop(0, "#2a1f2455"); edge.addColorStop(0.07, "#2a1f2400"); edge.addColorStop(0.93, "#2a1f2400"); edge.addColorStop(1, "#2a1f2455");
      g.fillStyle = edge; g.fillRect(0, 0, s, s);
    });
    this.asphalt.wrapS = THREE.RepeatWrapping;
    this.road = software ? new THREE.MeshLambertMaterial({ map: this.asphalt }) : solid({ map: this.asphalt, roughness: 0.72 });
  }
  private drop(i: number): void {
    const c = this.chunks.get(i)!;
    release(c.g);
    c.g.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); if (o.userData.own) (o as THREE.Mesh).geometry.dispose(); });
    c.g.removeFromParent();
    this.chunks.delete(i);
  }

  /** `at` is where the camera looks. At most one piece per frame, except at the start. */
  update(seed: number, route: string, L: Entry<"levels">, W: World, stretch: number, at: number, light: boolean, offered: (part: number) => [string, string], dt: number): void {
    const key = [seed, L.name, L.plants, L.grassColor, L.roadColor, L.treeColor, W.part, W.half, W.verge, stretch].join();
    const fresh = key !== this.made;
    if (fresh) { this.made = key; this.stretch = stretch; this.start(seed, L, W, route); }
    this.path.route = route;
    this.sea.visible = L.plants === "coast" && this.path.dark(at) < 0.9;
    if (this.sea.visible) { this.path.at(at, 0, 0, this.sea.position); this.sea.position.y = -6.4; }
    const kinds = parts(route), first = Math.floor((at - 45) / CHUNK), count = light ? 6 : 7;
    for (const i of [...this.chunks.keys()]) if (i < first || i >= first + count + 1) this.drop(i);
    for (let i = first, made = 0; i < first + count && (fresh || made < 1); i++) {
      const part = Math.max(0, Math.min(kinds.length - 1, Math.floor((i * CHUNK + CHUNK / 2) / W.part))), look = `${kinds[part]} ${kinds[Math.max(0, part - 1)]}`, old = this.chunks.get(i);
      if (old?.key === look) continue;
      if (old) this.drop(i);
      this.chunks.set(i, { g: this.build(i, light, offered), key: look, age: old ? 0 : 9 });
      made++;
    }
    // A part that was only just chosen grows out of the ground.
    for (const c of this.chunks.values()) if (c.age < 1) { c.age = Math.min(1, c.age + dt * 1.1); c.g.position.y = -4 * (1 - c.age) ** 2; }
  }

  private build(i: number, light: boolean, offered: (part: number) => [string, string]): THREE.Group {
    const g = new THREE.Group(), P = this.path, W = this.W, L = this.L, x0 = i * CHUNK, x1 = x0 + CHUNK;
    this.root.add(g);
    // ---- the land
    const ys = [...ACROSS.slice(1).reverse().map((y) => -y), ...ACROSS], rows = CHUNK / ROW + 1, pos: number[] = [], col: number[] = [], idx: number[] = [], v = new THREE.Vector3(), c = new THREE.Color(), grass = new THREE.Color(L.grassColor), warm = new THREE.Color("#c08a58"), deep = new THREE.Color(L.treeColor), sand = new THREE.Color("#d8b98a"), rock = new THREE.Color("#7c7280");
    for (let r = 0; r < rows; r++) for (const y of ys) {
      const x = x0 + r * ROW, h = P.land(x, y), a = Math.abs(y);
      P.at(x, y, h, v); pos.push(v.x, v.y, v.z);
      const n = noise(x * 1.7, y * 1.7) * 0.5 + 0.5;
      c.copy(grass).lerp(warm, n * 0.42).lerp(deep, Math.max(0, noise(x * 0.6 + 40, y * 0.6)) * 0.45).multiplyScalar(0.86 + luck(x * 3 + y, 5) * 0.2);
      if (a > W.half + 0.2 && a < W.half + 1.4) c.lerp(sand, 0.3);
      if (L.plants === "coast" && y > W.half + W.verge + 1) c.lerp(sand, 0.65);
      c.lerp(rock, Math.min(1, P.river(x) * 0.8 + P.dark(x) * (a > W.half ? 0.35 : 0)));
      col.push(c.r, c.g, c.b);
    }
    const n = ys.length;
    for (let r = 0; r < rows - 1; r++) for (let k = 0; k < n - 1; k++) { const a = r * n + k; idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n); }
    this.mesh(g, pos, idx, this.ground, { color: col });
    // ---- the road on top of it
    const line = (from: number, to: number, y: (x: number) => [number, number], material: THREE.Material, up = 0.02, step = 1.5) => {
      const p: number[] = [], uv: number[] = [], id: number[] = [];
      const m = Math.max(1, Math.ceil((to - from) / step));
      for (let r = 0; r <= m; r++) { const x = from + ((to - from) * r) / m, [a, b] = y(x); for (const [s, t] of [[a, 0], [(a + b) / 2, 0.5], [b, 1]]) { P.at(x, s, up, v); p.push(v.x, v.y, v.z); uv.push(x / 8, t); } }
      for (let r = 0; r < m; r++) for (const k of [0, 1]) { const a = r * 3 + k; id.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
      return this.mesh(g, p, id, material, { uv });
    };
    const has = (from: number, to: number): [number, number] | null => (to > x0 && from < x1 ? [Math.max(from, x0), Math.min(to, x1)] : null), part = Math.max(0, Math.min(parts(P.route).length - 1, Math.floor((x0 + 1) / W.part))), kind = x0 < 0 ? "road" : P.kind(x0 + CHUNK / 2), at = part * W.part, L_ = W.part;
    const road = (from: number, to: number) => { if (to > from) line(from, to, () => [-W.half, W.half], this.road); };
    if (kind === "bridge") {
      const [a, b] = [at + ZONE.bridge[0] * L_, at + ZONE.bridge[1] * L_];
      road(x0, Math.min(x1, a)); road(Math.max(x0, b), x1);
      const r = has(a - 8, b + 8);
      if (r) { const water = line(r[0], r[1], () => [-88, 88], WATER, -6.2, 6); water.receiveShadow = false; }
    } else road(x0, x1);
    if (kind === "mud") {
      const r = has(at + ZONE.mud[0] * L_, at + ZONE.mud[1] * L_);
      if (r) { const mid = (x: number) => dry(P.seed, W, x - at); line(r[0], r[1], (x) => [-W.half - 0.4, mid(x) - 1.05], MUD, 0.045); line(r[0], r[1], (x) => [mid(x) + 1.05, W.half + 0.4], MUD, 0.045); line(r[0], r[1], (x) => [mid(x) - 1.15, mid(x) + 1.15], DRY, 0.06); }
    }
    if (kind === "gap") { const r = has(at + ZONE.gap[0] * L_, at + ZONE.gap[1] * L_); if (r) line(r[0], r[1], () => [LANE - 0.1, LANES + 0.4], PLANKS, 0.05); }
    if (P.inTunnel(x0 + 1) || P.inTunnel(x1 - 1) || P.inTunnel(x0 + CHUNK / 2)) this.tunnel(g, at, has);
    // ---- plants
    const inst = (geo: THREE.BufferGeometry, count: number, where: (k: number) => [x: number, y: number, s: number] | null, shadow: boolean) => {
      const m = new THREE.InstancedMesh(geo, this.leaf, count), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), s = new THREE.Vector3(), mat4 = new THREE.Matrix4();
      let used = 0;
      for (let k = 0; k < count; k++) {
        const w = where(k);
        if (!w || P.river(w[0]) > 0.05 || (P.dark(w[0]) > 0.02 && Math.abs(w[1]) < 9)) continue;
        P.at(w[0], w[1], P.land(w[0], w[1]) - 0.06, v);
        if (L.plants === "coast" && w[1] > 14) continue;
        m.setMatrixAt(used, mat4.compose(v, q.setFromAxisAngle(up, luck(i * 97 + k, 20) * 6.28), s.setScalar(w[2])));
        const t = 0.82 + luck(i * 31 + k, 21) * 0.36; m.setColorAt(used++, c.setRGB(t, t * (0.95 + luck(k, 22) * 0.1), t * 0.95));
      }
      m.count = used; m.castShadow = shadow; m.receiveShadow = !light; m.frustumCulled = false;
      if (used) { m.computeBoundingSphere(); m.frustumCulled = true; g.add(m); } else m.dispose();
    };
    const free = kind === "stop" || kind === "dog" || kind === "last" ? 14 : 8, edge = W.half + W.verge, dense = L.plants === "forest" ? 1 : L.plants === "field" ? 0.32 : 0.2, side = (k: number, s = 0) => (luck(i * 53 + k, 23 + s) < 0.5 ? -1 : 1);
    inst(this.plants.tree, Math.round((light ? 34 : 60) * dense), (k) => [x0 + luck(i * 11 + k, 1) * CHUNK, side(k) * (free + 2 + luck(i * 7 + k, 2) ** 1.4 * 52), 0.75 + luck(k + i, 3) * 0.75], true);
    inst(this.plants.other, Math.round(L.plants === "coast" ? 12 : 9 * (dense + 0.5)), (k) => [x0 + luck(i * 17 + k, 4) * CHUNK, side(k, 1) * (free + 1 + luck(i * 3 + k, 5) * 34), 0.7 + luck(k + i, 6) * 0.7], true);
    inst(this.plants.bush, light ? 26 : 54, (k) => [x0 + luck(i * 19 + k, 7) * CHUNK, side(k, 2) * (edge + 0.6 + luck(i * 5 + k, 8) ** 1.5 * 26), 0.7 + luck(k + i, 9) * 0.8], !light);
    inst(this.plants.tuft, light ? 130 : 420, (k) => [x0 + luck(i * 23 + k, 10) * CHUNK, side(k, 3) * (W.half + 0.35 + luck(i * 29 + k, 11) ** 2.2 * 17), 0.5 + luck(k + i, 12) * 0.75], false);
    dress({ g, P, W, L, x0, x1, kind, at, part, light, stretch: this.stretch, last: parts(P.route).length - 1, offered });
    return g;
  }

  /** Stones on the inside, grass on the roof, and a gate on both sides. */
  private tunnel(g: THREE.Group, at: number, has: (a: number, b: number) => [number, number] | null): void {
    const W = this.W, P = this.path, from = at + ZONE.tunnel[0] * W.part, to = at + ZONE.tunnel[1] * W.part, r = has(from, to);
    const arch = (k: number, wide: number, high: number): [number, number] => { const a = Math.PI * k; return [-Math.cos(a) * wide, Math.sin(a) ** 0.7 * high]; }, N = 14, v = new THREE.Vector3();
    if (r) for (const [wide, high, inner] of [[W.half + 0.35, 8.2, true], [W.half + 1.9, 10.4, false]] as const) {
      const p: number[] = [], uv: number[] = [], id: number[] = [], m = Math.max(1, Math.round((r[1] - r[0]) / 2));
      for (let s = 0; s <= m; s++) for (let k = 0; k <= N; k++) { const x = r[0] + ((r[1] - r[0]) * s) / m, [y, z] = arch(k / N, wide, high); P.at(x, y, z - 0.1 + (inner ? 0 : noise(x * 3, k * 4) * 0.5), v); p.push(v.x, v.y, v.z); uv.push(x / 5, (k / N) * 4); }
      for (let s = 0; s < m; s++) for (let k = 0; k < N; k++) { const a = s * (N + 1) + k; if (inner) id.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); else id.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); }
      this.mesh(g, p, id, inner ? STONES : ROOF, { uv }).castShadow = !inner;
    }
    for (const x of [from, to]) if (has(x - 0.01, x + 0.01)) for (let k = 0; k < 15; k++) {
      const [y, z] = arch((k + 0.5) / 15, W.half + 1.1, 9.3), stone = new THREE.Mesh(G.box, BLOCK);
      P.at(x, y, z, stone.position); stone.rotation.set(0, -P.turn(x), 0); stone.rotateX(-(Math.PI * (k + 0.5)) / 15 + Math.PI / 2);
      stone.scale.set(1.3, 2.1, 1.75 + luck(k, 3) * 0.1); stone.castShadow = stone.receiveShadow = true;
      g.add(stone);
    }
    for (const h of holesIn(P.seed, Math.round(at / W.part), W)) if (has(h.x, h.x)) {
      const hole = new THREE.Mesh(G.spot, HOLE), rim = new THREE.Mesh(G.flat, RIM);
      for (const [o, up, s] of [[hole, 0.04, h.r], [rim, 0.05, h.r * 1.12]] as const) { P.at(h.x, h.y, up, o.position); o.scale.setScalar(s); g.add(o); }
    }
  }

  private mesh(g: THREE.Group, pos: number[], idx: number[], material: THREE.Material, extra: { color?: number[]; uv?: number[] }): THREE.Mesh {
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    if (extra.color) geo.setAttribute("color", new THREE.Float32BufferAttribute(extra.color, 3));
    if (extra.uv) geo.setAttribute("uv", new THREE.Float32BufferAttribute(extra.uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, material);
    m.receiveShadow = true; m.userData.own = true;
    g.add(m);
    return m;
  }
}
const stripes = (color: string, line: string, n: number, rough: number) => { const map = drawn(256, (g, s) => { g.fillStyle = color; g.fillRect(0, 0, s, s); for (let i = 0; i < n; i++) { g.fillStyle = i % 2 ? "#ffffff10" : "#00000012"; g.fillRect((i * s) / n, 0, s / n, s); g.fillStyle = line; g.fillRect((i * s) / n, 0, 3, s); } }); map.wrapS = map.wrapT = THREE.RepeatWrapping; return solid({ map, roughness: rough }); };
const PLANKS = stripes("#9a744d", "#3a2618", 10, 0.8);
const STONES = (() => { const map = drawn(256, (g, s) => { g.fillStyle = "#4b4754"; g.fillRect(0, 0, s, s); for (let r = 0; r < 8; r++) for (let k = 0; k < 5; k++) { g.fillStyle = `hsl(${255 + luck(r * 5 + k) * 25} 9% ${34 + luck(r * 7 + k, 2) * 12}%)`; g.fillRect((k + (r % 2) / 2) * (s / 5) + 2 - (r % 2 && k === 4 ? s : 0), r * (s / 8) + 2, s / 5 - 4, s / 8 - 4); if (r % 2 && k === 4) g.fillRect((k + 0.5) * (s / 5) + 2, r * (s / 8) + 2, s / 5, s / 8 - 4); } }); map.wrapS = map.wrapT = THREE.RepeatWrapping; return solid({ map, roughness: 0.9 }); })();
const ROOF = solid({ color: "#5f6148", roughness: 1 }), BLOCK = solid({ color: "#8b8594", roughness: 0.85 });
const WATER = solid({ color: "#4d5f8f", roughness: 0.38 }), MUD = solid({ color: "#3d271b", roughness: 0.55 }), DRY = solid({ color: "#a88a62", roughness: 0.95 });
const HOLE = new THREE.MeshBasicMaterial({ color: "#08070b" }), RIM = solid({ color: "#a39cae", roughness: 0.9, side: THREE.DoubleSide });
export { BRIDGE };

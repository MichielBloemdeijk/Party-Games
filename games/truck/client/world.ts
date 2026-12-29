import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { Lamps, type Look } from "../../../core/client/light.ts";
import { YARD, type Country } from "../country.ts";
import type { LevelDef } from "../spec.ts";
import type { Cam } from "../schema.ts";
import { Flock, type Body } from "./flock.ts";
import { Atlas, Kit } from "./kit.ts";
import { Land, fieldsOf, inside } from "./land.ts";
import { Landmarks, signsOf } from "./landmarks.ts";
import { lookAt } from "./clear.ts";
import { plant } from "./plants.ts";
import { Pools } from "./pools.ts";
import { furnish } from "./props.ts";
import { Roads } from "./roads.ts";
import { Sea } from "./sea.ts";
import { build } from "./town.ts";

/** A colour for every yard, the same on its signs, on the map and in the arrows on the road. */
export const YARD_COLORS = ["#4ea3ff", "#ff6fa3", "#b9a2ff", "#ffb02e", "#ff7a3c", "#7bd957", "#ff5147", "#38d6c4"];
export const yardColor = (n: number) => YARD_COLORS[n % YARD_COLORS.length];

/** The country: land, roads, water, towns, woods and everything beside the road. */
export class World {
  readonly obj = new THREE.Group(); readonly lamps = new Lamps(300); readonly flock = new Flock();
  private atlas: Atlas; private land: Land; private roads: Roads; private sea: Sea; private marks: Landmarks; private ring: THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
  private gone: { dispose(): void }[] = []; private night = -1; private cams: Speed; private pools: Pools;
  constructor(private C: Country, level: LevelDef, look: Look) {
    const signs = signsOf(C, yardColor), fields = fieldsOf(C); this.atlas = new Atlas(C, yardColor, signs.map((s) => s.rows));
    this.land = new Land(C, level, fields); this.roads = new Roads(C, level); this.sea = new Sea(C, level, look);
    const clear = (x: number, y: number, gap: number) => { const g = C.ground(x, y); return x > 6 && y > 6 && x < C.w - 6 && y < C.d - 6 && g.off > gap && g.depot < 0 && C.land(x, y) > 1.2 && C.depots.every((d) => Math.hypot(d.x - x, d.y - y) > YARD.wide * 0.72) && C.boxes.every((b) => b.kind === "shed" || Math.hypot(b.x - x, b.y - y) > b.r + 3) && !fields.some((f) => inside(f, x, y, 1)); };
    const k = new Kit(this.atlas), moves = build(k, C, yardColor); this.marks = new Landmarks(C, this.atlas, k, moves, signs, clear);
    for (const g of k.make()) { const m = new THREE.Mesh(g, this.atlas.look); m.castShadow = !software; m.receiveShadow = true; m.matrixAutoUpdate = false; m.name = "built"; this.obj.add(m); this.gone.push(g); }
    plant(C, level, this.flock, fields); furnish(C, this.flock, fields, yardColor); this.flock.build();
    for (const l of this.marks.lamps) this.lamps.add({ x: l.x, y: l.h, z: l.y, color: l.color, size: l.size, pool: 0, power: 0 });
    this.pools = new Pools(C, this.marks.lamps); this.obj.add(this.pools.obj);
    this.ring = mountains(C); this.cams = new Speed(this.atlas);
    this.obj.add(this.land.obj, this.roads.obj, this.sea.obj, this.marks.obj, this.flock.obj, this.lamps.obj, this.ring, this.cams.obj); this.land.obj.name = "land"; this.flock.obj.name = "flock";
  }
  /** Another light: how dark and how wet it is, from 0 to 1. */
  light(look: Look, night: number, wet: number): void {
    this.sea.set(look, 1 + wet * 0.7); this.atlas.glow = 0.12 + night * 1.6; this.roads.set(night, wet);
    this.ring.material.color.set(look.haze ?? look.horizon).lerp(tint.set(look.top), 0.24);
    if (Math.abs(night - this.night) < 0.02) return;
    this.night = night; const on = Math.max(0, (night - 0.2) / 0.8);
    this.marks.lamps.forEach((l, i) => this.lamps.set(i, { x: l.x, y: l.h, z: l.y, color: l.color, size: l.size * (0.5 + on * 0.6), pool: 0, power: l.power * on * 1.15 })); this.pools.set(on * 1.1);
    this.lamps.obj.visible = on > 0.02;
  }
  update(camera: THREE.Vector3, frustum: THREE.Frustum, see: { x: number; y: number }, bodies: readonly Body[], cams: Iterable<Cam>, who: (id: string) => string, dt: number): void {
    const h = this.C.height(see.x, see.y) + 1.8; lookAt(see.x, h, see.y, Math.hypot(camera.x - see.x, camera.y - h, camera.z - see.y) < 60);
    this.flock.update(camera, frustum, see, bodies, dt, software ? 0.62 : 1); this.marks.update(see, camera, Math.max(0, this.night), dt); this.cams.update(this.C, cams, who, dt);
  }
  /** A speed camera saw somebody. */
  flash(x: number, y: number): void { this.cams.flash(x, y); }
  dispose(): void { this.obj.removeFromParent(); this.lamps.dispose(); this.pools.dispose(); this.land.dispose(); this.roads.dispose(); this.sea.dispose(); this.marks.dispose(); this.flock.dispose(); this.cams.dispose(); this.atlas.dispose(); this.ring.geometry.dispose(); this.ring.material.dispose(); for (const g of this.gone) g.dispose(); }
}
const tint = new THREE.Color();

/** Mountains on the horizon, everywhere but above the sea. */
function mountains(C: Country): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const at: number[] = [], n = 90, x = C.w / 2, y = C.d / 2;
  for (const [far, high, seed] of [[900, 120, 1.3], [760, 74, 4.1]]) for (let i = 0; i < n; i++) {
    const p = (q: number) => { const a = Math.PI * 0.94 + (q / n) * Math.PI * 1.12, e = Math.min(1, Math.min(q, n - q) / 12), h = high * e * (0.42 + 0.34 * Math.abs(Math.sin(q * 0.31 + seed)) + 0.24 * Math.abs(Math.sin(q * 0.83 + seed * 2)) + 0.08 * Math.sin(q * 2.3)); return [x + Math.cos(a) * far, h, y + Math.sin(a) * far]; }, a = p(i), b = p(i + 1);
    at.push(a[0], -6, a[2], b[0], -6, b[2], b[0], b[1], b[2], a[0], -6, a[2], b[0], b[1], b[2], a[0], a[1], a[2]);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ fog: false, side: THREE.DoubleSide })); m.frustumCulled = false; m.renderOrder = -8; m.matrixAutoUpdate = false; m.name = "ring";
  return m;
}

/** The speed cameras of the match: a grey box on a post, and a board that says who was the fastest. */
class Speed {
  readonly obj = new THREE.Group();
  private all: { x: number; y: number; group: THREE.Group; key: string; ctx: CanvasRenderingContext2D; map: THREE.CanvasTexture; look: THREE.MeshBasicMaterial; lamp: THREE.MeshBasicMaterial; hot: number; shapes: THREE.BufferGeometry[] }[] = [];
  constructor(private atlas: Atlas) {}
  private make(C: Country, x: number, y: number, dir: number) {
    // It stands beside the road, and its board looks at whoever comes.
    const g = new THREE.Group(), k = new Kit(this.atlas, 1e6), cv = document.createElement("canvas"); cv.width = 256; cv.height = 160;
    k.box("#5a5668", 0, 1.6, 0, 0.3, 3.4, 0.3); k.box("#d8dbe4", 0, 3.6, 0, 1, 1.3, 1.1); k.box("#ffd23f", 0, 3, 0, 1.04, 0.22, 1.14, { cell: "hazard" }); k.box("#1d1b2c", 0.52, 3.75, 0, 0.1, 0.6, 0.6); k.box("#5a5668", -1.6, 2.4, 0, 0.2, 5, 0.2); k.box("#1d1b2c", -1.6, 5.4, 0, 3.8, 2.5, 0.22);
    const shapes = k.make(); for (const s of shapes) { const m = new THREE.Mesh(s, this.atlas.look); m.castShadow = true; g.add(m); }
    const map = new THREE.CanvasTexture(cv); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; const look = new THREE.MeshBasicMaterial({ map }), lamp = new THREE.MeshBasicMaterial({ color: "#332f3c" });
    for (const s of [1, -1]) { const b = new THREE.PlaneGeometry(3.6, 2.25), m = new THREE.Mesh(b, look); m.position.set(-1.6, 5.4, s * 0.13); if (s < 0) m.rotation.y = Math.PI; g.add(m); shapes.push(b); }
    const e = new THREE.PlaneGeometry(0.9, 0.5), l = new THREE.Mesh(e, lamp); l.position.set(0.58, 4.45, 0); l.rotation.y = Math.PI / 2; g.add(l); shapes.push(e);
    g.position.set(x, C.height(x, y), y); g.rotation.y = -dir; this.obj.add(g);
    const one = { x, y, group: g, key: "", ctx: cv.getContext("2d")!, map, look, lamp, hot: 0, shapes }; this.all.push(one); return one;
  }
  update(C: Country, cams: Iterable<Cam>, who: (id: string) => string, dt: number): void {
    const seen = new Set<unknown>();
    for (const c of cams) {
      const one = this.all.find((a) => Math.hypot(a.x - c.x, a.y - c.y) < 0.5) ?? this.make(C, c.x, c.y, c.dir), key = `${c.best} ${c.by}`; seen.add(one);
      if (one.key !== key) { one.key = key; const g = one.ctx, color = c.by ? who(c.by) : "#8d92a8"; g.fillStyle = "#15131f"; g.fillRect(0, 0, 256, 160); g.fillStyle = color; g.fillRect(0, 0, 256, 34); g.fillStyle = "#15131f"; g.font = "900 24px Party, system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillText("FASTEST", 128, 18); g.fillStyle = c.by ? "#ffffff" : "#8d92a8"; g.font = "900 78px Party, system-ui, sans-serif"; g.fillText(c.best ? String(c.best) : "- -", 128, 88); g.font = "900 22px Party, system-ui, sans-serif"; g.fillStyle = color; g.fillText("KM/H", 128, 142); one.map.needsUpdate = true; }
      one.hot = Math.max(0, one.hot - dt * 3); one.lamp.color.setScalar(0.2 + one.hot * 9);
    }
    for (const a of this.all) if (!seen.has(a)) this.drop(a);
    if (this.all.length > seen.size) this.all = this.all.filter((a) => seen.has(a));
  }
  flash(x: number, y: number): void { const one = this.all.reduce<(typeof this.all)[number] | null>((a, b) => (!a || Math.hypot(b.x - x, b.y - y) < Math.hypot(a.x - x, a.y - y) ? b : a), null); if (one && Math.hypot(one.x - x, one.y - y) < 60) one.hot = 1; }
  private drop(a: (typeof this.all)[number]): void { a.group.removeFromParent(); a.map.dispose(); a.look.dispose(); a.lamp.dispose(); for (const s of a.shapes) s.dispose(); }
  dispose(): void { for (const a of this.all) this.drop(a); this.all = []; }
}

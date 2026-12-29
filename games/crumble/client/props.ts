import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { fuse } from "../../../core/client/fuse.ts";
import { dice, trees } from "../../../core/client/nature.ts";
import { retire } from "../../../core/client/shade.ts";
import { bevel, puck, surface } from "../../../core/client/surface.ts";
import { BOMB_R } from "../config.ts";
import { obstacleTurn } from "../geometry.ts";
import { Copies, Fittings } from "./fittings.ts";
import type { ObstacleDef, WeaponDef } from "../spec.ts";

/** A thing on the field: `grow` 0..1 when it appears, how healthy it still is, and how hard it was just hit. */
export interface Prop { obj: THREE.Object3D; set(grow: number, health: number, shake: number, blink: boolean): void; dispose(): void }
export interface ObstacleProp extends Prop { chip(mask: number): boolean }
export interface BombProp { obj: THREE.Object3D; set(height: number, fuse: number): void; dispose(): void }

/** Pulls the points of a shape in and out, and gives every side its own light: a stone that was cut, not poured. */
function cut(g: THREE.BufferGeometry, amount: number, seed: number): THREE.BufferGeometry {
  const p = g.attributes.position, at = new Map<string, number>(), rnd = dice(seed);
  for (let i = 0; i < p.count; i++) { const key = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(2)).join(); let k = at.get(key); if (k === undefined) at.set(key, (k = 1 + (rnd() - 0.5) * amount)); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals(); n.setAttribute("edge", new THREE.BufferAttribute(new Float32Array(n.attributes.position.count), 1));
  return n;
}
const shade = (color: string, by: number) => `#${new THREE.Color(color).lerp(new THREE.Color(by > 0 ? "#fff3dd" : "#1c1530"), Math.abs(by)).getHexString()}`;

interface Model { root: THREE.Group; free(): void; body: Copies | null; parts: Copies[] }
const modelKey = (d: ObstacleDef) => JSON.stringify([d.look, d.color, d.size, d.height]);
/** Crates, barrels, rocks, pillars, hedges and what stands in an office. Every kind is made once and then copied, because a level can have dozens. */
export class Props {
  private models = new Map<string, Model>();
  readonly fittings = new Fittings(software ? 12 : 36);
  /** Things that are drawn together with all others of their kind. */
  private live = new Set<{ obj: THREE.Object3D; inner: THREE.Object3D; model: Model; chipped: number }>();
  private m = new THREE.Matrix4();
  constructor(private scene: THREE.Object3D) {}

  private build(d: ObstacleDef): Model {
    const root = new THREE.Group(), geos: THREE.BufferGeometry[] = [], mats: THREE.Material[] = [], r = d.size, h = d.height, c = d.color;
    const parts = [new THREE.Group(), new THREE.Group()];
    let parent = root, leaves: THREE.Group | undefined;
    // Keep the original material and shape together, whether attached or flying.
    const loose = (side: number, draw: () => void) => { parent = parts[side < 0 ? 0 : 1]; draw(); parent = root; };
    const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, turn = 0, lean = 0, tip = 0) => { const mesh = new THREE.Mesh(g, m); mesh.position.set(x, y, z); mesh.rotation.set(tip, turn, lean); parent.add(mesh); return mesh; };
    const mine = <G extends THREE.BufferGeometry>(g: G) => { geos.push(g); return g; };
    if (d.look === "crate") {
      const s = r * 1.62, b = Math.min(s, h) * 0.15, wood = surface("wood", { color: c, second: shade(c, -0.25), own: true, size: 0.24, wear: 1 }), frame = surface("wood", { color: shade(c, 0.28), second: shade(c, 0.05), own: true, size: 0.3, wear: 1 }), iron = surface("metal", { color: "#4b4f66", own: true, size: 3, wear: 1 }), a = (s - b) / 2;
      add(bevel(s - b * 1.1, h - b * 0.8, s - b * 1.1, 0.03), wood, 0, h / 2, 0);
      for (const u of [-1, 1]) for (const v of [-1, 1]) {
        add(bevel(b, h, b, 0.03), frame, u * a, h / 2, v * a); add(bevel(s - b * 2, b, b, 0.03), frame, 0, h / 2 + (u * (h - b)) / 2, v * a); add(bevel(b, b, s - b * 2, 0.03), frame, v * a, h / 2 + (u * (h - b)) / 2, 0);
        for (const y of [0.09, h - 0.09]) add(bevel(b * 1.5, 0.2, b * 1.5, 0.03), iron, u * a, y, v * a);
      }
      const long = (s - b) * 1.25; for (const v of [-1, 1]) { add(bevel(long * 0.92, b * 0.85, b * 0.6, 0.03), frame, 0, h / 2, v * a, 0, v * Math.atan2(h - b, s - b)); add(bevel(b * 0.6, b * 0.85, long * 0.92, 0.03), frame, v * a, h / 2, 0, 0, 0, v * Math.atan2(h - b, s - b)); }
      for (const side of [-1, 1]) loose(side, () => {
        const mid = side * long / (4 * Math.SQRT2);
        add(bevel(long / 2, b * 0.5, b, 0.03), frame, mid, h - b * 0.3, -mid, Math.PI / 4);
      });
    } else if (d.look === "barrel") {
      const tin = surface("metal", { color: c, second: shade(c, -0.2), own: true, size: 4, wear: 1, rough: 0.42 }), dark = surface("metal", { color: "#3a3d52", own: true, size: 4, wear: 1 }), light = solid({ color: "#ffd24a", emissive: "#ff9a1a", emissiveIntensity: 1.5, roughness: 0.4 }); mats.push(light);
      add(puck(r * 0.92, h * 0.94, 0.06, 22), tin, 0, h * 0.5, 0);
      for (const y of [0.06, 0.34, 0.66, 0.94]) add(puck(r, h * 0.09, 0.03, 22), dark, 0, h * y, 0);
      add(puck(r * 0.95, h * 0.18, 0.02, 22), light, 0, h * 0.5, 0); add(puck(r * 0.76, 0.05, 0.02, 20), tin, 0, h, 0);
      for (const side of [-1, 1]) loose(side, () => add(puck(r * 0.18, 0.12, 0.03, 12), light, r * side * 0.54, h + 0.05, 0));
      // A flame, so that everybody knows what happens.
      const f = new THREE.Shape(); f.moveTo(0, 0.34); f.quadraticCurveTo(0.27, 0.02, 0.15, -0.22); f.quadraticCurveTo(0, -0.36, -0.15, -0.22); f.quadraticCurveTo(-0.27, -0.02, -0.08, 0.06); f.quadraticCurveTo(-0.05, 0.2, 0, 0.34); add(mine(new THREE.ExtrudeGeometry(f, { depth: 0.04, bevelEnabled: false }).rotateX(-Math.PI / 2)), light, -r * 0.12, h + 0.02, 0.06).scale.setScalar(r * 1.35);
    } else if (d.look === "rock") {
      const m = surface("dirt", { color: shade(c, 0.12), second: shade(c, -0.12), own: true, relief: 1.2, wear: 0.4 }), lichen = surface("grass", { color: shade(c, 0.32), own: true });
      const big = add(mine(cut(new THREE.IcosahedronGeometry(1, 1), 0.34, 3)), m, 0, h * 0.4, 0); big.scale.set(r * 1.06, h * 0.7, r);
      for (const [x, z, s, k] of [[0.68, 0.5, 0.44, 5], [-0.62, 0.62, 0.34, 7], [0.3, -0.78, 0.36, 9]]) {
        const stone = () => add(mine(cut(new THREE.IcosahedronGeometry(1, 1), 0.4, k)), m, r * x, h * s * 0.42, r * z, k).scale.setScalar(r * s);
        if (z > 0) loose(x, stone); else stone();
      }
      add(mine(cut(new THREE.IcosahedronGeometry(1, 1), 0.3, 12)), lichen, -r * 0.15, h * 0.93, -r * 0.05).scale.set(r * 0.5, h * 0.14, r * 0.45);
    } else if (d.look === "desk") {
      // A chair in front of it fills the place that nobody can walk on.
      const top = surface("wood", { color: c, second: shade(c, -0.15), own: true, size: 0.3, wear: 0.8 }), steel = surface("metal", { color: "#565d86", own: true, size: 3, wear: 1 }), dark = surface("metal", { color: "#23273f", own: true, size: 3, wear: 0.6 }), cloth = surface("fabric", { color: "#d6536d", second: "#a83a58", own: true }), screen = new THREE.MeshBasicMaterial({ color: new THREE.Color("#5fe0ff").multiplyScalar(1.25) }), code = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffffff").multiplyScalar(1.6) }), w = r * 1.86; mats.push(screen, code);
      add(bevel(w, 0.1, r * 1.02, 0.035), top, 0, h * 0.72, -r * 0.3); add(bevel(w * 0.96, h * 0.4, 0.07, 0.02), steel, 0, h * 0.46, -r * 0.68); add(bevel(w * 0.3, h * 0.62, r * 0.86, 0.04), steel, -w * 0.32, h * 0.35, -r * 0.3); for (const y of [0.22, 0.42, 0.6]) add(bevel(w * 0.22, 0.035, 0.05, 0.012), dark, -w * 0.32, h * y, r * 0.14); add(bevel(0.09, h * 0.7, r * 0.84, 0.02), steel, w * 0.45, h * 0.35, -r * 0.3);
      for (const [x, a, s] of [[-0.16, 0.16, 1], [0.27, -0.2, 0.86]]) loose(x, () => {
        const u = w * x, o = r * -0.42;
        add(puck(0.16, 0.04, 0.012, 14), dark, u, h * 0.8, o); add(bevel(0.06, 0.2, 0.05, 0.015), dark, u, h * 0.9, o); add(bevel(0.66 * s, 0.42 * s, 0.07, 0.025), dark, u, h * 1.12, o, a); add(bevel(0.58 * s, 0.34 * s, 0.03, 0.01), screen, u + Math.sin(a) * 0.035, h * 1.12, o + 0.035, a); for (let i = 0; i < 4; i++) add(bevel((0.12 + ((i * 7) % 4) * 0.08) * s, 0.026, 0.02, 0.006), code, u - 0.13 * s + ((i * 7) % 4) * 0.035 * s, h * 1.12 + (0.11 - i * 0.07) * s, o + 0.056, a);
      });
      add(bevel(0.5, 0.03, 0.17, 0.012), dark, 0, h * 0.8, r * 0.02); add(puck(0.065, 0.13, 0.015, 12), cloth, w * 0.4, h * 0.84, 0); add(bevel(0.3, 0.02, 0.22, 0.006), code, -w * 0.38, h * 0.79, -r * 0.06, 0.3);
      add(puck(0.27, 0.05, 0.02, 5), dark, 0.05, 0.05, r * 0.6); add(puck(0.05, h * 0.38, 0.01, 8), steel, 0.05, h * 0.25, r * 0.6); add(bevel(0.5, 0.11, 0.46, 0.05), cloth, 0.05, h * 0.47, r * 0.58, 0.2); add(bevel(0.48, 0.44, 0.1, 0.045), cloth, 0.09, h * 0.8, r * 0.83, 0.2);
    } else if (d.look === "plant") {
      const pot = surface("paint", { color: "#f1ece4", second: "#cfc6d6", own: true, wear: 0.6 }), band = surface("metal", { color: "#e2aa3e", own: true, size: 4, wear: 1 }), soil = surface("dirt", { color: "#4a3328", own: true }), leaf = solid({ color: c, roughness: 0.6, side: THREE.DoubleSide }), young = solid({ color: shade(c, 0.35), roughness: 0.6, side: THREE.DoubleSide }), rnd = dice(6); mats.push(leaf, young);
      add(puck(r * 0.74, 0.58, 0.05, 18, r * 0.56), pot, 0, 0.29, 0); add(puck(r * 0.79, 0.1, 0.03, 18), pot, 0, 0.56, 0); add(puck(r * 0.71, 0.06, 0.02, 18), band, 0, 0.38, 0); add(puck(r * 0.68, 0.06, 0.02, 16), soil, 0, 0.6, 0);
      for (let i = 0; i < 19; i++) { const long = (i < 7 ? 1.25 : 0.95) * (h - 0.35) * (0.8 + rnd() * 0.35), g = mine(new THREE.PlaneGeometry(0.44, long, 2, 7).translate(0, long / 2, 0)), p = g.attributes.position, out = i < 7 ? 0.25 + rnd() * 0.25 : 0.75 + rnd() * 0.45; for (let k = 0; k < p.count; k++) { const u = p.getY(k) / long, side = p.getX(k) * Math.sin(Math.PI * Math.min(1, 0.1 + u * 0.94)) * 1.05, bend = u * u * out; p.setXYZ(k, side, long * (u * 0.92 - bend * u * 0.42), bend * long * 0.85 + Math.abs(side) * 0.45); } g.computeVertexNormals();
        const turn = i * 2.4 + rnd() * 0.4, frond = () => add(g, i % 3 ? leaf : young, 0, 0.58, 0, turn);
        if (i >= 13) loose(Math.sin(turn), frond); else frond();
      }
    } else if (d.look === "server") {
      const shell = surface("metal", { color: c, second: shade(c, -0.2), own: true, size: 2, wear: 0.8 }), dark = surface("metal", { color: "#1b1f36", own: true, size: 3, wear: 0.4 }), on = [["#4dffb0", 2], ["#ffb03a", 2], ["#58c8ff", 2]].map(([k, v]) => { const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(k as string).multiplyScalar(software ? 1 : (v as number)) }); mats.push(m); return m; }), w = r * 1.66, rnd = dice(9);
      add(bevel(w, h, w * 0.94, 0.06), shell, 0, h / 2, 0); add(bevel(w * 1.05, 0.12, w, 0.04), dark, 0, 0.06, 0); add(bevel(w * 1.03, 0.1, w * 0.98, 0.04), dark, 0, h, 0); add(bevel(w * 0.84, h * 0.82, 0.06, 0.03), dark, 0, h * 0.5, w * 0.46);
      for (let i = 0; i < 6; i++) { const y = h * (0.17 + i * 0.132); add(bevel(w * 0.76, h * 0.095, 0.05, 0.02), shell, 0, y, w * 0.485); for (let k = 0; k < 5; k++) if (rnd() < 0.78) add(bevel(0.06, 0.05, 0.03, 0.01), on[Math.floor(rnd() * 3)], w * (-0.3 + k * 0.08), y, w * 0.51); add(bevel(w * 0.24, 0.025, 0.03, 0.01), dark, w * 0.2, y, w * 0.51); }
      for (const s of [-1, 1]) loose(s, () => { add(puck(w * 0.17, 0.05, 0.02, 20), shell, s * w * 0.22, h + 0.06, 0); for (let i = 0; i < 3; i++) add(bevel(w * 0.28, 0.02, 0.05, 0.008), dark, s * w * 0.22, h + 0.09, 0, i * 1.047 + 0.3); });
    } else if (d.look === "pillar") {
      const stone = surface("plaster", { color: c, second: shade(c, -0.18), own: true, wear: 1 }), base = surface("plaster", { color: shade(c, -0.12), own: true, wear: 1 }), gold = surface("metal", { color: "#e2aa3e", own: true, size: 4, wear: 1 }), k = r / 1.02;
      add(puck(k, h * 0.09, 0.05, 8), base, 0, h * 0.045, 0); add(puck(k * 0.88, h * 0.08, 0.05, 8), base, 0, h * 0.13, 0); add(puck(k * 0.7, h * 0.66, 0.03, 14, k * 0.78), stone, 0, h * 0.5, 0);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * 6.283;
        const flute = () => add(bevel(0.09, h * 0.6, 0.09, 0.03), stone, Math.cos(a) * k * 0.75, h * 0.5, Math.sin(a) * k * 0.75, -a);
        if (i === 1 || i === 4) loose(Math.cos(a), flute); else flute();
      }
      for (const y of [0.2, 0.8]) add(puck(k * 0.86, h * 0.045, 0.03, 20), gold, 0, h * y, 0);
      add(puck(k, h * 0.1, 0.05, 8), base, 0, h * 0.89, 0); add(puck(k * 0.8, h * 0.07, 0.04, 8), stone, 0, h * 0.965, 0); add(puck(k * 0.4, h * 0.05, 0.03, 8), gold, 0, h * 1.01, 0);
    } else {
      const leaf = trees("hedge", [{ x: 0, z: 0, size: 1, turn: 0 }], { dark: shade(c, -0.25), light: shade(c, 0.4) }, 0.7, 4), box = new THREE.Box3(), pot = surface("wood", { color: "#8a5f3e", own: true, size: 0.2, wear: 1 });
      leaf.traverse((o) => { if (o instanceof THREE.InstancedMesh) { o.geometry.computeBoundingBox(); box.union(o.geometry.boundingBox!); } });
      const s = box.getSize(new THREE.Vector3()); leaf.scale.set((r * 1.85) / s.x, (h * 1.02) / s.y, (r * 1.85) / s.z); leaf.position.y = 0.05 - box.min.y * leaf.scale.y;
      leaves = leaf;
      for (const v of [-1, 1]) {
        add(bevel(r * 1.7, 0.2, 0.1, 0.02), pot, 0, 0.1, v * r * 0.82);
        loose(v, () => add(bevel(0.1, 0.2, r * 1.7, 0.02), pot, v * r * 0.82, 0.1, 0));
      }
    }
    const free = [root, ...parts].map((group) => fuse(group, () => true));
    root.traverse((o) => { if (o instanceof THREE.Mesh) { o.frustumCulled = true; o.receiveShadow = true; } });
    for (const g of geos) g.dispose();
    // Hedges already contain instanced leaves, so they keep their original group.
    if (leaves) root.add(leaves);
    return {
      root, body: leaves ? null : new Copies(this.scene, root), parts: parts.map((p) => new Copies(this.scene, p)),
      free: () => { for (const done of free) done(); leaves?.userData.free?.(); for (const m of mats) m.dispose(); },
    };
  }

  /** The giant star. */
  star(): { obj: THREE.Group; dispose(): void } {
    const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283 + Math.PI / 2, r = i % 2 ? 0.36 : 0.72; s[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); }
    const g = new THREE.ExtrudeGeometry(s, { depth: 0.2, bevelEnabled: true, bevelSize: 0.1, bevelThickness: 0.1, bevelSegments: 3 }).translate(0, 0, -0.1), m = solid({ color: "#ffd02e", emissive: "#ff9a00", emissiveIntensity: 0.75, roughness: 0.25, metalness: 0.25 }), e = new THREE.SphereGeometry(1, 12, 10), dark = solid({ color: "#2a1c10", roughness: 0.3 }), obj = new THREE.Group(), body = new THREE.Mesh(g, m); body.castShadow = true; obj.add(body);
    for (const z of [-1, 1]) for (const x of [-1, 1]) { const eye = new THREE.Mesh(e, dark); eye.scale.set(0.055, 0.12, 0.04); eye.position.set(x * 0.15, 0.04, z * 0.2); obj.add(eye); }
    return { obj, dispose() { g.dispose(); e.dispose(); m.dispose(); dark.dispose(); } };
  }

  make(d: ObstacleDef, chipped: number): ObstacleProp {
    const key = modelKey(d);
    let model = this.models.get(key);
    if (!model) this.models.set(key, (model = this.build(d)));
    const obj = new THREE.Group(), inner = model.body ? new THREE.Object3D() : model.root.clone(), me = { obj, inner, model, chipped };
    if (!model.body) obj.add(inner);
    this.live.add(me);
    return {
      obj,
      chip: (next) => {
        const lost = next & ~me.chipped;
        me.chipped = next;
        if (lost && obj.visible) this.fittings.release(me.model.parts, lost, obj, d.look === "plant");
        return !!lost;
      },
      set(grow, health, shake) {
        // It pops up a little too big, and leans over when it is nearly broken.
        const g = grow < 1 ? 1 - (1 - grow) ** 3 + Math.sin(grow * Math.PI) * 0.22 : 1, s = Math.max(0.01, g);
        inner.scale.set(s * (1 + shake * 0.08), s * (1 - shake * 0.1), s * (1 + shake * 0.08)); inner.rotation.z = (1 - health) * 0.09 + Math.sin(shake * 20) * shake * 0.07; inner.rotation.x = -(1 - health) * 0.05;
      },
      // The model is shared, so it is only freed together with everything else.
      dispose: () => { this.live.delete(me); },
    };
  }
  /** A direct smash can arrive before the first chip or after the obstacle has gone. */
  smash(d: ObstacleDef, x: number, y: number, height: number, chipped: number): void {
    const model = this.models.get(modelKey(d));
    if (!model) return;
    // A hit and a smash can share one server update. Eject everything still visible
    // and hide the original even if its floor drops away in the same frame.
    for (const v of this.live) if (v.model === model && Math.abs(v.obj.position.x - x) < 0.001 && Math.abs(v.obj.position.z - y) < 0.001) {
      if (!v.obj.visible) return;
      v.obj.visible = false;
      this.fittings.release(model.parts, 3 & ~v.chipped, v.obj, d.look === "plant");
      return;
    }
    if (chipped === 3) return;
    const at = new THREE.Object3D();
    at.position.set(x, height, y); at.rotation.y = obstacleTurn(d.look, x, y);
    this.fittings.release(model.parts, 3 & ~chipped, at, d.look === "plant");
  }

  /** Call once per frame, after everything has its place. Only what is within `reach` of the middle of the picture. */
  draw(x: number, z: number, reach: number, dt: number): void {
    for (const { obj, inner, model, chipped } of this.live) {
      if (!obj.visible || Math.abs(obj.position.x - x) > reach || Math.abs(obj.position.z - z) > reach) continue;
      obj.updateMatrix(); inner.updateMatrix();
      this.m.multiplyMatrices(obj.matrix, inner.matrix);
      model.body?.add(this.m);
      for (let i = 0; i < model.parts.length; i++) if (!(chipped & (1 << i))) model.parts[i].add(this.m);
    }
    this.fittings.update(dt);
    for (const { body, parts } of this.models.values()) {
      body?.draw();
      for (const part of parts) part.draw();
    }
  }

  /** A round bomb with a face, a cap and a fuse that burns. */
  bomb(color: string, w: WeaponDef | undefined): BombProp {
    const obj = new THREE.Group(), body = new THREE.Group(), r = BOMB_R * 1.75 * (w?.size ?? 1), shell = solid({ color: "#2a2d42", roughness: 0.22, metalness: 0.5 }), band = solid({ color, emissive: color, emissiveIntensity: 0.7, roughness: 0.4 }), light = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb03a").multiplyScalar(2.6) }), geos = [new THREE.SphereGeometry(1, 22, 16), new THREE.TorusGeometry(1.0, 0.13, 8, 30), new THREE.SphereGeometry(0.2, 8, 6)];
    const put = (g: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const v = new THREE.Mesh(g, m); v.position.set(x, y, z); body.add(v); return v; };
    put(geos[0], shell, 0, 0, 0); put(geos[1], band, 0, 0, 0).rotation.x = Math.PI / 2; put(puck(0.36, 0.3, 0.05, 14), band, 0, 1.02, 0); put(puck(0.06, 0.45, 0.02, 6), band, 0.06, 1.3, 0).rotation.z = -0.4; put(geos[2], light, 0.17, 1.55, 0);
    const free = fuse(body, (m) => m === shell), spin = Math.random() * 6; for (const g of geos) g.dispose(); obj.add(body);
    return {
      obj,
      set(height, left) {
        const beat = Math.sin(performance.now() * (left < 0.4 ? 0.06 : 0.022)), swell = left < 0.35 ? 1 + (0.35 - left) * 1.1 : 1;
        body.position.y = height + r * 0.55; body.rotation.set(spin + left * 7, 0, left * 5); body.scale.setScalar(r * swell * (1 + beat * 0.04)); (shell as THREE.MeshStandardMaterial).emissive.set("#ff2a10").multiplyScalar(beat > 0 ? 0.9 : 0.05);
      },
      dispose() { free(); retire("bomb shell", shell); retire("bomb band", band); retire("bomb light", light); },
    };
  }

  /** A shield of light between two posts, that turns brighter where it is hit. */
  shield(color: string, length: number): Prop {
    const obj = new THREE.Group(), free: (() => void)[] = [], glass = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, uniforms: { c: { value: new THREE.Color(color) }, k: { value: new THREE.Vector3(1, 0, 0) } },
      vertexShader: "varying vec3 p; void main() { p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 p; uniform vec3 c, k; void main() { vec2 q = vec2(p.z, p.y) * 3.2, r = vec2(1., 1.732), a = mod(q, r) - r * .5, b = mod(q - r * .5, r) - r * .5, g = dot(a, a) < dot(b, b) ? a : b; g = abs(g); float d = .5 - max(g.x, dot(g, vec2(.5, .866))), line = smoothstep(.09, .02, d), up = smoothstep(.0, 1.1, p.y); float run = smoothstep(.12, .0, abs(fract(p.y * .8 - k.z) - .5)); float a2 = (.24 + .5 * line + .22 * up + run * .2 + k.y * .8) * (.45 + .55 * k.x); gl_FragColor = vec4(mix(c, vec3(1.), line * .35 + k.y * .6) * (1. + line * 1.3 + k.y * 2.) * a2, a2 * .55);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
    const pane = new THREE.BoxGeometry(0.14, 1.08, length - 0.3), mesh = new THREE.Mesh(pane, glass); mesh.position.y = 0.6; mesh.renderOrder = 5;
    const edge = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color("#fff"), 0.25).multiplyScalar(1.9) }), post = surface("metal", { color: "#4a5078", own: true, size: 3, wear: 1 }), frame = new THREE.Group();
    const put = (g: THREE.BufferGeometry, m: THREE.Material, y: number, z: number) => { const v = new THREE.Mesh(g, m); v.position.set(0, y, z); frame.add(v); };
    put(bevel(0.16, 0.07, length - 0.3, 0.02), edge, 1.16, 0); put(bevel(0.42, 0.12, length, 0.04), post, 0.06, 0); for (const s of [-1, 1]) { const z = s * (length / 2 - 0.14); put(bevel(0.36, 1.24, 0.3, 0.07), post, 0.62, z); put(bevel(0.4, 0.09, 0.34, 0.03), edge, 0.95, z); put(bevel(0.26, 0.12, 0.2, 0.04), edge, 1.28, z); }
    free.push(fuse(frame, (m) => m === post)); obj.add(frame, mesh);
    let t = 0;
    return {
      obj,
      set(grow, health, shake, blink) { t += 0.012; const g = grow < 1 ? grow + Math.sin(grow * Math.PI) * 0.25 : 1; obj.scale.y = Math.max(0.01, g * (0.75 + 0.25 * health)); mesh.position.x = (Math.random() - 0.5) * 0.12 * shake; (glass.uniforms.k.value as THREE.Vector3).set(blink ? 0.1 : 0.4 + health * 0.6, shake, t); },
      dispose() { for (const f of free) f(); pane.dispose(); retire("shield glass", glass); retire("shield edge", edge); },
    };
  }

  /** A little rocket, that flies with its nose along x. */
  private rocketModel: { root: THREE.Group; free(): void } | null = null;
  rocket(color: string, size: number): THREE.Object3D {
    if (!this.rocketModel) {
      const root = new THREE.Group(), body = surface("paint", { color: "#f4f1ff", own: true, wear: 0.4 }), dark = surface("metal", { color: "#50567c", own: true, size: 3 }), red = solid({ color, roughness: 0.35, emissive: color, emissiveIntensity: 0.5 }), fire = new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffb347").multiplyScalar(3) });
      const add = (g: THREE.BufferGeometry, m: THREE.Material, x: number) => { const v = new THREE.Mesh(g, m); v.position.x = x; v.rotation.z = -Math.PI / 2; root.add(v); return v; }, cone = new THREE.ConeGeometry(0.2, 0.36, 14), flame = new THREE.ConeGeometry(0.15, 0.7, 10);
      add(puck(0.2, 0.62, 0.04, 14), body, 0); add(cone, red, 0.48); add(puck(0.16, 0.14, 0.03, 12), dark, -0.36); add(flame, fire, -0.76).rotation.z = Math.PI / 2; for (let i = 0; i < 3; i++) { const f = add(bevel(0.3, 0.05, 0.26, 0.02), red, -0.28); f.rotation.set((i / 3) * 6.283, 0, 0); f.position.set(-0.28, Math.cos((i / 3) * 6.283) * 0.24, Math.sin((i / 3) * 6.283) * 0.24); f.rotation.x += Math.PI / 2; }
      const done = fuse(root, (m) => m !== fire); cone.dispose(); flame.dispose(); this.rocketModel = { root, free: () => { done(); red.dispose(); fire.dispose(); } };
    }
    const o = this.rocketModel.root.clone(); o.scale.setScalar(0.62 + size * 0.36); return o;
  }
  dispose(): void { for (const m of this.models.values()) { m.body?.dispose(); for (const part of m.parts) part.dispose(); m.free(); } this.models.clear(); this.live.clear(); this.fittings.clear(); this.rocketModel?.free(); }
}

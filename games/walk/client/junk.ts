import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { bevel } from "../../../core/client/surface.ts";

interface Bit { kind: number; x: number; y: number; h: number; vx: number; vy: number; vh: number; a: number; b: number; va: number; vb: number; age: number; size: number; color: THREE.Color }
const MOST = 24, SOCKS = ["#ef476f", "#2ec4b6", "#ffd34d", "#8f6bff", "#fff1d6"], BAGS = ["#2ec4b6", "#ff9f1c", "#8f6bff", "#ef6f9a"];
const tint = (g: THREE.BufferGeometry, color: string) => { const c = new THREE.Color(color), n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute("color", new THREE.BufferAttribute(a, 3)); for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k); return g.index ? g.toNonIndexed() : g; };
const ball = (color: string, x: number, y: number, z: number, sx: number, sy = sx, sz = sx) => tint(new THREE.SphereGeometry(1, 12, 9).scale(sx, sy, sz).translate(x, y, z), color);
/** What people pack: socks, and always a duck. And the bags from the rack. */
const SHAPES = [
  () => mergeGeometries([tint(new THREE.CapsuleGeometry(0.085, 0.24, 3, 10).translate(0, 0.14, 0), "#ffffff"), tint(new THREE.CapsuleGeometry(0.085, 0.16, 3, 10).rotateZ(Math.PI / 2 - 0.2).translate(0.1, 0, 0), "#ffffff"), tint(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 10).translate(0, 0.32, 0), "#fff1d6")]),
  () => mergeGeometries([ball("#ffd21f", 0, 0, 0, 0.23, 0.17, 0.18), ball("#ffd21f", 0.13, 0.21, 0, 0.135), ball("#ffd21f", -0.22, 0.08, 0, 0.08, 0.06, 0.07), ball("#ff7a1a", 0.29, 0.19, 0, 0.09, 0.035, 0.07), ball("#221826", 0.23, 0.26, 0.07, 0.024), ball("#221826", 0.23, 0.26, -0.07, 0.024)]),
  () => mergeGeometries([tint(bevel(0.5, 0.36, 0.3, 0.08).clone(), "#ffffff"), tint(bevel(0.52, 0.05, 0.32, 0.02).clone().translate(0, 0.02, 0), "#fff1d6"), tint(bevel(0.18, 0.05, 0.06, 0.02).clone().translate(0, 0.21, 0), "#3a2c33")]),
];

/** Small things that fly through the bus, bounce, and are gone. Three draw calls, and none when there is nothing. */
export class Junk {
  private list: Bit[] = []; private meshes: THREE.InstancedMesh[]; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private at = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(deck: THREE.Object3D) { this.meshes = SHAPES.map((make) => { const o = new THREE.InstancedMesh(make()!, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }), MOST); o.visible = false; o.count = 0; o.frustumCulled = false; o.userData.hero = true; for (let i = 0; i < MOST; i++) o.setColorAt(i, WHITE); deck.add(o); return o; }); }
  private add(kind: number, x: number, y: number, h: number, vx: number, vy: number, vh: number, color: THREE.Color, size: number): void { this.list.push({ kind, x, y, h, vx, vy, vh, a: Math.random() * 6, b: Math.random() * 6, va: (Math.random() - 0.5) * 22, vb: (Math.random() - 0.5) * 22, age: 0, size, color }); if (this.list.length > MOST) this.list.shift(); }
  /** A suitcase hits somebody and opens. `a` is the way it flew. */
  burst(x: number, y: number, a: number): void { for (let i = 0; i < 7; i++) { const w = a + (Math.random() - 0.5) * 3.4, v = 2 + Math.random() * 4; this.add(i ? 0 : 1, x, y, 1.1, Math.cos(w) * v, Math.sin(w) * v, 4.5 + Math.random() * 3.5, i ? new THREE.Color(SOCKS[(i + Math.floor(x * 7) + 50) % SOCKS.length]) : WHITE, i ? 1.4 : 2.1); } }
  /** The rack along the far side can't hold it all. */
  rain(long: number, wide: number, way: number, power: number): void { for (let i = 0; i < 1 + Math.round(power * 3); i++) this.add(2, (Math.random() - 0.5) * (long - 3), -wide / 2 + 0.3, 2, (Math.random() - 0.5) * 2, way > 0 ? 3.5 + Math.random() * 3 : 1 + Math.random(), 2 + Math.random() * 2, new THREE.Color(BAGS[Math.floor(Math.random() * BAGS.length)]), 1.15); }
  update(dt: number, long: number, wide: number, lean: number, brake: boolean): void {
    if (!this.list.length) { for (const o of this.meshes) if (o.visible) { o.visible = false; o.count = 0; } return; }
    const n = [0, 0, 0];
    this.list = this.list.filter((p) => p.age < 2.3 && p.h > -1.4);
    for (const p of this.list) {
      p.age += dt; p.vh -= 19 * dt; p.x += p.vx * dt; p.y += p.vy * dt; p.h += p.vh * dt; const on = Math.abs(p.x) < long / 2 + 0.2 && Math.abs(p.y) < wide / 2 + 0.1, low = 0.14 * p.size;
      if (on && p.h < low) { p.h = low; if (p.vh < -2) { p.vh *= -0.42; p.va *= 0.6; p.vb *= 0.6; } else { p.vh = 0; p.va = p.vb = 0; const k = Math.exp(-5 * dt); p.vx *= k; p.vy *= k; if (brake) p.vx += 16 * dt; else p.vy += lean * 24 * dt; } }
      p.a += p.va * dt; p.b += p.vb * dt; const o = this.meshes[p.kind], i = n[p.kind]++, s = p.size * Math.min(1, p.age * 14, (2.3 - p.age) * 5); o.setMatrixAt(i, this.m.compose(this.at.set(p.x, p.h, p.y), this.q.setFromEuler(this.e.set(p.a, p.b, p.a * 0.6)), this.s.setScalar(Math.max(0.001, s)))); o.setColorAt(i, p.color);
    }
    this.meshes.forEach((o, i) => { o.count = n[i]; o.visible = n[i] > 0; o.instanceMatrix.needsUpdate = true; if (o.instanceColor) o.instanceColor.needsUpdate = true; });
  }
}
const WHITE = new THREE.Color("#ffffff");

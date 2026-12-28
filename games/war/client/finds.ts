import * as THREE from "three";
import { TeapotGeometry } from "three/examples/jsm/geometries/TeapotGeometry.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "../../../core/client/device.ts";
import { cruiser, lamps } from "./hulls.ts";

/** Small things to find while you fly. They are only fun: the war never hears about them. */
export interface Find { id: string; text: string; at: THREE.Vector3; r: number }
const random = (seed: number) => { let s = (seed * 48271) % 2147483647 || 1; return () => ((s = (s * 16807) % 2147483647) - 1) / 2147483646; };
const paint = (g: THREE.BufferGeometry, f: (p: THREE.Vector3) => THREE.Color): THREE.BufferGeometry => { const n = g.index ? g.toNonIndexed() : g, v = n.getAttribute("position"), a = new Float32Array(v.count * 3), p = new THREE.Vector3(); for (let i = 0; i < v.count; i++) f(p.fromBufferAttribute(v, i)).toArray(a, i * 3); n.deleteAttribute("uv"); n.setAttribute("color", new THREE.BufferAttribute(a, 3)); return n; };

/** A whale as long as three planets are wide, with a belly full of stars. */
function whale(): { obj: THREE.Group; t: { value: number } } {
  const t = { value: 0 }, dark = new THREE.Color("#2b3f9c"), pale = new THREE.Color("#a9c6ff"), c = new THREE.Color(), obj = new THREE.Group();
  const body = new THREE.SphereGeometry(1, 48, 30).rotateX(Math.PI / 2), v = body.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < v.count; i++) { const x = v.getX(i), y = v.getY(i), z = v.getZ(i), back = Math.max(0, -z), thin = 1 - 0.86 * back ** 1.5, head = z > 0 ? 1 + 0.12 * Math.sin(z * 3) : 1; v.setXYZ(i, x * 1.75 * thin * head, y * (y < 0 ? 1.7 : 1.45) * thin * head + back * back * 0.5, z * (z < 0 ? 6.6 : 4.4)); }
  body.computeVertexNormals();
  const flat = (pts: [number, number][], thick: number) => { const s = new THREE.Shape(); s.moveTo(...pts[0]); s.bezierCurveTo(...pts[1], ...pts[2], ...pts[3]); s.bezierCurveTo(...pts[4], ...pts[5], ...pts[0]); return new THREE.ExtrudeGeometry(s, { depth: thick, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 2, curveSegments: 10 }).rotateX(Math.PI / 2); };
  const parts = [paint(body, (p) => c.copy(dark).lerp(pale, THREE.MathUtils.smoothstep(-p.y + 0.12 * Math.sin(p.z * 5), 0.25, 0.75)))];
  for (const s of [-1, 1]) {
    parts.push(paint(flat([[0, 0], [1.2, 0.5], [2.6, 0.1], [3, -1], [1.9, -0.6], [0.8, -0.5]], 0.14).scale(s, 1, 1).translate(0, 0.62, -6.2), () => c.copy(dark)));
    parts.push(paint(flat([[0, 0.5], [1.4, 0.4], [2.7, -0.6], [3.1, -2], [2, -1.4], [0.8, -0.8]], 0.16).rotateZ(-s * 0.35).scale(s, 1, 1).translate(s * 1.3, -0.75, 1.5), () => c.copy(dark).lerp(pale, 0.15)));
  }
  const bend = (m: THREE.Material) => { m.onBeforeCompile = (o) => { o.uniforms.t = t; o.vertexShader = `uniform float t;\n${o.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\ntransformed.y += sin(position.z * .38 - t * 1.25) * (.12 + .035 * (position.z - 4.) * (position.z - 4.) * .35); transformed.y += sin(t * 1.25 + .6) * max(0., abs(position.x) - 1.4) * .3;")}`; }; return m; };
  const eyes: THREE.BufferGeometry[] = [], rnd = random(8);
  for (const s of [-1, 1]) { eyes.push(paint(new THREE.SphereGeometry(0.16, 12, 8).translate(s * 1.5, -0.05, 2.7), () => c.set("#fff3c4"))); }
  for (let i = 0; i < 46; i++) { const z = 3 - rnd() * 8, a = (rnd() - 0.5) * 2.2, w = 1.72 * (1 - 0.86 * Math.max(0, -z / 6.6) ** 1.5) * Math.sqrt(Math.max(0.1, 1 - (z > 0 ? z / 4.4 : z / 6.6) ** 2)); eyes.push(paint(new THREE.SphereGeometry(0.035 + 0.05 * rnd(), 6, 4).translate(Math.sin(a) * w * 1.03, Math.cos(a) * w * 0.86 + (z < 0 ? (z / 6.6) ** 2 * 0.5 : 0), z), () => c.set(i % 3 ? "#9fe8ff" : "#ffd9ff").multiplyScalar(1.8))); }
  obj.add(new THREE.Mesh(mergeGeometries(parts.map((g) => { for (const k of Object.keys(g.attributes)) if (!["position", "normal", "color"].includes(k)) g.deleteAttribute(k); return g; }))!, bend(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, emissive: "#101c5c", emissiveIntensity: 0.8 }))), new THREE.Mesh(mergeGeometries(eyes)!, bend(new THREE.MeshBasicMaterial({ vertexColors: true }))));
  return { obj, t };
}

export class Finds {
  readonly obj = new THREE.Group();
  readonly all: Find[] = [];
  private dust: THREE.InstancedMesh; private gems: { home: THREE.Vector3; p: THREE.Vector3; got: boolean; pull: boolean }[] = [];
  private big = whale(); private old = new THREE.Group(); private pot: THREE.Mesh;
  private key = ""; private o = new THREE.Object3D(); private a = new THREE.Vector3();
  constructor() {
    this.dust = new THREE.InstancedMesh(new THREE.OctahedronGeometry(0.2, 0).scale(1, 1.5, 1), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ffd36b").multiplyScalar(1.7) }), 150); this.dust.frustumCulled = false; this.dust.count = 0;
    const h = cruiser(), rust = new THREE.MeshStandardMaterial({ vertexColors: true, color: "#8a6a58", roughness: 0.85 });
    this.old.add(new THREE.Mesh(h.dyed, rust), new THREE.Mesh(h.rest, rust)); this.old.scale.setScalar(4.2); this.old.rotation.set(0.5, 2.1, 0.7); this.old.position.set(-68, -1, 38);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), lamps); lamp.geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array(lamp.geometry.getAttribute("position").count).fill([3, 0.5, 0.3]).flat(), 3)); lamp.position.set(0, 0.45, -0.4); lamp.name = "lamp"; this.old.add(lamp);
    this.pot = new THREE.Mesh(new TeapotGeometry(0.6, software ? 4 : 10), new THREE.MeshStandardMaterial({ color: "#f6f1e6", roughness: 0.18, metalness: 0.1 })); this.pot.position.set(22, 5, -57);
    this.obj.add(this.dust, this.big.obj, this.old, this.pot); this.obj.visible = false;
    this.all.push({ id: "whale", text: "A space whale. It says hello.", at: this.big.obj.position, r: 15 }, { id: "wreck", text: "An old wreck. The cookies are still good.", at: this.old.position, r: 9 }, { id: "teapot", text: "A teapot between the stars. So it is true.", at: this.pot.position, r: 6 });
  }
  /** New stardust, in rows over the planets and along the edge. The same for everybody. */
  lay(seed: number, places: { x: number; y: number; z: number; r: number }[]): void {
    const key = `${seed}/${places.length}`; if (key === this.key) return; this.key = key;
    const rnd = random(seed + 17); this.gems = [];
    const row = (n: number, f: (t: number, out: THREE.Vector3) => void) => { for (let i = 0; i < n && this.gems.length < 150; i++) { const p = new THREE.Vector3(); f(i / (n - 1), p); this.gems.push({ home: p, p: p.clone(), got: false, pull: false }); } };
    for (const o of places) if (rnd() < 0.45) { const a = rnd() * 6.283, r = o.r * 1.75; row(7, (t, p) => { const g = (t - 0.5) * 2.1; p.set(o.x + Math.cos(a) * Math.sin(g) * r, o.y + Math.cos(g) * r, o.z + Math.sin(a) * Math.sin(g) * r); }); }
    for (let k = 0; k < 7; k++) { const a = rnd() * 6.283, r = 26 + 44 * rnd(), w = (rnd() - 0.5) * 9; row(9, (t, p) => { const g = a + t * 22 / r; p.set(Math.cos(g) * (r + w * Math.sin(t * 3)), 1.3, Math.sin(g) * (r + w * Math.sin(t * 3))); }); }
  }
  /** Gives how much stardust you caught now. */
  update(dt: number, T: number, me: THREE.Vector3 | null): number {
    this.obj.visible = !!me;
    if (!me) return 0;
    // Everybody has the same clock, so everybody sees the whale in the same place.
    const w = (Date.now() / 1000) * 0.021, r = 70, b = this.big.obj; this.big.t.value = T;
    b.position.set(Math.cos(w) * r, 8.5 + 3 * Math.sin(w * 3), Math.sin(w) * r); b.rotation.set(0, Math.atan2(-Math.sin(w), Math.cos(w)), 0.08 * Math.sin(T * 0.4), "YXZ");
    this.pot.rotation.set(0.4, T * 0.4, 0.3); this.old.rotation.y += dt * 0.012; this.old.getObjectByName("lamp")!.visible = Math.sin(T * 4) > 0.4;
    let n = 0, got = 0;
    for (const g of this.gems) {
      if (g.got) continue;
      const d = g.p.distanceTo(me);
      if (d < 4.2) g.pull = true;
      if (g.pull) { g.p.lerp(me, 1 - Math.exp(-dt * (6 + 10 / Math.max(0.5, d)))); if (d < 0.9) { g.got = true; got++; continue; } }
      this.o.position.copy(g.p); this.o.position.y += Math.sin(T * 2 + g.home.x) * 0.12; this.o.rotation.y = T * 2 + g.home.z; this.o.scale.setScalar(1 + 0.15 * Math.sin(T * 5 + g.home.x * 3)); this.o.updateMatrix(); this.dust.setMatrixAt(n++, this.o.matrix);
    }
    this.dust.count = n; this.dust.instanceMatrix.needsUpdate = true;
    return got;
  }
}

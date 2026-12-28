import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { solid } from "../../../core/client/device.ts";

// Simple shapes in plain colours, put together to one. x is ahead, y is up and z is to the right.

type At = [x: number, y: number, z: number];
const E = new THREE.Euler(), Q = new THREE.Quaternion(), S = new THREE.Vector3(), P = new THREE.Vector3(), M = new THREE.Matrix4();

/** Collects shapes and makes one geometry of them. */
export class Mold {
  private parts: THREE.BufferGeometry[] = [];
  private c = new THREE.Color();
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: At = [0, 0, 0], turn: At = [0, 0, 0], size: At = [1, 1, 1]): this {
    const o = g.index ? g.toNonIndexed() : g.clone();
    for (const k of Object.keys(o.attributes)) if (k !== "position" && k !== "normal") o.deleteAttribute(k);
    o.applyMatrix4(M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), S.set(...size)));
    const n = o.getAttribute("position").count, rgb = new Float32Array(n * 3);
    this.c.set(color);
    for (let i = 0; i < n; i++) this.c.toArray(rgb, i * 3);
    o.setAttribute("color", new THREE.BufferAttribute(rgb, 3));
    this.parts.push(o);
    g.dispose();
    return this;
  }
  /** From corner to corner, with slanted edges. */
  box(color: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, edge = 0.08, turn: At = [0, 0, 0]): this { return this.add(chamfer(w, h, d, Math.min(edge, w / 3, h / 3, d / 3)), color, [x, y, z], turn); }
  /** Lies along x, stands along y or goes across along z. */
  tube(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, long: number, way: "x" | "y" | "z" = "y", sides = 14, r2 = r): this { return this.add(new THREE.CylinderGeometry(r2, r, long, sides), color, [x, y, z], way === "x" ? [0, 0, -Math.PI / 2] : way === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0]); }
  ball(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, size: At = [1, 1, 1], fine = 12): this { return this.add(new THREE.SphereGeometry(r, fine, Math.ceil(fine * 0.7)), color, [x, y, z], [0, 0, 0], size); }
  make(): THREE.BufferGeometry { const g = mergeGeometries(this.parts) ?? new THREE.BufferGeometry(); for (const p of this.parts) p.dispose(); this.parts = []; return g; }
}

/** A box with slanted edges: 44 triangles that catch the light. */
export function chamfer(w: number, h: number, d: number, e: number): THREE.BufferGeometry {
  const s = new THREE.Shape(), x = w / 2 - e, y = h / 2 - e;
  s.moveTo(-x, -y - e); s.lineTo(x, -y - e); s.lineTo(x + e, -y); s.lineTo(x + e, y); s.lineTo(x, y + e); s.lineTo(-x, y + e); s.lineTo(-x - e, y); s.lineTo(-x - e, -y);
  s.closePath();
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, d - e * 2), bevelEnabled: true, bevelThickness: e, bevelSize: 0.0001, bevelSegments: 1, bevelOffset: 0 });
  g.translate(0, 0, -(d - e * 2) / 2);
  // The ends get smaller, so that they have slanted edges too.
  const p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) if (Math.abs(Math.abs(p.getZ(i)) - d / 2) < 1e-4) { p.setX(i, p.getX(i) * ((w / 2 - e) / (w / 2))); p.setY(i, p.getY(i) * ((h / 2 - e) / (h / 2))); }
  g.computeVertexNormals();
  return g;
}

const mats = new Map<string, THREE.Material>();
/** The colours come from the shape. Shared, so never dispose of it. */
export function paint(o: THREE.MeshStandardMaterialParameters = {}): THREE.Material {
  const key = JSON.stringify(o);
  let m = mats.get(key);
  if (!m) mats.set(key, (m = solid({ vertexColors: true, roughness: 0.55, metalness: 0.05, ...o })));
  return m;
}
/** Light that does not need light. */
export function glowing(power = 1): THREE.Material {
  const key = `glow${power}`;
  let m = mats.get(key);
  if (!m) mats.set(key, (m = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(power, power, power) })));
  return m;
}

/** Many of the same shape in one draw call. Begin, put as many as you like, and end, every frame. */
export class Many {
  readonly mesh: THREE.InstancedMesh;
  private n = 0;
  private c = new THREE.Color();
  constructor(g: THREE.BufferGeometry, m: THREE.Material, max: number, shadow = true) {
    this.mesh = new THREE.InstancedMesh(g, m, max);
    this.mesh.castShadow = this.mesh.receiveShadow = shadow; this.mesh.frustumCulled = false; this.mesh.count = 0;
  }
  put(m: THREE.Matrix4, color?: THREE.ColorRepresentation): void {
    if (this.n >= this.mesh.instanceMatrix.count) return;
    this.mesh.setMatrixAt(this.n, m);
    if (color !== undefined) this.mesh.setColorAt(this.n, this.c.set(color));
    this.n++;
  }
  end(): void {
    this.mesh.count = this.n; this.mesh.visible = this.n > 0; this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    this.n = 0;
  }
}

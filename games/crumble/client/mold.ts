import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { solid, type Solid } from "../../../core/client/device.ts";
import { patch, rim } from "../../../core/client/shade.ts";
import { bevel, puck } from "../../../core/client/surface.ts";

export type V3 = [number, number, number];
/** How a part looks besides its colour: `gloss` 0..1 is how much it shines, and `glow` how much light it gives. */
export interface Fit { s?: number | V3; turn?: V3; gloss?: number; glow?: number }
export type Add = (g: THREE.BufferGeometry, color: THREE.ColorRepresentation, x: number, y: number, z: number, o?: Fit) => void;

/**
 * Everything that somebody wears and carries, as one shape with its colours in it. Every part hangs on an anchor of its own below a
 * bone, so that it moves along, can turn and grow by itself, and goes away at scale 0. All of it together is one draw call.
 */
export class Mold {
  private parts: THREE.BufferGeometry[] = []; private anchors: THREE.Bone[] = []; private o = new THREE.Object3D(); private c = new THREE.Color();
  /** Starts a part. The points are in the space of the bone, around `at`. */
  on(bone: THREE.Object3D | undefined, build: (add: Add) => void, at: V3 = [0, 0, 0]): THREE.Bone {
    const a = new THREE.Bone(), nr = this.anchors.length, o = this.o; a.position.set(...at); bone?.add(a); this.anchors.push(a);
    build((g, color, x, y, z, { s = 1, turn = [0, 0, 0], gloss = 0.25, glow = 0 } = {}) => {
      o.position.set(x, y, z); o.rotation.set(turn[0], turn[1], turn[2]); if (typeof s === "number") o.scale.setScalar(s); else o.scale.fromArray(s); o.updateMatrix();
      const p = new THREE.BufferGeometry(), n = g.attributes.position.count, rgb = new Float32Array(n * 3), fit = new Float32Array(n * 2), bones = new Uint8Array(n * 4), weights = new Float32Array(n * 4);
      p.setAttribute("position", g.attributes.position.clone()); p.setAttribute("normal", g.attributes.normal.clone()); p.applyMatrix4(o.matrix); this.c.set(color).multiplyScalar(1 + glow * 0.5);
      for (let i = 0; i < n; i++) { this.c.toArray(rgb, i * 3); fit[i * 2] = gloss; fit[i * 2 + 1] = glow; bones[i * 4] = nr; weights[i * 4] = 1; }
      p.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); p.setAttribute("fit", new THREE.BufferAttribute(fit, 2)); p.setAttribute("skinIndex", new THREE.BufferAttribute(bones, 4)); p.setAttribute("skinWeight", new THREE.BufferAttribute(weights, 4));
      p.setIndex(g.index ? [...(g.index.array as Uint16Array)] : Array.from({ length: n }, (_, i) => i)); if (o.matrix.determinant() < 0) flip(p); this.parts.push(p);
    });
    return a;
  }
  /** The finished shape. Put it anywhere below the scene. */
  cast(): THREE.SkinnedMesh & { material: Solid } {
    const g = mergeGeometries(this.parts), m = solid({ color: "#ffffff", vertexColors: true, roughness: 0.6, metalness: 0.08 }); if (!g) throw new Error("Could not combine shapes");
    for (const p of this.parts) p.dispose();
    rim(m, 1.4);
    if (m instanceof THREE.MeshStandardMaterial) patch(m, { key: "mold", attributes: "attribute vec2 fit;", head: "varying vec2 vFit;", vertex: "vFit = fit;", rough: "roughnessFactor = mix(.72, .1, vFit.x);", light: "totalEmissiveRadiance += diffuseColor.rgb * vFit.y;" });
    const mesh = new THREE.SkinnedMesh(g, m), I = this.anchors.map(() => new THREE.Matrix4());
    mesh.bind(new THREE.Skeleton(this.anchors, I), new THREE.Matrix4()); mesh.castShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2.8); mesh.boundingBox = new THREE.Box3(new THREE.Vector3(-3, -2, -3), new THREE.Vector3(3, 4, 3));
    return mesh as THREE.SkinnedMesh & { material: Solid };
  }
}
function flip(g: THREE.BufferGeometry): void { const a = g.index!.array; for (let i = 0; i < a.length; i += 3) { const t = a[i]; a[i] = a[i + 1]; a[i + 1] = t; } }

// ---------------------------------------------------------------- shapes to build with

const BALL = new THREE.SphereGeometry(1, 20, 14), RING = new THREE.TorusGeometry(1, 0.3, 10, 28), CONE = new THREE.ConeGeometry(1, 1, 16), PILL = new THREE.CapsuleGeometry(0.5, 1, 6, 14);
export const S = { ball: BALL, ring: RING, cone: CONE, pill: PILL, box: bevel, puck };
const pipes = new Map<string, THREE.BufferGeometry>();
/** A tube along z that you can look into: from z = 0 to `long`, with a hole that is `deep`. As deep as it is long, and it is open on both sides. */
export function pipe(out: number, hole: number, long: number, deep = 0.2, sides = 20): THREE.BufferGeometry {
  const key = [out, hole, long, deep, sides].join(); let g = pipes.get(key);
  if (!g) { const e = Math.min(0.03, (out - hole) * 0.45), p = [[deep >= long ? hole : 0.001, 0], [out - e, 0], [out, e], [out, long - e], [out - e, long], [hole + e * 0.5, long], [hole, long - e], ...(deep >= long ? [[hole, 0]] : [[hole * 0.94, long - deep], [0.001, long - deep]])]; g = sharp(new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), sides)).rotateX(Math.PI / 2); pipes.set(key, g); }
  return g;
}
/** Gives every side its own light where the shape has a corner. */
function sharp(g: THREE.BufferGeometry): THREE.BufferGeometry {
  const f = g.toNonIndexed(), p = f.attributes.position, n = new Float32Array(p.count * 3), a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), flat: THREE.Vector3[] = [], at = new Map<string, number[]>();
  for (let i = 0; i < p.count; i += 3) { a.fromBufferAttribute(p, i); b.fromBufferAttribute(p, i + 1); c.fromBufferAttribute(p, i + 2); b.sub(a); c.sub(a); flat.push(b.cross(c).normalize().clone()); }
  for (let i = 0; i < p.count; i++) { const k = [p.getX(i), p.getY(i), p.getZ(i)].map((v) => v.toFixed(3)).join(); at.set(k, [...(at.get(k) ?? []), i]); }
  for (const all of at.values()) for (const i of all) { const own = flat[(i / 3) | 0]; a.set(0, 0, 0); for (const j of all) { const o = flat[(j / 3) | 0]; if (o.dot(own) > 0.6) a.add(o); } a.normalize().toArray(n, i * 3); }
  f.setAttribute("normal", new THREE.BufferAttribute(n, 3)); return f;
}
/** A line of tube through points. */
export const wire = (p: V3[], r: number, closed = false, n = 40): THREE.BufferGeometry => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(p.map((v) => new THREE.Vector3(...v)), closed), n, r, 8, closed);

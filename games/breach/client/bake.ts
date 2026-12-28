import * as THREE from "three";
import { software, solid } from "../../../core/client/device.ts";
import { patch, rim } from "../../../core/client/shade.ts";
import { lampLit } from "./lamplight.ts";

// Everything that is built from many small shapes becomes one shape with colours in it, so that it is drawn at once.

const none = new THREE.Color(0, 0, 0), white = new THREE.Color(1, 1, 1);
/** One shape out of everything visible below `root`. What hangs below one of the `bones` moves with that one. */
export function bake(root: THREE.Object3D, bones: THREE.Object3D[] = []): THREE.BufferGeometry {
  root.updateMatrixWorld(true);
  const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert(), parts: { g: THREE.BufferGeometry; m: THREE.Matrix4; mat: THREE.MeshStandardMaterial; bone: number }[] = [];
  let points = 0, corners = 0;
  const look = (o: THREE.Object3D, bone: number): void => {
    if (!o.visible) return;
    const own = bones.indexOf(o); if (own >= 0) bone = own;
    if (o instanceof THREE.Mesh) {
      const base = bones[bone] ? new THREE.Matrix4().copy(bones[bone].matrixWorld).invert() : inverse;
      parts.push({ g: o.geometry, m: base.clone().multiply(o.matrixWorld), mat: o.material as THREE.MeshStandardMaterial, bone });
      points += o.geometry.attributes.position.count; corners += o.geometry.index?.count ?? o.geometry.attributes.position.count;
    }
    for (const c of o.children) look(c, bone);
  };
  look(root, 0);
  const at = new Float32Array(points * 3), up = new Float32Array(points * 3), color = new Float32Array(points * 3), glow = new Float32Array(points * 3), kind = new Float32Array(points * 2), index = new Uint32Array(corners), skin = new Uint16Array(points * 4), weight = new Float32Array(points * 4);
  const v = new THREE.Vector3(), n3 = new THREE.Matrix3(), c = new THREE.Color(), e = new THREE.Color();
  let p = 0, k = 0;
  for (const { g, m, mat, bone } of parts) {
    const P = g.attributes.position, N = g.attributes.normal, C = mat.vertexColors ? g.attributes.color : undefined, flip = m.determinant() < 0;
    n3.getNormalMatrix(m);
    e.copy(mat.emissive ?? none).multiplyScalar(mat.emissiveIntensity ?? 1);
    for (let i = 0; i < P.count; i++) {
      v.fromBufferAttribute(P, i).applyMatrix4(m).toArray(at, (p + i) * 3);
      v.fromBufferAttribute(N, i).applyMatrix3(n3).normalize().toArray(up, (p + i) * 3);
      c.copy(mat.color ?? white); if (C) { c.r *= C.getX(i); c.g *= C.getY(i); c.b *= C.getZ(i); }
      if (software) c.lerp(e, Math.min(0.6, e.r + e.g + e.b));
      c.toArray(color, (p + i) * 3); e.toArray(glow, (p + i) * 3);
      kind[(p + i) * 2] = mat.roughness ?? 0.8; kind[(p + i) * 2 + 1] = mat.metalness ?? 0;
      skin[(p + i) * 4] = bone; weight[(p + i) * 4] = 1;
    }
    const n = g.index?.count ?? P.count;
    for (let i = 0; i < n; i++) index[k + i] = p + (g.index ? g.index.getX(i) : i);
    if (flip) for (let i = 0; i < n; i += 3) { const t = index[k + i]; index[k + i] = index[k + i + 1]; index[k + i + 1] = t; }
    p += P.count; k += n;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(at, 3)); out.setAttribute("normal", new THREE.BufferAttribute(up, 3)); out.setAttribute("color", new THREE.BufferAttribute(color, 3));
  if (!software) { out.setAttribute("glow", new THREE.BufferAttribute(glow, 3)); out.setAttribute("kind", new THREE.BufferAttribute(kind, 2)); }
  if (bones.length) { out.setAttribute("skinIndex", new THREE.Uint16BufferAttribute(skin, 4)); out.setAttribute("skinWeight", new THREE.BufferAttribute(weight, 4)); }
  out.setIndex(new THREE.BufferAttribute(index, 1)); out.computeBoundingSphere();
  return out;
}

/** The material of everything that was baked. `edge` is the light on its edges, for whoever has to stand out. */
export function stuff(edge = 0, wrap = 0.35): THREE.MeshStandardMaterial {
  const m = solid({ vertexColors: true, roughness: 1, metalness: 0 }) as THREE.MeshStandardMaterial;
  patch(m, { key: "stuff", attributes: "attribute vec3 glow; attribute vec2 kind;", head: "varying vec3 vGlow; varying vec2 vKind;", vertex: "vGlow = glow; vKind = kind;\n#ifdef USE_INSTANCING_COLOR\nvGlow *= instanceColor.rgb;\n#endif\n", rough: "roughnessFactor = vKind.x;", normal: "metalnessFactor = vKind.y * .7;", light: "totalEmissiveRadiance += vGlow;" });
  lampLit(m, wrap);
  return edge ? rim(m, edge) : m;
}
let one: THREE.MeshStandardMaterial | null = null;
/** For everything that does not flash: one material for all. `shared` keeps `trash` from disposing of it, or its shaders are made again every time. */
export const plain = (): THREE.MeshStandardMaterial => { if (!one) { one = stuff(0.25); one.userData.shared = true; } return one; };

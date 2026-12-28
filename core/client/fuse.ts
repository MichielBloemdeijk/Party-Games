import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

/**
 * Combines all loose meshes below `root` into one mesh per material. The graphics card draws a few big
 * pieces much faster than many small ones. Returns a function that frees the combined shapes.
 */
export function fuse(root: THREE.Object3D, castShadow: (m: THREE.Material) => boolean): () => void {
  const byMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>(), used: THREE.Mesh[] = [], made: THREE.BufferGeometry[] = [];
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o instanceof THREE.SkinnedMesh || Array.isArray(o.material)) return;
    const g = new THREE.BufferGeometry(), from = o.geometry.index ? o.geometry : null;
    for (const k of ["position", "normal", "uv", "color", "edge"]) if (o.geometry.attributes[k]) g.setAttribute(k, o.geometry.attributes[k].clone());
    g.setIndex(from ? from.index!.clone() : Array.from({ length: g.attributes.position.count }, (_, i) => i));
    g.applyMatrix4(inverse.clone().multiply(o.matrixWorld));
    byMaterial.set(o.material, [...(byMaterial.get(o.material) ?? []), g]);
    used.push(o);
  });
  for (const o of used) o.removeFromParent();
  for (const [material, parts] of byMaterial) {
    // `edge` says where a bevelled shape (surface.ts) gets worn. Shapes without it have no such places.
    if (parts.some((p) => p.attributes.edge)) for (const p of parts) if (!p.attributes.edge) p.setAttribute("edge", new THREE.BufferAttribute(new Float32Array(p.attributes.position.count), 1));
    const geo = mergeGeometries(parts);
    for (const p of parts) p.dispose();
    if (!geo) throw new Error("Could not combine shapes");
    const mesh = new THREE.Mesh(geo, material);
    mesh.castShadow = castShadow(material);
    mesh.frustumCulled = false;
    root.add(mesh);
    made.push(geo);
  }
  return () => { for (const g of made) g.dispose(); };
}

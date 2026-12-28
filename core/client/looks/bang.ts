import * as THREE from "three";

/** Drawn bangs in place of round flashes. Only one look wants them. */
export const bang = { on: false };
const shapes = new Map<string, THREE.ShapeGeometry>();
/** A star with uneven points, as in a comic. */
function star(points: number, deep: number, turn: number): THREE.ShapeGeometry {
  const key = `${points} ${deep} ${turn}`;
  let g = shapes.get(key);
  if (!g) {
    const s = new THREE.Shape();
    for (let i = 0; i < points * 2; i++) {
      const a = (i / (points * 2)) * Math.PI * 2 + turn, r = i & 1 ? deep : 1 - 0.3 * Math.abs(Math.sin(i * 2.7 + turn * 5));
      if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    shapes.set(key, (g = new THREE.ShapeGeometry(s)));
  }
  return g;
}

/** A bang of the size of a flash with radius 1, that always faces you. */
export function makeBang(color: THREE.ColorRepresentation): THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial> {
  const turn = Math.round(Math.random() * 6) / 6, own = new THREE.Color(color), layer = (c: THREE.ColorRepresentation, k: number, n: number, t: number) => {
    const m = new THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>(star(9, 0.58, turn + t), new THREE.MeshBasicMaterial({ color: c, transparent: true, depthWrite: false, depthTest: false, side: THREE.DoubleSide }));
    m.scale.setScalar(k); m.renderOrder = 30 + n; m.userData.k = k;
    return m;
  };
  const back = layer("#0b0714", 1.12, 0, 0), face = new THREE.Quaternion(), up = new THREE.Quaternion();
  back.add(layer(own.clone().lerp(new THREE.Color("#ffffff"), 0.05), 0.88, 1, 0), layer("#fff6d8", 0.5, 2, 0.35));
  back.onBeforeRender = (_r, _s, camera) => { camera.getWorldQuaternion(face); if (back.parent) face.premultiply(back.parent.getWorldQuaternion(up).invert()); back.quaternion.copy(face); };
  return back;
}

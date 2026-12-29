import * as THREE from "three";
import { ModernBody } from "../../../../core/client/models.ts";
import { lighter } from "../../../../core/client/actor.ts";
import { still } from "../../../../core/client/portraits.ts";
import { weld, CLOTH, SHELL, HAT, DARK, GLASS, EYE } from "../../../../core/client/weld.ts";
import type { SkinDef } from "../../../../core/shared/common.ts";
import { BONE, LACQUER, type Shaper, type Stuff, type V3 } from "./build.ts";

// The shared character behind the wheel. It is put in its seat once and then becomes a part of the car: a stiff head, chest and two arms.
// That costs one draw call for a car with its driver, and a tenth of the triangles.

const STUFF: Record<number, Stuff> = { [CLOTH]: { rough: 0.82, metal: 0, glow: 0, coat: 0 }, [SHELL]: LACQUER, [HAT]: { rough: 0.6, metal: 0, glow: 0, coat: 0 }, [DARK]: { rough: 0.4, metal: 0.5, glow: 0, coat: 0.2 }, [GLASS]: { rough: 0.12, metal: 0.3, glow: 0, coat: 1 }, [EYE]: { rough: 0.5, metal: 0, glow: 0.8, coat: 0 } };
/** Where the parts turn, in the car. */
export interface Joints { head: V3; torso: V3; armL: V3; armR: V3 }
const m4 = new THREE.Matrix4(), ax = new THREE.Vector3(), ay = new THREE.Vector3(), az = new THREE.Vector3();
/** Points an arm bone that way: x away from the body, y up, z forward. The elbow is at the back. */
function way(side: number, x: number, y: number, z: number): THREE.Quaternion {
  ay.set(x * side, y, z).normalize(); az.set(0, Math.max(0, ay.z) * 2, -1); az.addScaledVector(ay, -az.dot(ay)).normalize(); ax.crossVectors(ay, az);
  return new THREE.Quaternion().setFromRotationMatrix(m4.makeBasis(ax, ay, az));
}

export interface Driver { near: Part[]; far: Part[]; joints: Joints }
/** A few triangles on one bone. */
interface Part { bone: number; at: V3[]; nor: V3[]; rgb: V3[]; stuff: Stuff[]; index: number[] }

interface Corner { v: number; at: V3; nor: V3 }
/** Cuts a flat piece in two along one axis: what is below, and what is above. */
function split(list: Corner[], axis: 0 | 1 | 2, where: number): [Corner[], Corner[]] {
  const below: Corner[] = [], above: Corner[] = [];
  list.forEach((a, i) => {
    const b = list[(i + 1) % list.length], da = a.at[axis] - where, db = b.at[axis] - where; (da < 0 ? below : above).push(a);
    if (da < 0 !== db < 0) { const t = da / (da - db), mid = (p: V3, q: V3): V3 => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t], c: Corner = { v: a.v, at: mid(a.at, b.at), nor: mid(a.nor, b.nor) }; below.push(c); above.push(c); }
  });
  return [below, above];
}

export function makeDriver(color: string, skin: SkinDef, size: number, seat: { x: number; y: number }): Driver {
  const who = new ModernBody(color, { ...skin, cape: false }), root = who.obj, bones: Record<string, THREE.Object3D> = {};
  for (let i = 0; i < 6; i++) who.pose({ ...still, dt: 0.1, aim: 0, bare: true, size });
  lighter(who, color); root.traverse((o) => { bones[o.name] = o; }); root.position.set(seat.x, seat.y, 0);
  for (const [n, k] of [["l", 1], ["r", -1]] as const) {
    const up = bones[`upperarm${n}`], low = bones[`lowerarm${n}`]; if (!up || !low) continue;
    const a = way(k, 0.42, -0.5, 0.75), b = way(k, -0.35, 0.12, 0.93); up.quaternion.copy(a); low.quaternion.copy(a.clone().invert().multiply(b));
  }
  if (bones.spine) bones.spine.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.06));
  const rig = root.children[0].children[0] as THREE.Object3D, w = weld(rig, (o) => {
    const m = o.material as THREE.MeshStandardMaterial, c = m.color.getHexString();
    return o instanceof THREE.SkinnedMesh ? CLOTH : c === "0b0e1a" ? GLASS : c === "262d42" ? DARK : m.emissive?.getHexString() === "dff6ff" ? EYE : m.map || m.side === THREE.DoubleSide || c === "ffffff" ? HAT : SHELL;
  }, { own: color });
  root.updateMatrixWorld(true); const mesh = w.mesh, geo = mesh.geometry, at = geo.getAttribute("position"), nor = geo.getAttribute("normal"), rgb = geo.getAttribute("color"), is = geo.getAttribute("is"), si = geo.getAttribute("skinIndex"), sw = geo.getAttribute("skinWeight"), index = geo.index!, all = mesh.skeleton.bones;
  mesh.skeleton.update();
  // Which piece of the driver every bone of the character belongs to. Legs are inside the car, where nobody sees them.
  const HEAD = BONE.head, piece = all.map((b) => (/head/i.test(b.name) ? HEAD : /(arm|wrist|hand)\w*l$/i.test(b.name) ? BONE.armL : /(arm|wrist|hand)\w*r$/i.test(b.name) ? BONE.armR : /leg|foot|toe|knee|heel|control|ik|pole/i.test(b.name) ? -1 : BONE.torso));
  const main = (i: number) => { let best = 0, most = -1; for (let k = 0; k < 4; k++) { const v = sw.getComponent(i, k); if (v > most) { most = v; best = si.getComponent(i, k); } } return piece[best]; };
  const p = new THREE.Vector3(), q = new THREE.Vector3(), n = at.count, spot = new Float32Array(n * 3), turn = new Float32Array(n * 3);
  for (let v = 0; v < n; v++) {
    p.fromBufferAttribute(at, v); q.fromBufferAttribute(nor, v).multiplyScalar(0.01).add(p); mesh.applyBoneTransform(v, p); mesh.applyBoneTransform(v, q); p.applyMatrix4(mesh.matrixWorld); q.applyMatrix4(mesh.matrixWorld).sub(p).normalize();
    p.toArray(spot, v * 3); q.toArray(turn, v * 3);
  }
  const where = (name: string): V3 => { const b = bones[name]; if (!b) return [seat.x, 0.8, 0]; b.getWorldPosition(p); return [p.x, p.y, p.z]; };
  const joints: Joints = { head: where("head"), torso: [seat.x, 0.55, 0], armL: where("upperarml"), armR: where("upperarmr") };
  const own = new THREE.Color(color), band = own.clone().lerp(new THREE.Color("#141a33"), 0.72), white = new THREE.Color("#f4f6ff"), middle = joints.head[1] + 0.44 * 0.7 * size;
  /**
   * The shape again with fewer triangles: all points in a cube of `grid` metres become one in the middle of them. The helmet keeps its own
   * points, because it is round and you look at it for the whole race, and gets its stripe and its dark lower half in hard lines.
   */
  const cut = (grid: number, helmet: number): Part[] => {
    const parts = new Map<number, Part>(), first = new Map<string, { bone: number; k: number; n: number }>(), count = geo.drawRange.count;
    for (let i = 0; i < count; i += 3) {
      const t = [index.getX(i), index.getX(i + 1), index.getX(i + 2)], bone = main(t[0]), kind = is.getX(t[0]); if (t.some((v) => main(v) < 0)) continue;
      let part = parts.get(bone); if (!part) parts.set(bone, (part = { bone, at: [], nor: [], rgb: [], stuff: [], index: [] }));
      const shell = kind === SHELL && bone === BONE.head, step = kind === SHELL || kind === GLASS ? helmet : grid;
      const corners: Corner[] = t.map((v) => ({ v, at: [spot[v * 3], spot[v * 3 + 1], spot[v * 3 + 2]], nor: [turn[v * 3], turn[v * 3 + 1], turn[v * 3 + 2]] }));
      const add = (list: Corner[], tint: THREE.Color | null) => {
        const ks = list.map(({ v, at: a, nor: n }) => {
          // The inside of a hat stays the inside: its light comes from the other side.
          const key = `${bone}:${kind}${tint?.getHexString()}${kind === HAT ? n.map((c) => Math.round(c * 1.2)).join() : ""}/${a.map((c) => (step ? Math.round(c / step) : c.toFixed(3))).join()}`; let e = first.get(key);
          if (!e) { e = { bone, k: part.at.length, n: 0 }; first.set(key, e); part.at.push([0, 0, 0]); part.nor.push([0, 0, 0]); part.rgb.push([0, 0, 0]); part.stuff.push(kind === HAT ? { ...STUFF[HAT], rough: Math.max(0.3, is.getY(v)), metal: is.getZ(v) * 0.5, glow: is.getW(v) > 0.1 ? 0.35 : 0 } : STUFF[kind] ?? STUFF[CLOTH]); }
          const m = e.n++, k = e.k, to = (o: V3, x: number, y: number, z: number) => { o[0] = (o[0] * m + x) / (m + 1); o[1] = (o[1] * m + y) / (m + 1); o[2] = (o[2] * m + z) / (m + 1); };
          to(part.at[k], ...a); to(part.nor[k], ...n); if (tint) to(part.rgb[k], tint.r, tint.g, tint.b); else to(part.rgb[k], rgb.getX(v), rgb.getY(v), rgb.getZ(v)); return k;
        });
        for (let j = 2; j < ks.length; j++) if (ks[0] !== ks[j - 1] && ks[j - 1] !== ks[j] && ks[0] !== ks[j]) part.index.push(ks[0], ks[j - 1], ks[j]);
      };
      if (!shell) { add(corners, kind === SHELL ? own : null); continue; }
      const [low, high] = split(corners, 1, middle - 0.12), [left, rest] = split(high, 2, joints.head[2] - 0.085 * size), [line, right] = split(rest, 2, joints.head[2] + 0.085 * size);
      add(low, band); add(left, own); add(line, white); add(right, own);
    }
    for (const part of parts.values()) for (const v of part.nor) { const l = Math.hypot(...v) || 1; v[0] /= l; v[1] /= l; v[2] /= l; }
    return [...parts.values()];
  };
  w.simple(false); const near = cut(0.045, 0), far = cut(0.13, 0.12);
  w.dispose(); who.dispose(); root.removeFromParent();
  return { near, far, joints };
}

/** Puts the driver into the shape of the car. The points move along, so that every part turns around its own joint. */
export function seatIn(s: Shaper, d: Driver): void {
  const J: Record<number, V3> = { [BONE.head]: d.joints.head, [BONE.torso]: d.joints.torso, [BONE.armL]: d.joints.armL, [BONE.armR]: d.joints.armR };
  for (const part of s.far ? d.far : d.near) { const [x, y, z] = J[part.bone] ?? [0, 0, 0], i = part.at.map((v, k) => s.raw([v[0] - x, v[1] - y, v[2] - z], part.nor[k], part.rgb[k], part.bone, part.stuff[k])); for (const k of part.index) s.index.push(i[k]); }
}

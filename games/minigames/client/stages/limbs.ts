import * as THREE from "three";
import type { Hero } from "../hero.ts";

const NAMES = ["spine", "chest", "head", "upperarml", "lowerarml", "upperarmr", "lowerarmr", "upperlegl", "lowerlegl", "footl", "upperlegr", "lowerlegr", "footr"] as const;
type Name = (typeof NAMES)[number];
interface Part { bone: THREE.Object3D; base: THREE.Quaternion; mine: THREE.Quaternion }
const q = new THREE.Quaternion(), up = new THREE.Quaternion(), k = new THREE.Quaternion(), a = new THREE.Vector3(), b = new THREE.Vector3(), one = new THREE.Vector3(1, 0, 0);

/** Puts arms, legs and head somewhere else than the animation does. Call it after `hero.pose`, so in `update` of a stage. Directions are [to its own side, up, forward]. */
export class Limbs {
  private parts = new Map<Name, Part>();
  constructor(hero: Hero) { for (const n of NAMES) { const bone = hero.obj.getObjectByName(n); if (bone) this.parts.set(n, { bone, base: bone.quaternion.clone(), mine: new THREE.Quaternion(9, 9, 9, 9) }); } }
  /** Before anything else in a frame. The animation leaves a joint alone that does not move, so undo what was done to it before. */
  fresh(): this { for (const p of this.parts.values()) { if (p.bone.quaternion.equals(p.mine)) p.bone.quaternion.copy(p.base); else p.base.copy(p.bone.quaternion); } return this; }
  private above(bone: THREE.Object3D): THREE.Quaternion { up.identity(); for (let o = bone.parent; o && (o as THREE.Bone).isBone; o = o.parent) up.premultiply(o.quaternion); return up; }
  private point(n: Name, x: number, y: number, z: number, w: number): void {
    const p = this.parts.get(n); if (!p) return;
    const turn = this.above(p.bone); b.set(x, y, z).normalize().applyQuaternion(q.copy(turn).invert()); a.set(0, 1, 0).applyQuaternion(p.bone.quaternion);
    p.bone.quaternion.slerp(q.setFromUnitVectors(a, b).multiply(p.bone.quaternion), w); p.mine.copy(p.bone.quaternion);
  }
  /** `side` 1 is its left arm, -1 its right one. */
  arm(side: 1 | -1, upper: readonly [number, number, number], lower: readonly [number, number, number], w = 1): void { const s = side > 0 ? "l" : "r"; this.point(`upperarm${s}`, side * upper[0], upper[1], upper[2], w); this.point(`lowerarm${s}`, side * lower[0], lower[1], lower[2], w); }
  leg(side: 1 | -1, upper: readonly [number, number, number], lower: readonly [number, number, number], w = 1): void { const s = side > 0 ? "l" : "r"; this.point(`upperleg${s}`, side * upper[0], upper[1], upper[2], w); this.point(`lowerleg${s}`, side * lower[0], lower[1], lower[2], w); }
  /** Bends the head or the back forward, in radians. Below 0 is backward. */
  nod(n: "head" | "chest" | "spine", angle: number): void {
    const p = this.parts.get(n); if (!p) return;
    const turn = this.above(p.bone); k.setFromAxisAngle(one, angle); q.copy(turn).invert().multiply(k).multiply(turn); p.bone.quaternion.premultiply(q); p.mine.copy(p.bone.quaternion);
  }
}

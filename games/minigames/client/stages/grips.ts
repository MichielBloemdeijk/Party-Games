import * as THREE from "three";
import type { Hero } from "../hero.ts";

// Moves the arms, legs and head of a character after its own animation: call everything here from `update()` of a stage, never from `player()`.

const UP = new THREE.Vector3(0, 1, 0);
const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), e = new THREE.Vector3(), f = new THREE.Vector3(), g = new THREE.Vector3(), h = new THREE.Vector3(), s = new THREE.Vector3();
const q = new THREE.Quaternion(), r = new THREE.Quaternion();

/** The bones of one character. */
export class Limbs {
  readonly head: THREE.Object3D; readonly spine: THREE.Object3D; readonly chest: THREE.Object3D;
  private arm: [THREE.Object3D, THREE.Object3D, THREE.Object3D][]; private leg: [THREE.Object3D, THREE.Object3D, THREE.Object3D][];
  private long = [1, 1];
  constructor(hero: Hero) {
    const bone = (n: string) => hero.obj.getObjectByName(n)!;
    this.head = bone("head"); this.spine = bone("spine"); this.chest = bone("chest");
    this.arm = ["l", "r"].map((k) => [bone("upperarm" + k), bone("lowerarm" + k), bone("wrist" + k)]);
    this.leg = ["l", "r"].map((k) => [bone("upperleg" + k), bone("lowerleg" + k), bone("foot" + k)]);
  }
  /** Where the left (0) or right (1) foot is. */
  foot(side: number, out: THREE.Vector3): THREE.Vector3 { return this.leg[side][2].getWorldPosition(out); }
  shoulder(side: number, out: THREE.Vector3): THREE.Vector3 { return this.arm[side][0].getWorldPosition(out); }

  /** Points a bone at something, and keeps how it is twisted. */
  private aim(o: THREE.Object3D, at: THREE.Vector3): void {
    o.updateWorldMatrix(true, false); o.matrixWorld.decompose(a, q, s); b.copy(UP).applyQuaternion(q); c.copy(at).sub(a).normalize();
    r.setFromUnitVectors(b, c).multiply(q); o.parent!.getWorldQuaternion(q).invert(); o.quaternion.copy(q.multiply(r)); o.updateWorldMatrix(false, false);
  }
  /** Puts a hand exactly somewhere, with the elbow on the side of `out`. Arms get longer when they have to, up to `most` times. */
  hand(side: number, at: THREE.Vector3, out: THREE.Vector3, most = 1.8): void {
    const [up, low, wrist] = this.arm[side]; up.scale.setScalar(1); up.updateWorldMatrix(true, true);
    const from = up.getWorldPosition(f), elbow = low.getWorldPosition(e), l1 = from.distanceTo(elbow), l2 = elbow.distanceTo(wrist.getWorldPosition(c)) * 1.22, far = from.distanceTo(at), k = Math.max(1, Math.min(most, far / ((l1 + l2) * 0.97))); this.long[side] = k;
    const A = l1 * k, B = l2 * k, D = Math.min(far, (A + B) * 0.999), along = (A * A - B * B + D * D) / (2 * Math.max(0.01, D)), high = Math.sqrt(Math.max(0, A * A - along * along));
    const way = g.copy(at).sub(from).normalize(), across = h.copy(out).addScaledVector(way, -out.dot(way)).normalize();
    this.aim(up, elbow.copy(from).addScaledVector(way, along).addScaledVector(across, high)); up.scale.set(1, k, 1); up.updateWorldMatrix(false, true);
    this.aim(low, at);
  }
  /** Lets go of everything `hand` changed. */
  rest(): void { if (this.long[0] === 1 && this.long[1] === 1) return; this.long[0] = this.long[1] = 1; for (const [up] of this.arm) up.scale.setScalar(1); }
  /** Bends a leg: `hip` and `knee` in radians, forward is negative. */
  kick(side: number, hip: number, knee: number, wide = 0): void { const [up, low] = this.leg[side]; up.rotateX(hip); if (wide) up.rotateZ(wide * (side ? -1 : 1)); low.rotateX(knee); }
  /** Looks up (negative) or down, and to a side. */
  nod(up: number, side = 0, roll = 0): void { this.head.rotateX(up); if (side) this.head.rotateY(side); if (roll) this.head.rotateZ(roll); }
  bend(x: number, z = 0): void { this.spine.rotateX(x); if (z) { this.spine.rotateZ(z); this.chest.rotateZ(z * 0.7); } this.chest.rotateX(x * 0.7); }
}

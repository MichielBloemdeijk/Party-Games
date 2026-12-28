import * as THREE from "three";
import type { Actor } from "../stage.ts";

const S = new THREE.Vector3(), E = new THREE.Vector3(), W = new THREE.Vector3(), T = new THREE.Vector3(), D = new THREE.Vector3(), P = new THREE.Vector3(), A = new THREE.Vector3(), B = new THREE.Vector3(), Q = new THREE.Quaternion(), R = new THREE.Quaternion(), V = new THREE.Quaternion();
interface Arm { up: THREE.Object3D; low: THREE.Object3D; hand: THREE.Object3D; /** 0..1, how much of the animation is replaced. */ k: number; x: number; y: number; z: number }

/**
 * Puts the hands of a character somewhere in the world, with the elbow where an elbow goes. The animation moves the arms first, so call it
 * after the pose, for example in `update` of a stage. The hands go there softly, and `free` gives them back to the animation.
 */
export class Limbs {
  private arms: Arm[] = []; private root: THREE.Object3D; readonly head: THREE.Object3D | null; readonly chest: THREE.Object3D | null;
  constructor(root: THREE.Object3D) {
    this.root = root; this.head = root.getObjectByName("head") ?? null; this.chest = root.getObjectByName("chest") ?? null;
    for (const s of ["l", "r"]) { const up = root.getObjectByName(`upperarm${s}`), low = root.getObjectByName(`lowerarm${s}`), hand = root.getObjectByName(`hand${s}`); if (up && low && hand) this.arms.push({ up, low, hand, k: 0, x: 0, y: 0, z: 0 }); }
  }
  /** Once a frame, before the arms: brings all bones up to date. */
  start(): void { this.root.updateWorldMatrix(true, true); }
  /** Hand 0 is the left one. (px, py, pz) is the side to which the elbow points. */
  reach(i: number, dt: number, x: number, y: number, z: number, px = 0, py = -1, pz = 0, quick = 14): void {
    const a = this.arms[i]; if (!a) return;
    const f = a.k < 0.02 ? 1 : Math.min(1, dt * 22); a.x += (x - a.x) * f; a.y += (y - a.y) * f; a.z += (z - a.z) * f; a.k = Math.min(1, a.k + dt * quick);
    this.bend(a, P.set(px, py, pz));
  }
  free(i: number, dt: number, quick = 10): void { const a = this.arms[i]; if (!a || a.k <= 0) return; a.k = Math.max(0, a.k - dt * quick); if (a.k > 0) this.bend(a, P.set(0, -1, 0)); }
  private bend(a: Arm, pole: THREE.Vector3): void {
    a.up.getWorldPosition(S); a.low.getWorldPosition(E); a.hand.getWorldPosition(W);
    const l1 = S.distanceTo(E), l2 = E.distanceTo(W); T.set(a.x, a.y, a.z).lerp(W, 1 - a.k * a.k * (3 - 2 * a.k));
    D.subVectors(T, S); const d = Math.max(Math.abs(l1 - l2) + 0.01, Math.min(l1 + l2 - 0.004, D.length() || 1e-3)); D.normalize(); T.copy(S).addScaledVector(D, d);
    // Where the elbow goes: on the circle that both halves of the arm can reach, on the side of the pole.
    const c = Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))), s = Math.sqrt(1 - c * c);
    pole.addScaledVector(D, -pole.dot(D)); if (pole.lengthSq() < 1e-6) pole.set(D.y, -D.x, 0); pole.normalize();
    B.copy(S).addScaledVector(D, c * l1).addScaledVector(pole, s * l1);
    this.turn(a.up, A.subVectors(E, S), B.sub(S));
    a.low.getWorldPosition(E); a.hand.getWorldPosition(W);
    this.turn(a.low, A.subVectors(W, E), B.subVectors(T, E));
  }
  private turn(bone: THREE.Object3D, from: THREE.Vector3, to: THREE.Vector3): void {
    if (from.lengthSq() < 1e-9 || to.lengthSq() < 1e-9) return;
    Q.setFromUnitVectors(from.normalize(), to.normalize()); bone.getWorldQuaternion(R).premultiply(Q); bone.parent!.getWorldQuaternion(V).invert();
    bone.quaternion.copy(V.multiply(R)); bone.updateWorldMatrix(false, true);
  }
}
/** The limbs of somebody on screen. They are made once for each body. */
export function limbs(a: Actor): Limbs { return (a.own.limbs ??= new Limbs(a.hero.obj)) as Limbs; }

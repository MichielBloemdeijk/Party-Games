import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { WeaponDef } from "../spec.ts";
import { BOW, buildBow } from "./marker.ts";

const smooth = (t: number): number => { t = Math.max(0, Math.min(1, t)); return t * t * (3 - 2 * t); };
const step = (a: number, b: number, t: number) => smooth((t - a) / (b - a));

/** One shot, from letting go to the next arrow. `draw` is how far the string is back, `pull` where the hand on it is, and `away` how far that hand is on its way to the arrows. */
export interface Draw { draw: number; pull: number; away: number; arrow: boolean }
/** `since` is the time since the last shot, `wait` the time between two shots, and `hold` how far back the string stays: a bit when you walk around, and all the way when you aim. */
export function drawing(since: number, wait: number, hold: number): Draw {
  const k = Math.min(1, since / wait);
  // The string sings for a moment when the arrow has left.
  const sing = since < 0.4 ? Math.sin(since * 75) * Math.exp(-since * 13) * 0.09 : 0;
  return { draw: k < 0.6 ? sing : hold * step(0.6, 0.97, k), pull: k < 0.3 ? hold + (1 - hold) * 0.25 * step(0, 0.08, k) : hold * step(0.6, 0.97, k), away: step(0.09, 0.3, k) * (1 - step(0.36, 0.58, k)), arrow: k > 0.33 };
}

const A = new THREE.Vector3(), B = new THREE.Vector3();
/** A bow with a string that moves and an arrow that leaves. Forward is +z, and the left hand holds it at `BOW.grip`. */
export class Bow {
  readonly obj = new THREE.Group();
  private frame: THREE.Mesh; private string: THREE.Mesh; private arrow: THREE.Mesh; private key = "";
  constructor(material: THREE.Material) {
    this.frame = new THREE.Mesh(new THREE.BufferGeometry(), material); this.string = new THREE.Mesh(new THREE.BufferGeometry(), material); this.arrow = new THREE.Mesh(new THREE.BufferGeometry(), material);
    this.obj.add(this.frame, this.string, this.arrow); this.string.position.set(0, 0, BOW.rest);
  }
  get meshes(): THREE.Mesh[] { return [this.frame, this.string, this.arrow]; }
  shadow(on: boolean): void { this.frame.castShadow = this.arrow.castShadow = on && !software; }
  dress(w: WeaponDef, paint: string): void {
    const key = w.color + paint; if (key === this.key) return; this.key = key;
    const g = buildBow(w, paint); for (const [m, n] of [[this.frame, g.frame], [this.string, g.string], [this.arrow, g.arrow]] as const) { m.geometry.dispose(); m.geometry = n; }
  }
  /** Where the hand holds the string when it is this far back. */
  nock(draw: number, out: THREE.Vector3): THREE.Vector3 { return out.set(0, BOW.arrow, BOW.rest - draw * BOW.pull); }
  /** `hand` is where the hand with the arrow is, or nothing when there is no arrow. */
  set(draw: number, hand: THREE.Vector3 | null): void {
    this.string.scale.z = Math.abs(draw) < 0.02 ? 0.02 : draw; this.arrow.visible = !!hand; if (!hand) return;
    // It lies on the hand, on the left side of the bow.
    this.arrow.position.copy(hand); this.arrow.lookAt(this.arrow.parent!.localToWorld(A.set(BOW.side, BOW.arrow, BOW.grip)));
  }
  dispose(): void { for (const m of this.meshes) m.geometry.dispose(); this.obj.removeFromParent(); }
}

const S = new THREE.Vector3(), E = new THREE.Vector3(), H = new THREE.Vector3(), D = new THREE.Vector3(), Q = new THREE.Quaternion(), P = new THREE.Quaternion(), R = new THREE.Quaternion();
/** Turns a bone so that the end of it, now at `from`, points at `to`. All in the world. */
function swing(bone: THREE.Object3D, at: THREE.Vector3, from: THREE.Vector3, to: THREE.Vector3): void {
  Q.setFromUnitVectors(A.copy(from).sub(at).normalize(), B.copy(to).sub(at).normalize());
  bone.getWorldQuaternion(R); bone.parent!.getWorldQuaternion(P).invert(); bone.quaternion.copy(P.multiply(Q).multiply(R)); bone.updateWorldMatrix(false, true);
}
/** Puts a hand somewhere, with the elbow to the side of `elbow`. What is too far away it only points at. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, hand: THREE.Object3D, to: THREE.Vector3, elbow: THREE.Vector3): void {
  upper.updateWorldMatrix(true, true);
  S.setFromMatrixPosition(upper.matrixWorld); E.setFromMatrixPosition(lower.matrixWorld); H.setFromMatrixPosition(hand.matrixWorld);
  const a = S.distanceTo(E), b = E.distanceTo(H), way = D.copy(to).sub(S), d = Math.max(Math.abs(a - b) * 1.02, Math.min((a + b) * 0.995, way.length())); way.normalize();
  const along = (a * a - b * b + d * d) / (2 * d), out = Math.sqrt(Math.max(0, a * a - along * along));
  const side = B.copy(elbow).addScaledVector(way, -elbow.dot(way)).normalize(), knee = new THREE.Vector3().copy(S).addScaledVector(way, along).addScaledVector(side, out), end = new THREE.Vector3().copy(S).addScaledVector(way, d);
  swing(upper, S, E, knee); E.setFromMatrixPosition(lower.matrixWorld); H.setFromMatrixPosition(hand.matrixWorld); swing(lower, E, H, end);
}

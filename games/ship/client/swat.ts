import * as THREE from "three";
import { GloveView } from "./glove.ts";
import { free } from "./kit.ts";

// The big glove that slaps your sticker on. It comes from beside you when you click, waits just in front of the wall until the sticker lands,
// presses for a moment, and is gone again.

const COME = 0.11, PRESS = 0.06, LEAVE = 0.2, LATE = 0.6;
const U = new THREE.Vector3(), X = new THREE.Vector3(), M = new THREE.Matrix4(), FROM = new THREE.Vector3();
export class Swat {
  private view: GloveView | null = null;
  private at = new THREE.Vector3();
  private n = new THREE.Vector3();
  private t = -1;
  private hit = -1;
  private size = 0.3;
  /** You clicked: it is on its way. */
  go(scene: THREE.Scene, color: string, at: THREE.Vector3, n: THREE.Vector3, half: number): void {
    if (this.view?.color !== color) { this.dispose(); this.view = new GloveView(color); scene.add(this.view.obj); }
    this.at.copy(at); this.n.copy(n); this.t = 0; this.hit = -1; this.size = Math.max(0.2, Math.min(0.42, 0.16 + half * 0.5));
  }
  /** The sticker touches the wall. */
  lands(at: THREE.Vector3): void { if (this.t >= 0 && this.hit < 0 && at.distanceTo(this.at) < 0.8) { this.hit = this.t; this.at.copy(at); } }
  tick(camera: THREE.Camera, dt: number): void {
    const v = this.view; if (!v) return;
    v.obj.visible = this.t >= 0; if (this.t < 0) return;
    this.t += dt;
    const since = this.hit < 0 ? -1 : this.t - this.hit; if (since > PRESS + LEAVE || (this.hit < 0 && this.t > LATE)) { this.t = -1; v.obj.visible = false; return; }
    const come = Math.min(1, this.t / COME), near = 1 - (1 - come) ** 3, back = since > PRESS ? ((since - PRESS) / LEAVE) ** 2 : 0;
    FROM.set(1.5, -1.15, -1.1); camera.localToWorld(FROM);
    // The palm looks at the wall, and the fingers point up, or away from you on a floor.
    U.set(0, 1, 0); if (Math.abs(this.n.y) > 0.7) U.set(0, 0, -1).transformDirection(camera.matrixWorld); U.addScaledVector(this.n, -U.dot(this.n)).normalize(); X.crossVectors(U, this.n).negate();
    v.palm(FROM, this.at, this.n, M.makeBasis(X, U.negate(), this.n), this.size, near * (1 - back), since >= 0 && since <= PRESS ? 0 : 0.3 * (1 - near) + 0.16 * (since < 0 ? 1 : back * 3), since >= 0 ? Math.max(0, 1 - since / (PRESS + 0.05)) : 0);
  }
  dispose(): void { if (this.view) { this.view.obj.removeFromParent(); free(this.view.obj); this.view = null; } }
}

import * as THREE from "three";
import { solid } from "../../../core/client/device.ts";
import type { Paintwork } from "./paintwork.ts";

const MOST = 600, UP = new THREE.Vector3(0, 1, 0);
interface How { a?: number; cone?: number; speed?: number; up?: number; size?: number; life?: number; gravity?: number }

/** Paint that flies around in drops: round, wet, longer when it goes fast, and it leaves a spot where it lands. All of it is one object. */
export class Drops {
  readonly mesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), solid({ color: "#ffffff", roughness: 0.12 }), MOST);
  amount = 1;
  private n = 0;
  // x y z, vx vy vz, size, age, life, gravity
  private d = new Float32Array(MOST * 10); private colors = new Float32Array(MOST * 3);
  private work: Paintwork;
  private o = new THREE.Object3D(); private v = new THREE.Vector3(); private at = new THREE.Vector3(); private c = new THREE.Color();

  constructor(scene: THREE.Scene, work: Paintwork) {
    this.work = work; this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.setColorAt(0, this.c); this.mesh.castShadow = false; scene.add(this.mesh);
  }
  burst(x: number, y: number, z: number, n: number, color: string, { a = 0, cone = Math.PI * 2, speed = 3, up = 3, size = 0.1, life = 0.6, gravity = 14 }: How = {}): void {
    this.c.set(color);
    for (let i = Math.max(1, Math.round(n * this.amount)); i > 0 && this.n < MOST; i--) {
      const k = this.n++, w = a + (Math.random() - 0.5) * cone, s = speed * (0.25 + Math.random() * 0.9), D = this.d, j = k * 10;
      D[j] = x; D[j + 1] = y; D[j + 2] = z; D[j + 3] = Math.cos(w) * s; D[j + 4] = up * (0.1 + Math.random() * 0.95); D[j + 5] = Math.sin(w) * s;
      D[j + 6] = Math.min(0.12, size * (0.18 + Math.random() ** 3 * 0.8)); D[j + 7] = 0; D[j + 8] = life * (0.7 + Math.random() * 0.8); D[j + 9] = gravity * 1.25;
      this.c.toArray(this.colors, k * 3);
    }
  }
  update(dt: number, eye: THREE.Vector3): void {
    const { d: D, colors: C, o, mesh } = this; let spots = 6;
    for (let k = 0; k < this.n; k++) {
      const j = k * 10; D[j + 7] += dt; D[j + 4] -= D[j + 9] * dt;
      for (let q = 0; q < 3; q++) D[j + q] += D[j + 3 + q] * dt;
      const down = D[j + 1] < 0.02 && D[j + 4] < 0;
      if (down && D[j + 6] > 0.03 && spots-- > 0) this.work.splat(this.at.set(D[j], 0, D[j + 2]), UP, 0.08 + D[j + 6] * 3.4, `#${this.c.setRGB(C[k * 3], C[k * 3 + 1], C[k * 3 + 2]).getHexString()}`, 0);
      if (down || D[j + 7] > D[j + 8]) {
        this.n--;
        D.copyWithin(j, this.n * 10, this.n * 10 + 10); C.copyWithin(k * 3, this.n * 3, this.n * 3 + 3); k--; continue;
      }
      const fast = Math.hypot(D[j + 3], D[j + 4], D[j + 5]), near = Math.hypot(D[j] - eye.x, D[j + 1] - eye.y, D[j + 2] - eye.z), s = D[j + 6] * Math.min(1, (1 - D[j + 7] / D[j + 8]) * 4) * Math.min(1, near * 0.45), long = 1 + Math.min(2.6, fast * 0.2);
      o.position.set(D[j], D[j + 1], D[j + 2]); o.lookAt(this.v.set(D[j] + D[j + 3], D[j + 1] + D[j + 4], D[j + 2] + D[j + 5])); o.scale.set(s / Math.sqrt(long), s / Math.sqrt(long), s * long); o.updateMatrix(); mesh.setMatrixAt(k, o.matrix);
      mesh.instanceColor!.setXYZ(k, C[k * 3], C[k * 3 + 1], C[k * 3 + 2]);
    }
    mesh.count = this.n;
    if (this.n) { mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; }
  }
}

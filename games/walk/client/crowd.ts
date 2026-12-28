import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { solid } from "../../../core/client/device.ts";
import { luck, type Path } from "./path.ts";

const MANY = 56, GOWNS = ["#7f9fe8", "#f2a6b8", "#f6e3a8", "#a8d8b0", "#d8b0f0", "#ffffff", "#ff9f7a"], CAPS = ["#e8506a", "#4a78d8", "#f2b33c", "#5fb07a", "#f4f0ff"], SKINS = ["#f0b48c", "#d99a72", "#a86f4c", "#f6c8a6", "#7c5038"];
const part = (g: THREE.BufferGeometry, x: number, y: number, z: number, s: [number, number, number] = [1, 1, 1], tilt = 0) => { const q = g.index ? g.toNonIndexed() : g; q.deleteAttribute("uv"); q.scale(...s); if (tilt) q.rotateX(tilt); q.translate(x, y, z); return q; };

/** The whole village got out of bed for the last hundred metres: nightgowns, nightcaps, arms in the air. */
export class Crowd {
  readonly obj = new THREE.Group();
  private gown: THREE.InstancedMesh; private skin: THREE.InstancedMesh; private cap: THREE.InstancedMesh;
  private who: { x: number; y: number; s: number; t: number; a: number }[] = []; private key = ""; private o = new THREE.Object3D(); private v = new THREE.Vector3();
  constructor(scene: THREE.Object3D) {
    const gown = mergeGeometries([part(new THREE.CylinderGeometry(0.17, 0.4, 1.05, 12), 0, 0.62, 0), part(new THREE.SphereGeometry(0.19, 12, 8), 0, 1.14, 0), ...[-1, 1].map((s) => part(new THREE.CylinderGeometry(0.1, 0.075, 0.52, 8), 0, 1.42, s * 0.36, [1, 1, 1], s * 0.55))]);
    const skin = mergeGeometries([part(new THREE.SphereGeometry(0.29, 16, 12), 0, 1.52, 0), ...[-1, 1].map((s) => part(new THREE.SphereGeometry(0.095, 8, 6), 0, 1.72, s * 0.53)), part(new THREE.SphereGeometry(0.06, 8, 6), 0.29, 1.5, 0)]);
    const cap = mergeGeometries([part(new THREE.CylinderGeometry(0.2, 0.285, 0.18, 14), 0, 1.74, 0), part(new THREE.ConeGeometry(0.2, 0.42, 12), -0.06, 2.02, 0.04, [1, 1, 1], 0.25), part(new THREE.SphereGeometry(0.075, 8, 6), -0.06, 2.24, 0.12)]);
    const m = () => solid({ color: "#ffffff", roughness: 0.7 });
    [this.gown, this.skin, this.cap] = [gown, skin, cap].map((g) => { const i = new THREE.InstancedMesh(g, m(), MANY); i.frustumCulled = false; i.receiveShadow = true; i.instanceMatrix.setUsage(THREE.DynamicDrawUsage); this.obj.add(i); return i; });
    scene.add(this.obj);
  }
  private place(P: Path, end: number, edge: number, half: number): void {
    const key = [P.seed, end, edge].join(); if (key === this.key) return; this.key = key;
    const c = new THREE.Color(); this.who = [];
    for (let i = 0; i < MANY; i++) {
      const near = luck(i, 501) ** 0.6, right = i % 2 ? 1 : -1, x = end + 2.5 - (1 - near) * 78, y = right * (half + 0.95 + luck(i, 502) * (edge - half + 0.9));
      this.who.push({ x, y, s: 0.86 + luck(i, 503) * 0.32, t: luck(i, 504) * 6, a: luck(i, 505) });
      this.gown.setColorAt(i, c.set(GOWNS[i % GOWNS.length])); this.skin.setColorAt(i, c.set(SKINS[Math.floor(luck(i, 506) * SKINS.length)])); this.cap.setColorAt(i, c.set(CAPS[(i * 3) % CAPS.length]));
    }
    for (const m of [this.gown, this.skin, this.cap]) m.instanceColor!.needsUpdate = true;
  }
  /** `at` is you: whoever you walk past gets louder. */
  update(P: Path, end: number, edge: number, half: number, at: number, party: boolean, now: number, eye: THREE.Vector3): void {
    this.obj.visible = at > end - 170; if (!this.obj.visible) return;
    this.place(P, end, edge, half);
    const { o, v } = this;
    this.who.forEach((w, i) => {
      const wild = party ? 1 : Math.max(0.12, 1 - Math.abs(w.x - at - 3) / 26), beat = now * (6.5 + w.a * 2) + w.t, hop = Math.max(0, Math.sin(beat)) * 0.34 * wild;
      P.at(w.x, w.y, P.land(w.x, w.y), v); o.position.set(v.x, v.y + 0.1 + hop, v.z);
      const look = Math.atan2(-w.y, at + 1 - w.x); o.rotation.set(0, -P.turn(w.x) - look, Math.sin(beat * 0.5) * 0.12 * wild, "YXZ");
      const close = (v.x - eye.x) ** 2 + (v.z - eye.z) ** 2 < (party ? 26 : 5) ? 0 : 1, sq = Math.min(0, Math.sin(beat)) * 0.1 * wild; o.scale.set(w.s * (1 - sq), w.s * (1 + sq), w.s * (1 - sq)).multiplyScalar(close); o.updateMatrix();
      this.gown.setMatrixAt(i, o.matrix); this.skin.setMatrixAt(i, o.matrix); this.cap.setMatrixAt(i, o.matrix);
    });
    for (const m of [this.gown, this.skin, this.cap]) m.instanceMatrix.needsUpdate = true;
  }
}

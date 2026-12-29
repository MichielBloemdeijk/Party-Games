import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { board, of, pad } from "./hull.ts";
import { clear, cyl, fuse, glow, group, halos, mesh, ring, sign } from "./kit.ts";

// Where the best three stand after a race: three steps of painted wood on a round stage, with bulbs around it, light from above and paper in the air.

/** Far away from everything else, in metres. */
const AT = { x: 0, y: 0, z: -3000 };
/** The steps of number one, two and three: where, how high, and in which colour. */
const STEPS = [{ x: 0, h: 15, c: "#ffc62e" }, { x: 27, h: 9.5, c: "#c9d3e4" }, { x: -27, h: 5.5, c: "#d08a4e" }], PAPER = ["#ff5a5f", "#ffd166", "#4cc9f0", "#7fd069", "#ff8fc7"];

export class Stage {
  readonly obj = new THREE.Group();
  private beams: THREE.Mesh[] = [];
  private t = 0; private one = new THREE.Object3D();
  private paper = new THREE.InstancedMesh(new THREE.PlaneGeometry(1.5, 0.95), new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, emissive: "#ffffff", emissiveIntensity: 0.08 }), software ? 50 : 150);
  constructor() {
    const wood = of("#8a5a33", "wood"), brass = of("#d9a441", "metal"), felt = of("#7a2f3f", "felt"), still = group(), arc = new THREE.Shape(); arc.absarc(0, 0, 52, 0, 7);
    still.add(mesh(pad(arc, 3, 0.8, 3, 48), wood, [0, -1.5, 0], [-Math.PI / 2, 0, 0]), mesh(cyl(49, 49, 0.3, 64), felt, [0, 0.2, 0]), mesh(ring(52, 0.7, 80), brass, [0, -0.2, 0], [Math.PI / 2, 0, 0]), mesh(ring(45, 0.22, 80), of("#ffd9a0", "cloth"), [0, 0.35, 0], [Math.PI / 2, 0, 0]));
    const bulbs: { at: [number, number, number]; size: number; color: string }[] = [], lamp = glow("#ffe0a0", 2.2);
    for (let i = 0; i < 44; i++) { const a = (i / 44) * Math.PI * 2, x = Math.cos(a) * 52, z = Math.sin(a) * 52; still.add(mesh(new THREE.SphereGeometry(0.95, 8, 6), lamp, [x, -2.6, z])); bulbs.push({ at: [x, -2.6, z], size: 7, color: "#ffc46a" }); }
    STEPS.forEach((s, i) => {
      still.add(mesh(board(26, s.h, 25, 1.2, 1.6), of(s.c, "painted"), [s.x, s.h / 2, 0]), mesh(board(27, 1.6, 26, 0.6, 1.2), wood, [s.x, s.h - 0.4, 0]), mesh(board(23, 0.5, 22, 0.2, 1), felt, [s.x, s.h + 0.5, 0]));
      // The camera is on the side of -z. A coin with the number on it.
      const face = group(mesh(cyl(3.7, 3.7, 0.9, 32), brass, [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(ring(3.7, 0.35, 32), of("#fff3cf", "painted"), [0, 0, 0.3])); const k = Math.min(1, (s.h - 1.8) / 10.5); face.scale.setScalar(k); face.position.set(s.x, (s.h - 1) / 2, -12.7); face.rotation.y = Math.PI; still.add(face);
      const n = sign(4.4, 4.4, [String(i + 1)], "#5e3310", "#ffd66b"); n.scale.setScalar(k); n.position.set(s.x, (s.h - 1) / 2, -13.3); n.rotation.y = Math.PI; this.obj.add(n);
      const beam = mesh(new THREE.CylinderGeometry(3, 15, 70, 32, 1, true), clear(i ? "#ffe9c0" : "#ffd166", i ? 0.07 : 0.12, { side: THREE.DoubleSide, blending: THREE.AdditiveBlending, depthWrite: false }), [s.x, s.h + 35, 0]); this.beams.push(beam); this.obj.add(beam);
    });
    const c = new THREE.Color(); for (let i = 0; i < this.paper.count; i++) this.paper.setColorAt(i, c.set(PAPER[i % 5])); this.paper.frustumCulled = false;
    fuse(still); this.obj.add(this.paper, still, halos(bulbs, 0.8)); this.obj.position.set(AT.x, AT.y, AT.z); this.obj.visible = false;
  }
  start(): void { this.t = 0; }
  /** Where a ship of this size stands. `n` counts from 0. */
  spot(n: number, reach: number, out: THREE.Vector3): number { const s = STEPS[n], k = Math.min(1.5, 16.5 / Math.max(6, reach)), born = Math.min(1, Math.max(0, (this.t - (2 - n) * 0.45) * 2.4)), hop = 1 - (1 - born) ** 3; out.set(AT.x + s.x, AT.y + s.h + 0.8 + 2.3 * k + (1 - hop) * 34 + (n ? 0 : Math.abs(Math.sin(this.t * 3.1)) * 1.3 * hop), AT.z); return k; }
  update(dt: number): void {
    this.t += dt; this.beams.forEach((b, i) => { b.rotation.z = Math.sin(this.t * 0.9 + i * 2) * 0.09; });
    // Paper that swings down for as long as you look.
    const o = this.one, n = this.paper.count; for (let i = 0; i < n; i++) { const a = i * 2.399, v = 7 + (i % 7) * 1.1, fall = this.t * v - (i % 11) * 2.3 - 6, y = 66 - (((fall % 72) + 72) % 72); o.visible = fall > 0; o.position.set(Math.sin(a) * (12 + (i % 13) * 4.2) + Math.sin(this.t * 1.7 + a) * 2.5, fall > 0 ? y : 900, Math.cos(a) * (8 + (i % 9) * 4.4) - 10); o.rotation.set(this.t * (2 + (i % 5) * 0.7) + a, a + this.t * 0.9, this.t * (1 + (i % 3))); o.updateMatrix(); this.paper.setMatrixAt(i, o.matrix); }
    this.paper.instanceMatrix.needsUpdate = true;
  }
  /** The list of names is on the right of a wide screen, and under it on a phone that stands up. */
  aim(cam: THREE.PerspectiveCamera, dt: number, watch = false): void {
    const tall = innerHeight > innerWidth, low = innerHeight < 480, far = tall ? 190 : 112, side = watch || tall ? 0 : low ? -28 : -21, up = watch ? 11 : tall ? -34 : 11, sway = Math.sin(this.t * 0.35) * 5; void dt;
    cam.aspect = innerWidth / Math.max(1, innerHeight); cam.fov = tall ? 50 : 42; cam.position.set(AT.x + side + sway, AT.y + 38 + (tall ? 20 : 0), AT.z - far); cam.lookAt(AT.x + side, AT.y + up, AT.z); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
  }
  dispose(): void { this.obj.removeFromParent(); }
}

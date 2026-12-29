import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { TruckState } from "../schema.ts";
import { BODIES } from "./bodies.ts";
import { Many } from "./shapes.ts";
import type { Trucks } from "./trucks.ts";

/** Seconds: it sits down, and then it goes. */
export const CROUCH = 0.08;
const M = new THREE.Matrix4(), R = new THREE.Matrix4(), S = new THREE.Matrix4(), V = new THREE.Vector3(), COLOR = new THREE.Color(), WIND = 22;
const plain = (more: THREE.MeshBasicMaterialParameters) => new THREE.MeshBasicMaterial({ toneMapped: false, fog: false, ...more });
const FLAME = () => new THREE.LatheGeometry([[0, 0], [0.34, 0.05], [0.5, 0.2], [0.4, 0.45], [0.18, 0.78], [0, 1]].map(([x, y]) => new THREE.Vector2(x, y)), 9).rotateZ(Math.PI / 2);
/** What a boost looks like: long flames out of the pipes, longest in the first moment, and the wind past your own ears. */
export class Boosts {
  readonly obj = new THREE.Group(); private on = new Map<string, { t: number; k: number }>(); private t = 0; private wind = 0;
  /** A yellow one, and the inside of a larger red one around it: that gives it a red edge from every side. */
  private flames = new Many(FLAME(), plain({}), 30, false); private edges = new Many(FLAME(), plain({ side: THREE.BackSide }), 30, false);
  private lines = new Many(new THREE.PlaneGeometry(1, 1), plain({ transparent: true, depthWrite: false, depthTest: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }), WIND, false); private seeds = Array.from({ length: WIND }, () => ({ a: Math.random() * 6.3, z: Math.random(), r: Math.random() }));
  constructor() { this.lines.mesh.renderOrder = 7; this.obj.add(this.flames.mesh, this.edges.mesh, this.lines.mesh); }
  /** Seconds since somebody pushed the button, or -1. */
  since(id: string): number { return this.on.get(id)?.t ?? -1; }

  update(state: TruckState, trucks: Trucks, camera: THREE.Camera, me: string, dt: number): void {
    this.t += dt; let mine = 0;
    for (const [id, p] of state.players) {
      let f = this.on.get(id); if (p.burn && p.inGame) { if (!f) this.on.set(id, (f = { t: 0, k: 0 })); f.t += dt; } if (!f) continue;
      const want = p.burn && f.t > CROUCH ? 1 + 1.1 * Math.max(0, 1 - (f.t - CROUCH) / 0.32) : 0; f.k += (want - f.k) * (1 - Math.exp(-dt * (want > f.k ? 40 : 11)));
      if (!p.burn && f.k < 0.03) { this.on.delete(id); continue; }
      if (id === me) mine = p.burn && f.t > CROUCH ? 1 : 0;
      const d = trucks.drivers.get(id); if (!d || d.far > 150 || f.k < 0.03) continue;
      const B = BODIES[d.kind], both = d.kind !== "tusk" && d.kind !== "loaf", big = p.gear === "engine" ? 1.3 : 1;
      for (const side of both ? [1, -1] : [1]) {
        const w = 1 + 0.16 * Math.sin(this.t * 47 + side) + 0.1 * Math.sin(this.t * 83), long = 3.7 * f.k * w * big, fat = (0.8 + 0.45 * f.k) * big;
        M.copy(d.cab).multiply(R.makeTranslation(B.pipe[0], B.pipe[1] + 0.05, B.pipe[2] * side)).multiply(R.makeRotationZ(-0.42 + 0.05 * Math.sin(this.t * 31)));
        this.edges.put(S.copy(M).multiply(R.makeScale(long, fat, fat)), COLOR.set("#ff5a14")); this.flames.put(S.copy(M).multiply(R.makeScale(long * 0.7, fat * 0.6, fat * 0.6)), COLOR.set("#ffd23e"));
      }
    }
    this.flames.end(); this.edges.end(); if (software) return;
    this.wind += (mine - this.wind) * (1 - Math.exp(-dt * (mine ? 14 : 5)));
    if (this.wind > 0.02) for (const s of this.seeds) {
      // Around the middle of the picture, from far away until past you.
      s.z += dt * (1.6 + s.r); if (s.z > 1) { s.z -= 1; s.a = Math.random() * 6.3; s.r = Math.random(); }
      const r = 5.2 + s.r * 3, wide = camera instanceof THREE.PerspectiveCamera ? Math.max(0.75, Math.min(1.5, camera.aspect)) : 1; V.set(Math.cos(s.a) * r * wide, Math.sin(s.a) * r * 0.8, -30 + s.z * 27);
      M.copy(camera.matrixWorld).multiply(R.makeTranslation(V.x, V.y, V.z)).multiply(R.makeRotationZ(s.a)).multiply(R.makeScale(1.4 + 1.4 * s.r, 0.07, 1));
      this.lines.put(M, COLOR.setScalar(this.wind * 0.8 * Math.sin(s.z * Math.PI)));
    }
    this.lines.end();
  }
}

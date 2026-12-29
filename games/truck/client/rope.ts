import * as THREE from "three";
import type { Country } from "../country.ts";
import { boxAt } from "../drive.ts";
import type { TruckState } from "../schema.ts";
import { Many } from "./shapes.ts";
import { say } from "./sounds.ts";
import type { Trucks } from "./trucks.ts";

/** Seconds until the hook has flown over, and until a rope that broke is back. */
const THROW = 0.16, SNAP = 0.34, PARTS = 11;
interface Line { t: number; tug: number; gone: number; /** Got it, or lost it. */ won: boolean; x: number; y: number; z: number; creak: number }
const A = new THREE.Vector3(), B = new THREE.Vector3(), P = new THREE.Vector3(), Q = new THREE.Vector3(), M = new THREE.Matrix4(), R = new THREE.Quaternion(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), C1 = new THREE.Color(), CREAM = new THREE.Color("#ffe9c4"), RED = new THREE.Color("#ff2d1c");
const bend = (k: number) => k * k * (3 - 2 * k);
/** Between a thief and what they want: a rope that gets tighter and redder until somebody gives up. */
export class Ropes {
  readonly obj = new THREE.Group();
  private parts = new Many(new THREE.CylinderGeometry(0.19, 0.19, 1, 6).translate(0, 0.5, 0), new THREE.MeshLambertMaterial(), PARTS * 6); private hooks = new Many(new THREE.TorusGeometry(0.55, 0.17, 6, 12, 4.4), new THREE.MeshLambertMaterial({ color: "#dfe4ee" }), 6);
  private lines = new Map<string, Line>(); private t = 0;
  constructor() { this.obj.add(this.parts.mesh, this.hooks.mesh); }
  /** Somebody got it, or was thrown off. */
  end(thief: string, won: boolean): void { const l = this.lines.get(thief); if (l) { l.gone = Math.max(l.gone, 1e-4); l.won = won; } }

  update(state: TruckState, C: Country, trucks: Trucks, me: string, dt: number): void {
    this.t += dt;
    for (const [id, p] of state.players) {
      const v = state.players.get(p.what), d = trucks.drivers.get(id), q = trucks.drivers.get(p.what); if (!(p.tug > 0) || !v || p.trailer || v.thief !== id || !d || !q || d.far > 150) continue;
      let l = this.lines.get(id); if (!l || l.gone > 0) this.lines.set(id, (l = { t: 0, tug: 0, gone: 0, won: false, x: 0, y: 0, z: 0, creak: 0 }));
      l.tug = p.tug; const n = boxAt(q.seen, -1.6); l.x = n.x; l.z = n.y; l.y = C.height(n.x, n.y) + 1.9;
      // Your own rope, or the one on your own trailer, sounds like it is about to give.
      if ((id === me || p.what === me) && l.t > THROW && (l.creak -= dt) < 0) { l.creak = 0.34 - 0.2 * p.tug; say("creak", 0.35 + 0.4 * p.tug, 0, 0.75 + p.tug * 0.75); }
    }
    for (const [id, l] of this.lines) {
      const d = trucks.drivers.get(id), p = state.players.get(id); l.t += dt; if (l.gone > 0) l.gone += dt; else if (!p || !(p.tug > 0)) l.gone = 1e-4;
      if (!d || l.gone > SNAP) { this.lines.delete(id); continue; }
      A.set(-0.9, 2.1, 0).applyMatrix4(d.cab);
      B.set(l.x, l.y, l.z); let sag = 1.1 * (1 - l.tug) + 0.06, shiver = l.tug * 0.09, k = Math.min(1, l.t / THROW), up = Math.sin(k * Math.PI) * 1.8;
      if (l.gone > 0) {
        // Won: the trailer comes along on it. Lost: it whips back.
        const g = l.gone / SNAP; k = 1 - bend(g); up = l.won ? 0 : Math.sin(g * Math.PI) * 2.6; sag = l.won ? 0.2 : 1.4; shiver = 0.35 * (l.won ? 0 : 1);
      }
      B.lerp(A, 1 - k); B.y += up; C1.copy(CREAM).lerp(RED, Math.min(1, l.tug * 1.15)); P.copy(A);
      for (let i = 1; i <= PARTS; i++) {
        const f = i / PARTS, mid = 4 * f * (1 - f), w = Math.sin(this.t * 61 + i * 2.1) * shiver * mid; Q.lerpVectors(A, B, f); Q.y += -sag * mid + w; Q.x += w * 0.6;
        S.subVectors(Q, P); const long = S.length(); R.setFromUnitVectors(UP, S.normalize()); this.parts.put(M.compose(P, R, S.set(1 + l.tug * 0.35, long, 1 + l.tug * 0.35)), C1); P.copy(Q);
      }
      this.hooks.put(M.compose(B, R, S.set(1, 1, 1)));
    }
    this.parts.end(); this.hooks.end();
  }
}

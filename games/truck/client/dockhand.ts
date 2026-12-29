import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { Country } from "../country.ts";
import type { Content } from "../spec.ts";
import { Person } from "./people.ts";
import { Fleet } from "./shapes.ts";

/** What the one at the door has to tell you: come closer, a bit to the left (-1) or the right (1) of the screen, straight on, or that it is right now. */
export interface Sign { depot: number; bay: number; what: "come" | "steer" | "straight" | "top"; way: number }
const M = new THREE.Matrix4(), T = new THREE.Matrix4(), V = new THREE.Vector3(), Q = new THREE.Quaternion(), ONE = new THREE.Vector3(1, 1, 1), UP = new THREE.Vector3(0, 1, 0), D = new THREE.Vector3(), SIZE = 1.5, BIG = 1.75;
/** Somebody in a bright vest next to the door you back up to. The arms say what to do, and the face what they think of it. */
export class Dockhand {
  readonly obj = new THREE.Group();
  private who: Person | null = null; private wand = new Fleet((m) => m.of([0.3, 0, 1.6, 1]).tube("#ffffff", 0, 0.62, 0, 0.14, 1.25, "y", 10).of([0.5, 0, 0, 0]).tube("#1c2030", 0, -0.08, 0, 0.12, 0.3, "y", 8), 2, { shadow: false, low: -9, high: -8 });
  private at: { x: number; y: number; h: number; a: number } | null = null; private t = 0; private up = 0; private way = 0; private lift = 0; private beat = 0;
  /** What they thought of the last one, 1 or -1, and for how long still. */ private mood = 0; private left = 0;
  constructor() { this.obj.add(...this.wand.meshes); }
  /** Your load is in. */
  judge(good: boolean): void { this.mood = good ? 1 : -1; this.left = 1.7; }

  update(s: Sign | null, C: Country, content: Content, dt: number): void {
    this.t += dt; this.left = Math.max(0, this.left - dt);
    if (s && this.left <= 0) { const k = C.depots[s.depot]?.docks[s.bay]; if (k) { const c = Math.cos(k.a), z = Math.sin(k.a), at = { x: k.x + c * 5.4 - z * 4.1, y: k.y + z * 5.4 + c * 4.1, h: C.depots[s.depot].h, a: k.a }; if (!this.at || Math.hypot(at.x - this.at.x, at.y - this.at.y) > 1) { this.at = at; this.up = 0; } } }
    const on = !!this.at && (!!s || this.left > 0); this.up += ((on ? 1 : 0) - this.up) * (1 - Math.exp(-dt * 11));
    if (!this.at || this.up < 0.03) { if (this.who) this.who.body.obj.visible = false; if (!on) this.at = null; this.wand.end(); return; }
    if (!this.who) { this.who = new Person("#d4ff2e", Object.values(content.skins)[0]); this.obj.add(this.who.body.obj); }
    const w = this.who, a = this.at, good = this.left > 0 && this.mood > 0, bad = this.left > 0 && this.mood < 0, what = this.left > 0 ? "" : s?.what ?? "come";
    this.way += ((what === "steer" ? s!.way : 0) - this.way) * (1 - Math.exp(-dt * 13)); this.lift += ((what === "top" || good ? 1 : 0) - this.lift) * (1 - Math.exp(-dt * 13));
    w.body.obj.visible = true; w.suit.simple(software); w.stand(dt, 0, good, SIZE);
    const beck = Math.sin(this.t * 9), wave = Math.sin(this.t * 14); this.beat = Math.abs(beck);
    if (!good) for (const k of [1, -1] as const) {
      // Their left arm is on the left of your screen, because both of you look the same way.
      const mine = -k * this.way;
      if (bad) w.arm(k, [0.5, 0.1, 0.5], [-0.7, 1, 0.35]);
      else if (this.lift > 0.5) w.arm(k, [0.35, 1, 0.1], [-0.28, 1, 0.1]);
      else if (Math.abs(this.way) > 0.4) { if (mine > 0) w.arm(k, [1, 0.12 + wave * 0.12, 0.1], [1, 0.12 + wave * 0.3, 0.1]); else w.arm(k, [0.55, 0.5, 0.1], [-0.9, 0.55 + wave * 0.12, 0.2]); }
      else w.arm(k, [0.8, 0.35, 0.2], [0.15 + beck * 0.3, 1, 0.35 - beck * 0.5]);
    }
    if (bad) { w.turn("head", 0, 1, 0, Math.sin(this.t * 10) * 0.6); w.turn("spine", 1, 0, 0, 0.25); } else w.turn("spine", 0, 0, 1, this.way * -0.22 + (what === "straight" ? beck * 0.06 : 0));
    const hop = good ? Math.abs(Math.sin(this.t * 9)) * 0.7 : this.beat * 0.1, grow = this.up * (1 + Math.sin(this.up * Math.PI) * 0.25) * BIG;
    // Towards the camera above, so that you see more than a hat.
    w.at(M.makeTranslation(a.x, a.h + hop, a.y).multiply(T.makeRotationY(-a.a)).multiply(T.makeRotationZ(0.5)).multiply(T.makeScale(grow, grow, grow)));
    const color = bad ? "#ff4a3a" : what === "top" || good ? "#ffd34d" : what === "steer" ? "#6dff86" : "#fff2c4"; w.body.obj.updateMatrixWorld(true);
    for (const n of ["lowerarml", "lowerarmr"]) { const o = w.bones[n]; if (!o) continue; D.set(0, 1, 0).applyQuaternion(o.getWorldQuaternion(Q)).normalize(); V.setFromMatrixPosition(o.matrixWorld).addScaledVector(D, 0.62 * grow); this.wand.put(M.compose(V, Q.setFromUnitVectors(UP, D), ONE.setScalar(1.35)), color, undefined, color); }
    this.wand.end();
  }
}

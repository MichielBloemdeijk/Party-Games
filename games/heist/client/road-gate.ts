import * as THREE from "three";
import { HALF } from "../getaway.ts";
import { onRoad, type Place } from "../place.ts";
import type { Car } from "../schema.ts";
import { G, mat, put, still } from "./shapes.ts";

/** Only the crew in the camera sees its gate. The lights follow the bend, even before the barrier comes into view. */
export class RoadGate {
  private readonly root = new THREE.Group();
  private readonly barrier = new THREE.Group();
  private readonly arm = new THREE.Group();
  private readonly pads: THREE.Group[] = [];
  private readonly calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  private at = 0;
  constructor(scene: THREE.Scene) {
    const body = this.barrier, ink = mat("#121639"), pale = mat("#ffe6a1", { glow: 0.6 });
    const red = mat("#ff3656", { glow: 0.9 }), amber = mat("#ffbc21", { glow: 0.85 });
    for (const z of [-2.1, 2.1]) {
      put(body, G.box, ink, 0, 0.61, z, [0.48, 1.22, 0.42]);
      put(body, G.box, pale, 0, 0.85, z, [0.51, 0.16, 0.45]);
      put(body, G.tube, z < 0 ? amber : red, 0, 1.32, z, [0.18, 0.24, 0.18]);
    }
    // A red barricade across the closed lane.
    put(body, G.box, ink, 0, 0.47, 1, [0.42, 0.94, 1.98]);
    for (let i = 0; i < 4; i++) put(body, G.box, red, 0, 0.51, 0.22 + i * 0.5, [0.46, 1, 0.23], [0.26, 0, 0]);
    for (const side of [-1, 1]) put(body, G.box, red, -1.32, 0.05, 1, [1.5, 0.04, 0.29], [0, side * 0.8, 0]);
    still(body, { bright: true });

    // Lift around the hinge at the outer end, away from the windscreen.
    const arm = this.arm;
    put(arm, G.box, ink, 0, 0, 1, [0.3, 0.42, 2]);
    for (let i = 0; i < 7; i++) put(arm, G.box, i % 2 ? ink : amber, 0, 0, 0.16 + i * 0.28, [0.34, 0.45, 0.26], [0.22, 0, 0]);
    still(arm, { bright: true });
    arm.position.set(0, 0.95, -2);
    body.add(arm); this.root.add(body);

    // Reuse the two sets of arrow meshes throughout the match.
    for (let i = 0; i < 4; i++) {
      const pad = new THREE.Group();
      for (const color of [amber, mat("#55ffb4", { glow: 1.05 })]) {
        const arrows = new THREE.Group();
        for (const z of [-1, 1]) {
          put(arrows, G.box, ink, 0, 0.038, z * 0.3, [0.46, 0.035, 0.98], [0, -z * 0.58, 0]);
          put(arrows, G.box, color, 0, 0.064, z * 0.3, [0.3, 0.03, 0.84], [0, -z * 0.58, 0]);
        }
        pad.add(still(arrows, { bright: true, shadow: false }));
      }
      this.pads.push(pad); this.root.add(pad);
    }
    this.root.visible = false;
    scene.add(this.root);
  }
  update(c: Car | undefined, place: Place, seconds: number, dt: number): void {
    if (!c?.lane || !c.gone || c.escaped) { this.root.visible = false; return; }
    this.root.visible = true;
    if (this.at !== c.gate) { this.at = c.gate; this.arm.rotation.x = 0; }
    const at = onRoad(place, c.gate);
    this.barrier.position.set(at.x, 0, at.y);
    this.barrier.rotation.y = -at.a;
    this.barrier.scale.z = c.lane;
    this.arm.rotation.x = c.open ? Math.max(-1.5, this.arm.rotation.x - dt * 10) : 0;
    this.pads.forEach((pad, i) => {
      const s = c.s + 2.7 + i * 1.25;
      pad.visible = s < c.gate - 0.5;
      const p = onRoad(place, s, HALF * c.lane);
      pad.position.set(p.x, 0, p.y); pad.rotation.y = -p.a;
      pad.scale.setScalar(this.calm ? 1 : 0.94 + Math.sin(seconds * 8 - i * 1.6) * 0.1);
      pad.children[0].visible = !c.open; pad.children[1].visible = c.open;
    });
  }
}

import * as THREE from "three";
import type { Limbs } from "./hero.ts";

// What a body does when it has nothing to hold on to. x is ahead of the body, y up from the floor, z to its right. Nobody does it in the same way.

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), pair = (at: (s: number, i: number) => THREE.Vector3): [THREE.Vector3, THREE.Vector3] => [at(-1, 0), at(1, 1)];
export interface Act { limbs: Limbs; lean: number; /** Turned away from where they go. */ turn: number; lying: number; h: number; claws?: boolean }
export const SLIDES = ["run", "bum", "belly", "claw"] as const, FLIGHTS = ["star", "super", "ball"] as const;
export type Slide = (typeof SLIDES)[number]; export type Flight = (typeof FLIGHTS)[number] | "driver";

/** Through the bus on the brakes. */
export function sliding(kind: Slide, t: number): Act {
  switch (kind) {
    // Running as hard as they can, the wrong way, and still going forward.
    case "run": return { turn: Math.PI, lean: 0.38, lying: 0, h: 0, limbs: { crouch: 0.03, wide: 1, feet: pair((s, i) => { const w = t * 25 + i * Math.PI; return V(Math.sin(w) * 0.34, 0.1 + Math.max(0, Math.cos(w)) * 0.22, s * 0.11); }), hands: pair((s, i) => { const w = t * 21 + i * Math.PI; return V(Math.cos(w) * 0.42, 0.82 + Math.sin(w) * 0.42, s * 0.3); }) } };
    case "bum": return { turn: 0, lean: -0.4, lying: 0, h: -0.24 + Math.abs(Math.sin(t * 13)) * 0.07, limbs: { bend: 0.35, wide: 1, feet: pair((s, i) => V(0.46, 0.42 + Math.sin(t * 17 + i * 2.4) * 0.12, s * 0.2)), hands: pair((s, i) => V(-0.12, 1.15 + Math.sin(t * 19 + i * 3) * 0.14, s * 0.42)) } };
    case "belly": return { turn: 0, lean: 1.42, lying: 0.6, h: 0, limbs: { bend: -0.3, head: -0.7, wide: 1, feet: pair((s, i) => V(-0.22 - Math.max(0, Math.sin(t * 20 + i * Math.PI)) * 0.3, 0.02, s * 0.15)), hands: pair((s) => V(0.05, 1.5, s * 0.24)) } };
    // Feet first, with ten nails in the floor.
    case "claw": return { turn: Math.PI, lean: 1.42, lying: 0.6, h: 0, claws: true, limbs: { bend: -0.25, head: -0.75, wide: 1, feet: pair((s, i) => V(-0.1 - Math.max(0, Math.sin(t * 11 + i * Math.PI)) * 0.22, 0, s * 0.2)), hands: pair((s, i) => { const w = (t * 3.6 + i * 0.5) % 1; return V(0.24 - (w > 0.7 ? 0.3 : 0), 1.45 - w * 0.55, s * 0.24); }) } };
  }
}
/** To the side when the bus swings: on one leg, with both arms going round. */
export function staggering(t: number, leg: number): Limbs {
  return { crouch: 0.05, wide: 1, bend: 0.1, feet: pair((s, i) => (i === leg ? V(0.1, 0.36 + Math.sin(t * 16) * 0.06, s * 0.34) : V(0, 0, s * 0.02))), hands: pair((s, i) => { const w = t * 22 * s + i; return V(Math.sin(w) * 0.2, 0.86 + Math.cos(w) * 0.4, s * 0.42); }) };
}
/** Out of the bus. */
export function flying(kind: Flight, t: number): Limbs {
  switch (kind) {
    case "star": return { wide: 1, feet: pair((s, i) => V(Math.sin(t * 20 + i * 2) * 0.08, 0.06, s * 0.46)), hands: pair((s, i) => V(Math.sin(t * 23 + i * 2) * 0.1, 1.12, s * 0.6)) };
    case "super": return { wide: 0.7, bend: -0.25, head: -0.6, feet: pair((s, i) => V(-0.12 + Math.sin(t * 24 + i * Math.PI) * 0.08, 0, s * 0.09)), hands: pair((s, i) => V(0.05, i ? 1.6 : 1.1, s * (i ? 0.1 : 0.3))) };
    case "ball": return { wide: 0.6, bend: 0.75, crouch: 0, feet: pair((s) => V(0.26, 0.44, s * 0.13)), hands: pair((s) => V(0.38, 0.52, s * 0.18)) };
    case "driver": return { wide: 1, feet: pair((s, i) => V(0.42, 0.4 + Math.sin(t * 22 + i * Math.PI) * 0.1, s * 0.2)), hands: pair((s) => V(0.4, 0.82 + Math.sin(t * 17) * s * 0.12, s * 0.2)) };
  }
}
/** On their face on the road, and still: one thumb in the air. */
export const fine = (k: number, t: number): Limbs => ({ bend: -0.1, head: -0.2, wide: 0.3, feet: pair((s) => V(-0.12, 0.02, s * 0.2)), hands: pair((s, i) => (i ? V(0.05 - k * 0.72, 1.5 - k * 0.42 + Math.sin(t * 9) * 0.03, 0.26) : V(0.05, 1.45, s * 0.34))) });
/** On their back, with both feet in the air. */
export const flat = (t: number): Limbs => ({ wide: 1, feet: pair((s, i) => V(0.4, 0.42 + Math.sin(t * 9 + i * 2) * 0.06, s * 0.24)), hands: pair((s, i) => V(0.05, 0.95 + Math.sin(t * 7 + i) * 0.04, s * 0.62)) });
/** Both arms after what they threw, and one leg up behind them. */
export const follow = (k: number): Limbs => ({ wide: 0.4, bend: 0.35 * k, feet: pair((s, i) => (i ? V(0.16, 0, s * 0.14) : V(-0.3 * k, 0.4 * k, s * 0.16))), hands: pair((s) => V(0.3 + 0.45 * k, 0.95, s * 0.2)) });
/** The bell rang, and there is nothing in your hands. */
export const panic = (t: number): Limbs => ({ wide: 1, hands: pair((s, i) => V(0.05 + Math.sin(t * 31 + i * 2) * 0.1, 1.24 + Math.sin(t * 27 + i * 3) * 0.12, s * (0.3 + Math.sin(t * 24) * 0.08))) });
/** They feel it coming: knees bent, arms wide. */
export const brace = (k: number): Limbs => ({ wide: 0.5 * k, crouch: 0.15 * k, bend: 0.2 * k, hands: pair((s) => V(0.12, 0.72, s * 0.5)) });
/** Whoever pressed looks at what they did. */
export const triumph = (t: number): Limbs => ({ wide: 0.3, bend: -0.12, hands: pair((s, i) => V(0.05, 1.22 + Math.sin(t * 15 + i * Math.PI) * 0.22, s * 0.36)) });
/** All that work for nobody. */
export const sulk = (): Limbs => ({ crouch: 0.06, bend: 0.5, head: 0.35, wide: 0, hands: pair((s) => V(0.16, 0.36, s * 0.16)) });

/** Lines in the floor from people who tried to stay. */
export class Scratches {
  private mesh: THREE.InstancedMesh; private list: { x: number; y: number; long: number; age: number }[] = []; private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private at = new THREE.Vector3(); private s = new THREE.Vector3();
  constructor(deck: THREE.Object3D) { this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: "#3a4558", transparent: true, opacity: 0.75, depthWrite: false }), 60); this.mesh.count = 0; this.mesh.visible = false; this.mesh.frustumCulled = false; this.mesh.userData.hero = true; this.mesh.renderOrder = 1; deck.add(this.mesh); }
  add(x: number, y: number, long: number): void { this.list.push({ x, y, long, age: 0 }); if (this.list.length > 60) this.list.shift(); }
  update(dt: number): void {
    if (!this.list.length) { if (this.mesh.visible) this.mesh.visible = false; return; }
    for (const l of this.list) l.age += dt; this.list = this.list.filter((l) => l.age < 2.6); this.mesh.visible = true; this.mesh.count = this.list.length;
    this.list.forEach((l, i) => this.mesh.setMatrixAt(i, this.m.compose(this.at.set(l.x, 0.05, l.y), this.q, this.s.set(l.long, 1, 0.045 * Math.min(1, (2.6 - l.age) * 1.4))))); this.mesh.instanceMatrix.needsUpdate = true;
  }
}

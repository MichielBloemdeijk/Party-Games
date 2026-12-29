import * as THREE from "three";
import { G, mat, mix, put, shade, soft, still, turned } from "./shapes.ts";

const H = Math.PI / 2, CHROME = () => mat("#e2e8f2", { metal: 0.95, rough: 0.12 }), DARK = () => mat("#211f29", { rough: 0.75 });
/** Where people sit, for a car with one, two or three seats, and where the loot lies. There is never a spare seat. */
export const SEATS: [number, number][][] = [[[0.24, 0]], [[0.24, -0.4], [0.24, 0.4]], [[0.24, -0.53], [0.24, 0], [0.24, 0.53]]], BACK = { x: -1.05, y: 0.74 };
/** When more people join before the alarm, the extra passengers sit on the sides of the truck bed. */
export function seatsOf(n: number): [number, number][] {
  const places = [...SEATS[Math.max(1, Math.min(3, n)) - 1]];
  for (let i = 3; i < n; i++) places.push([-0.53 - Math.floor((i - 3) / 2) * 0.44, i % 2 ? 0.8 : -0.8]);
  return places;
}

/** A getaway car, 4 long and 2 wide, that looks along +x. Every crew has another one, and they all have a face. */
export class Ride {
  readonly obj = new THREE.Group();
  /** Everything above the wheels: it rocks. */
  readonly body = new THREE.Group();
  readonly places: [number, number][];
  private doors: THREE.Group[] = [];
  private lids: THREE.Group[] = [];
  private wheels: THREE.Group[] = [];
  private mouth = new THREE.Group();
  /** A light in every seat that is still free. */
  private free: THREE.Mesh[] = [];
  private open = 0; private speed = 0; private wide = [0, 0];
  /** On which side somebody is being pulled out: -1, 1, or 0. That door goes all the way to the front. */
  tug = 0;
  private lid = 0.5; private blink = 2; private rock = 0; private rockV = 0; private t = 0;

  constructor(color: string, kind: number, readonly seats = 2) {
    const b = this.body, paint = mat(color, { rough: 0.16, metal: 0.12 }), low = mat(shade(color, -0.09), { rough: 0.22, metal: 0.12 }), cream = mat("#fbf3e2", { rough: 0.25 }), seat = mat(["#7a4a35", "#c9a47a", "#4d3b31", "#8c3a35"][kind], { rough: 0.75 }), hull = new THREE.Group();
    this.obj.add(b); b.add(hull);
    // The tub, and wings over the wheels.
    put(hull, soft(3.94, 0.44, 1.78, 0.18, 4), paint, 0, 0.5, 0); put(hull, soft(3.7, 0.2, 1.6, 0.08), DARK(), 0, 0.28, 0);
    for (const x of [-1.24, 1.24]) for (const z of [-1, 1]) { put(hull, soft(1.12, 0.46, 0.34, 0.16, 4), paint, x, 0.6, z * 0.86); put(hull, G.tube, DARK(), x, 0.36, z * 0.87, [0.42, 0.33, 0.42], [H, 0, 0]); }
    put(hull, soft(1.3, 0.34, 1.5, 0.16, 4), paint, 1.32, 0.78, 0); put(hull, G.box, cream, 1.3, 0.955, 0, [1.05, 0.02, 0.26]);
    put(hull, soft(1.66, 0.07, 1.46, 0.03), DARK(), 0.05, 0.72, 0); put(hull, soft(1.6, 0.07, 1.46, 0.03), mat("#4a3a30", { rough: 0.9 }), -1.05, 0.73, 0);
    for (let i = 0; i < 5; i++) put(hull, G.box, mat("#6b533f", { rough: 0.85 }), -1.05, 0.77, -0.56 + i * 0.28, [1.56, 0.02, 0.2]);
    // Sides at the back, and the back itself.
    for (const z of [-1, 1]) { put(hull, soft(1.62, 0.36, 0.16, 0.07), paint, -1.1, 0.86, z * 0.8); put(hull, G.box, CHROME(), 0, 0.5, z * 0.9, [2.0, 0.05, 0.03]);  }
    put(hull, soft(0.16, 0.36, 1.62, 0.07), paint, -1.9, 0.86, 0); put(hull, soft(0.14, 0.5, 1.5, 0.06), low, -0.3, 0.9, 0);
    const places = this.places = seatsOf(seats), wide = seats >= 3 ? 0.5 : 0.62, trim = mat(mix(["#7a4a35", "#c9a47a", "#4d3b31", "#8c3a35"][kind], "#fff2dc", 0.35), { rough: 0.7 });
    for (const [x, z] of places.slice(0, 3)) {
      put(hull, soft(0.52, 0.16, wide, 0.07), seat, x + 0.02, 0.81, z); put(hull, soft(0.15, 0.62, wide - 0.02, 0.07), seat, x - 0.3, 1.06, z, 1, [0, 0, 0.12]); put(hull, soft(0.13, 0.17, wide * 0.6, 0.05), trim, x - 0.35, 1.42, z, 1, [0, 0, 0.12]); for (const v of [-0.12, 0.12]) put(hull, G.box, trim, x - 0.215, 1.06, z + v, [0.02, 0.46, 0.025], [0, 0, 0.12]);
    }
    for (const [x, z] of places) {
      const rail = x < 0;
      const l = new THREE.Mesh(soft(rail ? 0.35 : 0.46, 0.05, rail ? 0.16 : wide - 0.08, 0.02), new THREE.MeshBasicMaterial({ color: "#5dff9a", transparent: true, opacity: 0.9, toneMapped: false })); l.position.set(x + 0.03, rail ? 1.05 : 0.905, z); l.visible = false; l.layers.enable(1); b.add(l); this.free.push(l);
    }
    // One seat only: a throne in the middle, and what is next to it is full.
    if (seats === 1) for (const z of [-1, 1]) { put(hull, soft(0.96, 0.24, 0.34, 0.07), low, 0.22, 0.84, z * 0.56); put(hull, G.tube, z > 0 ? mat("#f4f1ea", { rough: 0.5 }) : mat("#d9483b", { rough: 0.5 }), 0.42, 1.0, z * 0.56, [0.06, 0.14, 0.06]); put(hull, G.tube, DARK(), 0.42, 1.075, z * 0.56, [0.05, 0.015, 0.05]); }
    // Wheel, windscreen, mirrors
    put(hull, G.ring, DARK(), 0.72, 1.04, places[0][1], 0.17, [0, 0, 1.1]); put(hull, G.tube, DARK(), 0.82, 1.0, places[0][1], [0.03, 0.2, 0.03], [0, 0, 1.1]); put(hull, G.box, CHROME(), 0.93, 0.98, 0, [0.07, 0.07, 1.52]); put(hull, G.box, mat("#bfe6f7", { clear: 0.4, rough: 0.05 }), 0.86, 1.2, 0, [0.03, 0.42, 1.44], [0, 0, 0.32]); put(hull, G.tube, CHROME(), 0.785, 1.41, 0, [0.028, 1.5, 0.028], [H, 0, 0]);
    for (const z of [-1, 1]) { put(hull, G.tube, CHROME(), 0.86, 1.2, z * 0.73, [0.028, 0.46, 0.028], [0, 0, 0.32]); put(hull, soft(0.08, 0.14, 0.2, 0.03), paint, 0.86, 1.08, z * 0.96); }
    // Bumpers and lights
    put(hull, soft(0.16, 0.16, 1.86, 0.07), CHROME(), 2.0, 0.36, 0); put(hull, soft(0.16, 0.16, 1.86, 0.07), CHROME(), -2.02, 0.4, 0); put(hull, G.tube, CHROME(), -2.06, 0.26, 0.55, [0.06, 0.24, 0.06], [0, 0, H]);
    for (const z of [-1, 1]) { put(hull, soft(0.06, 0.16, 0.26, 0.03), mat("#ff2f2f", { glow: 2.6 }), -1.995, 0.68, z * 0.66); put(hull, G.box, mat("#ffb52e", { glow: 1.3 }), 2.0, 0.5, z * 0.88, [0.04, 0.09, 0.1]); }
    put(hull, G.box, cream, -2.02, 0.6, 0, [0.03, 0.17, 0.46]); put(hull, G.box, cream, 2.09, 0.36, 0, [0.03, 0.14, 0.42]);
    // The face: big round eyes with lids, and a mouth with teeth.
    for (const z of [-1, 1]) {
      put(hull, G.ball, CHROME(), 1.9, 0.86, z * 0.56, [0.16, 0.245, 0.245]); put(hull, G.ball, mat("#fff4d0", { glow: 2.4 }), 1.95, 0.86, z * 0.56, [0.15, 0.205, 0.205]); put(hull, G.ball, mat("#1a1520", { rough: 0.2 }), 2.065, 0.845, z * 0.535, [0.05, 0.085, 0.085]);
      const lid = new THREE.Group(); put(lid, G.half, paint, 0, 0, 0, [0.185, 0.255, 0.255], [0, 0, -H + 0.5]); lid.position.set(1.92, 0.86, z * 0.56); lid.rotation.x = z * 0.22; still(lid); b.add(lid); this.lids.push(lid);
    }
    put(this.mouth, soft(0.09, 0.2, 0.74, 0.04), DARK(), 0, 0, 0); for (let i = 0; i < 6; i++) put(this.mouth, G.box, CHROME(), 0.035, 0, -0.3 + i * 0.12, [0.05, 0.17, 0.05]); put(this.mouth, G.box, CHROME(), 0.03, 0.105, 0, [0.07, 0.03, 0.8]); put(this.mouth, G.box, CHROME(), 0.03, -0.105, 0, [0.07, 0.03, 0.8]);
    this.mouth.position.set(1.98, 0.62, 0); still(this.mouth); b.add(this.mouth);
    if (kind === 0) for (const z of [-1, 1]) { put(hull, soft(1.2, 0.2, 0.07, 0.03), paint, -1.46, 1.06, z * 0.84, 1, [0, 0, -0.16]); put(hull, G.cone, mat("#ff3a30", { glow: 2 }), -2.02, 1.0, z * 0.84, [0.06, 0.16, 0.06], [0, 0, H]); put(hull, G.box, cream, 0.1, 0.62, z * 0.905, [2.3, 0.12, 0.02]); }
    else if (kind === 1) { for (const z of [-1, 1]) { put(hull, G.tube, CHROME(), -1.22, 1.2, z * 0.78, [0.032, 1.3, 0.032], [0, 0, H]); for (const x of [-1.8, -1.2, -0.66]) put(hull, G.tube, CHROME(), x, 1.1, z * 0.78, [0.026, 0.24, 0.026]); } put(hull, G.box, mat("#d99a4e", { rough: 0.8 }), 0, 0.62, 0.905, [1.9, 0.16, 0.02]); put(hull, G.box, mat("#d99a4e", { rough: 0.8 }), 0, 0.62, -0.905, [1.9, 0.16, 0.02]); }
    else if (kind === 2) { for (const z of [-1, 1]) put(hull, G.tube, DARK(), -0.34, 1.35, z * 0.74, [0.045, 0.9, 0.045]); put(hull, G.tube, DARK(), -0.34, 1.8, 0, [0.045, 1.52, 0.045], [H, 0, 0]); for (const z of [-0.4, 0, 0.4]) put(hull, G.ball, mat("#fff0c0", { glow: 2.2 }), -0.27, 1.86, z, [0.08, 0.1, 0.1]); put(hull, G.tube, DARK(), -2.06, 0.86, -0.3, [0.34, 0.2, 0.34], [0, 0, H]); put(hull, G.tube, CHROME(), -2.17, 0.86, -0.3, [0.16, 0.03, 0.16], [0, 0, H]); }
    else { for (const z of [-1, 1]) for (let i = 0; i < 14; i++) put(hull, G.box, i % 2 ? mat("#1c1a22", { rough: 0.4 }) : cream, -0.98 + i * 0.15, 0.62 + (i % 2) * 0.0, z * 0.905, [0.15, 0.1, 0.02]); put(hull, soft(0.24, 0.2, 0.7, 0.05), mat("#fff0a8", { glow: 1.6 }), 0.76, 1.54, 0); put(hull, G.box, DARK(), 0.885, 1.54, 0, [0.012, 0.07, 0.4]); }
    still(hull);
    for (const z of [-1, 1]) {
      const d = new THREE.Group(), m = new THREE.Group(); d.position.set(0.82, 0.78, z * 0.84); d.add(m); b.add(d);
      put(m, soft(1.34, 0.46, 0.12, 0.05), paint, -0.67, 0.06, 0); put(m, soft(1.2, 0.3, 0.05, 0.02), mix(color, "#fbf3e2", 0.5) ? mat(mix(color, "#fbf3e2", 0.55), { rough: 0.6 }) : seat, -0.67, 0.06, -z * 0.07); put(m, G.box, CHROME(), -1.12, 0.16, z * 0.075, [0.2, 0.04, 0.04]); put(m, G.box, CHROME(), -0.67, 0.3, 0, [1.32, 0.03, 0.1]);
      still(m); this.doors.push(d);
    }
    for (const x of [-1.24, 1.24]) {
      const w = new THREE.Group(); for (const z of [-1, 1]) { put(w, turned([[0.2, -0.12], [0.33, -0.12], [0.36, -0.07], [0.36, 0.07], [0.33, 0.12], [0.2, 0.12]], 24), mat("#17151c", { rough: 0.9 }), 0, 0, z * 0.9, 1, [H, 0, 0]); put(w, G.tube, cream, 0, 0, z * 1.005, [0.26, 0.03, 0.26], [H, 0, 0]); put(w, G.tube, CHROME(), 0, 0, z * 1.02, [0.18, 0.05, 0.18], [H, 0, 0]); for (let i = 0; i < 5; i++) put(w, G.box, DARK(), Math.cos(i * 1.257) * 0.11, Math.sin(i * 1.257) * 0.11, z * 1.045, [0.05, 0.05, 0.02]); }
      w.position.set(x, 0.36, 0); still(w); this.obj.add(w); this.wheels.push(w);
    }
  }
  /** Which seats are still free, `now` for the beat of their light. */
  show(taken: (n: number) => boolean, on: boolean, now: number): void { this.free.forEach((l, n) => { l.visible = on && !taken(n); (l.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.4 * Math.sin(now * 8); }); }
  /** Something hits it, or somebody jumps in. */
  bump(n: number): void { this.rockV += n; }
  /** `open`: the doors, 0 or 1. `fret`: how nervous it is, 0 to 1. `run`: how fast it drives. */
  step(dt: number, open: number, fret: number, run: number, tilt: number): void {
    this.t += dt;
    this.speed += ((open * 1.15 - this.open) * 90 - this.speed * 9) * dt; this.open = Math.max(-0.02, this.open + this.speed * dt);
    for (const i of [0, 1]) { this.wide[i] += ((open && this.tug === (i ? 1 : -1) ? 1.5 : 0) - this.wide[i]) * Math.min(1, dt * 11); this.doors[i].rotation.y = (i ? 1 : -1) * (this.open + this.wide[i]); }
    this.rockV += (-this.rock * 160 - this.rockV * 7) * dt; this.rock += this.rockV * dt;
    if ((this.blink -= dt) < 0) this.blink = 1.5 + (Math.sin(this.t * 37) + 1) * 2;
    // Tired in the quiet, wide awake in the alarm.
    const lid = this.blink < 0.13 ? 1.5 : run ? 0.05 : fret > 0.5 ? 0.12 : 0.62; this.lid += (lid - this.lid) * Math.min(1, dt * 16);
    for (const l of this.lids) l.rotation.z = 0.95 - this.lid * 0.9;
    this.mouth.scale.set(1, 1 + fret * 0.25 * (0.5 + 0.5 * Math.sin(this.t * 23)) + run * 0.25, 1);
    const buzz = fret * 0.012 + 0.003; this.body.position.y = Math.sin(this.t * 61) * buzz + (run ? Math.abs(Math.sin(this.t * 15)) * 0.04 : 0);
    this.body.rotation.set(this.rock * 0.22 + tilt * 0.14 + Math.sin(this.t * 53) * buzz * 0.7, 0, run * 0.05 + Math.sin(this.t * 9) * 0.006 * fret);
    for (const w of this.wheels) w.rotation.z -= run * dt * 22;
  }
}

/** The police: blue and white, with lights on the roof that everybody sees coming. */
export function policeCar(): THREE.Group {
  const g = new THREE.Group(), white = mat("#eef2f8", { rough: 0.2 }), navy = mat("#1f3f8f", { rough: 0.2 }), glass = mat("#22304a", { rough: 0.05, metal: 0.3 });
  put(g, soft(3.9, 0.5, 1.78, 0.18, 4), navy, 0, 0.55, 0); put(g, soft(1.9, 0.52, 1.5, 0.2, 4), white, -0.2, 1.0, 0); put(g, soft(1.94, 0.3, 1.54, 0.12), glass, -0.2, 1.05, 0); put(g, soft(1.2, 0.06, 1.3, 0.03), white, -0.2, 1.28, 0); for (const z of [-1, 1]) { put(g, G.box, white, -0.1, 0.6, z * 0.9, [1.5, 0.34, 0.03]); put(g, G.ball, mat("#fff4d0", { glow: 3 }), 1.93, 0.62, z * 0.6, [0.07, 0.15, 0.2]); put(g, soft(0.06, 0.14, 0.3, 0.03), mat("#ff2f2f", { glow: 2 }), -1.95, 0.65, z * 0.62); }
  put(g, soft(0.16, 0.16, 1.8, 0.07), CHROME(), 1.98, 0.36, 0); put(g, G.box, DARK(), -0.1, 1.33, 0, [0.26, 0.06, 1.1]);
  for (const x of [-1.24, 1.24]) for (const z of [-1, 1]) { put(g, G.tube, mat("#17151c", { rough: 0.9 }), x, 0.36, z * 0.8, [0.36, 0.26, 0.36], [H, 0, 0]); put(g, G.tube, CHROME(), x, 0.36, z * 0.94, [0.19, 0.03, 0.19], [H, 0, 0]); }
  return still(g);
}
/** The two lights on a roof, to switch on and off. */
export function roofLights(): [THREE.Mesh, THREE.Mesh] {
  return ["#ff2a3c", "#2f6bff"].map((c, i) => { const m = new THREE.Mesh(soft(0.24, 0.17, 0.46, 0.06), new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(3.2) })); m.position.set(-0.1, 1.43, i ? 0.27 : -0.27); m.layers.enable(1); return m; }) as unknown as [THREE.Mesh, THREE.Mesh];
}

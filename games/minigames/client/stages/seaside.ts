import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice, grass, scatter } from "../../../../core/client/nature.ts";
import { clock, noiseUniform } from "../../../../core/client/shade.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { Pile, canopy, cloth, ground, palms, shore, sunny } from "./beach.ts";

// Everything that lies and stands around on the beach of shade.ts.

const ball = new THREE.SphereGeometry(1, 18, 12), low = new THREE.IcosahedronGeometry(1, 1), cone = new THREE.ConeGeometry(1, 1, 14), plank = bevel(1, 1, 1, 0.04), torus = new THREE.TorusGeometry(1, 0.16, 8, 26), gable = new THREE.CylinderGeometry(1, 1, 1, 3, 1).rotateX(Math.PI / 2).rotateZ(0);
const WHITE = "#fff6ea", RED = "#f04e45", WOOD = "#c08a55", DARK = "#7d5638";

/** A striped beach hut on little legs, with its door to the camera. */
function hut(p: Pile, x: number, z: number, turn: number, color: string, tall = 1): void {
  p.from(x, ground(x, z) - 0.05, z, turn);
  for (const a of [-0.95, 0.95]) for (const b of [-0.85, 0.85]) p.add(puck(0.09, 0.7, 0.02, 8), DARK, a, 0.2, b);
  p.add(plank, WOOD, 0, 0.5, 0.35, [0, 0, 0], [2.7, 0.12, 3]).add(plank, WOOD, 0, 0.2, 2.05, [0, 0, 0], [1.1, 0.12, 0.45]);
  const n = 9, w = 2.3 / n, h = 1.9 * tall;
  for (let i = 0; i < n; i++) { const c = i % 2 ? WHITE : color, q = (i - (n - 1) / 2) * w, up = h + (1 - Math.abs(q) / 1.15) * 0.95; for (const s of [-1, 1]) p.add(plank, c, q, 0.55 + up / 2, s * 0.98, [0, 0, 0], [w * 0.98, up, 0.1]); for (const s of [-1, 1]) p.add(plank, c, s * 1.12, 0.55 + h / 2, (q * 2) / 2.3 * 0.94, [0, 0, 0], [0.1, h, w * 0.86]); }
  for (const s of [-1, 1]) p.add(plank, color, s * 0.66, 0.55 + h + 0.5, 0.05, [0, 0, -s * 0.69], [1.85, 0.12, 2.5]).add(plank, WHITE, s * 0.66, 0.55 + h + 0.49, 1.32, [0, 0, -s * 0.69], [1.87, 0.2, 0.08]);
  // A door that stands open a little, a round window, and a life belt.
  p.add(plank, "#4b3a44", 0, 1.35, 1.03, [0, 0, 0], [0.82, 1.55, 0.06]).add(plank, WHITE, -0.42 + 0.3, 1.35, 1.2, [0, 0.62, 0], [0.74, 1.5, 0.07]).add(ball, "#f0c04a", 0.13, 1.35, 1.12, [0, 0, 0], 0.05);
  p.add(torus, WHITE, 0, 0.75 + h, 1.06, [0, 0, 0], [0.24, 0.24, 0.3]).add(puck(0.22, 0.05, 0.02, 20), "#8fdcec", 0, 0.75 + h, 1.04, [Math.PI / 2, 0, 0]);
}
/** A round bar with a roof of straw, and stools. */
function bar(p: Pile, straw: Pile, x: number, z: number): void {
  const y = ground(x, z); p.from(x, y, z, 0.5); straw.from(x, y, z, 0.5);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; p.add(puck(0.09, 2.7, 0.02, 8), WOOD, Math.cos(a) * 1.5, 1.35, Math.sin(a) * 1.5); }
  for (let i = 0; i < 14; i++) { const a = (i / 14) * 5 + 0.6; p.add(plank, i % 2 ? "#e0a867" : "#c98a4c", Math.cos(a) * 1.35, 0.55, Math.sin(a) * 1.35, [0, -a, 0], [0.12, 1.1, 0.5]).add(plank, "#8a5a3a", Math.cos(a) * 1.4, 1.12, Math.sin(a) * 1.4, [0, -a, 0], [0.5, 0.09, 0.62]); }
  for (const [r, h, k] of [[2.35, 1.1, 0], [1.75, 1, 0.42], [1.05, 0.95, 0.88]] as const) for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + k; straw.add(cone, i % 3 ? "#e8bf6a" : i % 2 ? "#c99845" : "#f3d489", Math.cos(a) * r * 0.62, 2.75 + k + h * 0.12, Math.sin(a) * r * 0.62, [0, -a, 0.98 + 0.05 * (i % 4)], [0.26, r * 1.05, 0.12]); }
  for (let i = 0; i < 3; i++) { const a = 0.9 + i * 0.85, q = 2.15; p.add(puck(0.04, 0.6, 0.01, 7), DARK, Math.cos(a) * q, 0.3, Math.sin(a) * q).add(puck(0.24, 0.12, 0.04, 14), ["#ff7a59", "#3fc2b4", "#ffc94a"][i], Math.cos(a) * q, 0.64, Math.sin(a) * q); }
  for (let i = 0; i < 6; i++) { const a = 0.9 + i * 0.7; p.add(puck(0.07, 0.26, 0.02, 9), ["#ff5e7a", "#ffd34a", "#5fd38a", "#ff9a3d"][i % 4], Math.cos(a) * 1.42, 1.3, Math.sin(a) * 1.42).add(puck(0.13, 0.03, 0.01, 9), WHITE, Math.cos(a) * 1.42, 1.45, Math.sin(a) * 1.42, [0.3, 0, 0.2]); }
}
/** A wooden stool for the life guard, with a red flag. */
function guard(p: Pile, x: number, z: number, turn: number): void {
  p.from(x, Math.min(0, ground(x, z)), z, turn);
  for (const s of [-1, 1]) { p.add(plank, WHITE, s * 0.75, 1.3, 0.55, [-0.16, 0, 0], [0.13, 2.9, 0.13]).add(plank, WHITE, s * 0.75, 1.3, -0.55, [0.16, 0, 0], [0.13, 2.9, 0.13]).add(plank, WHITE, s * 0.8, 2.95, 0, [0, 0, 0], [0.1, 0.1, 1.1]); }
  for (let i = 0; i < 4; i++) p.add(plank, WHITE, 0, 0.45 + i * 0.52, 0.72 - i * 0.08, [0, 0, 0], [1.5, 0.09, 0.12]);
  p.add(plank, RED, 0, 2.55, 0, [0, 0, 0], [1.6, 0.12, 1]).add(plank, RED, 0, 3.15, -0.5, [0.15, 0, 0], [1.6, 1.1, 0.1]).add(puck(0.04, 2.2, 0.01, 7), WHITE, 0.85, 3.8, -0.5);
  p.add(torus, WHITE, -0.55, 1.6, 0.72, [0, 0, 0], [0.32, 0.32, 0.4]); for (let i = 0; i < 4; i++) p.add(plank, RED, -0.55 + Math.cos(i * 1.57) * 0.32, 1.6 + Math.sin(i * 1.57) * 0.32, 0.73, [0, 0, i * 1.57], [0.13, 0.18, 0.13]);
}
/** The cart of the ice cream man, with a very big ice cream on top. */
function cart(p: Pile, x: number, z: number, turn: number): void {
  p.from(x, ground(x, z), z, turn);
  p.add(plank, "#ff9ab8", 0, 0.95, 0, [0, 0, 0], [2.1, 0.95, 1.1]).add(plank, WHITE, 0, 1.46, 0, [0, 0, 0], [2.3, 0.12, 1.3]).add(plank, WHITE, 0, 0.62, 0.56, [0, 0, 0], [2, 0.1, 0.06]);
  for (let i = 0; i < 5; i++) p.add(plank, i % 2 ? WHITE : "#6fd6d0", (i - 2) * 0.38, 0.98, 0.57, [0, 0, 0], [0.36, 0.62, 0.05]);
  for (const s of [-1, 1]) for (const q of [-0.62, 0.62]) p.add(torus, "#e9b84a", s * 0.72, 0.36, q, [0, 0, 0], [0.34, 0.34, 0.5]).add(plank, "#e9b84a", s * 0.72, 0.36, q, [0, 0, 0.6], [0.6, 0.06, 0.05]).add(plank, "#e9b84a", s * 0.72, 0.36, q, [0, 0, 2.17], [0.6, 0.06, 0.05]);
  for (const s of [-1, 1]) p.add(puck(0.05, 1.5, 0.01, 8), WHITE, s * 0.95, 2.2, 0.4).add(puck(0.05, 1.5, 0.01, 8), WHITE, s * 0.95, 2.2, -0.4);
  p.add(cone, "#e2a55a", -1.45, 1.9, 0, [Math.PI, 0, 0], [0.38, 1.1, 0.38]).add(ball, "#ff8fb0", -1.45, 2.55, 0, [0, 0, 0], 0.42).add(ball, WHITE, -1.3, 3.02, 0.05, [0, 0, 0], 0.34).add(ball, "#8ce0c0", -1.55, 3.38, 0, [0, 0, 0], 0.27).add(ball, RED, -1.55, 3.68, 0, [0, 0, 0], 0.09);
}
/** A castle of sand with four towers, a wall, a flag, and the bucket it came from. */
function castle(p: Pile, x: number, z: number, turn: number): void {
  const S = "#e9b46c", T = "#d99f58"; p.from(x, ground(x, z), z, turn, 1.15);
  p.add(low, T, 0, -0.1, 0, [0, 0, 0], [1.7, 0.35, 1.6]);
  for (const [a, b, h] of [[-0.75, -0.65, 0.95], [0.75, -0.65, 0.95], [-0.75, 0.65, 0.7], [0.75, 0.65, 0.7], [0, -0.1, 1.35]] as const) { const r = a ? 0.32 : 0.45; p.add(puck(r, h, 0.03, 14, r * 0.86), S, a, 0.15 + h / 2, b); for (let i = 0; i < 6; i++) p.add(plank, S, a + Math.cos(i * 1.047) * r * 0.72, 0.2 + h, b + Math.sin(i * 1.047) * r * 0.72, [0, -i * 1.047, 0], [0.12, 0.14, 0.16]); }
  p.add(plank, S, 0, 0.35, 0.65, [0, 0, 0], [1.3, 0.5, 0.2]).add(plank, S, 0, 0.45, -0.65, [0, 0, 0], [1.3, 0.6, 0.2]).add(plank, S, -0.75, 0.4, 0, [0, 0, 0], [0.2, 0.5, 1.2]).add(plank, S, 0.75, 0.4, 0, [0, 0, 0], [0.2, 0.5, 1.2]).add(puck(0.17, 0.05, 0.01, 12), "#6d4527", 0, 0.32, 0.76, [Math.PI / 2, 0, 0]);
  p.add(puck(0.02, 0.8, 0.005, 5), WHITE, 0, 1.9, -0.1).add(plank, RED, 0.2, 2.15, -0.1, [0, 0, 0], [0.36, 0.24, 0.03]);
  p.add(puck(0.3, 0.5, 0.04, 16, 0.38), "#2fb6e8", 1.55, 0.25, 0.7, [0, 0, 1.45]).add(plank, "#ffcf3d", -1.5, 0.2, 0.75, [0.3, 0.4, 1.2], [0.7, 0.07, 0.09]).add(plank, "#ffcf3d", -1.15, 0.08, 0.6, [0, 0.4, 0.15], [0.34, 0.05, 0.26]);
}
function bed(p: Pile, fabric: Pile, x: number, z: number, turn: number, color: string): void {
  const y = ground(x, z); p.from(x, y, z, turn); fabric.from(x, y, z, turn);
  for (const s of [-1, 1]) p.add(plank, WHITE, s * 0.42, 0.34, 0.25, [0, 0, 0], [0.08, 0.08, 1.7]).add(plank, WHITE, s * 0.42, 0.72, -0.85, [0.85, 0, 0], [0.08, 0.08, 1]).add(plank, WHITE, s * 0.42, 0.17, 0.85, [0, 0, 0], [0.08, 0.34, 0.08]).add(plank, WHITE, s * 0.42, 0.17, -0.4, [0, 0, 0], [0.08, 0.34, 0.08]);
  for (let i = 0; i < 5; i++) fabric.add(plank, i % 2 ? WHITE : color, 0, 0.4, 0.92 - i * 0.32, [0, 0, 0], [0.8, 0.07, 0.31]); for (let i = 0; i < 3; i++) fabric.add(plank, i % 2 ? color : WHITE, 0, 0.5 + i * 0.22, -0.62 - i * 0.2, [0.83, 0, 0], [0.8, 0.07, 0.3]);
}
/** A towel that lies over the bumps of the sand. */
function towel(fabric: Pile, x: number, z: number, turn: number, a: string, b: string): void {
  const y = ground(x, z); fabric.from(x, y, z, turn); for (let i = 0; i < 9; i++) fabric.add(plank, i % 2 ? b : a, 0, 0.035 + Math.sin(i * 1.4) * 0.015, (i - 4) * 0.25, [Math.cos(i * 1.4) * 0.05, 0, 0], [1.15, 0.05, 0.25]);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) fabric.add(plank, WHITE, (i - 4) * 0.13, 0.035, s * 1.2, [0, 0, 0], [0.05, 0.03, 0.14]);
}
function board(p: Pile, x: number, z: number, turn: number, a: string, b: string, tall = 2.6): void {
  p.from(x, ground(x, z), z, turn); p.add(ball, a, 0, tall * 0.42, 0, [-0.13, 0, 0], [0.33, tall / 2, 0.07]).add(ball, b, 0, tall * 0.42, 0.022, [-0.13, 0, 0], [0.12, tall * 0.485, 0.066]).add(ball, WHITE, 0, tall * 0.62, 0.028, [-0.13, 0, 0], [0.31, 0.1, 0.066]);
}

/** Flags, sails and other things that move on the wind, and boats and rubber rings that ride the waves. */
export class Afloat {
  readonly obj = new THREE.Group();
  private all: { o: THREE.Object3D; x: number; z: number; turn: number; speed: number }[] = [];
  private put(o: THREE.Object3D, x: number, z: number, turn: number, speed = 0): void { o.position.set(x, 0, z); this.obj.add(o); this.all.push({ o, x, z, turn, speed }); }
  constructor(R: number) {
    const fabric = cloth();
    // Two sailing boats.
    for (const [x, z, a, b, s] of [[-10, -R - 19, RED, WHITE, 1], [15, -R - 26, "#ffc93c", "#2fa8c8", 1.25]] as const) {
      const p = new Pile(), sail = new Pile(), o = new THREE.Group(); p.add(low, WHITE, 0, 0.1, 0, [0, 0, 0], [1.9, 0.55, 0.7]).add(plank, a, 0, 0.42, 0, [0, 0, 0], [3, 0.12, 1.1]).add(plank, WOOD, 0, 0.5, 0, [0, 0, 0], [2.4, 0.06, 0.8]).add(puck(0.05, 4.4, 0.01, 7), WOOD, 0.2, 2.6, 0);
      const tri = (w: number, h: number, bow: number) => { const g = new THREE.BufferGeometry(), at: number[] = [], ix: number[] = []; for (let j = 0; j <= 8; j++) for (let i = 0; i <= 4; i++) { const v = j / 8, u = (i / 4) * (1 - v); at.push(u * w, v * h, Math.sin(u * 3.14) * bow * (1 - v)); if (i < 4 && j < 8) { const k = j * 5 + i; ix.push(k, k + 1, k + 5, k + 1, k + 6, k + 5); } } g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(ix); g.computeVertexNormals(); return g; };
      sail.add(tri(-1.7, 3.7, 0.5), a, 0.15, 0.9, 0).add(tri(1.4, 3, 0.4), b, 0.28, 0.9, 0); o.add(p.mesh(), sail.mesh(fabric)); o.scale.setScalar(s); this.put(o, x, z, 0.4, 0.35);
    }
    // A flamingo, a ring, and a ball on the waves.
    const f = new Pile(); f.add(torus, "#ff86b4", 0, 0.1, 0, [Math.PI / 2, 0, 0], [0.75, 0.75, 1.5]).add(ball, "#ff86b4", 0.75, 0.5, 0, [0, 0, 0.3], [0.17, 0.6, 0.17]).add(ball, "#ff9cc2", 0.95, 1.1, 0, [0, 0, 0], [0.25, 0.2, 0.2]).add(cone, "#2b2140", 1.25, 1.02, 0, [0, 0, -1.9], [0.09, 0.3, 0.09]).add(ball, "#2b2140", 1.02, 1.18, 0.17, [0, 0, 0], 0.045).add(cone, WHITE, -0.75, 0.4, 0, [0, 0, 0.9], [0.2, 0.6, 0.14]);
    this.put(f.mesh(), R + 3.2, -R + 0.2, 2.6);
    const r = new Pile(); for (let i = 0; i < 10; i++) r.add(new THREE.TorusGeometry(0.55, 0.19, 10, 6, Math.PI / 5), i % 2 ? WHITE : "#ff8a3c", 0, 0.05, 0, [Math.PI / 2, 0, (i * Math.PI) / 5]); this.put(r.mesh(), -R * 0.25, -R - 5.4, 0);
    // The line of floats behind which swimming is not allowed.
    const n = 26, dots = new THREE.InstancedMesh(ball, new THREE.MeshLambertMaterial(), n), m = new THREE.Matrix4(), c = new THREE.Color(); dots.castShadow = false;
    for (let i = 0; i < n; i++) { const x = (i - n / 2) * 1.5, z = -R - 11 - x * 0.12 + Math.sin(i * 0.5) * 0.5; m.makeScale(0.2, 0.17, 0.2).setPosition(x, 0, z); dots.setMatrixAt(i, m); dots.setColorAt(i, c.set(i % 2 ? WHITE : RED)); } dots.userData.free = () => { (dots.material as THREE.Material).dispose(); dots.dispose(); }; this.obj.add(dots); this.dots = dots;
  }
  private dots: THREE.InstancedMesh; private m = new THREE.Matrix4();
  /** The same waves as in the shader of the sea, roughly. */
  update(time: number): void {
    const c = sunny.coast.value, high = (x: number, z: number) => { const s = shore(x, z), u = x * c.x + z * c.y, f = (((s + Math.sin(u * 0.19 + time * 0.09) * 0.9 + Math.sin(u * 0.43 - time * 0.06 + 2) * 0.5) / 6.2 + time / 4.6) % 1 + 1) % 1; return -0.12 + Math.max(Math.exp((-f * 6.2) / 1.15), Math.exp((-(1 - f) * 6.2) / 0.34)) * 0.34 * Math.min(1, Math.max(0, s / 1.6)) * (1 - Math.min(1, Math.max(0, (s - 3.2) / 6.8)) * 0.72); };
    for (const { o, x, z, turn, speed } of this.all) { const q = x + Math.sin(time * 0.05 * (speed || 1)) * (speed ? 9 : 0.8), y = high(q, z); o.position.set(q, y, z + Math.sin(time * 0.3 + x) * 0.25); o.rotation.set((high(q, z + 0.5) - y) * -0.9, turn + (speed ? 0 : Math.sin(time * 0.2 + x) * 0.8), Math.sin(time * 1.1 + x) * 0.07); }
    const d = this.dots; for (let i = 0; i < d.count; i++) { d.getMatrixAt(i, this.m); this.m.elements[13] = high(this.m.elements[12], this.m.elements[14]) + 0.05; d.setMatrixAt(i, this.m); } d.instanceMatrix.needsUpdate = true;
  }
}

/** Gulls that glide around and now and then flap. One draw call. */
export function gulls(many: number): THREE.InstancedMesh {
  const at: number[] = [], rgb: number[] = [], flap: number[] = [], ix: number[] = [], v = (x: number, y: number, z: number, k: number, c: number[]) => { at.push(x, y, z); flap.push(k); rgb.push(...c); return at.length / 3 - 1; }, W = [1, 1, 1], B = [0.16, 0.18, 0.24], Y = [1, 0.62, 0.1], G = [0.72, 0.78, 0.86];
  // Forward is +x. A body of eight points, and two wings in two parts.
  const nose = v(0.42, 0.02, 0, 0, W), tail = v(-0.5, 0.05, 0, 0, W); const ring = [0, 1, 2, 3, 4, 5].map((i) => v(0.05, Math.sin(i * 1.047) * 0.11, Math.cos(i * 1.047) * 0.11, 0, W)); ring.forEach((a, i) => { const b = ring[(i + 1) % 6]; ix.push(nose, a, b, tail, b, a); });
  ix.push(v(0.4, 0.04, 0.04, 0, Y), v(0.4, 0.04, -0.04, 0, Y), v(0.58, 0, 0, 0, Y)); ix.push(v(-0.4, 0.05, 0, 0, W), v(-0.7, 0.05, 0.13, 0, W), v(-0.7, 0.05, -0.13, 0, W));
  // Wings of three parts: up from the shoulder, down behind the wrist, thick in front and thin at the back.
  for (const s of [-1, 1]) {
    const cuts = [[0.1, 0.24, -0.2, 0.06, 0], [0.5, 0.32, -0.16, 0.055, 0.6], [0.95, 0.16, -0.26, 0.035, 1], [1.35, -0.12, -0.36, 0.012, 1.15]], rows = cuts.map(([z, front, back, thick, k], i) => { const c = i < 2 ? G : i < 3 ? [0.5, 0.56, 0.66] : B, u = i < 3 ? W : B; return [v(front, 0.05, s * z, k, W), v((front + back) / 2 + 0.05, 0.05 + thick, s * z, k, c), v(back, 0.05, s * z, k, c), v((front + back) / 2 + 0.05, 0.05 - thick * 0.6, s * z, k, u)]; });
    for (let i = 0; i < 3; i++) for (let k = 0; k < 4; k++) { const a = rows[i][k], b = rows[i][(k + 1) % 4], c = rows[i + 1][k], d = rows[i + 1][(k + 1) % 4]; ix.push(a, b, c, c, b, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setAttribute("flap", new THREE.Float32BufferAttribute(flap, 1)); g.setIndex(ix);
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { time: clock, glare: sunny.glare }, vertexShader: "attribute float flap; uniform float time; varying vec3 c; void main() { vec3 p = position; float o = instanceMatrix[3].w + instanceMatrix[0].x * 3., beat = smoothstep(-.2, .5, sin(time * .7 + float(gl_InstanceID) * 2.)); float hand = max(0., flap - .6); p.y += flap * (.42 + sin(time * 9. + float(gl_InstanceID)) * .5 * beat) - hand * (.75 + sin(time * 9. - .9 + float(gl_InstanceID)) * .35 * beat); c = color * (.86 + .14 * step(.0, sin(time * 9. + float(gl_InstanceID)))); gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(p, 1.); }".replace("float o = instanceMatrix[3].w + instanceMatrix[0].x * 3., beat", "float beat").replace("varying vec3 c;", "varying vec3 c; attribute vec3 color;"),
    fragmentShader: "varying vec3 c; uniform vec3 glare; void main() { gl_FragColor = vec4(c * (.95 + .12 * glare), 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
  const m = new THREE.InstancedMesh(g, mat, many); m.frustumCulled = false; m.userData.free = () => { g.dispose(); mat.dispose(); m.dispose(); };
  return m;
}

/** One crab that looks at the camera. */
export function crab(): THREE.Mesh {
  const p = new Pile(), C = "#f2503a"; p.add(ball, C, 0, 0.17, 0, [0, 0, 0], [0.25, 0.14, 0.19]).add(ball, "#ff8a62", 0, 0.13, 0.05, [0, 0, 0], [0.2, 0.1, 0.16]);
  for (const s of [-1, 1]) { p.add(puck(0.015, 0.16, 0.004, 5), C, s * 0.08, 0.32, 0.1).add(ball, WHITE, s * 0.08, 0.41, 0.1, [0, 0, 0], 0.05).add(ball, "#1c1626", s * 0.08, 0.42, 0.14, [0, 0, 0], 0.026).add(ball, C, s * 0.34, 0.28, 0.16, [0, 0, s * 0.5], [0.13, 0.1, 0.09]).add(cone, C, s * 0.4, 0.4, 0.16, [0, 0, s * -0.3], [0.06, 0.16, 0.05]); for (let i = 0; i < 3; i++) p.add(plank, "#d53c2c", s * 0.3, 0.09, 0.1 - i * 0.12, [0, 0, s * -0.7], [0.22, 0.035, 0.035]); }
  return p.mesh();
}
/** Crabs that walk sideways along the rope, and wave when somebody comes close. */
export class Crabs {
  readonly obj: THREE.InstancedMesh; private at: { a: number; way: number; wait: number }[]; private o = new THREE.Object3D(); r: number;
  constructor(R: number, many: number) {
    const m = crab(); this.obj = new THREE.InstancedMesh(m.geometry, m.material as THREE.Material, many); this.obj.castShadow = true; this.obj.frustumCulled = false; this.obj.userData.free = () => { m.geometry.dispose(); this.obj.dispose(); }; this.r = R + 1.15;
    this.at = Array.from({ length: many }, (_, i) => ({ a: 0.5 + i * 1.35, way: i % 2 ? 1 : -1, wait: i }));
  }
  update(dt: number, time: number, people: readonly THREE.Vector4[], many: number, happy = false): void {
    this.at.forEach((c, i) => {
      const x = Math.cos(c.a) * this.r, z = Math.sin(c.a) * this.r; let near = 9; for (let k = 0; k < many; k++) near = Math.min(near, Math.hypot(people[k].x - x, people[k].y - z));
      if ((c.wait -= dt) < -2.6) { c.wait = 1 + ((i * 7 + Math.floor(time)) % 4); c.way = -c.way; }
      const walks = c.wait < 0, scared = near < 2 && !happy, v = scared ? 2.6 : 0.9; if (walks || scared) c.a += (c.way * v * dt) / this.r; if (Math.sin(c.a) < -0.45) { c.way = Math.cos(c.a) > 0 ? 1 : -1; c.wait = -0.1; }
      this.o.position.set(x, scared ? Math.abs(Math.sin(time * 14)) * 0.12 : walks ? Math.abs(Math.sin(time * 16)) * 0.03 : 0, z); this.o.rotation.set(0, Math.atan2(-x, -z) * 0.35, (walks ? Math.sin(time * 16) * 0.08 : Math.sin(time * 3 + i) * 0.03)); this.o.scale.setScalar(happy ? 1.7 : 1.25); if (happy) { this.o.position.y = Math.abs(Math.sin(time * 9 + i)) * 0.5; this.o.rotation.z = Math.sin(time * 9 + i) * 0.3; } this.o.updateMatrix(); this.obj.setMatrixAt(i, this.o.matrix);
    });
    this.obj.instanceMatrix.needsUpdate = true;
  }
}

/** Everything that stands still. `light` leaves some of it out. */
export function seaside(R: number, light: boolean): THREE.Group {
  const root = new THREE.Group(), p = new Pile(), far = new Pile(), fabric = new Pile(), straw = new Pile(), rnd = dice(9);
  const L = -R, HUTS = ["#ff7d6e", "#ffd15c", "#5cc9c2", "#8a9cf0", "#ff9ac2"];
  // A street of huts at the back on the left.
  for (let i = 0; i < 4; i++) hut(p, L - 4.4 - i * 3.35, -4.6 + i * 1.15 - (i > 1 ? 0.4 : 0), 0.42 + i * 0.05, HUTS[i], 1 + (i % 2) * 0.12);
  bar(p, straw, L - 5.6, 3.2); guard(p, R + 4.2, 1.6, -0.5); cart(p, R + 4.4, 6.8, -0.45); castle(p, L - 1.6, 7.2, 0.4);
  bed(p, fabric, L - 2.9, -0.4, 0.7, "#ff7d6e"); bed(p, fabric, L - 4.3, 0.5, 0.55, "#2fa8c8"); bed(p, fabric, R + 2.3, 4.2, -0.6, "#ffc23c");
  towel(fabric, L - 0.6, 4.6, 0.75, "#2fa8c8", "#fff1d8"); towel(fabric, R + 1.9, 7.4, -0.35, "#f0566a", "#ffd9a0"); towel(fabric, R - 2.2, 9.4, 0.3, "#7a6fe0", "#ffe36b"); towel(fabric, -4.4, R + 2.2, -0.25, "#36b37a", "#fff1d8");
  board(p, L - 2.6, -5.9, 0.35, "#ffd23f", RED); board(p, L - 1.9, -5.8, 0.15, "#39c0d8", WHITE, 2.9); board(p, L - 8.2, 2.3, 0.9, "#ff8fb8", "#7ae0c8", 2.7);
  // A cool box, a ball, slippers, buckets, a radio and shells.
  p.from(L + 0.4, 0, 5.9, 0.6).add(plank, "#2f7fd8", 0, 0.3, 0, [0, 0, 0], [0.9, 0.55, 0.6]).add(plank, WHITE, 0, 0.62, 0, [0, 0, 0], [0.94, 0.14, 0.64]).add(plank, RED, 0, 0.78, 0, [0, 0, 0], [0.5, 0.06, 0.08]);
  p.from(R + 0.7, 0, 6, -0.4).add(plank, "#ff5a6a", 0, 0.3, 0, [0, 0, 0], [1, 0.5, 0.3]); for (const s of [-1, 1]) p.add(puck(0.17, 0.06, 0.02, 16), "#2b2b3a", s * 0.28, 0.3, 0.16, [Math.PI / 2, 0, 0]).add(puck(0.09, 0.07, 0.02, 12), "#ffd35a", s * 0.28, 0.3, 0.17, [Math.PI / 2, 0, 0]); p.add(plank, WHITE, 0, 0.6, 0, [0, 0, 0], [0.7, 0.05, 0.05]);
  for (let i = 0; i < (light ? 12 : 26); i++) { const a = rnd() * 6.283, d = R + 1 + rnd() * 5, x = Math.cos(a) * d, z = Math.sin(a) * d; if (shore(x, z) > -0.8) continue; const c = ["#ffd7c4", "#fff3e6", "#f4a48c", "#e8d4ff"][i % 4]; p.from(x, ground(x, z), z, rnd() * 6, 0.7 + rnd() * 0.5); if (i % 3) p.add(cone, c, 0, 0.04, 0, [1.4, 0, 0], [0.12, 0.22, 0.06]); else for (let k = 0; k < 5; k++) p.add(cone, "#ff8a5c", Math.cos(k * 1.257) * 0.12, 0.05, Math.sin(k * 1.257) * 0.12, [0, -k * 1.257, -1.5], [0.07, 0.26, 0.05]); }
  // Some shells where the game is, too flat to be in the way.
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + 0.5, d = R * (0.3 + 0.62 * rnd()); p.from(Math.cos(a) * d, 0, Math.sin(a) * d, rnd() * 6, 0.6 + rnd() * 0.3).add(cone, ["#ffd7c4", "#fff3e6", "#f4a48c"][i % 3], 0, 0.015, 0, [1.5, 0, 0], [0.12, 0.2, 0.035]); }
  // Two parasols that belong to nobody, with real shadows.
  for (const [x, z, a, b, t] of [[L - 3.7, -1.6, "#f4f0e8", "#f0566a", 0.12], [R + 3.2, 3.1, "#ffc23c", "#fff6ea", -0.16]] as const) { const y = ground(x, z); p.from(x, y, z).add(puck(0.05, 2.5, 0.01, 8), WHITE, 0, 1.2, 0, [0, 0, t]); const g = canopy(a, b); fabric.from(x, y, z).add(g, null, -Math.sin(t) * 2.35, 2.35, 0, [0, 0, t], [1.45, 1.45, 1.45]); g.dispose(); }
  // A wooden pier into the sea.
  const dx = R + 6.5; for (let i = 0; i < 22; i++) { const z = -1.5 - i * 0.62; far.from(dx + i * 0.05, 0.42, z, 0.04 * Math.sin(i * 3)).add(plank, i % 3 ? "#c79663" : "#b07f50", 0, 0, 0, [0, 0, (rnd() - 0.5) * 0.03], [2.1, 0.12, 0.54]); if (i % 4 === 0) for (const s of [-1, 1]) far.add(puck(0.13, 2.6, 0.03, 9), DARK, s * 1, -0.5, 0).add(puck(0.15, 0.1, 0.02, 9), WHITE, s * 1, 0.82, 0); }
  // Rocks in the sea, and an island with a palm tree.
  for (const [x, z, s] of [[-R - 9, -R - 6, 1.5], [-R - 11.5, -R - 7.2, 1], [-R - 7.6, -R - 7.6, 0.8]] as const) far.from(x, -0.4, z, x).add(low, "#b48d78", 0, 0.2 * s, 0, [0.3, 0.2, 0.1], [1.4 * s, 1 * s, 1.1 * s]).add(low, "#caa488", 0.8 * s, 0, 0.4 * s, [0.6, 0, 0.4], [0.8 * s, 0.6 * s, 0.7 * s]);
  far.from(7, -0.75, -R - 20).add(ball, "#f2cf90", 0, 0, 0, [0, 0, 0], [4.6, 1.3, 3]).add(ball, "#7cc06a", -0.6, 0.55, -0.4, [0, 0, 0], [2.3, 0.95, 1.5]).add(low, "#a98a78", 2.2, 0.5, 0.6, [0, 0, 0], [0.9, 0.7, 0.7]);
  root.add(p.mesh(), fabric.mesh(cloth()), straw.mesh(new THREE.MeshLambertMaterial({ vertexColors: true })), far.mesh(undefined, false));
  root.add(palms([{ x: L - 2.6, z: 1.6, size: 1.05, turn: 0.5 }, { x: L - 9, z: 0.4, size: 1.15, turn: 2.4 }, { x: L - 12.5, z: -7.6, size: 1.2, turn: 1.2 }, { x: L - 6.3, z: -8, size: 0.95, turn: -0.4 }, { x: R + 6.4, z: 4.4, size: 1, turn: 2.9 }, { x: R + 8.2, z: 8.4, size: 1.1, turn: 3.6 }, { x: 6, z: -R - 20, size: 0.95, turn: 0.2 }], light));
  // Long yellow grass on the dunes, in front and on the left.
  const spots = scatter(light ? 420 : 1100, -26, -12, 24, 22, (x, z, r) => { const d = Math.hypot(x, z), s = shore(x, z); return d < R + 3.2 || s > -4.5 || (x < L - 1 && z < 9 && z > -8 && x > L - 9) ? 0 : (0.35 + 0.65 * Math.max(0, Math.sin(x * 0.7) * Math.cos(z * 0.6 + 1))) * (0.7 + r() * 0.6); }, 12).map((s) => ({ ...s, y: ground(s.x, s.z) - 0.03 }));
  root.add(grass(spots, { color: "#a58a3e", tip: "#e8d27a", high: 0.95, blades: 7, wide: 0.035 }));
  return root;
}

/** Red and white posts with a rope between them, around the place where the game is. They walk along when that gets smaller. */
export class Rope {
  readonly obj = new THREE.Group(); private posts: THREE.InstancedMesh; private line: THREE.Mesh; private made: number; private r = 0; private o = new THREE.Object3D();
  constructor(R: number) {
    const p = new Pile(), n = Math.round(R * 1.6) * 2, r = (this.made = R + 0.42), at: THREE.Vector3[] = [], c = new THREE.Color();
    for (let k = 0; k < 3; k++) p.add(puck(0.075, 0.2, 0.012, 10), k % 2 ? RED : WHITE, 0, 0.1 + k * 0.19, 0); p.add(ball, WHITE, 0, 0.68, 0, [0, 0, 0], 0.13);
    const m = p.mesh(); this.posts = new THREE.InstancedMesh(m.geometry, m.material as THREE.Material, n); this.posts.castShadow = this.posts.receiveShadow = true; this.posts.frustumCulled = false; this.posts.userData.free = () => { m.geometry.dispose(); this.posts.dispose(); };
    for (let i = 0; i < n; i++) { this.posts.setColorAt(i, c.set(i % 2 ? "#ffffff" : "#ff8a80")); for (let k = 0; k < 4; k++) { const b = ((i + k / 4) / n) * 6.283, s = Math.sin((k / 4) * Math.PI); at.push(new THREE.Vector3(Math.cos(b) * r, 0.56 - s * 0.24, Math.sin(b) * r)); } }
    const line = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(at, true, "catmullrom", 0.2), n * 6, 0.03, 5, true); p.from(0, 0, 0).add(line, "#f7e3b8"); line.dispose(); this.line = p.mesh(); this.obj.add(this.posts, this.line); this.set(R, 0);
  }
  /** `walk` = the time while it moves, and 0 while it stands. */
  set(R: number, walk: number): void {
    const r = R + 0.42; if (r === this.r && !walk) return; this.r = r; this.line.scale.set(r / this.made, 1, r / this.made);
    for (let i = 0; i < this.posts.count; i++) { const a = (i / this.posts.count) * 6.283; this.o.position.set(Math.cos(a) * r, walk ? Math.max(0, Math.sin(walk * 13 + i * 2)) * 0.13 : 0, Math.sin(a) * r); this.o.rotation.set(walk ? Math.sin(walk * 13 + i) * 0.12 : 0, -a, 0); this.o.updateMatrix(); this.posts.setMatrixAt(i, this.o.matrix); } this.posts.instanceMatrix.needsUpdate = true;
  }
}

/** The sun of this game: it has a face, and it is not nice. The camera looks at it from above, so it leans back a little. */
export class Sun {
  readonly obj = new THREE.Group();
  private rays = new THREE.Group(); private brow: THREE.Object3D[] = []; private mouth: THREE.Mesh; private grin: THREE.Mesh; private glassesAt: THREE.Group; private halo: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>; private body: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private own: { dispose(): void }[] = [];
  /** 0 is lazy, 1 is furious. */
  mad = 0; puff = 0; private time = 0;
  /** 0 = glasses on, 1 = it has taken them off, to look at the winner. */
  kind = 0; private eyes = new THREE.Group();
  constructor() {
    const face = new THREE.Group(), black = new THREE.MeshBasicMaterial({ color: "#2a1a2e" }), shine = new THREE.MeshBasicMaterial({ color: "#8fd8ff" }), keep = <T extends { dispose(): void }>(x: T): T => { this.own.push(x); return x; };
    keep(black); keep(shine);
    const body = keep(new THREE.ShaderMaterial({ uniforms: { mad: { value: 0 }, time: clock, noise: noiseUniform }, vertexShader: "varying vec3 n, p; void main() { n = normalize(normalMatrix * normal); p = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec3 n, p; uniform float mad, time; uniform sampler2D noise; void main() { float e = 1. - n.z, w = ${software ? "0." : "texture2D(noise, p.xy * .22 + time * .02).g * .5 + texture2D(noise, p.xy * .5 - time * .03).r * .3"}; vec3 c = mix(vec3(1.35, .88, .07), vec3(1.45, .46, .02), smoothstep(.1, .95, e + w * .35)); c = mix(c, vec3(1.5, .16, .01), mad * (.2 + .55 * e)); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
    this.body = new THREE.Mesh(ball, body); face.add(this.body);
    // Two rings of flames that turn against each other.
    for (let k = 0; k < 2; k++) { const g = new THREE.BufferGeometry(), at: number[] = [], n = 13; for (let i = 0; i < n; i++) { const a = ((i + k * 0.5) / n) * 6.283, w = 0.17, r = k ? 1.75 : 1.5; at.push(Math.cos(a - w) * 1.05, Math.sin(a - w) * 1.05, -0.25 - k * 0.1, Math.cos(a + w) * 1.05, Math.sin(a + w) * 1.05, -0.25 - k * 0.1, Math.cos(a + 0.06) * r, Math.sin(a + 0.06) * r, -0.3); } g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); keep(g); const m = new THREE.Mesh(g, keep(new THREE.MeshBasicMaterial({ color: new THREE.Color(k ? "#ff7a10" : "#ffb300").multiplyScalar(1.35), side: THREE.DoubleSide }))); this.rays.add(m); }
    face.add(this.rays);
    const glasses = (this.glassesAt = new THREE.Group());
    for (const s of [-1, 1]) { const g = new THREE.Mesh(plank, black); g.scale.set(0.62, 0.4, 0.16); g.position.set(s * 0.37, 0.18, 0.93); g.rotation.set(0, s * 0.32, s * -0.07); const h = new THREE.Mesh(plank, shine); h.scale.set(0.1, 0.24, 0.05); h.position.set(s * 0.37 - 0.12, 0.22, 1.02); h.rotation.set(0, s * 0.32, -0.5); const b = new THREE.Mesh(plank, black); b.scale.set(0.52, 0.12, 0.14); b.position.set(s * 0.4, 0.52, 0.86); this.brow.push(b); glasses.add(g, h, b); }
    const bridge = new THREE.Mesh(plank, black); bridge.scale.set(0.24, 0.1, 0.1); bridge.position.set(0, 0.24, 0.98); glasses.add(bridge); face.add(glasses);
    for (const s of [-1, 1]) { const e = new THREE.Mesh(ball, black), g = new THREE.Mesh(ball, keep(new THREE.MeshBasicMaterial({ color: "#ffffff" }))), c = new THREE.Mesh(ball, keep(new THREE.MeshBasicMaterial({ color: "#ff5a2a" }))); e.scale.set(0.11, 0.17, 0.06); e.position.set(s * 0.34, 0.16, 0.94); g.scale.setScalar(0.045); g.position.set(s * 0.34 + 0.04, 0.23, 1.01); c.scale.set(0.15, 0.09, 0.04); c.position.set(s * 0.6, -0.1, 0.8); this.eyes.add(e, g, c); }
    this.eyes.visible = false; face.add(this.eyes);
    const smile = keep(new THREE.TorusGeometry(0.34, 0.055, 7, 20, Math.PI)); this.mouth = new THREE.Mesh(smile, black); this.mouth.position.set(0, -0.28, 0.9); face.add(this.mouth);
    this.grin = new THREE.Mesh(ball, black); this.grin.position.set(0, -0.45, 0.82); this.grin.scale.set(0.2, 0.2, 0.1); face.add(this.grin);
    const halo = keep(new THREE.PlaneGeometry(7, 7)); this.halo = new THREE.Mesh(halo, keep(new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { mad: { value: 0 }, time: clock }, vertexShader: "varying vec2 p; void main() { p = uv * 2. - 1.; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 p; uniform float mad, time; void main() { float d = length(p), a = atan(p.y, p.x), k = pow(max(0., 1. - d), 2.2) * (.55 + .12 * sin(a * 9. + time * .8) + .1 * sin(a * 5. - time * .5)); gl_FragColor = vec4(mix(vec3(1., .72, .28), vec3(1., .3, .08), mad) * k * (1. + mad * .5), 1.); }" }))); this.halo.position.z = -0.4; face.add(this.halo);
    this.obj.add(face);
  }
  update(dt: number, camera: THREE.Object3D | null): void {
    this.time += dt; const m = this.mad, t = this.time;
    if (camera) this.obj.quaternion.copy(camera.quaternion);
    this.rays.children[0].rotation.z += dt * (0.35 + m * 2.4); this.rays.children[1].rotation.z -= dt * (0.25 + m * 1.8);
    for (const [i, r] of this.rays.children.entries()) r.scale.setScalar(Math.min(1.14, 1 + Math.sin(t * (3 + m * 9) + i * 2) * 0.05 + m * 0.09));
    this.brow.forEach((b, i) => { const s = i ? 1 : -1; b.rotation.set(0, s * 0.32, s * (-0.12 + 0.55 * m)); b.position.y = 0.55 - m * 0.06; });
    this.mouth.rotation.z = Math.PI; this.mouth.visible = this.puff < 0.3 && m < 0.6; this.grin.visible = !this.mouth.visible; this.grin.scale.set(0.16 + m * 0.22, this.puff > 0.3 ? 0.14 : 0.12 + m * 0.12, 0.1);
    this.body.material.uniforms.mad.value = this.halo.material.uniforms.mad.value = m; this.glassesAt.position.set(this.kind * 0.35, Math.sin(t * 2.1) * 0.03 + this.kind * 0.78, 0); this.glassesAt.rotation.z = -this.kind * 0.22; this.eyes.visible = this.kind > 0.3; this.mouth.scale.set(1 + this.kind * 0.35, 1 + this.kind * 0.6, 1); this.brow.forEach((b) => { b.visible = this.kind < 0.3; });
  }
  dispose(): void { for (const x of this.own) x.dispose(); }
}

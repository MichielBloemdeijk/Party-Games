import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { patch } from "../../../../core/client/shade.ts";

// The hand of foam: one soft shape that is grown out of round parts, so the fingers come out of the palm instead of standing on it.
// It stands on its wrist (the origin), the fingers go up along +y and the palm looks at +x. The thumb is at -z.

type V = [number, number, number];
const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
/** Two shapes that melt together over a distance `k`. */
const melt = (a: number, b: number, k: number) => { const h = clamp(0.5 + (0.5 * (b - a)) / k); return b + (a - b) * h - k * h * (1 - h); };
/** A stick with round ends, from `a` to `b`, `r` thick at the start and `s` at the end. Flatter along x than along z. */
const stick = (p: V, a: V, b: V, r: number, s: number) => { const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], q = [p[0] - a[0], p[1] - a[1], p[2] - a[2]], t = clamp((q[0] * d[0] + q[1] * d[1] + q[2] * d[2]) / (d[0] ** 2 + d[1] ** 2 + d[2] ** 2)); return Math.hypot(q[0] - d[0] * t, q[1] - d[1] * t, q[2] - d[2] * t) - (r + (s - r) * t); };
const FINGERS: [root: V, tip: V][] = [[[0, 0.58, -0.225], [0, 0.95, -0.31]], [[0, 0.62, -0.075], [0, 1.1, -0.1]], [[0, 0.62, 0.08], [0, 1.08, 0.115]], [[0, 0.57, 0.225], [0, 0.92, 0.325]]];
const THUMB: [V, V] = [[0.01, 0.34, -0.2], [0.05, 0.6, -0.56]];
/** How far a point is from the surface. */
function hand(p: V): number {
  // The palm: a cushion, thickest in the middle.
  const x = Math.abs(p[0]), y = Math.abs(p[1] - 0.42), z = Math.abs(p[2]), q = [Math.max(0, x - 0.045), Math.max(0, y - 0.13), Math.max(0, z - 0.165)];
  let d = Math.hypot(q[0] * 1.05, q[1], q[2]) - 0.14;
  let f = 9; for (const [a, b] of FINGERS) f = Math.min(f, stick(p, a, b, 0.098, 0.112));
  d = melt(d, f, 0.075); d = melt(d, stick(p, ...THUMB, 0.12, 0.108), 0.09); d = melt(d, stick(p, [0, 0.05, 0], [0, 0.26, 0], 0.14, 0.17), 0.08);
  // A thick roll around the wrist, with a crease where it ends.
  const r = Math.hypot(p[0], p[2]) - 0.15, c = Math.hypot(Math.max(0, Math.abs(r) - 0.02), Math.max(0, Math.abs(p[1] - 0.07) - 0.045)) - 0.062;
  return melt(d, c, 0.018);
}
const made = new Map<number, THREE.BufferGeometry>();
/** The shape of the hand, with cells of this size. `foam` on every point: how open it lies to the light, and how much it is finger. Shared, never dispose of it. */
export function handShape(cell = 0.04): THREE.BufferGeometry {
  const old = made.get(cell); if (old) return old;
  const from: V = [-0.3, -0.12, -0.76], n = [0.6, 1.44, 1.3].map((l) => Math.ceil(l / cell) + 1), at = (i: number, j: number, k: number) => (i * n[1] + j) * n[2] + k, field = new Float32Array(n[0] * n[1] * n[2]);
  for (let i = 0; i < n[0]; i++) for (let j = 0; j < n[1]; j++) for (let k = 0; k < n[2]; k++) field[at(i, j, k)] = hand([from[0] + i * cell, from[1] + j * cell, from[2] + k * cell]);
  const slope = (p: V): V => { const e = 0.004, g: V = [hand([p[0] + e, p[1], p[2]]) - hand([p[0] - e, p[1], p[2]]), hand([p[0], p[1] + e, p[2]]) - hand([p[0], p[1] - e, p[2]]), hand([p[0], p[1], p[2] + e]) - hand([p[0], p[1], p[2] - e])], l = Math.hypot(...g) || 1; return [g[0] / l, g[1] / l, g[2] / l]; };
  // One point in every cell that the surface goes through, pulled onto the surface. Neighbours make the faces.
  const spot = new Int32Array(field.length).fill(-1), pos: number[] = [], nor: number[] = [], foam: number[] = [], index: number[] = [];
  for (let i = 0; i < n[0] - 1; i++) for (let j = 0; j < n[1] - 1; j++) for (let k = 0; k < n[2] - 1; k++) {
    let inside = 0; for (let c = 0; c < 8; c++) if (field[at(i + (c & 1), j + ((c >> 1) & 1), k + (c >> 2))] < 0) inside++; if (!inside || inside === 8) continue;
    const p: V = [from[0] + (i + 0.5) * cell, from[1] + (j + 0.5) * cell, from[2] + (k + 0.5) * cell]; let g = slope(p); for (let t = 0; t < 4; t++) { const d = hand(p); p[0] -= g[0] * d; p[1] -= g[1] * d; p[2] -= g[2] * d; g = slope(p); }
    spot[at(i, j, k)] = pos.length / 3; pos.push(...p); nor.push(...g);
    const open = (l: number) => clamp(hand([p[0] + g[0] * l, p[1] + g[1] * l, p[2] + g[2] * l]) / l), thumb = p[2] < -0.24 && p[1] < 0.72 && p[1] + p[2] < 0.32;
    foam.push(0.5 * open(0.07) + 0.5 * open(0.2), thumb ? clamp((-0.2 - p[2]) / 0.34) * 0.6 : clamp((p[1] - 0.6) / 0.5), 0);
  }
  const face = (a: number, b: number, c: number, d: number, turn: boolean) => { if (turn) index.push(a, b, c, a, c, d); else index.push(a, c, b, a, d, c); };
  for (let i = 1; i < n[0] - 1; i++) for (let j = 1; j < n[1] - 1; j++) for (let k = 1; k < n[2] - 1; k++) {
    const o = field[at(i, j, k)] < 0;
    if (o !== field[at(i + 1, j, k)] < 0) face(spot[at(i, j - 1, k - 1)], spot[at(i, j, k - 1)], spot[at(i, j, k)], spot[at(i, j - 1, k)], o);
    if (o !== field[at(i, j + 1, k)] < 0) face(spot[at(i - 1, j, k - 1)], spot[at(i - 1, j, k)], spot[at(i, j, k)], spot[at(i, j, k - 1)], o);
    if (o !== field[at(i, j, k + 1)] < 0) face(spot[at(i - 1, j - 1, k)], spot[at(i, j - 1, k)], spot[at(i, j, k)], spot[at(i - 1, j, k)], o);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute("foam", new THREE.Float32BufferAttribute(foam, 3)); g.setIndex(index);
  made.set(cell, g); return g;
}

const BEND = `float w_ = foam.y * foam.y * (3. - 2. * foam.y), a_ = shape.x * w_ * (1. + .35 * sin(position.z * 9.)), c_ = cos(a_), s_ = sin(a_);`;
/** A big hand in one colour that can bend and give way. */
export class FoamHand {
  readonly obj: THREE.Mesh;
  private shape = new THREE.Vector4(0, 0, 0, 0); private m: THREE.Material;
  /** How far the fingers hang behind, in radians: above 0 they bend towards the palm. And how fast that changes. */
  private bend = 0; private pull = 0; private wide = 0;
  constructor(color: string, small = false) {
    this.m = patch(solid({ color, roughness: 0.92 }), {
      key: "foamhand", uniforms: { shape: { value: this.shape } }, attributes: "attribute vec3 foam;", head: "uniform vec4 shape; varying vec3 vFoam, vIn, vOut;",
      bend: `${BEND} objectNormal.xy = vec2(objectNormal.x * c_ + objectNormal.y * s_, objectNormal.y * c_ - objectNormal.x * s_);`,
      move: `${BEND} vec2 q_ = vec2(position.x, position.y - .58); if (foam.y > 0.) transformed.xy = vec2(q_.x * c_ + q_.y * s_, q_.y * c_ - q_.x * s_ + .58);
        transformed.z *= 1. + shape.y * (.18 + .55 * w_); float palm_ = smoothstep(.12, .4, position.y); transformed.x *= 1. - shape.z * .5 * palm_; transformed.yz *= 1. + shape.z * .1 * palm_; vFoam = foam; vIn = position; vOut = normal;`,
      // Light in the open, darker between the fingers. A seam all around, a star on the palm, and the small holes of foam.
      color: `vec3 own_ = diffuseColor.rgb; float roll_ = step(vIn.y, .143); vec3 c_ = mix(own_, vec3(1., .94, .82), roll_); if (roll_ > .5) c_ = mix(c_, own_, smoothstep(.022, .012, abs(vIn.y - .072)));
        vec2 u_ = vec2(vIn.z, vIn.y - .43); float r_ = length(u_), k_ = abs(mod(atan(u_.x, u_.y) / 1.25664 + 100.5, 1.) - .5) * 1.25664, star_ = r_ * cos(k_) + r_ * sin(k_) * 1.05, e_ = fwidth(star_) + .002, flat_ = smoothstep(.5, .75, abs(vOut.x));
        float print_ = max(smoothstep(.098 + e_, .098 - e_, star_), smoothstep(.014 + e_, .014 - e_, abs(r_ - .205))) * flat_ * (1. - roll_); c_ = mix(c_, vec3(1., .96, .86), print_ * .92);
        vec3 g_ = floor(vIn * 62.); float h_ = fract(sin(dot(g_, vec3(12.99, 78.23, 37.7))) * 43758.5); c_ *= .95 + .07 * h_ - .16 * step(.93, h_); c_ *= 1. - .3 * smoothstep(.011, .004, abs(vIn.x)) * (1. - flat_) * (1. - roll_);
        diffuseColor.rgb = c_ * mix(vec3(.42, .34, .5), vec3(1.), smoothstep(.1, .95, vFoam.x));`,
    });
    this.obj = new THREE.Mesh(handShape(small ? 0.055 : 0.038), this.m); this.obj.castShadow = this.obj.receiveShadow = true; this.obj.frustumCulled = false;
  }
  /** Every frame. `push` = how fast the hand goes towards its palm, `flat` = 0..1 how hard it lies against something now. */
  update(dt: number, push: number, flat = 0): void {
    for (let left = Math.min(dt, 0.05); left > 0; left -= 0.008) { const h = Math.min(0.008, left); this.pull += ((Math.max(-0.7, Math.min(0.85, -push * 0.1)) - this.bend) * 260 - this.pull * 11) * h; this.bend += this.pull * h; }
    this.bend = Math.max(-0.95, Math.min(1.05, this.bend)); this.wide += (flat - this.wide) * Math.min(1, dt * (flat > this.wide ? 60 : 8));
    this.shape.set(this.bend * (1 - this.wide * 0.8), this.wide, this.wide, 0);
  }
  /** Lets it wobble. */
  flick(v: number): void { this.pull += v; }
  dispose(): void { this.m.dispose(); }
}

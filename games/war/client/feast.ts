import * as THREE from "three";
import { HOLE_MEAL } from "../spec.ts";
import { clock, softDot } from "./art.ts";

const EACH = 110, MOST = 12, SWIRL = 5;
const quiet = matchMedia("(prefers-reduced-motion: reduce)");

/** Where something is on its way into the black hole: `e` goes from 0, where it was, to 1. The dust and the planets take the same road. */
export function road(x: number, z: number, e: number, out: { x: number; z: number }): void {
  const a = Math.atan2(z, x) + e * e * SWIRL, r = Math.hypot(x, z) * (1 - e * e); out.x = Math.cos(a) * r; out.z = Math.sin(a) * r;
}

/** Dust that the black hole pulls off the planets that it eats next. The graphics card moves all of it, in one go. */
export class Stream {
  readonly points: THREE.Points;
  private at = new THREE.BufferAttribute(new Float32Array(EACH * MOST * 3), 3); private pull = { value: 0 }; private key = "";
  constructor(pixel: { value: number }, size: number) {
    const g = new THREE.BufferGeometry(), seed = new Float32Array(EACH * MOST * 3);
    for (let i = 0; i < seed.length; i++) seed[i] = Math.random();
    g.setAttribute("position", this.at); g.setAttribute("seed", new THREE.BufferAttribute(seed, 3)); g.setDrawRange(0, 0);
    this.points = new THREE.Points(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { map: { value: softDot() }, k: pixel, t: clock, pull: this.pull, r: { value: size } },
      vertexShader: `attribute vec3 seed; uniform float k, t, pull, r; varying vec3 c; void main() {
        float e = fract(seed.x + t * mix(.10, .24, pull)), q = e * e, a = atan(position.z, position.x) + q * ${SWIRL.toFixed(1)}, far = length(position.xz) * (1. - q), s = seed.y * 6.2832, up = seed.z * 2. - 1., wide = r * (1.15 + .5 * seed.z) * (1. - q);
        vec3 p = vec3(cos(a) * far, position.y * (1. - e), sin(a) * far) + vec3(cos(s) * sqrt(1. - up * up), up, sin(s) * sqrt(1. - up * up)) * wide;
        float on = step(seed.z, pull) * smoothstep(0., .08, e) * smoothstep(1., .9, e);
        c = mix(vec3(1., .42, .16), vec3(1., .86, .62), q) * on * (.55 + .75 * pull);
        vec4 m = modelViewMatrix * vec4(p, 1.); gl_PointSize = on > 0. ? min(60., (.5 + .8 * seed.y) * k / -m.z) : 0.; gl_Position = projectionMatrix * m; }`,
      fragmentShader: "uniform sampler2D map; varying vec3 c; void main() { gl_FragColor = vec4(c * texture2D(map, gl_PointCoord).a, 1.); }" }));
    this.points.frustumCulled = false; this.points.renderOrder = 2; this.points.visible = false;
  }
  /** The planets that lose dust. */
  from(all: readonly { x: number; y: number; z: number }[]): void {
    const key = all.map((o) => `${o.x} ${o.z}`).join(); if (key === this.key) return; this.key = key;
    all.slice(0, MOST).forEach((o, k) => { for (let i = 0; i < EACH; i++) this.at.setXYZ(k * EACH + i, o.x, o.y, o.z); });
    this.at.needsUpdate = true; this.points.geometry.setDrawRange(0, Math.min(MOST, all.length) * EACH);
  }
  /** How hard it pulls, from 0 to 1. */
  update(pull: number): void { this.pull.value = pull; this.points.visible = pull > 0.01; }
}

/** The camera while the black hole eats: it leans in, and it shakes with every planet that goes down. Never when somebody moves the map. */
export class Jolt {
  lean = 0; private hit = 0; private t = 0;
  get still(): boolean { return this.lean < 0.001 && this.hit < 0.001; }
  bump(k = 1): void { if (!quiet.matches) this.hit = Math.min(1.4, this.hit + k); }
  update(dt: number, want: boolean): void { this.lean += ((want && !quiet.matches ? 1 : 0) - this.lean) * (1 - Math.exp(-dt * (want ? 2.4 : 3.6))); this.hit *= Math.exp(-dt * 4.5); this.t += dt; }
  shake(p: THREE.Vector3, d: number): void { if (this.hit < 0.002) return; const k = this.hit * d * HOLE_MEAL.shake; p.x += Math.sin(this.t * 61) * k; p.y += Math.sin(this.t * 53 + 1) * k; p.z += Math.sin(this.t * 47 + 2) * k; }
}

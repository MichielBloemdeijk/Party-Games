import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { clock, noiseUniform } from "../../../core/client/shade.ts";
import { some } from "./looks/shapes.ts";
import { lamplight } from "./lamplight.ts";

const MAX = software ? 500 : 1700, WARN = 220, HIGH = 8, G = 62;
interface Falling { n: number; x: number; y: number; to: number; wait: number; t: number; size: number; turn: number; bounced: boolean }

/** The roof comes down from the outside in: first cracks and a shadow on the floor, then a boulder, and what is behind it is dark and full of rock. */
export class CaveIn {
  readonly obj = new THREE.Group();
  private rocks: THREE.InstancedMesh; private warn: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private spots = new THREE.InstancedBufferAttribute(new Float32Array(WARN * 3), 3);
  private falling: Falling[] = []; private n = 0;
  /** Every block of the map, the outermost first. */
  private order: { i: number; x: number; y: number; edge: number }[] = []; private next = 0; private w = 0; private h = 0;
  private was = 1; private rate = 0;
  /** A boulder hits the ground here. */
  landed: (x: number, y: number, up: number, size: number) => void = () => {};
  /** The roof over these blocks is gone, with everything that stood there. */
  lost: (x: number, y: number) => void = () => {};

  constructor(shape: THREE.BufferGeometry, material: THREE.Material) {
    this.rocks = new THREE.InstancedMesh(shape, material, MAX); this.rocks.setColorAt(0, new THREE.Color("#fff")); this.rocks.castShadow = this.rocks.receiveShadow = true; this.rocks.frustumCulled = false; this.rocks.count = 0;
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); g.index = quad.index; g.setAttribute("position", quad.getAttribute("position")); this.spots.setUsage(THREE.DynamicDrawUsage); g.setAttribute("spot", this.spots); g.instanceCount = 0;
    this.warn = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { noise: noiseUniform, time: clock },
      vertexShader: "attribute vec3 spot; varying vec2 at, mid; varying float k; void main() { k = spot.z; mid = position.xz; vec3 w = vec3(spot.x + position.x * 1.7, .03, spot.y + position.z * 1.7); at = w.xz; gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.); }",
      fragmentShader: `uniform sampler2D noise; uniform float time; varying vec2 at, mid; varying float k;
        void main() { float d = length(mid) * 2., dark = smoothstep(.2 + k * .75, .05, d) * k * .75; vec4 n = texture2D(noise, at * .13), m = texture2D(noise, at * .34 + n.rg * .14);
          float line = smoothstep(.02 + .035 * k, .0, abs(m.r - .5)) * smoothstep(1., .55, d) * smoothstep(0., .35, k), hot = line * (.75 + .25 * sin(time * 17. + at.x * 3.));
          gl_FragColor = vec4(mix(vec3(0.), vec3(2.6, .85, .2), hot), max(dark, hot));
          #include <colorspace_fragment>
        }` }));
    this.warn.frustumCulled = false; this.warn.renderOrder = 2; this.warn.visible = false;
    this.obj.add(this.rocks, this.warn);
  }
  /** How far out this place is: the roof above it is gone when less than that is safe. The same as in the rules. */
  private edge(x: number, y: number): number { return Math.max((Math.abs(x - this.w / 2) - 0.5) / (this.w / 2), (Math.abs(y - this.h / 2) - 0.5) / (this.h / 2)); }
  gone(x: number, y: number): boolean { return this.was < 1 && this.edge(Math.floor(x) + 0.5, Math.floor(y) + 0.5) > this.was; }
  /** Everything is whole again. */
  reset(w: number, h: number): void {
    this.w = w; this.h = h; this.falling = []; this.n = this.rocks.count = this.next = 0; this.was = 1; this.rate = 0; this.warn.visible = false; lamplight.cave.value.set(0, 0, 1e4, 1e4);
    this.order = Array.from({ length: w * h }, (_, i) => { const x = i % w + 0.5, y = Math.floor(i / w) + 0.5; return { i, x, y, edge: this.edge(x, y) - some(i * 5.3) * 0.045 }; }).sort((a, b) => b.edge - a.edge);
  }
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  private boulder(x: number, y: number, to: number, size: number, wait: number, color: THREE.Color): void {
    if (this.n >= MAX) return;
    const n = this.n++; this.rocks.setColorAt(n, this.c.copy(color).multiplyScalar(0.7 + some(n * 2.9) * 0.6)); this.rocks.instanceColor!.needsUpdate = true;
    this.falling.push({ n, x, y, to, wait, t: 0, size, turn: some(n) * 6.3, bounced: false }); this.lay(this.falling[this.falling.length - 1], HIGH, 0);
  }
  private lay(f: Falling, up: number, spin: number): void { const k = f.n; this.rocks.setMatrixAt(k, this.m.compose(this.p.set(f.x, up, f.y), this.q.setFromEuler(this.e.set(some(k * 3) * 0.7 + spin, f.turn, some(k * 7) * 0.7 - spin * 0.6)), this.s.set(f.size * (0.85 + some(k + 5) * 0.35), f.size * (0.7 + some(k + 9) * 0.4), f.size * (0.85 + some(k + 11) * 0.35)))); }

  /** `open` says where there is floor, `top` how high the rock is. */
  update(safe: number, dt: number, open: (i: number) => boolean, top: (i: number) => number, color: THREE.Color, near: (x: number, y: number) => boolean): void {
    if (safe >= 1) { if (this.was < 1) this.reset(this.w, this.h); return; }
    if (dt > 0) this.rate += (Math.max(0, this.was - safe) / dt - this.rate) * (1 - Math.exp(-dt * 5));
    this.was = Math.min(this.was, safe); lamplight.cave.value.set(this.w / 2, this.h / 2, this.w / 2 * safe, this.h / 2 * safe);
    while (this.next < this.order.length && this.order[this.next].edge > safe) {
      const o = this.order[this.next++], r = some(o.i * 1.9);
      this.lost(o.x, o.y);
      if (open(o.i)) { const wait = near(o.x, o.y) ? r * 0.16 : 0; this.boulder(o.x + (r - 0.5) * 0.3, o.y + (some(o.i * 2.3) - 0.5) * 0.3, 0.42, 1.08 + r * 0.25, wait, color); if (r > 0.45) this.boulder(o.x + (some(o.i) - 0.5) * 0.7, o.y + (r - 0.7), 1.05, 0.75 + some(o.i * 4) * 0.35, wait + 0.18, color); }
      else if (r < 0.3) this.boulder(o.x, o.y, top(o.i) + 0.12, 0.7 + r * 1.6, r * 0.5, color);
    }
    for (let k = this.falling.length - 1; k >= 0; k--) {
      const f = this.falling[k]; if ((f.wait -= dt) > 0) continue;
      f.t += dt; let up = HIGH - 0.5 * G * f.t * f.t;
      if (f.bounced) up = f.to + Math.max(0, 2.4 * f.t - 0.5 * 20 * f.t * f.t);
      else if (up <= f.to) { f.bounced = true; f.t = 0; up = f.to; this.landed(f.x, f.y, f.to, f.size); }
      const done = f.bounced && f.t > 0.24; this.lay(f, done ? f.to : up, f.bounced ? 0 : (HIGH - up) * 0.25 - 2); if (done) { this.falling[k] = this.falling[this.falling.length - 1]; this.falling.pop(); }
      this.rocks.instanceMatrix.needsUpdate = true;
    }
    this.rocks.count = this.n;
    // What falls next: about a second ahead of it.
    const ahead = Math.max(0.035, Math.min(0.16, this.rate * 1.1)); let n = 0;
    for (let k = this.next; k < this.order.length && n < WARN; k++) { const o = this.order[k], d = (safe - o.edge) / ahead; if (d > 1) break; if (open(o.i) && near(o.x, o.y)) this.spots.setXYZ(n++, o.x, o.y, 1 - d); }
    this.warn.geometry.instanceCount = n; this.warn.visible = n > 0; if (n) this.spots.needsUpdate = true;
  }
}

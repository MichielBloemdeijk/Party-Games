import * as THREE from "three";
import { place } from "./glow.ts";
import { software } from "../../../core/client/device.ts";
import { clock } from "../../../core/client/shade.ts";
import type { Ground } from "../ground.ts";
import type { Laser } from "../place.ts";
import { G, mat, put, still } from "./shapes.ts";

const RAYS = software ? 15 : 41, BLEND = { transparent: true, depthWrite: false, toneMapped: false, blending: THREE.CustomBlending, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, side: THREE.DoubleSide } as const;
/** The light that a guard or a camera sees by: a pool on the floor that stops at walls, and a beam through the air. What is in it, is seen. */
export class Cone {
  readonly obj = new THREE.Group();
  private at = new Float32Array((RAYS + 1) * 3); private air = new Float32Array((RAYS + 1) * 3);
  private geo = new THREE.BufferGeometry(); private high = new THREE.BufferGeometry();
  private u = { from: { value: new THREE.Vector2() }, dir: { value: 0 }, wide: { value: 1 }, far: { value: 1 }, tint: { value: new THREE.Color() }, power: { value: 1 }, time: clock };
  private pool: THREE.ShaderMaterial; private fog: THREE.ShaderMaterial;
  constructor(private lamp: number) {
    const index: number[] = []; for (let i = 1; i < RAYS; i++) index.push(0, i + 1, i);
    this.geo.setAttribute("position", new THREE.BufferAttribute(this.at, 3)); this.geo.setIndex(index); this.high.setAttribute("position", new THREE.BufferAttribute(this.air, 3)); this.high.setIndex(index);
    const vertexShader = "varying vec2 q; uniform vec2 from; void main() { q = position.xz - from; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }", head = "varying vec2 q; uniform float dir, wide, far, power, time; uniform vec3 tint;\nfloat side() { float a = atan(q.y, q.x) - dir; return abs(atan(sin(a), cos(a))) / wide; }";
    this.pool = new THREE.ShaderMaterial({ ...BLEND, blendSrc: THREE.DstColorFactor, blendDst: THREE.OneFactor, uniforms: this.u, vertexShader, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      fragmentShader: `${head} void main() { float d = length(q) / far, s = side(), k = smoothstep(1., .72, s) * smoothstep(1., .55, d) * (1. - .45 * d) + .5 * smoothstep(.3, 0., length(q)); float ring = smoothstep(.06, .0, abs(s - .55)) * .16; gl_FragColor = vec4(tint * power * (k * (6.5 + 3. * smoothstep(.5, .0, s)) + ring * k), 1.); }` });
    this.fog = new THREE.ShaderMaterial({ ...BLEND, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: this.u, vertexShader,
      fragmentShader: `${head} void main() { float d = length(q) / far, s = side(), rim = smoothstep(.9, .97, s) * smoothstep(1., .985, s) + smoothstep(.93, .975, d) * smoothstep(1., .985, d) * step(s, 1.); float k = smoothstep(1., .5, s) * pow(max(0., 1. - d), 1.3) * .34 + .06; gl_FragColor = vec4(tint * power * (k + rim * .3) * smoothstep(1.02, .99, d), 1.); }` });
    const a = new THREE.Mesh(this.geo, this.pool), b = new THREE.Mesh(this.high, this.fog); a.frustumCulled = b.frustumCulled = false; a.renderOrder = 2; b.renderOrder = 5; a.layers.enable(1);
    this.obj.add(a, b);
  }
  set(ground: Ground, x: number, y: number, a: number, wide: number, far: number, color: THREE.ColorRepresentation, power: number): void {
    const { at, air, u } = this;
    at[0] = air[0] = x; at[1] = 0.04; at[2] = air[2] = y; air[1] = this.lamp;
    for (let i = 0; i < RAYS; i++) {
      const b = a + (i / (RAYS - 1) * 2 - 1) * wide, c = Math.cos(b), s = Math.sin(b);
      let d = 0.2; while (d < far && !ground.tall(x + c * d, y + s * d)) d += 0.2;
      if (d < far) { d -= 0.2; for (let n = 0; n < 3; n++) { const h = 0.1 / 2 ** n; if (!ground.tall(x + c * (d + h), y + s * (d + h))) d += h; } }
      d = Math.min(d + 0.05, far);
      const k = i * 3 + 3; at[k] = air[k] = x + c * d; at[k + 1] = 0.04; at[k + 2] = air[k + 2] = y + s * d; air[k + 1] = 0.05 + this.lamp * (1 - d / far) * 0.8;
    }
    this.geo.attributes.position.needsUpdate = this.high.attributes.position.needsUpdate = true;
    u.from.value.set(x, y); u.dir.value = a; u.wide.value = wide; u.far.value = far; u.tint.value.set(color); u.power.value = power;
  }
  free(): void { this.obj.removeFromParent(); this.geo.dispose(); this.high.dispose(); this.pool.dispose(); this.fog.dispose(); }
}

/** Three beams above each other, with their boxes on the walls. */
export class Beam {
  readonly obj = new THREE.Group();
  private on = 0;
  private light: THREE.ShaderMaterial; private rays: THREE.Mesh; private zap = 0;
  constructor(l: Laser) {
    const long = Math.hypot(l.x2 - l.x, l.y2 - l.y), a = Math.atan2(l.y2 - l.y, l.x2 - l.x), at: number[] = [], uv: number[] = [], ix: number[] = [];
    const strip = (y: number, w: number, flat: number) => { for (const d of flat ? [1] : [0, 1]) { const i = at.length / 3; for (const [u, v] of [[0, -1], [1, -1], [1, 1], [0, 1]]) { at.push(u * long, y + (d ? 0 : v * w), d ? v * w : 0); uv.push(v, flat, u); } ix.push(i, i + 1, i + 2, i, i + 2, i + 3); } };
    for (const y of [0.3, 0.72, 1.14]) strip(y, 0.13, 0); strip(0.03, 0.85, 1);
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("k", new THREE.Float32BufferAttribute(uv, 3)); g.setIndex(ix);
    this.light = new THREE.ShaderMaterial({ ...BLEND, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { power: { value: 1 }, time: clock, warn: { value: 0 } },
      vertexShader: "attribute vec3 k; varying vec3 q; varying vec3 w; void main() { q = k; vec4 p = modelMatrix * vec4(position, 1.); w = p.xyz; gl_Position = projectionMatrix * viewMatrix * p; }",
      fragmentShader: "varying vec3 q, w; uniform float power, time, warn; void main() { float r = min(1., abs(q.x)), core = smoothstep(.2, .06, r), haze = pow(1. - r, 2.4), dust = .8 + .2 * sin(w.x * 9. + w.z * 9. + time * 5.); vec3 c = q.y > .5 ? vec3(1., .03, .02) * pow(1. - r, 2.) * .16 : vec3(2.2, .16, .12) * core + vec3(.55, .02, .02) * haze * dust; float dots = step(.5, fract(q.z * 14. - time * 2.)); gl_FragColor = vec4(c * mix(power, .28 * dots, warn), 1.); }" });
    this.rays = new THREE.Mesh(g, this.light); this.rays.renderOrder = 5; this.rays.layers.enable(1);
    const box = new THREE.Group(); for (const u of [0.05, long - 0.05]) { put(box, G.box, mat("#2a3042", { metal: 0.6, rough: 0.35 }), u, 0.72, 0, [0.16, 1.2, 0.2]); for (const y of [0.3, 0.72, 1.14]) put(box, G.ball, mat("#ff4a3a", { glow: 2.4 }), u + (u < 1 ? 0.08 : -0.08), y, 0, 0.05); }
    this.obj.add(still(box), this.rays); this.obj.position.set(l.x, 0, l.y); this.obj.rotation.y = -a;
  }
  /** Somebody walked through it. */
  hit(): void { this.zap = 1; }
  step(dt: number, on: boolean, soon: boolean, now: number): void {
    this.zap = Math.max(0, this.zap - dt * 1.6); this.on += ((on ? 1 : 0) - this.on) * Math.min(1, dt * 22);
    this.light.uniforms.power.value = this.on * (1 + this.zap * 2.5 * (Math.sin(now * 60) > 0 ? 1 : 0)); this.light.uniforms.warn.value = this.on < 0.1 && soon ? 1 : 0; this.rays.visible = this.on > 0.02 || soon;
  }
  free(): void { this.obj.removeFromParent(); this.rays.geometry.dispose(); this.light.dispose(); }
}

/** Light that streams out of the vault when it opens. */
export class Rays {
  readonly obj: THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private t = 9;
  constructor() {
    this.obj = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...BLEND, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, uniforms: { t: { value: 0 } }, vertexShader: "varying vec2 q; void main() { q = position.xy * 2.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * 13.; gl_Position = projectionMatrix * p; }",
      fragmentShader: "varying vec2 q; uniform float t; void main() { float r = length(q), a = atan(q.y, q.x), s = .5 + .5 * sin(a * 9. + t * .7) * sin(a * 5. - t * 1.1), k = smoothstep(0., .12, t) * mix(.3, 1., smoothstep(.55, .2, t)) * smoothstep(2.6, .9, t); gl_FragColor = vec4(vec3(1.5, 1., .32) * (pow(s, 2.) * pow(max(0., 1. - r), 1.7) * .8 + pow(max(0., 1. - r * 1.6), 4.) * 1.6) * k, 1.); }" }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 7; this.obj.visible = false;
  }
  go(x: number, y: number): void { this.t = 0; this.obj.position.set(x, 1, y); }
  step(dt: number): void { this.t += dt; this.obj.visible = this.t < 3.4; this.obj.material.uniforms.t.value = this.t; }
}

/** Points of light that flash for a moment on what is worth something. */
export class Glints {
  readonly obj: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private born: Float32Array; private n = 0; private m = new THREE.Matrix4(); private time = 0; private all = software ? 24 : 96;
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1); this.born = new Float32Array(this.all * 2).fill(-9); g.setAttribute("born", new THREE.InstancedBufferAttribute(this.born, 2));
    this.obj = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({ ...BLEND, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, uniforms: { now: { value: 0 } },
      vertexShader: "attribute vec2 born; uniform float now; varying vec2 q; varying float k; void main() { q = position.xy * 2.; float t = (now - born.x) / .55; k = t > 0. && t < 1. ? sin(t * 3.1416) : 0.; vec4 p = viewMatrix * instanceMatrix * vec4(0., 0., 0., 1.); float a = t * .9; p.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * position.xy * born.y * k; p.z += .6; gl_Position = projectionMatrix * p; }",
      fragmentShader: "varying vec2 q; varying float k; void main() { vec2 a = abs(q); float r = length(q), s = max(0., 1. - r) * (.035 / (a.x * a.y * 9. + .035)) * smoothstep(1., .1, max(a.x, a.y)); gl_FragColor = vec4(vec3(1.7, 1.35, .75) * (s + .8 * pow(max(0., 1. - r * 2.6), 2.)) * k, 1.); }" }), this.all);
    this.obj.frustumCulled = false; this.obj.renderOrder = 6; for (let i = 0; i < this.all; i++) this.obj.setMatrixAt(i, this.m.makeTranslation(0, -90, 0));
  }
  add(x: number, y: number, z: number, size: number): void { const i = this.n = (this.n + 1) % this.all; this.obj.setMatrixAt(i, this.m.makeTranslation(x, y, z)); this.born[i * 2] = this.time; this.born[i * 2 + 1] = size; this.obj.instanceMatrix.needsUpdate = this.obj.geometry.attributes.born.needsUpdate = true; }
  step(dt: number): void { this.time += dt; this.obj.material.uniforms.now.value = this.time; }
}

/** Water on the floor: a splash with a rim of light, and small waves that never lie still. */
export const puddle = new THREE.ShaderMaterial({
  transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, uniforms: { now: { value: 0 } },
  vertexShader: "varying vec2 q; varying vec3 at; void main() { q = position.xz; vec4 w = modelMatrix * vec4(position, 1.); at = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }",
  fragmentShader: `varying vec2 q; varying vec3 at; uniform float now;
    void main() { float a = atan(q.y, q.x) + at.x * .01, s = floor(at.x - q.x) * 1.7 + floor(at.z - q.y), r = length(q) / (.8 + .11 * sin(a * 3. + s) + .07 * sin(a * 5. - s * 2.) + .035 * sin(a * 9. + s));
      float in_ = smoothstep(1., .965, r); if (in_ < .01) discard;
      vec2 g = at.xz * 3.; float w1 = sin(g.x * 1.7 + now * 1.6 + sin(g.y * 1.3 + now)) + sin(g.y * 2.1 - now * 1.3 + sin(g.x * 1.9)), w2 = sin(g.x * 4.3 - g.y * 2.7 + now * 2.2 + w1);
      float rim = smoothstep(.8, .95, r) * smoothstep(1., .97, r), glint = smoothstep(1.35, 1.75, w1 + w2 * .35) * smoothstep(1., .7, r), side = dot(normalize(q + 1e-4), normalize(vec2(-.6, -.8)));
      vec3 c = vec3(.03, .12, .2) + vec3(.35, .62, .8) * rim * (.45 + .55 * side) + vec3(.55, .75, .9) * glint * .55;
      gl_FragColor = vec4(c, in_ * (.42 + .4 * rim + .45 * glint)); }`,
});

export interface Puff { n?: number; vx?: number; vz?: number; up?: number; wide?: number; size?: number; life?: number; alpha?: number; color?: string }
/** Smoke and steam, in clouds with a light and a dark side. It takes the light of the place where it is, so it turns red and blue near the police. */
export class Puffs {
  readonly obj: THREE.InstancedMesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;
  private all = software ? 60 : 220; private n = 0; private time = 0; private m = new THREE.Matrix4(); private c = new THREE.Color();
  private a: Float32Array; private v: Float32Array; private t: Float32Array;
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1), attribute = (name: string) => { const a = new Float32Array(this.all * 4); g.setAttribute(name, new THREE.InstancedBufferAttribute(a, 4)); return a; };
    this.a = attribute("born"); this.v = attribute("vel"); this.t = attribute("tint"); for (let i = 0; i < this.all; i++) this.a[i * 4] = -99;
    this.obj = new THREE.InstancedMesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, uniforms: { now: { value: 0 }, lamps: place.lamps, scale: place.scale, night: place.night, cops: place.cops, mains: place.mains },
      vertexShader: `attribute vec4 born, vel, tint; uniform float now, mains; uniform sampler2D lamps; uniform vec2 scale; uniform vec3 night; uniform vec4 cops[3]; varying vec2 q; varying vec4 c; varying float k, seed;
        void main() { q = position.xy * 2.; seed = vel.w; float t = (now - born.x) / born.y; k = t; if (t < 0. || t > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec3 at = (instanceMatrix * vec4(0., 0., 0., 1.)).xyz + vel.xyz * born.y * (1. - exp(-t * 2.4)) / 2.4; at.y = max(at.y, .12);
          float s = born.z * (.45 + 1.1 * sqrt(t)), r = seed * 6.28 + t * (seed - .5) * 2.; vec4 p = viewMatrix * vec4(at, 1.); p.xy += mat2(cos(r), sin(r), -sin(r), cos(r)) * position.xy * s; p.z += .3; gl_Position = projectionMatrix * p; q = mat2(cos(r), sin(r), -sin(r), cos(r)) * q;
          vec3 l = night * .8 + texture2D(lamps, (at.xz + 7.) * scale).rgb * mix(.1, .75, mains); for (int i = 0; i < 3; i++) { vec2 d = at.xz - cops[i].xy; l += (cops[i].w > .5 ? vec3(.1, .25, 1.4) : vec3(1.4, .08, .12)) * cops[i].z / (1. + dot(d, d) * .06); }
          c = vec4(tint.rgb * l, tint.a * smoothstep(0., .12, t) * pow(1. - t, 1.3)); }`,
      fragmentShader: `varying vec2 q; varying vec4 c; varying float k, seed;
        float h(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1., 0.)), f.x), mix(h(i + vec2(0., 1.)), h(i + 1.), f.x), f.y); }
        void main() { vec2 p = q * 1.7 + seed * 31.; float f = n(p) * .55 + n(p * 2.3 + k) * .3 + n(p * 5.) * .15, d = 1. - length(q) - (f - .3) * .75 - k * .25, a = smoothstep(0., .42, d); if (a < .01) discard;
          float up = .68 + .5 * smoothstep(-.7, .8, q.y - q.x * .5) + (f - .5) * .5; gl_FragColor = vec4(c.rgb * up, a * c.a); }`,
    }), this.all);
    this.obj.frustumCulled = false; this.obj.renderOrder = 5;
  }
  add(x: number, y: number, z: number, o: Puff = {}): void {
    for (let j = o.n ?? 1; j > 0; j--) {
      const i = this.n = (this.n + 1) % this.all, w = o.wide ?? 0.4, a = Math.random() * 6.28, r = Math.sqrt(Math.random()) * w; this.c.set(o.color ?? "#cfd6ea");
      this.obj.setMatrixAt(i, this.m.makeTranslation(x + Math.cos(a) * r * 0.2, y, z + Math.sin(a) * r * 0.2));
      this.a.set([this.time, (o.life ?? 1) * (0.75 + Math.random() * 0.5), (o.size ?? 1) * (0.7 + Math.random() * 0.6), 0], i * 4); this.v.set([(o.vx ?? 0) + Math.cos(a) * r, (o.up ?? 1) * (0.7 + Math.random() * 0.6), (o.vz ?? 0) + Math.sin(a) * r, Math.random()], i * 4); this.t.set([this.c.r, this.c.g, this.c.b, o.alpha ?? 0.5], i * 4);
    }
    this.obj.instanceMatrix.needsUpdate = true; for (const k of ["born", "vel", "tint"]) this.obj.geometry.attributes[k].needsUpdate = true;
  }
  step(dt: number): void { this.time += dt; this.obj.material.uniforms.now.value = this.time; }
}

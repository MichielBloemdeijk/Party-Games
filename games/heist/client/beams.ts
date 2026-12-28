import * as THREE from "three";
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
      fragmentShader: "varying vec3 q, w; uniform float power, time, warn; void main() { float r = abs(q.x), core = smoothstep(.2, .06, r), haze = pow(1. - r, 2.4), dust = .8 + .2 * sin(w.x * 9. + w.z * 9. + time * 5.); vec3 c = q.y > .5 ? vec3(1., .03, .02) * pow(1. - r, 2.) * .16 : vec3(2.2, .16, .12) * core + vec3(.55, .02, .02) * haze * dust; float dots = step(.5, fract(q.z * 14. - time * 2.)); gl_FragColor = vec4(c * mix(power, .28 * dots, warn), 1.); }" });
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
    this.obj = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ ...BLEND, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, depthTest: false, uniforms: { t: { value: 0 } }, vertexShader: "varying vec2 q; void main() { q = position.xy * 2.; vec4 p = modelViewMatrix * vec4(0., 0., 0., 1.); p.xy += position.xy * 15.; gl_Position = projectionMatrix * p; }",
      fragmentShader: "varying vec2 q; uniform float t; void main() { float r = length(q), a = atan(q.y, q.x), s = .5 + .5 * sin(a * 9. + t * .7) * sin(a * 5. - t * 1.1), k = smoothstep(0., .25, t) * smoothstep(3.4, 1.4, t); gl_FragColor = vec4(vec3(1.5, 1., .32) * (pow(s, 2.) * pow(max(0., 1. - r), 1.7) * .8 + pow(max(0., 1. - r * 1.6), 4.) * 1.6) * k, 1.); }" }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 7; this.obj.visible = false;
  }
  go(x: number, y: number): void { this.t = 0; this.obj.position.set(x, 1, y); }
  step(dt: number): void { this.t += dt; this.obj.visible = this.t < 3.4; this.obj.material.uniforms.t.value = this.t; }
}

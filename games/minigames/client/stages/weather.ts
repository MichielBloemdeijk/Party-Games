import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock, patch } from "../../../../core/client/shade.ts";

// Snow that falls, snow that remembers feet, lines that rockets are going to fly, and fireworks. Each is one draw call.

const OVER = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const LIGHT = { side: THREE.DoubleSide, transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
const END = "\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n";
const quads = (n: number, names: Record<string, number>) => {
  const g = new THREE.InstancedBufferGeometry(), q = new THREE.PlaneGeometry(2, 2), data = {} as Record<string, THREE.InstancedBufferAttribute>;
  g.index = q.index; g.setAttribute("position", q.getAttribute("position"));
  for (const k in names) { data[k] = new THREE.InstancedBufferAttribute(new Float32Array(n * names[k]), names[k]); g.setAttribute(k, data[k]); }
  g.instanceCount = n;
  return { g, data };
};
const free = (m: THREE.Mesh) => () => { m.geometry.dispose(); (m.material as THREE.Material).dispose(); };

/** Flakes in a box around the camera's subject, that never run out. `wind` is metres a second. */
export class Snowfall {
  readonly obj: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  constructor(many: number, box: [number, number, number], o: { wind?: [number, number]; size?: number; fall?: number; color?: string } = {}) {
    const { g, data } = quads(software ? Math.min(many, 120) : many, { seed: 4 });
    for (let i = 0; i < data.seed.array.length; i++) data.seed.array[i] = Math.random();
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, uniforms: { time: clock, box: { value: new THREE.Vector3(...box) }, mid: { value: new THREE.Vector3() }, wind: { value: new THREE.Vector2(...(o.wind ?? [0.5, 0.2])) }, size: { value: o.size ?? 0.05 }, fall: { value: o.fall ?? 1.1 }, color: { value: new THREE.Color(o.color ?? "#eef4ff") }, power: { value: 1 } },
      vertexShader: `attribute vec4 seed; uniform float time, size, fall; uniform vec3 box, mid; uniform vec2 wind; varying vec2 p; varying float a;
        void main() { p = position.xy; float s = .6 + seed.w * .9; vec3 q = seed.xyz * box; q.y -= time * fall * s; q.xz += wind * time * (.7 + seed.w * .6) + vec2(sin(time * 1.3 * s + seed.x * 40.), cos(time * 1.1 * s + seed.z * 40.)) * .22;
          vec3 low = mid - box * vec3(.5, 0., .5); q = mod(q - low, box) + low; float up = (q.y - low.y) / box.y; vec4 m = viewMatrix * vec4(q, 1.); m.xy += p * size * s; a = smoothstep(0., .06, up) * smoothstep(1., .8, up) * smoothstep(1.5, 4., -m.z) * (.45 + .55 * seed.w); gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 p; varying float a; uniform vec3 color; uniform float power; void main() { float k = smoothstep(1., .25, length(p)) * a * power; if (k < .01) discard; gl_FragColor = vec4(color, k);${END}}` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 8; this.obj.userData.free = free(this.obj);
  }
  at(x: number, y: number, z: number): void { (this.obj.material.uniforms.mid.value as THREE.Vector3).set(x, y, z); }
  set power(v: number) { this.obj.material.uniforms.power.value = v; this.obj.visible = v > 0.01; }
  wind(x: number, z: number): void { this.obj.material.uniforms.wind.value.set(x, z); }
}

/** Remembers where feet, snowballs and fire have been. The snow of `material` gets lower and darker there, and slowly full again. */
export class Tracks {
  private n: number; private data: Uint8Array; private map: THREE.DataTexture; private half: number; private row = 0; private wait = 0; private dirty = true;
  constructor(half: number, material: THREE.Material, light = false) {
    this.half = half; this.n = light ? 256 : 512; this.data = new Uint8Array(this.n * this.n * 2);
    this.map = new THREE.DataTexture(this.data, this.n, this.n, THREE.RGFormat); this.map.magFilter = this.map.minFilter = THREE.LinearFilter; this.map.needsUpdate = true;
    // The material is shared, so the picture is handed over through what never changes.
    HOLD.map.value = this.map; HOLD.size.value = 1 / (half * 2);
    patch(material, {
      key: "tracks", uniforms: { trackMap: HOLD.map, trackSize: HOLD.size }, head: "uniform sampler2D trackMap; uniform float trackSize; vec2 trodden(vec2 at) { vec2 t = at * trackSize + .5; vec2 e = smoothstep(vec2(0.), vec2(.01), t) * smoothstep(vec2(1.), vec2(.99), t); return texture2D(trackMap, t).rg * e.x * e.y; }",
      color: "vec2 t_ = trodden(vAt.xz); diffuseColor.rgb *= mix(vec3(1.), vec3(.6, .68, .86), t_.x * .85); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.09, .08, .12), t_.y * .8);",
      normal: "float o_ = 1.2 / 512. / trackSize; vec2 g_ = vec2(trodden(vAt.xz + vec2(o_, 0.)).x - trodden(vAt.xz - vec2(o_, 0.)).x, trodden(vAt.xz + vec2(0., o_)).x - trodden(vAt.xz - vec2(0., o_)).x); normal = normalize(normal + (viewMatrix * vec4(g_.x, 0., g_.y, 0.)).xyz * .85);",
    });
  }
  /** One soft spot. `a` is which way it is long, `soot` makes it black. */
  mark(x: number, z: number, r: number, long = r, a = 0, deep = 1, soot = false): void {
    const n = this.n, k = n / (this.half * 2), cx = (x + this.half) * k, cy = (z + this.half) * k, R = Math.max(r, long) * k + 1.5, c = Math.cos(a), s = Math.sin(a), ch = soot ? 1 : 0;
    for (let j = Math.max(0, Math.floor(cy - R)); j <= Math.min(n - 1, cy + R); j++) for (let i = Math.max(0, Math.floor(cx - R)); i <= Math.min(n - 1, cx + R); i++) {
      const dx = i - cx, dy = j - cy, u = (dx * c + dy * s) / (long * k + 0.4), v = (-dx * s + dy * c) / (r * k + 0.4), d = u * u + v * v;
      if (d > 1) continue;
      const at = (j * n + i) * 2 + ch, w = Math.min(255, (1 - d) * 2.4 * 255 * deep); if (this.data[at] < w) this.data[at] = w;
    }
    this.dirty = true;
  }
  /** `fill` is how many seconds it takes until everything is white again. */
  update(dt: number, fill = 26): void {
    // A few rows each frame: that costs nothing, and nobody sees it.
    const n = this.n, rows = Math.ceil(n * Math.min(1, dt * 2)), less = Math.max(1, Math.round(255 / (fill * 2)));
    for (let k = 0; k < rows; k++) { this.row = (this.row + 1) % n; for (let i = this.row * n * 2, e = i + n * 2; i < e; i++) if (this.data[i]) this.data[i] = Math.max(0, this.data[i] - less); }
    if ((this.wait -= dt) < 0 && this.dirty) { this.wait = 0.07; this.dirty = false; this.map.needsUpdate = true; }
    if (!this.row) this.dirty = true;
  }
  dispose(): void { this.map.dispose(); if (HOLD.map.value === this.map) HOLD.map.value = null; }
}
const HOLD: { map: { value: THREE.Texture | null }; size: { value: number } } = { map: { value: null }, size: { value: 0.05 } };

/** What a line says: nothing for you, this one hits you, your own, or the giant. */
export const CALM = 0, HIT = 1, OWN = 2, GIANT = 3;
/** Bands of light on the floor with arrows that run through them. */
export class Lanes {
  readonly obj: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private ends: THREE.InstancedBufferAttribute; private tint: THREE.InstancedBufferAttribute; private look: THREE.InstancedBufferAttribute; private n = 0; private c = new THREE.Color();
  constructor(max: number) {
    const { g, data } = quads(max, { ends: 4, tint: 4, look: 4 }); this.ends = data.ends; this.tint = data.tint; this.look = data.look; g.instanceCount = 0;
    for (const a of [this.ends, this.tint, this.look]) a.setUsage(THREE.DynamicDrawUsage);
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...OVER, side: THREE.DoubleSide, uniforms: { time: clock }, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
      vertexShader: `attribute vec4 ends, tint, look; varying vec2 q; varying vec4 c, k; varying float len; void main() { vec2 d = ends.zw - ends.xy; len = length(d); d /= max(len, .001); q = vec2((position.x * .5 + .5) * len, position.y); vec2 at = ends.xy + d * q.x + vec2(-d.y, d.x) * q.y * look.x; c = tint; k = look; gl_Position = projectionMatrix * viewMatrix * vec4(at.x, .035, at.y, 1.); }`,
      fragmentShader: `uniform float time; varying vec2 q; varying vec4 c, k; varying float len; void main() { float y = abs(q.y), e = fwidth(q.y) * 1.2, away = q.x + k.y;
        float run = fract((away + y * k.x * .9 - time * k.z) / 1.15), fx = fwidth(away / 1.15) * 1.5, arrow = smoothstep(.0, .06 + fx, run) * smoothstep(.5, .44 - fx, run) * smoothstep(.8, .74, y);
        float inside = smoothstep(1., 1. - e, y), rim = smoothstep(.84 - e, .88, y) * inside, a; vec3 l = c.rgb;
        if (k.w < .5) a = .1 * inside + arrow * .16 + rim * .3;
        else if (k.w < 1.5) { a = (.66 + arrow * .3 + rim * .34) * inside; l = mix(l * vec3(.82, .5, .5), vec3(1., .84, .74), arrow * .8) + rim * vec3(.35, .05, .02); }
        else if (k.w < 2.5) a = smoothstep(1., .5, y) * step(.42, fract(away * 1.25));
        else { float band = smoothstep(.76 - e, .78, y) * inside, tape = step(.5, fract((away + q.y * k.x * .8) / .9)); a = max(.68 * inside + arrow * .2, band * .97); l = mix(mix(l, vec3(1., .45, .3), arrow * .7), mix(vec3(.05, .04, .08), vec3(1., .76, .1), tape), band); }
        a *= c.a; if (a < .01) discard; gl_FragColor = vec4(l, min(a, 1.));${END}}` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 2; this.obj.userData.free = free(this.obj);
  }
  clear(): void { this.n = 0; }
  /** From a to b, `half` as wide. `far` is how long the way before it was, so that the arrows go on around a corner. `kind` is CALM, HIT, OWN or GIANT. */
  add(ax: number, ay: number, bx: number, by: number, half: number, color: THREE.ColorRepresentation, alpha: number, far = 0, speed = 3, kind = CALM): void {
    if (this.n >= this.ends.count) return;
    const i = this.n++; this.ends.setXYZW(i, ax, ay, bx, by); this.c.set(color); this.tint.setXYZW(i, this.c.r, this.c.g, this.c.b, alpha); this.look.setXYZW(i, half, far, speed, kind);
  }
  done(): void { this.obj.geometry.instanceCount = this.n; this.obj.visible = this.n > 0; for (const a of [this.ends, this.tint, this.look]) a.needsUpdate = true; }
}

/** Fireworks high in the air. The graphics card moves every star, so hundreds of them cost nothing. */
export class Fireworks {
  readonly obj: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private from: THREE.InstancedBufferAttribute; private go: THREE.InstancedBufferAttribute; private tint: THREE.InstancedBufferAttribute; private next = 0; private c = new THREE.Color(); private max: number;
  constructor(max: number) {
    this.max = software ? Math.min(400, max) : max; const { g, data } = quads(this.max, { from: 4, go: 4, tint: 4 }); this.from = data.from; this.go = data.go; this.tint = data.tint; this.from.array.fill(-999);
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ ...LIGHT, uniforms: { time: clock },
      vertexShader: `attribute vec4 from, go, tint; uniform float time; varying vec2 p; varying vec3 c;
        vec3 at(float t) { bool big = tint.w > 2.5; float k = big ? 1.7 : tint.w > 1.5 ? 1.1 : 2.1; return from.xyz + go.xyz * (1. - exp(-k * t)) / k - vec3(0., (big ? .8 : tint.w > 1.5 ? 1.9 : .9) * t * t, 0.); }
        void main() { p = position.xy; float t = time - from.w, u = t / go.w; if (t < 0. || u > 1.) { gl_Position = vec4(2., 2., 2., 1.); return; }
          vec4 a = viewMatrix * vec4(at(t), 1.), b = viewMatrix * vec4(at(max(0., t - (tint.w > 2.5 ? .16 + .4 * u : tint.w > 1.5 ? .3 : .13))), 1.); vec2 d = a.xy - b.xy; float l = length(d); d = l > .001 ? d / l : vec2(0., 1.);
          float w = (tint.w > 2.5 ? .14 : .085) * (1. - u * .4) * (-a.z / 26. * .5 + .6); vec4 m = mix(b, a, p.y * .5 + .5); m.xy += d * p.y * w + vec2(-d.y, d.x) * p.x * w;
          float seed = fract(go.x * 7.13 + go.y * 3.7 + go.z * 5.1), blink = tint.w > .5 && tint.w < 1.5 ? mix(1., step(.5, fract(time * 9. + seed * 7.)), smoothstep(.35, .5, u)) : 1.;
          c = mix(vec3(dot(tint.rgb, vec3(.33))), tint.rgb, smoothstep(0., .08, u)) * mix(.12, 1., smoothstep(0., .13, u)) * (1. - smoothstep(.55, 1., u)) * blink; gl_Position = projectionMatrix * m; }`,
      fragmentShader: `varying vec2 p; varying vec3 c; void main() { float a = smoothstep(1., .1, abs(p.x)) * smoothstep(-1.05, .7, p.y) * smoothstep(1., .75, p.y); gl_FragColor = vec4(c * a, 1.);${END}}` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 6; this.obj.userData.free = free(this.obj);
  }
  private star(x: number, y: number, z: number, vx: number, vy: number, vz: number, life: number, kind: number, wait: number): void {
    const i = this.next++ % this.max; this.from.setXYZW(i, x, y, z, clock.value + wait); this.go.setXYZW(i, vx, vy, vz, life); this.tint.setXYZW(i, this.c.r, this.c.g, this.c.b, kind);
  }
  /** A burst of `size` metres. Shapes: ball, ring, willow (hangs down), heart or star. */
  burst(x: number, y: number, z: number, size: number, color: THREE.ColorRepresentation, shape: "ball" | "ring" | "willow" | "heart" | "star" = "ball", second?: THREE.ColorRepresentation, many = 90, wait = 0): void {
    if (software) many *= 0.3;
    const turn = Math.random() * 7, lean = Math.random() * 1.2 - 0.6;
    for (let i = 0; i < many; i++) {
      let a: number, b: number, c: number; const two = second && i % 3 === 0;
      if (shape === "ball" || shape === "willow") { const u = 1 - (2 * (i + 0.5)) / many, w = Math.sqrt(1 - u * u), f = i * 2.39996 + turn; a = Math.cos(f) * w; b = u; c = Math.sin(f) * w; if (two) { a *= 0.5; b *= 0.5; c *= 0.5; } }
      else if (shape === "ring") { const f = (i / many) * Math.PI * 2; a = Math.cos(f); b = Math.sin(f) * Math.sin(lean) + (two ? 0.02 : 0); c = Math.sin(f) * Math.cos(lean); if (two) { a *= 0.45; b *= 0.45; c *= 0.45; } }
      else { const f = (i / many) * Math.PI * 2; if (shape === "heart") { a = Math.sin(f) ** 3; b = (13 * Math.cos(f) - 5 * Math.cos(2 * f) - 2 * Math.cos(3 * f) - Math.cos(4 * f)) / 16; } else { const r = 0.55 + 0.45 * Math.cos(((f * 5) % (Math.PI * 2)) - 0) ; a = Math.sin(f) * r; b = Math.cos(f) * r; } c = (Math.random() - 0.5) * 0.08; }
      const kick = size * (shape === "willow" ? 1.5 : 2.3) * (shape === "ball" || shape === "willow" ? 0.86 + Math.random() * 0.2 : 1);
      this.c.set(two ? second! : color).multiplyScalar(shape === "willow" ? 1.5 : 1.9);
      this.star(x, y, z, a * kick, b * kick + 0.6, c * kick, (shape === "willow" ? 2.6 : 1.5) * (0.8 + Math.random() * 0.35), shape === "willow" ? 2 : i % 2, wait);
    }
    for (const a of [this.from, this.go, this.tint]) a.needsUpdate = true;
  }
  /** The best of the box: a heart, a wide ball with long tails, and gold that rains down after it. `size` is about how many metres it reaches. */
  grand(x: number, y: number, z: number, size: number, color: THREE.ColorRepresentation, second: THREE.ColorRepresentation, many = 150, wait = 0): void {
    if (software) many *= 0.2; const turn = Math.random() * 7, n = Math.round(many * 0.55), gold = Math.round(many * 0.45), dot = (i: number, of: number) => { const u = 1 - (2 * (i + 0.5)) / of, w = Math.sqrt(1 - u * u), f = i * 2.39996 + turn; return [Math.cos(f) * w, u, Math.sin(f) * w]; };
    for (let i = 0; i < n; i++) { const [a, b, c] = dot(i, n), v = size * 1.85 * (0.94 + Math.random() * 0.1); this.c.set(i % 4 ? color : "#ffffff").multiplyScalar(1.7); this.star(x, y, z, a * v, b * v + 0.8, c * v, 1.9 + Math.random() * 0.5, 3, wait); }
    for (let i = 0; i < n >> 1; i++) { const [a, b, c] = dot(i, n >> 1), v = size * 1.05; this.c.set(second).multiplyScalar(2.1); this.star(x, y, z, a * v, b * v + 0.5, c * v, 1.3 + Math.random() * 0.3, i % 2, wait + 0.05); }
    for (let i = 0; i < gold; i++) { const [a, b, c] = dot(i, gold), v = size * (0.8 + Math.random() * 0.5); this.c.set("#ffb84a").multiplyScalar(1.1); this.star(x, y, z, a * v, b * v + 1.4, c * v, 2.4 + Math.random() * 0.8, 2, wait + 0.3); }
    for (const a of [this.from, this.go, this.tint]) a.needsUpdate = true;
  }
  /** Something bright that climbs, before it bursts. */
  climb(x: number, y0: number, z: number, y1: number, time: number, color: THREE.ColorRepresentation): void {
    const n = software ? 3 : 14; this.c.set(color).multiplyScalar(1.4);
    for (let i = 0; i < n; i++) { const t = (i / n) * time, h = y0 + (y1 - y0) * (1 - (1 - i / n) ** 1.7); this.star(x + (Math.random() - 0.5) * 0.15, h, z, (Math.random() - 0.5) * 0.5, 2.6, (Math.random() - 0.5) * 0.5, 0.5, 0, t); }
    for (const a of [this.from, this.go, this.tint]) a.needsUpdate = true;
  }
}

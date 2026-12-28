import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { clock, noiseUniform } from "../../../core/client/shade.ts";
import { bevel } from "../../../core/client/surface.ts";

const QUAD = new THREE.PlaneGeometry(2, 2), OUT = "#include <tonemapping_fragment>\n#include <colorspace_fragment>";
const LIGHT = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;

/**
 * GLSL for effects that never cover a person: they stay where they are in the picture, and are judged as if they lie on the floor. So
 * the floor is below them, and whoever stands on it is in front. Give it the point in view space, and how high it is in the world.
 */
export const ONFLOOR = `float onFloor(vec3 v, float high, float z) { vec3 up = vec3(viewMatrix[1][0], viewMatrix[1][1], viewMatrix[1][2]); float d = dot(v, up); if (high < -.4 || d > -.001) return z; float t = max(1., (.3 - cameraPosition.y) / d); vec4 f = projectionMatrix * vec4(v * t, 1.); return f.z / f.w; }`;
/** The same for a material of core/client/effects.ts. Nothing happens when that looks different one day. */
export function behindPeople(m: THREE.ShaderMaterial): void {
  const at = m.vertexShader.lastIndexOf("gl_Position = projectionMatrix * m;"); if (at < 0) return;
  m.vertexShader = m.vertexShader.replace("void main()", `${ONFLOOR}\nvoid main()`).replace(/if \(kind != 4 && kind != 3\) \{ m\.z = [^}]*\}/, "if (kind != 4 && kind != 3) gl_Position.z = onFloor(m.xyz, at.y, gl_Position.z / gl_Position.w) * gl_Position.w;"); m.needsUpdate = true;
}

interface Chunk { x: number; y: number; z: number; vx: number; vy: number; vz: number; ax: number; ay: number; wx: number; wy: number; life: number; sx: number; sy: number; sz: number; r: number; g: number; b: number }
/** Planks, bricks and pieces of floor that fly, bounce, and drop off the edge. */
export class Chunks {
  private list: Chunk[] = []; private next = 0; private mesh: THREE.InstancedMesh; private max = software ? 40 : 170;
  private m = new THREE.Matrix4(); private q = new THREE.Quaternion(); private e = new THREE.Euler(); private p = new THREE.Vector3(); private s = new THREE.Vector3(); private c = new THREE.Color();
  /** Is there floor here? */
  ground: (x: number, z: number) => boolean = () => false;
  constructor(scene: THREE.Scene) { this.mesh = new THREE.InstancedMesh(bevel(1, 1, 1, 0.12), new THREE.MeshLambertMaterial(), this.max); this.mesh.setColorAt(0, this.c); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = true; scene.add(this.mesh); }
  /** `long` stretches them into planks. */
  add(x: number, y: number, z: number, n: number, color: THREE.ColorRepresentation, o: { size?: number; long?: number; speed?: number; up?: number; a?: number; cone?: number; spread?: number; life?: number } = {}): void {
    for (let i = 0; i < n; i++) {
      const b = (this.list[this.next++ % this.max] ??= {} as Chunk), a = o.a === undefined ? Math.random() * 6.283 : o.a + (Math.random() - 0.5) * (o.cone ?? 1.4), v = (o.speed ?? 4) * (0.3 + Math.random() * 0.7), s = (o.size ?? 0.25) * (0.5 + Math.random() * 0.8), w = o.spread ?? 0.3;
      this.c.set(color).offsetHSL(0, 0, (Math.random() - 0.5) * 0.12);
      Object.assign(b, { x: x + (Math.random() - 0.5) * w * 2, y: y + Math.random() * w, z: z + (Math.random() - 0.5) * w * 2, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up ?? 5) * (0.3 + Math.random() * 0.7), ax: Math.random() * 6, ay: Math.random() * 6, wx: (Math.random() - 0.5) * 16, wy: (Math.random() - 0.5) * 16, life: (o.life ?? 1.7) * (0.7 + Math.random() * 0.6), sx: s * (o.long ?? 1.3), sy: s * (o.long ? 0.45 : 0.8), sz: s, r: this.c.r, g: this.c.g, b: this.c.b });
    }
  }
  update(dt: number): void {
    let n = 0;
    for (const b of this.list) {
      if (!b || b.life <= 0 || (b.life -= dt) <= 0) continue;
      b.vy -= 19 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; b.ax += b.wx * dt; b.ay += b.wy * dt;
      const low = b.sy * 0.5; if (b.y < low && b.y > -0.6 && b.vy < 0 && this.ground(b.x, b.z)) { b.y = low; b.vy *= -0.38; b.vx *= 0.62; b.vz *= 0.62; b.wx *= 0.4; b.wy *= 0.4; }
      const k = Math.min(1, b.life * 4); this.mesh.setMatrixAt(n, this.m.compose(this.p.set(b.x, b.y, b.z), this.q.setFromEuler(this.e.set(b.ax, b.ay, 0)), this.s.set(b.sx * k, b.sy * k, b.sz * k))); this.mesh.instanceColor!.setXYZ(n++, b.r, b.g, b.b);
    }
    this.mesh.count = n; this.mesh.visible = n > 0; if (n) this.mesh.instanceMatrix.needsUpdate = this.mesh.instanceColor!.needsUpdate = true;
  }
}

/** A pool of flat or upright quads that a shader draws. Fill it again every frame. */
class Quads {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>; private g = new THREE.InstancedBufferGeometry(); private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; n = 0; private max: number;
  constructor(scene: THREE.Scene, max: number, vertex: string, fragment: string, order: number, o: THREE.ShaderMaterialParameters = {}) {
    this.max = max; const make = () => new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute; this.a = make(); this.b = make(); this.c = make();
    this.g.index = QUAD.index; this.g.setAttribute("position", QUAD.getAttribute("position")); this.g.setAttribute("at", this.a); this.g.setAttribute("more", this.b); this.g.setAttribute("tint", this.c);
    const share = "varying vec2 p; varying vec4 k, c;";
    this.mesh = new THREE.Mesh(this.g, new THREE.ShaderMaterial({ ...LIGHT, uniforms: { time: clock, noise: noiseUniform }, vertexShader: `attribute vec4 at, more, tint; uniform float time; ${share} ${ONFLOOR} void main() { p = position.xy; k = more; c = tint; ${vertex} }`, fragmentShader: `uniform sampler2D noise; uniform float time; ${share} void main() { ${fragment}\n${OUT}\n}`, ...o }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order; scene.add(this.mesh);
  }
  add(x: number, y: number, z: number, w: number, a: number, b: number, c: number, d: number, col: THREE.Color, alpha = 1): void { if (this.n >= this.max) return; const i = this.n++; this.a.setXYZW(i, x, y, z, w); this.b.setXYZW(i, a, b, c, d); this.c.setXYZW(i, col.r, col.g, col.b, alpha); }
  end(): void { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) for (const v of [this.a, this.b, this.c]) { v.clearUpdateRanges(); v.addUpdateRange(0, this.n * 4); v.needsUpdate = true; } this.n = 0; }
}

/** All shots: a white-hot core in a coloured glow, and the light that it throws on the floor. Two draw calls, whatever the number. */
export class Shots {
  private bolt: Quads; private pool: Quads; private c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    this.bolt = new Quads(scene, 220, "vec3 d = vec3(cos(k.x), 0., sin(k.x)); vec4 m = viewMatrix * vec4(at.xyz + d * p.x * k.y, 1.); vec2 e = normalize((viewMatrix * vec4(d, 0.)).xy); m.xy += vec2(-e.y, e.x) * p.y * at.w; gl_Position = projectionMatrix * m;",
      "float e = abs(p.y), u = clamp(p.x * .5 + .5, 0., 1.), nose = smoothstep(1., .86, u), tail = pow(u, 1.6), core = smoothstep(.34, .1, e / max(.05, nose)) * smoothstep(.15, .6, u) * nose, halo = pow(max(0., 1. - e), 2.) * tail * nose; gl_FragColor = vec4(mix(c.rgb * 1.7, vec3(1.) * (1.6 + max(c.r, c.g)), core) * (core + halo * .85), core * .9 + halo * .25);", 6);
    this.pool = new Quads(scene, 220, "gl_Position = projectionMatrix * viewMatrix * vec4(at.x + p.x * at.w, at.y, at.z - p.y * at.w, 1.);", "float r = dot(p, p); if (r > 1.) discard; gl_FragColor = vec4(c.rgb * (1. - r) * (1. - r) * .42 * c.a, 0.);", 1, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  }
  add(x: number, y: number, z: number, a: number, length: number, width: number, color: string): void { this.c.set(color); this.bolt.add(x - Math.cos(a) * length * 0.55, y, z - Math.sin(a) * length * 0.55, width, a, length, 0, 0, this.c); this.pool.add(x, 0.05, z, 0.9 + width * 3, 0, 0, 0, 0, this.c); }
  /** Only the light on the floor. */
  light(x: number, z: number, r: number, color: string): void { this.pool.add(x, 0.06, z, r, 0, 0, 0, 0, this.c.set(color), 1.5); }
  end(): void { this.bolt.end(); this.pool.end(); }
}

/** A ring under everybody in their own colour, that fills up with red the further they will fly. Yours is wider and points where you aim. As a timer it is gold, and runs out. */
export class Rings {
  private quads: Quads; private c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    this.quads = new Quads(scene, 24, "gl_Position = projectionMatrix * viewMatrix * vec4(at.x + p.x * at.w, at.y, at.z - p.y * at.w, 1.);",
      `float r = length(p), mine = k.y, w = fwidth(r) * 1.2, in_ = mix(.5, .47, mine), out_ = mix(.6, .62, mine), a = atan(p.x, p.y) / 6.2831853 + .5, line = smoothstep(in_ - w, in_ + w, r) * smoothstep(out_ + w, out_ - w, r), dark = smoothstep(in_ - .05 - w, in_ - .05 + w, r) * smoothstep(out_ + .05 + w, out_ + .05 - w, r);
       float hot = step(a, k.x) * step(.001, k.x), timer = step(.5, k.w); vec3 l = mix(c.rgb, mix(vec3(1.4, .75, .08), vec3(1.9, .1, .05), smoothstep(.3, .9, k.x)) * (1. + .4 * step(.99, k.x) * sin(time * 14.)), hot); l = mix(l, mix(vec3(.12, .06, .02), vec3(1.7, 1.25, .3), hot), timer); float inner = smoothstep(in_, .0, r) * .22;
       float b = -atan(p.y, p.x) - k.z; b = atan(sin(b), cos(b)); vec2 q = r * vec2(cos(b), sin(b)); float tip = mine * smoothstep(.02, -.02, abs(q.y) - (.92 - q.x) * .62) * step(.69, q.x);
       float al = max(max(line, dark * .55), tip); gl_FragColor = vec4((l * max(line, 0.) + c.rgb * inner + mix(c.rgb, vec3(1.), .6) * tip * 1.2) * c.a, (al * .95 + inner * .4) * c.a);`, 2, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
  }
  add(x: number, y: number, z: number, size: number, color: string, hot: number, mine: boolean, aim: number, alpha = 1, timer = false): void { this.quads.add(x, y + 0.045, z, size * (mine ? 1.5 : 1.4), hot, mine ? 1 : 0, aim, timer ? 1 : 0, this.c.set(color), alpha); }
  end(): void { this.quads.end(); }
}

/** A bubble around whoever can't be hurt yet. */
export class Bubbles {
  private quads: Quads; private c = new THREE.Color();
  constructor(scene: THREE.Scene) {
    this.quads = new Quads(scene, 16, "vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += p * at.w; gl_Position = projectionMatrix * m;",
      "float r = length(p); if (r > 1.) discard; float edge = smoothstep(.62, .97, r) * smoothstep(1., .965, r), shine = smoothstep(.2, .0, abs(length(p - vec2(-.1, .12)) - .72)) * smoothstep(.2, .9, dot(normalize(p + .001), normalize(vec2(-.6, .8)))), run = smoothstep(.12, .0, abs(p.y + 1.3 - mod(time * 1.6 + k.y, 2.6))) * (1. - r); float a = (edge * .95 + shine * .5 + run * .25 + .05) * k.x; gl_FragColor = vec4(mix(c.rgb * 1.2, vec3(1.5), edge * .35 + shine * .6) * a, a * .5);", 5);
  }
  add(x: number, y: number, z: number, r: number, color: string, k: number): void { this.quads.add(x, y, z, r, k, x, 0, 0, this.c.set(color)); }
  end(): void { this.quads.end(); }
}

interface Beam { x: number; z: number; t: number; time: number; w: number; c: THREE.Color; y: number }
/** Pillars of light that shoot out of the deep, where somebody went down. */
export class Beams {
  private quads: Quads; private list: Beam[] = [];
  constructor(scene: THREE.Scene) {
    this.quads = new Quads(scene, 12, "vec4 m = viewMatrix * vec4(at.x, at.y + (p.y * .5 + .5) * k.y, at.z, 1.); m.x += p.x * at.w; gl_Position = projectionMatrix * m;",
      "float u = clamp(p.y * .5 + .5, 0., 1.), e = abs(p.x), n = texture2D(noise, vec2(p.x * .22 + k.z, u * .5 - time * 1.1)).r, head = smoothstep(k.x, k.x - .16, u + (n - .5) * .14), live = 1. - k.w, w = mix(.3, 1., live) * (.72 + .4 * n); float core = smoothstep(w * .42, .0, e), halo = pow(max(0., 1. - e / w), 1.7); float a = head * live * smoothstep(0., .12, u) * smoothstep(1., .72, u); gl_FragColor = vec4((c.rgb * halo * 2.2 + vec3(2.4) * core) * a, (core * .7 + halo * .3) * a);", 8);
  }
  add(x: number, z: number, color: string, w = 1.6, time = 0.85, y = -14): void { if (this.list.length > 10) this.list.shift(); this.list.push({ x, z, t: 0, time, w, c: new THREE.Color(color), y }); }
  private c = new THREE.Color();
  /** A pillar that stays for as long as you call this every frame. */
  hold(x: number, z: number, color: string, w: number, high: number): void { this.quads.add(x, 0, z, w, 1.3, high, 0.3, 0.45, this.c.set(color)); }
  update(dt: number): void { for (let i = this.list.length - 1; i >= 0; i--) { const b = this.list[i]; b.t += dt; const u = b.t / b.time; if (u >= 1) { this.list.splice(i, 1); continue; } this.quads.add(b.x, b.y, b.z, b.w, Math.min(1.3, u * 5), 30, (b.x * 0.37) % 1, Math.max(0, (u - 0.35) / 0.65), b.c); } this.quads.end(); }
}

interface Ball { x: number; y: number; z: number; r: number; t: number; time: number; seed: number; c: THREE.Color }
/** Explosions: a ball of fire that boils, tears open and turns to smoke. One draw call. */
export class Fire {
  private quads: Quads; private list: Ball[] = [];
  constructor(scene: THREE.Scene) {
    this.quads = new Quads(scene, 40, "vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += p * at.w; gl_Position = projectionMatrix * m; gl_Position.z = onFloor(m.xyz, at.y, gl_Position.z / gl_Position.w) * gl_Position.w;",
      `float r = length(p); if (r > 1.) discard; float u = k.x; vec2 s = vec2(k.y, k.y * 1.7); vec4 a = texture2D(noise, p * .34 + s + vec2(0., -u * .22)), b = texture2D(noise, p * .8 + s * 2. + vec2(u * .1, -u * .5)); float n = a.r * .62 + b.g * .38, lump = (n - .5) * 1.5;
       float body = smoothstep(.86, .7, r + lump * .55), hole = smoothstep(u * 1.55 - .62, u * 1.55 - .42, n), al = body * hole; if (al < .01) discard;
       float up = clamp(p.y * .5 + .5 + lump * .3, 0., 1.), heat = clamp(1.22 - u * 1.7 - r * .55 + lump * .9, 0., 1.); vec3 smoke = mix(vec3(.1, .075, .13), vec3(.42, .36, .44), up * .8 + b.r * .3), fire = mix(c.rgb * vec3(.95, .34, .2), mix(c.rgb * 1.7, vec3(2.6, 2.3, 1.6), smoothstep(.55, .95, heat)), smoothstep(.08, .55, heat));
       vec3 l = mix(smoke, fire, smoothstep(.04, .2, heat)); float o = al * mix(1., .82, smoothstep(.5, 1., u)); gl_FragColor = vec4(l * o, o);`, 5);
  }
  add(x: number, y: number, z: number, r: number, color: string): void {
    const n = software ? 2 : 5; for (let i = 0; i < n; i++) { const a = (i / (n - 1)) * 6.283 + Math.random(), d = i ? r * 0.42 : 0; if (this.list.length > 38) this.list.shift(); this.list.push({ x: x + Math.cos(a) * d, y: y + (i ? Math.random() * r * 0.3 : r * 0.35), z: z + Math.sin(a) * d, r: r * (i ? 0.5 + Math.random() * 0.25 : 0.95), t: i ? -0.02 * i : 0, time: 0.62 + Math.random() * 0.3, seed: Math.random() * 9, c: new THREE.Color(color) }); }
  }
  update(dt: number): void { for (let i = this.list.length - 1; i >= 0; i--) { const b = this.list[i]; b.t += dt; const u = b.t / b.time; if (u >= 1) { this.list.splice(i, 1); continue; } if (u < 0) continue; this.quads.add(b.x, b.y + u * u * 0.9, b.z, b.r * (0.35 + 0.8 * (1 - (1 - u) ** 4)), u, b.seed, 0, 0, b.c); } this.quads.end(); }
}

interface Hit { x: number; y: number; z: number; r: number; t: number; time: number; seed: number; c: THREE.Color }
/** The moment of a hit, like in a comic: uneven spikes with a white heart and a coloured edge, that open from the inside. One draw call. */
export class Impacts {
  private quads: Quads; private list: Hit[] = [];
  constructor(scene: THREE.Scene) {
    this.quads = new Quads(scene, 32, "vec4 m = viewMatrix * vec4(at.xyz, 1.); m.xy += p * at.w; gl_Position = projectionMatrix * m; gl_Position.z = onFloor(m.xyz, at.y, gl_Position.z / gl_Position.w) * gl_Position.w;",
      `float r = length(p), u = k.x; if (r > 1.) discard; float a = (atan(p.y, p.x) / 6.2832 + .5) * 11., i = floor(a), f = abs(fract(a) - .5) * 2.; float h = fract(sin(i * 12.9 + k.y * 78.2) * 4375.5);
       float tip = (.5 + .5 * h) * (1. - .25 * u), low = tip * .42, edge = mix(tip, low, pow(f, .62)), hole = u * u * tip * 1.05 * (.55 + .45 * h); float body = smoothstep(edge, edge - .035, r) * smoothstep(hole - .04, hole + .02, r); if (body < .01) discard;
       float heart = smoothstep(edge * .8, edge * .62, r); vec3 l = mix(c.rgb * .32, mix(c.rgb * 1.25, vec3(1.35, 1.25, 1.), smoothstep(edge * .5, edge * .28, r)), heart); float o = body * (1. - u * u * u); gl_FragColor = vec4(l * o, o * .96);`, 7);
  }
  add(x: number, y: number, z: number, r: number, color: string, time = 0.2): void { if (this.list.length > 30) this.list.shift(); this.list.push({ x, y, z, r, t: 0, time, seed: Math.random() * 9, c: new THREE.Color(color) }); }
  update(dt: number): void { for (let i = this.list.length - 1; i >= 0; i--) { const b = this.list[i], u = b.t / b.time; b.t += dt; if (u >= 1) { this.list.splice(i, 1); continue; } this.quads.add(b.x, b.y, b.z, b.r * (0.62 + 0.5 * (1 - (1 - u) ** 3)), u, b.seed, 0, 0, b.c); } this.quads.end(); }
}

/** Shots behind a wall: waves on the floor around you, on the side that they come from. The closer, the bigger and the redder. */
export class Heard {
  private quads: Quads; private list = Array.from({ length: 6 }, () => ({ a: 0, d: 0, t: 9 })); private c = new THREE.Color(); private far = new THREE.Color("#ffd9a0"); private close = new THREE.Color("#ff3a24");
  constructor(scene: THREE.Scene) {
    this.quads = new Quads(scene, 6, "gl_Position = projectionMatrix * viewMatrix * vec4(at.x + p.x * at.w, at.y, at.z + p.y * at.w, 1.);",
      `float r = length(p), b = atan(p.y, p.x) - k.x; b = abs(atan(sin(b), cos(b))); float w = fwidth(r) + .004, a = 0.; for (int i = 0; i < 3; i++) { float f = float(i), at = .56 + f * .16, on = smoothstep(f * .12, f * .12 + .1, k.y) * (1. - f * .22), half_ = .036 - f * .006; a = max(a, smoothstep(half_ + w, half_ - w, abs(r - at)) * smoothstep(.36 + f * .05 + .03, .36 + f * .05 - .03, b) * on); }
       a *= smoothstep(1., .55, k.y); gl_FragColor = vec4(c.rgb * a * 1.3, a);`, 3, { side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  }
  add(a: number, d: number): void {
    if (d > 26) return; let best = this.list[0]; for (const v of this.list) { if (v.t < 1 && Math.abs(Math.atan2(Math.sin(v.a - a), Math.cos(v.a - a))) < 0.35) { v.a = a; v.d = d; if (v.t > 0.35) v.t = 0.35; return; } if (v.t > best.t) best = v; }
    best.a = a; best.d = d; best.t = 0;
  }
  update(dt: number, x: number, z: number, on: boolean): void { for (const v of this.list) { v.t += dt * 1.25; if (on && v.t < 1) { const near = 1 - v.d / 26; this.quads.add(x, 0.09, z, 2.1 + near * 1.1, v.a, v.t, 0, 0, this.c.copy(this.far).lerp(this.close, near * near * 1.3 > 1 ? 1 : near * near * 1.3)); } } this.quads.end(); }
}

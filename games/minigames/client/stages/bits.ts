import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { fuse } from "../../../../core/client/fuse.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import type { Fx } from "../../schema.ts";
import type { Stagehand } from "../stage.ts";

// Parts that Magnets, Airlock and Swap Shot share.

const rough = (i: number, k: number) => { const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };

/** Electricity: jagged bright lines that jump to another shape all the time. Call `begin`, `add` for each, and `end`, every frame. One draw call. */
export class Bolts {
  readonly obj: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  private n = 0; private at: THREE.BufferAttribute; private way: THREE.BufferAttribute; private tint: THREE.BufferAttribute;
  private max: number; private seg: number;
  constructor(max = 32, seg = 9) {
    this.max = max; this.seg = seg;
    const g = new THREE.BufferGeometry(), points = max * (seg + 1) * 2, index: number[] = [], make = (n: number) => { const a = new THREE.BufferAttribute(new Float32Array(points * n), n); a.setUsage(THREE.DynamicDrawUsage); return a; };
    this.at = make(3); this.way = make(4); this.tint = make(4);
    for (let b = 0; b < max; b++) for (let i = 0; i < seg; i++) { const o = (b * (seg + 1) + i) * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); }
    g.setAttribute("position", this.at); g.setAttribute("way", this.way); g.setAttribute("tint", this.tint); g.setIndex(index); g.setDrawRange(0, 0);
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "attribute vec4 way, tint; varying vec4 c; varying float s; void main() { c = tint; s = sign(way.w); vec4 m = viewMatrix * vec4(position, 1.); vec2 d = (mat3(viewMatrix) * way.xyz).xy; d = length(d) > .0001 ? normalize(d) : vec2(1., 0.); m.xy += vec2(-d.y, d.x) * way.w; gl_Position = projectionMatrix * m; }",
      fragmentShader: "varying vec4 c; varying float s; void main() { float e = 1. - abs(s), core = smoothstep(.62, .9, e); gl_FragColor = vec4((c.rgb * (e * e * .9 + core * 1.4) + vec3(core * 1.6)) * c.a, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}",
    }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 8;
    this.obj.userData.free = () => { g.dispose(); this.obj.material.dispose(); };
  }
  begin(): void { this.n = 0; }
  /** From one place to another, x, up, y. `jag` is how wild it is, in metres. */
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: THREE.Color, width = 0.12, jag = 0.35, power = 1): void {
    if (this.n >= this.max || power <= 0.01) return;
    const S = this.seg, dx = bx - ax, dy = by - ay, dz = bz - az, len = Math.hypot(dx, dy, dz) || 1, beat = Math.floor(clock.value * 24), live = 0.75 + 0.25 * rough(this.n, beat);
    // Two directions across it.
    let px = -dz / len, pz = dx / len; const pl = Math.hypot(px, pz); if (pl < 0.05) { px = 1; pz = 0; } else { px /= pl; pz /= pl; }
    for (let i = 0; i <= S; i++) {
      const t = i / S, wild = Math.sin(Math.PI * t) * jag * Math.min(1, len * 0.4), a = rough(i + this.n * 17, beat) * wild, b = rough(i + this.n * 17 + 5, beat + 0.5) * wild, o = (this.n * (S + 1) + i) * 2;
      const x = ax + dx * t + px * a, y = ay + dy * t + b, z = az + dz * t + pz * a, w = width * (0.55 + 0.45 * Math.sin(Math.PI * t));
      for (let k = 0; k < 2; k++) { this.at.setXYZ(o + k, x, y, z); this.way.setXYZW(o + k, dx, dy, dz, k ? w : -w); this.tint.setXYZW(o + k, color.r, color.g, color.b, power * live); }
    }
    this.n++;
  }
  end(): void {
    this.obj.visible = this.n > 0; this.obj.geometry.setDrawRange(0, this.n * this.seg * 6);
    if (this.n) this.at.needsUpdate = this.way.needsUpdate = this.tint.needsUpdate = true;
  }
}

/** Many of the same shape that move: `set` puts one in its place, `show` says how many there are. */
export class Many {
  readonly mesh: THREE.InstancedMesh; readonly o = new THREE.Object3D();
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, n: number, shadow = true, own = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, n); this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = shadow && !software; this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.userData.free = () => { this.mesh.dispose(); if (own) { geo.dispose(); mat.dispose(); } };
  }
  /** Uses what is in `o`. */
  set(i: number): void { this.o.updateMatrix(); this.mesh.setMatrixAt(i, this.o.matrix); }
  show(n = this.mesh.count): void { this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
}

let baked: THREE.Material | null = null;
/**
 * All plain coloured parts below `root` become one mesh with one material: each point knows its own colour, roughness, metal and glow.
 * So a thing with ten colours costs one draw call. Materials with a pattern stay apart. Parts that move on their own must not be in it.
 */
export function bake(root: THREE.Object3D, shadow = true): THREE.Object3D {
  if (!baked) {
    baked = solid({ color: "#ffffff", roughness: 0.5, metalness: 0.2, vertexColors: true });
    patch(baked, { key: "baked", attributes: "attribute float edge;", head: "varying vec3 vStuff;", vertex: "vStuff = vec3(uv, edge);", rough: "roughnessFactor = vStuff.x;", light: "metalnessFactor = vStuff.y; totalEmissiveRadiance += diffuseColor.rgb * vStuff.z;" });
  }
  const made: THREE.BufferGeometry[] = [];
  root.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || Array.isArray(o.material)) return; const m = o.material as THREE.MeshStandardMaterial; if (!m.color || m.map || m.transparent || m.vertexColors || m.userData.patches?.length || m === baked) return;
    const g = o.geometry.clone() as THREE.BufferGeometry, n = g.attributes.position.count, rgb = new Float32Array(n * 3), uv = new Float32Array(n * 2), glow = new Float32Array(n), k = m.emissive && m.emissive.getHex() ? m.emissiveIntensity : 0;
    for (let i = 0; i < n; i++) { m.color.toArray(rgb, i * 3); uv[i * 2] = m.roughness ?? 0.6; uv[i * 2 + 1] = m.metalness ?? 0; glow[i] = k; }
    g.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); g.setAttribute("edge", new THREE.BufferAttribute(glow, 1)); made.push(g); o.geometry = g; o.material = baked!;
  });
  const free = fuse(root, () => shadow && !software), was = root.userData.free as (() => void) | undefined; for (const g of made) g.dispose();
  root.userData.free = () => { free(); was?.(); };
  root.traverse((o) => { if (o instanceof THREE.Mesh) o.receiveShadow = true; });
  return root;
}

/** GLSL for a small picture on the floor below everybody. */
export function decal(max: number, fragment: string, uniforms: Record<string, THREE.IUniform> = {}): { mesh: THREE.InstancedMesh; look: THREE.InstancedBufferAttribute; tint: THREE.InstancedBufferAttribute } {
  const geo = new THREE.PlaneGeometry(2, 2).rotateX(-Math.PI / 2), look = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4), tint = new THREE.InstancedBufferAttribute(new Float32Array(max * 4), 4);
  geo.setAttribute("look", look); geo.setAttribute("tint", tint);
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock, ...uniforms }, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3,
    vertexShader: "attribute vec4 look, tint; varying vec2 p; varying vec4 k, c; void main() { p = uv * 2. - 1.; k = look; c = tint; gl_Position = projectionMatrix * viewMatrix * instanceMatrix * vec4(position, 1.); }",
    fragmentShader: `varying vec2 p; varying vec4 k, c; uniform float time; float line(float d, float w) { float f = fwidth(d); return smoothstep(w + f, w - f, abs(d)); }
      void main() { vec4 o = vec4(0.); ${fragment}\n gl_FragColor = o;\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` });
  const mesh = new THREE.InstancedMesh(geo, mat, max); mesh.frustumCulled = false; mesh.renderOrder = 2; mesh.count = 0; mesh.userData.free = () => { geo.dispose(); mat.dispose(); mesh.dispose(); };
  return { mesh, look, tint };
}

/** Lines of light through the air that flow from one place to another, straight or in an arc. `begin`, `add` for each, `end`, every frame. One draw call. */
export class Arcs {
  readonly obj: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  private a: THREE.InstancedBufferAttribute; private b: THREE.InstancedBufferAttribute; private c: THREE.InstancedBufferAttribute; private d: THREE.InstancedBufferAttribute; private n = 0; private max: number;
  constructor(max = 16, seg = 22) {
    this.max = max; const g = new THREE.InstancedBufferGeometry(), at: number[] = [], index: number[] = [], make = (n: number) => { const x = new THREE.InstancedBufferAttribute(new Float32Array(max * n), n); x.setUsage(THREE.DynamicDrawUsage); return x; };
    for (let i = 0; i <= seg; i++) { at.push(i / seg, -1, 0, i / seg, 1, 0); if (i < seg) { const o = i * 2; index.push(o, o + 1, o + 2, o + 1, o + 3, o + 2); } }
    g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.setAttribute("from", (this.a = make(3))); g.setAttribute("to", (this.b = make(3))); g.setAttribute("tint", (this.c = make(4))); g.setAttribute("way", (this.d = make(4))); g.instanceCount = 0;
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: clock, noise: noiseUniform }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      // Thin at both ends. A tail is thickest just behind its head. The white middle is narrow, the edges fade, and noise eats what gets old.
      vertexShader: `attribute vec3 from, to; attribute vec4 tint, way; varying vec4 c, w; varying vec3 u; varying float len;
        vec3 at(float t) { return mix(from, to, t) + vec3(0., way.x * 4. * t * (1. - t), 0.); }
        void main() { float t = position.x; vec4 A = viewMatrix * vec4(at(t), 1.), B = viewMatrix * vec4(at(t + .02), 1.); vec2 d = normalize(B.xy - A.xy + .00001);
          float head = way.w - 2., fat = way.w >= 2. ? pow(smoothstep(head - .8, head, t), 1.4) * (1. - smoothstep(head, head + .05, t)) : way.w < .5 ? smoothstep(0., .5, t) * smoothstep(1., .93, t) + .04 : mix(.35, 1., smoothstep(0., .2, t)) * smoothstep(1., .86, t);
          A.xy += vec2(-d.y, d.x) * position.y * way.y * fat; u = vec3(t, position.y, from.x + to.z); c = tint; w = way; len = distance(from, to) + way.x * 1.2; gl_Position = projectionMatrix * A; }`,
      fragmentShader: `varying vec4 c, w; varying vec3 u; varying float len; uniform float time; uniform sampler2D noise;
        void main() { float e = 1. - abs(u.y), glow = e * e * (3. - 2. * e), core = smoothstep(.62, .95, e), k = min(1., c.a), run = 0.;
          if (w.z != 0.) { float q = fract((u.x * len - abs(u.y) * w.y * 1.8 * sign(w.z)) * .85 - time * w.z); run = smoothstep(.05, .3, q) * smoothstep(.95, .6, q); }
          float n = texture2D(noise, vec2(u.x * len * .16 - time * .9 + u.z, u.y * .16 + u.z * 1.7)).r, old = w.w >= 2. ? clamp((w.w - 2. - u.x) * 1.1, 0., 1.) : w.w < .5 ? 1. - k : .0;
          float eaten = smoothstep(old * .75 - .08, old * .75 + .2, n * .75 + e * .45), a = glow * k * eaten * (w.z != 0. ? .28 + .72 * run : 1.) * smoothstep(0., .06, u.x) * smoothstep(1., .96, u.x);
          vec3 g = c.rgb * (.75 + .6 * glow) + vec3(core * core * .85) * (w.z != 0. ? run : 1.); gl_FragColor = vec4(g * a, a * .8);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 7; this.obj.userData.free = () => { g.dispose(); this.obj.material.dispose(); };
  }
  begin(): void { this.n = 0; }
  /** Up is the second number. `rise` is how high the arc is, `flow` how fast its dashes run (0 = no dashes). */
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: THREE.Color, o: { rise?: number; width?: number; flow?: number; power?: number; soft?: boolean; /** 0..1: only a tail that is thin behind and thick in front, up to here. Over 1 it leaves at the far end. */ head?: number } = {}): void {
    if (this.n >= this.max || (o.power ?? 1) <= 0.01) return; const i = this.n++;
    this.a.setXYZ(i, ax, ay, az); this.b.setXYZ(i, bx, by, bz); this.c.setXYZW(i, color.r, color.g, color.b, o.power ?? 1); this.d.setXYZW(i, o.rise ?? 0, o.width ?? 0.12, o.flow ?? 0, o.head !== undefined ? 2 + o.head : o.soft === false ? 0 : 1);
  }
  end(): void { this.obj.geometry.instanceCount = this.n; this.obj.visible = this.n > 0; if (this.n) this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = this.d.needsUpdate = true; }
}

/**
 * A camera that is lower than the usual one, so that you see where you are. A round floor of radius R just fits, also on an upright phone,
 * where it looks down more steeply. Give it the floor that is left, and it comes closer while that gets smaller.
 * Use it for `camera()` of a stage, and call `rest()` while the stage is an overview.
 */
export class Eye {
  private x = 0; private y = 0; private z = 0; private near = 0; private R = 0; private fresh = true;
  rest(): null { this.fresh = true; return null; }
  /** `up` 0..1 is how steep it looks down. `tight` 0..1 brings it closer to (at). `top` and `low` are how much of the picture the floor may fill. `mid` is the middle of the floor that is left. */
  at(R: number, at: { x: number; y: number }, dt: number, o: { up?: number; tight?: number; top?: number; low?: number; tall?: number; wide?: number; follow?: number; mid?: { x: number; y: number }; fast?: number } = {}): { from: [number, number, number]; to: [number, number, number] } {
    this.R += (R - this.R) * (this.fresh ? 1 : 1 - Math.exp(-2.2 * dt)); R = this.R;
    const aspect = innerWidth / Math.max(1, innerHeight), upright = aspect < 1.05, half = Math.tan((23 * Math.PI) / 180), up = upright ? 0.89 : (o.up ?? 0.72), back = Math.sqrt(1 - up * up), top = o.top ?? 0.8, low = o.low ?? 0.9, tall = o.tall ?? 1.8, mid = o.mid ?? ZERO;
    // Height in the picture, -1..1, of a point (h high, z deep) when the camera looks at (0, 0, t) from D away.
    const seen = (h: number, z: number, t: number, D: number) => { const dy = h - D * up, dz = z - t - D * back; return (dy * back - dz * up) / ((-dy * up - dz * back) * half); };
    let a = R, b = R * 9, t = 0;
    for (let i = 0; i < 20; i++) {
      const D = (a + b) / 2; let p = -R, q = R; if (upright) t = R * 0.1; else for (let k = 0; k < 14; k++) { t = (p + q) / 2; if (seen(tall, -R, t, D) > top) q = t; else p = t; }
      const side = R / ((D + t * back) * half * aspect);
      if ((!upright && seen(0, R, t, D) < -low) || side > (upright ? 0.97 : (o.wide ?? 0.96))) a = D; else b = D;
    }
    let D = b, x = mid.x + (at.x - mid.x) * (o.follow ?? 0.1), z = mid.y + t + (at.y - mid.y) * (o.follow ?? 0.1) * 0.6;
    if (upright) x = mid.x;
    const tight = o.tight ?? 0; this.near += (tight - this.near) * (this.fresh ? 1 : Math.min(1, dt * (o.fast ?? 7))); x += (at.x - x) * this.near * 0.75; z += (at.y - z) * this.near * 0.75; D *= 1 - (upright ? 0.55 : 0.42) * this.near;
    const k = this.fresh ? 1 : 1 - Math.exp(-(o.fast ?? 6) * dt); this.fresh = false; this.x += (x - this.x) * k; this.z += (z - this.z) * k; this.y += (D - this.y) * k;
    return { from: [this.x, this.y * up, this.z + this.y * back], to: [this.x, 0, this.z] };
  }
}
const ZERO = { x: 0, y: 0 };

// ---------------------------------------------------------------- people who watch

/** Colours and shapes in one shape, so a whole crowd is one draw. Only what is pure white takes the colour of who wears it. */
function together(parts: [THREE.BufferGeometry, string, number, number, number, number, number, number, number?][]): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], rgb: number[] = [], own: number[] = [], index: number[] = [], o = new THREE.Object3D(), v = new THREE.Vector3(), m = new THREE.Matrix3(), c = new THREE.Color();
  for (const [g, color, x, y, z, a, b, d, turn = 0] of parts) {
    o.position.set(x, y, z); o.scale.set(a, b, d); o.rotation.set(0, 0, turn); o.updateMatrix(); m.getNormalMatrix(o.matrix); c.set(color); const from = at.length / 3, p = g.getAttribute("position"), n = g.getAttribute("normal");
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(o.matrix); at.push(v.x, v.y, v.z); v.fromBufferAttribute(n, i).applyMatrix3(m).normalize(); up.push(v.x, v.y, v.z); rgb.push(c.r, c.g, c.b); own.push(color === "#ffffff" ? 0 : 1); }
    if (g.index) for (let i = 0; i < g.index.count; i++) index.push(from + g.index.getX(i)); else for (let i = 0; i < p.count; i++) index.push(from + i);
  }
  for (const g of new Set(parts.map((q) => q[0]))) g.dispose();
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3)); g.setAttribute("own", new THREE.Float32BufferAttribute(own, 1)); g.setIndex(index); return g;
}

/** A piece of a ball with a clean oval edge, from `a` to `b` of the way to that edge. Angles in radians: `w` and `h` are half the size, `x` and `y` the middle. */
function shell(r: number, w: number, h: number, a = 0, b = 1, x = 0, y = 0, thick = 0): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], index: number[] = [], N = 26, M = 5;
  for (let i = 0; i <= M; i++) for (let k = 0; k <= N; k++) {
    const t = (k / N) * Math.PI * 2, u = a + ((b - a) * i) / M, c = Math.abs(Math.cos(t)) ** 0.8 * Math.sign(Math.cos(t)), s = Math.abs(Math.sin(t)) ** 0.8 * Math.sign(Math.sin(t)), p = x + c * w * u, q = y + s * h * u, R = r + thick * Math.sin((i / M) * Math.PI), X = Math.sin(p) * Math.cos(q), Y = Math.sin(q), Z = Math.cos(p) * Math.cos(q);
    at.push(X * R, Y * R, Z * R); up.push(X, Y, Z);
    if (i && k) { const o = i * (N + 1) + k, l = o - N - 1; index.push(l - 1, o - 1, o, l - 1, o, l); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setIndex(index); return g;
}

export interface Seat { x: number; y: number; z: number; color: string }
const LOOK = () => patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), { key: "mini-crowd", attributes: "attribute float own;", vertex: "vColor.rgb = mix(vColor.rgb, color.rgb, own);" });
/** A crowd that looks at the middle and jumps when something happens. `bolt` = screws with a face, `crew` = people in space suits, who also hold their head in fear, wave and duck. */
export class Crowd {
  readonly obj = new THREE.Group();
  private many: Many; private arms: Many | null = null; private joy = 0; private fear = 0; private scared = 0; private away: number[] = []; private low: number[] = []; private seats: Seat[]; private size: number;
  constructor(seats: Seat[], kind: "bolt" | "crew", size = 1) {
    this.seats = seats; this.size = size;
    const ball = new THREE.SphereGeometry(1, kind === "bolt" ? 8 : 20, kind === "bolt" ? 6 : 14), rod = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), hex = new THREE.CylinderGeometry(1, 1, 1, 6), arm = new THREE.CapsuleGeometry(1, 3, 2, 7), white = "#ffffff", dark = "#151a33", steel = "#c9cede";
    const face = shell(1, 0.86, 0.58), rim = shell(1, 0.86, 0.58, 0.97, 1.2, 0, 0, 0.05), eye = [-1, 1].map((k) => shell(1.012, 0.1, 0.19, 0, 1, k * 0.3, 0.02)), shine = shell(1.012, 0.2, 0.06, 0, 1, -0.42, 0.36);
    const geo = kind === "bolt"
      ? together([[rod, steel, 0, 0.38, 0, 0.2, 0.76, 0.2], ...[0.14, 0.3, 0.46, 0.62].map((y) => [hex, "#8b90ad", 0, y, 0, 0.25, 0.05, 0.25] as [THREE.BufferGeometry, string, number, number, number, number, number, number]), [hex, white, 0, 0.98, 0, 0.44, 0.5, 0.44], [ball, "#fdfdfd", -0.15, 1.02, 0.36, 0.13, 0.16, 0.08], [ball, "#fdfdfd", 0.15, 1.02, 0.36, 0.13, 0.16, 0.08], [ball, dark, -0.14, 1.02, 0.43, 0.06, 0.09, 0.03], [ball, dark, 0.14, 1.02, 0.43, 0.06, 0.09, 0.03], [arm, steel, -0.36, 0.72, 0, 0.06, 0.09, 0.06, 0.75], [arm, steel, 0.36, 0.72, 0, 0.06, 0.09, 0.06, -0.75]])
      : together([[ball, white, 0, 0.42, 0, 0.32, 0.44, 0.27], [rod, "#d9d2c4", 0, 0.76, 0, 0.2, 0.1, 0.2], [ball, "#fff6e6", 0, 1.08, 0, 0.37, 0.36, 0.37], [face, dark, 0, 1.08, 0, 0.378, 0.368, 0.378], [rim, white, 0, 1.08, 0, 0.378, 0.368, 0.378], [eye[0], "#8ff0ff", 0, 1.08, 0, 0.378, 0.368, 0.378], [eye[1], "#8ff0ff", 0, 1.08, 0, 0.378, 0.368, 0.378], [shine, "#5d6b9c", 0, 1.08, 0, 0.378, 0.368, 0.378], [ball, white, -0.37, 1.06, 0, 0.06, 0.12, 0.12], [ball, white, 0.37, 1.06, 0, 0.06, 0.12, 0.12], [hex, "#d9d2c4", 0, 0.5, 0.25, 0.1, 0.12, 0.05]]);
    for (const g of [ball, rod, hex, face, rim, shine, ...eye]) g.dispose();
    this.many = new Many(geo, LOOK(), seats.length, kind === "crew", true); this.obj.add(this.many.mesh);
    if (kind === "crew") { const hand = new THREE.SphereGeometry(1, 10, 8); this.arms = new Many(together([[arm, white, 0, 0.17, 0, 0.075, 0.075, 0.075], [hand, "#d9d2c4", 0, 0.38, 0, 0.1, 0.1, 0.1]]), LOOK(), seats.length * 2, false, true); hand.dispose(); this.obj.add(this.arms.mesh); }
    arm.dispose();
    const c = new THREE.Color(); seats.forEach((q, i) => { this.many.mesh.setColorAt(i, c.set(q.color)); this.arms?.mesh.setColorAt(i * 2, c); this.arms?.mesh.setColorAt(i * 2 + 1, c); this.away.push(Math.atan2(-q.x, -q.z)); this.low.push(0); });
  }
  cheer(k = 1): void { this.joy = Math.max(this.joy, k); }
  /** Hands on the helmet: something bad is about to happen. Call it every frame. */
  worry(k: number): void { this.fear = k; }
  /** Something flies by, close to here. */
  duck(x: number, z: number, reach = 3): void { this.seats.forEach((q, i) => { if (Math.abs(q.z - z) < reach && Math.sign(q.x) === Math.sign(x)) this.low[i] = 1; }); }
  update(dt: number, time: number): void {
    this.joy = Math.max(0, this.joy - dt * 0.7); this.scared += (this.fear - this.scared) * Math.min(1, dt * 6); const o = this.many.o, s = this.size, k = Math.min(1, this.joy * 1.6);
    for (let i = 0; i < this.seats.length; i++) {
      const q = this.seats[i], t = time * (8 + (i % 5) * 0.7) + i * 1.9, hop = Math.abs(Math.sin(t * 0.5)) * 0.55 * k, d = (this.low[i] = Math.max(0, this.low[i] - dt * 1.7)), dip = Math.min(1, d * 2.2) * 0.42, shiver = Math.sin(time * 34 + i) * 0.02 * this.scared, land = (1 - Math.max(0, 1 - hop * 6) * 0.18 * k) * (1 - dip), sway = Math.sin(time * 1.7 + i * 2.1), turn = this.away[i] + sway * 0.18, lean = 0.22 * this.scared;
      o.position.set(q.x + shiver, q.y + hop * s, q.z); o.rotation.set(lean, turn, sway * 0.05 + Math.sin(t) * 0.14 * k, "YXZ"); o.scale.set(s * (2 - land), s * land * (1 + sway * 0.015), s * (2 - land)); this.many.set(i);
      if (!this.arms) continue;
      const a = this.arms.o, c = Math.cos(turn), n = Math.sin(turn), fear = Math.max(this.scared, Math.min(1, d * 2)) * (1 - k);
      for (const e of [-1, 1]) {
        // Down along the body, up in the air, or on the helmet.
        const up = Math.max(k, fear), x = e * 0.3, y = 0.68 * land, swing = Math.sin(t * 1.3 + e) * 0.4 * k;
        a.position.set(q.x + shiver + (x * c + 0.03 * n) * s, q.y + (hop + y) * s, q.z + (-x * n + 0.03 * c) * s); a.rotation.set(0.35 * fear + 0.2 * (1 - up), turn, e * (-2.5 + (2.05 - 0.12 * k + (k > fear ? 0.1 : 0)) * up) + swing - e * 0.28 * fear, "YXZ"); a.scale.setScalar(s * (1 + 0.1 * fear)); this.arms.set(i * 2 + (e > 0 ? 1 : 0));
      }
    }
    this.many.show(); this.arms?.show();
  }
}

/** GLSL for a floor of steel plates. `plates(where, metres of a plate, colour, roughness)`: fine scratches in one direction on each plate, chipped paint, oil near the bolts and rust between them. Needs `grime` = the shared noise. */
export const PLATES = `
#ifndef attribute
float plateRough = 0.;
float phash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
void plates(vec2 p, float size, inout vec3 c, inout float ro) {
  vec2 id = floor(p / size), f = fract(p / size), e2 = min(f, 1. - f) * size; float h = phash(id), h2 = phash(id + 7.3), e = min(e2.x, e2.y), aa = fwidth(p.x) + fwidth(p.y);
  vec2 q = h < .5 ? p : p.yx; vec3 lo = texture2D(grime, p * .11 + h).rgb, mid = texture2D(grime, p * .47 + h2 * 3.).rgb;
  float near = smoothstep(.045, .012, aa), fine = texture2D(grime, vec2(q.x * .35 + h * 5., q.y * 3.7 + h2)).g - .5, cut = smoothstep(.74, .8, texture2D(grime, vec2(q.x * .13 + h2 * 9., q.y * 1.9 + h)).r) * near;
  c *= .9 + .16 * h + .14 * (lo.r - .5); c *= 1. + fine * .16 * near; c += vec3(.09, .1, .12) * cut * .35;
  float chip = smoothstep(.0, .05, mid.r - .56 - e * 2.6), rim = smoothstep(-.035, .0, mid.r - .56 - e * 2.6) * (1. - chip); c = mix(c, vec3(.2, .21, .24) * (.8 + .5 * mid.g), chip * .75); c += vec3(.16, .17, .18) * rim * near;
  float rust = smoothstep(.09, .0, e) * smoothstep(.45, .7, lo.g); c = mix(c, vec3(.2, .075, .025), rust * .32);
  float oil = smoothstep(.34, .0, length(e2 - .12)) * smoothstep(.4, .75, mid.b) * step(.55, h2); c *= 1. - .5 * oil; ro += .16 * (mid.g - .5) + .2 * rust - .3 * oil - .12 * chip + (h - .5) * .1; ro = clamp(ro, .16, .95);
}
#endif
`;

/** One way out of the picture: where they start, how fast they go, and how long they hang there before they really fall. */
interface Drop { x: number; y: number; z: number; vx: number; vz: number; hang: number; g: number; t: number; aim: number; spin: number }
/**
 * How somebody falls out of the picture, drawn by the stage: call `out` for the event and `update` every frame.
 * The view moves them too, but the stage has its turn after that. So nobody shrinks, and nobody falls through what is next to them.
 */
export class Falls {
  private list = new Map<string, Drop>();
  out(k: Stagehand, f: Extract<Fx, { k: "out" }>, o: Partial<Drop> = {}): void { const a = k.actor(f.id); this.list.set(f.id, { x: f.x, y: a?.z ?? 0, z: f.y, vx: 0, vz: 0, hang: 0, g: 26, t: 0, aim: a?.aim ?? f.a, spin: 0, ...o }); }
  update(k: Stagehand, dt: number): void {
    const size = k.content().world.main.size;
    for (const [id, d] of this.list) {
      const a = k.actor(id); d.t += dt; if (!a?.gone || d.t > 1.3) { this.list.delete(id); continue; }
      const t = Math.max(0, d.t - d.hang), air = d.t < d.hang, o = a.hero.obj; o.position.set(d.x + d.vx * t, d.y + (air ? Math.abs(Math.sin(d.t * 26)) * 0.09 : -d.g * t * t * 0.5), d.z + d.vz * t); o.visible = true;
      const thin = 1 - Math.min(0.22, t * 0.5); o.scale.set(thin, 1 / (thin * thin), thin);
      a.hero.pose({ dt: 0, speed: 17, aim: d.aim, size, flash: 0, body: air ? "stand" : "fall", spin: d.spin * t + (air ? Math.sin(d.t * 40) * 0.12 : 0), lean: air ? 0.1 : -0.35 + Math.sin(d.t * 15) * 0.3 });
    }
  }
}

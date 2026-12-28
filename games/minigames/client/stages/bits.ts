import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { clock, patch } from "../../../../core/client/shade.ts";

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
    this.obj = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: clock }, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor,
      vertexShader: "attribute vec3 from, to; attribute vec4 tint, way; varying vec4 c; varying vec4 w; varying vec2 u; varying float len; vec3 at(float t) { return mix(from, to, t) + vec3(0., way.x * 4. * t * (1. - t), 0.); } void main() { float t = position.x; vec4 A = viewMatrix * vec4(at(t), 1.), B = viewMatrix * vec4(at(t + .02), 1.); vec2 d = normalize(B.xy - A.xy + .00001); A.xy += vec2(-d.y, d.x) * position.y * way.y; u = vec2(t, position.y); c = tint; w = way; len = distance(from, to) + way.x * 1.2; gl_Position = projectionMatrix * A; }",
      fragmentShader: "varying vec4 c; varying vec4 w; varying vec2 u; varying float len; uniform float time; void main() { float e = 1. - u.y * u.y, core = smoothstep(.55, .95, e), f = 1.; if (w.z != 0.) { float q = fract((u.x * len - abs(u.y) * w.y * 1.6 * sign(w.z)) * 1.1 - time * w.z); f = smoothstep(.0, .12, q) * smoothstep(.72, .55, q); } float ends = mix(1., smoothstep(0., .08, u.x) * smoothstep(1., .92, u.x), w.w); vec3 g = c.rgb * (e * .5 + .55 + core * .5) + vec3(core * .7); float k = c.a * f * ends, line = smoothstep(.3, .42, e); g = mix(vec3(.09, .03, .16), g, line); k *= mix(.55, 1., line) * smoothstep(0., .12, e); gl_FragColor = vec4(g * k, k * .94);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" }));
    this.obj.frustumCulled = false; this.obj.renderOrder = 7; this.obj.userData.free = () => { g.dispose(); this.obj.material.dispose(); };
  }
  begin(): void { this.n = 0; }
  /** Up is the second number. `rise` is how high the arc is, `flow` how fast its dashes run (0 = no dashes). */
  add(ax: number, ay: number, az: number, bx: number, by: number, bz: number, color: THREE.Color, o: { rise?: number; width?: number; flow?: number; power?: number; soft?: boolean } = {}): void {
    if (this.n >= this.max || (o.power ?? 1) <= 0.01) return; const i = this.n++;
    this.a.setXYZ(i, ax, ay, az); this.b.setXYZ(i, bx, by, bz); this.c.setXYZW(i, color.r, color.g, color.b, o.power ?? 1); this.d.setXYZW(i, o.rise ?? 0, o.width ?? 0.12, o.flow ?? 0, o.soft === false ? 0 : 1);
  }
  end(): void { this.obj.geometry.instanceCount = this.n; this.obj.visible = this.n > 0; if (this.n) this.a.needsUpdate = this.b.needsUpdate = this.c.needsUpdate = this.d.needsUpdate = true; }
}

/**
 * A camera that is lower than the usual one, so that you see where you are. A round floor of radius R just fits, and on an upright phone it follows you.
 * Use it for `camera()` of a stage, and call `rest()` while the stage is an overview.
 */
export class Eye {
  private x = 0; private y = 0; private z = 0; private near = 0; private fresh = true;
  rest(): null { this.fresh = true; return null; }
  /** `up` 0..1 is how steep it looks down. `tight` 0..1 brings it closer to (at). `top` and `low` are how much of the picture the floor may fill. */
  at(R: number, at: { x: number; y: number }, dt: number, o: { up?: number; tight?: number; top?: number; low?: number; tall?: number; wide?: number; follow?: number } = {}): { from: [number, number, number]; to: [number, number, number] } {
    const aspect = innerWidth / Math.max(1, innerHeight), upright = aspect < 1.05, half = Math.tan((23 * Math.PI) / 180), up = upright ? Math.max(o.up ?? 0.72, 0.8) : (o.up ?? 0.72), back = Math.sqrt(1 - up * up), top = o.top ?? 0.8, low = o.low ?? 0.9, tall = o.tall ?? 1.8;
    // Height in the picture, -1..1, of a point (h high, z deep) when the camera looks at (0, 0, t) from D away.
    const seen = (h: number, z: number, t: number, D: number) => { const dy = h - D * up, dz = z - t - D * back; return (dy * back - dz * up) / ((-dy * up - dz * back) * half); };
    let a = R, b = R * 8, t = 0;
    for (let i = 0; i < 20; i++) {
      const D = (a + b) / 2; let p = -R, q = R; for (let k = 0; k < 14; k++) { t = (p + q) / 2; if (seen(tall, -R, t, D) > top) q = t; else p = t; }
      const side = R / ((D + t * back) * half * aspect);
      if (seen(0, R, t, D) < -low || (!upright && side > (o.wide ?? 0.96))) a = D; else b = D;
    }
    let D = b, x = at.x * (o.follow ?? 0.1), z = t + at.y * (o.follow ?? 0.1) * 0.6;
    if (upright) { const want = Math.min(R + 0.4, 5.2), free = R + 0.8 - want; D = want / (half * aspect); x = Math.max(-free, Math.min(free, at.x)); z = Math.max(-R * 0.55, Math.min(R * 0.55, at.y * 0.8)) + D * 0.05; }
    const tight = o.tight ?? 0; this.near += (tight - this.near) * (this.fresh ? 1 : Math.min(1, dt * 7)); x += (at.x - x) * this.near * 0.7; z += (at.y - z) * this.near * 0.7; D *= 1 - 0.34 * this.near;
    const k = this.fresh ? 1 : 1 - Math.exp(-6 * dt); this.fresh = false; this.x += (x - this.x) * k; this.z += (z - this.z) * k; this.y += (D - this.y) * k;
    return { from: [this.x, this.y * up, this.z + this.y * back], to: [this.x, 0, this.z] };
  }
}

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

export interface Seat { x: number; y: number; z: number; color: string }
/** A crowd that looks at the middle, waves its arms, and jumps when something happens. `bolt` = screws with a face, `crew` = people in space suits. */
export class Crowd {
  readonly many: Many; private joy = 0; private away: number[] = [];
  constructor(private seats: Seat[], kind: "bolt" | "crew", private size = 1) {
    const ball = new THREE.SphereGeometry(1, kind === "bolt" ? 8 : 14, kind === "bolt" ? 6 : 10), rod = new THREE.CylinderGeometry(1, 1, 1, 8, 1, true), hex = new THREE.CylinderGeometry(1, 1, 1, 6), arm = new THREE.CapsuleGeometry(1, 3, 1, 5), white = "#ffffff", dark = "#1a1730", steel = "#c9cede";
    const geo = kind === "bolt"
      ? together([[rod, steel, 0, 0.38, 0, 0.2, 0.76, 0.2], ...[0.14, 0.3, 0.46, 0.62].map((y) => [hex, "#8b90ad", 0, y, 0, 0.25, 0.05, 0.25] as [THREE.BufferGeometry, string, number, number, number, number, number, number]), [hex, white, 0, 0.98, 0, 0.44, 0.5, 0.44], [ball, "#fdfdfd", -0.15, 1.02, 0.36, 0.13, 0.16, 0.08], [ball, "#fdfdfd", 0.15, 1.02, 0.36, 0.13, 0.16, 0.08], [ball, dark, -0.14, 1.02, 0.43, 0.06, 0.09, 0.03], [ball, dark, 0.14, 1.02, 0.43, 0.06, 0.09, 0.03], [arm, steel, -0.36, 0.72, 0, 0.06, 0.09, 0.06, 0.75], [arm, steel, 0.36, 0.72, 0, 0.06, 0.09, 0.06, -0.75]])
      : together([[ball, white, 0, 0.42, 0, 0.32, 0.44, 0.27], [ball, "#fff6e6", 0, 1.08, 0, 0.36, 0.36, 0.36], [ball, dark, 0, 1.08, 0.14, 0.29, 0.22, 0.25], [ball, "#8ff0ff", -0.09, 1.1, 0.37, 0.035, 0.07, 0.03], [ball, "#8ff0ff", 0.09, 1.1, 0.37, 0.035, 0.07, 0.03], [ball, white, -0.36, 1.08, 0, 0.07, 0.13, 0.13], [ball, white, 0.36, 1.08, 0, 0.07, 0.13, 0.13], [arm, white, -0.4, 0.62, 0.05, 0.09, 0.1, 0.09, 0.85], [arm, white, 0.4, 0.62, 0.05, 0.09, 0.1, 0.09, -0.85]]);
    for (const g of [ball, rod, hex, arm]) g.dispose();
    this.many = new Many(geo, patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5 }), { key: "mini-crowd", attributes: "attribute float own;", vertex: "vColor.rgb = mix(vColor.rgb, color.rgb, own);" }), seats.length, kind === "crew", true);
    const c = new THREE.Color(); seats.forEach((q, i) => { this.many.mesh.setColorAt(i, c.set(q.color)); this.away.push(Math.atan2(-q.x, -q.z)); });
  }
  cheer(k = 1): void { this.joy = Math.max(this.joy, k); }
  update(dt: number, time: number): void {
    this.joy = Math.max(0, this.joy - dt * 0.7); const o = this.many.o, s = this.size, k = Math.min(1, this.joy * 1.6);
    for (let i = 0; i < this.seats.length; i++) {
      const q = this.seats[i], t = time * (8 + (i % 5) * 0.7) + i * 1.9, hop = Math.abs(Math.sin(t * 0.5)) * 0.55 * k, land = 1 - Math.max(0, 1 - hop * 6) * 0.18 * k, sway = Math.sin(time * 1.7 + i * 2.1);
      o.position.set(q.x, q.y + hop * s, q.z); o.rotation.set(0, this.away[i] + sway * 0.18, sway * 0.05 + Math.sin(t) * 0.14 * k); o.scale.set(s * (2 - land), s * (land + sway * 0.015), s * (2 - land)); this.many.set(i);
    }
    this.many.show();
  }
}

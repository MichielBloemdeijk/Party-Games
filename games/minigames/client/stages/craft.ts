import * as THREE from "three";
import { mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { makeSounds, playSound } from "../../../../core/client/audio.ts";
import { software, solid } from "../../../../core/client/device.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { bevel } from "../../../../core/client/surface.ts";
import { toyMat } from "../../../../core/client/toys.ts";

// Tools for the stages of the chairs, the parachutes and the dogs: many small coloured shapes in one, things that come in numbers, ropes, holes in the ground, and their sounds.

const ico = (n: number) => { const g = new THREE.IcosahedronGeometry(1, n); g.deleteAttribute("uv"); return mergeVertices(g); }, balls = [1, 2, 4, 6].map(ico), low = balls[0], tubes = new Map<string, THREE.BufferGeometry>();
const tube = (r2: number, sides: number) => { const k = `${r2} ${sides}`; let g = tubes.get(k); if (!g) tubes.set(k, (g = new THREE.CylinderGeometry(r2, 1, 1, sides))); return g; };
type Turn = readonly [number, number, number];

const phone = software || (typeof matchMedia !== "undefined" && matchMedia("(pointer: coarse)").matches);
/** Collects simple coloured shapes and makes one shape out of them, that costs one draw call. */
export class Craft {
  /** `plain` makes balls with fewer sides, for things that are small or far away. */
  constructor(private plain = 0) { if (phone) this.plain++; }
  private at: number[] = []; private up: number[] = []; private rgb: number[] = []; private index: number[] = [];
  private m = new THREE.Matrix4(); private n = new THREE.Matrix3(); private v = new THREE.Vector3(); private c = new THREE.Color(); private q = new THREE.Quaternion(); private e = new THREE.Euler();
  private base = new THREE.Matrix4(); private size = 1;
  /** Everything after this gets moved, turned around the upright axis, and sized. */
  from(x = 0, y = 0, z = 0, turn = 0, size = 1): this { this.size = size; this.base.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, turn, 0)), new THREE.Vector3(size, size, size)); return this; }
  add(geo: THREE.BufferGeometry, color: THREE.ColorRepresentation, x = 0, y = 0, z = 0, turn: Turn = [0, 0, 0], sx = 1, sy = sx, sz = sx): this {
    const p = geo.getAttribute("position"), n = geo.getAttribute("normal"), first = this.at.length / 3, i = geo.index, c = this.c.set(color);
    this.m.compose(this.v.set(x, y, z), this.q.setFromEuler(this.e.set(...turn)), new THREE.Vector3(sx, sy, sz)).premultiply(this.base); this.n.getNormalMatrix(this.m);
    for (let k = 0; k < p.count; k++) { this.v.fromBufferAttribute(p, k).applyMatrix4(this.m); this.at.push(this.v.x, this.v.y, this.v.z); this.v.fromBufferAttribute(n, k).applyMatrix3(this.n).normalize(); this.up.push(this.v.x, this.v.y, this.v.z); this.rgb.push(c.r, c.g, c.b); }
    if (i) for (let k = 0; k < i.count; k++) this.index.push(first + i.getX(k)); else for (let k = 0; k < p.count; k++) this.index.push(first + k);
    return this;
  }
  box(color: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, turn?: Turn, edge = 0.04): this { return this.add(bevel(w, h, d, edge), color, x, y, z, turn); }
  ball(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number | Turn, turn?: Turn, rough = false): this { const s = typeof r === "number" ? [r, r, r] : r; const big = Math.max(...s) * this.size; return this.add(rough ? low : balls[Math.max(0, (big > 0.45 ? 3 : big > 0.16 ? 2 : big > 0.05 ? 1 : 0) - this.plain)], color, x, y, z, turn, s[0], s[1], s[2]); }
  /** A pole or a cone of height h around (x, y, z). */
  pole(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, h: number, r2 = r, turn?: Turn, sides = 14): this { return this.add(tube(r2 / r, sides), color, x, y, z, turn, r, h, r); }
  /** A round line past points. */
  line(color: THREE.ColorRepresentation, points: Turn[], r: number, parts = points.length * 5, sides = 7): this { const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p))), parts, r, sides); this.add(g, color); g.dispose(); return this; }
  /** The shape. `dark` makes the lower side darker, as if less light gets there. */
  done(dark = 0.3): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), y = this.at.filter((_, i) => i % 3 === 1), lo = y.reduce((a, b) => Math.min(a, b), 1e9), hi = y.reduce((a, b) => Math.max(a, b), -1e9), span = Math.min(2.5, hi - lo) || 1;
    if (dark) for (let i = 0; i < y.length; i++) { const k = (1 - dark * (1 - Math.min(1, (y[i] - lo) / span)) ** 1.5) * (1 - 0.22 * dark * Math.max(0, -this.up[i * 3 + 1]) * 2); for (let c = 0; c < 3; c++) this.rgb[i * 3 + c] *= k; }
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.rgb, 3)); g.setIndex(this.index);
    g.computeBoundingSphere();
    return g;
  }
  mesh(dark?: number, material: THREE.Material = toyMat): THREE.Mesh { const g = this.done(dark), m = new THREE.Mesh(g, material); m.castShadow = m.receiveShadow = true; m.userData.free = () => g.dispose(); return m; }
}
/** For parts that give light: brighter than white, so that they glow. */
export const shine = new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color().setScalar(1.7) });

/** The same shape many times, each somewhere else. Call `set` for as many as you like, and `show` with how many there are. */
export class Herd {
  readonly mesh: THREE.InstancedMesh;
  private o = new THREE.Object3D(); private c = new THREE.Color();
  constructor(geo: THREE.BufferGeometry, max: number, material: THREE.Material = toyMat, own = true) {
    this.mesh = new THREE.InstancedMesh(geo, material, max); this.mesh.count = 0; this.mesh.frustumCulled = false; this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.userData.free = () => { if (own) geo.dispose(); this.mesh.dispose(); };
  }
  set(i: number, x: number, y: number, z: number, turn = 0, sx = 1, sy = sx, sz = sx, tiltX = 0, tiltZ = 0): void {
    const o = this.o; o.position.set(x, y, z); o.rotation.set(tiltX, turn, tiltZ, "YXZ"); o.scale.set(sx, sy, sz); o.updateMatrix(); this.mesh.setMatrixAt(i, o.matrix);
  }
  put(i: number, m: THREE.Matrix4): void { this.mesh.setMatrixAt(i, m); }
  tint(i: number, color: THREE.ColorRepresentation): void { this.mesh.setColorAt(i, this.c.set(color)); if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true; }
  show(n: number): void { this.mesh.count = n; this.mesh.visible = n > 0; this.mesh.instanceMatrix.needsUpdate = true; }
}

/** Light things that lie around, such as leaves and paper, and fly up when somebody passes. */
export class Litter {
  readonly herd: Herd;
  private at: { x: number; y: number; z: number; vx: number; vy: number; vz: number; turn: number; roll: number; s: number; still: boolean }[];
  private rest: (x: number, z: number) => number; private next = 0;
  /** `rest` says how high the ground is somewhere. Whatever comes to rest below 0 stays there. */
  constructor(geo: THREE.BufferGeometry, material: THREE.Material, spots: readonly { x: number; z: number; y?: number; s?: number; turn?: number }[], rest: (x: number, z: number) => number) {
    this.rest = rest; this.at = spots.map((p, i) => ({ x: p.x, y: p.y ?? 0.05 + ((i * 7) % 5) * 0.01, z: p.z, vx: 0, vy: 0, vz: 0, turn: p.turn ?? i * 2.4, roll: 0, s: p.s ?? 1, still: true }));
    this.herd = new Herd(geo, spots.length, material); this.herd.mesh.castShadow = false; this.at.forEach((_, i) => this.write(i)); this.herd.show(spots.length);
  }
  private write(i: number): void { const l = this.at[i]; this.herd.set(i, l.x, l.y, l.z, l.turn, l.s, l.s, l.s, l.roll ? l.turn * 1.7 : 0.08, 0); }
  /** Air that goes past at (x, z) with this speed. */
  blow(x: number, z: number, vx: number, vz: number, reach = 0.75, lift = 1): void {
    for (const l of this.at) {
      if (!l.still || l.y < 0 || l.y > 0.3) continue; const dx = l.x - x, dz = l.z - z, d2 = dx * dx + dz * dz; if (d2 > reach * reach) continue;
      const d = Math.sqrt(d2) || 1, k = 0.5 + Math.random(); l.vx = (dx / d) * 1.6 * k + vx * 0.25; l.vz = (dz / d) * 1.6 * k + vz * 0.25; l.vy = (1.6 + Math.random() * 2.4) * lift; l.roll = 6 + Math.random() * 9; l.still = false;
    }
  }
  /** Takes some from elsewhere and throws them up here. */
  spill(x: number, y: number, z: number, count: number, vx = 0, vz = 0): void {
    for (let i = 0; i < count; i++) { const l = this.at[(this.next = (this.next + 7) % this.at.length)], a = Math.random() * 6.283, k = 1 + Math.random() * 3; l.x = x; l.z = z; l.y = y + Math.random() * 0.5; l.vx = Math.cos(a) * k + vx * (0.2 + Math.random() * 0.5); l.vz = Math.sin(a) * k + vz * (0.2 + Math.random() * 0.5); l.vy = 3 + Math.random() * 4.5; l.roll = 5 + Math.random() * 10; l.still = false; }
  }
  update(time: number, dt: number): void {
    let moved = false;
    for (let i = 0; i < this.at.length; i++) {
      const l = this.at[i];
      if (l.still) { if (l.y > 0 && l.y < 0.3 && (i + Math.floor(time * 60)) % 16 === 0) { const f = this.rest(l.x, l.z); if (f < -5) { l.y = f; this.write(i); moved = true; } } continue; }
      l.vy = Math.max(-1.1, l.vy - 6 * dt); const k = 1 - 1.4 * dt; l.vx *= k; l.vz *= k; l.x += (l.vx + Math.sin(time * 4 + i) * 0.5) * dt; l.z += (l.vz + Math.cos(time * 3 + i) * 0.5) * dt; l.y += l.vy * dt; l.turn += l.roll * dt;
      const f = this.rest(l.x, l.z) + 0.05; if (l.y <= f && l.vy < 0) { l.y = f + (i % 5) * 0.008; l.still = true; l.roll = 0; l.vx = l.vy = l.vz = 0; }
      this.write(i); moved = true;
    }
    if (moved) this.herd.mesh.instanceMatrix.needsUpdate = true;
  }
}

/** Soft clouds of which you can also be in the middle. Close to the camera they become thinner. One draw call. */
export class Clouds {
  readonly mesh: THREE.Mesh;
  constructor(spots: readonly { x: number; y: number; z: number; s: number }[], o: { light: string; dark: string; haze: string; far: number; near: [number, number]; power?: number }) {
    const g = new THREE.InstancedBufferGeometry(), quad = new THREE.PlaneGeometry(2, 2); g.index = quad.index; g.setAttribute("position", quad.getAttribute("position")); g.instanceCount = spots.length;
    g.setAttribute("at", new THREE.InstancedBufferAttribute(Float32Array.from(spots.flatMap((p) => [p.x, p.y, p.z, p.s])), 4));
    const c = (v: string) => ({ value: new THREE.Color(v) }), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { noise: noiseUniform, time: clock, light: c(o.light), dark: c(o.dark), haze: c(o.haze), far: { value: o.far }, near: { value: new THREE.Vector2(...o.near) }, power: { value: o.power ?? 1 } },
      vertexShader: "attribute vec4 at; varying vec2 p; varying vec3 k; void main() { p = position.xy; vec4 m = viewMatrix * vec4(at.xyz, 1.); k = vec3(-m.z, fract(at.x * .137 + at.y * .071), fract(at.z * .093 + at.w)); float a = (k.y - .5) * .8; m.xy += mat2(cos(a), sin(a), -sin(a), cos(a)) * p * at.w * vec2(1.35, .85); gl_Position = projectionMatrix * m; }",
      fragmentShader: "uniform sampler2D noise; uniform float time, far, power; uniform vec2 near; uniform vec3 light, dark, haze; varying vec2 p; varying vec3 k; void main() { float r = length(p); if (r > 1.) discard; vec2 q = p * .15 + k.yz; float n = texture2D(noise, q + time * .002).r * .6 + texture2D(noise, q * 2.7 + .3).g * .4; float a = smoothstep(1., .25, r + (n - .5) * .95) * smoothstep(near.x, near.y, k.x) * power; vec3 c = mix(dark, light, clamp(p.y * .5 + .62 + (n - .5) * 1.1, 0., 1.)); c = mix(c, haze, smoothstep(far * .35, far, k.x) * .75); gl_FragColor = vec4(c, a * .92);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" });
    this.mesh = new THREE.Mesh(g, m); this.mesh.frustumCulled = false; this.mesh.renderOrder = 4; this.mesh.userData.free = () => { g.dispose(); m.dispose(); };
  }
}

/** People who only watch: round figures in all colours that sway, and jump when `joy` is above 0. */
export class Crowd {
  readonly obj = new THREE.Group();
  joy = 0;
  private body: Herd; private head: Herd; private at: { x: number; y: number; z: number; turn: number; s: number; k: number }[];
  constructor(spots: readonly { x: number; y: number; z: number; turn: number; s?: number }[]) {
    const n = spots.length, skins = ["#f6c9a0", "#d99a6c", "#8d5a3c", "#fbd9b8", "#b97a50"];
    this.at = spots.map((p, i) => ({ ...p, s: p.s ?? 0.85 + ((i * 7) % 5) * 0.07, k: (i * 2.399) % 6.283 }));
    this.body = new Herd(new Craft(1).ball("#ffffff", 0, 0.62, 0, [0.3, 0.46, 0.25]).ball("#f0f0f4", 0, 0.94, 0, [0.27, 0.16, 0.22]).pole("#4a4660", -0.12, 0.13, 0, 0.09, 0.3).pole("#4a4660", 0.12, 0.13, 0, 0.09, 0.3).ball("#ffffff", -0.33, 0.78, 0.04, [0.08, 0.24, 0.09], [0, 0, -0.4]).ball("#ffffff", 0.33, 0.78, 0.04, [0.08, 0.24, 0.09], [0, 0, 0.4]).done(0.35), n);
    this.head = new Herd(new Craft(1).ball("#ffffff", 0, 1.28, 0, [0.23, 0.25, 0.23]).ball("#5a3a34", 0, 1.37, -0.05, [0.25, 0.22, 0.23]).ball("#1a1420", -0.08, 1.28, 0.215, 0.028).ball("#1a1420", 0.08, 1.28, 0.215, 0.028).done(0.1), n);
    const wear = ["#e0524a", "#3f8fd0", "#f0b83a", "#4fae72", "#a86ad0", "#f07fae", "#f4efe4", "#30509a", "#e98a3a", "#54b8b8"];
    this.at.forEach((_, i) => { this.body.tint(i, wear[(i * 7 + Math.floor(i / 3)) % wear.length]); this.head.tint(i, skins[(i * 3) % 5]); });
    this.obj.add(this.body.mesh, this.head.mesh); this.update(0, 0);
  }
  update(time: number, dt: number): void {
    this.joy = Math.max(0, this.joy - dt);
    const j = Math.min(1, this.joy);
    this.at.forEach((p, i) => {
      const up = j * Math.abs(Math.sin(time * 9 + p.k)) * 0.45, sway = Math.sin(time * 1.7 + p.k) * 0.05, sq = 1 - (j ? 0.12 * (1 - up / 0.45) * j : 0);
      this.body.set(i, p.x, p.y + up, p.z, p.turn, p.s, p.s * sq, p.s, 0, sway); this.head.set(i, p.x - Math.cos(p.turn) * sway * 1.2 * p.s, p.y + up - (1 - sq) * 1.1, p.z, p.turn + Math.sin(time * 0.6 + p.k * 3) * 0.5, p.s, p.s, p.s, 0, sway);
    });
    this.body.show(this.at.length); this.head.show(this.at.length);
  }
}

/** A strip over the ground past points: a path, a road, a line of paint. `high` is the height of the land. */
export function strip(points: readonly (readonly [number, number])[], wide: number | ((u: number) => number), high: (x: number, z: number) => number, material: THREE.Material, o: { closed?: boolean; parts?: number; across?: number; lift?: number } = {}): THREE.Mesh {
  const n = o.parts ?? 80, m = o.across ?? 2, curve = new THREE.CatmullRomCurve3(points.map(([x, z]) => new THREE.Vector3(x, 0, z)), o.closed), at: number[] = [], uv: number[] = [], index: number[] = [], long = curve.getLength(), p = new THREE.Vector3(), d = new THREE.Vector3();
  for (let i = 0; i <= n; i++) {
    const u = i / n, w = (typeof wide === "number" ? wide : wide(u)) / 2; curve.getPointAt(u, p); curve.getTangentAt(u, d);
    for (let k = 0; k <= m; k++) { const s = ((k / m) * 2 - 1) * w, x = p.x - d.z * s, z = p.z + d.x * s; at.push(x, high(x, z) + (o.lift ?? 0.03), z); uv.push(u * long, k / m); }
    if (i < n) for (let k = 0; k < m; k++) { const a = i * (m + 1) + k; index.push(a, a + 1, a + m + 1, a + 1, a + m + 2, a + m + 1); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeVertexNormals();
  const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; mesh.userData.free = () => g.dispose();
  return mesh;
}

/** Ropes that hang, swing and go tight. All of them together cost one draw call. */
export class Ropes {
  readonly mesh: THREE.Mesh;
  private p: Float32Array; private old: Float32Array; private fresh: boolean[]; private at: THREE.BufferAttribute; private up: THREE.BufferAttribute; private rgb: THREE.BufferAttribute;
  private n: number; private max: number; private r: number; private c = new THREE.Color(); private left = 0;
  private static S = 6;
  constructor(max: number, parts = 10, thick = 0.035) {
    const S = Ropes.S, g = new THREE.BufferGeometry(), index: number[] = []; this.n = parts; this.max = max; this.r = thick;
    this.p = new Float32Array(max * parts * 3); this.old = new Float32Array(max * parts * 3); this.fresh = Array.from({ length: max }, () => true);
    this.at = new THREE.BufferAttribute(new Float32Array(max * parts * S * 3), 3); this.up = new THREE.BufferAttribute(new Float32Array(max * parts * S * 3), 3); this.rgb = new THREE.BufferAttribute(new Float32Array(max * parts * S * 3), 3);
    for (let r = 0; r < max; r++) for (let i = 0; i + 1 < parts; i++) for (let k = 0; k < S; k++) { const a = (r * parts + i) * S + k, b = (r * parts + i) * S + ((k + 1) % S); index.push(a, b, a + S, b, b + S, a + S); }
    g.setAttribute("position", this.at); g.setAttribute("normal", this.up); g.setAttribute("color", this.rgb); g.setIndex(index);
    this.mesh = new THREE.Mesh(g, solid({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide })); this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    this.mesh.userData.free = () => { g.dispose(); (this.mesh.material as THREE.Material).dispose(); };
  }
  color(i: number, color: THREE.ColorRepresentation): void { const c = this.c.set(color), n = this.n * Ropes.S; for (let k = 0; k < n; k++) { const e = (k % Ropes.S + 2 * Math.floor(k / Ropes.S)) % Ropes.S < 2 ? 0.62 : 1.06; this.rgb.setXYZ(i * n + k, c.r * e, c.g * e, c.b * e); } this.rgb.needsUpdate = true; }
  hide(i: number): void { this.fresh[i] = true; const n = this.n * Ropes.S; for (let k = 0; k < n; k++) this.at.setXYZ(i * n + k, 0, -500, 0); this.at.needsUpdate = true; }
  /** Between two places, and `long` metres. `floor` is where it comes to rest, and `buzz` how far a tight one trembles. */
  hang(i: number, a: THREE.Vector3, b: THREE.Vector3, long: number, dt: number, floor = 0.03, buzz = 0): void {
    const n = this.n, p = this.p, old = this.old, o = i * n * 3, part = long / (n - 1);
    if (this.fresh[i]) { this.fresh[i] = false; for (let k = 0; k < n; k++) { const u = k / (n - 1); for (const [j, v] of [a.x + (b.x - a.x) * u, a.y + (b.y - a.y) * u, a.z + (b.z - a.z) * u].entries()) p[o + k * 3 + j] = old[o + k * 3 + j] = v; } }
    this.left = Math.min(0.05, dt);
    for (; this.left > 1e-5; this.left -= 1 / 60) {
      const h = Math.min(this.left, 1 / 60), drag = 0.965;
      for (let k = 1; k < n - 1; k++) { const q = o + k * 3; for (let j = 0; j < 3; j++) { const v = (p[q + j] - old[q + j]) * drag; old[q + j] = p[q + j]; p[q + j] += v - (j === 1 ? 16 * h * h : 0); } if (p[q + 1] < floor) { p[q + 1] = floor; old[q] += (p[q] - old[q]) * 0.5; old[q + 2] += (p[q + 2] - old[q + 2]) * 0.5; } }
      for (let turn = 0; turn < 7; turn++) {
        p[o] = a.x; p[o + 1] = a.y; p[o + 2] = a.z; const e = o + (n - 1) * 3; p[e] = b.x; p[e + 1] = b.y; p[e + 2] = b.z;
        for (let k = 0; k + 1 < n; k++) { const s = o + k * 3, t = s + 3, dx = p[t] - p[s], dy = p[t + 1] - p[s + 1], dz = p[t + 2] - p[s + 2], d = Math.hypot(dx, dy, dz) || 1e-6, w = ((d - part) / d) * 0.5; if (d < part) continue; p[s] += dx * w; p[s + 1] += dy * w; p[s + 2] += dz * w; p[t] -= dx * w; p[t + 1] -= dy * w; p[t + 2] -= dz * w; }
      }
      p[o] = a.x; p[o + 1] = a.y; p[o + 2] = a.z; const e = o + (n - 1) * 3; p[e] = b.x; p[e + 1] = b.y; p[e + 2] = b.z;
    }
    const S = Ropes.S, now = performance.now() / 1000;
    for (let k = 0; k < n; k++) {
      const q = o + k * 3, f = o + Math.max(0, k - 1) * 3, t = o + Math.min(n - 1, k + 1) * 3; let tx = p[t] - p[f], ty = p[t + 1] - p[f + 1], tz = p[t + 2] - p[f + 2]; const l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l;
      // Two directions across the rope.
      let sx = -tz, sz = tx; const sl = Math.hypot(sx, sz); if (sl < 1e-3) { sx = 1; sz = 0; } else { sx /= sl; sz /= sl; } const ux = -sz * ty, uy = sz * tx - sx * tz, uz = sx * ty;
      for (let j = 0; j < S; j++) { const w = (j / S) * 6.283, z = buzz ? Math.sin((k / (n - 1)) * Math.PI) * buzz * Math.sin(now * 95 + k * 0.5) : 0, c = Math.cos(w), s = Math.sin(w), nx = sx * c + ux * s, ny = uy * s, nz = sz * c + uz * s, at = (i * n + k) * S + j; this.at.setXYZ(at, p[q] + nx * this.r, p[q + 1] + ny * this.r + z, p[q + 2] + nz * this.r); this.up.setXYZ(at, nx, ny, nz); }
    }
    this.at.needsUpdate = this.up.needsUpdate = true;
  }
}

const HOLES = 14;
/** Where the ground is open: x, z and the radius. `cut` makes a material disappear there. */
export const holes = { value: Array.from({ length: HOLES }, () => new THREE.Vector3(0, 0, -1)), n: 0, clear(): void { for (const v of this.value) v.z = -1; this.n = 0; }, add(x: number, z: number, r: number): void { if (this.n < HOLES) this.value[this.n++].set(x, z, r); } };
/** Beyond this far from the middle there is no ground anymore either. */
export const rim = { value: 1e3 };
/** Leaves out what is above a hole. Only for a material that is not shared with things that should stay. */
export function cut<M extends THREE.Material>(m: M, more = 0): M {
  return patch(m, { key: `holes${more}`, uniforms: { holes, rim }, head: `uniform float rim; uniform vec3 holes[${HOLES}]; varying vec2 vHole;`,
    vertex: "vec4 h_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\nh_ = instanceMatrix * h_;\n#endif\nvHole = (modelMatrix * h_).xz;",
    color: `if (length(vHole) > rim - ${more.toFixed(2)} + .08 * sin(atan(vHole.y, vHole.x) * 23.)) discard; for (int i = 0; i < ${HOLES}; i++) { vec2 d_ = vHole - holes[i].xy; float a_ = atan(d_.y, d_.x); if (length(d_) < holes[i].z * (1. + .03 * sin(a_ * 5. + holes[i].x) + .02 * sin(a_ * 11.)) + ${more.toFixed(2)}) discard; }` });
}
/** Without a graphics card nothing can be left out of a floor. */
export const canCut = !software;

// ---------------------------------------------------------------- sounds
type Wave = (t: number, noise: () => number) => number;
const TAU = Math.PI * 2, tone = (f: number, t: number) => Math.sin(TAU * f * t), fade = (t: number, k: number) => Math.exp(-t * k);
const slide = (from: number, to: number, time: number, t: number) => { const k = Math.log(to / from) / time; return Math.sin((TAU * from * (Math.exp(k * Math.min(t, time)) - 1)) / k); };
let wet = 0, dry = 0;
/** Noise without its high or its low part. */
const dull = (n: () => number, k: number) => (wet += (n() - wet) * k), thin = (n: () => number, k: number) => { const v = n(); dry += (v - dry) * k; return v - dry; };
const MAKE = {
  /** A small dog that thinks it is a big one. */
  woof: [0.24, (t, n) => (slide(520, 210, 0.13, t) * 0.7 + Math.sign(slide(260, 130, 0.13, t)) * 0.22 + dull(n, 0.3) * 0.5) * fade(t, 15) * Math.min(1, t * 160)],
  growl: [0.5, (t, n) => (Math.sign(tone(74 + 9 * Math.sin(t * 40), t)) * 0.3 + dull(n, 0.2) * 0.5) * Math.sin((Math.PI * t) / 0.5)],
  splash: [0.8, (t, n) => thin(n, 0.12) * (fade(t, 7) * Math.min(1, t * 60) + 0.35 * fade(Math.abs(t - 0.22), 14)) * 0.8 + slide(300, 70, 0.2, t) * fade(t, 12) * 0.6],
  bite: [0.12, (t, n) => thin(n, 0.3) * fade(t, 40) * 0.8 + tone(180, t) * fade(t, 40) * 0.4],
  /** Something heavy lands. */
  thud: [0.6, (t, n) => slide(150, 38, 0.3, t) * fade(t, 7) + dull(n, 0.12) * fade(t, 11) * 1.6],
  /** A mole that pops up. */
  squeak: [0.2, (t) => slide(700, 1500, 0.1, t) * Math.sin((Math.PI * t) / 0.2) * 0.35],
  skid: [0.4, (t, n) => thin(n, 0.2) * Math.sin((Math.PI * t) / 0.4) * 0.35],
  /** Rubber: a balloon that somebody lands on. */
  boing: [0.5, (t) => (tone(150 + 130 * Math.abs(Math.sin(t * 22)) * fade(t, 5), t) + 0.4 * tone(300, t)) * fade(t, 7) * 0.7],
  /** Cloth that catches the wind. */
  flap: [0.45, (t, n) => dull(n, 0.35) * (fade(t, 16) * 2 + 0.7 * fade(Math.abs(t - 0.16), 26)) + slide(190, 60, 0.15, t) * fade(t, 14) * 0.8],
  /** Wind along your ears. */
  wind: [1.2, (t, n) => dull(n, 0.16) * Math.sin((Math.PI * t) / 1.2) * 0.9],
  goose: [0.32, (t) => { const f = 340 + 120 * Math.sin(Math.min(1, t * 9) * 2.2); return (Math.sign(tone(f, t)) * 0.3 + tone(f * 2.02, t) * 0.3) * Math.sin((Math.PI * t) / 0.32) * (0.7 + 0.3 * tone(38, t)); }],
  coin: [0.4, (t) => (tone(t < 0.07 ? 988 : 1319, t) + 0.3 * tone(t < 0.07 ? 1976 : 2637, t)) * fade(Math.max(0, t - 0.07), 9) * 0.4],
  /** A crowd that holds its breath, and one that cheers. */
  ooh: [0.9, (t, n) => { let v = 0; for (const f of [210, 236, 262, 301, 338]) v += tone(f * (1 + 0.12 * Math.sin(t * 3.2)), t) + 0.4 * tone(f * 2 * (1 + 0.12 * Math.sin(t * 3.2)), t); return (v * 0.07 + dull(n, 0.2) * 0.2) * Math.sin((Math.PI * t) / 0.9); }],
  cheer: [1.5, (t, n) => { let v = 0; for (const [i, f] of [330, 392, 440, 523, 587, 660].entries()) v += Math.sin(TAU * f * t + 5 * Math.sin(t * (7 + i))) * (0.6 + 0.4 * Math.sin(t * (11 + i * 2) + i)); return (v * 0.06 + thin(n, 0.35) * 0.32) * Math.min(1, t * 7) * fade(Math.max(0, t - 0.5), 2.6); }],
  /** Foam out of an extinguisher. */
  hiss: [0.3, (t, n) => thin(n, 0.45) * 0.5 * Math.sin((Math.PI * t) / 0.3)],
  paper: [0.28, (t, n) => thin(n, 0.5) * 0.5 * Math.abs(tone(27, t)) * fade(t, 9)],
  /** Wheels of a chair that lost its way. */
  screech: [0.55, (t, n) => (slide(1500, 900, 0.5, t) * 0.3 + Math.sign(slide(760, 480, 0.5, t)) * 0.12 + thin(n, 0.4) * 0.2) * Math.sin((Math.PI * t) / 0.55)],
  /** Two people who only just missed each other. */
  whoosh: [0.4, (t, n) => dull(n, 0.12 + 0.35 * Math.sin((Math.PI * t) / 0.4)) * Math.sin((Math.PI * t) / 0.4) ** 2 * 1.3],
  alarm: [0.9, (t) => { const f = t < 0.45 ? 880 : 660, k = t < 0.45 ? t : t - 0.45; return (Math.sign(tone(f, k)) * 0.16 + tone(f, k) * 0.3) * Math.min(1, k * 60) * Math.min(1, (0.45 - k) * 30); }],
  bell: [1.4, (t) => (tone(1568, t) + 0.6 * tone(2093, t) + 0.35 * tone(3951, t)) * fade(t, 4) * 0.35 * (0.75 + 0.25 * tone(14, t))],
} satisfies Record<string, [seconds: number, wave: Wave]>;
const made = new Map<string, AudioBuffer[]>();
export function noise(name: keyof typeof MAKE, near = 1, speed = 1): void {
  if (near < 0.02) return;
  let list = made.get(name);
  if (!list?.length) { const [time, wave] = MAKE[name] as [number, Wave]; made.set(name, (list = makeSounds((rate) => { wet = dry = 0; return Float32Array.from({ length: Math.floor(rate * time) }, (_, i) => Math.max(-1, Math.min(1, wave(i / rate, () => Math.random() * 2 - 1)))); }, 2))); }
  playSound(list, near * 0.8, speed);
}

/** Clods, feathers and drops that fly and fall: round ones, because the ones of the particles are hard pieces when they come close to the camera. */
export class Bits {
  readonly herd: Herd; private all: { x: number; y: number; z: number; vx: number; vy: number; vz: number; s: number; t: number; life: number; g: number; squash: number }[] = []; private next = 0;
  constructor(private max = 72) { this.herd = new Herd(new Craft().ball("#ffffff", 0, 0, 0, 1, undefined, true).done(0.15), max); this.herd.mesh.castShadow = false; for (let i = 0; i < max; i++) { this.all.push({ x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 0, t: 1, life: 1, g: 18, squash: 1 }); this.herd.tint(i, "#ffffff"); } }
  throw(x: number, y: number, z: number, count: number, color: THREE.ColorRepresentation, o: { speed?: number; up?: number; size?: number; life?: number; gravity?: number; flat?: number } = {}): void {
    for (let i = 0; i < (phone ? Math.ceil(count * 0.6) : count); i++) { const b = this.all[this.next], a = Math.random() * 6.283, v = (o.speed ?? 5) * (0.25 + 0.75 * Math.random()); Object.assign(b, { x: x + Math.cos(a) * 0.15, y, z: z + Math.sin(a) * 0.15, vx: Math.cos(a) * v, vz: Math.sin(a) * v, vy: (o.up ?? 5) * (0.4 + 0.6 * Math.random()), s: (o.size ?? 0.2) * (0.5 + 0.6 * Math.random()), t: 0, life: (o.life ?? 0.9) * (0.7 + 0.5 * Math.random()), g: o.gravity ?? 18, squash: o.flat ?? 0.85 }); this.herd.tint(this.next, color); this.next = (this.next + 1) % this.max; }
  }
  update(dt: number): void {
    let n = 0; for (const [i, b] of this.all.entries()) { const on = b.t < b.life; if (on) { n = i + 1; b.t += dt; b.vy -= b.g * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.z += b.vz * dt; } const s = on ? b.s * Math.min(1, (b.life - b.t) / (b.life * 0.35), b.t * 20 + 0.3) : 0; this.herd.set(i, b.x, b.y, b.z, i + b.t * 5, s, s * b.squash, s, b.t * 6, 0); }
    this.herd.show(n);
  }
}

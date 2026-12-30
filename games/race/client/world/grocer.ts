import * as THREE from "three";
import { solid } from "../../../../core/client/device.ts";
import { clock, patch } from "../../../../core/client/shade.ts";
import { Bag, lamplit, rgb, type Kit, type Light, type V3 } from "./kit.ts";
import { paper, type Cell } from "./paper.ts";

// What the supermarket needs on top of a kit, for good graphics only: goods with round sides and a shine, a floor that mirrors the lamps,
// signs that sway, mist from the freezer and moths around the lamps.

// ---------------------------------------------------------------- goods

/** Glass, tin and foil: a bright line where the lamps would be, and a cold edge. `gloss` per point says how much. */
let shiny: THREE.Material | null = null;
const glossy = (): THREE.Material => (shiny ??= patch(lamplit(solid({ vertexColors: true, map: paper().texture, roughness: 0.6 })), { key: "grocer", attributes: "attribute float gloss;", head: "varying float vGloss;", move: "vGloss = gloss;",
  light: "float s_ = pow(max(dot(normal, vec3(-.49, .25, .835)), 0.), 36.) + .5 * pow(max(dot(normal, vec3(.62, .1, .78)), 0.), 90.), rim_ = pow(1. - abs(normal.z), 3.); totalEmissiveRadiance += (vec3(.85, .92, 1.) * s_ + vec3(.3, .5, .75) * rim_ * .45) * vGloss;" }));

/** Lamp light is asked once for every thing, not for every point: there are a hundred thousand of those. */
class Shelfful { near = new Bag(); far = new Bag(); gloss: number[] = []; lit: number[] = []; farLit: number[] = []; }
/** One band of something round: from [radius, height] to the next, in one colour, or with a picture on its front. */
export interface Band { r0: number; y0: number; r1: number; y1: number; color: string; gloss?: number; cell?: Cell }

export class Goods {
  private all = new Map<string, Shelfful>(); private now = new Shelfful(); private one: [number, number, number] = [0, 0, 0];
  private light: Light;
  constructor(light: Light) { this.light = light; }
  /** The next thing stands here and looks this way. */
  thing(k: Kit, turn: number, x: number, y: number, z: number): void {
    const [a, b, c] = k.world(x, y + 2.5, z), lit = [0, 0, 0]; this.light.on(a, b, c, -Math.sin(turn), 0, Math.cos(turn), lit, 0); this.one = [lit[0], lit[1], lit[2]];
  }
  /** Everything after this belongs together: it is seen or left out as one. */
  group(k: Kit): void { const [x, , z] = k.world(0, 0, 0), key = `${Math.floor(x / 140)} ${Math.floor(z / 140)}`; let s = this.all.get(key); if (!s) this.all.set(key, (s = new Shelfful())); this.now = s; }

  private point(bag: Bag, k: Kit, turn: number, p: V3, n: V3, color: string, dark: number, u: number, v: number, glow: number): number {
    const [x, y, z] = k.world(...p), c = Math.cos(turn), s = Math.sin(turn);
    (bag === this.now.far ? this.now.farLit : this.now.lit).push(this.one[0] + glow, this.one[1] + glow, this.one[2] + glow);
    return bag.point(x, y, z, n[0] * c - n[2] * s, n[1], n[0] * s + n[2] * c, rgb(color), dark, u, v, glow);
  }
  /** Something round that stands on a board and looks along +z of the frame of `k`. Only its front is made, because nobody sees the back of a shelf. */
  turned(k: Kit, turn: number, x: number, y: number, z: number, bands: readonly Band[], sides = 7): void {
    const { near, gloss } = this.now, [bu, bv] = paper().blank, A = 1.95;
    for (const b of bands) {
      const dr = b.r1 - b.r0, dy = b.y1 - b.y0, l = Math.hypot(dr, dy) || 1, ny = -dr / l, nr = dy / l, first = near.n;
      for (let i = 0; i <= sides; i++) {
        const a = -A + (i / sides) * A * 2, sa = Math.sin(a), ca = Math.cos(a), n: V3 = [sa * nr, ny, ca * nr];
        // The picture goes around the front, and the colour of its corner around the sides.
        const t = b.cell ? Math.max(0, Math.min(1, (a + 1.25) / 2.5)) : 0, u = b.cell ? b.cell[0] + (b.cell[2] - b.cell[0]) * t : bu;
        for (const [r, h, v] of [[b.r0, b.y0, b.cell?.[1] ?? bv], [b.r1, b.y1, b.cell?.[3] ?? bv]]) { this.point(near, k, turn, [x + sa * r, y + h, z + ca * r], n, b.cell ? "#ffffff" : b.color, h > 4 ? 0.82 : 1, u, v, b.cell ? 0.1 : 0.03); gloss.push(b.gloss ?? 0); }
        if (i) { const q = first + i * 2; near.index.push(q - 2, q, q + 1, q - 2, q + 1, q - 1); }
      }
    }
  }
  /** A bag of foil: fat in the middle, pinched and crinkled at the top and the bottom. */
  bag(k: Kit, turn: number, x: number, y: number, z: number, w: number, h: number, cell: Cell, seed: number): void {
    const { near, gloss } = this.now, X = 4, Y = 5, first = near.n;
    const at = (i: number, j: number): V3 => { const u = i / X, v = j / Y, side = Math.sin(u * Math.PI), tall = Math.sin(Math.min(1, v * 1.25) * Math.PI * 0.86 + 0.14), crinkle = Math.sin(seed * 7 + i * 5.3 + j * 3.1) * 0.16; return [x + (u - 0.5) * w * (0.84 + 0.16 * tall), y + v * h + (j === Y ? (i % 2) * 0.34 : 0), z - 0.8 + (j === 0 || j === Y ? 0.5 : 0.35 + side * tall * 1.5 + crinkle * (i && i < X ? 1 : 0))]; };
    for (let j = 0; j <= Y; j++) for (let i = 0; i <= X; i++) {
      const p = at(i, j), a = at(Math.min(X, i + 1), j), b = at(Math.max(0, i - 1), j), c = at(i, Math.min(Y, j + 1)), d = at(i, Math.max(0, j - 1)), du = [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dv = [c[0] - d[0], c[1] - d[1], c[2] - d[2]];
      const nx = du[1] * dv[2] - du[2] * dv[1], ny = du[2] * dv[0] - du[0] * dv[2], nz = du[0] * dv[1] - du[1] * dv[0], l = Math.hypot(nx, ny, nz) || 1;
      this.point(near, k, turn, p, [nx / l, ny / l, nz / l], "#ffffff", j === Y ? 1.15 : 1, cell[0] + (cell[2] - cell[0]) * (i / X), cell[1] + (cell[3] - cell[1]) * (j / Y), 0.1); gloss.push(0.55);
      if (i && j) { const q = first + j * (X + 1) + i; near.index.push(q - X - 2, q - X - 1, q, q - X - 2, q, q - 1); }
    }
  }
  /** A flat piece of a box, four corners as in `Kit.quad`. */
  flat(k: Kit, turn: number, a: V3, b: V3, c: V3, d: V3, n: V3, color: string, cell?: Cell, far = false, dark = 0.84): void {
    const bag = far ? this.now.far : this.now.near, [u0, v0, u1, v1] = cell ?? paper().blank, first = bag.n, glow = cell ? 0.07 : 0;
    this.point(bag, k, turn, a, n, color, dark, u0, v0, glow); this.point(bag, k, turn, b, n, color, dark, u1, v0, glow); this.point(bag, k, turn, c, n, color, 1, u1, v1, glow); this.point(bag, k, turn, d, n, color, 1, u0, v1, glow);
    if (!far) this.now.gloss.push(0, 0, 0, 0); bag.index.push(first, first + 1, first + 2, first, first + 2, first + 3);
  }
  /** One shape near and a much simpler one far away, for every group. */
  meshes(): THREE.Object3D[] {
    const out: THREE.Object3D[] = [];
    for (const { near, far, gloss, lit, farLit } of this.all.values()) {
      if (!near.n) continue;
      const a = near.shape(null), b = far.shape(null); a.setAttribute("lit", new THREE.Float32BufferAttribute(lit, 3)); b.setAttribute("lit", new THREE.Float32BufferAttribute(farLit, 3)); a.setAttribute("gloss", new THREE.Float32BufferAttribute(gloss, 1)); b.setAttribute("gloss", new THREE.Float32BufferAttribute(new Float32Array(far.n), 1));
      const at = a.boundingSphere!.center.clone(), l = new THREE.LOD();
      for (const [g, from] of [[a, 0], [b, 150]] as const) { g.translate(-at.x, -at.y, -at.z); const m = new THREE.Mesh(g, glossy()); m.receiveShadow = true; m.matrixAutoUpdate = false; l.addLevel(m, from, 0.05); }
      l.position.copy(at); l.updateMatrix(); l.matrixAutoUpdate = false; out.push(l);
    }
    return out;
  }
}

// ---------------------------------------------------------------- the floor

/** Polished tiles with the lamps of the ceiling in them, or water with the same lamps and rings on it. `lamps` says where those hang: the first one, the steps between them, and how high. */
export function floorMaterial(lamps: { x: number; z: number; dx: number; dz: number; high: number }, water = false): THREE.Material {
  const f = (v: number) => v.toFixed(1);
  return lamplit(patch(solid({ vertexColors: true, roughness: 0.55 }), { key: water ? "puddle" : "shopfloor", uniforms: { time: clock }, head: "varying vec3 vAt; uniform float time;", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
    color: water ? "float ring_ = sin(length(vAt.xz - vec2(-6., 3.)) * 1.3 - time * 2.2) * sin(length(vAt.xz + vec2(11., -8.)) * 1.7 - time * 2.9); diffuseColor.rgb *= .86 + .2 * ring_;" : "vec2 q_ = vAt.xz / 5.3, i_ = floor(q_), f_ = abs(fract(q_) - .5); float w_ = fwidth(q_.x) + fwidth(q_.y), near_ = 1. - smoothstep(.12, .5, w_); diffuseColor.rgb *= 1. + (fract(sin(dot(i_, vec2(12.99, 78.23))) * 43758.5) - .5) * .16 * near_; diffuseColor.rgb *= 1. - .34 * smoothstep(.478 - w_, .497, max(f_.x, f_.y)) * near_;",
    light: `vec3 d_ = vAt - cameraPosition; float far_ = length(d_); d_ /= far_; if (d_.y < -.01) { float t_ = (${f(lamps.high)} - vAt.y) / -d_.y; vec2 hit = vAt.xz + d_.xz * t_${water ? " + vec2(sin(vAt.x * .9 + time * 1.7) + sin(vAt.z * 1.4 - time * 1.1), sin(vAt.z * .8 + time * 1.3) + sin(vAt.x * 1.2 - time * 1.9)) * 1.5" : ""}, p = vec2(mod(hit.x - ${f(lamps.x)} + ${f(lamps.dx / 2)}, ${f(lamps.dx)}) - ${f(lamps.dx / 2)}, mod(hit.y - ${f(lamps.z)} + ${f(lamps.dz / 2)}, ${f(lamps.dz)}) - ${f(lamps.dz / 2)}); float soft = 1. + t_ * .011; float m_ = (1. - smoothstep(18. - soft, 18. + soft, abs(p.x))) * (1. - smoothstep(1.2, 1.2 + soft * 1.8, abs(p.y))), halo_ = exp(-dot(p * vec2(.07, .16), p * vec2(.07, .16))); float warm_ = step(.5, fract((hit.y - ${f(lamps.z)} + ${f(lamps.dz / 2)}) / ${f(lamps.dz * 2)})); float fres = .2 + .8 * pow(1. + d_.y, 3.); totalEmissiveRadiance += mix(vec3(.55, .8, 1.), vec3(1., .74, .42), warm_) * (m_ * ${water ? ".32" : "1.3"} + halo_ * ${water ? ".16" : ".3"}) * fres * smoothstep(900., 200., far_); }` }));
}

// ---------------------------------------------------------------- signs that hang

/** The material of everything that hangs on wires from a ceiling at `top`: it swings a little, more the lower it is. */
export const swaying = (top: number): THREE.Material => patch(lamplit(solid({ vertexColors: true, map: paper().texture, roughness: 0.72 })), { key: "swaying", uniforms: { time: clock }, head: "uniform float time;",
  move: `float low_ = max(0., ${top.toFixed(1)} - transformed.y) * .011, ph_ = floor(transformed.x / 60.) * 2.1 + floor(transformed.z / 30.) * 1.3; transformed.x += sin(time * 1.1 + ph_) * low_; transformed.z += cos(time * .83 + ph_) * low_ * .7;` });

// ---------------------------------------------------------------- mist and moths

export interface Wisp { x: number; y: number; z: number; /** How far it drifts in one life, and the life in seconds. */ go: V3; life: number; size: number; color: string; alpha: number; /** A moth flies in circles of this many metres instead. */ round?: number }
/** Soft spots that look at you: mist that creeps and fades, or small wings that circle a lamp. One draw call. */
export function wisps(list: readonly Wisp[]): THREE.Object3D {
  const g = new THREE.InstancedBufferGeometry(), A = new Float32Array(list.length * 4), B = new Float32Array(list.length * 4), C = new Float32Array(list.length * 4), col = new THREE.Color();
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  list.forEach((w, i) => { A.set([w.x, w.y, w.z, w.size], i * 4); B.set([...w.go, w.life], i * 4); col.set(w.color); C.set([col.r, col.g, col.b, w.round ? -w.round : w.alpha], i * 4); });
  g.setAttribute("at", new THREE.InstancedBufferAttribute(A, 4)); g.setAttribute("go", new THREE.InstancedBufferAttribute(B, 4)); g.setAttribute("tint", new THREE.InstancedBufferAttribute(C, 4)); g.instanceCount = list.length;
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock },
    vertexShader: `attribute vec4 at, go, tint; uniform float time; varying vec2 q; varying vec4 c; varying float moth; void main() { moth = step(tint.a, 0.); float n = float(gl_InstanceID), t = fract(time / go.w + fract(n * .618)); vec3 p = at.xyz; vec2 s = vec2(at.w); float a;
      if (tint.a < 0.) { float r = -tint.a, w = time * (1.7 + fract(n * .37)) + n * 2.4; p += vec3(cos(w) * r * (1. + .35 * sin(w * 2.7)), sin(w * 1.9) * r * .45, sin(w * 1.13) * r); s.x *= .35 + .65 * abs(sin(time * 21. + n)); a = .9; }
      else { p += go.xyz * t; s *= .55 + t; a = tint.a * smoothstep(0., .25, t) * (1. - t); }
      vec4 v = viewMatrix * vec4(p, 1.); v.xy += position.xy * s; q = position.xy; c = vec4(tint.rgb, a * smoothstep(3., 12., -v.z) * smoothstep(230., 110., -v.z)); gl_Position = projectionMatrix * v; }`,
    fragmentShader: "varying vec2 q; varying vec4 c; varying float moth; void main() { float k = max(0., 1. - dot(q, q)); k *= k; if (moth > .5) { vec2 w = vec2(abs(q.x) - .48, q.y - abs(q.x) * .45 + .15); k = max(1. - smoothstep(.34, .5, length(w * vec2(.95, 1.25))), 1. - smoothstep(.1, .16, length(q * vec2(1., .34)))); } gl_FragColor = vec4(c.rgb, c.a * k); }" });
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.renderOrder = 3; mesh.matrixAutoUpdate = false; return mesh;
}

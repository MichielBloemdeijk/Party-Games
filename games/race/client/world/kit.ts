import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { noiseUniform, patch } from "../../../../core/client/shade.ts";
import { paper, type Cell } from "./paper.ts";

// Everything along the road that stands still goes into a few large shapes, one for each piece of the world, so that what is behind you costs
// nothing. They all share one material and one picture with boards. Lamps are not real lights: each point of a shape is told once how much
// light falls on it, which is why a whole city full of lamps costs no more than one without.

export type RGB = readonly [number, number, number];
export type V3 = readonly [number, number, number];
interface Lit { x: number; y: number; z: number; c: RGB; reach: number }
/** How a piece looks: a colour, how much it gives light itself, and how dark its foot is. */
export interface Paint { color: string; /** 1 is a lit window, 2 and more glows. */ glow?: number; foot?: number; /** Part of the picture with boards. */ cell?: Cell; /** Only for balls: the colour where the sun falls on it. */ sun?: string }

/** Work in small steps: it stops after each of them, so that a world can be built while the last one is still on the screen. */
export type Steps<T = void> = Generator<void, T, void>;

const CELL = 150, THIN = software ? 0.75 : 0.36, FAR = software ? 115 : 230, seen = new Map<string, RGB>(), tmp = new THREE.Color();
export const rgb = (c: string): RGB => { let v = seen.get(c); if (!v) { tmp.set(c); seen.set(c, (v = [tmp.r, tmp.g, tmp.b])); } return v; };

/** The lamps of a place. Everything that is built can ask how much light there is. */
export class Light {
  private grid = new Map<number, Lit[]>();
  readonly all: Lit[] = [];
  /** How painted the colours of every kit with this light look: see `Kit.grain`. The place says it. */ grain = 0;
  add(x: number, y: number, z: number, color: string, power = 1, reach = 14): void {
    const c = rgb(color), l: Lit = { x, y, z, c: [c[0] * power, c[1] * power, c[2] * power], reach }; this.all.push(l);
    for (let i = Math.floor((x - reach) / 16); i <= Math.floor((x + reach) / 16); i++) for (let k = Math.floor((z - reach) / 16); k <= Math.floor((z + reach) / 16); k++) { const key = i * 4096 + k; let a = this.grid.get(key); if (!a) this.grid.set(key, (a = [])); a.push(l); }
  }
  /** The light on a point that looks to nx, ny, nz. */
  on(x: number, y: number, z: number, nx: number, ny: number, nz: number, out: number[], at: number): void {
    let r = 0, g = 0, b = 0; const near = this.grid.get(Math.floor(x / 16) * 4096 + Math.floor(z / 16));
    if (near) for (const l of near) {
      const dx = l.x - x, dy = l.y - y, dz = l.z - z, d2 = dx * dx + dy * dy + dz * dz, R = l.reach * l.reach; if (d2 > R) continue;
      const d = Math.sqrt(d2) + 1e-4, k = 1 - d2 / R, w = k * k * (0.25 + 0.75 * Math.max(0, (dx * nx + dy * ny + dz * nz) / d)); r += l.c[0] * w; g += l.c[1] * w; b += l.c[2] * w;
    }
    const most = Math.max(r, g, b), k = most > 0.8 ? (0.8 + (most - 0.8) / (1 + (most - 0.8) * 0.75)) / most : 1; out[at] = r * k; out[at + 1] = g * k; out[at + 2] = b * k;
  }
}

/** Points of one shape, before they become one. */
export class Bag {
  at: number[] = []; up: number[] = []; col: number[] = []; uv: number[] = []; glow: number[] = []; index: number[] = [];
  get n(): number { return this.at.length / 3; }
  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: RGB, k: number, u: number, v: number, glow: number): number {
    this.at.push(x, y, z); this.up.push(nx, ny, nz); this.col.push(c[0] * k, c[1] * k, c[2] * k); this.uv.push(u, v); this.glow.push(glow); return this.at.length / 3 - 1;
  }
  shape(light: Light | null): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(), n = this.n, lit = new Array<number>(n * 3).fill(0), col = this.col;
    for (let i = 0, k = 0; i < n; i++, k += 3) { light?.on(this.at[k], this.at[k + 1], this.at[k + 2], this.up[k], this.up[k + 1], this.up[k + 2], lit, k); const w = this.glow[i]; lit[k] += w; lit[k + 1] += w; lit[k + 2] += w; }
    // The light version has no shader of its own, so there the light goes into the colour.
    if (software) for (let k = 0; k < n * 3; k++) col[k] *= 1 + lit[k] * 0.7;
    const f = (a: number[], w: number) => new THREE.Float32BufferAttribute(a, w);
    g.setAttribute("position", f(this.at, 3)); g.setAttribute("normal", f(this.up, 3)); g.setAttribute("color", f(col, 3)); g.setAttribute("uv", f(this.uv, 2)); if (!software) g.setAttribute("lit", f(lit, 3)); g.setIndex(this.index); g.computeBoundingSphere();
    return g;
  }
}

/** Light from lamps on any material: shapes need an attribute `lit`. */
export const lamplit = <M extends THREE.Material>(m: M): M => patch(m, { key: "lamplit", attributes: "attribute vec3 lit;", head: "varying vec3 vLit;", move: "vLit = lit;", light: "totalEmissiveRadiance += diffuseColor.rgb * vLit;" });
let one: THREE.Material | null = null;
export const kitMaterial = (): THREE.Material => (one ??= lamplit(solid({ vertexColors: true, map: paper().texture, roughness: 0.72 })));

const grained = new Map<string, THREE.Material>();
/** The same, with soft spots of light and dark and of warm and cool in every colour, as if it was painted by hand. The spots are measured in the world, so they never stretch, and on things that move they go along. Boards with a picture stay clean, and pale colours nearly, because there it looks like dirt. On Low it is the same as the other. */
function grainMaterial(strong: number, own: boolean): THREE.Material {
  if (software) return kitMaterial();
  const key = `${strong}${own}`; let m = grained.get(key); if (m) return m; const [u, v] = paper().blank;
  m = patch(lamplit(solid({ vertexColors: true, map: paper().texture, roughness: 0.8 })), { key: own ? "grainown" : "grain", uniforms: { noise: noiseUniform, strong: { value: strong }, blank: { value: new THREE.Vector2(u, v) } }, head: "varying vec3 vSpot; uniform sampler2D noise; uniform float strong; uniform vec2 blank;", vertex: own ? "vSpot = transformed;" : "vSpot = (modelMatrix * vec4(transformed, 1.)).xyz;",
    color: "float a = texture2D(noise, vSpot.xz * .031 + vSpot.y * vec2(.043, .027)).r, b = texture2D(noise, vec2(vSpot.x + vSpot.z * .7, vSpot.y * 1.3) * .17).g; vec2 off = abs(vMapUv - blank); diffuseColor.rgb *= mix(vec3(1.), (.62 + .4 * a + .36 * b) * mix(vec3(.93, 1.02, 1.05), vec3(1.07, 1., .9), smoothstep(.3, .7, a)), strong * (1. - step(.0005, off.x + off.y)) * (1. - .7 * smoothstep(.15, .7, min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)))));" });
  grained.set(key, m); return m;
}

/** Builds shapes. `put` says where, and everything after it is measured from there: x along, y up, z to the right. */
export class Kit {
  private bags = new Map<number, [Bag, Bag]>(); private bag = new Bag(); private big = this.bag; private fine: Bag | null = null;
  private ox = 0; private oy = 0; private oz = 0; private c = 1; private s = 0; private k = 1;
  readonly light: Light;
  /** Everything into one shape, for things that move. */
  private single: boolean;
  /** Do thin things throw a shadow? Only where there is sun. */ thinShadow = false;
  /** How round the edges of boxes are, in metres, like old stone. 0 is sharp. Set it around the big things close to the road; on Low they stay sharp. */ soft = 0;
  /** Colours that look painted instead of flat, for a whole kit: 0 is flat, 1 is strong. Left out it is what the place says. Set it before `whole` or `pieces`. */ grain: number | undefined;
  constructor(light = new Light(), single = false) { this.light = light; this.single = single; }

  put(x: number, y: number, z: number, turn = 0, size = 1): this {
    this.ox = x; this.oy = y; this.oz = z; this.c = Math.cos(turn); this.s = Math.sin(turn); this.k = size;
    if (!this.single) { const key = Math.floor(x / CELL) * 4096 + Math.floor(z / CELL); let b = this.bags.get(key); if (!b) this.bags.set(key, (b = [new Bag(), new Bag()])); this.bag = this.big = b[0]; this.fine = b[1]; }
    return this;
  }
  /** Thin things go into a shape of their own that is left out from FAR away, where they are smaller than a dot on the screen. */
  private thin(size: number): void { this.bag = this.fine && size * this.k < THIN ? this.fine : this.big; }
  /** How many times larger than drawn this frame is. */ get size(): number { return this.k; }
  /** Where a place of this frame is in the world. */
  world(x: number, y: number, z: number): V3 { const { c, s, k } = this; return [this.ox + (x * c - z * s) * k, this.oy + y * k, this.oz + (x * s + z * c) * k]; }
  private p(x: number, y: number, z: number, nx: number, ny: number, nz: number, col: RGB, dark: number, u: number, v: number, glow: number): number {
    const { c, s, k } = this; return this.bag.point(this.ox + (x * c - z * s) * k, this.oy + y * k, this.oz + (x * s + z * c) * k, nx * c - nz * s, ny, nx * s + nz * c, col, dark, u, v, glow);
  }
  /** Four corners in the order left low, right low, right high, left high, as you look at it. */
  quad(a: V3, b: V3, c: V3, d: V3, q: Paint, parts = 1): void {
    const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], nx = x[1] * y[2] - x[2] * y[1], ny = x[2] * y[0] - x[0] * y[2], nz = x[0] * y[1] - x[1] * y[0], l = Math.hypot(nx, ny, nz) || 1, col = rgb(q.color), foot = q.foot ?? 1, g = (q.glow ?? 0) * (q.cell ? 0.6 : 1), [u0, v0, u1, v1] = q.cell ?? paper().blank, idx = this.bag.index;
    for (let i = 0, was = 0; i <= parts; i++) {
      const t = i / parts, m = (p: V3, r: V3, k: number) => p[k] + (r[k] - p[k]) * t, u = u0 + (u1 - u0) * t, i0 = this.p(m(a, b, 0), m(a, b, 1), m(a, b, 2), nx / l, ny / l, nz / l, col, foot, u, v0, g); this.p(m(d, c, 0), m(d, c, 1), m(d, c, 2), nx / l, ny / l, nz / l, col, 1, u, v1, g);
      if (i) idx.push(was, i0, i0 + 1, was, i0 + 1, was + 1); was = i0;
    }
  }
  /** A box that stands on y. `tip` makes the top smaller, 0 is a point. Only with `under` it has a bottom. */
  box(x: number, y: number, z: number, w: number, h: number, d: number, q: Paint, o: { tip?: number; tipX?: number; under?: boolean; top?: Paint } = {}): void {
    const X = w / 2, Z = d / 2, t = o.tip ?? 1, tx = o.tipX ?? t, a: V3[] = [[x - X, y, z + Z], [x + X, y, z + Z], [x + X, y, z - Z], [x - X, y, z - Z]], b: V3[] = [[x - X * tx, y + h, z + Z * t], [x + X * tx, y + h, z + Z * t], [x + X * tx, y + h, z - Z * t], [x - X * tx, y + h, z - Z * t]], side = q.foot === undefined ? { ...q, foot: 0.72 } : q; this.thin(q.glow ? 9 : [w, h, d].sort((m, n) => m - n)[1]);
    if (this.soft && !software && !q.cell && !q.glow && t > 0.3 && tx > 0.3 && Math.min(w * tx, h, d * t) * this.k > this.soft * 1.5) { this.worn(a, b, side, o.top ?? q); if (o.under) this.quad(a[3], a[2], a[1], a[0], q); this.bag = this.big; return; }
    for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; this.quad(a[i], a[j], b[j], b[i], side); }
    if (t > 0.01 || tx > 0.01) this.quad(b[0], b[1], b[2], b[3], o.top ?? { ...q, foot: 1 });
    if (o.under) this.quad(a[3], a[2], a[1], a[0], q);
    this.bag = this.big;
  }
  /** A box with round edges at its sides and its top: 42 triangles instead of 10. `a` are its corners below and `b` above. */
  private worn(a: V3[], b: V3[], side: Paint, top: Paint): void {
    const [u, v] = paper().blank, e = this.soft / this.k, down = rgb(side.color), up = rgb(top.color), N = [[0, 1], [1, 0], [0, -1], [-1, 0]], ring: number[][] = [[], [], [], []], index = this.bag.index;
    const cut = (p: V3, i: number, y: number, inX: number, inZ: number): V3 => [p[0] + (i === 0 || i === 3 ? inX : -inX), y, p[2] + (i < 2 ? -inZ : inZ)], high = b[0][1];
    // Two points at every corner, one for each side that meets there. Their light goes over into each other, and that is what looks round.
    for (let i = 0; i < 4; i++) for (const s of [(i + 3) % 4, i]) {
      const x = s % 2 ? 0 : e, z = s % 2 ? e : 0, [nx, nz] = N[s];
      ring[0].push(this.p(...cut(a[i], i, a[i][1], x, z), nx, 0, nz, down, side.foot ?? 1, u, v, 0)); ring[1].push(this.p(...cut(b[i], i, high - e, x, z), nx, 0, nz, down, 1, u, v, 0));
      const t = cut(b[i], i, high - e * 0.25, x + e * 0.35, z + e * 0.35), f = cut(b[i], i, high, e * 1.1, e * 1.1); ring[2].push(this.p(...t, nx * 0.6, 0.8, nz * 0.6, up, 1.08, u, v, 0)); if (s === i) ring[3].push(this.p(...f, 0, 1, 0, up, 1, u, v, 0));
    }
    for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8; index.push(ring[r][i], ring[r][j], ring[r + 1][j], ring[r][i], ring[r + 1][j], ring[r + 1][i]); }
    for (let i = 0; i < 4; i++) { const c = ring[2][i * 2], g = ring[2][i * 2 + 1], n = ring[2][(i * 2 + 2) % 8], f = ring[3][i], m = ring[3][(i + 1) % 4]; index.push(c, g, f, g, n, m, g, m, f); }
    index.push(ring[3][0], ring[3][1], ring[3][2], ring[3][0], ring[3][2], ring[3][3]);
  }
  /** A beam from one place to another. */
  beam(a: V3, b: V3, thick: number, q: Paint, high = thick): void {
    const d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(d[0], d[1], d[2]) || 1, f = [d[0] / l, d[1] / l, d[2] / l], flat = Math.hypot(f[0], f[2]);
    const r = flat > 0.01 ? [-f[2] / flat, 0, f[0] / flat] : [0, 0, 1], u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], T = thick / 2, H = high / 2, e = (p: V3, i: number, j: number): V3 => [p[0] + r[0] * T * i + u[0] * H * j, p[1] + r[1] * T * i + u[1] * H * j, p[2] + r[2] * T * i + u[2] * H * j];
    const ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]]; this.thin(q.glow ? 9 : Math.max(thick, high));
    for (let i = 0; i < 4; i++) { const [m, n] = ring[i], [o, p] = ring[(i + 1) % 4]; this.quad(e(b, m, n), e(a, m, n), e(a, o, p), e(b, o, p), q); }
    this.bag = this.big;
  }
  /** Something round: a row of [radius, height] from low to high. */
  round(x: number, y: number, z: number, line: readonly (readonly [number, number])[], sides: number, q: Paint | ((ring: number, side: number) => Paint), o: { smooth?: boolean; sweep?: number; from?: number } = {}): void {
    if (software && sides > 4 && Math.max(...line.map((v) => v[0])) * this.k < 0.7) sides = 4; // on slow computers small round things have corners
    const from = o.from ?? 0, sweep = o.sweep ?? Math.PI * 2; this.thin(typeof q !== "function" && !q.glow ? 2 * Math.max(...line.map((v) => v[0])) : 9);
    for (let j = 0; j + 1 < line.length; j++) {
      const [r0, y0] = line[j], [r1, y1] = line[j + 1], l = Math.hypot(r1 - r0, y1 - y0) || 1, ny = (r0 - r1) / l, nr = (y1 - y0) / l;
      for (let i = 0; i < sides; i++) {
        const a = from + (i / sides) * sweep, b = from + ((i + 1) / sides) * sweep, m = (a + b) / 2, P = typeof q === "function" ? q(j, i) : q, col = rgb(P.color), g = P.glow ?? 0, [u0, v0, u1, v1] = P.cell ?? paper().blank, n = (k: number) => (o.smooth === false ? m : k), c0 = Math.cos(a), s0 = Math.sin(a), c1 = Math.cos(b), s1 = Math.sin(b), N = (k: number): [number, number, number] => [Math.cos(n(k)) * nr, ny, Math.sin(n(k)) * nr], foot = j === 0 ? P.foot ?? 0.72 : 1;
        const na = N(a), nb = N(b), i0 = this.p(x + c1 * r0, y + y0, z + s1 * r0, ...nb, col, foot, u0, v0, g); this.p(x + c0 * r0, y + y0, z + s0 * r0, ...na, col, foot, u1, v0, g); this.p(x + c0 * r1, y + y1, z + s0 * r1, ...na, col, 1, u1, v1, g); this.p(x + c1 * r1, y + y1, z + s1 * r1, ...nb, col, 1, u0, v1, g);
        this.bag.index.push(i0, i0 + 1, i0 + 2, i0, i0 + 2, i0 + 3);
      }
    }
    this.bag = this.big;
  }
  pole(x: number, y: number, z: number, r: number, h: number, q: Paint, sides = 6, r2 = r): void { this.round(x, y, z, [[r, 0], [r2, h]], sides, q); }
  /** A ball of a few flat sides, for leaves, balloons and lamps. */
  ball(x: number, y: number, z: number, r: number, q: Paint, high = 1, detail = 1, under = 0.62): void {
    const g = ball(software && r * this.k < 1.2 ? 0 : detail), col = rgb(q.color), sun = q.sun === undefined ? null : rgb(q.sun), glow = q.glow ?? 0, [u, v] = paper().blank; this.thin(q.glow ? r * 3 : r * 1.2); const first = this.bag.n;
    for (let i = 0; i < g.at.length; i += 3) { const [a, b, c] = [g.at[i], g.at[i + 1], g.at[i + 2]], t = sun ? Math.max(0, b * 0.75 + 0.25) ** 1.5 : 0; this.p(x + a * r, y + b * r * high, z + c * r, a, b, c, sun ? [col[0] + (sun[0] - col[0]) * t, col[1] + (sun[1] - col[1]) * t, col[2] + (sun[2] - col[2]) * t] : col, under + (1 - under) * (b * 0.5 + 0.5), u, v, glow); }
    for (const i of g.index) this.bag.index.push(first + i); this.bag = this.big;
  }
  /** A board with a picture that looks towards +z. */
  board(x: number, y: number, z: number, w: number, h: number, cell: Cell, glow = 0, color = "#ffffff"): void { this.quad([x - w / 2, y, z], [x + w / 2, y, z], [x + w / 2, y + h, z], [x - w / 2, y + h, z], { color, cell, glow }); }

  /** One flat triangle, seen from the side where it goes round against the clock. */
  tri(a: V3, b: V3, c: V3, q: Paint): void {
    const x = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], y = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], nx = x[1] * y[2] - x[2] * y[1], ny = x[2] * y[0] - x[0] * y[2], nz = x[0] * y[1] - x[1] * y[0], l = Math.hypot(nx, ny, nz) || 1, col = rgb(q.color), [u, v] = paper().blank;
    const i = this.p(...a, nx / l, ny / l, nz / l, col, q.foot ?? 1, u, v, q.glow ?? 0); this.p(...b, nx / l, ny / l, nz / l, col, q.foot ?? 1, u, v, q.glow ?? 0); this.p(...c, nx / l, ny / l, nz / l, col, 1, u, v, q.glow ?? 0); this.bag.index.push(i, i + 1, i + 2);
  }

  /** The one shape of a thing that moves. */
  whole(shadow = true): THREE.Mesh { return this.meshes(shadow)[0] as THREE.Mesh; }
  /** The shapes, one for each piece of the world. */
  meshes(shadow = true): THREE.Object3D[] { const g = this.pieces(shadow); let r = g.next(); while (!r.done) r = g.next(); return r.value; }
  *pieces(shadow = true): Steps<THREE.Object3D[]> {
    const strong = this.grain ?? this.light.grain, paint = strong ? grainMaterial(strong, this.single) : kitMaterial(), out: THREE.Object3D[] = [], make = (b: Bag) => { const m = new THREE.Mesh(b.shape(this.light), paint); m.castShadow = shadow; m.receiveShadow = true; m.matrixAutoUpdate = this.single; return m; };
    if (this.single) { if (this.bag.n) out.push(make(this.bag)); return out; }
    for (const [big, fine] of this.bags.values()) {
      yield; if (big.n) out.push(make(big)); if (!fine.n) continue; yield;
      const m = make(fine); m.castShadow = shadow && this.thinShadow; const at = m.geometry.boundingSphere!.center.clone(), l = new THREE.LOD(); m.geometry.translate(-at.x, -at.y, -at.z); m.matrixAutoUpdate = l.matrixAutoUpdate = false; l.position.copy(at); l.addLevel(m, 0).addLevel(new THREE.Object3D(), FAR, 0.06); out.push(l);
    }
    this.bags.clear(); return out;
  }
}
const balls = new Map<number, { at: number[]; index: number[] }>();
function ball(detail: number): { at: number[]; index: number[] } {
  let b = balls.get(detail); if (b) return b;
  const g = new THREE.IcosahedronGeometry(1, detail), p = g.getAttribute("position"), at: number[] = [], index: number[] = [], known = new Map<string, number>();
  for (let i = 0; i < p.count; i++) { const v = [p.getX(i), p.getY(i), p.getZ(i)], key = v.map((k) => k.toFixed(3)).join(); let n = known.get(key); if (n === undefined) { n = at.length / 3; known.set(key, n); at.push(...v); } index.push(n); }
  g.dispose(); balls.set(detail, (b = { at, index })); return b;
}

/** From 0 at `a` to 1 at `b`, without a corner at either end. */
export const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

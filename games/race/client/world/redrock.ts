import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { noiseUniform, patch } from "../../../../core/client/shade.ts";
import { rgb, type V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";

// Red rock that looks worn: buttes with layers, ledges and gullies. See canyon.ts. None of it is for Low graphics: whoever calls this checks `software`.

// ---------------------------------------------------------------- rock

let red: THREE.Material | null = null;
/** The layers are painted by height, so that they run on from one rock to the next. Warm in the sun, purple in the shade. */
const redMaterial = () => (red ??= patch(new THREE.MeshLambertMaterial({ side: THREE.DoubleSide }), {
  key: "redrock", uniforms: { noise: noiseUniform }, attributes: "attribute float deep;",
  head: "varying vec3 vAt, vUp; varying float vDeep; uniform sampler2D noise; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(float n) { return fract(sin(n * 91.73) * 4375.54); }",
  vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal; vDeep = deep;",
  color: `vec3 up = normalize(vUp); vec4 big = nz(vAt.xz * .0043), mid = nz(vec2(vAt.x + vAt.z, vAt.y * 2.) * .021), fine = nz(vec2(vAt.x - vAt.z, vAt.y * 1.6) * .11);
    float y = vAt.y + (big.g - .5) * 5. + (mid.r - .5) * 1.6, wide = fwidth(y);
    float a = rnd(floor(y / 4.6) + 3.), b = rnd(floor(y / 1.3) + 11.);
    vec3 rock = mix(vec3(.25, .052, .04), vec3(.62, .19, .055), a);
    rock = mix(rock, vec3(.83, .47, .2), step(.8, b) * (1. - smoothstep(.5, 1.4, wide)));
    rock = mix(rock, vec3(.17, .035, .055), step(b, .14) * (1. - smoothstep(.5, 1.4, wide)));
    rock *= 1. - .34 * smoothstep(.14, .0, abs(fract(y / 4.6) - .07)) * (1. - smoothstep(.3, 1.2, wide));
    float streak = nz(vec2((vAt.x * .8 + vAt.z) * .085, vAt.y * .0065)).g;
    rock *= (.72 + .56 * smoothstep(.25, .75, streak)) * (.84 + .32 * fine.b);
    float flat_ = smoothstep(.42, .72, up.y + (fine.r - .5) * .22);
    vec3 dust = vec3(.74, .34, .13) * (.8 + .4 * mid.g) * (.9 + .2 * fine.g);
    vec3 c = mix(rock, dust, flat_ * .85);
    float sun = dot(up, vec3(-.806, .568, -.124)) + (fine.g - .5) * .22;
    c *= mix(vec3(.82, .6, 1.12), vec3(1.34, 1.12, .84), smoothstep(-.3, .62, sun)) * vDeep;
    diffuseColor.rgb = c;`,
  light: "totalEmissiveRadiance += diffuseColor.rgb * vec3(.11, .035, .16);",
}));

interface Bag { at: number[]; up: number[]; deep: number[]; index: number[] }
/** All the rock of one part of the world is one shape. */
export class Rock {
  private bags = new Map<string, Bag>();
  private bag(key: string): Bag { let b = this.bags.get(key); if (!b) this.bags.set(key, (b = { at: [], up: [], deep: [], index: [] })); return b; }

  /** A sheet of rows of points, smooth in itself and sharp against the next one. `inside` says where the middle of the rock is, so that it faces away from it. */
  sheet(key: string, rows: readonly (readonly V3[])[], deep: readonly number[], closed: boolean, inside: (row: number) => V3): void {
    const b = this.bag(key), first = b.at.length / 3, J = rows.length, I = rows[0].length, n: number[] = [];
    let vote = 0;
    for (let j = 0; j < J; j++) for (let i = 0; i < I; i++) {
      const a = rows[j][closed ? (i + I - 1) % I : Math.max(0, i - 1)], c = rows[j][closed ? (i + 1) % I : Math.min(I - 1, i + 1)], d = rows[Math.max(0, j - 1)][i], e = rows[Math.min(J - 1, j + 1)][i], p = rows[j][i];
      const ux = e[0] - d[0], uy = e[1] - d[1], uz = e[2] - d[2], tx = c[0] - a[0], ty = c[1] - a[1], tz = c[2] - a[2];
      let x = uy * tz - uz * ty, y = uz * tx - ux * tz, z = ux * ty - uy * tx; const l = Math.hypot(x, y, z), flat = l < 1e-6; if (flat) { x = z = 0; y = 1; } else { x /= l; y /= l; z /= l; }
      const m = inside(j); if (!flat) vote += (p[0] - m[0]) * x + (p[1] - m[1]) * y + (p[2] - m[2]) * z;
      b.at.push(...p); b.deep.push(deep[j]); n.push(x, y, z);
    }
    const way = vote < 0 ? -1 : 1; for (let k = 0; k < n.length; k += 3) { const flat = n[k] === 0 && n[k + 2] === 0 && n[k + 1] === 1; b.up.push(n[k] * way, flat ? 1 : n[k + 1] * way, n[k + 2] * way); }
    for (let j = 0; j + 1 < J; j++) for (let i = 0; i < (closed ? I : I - 1); i++) {
      const p = first + j * I + i, q = first + j * I + ((i + 1) % I), r = p + I, s = q + I;
      if (way > 0) b.index.push(p, r, q, q, r, s); else b.index.push(p, q, r, q, s, r);
    }
  }

  /** A table mountain or a tower: a slope of rubble, then cliffs with ledges between them, cut by gullies. `foot` is how far the rubble goes out. */
  butte(key: string, seed: number, x: number, y: number, z: number, r: number, high: number, o: { sides?: number; cliffs?: number; foot?: number; spread?: number } = {}): void {
    const rnd = dice(seed), sides = o.sides ?? 44, cliffs = o.cliffs ?? Math.max(2, Math.min(5, Math.round(high / 11))), p = rnd() * 6, q = rnd() * 6, spread = o.spread ?? 1;
    const gully = Array.from({ length: 7 }, (_, i) => ({ a: ((i + rnd() * 0.7) / 7) * 6.2832, w: 0.13 + rnd() * 0.2, d: 0.08 + rnd() * 0.17 }));
    const round = (a: number) => { let f = 1 + spread * (0.09 * Math.sin(2 * a + p) + 0.05 * Math.sin(5 * a + q)); for (const g of gully) { const t = Math.abs(((a - g.a + 9.4248) % 6.2832) - 3.1416) / g.w; if (t < 1) f -= g.d * (1 - t); } return f; };
    const shape = Array.from({ length: sides }, (_, i) => round((i / sides) * 6.2832));
    const ring = (R: number, Y: number, rough: number): V3[] => shape.map((f, i) => { const a = (i / sides) * 6.2832, w = R * r * (f + (rnd() - 0.5) * rough); return [x + Math.cos(a) * w, y + Y + (rnd() - 0.5) * rough * 7, z + Math.sin(a) * w]; });
    const mid = (Y: number): V3 => [x, y + Y, z];
    const foot = high * (0.17 + rnd() * 0.08);
    this.sheet(key, [ring(o.foot ?? 1.32, -3, 0.08), ring(1.14, foot * 0.45, 0.1), ring(0.98, foot, 0.06)], [0.74, 0.95, 0.86], true, () => mid(-8));
    let at = 0.98, h = foot;
    for (let c = 0; c < cliffs; c++) {
      const top = c === cliffs - 1 ? high : h + ((high - h) / (cliffs - c)) * (0.75 + rnd() * 0.5), tall = top - h, lip = at * (0.93 + rnd() * 0.04);
      const rows = [ring(at, h, 0.05), ring(at * 0.99, h + tall * 0.34, 0.085), ring(lip * 1.035, h + tall * 0.68, 0.085), ring(lip * 1.025, top - tall * 0.09, 0.06), ring(lip * 0.95, top, 0.045)];
      this.sheet(key, rows, [0.72, 0.96, 1.04, 1.1, 1.12], true, (j) => mid(h + tall * (j / 5) - 2));
      const next = lip * (c === cliffs - 1 ? 0.6 : 0.8 + rnd() * 0.11), rise = c === cliffs - 1 ? 1.2 : 0.5 + rnd() * Math.min(2.5, high * 0.04);
      this.sheet(key, [rows[4], ring(next, top + rise, 0.04)], [1.06, 0.8], true, () => mid(top - 30));
      at = next; h = top + rise;
    }
    this.sheet(key, [ring(at, h, 0.03), ring(at * 0.5, h + 0.8, 0.06), Array.from({ length: sides }, (): V3 => [x, y + h + 1.1, z])], [0.92, 1, 1], true, () => mid(h - 30));
  }

  *bake(y: Yard): Generator<void, void, void> {
    for (const [key, b] of this.bags) {
      yield; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(b.at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.up, 3)); g.setAttribute("deep", new THREE.Float32BufferAttribute(b.deep, 1)); g.setIndex(b.index); g.computeBoundingSphere();
      const m = new THREE.Mesh(g, redMaterial()); m.castShadow = !key.startsWith("far"); m.receiveShadow = !key.startsWith("far"); m.matrixAutoUpdate = false; y.extra.push(m);
    }
    this.bags.clear();
  }
}

// ---------------------------------------------------------------- cactus and stones

/** A round arm along a line with ribs, or a lumpy one. Its colours are light on the ribs and dark between them. */
function limb(line: readonly V3[], thick: readonly number[], sides: number, into: { at: number[]; col: number[]; index: number[] }): void {
  const first = into.at.length / 3, rib = rgb("#86b866"), groove = rgb("#2c6247");
  line.forEach((p, i) => {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, ux = (b[1] - a[1]) / l, uy = -(b[0] - a[0]) / l;
    for (let j = 0; j < sides; j++) { const g = (j / sides) * 6.2832, out = j % 2 ? 0.76 : 1, c = Math.cos(g) * thick[i] * out; into.at.push(p[0] + ux * c, p[1] + uy * c, p[2] + Math.sin(g) * thick[i] * out); into.col.push(...(j % 2 ? groove : rib)); }
    if (i) for (let j = 0; j < sides; j++) { const s = first + (i - 1) * sides + j, t = first + (i - 1) * sides + ((j + 1) % sides); into.index.push(s, s + sides, t, t, s + sides, t + sides); }
  });
}
const shapeFrom = (d: { at: number[]; col: number[]; index: number[] }) => { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(d.at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(d.col, 3)); g.setIndex(d.index); g.computeVertexNormals(); return g; };
/** A saguaro of about 4 m with two bent arms, or with one and a flower on top. */
export function cactusShape(flower: boolean): THREE.BufferGeometry {
  const d = { at: [] as number[], col: [] as number[], index: [] as number[] };
  limb([[0, 0, 0], [0, 0.5, 0], [0, 2, 0], [0.02, 3.2, 0], [0.02, 3.75, 0], [0.02, 4.02, 0], [0.02, 4.12, 0]], [0.36, 0.42, 0.43, 0.39, 0.3, 0.16, 0], 16, d);
  for (const [e, h, up] of flower ? [[1, 1.7, 1.2]] : [[1, 1.4, 1.5], [-1, 2.05, 1.05]]) limb([[e * 0.25, h, 0], [e * 0.75, h + 0.02, 0], [e * 1.02, h + 0.22, 0], [e * 1.1, h + 0.55, 0], [e * 1.1, h + up, 0], [e * 1.1, h + up + 0.22, 0], [e * 1.1, h + up + 0.3, 0]], [0.2, 0.23, 0.26, 0.27, 0.25, 0.13, 0], 12, d);
  if (flower) { const pink = rgb("#ff5f9e"), gold = rgb("#ffd04a"), first = d.at.length / 3; d.at.push(0.02, 4.2, 0); d.col.push(...gold); for (let j = 0; j < 12; j++) { const a = (j / 12) * 6.2832, out = j % 2 ? 0.13 : 0.34; d.at.push(0.02 + Math.cos(a) * out, 4.1 + (j % 2 ? 0.02 : 0.2), Math.sin(a) * out); d.col.push(...pink); } for (let j = 0; j < 12; j++) d.index.push(first, first + 1 + ((j + 1) % 12), first + 1 + j); }
  return shapeFrom(d);
}
/** A boulder of size 1 with flat faces, lighter on top. */
export function boulderShape(): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(1, 1), p = g.getAttribute("position"), col: number[] = [];
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), f = 1 + 0.24 * Math.sin(x * 4.3 + y * 2.1) * Math.sin(z * 3.7 - y * 3) + 0.1 * Math.sin(x * 9 + z * 7); p.setXYZ(i, x * f * 1.12, Math.max(-0.35, y * f * 0.82) + 0.22, z * f); const l = 0.72 + Math.max(0, y) * 0.5; col.push(l, l * 0.97, l); }
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.deleteAttribute("uv"); g.computeVertexNormals(); return g;
}
export interface Spot { x: number; y: number; z: number; s: number; turn: number; tint: string }
const mats: (THREE.Material | undefined)[] = [];
const standing = (flat: boolean) => patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: flat }), {
  key: `standing${flat}`, attributes: "attribute vec4 at; attribute float turn; attribute vec3 tint;", head: "varying vec3 vTint;",
  bend: "float sn = sin(turn), cs = cos(turn); objectNormal.xz = mat2(cs, sn, -sn, cs) * objectNormal.xz;",
  move: "float sn = sin(turn), cs = cos(turn); vec3 p = transformed; p.xz = mat2(cs, sn, -sn, cs) * p.xz; transformed = at.xyz + p * at.w; vTint = tint;",
  color: "diffuseColor.rgb *= vTint;", light: "totalEmissiveRadiance += diffuseColor.rgb * vec3(.07, .03, .13);",
});
/** The same shape on many spots, in one draw call. Only those close to the camera are drawn. */
export function scatter(y: Yard, base: THREE.BufferGeometry, spots: readonly Spot[], flat: boolean): THREE.Mesh {
  const g = new THREE.InstancedBufferGeometry(), c = new THREE.Color(); g.index = base.index; for (const key in base.attributes) g.setAttribute(key, base.attributes[key]);
  g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((p) => [p.x, p.y, p.z, p.s])), 4)); g.setAttribute("turn", new THREE.InstancedBufferAttribute(new Float32Array(spots.map((p) => p.turn)), 1)); g.setAttribute("tint", new THREE.InstancedBufferAttribute(new Float32Array(spots.flatMap((p) => c.set(p.tint).toArray())), 3));
  const m = new THREE.Mesh(g, (mats[flat ? 1 : 0] ??= standing(flat))); m.receiveShadow = true; return m;
}

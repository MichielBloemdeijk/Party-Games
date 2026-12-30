import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { heightAt, spot, type Path } from "../../track.ts";
import { near } from "./green.ts";
import type { RGB, Steps, V3 } from "./kit.ts";
import type { Yard } from "./parts.ts";
import { scatter, type Rock, type Spot } from "./redrock.ts";

// The large things of Red Canyon that you remember: a road that belongs to the land, a gorge with a boulder stuck in it, and below the ridge an old
// mine that opens into a cave with a lake and giant crystals. None of it is for Low graphics: whoever calls this checks `software`.

/** Where things are in the mine, in metres along the shortcut: the cave with its lake lies between two tunnels. */
export const CAVE = { from: 99, to: 183, lake: -0.9, bridge: 121 };
/** The groups of crystals: along the road, to the right of it, how high, and which colour. */
const GROUPS: [number, number, number, number][] = [[110, -13.5, 0.6, 0], [128, 13.5, 0.6, 1], [143, -13, 0.4, 2], [158, 13, 0.6, 0], [173, -11, 0.4, 1]];
const LAMPS = { from: 90, step: 9, many: 12, off: 5.05, up: 3.3 }, f = (n: number) => n.toFixed(3);

// ---------------------------------------------------------------- light below the ground

/** No light of the sun comes here. What there is comes from lanterns along the road, from the crystals, from the lake, and from one hole in the roof. `p` is along, right, up. */
const GLOOM = `
const vec4 GROUP[${GROUPS.length}] = vec4[${GROUPS.length}](${GROUPS.map((g) => `vec4(${f(g[0])}, ${f(g[1])}, ${f(g[2] + 2.2)}, ${f(g[3])})`).join(", ")});
const vec3 HUE[3] = vec3[3](vec3(.62, .2, 1.), vec3(1., .22, .5), vec3(.22, .5, 1.));
vec3 lampAt(float k) { k = clamp(k, 0., ${f(LAMPS.many - 1)}); return vec3(${f(LAMPS.from)} + k * ${f(LAMPS.step)}, mod(k, 2.) < .5 ? -${f(LAMPS.off)} : ${f(LAMPS.off)}, ${f(LAMPS.up)}); }
vec3 gloom(vec3 p, vec3 n) {
  vec3 sum = vec3(.05, .042, .13) * (.8 + .3 * n.z); float k = floor((p.x - ${f(LAMPS.from)}) / ${f(LAMPS.step)} + .5);
  for (int i = -1; i < 2; i++) { vec3 d = lampAt(k + float(i)) - p; float r = dot(d, d); sum += vec3(1., .5, .17) * 1.75 / (1. + r * .2) * (.3 + .7 * max(0., dot(n, d) / sqrt(r + .01))); }
  for (int i = 0; i < ${GROUPS.length}; i++) { vec3 d = GROUP[i].xyz - p; float r = dot(d, d); sum += HUE[int(GROUP[i].w)] * 1.5 / (1. + r * .03) * (.35 + .65 * max(0., dot(n, d) / sqrt(r + .01))); }
  vec2 hole = p.xy - vec2(114., 13.5); sum += vec3(1.1, .8, .55) * exp(-dot(hole, hole) * .03) * (.35 + .65 * max(0., n.z));
  float out_ = max(${f(92)} - p.x, p.x - 190.); return sum + vec3(.8, .45, .3) * smoothstep(-6., 5., out_);
}`;

let deep: THREE.ShaderMaterial | null = null;
/** Rock, wood, crystal, iron and water of the mine, in one material: `kind` says which. */
const deepMaterial = () => (deep ??= new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), time: clock, noise: noiseUniform, way: { value: new THREE.Vector2(1, 0) } },
  vertexShader: "attribute vec3 loc, turned; attribute vec4 kind; varying vec3 vLoc, vN, vWorld; varying vec4 vKind;\n#include <fog_pars_vertex>\nvoid main() { vLoc = loc; vN = turned; vKind = kind; vec4 w = modelMatrix * vec4(position, 1.); vWorld = w.xyz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
  fragmentShader: `varying vec3 vLoc, vN, vWorld; varying vec4 vKind; uniform float time; uniform sampler2D noise; uniform vec2 way;
#include <fog_pars_fragment>
vec4 nz(vec2 p) { return texture2D(noise, p); }${GLOOM}
void main() {
  vec3 p = vLoc, n = normalize(vN), w = normalize(vWorld - cameraPosition), eye = vec3(dot(w.xz, way), dot(w.xz, vec2(-way.y, way.x)), w.y), c; float kind = floor(vKind.x + .5), far = distance(vWorld, cameraPosition);
  if (dot(n, eye) > 0.) n = -n;
  if (kind < .5) {
    // Rock in layers, wet near the lake, with thin veins that glitter.
    vec4 a = nz(vec2(p.x, p.y + p.z) * .023), b = nz(vec2(p.x + p.y * .4, p.z * 1.5 + p.y * .3) * .085), d = nz(vec2(p.x - p.z, p.y + p.z) * .31); n = normalize(n + (vec3(b.r, b.g, d.r) - .5) * 1.1 + (vec3(d.g, d.r, d.b) - .5) * .5);
    float y = p.z + (a.r - .5) * 5. + (b.g - .5) * 1.2, layer = smoothstep(.3, .7, nz(vec2(y * .11, .3)).r), thin_ = nz(vec2(y * .5, .7)).g; vec3 rock = mix(vec3(.17, .085, .1), vec3(.43, .235, .165), layer) * (.6 + .75 * thin_) * (.72 + .5 * d.b);
    c = rock * gloom(p, n) * 1.25 * vKind.y;
    float low = exp(-max(0., p.z + 2.5) * .42), ripple = 1. - abs(nz(vec2(p.x + p.z, p.y - p.z) * .07 + time * .012).r + nz(vec2(p.x - p.z, p.y) * .09 - time * .01).g - 1.) * 4.; c += rock * vec3(.1, .62, .62) * low * (.55 + .5 * smoothstep(-.2, 1., ripple));
  } else if (kind < 1.5) {
    // Old wood, with its grain along the beam.
    vec4 g = nz(vec2(vKind.z * .06, vKind.w * .9 + vKind.y)), h = nz(vec2(vKind.z * .3, vKind.w * 3.)); c = mix(vec3(.2, .095, .045), vec3(.42, .235, .12), g.r) * (.75 + .45 * h.g) * gloom(p, n) * 1.35;
  } else if (kind < 2.5) {
    // Crystal: deep at its foot, light at its point, with an edge that shines and clouds inside.
    vec3 hue = HUE[int(vKind.y + .5)]; float edge = pow(1. - abs(dot(n, eye)), 2.), up = vKind.z, cloud = nz(vec2(p.x + p.y + eye.x * 2., p.z * .6 + eye.z * 2.) * .13).r, face = .5 + .5 * dot(n, normalize(vec3(-.5, .3, .8))), side = abs(vKind.w);
    vec3 rich = pow(hue, vec3(1.7)); c = rich * (.1 + .75 * up * up + .65 * face * face) * (.35 + 1.2 * cloud) + hue * exp(-side * side * 5.) * up * .5 + mix(hue, vec3(1., .86, .95), .35) * (edge * .3 + smoothstep(.9, 1., side) * .5) * (.3 + .7 * face);
  } else if (kind < 3.5) {
    // The lake. Every group of crystals and every lantern stands on its head in it.
    vec2 m = nz(p.xy * .055 + time * vec2(.006, .004)).rg + nz(p.xy * .13 - time * vec2(.007, .009)).gr - 1.; n = normalize(vec3(m * .075, 1.)); vec3 r = reflect(eye, n); r.z = abs(r.z) + .02; float fres = .22 + .78 * pow(1. - max(0., -dot(eye, n)), 3.);
    float bed = nz(p.xy * .05).r; c = mix(vec3(.004, .035, .06), vec3(.012, .16, .17), bed) * (.6 + 1.1 * gloom(vec3(p.xy, 0.), vec3(0., 0., 1.)).b); vec3 mirror = vec3(.05, .022, .05);
    float l = 1. / max(.05, dot(r.xy, r.xy));
    for (int i = 0; i < ${GROUPS.length}; i++) { vec2 d = GROUP[i].xy - p.xy; float t = max(0., dot(d, r.xy) * l), miss = length(p.xy + r.xy * t - GROUP[i].xy), high = r.z * t; mirror += HUE[int(GROUP[i].w)] * .85 * smoothstep(3.6, .6, miss + high * .28) * step(.1, t); }
    for (int i = 0; i < ${LAMPS.many}; i++) { vec3 q = lampAt(float(i)); vec2 d = q.xy - p.xy; float t = max(0., dot(d, r.xy) * l), miss = length(p.xy + r.xy * t - q.xy), high = r.z * t - 5.6; mirror += vec3(1.5, .7, .2) * smoothstep(.55, .1, miss) * smoothstep(1.7, .2, abs(high)); }
    vec2 hole = p.xy - vec2(114., 13.5); c = mix(c, mirror, fres) + vec3(.5, .6, .45) * exp(-dot(hole, hole) * .05) * (.5 + .6 * nz(p.xy * .2 + time * .03).b); c += vec3(.012, .055, .06) * smoothstep(.58, .82, nz(p.xy * .1 + m * .2).b);
  } else if (kind < 4.5) c = vec3(1.9, 1.05, .38) * (.9 + .1 * sin(time * 7. + p.x * 3.)); // a flame behind glass
  else { c = mix(vec3(.17, .1, .09), vec3(.3, .15, .09), nz(p.xz * .4).r) * gloom(p, n) * 1.4; c += vec3(.5, .4, .35) * pow(1. - abs(dot(n, eye)), 4.) * .3; } // iron with rust
  gl_FragColor = vec4(c, 1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
#include <fog_fragment>
}` }));

/** Shapes in the mine, measured along the road, to the right of it and up from it. */
class Dig {
  private at: number[] = []; private loc: number[] = []; private up: number[] = []; private kind: number[] = []; private index: number[] = [];
  private to: (p: V3) => V3;
  constructor(to: (p: V3) => V3) { this.to = to; }
  point(p: V3, n: V3, kind: readonly [number, number, number, number]): number { this.at.push(...this.to(p)); this.loc.push(...p); this.up.push(...n); this.kind.push(...kind); return this.at.length / 3 - 1; }
  tri(a: number, b: number, c: number): void { this.index.push(a, b, c); }
  face(q: readonly V3[], kind: (i: number) => readonly [number, number, number, number]): void {
    const [a, b, c] = q, x = b.map((v, i) => v - a[i]), y = c.map((v, i) => v - a[i]), n = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]], l = Math.hypot(...n) || 1, i = q.map((p, k) => this.point(p, [n[0] / l, n[1] / l, n[2] / l], kind(k)));
    for (let k = 2; k < i.length; k++) this.tri(i[0], i[k - 1], i[k]);
  }
  /** A beam from one place to another, of wood or iron. */
  beam(a: V3, b: V3, thick: number, kind = 1, high = thick): void {
    const d = b.map((v, i) => v - a[i]), l = Math.hypot(...d) || 1, w = d.map((v) => v / l), flat = Math.hypot(w[0], w[1]), r = flat > 0.01 ? [-w[1] / flat, w[0] / flat, 0] : [1, 0, 0], u = [w[1] * r[2] - w[2] * r[1], w[2] * r[0] - w[0] * r[2], w[0] * r[1] - w[1] * r[0]], tone = Math.abs(Math.sin(a[0] * 12.9 + a[1] * 7.1 + a[2] * 3.3));
    const e = (p: V3, i: number, j: number): V3 => [0, 1, 2].map((k) => p[k] + (r[k] * i * thick + u[k] * j * high) / 2) as unknown as V3, ring = [[-1, -1], [1, -1], [1, 1], [-1, 1]];
    for (let i = 0; i < 4; i++) { const [m, n] = ring[i], [o, q] = ring[(i + 1) % 4]; this.face([e(a, m, n), e(b, m, n), e(b, o, q), e(a, o, q)], (k) => [kind, tone, k === 1 || k === 2 ? l : 0, i * 0.7 + (k > 1 ? thick : 0)]); }
  }
  crystal(foot: V3, way: V3, long: number, r: number, hue: number): void {
    const l = Math.hypot(...way), w = way.map((v) => v / l), h = Math.hypot(w[0], w[1]) || 1, a = h > 0.05 ? [-w[1] / h, w[0] / h, 0] : [1, 0, 0], b = [w[1] * a[2] - w[2] * a[1], w[2] * a[0] - w[0] * a[2], w[0] * a[1] - w[1] * a[0]];
    const ring = (t: number, R: number, i: number): V3 => [0, 1, 2].map((k) => foot[k] + w[k] * long * t + (a[k] * Math.cos(i * 1.0472) * (i % 2 ? 1 : 0.8) + b[k] * Math.sin(i * 1.0472)) * R) as unknown as V3, tip = ring(1, 0, 0);
    for (let i = 0; i < 6; i++) { this.face([ring(0, r * 0.8, i), ring(0, r * 0.8, i + 1), ring(0.74, r, i + 1), ring(0.74, r, i)], (k) => [2, hue, k > 1 ? 0.7 : 0, k === 1 || k === 2 ? 1 : -1]); this.face([ring(0.74, r, i), ring(0.74, r, i + 1), tip], (k) => [2, hue, k === 2 ? 1 : 0.7, k === 1 ? 1 : k === 2 ? 0 : -1]); }
  }
  mesh(): THREE.Mesh {
    const g = new THREE.BufferGeometry(), a = (n: string, v: number[], w: number) => g.setAttribute(n, new THREE.Float32BufferAttribute(v, w)); a("position", this.at, 3); a("loc", this.loc, 3); a("turned", this.up, 3); a("kind", this.kind, 4); g.setIndex(this.index); g.computeBoundingSphere();
    const m = new THREE.Mesh(g, deepMaterial()); m.matrixAutoUpdate = false; return m;
  }
}

const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** The mine below the ridge, all in one shape: a tunnel, a cave with a lake that you cross on a bridge of planks, and a tunnel again. `floor` is the land above it, and the cave stays below that. */
export function* mine(y: Yard, p: Path, from: number, to: number, floor: (x: number, z: number) => number): Steps {
  const o = spot(p, (from + to) / 2), co = Math.cos(o.a), si = Math.sin(o.a), base = (s: number) => heightAt(p, s, 0), world = ([s, l, u]: V3): V3 => { const w = spot(p, s); return [w.x - si * l, base(s) + u, w.y + co * l]; }, d = dice(307);
  deepMaterial().uniforms.way.value.set(co, si); const dig = new Dig(world), M = 30, rows: V3[][] = [], roof = (s: number, l: number) => { const [x, , z] = world([s, l, 0]); return Math.min(floor(x, z), floor(x + 2, z), floor(x - 2, z), floor(x, z + 2), floor(x, z - 2)) - (s > 124 ? 1.9 : 1) - base(s); };
  // How far out the cave may go: as far as there is land above it.
  const wide = (s: number, side: number) => { const open = ease(CAVE.from - 1, CAVE.from + 6, s) * (1 - ease(CAVE.to - 7, CAVE.to + 1, s)), want = 5.9 + open * (12.5 + 2.5 * Math.sin(s * 0.13 + side) + 1.5 * Math.sin(s * 0.31 + side * 2)); let w = 5.9; while (w < want && roof(s, side * (w + 1)) > (s > 124 ? 2.3 : 3.4)) w += 0.8; return Math.min(w, want); };
  const lump = (a: number, b: number) => Math.sin(a * 0.9 + b * 1.7) * Math.sin(a * 0.37 - b * 2.3) + 0.5 * Math.sin(a * 1.9 + b * 0.8);
  for (let s = from - 0.2, end = to + 0.2; ; s = Math.min(end, s + (s > CAVE.from - 3 && s < CAVE.from + 7 ? 1.5 : 3))) {
    yield; const W = [wide(s, -1), wide(s, 1)], open = ease(CAVE.from - 1, CAVE.from + 6, s) * (1 - ease(CAVE.to - 7, CAVE.to + 1, s)), high = 6 + open * 6.5, bed = open > 0.02 ? CAVE.lake - base(s) - 0.7 : -0.7;
    rows.push(Array.from({ length: M }, (_, j): V3 => {
      const a = (j / M) * Math.PI * 2, c = Math.cos(a), n = Math.sin(a), grow = 1 + (0.05 + 0.05 * open) * lump(s, j), l = Math.sign(c) * Math.abs(c) ** 0.72 * W[c < 0 ? 0 : 1] * (n > 0 ? grow : 1);
      // Nothing hangs lower over the road than the beams do.
      let u = n > 0 ? n ** 0.72 * high * grow : bed * Math.min(1, -n * 3); if (n > 0) { const top = roof(s, l); if (open > 0.02) u = Math.min(u, top + 0.25 * lump(s * 1.3, j)); if (Math.abs(l) < 6.5) u = Math.max(u, 5.5 * Math.min(1, n * 3)); } return [s, l, u];
    })); if (s >= end) break;
  }
  const first: number[] = []; rows.forEach((row, i) => row.forEach((q, j) => { const a = rows[Math.max(0, i - 1)][j], b = rows[Math.min(rows.length - 1, i + 1)][j], c = row[(j + M - 1) % M], e = row[(j + 1) % M], x = b.map((v, k) => v - a[k]), z = e.map((v, k) => v - c[k]), n: V3 = [x[1] * z[2] - x[2] * z[1], x[2] * z[0] - x[0] * z[2], x[0] * z[1] - x[1] * z[0]], l = Math.hypot(...n) || 1, k = dig.point(q, [n[0] / l, n[1] / l, n[2] / l], [0, 0.85 + 0.3 * Math.max(0, lump(q[0], j)), 0, 0]); if (!i && !j) first.push(k); }));
  for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j < M; j++) { const a = first[0] + i * M + j, b = first[0] + i * M + ((j + 1) % M); dig.tri(a, b, a + M); dig.tri(b, b + M, a + M); }
  // Stone that grew down from the roof, never above the road.
  yield; for (let i = 0; i < 46; i++) { const row = rows[Math.floor(d() * rows.length)], q = row[1 + Math.floor(d() * (M / 2 - 2))], long = 0.8 + d() * 2.6, r = 0.25 + d() * 0.45; if (Math.abs(q[1]) < 7 || q[0] < CAVE.from + 4 || q[0] > CAVE.to - 5 || Math.abs(q[0] - CAVE.bridge) < 3) continue; for (let k = 0; k < 6; k++) { const at = (n: number): [V3, V3] => { const g = n * 1.0472; return [[q[0] + Math.cos(g) * r, q[1] + Math.sin(g) * r, q[2] + 0.3], [Math.cos(g), Math.sin(g), -0.2]]; }, [a, na] = at(k), [b, nb] = at(k + 1), t: V3 = [q[0], q[1], q[2] - long]; dig.tri(dig.point(a, na, [0, 0.8, 0, 0]), dig.point(b, nb, [0, 0.8, 0, 0]), dig.point(t, [Math.cos(k * 1.0472 + 0.5), Math.sin(k * 1.0472 + 0.5), 0], [0, 1.4, 0, 0])); } }
  // The lake.
  yield; for (let s = CAVE.from - 1; s < CAVE.to; s += 6) for (const [a, b] of [[-23, -4.4], [4.4, 23]]) { const e = Math.min(CAVE.to + 1, s + 6), at = (x: number, l: number): V3 => [x, l, CAVE.lake - base(x)]; dig.face([at(s, a), at(e, a), at(e, b), at(s, b)], () => [3, 0, 0, 0]); }
  // Giant crystals: one tall one leads, the others lean away from it.
  yield; for (const [s, l, , hue] of GROUPS) { const e = Math.sign(l), u = CAVE.lake - base(s) - 0.4; dig.crystal([s, l, u], [0.1, -e * 0.16, 1], 7.2 + d() * 1.4, 1.15, hue); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + d() * 0.5, far = 1.1 + d() * 2, long = 1.6 + d() ** 1.4 * 4.4; dig.crystal([s + Math.cos(a) * far, l + Math.sin(a) * far, u], [Math.cos(a) * (0.35 + d() * 0.5), Math.sin(a) * (0.35 + d() * 0.4), 1], long, 0.28 + long * 0.1, hue); } }
  for (const [s, l, u, hue] of GROUPS) { const [x, h, z] = world([s, l, u + 2.6]); y.lamp(x, h, z, ["#8a3cff", "#ff3c8a", "#3c86ff"][hue], { size: 8, power: 0.01, reach: 2, bright: 0.3 }); }
  // Small ones in the walls of the tunnels.
  for (const s of [95, 187]) for (const e of [-1, 1]) for (let i = 0; i < 4; i++) dig.crystal([s + d() * 2.4, e * 6.1, 0.6 + d() * 2.4], [d() - 0.5, -e, d() * 0.9], 0.6 + d() * 0.9, 0.12 + d() * 0.1, e > 0 ? 0 : 1);
  // Frames of beams in the tunnels, and at both ends of the cave.
  yield; for (const s of [from + 2, from + 6.5, CAVE.from, CAVE.to, to - 6.5, to - 2]) { const r = 5.3; for (const e of [-1, 1]) { dig.beam([s, e * r, -0.6], [s, e * (r - 0.2), 5], 0.55); dig.beam([s, e * r, 3.6], [s, e * (r - 1.5), 4.9], 0.34); } dig.beam([s, -r - 0.5, 5.05], [s, r + 0.5, 5.05], 0.6); }
  // The bridge: posts in the water, a rail on both sides, and lanterns.
  for (let s = CAVE.from + 0.5; s < CAVE.to - 0.5; s += 4.5) for (const e of [-1, 1]) { const n = Math.min(CAVE.to, s + 4.5); dig.beam([s, e * 4.95, CAVE.lake - base(s) - 0.4], [s, e * 4.95, 1.15], 0.26); dig.beam([s, e * 4.95, 1.08], [n, e * 4.95, 1.08], 0.16, 1, 0.24); dig.beam([s, e * 4.95, 0.55], [n, e * 4.95, 0.55], 0.1, 1, 0.18); dig.beam([s, e * 4.75, -0.3], [n, e * 4.75, -0.3], 0.3, 1, 0.55); dig.beam([s, e * 4.8, -0.5], [n, e * 4.8, CAVE.lake - base(n)], 0.16); }
  for (let i = 0; i < LAMPS.many; i++) { const s = LAMPS.from + i * LAMPS.step, e = i % 2 ? 1 : -1, l = e * LAMPS.off, u = LAMPS.up; if (s > CAVE.from + 1 && s < CAVE.to - 1) { dig.beam([s, l + e * 0.12, 0], [s, l + e * 0.12, u + 0.75], 0.2); dig.beam([s, l + e * 0.2, u + 0.65], [s, l - e * 0.55, u + 0.65], 0.14); } dig.beam([s, l - e * 0.42, u - 0.22], [s, l - e * 0.42, u + 0.24], 0.3, 4); for (const h of [-0.27, 0.29]) dig.beam([s, l - e * 0.42, u + h - 0.05], [s, l - e * 0.42, u + h + 0.05], 0.42, 5); const [x, h, z] = world([s, l - e * 0.42, u]); y.lamp(x, h, z, "#ffb45a", { size: 1.5, power: 0.5, reach: 9, bright: 0.5 }); }
  // A bridge for the mine train, high over the road.
  yield; const B = CAVE.bridge, up = 5.45, L = [-wide(B, -1) - 1, wide(B, 1) + 1]; for (const e of [-1, 1]) { dig.beam([B + e * 0.9, L[0], up - 0.3], [B + e * 0.9, L[1], up - 0.3], 0.3, 1, 0.4); dig.beam([B + e * 0.55, L[0], up + 0.1], [B + e * 0.55, L[1], up + 0.1], 0.1, 5); } for (let l = L[0]; l < L[1]; l += 0.9) dig.beam([B - 1.25, l, up - 0.02], [B + 1.25, l, up - 0.02], 0.3, 1, 0.12);
  for (const l of [-5.9, 5.9, -10.8, 10.8, -15.5, 15.5]) { if (l < L[0] || l > L[1]) continue; const low = CAVE.lake - base(B) - 0.4; for (const e of [-1, 1]) { dig.beam([B + e * 1.9, l, low], [B + e * 0.9, l, up - 0.4], 0.34); dig.beam([B - e * 1.7, l, low + 1.6], [B + e * 1.1, l, up - 1.2], 0.18); } dig.beam([B - 1.8, l, 1.4], [B + 1.8, l, 1.4], 0.22); }
  const all = dig.mesh(); y.extra.push(all);
  // Three carts full of crystal. They come out of one wall and go into the other.
  yield; const carts = new Dig(([s, l, u]) => [co * (s - B) - si * l, u - up, si * (s - B) + co * l]), put = (l: number, hue: number) => { const box = (z: number, w: number, r: number): V3[] => [[B - w, l - r, z], [B + w, l - r, z], [B + w, l + r, z], [B - w, l + r, z]], a = box(up + 0.42, 0.5, 0.75), b = box(up + 1.15, 0.72, 1); for (let i = 0; i < 4; i++) carts.face([a[i], a[(i + 1) % 4], b[(i + 1) % 4], b[i]], () => [5, 0, 0, 0]); carts.face(a, () => [5, 0, 0, 0]); for (const e of [-1, 1]) for (const g of [-0.45, 0.45]) carts.beam([B + e * 0.48, l + g, up + 0.15], [B + e * 0.62, l + g, up + 0.15], 0.42, 5); for (let i = 0; i < 5; i++) carts.crystal([B + (d() - 0.5) * 0.7, l + (d() - 0.5) * 1.1, up + 0.75], [d() - 0.5, d() - 0.5, 1], 0.6 + d() * 0.5, 0.2, hue); };
  put(-2.7, 1); put(0, 0); put(2.7, 1); for (const l of [-1.35, 1.35]) carts.beam([B, l - 0.4, up + 0.45], [B, l + 0.4, up + 0.45], 0.1, 5);
  const train = carts.mesh(), [bx, by, bz] = world([B, 0, up]); train.matrixAutoUpdate = true; train.visible = false; y.extra.push(train);
  y.moving.push((time) => { const at = L[0] - 6 + ((time * 5.5) % (L[1] - L[0] + 12)); train.position.set(bx - si * at, by, bz + co * at); });
  // Light that falls through a hole in the roof onto the water.
  const cone: number[] = [], out: number[] = [], t: number[] = [], index: number[] = []; for (let i = 0; i <= 12; i++) { const a = (i / 12) * 6.283; for (const [u, r, s, l] of [[8.5, 1.3, 112, 15.5], [CAVE.lake - base(114), 2.9, 114, 13.5]]) { cone.push(...world([s + Math.cos(a) * r, l + Math.sin(a) * r, u])); out.push(co * Math.cos(a) - si * Math.sin(a), 0, si * Math.cos(a) + co * Math.sin(a)); t.push(u > 5 ? 1 : 0); } if (i) { const k = i * 2; index.push(k - 2, k, k - 1, k, k + 1, k - 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(cone, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(out, 3)); g.setAttribute("t", new THREE.Float32BufferAttribute(t, 1)); g.setIndex(index); g.computeBoundingSphere();
  const ray = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: "attribute float t; varying float vT; varying vec3 vN, vP; void main() { vT = t; vN = normal; vP = position; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }", fragmentShader: "varying float vT; varying vec3 vN, vP; void main() { float k = abs(dot(normalize(vN.xz), normalize(cameraPosition.xz - vP.xz))); gl_FragColor = vec4(vec3(1., .74, .46) * k * k * k * (.07 + .2 * vT), 1.);\n#include <colorspace_fragment>\n}" })); ray.matrixAutoUpdate = false; ray.renderOrder = 3; y.extra.push(ray);
  // From far away nothing of it is to be seen.
  const middle = new THREE.Vector3(o.x, base((from + to) / 2), o.y); y.looking.push((cam) => { const [a, b] = [(cam.position.x - o.x) * co + (cam.position.z - o.y) * si, (cam.position.z - o.y) * co - (cam.position.x - o.x) * si], inside = Math.abs(a) < (to - from) / 2 + 25 && Math.abs(b) < 14 && cam.position.y < base((from + to) / 2 + a) + 6.5; all.visible = cam.position.distanceTo(middle) < 190; train.visible = ray.visible = inside; });
}

// ---------------------------------------------------------------- the road

/** What you drive on changes with the land: bleached tarmac at the start, red earth up the ridge and through the gorge, planks over the river, tarmac past the mine, bare rock down to the banked corner, and rails in the mine. It is painted over the tarmac by the shader of the road itself, and only this place has a road of this style, so no other road changes. */
export function trail(y: Yard): THREE.Object3D {
  const mark = new THREE.Object3D(); let done = false; mark.matrixAutoUpdate = false;
  y.moving.push(() => { if (done || !mark.parent) return; done = true; mark.parent.traverse((o) => { const m = (o as THREE.Mesh).material as THREE.Material | undefined; if (m && !Array.isArray(m) && (m.userData.patches as string[] | undefined)?.some((k) => k.startsWith("road1"))) patch(m, { key: "canyontrail", head: `vec3 below_ = vec3(0.);${GLOOM}`, rough: TRAIL, light: "totalEmissiveRadiance += below_;" }); }); });
  return mark;
}
const TRAIL = `
  float s = vRoad.x, l = vRoad.y, half_ = vRoad.z, kind = vRoad.w, a = abs(l); vec2 q = vec2(s, l); float e = fwidth(s) + fwidth(l) + .002, close_ = 1. - smoothstep(.03, .35, e); vec3 c = diffuseColor.rgb;
  vec4 n = nz(q * .017), m = nz(q * .11), g = nz(q * .63);
  // Two wheels, and an older pair that wandered.
  float off = l - vMore.x, t1 = (abs(off) - .85) / .4, t2 = (abs(l - (nz(vec2(s * .0037, .3)).r - .5) * 13.) - .8) / .24, rut = exp(-t1 * t1), old = exp(-t2 * t2);
  if (half_ > 4.6) {
    bool drive = kind < .5; float warp = (n.g - .5) * 34. + (m.r - .5) * 7.;
    float earth = smoothstep(-1.6, 1.6, s + warp - 338.) * step(s, 862.), stone_ = smoothstep(-1.6, 1.6, s + warp + 880.) * smoothstep(1.6, -1.6, s + warp + 432.), wood = step(862., s) * step(s, 948.);
    // The lines at the edges stay, and so does the sand that the wind blew in.
    float edge_ = smoothstep(.13 + e, .1 - e, abs(a - half_ + .34)), blown = smoothstep(1.7, 2.6, c.r / max(c.b, .004)), dark = clamp((rut * .5 + exp(-off * off / 9.) * .25) * (.35 + .65 * vMore.y), 0., .6), rim_ = smoothstep(.0, 1.6, half_ - a);
    if (drive) {
      vec3 bare = c;
      if (wood < .5) {
        // Tarmac that lay in the sun for years, under a film of red dust.
        float paint = smoothstep(.3, .5, dot(c, vec3(.33))), dust = smoothstep(.42, .72, nz(vec2(s * .011 + l * .02, l * .06)).r * .6 + m.g * .4) * (1. - .7 * exp(-off * off / 7.)); bare = mix(c * vec3(1.42, 1.03, .78), vec3(.33, .15, .085) * (.8 + .4 * g.g), (.12 + .42 * dust) * (1. - blown)); bare = mix(bare, c, paint);
      }
      if (earth > .01) {
        vec3 clay = mix(vec3(.25, .08, .04), vec3(.38, .15, .075), smoothstep(.25, .75, n.r * .6 + m.g * .4)) * (.84 + .32 * mix(.5, g.g, close_)); clay *= 1. - .1 * smoothstep(.62, .8, m.b) * close_;
        clay *= 1. - (.46 * rut * (.6 + .4 * vMore.y) + .26 * old * smoothstep(.35, .55, n.b + .1)) * (.85 + .3 * m.r); clay *= 1. + .13 * exp(-pow(abs(t1) - 1.6, 2.) * 3.); clay *= 1. - .1 * rut * close_ * smoothstep(-.2, .6, sin(s * 11. + abs(fract(off * 2.) - .5) * 5.)); clay *= .76 + .24 * rim_;
        bare = mix(bare, mix(clay, c * vec3(1.02, .88, .8), blown), earth);
      }
      if (stone_ > .01) {
        // Bare rock, worn smooth, so that its layers show as long soft waves.
        float h = l * .42 + s * .016 + (n.r - .5) * 3.4 + (nz(q * vec2(.006, .02)).g - .5) * 3. + (m.g - .5) * .3, i = floor(h), k = fract(h), tone = mix(rnd(vec2(i, 3.)), rnd(vec2(i + 1., 3.)), smoothstep(.62, .98, k)), fine = nz(vec2(h * .55, .4)).b; vec3 slab_ = mix(vec3(.27, .1, .062), vec3(.6, .37, .245), tone * .75 + fine * .25) * (.88 + .24 * mix(.5, g.r, close_));
        slab_ *= 1. - .16 * smoothstep(.16 + fwidth(h), .0, abs(k - .8)) * (1. - smoothstep(.1, .5, fwidth(h))); slab_ *= 1. - dark * .7; slab_ *= .8 + .2 * rim_; bare = mix(bare, mix(slab_, c, blown), stone_);
      }
      if (wood > .5) {
        float b = s / .46, i = floor(b), k = fract(b), show = 1. - smoothstep(.12, .6, e); vec3 plank = mix(vec3(.17, .115, .085), vec3(.34, .25, .185), mix(.5, rnd(vec2(i, 5.)), show)) * (.84 + .32 * nz(vec2(s * 1.6, l * .22)).g); plank *= 1. - .5 * smoothstep(.11 + e, .03, min(k, 1. - k)) * show; plank *= 1. - dark * .75; bare = plank;
      }
      c = mix(bare, lineC * .95, edge_ * max(max(earth, stone_), wood) * (.72 + .28 * m.g)); roadG *= mix(1., .35, max(earth, stone_ * .6));
    } else if (kind > 1.5 && wood > .5) { float b = s / .46, k = fract(b); c = vec3(.27, .165, .105) * (.75 + .45 * rnd(vec2(floor(b), 8.))) * (.8 + .4 * m.g) * (1. - .45 * smoothstep(.11 + e, .03, min(k, 1. - k)) * close_); }
    diffuseColor.rgb = c;
  } else {
    // The way to the mine: earth with two ruts, then rails on sleepers, then planks over the lake.
    float in_ = smoothstep(87.5, 90., s) * smoothstep(194.5, 192., s), bridge = step(${f(CAVE.from)}, s) * step(s, ${f(CAVE.to)}), rails = smoothstep(78., 84., s) * smoothstep(206., 200., s), r2 = (a - .95) / .4;
    vec3 way_ = mix(vec3(.25, .09, .05), vec3(.4, .18, .1), n.r * .5 + m.g * .5) * (.82 + .36 * g.g) * (1. - .28 * exp(-r2 * r2) * (1. - rails));
    if (bridge > .5) { float b = s / .42, i = floor(b), k = fract(b); way_ = mix(vec3(.17, .09, .05), vec3(.4, .24, .14), rnd(vec2(i, 2.))) * (.75 + .5 * nz(vec2(s * 1.7, l * .2)).g); way_ *= 1. - .7 * smoothstep(.12 + e, .04, min(k, 1. - k)) * close_; }
    else { float b = abs(fract(s / .8) - .5) * .8; way_ = mix(way_, vec3(.2, .11, .065) * (.7 + .6 * g.r), rails * smoothstep(.15 + e, .12, b) * smoothstep(1.3, 1.26, a)); }
    float rail = smoothstep(.06 + e * .5, .03, abs(a - .75)), shade_ = smoothstep(.2, .06, abs(a - .75)); way_ *= 1. - .45 * shade_ * rails; way_ = mix(way_, mix(vec3(.13, .08, .065), vec3(.5, .4, .34), smoothstep(.035, .01, abs(a - .75))), rail * rails * .8);
    below_ = way_ * gloom(vec3(s, l, 0.), vec3(0., 0., 1.)) * 1.5 * in_; diffuseColor.rgb = way_ * (1. - in_); roadG *= 1. - in_;
  }`;

// ---------------------------------------------------------------- the gorge

export const GORGE = { from: 696, to: 786, stone: 744 };
/** Two walls of rock that lean over the road, with a boulder stuck between them. The road is straight here, so nothing hides a corner. */
export function gorge(y: Yard, red: Rock): void {
  const { from, to } = GORGE, N = 30, key = "near11", p = y.main, at = (s: number, l: number, u: number): V3 => { const w = spot(p, s), a = w.a; return [w.x - Math.sin(a) * l, heightAt(p, s, 0) + u, w.y + Math.cos(a) * l]; }, d = dice(61);
  for (const side of [-1, 1]) {
    const high = (i: number) => { const s = from + ((to - from) * i) / N; const h = (24 + 5 * Math.sin(s * 0.13 + side * 1.4)) * ease(from - 2, from + 15, s) * (1 - ease(to - 17, to + 2, s)); return h * 0.25 + Math.round(h / 6.5) * 6.5 * 0.75 + 0.5 + d() * 1.4; }, tops = Array.from({ length: N + 1 }, (_, i) => high(i)), S = (i: number) => from + ((to - from) * i) / N;
    const line = (t: number) => tops.map((top, i): V3 => { const s = S(i), u = -2 + t * (top + 2), wave = 1.5 * Math.sin(s * 0.17 + side * 2 + u * 0.05) + 1.1 * Math.sin(u * 0.42 + s * 0.07 + side) + 0.5 * Math.sin(u * 1.1 + s * 0.3), lean = 6.4 * ease(6, 19, u); let off = 4.6 + wave - lean + 5 * (1 - ease(2, 16, top)); if (u < 8) off = Math.max(off, 2.1); return at(s, side * (y.wall(s, side) + off), u); });
    const face = Array.from({ length: 13 }, (_, r) => line(r / 12)), back = (out: number, k: number, low: number) => tops.map((top, i) => at(S(i), side * (y.wall(S(i), side) + out + 1.5 * Math.sin(i * 1.3)), top * k - low)), inside = (): V3 => at((from + to) / 2, side * (y.wall(740, side) + 400), 10);
    red.sheet(key, face, face.map((_, r) => 1.75 - 0.045 * r), false, inside); red.sheet(key, [face[12], back(5, 1.06, 0), back(13, 1, 0)], [1.1, 0.95, 1], false, () => at((from + to) / 2, side * 30, -300)); red.sheet(key, [back(13, 1, 0), back(17, 0.55, 0), back(24, 0.12, 3)], [1.05, 0.95, 0.8], false, () => at((from + to) / 2, side * -300, 0));
    for (let s = from; s <= to; s += 7) { const [x, , z] = at(s, side * (y.wall(s, side) + 13), 0); y.taken.push({ x, z, r: 13 }); }
  }
  // Its four ends are rocks like all others.
  for (const [n, s, side, r, high] of [[0, from + 5, -1, 11, 24], [1, from + 6, 1, 10, 19], [2, to - 5, -1, 10, 17], [3, to - 6, 1, 11, 23]]) { const [x, h, z] = at(s, side * (y.wall(s, side) + 4 + r * 1.35), 0); red.butte(key, 840 + n, x, h - 1.5, z, r, high, { sides: 26, cliffs: 3, foot: 1.2 }); }
  const rings = Array.from({ length: 9 }, (_, j) => { const b = (j / 8) * Math.PI, R = Math.sin(b); return Array.from({ length: 18 }, (_, i): V3 => { const a = (i / 18) * 6.2832, k = 1 + 0.09 * Math.sin(a * 3 + b * 2) + 0.06 * Math.sin(a * 5 - b * 4); return at(GORGE.stone + Math.cos(a) * R * 8.5 * k, Math.sin(a) * R * 14.5 * k, 18.6 - Math.cos(b) * 6.6 * k); }); });
  red.sheet(key, rings, rings.map((_, j) => 1.9 - 0.11 * j), true, () => at(GORGE.stone, 0, 18.6));
}

// ---------------------------------------------------------------- dry bushes

/** The low bushes of the desert, in one draw call and only those close by. */
export function bushes(y: Yard, list: readonly Spot[]): void {
  const at: number[] = [], col: number[] = [], index: number[] = [], d = dice(9), ball = new THREE.IcosahedronGeometry(1, 0), v = ball.getAttribute("position");
  for (let n = 0; n < 3; n++) { const c: RGB = [d() - 0.5, 0.2, d() - 0.5], r = 0.4 + d() * 0.3; for (let i = 0; i < v.count; i++) { const h = v.getY(i); at.push(c[0] + v.getX(i) * r, c[1] + h * r * 0.8, c[2] + v.getZ(i) * r); const k = 0.5 + 0.25 * (h + 1); col.push(k, k, k); index.push(index.length); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index); g.computeVertexNormals(); y.extra.push(near(y, scatter(y, g, list, true), 170));
}

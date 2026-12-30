import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { clock, wind } from "../../../../core/client/shade.ts";
import type { Kit, Paint, V3 } from "./kit.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import { string, tube } from "./shapes.ts";

// What makes Red Canyon live: a ghost town, a camp, a broken wagon, a water tower, flags, birds, tumbleweeds and dust. See canyon.ts.
// None of it is for Low graphics: whoever calls this checks `software`.

/** Where one story may stand: beside the road at `s`, or a bit further on if something is there already. */
function room(y: Yard, ok: (x: number, z: number) => boolean, s: number, side: number, off: number, r: number): { x: number; y: number; z: number; turn: number } | null {
  // Near the wished place first, then further and further on or back.
  for (let n = 0; n < 60; n++) {
    const ds = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 7, more = n % 3 * 2, q = y.at(s + ds, side * (y.wall(s + ds, side) + off + more));
    if (y.ground(q.x, q.z) < q.y - 1.3 || y.free(q.x, q.z) < r || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + r) || ![[0, 0], [r, 0], [-r, 0], [0, r], [0, -r]].every(([a, b]) => ok(q.x + a, q.z + b))) continue;
    y.taken.push({ x: q.x, z: q.z, r }); return { ...q, y: y.ground(q.x, q.z) };
  }
  return null;
}
const wheel = (k: Kit, x: number, r: number, z: number) => { const line: V3[] = [[x, r, z - 0.2], [x, r, z - 0.19], [x, r, z + 0.19], [x, r, z + 0.2]]; tube(k, line, (t) => (t === 0 || t === 1 ? 0 : r), 10, () => ({ color: "#2a1c24" })); tube(k, line, (t) => (t === 0 || t === 1 ? 0.01 : r * 0.34), 8, () => ({ color: "#e0b070" })); };
const glass = { color: "#ffd07a", glow: 1.7 };

export function stories(y: Yard, ok: (x: number, z: number) => boolean): void {
  const { kit: k } = y, c = paper().cells;
  // A ghost town that is not quite empty: false fronts, porches and lit windows.
  const town = room(y, ok, 190, -1, 13, 10);
  if (town) [["#b8693c", c.juice, -9.5, 4], ["#3f8a86", c.crumble, 0, 4.8], ["#a8404a", c.soup, 9.5, 3.6]].forEach(([color, cell, at, high], i) => {
    const t = town.turn, x = town.x + Math.cos(t) * (at as number), z = town.z + Math.sin(t) * (at as number), h = high as number, wood: Paint = { color: color as string, foot: 0.7 }, dark: Paint = { color: "#5a342c" }, pale: Paint = { color: "#f0d8b0" };
    k.put(x, y.ground(x, z) - 0.2, z, t); k.soft = 0.14;
    k.box(0, -1, -1, 7.6, h + 1, 5, wood); k.box(0, h, 1.4, 8, 1.9, 0.35, wood); k.box(0, h + 1.9, 1.4, 4.4, 0.8, 0.35, wood); k.box(0, -0.6, 2.8, 8, 0.9, 2.6, { color: "#8a5a3c" }); k.box(0, 2.9, 3, 8.2, 0.22, 2.6, dark);
    k.soft = 0;
    for (const e of [-3.8, 0, 3.8]) k.box(e, 0.3, 4.1, 0.2, 2.6, 0.2, pale);
    for (const e of [-2.3, 2.3]) { k.box(e, 1, 1.53, 1.7, 1.55, 0.1, pale); k.quad([e - 0.7, 1.15, 1.6], [e + 0.7, 1.15, 1.6], [e + 0.7, 2.4, 1.6], [e - 0.7, 2.4, 1.6], glass); k.box(e, 1.15, 1.62, 0.08, 1.25, 0.04, dark); }
    k.box(0, 0.3, 1.55, 1.4, 2.3, 0.1, dark); k.board(0, h + 0.2, 1.62, 5.6, 1.4, cell as typeof c.juice, 0.9);
    if (i !== 1) for (const [bx, bz] of [[-3.1, 3.4], [-2.4, 3.8], [3, 3.5]]) k.round(bx, 0.3, bz, [[0.36, 0], [0.45, 0.5], [0.36, 1]], 8, { color: "#9a6438", foot: 0.7 });
    const [lx, ly, lz] = k.world(i === 1 ? 2.8 : -2.8, 2.7, 3.6); y.lamp(lx, ly, lz, "#ffb45a", { size: 1.1, power: 1.5, reach: 11, bright: 0.5 });
  });
  // The water tower of the town.
  const tower = room(y, ok, 1590, -1, 11, 5);
  if (tower) {
    k.put(tower.x, tower.y - 0.3, tower.z, tower.turn); const wood: Paint = { color: "#8a5236" }, iron: Paint = { color: "#4a2c30" };
    for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.beam([a * 2.9, -1, b * 2.9], [a * 2.1, 7.2, b * 2.1], 0.34, wood); k.beam([a * 2.8, 0.4, b * 2.8], [-b * 2.4, 4.2, a * 2.4], 0.14, iron); }
    k.box(0, 7, 0, 5.6, 0.4, 5.6, iron, { under: true });
    k.round(0, 7.4, 0, [[2.6, 0], [2.75, 1.7], [2.6, 3.6]], 14, (_, i) => ({ color: i % 2 ? "#b8603a" : "#a4502f", foot: 0.75 })); for (const h of [8.1, 10.2]) k.round(0, h, 0, [[2.76, 0], [2.76, 0.22]], 14, iron);
    k.round(0, 11, 0, [[3.1, 0], [1.4, 1.2], [0, 1.9]], 14, { color: "#e8503a" }); k.board(0, 8.6, 2.85, 3.6, 1.2, c.diner, 0.7); k.board(0, 8.6, -2.85, 3.6, 1.2, c.diner, 0.7);
    k.ball(0, 13.2, 0, 0.24, { color: "#ff3040", glow: 4 }, 1, 0);
  }
  // A camp with two tents, a fire and a pickup.
  const camp = room(y, ok, 668, -1, 10, 7);
  if (camp) {
    k.put(camp.x, camp.y - 0.1, camp.z, camp.turn);
    for (const [x, color] of [[-4.6, "#3fb0a0"], [4.4, "#ffb23d"]] as const) { const a: V3 = [x - 2, -0.2, -2.6], b: V3 = [x + 2, -0.2, -2.6], d: V3 = [x, 2.6, -2.6], e: V3 = [x - 2, -0.2, 1], f: V3 = [x + 2, -0.2, 1], g: V3 = [x, 2.6, 1]; k.quad(a, e, g, d, { color, foot: 0.7 }); k.quad(f, b, d, g, { color, foot: 0.7 }); k.tri(e, f, g, { color: "#5a2a3a" }); k.tri(b, a, d, { color }); k.tri([x - 0.7, -0.1, 1.04], [x + 0.7, -0.1, 1.04], [x, 1.9, 1.04], { color: "#ffd98a", glow: 1.2 }); }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; k.ball(Math.cos(a) * 0.9, 0.05, 1.8 + Math.sin(a) * 0.9, 0.28, { color: "#8a6a68" }, 0.7, 0); }
    k.beam([-0.6, 0.1, 1.4], [0.6, 0.35, 2.2], 0.22, { color: "#5a342c" }); k.beam([0.6, 0.1, 1.4], [-0.6, 0.35, 2.2], 0.22, { color: "#5a342c" });
    k.round(0, 0.15, 1.8, [[0.45, 0], [0.3, 0.5], [0, 1.25]], 6, { color: "#ff8a24", glow: 3 }); k.round(0.1, 0.15, 1.75, [[0.24, 0], [0, 0.8]], 5, { color: "#ffe27a", glow: 4 });
    const [fx, fy, fz] = k.world(0, 1.1, 1.8); y.lamp(fx, fy, fz, "#ff8a30", { size: 2.4, power: 2.6, reach: 12, bright: 0.75 });
    for (const [a, b] of [[-1.8, 2.6], [1.9, 2.2], [0.4, 3.6]]) { const [px, , pz] = k.world(a, 0, b); y.people.add(px, y.ground(px, pz), pz, 1); }
    k.soft = 0.16; k.box(10, 0.7, 0, 4.8, 0.9, 2.3, { color: "#c4443a" }); k.box(11.4, 1.6, 0, 1.9, 1.3, 2.2, { color: "#e9e2d4" }); k.soft = 0; k.quad([12.37, 1.9, 0.9], [12.37, 1.9, -0.9], [12.37, 2.6, -0.9], [12.37, 2.6, 0.9], glass); for (const e of [-1.15, 1.15]) { wheel(k, 8.5, 0.62, e); wheel(k, 11.6, 0.62, e); } for (const [a, col] of [[8.4, "#3f7ab0"], [9.6, "#d8a040"]] as const) k.box(a, 1.6, 0, 0.9, 0.7, 1.4, { color: col });
  }
  // A wagon that did not make it, and the skull of who pulled it.
  const wagon = room(y, ok, 1288, -1, 8, 5);
  if (wagon) {
    k.put(wagon.x, wagon.y - 0.15, wagon.z, wagon.turn + 0.3); const wood: Paint = { color: "#8a5a34" }, canvas: Paint = { color: "#f6e4c4", foot: 0.8 };
    k.box(0, 0.9, 0, 4.4, 0.7, 2.2, wood); wheel(k, -1.5, 0.85, -1.3); wheel(k, -1.5, 0.85, 1.3); wheel(k, 1.6, 0.85, -1.3);
    for (let i = 0; i < 4; i++) { const x = -1.8 + i * 1.2, arc: V3[] = [[x, 1.6, -1.1], [x, 2.8, -0.85], [x, 3.25, 0], [x, 2.8, 0.85], [x, 1.6, 1.1]]; for (let j = 0; j < 4; j++) { k.beam(arc[j], arc[j + 1], 0.09, wood); if (i < 2) { const n = (p: V3): V3 => [p[0] + 1.2, p[1], p[2]]; k.quad(arc[j], n(arc[j]), n(arc[j + 1]), arc[j + 1], canvas); k.quad(n(arc[j]), arc[j], arc[j + 1], n(arc[j + 1]), canvas); } } }
    k.beam([2.2, 1.1, 0], [4.6, 0.1, 0.5], 0.16, wood); k.beam([1.9, 0.12, 1.6], [3.3, 0.12, 2.6], 0.14, wood); k.beam([3.3, 0.12, 1.6], [1.9, 0.12, 2.6], 0.14, wood);
    const bone: Paint = { color: "#fff0d8" }; k.ball(4.4, 0.35, -1.6, 0.42, bone, 0.9, 1); k.box(4.85, 0.1, -1.6, 0.6, 0.3, 0.34, bone, { tipX: 0.5 }); for (const e of [-1, 1]) { k.beam([4.3, 0.55, -1.6 + e * 0.3], [4.2, 0.75, -1.6 + e * 0.95], 0.13, bone); k.beam([4.2, 0.75, -1.6 + e * 0.95], [4.45, 1.15, -1.6 + e * 1.1], 0.08, bone); k.ball(4.75, 0.45, -1.6 + e * 0.17, 0.1, { color: "#2a1c24" }, 1, 0); }
  }
}

// ---------------------------------------------------------------- flags and strings of bulbs

export function flags(y: Yard, ok: (x: number, z: number) => boolean, road: (x: number, z: number) => boolean): void {
  const { kit: k } = y, at: number[] = [], tint: number[] = [], colors = ["#e8432f", "#ffd23d", "#3fb0a0", "#fff2dc", "#e0447c"], col = new THREE.Color();
  for (const [from, to] of [[-105, 112], [528, 600], [1046, 1114], [1956, 2024]]) for (const side of [-1, 1]) {
    let was: V3 | null = null;
    for (let s = from, n = 0; s <= to; s += 13, n++) {
      const q = y.at(s, side * (y.wall(s, side) + 1.5));
      if (road(q.x, q.z) || y.blocks(q.x, q.z, q.y, y.main) || !ok(q.x, q.z) || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r)) { was = null; continue; }
      const foot = Math.min(q.y, y.ground(q.x, q.z, q.y)) - 0.3, top = q.y + 5.4;
      k.put(q.x, foot, q.z, q.turn); k.pole(0, 0, 0, 0.09, top - foot, { color: "#7a4a36" }, 6, 0.06); k.ball(0, top - foot + 0.1, 0, 0.14, { color: "#ffd23d" }, 1, 0);
      for (const h of [0, 0.85]) { at.push(q.x, top - h, q.z, q.turn); tint.push(...col.set(colors[(n * 2 + (h ? 1 : 0) + side + 6) % colors.length]).toArray()); }
      const here: V3 = [q.x, q.y + 3.9, q.z]; if (was && n % 2) string(k, was, here, 0.7, ["#ffd98a", "#ffb45a", "#ff8fb4"], 1.3, 0.12); was = here;
    }
  }
  const g = new THREE.InstancedBufferGeometry(), v: number[] = [], index: number[] = [];
  for (let i = 0; i <= 5; i++) { const u = i / 5; v.push(u * 1.9, -u * 0.28, 0, u * 1.9, -0.72 + u * 0.3, 0); if (i) { const a = (i - 1) * 2; index.push(a, a + 1, a + 2, a + 2, a + 1, a + 3); } }
  g.setAttribute("position", new THREE.Float32BufferAttribute(v, 3)); g.setIndex(index); g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute("tint", new THREE.InstancedBufferAttribute(new Float32Array(tint), 3)); g.instanceCount = at.length / 4;
  shader(y, g, "attribute vec4 at; attribute vec3 tint; uniform float time; uniform vec3 wind; varying vec3 c; void main() { float u = position.x / 1.9; vec3 d = vec3(wind.x, 0., wind.y); d = normalize(d + vec3(.001, 0., 0.)); vec3 n = vec3(-d.z, 0., d.x); float w = sin(time * 6. - u * 7. + at.x); vec3 p = at.xyz + d * position.x + n * w * .26 * u + vec3(0., position.y - u * u * .25 + w * .06 * u, 0.); c = tint * (.82 + .3 * cos(time * 6. - u * 7. + at.x)); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}", "gl_FragColor = vec4(c, 1.);");
}
/** A mesh of instances with its own small shader, with fog. */
function shader(y: Yard, g: THREE.BufferGeometry, vertex: string, color: string, see = false): void {
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, transparent: see, depthWrite: !see, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: `#include <fog_pars_vertex>\n${vertex}`, fragmentShader: `varying vec3 c; varying vec3 q;\n#include <fog_pars_fragment>\nvoid main() { ${color}\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}`.replace("varying vec3 q;", see ? "varying vec3 q;" : "") });
  m.uniforms.time = clock; m.uniforms.wind = wind;
  const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.userData.free = () => { g.dispose(); m.dispose(); }; y.extra.push(mesh);
}

// ---------------------------------------------------------------- birds and dust

/** Birds that circle high above these places. */
export function birds(y: Yard, flocks: readonly (readonly [number, number, number])[]): void {
  const rnd = dice(41), g = new THREE.InstancedBufferGeometry(), at: number[] = [], fly: number[] = [];
  for (const [x, h, z] of flocks) for (let i = 0; i < 5; i++) { at.push(x + rnd() * 8, h + rnd() * 9, z + rnd() * 8, 11 + rnd() * 17); fly.push(rnd() * 6.283, 0.22 + rnd() * 0.12); }
  // A body and two wings: the third number says how much a point goes up and down.
  g.setAttribute("position", new THREE.Float32BufferAttribute([0.9, 0, 0, -0.7, 0, 0, 0, 0, 0.25, 0, 0, -0.25, -0.45, 1, 2.3, -0.45, 1, -2.3], 3)); g.setIndex([0, 2, 1, 0, 1, 3, 0, 4, 2, 0, 3, 5]);
  g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute("fly", new THREE.InstancedBufferAttribute(new Float32Array(fly), 2)); g.instanceCount = at.length / 4;
  shader(y, g, "attribute vec4 at; attribute vec2 fly; uniform float time; varying vec3 c; void main() { float a = time * fly.y * 16. / at.w + fly.x, s = sin(a), k = cos(a); vec3 v = position * 1.25; v.y *= sin(time * 4.2 + fly.x * 5.) * .55 * max(0., sin(time * .7 + fly.x * 3.)) + .18; vec3 p = at.xyz + vec3(k * at.w, sin(time * .4 + fly.x) * 2.5, s * at.w) + vec3(-s * v.x - k * v.z, v.y, k * v.x - s * v.z); c = vec3(.07, .025, .06); vec4 mvPosition = viewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}", "gl_FragColor = vec4(c, 1.);");
}
/** Low clouds of dust that blow along just outside the walls. They never come on the road. */
export function wisps(y: Yard, ok: (x: number, z: number) => boolean, road: (x: number, z: number) => boolean): void {
  const rnd = dice(53), g = new THREE.InstancedBufferGeometry(), at: number[] = [], way: number[] = [], p = y.main;
  for (let s = 0; s < p.length; s += 11) {
    const side = rnd() < 0.5 ? -1 : 1, q = y.at(s + rnd() * 8, side * (y.wall(s, side) + 2.4 + rnd() * 3));
    if (road(q.x, q.z) || !ok(q.x, q.z)) continue;
    at.push(q.x, q.y + 0.25 + rnd() * 0.6, q.z, rnd()); way.push(Math.cos(q.turn), Math.sin(q.turn));
  }
  g.setAttribute("position", new THREE.Float32BufferAttribute([-1, -0.5, 0, 1, -0.5, 0, 1, 0.5, 0, -1, 0.5, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  g.setAttribute("at", new THREE.InstancedBufferAttribute(new Float32Array(at), 4)); g.setAttribute("way", new THREE.InstancedBufferAttribute(new Float32Array(way), 2)); g.instanceCount = at.length / 4;
  shader(y, g, "attribute vec4 at; attribute vec2 way; uniform float time; varying vec3 c, q; void main() { float t = fract(time * (.2 + .1 * at.w) + at.w * 7.); vec3 m = at.xyz + vec3(way.x, 0., way.y) * (t - .5) * 12. + vec3(0., t * .7, 0.); vec3 see = cameraPosition - m; float far = length(see.xz); vec3 r = normalize(vec3(see.z, 0., -see.x)); float k = smoothstep(120., 80., far); vec3 v = m + r * position.x * (1.6 + t * 2.2) * k + vec3(0., position.y * (.7 + t) * k, 0.); q = vec3(position.x, position.y * 2., sin(t * 3.1416) * smoothstep(5., 14., far)); c = vec3(.93, .55, .3); vec4 mvPosition = viewMatrix * vec4(v, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    "float d = max(0., 1. - length(q.xy)); float streak = .7 + .3 * sin(q.x * 11. + q.y * 5.); gl_FragColor = vec4(c, d * streak * q.z * .7);", true);
}

// ---------------------------------------------------------------- tumbleweed

export interface Lane { points: [number, number][] }
/** Stretches beside the road with nothing on them, where a tumbleweed can roll. */
export function lanes(y: Yard, ok: (x: number, z: number) => boolean, road: (x: number, z: number) => boolean, many: number): Lane[] {
  const out: Lane[] = [];
  for (let s = 140; s < y.main.length - 100 && out.length < many; s += 23) for (const side of [-1, 1]) {
    const points: [number, number][] = [];
    for (let i = 0; i <= 14; i++) { const at = s + i * 3, q = y.at(at, side * (y.wall(at, side) + 6.5 + Math.sin(i * 0.5) * 1.2)); if (road(q.x, q.z) || !ok(q.x, q.z) || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 2)) break; points.push([q.x, q.z]); }
    if (points.length === 15) { out.push({ points }); s += 200; break; }
  }
  return out;
}
export function tumbleweeds(y: Yard, list: readonly Lane[], floor: (x: number, z: number) => number): void {
  if (!list.length) return;
  const rnd = dice(63), at: number[] = [];
  // A loose ball of bent twigs.
  for (let i = 0; i < 70; i++) {
    const p = [0, 1, 2].map(() => { const v = new THREE.Vector3(rnd() - 0.5, rnd() - 0.5, rnd() - 0.5).normalize().multiplyScalar(0.45 + rnd() * 0.3); return v; }), w = new THREE.Vector3().subVectors(p[1], p[0]).cross(p[1]).normalize().multiplyScalar(0.035);
    for (const [a, b] of [[p[0], p[1]], [p[1], p[2]]]) at.push(a.x - w.x, a.y - w.y, a.z - w.z, a.x + w.x, a.y + w.y, a.z + w.z, b.x, b.y, b.z);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(g, new THREE.MeshLambertMaterial({ color: "#c08a48", emissive: "#3a1c14", side: THREE.DoubleSide }), list.length), o = new THREE.Object3D(), axis = new THREE.Vector3();
  mesh.frustumCulled = false; y.extra.push(mesh);
  y.moving.push((time) => {
    list.forEach((l, i) => {
      const n = l.points.length - 1, u = ((time * (0.17 + i * 0.013) + i * 0.37) % 1) * n, j = Math.min(n - 1, Math.floor(u)), f = u - j, [ax, az] = l.points[j], [bx, bz] = l.points[j + 1], x = ax + (bx - ax) * f, z = az + (bz - az) * f, size = Math.min(1, u * 0.5, (n - u) * 0.5) * (1.3 + (i % 3) * 0.3);
      o.position.set(x, floor(x, z) + (0.5 + Math.abs(Math.sin(time * 3.1 + i * 2)) * 0.55) * size, z); axis.set(bz - az, 0, ax - bx).normalize(); o.quaternion.setFromAxisAngle(axis, time * 6 + i); o.scale.setScalar(size); o.updateMatrix(); mesh.setMatrixAt(i, o.matrix);
    });
    mesh.instanceMatrix.needsUpdate = true;
  });
}

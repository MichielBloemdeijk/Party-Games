import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software } from "./device.ts";
import type { Look } from "./light.ts";
import { CLOUDS, SKY_BAND, airLight, clock, noiseUniform, outdoorShade, patch, wind } from "./shade.ts";
import { bevel, surface } from "./surface.ts";

/** Numbers that are always the same, so that a wood looks the same for everybody. */
export function dice(seed = 1): () => number { let s = (seed * 48271 + 11) % 2147483647; return () => ((s = (s * 48271) % 2147483647) / 2147483647); }

const FEET = 24;
/** Who walks through the grass. Call `clear` and then `add` for everybody, every frame. */
export const feet = {
  value: Array.from({ length: FEET }, () => new THREE.Vector4(0, -99, 0, 0)), n: 0,
  clear(): void { for (const v of this.value) v.y = -99; this.n = 0; },
  add(x: number, y: number, z: number, r = 0.7): void { if (this.n < FEET) this.value[this.n++].set(x, y, z, r); },
};
const WIND = `uniform sampler2D noise; uniform float time; varying float vCloud; ${CLOUDS} uniform vec3 wind; uniform vec4 feet[${FEET}];
  vec3 blow(vec3 at) { vec4 a = texture2D(noise, at.xz * .021 - wind.xy * time * .035), b = texture2D(noise, at.xz * .09 - wind.xy * time * .09); float k = (a.r - .35) * 1.5 + (b.g - .5) * .55; return vec3(wind.x, 0., wind.y) * k * wind.z; }
  vec3 push(vec3 at) { vec3 o = vec3(0.); for (int i = 0; i < ${FEET}; i++) { vec2 d = at.xz - feet[i].xz; float l = length(d), k = smoothstep(feet[i].w, feet[i].w * .35, l) * step(abs(at.y - feet[i].y), 1.2); o += vec3(d.x / (l + .05), -.75, d.y / (l + .05)) * k; } return o; }`;
const WINDY = { noise: noiseUniform, time: clock, wind, feet, clouds: outdoorShade };

/** Puts each instance of a small plant in its place, turned, bent by the wind and pushed away by feet. */
const PLANT = `vec4 p = vec4(transformed, 1.); float sn = sin(more.x), cs = cos(more.x); p.xz = mat2(cs, sn, -sn, cs) * p.xz; float up = p.y; p.xyz *= at.w;
  vec3 w = blow(at.xyz) * .55 + push(at.xyz) * .85; float k = up * up * (.6 + .4 * more.y); p.xyz += vec3(w.x * k, min(0., w.y) * k * .8 - dot(w.xz, w.xz) * k * .22, w.z * k) * at.w; transformed = p.xyz + at.xyz; vTall = up; vTone = more.y; vCloud = cloudy(at.xz);`;

export interface PlantSpot { x: number; y?: number; z: number; /** Size. */ s?: number; color?: THREE.ColorRepresentation }
/** Tries `count` places and keeps the ones that `ok` likes: it returns the size there, or 0 for none. */
export function scatter(count: number, x0: number, z0: number, x1: number, z1: number, ok: (x: number, z: number, rnd: () => number) => number, seed = 1): PlantSpot[] {
  const rnd = dice(seed), all: PlantSpot[] = [], side = Math.ceil(Math.sqrt(count)), w = (x1 - x0) / side, d = (z1 - z0) / side;
  // One in every square of a grid, somewhere in it, so that there are no holes and no rows.
  for (let i = 0; i < side * side; i++) { const x = x0 + ((i % side) + rnd()) * w, z = z0 + (Math.floor(i / side) + rnd()) * d, s = ok(x, z, rnd); if (s > 0) all.push({ x, z, s }); }
  return all;
}
function planted(geo: THREE.BufferGeometry, spots: readonly PlantSpot[], tint: boolean, rnd: () => number): THREE.InstancedBufferGeometry {
  const g = new THREE.InstancedBufferGeometry(), at = new Float32Array(spots.length * 4), more = new Float32Array(spots.length * 2), rgb = tint ? new Float32Array(spots.length * 3) : null, c = new THREE.Color();
  g.index = geo.index; for (const k in geo.attributes) g.setAttribute(k, geo.attributes[k]);
  spots.forEach((s, i) => { at.set([s.x, s.y ?? 0, s.z, s.s ?? 1], i * 4); more.set([rnd() * 6.283, rnd()], i * 2); if (rgb) c.set(s.color ?? "#ffffff").toArray(rgb, i * 3); });
  g.setAttribute("at", new THREE.InstancedBufferAttribute(at, 4)); g.setAttribute("more", new THREE.InstancedBufferAttribute(more, 2)); if (rgb) g.setAttribute("tint", new THREE.InstancedBufferAttribute(rgb, 3));
  g.instanceCount = spots.length;
  return g;
}
const freeing = <T extends THREE.Object3D>(o: T, ...all: { dispose(): void }[]): T => { o.userData.free = () => { for (const a of all) a.dispose(); }; return o; };

export interface GrassOptions { /** At the root, and at the tip. */ color?: string; tip?: string; /** Of a blade, in metres. */ high?: number; /** Blades in one tuft. */ blades?: number; /** Three triangles for each blade, for a camera that comes really close. */ fine?: boolean; wide?: number; seed?: number }
/** A field of grass: one tuft for each spot. It bends in the wind and lies down under `feet`. One draw call. */
export function grass(spots: readonly PlantSpot[], o: GrassOptions = {}): THREE.Mesh {
  const rnd = dice(o.seed ?? 5), high = o.high ?? 0.3, blades = software ? 2 : o.blades ?? 6, wide = o.wide ?? 0.05, at: number[] = [], up: number[] = [], index: number[] = [];
  for (let i = 0; i < blades; i++) {
    const a = (i / blades) * 6.283 + rnd(), r = 0.02 + rnd() * 0.11, h = high * (0.6 + rnd() * 0.5), lean = h * (0.25 + rnd() * 0.45), b = a + 1.57 + (rnd() - 0.5), n = at.length / 3, x = Math.cos(a), z = Math.sin(a), sx = Math.cos(b) * wide, sz = Math.sin(b) * wide;
    // Broad at the foot and pointed. One triangle is enough from where people play, and close by it also bends over.
    if (!o.fine) { for (const s of [-1, 1]) at.push(x * r + sx * s, 0, z * r + sz * s); at.push(x * (r + lean), h * 0.96, z * (r + lean)); for (let k = 0; k < 3; k++) up.push(x * 0.28, 0.94, z * 0.28); index.push(n, n + 1, n + 2); continue; }
    for (const [k, w] of [[0, 0.8], [0.5, 1]]) for (const s of [-1, 1]) at.push((x * (r + lean * k * k) + sx * s * w), h * k, z * (r + lean * k * k) + sz * s * w);
    at.push(x * (r + lean), h * 0.96, z * (r + lean));
    for (let k = 0; k < 5; k++) up.push(x * 0.28, 0.94, z * 0.28);
    index.push(n, n + 1, n + 2, n + 1, n + 3, n + 2, n + 2, n + 3, n + 4);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setIndex(index);
  const low = new THREE.Color(o.color ?? "#477f45"), tip = new THREE.Color(o.tip ?? "#93bf5c"), mat = patch(new THREE.MeshLambertMaterial({ color: software ? tip.clone().lerp(low, 0.5) : "#ffffff", side: THREE.DoubleSide }), {
    key: "grass", uniforms: { ...WINDY, low: { value: low }, tip: { value: tip }, high: { value: high } }, attributes: "attribute vec4 at; attribute vec2 more;", head: `${WIND} varying float vTall, vTone; uniform vec3 low, tip; uniform float high;`,
    move: PLANT, color: "float t = clamp(vTall / high, 0., 1.); vec3 c = mix(low, tip, t * t * .55 + t * .45); c *= .82 + .36 * vTone; c = mix(c, c * vec3(1.12, 1.04, .7), smoothstep(.75, 1., vTone) * .6); diffuseColor.rgb *= c * (.55 + .45 * smoothstep(0., .5, t)) * vCloud;",
    normal: "normal = normalize(mix(normal * (gl_FrontFacing ? 1. : -1.), (viewMatrix * vec4(0., 1., 0., 0.)).xyz, .75));",
    end: "outgoingLight += diffuseColor.rgb * diffuseColor.rgb * .22 * clamp(vTall / high, 0., 1.);", last: "gl_FragColor.a = .25;",
  });
  return plant(g, mat, spots, false, rnd);
}
/** Leaves out part of the grass and flowers below `root`, for computers that can't keep up: 1 is everything. */
export function thin(root: THREE.Object3D, share: number): void { root.traverse((o) => { if (o.userData.plants) ((o as THREE.Mesh).geometry as THREE.InstancedBufferGeometry).instanceCount = Math.ceil(o.userData.plants * share); }); }
function plant(g: THREE.BufferGeometry, mat: THREE.Material, list: readonly PlantSpot[], tint: boolean, rnd: () => number): THREE.Mesh {
  // In no order at all, so that `thin` leaves no holes.
  const spots = list.slice(); for (let i = spots.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)), t = spots[i]; spots[i] = spots[k]; spots[k] = t; }
  if (software) {
    // No wind without a graphics card, and no shader of our own.
    const m = new THREE.InstancedMesh(g, mat, spots.length), o = new THREE.Object3D(), c = new THREE.Color();
    spots.forEach((s, i) => { o.position.set(s.x, s.y ?? 0, s.z); o.rotation.y = rnd() * 6.283; o.scale.setScalar(s.s ?? 1); o.updateMatrix(); m.setMatrixAt(i, o.matrix); if (tint) m.setColorAt(i, c.set(s.color ?? "#ffffff")); });
    m.frustumCulled = false; return freeing(m, g, mat, m);
  }
  const all = planted(g, spots, tint, rnd), m = new THREE.Mesh(all, mat);
  m.frustumCulled = false; m.receiveShadow = true; m.userData.plants = spots.length;
  return freeing(m, g, all, mat);
}

/** Flowers, each in the colour of its spot. */
export function flowers(spots: readonly PlantSpot[], high = 0.32): THREE.Mesh {
  const at: number[] = [], up: number[] = [], col: number[] = [], index: number[] = [], green = new THREE.Color("#5a9a3e"), heart = new THREE.Color("#ffc933");
  const tri = (p: number[][], n: number[], c: number[]) => { const i = at.length / 3; for (const k of p) { at.push(...k); up.push(...n); col.push(...c); } for (let k = 2; k < p.length; k++) index.push(i, i + k - 1, i + k); };
  // White here means: the colour of the spot.
  for (const [x, z] of [[0.014, 0], [0, 0.014]]) tri([[-x, 0, -z], [x, 0, z], [x, high, z], [-x, high, -z]], [0, 1, 0], green.toArray());
  tri([[0, high * 0.2, 0], [0.09, high * 0.5, 0.03], [0.14, high * 0.42, 0], [0.08, high * 0.36, -0.03]], [0, 1, 0], green.toArray());
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283, c = Math.cos(a), s = Math.sin(a), p = (r: number, w: number, y: number) => [c * r - s * w, high + y, s * r + c * w]; tri([p(0.015, 0, 0.01), p(0.07, -0.038, 0.03), p(0.115, 0, 0.018), p(0.07, 0.038, 0.03)], [c * 0.25, 0.95, s * 0.25], [1, 1, 1]); }
  for (let i = 0; i < 5; i++) { const a = (i / 5) * 6.283, b = ((i + 1) / 5) * 6.283; tri([[0, high + 0.05, 0], [Math.cos(b) * 0.036, high + 0.025, Math.sin(b) * 0.036], [Math.cos(a) * 0.036, high + 0.025, Math.sin(a) * 0.036]], [0, 1, 0], heart.toArray()); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(index);
  const mat = patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), { key: "flower", uniforms: WINDY, attributes: "attribute vec4 at; attribute vec2 more; attribute vec3 tint;", head: `${WIND} varying float vTall, vTone; varying vec3 vTint;`, move: `${PLANT} vTint = tint;`, color: "if (min(diffuseColor.r, min(diffuseColor.g, diffuseColor.b)) > .95) diffuseColor.rgb = vTint;", normal: "normal = normalize((viewMatrix * vec4(0., 1., 0., 0.)).xyz + normal * .3);", end: "outgoingLight += diffuseColor.rgb * .12;", last: "gl_FragColor.a = .4;" });
  return plant(g, mat, spots, true, dice(8));
}

// ---------------------------------------------------------------- trees

export type TreeKind = "round" | "tall" | "pine" | "bush" | "hedge";
export interface TreeColors { /** In the shade, in the sun, and what shines through. */ dark?: string; light?: string; bark?: string; /** Fruit or blossom between the leaves. */ dots?: string }
interface Leafy { at: number[]; up: number[]; col: number[]; leaf: number[]; index: number[] }

/** Leaves, fruit and stones get their normals and colours from the position alone. Share each point across its faces. */
function ballOf(radius: number, detail: number): THREE.BufferGeometry {
  const shape = new THREE.IcosahedronGeometry(radius, detail);
  const ball = mergeVertices(shape.deleteAttribute("uv").deleteAttribute("normal"), Number.EPSILON);
  shape.dispose();
  return ball;
}

/** Leaves over a ball, like the tiles of a roof: every one hangs down a little and catches its own light. */
function clump(o: Leafy, x: number, y: number, z: number, r: number, n: number, size: number, rnd: () => number, dark: THREE.Color, light: THREE.Color, low: number, high: number, flat = 1): void {
  const c = new THREE.Color(), d = new THREE.Vector3(), t = new THREE.Vector3(), s = new THREE.Vector3(), tip = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), ball = ballOf(r * 0.86, 1), p = ball.getAttribute("position"), first = o.at.length / 3;
  for (let i = 0; i < p.count; i++) { d.fromBufferAttribute(p, i); o.at.push(x + d.x, y + d.y * flat, z + d.z); d.normalize(); o.up.push(d.x, d.y, d.z); c.copy(dark).lerp(light, 0.12 + 0.22 * Math.max(0, d.y)).multiplyScalar(0.86); o.col.push(c.r, c.g, c.b); o.leaf.push((y + d.y * r) / high, 0.2); }
  for (const i of ball.index!.array) o.index.push(first + i);
  ball.dispose();
  for (let i = 0; i < n; i++) {
    const v = 1 - (2 * (i + 0.5)) / n, a = i * 2.39996 + rnd() * 0.5, h = Math.sqrt(1 - v * v); d.set(Math.cos(a) * h, v, Math.sin(a) * h);
    if (d.y < -0.92) continue;
    const k = size * (0.75 + rnd() * 0.5), w = k * 0.36, R = r * (0.9 + rnd() * 0.16), i0 = o.at.length / 3, tone = Math.min(1, Math.max(0, (y + d.y * r - low) / (high - low))) * 0.55 + (0.5 + 0.5 * d.y) * 0.3 + (rnd() - 0.5) * 0.45;
    s.crossVectors(up, d).normalize(); if (s.lengthSq() < 0.5) s.set(1, 0, 0);
    s.applyAxisAngle(d, (rnd() - 0.5) * 1.5); t.crossVectors(s, d).normalize(); tip.copy(t).multiplyScalar(d.y > 0.8 ? 0.7 : 0.95).addScaledVector(d, 0.42 + rnd() * 0.3).normalize();
    c.copy(dark).lerp(light, Math.min(1, Math.max(0, tone))); c.offsetHSL((rnd() - 0.5) * 0.025, 0, 0);
    const px = x + d.x * R, py = y + d.y * R * flat, pz = z + d.z * R, bend = (y + d.y * r) / high;
    for (const [l, q, lift] of [[-0.25, 0, 0], [0.35, -1, 0.02], [0.35, 1, 0.02], [1, 0, -0.05]]) {
      o.at.push(px + tip.x * k * l + s.x * w * q + d.x * lift, py + tip.y * k * l + s.y * w * q + d.y * lift, pz + tip.z * k * l + s.z * w * q + d.z * lift);
      const nx = d.x + s.x * q * 0.35 + tip.x * 0.1, ny = d.y + s.y * q * 0.35 + 0.15, nz = d.z + s.z * q * 0.35 + tip.z * 0.1, len = Math.hypot(nx, ny, nz); o.up.push(nx / len, ny / len, nz / len);
      const e = l === 1 ? 1.12 : l < 0 ? 0.72 : 1; o.col.push(c.r * e, c.g * e, c.b * e); o.leaf.push(bend, l < 0 ? 0.4 : 1);
    }
    o.index.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2);
  }
}
function wood(o: Leafy, points: THREE.Vector3[], r0: number, r1: number, bark: THREE.Color, high: number, foot = 0): void {
  const curve = new THREE.CatmullRomCurve3(points), rings = 7, sides = 8, first = o.at.length / 3, p = new THREE.Vector3(), t = new THREE.Vector3(), x = new THREE.Vector3(), z = new THREE.Vector3();
  for (let i = 0; i <= rings; i++) {
    const u = i / rings, r = r0 + (r1 - r0) * u + foot * Math.exp(-u * 14); curve.getPoint(u, p); curve.getTangent(u, t); x.set(1, 0, 0).cross(t).normalize(); z.crossVectors(t, x);
    for (let k = 0; k < sides; k++) { const a = (k / sides) * 6.283, w = r * (1 + (foot ? 0.16 * Math.sin(a * 4) * Math.exp(-u * 8) : 0)), c = Math.cos(a), s = Math.sin(a), nx = x.x * c + z.x * s, ny = x.y * c + z.y * s, nz = x.z * c + z.z * s; o.at.push(p.x + nx * w, p.y + ny * w, p.z + nz * w); o.up.push(nx, ny, nz); const e = 0.82 + 0.3 * ((k * 5 + i * 3) % 4) / 3 - 0.2 * (1 - u); o.col.push(bark.r * e, bark.g * e, bark.b * e); o.leaf.push(p.y / high, 0); if (i) { const a0 = first + (i - 1) * sides + k, a1 = first + (i - 1) * sides + ((k + 1) % sides), b0 = a0 + sides, b1 = a1 + sides; o.index.push(a0, b0, a1, a1, b0, b1); } }
  }
}
/** One tree of about 1 (bush), 3.4 (round) or 4.5 metres (tall, pine) high, standing on y = 0. */
function shapeOf(kind: TreeKind, seed: number, c: TreeColors, fine: number): THREE.BufferGeometry {
  const rnd = dice(seed * 13 + 5), o: Leafy = { at: [], up: [], col: [], leaf: [], index: [] }, V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z), dark = new THREE.Color(c.dark ?? (kind === "pine" ? "#1f5a48" : "#2c6e45")), light = new THREE.Color(c.light ?? (kind === "pine" ? "#5fae6a" : "#92c257")), bark = new THREE.Color(c.bark ?? "#8a5f42"), n = (k: number) => Math.round(k * fine);
  const balls: [number, number, number, number, number][] = [];
  if (kind === "round") {
    const lean = (rnd() - 0.5) * 0.5, side = (rnd() - 0.5) * 0.4; wood(o, [V(0, -0.2, 0), V(lean * 0.2, 0.8, side * 0.2), V(lean, 2, side)], 0.2, 0.12, bark, 3.4, 0.16);
    balls.push([lean, 2.45, side, 0.95, 150]);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 + rnd() * 0.7, r = 0.62 + rnd() * 0.25, y = 1.85 + rnd() * 0.75, d = 0.72 + rnd() * 0.2, x = lean + Math.cos(a) * d, z = side + Math.sin(a) * d; balls.push([x, y, z, r, 90]); if (i % 2) wood(o, [V(lean * 0.6, 1.2, side * 0.6), V((lean + x) / 2, 1.5, (side + z) / 2), V(x, y - 0.1, z)], 0.09, 0.05, bark, 3.4); }
    balls.push([lean + (rnd() - 0.5) * 0.5, 3.05, side + (rnd() - 0.5) * 0.5, 0.6, 90]);
  } else if (kind === "tall") {
    wood(o, [V(0, -0.2, 0), V(0.05, 0.8, 0), V(0, 3, 0)], 0.15, 0.06, bark, 4.5, 0.1);
    for (let i = 0; i < 7; i++) { const u = i / 6, r = 0.62 * Math.sin(0.55 + u * 2.35) + 0.08; balls.push([(rnd() - 0.5) * 0.2, 1 + u * 3.1, (rnd() - 0.5) * 0.2, r, 70]); }
  } else if (kind === "bush") { for (let i = 0; i < 4; i++) { const a = i * 1.6 + rnd(), d = i ? 0.42 + rnd() * 0.12 : 0; balls.push([Math.cos(a) * d, i ? 0.3 : 0.45, Math.sin(a) * d, i ? 0.36 + rnd() * 0.12 : 0.5, i ? 60 : 85]); } }
  else if (kind === "hedge") { for (let i = 0; i < 5; i++) balls.push([(i - 2) * 0.42, 0.42 + (rnd() - 0.5) * 0.06, (rnd() - 0.5) * 0.08, 0.44, 62]); }
  const high = kind === "tall" || kind === "pine" ? 4.5 : kind === "round" ? 3.6 : 1, low = kind === "round" ? 1.2 : 0;
  if (kind === "pine") {
    wood(o, [V(0, -0.2, 0), V(0.03, 1, 0), V(0, 3.6, 0)], 0.17, 0.05, bark, high, 0.1);
    const col = new THREE.Color(), rows = 7;
    // Branches in rings, each a long folded leaf that hangs down.
    for (let k = 0; k < rows; k++) { const u = k / (rows - 1), y = 0.95 + u * 3.05, r = 1.25 * (1 - u) ** 0.85 + 0.16, m = Math.max(5, n(26 * (1 - u * 0.7))); for (let j = 0; j < 2; j++) for (let i = 0; i < m; i++) { const a = ((i + j * 0.5) / m) * 6.283 + rnd() * 0.2 + k, l = r * (0.85 + rnd() * 0.25) * (j ? 0.72 : 1), w = Math.min(0.24, (l * 2.6) / m + 0.06), ca = Math.cos(a), sa = Math.sin(a), y0 = y + 0.34 + j * 0.16, i0 = o.at.length / 3, tone = u * 0.4 + rnd() * 0.35 + j * 0.2; col.copy(dark).lerp(light, tone);
      for (const [f, q, d] of [[0, 0, 0.12], [0.62, -1, -0.24], [0.62, 1, -0.24], [0.6, 0, -0.08], [1, 0, -0.5 - rnd() * 0.08]]) { o.at.push(ca * l * f - sa * w * q, y0 + d * (0.5 + l * 0.5), sa * l * f + ca * w * q); const nx = ca * 0.55 - sa * q * 0.3, nz = sa * 0.55 + ca * q * 0.3, len = Math.hypot(nx, 0.8, nz); o.up.push(nx / len, 0.8 / len, nz / len); const e = f === 1 ? 1.25 : f ? 1 : 0.55; o.col.push(col.r * e, col.g * e, col.b * e); o.leaf.push(y / high, f); }
      o.index.push(i0, i0 + 1, i0 + 3, i0, i0 + 3, i0 + 2, i0 + 1, i0 + 4, i0 + 3, i0 + 3, i0 + 4, i0 + 2); } }
  }
  for (const [x, y, z, r, k] of balls) clump(o, x, y, z, r, n(k * 2), kind === "bush" || kind === "hedge" ? 0.22 : 0.33, rnd, dark, light, low, high);
  if (c.dots) {
    const dot = new THREE.Color(c.dots), ball = ballOf(kind === "bush" ? 0.05 : 0.09, 1), p = ball.getAttribute("position");
    for (const [x, y, z, r] of balls) for (let i = 0; i < 6; i++) {
      const a = rnd() * 6.283, v = rnd() * 1.3 - 0.4, h = Math.sqrt(1 - v * v), R = r * 1.08, first = o.at.length / 3;
      for (let k = 0; k < p.count; k++) {
        const q = p.getX(k), w = p.getY(k), e = p.getZ(k), len = Math.hypot(q, w, e);
        o.at.push(x + Math.cos(a) * h * R + q, y + v * R + w, z + Math.sin(a) * h * R + e); o.up.push(q / len, w / len, e / len); o.col.push(dot.r, dot.g, dot.b); o.leaf.push(y / high, 0.1);
      }
      for (const k of ball.index!.array) o.index.push(first + k);
    }
    ball.dispose();
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(o.at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(o.up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(o.col, 3)); g.setAttribute("leaf", new THREE.Float32BufferAttribute(o.leaf, 2)); g.setIndex(o.index);
  g.computeBoundingSphere();
  return g;
}
let leafMat: THREE.Material | null = null;
/** One material for everything with leaves: it sways, and light shines through the edges. */
function leaves(): THREE.Material {
  return (leafMat ??= patch(new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
    key: "leaves", uniforms: WINDY, attributes: "attribute vec2 leaf;", head: `${WIND} varying float vLeaf;`,
    move: `vLeaf = leaf.y; vec4 o = vec4(0., 0., 0., 1.);
      #ifdef USE_INSTANCING
      o = instanceMatrix * o;
      #endif
      o = modelMatrix * o; vCloud = cloudy(o.xz); vec3 w = blow(o.xyz + transformed * .6); float k = leaf.x * leaf.x; transformed.xz += w.xz * k * .16; transformed += normal * leaf.y * leaf.x * sin(time * 3.1 + dot(transformed, vec3(9., 7., 5.)) + o.x) * .022 * (.6 + length(w));`,
    color: "diffuseColor.rgb *= vCloud;", normal: "normal = normalize(vNormal);",
    end: `
      #if NUM_DIR_LIGHTS > 0
      vec3 sun = directionalLights[0].direction; float through = pow(saturate(dot(normalize(vViewPosition), -sun) * .5 + .62), 3.) * vLeaf, edge_ = saturate(dot(normal, sun) * .5 + .5);
      outgoingLight += diffuseColor.rgb * vec3(1.1, 1., .35) * directionalLights[0].color * (through * .2 + edge_ * edge_ * .07 * vLeaf);
      #endif`,
    last: "gl_FragColor.a = .45;",
  }));
}
export interface TreeSpot { x: number; y?: number; z: number; size?: number; turn?: number; tint?: THREE.ColorRepresentation }
/** Trees, bushes or pieces of hedge: three different shapes, turned and sized as you like, three draw calls in all. `fine` below 1 has fewer leaves, for far away. */
export function trees(kind: TreeKind, spots: readonly TreeSpot[], colors: TreeColors = {}, fine = 1, seed = 1): THREE.Group {
  const g = new THREE.Group(), o = new THREE.Object3D(), c = new THREE.Color(), kinds = Math.min(3, spots.length), rnd = dice(seed + 3), all: { dispose(): void }[] = [];
  for (let k = 0; k < kinds; k++) {
    const mine = spots.filter((_, i) => i % kinds === k), geo = shapeOf(kind, seed * 3 + k, colors, software ? 0.25 : fine), m = new THREE.InstancedMesh(geo, leaves(), mine.length);
    mine.forEach((s, i) => { o.position.set(s.x, s.y ?? 0, s.z); o.rotation.set(0, s.turn ?? rnd() * 6.283, 0); o.scale.setScalar(s.size ?? 0.85 + rnd() * 0.3); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, s.tint ? c.set(s.tint) : c.setHSL(0.2 + rnd() * 0.12, 0.25, 0.86 + rnd() * 0.08)); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); all.push(geo, m);
  }
  return freeing(g, ...all);
}

// ---------------------------------------------------------------- stones and water

/** Land with hills: a grid of points at the height that you say. Use it with `surface("grass")`. */
export function land(x0: number, z0: number, x1: number, z1: number, high: (x: number, z: number) => number, material: THREE.Material, parts = 90): THREE.Mesh {
  const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, parts, parts).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = g.getAttribute("position") as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) p.setY(i, high(p.getX(i), p.getZ(i)));
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, material); m.receiveShadow = true;
  return freeing(m, g);
}
/** A wooden fence past these places: posts that all lean a little, and two rails. `high` gives the height of the land. One draw call. */
export function fence(line: readonly (readonly [number, number])[], o: { color?: string; high?: (x: number, z: number) => number; tall?: number; step?: number; seed?: number } = {}): THREE.Mesh {
  const rnd = dice(o.seed ?? 3), high = o.high ?? (() => 0), tall = o.tall ?? 0.9, step = o.step ?? 1.6, posts: THREE.Vector3[] = [], parts: THREE.BufferGeometry[] = [], m = new THREE.Matrix4(), q = new THREE.Quaternion(), one = new THREE.Vector3(1, 1, 1), x_ = new THREE.Vector3(1, 0, 0), d = new THREE.Vector3();
  const add = (g: THREE.BufferGeometry, at: THREE.Vector3) => parts.push(g.clone().applyMatrix4(m.compose(at, q, one)));
  for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / step)); for (let k = i ? 1 : 0; k <= n; k++) { const x = ax + ((bx - ax) * k) / n, z = az + ((bz - az) * k) / n; posts.push(new THREE.Vector3(x, high(x, z), z)); } }
  posts.forEach((p, i) => {
    q.setFromEuler(new THREE.Euler((rnd() - 0.5) * 0.12, rnd() * 0.4, (rnd() - 0.5) * 0.12)); add(bevel(0.14, tall + 0.2, 0.14, 0.03), p.clone().setY(p.y + tall / 2 - 0.1));
    const next = posts[i + 1]; if (!next) return;
    for (const k of [0.42, 0.8]) { d.copy(next).sub(p); const long = d.length(), at = p.clone().addScaledVector(d, 0.5); at.y += tall * k + (rnd() - 0.5) * 0.06; q.setFromUnitVectors(x_, d.normalize()); add(bevel(Math.round(long * 10) / 10 + 0.1, 0.12, 0.06, 0.02), at); }
  });
  const g = mergeGeometries(parts)!; for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(g, surface("wood", { color: o.color ?? "#b08a62" })); mesh.castShadow = mesh.receiveShadow = true;
  return freeing(mesh, g);
}
/** Stones that lie in the ground: from pebbles to rocks. Light on top, dark at the foot. One draw call for each of three shapes. */
export function rocks(spots: readonly TreeSpot[], color = "#9a9aa8", seed = 2, moss?: string): THREE.Group {
  const g = new THREE.Group(), o = new THREE.Object3D(), c = new THREE.Color(), rnd = dice(seed), all: { dispose(): void }[] = [], base = new THREE.Color(color), kinds = Math.min(3, spots.length), green = moss ? new THREE.Color(moss) : null;
  for (let k = 0; k < kinds; k++) {
    // A ball that is cut off by a few planes has the big flat sides and soft corners of a toy stone.
    const geo = ballOf(1, 5), p = geo.getAttribute("position") as THREE.BufferAttribute, v = new THREE.Vector3(), n = new THREE.Vector3(), cuts = Array.from({ length: 11 }, () => ({ n: new THREE.Vector3(rnd() * 2 - 1, rnd() * 1.5 - 0.5, rnd() * 2 - 1).normalize(), d: 0.62 + rnd() * 0.22 })), rgb = new Float32Array(p.count * 3), up = new Float32Array(p.count * 3), move = (q: THREE.Vector3) => { for (const w of cuts) { const over = q.dot(w.n) - w.d; if (over > 0) q.addScaledVector(w.n, -over * 0.94); } q.y = q.y * 0.78 + 0.18; return q; }, a = new THREE.Vector3(), b = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) {
      n.fromBufferAttribute(p, i).normalize(); t.set(Math.abs(n.y) < 0.9 ? 0 : 1, Math.abs(n.y) < 0.9 ? 1 : 0, 0).cross(n).normalize(); a.copy(n).addScaledVector(t, 0.05); t.cross(n); b.copy(n).addScaledVector(t, 0.05);
      v.copy(n); move(v); move(a.normalize()).sub(v); move(b.normalize()).sub(v); a.cross(b).normalize(); if (a.dot(n) < 0) a.negate(); a.toArray(up, i * 3);
      p.setXYZ(i, v.x, v.y, v.z); c.copy(base).multiplyScalar(0.62 + 0.42 * Math.min(1, Math.max(0, v.y * 0.9 + 0.25)) + 0.1 * a.y); if (green) c.lerp(green, Math.min(1, Math.max(0, (a.y - 0.55) * 2.4)) * 0.8); c.toArray(rgb, i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(rgb, 3)); geo.setAttribute("normal", new THREE.BufferAttribute(up, 3));
    const mine = spots.filter((_, i) => i % kinds === k), m = new THREE.InstancedMesh(geo, stone(), mine.length);
    mine.forEach((s, i) => { const z = s.size ?? 0.5; o.position.set(s.x, s.y ?? 0, s.z); o.rotation.set(0, s.turn ?? rnd() * 6.283, 0); o.scale.set(z * (0.85 + rnd() * 0.4), z * (0.7 + rnd() * 0.4), z * (0.85 + rnd() * 0.4)); o.updateMatrix(); m.setMatrixAt(i, o.matrix); m.setColorAt(i, s.tint ? c.set(s.tint) : c.setHSL(0.08, 0.1, 0.86 + rnd() * 0.12)); });
    m.castShadow = m.receiveShadow = true; m.frustumCulled = false; g.add(m); all.push(geo, m);
  }
  return freeing(g, ...all);
}
let stoneMat: THREE.Material | null = null;
const stone = () => (stoneMat ??= software ? new THREE.MeshLambertMaterial({ vertexColors: true }) : patch(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }), { key: "stone", uniforms: { noise: noiseUniform }, head: "uniform sampler2D noise; varying vec3 vP;", vertex: "vP = (modelMatrix * instanceMatrix * vec4(transformed, 1.)).xyz;", color: "vec4 n = texture2D(noise, vP.xz * .21 + vP.y * .13), m = texture2D(noise, vP.xy * .8 + vP.z * .5); diffuseColor.rgb *= (.86 + .28 * n.r) * (.93 + .14 * m.b);" }));

export interface WaterOptions { /** Colours of shallow and of deep water. */ shallow?: string; deep?: string; foam?: string; /** Metres where it is as dark as it gets. */ depth?: number; /** Which way it flows, in metres a second. */ flow?: [number, number]; /** How rough, 0..2. */ waves?: number; /** Points in the shape along each side. */ parts?: number; /** Lamps that shine in it, up to 6: each gives a long bright stripe. */ lamps?: { x: number; y: number; z: number; color: string }[] }
/**
 * Water between x0, z0 and x1, z1. `deep(x, z)` says how deep it is there in metres; below 0 is land, and there it disappears.
 * It gets darker where it is deep, has two thin lines of foam along the edge, and is as light as the light around it. One draw call.
 * Give the ground next to it `wet: y` (see `surface`), then its edge is wet too.
 */
export function water(x0: number, z0: number, x1: number, z1: number, y: number, look: Look, deep: (x: number, z: number) => number, o: WaterOptions = {}): THREE.Mesh {
  const n = o.parts ?? 48, g = new THREE.PlaneGeometry(x1 - x0, z1 - z0, n, n).rotateX(-Math.PI / 2).translate((x0 + x1) / 2, 0, (z0 + z1) / 2), p = g.getAttribute("position"), d = new Float32Array(p.count), c = (v: string) => ({ value: new THREE.Color(v) });
  for (let i = 0; i < p.count; i++) d[i] = deep(p.getX(i), p.getZ(i));
  g.setAttribute("deep", new THREE.BufferAttribute(d, 1));
  const mat = new THREE.ShaderMaterial({ transparent: true, depthWrite: true, fog: true, defines: { LAMPS: o.lamps?.length ?? 0, ...(software ? { SOFT: 1 } : {}) }, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { shallow: c(o.shallow ?? "#7fe0d2"), dark: c(o.deep ?? "#1f7fae"), foam: c(o.foam ?? "#ffffff"), sky: c(look.mid), high: c(look.top), sun: c(look.key), way: { value: new THREE.Vector3(...look.from).normalize() }, most: { value: o.depth ?? 1.2 }, flow: { value: new THREE.Vector2(...(o.flow ?? [0.25, 0.12])) }, waves: { value: o.waves ?? 1 }, lampAt: { value: (o.lamps ?? []).map((l) => new THREE.Vector3(l.x, l.y, l.z)) }, lampColor: { value: (o.lamps ?? []).map((l) => new THREE.Color(l.color)) } }]),
    vertexShader: "attribute float deep; varying float vDeep; varying vec3 w;\n#include <fog_pars_vertex>\nvoid main() { vDeep = deep; vec4 a = modelMatrix * vec4(position, 1.); w = a.xyz; vec4 mvPosition = viewMatrix * a; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: `varying float vDeep; varying vec3 w; uniform sampler2D noise; uniform vec3 shallow, dark, foam, sky, high, sun, way, air;
      ${SKY_BAND}
      #if LAMPS > 0
      uniform vec3 lampAt[LAMPS], lampColor[LAMPS];
      #endif
      uniform float time, most, waves; uniform vec2 flow;
      #include <fog_pars_fragment>
      void main() {
        vec2 a = w.xz * .11 - flow * time * .11, b = w.xz * .23 + vec2(4.3, 1.7) - flow.yx * time * .2; float e = .012;
        vec4 na = texture2D(noise, a), nb = texture2D(noise, b); float d = vDeep + (na.r - .5) * .12; if (d < 0.) discard;
        float k = smoothstep(0., most, d); vec3 c = mix(shallow, dark, k) * air; float alpha = mix(.55, .94, smoothstep(0., most * .5, d));
        #ifndef SOFT
        vec2 g = vec2(texture2D(noise, a + vec2(e, 0.)).g - na.g, texture2D(noise, a + vec2(0., e)).g - na.g) * 1.1 + vec2(texture2D(noise, b + vec2(e, 0.)).r - nb.r, texture2D(noise, b + vec2(0., e)).r - nb.r) * 1.5;
        vec3 v = normalize(cameraPosition - w), n = normalize(vec3(-g.x * 2.2 * waves, 1., -g.y * 2.2 * waves)), r = reflect(-v, n);
        float f = .055 + .7 * pow(1. - clamp(dot(v, n), 0., 1.), 4.);
        // Looking across the water, the reflection picks up the haze at the horizon. It changes with the weather.
        vec3 horizon = sky;
        #ifdef USE_FOG
        horizon = mix(sky, fogColor, .82);
        #endif
        c = mix(c, skyBand(abs(r.y), horizon, sky, high), f); c *= .9 + .25 * n.z + .2 * (n.x + n.z);
        // Light nets on the bottom where it is shallow, and glints on top.
        float net = texture2D(noise, w.xz * .16 + (na.rg - .5) * .16 + time * .012).a, net2 = texture2D(noise, w.xz * .19 - (na.gr - .5) * .16 - time * .015).a; c += shallow * air * air * smoothstep(.52, .8, min(net, net2) + .16) * (1. - k) * .8;
        // The glint is sharp across the waves and stretches towards the viewer.
        vec3 delta = r - way;
        float streak = max(0., 1. - .5 * dot(delta.xz, delta.xz) - .08 * delta.y * delta.y);
        c += sun * air * (pow(max(0., dot(r, way)), 90.) * 2.25 + pow(streak, 50.) * .55); alpha = max(alpha, f);
        // Below every lamp a stripe, that is long because only its height counts less.
        #if LAMPS > 0
        for (int i = 0; i < LAMPS; i++) { vec3 to = lampAt[i] - w; float far = length(to); to.y *= .3; vec3 q = vec3(r.x, r.y * .3, r.z); float s = max(0., dot(normalize(q), normalize(to))); s = pow(s, 260.) * 1.6 + pow(s, 40.) * .12; c += lampColor[i] * s * 9. / (4. + far * .5); alpha = max(alpha, min(1., s)); }
        #endif
        #endif
        // Two thin lines of foam that breathe along the edge, with holes that drift.
        float t = sin(time * .9 + na.r * 9.) * .025, aa = min(.05, fwidth(vDeep)), holes = texture2D(noise, w.xz * .42 + vec2(time * .014, -time * .01)).r, small_ = texture2D(noise, w.xz * 1.3 - time * .02).b;
        float one = smoothstep(.02 + aa, .02, abs(d - .045 - t * .5 + (small_ - .5) * .03)) * smoothstep(.36, .46, holes + (small_ - .5) * .3), two = smoothstep(.013 + aa, .013, abs(d - .17 - t * 1.7 + (nb.g - .5) * .1)) * smoothstep(.5, .6, holes * .7 + small_ * .3), line = clamp(one * .95 + two * .6, 0., 1.);
        c = mix(c, foam * air, line); alpha = max(alpha * smoothstep(-.01, .05, d + .03), line);
        gl_FragColor = vec4(c, alpha);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
        #include <fog_fragment>
      }` });
  mat.uniforms.noise = noiseUniform; mat.uniforms.time = clock; mat.uniforms.air = airLight;
  const m = new THREE.Mesh(g, mat); m.position.y = y; m.renderOrder = 1;
  return freeing(m, g, mat);
}

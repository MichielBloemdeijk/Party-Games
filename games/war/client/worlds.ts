import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import type { World as Kind } from "../../../core/client/planet.ts";
import { NOISE3, crater, fbm, ridge } from "./noise.ts";

/** How big a planet is on the map. */
export const R = 2.4;
/** How far the mountains stick out, as a part of the radius. */
export const LIFT = 0.075;

interface Ground { form: 0 | 1 | 2 | 3; sea: number; /** deep, shallow, shore, low, other low, high, peak. */ colors: readonly string[]; air: string; haze: number; clouds: number; cloud: string; caps: number; hot: string }
const GROUND: Record<Kind, Ground> = {
  green: { form: 0, sea: 0.5, colors: ["#0a3f7a", "#2aa5c9", "#f0dca0", "#6fc14f", "#2f8f55", "#8c7a5e", "#ffffff"], air: "#7cc4ff", haze: 1, clouds: 0.62, cloud: "#ffffff", caps: 1, hot: "#000000" },
  ocean: { form: 0, sea: 0.6, colors: ["#062a72", "#1597cf", "#ffeab0", "#4fcf9a", "#1f9d86", "#5c8f7c", "#f4fff8"], air: "#6fd8ff", haze: 1, clouds: 0.78, cloud: "#ffffff", caps: 0.6, hot: "#000000" },
  desert: { form: 1, sea: -1, colors: ["#7b3520", "#a34d28", "#c96f34", "#e39a4c", "#d87f45", "#f4bf74", "#ffe3ab"], air: "#ffb878", haze: 0.8, clouds: 0.22, cloud: "#ffdcae", caps: 0, hot: "#000000" },
  ice: { form: 0, sea: 0.42, colors: ["#0c3f80", "#2f95cf", "#62a9dc", "#7fb4dc", "#4b89c6", "#46689f", "#c4dcf0"], air: "#8ccfff", haze: 0.8, clouds: 0.3, cloud: "#d5e6f7", caps: 1.2, hot: "#000000" },
  lava: { form: 0, sea: 0.46, colors: ["#fff2a0", "#ff6d1c", "#5a1c14", "#372631", "#4b3038", "#6d5054", "#a08a86"], air: "#ff7a3c", haze: 0.8, clouds: 0.16, cloud: "#6b4a4a", caps: 0, hot: "#ff5a18" },
  gas: { form: 3, sea: -1, colors: ["#6b3b2c", "#a9643f", "#d9965a", "#f0c184", "#c97f5a", "#fbe3b4", "#fff6de"], air: "#ffcf9a", haze: 1.1, clouds: 0, cloud: "#ffffff", caps: 0, hot: "#000000" },
  toxic: { form: 0, sea: 0.48, colors: ["#0e4a2c", "#37bd68", "#b4f5a0", "#7b3fb5", "#4b2a86", "#a86fd8", "#ffd1ff"], air: "#c48cff", haze: 1.1, clouds: 0.5, cloud: "#d9ffc9", caps: 0, hot: "#0f5c2c" },
  rock: { form: 2, sea: -1, colors: ["#3c3f4e", "#4f5364", "#666b7e", "#83899c", "#75706f", "#a7adbd", "#dfe4ee"], air: "#93a4cc", haze: 0.28, clouds: 0, cloud: "#ffffff", caps: 0, hot: "#000000" },
};
/** Other colours for some gas planets, because there are many. */
const GAS = [[], ["#1d3b6e", "#2f68a8", "#59a3cf", "#a5dbe6", "#4a7fc0", "#dff7f5", "#ffffff"], ["#5b2a55", "#93427a", "#cf6f94", "#f3a9a7", "#a4588f", "#ffd9c4", "#fff0e6"]];

const RELIEF = `${NOISE3}
uniform int form; uniform float sea; uniform vec3 o;
float height(vec3 d) { vec3 q = d + o;
  if (form == 3) return .5;
  if (form == 2) return clamp(.55 + .34 * fbm(q * 1.7, 5) + crater(q * 1.8, 11) * .9 + crater(q * 4.1, 21) * .75 + crater(q * 9.3, 31) * .6, 0., 1.);
  if (form == 1) { float b = .46 + .62 * fbm(q * 1.35, 5), t = b * 9., m = (floor(t) + smoothstep(.25, .6, fract(t))) / 9., g = ridge(q * 2.9, 4); return clamp(mix(b, m, .72) + .1 * (g - .5) + .02 * fbm(q * 14., 2), 0., 1.); }
  vec3 w = vec3(fbm(q * 1.2, 3), fbm(q * 1.2 + 5.2, 3), fbm(q * 1.2 + 9.7, 3)); float c = .5 + .82 * fbm(q * 1.2 + w * .8, 6), m = ridge(q * 2.6 + w * .9, 5);
  return clamp(c + smoothstep(.0, .16, c - sea) * m * m * m * .62, 0., 1.); }`;
function heightAt(g: Ground, o: THREE.Vector3, x: number, y: number, z: number): number {
  const step = (a: number, b: number, v: number) => { const t = Math.min(1, Math.max(0, (v - a) / (b - a))); return t * t * (3 - 2 * t); }, clamp = (v: number) => Math.min(1, Math.max(0, v));
  x += o.x; y += o.y; z += o.z;
  if (g.form === 3) return 0.5;
  if (g.form === 2) return clamp(0.55 + 0.34 * fbm(x * 1.7, y * 1.7, z * 1.7, 5) + crater(x * 1.8, y * 1.8, z * 1.8, 11) * 0.9 + crater(x * 4.1, y * 4.1, z * 4.1, 21) * 0.75 + crater(x * 9.3, y * 9.3, z * 9.3, 31) * 0.6);
  if (g.form === 1) { const b = 0.46 + 0.62 * fbm(x * 1.35, y * 1.35, z * 1.35, 5), t = b * 9, m = (Math.floor(t) + step(0.25, 0.6, t - Math.floor(t))) / 9, r = ridge(x * 2.9, y * 2.9, z * 2.9, 4); return clamp(b + (m - b) * 0.72 + 0.1 * (r - 0.5) + 0.02 * fbm(x * 14, y * 14, z * 14, 2)); }
  const w = [0, 5.2, 9.7].map((k) => fbm(x * 1.2 + k, y * 1.2 + k, z * 1.2 + k, 3)), c = 0.5 + 0.82 * fbm(x * 1.2 + w[0] * 0.8, y * 1.2 + w[1] * 0.8, z * 1.2 + w[2] * 0.8, 6), m = ridge(x * 2.6 + w[0] * 0.9, y * 2.6 + w[1] * 0.9, z * 2.6 + w[2] * 0.9, 5);
  return clamp(c + step(0, 0.16, c - g.sea) * m * m * m * 0.62);
}

const PAINT = `precision highp float; varying vec2 u; uniform mat3 face; uniform float size, caps; uniform int part; uniform vec3 c[7]; ${RELIEF}
void main() {
  vec3 d = normalize(face * vec3(u * 2. - 1., 1.)), q = d + o; float h = height(d);
  float wet = 1. - smoothstep(sea - .002, sea + .006, h), up = sea > 0. ? (h - sea) / (1. - sea) : h;
  if (part == 0) {
    vec3 col; float mot = fbm(q * 9., 3), wide = fbm(q * 2.2 + 30., 4);
    if (form == 3) {
      // Bands that flow past each other, with storms in between.
      vec3 w = vec3(fbm(q * 2.1, 4), fbm(q * 2.1 + 8., 4), 0.); float y = d.y + w.x * .16, s = y * 9.; vec3 k = vec3(q.x * 1.6, y * 11., q.z * 1.6) + w * 1.4; float b = .5 + .5 * sin(s + 2.4 * sin(s * .53 + o.x)), f = fbm(k, 5), e = fbm(vec3(q.x * 5., y * 26., q.z * 5.) + w * 3., 4);
      float v = clamp(b + f * .55 + e * .3, 0., 1.); col = mix(mix(c[0], c[1], smoothstep(.0, .22, v)), mix(c[2], c[3], smoothstep(.4, .62, v)), smoothstep(.18, .46, v)); col = mix(col, c[5], smoothstep(.66, .92, v)); col = mix(col, c[4], smoothstep(.12, .4, wide) * .6);
      vec3 eye = normalize(vec3(.35, -.34, .87)); float r = length((d - eye) * vec3(1., 1.9, 1.)); float swirl = fbm(vec3(r * 9., atan(d.y - eye.y, d.x - eye.x) * .8 + r * 9., 4.), 4); col = mix(col, mix(c[0] * .9 + vec3(.2, .03, 0.), c[6], .5 + swirl), smoothstep(.34, .2, r)); col = mix(col, c[6], smoothstep(.05, .0, abs(r - .32)) * .5);
    } else if (sea > 0.) {
      float dry = smoothstep(-.12, .2, wide + mot * .3); vec3 low = mix(c[4], c[3], dry), sand = c[2];
      col = mix(sand, low, smoothstep(.012, .05, up + mot * .02)); col = mix(col, c[5], smoothstep(.2, .42, up + mot * .12)); col = mix(col, c[6], smoothstep(.46, .6, up + mot * .1));
      col *= .86 + .5 * mot + .12;
      if (caps > 0.) { float p = smoothstep(.84, .92, abs(d.y) + wide * .22 + up * .1 + (caps - 1.) * .12); col = mix(col, vec3(.96, .98, 1.), p); }
      vec3 water = mix(c[0], c[1], pow(smoothstep(sea - .16, sea, h), 1.7)); if (caps > 0.) water = mix(water, vec3(.85, .94, 1.), smoothstep(.9, .95, abs(d.y) + wide * .2 + (caps - 1.) * .06));
      col = mix(col, water, wet);
    } else {
      float v = clamp(h + mot * .12, 0., 1.); col = mix(mix(c[0], c[1], smoothstep(.18, .34, v)), mix(c[2], c[3], smoothstep(.44, .58, v)), smoothstep(.32, .5, v)); col = mix(col, c[5], smoothstep(.6, .74, v)); col = mix(col, c[6], smoothstep(.8, .95, v)); col = mix(col, c[4], smoothstep(.0, .3, wide) * .55);
      if (form == 1) col *= .9 + .16 * sin(h * 150.); col *= .9 + .5 * mot;
    }
    gl_FragColor = vec4(sqrt(clamp(col, 0., 1.)), h);
  } else {
    vec3 a = normalize(cross(d, abs(d.y) > .9 ? vec3(1., 0., 0.) : vec3(0., 1., 0.))), b = cross(d, a); float e = 1.6 / size, k = max(h, sea);
    vec3 n = normalize(d - (a * (max(height(normalize(d + a * e)), sea) - k) + b * (max(height(normalize(d + b * e)), sea) - k)) / e * .3);
    // Cities: streets of small lights on flat land, most of them near the water.
    float where = form == 3 ? smoothstep(.1, .3, gn(vec3(q.x * 2., d.y * 14., q.z * 2.) + 9.)) * smoothstep(.75, .4, abs(d.y)) : smoothstep(.02, .3, gn(q * 2.7 + 40.) + (sea > 0. ? .16 : -.03)) * (1. - wet) * (sea > 0. ? smoothstep(.3, .04, up) : .8) * smoothstep(.9, .7, abs(d.y));
    vec3 g = d * 64., f = fract(g) - .5; ivec3 i = ivec3(floor(g)); float lamp = smoothstep(.46, .1, length(f)) * step(.42, rnd(i, 3)) * (.35 + .65 * rnd(i, 4)), road = smoothstep(.09, .0, abs(gn(q * 7.5 + 3.))) * .55;
    gl_FragColor = vec4(n * .5 + .5, clamp(where * (lamp * 1.1 + road * smoothstep(.25, .5, where) + .07), 0., 1.));
  }
}`;
const CLOUDS = `precision highp float; varying vec2 u; uniform mat3 face; ${NOISE3}
vec3 swirl(vec3 p, vec3 at, float w, float k) { float t = k * exp(-dot(p - at, p - at) / (w * w)), s = sin(t), c = cos(t); return p * c + cross(at, p) * s + at * dot(at, p) * (1. - c); }
float cover(vec3 p) { p = swirl(p, normalize(vec3(.5, .45, .74)), .4, 2.4); p = swirl(p, normalize(vec3(-.8, -.38, .46)), .46, -2.6); p = swirl(p, normalize(vec3(.3, -.5, -.8)), .4, -2.2); p = swirl(p, normalize(vec3(-.45, .5, -.74)), .42, 2.3);
  vec3 q = p * 1.12, w = vec3(fbm(q * 1.7, 4), fbm(q * 1.7 + 4.1, 4), fbm(q * 1.7 + 8.3, 4)); return .5 + .75 * fbm(q * 2.1 + w * 1.5, 7) + .12 * fbm(q * 13. + w * 4., 3); }
void main() { vec3 d = normalize(face * vec3(u * 2. - 1., 1.)); gl_FragColor = vec4(clamp(cover(d), 0., 1.), clamp(cover(d.zxy + 3.), 0., 1.), 0., 1.); }`;

/** How a square is laid on each side of a cube, the way the graphics card reads it back. */
const FACES = [[0, 0, -1, 0, -1, 0, 1, 0, 0], [0, 0, 1, 0, -1, 0, -1, 0, 0], [1, 0, 0, 0, 0, 1, 0, 1, 0], [1, 0, 0, 0, 0, -1, 0, -1, 0], [1, 0, 0, 0, -1, 0, 0, 0, 1], [-1, 0, 0, 0, -1, 0, 0, 0, -1]]
  .map((m) => { const [ax, ay, az, bx, by, bz, cx, cy, cz] = m; return new THREE.Matrix3().set(ax, bx, cx, ay, by, cy, az, bz, cz); });

const cube = (size: number): THREE.WebGLCubeRenderTarget => new THREE.WebGLCubeRenderTarget(size, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, magFilter: THREE.LinearFilter, depthBuffer: false });
interface Maps { a: THREE.WebGLCubeRenderTarget; b: THREE.WebGLCubeRenderTarget; size: number; of: World | null; ready: boolean }
interface Job { maps: Maps; world: World; at: number; end: number; tiles: number; done: () => void }

/** What all planets share: the time, the light, and the clouds. */
export const sky = { t: { value: 0 }, sun: { value: new THREE.Vector3(0, 1, 0) }, clouds: { value: null as THREE.CubeTexture | null } };
const touch = matchMedia("(pointer: coarse)").matches;
const BASE = software ? 32 : matchMedia("(pointer: coarse)").matches ? 96 : 160, CLOSE = software ? 0 : matchMedia("(pointer: coarse)").matches ? 384 : 768;

/** Paints planets into textures, a little every frame, so that drawing them costs almost nothing. The closest ones get much finer paint. */
export class Studio {
  private jobs: Job[] = [];
  private fine: Maps[] = [];
  private quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
  private scene = new THREE.Scene();
  private camera = new THREE.Camera();
  private paint = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, vertexShader: "varying vec2 u; void main() { u = uv; gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader: PAINT,
    uniforms: { face: { value: FACES[0] }, size: { value: 1 }, caps: { value: 0 }, part: { value: 0 }, c: { value: [] }, form: { value: 0 }, sea: { value: 0 }, o: { value: new THREE.Vector3() } } });
  private readonly renderer: THREE.WebGLRenderer;
  private readonly clouds = cube(software ? 32 : CLOSE > 500 ? 512 : 256);
  constructor(renderer: THREE.WebGLRenderer) {
    this.renderer = renderer;
    this.quad.frustumCulled = false; this.scene.add(this.quad);
    this.paintClouds();
  }
  private paintClouds(): void {
    const renderer = this.renderer, target = this.clouds, mat = new THREE.ShaderMaterial({ depthTest: false, vertexShader: this.paint.vertexShader, fragmentShader: CLOUDS, uniforms: { face: { value: FACES[0] } } });
    this.quad.material = mat;
    const old = renderer.getRenderTarget();
    FACES.forEach((f, i) => { mat.uniforms.face.value = f; renderer.setRenderTarget(target, i); renderer.render(this.scene, this.camera); });
    renderer.setRenderTarget(old); mat.dispose();
    sky.clouds.value = target.texture;
    this.quad.material = this.paint;
  }
  release(worlds: World[]): void {
    this.clouds.dispose();
    for (const m of this.fine) { m.a.dispose(); m.b.dispose(); }
    for (const world of worlds) { world.rough?.a.dispose(); world.rough?.b.dispose(); }
  }
  /** Repaint from the first face, even when the context was lost halfway through a planet. */
  restore(worlds: World[]): void {
    this.paintClouds();
    this.jobs.length = 0;
    for (const m of this.fine) { m.of = null; m.ready = false; }
    for (const world of worlds) { world.resetPaint(); this.add(world); }
  }
  add(world: World): void {
    const maps: Maps = world.rough ??= { a: cube(BASE), b: cube(BASE), size: BASE, of: world, ready: false };
    maps.ready = false;
    this.jobs.push({ maps, world, at: 0, end: 12, tiles: 1, done: () => { maps.ready = true; world.show(maps, null); } });
  }
  drop(world: World): void {
    this.jobs = this.jobs.filter((j) => j.world !== world);
    world.rough?.a.dispose(); world.rough?.b.dispose(); world.rough = null;
    for (const m of this.fine) if (m.of === world) { m.of = null; m.ready = false; }
  }
  /** The planets that are close enough to need more detail, the closest first. */
  want(near: World[]): void {
    if (!CLOSE) return;
    const list = near.slice(0, 2);
    for (const world of list) {
      if (this.fine.some((m) => m.of === world)) continue;
      let maps = this.fine.find((m) => !m.of || !list.includes(m.of));
      if (!maps) { if (this.fine.length >= 3) return; this.fine.push(maps = { a: cube(CLOSE), b: cube(CLOSE), size: CLOSE, of: null, ready: false }); }
      if (maps.of) { const old = maps.of; if (old.sharp > 0.01) { old.leave = true; continue; } this.jobs = this.jobs.filter((j) => j.maps !== maps); old.fine = null; }
      const mine = maps;
      mine.of = world; mine.ready = false; world.leave = false;
      this.jobs.push({ maps: mine, world, at: 0, end: 48, tiles: 4, done: () => { mine.ready = true; world.fine = mine; } });
      return;
    }
  }
  get busy(): boolean { return this.jobs.length > 0; }
  /** Does a bit of the work. `most` is how many squares it may paint now. */
  work(most = software ? 24 : 60000 * 6): void {
    if (!this.jobs.length) return;
    const r = this.renderer, old = r.getRenderTarget(), u = this.paint.uniforms, auto = r.autoClear;
    r.autoClear = false;
    for (let left = most; left > 0 && this.jobs.length;) {
      const j = this.jobs[0], { maps, world, tiles } = j, side = Math.floor(j.at / tiles) % 6, part = Math.floor(j.at / tiles / 6), tile = j.at % tiles, rt = part ? maps.b : maps.a, last = side === 5 && tile === tiles - 1, high = maps.size / tiles;
      u.face.value = FACES[side]; u.size.value = maps.size; u.part.value = part; u.caps.value = world.ground.caps; u.c.value = world.paint; u.form.value = world.ground.form; u.sea.value = world.ground.sea; u.o.value = world.o;
      rt.scissorTest = tiles > 1; rt.scissor.set(0, tile * high, maps.size, high);
      // The smaller copies are only made once, at the end.
      rt.texture.generateMipmaps = last || (side === 0 && tile === 0);
      r.setRenderTarget(rt, side); r.render(this.scene, this.camera);
      left -= software ? 1 : maps.size * high;
      if (++j.at >= j.end) { this.jobs.shift(); j.done(); }
    }
    r.setRenderTarget(old); r.autoClear = auto;
  }
}

const NONE = (() => { const px = new Uint8Array([128, 128, 128, 255]), t = new THREE.CubeTexture(Array.from({ length: 6 }, () => new THREE.DataTexture(px, 1, 1)) as never); t.needsUpdate = true; return t; })();
/** The surface shader only reads position. Share corners so neighbouring triangles can reuse the same height lookup. */
function surface(detail: number): THREE.BufferGeometry {
  const src = new THREE.IcosahedronGeometry(1, detail).getAttribute("position").array;
  const seen = new Map<number, number>(), points: number[] = [], index: number[] = [];
  for (let i = 0; i < src.length; i += 3) {
    // The hash only finds a candidate. Keep every distinct position, in the original triangle order.
    const x = src[i], y = src[i + 1], z = src[i + 2], key = (x * 31 + y) * 31 + z;
    let j = seen.get(key);
    if (j === undefined || !Object.is(points[j], x) || !Object.is(points[j + 1], y) || !Object.is(points[j + 2], z)) {
      j = points.length; seen.set(key, j); points.push(x, y, z);
    }
    index.push(j / 3);
  }
  return new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(points, 3)).setIndex(index);
}

let round: THREE.BufferGeometry | null = null, finest: THREE.BufferGeometry | null = null, middle: THREE.BufferGeometry | null = null, plain: THREE.BufferGeometry | null = null, smooth: THREE.BufferGeometry | null = null;
const TURN = "vec3 turn(vec3 q, float k) { float s = sin(k), e = cos(k); return vec3(q.x * e - q.z * s, q.y, q.x * s + q.z * e); }";
const COVER = `${TURN} uniform mat4 modelMatrix; uniform samplerCube clouds; uniform float t, seed, cloudy; float mass(vec3 q) { vec2 k = textureCube(clouds, q).rg; return mix(k.x, k.y, .5 + .5 * sin(seed * 2.3)); } float edge(float m) { return smoothstep(.86 - cloudy * .52, 1.02 - cloudy * .4, m); }
float cover(vec3 p) { return edge(mass(turn(p, t * .011 + seed * 1.7))); }`;
/** Close by the clouds get small curls and sharper sides. */
const CURLS = `${NOISE3} float curls(vec3 p, float near) { vec3 q = turn(p, t * .011 + seed * 1.7); float m = mass(q), c = fbm(q * 15. + vec3(0., t * .02, 0.), ${matchMedia("(pointer: coarse)").matches ? 2 : 3}); m += c * .3 * near * smoothstep(.1, .5, m); float mid = .94 - cloudy * .46, wide = (.08 + cloudy * .06) * mix(1., .55, near); return smoothstep(mid - wide, mid + wide, m); }`;

export interface Dress { owner: string; grey: boolean; dark: boolean; gold: boolean }
/** One planet. From far it is a ball with paint, and close by it has mountains, clouds that float above it, and lights at night. */
export class World {
  readonly obj = new THREE.Group();
  readonly ground: Ground;
  readonly o: THREE.Vector3;
  readonly paint: THREE.Color[];
  /** The colour of its sky. */
  readonly air: THREE.Color;
  rough: Maps | null = null;
  fine: Maps | null = null;
  /** How much of the fine paint shows. */
  sharp = 0;
  leave = false;
  private mat: THREE.ShaderMaterial;
  private halo: THREE.Mesh;
  private shell: THREE.Mesh | null = null;
  private body: THREE.Mesh;
  private ring: THREE.Mesh | null = null;

  constructor(kind: Kind, seed: number, radius = R) {
    const g = this.ground = GROUND[kind], owner = { value: new THREE.Color("#000") };
    this.air = new THREE.Color(g.air);
    this.o = new THREE.Vector3(seed * 3.71 + 1.3, seed * 1.93 + 7.7, seed * 2.57 + 3.1);
    const list = kind === "gas" && GAS[seed % 3].length ? GAS[seed % 3] : g.colors;
    // No two planets have quite the same colours.
    this.paint = list.map((c) => { const k = new THREE.Color(c); if (g.hot === "#000000") k.offsetHSL(((seed * 0.618) % 1 - 0.5) * 0.07, 0, 0); return k; });
    const air = { value: this.air };
    round ??= surface(software ? 5 : 12); plain ??= new THREE.SphereGeometry(1, 48, 32);
    const shared = { t: sky.t, sun: sky.sun, clouds: sky.clouds, seed: { value: seed }, cloudy: { value: g.clouds }, near: { value: 0 }, dim: { value: 0 }, air, owner };
    this.mat = new THREE.ShaderMaterial({
      uniforms: { ...shared, a0: { value: NONE }, b0: { value: NONE }, a1: { value: NONE }, b1: { value: NONE }, sharp: { value: 0 }, sea: { value: g.sea }, form: { value: g.form }, haze: { value: g.haze }, puff: { value: new THREE.Color(g.cloud) }, hot: { value: new THREE.Color(g.hot) }, gold: { value: 0 }, lift: { value: g.form === 3 ? 0 : LIFT }, core: { value: new THREE.Vector4(0, 0, 0, 0) } },
      vertexShader: `uniform samplerCube a0, a1; uniform float sharp, sea, lift; varying vec3 p, n, v; varying vec4 w;
        void main() { p = normalize(position); float h = texture(a0, p).a; if (sharp > 0.) h = mix(h, textureLod(a1, p, 1.).a, sharp); w = modelMatrix * vec4(p * (1. + (max(h, sea) - max(sea, .45)) * lift), 1.); n = normalize(mat3(modelMatrix) * p); v = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `varying vec3 p, n, v; varying vec4 w; uniform samplerCube a0, b0, a1, b1; uniform float sharp, near, sea, dim, haze, gold; uniform int form; uniform vec3 sun, air, owner, puff, hot; uniform vec4 core; ${COVER}
        void main() {
          vec4 a = textureCube(a0, p), b = textureCube(b0, p); if (sharp > 0.) { a = mix(a, textureCube(a1, p), sharp); b = mix(b, textureCube(b1, p), sharp); }
          vec3 flat_ = normalize(n), V = normalize(v), N = normalize(mat3(modelMatrix) * (b.xyz * 2. - 1.)), col = a.rgb * a.rgb;
          float wet = sea > 0. ? 1. - smoothstep(sea - .004, sea + .01, a.a) : 0., d0 = dot(flat_, sun), day = smoothstep(-.1, .16, d0), lava = wet * step(.05, hot.r + hot.g), city = b.a * step(.001, owner.r + owner.g + owner.b);
          if (gold > 0.) { float l = dot(col, vec3(.35, .5, .15)); col = mix(col, vec3(1., .68, .16) * (.25 + l * 1.5), gold); }
          col = mix(col, vec3(.32, .34, .4), city * .5 * (1. - lava));
          float lit = max(0., dot(N, sun)) * day;
          if (cloudy > 0.) { vec3 s = normalize(p + transpose(mat3(modelMatrix)) * sun * .035); lit *= 1. - cover(s) * .62; }
          vec3 light = vec3(1.4, 1.3, 1.16) * lit + mix(vec3(.035, .05, .11), air * .1, .35) + core.w * vec3(1., .52, .22) * max(0., dot(N, core.xyz));
          // Close to the evening the light turns warm.
          light *= mix(vec3(1.), vec3(1.25, .78, .55), smoothstep(.34, .02, abs(d0 - .06)) * .6 * min(1., haze));
          vec3 c = col * light;
          vec3 H = normalize(sun + V); float gloss = wet * (1. - step(.05, hot.r + hot.g)); c += vec3(1., .92, .78) * (pow(max(0., dot(flat_, H)), 90.) * 1.5 + pow(max(0., dot(flat_, H)), 14.) * .13) * gloss * day;
          c += hot * lava * (1.7 + .5 * sin(t * .7 + a.a * 60.)) * (col + .15) * 2.2;
          float night = smoothstep(.12, -.12, d0); c += mix(owner, vec3(1., .86, .6), .3) * city * night * 3.4 + owner * night * (1. - wet) * .012;
          if (cloudy > 0.) { float nv = dot(flat_, V), out_ = sqrt(max(0., 1. - (1. - nv * nv) / 1.082)), f = cover(p) * (1. - near * smoothstep(.3, .56, out_)) * .8; c = mix(c, puff * (vec3(.84, .82, .79) * max(0., d0 * .85 + .15) * day + vec3(.03, .045, .09)), f); }
          float e = 1. - max(0., dot(flat_, V)); c = mix(c, air * (day * 1.25 + .03), pow(max(e, 0.), 3.) * .78 * min(1., haze));
          c = mix(c, vec3(dot(c, vec3(.33))) * .32, dim);
          gl_FragColor = vec4(c, 1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    this.body = new THREE.Mesh(round, this.mat);
    this.halo = new THREE.Mesh(plain, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, blending: THREE.AdditiveBlending, uniforms: { sun: sky.sun, air, haze: { value: g.haze }, dim: shared.dim },
      vertexShader: "varying vec3 n, v; void main() { n = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
      fragmentShader: "varying vec3 n, v; uniform vec3 sun, air; uniform float haze, dim; void main() { float e = max(0., -dot(normalize(n), v)), d = dot(normalize(n), sun), k = smoothstep(-.35, .6, d); vec3 c = mix(vec3(1., .42, .2), air, smoothstep(-.1, .35, d)); gl_FragColor = vec4(c * (k * 1.1 + .03) * (1. - dim * .7), pow(smoothstep(0., .62, e), 3.) * .62 * min(1., haze + .1)); }" }));
    this.halo.scale.setScalar(kind === "rock" ? 1.06 : 1.17);
    this.obj.add(this.body, this.halo);
    if (g.clouds && !software) {
      this.shell = new THREE.Mesh(plain, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...shared, puff: this.mat.uniforms.puff },
        vertexShader: "varying vec3 p, n, v; void main() { p = position; n = normalize(mat3(modelMatrix) * position); vec4 w = modelMatrix * vec4(position, 1.); v = normalize(cameraPosition - w.xyz); gl_Position = projectionMatrix * viewMatrix * w; }",
        fragmentShader: `varying vec3 p, n, v; uniform vec3 sun, puff, air; uniform float near, dim; ${COVER} ${CURLS}
          void main() { vec3 P = normalize(p), S = normalize(transpose(mat3(modelMatrix)) * sun); float f = curls(P, near), thick = cover(normalize(P + S * .025)), d = dot(normalize(n), sun), day = smoothstep(-.1, .16, d);
            // The side away from the sun is darker, which makes them round.
            vec3 c = puff * (vec3(1.45, 1.4, 1.3) * day * (.45 + .55 * max(0., d)) * (1. - .42 * thick * smoothstep(1., .3, f)) + vec3(.03, .045, .09)); c *= mix(vec3(1.), vec3(1.3, .72, .5), smoothstep(.3, .0, abs(d - .05)) * .7);
            float e = 1. - max(0., dot(normalize(n), v)); c = mix(c, air * day * 1.2, pow(max(e, 0.), 3.) * .7); gl_FragColor = vec4(mix(c, vec3(dot(c, vec3(.33))) * .4, dim), f * near * .95 * smoothstep(.3, .56, 1. - e));
            #include <tonemapping_fragment>
            #include <colorspace_fragment>
          }` }));
      this.shell.scale.setScalar(1.04); this.shell.visible = false; this.shell.renderOrder = 1;
      this.obj.add(this.shell);
    }
    if (kind === "gas" || (kind === "ice" && seed % 2) || (kind === "rock" && seed % 3 === 0)) this.addRing(kind === "gas" ? 1.38 : 1.45, kind === "gas" ? 2.05 : 1.78, kind === "gas" ? "#f3d6ab" : kind === "ice" ? "#cfeaff" : "#a9a3b5", 0.3 + (seed % 4) * 0.09, (seed % 5) * 0.12 - 0.2);
    this.obj.scale.setScalar(radius);
  }
  private addRing(inner: number, outer: number, color: string, tilt: number, roll: number): void {
    this.ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 160, 1), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { r0: { value: inner }, r1: { value: outer }, c: { value: new THREE.Color(color) }, sun: sky.sun, dim: this.mat.uniforms.dim, t: sky.t, near: this.mat.uniforms.near },
      vertexShader: "varying vec2 p; varying vec3 w; void main() { p = position.xy; w = mat3(modelMatrix) * position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
      fragmentShader: `varying vec2 p; varying vec3 w; uniform float r0, r1, dim, t, near; uniform vec3 c, sun; float h1(float x) { return fract(sin(x * 91.7) * 4375.5); } float n1(float x) { float i = floor(x), f = fract(x); return mix(h1(i), h1(i + 1.), f * f * (3. - 2. * f)); } float h2(vec2 q) { return fract(sin(dot(q, vec2(12.9, 78.2))) * 43758.5); }
        void main() { float r = length(p), f = (r - r0) / (r1 - r0), a = (.2 + .8 * n1(r * 22.)) * (.55 + .6 * n1(r * 90.)) * smoothstep(0., .05, f) * smoothstep(1., .9, f) * (1. - .9 * smoothstep(.035, .015, abs(f - .6)));
          // Close by it is made of stones.
          float turn = atan(p.y, p.x) + t * .02 / r, stone = 0.; for (int k = 0; k < 2; k++) { float z = k == 0 ? 105. : 47., row = floor(r * z), o = h1(row + float(k) * 31.); vec2 g = vec2(r * z, (turn + o * 6.) * z * 1.5), i = vec2(row, floor(g.y)); float big = h2(i + float(k) * 7.); stone = max(stone, step(k == 0 ? .5 : .82, big) * smoothstep(.12 + .36 * h2(i + 3.), .04, length(fract(g) - .5 - (vec2(h2(i + 5.), h2(i + 9.)) - .5) * .4)) * (.5 + .5 * h2(i + 11.))); } a = mix(a, a * (.62 + .9 * stone), near);
          vec3 k = normalize(w) * r; float along = dot(k, sun), off = length(k - sun * along), shade = along < 0. ? smoothstep(.94, 1.06, off) : 1.; vec3 col = c * (.05 + 1.25 * shade) * (.8 + .4 * n1(r * 31. + 7.));
          gl_FragColor = vec4(mix(col, vec3(dot(col, vec3(.33))) * .4, dim), a * .92);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }` }));
    this.ring.rotation.set(Math.PI / 2 - tilt, roll, 0); this.obj.add(this.ring);
  }
  dress(d: Dress): void {
    const u = this.mat.uniforms;
    (u.owner.value as THREE.Color).set(d.owner || "#000000"); u.dim.value = this.still = d.grey ? 0.85 : d.dark ? 0.62 : 0; u.gold.value = d.gold ? 0.85 : 0;
  }
  private still = 0;
  /** Darker for a while, such as when it is too far to go to. */
  soft(k: number): void { this.mat.uniforms.dim.value = Math.max(this.still, k); }
  /** Warm light from the middle of the galaxy. */
  warm(from: THREE.Vector3, k: number): void { (this.mat.uniforms.core.value as THREE.Vector4).set(from.x, from.y, from.z, k); }
  resetPaint(): void {
    this.fine = null; this.sharp = 0; this.leave = false;
    const u = this.mat.uniforms;
    u.a0.value = u.b0.value = u.a1.value = u.b1.value = NONE;
    u.sharp.value = 0;
  }
  show(rough: Maps, _fine: null): void { this.mat.uniforms.a0.value = rough.a.texture; this.mat.uniforms.b0.value = rough.b.texture; }
  /** `apart` is how many times its radius the camera is away from the middle. */
  update(dt: number, apart: number): void {
    const u = this.mat.uniforms, near = Math.min(1, Math.max(0, (11 - apart) / 5));
    u.near.value = near;
    if (this.shell) this.shell.visible = near > 0;
    const want = this.fine?.ready && !this.leave && apart < 12 ? 1 : 0;
    this.sharp = want > this.sharp ? Math.min(1, this.sharp + dt * 2.2) : Math.max(0, this.sharp - dt * 3);
    if (this.fine) { u.a1.value = this.fine.a.texture; u.b1.value = this.fine.b.texture; }
    u.sharp.value = this.fine ? this.sharp : 0;
    if (!software) {
      // Only build the finest mesh when the camera actually gets that close.
      this.body.geometry = apart < 5.5 ? (finest ??= surface(touch ? 38 : 64)) : near > 0 ? (middle ??= surface(touch ? 22 : 34)) : round!;
      this.halo.geometry = near > 0 ? (smooth ??= new THREE.SphereGeometry(1, touch ? 80 : 128, touch ? 50 : 80)) : plain!;
      if (this.shell) this.shell.geometry = this.halo.geometry;
    }
  }
  /** How high the ground is at a place, times the radius, or null when nothing can stand there. */
  floor(d: THREE.Vector3): number | null {
    const g = this.ground;
    if (g.form === 3) return null;
    const h = heightAt(g, this.o, d.x, d.y, d.z);
    return g.sea > 0 && (h < g.sea + 0.015 || h > g.sea + 0.28) ? null : 1 + (Math.max(h, g.sea) - Math.max(g.sea, 0.45)) * LIFT;
  }
  dispose(): void {
    for (const m of [this.body, this.halo, this.shell, this.ring]) if (m) (m.material as THREE.Material).dispose();
    this.ring?.geometry.dispose();
  }
}

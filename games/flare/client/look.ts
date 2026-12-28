import * as THREE from "three";
import { software } from "../../../core/client/device.ts";
import { TILES } from "../../../core/shared/hex.ts";

/** What everything on the map shares: the time, the noise and the colours. */
export const clock = { value: 0 };
export const LIGHT = { hot: "#fff1c9", sun: "#ffb648", ember: "#ff6a26", blood: "#c4251c", giant: "#8fd0ff", dwarf: "#ff7a4a", young: "#ff9ad8", good: "#7dffb8", bad: "#ff5245", go: "#ffe08a" };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const clamp = (v: number, a = 0, b = 1) => Math.max(a, Math.min(b, v));
export const ease = (t: number) => { t = clamp(t); return t * t * (3 - 2 * t); };
/** Goes a little too far, and comes back. */
export const pop = (t: number) => { t = clamp(t); return 1 + 2.4 * (t - 1) ** 3 + 1.4 * (t - 1) ** 2; };
export const X = (i: number) => TILES[i].x, Z = (i: number) => TILES[i].y;

/** Smooth noise that repeats, made once. Red and green are clouds, blue is veins, alpha is grain. */
function makeNoise(): THREE.DataTexture {
  const n = software ? 128 : 256, data = new Uint8Array(n * n * 4);
  let s = 1234567;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), 1 | s); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; };
  const layer = (cells: number, seed: number) => {
    s = seed; const grid = Float32Array.from({ length: cells * cells }, rnd), out = new Float32Array(n * n);
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const u = (x / n) * cells, v = (y / n) * cells, i = Math.floor(u), j = Math.floor(v), f = u - i, g = v - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
      out[y * n + x] = mix(mix(grid[j * cells + i], grid[j * cells + i1], a), mix(grid[j1 * cells + i], grid[j1 * cells + i1], a), b);
    }
    return out;
  };
  const cloud = (seed: number) => { const all = [4, 8, 16, 32, 64].map((c, k) => layer(c, seed + k * 977)); return (i: number) => all.reduce((v, l, k) => v + l[i] * 0.52 * 0.5 ** k, 0); };
  const a = cloud(11), b = cloud(4242), veins = [5, 11, 23, 47].map((c, k) => layer(c, 99 + k * 31)); s = 7;
  for (let i = 0; i < n * n; i++) {
    const v = veins.reduce((sum, l, k) => sum + (1 - Math.abs(l[i] * 2 - 1)) ** 2 * 0.55 * 0.5 ** k, 0);
    data.set([clamp((a(i) - 0.5) * 1.5 + 0.5) * 255, clamp((b(i) - 0.5) * 1.5 + 0.5) * 255, clamp(v) * 255, rnd() * 255], i * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
let noise: THREE.DataTexture | null = null;
export const noiseMap = { get value() { return (noise ??= makeNoise()); } };
/**
 * The skin of a sun, made once: red is small grains with dark seams, green is big cells, blue is dark spots, alpha is slow light and shade.
 * It repeats, so it can be laid around a ball from three sides.
 */
function makeGrain(): THREE.DataTexture {
  const n = software ? 128 : 256, data = new Uint8Array(n * n * 4);
  let s = 77;
  const rnd = () => { s = (s + 0x6d2b79f5) | 0; let v = Math.imul(s ^ (s >>> 15), 1 | s); v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v; return ((v ^ (v >>> 14)) >>> 0) / 4294967296; };
  const cells = (k: number) => {
    const px = Float32Array.from({ length: k * k }, rnd), py = Float32Array.from({ length: k * k }, rnd), lit = Float32Array.from({ length: k * k }, rnd);
    return (x: number, y: number): [seam: number, near: number, lit: number] => {
      const u = (x / n) * k, v = (y / n) * k, i = Math.floor(u), j = Math.floor(v); let a = 9, b = 9, l = 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) { const c = ((j + dj + k) % k) * k + ((i + di + k) % k), d = Math.hypot(i + di + px[c] - u, j + dj + py[c] - v); if (d < a) { b = a; a = d; l = lit[c]; } else if (d < b) b = d; }
      return [clamp((b - a) * 1.5), a, l];
    };
  };
  const small = cells(19), big = cells(6), dark = cells(4), cloud = noiseMap.value.image.data as Uint8Array, size = noiseMap.value.image.width, soft = (x: number, y: number, c: number) => cloud[((Math.floor((y / n) * size) % size) * size + (Math.floor((x / n) * size) % size)) * 4 + c] / 255;
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const w = (soft(x, y, 0) - 0.5) * n * 0.07, h = (soft(x, y, 1) - 0.5) * n * 0.07, wrap = (v: number) => ((v % n) + n) % n, X = wrap(x + w), Y = wrap(y + h), [seam, , lit] = small(X, Y), [wide, , glow] = big(X, Y), [, far, has] = dark(wrap(x + w * 1.6), wrap(y + h * 1.6));
    data.set([clamp(seam ** 0.75 * (0.7 + 0.5 * lit)) * 255, clamp(wide ** 0.8 * (0.6 + 0.5 * glow)) * 255, has > 0.45 ? clamp(1.25 - far * 4.4) * 255 : 0, soft(x, y, 1) * 255], (y * n + x) * 4);
  }
  const t = new THREE.DataTexture(data, n, n);
  t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}
let grain: THREE.DataTexture | null = null;
export const grainMap = { get value() { return (grain ??= makeGrain()); } };
/** Uniforms and functions that most shaders use. `n4(p)` is the noise at a place. */
export const SHARED = "uniform float t; uniform sampler2D nz; vec4 n4(vec2 p) { return texture2D(nz, p); } float h1(float n) { return fract(sin(n * 91.345) * 47453.545); }";
export const shared = () => ({ t: clock, nz: noiseMap });
/** The screen in pixels of the page, and how big a sign of "1 pixel on a big screen" is here. */
export const screen = { value: new THREE.Vector3(1920, 1080, 1) };
export const setScreen = (w: number, h: number): void => { screen.value.set(w, h, clamp(Math.min(w / 1180, h / 1080) ** 0.72, 0.66, 2)); };
/** Turns a direction into how a ship has to look: around, and up. */
export const aim = (x: number, y: number, z: number): [face: number, pitch: number] => [Math.atan2(x, z), Math.asin(clamp(y, -1, 1))];
export const ADD = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending } as const;
/** Colour and coverage are separate: with alpha 0 it only adds light. */
export const VEIL = { transparent: true, depthWrite: false, premultipliedAlpha: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor } as const;

/** The floor of space: drawn first, before everything solid, so that nothing that stands on it is ever cut in two. */
export const FLOOR = { ...VEIL, transparent: false, depthTest: false } as const;

/** A shape that is drawn many times. Fill it with `put`, once per frame or when something changes. */
export class Many<K extends string> {
  readonly mesh: THREE.Mesh;
  private geo = new THREE.InstancedBufferGeometry();
  private all = {} as Record<K, THREE.InstancedBufferAttribute>;
  n = 0;
  readonly max: number;
  constructor(base: THREE.BufferGeometry, material: THREE.Material, max: number, parts: Record<K, number>, order = 0) {
    this.max = max;
    this.geo.index = base.index;
    for (const [k, a] of Object.entries(base.attributes)) this.geo.setAttribute(k, a);
    for (const k of Object.keys(parts) as K[]) { const a = new THREE.InstancedBufferAttribute(new Float32Array(max * parts[k]), parts[k]); a.setUsage(THREE.DynamicDrawUsage); this.all[k] = a; this.geo.setAttribute(k, a); }
    this.mesh = new THREE.Mesh(this.geo, material);
    this.mesh.frustumCulled = false; this.mesh.renderOrder = order;
  }
  clear(): void { this.n = 0; }
  /** False when there is no more room. */
  get room(): boolean { return this.n < this.max; }
  set(k: K, a: number, b = 0, c = 0, d = 0): void {
    const x = this.all[k], i = this.n * x.itemSize, v = x.array;
    v[i] = a; if (x.itemSize > 1) v[i + 1] = b; if (x.itemSize > 2) v[i + 2] = c; if (x.itemSize > 3) v[i + 3] = d;
  }
  next(): void { this.n++; }
  done(): void {
    this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0;
    if (this.n) for (const k in this.all) { const a = this.all[k]; a.clearUpdateRanges(); a.addUpdateRange(0, this.n * a.itemSize); a.needsUpdate = true; }
  }
}

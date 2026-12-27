import * as THREE from "three";

/** Small patterns that repeat without a seam, made in code. Red, green and blue each hold another pattern. */
export type Pattern = "clay" | "cloth" | "dirt" | "strokes" | "stone" | "blocks";

const SIZE = 256;
const hash = (x: number, y: number, s: number): number => { const n = Math.sin(x * 127.1 + y * 311.7 + s * 74.7) * 43758.5453; return n - Math.floor(n); };
/** Smooth noise 0..1 that repeats after `p` cells. u and v go from 0 to 1. */
function noise(u: number, v: number, p: number, s: number, q = p): number {
  const x = u * p, y = v * q, i = Math.floor(x), j = Math.floor(y), f = x - i, g = y - j, a = f * f * (3 - 2 * f), b = g * g * (3 - 2 * g), at = (m: number, n: number) => hash(((m % p) + p) % p, ((n % q) + q) % q, s);
  return (at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b;
}
const layers = (u: number, v: number, p: number, s: number): number => noise(u, v, p, s) * 0.5 + noise(u, v, p * 2, s + 1) * 0.28 + noise(u, v, p * 4, s + 2) * 0.14 + noise(u, v, p * 8, s + 3) * 0.08;
const step = (a: number, b: number, x: number): number => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

const DRAW: Record<Pattern, (u: number, v: number) => [number, number, number]> = {
  /** Lumps, strokes of a thumb, and specks. */
  clay: (u, v) => [layers(u, v, 4, 1), noise(u, v + 0.05 * noise(u, v, 4, 9), 6, 4, 40) * 0.6 + layers(u, v, 8, 5) * 0.4, noise(u, v, 128, 7)],
  /** Knitted stitches, corrugated cardboard, and the fibres of felt. */
  cloth: (u, v) => {
    const n = 16, x = u * n, f = x - Math.floor(x), side = Math.abs(f - 0.5) * 2, y = v * n * 1.0 + side * 0.55, g = y - Math.floor(y);
    // Every stitch is a V of two fat threads.
    const knit = Math.sin(Math.PI * g) ** 0.7 * (0.35 + 0.65 * Math.sin(Math.PI * Math.min(1, side * 1.05)) ** 0.6) * (0.86 + 0.14 * noise(u, v, 64, 3));
    const card = 0.5 + 0.5 * Math.cos(v * Math.PI * 2 * 24), fibre = noise(u + 0.02 * noise(u, v, 16, 2), v, 90, 5, 14) * 0.5 + noise(u, v + 0.02 * noise(u, v, 16, 4), 14, 6, 90) * 0.5;
    return [knit, card * 0.7 + 0.3 * noise(u, v, 6, 8, 96), fibre * 0.75 + 0.25 * noise(u, v, 128, 1)];
  },
  /** Stains, scratches and drips, and wear. */
  dirt: (u, v) => {
    const blot = step(0.38, 0.66, layers(u, v, 5, 11)), run = noise(u, v, 48, 12, 3) * noise(u, v, 24, 13, 5), scratch = step(0.93, 0.99, noise(u + v * 0.0, v, 120, 14, 6)) * step(0.4, 0.7, noise(u, v, 6, 15));
    return [blot, Math.min(1, step(0.35, 0.75, run) + scratch * 0.6), layers(u, v, 24, 16)];
  },
  /** Strokes of a pen in one direction, strokes across them, and smudges of ink. */
  strokes: (u, v) => {
    const pen = (a: number, b: number, n: number, s: number) => {
      const w = a * n + 0.5 * noise(a, b, 5, s), i = Math.floor(w), f = Math.abs(w - i - 0.5) * 2, long = noise(a, b, n, s + 1, 6), wide = 0.3 + 0.5 * long;
      return 1 - step(wide - 0.18, wide + 0.12, f) * 1 - (long < 0.24 ? 1 : 0);
    };
    return [Math.max(0, pen(u, v, 22, 21)), Math.max(0, pen(v, u, 22, 25)), step(0.44, 0.72, noise(u, v, 7, 31, 26) * 0.6 + layers(u, v, 8, 33) * 0.5)];
  },
  /** Concrete: clouds, small holes, and grit. */
  stone: (u, v) => [layers(u, v, 4, 41), step(0.8, 0.9, noise(u, v, 40, 42)) * 0.8 + step(0.7, 0.8, noise(u, v, 18, 43)) * 0.3, noise(u, v, 100, 44)],
  /** Every point is a square of one colour. */
  blocks: (u, v) => { const n = 64, i = Math.floor(u * n), j = Math.floor(v * n); return [Math.round((noise(i / n, j / n, 8, 51) * 0.6 + hash(i, j, 52) * 0.4) * 4) / 4, hash(i, j, 53) > 0.9 ? 1 : 0, Math.round(noise(i / n, j / n, 16, 54) * 3) / 3]; },
};

const made = new Map<Pattern, THREE.DataTexture>();
export function tile(p: Pattern): THREE.DataTexture {
  let t = made.get(p);
  if (t) return t;
  const data = new Uint8Array(SIZE * SIZE * 4);
  for (let y = 0; y < SIZE; y++) for (let x = 0; x < SIZE; x++) { const c = DRAW[p]((x + 0.5) / SIZE, (y + 0.5) / SIZE); data.set([c[0] * 255, c[1] * 255, c[2] * 255, 255], (y * SIZE + x) * 4); }
  t = new THREE.DataTexture(data, SIZE, SIZE);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  const sharp = p === "blocks" || p === "dirt";
  t.magFilter = sharp ? THREE.NearestFilter : THREE.LinearFilter;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.generateMipmaps = true; t.anisotropy = 4;
  t.needsUpdate = true;
  // Every material shares this one. Three.js makes copies of what is in the list of uniforms.
  t.clone = () => t!;
  made.set(p, t);
  return t;
}

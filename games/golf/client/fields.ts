import * as THREE from "three";
import { CELL, PIPE, SLOPES, type Hole, type Point } from "../course.ts";
import { contour, greenAt, kindAt, ringsOf, shareOf } from "../round.ts";

/** Points of the picture for each unit, and how far it goes on around the hole. */
const FINE = 3, AROUND = 7;
/** Further away than this from an edge is all the same. */
const FAR = 6;

/**
 * How far every place is from the edge of the grass, water, sand and ice, as a small picture for the shaders.
 * That is what gives ground a soft bank, a shadow along the walls and mown stripes that follow the edge, for one draw call.
 */
export interface Fields {
  /** x and z where the picture begins, and its size. */ area: THREE.Vector4;
  /** Metres inside of: the grass, water, sand and ice. Below 0 is outside. */ ground: THREE.DataTexture;
  /** Metres inside of: the tee and slopes. Then the shadow of things that stand still, and one that a place may fill itself. */ extra: THREE.DataTexture;
  /** For each cell the way down of its slope, and how far down it is on the whole slope, 0..1. */ slopes: THREE.DataTexture;
  /** The same numbers for the code. */
  edge(x: number, z: number): number; water(x: number, z: number): number; sand(x: number, z: number): number; ice(x: number, z: number): number;
  /** Metres to the grass from outside of the hole, where water does not count. */ dry(x: number, z: number): number;
  /** The edges themselves. Without water when there is none. */
  rings: Point[][]; pools: Point[][]; dryRings: Point[][]; bunkers: Point[][]; rinks: Point[][]; tees: Point[][]; hills: Point[][];
  dispose(): void;
}

export function fieldsOf(h: Hole): Fields {
  const x0 = -AROUND, z0 = -AROUND, cols = Math.ceil((h.w + AROUND * 2) * FINE), rows = Math.ceil((h.h + AROUND * 2) * FINE), W = cols / FINE, D = rows / FINE, n = cols * rows;
  const has = (k: string) => h.cells.some((c) => k.includes(c)), share = (k: string) => (has(k) ? contour(h, (x, y) => Math.min(shareOf(h, k, x, y), greenAt(h, x, y) + 0.3), 0.3) : []);
  const teeAt = (x: number, y: number) => box(h, "T", x, y), slopeAt = (x: number, y: number) => box(h, "<>^v", x, y);
  const rings = ringsOf(h), pools = share("~"), bunkers = share(","), rinks = share("i"), tees = has("T") ? contour(h, teeAt, 0.4) : [], hills = has("<>^v") ? contour(h, slopeAt, 0.4) : [];
  // Where you can lie: the grass without the water.
  const dryRings = pools.length ? contour(h, (x, y) => Math.min(greenAt(h, x, y), 1 - shareOf(h, "~", x, y)), 0.25) : rings;
  const measure = (lines: Point[][], inside: (x: number, z: number) => boolean): Float32Array => {
    const d = new Float32Array(n).fill(FAR);
    for (const ring of lines) for (let i = 0; i < ring.length; i++) {
      const a = ring[i], b = ring[(i + 1) % ring.length], dx = b.x - a.x, dy = b.y - a.y, l = dx * dx + dy * dy || 1;
      const c0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - FAR - x0) * FINE)), c1 = Math.min(cols - 1, Math.ceil((Math.max(a.x, b.x) + FAR - x0) * FINE)), r0 = Math.max(0, Math.floor((Math.min(a.y, b.y) - FAR - z0) * FINE)), r1 = Math.min(rows - 1, Math.ceil((Math.max(a.y, b.y) + FAR - z0) * FINE));
      for (let r = r0; r <= r1; r++) for (let c = c0; c <= c1; c++) {
        const x = x0 + (c + 0.5) / FINE - a.x, z = z0 + (r + 0.5) / FINE - a.y, k = Math.min(1, Math.max(0, (x * dx + z * dy) / l)), e = Math.hypot(x - dx * k, z - dy * k), i2 = r * cols + c; if (e < d[i2]) d[i2] = e;
      }
    }
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if (!lines.length || !inside(x0 + (c + 0.5) / FINE, z0 + (r + 0.5) / FINE)) d[r * cols + c] *= -1;
    return d;
  };
  const over = (k: string) => (x: number, z: number) => greenAt(h, x, z) + 0.3 >= 0.5 && shareOf(h, k, x, z) >= 0.5;
  const green = measure(rings, (x, z) => greenAt(h, x, z) >= 0.5), wet = measure(pools, over("~")), sand = measure(bunkers, over(",")), ice = measure(rinks, over("i")), dry = pools.length ? measure(dryRings, (x, z) => { const k = kindAt(h, x, z); return !!k && k !== "~"; }) : green, tee = measure(tees, (x, z) => teeAt(x, z) >= 0.5), hill = measure(hills, (x, z) => slopeAt(x, z) >= 0.5);
  // What stands on the grass makes it dark around it.
  const shade = new Float32Array(n), spot = (x: number, z: number, r: number) => { const R = r + 0.8; for (let v = Math.max(0, Math.floor((z - R - z0) * FINE)); v <= Math.min(rows - 1, (z + R - z0) * FINE); v++) for (let u = Math.max(0, Math.floor((x - R - x0) * FINE)); u <= Math.min(cols - 1, (x + R - x0) * FINE); u++) { const i = v * cols + u, d = Math.hypot(x0 + (u + 0.5) / FINE - x, z0 + (v + 0.5) / FINE - z); shade[i] = Math.max(shade[i], 1 - Math.max(0, d - r) / 0.8); } };
  for (const p of h.posts) spot(p.x, p.y, p.r);
  for (const p of h.pipes) { spot(p.x, p.y, PIPE); spot(p.tx, p.ty, PIPE * 0.7); }
  for (const w of h.walls) if (w.r) { const l = Math.hypot(w.bx - w.ax, w.by - w.ay), m = Math.max(1, Math.round(l / 0.4)); for (let i = 0; i <= m; i++) spot(w.ax + ((w.bx - w.ax) * i) / m, w.ay + ((w.by - w.ay) * i) / m, w.r); }

  const four = (a: Float32Array, b: Float32Array, c: Float32Array, d: Float32Array) => { const all = new Uint16Array(n * 4), half = THREE.DataUtils.toHalfFloat; for (let i = 0; i < n; i++) { all[i * 4] = half(a[i]); all[i * 4 + 1] = half(b[i]); all[i * 4 + 2] = half(c[i]); all[i * 4 + 3] = half(d[i]); } const t = new THREE.DataTexture(all, cols, rows, THREE.RGBAFormat, THREE.HalfFloatType); t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
  const ground = four(green, wet, sand, ice), extra = four(tee, hill, shade, dry), slopes = slopesOf(h);
  const read = (d: Float32Array) => (x: number, z: number) => { const u = Math.min(cols - 1.001, Math.max(0, (x - x0) * FINE - 0.5)), v = Math.min(rows - 1.001, Math.max(0, (z - z0) * FINE - 0.5)), c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r, i = r * cols + c, beyond = Math.hypot(Math.max(0, x0 - x, x - x0 - W), Math.max(0, z0 - z, z - z0 - D)); return (d[i] * (1 - a) + d[i + 1] * a) * (1 - b) + (d[i + cols] * (1 - a) + d[i + cols + 1] * a) * b - beyond; };
  return { area: new THREE.Vector4(x0, z0, W, D), ground, extra, slopes, edge: read(green), water: read(wet), sand: read(sand), ice: read(ice), dry: read(dry), rings, pools, dryRings, bunkers, rinks, tees, hills, dispose: () => { ground.dispose(); extra.dispose(); slopes.dispose(); } };
}

/** How much of the ground around here is one of these cells, with round corners. */
function box(h: Hole, kinds: string, x: number, y: number): number {
  const u = x / CELL - 0.5, v = y / CELL - 0.5, c = Math.floor(u), r = Math.floor(v), a = u - c, b = v - r, A = a * a * (3 - 2 * a), B = b * b * (3 - 2 * b), is = (i: number, j: number) => (i >= 0 && j >= 0 && i < h.cols && j < h.rows && kinds.includes(h.cells[j * h.cols + i]) ? 1 : 0);
  return (is(c, r) * (1 - A) + is(c + 1, r) * A) * (1 - B) + (is(c, r + 1) * (1 - A) + is(c + 1, r + 1) * A) * B;
}
function slopesOf(h: Hole): THREE.DataTexture {
  const all = new Uint8Array(h.cells.length * 4);
  h.cells.forEach((k, i) => {
    const d = SLOPES[k]; if (!d) return;
    const c = i % h.cols, r = Math.floor(i / h.cols), run = (s: number) => { let n = 0; for (let x = c + d.x * s, y = r + d.y * s; x >= 0 && y >= 0 && x < h.cols && y < h.rows && h.cells[y * h.cols + x] === k; x += d.x * s, y += d.y * s) n++; return n; }, before = run(-1), after = run(1);
    all.set([Math.round((d.x * 0.5 + 0.5) * 254), Math.round((d.y * 0.5 + 0.5) * 254), before * 16, before + after + 1], i * 4);
  });
  const t = new THREE.DataTexture(all, h.cols, h.rows); t.needsUpdate = true; return t;
}

/** How large a ring is, below 0 when it goes round the other way. */
export const turning = (ring: Point[]): number => ring.reduce((s, a, i) => { const b = ring[(i + 1) % ring.length]; return s + a.x * b.y - b.x * a.y; }, 0) / 2;
/** A flat floor inside of these rings. Rings within others are holes in it. */
export function plate(rings: Point[][], y: number, cut: { x: number; y: number; r: number }[] = [], flip = false): THREE.BufferGeometry | null {
  if (!rings.length) return null;
  // Whichever way the biggest one goes round is the outside.
  const size = rings.map(turning), out = Math.sign(size.reduce((a, b) => (Math.abs(b) > Math.abs(a) ? b : a), 0)), shells = rings.filter((_, i) => Math.sign(size[i]) === out), holes = rings.filter((_, i) => Math.sign(size[i]) !== out);
  const at: number[] = [], index: number[] = [], V = (r: readonly Point[]) => r.map((p) => new THREE.Vector2(p.x, p.y));
  for (const shell of flip ? holes : shells) {
    const mine = flip ? [] : holes.filter((q) => within(shell, q[0])), round = flip ? [] : cut.filter((c) => within(shell, c)).map((c) => Array.from({ length: 28 }, (_, i) => ({ x: c.x + Math.cos((i / 28) * Math.PI * 2) * c.r, y: c.y + Math.sin((i / 28) * Math.PI * 2) * c.r })));
    const line = V(shell), inner = [...mine, ...round].map(V); if (THREE.ShapeUtils.isClockWise(line)) line.reverse(); for (const q of inner) if (!THREE.ShapeUtils.isClockWise(q)) q.reverse();
    const first = at.length / 3; for (const p of [line, ...inner].flat()) at.push(p.x, y, p.y);
    for (const [a, b, c] of THREE.ShapeUtils.triangulateShape(line, inner)) index.push(first + a, first + c, first + b);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(at.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); g.setAttribute("edge", new THREE.Float32BufferAttribute(new Float32Array(at.length / 3), 1)); g.setIndex(index);
  return g;
}
export function within(ring: Point[], p: Point): boolean { let odd = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const a = ring[i], b = ring[j]; if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd; } return odd; }
/** Which way is outside at every point of a ring, longer in corners so that a strip along it stays as wide. */
export function outward(ring: Point[], closed = true): Point[] {
  const n = ring.length, side = (i: number) => { const a = ring[i], b = ring[(i + 1) % n], l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (b.y - a.y) / l, y: -(b.x - a.x) / l }; };
  return ring.map((_, i) => { const a = closed || i > 0 ? side((i + n - 1) % n) : side(i), b = closed || i < n - 1 ? side(i) : a, x = a.x + b.x, y = a.y + b.y, l = Math.hypot(x, y) || 1, k = Math.min(1.5, 2 / l); return { x: (x / l) * k, y: (y / l) * k }; });
}
/** A slope down from the edge into the water. */
export function bank(rings: Point[][], steps: readonly (readonly [into: number, y: number])[]): THREE.BufferGeometry {
  const at: number[] = [], index: number[] = [];
  for (const ring of rings) { const out = outward(ring), first = at.length / 3, n = ring.length, m = steps.length; ring.forEach((p, i) => { for (const [d, y] of steps) at.push(p.x - out[i].x * d, y, p.y - out[i].y * d); }); for (let i = 0; i < n; i++) for (let k = 0; k + 1 < m; k++) { const a = first + i * m + k, b = first + ((i + 1) % n) * m + k; index.push(a, b, a + 1, b, b + 1, a + 1); } }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setIndex(index); g.computeVertexNormals(); g.setAttribute("edge", new THREE.Float32BufferAttribute(new Float32Array(at.length / 3), 1));
  return g;
}

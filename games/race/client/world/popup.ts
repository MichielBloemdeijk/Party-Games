import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { nearest, type Track } from "../../track.ts";
import { Kit, type Paint, type Steps, type V3 } from "./kit.ts";
import { sweep } from "./land.ts";
import { fill, paper, plain, poly, signs } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { inWave, pagesOfRoad, paperWave, pencil } from "./poppages.ts";
import { birds, horizon, print } from "./popprint.ts";
import { string } from "./shapes.ts";

// A pop-up book that lies open on a desk: a sea of paper waves, a forest of flat trees, and a castle with a dragon that folds up in front of you. It is printed in
// four colours, and everything that stands on the page is a piece of card with a white edge.

const PAGE = -0.5, DESK = -31, WHITE = "#fdf9ef", INK = "#262c48", RED = "#f2442e", BLUE = "#2f7de1", YELLOW = "#ffc91f", SKY = "#9cc6f4", NAVY = "#1f55ad", ROSE = "#ff8f7d", BUTTER = "#ffe189";
/** The two pages: how far they go, and where they come together. */
const BOOK = { x0: -450, x1: 334, z0: -300, z1: 244, fold: -42 };
/** The corner of the page that is bent up behind corner 7: the middle of that corner, how far from there it begins to rise, and how round it is. */
const CURL = { x: -284, z: 116, from: 66, r: 38 };
/** Metres into the corner of the page. */
const inCurl = (x: number, z: number) => (z - CURL.z - (x - CURL.x)) * Math.SQRT1_2 - CURL.from;
const inBook = (x: number, z: number, room = 0) => x > BOOK.x0 + room && x < BOOK.x1 - room && z > BOOK.z0 + room && z < BOOK.z1 - room && inCurl(x, z) < -room;

const S = signs({
  once: plain("CHAPTER ONE", WHITE, INK, (g) => { for (const y of [10, 108]) { g.fillStyle = RED; g.fillRect(0, y, 512, 10); } }, { size: 66 }),
  mind: plain("MIND THE FOLD", YELLOW, INK, (g) => { for (let i = 0; i < 9; i++) for (const y of [0, 112]) poly(g, INK, i * 64, y, i * 64 + 32, y, i * 64 + 16, y + 16); }, { size: 62 }),
  turn: plain("TURN PAGE", RED, WHITE, (g) => { poly(g, WHITE, 400, 26, 476, 26, 476, 102, 452, 102, 452, 50, 400, 50); poly(g, WHITE, 464, 118, 438, 86, 490, 86); }, { x: 200, wide: 350 }),
  spoiler: plain("SPOILER", RED, WHITE, (g) => { for (const x of [16, 52, 408, 444]) poly(g, YELLOW, x, 22, x + 20, 22, x + 48, 64, x + 20, 106, x, 106, x + 28, 64); }, { wide: 300, size: 84 }),
  spoilers: plain("SPOILERS AHEAD", INK, YELLOW),
  tree: (g) => { fill(g, WHITE); g.fillStyle = INK; g.font = '900 44px "Party", "Arial Black", sans-serif'; g.textAlign = "center"; g.fillText("ARTIST'S IMPRESSION", 256, 56, 470); g.fillText("OF A TREE", 256, 106, 470); },
  up: plain("THIS WAY UP", WHITE, BLUE, (g) => { for (const x of [44, 468]) { poly(g, BLUE, x, 14, x + 32, 58, x - 32, 58); g.fillStyle = BLUE; g.fillRect(x - 11, 56, 22, 58); } }, { wide: 350 }),
  sea: plain("PAGE 1: THE SEA", BLUE, WHITE), forest: plain("PAGE 2: THE FOREST", YELLOW, INK), castle: plain("PAGE 3: THE CASTLE", RED, WHITE),
  lap: plain("(OF THIS LAP)", WHITE, RED, undefined, { size: 74 }),
  pull: plain("PULL!", WHITE, RED, (g) => { for (const x of [60, 452]) poly(g, RED, x, 112, x - 40, 60, x - 16, 60, x - 16, 14, x + 16, 14, x + 16, 60, x + 40, 60); }, { wide: 290, size: 92 }),
  dragon: plain("DO NOT FEED THE DRAGON", INK, YELLOW, undefined, { size: 60 }),
  wet: plain("DRY SEA. NO SWIMMING", WHITE, NAVY, undefined, { size: 60 }),
  title: plain("WHOOSH: THE BOOK", RED, YELLOW, undefined, { edge: "#8f1b10" }),
});

// ---------------------------------------------------------------- scissors

type P2 = [number, number];
const cuts = new WeakMap<P2[], number[]>();
const cutUp = (o: P2[]): number[] => { let a = cuts.get(o); if (!a) cuts.set(o, (a = THREE.ShapeUtils.triangulateShape(o.map(([x, y]) => new THREE.Vector2(x, y)), []).flat())); return a; };
/** The same outline, a little larger all round. */
const grow = (o: P2[], by: number): P2[] => o.map(([x, y], i) => {
  const n = o.length, a = o[(i + n - 1) % n], b = o[(i + 1) % n], l1 = Math.hypot(x - a[0], y - a[1]) || 1, l2 = Math.hypot(b[0] - x, b[1] - y) || 1, p = [(y - a[1]) / l1, (a[0] - x) / l1], q = [(b[1] - y) / l2, (x - b[0]) / l2], k = by / Math.max(0.45, 1 + p[0] * q[0] + p[1] * q[1]);
  return [x + (p[0] + q[0]) * k, y + (p[1] + q[1]) * k];
});
/** A piece of card that stands up and looks towards +z: its outline against the clock, with a white edge that the scissors left. `at` moves it within the frame. */
function card(k: Kit, o: P2[], q: Paint, c: { rim?: number; thick?: number; back?: Paint; edge?: string; at?: V3 } = {}): void {
  const T = (c.thick ?? 0.3) / 2, [X, Y, Z] = c.at ?? [0, 0, 0], n = o.length, side: Paint = { color: c.edge ?? WHITE, foot: 1 }, white: Paint = { color: WHITE, foot: 1 }, out = c.rim ? grow(o, c.rim) : o, v = (p: P2, z: number): V3 => [p[0] + X, p[1] + Y, z + Z], front = { foot: 1, ...q }, back = { ...front, ...c.back }, idx = cutUp(o);
  for (let i = 0; i < idx.length; i += 3) {
    let [a, b, d] = [o[idx[i]], o[idx[i + 1]], o[idx[i + 2]]]; if ((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0]) < 0) [b, d] = [d, b];
    k.tri(v(a, T), v(b, T), v(d, T), front); k.tri(v(b, -T), v(a, -T), v(d, -T), back);
  }
  for (let i = 0; i < n; i++) { const j = (i + 1) % n; k.quad(v(out[i], -T), v(out[j], -T), v(out[j], T), v(out[i], T), side); if (out !== o) { k.quad(v(out[i], T), v(out[j], T), v(o[j], T), v(o[i], T), white); k.quad(v(out[j], -T), v(out[i], -T), v(o[i], -T), v(o[j], -T), white); } }
}
/** Card with a fold down the middle, so that it stands by itself. `half` is the outline of its right side, from low to high, and both ends are on the fold. */
function folded(k: Kit, half: P2[], q: Paint, dark: Paint, bend = 0.45, thick = 0.22): void {
  const idx = cutUp(half);
  for (const e of [1, -1]) {
    const v = (p: P2, z: number): V3 => [p[0] * e, p[1], z - p[0] * bend], c: Paint = { foot: 1, ...(e > 0 ? q : dark) }, white: Paint = { color: WHITE, foot: 1 };
    for (let i = 0; i < idx.length; i += 3) { let [a, b, d] = [half[idx[i]], half[idx[i + 1]], half[idx[i + 2]]]; if (((b[0] - a[0]) * (d[1] - a[1]) - (b[1] - a[1]) * (d[0] - a[0])) * e < 0) [b, d] = [d, b]; k.tri(v(a, thick), v(b, thick), v(d, thick), c); k.tri(v(b, 0), v(a, 0), v(d, 0), c); }
    for (let i = 0; i + 1 < half.length; i++) { const a = half[i], b = half[i + 1]; if (e > 0) k.quad(v(a, 0), v(b, 0), v(b, thick), v(a, thick), white); else k.quad(v(b, 0), v(a, 0), v(a, thick), v(b, thick), white); }
  }
}
const arc = (x: number, y: number, r: number, from: number, to: number, n: number, high = 1): P2[] => Array.from({ length: n + 1 }, (_, i) => { const a = ((from + ((to - from) * i) / n) * Math.PI) / 180; return [x + Math.cos(a) * r, y + Math.sin(a) * r * high]; });
const box = (x: number, y: number, w: number, h: number): P2[] => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const mirror = (o: P2[]): P2[] => o.map(([x, y]): P2 => [-x, y]).reverse();

const FIR: P2[] = [[0, 0], [0.32, 0], [0.32, 0.9], [2.05, 0.9], [1.05, 2.4], [1.6, 2.4], [0.75, 3.8], [1.1, 3.8], [0, 5.6]], ROUND: P2[] = [[0, 0], [0.3, 0], [0.3, 1.5], ...arc(0, 3.3, 1.85, -75, 78, 6), [0, 5.15]], TALL: P2[] = [[0, 0], [0.26, 0], [0.26, 0.9], [1, 1.8], [1.15, 3.2], [0.8, 4.9], [0, 6.4]];
const WOLF: P2[] = [[0, 0], [0.5, 0], [0.75, 1.2], [2.2, 1.3], [2.3, 0], [2.8, 0], [3, 1.6], [3.5, 2.5], [4.7, 2.6], [4.8, 2.95], [3.95, 3.4], [3.75, 4.15], [3.25, 3.5], [2.6, 2.9], [0.6, 2.75], [-0.9, 3.5], [-1.2, 3], [-0.1, 1.9]], CAT: P2[] = [[-1.1, 0], [1.2, 0], [1.9, 0.2], [2.3, 1], [2, 1.6], [1.7, 1.1], [1.3, 0.8], [1, 2.1], [0.9, 2.8], [1, 3.7], [0.55, 3.35], [-0.45, 3.35], [-0.9, 3.7], [-0.85, 2.7], [-1, 1.9]];
const HILL: P2[] = [[-9, 0], [9, 0], [6.8, 2.6], [5, 2.9], [2.7, 6.2], [1, 6.6], [-1.4, 4.4], [-3, 4.6], [-5.8, 1.9]], CLOUD: P2[] = [[-5, 0], [5, 0], ...arc(4.6, 1.4, 1.5, -70, 80, 3), ...arc(1.6, 2.5, 2.3, 20, 130, 4), ...arc(-2.4, 2, 1.9, 60, 170, 3), ...arc(-4.8, 1.2, 1.2, 100, 260, 3)];
const WAVE: P2[] = [[-6.2, 0], [6.2, 0], [6.2, 1.6], [4.6, 1.9], [3, 2.7], [1.6, 3.9], [0.2, 4.4], [-1.4, 4.2], [-2.2, 3.4], [-1.2, 3.3], [-1.6, 2.4], [-3, 1.8], [-6.2, 1.6]], FOAM: P2[] = [[3, 2.7], [1.6, 3.9], [0.2, 4.4], [-1.4, 4.2], [-2.2, 3.4], [-1.2, 3.55], [0.1, 3.75], [1.3, 3.3]];
const FLAME: P2[] = [[-1.5, 0], [1.5, 0], [2, 1.5], [1.5, 3], [1.1, 2.4], [0.7, 4.3], [0, 6], [-0.5, 3.8], [-1.1, 4.6], [-1.3, 2.7], [-1.9, 2.9], [-2.1, 1.4]];

/** Letters as strokes, each one metre high and 0.7 wide. */
const O: P2[] = [[0.18, 0], [0.52, 0], [0.7, 0.2], [0.7, 0.8], [0.52, 1], [0.18, 1], [0, 0.8], [0, 0.2], [0.18, 0]];
const LETTERS: Record<string, P2[][]> = {
  A: [[[0, 0], [0.35, 1]], [[0.35, 1], [0.7, 0]], [[0.14, 0.32], [0.56, 0.32]]], C: [[[0.7, 0.2], [0.52, 0], [0.18, 0], [0, 0.2], [0, 0.8], [0.18, 1], [0.52, 1], [0.7, 0.8]]], D: [[[0, 0], [0, 1], [0.45, 1], [0.7, 0.75], [0.7, 0.25], [0.45, 0], [0, 0]]], E: [[[0.65, 0], [0, 0], [0, 1], [0.65, 1]], [[0, 0.52], [0.55, 0.52]]], H: [[[0, 0], [0, 1]], [[0.7, 0], [0.7, 1]], [[0, 0.5], [0.7, 0.5]]],
  I: [[[0.35, 0], [0.35, 1]]], M: [[[0, 0], [0, 1], [0.35, 0.4], [0.7, 1], [0.7, 0]]], N: [[[0, 0], [0, 1], [0.7, 0], [0.7, 1]]], O: [O], P: [[[0, 0], [0, 1], [0.52, 1], [0.7, 0.85], [0.7, 0.6], [0.52, 0.45], [0, 0.45]]], T: [[[0.35, 0], [0.35, 1]], [[0, 1], [0.7, 1]]], U: [[[0, 1], [0, 0.2], [0.18, 0], [0.52, 0], [0.7, 0.2], [0.7, 1]]],
};
/** A word of thick card, in the frame of `kit.put`: x is where it begins. */
function word(k: Kit, text: string, high: number, paints: string[]): void {
  let x = 0, n = 0;
  for (const c of text) { const color = paints[n++ % paints.length]; let z = 0; for (const line of LETTERS[c] ?? []) for (let i = 0; i + 1 < line.length; i++) { const [a, b] = [line[i], line[i + 1]], d = Math.hypot(b[0] - a[0], b[1] - a[1]), u = [(b[0] - a[0]) / d, (b[1] - a[1]) / d], w = 0.1, e = 0.055, at = (p: P2, s: number, t: number): P2 => [x + (p[0] + 0.1 + u[0] * s - u[1] * t) * high, (p[1] * 0.8 + 0.1 + u[1] * s + u[0] * t) * high]; card(k, [at(a, -e, -w), at(b, e, -w), at(b, e, w), at(a, -e, w)], { color }, { thick: high * 0.16 + z, edge: INK }); z += 0.02; } x += high * (c === "I" ? 0.72 : 1.05); }
}

// ---------------------------------------------------------------- the page

/** The page lies flat, and folds up below every piece of road that climbs. */
function pageOf(t: Track): (x: number, z: number) => number {
  // Only the ends of the ribbon lie on paper: in the middle it hangs over the forest.
  const at: [number, number, number, number][] = []; t.paths.forEach((p, n) => { for (let i = 0; i < p.n; i += 2) { const s = i * p.step; if (n && s > 38 && s < p.length - 38) continue; const wide = p.half[i] + Math.max(p.left[i], p.right[i]), j = Math.min(p.n - 1, i + 1), low = Math.min(p.z[i], p.z[j], p.z[Math.max(0, i - 1)]) - Math.abs(p.tilt[i]) * wide; at.push([p.x[i], p.y[i], low - 0.45, wide]); } });
  // Below the leap it stays flat for the moat, and begins to climb again where the road hides it.
  const main = t.paths[0], gaps = t.jumps.filter((j) => !j.path && j.hole).map((j) => { const i = nearest(main, j.s + j.hole / 2); return { x: main.x[i], z: main.y[i], c: Math.cos(main.a[i]), s: Math.sin(main.a[i]), long: j.hole / 2 + 5 }; });
  return (x, z) => {
    if (!inBook(x, z, -0.5) && inCurl(x, z) < 0.5) return DESK; if (gaps.some((g) => Math.abs((x - g.x) * g.c + (z - g.z) * g.s) < g.long && Math.abs((z - g.z) * g.c - (x - g.x) * g.s) < 30)) return PAGE; let up = PAGE, most = Infinity;
    for (const [a, b, h, wide] of at) { const dx = a - x, dz = b - z; if (dx > 34 || dx < -34 || dz > 34 || dz < -34) continue; const f = Math.sqrt(dx * dx + dz * dz) - wide; if (f > 14) continue; up = Math.max(up, h - Math.max(0, f - 1) * 0.8); most = Math.min(most, h + Math.max(0, f - 1.5) * 0.7); }
    return Math.max(PAGE, Math.min(up, most));
  };
}
/** What is printed on every part of the page. */
const inkOf = (x: number, z: number): string => (x > 30 && z < -44 ? "#b9d9fb" : x > -18 && z > 36 ? "#fff0bd" : x < -50 && z > 68 ? "#ffdfd4" : WHITE);

function* page(y: Yard, high: (x: number, z: number) => number): Steps {
  const C = 8, B = 2 * C, { x0, x1, z0, z1, fold } = BOOK;
  // Six large shapes: in pieces of the usual size it took thirty draw calls.
  const sheets = [0, 1, 2, 3, 4, 5].map(() => { const q = new Kit(y.light, true); print(q, y, "page", true); q.put(0, 0, 0); return q; }), of = (x: number, z: number) => sheets[(x > 61 ? 2 : x > -195 ? 1 : 0) + (z > -29 ? 3 : 0)]; let k = sheets[0];
  for (let x = x0; x < x1; x += B) { yield; let strip: { z: number; to: number; color: string } | null = null; const lay = () => { if (!strip) return; const q: Paint = { color: strip.color, foot: 1 }, { z, to } = strip; k = of(x, z); k.put(x, 0, z); k.quad([0, PAGE, to - z], [B, PAGE, to - z], [B, PAGE, 0], [0, PAGE, 0], q); strip = null; };
  for (let z = z0; z < z1; z += B) {
    const h = Array.from({ length: 9 }, (_, i) => high(x + (i % 3) * C, z + Math.floor(i / 3) * C)), flat = h.every((v) => v === PAGE), n = flat ? 1 : 2, W = B / n;
    // Flat paper goes in strips, as long as it keeps its colour.
    if (flat && inCurl(x + B, z + B) < 0 && inCurl(x, z + B) < 0) { const color = inkOf(x + C, z + C); if (strip && strip.color === color && z !== z0 + 17 * B) strip.to = z + B; else { lay(); strip = { z, to: z + B, color }; } continue; }
    lay(); k = of(x, z); k.put(x, 0, z);
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      if (inCurl(x + (i + 0.5) * W, z + (j + 0.5) * W) > W) continue; const g = (a: number, b: number): V3 => { const X = x + (i + a) * W, Z = z + (j + b) * W; return [X - x, Math.max(PAGE, flat ? PAGE : h[Math.round((X - x) / C) + 3 * Math.round((Z - z) / C)]), Z - z]; }, q: Paint = { color: inkOf(x + (i + 0.5) * W, z + (j + 0.5) * W), foot: 1 };
      // Two flat halves, so that you see every fold.
      if ((i + j) & 1 || flat) { k.tri(g(0, 1), g(1, 1), g(1, 0), q); k.tri(g(0, 1), g(1, 0), g(0, 0), q); } else { k.tri(g(0, 1), g(1, 1), g(0, 0), q); k.tri(g(1, 1), g(1, 0), g(0, 0), q); }
    }
  } lay(); }
  // The fold of the book itself, and lines of a story that nobody can read at this speed.
  yield; const shut = (z: number) => y.free(fold, z) > 4 && high(fold, z) === PAGE; for (let z = z0; z < z1; z += 8) if (shut(z + 4)) { k = of(fold, z); k.put(fold, 0, 0); k.quad([-3, PAGE + 0.12, z + 8], [0, PAGE + 0.1, z + 8], [0, PAGE + 0.1, z], [-3, PAGE + 0.12, z], { color: "#e3dac6" }); k.quad([0, PAGE + 0.1, z + 8], [2, PAGE + 0.12, z + 8], [2, PAGE + 0.12, z], [0, PAGE + 0.1, z], { color: "#c6bba4" }); }
  yield; const line: Paint = { color: "#a3a1ab" }; for (let z = z0 + 16; z < z1 - 12; z += 9) { yield; for (const [from, to] of [[x0 + 18, fold - 16], [fold + 16, x1 - 18]]) for (let x = from; x < to;) { const w = 5 + y.rnd() * 13, e = Math.min(to, x + w), m = (x + e) / 2; if (inkOf(m, z) === WHITE && inkOf(e, z) === WHITE && y.free(m, z) > w / 2 + 3 && high(x, z) === PAGE && high(e, z) === PAGE && high(m, z) === PAGE && inCurl(x, z) < -6) { k = of(x, z); k.put(x, PAGE + 0.14, z); k.quad([0, 0, 1.5], [e - x, 0, 1.5], [e - x, 0, -1.5], [0, 0, -1.5], line); } x = e + 3; } }
  // The other pages below this one, the cover, and the desk.
  yield; for (let i = 0; i < 8; i++) { const lo = PAGE - 3.2 * (i + 1), hi = lo + 3.2 - (i ? 0 : 0.05), o = i * 0.8 + (i % 2) * 0.5, q: Paint = { color: i % 2 ? "#e6dcc6" : WHITE, foot: 0.8 }; const a: P2[] = [[x0 - o, z1 + o], [x1 + o * 0.3, z1 + o], [x1 + o * 0.3, z0 - o], [x0 - o, z0 - o]]; for (let j = 0; j < 4; j++) { const [p, r] = [a[j], a[(j + 1) % 4]], parts = software ? 3 : 8; for (let m = 0; m < parts; m++) { const f = (t: number): P2 => [p[0] + (r[0] - p[0]) * t, p[1] + (r[1] - p[1]) * t], s = f(m / parts), e = f((m + 1) / parts); k = of(s[0], s[1]); k.put(s[0], 0, s[1]); k.quad([0, lo, 0], [e[0] - s[0], lo, e[1] - s[1]], [e[0] - s[0], hi, e[1] - s[1]], [0, hi, 0], q); } } }
  k.put(fold, DESK, -28); k.box(-8, 0, 0, x1 - x0 + 50, 4.6, z1 - z0 + 50, { color: RED });
  for (const q of sheets) y.extra.push(...q.meshes(false));
  yield; const d = new Kit(y.light, true); print(d, y, "desk", true); d.put(0, DESK, 0); for (let i = -12; i < 12; i++) for (let j = -4; j < 4; j++) d.quad([j * 400, 0, i * 130 + 129], [j * 400 + 400, 0, i * 130 + 129], [j * 400 + 400, 0, i * 130], [j * 400, 0, i * 130], { color: ["#d9a066", "#d19658", "#dfaa72"][(((i * 5 + j * 3) % 3) + 3) % 3] }), (!software || Math.abs(i) < 6) && d.quad([j * 400, 0, i * 130 + 130], [j * 400 + 400, 0, i * 130 + 130], [j * 400 + 400, 0, i * 130 + 129], [j * 400, 0, i * 130 + 129], { color: "#a8703f" }); y.extra.push(...d.meshes(false));
}

/** The corner of the page that somebody bent up: it stands over the road like a wave, with the next page printed on its other side. */
function curl(y: Yard): void {
  const { kit: k } = y, tip = inCurl(BOOK.x0, BOOK.z1), N = 18, c = Math.SQRT1_2, at = (u: number, v: number, lift: number): V3 => { const a = Math.min(2.7, u / CURL.r), r = CURL.r - lift, far = Math.sin(a) * r + Math.max(0, u - 2.7 * CURL.r) * Math.cos(2.7), up = CURL.r - Math.cos(a) * r + Math.max(0, u - 2.7 * CURL.r) * Math.sin(2.7), d = CURL.from + far; return [CURL.x - c * d + c * v, PAGE + 0.12 + up, CURL.z + c * d + c * v]; };
  // How wide the paper is here: the two sides of the page meet in its corner, and they are not equally far away.
  const mid = ((BOOK.x0 - CURL.x) + (BOOK.z1 - CURL.z)) * c, wide = (u: number): [number, number] => [mid - (tip - u), mid + (tip - u)];
  for (let i = 0; i < N; i++) { const u = (i / N) * tip, w = ((i + 1) / N) * tip, [a0, a1] = wide(u), [b0, b1] = wide(w), M = 6; for (let j = 0; j < M; j++) { const f = (l: number, r: number, m: number) => l + (r - l) * (m / M), q: Paint = { color: (i >> 1) % 2 ? BLUE : SKY, foot: 1 }, p: Paint = { color: WHITE, foot: 1 }; const o = at((u + w) / 2, f(a0, a1, j + 0.5), 0); k.put(o[0], 0, o[2]); const e = (v: V3): V3 => [v[0] - o[0], v[1], v[2] - o[2]];
    k.quad(e(at(u, f(a0, a1, j), 0.6)), e(at(u, f(a0, a1, j + 1), 0.6)), e(at(w, f(b0, b1, j + 1), 0.6)), e(at(w, f(b0, b1, j), 0.6)), p); k.quad(e(at(u, f(a0, a1, j + 1), 0)), e(at(u, f(a0, a1, j), 0)), e(at(w, f(b0, b1, j), 0)), e(at(w, f(b0, b1, j + 1), 0)), q); } }
}

// ---------------------------------------------------------------- what folds

/** Seconds of one turn of page 3: it folds up, stands, and folds down again. */
const TURN = 12;
/**
 * Where the turn is now. It follows the time of the match, which everybody has alike, also who comes in late, and which stands still in a pause. That time comes
 * in small steps, so in between it runs on by itself, never far from the match. Without a match that is being played, as in the menu, it just runs.
 */
function turning(y: Yard): () => number {
  let at = 0;
  y.moving.push((_, dt, race) => { at = race?.phase === "playing" ? Math.max(race.timer - 0.2, Math.min(race.timer + 0.1, at + dt)) : at + dt; });
  return () => at % TURN;
}
/** 0 is flat and 1 is up. It begins at `from`, snaps a little too far, and comes to rest. */
function rise(t: number, from: number, long = 0.75): number { if (t > TURN - 2.4) { const u = Math.min(1, (t - TURN + 2.4) / 0.8); return 1 - u * u; } const u = Math.max(0, Math.min(1, (t - from) / long)) - 1; return 1 + 2.6 * u ** 3 + 1.6 * u * u; }

/** Something that is hinged on the page. It looks at who comes, and lies on its back until its turn. */
function hinge(y: Yard, s: number, lat: number, lift: number, make: (k: Kit) => void, how?: "castle" | "dragon"): THREE.Group {
  const q = y.at(s, lat), g = new THREE.Group(), m = new Kit(y.light, true); if (how) print(m, y, how, true); m.put(0, 0, 0); make(m); g.position.set(q.x, PAGE + lift, q.z); g.rotation.order = "YXZ"; g.rotation.y = -(q.turn + Math.PI / 2); g.add(m.whole()); y.extra.push(g); return g;
}
/** A wall of a castle from `x0` to `x1`, with teeth on top. */
const wallOf = (x0: number, x1: number, h: number, teeth: number): P2[] => { const w = (x1 - x0) / (teeth * 2 - 1), o: P2[] = [[x0, 0], [x1, 0]]; for (let i = teeth * 2 - 2; i >= 0; i--) { const top = i % 2 ? h - w * 0.9 : h; o.push([x0 + (i + 1) * w, top], [x0 + i * w, top]); } return o; };
const GATE = 1258, LAYERS = [{ s: 1208, h: 15, wall: BUTTER, roof: BLUE }, { s: 1226, h: 25, wall: SKY, roof: RED }, { s: 1243, h: 36, wall: ROSE, roof: NAVY }, { s: 1262, h: 50, wall: WHITE, roof: RED }];

function castle(y: Yard, c: ReturnType<typeof S>, now: () => number): void {
  const window = (k: Kit, x: number, h: number, w: number, z: number) => card(k, [[x - w, h], [x + w, h], [x + w, h + w * 2], [x, h + w * 3.2], [x - w, h + w * 2]], { color: YELLOW, glow: 0.7 }, { rim: w * 0.35, thick: 0.1, at: [0, 0, z] });
  LAYERS.forEach(({ s, h, wall, roof }, n) => { // Both sides hang on one hinge, because they rise together.
    const g = hinge(y, s, 0, 0.25 + n * 0.3, (k) => { for (const side of [-1, 1]) {
      const from = y.wall(s, side) + 5.5, wide = 26 + n * 4; k.put(side * from, 0, 0);
      const flip = (o: P2[]) => (side > 0 ? o : mirror(o)), X = (x: number) => x * side, R = 4.4 + n * 0.8, H = h * 0.72;
      card(k, flip(wallOf(0, wide, h * 0.42, 5)), { color: wall }, { rim: 0.4, thick: 0.4 });
      // Two towers, the high one next to the road.
      for (const [x, r, top] of [[R + 0.4, R, H], [wide * 0.72, R * 0.8, H * 0.74]]) {
        card(k, flip(wallOf(x - r, x + r, top, 3)), { color: wall }, { rim: 0.4, thick: 0.4, at: [0, 0, 1] }); card(k, flip([[x - r * 1.3, top - 0.6], [x + r * 1.3, top - 0.6], [x, top + r * 2.3]]), { color: roof }, { rim: 0.4, thick: 0.4, at: [0, 0, 1.6] });
        for (let f = 0; f < 1 + (n >> 1); f++) window(k, X(x), top * (0.42 + f * 0.27), r * 0.24, 1.3); k.pole(X(x), top + r * 2.3, 1.6, 0.14, 4, { color: INK }, 4); card(k, flip([[x, top + r * 2.3 + 1.8], [x + 4.6, top + r * 2.3 + 2.8], [x, top + r * 2.3 + 4]]), { color: YELLOW }, { thick: 0.15, at: [0, 0, 1.6] });
      }
      if (n < 2) for (let i = 0; i < 4; i++) window(k, X(wide * (0.42 + i * 0.13)), h * 0.12, 0.8, 0.3);
      // Up in the last tower a princess reads this same book.
      if (n === 3 && side > 0) { const x = R + 0.4, b = H * 0.5; card(k, box(x - 3.6, b, 7.2, 6.6), { color: INK }, { rim: 0.4, thick: 0.1, at: [0, 0, 1.4] }); card(k, [[x - 2, b], [x + 2, b], [x + 1, b + 2.6], [x - 1, b + 2.6]], { color: RED }, { thick: 0.2, at: [0, 0, 1.7] }); k.ball(x, b + 3.6, 1.8, 1.25, { color: "#ffd9b8" }, 1, 1); card(k, [[x - 1.2, b + 4.5], [x + 1.2, b + 4.5], [x + 1.4, b + 6], [x + 0.6, b + 5.2], [x, b + 6.2], [x - 0.6, b + 5.2], [x - 1.4, b + 6]], { color: YELLOW, glow: 0.4 }, { thick: 0.2, at: [0, 0, 2.4] }); card(k, box(x - 1.7, b + 0.7, 3.4, 1.9), { color: BLUE }, { rim: 0.2, thick: 0.3, at: [0, 0, 2.8] }); }
    } }, "castle");
    y.moving.push(() => { g.rotation.x = -(1 - rise(now(), n * 0.28)) * Math.PI * 0.5; });
  });
  // The gate and the drawbridge are glued to the page, so nothing ever moves over the road.
  const { kit: k } = y, q = y.at(GATE, 0), W = y.wall(GATE, 1) + 1; k.put(q.x, q.y, q.z, q.turn + Math.PI / 2);
  for (const e of [-1, 1]) { k.round(e * (W + 3.4), -2.5, 0, [[3.4, 0], [3.4, 17], [4.1, 17.6], [4.1, 20]], 10, (j) => ({ color: j === 0 ? BUTTER : RED, foot: 0.9 }), { smooth: false }); k.round(e * (W + 3.4), 17.5, 0, [[4.7, 0], [0, 9]], 10, (_, i) => ({ color: i % 2 ? BLUE : NAVY }), { smooth: false }); card(k, [[e * (W + 3.4) - 1, 5], [e * (W + 3.4) + 1, 5], [e * (W + 3.4) + 1, 7.4], [e * (W + 3.4), 8.6], [e * (W + 3.4) - 1, 7.4]], { color: YELLOW, glow: 1 }, { rim: 0.3, thick: 0.2, at: [0, 0, 3.5] }); }
  const bow = arc(0, 10.6, W + 0.6, 180, 0, 8, 0.24); card(k, [...bow, [W + 0.6, 17.4], [-W - 0.6, 17.4]], { color: BUTTER }, { thick: 2.4, edge: YELLOW }); k.board(0, 13.6, 1.35, 13, 3.25, c.castle, 0.5); for (let i = -4; i <= 4; i++) k.box(i * 2.5, 17.4, 0, 1.5, 1.6, 2.4, { color: BUTTER });
  // Spikes of a gate that is up, and the chains of the bridge.
  for (let i = -4; i <= 4; i++) { const h = 10.7 + (W + 0.6) * 0.24 * Math.sqrt(1 - (i * 0.21) ** 2); card(k, [[i * 2.2 - 0.3, h - 1.2], [i * 2.2, h - 2], [i * 2.2 + 0.3, h - 1.2], [i * 2.2 + 0.3, h + 0.5], [i * 2.2 - 0.3, h + 0.5]], { color: INK }, { thick: 0.3, edge: INK }); }
  const chains = [-1, 1].map((e) => [y.at(1287, e * (y.wall(1287, e) + 0.4), 0.8), k.world(e * (W + 0.8), 12, -2)] as const); for (const [f, a] of chains) { k.put(a[0], a[1], a[2]); k.beam([0, 0, 0], [f.x - a[0], f.y - a[1], f.z - a[2]], 0.35, { color: INK }); }
  // The moat below the leap, in print blue.
  for (let lat = -64; lat < 64; lat += 8) { const a = y.at(1283, lat), b = y.at(1311, lat + 8); k.put((a.x + b.x) / 2, PAGE + 0.2, (a.z + b.z) / 2); k.quad([-14, 0, 4], [14, 0, 4], [14, 0, -4], [-14, 0, -4], { color: (lat >> 3) & 1 ? BLUE : "#4a90ea" }); }
}

/** Four layers of card that become a dragon: its body stands up beside the road, and then its neck snaps over it. */
function dragon(y: Yard, now: () => number): void {
  const s = 1352, off = -(y.wall(s, -1) + 24), red: Paint = { color: RED }, dark: Paint = { color: "#c62f1d" };
  const wing: P2[] = [[0, 0], [7, 3], [12, 0.5], [15, 5], [21, 3], [22, 9], [28, 10], [25, 17], [15, 24], [4, 17]];
  const back = hinge(y, s + 4, off - 5.5, 0.6, (k) => { for (const e of [-1, 1]) { const o = e > 0 ? wing : mirror(wing); card(k, o.map(([x, h]): P2 => [x + e * 3, h + 9]), { color: YELLOW }, { rim: 0.5, thick: 0.4 }); for (const [x, h] of [[12, 0.5], [21, 3], [28, 10]]) k.beam([e * 4, 25, 0.45], [e * (x + 3), h + 9, 0.45], 0.6, { color: "#e09a10" }); } }, "dragon");
  const body = hinge(y, s, off, 0.3, (k) => {
    card(k, [[-10, 0], [10, 0], [12, 4], [10.5, 10], [7, 16], [3, 20], [-3, 20], [-7, 16], [-10.5, 10], [-12, 4]], red, { rim: 0.5, thick: 0.6 }); for (let i = 0; i < 5; i++) { const w = 5.6 - Math.abs(i - 1.4) * 0.9; card(k, [[-w, 1.4 + i * 3.4], [w, 1.4 + i * 3.4], [w * 0.92, 4.2 + i * 3.4], [-w * 0.92, 4.2 + i * 3.4]], { color: i % 2 ? YELLOW : BUTTER }, { thick: 0.3, at: [0, 0, 0.6] }); }
    // Feet, and a tail that ends in a point.
    for (const e of [-1, 1]) { card(k, [[e * 8 - 4.5, 0], [e * 8 + 4.5, 0], [e * 8 + 3.4, 4], [e * 8 - 3.4, 4]], dark, { rim: 0.4, thick: 0.4, at: [0, 0, 1.6] }); for (let i = -1; i <= 1; i++) card(k, [[e * 8 + i * 2.8 - 0.9, 0], [e * 8 + i * 2.8 + 0.9, 0], [e * 8 + i * 2.8, 2]], { color: WHITE }, { thick: 0.2, at: [0, 0, 2.2] }); } card(k, [[-9, 1], [-20, 1.5], [-28, 7], [-31, 14], [-34, 13], [-31, 20], [-26, 15], [-28.5, 14], [-25, 9], [-19, 5.5], [-9, 7]].reverse() as P2[], red, { rim: 0.5, thick: 0.4, at: [0, 0, -0.6] });
  }, "dragon");
  // The neck turns in its own layer, from behind the body to above the road, and is never lower than a lorry there.
  const neck = new THREE.Group(), m = new Kit(y.light, true); print(m, y, "dragon", true); m.put(0, 0, 0); neck.position.set(0, 15, 1.4); body.add(neck);
  const line: P2[] = [[-1, -2], [0, 3], [3, 7.5], [8, 10], [14, 10.6], [19, 9.6]], left: P2[] = [], right: P2[] = []; line.forEach(([x, h], i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(5, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]), w = 4.4 - i * 0.42; left.push([x - ((b[1] - a[1]) / l) * w, h + ((b[0] - a[0]) / l) * w]); right.push([x + ((b[1] - a[1]) / l) * w, h - ((b[0] - a[0]) / l) * w]); });
  card(m, [...right, ...left.reverse()], red, { rim: 0.5, thick: 0.5 }); for (let i = 0; i < 5; i++) { const [x, h] = left[4 - i], a = Math.atan2(line[i + 1][1] - line[i][1], line[i + 1][0] - line[i][0]) + Math.PI / 2, c = Math.cos(a), n = Math.sin(a); card(m, [[x + n * 1.6, h - c * 1.6], [x + c * 3.4, h + n * 3.4], [x - n * 1.6, h + c * 1.6]], { color: YELLOW }, { rim: 0.2, thick: 0.3, at: [0, 0, -0.5] }); }
  // Its head looks straight at you: horns, eyes, nose, and a mouth with teeth.
  const face = new THREE.Group(), f = new Kit(y.light, true); print(f, y, "dragon", true); f.put(0, 0, 0); face.position.set(21, 9.5, 1);
  for (const e of [-1, 1]) { const o: P2[] = [[2.2, 4.6], [4.2, 4], [6.6, 8], [6.2, 10.6]]; card(f, e > 0 ? o : mirror(o), { color: YELLOW }, { rim: 0.3, thick: 0.3, at: [0, 0, -0.4] }); }
  card(f, [[-3.4, -4.6], [3.4, -4.6], [4.6, -2.4], [4.4, 0.6], [6, 3], [4.4, 5.4], [1.6, 6], [-1.6, 6], [-4.4, 5.4], [-6, 3], [-4.4, 0.6], [-4.6, -2.4]], red, { rim: 0.5, thick: 0.6 }); card(f, [[-3.2, -4.2], [3.2, -4.2], [3.8, -2.4], [-3.8, -2.4]], { color: INK }, { thick: 0.2, at: [0, 0, 0.5] }); for (let i = -2; i <= 2; i++) card(f, [[i * 1.4 - 0.55, -2.4], [i * 1.4, -3.6], [i * 1.4 + 0.55, -2.4]], { color: WHITE }, { thick: 0.2, at: [0, 0, 0.7] });
  for (const e of [-1, 1]) { f.ball(e * 2.5, 3.1, 0.5, 1.55, { color: "#ffffff", glow: 0.5 }, 1.15, 1, 0.9); f.ball(e * 2.2, 2.8, 1.75, 0.7, { color: INK }, 1.2, 1); f.beam([e * 0.8, 4.4, 1.7], [e * 4.2, 5.4, 1.5], 0.5, { color: INK }); f.ball(e * 1.5, -0.9, 0.5, 0.6, { color: INK }, 0.8, 0); }
  face.add(f.whole()); neck.add(m.whole(), face);
  // Paper fire on both sides of where you land. It grows when the head is there.
  const fire = [-1, 1].map((side) => { const g = new Kit(y.light, true), o = y.at(1335, side * (y.wall(1335, side) + 2.6)); g.put(0, 0, 0); for (let i = 0; i < 6; i++) { const q = y.at(1310 + i * 10, side * (y.wall(1310 + i * 10, side) + 2.4 + (i % 2) * 1.8)); g.put(q.x - o.x, 0, q.z - o.z, q.turn + Math.PI / 2, 0.9 + (i % 3) * 0.25); card(g, FLAME, { color: i % 2 ? RED : "#ff7a1f", glow: 0.7 }, { rim: 0.2, thick: 0.25 }); card(g, FLAME.map(([x, h]): P2 => [x * 0.55, h * 0.6]), { color: YELLOW, glow: 1.2 }, { thick: 0.5 }); } const mesh = g.whole(false); mesh.position.set(o.x, PAGE + 0.1, o.z); y.extra.push(mesh); return mesh; });
  y.moving.push((time) => {
    const t = now(), up = rise(t, 1.05), out = rise(t, 1.6, 0.6); back.rotation.x = -(1 - rise(t, 1.25)) * Math.PI * 0.5; body.rotation.x = -(1 - up) * Math.PI * 0.5; neck.rotation.z = (1 - out) * 2 + Math.sin(time * 1.3) * 0.025; face.rotation.z = -neck.rotation.z * 0.6 + Math.sin(time * 1.1) * 0.08;
    for (const [i, g] of fire.entries()) g.scale.y = Math.max(0.03, out * (0.85 + 0.15 * Math.sin(time * 9 + i * 2)));
  });
}

// ---------------------------------------------------------------- the pages

function* sea(y: Yard, c: ReturnType<typeof S>): Steps {
  const { rnd } = y, blues = [NAVY, BLUE, "#6aa9ee"], rows = blues.map(() => { const k = new Kit(y.light, true); print(k, y, "sea", true); return k; });
  // Rows of waves that slide past each other, as if somebody pulls a strip of card.
  let n = 0; for (let x = 44, r = 0; x < 326; x += software ? 24 : 15, r++) { yield; for (let z = -286 + (r % 2) * 6; z < -52; z += 12.6) { const f = y.free(x, z); if (f < 9.5 || !inBook(x, z, 9) || z > -50 || (x > 100 && x < 172 && z > -150 && z < -84) || (x > 246 && x < 300 && z < -206)) continue; const k = rows[r % 3], size = Math.min(1.35, 0.7 + f * 0.012 + rnd() * 0.15); if (inWave(x, z)) continue; k.put(x, PAGE, z, Math.PI / 2, size); card(k, WAVE, { color: blues[(r + n) % 3] }, { thick: 0.25 }); card(k, FOAM, { color: WHITE }, { thick: 0.6 }); } n++; }
  rows.forEach((k, i) => { const m = k.whole(software); y.extra.push(m); y.moving.push((t) => { m.position.set(0, -0.35 + Math.sin(t * 1.3 + i * 2.1) * 0.35, Math.sin(t * 0.7 + i * 2.1) * 2.6); }); });
  // A ship of folded paper, on a stick.
  yield; const m = new Kit(y.light, true); print(m, y, "card", true); const hull: P2[] = [[-5, 0], [5, 0], [9, 6.4], [2.6, 4.4], [-2.6, 4.4], [-9, 6.4]]; m.put(0, 0, 0, 0, 2.3); card(m, hull, { color: RED }, { rim: 0.25, at: [0, 0, 1] }); card(m, hull, { color: "#d63520" }, { rim: 0.25, at: [0, 0, -1] }); card(m, [[-4, 3], [4, 3], [0, 10.6]], { color: YELLOW }, { rim: 0.25 }); card(m, [[0.4, 11.6], [4.2, 12.8], [0.4, 14]], { color: BLUE }, { rim: 0.15 }); m.pole(0.2, 9, 0, 0.16, 5.2, { color: INK }, 5); for (const x of [-4.6, 0, 4.6]) m.round(x, 2.2, 1.2, [[0, 0], [0.8, 0.8], [0, 1.6]], 8, { color: WHITE });
  const ship = m.whole(software); ship.position.set(136, 6, -116); ship.rotation.order = "YXZ"; y.extra.push(ship); y.moving.push((t) => { ship.rotation.set(0, -0.5 - Math.PI / 2 + 0.7, Math.sin(t * 0.9) * 0.17); ship.position.y = 6.5 + Math.sin(t * 1.4) * 1.6; }); y.kit.put(136, PAGE, -116); y.kit.pole(0, 0, 0, 0.8, 9, { color: "#e8c48a" }, 6); y.kit.round(0, 0, 0, [[5, 0], [5, 0.5], [0, 0.55]], 12, { color: WHITE });
  // A lighthouse of a rolled up page.
  yield; const { kit: k } = y; k.put(272, PAGE, -246); k.round(0, 0, 0, [[8.6, 0], [7.8, 9], [7, 18], [6.2, 27], [5.4, 36], [4.6, 45]], 14, (j) => ({ color: j % 2 ? WHITE : RED, foot: 0.95 })); k.round(0, 45, 0, [[7, 0], [7, 1.2], [3.6, 1.3], [3.6, 7]], 14, (j) => (j === 2 ? { color: YELLOW, glow: 2 } : { color: INK })); k.round(0, 52, 0, [[5.4, 0], [0, 6]], 14, { color: BLUE }); y.lamp(272, PAGE + 48.5, -246, "#ffd76a", { size: 9, power: 1, reach: 30, bright: 0.5 });
  y.sign(232, 1, c.wet, { w: 8, up: 1.6, off: 2, glow: 0.2, pole: INK });
}

function* forest(y: Yard, high: (x: number, z: number) => number, clear: (x: number, z: number, r: number) => boolean, c: ReturnType<typeof S>): Steps {
  const { kit: k, rnd } = y, inks: [string, string][] = [[BLUE, NAVY], [YELLOW, "#eba913"], [SKY, "#6fa6e4"], [RED, "#cc3420"], [BLUE, NAVY], [YELLOW, "#eba913"]];
  // Low trees next to the road, so that you see over them where it goes, and high ones behind.
  for (let i = 0, n = software ? 170 : 330; i < n; i++) {
    if (!(i & 7)) yield; const s = 600 + rnd() * 580, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 3 + rnd() ** 1.5 * 62)), f = y.free(q.x, q.z), h = high(q.x, q.z), tall = Math.min(3, 0.72 + Math.max(0, f - 4) * 0.075) * (0.85 + rnd() * 0.35); if (f < 2 + tall * 0.7 || h < PAGE - 1 || !inBook(q.x, q.z, 3) || !clear(q.x, q.z, tall * 1.7)) continue;
    const [a, b] = inks[Math.floor(rnd() * 6)]; if (inWave(q.x, q.z)) { rnd(); rnd(); y.taken.push({ x: q.x, z: q.z, r: tall * 1.25 }); continue; } k.put(q.x, h - 0.1, q.z, q.turn + Math.PI / 2 + (rnd() - 0.5) * 1.1, tall); folded(k, [FIR, ROUND, FIR, TALL][Math.floor(rnd() * 4)], { color: a }, { color: b }); y.taken.push({ x: q.x, z: q.z, r: tall * 1.25 });
  }
  // Wolves behind the trees, and one cat that wants to be a wolf.
  yield; for (const [s, side, off] of [[655, -1, 5], [752, -1, 8.6], [856, -1, 8.6], [930, -1, 9.2], [1012, 1, 5], [1048, -1, 6], [1120, -1, 9.2]] as const) { const q = y.at(s, side * (y.wall(s, side) + off)); if (y.free(q.x, q.z) < 2) continue; k.put(q.x, high(q.x, q.z), q.z, q.turn + Math.PI / 2, 2.1); const cat = s === 1048; card(k, side > 0 ? mirror(cat ? CAT : WOLF) : cat ? CAT : WOLF, { color: cat ? RED : INK }, { rim: 0.16, thick: 0.2 }); const e = side > 0 ? -1 : 1; if (cat) for (const x of [-0.42, 0.42]) k.ball(x, 2.75, 0.15, 0.19, { color: YELLOW, glow: 1.5 }, 1, 0); else k.ball(3.6 * e, 3.05, 0.14, 0.17, { color: YELLOW, glow: 2 }, 1, 0); }
  // The largest tree of the book does not look like one at all.
  yield; k.put(10, PAGE, 14, -0.7); card(k, [[-3, 0], [3, 0], [2.2, 13], [9, 17], [16, 15], [19, 23], [13, 31], [15, 39], [5, 43], [-3, 40], [-11, 43], [-17, 35], [-14, 27], [-19, 20], [-10, 15], [-2.2, 14]], { color: BLUE }, { rim: 0.7, thick: 0.8 }); card(k, [[-3, 0], [3, 0], [2.2, 14], [-2.2, 14]], { color: YELLOW }, { thick: 1.2 }); for (const [x, h, r] of [[-9, 24, 2.4], [2, 33, 2.8], [10, 24, 2.2], [-6, 36, 1.8], [2, 21, 1.8]]) k.round(x, h - r, 0.4, [[0, 0], [r, r], [0, r * 2]], 8, { color: RED }); k.box(0, 0, 6, 17, 5, 0.5, { color: INK }); k.board(0, 0.5, 6.3, 16, 4, c.tree, 0.2);
  y.sign(700, -1, c.tree, { w: 8, h: 2, up: 1.6, off: 1.4, glow: 0.25, pole: INK, turn: 0.4 });
}

function* lastPage(y: Yard, c: ReturnType<typeof S>): Steps {
  const { kit: k } = y;
  // THE END, as high as houses, where the road turns for the last time.
  k.put(-424, PAGE, -56, -Math.PI / 2); word(k, "THE", 20, [RED]); k.put(-428, PAGE, -142, -Math.PI / 2); word(k, "END", 20, [BLUE]);
  yield; y.arch(2052, c.lap, { high: 7.6, tall: 2.2, color: RED, glow: 0.4 });
  // Hills of card inside the last bend and between the pages.
  yield; for (const [x, z, a, size, color] of [[-262, -140, 1.4, 1.7, SKY], [-236, -134, 1.75, 2.3, BLUE], [-196, -146, 1.5, 1.8, SKY], [-60, -120, 0.1, 3, SKY], [-20, -98, -0.1, 3.8, BLUE], [-78, -78, 0.05, 2.6, NAVY], [40, -20, 0.15, 3, SKY], [-206, 78, 0.5, 1.6, ROSE], [-120, 60, 0.4, 3, ROSE], [-90, 82, 0.35, 2.2, RED], [130, -30, 0, 2.4, SKY], [180, 6, -0.15, 2, BLUE]] as const) if (y.free(x, z) > size * 8) { k.put(x, PAGE, z, a, size); card(k, HILL, { color }, { rim: 0.35, thick: 0.3 }); card(k, [[1.6, 6.45], [1, 6.6], [-0.1, 5.6], [0.6, 5.2], [1.2, 5.6], [1.9, 5]].reverse() as P2[], { color: WHITE }, { thick: 0.5 }); y.taken.push({ x, z, r: size * 8 }); }
}

/** Houses of folded card along the last page, each in one colour with a roof in another. */
function* village(y: Yard, high: (x: number, z: number) => number, clear: (x: number, z: number, r: number) => boolean): Steps {
  const { kit: k, rnd } = y, walls = [BUTTER, SKY, ROSE, WHITE], roofs = [RED, NAVY, BLUE, YELLOW];
  for (let i = 0, n = 0; i < 260 && n < (software ? 24 : 40); i++) {
    if (!(i & 7)) yield; const s = 1500 + rnd() * 640, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 9 + rnd() ** 1.4 * 46)), w = 5 + rnd() * 3.5, h = 4 + rnd() * 3.5, deep = 5 + rnd() * 2; if (y.free(q.x, q.z) < 7.5 || !inBook(q.x, q.z, 9) || q.x < -412 || high(q.x, q.z) !== PAGE || !clear(q.x, q.z, 8)) continue;
    const wall: Paint = { color: walls[n % 4], foot: 0.94 }, roof: Paint = { color: roofs[(n * 3 + 1) % 4], foot: 1 }, X = w / 2, Z = deep / 2, top = h + w * 0.62, e = 0.7; k.put(q.x, PAGE, q.z, q.turn + (side > 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.7); k.box(0, 0, 0, w, h, deep, wall);
    for (const f of [-1, 1]) { const t: V3[] = [[-X * f, h, Z * f], [X * f, h, Z * f], [0, top, Z * f]]; k.tri(t[0], t[1], t[2], wall); const a: V3 = [f * (X + e), h - e, Z + e], b: V3 = [f * (X + e), h - e, -Z - e], c: V3 = [0, top + 0.1, -Z - e], d: V3 = [0, top + 0.1, Z + e]; if (f > 0) { k.quad(a, b, c, d, roof); k.quad(b, a, d, c, { color: WHITE }); } else { k.quad(b, a, d, c, roof); k.quad(a, b, c, d, { color: WHITE }); } }
    // A door, two windows, and a chimney with smoke of cotton wool.
    k.box(0, 0, Z, w * 0.24, h * 0.5, 0.16, { color: INK, foot: 1 }); for (const f of [-1, 1]) k.box(f * w * 0.3, h * 0.48, Z, w * 0.2, w * 0.2, 0.2, { color: YELLOW, glow: 0.9, foot: 1 }); if (n % 3 === 0) { k.box(X * 0.5, h, -Z * 0.3, 0.9, w * 0.6, 0.9, { color: WHITE }); for (let f = 0; f < 3; f++) k.ball(X * 0.5 + f * 0.7, h + w * 0.6 + 1 + f * 1.3, -Z * 0.3, 0.6 + f * 0.25, { color: "#ffffff" }, 0.85, 0, 0.9); }
    y.taken.push({ x: q.x, z: q.z, r: w * 0.8 }); n++;
  }
}

/** Along the whole road: flowers, bushes, folded birds and balls of paper. */
function* scraps(y: Yard, high: (x: number, z: number) => number, clear: (x: number, z: number, r: number) => boolean): Steps {
  const { kit: k, rnd, main } = y, petals = [RED, YELLOW, BLUE, ROSE];
  for (let i = 0, n = software ? 260 : 560; i < n; i++) {
    if (!(i & 15)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 2 + rnd() ** 2 * 34)), f = y.free(q.x, q.z), h = high(q.x, q.z), kind = rnd(); if (f < 1.8 || !inBook(q.x, q.z, 2) || (s > 1200 && s < 1375 && f > 4) || !clear(q.x, q.z, 1.6) || (q.x > 60 && q.z < -60)) continue;
    // As many throws of the dice as without the wave, so that all else stays where it was, signs too.
    if (inWave(q.x, q.z)) { rnd(); rnd(); if (kind < 0.5 || kind >= 0.86) rnd(); y.taken.push({ x: q.x, z: q.z, r: 1.6 }); continue; }
    k.put(q.x, h - 0.05, q.z, q.turn + Math.PI / 2 + (rnd() - 0.5) * 1.4, 0.9 + rnd() * 0.5);
    if (kind < 0.5) { const p = petals[Math.floor(rnd() * 4)]; k.box(0, 0, 0, 0.14, 1.3, 0.1, { color: NAVY }); for (let e = 0; e < 5; e++) { const a = e * 1.257; k.tri([0, 1.6, 0.08], [Math.cos(a - 0.5) * 0.8, 1.6 + Math.sin(a - 0.5) * 0.8, 0.08], [Math.cos(a + 0.5) * 0.8, 1.6 + Math.sin(a + 0.5) * 0.8, 0.08], { color: p }); k.tri([0, 1.6, 0], [Math.cos(a + 0.5) * 0.8, 1.6 + Math.sin(a + 0.5) * 0.8, 0], [Math.cos(a - 0.5) * 0.8, 1.6 + Math.sin(a - 0.5) * 0.8, 0], { color: p }); } k.box(0, 1.42, 0.06, 0.36, 0.36, 0.14, { color: p === YELLOW ? RED : YELLOW, foot: 1 }); }
    // A bush, a ball of paper that somebody threw away, or a bird with sharp folds.
    else if (kind < 0.72) folded(k, [[0, 0], [1.7, 0], [2.1, 0.8], [1.5, 1.5], [0.9, 1.4], [0.6, 2.1], [0, 2.3]], { color: BLUE }, { color: NAVY }, 0.6);
    else if (kind < 0.86) k.round(0, 0, 0, [[0.5, 0], [1.1, 0.5], [0.8, 1.2], [0, 1.6]], 5, (j, e) => ({ color: (j + e) % 2 ? WHITE : "#d8d2c6", foot: 1 }), { smooth: false });
    else { const w: Paint = { color: petals[Math.floor(rnd() * 4)], foot: 1 }; for (const e of [0, 0.3]) card(k, [[-0.5, 0], [0.5, 0], [1.7, 1.9], [0.6, 1.2], [-0.1, 2.4], [-0.6, 1.2], [-1.9, 1.5]], w, { thick: 0.12, at: [0, 0, e] }); }
    y.taken.push({ x: q.x, z: q.z, r: 1.6 });
  }
}

/** Knights on sticks that hop up and down behind the wall, clouds on strings, and paper planes. */
function* life(y: Yard): Steps {
  const o = new THREE.Object3D(), color = new THREE.Color(), many = (k: Kit, n: number, colors: string[]) => { const m = k.whole(false), all = new THREE.InstancedMesh(m.geometry, m.material as THREE.Material, n); for (let i = 0; i < n; i++) all.setColorAt(i, color.set(colors[i % colors.length])); all.frustumCulled = false; y.extra.push(all); return all; };
  const kn = new Kit(y.light, true); print(kn, y, "card", true); kn.put(0, 0, 0); kn.box(0, -5, 0, 0.35, 6, 0.2, { color: "#e8c48a" }); card(kn, [[-1.5, 0.6], [1.5, 0.6], [1.9, 3.2], [1.1, 3.9], [-1.1, 3.9], [-1.9, 3.2]], { color: "#ffffff" }, { rim: 0.16, thick: 0.25 }); card(kn, [[-1, 4], [1, 4], [1.2, 5.6], [0.6, 6.5], [-0.6, 6.5], [-1.2, 5.6]], { color: "#dfe4ee" }, { rim: 0.16, thick: 0.25 }); card(kn, box(-0.85, 5, 1.7, 0.42), { color: INK }, { thick: 0.45 }); card(kn, [[-0.1, 6.5], [0.5, 6.5], [1.3, 8], [0.1, 8.2]], { color: RED }, { rim: 0.1, thick: 0.2 }); card(kn, [[-2.6, 1.2], [-1.5, 0.4], [-0.5, 1.2], [-0.5, 3], [-2.6, 3]], { color: YELLOW }, { rim: 0.14, thick: 0.3, at: [0, 0, 0.35] }); kn.beam([2, -0.5, 0.3], [2.5, 8.6, 0.3], 0.22, { color: "#e8c48a" });
  const spots: { x: number; z: number; turn: number }[] = []; for (const [s, side] of [[1168, 1], [1176, -1], [1186, 1], [1192, -1], [1380, 1], [1392, 1], [1404, 1], [1530, -1], [1550, -1], [1600, -1], [1790, -1], [1808, -1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 3.4)); if (y.free(q.x, q.z) > 2.4) { spots.push(q); y.taken.push({ x: q.x, z: q.z, r: 3 }); } }
  const knights = many(kn, spots.length, ["#ffffff", SKY, ROSE]); y.moving.push((t) => { spots.forEach((q, i) => { o.position.set(q.x, PAGE + 1 + Math.abs(Math.sin(t * 2.6 + i * 1.7)) * 1.8, q.z); o.rotation.set(0, -q.turn - Math.PI / 2, Math.sin(t * 2.6 + i * 1.7) * 0.1); o.scale.setScalar(1.05); o.updateMatrix(); knights.setMatrixAt(i, o.matrix); }); knights.instanceMatrix.needsUpdate = true; });
  // Clouds hang from strings. Nobody knows what those hang from.
  yield; const cl = new Kit(y.light, true); print(cl, y, "card", true); cl.put(0, 0, 0); card(cl, CLOUD, { color: "#ffffff" }, { rim: 0.3, thick: 0.35, edge: SKY }); for (const x of [-3, 3]) cl.beam([x, 2.5, 0], [x, 42, 0], 0.09, { color: "#8a93b0" });
  const sky: [number, number, number, number][] = [[-90, 52, -262, 2.6], [30, 62, -160, 3], [210, 58, -100, 2.4], [250, 70, 20, 3], [120, 60, 40, 2.4], [-30, 74, 90, 2.8], [-60, 64, -60, 3.4], [-230, 78, 20, 2.6], [-330, 66, -140, 2.6], [-400, 72, 40, 2.4], [330, 64, -200, 2.4], [60, 70, 215, 2.6]], clouds = many(cl, sky.length, ["#ffffff", "#eef4ff"]); y.moving.push((t) => { sky.forEach(([x, h, z, size], i) => { o.position.set(x, h + Math.sin(t * 0.5 + i) * 1.5, z); o.rotation.set(0, (i % 3) * 0.9 + Math.sin(t * 0.3 + i * 2) * 0.25, 0); o.scale.setScalar(size); o.updateMatrix(); clouds.setMatrixAt(i, o.matrix); }); clouds.instanceMatrix.needsUpdate = true; });
  yield; const pl = new Kit(y.light, true); pl.put(0, 0, 0); for (const e of [-1, 1]) { const a: V3 = [4, 0, 0], b: V3 = [-3, 0.5, e * 2.8], d: V3 = [-3, 0.2, e * 0.35], g: V3 = [-3, -1.3, 0], w: Paint = { color: "#ffffff" }, v: Paint = { color: "#cfd6e4" }; pl.tri(a, b, d, w); pl.tri(a, d, b, w); pl.tri(a, d, g, v); pl.tri(a, g, d, v); }
  const planes = many(pl, 6, [WHITE, YELLOW, WHITE, ROSE, WHITE, SKY]); y.moving.push((t) => { for (let i = 0; i < 6; i++) { const r = 60 + i * 17, a = t * (0.32 - i * 0.02) + i * 1.9, x = [150, -20, 60, -250, 200, -120][i], z = [-90, -40, 100, 10, 30, -110][i]; o.position.set(x + Math.cos(a) * r, 26 + i * 4 + Math.sin(a * 2 + i) * 6, z + Math.sin(a) * r * 0.75); o.rotation.set(Math.sin(a * 2) * 0.2 + 0.35, -a - Math.PI / 2, Math.cos(a * 2 + i) * 0.2); o.scale.setScalar(1.5); o.updateMatrix(); planes.setMatrixAt(i, o.matrix); } planes.instanceMatrix.needsUpdate = true; });
}

/** What stands on the desk around the book: a lamp like a sun, a mug full of pencils, coffee, a clock and other books. */
function* desk(y: Yard, c: ReturnType<typeof S>): Steps {
  // The layers of card around the page are in the same shape.
  const k = new Kit(y.light, true); print(k, y, "back", true); const up = (x: number, z: number, turn = 0) => k.put(x, DESK, z, turn), pencil = (a: V3, b: V3, r: number, color: string) => { const at = (t: number): V3 => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; k.beam(at(0), at(0.84), r * 2, { color }); k.beam(at(0.84), at(0.94), r * 1.35, { color: "#f0cf9a" }); k.beam(at(0.94), at(1), r * 0.6, { color: INK }); };
  // The lamp, seen from the last page.
  up(-660, -120); k.round(0, 0, 0, [[70, 0], [70, 10], [12, 18]], 20, { color: RED }); k.beam([0, 14, 0], [-60, 190, -20], 11, { color: INK }); k.beam([-60, 190, -20], [40, 300, 10], 11, { color: INK }); k.ball(-60, 190, -20, 13, { color: YELLOW }, 1, 1); k.round(52, 212, 14, [[84, 0], [74, 26], [40, 74], [16, 94], [0, 96]], 24, { color: RED, foot: 0.9 }); k.round(52, 211, 14, [[0, 6], [82, 0]], 24, { color: "#fff3c4", glow: 2.4 }); k.ball(52, 214, 14, 34, { color: "#fff6d8", glow: 3 }, 0.8, 1);
  // Pencils in a mug behind the forest.
  yield; up(420, 500); k.round(0, 0, 0, [[62, 0], [66, 120], [60, 121], [58, 20]], 22, { color: BLUE, foot: 0.85 }); k.round(0, 40, 0, [[64.4, 0], [66.2, 34]], 22, { color: WHITE }); pencil([-10, 20, 0], [-60, 330, -30], 9, YELLOW); pencil([14, 20, 10], [48, 300, 20], 9, RED); pencil([0, 20, -20], [10, 360, -46], 9, "#6aa9ee"); pencil([20, 20, -20], [80, 270, -50], 8, WHITE);
  // Books at the end of the first straight, with coffee on top, and a stain of it on the page.
  yield; up(760, -200, 0.12); let h = 0; for (const [w, t, d, color, title] of [[230, 46, 330, BLUE, 0], [210, 38, 300, YELLOW, 1], [190, 50, 280, RED, 2]] as const) { k.box(0, h, 0, w, t, d, { color, foot: 0.9 }); k.box(4, h + 5, 0, w + 0.5, t - 10, d - 14, { color: "#efe6d2", foot: 1 }); k.quad([-w / 2 - 0.6, h + 5, -d * 0.36], [-w / 2 - 0.6, h + 5, d * 0.36], [-w / 2 - 0.6, h + t - 5, d * 0.36], [-w / 2 - 0.6, h + t - 5, -d * 0.36], { color: "#ffffff", cell: [c.title, paper().cells.soup, paper().cells.moo][title], glow: 0.15 }); h += t; }
  k.round(-20, h, 40, [[38, 0], [46, 62], [41, 62], [38, 50], [0, 50.5]], 20, (j) => ({ color: j === 3 ? "#7a4a2a" : WHITE, foot: 0.9 })); for (let i = 0; i < 6; i++) { const a = -0.9 + (i / 6) * 3.6 + 1.2, b = a + 0.62; k.beam([-20, h + 32 + Math.cos(a) * 19, 82 + Math.sin(a) * 19], [-20, h + 32 + Math.cos(b) * 19, 82 + Math.sin(b) * 19], 8, { color: WHITE }); }
  // An alarm clock beyond the castle, always at one second to go.
  yield; up(-790, 200, -Math.PI / 2 + 0.12); for (const e of [-1, 1]) { k.beam([e * 60, 0, 0], [e * 40, 50, 0], 14, { color: INK }); k.ball(e * 62, 226, 0, 34, { color: YELLOW }, 0.75, 1); } k.beam([0, 220, 0], [0, 262, 0], 9, { color: INK }); k.box(0, 258, 0, 30, 10, 14, { color: INK });
  for (const [r, z, color, glow] of [[104, 0, RED, 0], [90, 3, WHITE, 0.25]] as const) { card(k, arc(0, 126, r, 0, 345, 23), { color, glow }, { thick: 50 + z * 2 }); } for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.2832; k.box(Math.sin(a) * 76, 122 + Math.cos(a) * 76, 29, i % 3 ? 5 : 9, i % 3 ? 8 : 14, 2, { color: INK, foot: 1 }); } k.beam([0, 126, 31], [-28, 160, 31], 9, { color: INK }, 5); k.beam([0, 126, 32], [-5, 192, 32], 6, { color: INK }, 5); k.ball(0, 126, 32, 7, { color: RED }, 1, 1);
  // A ruler, a rubber and scissors in the far north, behind the title.
  yield; up(-160, -520, 0.08); k.box(0, 0, 0, 560, 7, 62, { color: YELLOW }); for (let i = 0; i < 28; i++) k.box(-270 + i * 20, 7, 31 - (i % 5 ? 8 : 14), 2.4, 0.6, i % 5 ? 14 : 26, { color: INK, foot: 1 }); up(210, -440, -0.3); k.box(0, 0, 0, 110, 40, 60, { color: ROSE }); k.box(20, -0.5, 0, 72, 42, 62, { color: BLUE }); up(-330, 470, 0.5); pencil([-160, 10, 0], [190, 10, 0], 11, RED);
  // What the book was made with, on the side of the desk where there is room for it: glue, a pot with scissors and paint brushes, and a pile of coloured paper.
  if (!software) {
    yield; up(448, 188); k.round(0, 0, 0, [[24, 0], [24, 8], [22, 10], [22, 92], [24, 94], [24, 100], [15, 101], [15, 116], [0, 117]], 20, (j) => ({ color: j < 2 || j === 4 || j === 5 ? RED : j > 5 ? WHITE : YELLOW, foot: 0.9 })); k.round(0, 34, 0, [[22.6, 0], [22.6, 34]], 20, { color: WHITE });
    up(506, 44, -Math.PI / 2); k.round(0, 0, 0, [[36, 0], [40, 66], [35, 66], [33, 8]], 20, { color: "#2f9a86", foot: 0.85 });
    k.round(0, 30, 0, [[37.6, 0], [39, 20]], 20, { color: BUTTER });
    // Scissors, open: two blades that cross at a screw, and a handle with a hole for each.
    for (const [e, ink] of [[-1, RED], [1, BLUE]] as const) { const blade: P2[] = [[-e * 4 - 8, 96], [-e * 4 + 8, 96], [-e * 34, 168]]; card(k, e < 0 ? blade : [blade[1], blade[0], blade[2]].reverse() as P2[], { color: "#dfe6f2" }, { thick: 3, edge: "#8a93b0", at: [0, 0, e * 2] }); k.beam([-e * 2, 98, e * 2], [e * 19, 62, e * 2], 11, { color: ink }, 6); const ring = arc(e * 29, 52, 14, 0, 360, 14, 1.2); for (let i = 0; i < 14; i++) k.beam([ring[i][0], ring[i][1] + 14, e * 2], [ring[i + 1][0], ring[i + 1][1] + 14, e * 2], 8, { color: ink }, 6); }
    k.ball(0, 97, 4, 5, { color: INK }, 1, 0);
    up(436, -95, 0.3); [RED, YELLOW, SKY, ROSE, WHITE, BLUE, BUTTER, NAVY].forEach((color, i) => { const s = Math.sin(i * 2.3) * 9; k.box(s, i * 4.2, -s, 110, 4, 90, { color, foot: 0.85 }); }); card(k, [[-30, 0], [30, 0], [30, 34], [10, 52], [-4, 34], [-18, 50], [-30, 30]], { color: YELLOW }, { rim: 3, thick: 3, at: [0, 34, 0] });
  }
  yield* horizon(y, k, PAGE, inBook, BOOK);
  y.extra.push(...k.meshes(false));
}

/** What the first page plays: notes and drums that stand up out of the paper beside the first straight, all of them well away from the road. */
function orchestra(y: Yard, high: (x: number, z: number) => number, clear: (x: number, z: number, r: number) => boolean): void {
  const { kit: k } = y, tilted = (x: number, h: number, r: number): P2[] => arc(0, 0, r, 0, 360, 16, 0.72).slice(0, 16).map(([a, b]) => [x + a * 0.94 - b * 0.34, h + b * 0.94 + a * 0.34]), bar = (x: number, h: number, w: number, tall: number, lean = 0): P2[] => [[x, h], [x + w, h + lean], [x + w, h + tall + lean], [x, h + tall]];
  const note = (color: string, two: boolean, size: number) => {
    const o = { rim: 0.28 * size, thick: 0.9 }, q: Paint = { color }, S = (p: P2[]): P2[] => p.map(([a, b]) => [a * size, b * size]);
    for (const x of two ? [0, 4.6] : [0]) { card(k, S(tilted(x, 1.7, 1.75)), q, o); card(k, S(bar(x + 1.05, 1.9, 0.62, 7 + x * 0.16)), q, { ...o, at: [0, 0, 0.12] }); }
    if (two) for (const h of [7.6, 5.9]) card(k, S(bar(1.05, h, 5.2, 1.15, 0.8)), q, { ...o, at: [0, 0, 0.24] }); else card(k, S([[1.6, 8.9], [1.6, 7.1], [3.6, 5.9], [4.3, 4.2], [4.9, 5.8], [3.9, 7.5]]), q, { ...o, at: [0, 0, 0.24] });
  };
  const drum = (a: string, b: string) => { const R = 3.6, N = 20; k.round(0, 0, 0, [[R, 0], [R, 4.6]], N, { color: a, foot: 0.8 }); for (const h of [0, 4.2]) k.round(0, h, 0, [[R + 0.25, 0], [R + 0.25, 0.7]], N, { color: b }); k.round(0, 4.85, 0, [[R, 0], [0, 0.05]], N, { color: WHITE }); for (let i = 0; i < 10; i++) { const p = (g: number, h: number): V3 => [Math.cos(g * 0.6283) * (R + 0.12), h, Math.sin(g * 0.6283) * (R + 0.12)]; k.beam(p(i, 0.7), p(i + 0.5, 4.2), 0.24, { color: WHITE }); k.beam(p(i + 0.5, 4.2), p(i + 1, 0.7), 0.24, { color: WHITE }); } for (const e of [-1, 1]) { k.beam([e * 0.4, 5.1, 0.6], [e * 3, 8.4, -0.8], 0.3, { color: BUTTER }); k.ball(e * 0.4, 5.25, 0.6, 0.5, { color: BUTTER }, 1, 1); } };
  const PLAY: [number, number, number, () => void][] = [[74, 1, 8, () => note(RED, true, 1)], [92, 1, 15, () => note(BLUE, false, 1.35)], [108, 1, 7.5, () => drum(BLUE, YELLOW)], [124, 1, 13, () => note(YELLOW, true, 1.2)], [142, 1, 7.5, () => note(NAVY, false, 1)], [160, 1, 13, () => drum(RED, BUTTER)], [178, 1, 8, () => note(ROSE, true, 1)], [198, 1, 12, () => note(RED, false, 1.3)], [184, -1, 9, () => note(BLUE, true, 1.1)], [204, -1, 9, () => drum(YELLOW, RED)]];
  for (const [s, side, off, make] of PLAY) { const q = y.at(s, side * (y.wall(s, side) + off)); if (y.free(q.x, q.z) < 5 || !clear(q.x, q.z, 3)) continue; k.put(q.x, high(q.x, q.z), q.z, q.turn + Math.PI / 2 + side * 0.4); make(); y.taken.push({ x: q.x, z: q.z, r: 5 }); }
}

function* build(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, main } = y, c = S(), all = paper().cells, clear = (x: number, z: number, r: number) => y.taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r);
  print(y.kit, y, "card");
  yield* page(y, high); yield; curl(y); yield* desk(y, c);
  yield; y.stand(-50, 1, 60, { rows: 7, roof: RED, board: all.start, color: NAVY, seats: [RED, YELLOW, BLUE] }); yield; y.stand(26, 1, 36, { rows: 6, roof: YELLOW, color: NAVY, seats: [BLUE, WHITE, RED] }); yield; y.stand(1430, 1, 24, { rows: 5, roof: BLUE, color: NAVY, seats: [RED, YELLOW, WHITE] }); yield; y.stand(1770, 1, 36, { rows: 6, roof: RED, color: NAVY, seats: [YELLOW, BLUE, WHITE] }); yield; y.stand(2110, -1, 48, { rows: 6, roof: YELLOW, color: NAVY, seats: [BLUE, RED, WHITE] });
  // The title, one word after the other along the start.
  yield; for (const [text, s, off, ink] of [["ONCE", 34, 15, RED], ["UPON", 78, 17, BLUE], ["A", 122, 16, YELLOW], ["TIME", 146, 14, RED]] as const) { const q = y.at(s, -(y.wall(s, -1) + off + text.length * 7.6)); k.put(q.x, PAGE, q.z, q.turn + Math.PI / 2 - 0.45); word(k, text, 13.5, [ink]); y.taken.push({ x: q.x + 10, z: q.z + 12, r: 24 }); }
  if (!software) { yield; orchestra(y, high, clear); }
  yield* sea(y, c); yield* paperWave(y); pencil(y, PAGE); pagesOfRoad(y); yield; const now = turning(y); castle(y, c, now); yield; dragon(y, now); yield* lastPage(y, c); yield* life(y); yield* village(y, high, clear); yield* forest(y, high, clear, c); yield* scraps(y, high, clear);
  birds(y, [[-40, 26, -40], [150, 30, 20], [-240, 34, -60], [60, 38, 130]]);

  // Every fold has a dotted line, as in a book with things to cut out, and two flags where it ends.
  yield; for (const j of y.t.jumps) { const p = y.t.paths[j.path]; for (const [s, paint] of [[j.s - j.long, WHITE], [j.s - 1.2, YELLOW]] as const) { const half = p.half[nearest(p, s)] - 0.6; for (let lat = -half; lat < half - 0.8; lat += 2) { const a = y.at(s - 0.4, lat, 0.07, p), b = y.at(s + 0.4, lat, 0.07, p), d = y.at(s + 0.4, lat + 1.1, 0.07, p), e = y.at(s - 0.4, lat + 1.1, 0.07, p); k.put(a.x, 0, a.z); const o = (v: { x: number; y: number; z: number }): V3 => [v.x - a.x, v.y, v.z - a.z]; k.quad(o(e), o(d), o(b), o(a), { color: paint, glow: 0.3 }); } }
    if (!j.path) for (const side of [-1, 1]) { const q = y.at(j.s, side * (y.wall(j.s, side) + 0.7)); k.put(q.x, q.y, q.z, q.turn + Math.PI / 2); k.pole(0, -1.5, 0, 0.12, 6, { color: INK }, 5); card(k, side > 0 ? [[0, 2.8], [2.6, 3.6], [0, 4.4]] : [[0, 4.4], [-2.6, 3.6], [0, 2.8]], { color: side > 0 ? RED : YELLOW }, { rim: 0.12, thick: 0.14 }); } }
  // The ribbon: red, with a yellow line along both edges.
  yield; const cut = y.t.paths[1], jump = y.t.jumps.find((j) => j.path)!; for (const [from, to] of [[48, jump.s - 0.5], [jump.s + jump.hole + 1, cut.length - 50]]) sweep(k, cut, from, to, 4, () => [[-3.4, 0.09], [-2.7, 0.09], [2.7, 0.09], [3.4, 0.09]], (_, j) => ({ color: j === 1 ? RED : YELLOW }));
  y.way(1, c.spoiler, { color: YELLOW, high: 5.2, glow: 0.7 });
  yield; y.arch(232, c.sea, { high: 7.6, tall: 2, color: NAVY, glow: 0.35 }); y.arch(664, c.forest, { high: 7.6, tall: 2, color: NAVY, glow: 0.35 }); y.arch(1500, all.crumble, { high: 7.4, color: NAVY, glow: 0.35 });
  yield; for (const [s, side, cell] of [[60, -1, c.mind], [430, -1, c.turn], [574, 1, c.mind], [630, 1, c.turn], [790, 1, c.spoilers], [948, 1, c.mind], [1384, -1, c.turn], [1540, 1, c.mind], [1614, 1, c.up], [1760, -1, c.pull], [1322, 1, c.dragon], [150, 1, c.once], [2000, -1, c.turn]] as const) y.sign(s, side, cell, { w: 7.2, up: 1.5, off: 1.5, glow: 0.3, pole: INK });
  yield; for (const [s, side] of [[668, -1], [1400, -1], [1640, 1]] as const) y.brake(s, side);
  // Strings of bulbs over the start and before the line.
  yield; for (const [from, to] of [[-120, -30], [30, 90]]) for (let s = from, i = 0; s <= to; s += 22, i++) { const a = y.at(s, -y.wall(s, -1) - 0.7, 7.4), b = y.at(s, y.wall(s, 1) + 0.7, 7.4); string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 1.3, [RED, YELLOW, BLUE], 1.5, 0.2); for (const q of [a, b]) { k.put(q.x, q.y - 7.8, q.z); k.pole(0, 0, 0, 0.12, 8, { color: i % 2 ? RED : WHITE }, 5); } }
  // The mark that a cup of coffee left on the last page.
  yield; k.put(-262, PAGE + 0.22, 26); for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.2832, b = ((i + 1) / 40) * 6.2832, r = 21 + Math.sin(i * 1.7) * 0.4, w = 2.4 + Math.sin(i * 0.9) * 1.1; if (i > 33 && i < 37) continue; k.quad([Math.cos(b) * r, 0, Math.sin(b) * r], [Math.cos(a) * r, 0, Math.sin(a) * r], [Math.cos(a) * (r + w), 0, Math.sin(a) * (r + w)], [Math.cos(b) * (r + w), 0, Math.sin(b) * (r + w)], { color: "#b98a58" }); }
  yield; for (let i = 0; i < 160; i++) { const s = main.length - 120 + y.rnd() * 330, side = y.rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 2 + y.rnd() * 3)); if (clear(q.x, q.z, 0.6)) y.people.add(q.x, high(q.x, q.z), q.z, 0.95 + y.rnd() * 0.2); }
}

const LOOK = { power: 3.1, fill: 1.35, from: [-0.5, 0.95, 0.42] as [number, number, number], key: "#fff6e2", sky: "#e6eeff", ground: "#d9c8a8", top: "#73aeee", mid: "#b9d8f6", horizon: "#fff1d8", low: "#e3c9a0", clouds: 0, stars: 0, haze: "#fbecd2", hazeFrom: 260, hazeTo: 1900 };

export const popup: Site = {
  look: () => ({ mood: "day", grain: 0, light: { below: "none", look: LOOK }, air: 0.95, wet: 0, gate: { glow: 0.45, color: NAVY, lamp: "#fff0c0" }, fence: INK, tyres: [RED, WHITE],
    road: { style: 0, road: "#5c6a9e", kerb: [RED, WHITE], line: "#fffaf0", ground: { tarmac: "#8f9cc8", grass: "#6f9a4a", sand: "#e0c690", snow: "#f4f0e6" }, wall: { tall: 1, color: WHITE, cap: RED, back: "#d9cfba", boards: 0.4 }, deck: { color: "#efe5cf", leg: WHITE, every: 18 }, sign: paper().cells.turn } }),
  plan: (t) => { const high = pageOf(t); return { ground: high, build: (y) => build(y, high) }; },
};

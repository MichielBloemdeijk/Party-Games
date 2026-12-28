import * as THREE from "three";
import { G, mat, mix, put, shade, soft, some, turned } from "./shapes.ts";

/** Draws something of at most one square at the origin. +z is the front, and `n` makes every one a bit different. */
export type Piece = (g: THREE.Object3D, n: number, c: Tones) => void;
/** The colours of a room, for what stands in it. */
export interface Tones { wood: string; cloth: string; accent: string }
/** Lamps that stand on furniture: where, relative to the middle of the square. */
export interface Lit { up: number; color: string; reach: number; power: number }

const H = Math.PI / 2, GOLD = { metal: 0.75, rough: 0.28 }, IRON = { metal: 0.6, rough: 0.4 };
const brass = () => mat("#e0ae4e", GOLD), pick = <T>(n: number, list: readonly T[]): T => list[Math.floor(some(n) * list.length)];
const BOOKS = ["#a33b3f", "#2f5d7c", "#c39a3f", "#3d6b4c", "#6b4a7a", "#b7653a", "#d8cdb4", "#28324f"];

function legs(g: THREE.Object3D, m: THREE.Material, w: number, h: number, d: number, r = 0.035): void { for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, turned([[r * 0.7, 0], [r * 1.1, h * 0.12], [r * 0.7, h * 0.3], [r * 1.35, h * 0.7], [r, h * 0.86], [r * 1.5, h]], 10), m, x * w / 2, 0, z * d / 2); }
/** A lamp with a green or cream shade, as on the desk of a banker. */
function deskLamp(g: THREE.Object3D, x: number, y: number, z: number, c = "#2f8f5f"): void {
  put(g, G.tube, brass(), x, y + 0.02, z, [0.09, 0.03, 0.09]); put(g, G.tube, brass(), x, y + 0.14, z, [0.014, 0.24, 0.014]);
  put(g, soft(0.3, 0.1, 0.15, 0.05), mat(c, { glow: 0.55, rough: 0.25 }), x, y + 0.27, z); put(g, G.ball, mat("#fff1c4", { glow: 3.2 }), x, y + 0.22, z, [0.11, 0.025, 0.055]);
}
function books(g: THREE.Object3D, x: number, y: number, z: number, wide: number, n: number, high = 0.24): void {
  for (let u = 0, i = 0; u < wide - 0.03; i++) { const w = 0.035 + some(n + i) * 0.04, h = high * (0.72 + some(n + i * 3) * 0.28); if (some(n + i * 7) > 0.08) put(g, G.box, mat(BOOKS[Math.floor(some(n + i * 5) * BOOKS.length)], { rough: 0.8 }), x - wide / 2 + u + w / 2, y + h / 2, z, [w * 0.94, h, 0.17], [0, 0, some(n + i * 11) > 0.92 ? 0.14 : 0]); u += w; }
}

export const LOW: Record<string, Piece> = {
  desk: (g, n, c) => {
    const w = mat(c.wood, { rough: 0.42 }), d = mat(shade(c.wood, -0.07), { rough: 0.5 });
    put(g, G.box, w, 0, 0.68, 0, [0.98, 0.07, 0.8]); put(g, G.box, mat(c.cloth, { rough: 0.95 }), 0, 0.717, 0.04, [0.62, 0.012, 0.44]);
    for (const s of [-1, 1]) { put(g, G.box, d, s * 0.34, 0.34, 0, [0.28, 0.62, 0.7]); for (let i = 0; i < 3; i++) { put(g, G.box, w, s * 0.34, 0.16 + i * 0.19, 0.355, [0.23, 0.16, 0.03]); put(g, G.ball, brass(), s * 0.34, 0.16 + i * 0.19, 0.38, 0.018); } }
    deskLamp(g, -0.32, 0.71, -0.2, n % 2 ? "#2f8f5f" : "#c8553d");
    put(g, G.box, mat("#f3ecda", { rough: 0.9 }), 0.03, 0.73, 0.08, [0.2, 0.012, 0.27], [0, 0.2, 0]); put(g, G.box, mat("#f8f4e8", { rough: 0.9 }), 0.26, 0.735, -0.04, [0.2, 0.03, 0.27], [0, -0.3, 0]); put(g, G.tube, mat("#f5f0e4"), 0.36, 0.76, 0.22, [0.04, 0.08, 0.04]);
  },
  computer: (g, _n, c) => {
    put(g, G.box, mat(c.wood, { rough: 0.5 }), 0, 0.68, 0, [0.98, 0.06, 0.76]); for (const s of [-1, 1]) put(g, G.box, mat("#3b4150", IRON), s * 0.42, 0.33, 0, [0.07, 0.66, 0.66]); put(g, G.box, mat("#343a49", IRON), 0, 0.42, -0.3, [0.8, 0.4, 0.04]);
    for (const [x, a] of [[-0.24, 0.25], [0.24, -0.25]] as const) { put(g, G.box, mat("#1d2230", { rough: 0.3 }), x, 0.98, -0.14, [0.46, 0.34, 0.04], [-0.06, a, 0]); put(g, G.box, mat("#4fc3e8", { glow: 1.3 }), x + a * 0.07, 0.98, -0.113, [0.4, 0.28, 0.012], [-0.06, a, 0]); put(g, G.box, mat("#c7f3ff", { glow: 1.8 }), x + a * 0.075 - 0.05, 1.03, -0.104, [0.22, 0.02, 0.012], [-0.06, a, 0]); put(g, G.tube, mat("#2b3040"), x, 0.76, -0.15, [0.03, 0.14, 0.03]); }
    put(g, G.box, mat("#d9dde6"), 0, 0.725, 0.16, [0.46, 0.025, 0.16]); put(g, G.tube, mat("#e2564a"), 0.4, 0.76, 0.12, [0.04, 0.09, 0.04]);
  },
  table: (g, n, c) => {
    // A cloth that hangs in folds, plates and a candle.
    put(g, turned([[0.44, 0.1], [0.42, 0.35], [0.415, 0.62], [0.4, 0.665], [0.34, 0.69], [0, 0.69]], 26), mat("#f2ead9", { rough: 0.95 }), 0, 0, 0); for (let i = 0; i < 9; i++) put(g, G.ball, mat("#e7dcc6", { rough: 0.95 }), Math.cos(i * 0.698) * 0.41, 0.32, Math.sin(i * 0.698) * 0.41, [0.06, 0.26, 0.06]);
    put(g, turned([[0.3, 0.69], [0.31, 0.7], [0, 0.7]], 26), mat(c.cloth, { rough: 0.9 }), 0, 0.003, 0);
    for (let i = 0; i < 3; i++) { const a = i * 2.09 + n; put(g, turned([[0.07, 0], [0.11, 0.015], [0.115, 0.022], [0, 0.016]], 18), mat("#ffffff", { rough: 0.2 }), Math.cos(a) * 0.24, 0.705, Math.sin(a) * 0.24); put(g, turned([[0.035, 0], [0.006, 0.01], [0.006, 0.07], [0.035, 0.1], [0.032, 0.15], [0.03, 0.15], [0, 0.09]], 12), mat("#e9f6ff", { rough: 0.05, metal: 0.2 }), Math.cos(a + 0.5) * 0.3, 0.7, Math.sin(a + 0.5) * 0.3); }
    put(g, G.tube, brass(), 0, 0.72, 0, [0.06, 0.03, 0.06]); put(g, G.tube, mat("#fff8e6"), 0, 0.82, 0, [0.022, 0.18, 0.022]); put(g, G.ball, mat("#ffca6a", { glow: 4 }), 0, 0.94, 0, [0.02, 0.04, 0.02]);
  },
  chair: (g, _n, c) => {
    const m = mat(c.cloth, { rough: 0.9 }), k = mat(shade(c.cloth, 0.06), { rough: 0.92 });
    put(g, soft(0.84, 0.28, 0.78, 0.1), m, 0, 0.26, 0); put(g, soft(0.6, 0.17, 0.6, 0.07), k, 0, 0.43, 0.06); put(g, soft(0.84, 0.72, 0.24, 0.11), m, 0, 0.6, -0.3, 1, [-0.1, 0, 0]);
    for (const s of [-1, 1]) { put(g, soft(0.2, 0.34, 0.74, 0.09), m, s * 0.36, 0.46, 0.02); put(g, G.tube, brass(), s * 0.36, 0.52, 0.392, [0.055, 0.012, 0.055], [H, 0, 0]); for (const z of [-0.3, 0.32]) put(g, G.tube, mat("#3a2519"), s * 0.34, 0.06, z, [0.035, 0.13, 0.035]); }
    for (let i = 0; i < 5; i++) put(g, G.ball, brass(), -0.24 + (i % 3) * 0.24 + (i > 2 ? 0.12 : 0), i > 2 ? 0.66 : 0.8, -0.175 - (i > 2 ? -0.02 : 0.0), 0.016);
    put(g, soft(0.32, 0.3, 0.12, 0.05), mat(c.accent, { rough: 0.95 }), 0.1, 0.62, -0.1, 1, [-0.3, 0, 0.3]);
  },
  chest: (g, n, c) => {
    const w = mat(c.wood, { rough: 0.38 });
    put(g, G.box, w, 0, 0.42, 0, [0.96, 0.62, 0.62]); put(g, G.box, mat("#efe9df", { rough: 0.18 }), 0, 0.755, 0, [1.0, 0.05, 0.68]); legs(g, w, 0.84, 0.12, 0.5, 0.04);
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { put(g, G.box, mat(shade(c.wood, 0.05), { rough: 0.38 }), s * 0.235, 0.22 + i * 0.2, 0.312, [0.43, 0.17, 0.03]); put(g, G.ball, brass(), s * 0.235, 0.22 + i * 0.2, 0.335, 0.02); }
    if (some(n) < 0.5) { put(g, turned([[0.08, 0], [0.13, 0.1], [0.11, 0.2], [0.05, 0.28], [0.07, 0.33], [0.06, 0.33], [0.03, 0.28]], 16), mat(c.accent, { rough: 0.2 }), -0.22, 0.78, 0); for (let i = 0; i < 6; i++) put(g, G.low, mat(pick(n + i, ["#ff8fa3", "#ffd166", "#ffffff", "#e2564a"]), { rough: 0.9 }), -0.22 + Math.cos(i * 1.7) * 0.1, 1.2 + (i % 3) * 0.05, Math.sin(i * 1.7) * 0.1, 0.055); put(g, G.low, mat("#3f8f57"), -0.22, 1.14, 0, [0.12, 0.08, 0.12]); }
    else tableLamp(g, -0.2, 0.78, 0);
    put(g, G.box, brass(), 0.26, 0.87, -0.02, [0.2, 0.2, 0.03], [-0.2, -0.2, 0]); put(g, G.box, mat("#9fc4d8"), 0.258, 0.872, -0.002, [0.15, 0.15, 0.015], [-0.2, -0.2, 0]);
  },
  case: (g, n, c) => {
    // A glass case with something small and very expensive.
    put(g, G.box, mat(shade(c.wood, -0.06), { rough: 0.4 }), 0, 0.3, 0, [0.78, 0.6, 0.78]); put(g, G.box, brass(), 0, 0.615, 0, [0.84, 0.03, 0.84]); put(g, soft(0.56, 0.08, 0.56, 0.035), mat(c.cloth, { rough: 0.98 }), 0, 0.66, 0);
    const k = Math.floor(some(n + 2) * 4);
    if (k === 0) { put(g, G.low, mat("#6ff0c8", { glow: 0.7, rough: 0.05 }), 0, 0.83, 0, [0.12, 0.14, 0.12]); put(g, G.thin, brass(), 0, 0.73, 0, 0.1); }
    else if (k === 1) { put(g, turned([[0.05, 0], [0.02, 0.05], [0.1, 0.12], [0.14, 0.24], [0.12, 0.25], [0.08, 0.14], [0, 0.1]], 18), brass(), 0, 0.7, 0); }
    else if (k === 2) { put(g, G.tube, mat("#d9b36a", { rough: 0.8 }), 0, 0.72, 0, [0.03, 0.4, 0.03], [0, 0, H]); put(g, G.box, mat("#f0e2b8", { rough: 0.95 }), 0, 0.73, 0.02, [0.34, 0.014, 0.24]); }
    else { put(g, G.ball, mat("#e8e2d2", { rough: 0.7 }), 0, 0.83, 0, [0.12, 0.13, 0.14]); for (const s of [-1, 1]) put(g, G.ball, mat("#2b2530"), s * 0.045, 0.84, 0.115, 0.03); put(g, G.box, mat("#e8e2d2", { rough: 0.7 }), 0, 0.74, 0.07, [0.11, 0.06, 0.1]); }
    put(g, G.box, mat("#cfeaf6", { clear: 1, rough: 0.04 }), 0, 0.88, 0, [0.7, 0.52, 0.7]); for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, G.box, brass(), x * 0.35, 0.88, z * 0.35, [0.025, 0.52, 0.025]); put(g, G.box, brass(), 0, 1.15, 0, [0.74, 0.025, 0.74]);
  },
  crate: (g, n) => {
    const w = mat("#b5834a", { rough: 0.8 }), d = mat("#8c6034", { rough: 0.8 }), t = (some(n) - 0.5) * 0.3, b = new THREE.Group();
    put(b, G.box, w, 0, 0.34, 0, [0.76, 0.66, 0.76]); for (const s of [-1, 1]) { for (const y of [0.06, 0.62]) { put(b, G.box, d, 0, y, s * 0.385, [0.82, 0.1, 0.04]); put(b, G.box, d, s * 0.385, y, 0, [0.04, 0.1, 0.82]); } put(b, G.box, d, s * 0.35, 0.34, 0.385, [0.1, 0.6, 0.04]); put(b, G.box, d, s * 0.35, 0.34, -0.385, [0.1, 0.6, 0.04]); put(b, G.box, d, s * 0.385, 0.34, 0, [0.045, 0.8, 0.09], [s * 0.78, 0, 0]); } put(b, G.box, d, 0, 0.34, 0.385, [0.09, 0.8, 0.045], [0, 0, 0.78]);
    put(b, G.box, mat("#e7c98f", { rough: 0.95 }), 0.05, 0.71, 0, [0.5, 0.06, 0.46], [0, 0.5, 0]); b.rotation.y = t; g.add(b);
    if (some(n + 5) < 0.5) { const e = new THREE.Group(); put(e, G.box, w, 0, 0.2, 0, [0.42, 0.4, 0.42]); put(e, G.box, d, 0, 0.36, 0, [0.46, 0.07, 0.46]); e.position.set(0.08, 0.7, -0.05); e.rotation.y = 0.5 + t; g.add(e); }
  },
  planter: (g, n, c) => { put(g, G.box, mat(shade(c.wood, -0.02), { rough: 0.6 }), 0, 0.24, 0, [0.94, 0.48, 0.6]); put(g, G.box, brass(), 0, 0.44, 0, [0.98, 0.05, 0.64]); for (let i = 0; i < 14; i++) put(g, G.low, mat(pick(n + i, ["#2f7a50", "#3f9160", "#57ac66", "#2a6a55"]), { rough: 0.85 }), -0.38 + (i % 7) * 0.127, 0.6 + some(n + i * 3) * 0.16, (some(n + i) - 0.5) * 0.36, 0.13 + some(i) * 0.06); for (let i = 0; i < 5; i++) put(g, G.ball, mat(c.accent, { rough: 0.8 }), -0.34 + i * 0.17, 0.84, (some(n + i * 9) - 0.5) * 0.3, 0.05); },
  stove: (g) => { put(g, G.box, mat("#f1ece0", { rough: 0.3 }), 0, 0.42, 0, [0.96, 0.84, 0.74]); put(g, G.box, mat("#23262f", { rough: 0.25 }), 0, 0.86, 0, [0.98, 0.04, 0.76]); put(g, G.box, mat("#2b2f3a", { rough: 0.15 }), 0, 0.4, 0.375, [0.7, 0.4, 0.03]); put(g, G.box, mat("#ff9a4a", { glow: 0.9 }), 0, 0.38, 0.39, [0.56, 0.22, 0.012]); put(g, G.tube, brass(), 0, 0.66, 0.41, [0.02, 0.7, 0.02], [0, 0, H]); for (const s of [-1, 1]) { put(g, G.thin, mat("#4a4f5c", IRON), s * 0.24, 0.885, -0.02, 0.15); for (let i = 0; i < 2; i++) put(g, G.tube, brass(), s * (0.18 + i * 0.16), 0.78, 0.385, [0.035, 0.04, 0.035], [H, 0, 0]); } put(g, turned([[0.14, 0], [0.18, 0.06], [0.17, 0.2], [0.18, 0.21], [0, 0.2]], 18), mat("#c8553d", { rough: 0.25 }), 0.24, 0.9, -0.02); put(g, G.ball, mat("#f0d08a"), 0.24, 1.1, -0.02, [0.13, 0.05, 0.13]); put(g, turned([[0.12, 0], [0.13, 0.12], [0, 0.12]], 18), mat("#aeb6c6", { metal: 0.8, rough: 0.2 }), -0.24, 0.9, -0.02); },
  counter: (g, _n, c) => { put(g, G.box, mat(shade(c.wood, -0.03), { rough: 0.4 }), 0, 0.42, 0, [1, 0.84, 0.66]); put(g, G.box, mat("#e9e4da", { rough: 0.12 }), 0, 0.87, 0.02, [1.02, 0.06, 0.78]); for (const s of [-1, 0, 1]) put(g, G.box, mat(shade(c.wood, 0.05), { rough: 0.4 }), s * 0.32, 0.42, 0.335, [0.27, 0.6, 0.03]); put(g, turned([[0.09, 0], [0.09, 0.02], [0.075, 0.05], [0.03, 0.085], [0, 0.09]], 18), brass(), 0.28, 0.9, 0.12); put(g, G.ball, brass(), 0.28, 1.0, 0.12, 0.018); put(g, G.box, mat("#f6f1e6"), -0.2, 0.91, 0.05, [0.24, 0.03, 0.3], [0, 0.3, 0]); },
  gold: (g, n) => { put(g, G.box, mat("#8a6238", { rough: 0.85 }), 0, 0.06, 0, [0.9, 0.12, 0.9]); for (let y = 0; y < 4; y++) for (let i = 0; i < 9 - y * 2; i++) { const flip = y % 2, k = 3 - Math.floor(y / 2); put(g, G.box, mat("#ffc83d", { metal: 0.85, rough: 0.22, glow: 0.12 }), flip ? -0.25 + (i % k) * 0.27 : -0.27 + Math.floor(i / 3) * 0.27, 0.18 + y * 0.115, flip ? -0.27 + Math.floor(i / k) * 0.27 : -0.27 + (i % 3) * 0.27, flip ? [0.12, 0.1, 0.25] : [0.25, 0.1, 0.12]); } void n; },
  bed: (g, _n, c) => { put(g, G.box, mat(c.wood, { rough: 0.45 }), 0, 0.2, 0, [0.96, 0.24, 0.96]); put(g, soft(0.94, 0.24, 0.94, 0.09), mat("#f6f0e4", { rough: 0.95 }), 0, 0.42, 0); put(g, soft(0.98, 0.18, 0.62, 0.08), mat(c.cloth, { rough: 0.95 }), 0, 0.49, 0.18); put(g, soft(0.62, 0.16, 0.28, 0.07), mat("#ffffff", { rough: 0.95 }), 0, 0.58, -0.3); put(g, soft(0.98, 0.95, 0.12, 0.05), mat(shade(c.wood, -0.03), { rough: 0.45 }), 0, 0.5, -0.46); },
};
function tableLamp(g: THREE.Object3D, x: number, y: number, z: number): void { put(g, turned([[0.08, 0], [0.09, 0.03], [0.03, 0.06], [0.06, 0.14], [0.02, 0.22], [0.02, 0.3]], 14), brass(), x, y, z); put(g, turned([[0.17, 0], [0.1, 0.2]], 20), mat("#ffdf9e", { glow: 1.5, rough: 0.9 }), x, y + 0.26, z); }

export const TALL: Record<string, Piece> = {
  column: (g, _n) => {
    const m = mat("#ece6da", { rough: 0.35 }), f = mat("#d9d1c1", { rough: 0.45 });
    put(g, G.box, m, 0, 0.1, 0, [0.9, 0.2, 0.9]); put(g, turned([[0.4, 0], [0.42, 0.05], [0.34, 0.12], [0.36, 0.17], [0.3, 0.22], [0.27, 1.72], [0.33, 1.8], [0.36, 1.88], [0, 1.88]], 26), m, 0, 0.2, 0); for (let i = 0; i < 12; i++) put(g, G.tube, f, Math.cos(i * 0.5236) * 0.278, 1.14, Math.sin(i * 0.5236) * 0.278, [0.03, 1.46, 0.03]);
    put(g, G.box, m, 0, 2.17, 0, [0.88, 0.2, 0.88]); put(g, G.box, brass(), 0, 2.055, 0, [0.8, 0.03, 0.8]);
  },
  palm: (g, n, c) => {
    put(g, turned([[0.2, 0], [0.3, 0.18], [0.34, 0.42], [0.37, 0.46], [0.37, 0.5], [0.3, 0.5], [0, 0.46]], 22), mat(c.accent, { rough: 0.35 }), 0, 0, 0); put(g, G.thin, brass(), 0, 0.34, 0, 0.33); put(g, turned([[0.07, 0], [0.05, 0.6], [0.045, 0.95]], 8), mat("#6d4a30", { rough: 0.95 }), 0, 0.45, 0, 1, [0.05, 0, 0.06]);
    for (let i = 0; i < 11; i++) { const a = i * 2.4 + n, up = 0.35 + (i % 3) * 0.28, L = 0.62 + some(n + i) * 0.16, green = mat(["#2f8a55", "#3f9f63", "#256f4a"][i % 3], { rough: 0.7 }), leaf = new THREE.Group(); for (let k = 0; k < 4; k++) put(leaf, G.ball, green, 0.12 + k * L * 0.24, -k * k * 0.035, 0, [L * 0.17, 0.018, 0.1 - Math.abs(k - 1.4) * 0.022], [0, 0, -k * 0.24]); leaf.position.set(0.05, 1.36 + (i % 3) * 0.05, 0); leaf.rotation.set(0, a, up, "YXZ"); g.add(leaf); }
  },
  bookcase: (g, n, c) => {
    const w = mat(c.wood, { rough: 0.45 }), d = mat(shade(c.wood, -0.1), { rough: 0.7 });
    put(g, G.box, d, 0, 0.98, -0.36, [0.96, 1.92, 0.06]); for (const s of [-1, 1]) put(g, G.box, w, s * 0.47, 0.98, -0.1, [0.06, 1.96, 0.58]); put(g, G.box, w, 0, 1.99, -0.08, [1.04, 0.09, 0.66]); put(g, G.box, w, 0, 0.06, -0.09, [1.0, 0.12, 0.62]);
    for (let i = 0; i < 5; i++) { put(g, G.box, w, 0, 0.14 + i * 0.37, -0.1, [0.92, 0.035, 0.54]); if (i < 5 && some(n + i * 13) > 0.12) books(g, 0, 0.16 + i * 0.37, 0.02, 0.86, n * 5 + i * 31, 0.29); }
    if (some(n + 4) < 0.6) put(g, G.ball, mat("#3f6f9a", { rough: 0.3 }), 0.1, 2.18, -0.1, 0.15); 
  },
  clock: (g, _n, c) => { const w = mat(shade(c.wood, -0.05), { rough: 0.35 }); put(g, G.box, w, 0, 0.18, 0, [0.66, 0.36, 0.5]); put(g, G.box, w, 0, 0.92, 0, [0.46, 1.2, 0.36]); put(g, G.box, w, 0, 1.76, 0, [0.62, 0.56, 0.46]); put(g, G.half, w, 0, 2.02, 0, [0.31, 0.16, 0.2]); put(g, G.tube, brass(), 0, 1.76, 0.235, [0.22, 0.02, 0.22], [H, 0, 0]); put(g, G.tube, mat("#fdf6e2", { glow: 0.25 }), 0, 1.76, 0.245, [0.19, 0.02, 0.19], [H, 0, 0]); put(g, G.box, mat("#201a24"), 0, 1.81, 0.262, [0.02, 0.13, 0.012]); put(g, G.box, mat("#201a24"), 0.045, 1.76, 0.262, [0.1, 0.02, 0.012]); put(g, G.box, mat("#2a1d18", { rough: 0.1 }), 0, 0.95, 0.182, [0.28, 0.9, 0.012]); put(g, G.tube, brass(), 0, 0.9, 0.2, [0.012, 0.5, 0.012]); put(g, G.tube, brass(), 0, 0.64, 0.205, [0.08, 0.02, 0.08], [H, 0, 0]); },
  knight: (g) => {
    const s = mat("#b9c2d2", { metal: 0.85, rough: 0.25 }), d = mat("#7d8799", { metal: 0.8, rough: 0.35 }); put(g, G.box, mat("#4a3528", { rough: 0.5 }), 0, 0.1, 0, [0.8, 0.2, 0.8]);
    for (const x of [-1, 1]) { put(g, turned([[0.09, 0], [0.07, 0.2], [0.1, 0.36], [0.085, 0.42], [0.12, 0.66]], 14), s, x * 0.14, 0.24, 0); put(g, soft(0.16, 0.1, 0.3, 0.04), d, x * 0.14, 0.25, 0.06); put(g, G.half, s, x * 0.31, 1.34, 0, [0.15, 0.13, 0.15]); put(g, turned([[0.05, 0], [0.075, 0.2], [0.06, 0.3], [0.085, 0.5]], 12), s, x * 0.35, 0.86, 0.06, 1, [0.12, 0, x * 0.1]); }
    put(g, turned([[0.2, 0], [0.24, 0.08], [0.19, 0.18], [0.28, 0.44], [0.25, 0.6], [0.09, 0.66]], 18), s, 0, 0.8, 0, [1, 1, 0.78]); put(g, turned([[0.13, 0], [0.17, 0.08], [0.17, 0.22], [0.1, 0.33], [0, 0.36]], 18), s, 0, 1.46, 0); put(g, G.box, mat("#15131c"), 0, 1.62, 0.15, [0.22, 0.03, 0.05]); put(g, G.ball, mat("#c93b45", { rough: 0.9 }), 0, 1.94, -0.05, [0.05, 0.16, 0.15]);
    put(g, G.tube, mat("#6b4a32"), 0.42, 1.05, 0.2, [0.025, 1.8, 0.025]); put(g, G.cone, s, 0.42, 2.06, 0.2, [0.07, 0.28, 0.03]);
  },
  bust: (g, n) => { const m = mat("#f0ece2", { rough: 0.4 }); put(g, G.box, mat("#3e3a4a", { rough: 0.3 }), 0, 0.06, 0, [0.7, 0.12, 0.7]); put(g, G.box, mat("#5a5468", { rough: 0.28 }), 0, 0.55, 0, [0.54, 0.9, 0.54]); put(g, G.box, mat("#3e3a4a", { rough: 0.3 }), 0, 1.03, 0, [0.66, 0.08, 0.66]); put(g, soft(0.5, 0.3, 0.3, 0.12), m, 0, 1.22, 0); put(g, G.tube, m, 0, 1.42, 0, [0.09, 0.16, 0.09]); put(g, G.ball, m, 0, 1.63, 0, [0.16, 0.2, 0.18]); put(g, G.cone, m, 0, 1.6, 0.18, [0.03, 0.09, 0.05]); if (some(n) < 0.5) put(g, soft(0.42, 0.14, 0.4, 0.06), m, 0, 1.8, 0); else for (let i = 0; i < 9; i++) put(g, G.low, m, Math.cos(i * 0.7) * 0.15, 1.75 + (i % 2) * 0.05, Math.sin(i * 0.7) * 0.15, 0.075); put(g, G.box, brass(), 0, 0.72, 0.275, [0.26, 0.09, 0.012]); },
  mummy: (g) => { const o = mat("#d8a53c", { metal: 0.5, rough: 0.35 }), b = mat("#2b5fa8", { rough: 0.4 }); put(g, G.box, mat("#b99a68", { rough: 0.9 }), 0, 0.12, 0, [0.9, 0.24, 0.8]); put(g, soft(0.62, 1.5, 0.42, 0.18), o, 0, 0.98, 0); for (let i = 0; i < 5; i++) put(g, G.box, i % 2 ? b : mat("#c8453a", { rough: 0.5 }), 0, 0.45 + i * 0.17, 0.2, [0.56 - (i === 0 ? 0.1 : 0), 0.06, 0.05]); put(g, soft(0.56, 0.5, 0.42, 0.16), b, 0, 1.72, -0.01); put(g, G.ball, o, 0, 1.7, 0.12, [0.17, 0.2, 0.14]); for (const s of [-1, 1]) { put(g, G.box, mat("#1b1822"), s * 0.07, 1.73, 0.245, [0.07, 0.03, 0.02]); put(g, G.tube, o, s * 0.12, 1.2, 0.24, [0.04, 0.4, 0.04], [0, 0, s * 0.9]); } put(g, G.box, o, 0, 1.52, 0.23, [0.05, 0.14, 0.05]); },
  wardrobe: (g, _n, c) => { const w = mat(c.wood, { rough: 0.42 }), k = mat(shade(c.wood, 0.05), { rough: 0.42 }); put(g, G.box, w, 0, 1, 0, [0.98, 1.9, 0.66]); put(g, G.box, w, 0, 1.99, 0.01, [1.06, 0.1, 0.74]); put(g, G.half, w, 0, 2.03, 0.1, [0.4, 0.15, 0.2]); for (const s of [-1, 1]) { put(g, G.box, k, s * 0.235, 1.12, 0.335, [0.42, 1.4, 0.03]); put(g, G.box, w, s * 0.235, 1.12, 0.352, [0.28, 1.2, 0.015]); put(g, G.ball, brass(), s * 0.05, 1.05, 0.37, 0.022); } put(g, G.box, k, 0, 0.26, 0.335, [0.88, 0.22, 0.03]); },
  fridge: (g) => { const m = mat("#8fd0c8", { rough: 0.25 }); put(g, soft(0.88, 1.8, 0.74, 0.12), m, 0, 0.98, 0); put(g, G.box, mat("#5f9a94"), 0, 1.28, 0.366, [0.84, 0.015, 0.02]); for (const y of [0.95, 1.5]) put(g, G.tube, mat("#eef2f6", { metal: 0.9, rough: 0.15 }), -0.32, y, 0.41, [0.022, 0.26, 0.022]); for (let i = 0; i < 5; i++) put(g, G.box, mat(BOOKS[i + 1]), -0.05 + (i % 3) * 0.14, 1.45 + Math.floor(i / 3) * 0.16, 0.378, [0.09, 0.1, 0.01], [0, 0, (some(i) - 0.5) * 0.4]); put(g, G.box, mat("#f5efe0"), 0.1, 1.94, 0, [0.4, 0.14, 0.3]); },
  server: (g, n) => { put(g, G.box, mat("#252b3a", { metal: 0.5, rough: 0.35 }), 0, 0.98, 0, [0.9, 1.96, 0.8]); for (let i = 0; i < 9; i++) { put(g, G.box, mat("#39425a", { metal: 0.5, rough: 0.4 }), 0, 0.2 + i * 0.2, 0.405, [0.78, 0.16, 0.03]); for (let k = 0; k < 5; k++) if (some(n + i * 7 + k) > 0.35) put(g, G.box, mat(pick(n + i + k * 5, ["#54e08a", "#4fc3ff", "#ffb347"]), { glow: 2.6 }), 0.08 + k * 0.06, 0.2 + i * 0.2, 0.424, [0.03, 0.03, 0.01]); } },
  boxes: (g, n) => { put(g, G.box, mat("#6f7c92", { metal: 0.75, rough: 0.35 }), 0, 0.98, 0, [0.96, 1.96, 0.8]); for (let y = 0; y < 7; y++) for (let x = 0; x < 3; x++) { put(g, G.box, mat(some(n + x + y * 3) < 0.12 ? "#d8b04a" : "#94a2b8", { metal: 0.8, rough: 0.28 }), -0.3 + x * 0.3, 0.2 + y * 0.265, 0.405, [0.27, 0.235, 0.04]); put(g, G.ball, mat("#e8c45a", GOLD), -0.22 + x * 0.3, 0.2 + y * 0.265, 0.43, 0.018); } },
  lamp: (g, _n, c) => { put(g, turned([[0.2, 0], [0.2, 0.03], [0.05, 0.07], [0.022, 0.12], [0.022, 1.5], [0, 1.5]], 18), brass(), 0, 0, 0); put(g, turned([[0.34, 0], [0.2, 0.36]], 26), mat(mix("#ffd890", c.accent, 0.25), { glow: 1.6, rough: 0.95 }), 0, 1.38, 0); put(g, G.thin, brass(), 0, 1.39, 0, 0.34); put(g, G.ball, brass(), 0, 1.8, 0, 0.03); },
  globe: (g, _n, c) => { put(g, turned([[0.3, 0], [0.3, 0.05], [0.07, 0.12], [0.05, 0.5], [0.12, 0.56]], 16), mat(c.wood, { rough: 0.4 }), 0, 0, 0); put(g, G.ball, mat("#3f86b8", { rough: 0.3 }), 0, 1.0, 0, 0.38); for (const [a, b, s] of [[0.4, 0.3, 0.2], [2, -0.2, 0.17], [3.6, 0.4, 0.21], [5, -0.5, 0.14], [1.2, 0.9, 0.14]] as const) put(g, G.ball, mat("#7fae5a", { rough: 0.6 }), Math.cos(a) * Math.cos(b) * 0.27, 1.0 + Math.sin(b) * 0.27, Math.sin(a) * Math.cos(b) * 0.27, s * 0.75); put(g, G.thin, brass(), 0, 1.0, 0, 0.45, [0, 0, 1.2]); },
  barrel: (g, n) => { const w = mat("#8a5a34", { rough: 0.7 }); for (const [x, z, y, s] of [[-0.18, -0.12, 0, 1], [0.22, 0.14, 0, 0.9], [0, 0, 0.78, 0.85]] as const) { put(g, turned([[0.22, 0], [0.28, 0.2], [0.29, 0.38], [0.28, 0.56], [0.22, 0.76], [0, 0.76]], 18), w, x, y, z, s); for (const h of [0.14, 0.6]) put(g, G.thin, mat("#3a3f4c", IRON), x, y + h * s, z, 0.275 * s); } void n; },
};

/** Small things along the walls. You walk past them, so they are never in the way. The wall is at z = 0, and they stay within 0.36 of it. */
export function clutter(g: THREE.Object3D, n: number, c: Tones): void {
  const k = Math.floor(some(n * 3.1) * 8), w = mat(shade(c.wood, 0.02), { rough: 0.6 });
  if (k === 0) { put(g, turned([[0.1, 0], [0.15, 0.2], [0.16, 0.24], [0, 0.22]], 16), mat(c.accent, { rough: 0.4 }), 0, 0, 0.19); for (let i = 0; i < 7; i++) put(g, G.ball, mat(i % 2 ? "#3f9f63" : "#2f7f4c", { rough: 0.8 }), Math.cos(i * 2.4) * 0.11, 0.36 + (i % 3) * 0.08, 0.19 + Math.sin(i * 2.4) * 0.08, [0.09, 0.13, 0.03], [0.3, i * 2.4, 0.4]); }
  else if (k === 1) { for (let i = 0; i < 5; i++) put(g, G.box, mat(BOOKS[(i + Math.floor(some(n) * 8)) % 8], { rough: 0.8 }), (some(n + i) - 0.5) * 0.06, 0.03 + i * 0.056, 0.18, [0.3 - i * 0.02, 0.05, 0.22], [0, (some(n + i * 3) - 0.5) * 0.7, 0]); }
  else if (k === 2) { put(g, turned([[0.12, 0], [0.13, 0.5], [0.15, 0.52], [0, 0.48]], 16), brass(), 0, 0, 0.18); for (let i = 0; i < 3; i++) { put(g, G.tube, mat(pick(n + i, ["#c8453a", "#2f5a8f", "#2b2a36"]), { rough: 0.9 }), -0.05 + i * 0.05, 0.5, 0.16 + i * 0.03, [0.028, 0.72, 0.028], [0.08, 0, 0.12 - i * 0.12]); put(g, G.ring, w, -0.09 + i * 0.09, 0.89, 0.19, 0.05, [H, 0, 0]); } }
  else if (k === 3) { put(g, turned([[0.11, 0], [0.14, 0.3], [0.15, 0.31], [0.11, 0.3], [0, 0.2]], 16), mat("#4d5468", { metal: 0.5, rough: 0.4 }), 0, 0, 0.19); for (let i = 0; i < 4; i++) put(g, G.low, mat("#f4efe2", { rough: 0.95 }), Math.cos(i * 1.7) * 0.06 + (i > 2 ? 0.2 : 0), i > 2 ? 0.05 : 0.31, 0.19 + Math.sin(i * 1.7) * 0.05, 0.055); }
  else if (k === 4) { put(g, turned([[0.09, 0], [0.16, 0.16], [0.17, 0.3], [0.09, 0.46], [0.07, 0.52], [0.11, 0.58], [0.05, 0.52]], 18), mat(c.accent, { rough: 0.2 }), 0, 0, 0.2); put(g, G.thin, brass(), 0, 0.3, 0.2, 0.168); for (let i = 0; i < 4; i++) put(g, G.tube, mat("#d9c58a", { rough: 0.9 }), (i - 1.5) * 0.04, 0.8, 0.18, [0.012, 0.5, 0.012], [0, 0, (1.5 - i) * 0.14]); }
  else if (k === 5) { put(g, G.box, mat("#c99a5c", { rough: 0.9 }), 0, 0.15, 0.18, [0.38, 0.3, 0.32], [0, 0.12, 0]); put(g, G.box, mat("#eadfc4", { rough: 0.6 }), 0, 0.302, 0.18, [0.08, 0.006, 0.32], [0, 0.12, 0]); put(g, G.box, mat("#b98a4e", { rough: 0.9 }), 0.04, 0.39, 0.17, [0.26, 0.18, 0.24], [0, -0.3, 0]); }
  else if (k === 6) { put(g, G.box, w, 0, 0.36, 0.15, [0.62, 0.035, 0.27]); for (const s of [-1, 1]) for (const z of [0.05, 0.25]) put(g, G.tube, w, s * 0.27, 0.18, z, [0.018, 0.36, 0.018]); tableLamp(g, -0.17, 0.375, 0.15); books(g, 0.12, 0.375, 0.14, 0.24, n, 0.17); }
  else { put(g, soft(0.44, 0.24, 0.32, 0.1), mat(c.cloth, { rough: 0.95 }), 0, 0.13, 0.19); for (const s of [-1, 1]) for (const z of [0.08, 0.3]) put(g, G.tube, w, s * 0.16, 0.03, z, [0.022, 0.07, 0.022]); }
}

/** What is left of a desk after somebody ran through it. */
export function wreck(g: THREE.Object3D, n: number, c: Tones): void {
  const w = [mat(c.wood, { rough: 0.6 }), mat(shade(c.wood, 0.08), { rough: 0.75 }), mat(shade(c.wood, -0.08), { rough: 0.8 })];
  for (let i = 0; i < 9; i++) { const a = i * 2.4 + n; put(g, G.box, w[i % 3], Math.cos(a) * 0.32 * some(n + i), 0.035 + (i % 3) * 0.045, Math.sin(a) * 0.32, [0.3 + some(n + i * 3) * 0.36, 0.045, 0.1 + some(n + i) * 0.1], [(some(i + n) - 0.5) * 0.35, some(n + i * 5) * 3, (some(i * 3) - 0.5) * 0.3]); }
  for (let i = 0; i < 5; i++) put(g, G.box, mat("#f3ecda", { rough: 0.9 }), (some(n + i * 9) - 0.5) * 1.1, 0.02, (some(n + i * 11) - 0.5) * 1.1, [0.2, 0.01, 0.26], [0, some(n + i) * 3, 0]);
}

// ---------------------------------------------------------------- on the walls

/** Paintings that somebody would really steal, if there were hands enough. Drawn at the origin, facing +z. */
export function picture(g: THREE.Object3D, n: number, wide: number, high: number): void {
  const frame = mat(pick(n, ["#d9a441", "#caa04c", "#7a4a2c", "#e3bd62"]), { metal: 0.6, rough: 0.32 }), k = Math.floor(some(n + 1) * 6), bg = pick(n + 2, ["#2f4a55", "#6a3a3a", "#d9c7a0", "#87a9b8", "#3c3550", "#c98f6a"]);
  put(g, soft(wide, high, 0.08, 0.03), frame, 0, 0, 0.03); put(g, G.box, mat(shade(pick(n, ["#b98431", "#a8823a", "#5b3520", "#c29a45"]), -0.05), { metal: 0.5, rough: 0.4 }), 0, 0, 0.07, [wide - 0.1, high - 0.1, 0.02]); put(g, G.box, mat(bg, { rough: 0.75 }), 0, 0, 0.078, [wide - 0.16, high - 0.16, 0.02]);
  const W = wide - 0.18, T = high - 0.18, on = (c: string, x: number, y: number, w: number, h: number, s: THREE.BufferGeometry = G.ball) => put(g, s, mat(c, { rough: 0.8 }), x * W, y * T, 0.088, s === G.ball ? [w * W, h * T, 0.012] : [w * W, h * T, 0.012]);
  if (k === 0) { on("#4a7a5a", 0, -0.32, 0.98, 0.32, G.box); on("#e8b64a", 0.24, 0.24, 0.09, 0.09 * W / T); on("#2f5a4a", -0.24, -0.12, 0.2, 0.17); on("#3d6e58", 0.16, -0.14, 0.26, 0.14); }
  else if (k === 1) { on("#2a2230", 0, -0.3, 0.33, 0.3); on("#e8b896", 0, 0.1, 0.17, 0.22); on("#4a2c22", 0, 0.24, 0.2, 0.13); on("#f3ece0", 0, -0.13, 0.13, 0.07); on("#1b1822", -0.065, 0.11, 0.018, 0.025); on("#1b1822", 0.065, 0.11, 0.018, 0.025); }
  else if (k === 2) { on("#4a86a8", 0, -0.28, 0.98, 0.42, G.box); on("#f4ead2", -0.05, 0.05, 0.13, 0.26); on("#7a4630", 0, -0.18, 0.24, 0.05); on("#fff3cf", 0.3, 0.3, 0.07, 0.07 * W / T); }
  else if (k === 3) { on("#d8553f", -0.2, 0.12, 0.2, 0.22); on("#f0c04a", 0.2, 0.1, 0.24, 0.3, G.box); on("#2f5f8f", 0.05, -0.22, 0.42, 0.16, G.box); on("#1b1822", 0, 0, 0.03, 0.9, G.box); }
  else if (k === 4) { on("#6b4a3a", 0, -0.02, 0.24, 0.32); on("#e9b6a0", 0, -0.17, 0.16, 0.12); on("#f2ead8", -0.22, 0.27, 0.04, 0.12); on("#f2ead8", 0.22, 0.27, 0.04, 0.12); on("#1c1a22", -0.09, 0.06, 0.025, 0.035); on("#1c1a22", 0.09, 0.06, 0.025, 0.035); }
  else { on("#7a5a3a", 0, -0.3, 0.98, 0.3, G.box); on("#c8453a", -0.1, -0.08, 0.11, 0.13); on("#e0a63c", 0.1, -0.1, 0.12, 0.12); on("#5a8a4a", 0.02, -0.02, 0.1, 0.11); on("#dfe8f0", 0.27, 0.02, 0.07, 0.24); }
}
/** Two bulbs in gold, for on the wall. */
export function sconce(g: THREE.Object3D): void { put(g, G.ball, brass(), 0, 0, 0.03, [0.06, 0.1, 0.03]); for (const s of [-1, 1]) { put(g, G.tube, brass(), s * 0.07, 0.02, 0.09, [0.012, 0.16, 0.012], [0.3, 0, s * -0.9]); put(g, turned([[0.05, 0], [0.085, 0.13]], 14), mat("#ffe2a6", { glow: 2.4 }), s * 0.13, 0.07, 0.12); } }
export function curtain(g: THREE.Object3D, c: string): void { for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put(g, G.tube, mat(shade(c, i % 2 ? 0.03 : -0.02), { rough: 0.95 }), s * (0.42 + i * 0.065), -0.12, 0.07 + (i % 2) * 0.02, [0.045, 1.72, 0.045]); put(g, G.tube, brass(), 0, 0.76, 0.1, [0.02, 1.5, 0.02], [0, 0, H]); put(g, soft(1.42, 0.2, 0.14, 0.05), mat(c, { rough: 0.95 }), 0, 0.68, 0.09); }
export function shelf(g: THREE.Object3D, n: number, c: Tones): void { for (const y of [-0.2, 0.2]) { put(g, G.box, mat(c.wood, { rough: 0.5 }), 0, y, 0.12, [1.1, 0.045, 0.22]); for (let i = 0; i < 4; i++) { const x = -0.4 + i * 0.27; if (some(n + i + y * 9) < 0.35) books(g, x, y + 0.02, 0.11, 0.22, n + i * 9, 0.22); else put(g, turned([[0.05, 0], [0.09, 0.07], [0.075, 0.15], [0.04, 0.19], [0.055, 0.22]], 12), mat(pick(n + i * 3 + y * 20, [c.accent, "#e8e2d2", "#4f7fc4", "#d9a441"]), { rough: 0.25 }), x, y + 0.02, 0.11); } } }
export function banner(g: THREE.Object3D, c: string): void { put(g, G.tube, brass(), 0, 0.72, 0.08, [0.02, 0.8, 0.02], [0, 0, H]); put(g, G.box, mat(c, { rough: 0.95 }), 0, 0.05, 0.07, [0.66, 1.32, 0.03]); put(g, G.box, mat("#e8c45a", { rough: 0.6 }), 0, -0.56, 0.08, [0.68, 0.07, 0.03]); put(g, G.low, mat("#e8c45a", { rough: 0.6 }), 0, 0.2, 0.085, [0.17, 0.2, 0.015]); }
export function screens(g: THREE.Object3D, n: number): void { for (let i = 0; i < 6; i++) { const x = -0.44 + (i % 3) * 0.44, y = i < 3 ? 0.17 : -0.17; put(g, G.box, mat("#1a1e2b", { rough: 0.3 }), x, y, 0.08, [0.42, 0.32, 0.12]); put(g, G.box, mat(some(n + i) < 0.2 ? "#ff9d6b" : "#3f8fb8", { glow: 1.1 }), x, y, 0.145, [0.36, 0.26, 0.01]); put(g, G.box, mat("#bdeaff", { glow: 1.5 }), x + (some(n + i) - 0.5) * 0.2, y - 0.03, 0.152, [0.05, 0.12, 0.01]); } }
export function pipes(g: THREE.Object3D): void { for (let i = 0; i < 3; i++) put(g, G.tube, mat(["#b56a3c", "#8a93a4", "#b56a3c"][i], { metal: 0.7, rough: 0.35 }), 0, 0.5 - i * 0.14, 0.09, [0.04, 1, 0.04], [0, 0, H]); put(g, G.ring, mat("#c8453a", { rough: 0.4 }), 0.1, 0.36, 0.17, 0.09, [H, 0, 0]); }

/** Hangs in the middle of a big room. The origin is where the lamps are. */
export function chandelier(g: THREE.Object3D, big: boolean): void {
  put(g, turned([[0, -0.22], [0.05, -0.18], [0.09, -0.08], [0.04, 0.02], [0.07, 0.14], [0.02, 0.24], [0.012, 0.6]], 14), brass(), 0, 0, 0);
  const n = big ? 8 : 5, r = big ? 0.5 : 0.36; put(g, G.thin, brass(), 0, -0.02, 0, r * 0.7);
  for (let i = 0; i < n; i++) { const a = i * Math.PI * 2 / n, x = Math.cos(a) * r, z = Math.sin(a) * r; put(g, G.tube, brass(), x / 2, -0.06, z / 2, [0.014, r, 0.014], [0, -a, H]); put(g, G.tube, mat("#fffbe8"), x, 0.03, z, [0.022, 0.12, 0.022]); put(g, G.ball, mat("#ffd98a", { glow: 4 }), x, 0.13, z, [0.03, 0.05, 0.03]); put(g, G.cone, mat("#e4f6ff", { rough: 0.05, glow: 0.25 }), x, -0.13, z, [0.025, 0.12, 0.025], [Math.PI, 0, 0]); }
}

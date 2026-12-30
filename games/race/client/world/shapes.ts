import type * as THREE from "three";
import { Kit, type Light, type Paint, type V3 } from "./kit.ts";
import { paper } from "./paper.ts";

// Things that stand about, from a palm to a crane. Each is built where `kit.put` was called last.

export function palm(k: Kit, rnd: () => number, x: number, y: number, z: number, high = 6 + rnd() * 2.5, leaf = "#3f9a63"): void {
  k.put(x, y, z, rnd() * 6.3); const lean = 0.5 + rnd() * 0.9, bark: Paint = { color: "#8a6a4f" }, at = (t: number): V3 => [lean * t * t, high * t, 0]; for (let i = 0; i < 4; i++) k.beam(at(i / 4), at((i + 1) / 4 + 0.01), 0.42 - i * 0.05, bark);
  const [tx, ty] = at(1); for (let i = 0; i < 9; i++) { const a = (i / 9) * 6.283 + rnd() * 0.4, l = 2.5 + rnd() * 0.8, up = 0.5 + (i % 3) * 0.34, c = Math.cos(a), s = Math.sin(a), p = (t: number, w: number, lift = 0): V3 => [tx + c * l * t - s * w, ty + up * Math.sin(t * 2.2) - 2.3 * t * t * t + lift, s * l * t + c * w], q: Paint = { color: i % 2 ? leaf : "#58b56a", foot: 0.75 };
    for (const [t0, t1, w0, w1] of [[0, 0.5, 0.12, 0.42], [0.5, 1, 0.42, 0.03]]) { const m0 = p(t0, 0, 0.14), m1 = p(t1, 0, 0.12); k.quad(p(t0, w0), p(t1, w1), m1, m0, q); k.quad(m0, m1, p(t1, -w1), p(t0, -w0), q); k.quad(p(t0, -w0), p(t1, -w1), p(t1, w1), p(t0, w0), { color: "#2c6b50" }); } }
  for (let i = 0; i < 3; i++) k.ball(tx + Math.cos(i * 2.1) * 0.25, ty - 0.2, Math.sin(i * 2.1) * 0.25, 0.2, { color: "#a5633a" }, 1, 0);
}
export function cactus(k: Kit, rnd: () => number, x: number, y: number, z: number, size = 0.8 + rnd() * 0.7): void {
  k.put(x, y - 0.2, z, rnd() * 6.3, size); const g: Paint = { color: rnd() < 0.5 ? "#4f8f58" : "#5f9a55", foot: 0.6 }, tip = (px: number, py: number, pz: number, r: number, h: number) => k.round(px, py, pz, [[r, 0], [r, h], [r * 0.75, h + r * 0.7], [0, h + r]], 7, g);
  tip(0, 0, 0, 0.42, 3.4 + rnd()); for (const e of [-1, 1]) { const h = 1.2 + rnd() * 0.9; k.beam([0, h, 0], [e * 1.05, h, 0], 0.5, g); tip(e * 1.05, h - 0.24, 0, 0.27, 1 + rnd() * 0.8); } if (rnd() < 0.5) k.ball(0, 4.1, 0, 0.18, { color: "#ff7ab4" }, 1, 0);
}
/** A rock with flat steps, as they stand in the desert. */
export function mesa(k: Kit, rnd: () => number, x: number, y: number, z: number, r: number, high: number, colors: string[], sides = 11): void {
  k.put(x, y, z); const wob = Array.from({ length: sides }, () => 0.8 + rnd() * 0.36), layers = Math.max(3, Math.round(high / 5)); let r0 = r * 1.28, y0 = -3;
  const ring = (R: number, Y: number, i: number, sh: number): V3 => { const j = ((i % sides) + sides) % sides, a = (j / sides) * 6.2832, w = wob[j] + sh * (j % 2 ? 0.05 : -0.05); return [Math.cos(a) * R * w, Y, Math.sin(a) * R * w]; };
  for (let l = 0; l < layers; l++) { const y1 = ((l + 1) / layers) * high * (l === layers - 1 ? 1 : 0.94 + rnd() * 0.1), r1 = r0 * (l === 0 ? 0.84 : 0.97), r2 = r1 * (l === layers - 1 ? 0 : 0.86 + rnd() * 0.1), c = colors[l % colors.length];
    for (let i = 0; i < sides; i++) { k.quad(ring(r0, y0, i + 1, l), ring(r0, y0, i, l), ring(r1, y1, i, l), ring(r1, y1, i + 1, l), { color: c, foot: 0.7 }); if (r2) k.quad(ring(r1, y1, i + 1, l), ring(r1, y1, i, l), ring(r2, y1 + 0.25, i, l + 1), ring(r2, y1 + 0.25, i + 1, l + 1), { color: colors[colors.length - 1] }); else k.tri(ring(r1, y1, i + 1, l), ring(r1, y1, i, l), [0, y1 + 0.5, 0], { color: colors[colors.length - 1] }); } r0 = r2; y0 = y1 + 0.25; }
}
/** One stone. */
export function stone(k: Kit, rnd: () => number, x: number, y: number, z: number, r: number, color: string): void { k.put(x, y, z, rnd() * 6.3); k.round(0, -r * 0.4, 0, [[r * 1.1, 0], [r, r * 0.6], [r * (0.5 + rnd() * 0.2), r * (1 + rnd() * 0.3)], [0, r * 1.25]], 6, { color, foot: 0.65 }, { smooth: false }); }
/** The ribs are in the picture and not in the shape: a harbour has hundreds of these. `top` is false when another one stands on it. */
export function container(k: Kit, x: number, y: number, z: number, turn: number, color: string, top = true): void {
  k.put(x, y, z, turn); const cell = paper().cells.ribs, half: readonly [number, number, number, number] = [cell[0], cell[1], cell[0] + (cell[2] - cell[0]) * 0.4, cell[3]], X = 3.05, Z = 1.2, H = 2.54;
  k.quad([-X, 0, Z], [X, 0, Z], [X, H, Z], [-X, H, Z], { color, cell, foot: 0.8 }); k.quad([X, 0, -Z], [-X, 0, -Z], [-X, H, -Z], [X, H, -Z], { color, cell, foot: 0.8 }); k.quad([X, 0, Z], [X, 0, -Z], [X, H, -Z], [X, H, Z], { color, cell: half, foot: 0.8 }); k.quad([-X, 0, -Z], [-X, 0, Z], [-X, H, Z], [-X, H, -Z], { color, cell: half, foot: 0.8 });
  if (top) k.quad([-X, H, Z], [X, H, Z], [X, H, -Z], [-X, H, -Z], { color, foot: 1 });
}
/** A crane on four legs with a long arm, for the ships. */
export function crane(k: Kit, x: number, y: number, z: number, turn: number, color: string, arm = 34): void {
  k.put(x, y, z, turn); const c: Paint = { color }, w: Paint = { color: "#f1f3ff" }, H = 21;
  for (const a of [-5, 5]) for (const b of [-5, 5]) { k.beam([a, 0, b], [a * 0.72, H, b * 0.72], 0.9, c); k.box(a, 0, b, 1.6, 0.9, 1.6, { color: "#2a3052" }); }
  for (const b of [-5, 5]) { k.beam([-4.6, 7, b * 0.91], [4.6, 7, b * 0.91], 0.7, c); k.beam([-4.7, 7, b * 0.91], [3.8, H - 1, b * 0.74], 0.4, c); } for (const a of [-5, 5]) k.beam([a * 0.9, 9, -4.5], [a * 0.9, 9, 4.5], 0.7, c);
  k.box(0, H, 0, 9, 1.2, 8.6, c); k.box(0, H + 1.2, 2.4, 4.6, 3, 3.4, w); k.quad([-2, H + 2.2, 4.12], [2, H + 2.2, 4.12], [2, H + 3.6, 4.12], [-2, H + 3.6, 4.12], { color: "#ffd98a", glow: 1.6 });
  for (const e of [-1.4, 1.4]) { k.beam([e, H + 1.8, 12], [e, H + 1.8, -arm], 0.55, c); k.beam([e, H + 10, -1], [e, H + 1.8, -arm + 3], 0.16, w); k.beam([e, H + 10, -1], [e, H + 1.8, 11], 0.16, w); k.beam([e, H + 1.2, 0], [e * 0.4, H + 10, -1], 0.5, c); } for (let i = 0; i < 9; i++) k.beam([-1.4, H + 1.8, 10 - i * 5], [1.4, H + 1.8, 7.5 - i * 5], 0.22, c);
  k.box(0, H + 0.6, -arm * 0.55, 2.6, 0.9, 2.2, w); for (const e of [-0.8, 0.8]) k.beam([e, H + 0.6, -arm * 0.55], [e, 9.6, -arm * 0.55], 0.07, { color: "#141833" }); k.box(0, 9, -arm * 0.55, 4.6, 0.5, 2, { color: "#ffd23d" });
  k.ball(0, H + 10.3, -1, 0.35, { color: "#ff3040", glow: 4 }, 1, 0); k.ball(0, H + 2.4, -arm, 0.35, { color: "#ff3040", glow: 4 }, 1, 0);
}
/** A ferry with rows of lit windows. It looks along x. */
export function ferry(k: Kit, x: number, y: number, z: number, turn: number, size = 1, colors: [string, string] = ["#1d3f8f", "#f4f6ff"]): void {
  k.put(x, y, z, turn, size); const L = 36, half = (t: number) => (t > 0.72 ? 7 * Math.sqrt(Math.max(0, 1 - ((t - 0.72) / 0.28) ** 2)) : t < 0.05 ? 6 : 7), row = (t: number, e: number, up: number, out = 1): V3 => [-L + t * 2 * L + (up > 3 ? Math.max(0, t - 0.72) * 9 : 0), up, e * half(t) * out], n = 14;
  for (let i = 0; i < n; i++) for (const e of [-1, 1]) { const a = i / n, b = (i + 1) / n, l = e > 0 ? a : b, r = e > 0 ? b : a; k.quad(row(l, e, -1, 0.86), row(r, e, -1, 0.86), row(r, e, 5, 1), row(l, e, 5, 1), { color: colors[0], foot: 0.7 }); k.quad(row(l, e, 5), row(r, e, 5), row(r, e, 6.4), row(l, e, 6.4), { color: colors[1] }); if (i < 10) for (const u of [0.25, 0.7]) { const q = l + (r - l) * u, d = 0.007; k.quad(row(q - d * e, e, 3.2, 1.0), row(q + d * e, e, 3.2, 1.0), row(q + d * e, e, 4, 1.005), row(q - d * e, e, 4, 1.005), { color: "#ffe2a0", glow: 2 }); } }
  for (let i = 0; i < n; i++) k.quad(row(i / n, 1, 6), row((i + 1) / n, 1, 6), row((i + 1) / n, -1, 6), row(i / n, -1, 6), { color: "#8d95b5" }); k.quad(row(0, -1, -1), row(0, 1, -1), row(0, 1, 6.4), row(0, -1, 6.4), { color: colors[0] });
  for (const [h, x0, x1, w] of [[6, -29, 14, 11.6], [9.2, -26, 9, 10.4], [12.4, -20, 3, 9]] as const) { k.box((x0 + x1) / 2, h, 0, x1 - x0, 3.1, w, { color: colors[1], foot: 0.86 }); for (const e of [-1, 1]) for (let i = x0 + 1.6; i < x1 - 1; i += 2.1) { const a: V3[] = [[i, h + 1, e * (w / 2 + 0.05)], [i + 1.3, h + 1, e * (w / 2 + 0.05)], [i + 1.3, h + 2.3, e * (w / 2 + 0.05)], [i, h + 2.3, e * (w / 2 + 0.05)]]; k.quad(...((e > 0 ? a : [a[1], a[0], a[3], a[2]]) as [V3, V3, V3, V3]), { color: "#ffdc94", glow: (i * 7) % 5 < 1.2 ? 0.3 : 1.9 }); } }
  k.quad([3.05, 13.3, 4], [3.05, 13.3, -4], [3.05, 14.8, -4], [3.05, 14.8, 4], { color: "#8fe0ff", glow: 1.4 }); k.round(-13, 15.5, 0, [[2.2, 0], [1.9, 2.4]], 12, { color: "#ff5a4a" }); k.round(-13, 17.9, 0, [[1.9, 0], [1.8, 1.2]], 12, { color: "#1a2040" }); k.pole(-1, 15.5, 0, 0.14, 6, { color: "#f4f6ff" }); k.ball(-1, 21.6, 0, 0.35, { color: "#ffffff", glow: 5 }, 1, 0);
}
export function boat(k: Kit, x: number, y: number, z: number, turn: number, color: string, size = 1): void { k.put(x, y, z, turn, size); for (const e of [-1, 1]) { const f = (a: V3, b: V3, c: V3, d: V3, q: Paint) => (e > 0 ? k.quad(a, b, c, d, q) : k.quad(b, a, d, c, q)); f([-3.4, -0.3, e], [1.4, -0.3, e], [1.6, 1, e * 1.35], [-3.6, 1, e * 1.35], { color, foot: 0.6 }); f([1.4, -0.3, e], [3.4, -0.1, 0], [4.4, 1.4, 0], [1.6, 1, e * 1.35], { color, foot: 0.6 }); k.tri(...((e > 0 ? [[1.6, 0.98, e * 1.35], [4.4, 1.38, 0], [1.6, 0.98, 0]] : [[4.4, 1.38, 0], [1.6, 0.98, e * 1.35], [1.6, 0.98, 0]]) as [V3, V3, V3]), { color: "#d9b88a" }); } k.quad([-3.6, 0.9, 1.35], [1.6, 0.98, 1.35], [1.6, 0.98, -1.35], [-3.6, 0.9, -1.35], { color: "#d9b88a" }); k.quad([-3.6, 1, -1.35], [-3.6, 1, 1.35], [-3.4, -0.3, 1], [-3.4, -0.3, -1], { color }); k.box(-1.2, 0.9, 0, 2.2, 1.5, 1.8, { color: "#f4f6ff" }); k.quad([-0.08, 1.6, 0.7], [-0.08, 1.6, -0.7], [-0.08, 2.2, -0.7], [-0.08, 2.2, 0.7], { color: "#ffdc94", glow: 1.8 }); k.pole(-1.4, 2.4, 0, 0.06, 2.6, { color: "#e9ecff" }, 4); k.ball(-1.4, 5.1, 0, 0.14, { color: "#ffffff", glow: 4 }, 1, 0); }
/** A sailing boat at anchor, with bulbs from its bow over the mast to its stern. */
export function yacht(k: Kit, x: number, y: number, z: number, turn: number, color: string, bulbs: string[], size = 1.5): void {
  boat(k, x, y, z, turn, color, size); const H = 10; k.pole(0.4, 0.8, 0, 0.09, H, { color: "#e9ecff" }, 5, 0.05); k.beam([0.4, 2.7, 0], [-3.4, 2.7, 0], 0.16, { color: "#e9ecff" }); k.beam([0.3, 2.95, 0], [-3.2, 2.95, 0], 0.4, { color: "#f4f6ff" });
  for (const [a, n] of [[4.3, 7], [-3.6, 6]] as const) for (let i = 1; i < n; i++) { const t = i / n, px = 0.4 + (a - 0.4) * t, py = 0.8 + H * (1 - t) + 0.5 * t - Math.sin(t * Math.PI) * 0.5; k.round(px, py, 0, [[0, -0.13], [0.13, 0], [0, 0.13]], 4, { color: bulbs[i % bulbs.length], glow: 3.2 }); }
}
/** A round tent with stripes. */
export function tent(k: Kit, x: number, y: number, z: number, r: number, a: string, b: string, flag = "#ffe14a"): void {
  k.put(x, y, z); const n = 16; k.round(0, 0, 0, [[r, 0], [r, r * 0.42]], n, (_, i) => ({ color: i % 2 ? a : b })); k.round(0, r * 0.42, 0, [[r * 1.12, 0], [r * 0.52, r * 0.42], [r * 0.12, r * 0.88], [0, r * 0.95]], n, (_, i) => ({ color: i % 2 ? a : b, foot: 0.86 })); k.round(0, r * 0.42 - r * 0.09, 0, [[r * 1.12, 0], [r * 1.12, r * 0.09]], n, (_, i) => ({ color: i % 2 ? b : a, glow: 0.35 }));
  k.pole(0, r * 1.36, 0, 0.09, r * 0.34, { color: "#f4f6ff" }, 5); k.tri([0, r * 1.68, 0], [0, r * 1.5, 0], [r * 0.24, r * 1.59, 0], { color: flag, glow: 0.4 }); k.tri([0, r * 1.5, 0], [0, r * 1.68, 0], [r * 0.24, r * 1.59, 0], { color: flag, glow: 0.4 });
  const w = r * 0.3; k.quad([-w * 0.5, 0, r + 0.03], [w * 0.5, 0, r + 0.03], [w * 0.3, w * 0.95, r + 0.03], [-w * 0.3, w * 0.95, r + 0.03], { color: "#ffd98a", glow: 1.5 });
}
/** A stall with a striped roof, a board and light inside. It looks towards +z. */
export function stall(k: Kit, x: number, y: number, z: number, turn: number, a: string, b: string, cell: readonly [number, number, number, number], w = 5): void {
  k.put(x, y, z, turn); k.box(0, 0, -1.6, w, 3, 0.2, { color: a }); for (const e of [-1, 1]) k.box(e * w / 2, 0, -0.3, 0.2, 3, 2.8, { color: a }); k.box(0, 0, 0.9, w, 1.05, 0.5, { color: b }, { top: { color: "#fff3dc" } }); k.quad([-w / 2 + 0.1, 1, -1.48], [w / 2 - 0.1, 1, -1.48], [w / 2 - 0.1, 2.9, -1.48], [-w / 2 + 0.1, 2.9, -1.48], { color: "#ffcf80", glow: 1.3 });
  for (let i = 0; i < 6; i++) k.ball(-w / 2 + 0.6 + (i * (w - 1.2)) / 5, 1.3, 0.8, 0.26, { color: ["#ff5fa8", "#ffe14a", "#5ce0ff"][i % 3], glow: 0.4 }, 1, 0);
  const n = 8; for (let i = 0; i < n; i++) { const l = -w / 2 - 0.2 + ((w + 0.4) * i) / n, r = l + (w + 0.4) / n, q: Paint = { color: i % 2 ? "#fff6e8" : a, foot: 0.9 }; k.quad([l, 2.7, 1.9], [r, 2.7, 1.9], [r, 3.5, -1.8], [l, 3.5, -1.8], q); k.quad([l, 2.35, 1.92], [r, 2.35, 1.92], [r, 2.7, 1.9], [l, 2.7, 1.9], q); } k.box(0, 3.3, 0.35, w * 0.86, w * 0.2, 0.12, { color: "#1b2040" }); k.board(0, 3.36, 0.43, w * 0.8, w * 0.18, cell, 1.1);
}
/** A balloon with a basket, striped. */
export function balloon(k: Kit, r: number, a: string, b: string): void {
  k.round(0, 0, 0, [[r * 0.22, 0], [r * 0.6, r * 0.55], [r * 0.93, r * 1.1], [r, r * 1.55], [r * 0.82, r * 2.05], [r * 0.45, r * 2.36], [0, r * 2.45]], 16, (_, i) => ({ color: (i >> 1) % 2 ? a : b, foot: 0.8, glow: 0.28 })); k.box(0, -r * 0.55, 0, r * 0.3, r * 0.24, r * 0.3, { color: "#9a6a3c" }); for (const e of [-1, 1]) for (const f of [-1, 1]) k.beam([e * r * 0.13, -r * 0.32, f * r * 0.13], [e * r * 0.18, 0.05, f * r * 0.18], r * 0.02, { color: "#f1e6d0" }); k.ball(0, -r * 0.1, 0, r * 0.07, { color: "#ffb04a", glow: 4 }, 1.6, 0);
}
/** Bulbs on a wire between two places. */
export function string(k: Kit, a: V3, b: V3, sag: number, colors: string[], every = 1.6, size = 0.15): void {
  k.put(a[0], a[1], a[2]); const d: V3 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], n = Math.max(2, Math.round(Math.hypot(...d) / every)), at = (t: number): V3 => [d[0] * t, d[1] * t - sag * 4 * t * (1 - t), d[2] * t]; for (let i = 0; i < n; i += 2) k.beam(at(i / n), at(Math.min(1, (i + 2) / n)), 0.035, { color: "#20243f" }); for (let i = 1; i < n; i++) { const [x, y, z] = at(i / n); k.round(x, y - size * 2, z, [[0, 0], [size, size], [0, size * 2]], 4, { color: colors[i % colors.length], glow: 3 }); }
}
/** A round arm along a line, thinner towards its end. `paint` gets the step along it and the side: 0 looks down. */
export function tube(k: Kit, line: readonly V3[], thick: (t: number) => number, sides: number, paint: (i: number, j: number) => Paint): void {
  const n = line.length - 1, rings = line.map((p, i) => { const a = line[Math.max(0, i - 1)], b = line[Math.min(n, i + 1)], d = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = Math.hypot(...d) || 1, f = [d[0] / l, d[1] / l, d[2] / l]; let r = [f[2], 0, -f[0]]; const m = Math.hypot(...r); r = m > 0.05 ? r.map((q) => q / m) : [1, 0, 0]; const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]], R = thick(i / n); return Array.from({ length: sides }, (_, j): V3 => { const g = ((j - 0.5) / sides) * 6.2832 - 1.5708, c = Math.cos(g) * R, s = Math.sin(g) * R; return [p[0] + r[0] * c + u[0] * s, p[1] + r[1] * c + u[1] * s, p[2] + r[2] * c + u[2] * s]; }); });
  for (let i = 0; i < n; i++) for (let j = 0; j < sides; j++) { const e = (j + 1) % sides; k.quad(rings[i][e], rings[i][j], rings[i + 1][j], rings[i + 1][e], paint(i, j)); }
}

// ---------------------------------------------------------------- what holds a cup together

/** Dave missed his flight, and is late on every track of the One Day Cup. A straw hat, a shirt with flowers, socks in sandals and a pink suitcase. He looks along `turn`. */
export function dave(k: Kit, x: number, y: number, z: number, turn: number, pose: "run" | "sleep" | "wait" | "wave", size = 1.4): void {
  k.put(x, y, z, turn, size);
  const sit = pose === "sleep" || pose === "wait", run = pose === "run", hip = sit ? 0.66 : 0.74, lean = run ? 0.24 : pose === "sleep" ? -0.1 : 0, skin: Paint = { color: "#e8a070" }, shirt: Paint = { color: "#12b5a6" }, shorts: Paint = { color: "#f0dcae" }, white: Paint = { color: "#ffffff" }, straw: Paint = { color: "#ffd98a" }, dark: Paint = { color: "#17131f" };
  for (const e of [-1, 1]) {
    const w = e * 0.17, knee: V3 = sit ? [0.46, hip, w] : run ? [e * 0.34, 0.46, w] : [0.03, 0.42, w], foot: V3 = sit ? [0.5, 0.1, w] : run ? [e > 0 ? 0.42 : -0.72, e > 0 ? 0.1 : 0.42, w] : [0, 0.1, w];
    k.beam([0, hip, w], knee, 0.25, shorts); k.beam(knee, foot, 0.14, white); k.box(foot[0] + 0.08, foot[1] - 0.1, w, 0.36, 0.1, 0.18, { color: "#8a5a34" });
  }
  // The shirt, with flowers all around.
  k.round(lean * 0.4, hip - 0.1, 0, [[0.27, 0], [0.36, 0.24], [0.3, 0.6], [0.12, 0.76]], 9, shirt); for (let i = 0; i < 9; i++) { const a = i * 2.4, h = 0.12 + (i % 3) * 0.2; k.ball(lean * 0.4 + Math.cos(a) * 0.32, hip - 0.1 + h, Math.sin(a) * 0.32, 0.075, { color: i % 2 ? "#ffd23d" : "#ff6fa8" }, 1, 0); }
  // A head as round as the helmets of everybody else, but with nothing on it except a hat, a moustache and hope.
  const top = hip + 0.98, X = lean; k.ball(X, top, 0, 0.34, skin); k.ball(X + 0.35, top - 0.04, 0, 0.07, { color: "#d9825a" }, 1, 0); k.box(X + 0.32, top - 0.17, 0, 0.08, 0.08, 0.34, { color: "#6b3d1e" });
  for (const e of [-1, 1]) if (pose === "sleep") k.box(X + 0.32, top + 0.05, e * 0.13, 0.04, 0.03, 0.13, dark); else { k.ball(X + 0.28, top + 0.07, e * 0.13, 0.1, white, 1.2, 1, 1); k.ball(X + 0.365, top + 0.07, e * 0.13, 0.045, dark, 1.2, 0, 1); }
  const hat = pose === "sleep" ? 0.12 : 0; k.round(X + hat, top + 0.16, 0, [[0.3, 0], [0.62, 0], [0.62, 0.05], [0.32, 0.08]], 12, straw); k.round(X + hat, top + 0.22, 0, [[0.33, 0], [0.32, 0.1]], 12, { color: "#e8435a" }); k.round(X + hat, top + 0.32, 0, [[0.32, 0], [0.26, 0.16], [0, 0.2]], 12, straw);
  // One arm says what he is doing, and in the hand is a ticket that nobody wants any more.
  const high = hip + 0.5, arm = (e: number, elbow: V3, hand: V3) => { k.beam([lean * 0.4, high, e * 0.3], elbow, 0.17, shirt); k.beam(elbow, hand, 0.12, skin); k.ball(hand[0], hand[1], hand[2], 0.1, skin, 1, 0); }, ticket = (h: V3) => k.box(h[0] + 0.06, h[1] + 0.05, h[2], 0.04, 0.34, 0.2, white, { top: { color: "#e8435a" } });
  if (pose === "wave") { arm(1, [0.08, high + 0.4, 0.62], [0.1, high + 0.95, 0.72]); ticket([0.1, high + 0.95, 0.72]); arm(-1, [0.06, high + 0.35, -0.62], [0.1, high + 0.9, -0.8]); }
  else if (run) { arm(1, [0.42, high - 0.05, 0.42], [0.8, high + 0.3, 0.36]); ticket([0.8, high + 0.3, 0.36]); arm(-1, [-0.3, high - 0.16, -0.42], [-0.62, high - 0.2, -0.46]); }
  else { arm(1, [0.12, high - 0.32, 0.44], [0.42, hip + 0.14, 0.26]); ticket([0.42, hip + 0.14, 0.26]); arm(-1, [0.12, high - 0.32, -0.44], [0.42, hip + 0.14, -0.26]); }
  // His suitcase: he drags it, sits on it, or has put it down.
  const pink: Paint = { color: "#ff5fa2" }, c: V3 = sit ? [-0.05, 0, 0] : run ? [-0.95, 0.12, -0.5] : [-0.1, 0, -0.95], [w, h, d] = sit ? [0.62, 0.52, 1.05] : [0.34, 0.78, 0.6];
  k.box(...c, w, h, d, pink); for (const e of [-0.28, 0.28]) k.box(c[0], c[1] + 0.01, c[2] + e * d, w + 0.03, h + 0.02, 0.07, { color: "#a3265f" }); k.box(c[0] + w / 2 + 0.01, c[1] + h * 0.5, c[2], 0.03, 0.2, 0.2, { color: "#ffd23d" });
  if (!sit) { for (const e of [-1, 1]) k.beam([c[0], c[1] + h, c[2] + e * 0.12], [c[0], c[1] + h + 0.3, c[2] + e * 0.12], 0.04, dark); k.box(c[0], c[1] + h + 0.28, c[2], 0.05, 0.05, 0.3, dark); }
}

/** A left sock, which lies somewhere on every track of the Shrunk Cup. The right one was never found. */
export function sock(k: Kit, x: number, y: number, z: number, turn: number, size = 1, a = "#8fe3c4", b = "#ff6f61"): void {
  k.put(x, y, z, turn, size); const paint = (i: number): Paint => ({ color: i & 1 ? b : a });
  tube(k, [[-2.6, 0.42, 0.2], [-2, 0.44, 0.1], [-1.4, 0.46, 0], [-0.8, 0.46, 0], [-0.2, 0.48, 0.05], [0.35, 0.5, 0.35], [0.6, 0.48, 0.95], [0.62, 0.44, 1.5], [0.62, 0.4, 1.95]], (t) => (t > 0.95 ? 0.12 : t > 0.55 && t < 0.72 ? 0.56 : 0.45), 8, paint);
}

/** The inside of a room: four walls with a skirting board, and a ceiling. For places where you are small, or that are indoors. It is one shape without shadows; windows and doors go in front of a wall. */
export function room(light: Light, o: { x0: number; x1: number; z0: number; z1: number; floor: number; high: number; wall: string; ceiling?: string; skirting?: string }): THREE.Object3D[] {
  const k = new Kit(light, true), { x0, x1, z0, z1, floor, high } = o, top = floor + high, foot = floor + high * 0.05, part = 60; k.put(0, 0, 0);
  // Pieces, because every corner of a piece knows how much light falls on it.
  const side = (ax: number, az: number, bx: number, bz: number) => { const n = Math.max(1, Math.round(Math.hypot(bx - ax, bz - az) / part)), rows = Math.max(1, Math.round((top - foot) / part)), at = (i: number, y: number): V3 => [ax + ((bx - ax) * i) / n, y, az + ((bz - az) * i) / n]; for (let i = 0; i < n; i++) { k.quad(at(i, floor), at(i + 1, floor), at(i + 1, foot), at(i, foot), { color: o.skirting ?? "#f4f0e6" }); for (let r = 0; r < rows; r++) { const lo = foot + ((top - foot) * r) / rows, hi = foot + ((top - foot) * (r + 1)) / rows; k.quad(at(i, lo), at(i + 1, lo), at(i + 1, hi), at(i, hi), { color: o.wall }); } } };
  side(x0, z0, x1, z0); side(x1, z0, x1, z1); side(x1, z1, x0, z1); side(x0, z1, x0, z0);
  if (o.ceiling) { const n = Math.max(1, Math.round((x1 - x0) / part)), m = Math.max(1, Math.round((z1 - z0) / part)), X = (i: number) => x0 + ((x1 - x0) * i) / n, Z = (i: number) => z0 + ((z1 - z0) * i) / m; for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) k.quad([X(i), top, Z(j)], [X(i + 1), top, Z(j)], [X(i + 1), top, Z(j + 1)], [X(i), top, Z(j + 1)], { color: o.ceiling }); }
  return k.meshes(false);
}

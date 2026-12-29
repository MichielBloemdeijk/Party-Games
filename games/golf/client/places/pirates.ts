import { ball, hoop, lathe, rod, type Clay } from "../../../../core/client/clay.ts";
import { software } from "../../../../core/client/device.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { THIN } from "../../course.ts";
import { at, duck, folk } from "../folk.ts";
import { ROUND } from "../kerb.ts";
import type { Isle, Place, Yard } from "../place.ts";
import { barrel, beam, bendy, crate, flag, palm } from "../props.ts";

// Small islands at sunset. The treasure is real, and so is the kraken.

const PLANK = "#a86f42", DARK = "#7a4b2f", ROPE = "#e5c791", INKY = "#8a55c9", SUCK = "#ffc4dd", RED = "#e23f46", BONE = "#fff4dc";

function skull(c: Clay, x: number, y: number, z: number, size: number, turn: [number, number, number] = [0, 0, 0]): void { const old = c.frame.clone(); at(c, x, y, z, turn[1], size, () => { c.add(ball(14), BONE, 0, 0.1, 0, { size: [0.5, 0.45, 0.42], top: BONE }); c.add(bevel(0.46, 0.26, 0.34, 0.08), BONE, 0, -0.3, 0.06); for (const s of [-1, 1]) c.add(ball(10), "#2a1d2e", s * 0.19, 0.08, 0.34, { size: [0.13, 0.15, 0.1] }); c.add(ball(6), "#2a1d2e", 0, -0.1, 0.4, { size: 0.06 }); }); c.frame.copy(old); }
function ship(c: Clay): void {
  // The hull: rows of planks that get wider towards the top.
  for (let r = 0; r < 6; r++) { const wide = 0.95 + r * 0.17 - (r === 5 ? 0.02 : 0), y = -0.4 + r * 0.34, long = 3.5 + r * 0.2; c.add(bevel(long * 1.55, 0.36, wide * 2, 0.08), r === 4 ? "#ffc23d" : r % 2 ? PLANK : "#96603a", -0.4, y, 0); c.add(rod(wide, 0.36, wide, 20), r === 4 ? "#ffc23d" : r % 2 ? PLANK : "#96603a", long * 0.77 - 0.4, y, 0, { size: [1.35, 1, 1] }); }
  c.add(bevel(5.2, 0.1, 2.9, 0.03), "#d39c62", -0.2, 1.52, 0); c.add(bevel(1.9, 1.1, 3.4, 0.1), PLANK, -2.8, 1.75, 0); c.add(bevel(2.1, 0.2, 3.6, 0.06), "#ffc23d", -2.8, 2.35, 0); c.add(bevel(1.7, 0.08, 3.2, 0.03), "#d39c62", -2.8, 2.48, 0);
  for (const s of [-1, 1]) { c.add(bevel(5.4, 0.36, 0.14, 0.05), DARK, 0, 1.75, s * 1.72); for (let i = 0; i < 4; i++) { c.add(rod(0.15, 0.7, 0.19, 12), "#2f3346", -1.2 + i * 1.05, 0.95, s * 1.85, { turn: [s * Math.PI / 2, 0, 0] }); } }
  for (const [x, high, wide] of [[-1.3, 5.6, 3.5], [1.3, 5, 3]] as const) { c.add(rod(0.16, high, 0.1, 10), DARK, x, 1.4 + high / 2, 0); beam(c, DARK, [x, high - 0.1, -wide / 2 - 0.2], [x, high - 0.1, wide / 2 + 0.2], 0.08); beam(c, DARK, [x, 2.7, -wide / 2 - 0.2], [x, 2.7, wide / 2 + 0.2], 0.08);
    // Sails full of wind.
    for (let i = 0; i < 6; i++) for (let k = 0; k < 7; k++) { const u = (i + 0.5) / 6, v = (k + 0.5) / 7 - 0.5; c.add(bevel(0.07, (high - 2.8) / 5.5, wide / 6.7, 0.02), k % 2 ? RED : BONE, x + 0.15 + Math.sin(u * Math.PI) * 0.62 * (1 - v * v * 2), 2.75 + u * (high - 2.9), v * wide, { turn: [0, v * 1.1, Math.cos(u * Math.PI) * 0.55], top: k % 2 ? "#f2595f" : "#ffffff" }); } }
  beam(c, DARK, [3, 1.4, 0], [5.2, 2.7, 0], 0.13, 0.07); flag(c, -1.3, 6.8, 0, 1.2, "#26263a"); skull(c, 3.35, 0.9, 0, 0.9, [0, Math.PI / 2, 0]); folk(c, { x: -2.7, y: 2.5, z: 0.5, turn: 0.2, color: "#3f8fd8", hat: "pirate", pose: "wave" }); folk(c, { x: 0.2, y: 1.55, z: 0.8, turn: -0.2, color: "#f08a4b", hat: "pirate", pose: "cheer" }); c.add(hoop(0.4, 0.07, Math.PI * 2, 16), GOLD, -3.3, 3, -0.4, { turn: [0, 1, 0] });
}
const GOLD = "#ffcb3d";
function tentacle(c: Clay, high: number): void {
  const line = bendy(c, [[0, -0.8, 0, 0.62], [0.1, high * 0.35, 0.1, 0.52], [-0.25, high * 0.72, 0.35, 0.38], [0.25, high, 0.8, 0.27], [0.95, high * 0.92, 0.95, 0.18], [0.9, high * 0.66, 0.75, 0.08]], [INKY, "#7c49b8"], 20, "#b17be8"); line.forEach((p, i) => { if (i % 2 && i < 18) c.add(ball(8), SUCK, p.x, p.y + 0.05, p.z + 0.46 - i * 0.02, { size: [0.16, 0.16, 0.08] }); });
}
function chest(c: Clay): void {
  c.add(bevel(1.5, 0.75, 1, 0.06), "#8f5630", 0, 0.38, 0); c.add(rod(0.52, 1.5, 0.52, 18), "#a9693a", 0, 1.05, -0.62, { turn: [0, 0, Math.PI / 2], size: [0.9, 1, 1] }); for (const x of [-0.6, 0.6]) c.add(bevel(0.14, 0.8, 1.05, 0.03), GOLD, x, 0.39, 0, { metal: true }); c.add(ball(14), "#e0a527", 0, 0.72, 0.05, { size: [0.66, 0.28, 0.42], top: "#ffe06a" }); for (let i = 0; i < 12; i++) c.add(puck(0.12, 0.04, 0.015, 10), "#ffe27a", Math.cos(i * 2.4) * 0.45, 0.86 + (i % 3) * 0.04, Math.sin(i * 2.4) * 0.3, { turn: [i, 0, 0.5], metal: true }); c.add(ball(8), "#ff4f7a", 0.2, 1, 0.1, { size: 0.12 }); c.add(ball(8), "#46d0e8", -0.25, 0.97, 0.2, { size: 0.1 });
  // He found it first, long ago.
  at(c, 1.45, 0, 0.2, -0.5, 1, () => { skull(c, 0, 1, 0, 0.62); for (let i = 0; i < 3; i++) c.add(hoop(0.2, 0.045, Math.PI * 2, 12), BONE, 0, 0.36 + i * 0.13, 0, { turn: [Math.PI / 2, 0, 0], size: [1.2, 0.8, 1] }); c.add(lathe([[0.36, 0], [0.42, 0.12], [0.24, 0.24], [0, 0.28]], 14), "#26263a", 0, 1.24, 0); for (const s of [-1, 1]) beam(c, BONE, [s * 0.12, 0.12, 0.1], [s * 0.3, 0.1, 0.7], 0.05); });
}
function boat(c: Clay): void { for (let r = 0; r < 3; r++) for (const s of [-1, 1]) for (let i = 0; i < 6; i++) { const u = i / 5 - 0.5, bow = Math.cos(u * 2.7); c.add(bevel(0.1, 0.2, 0.52, 0.03), r % 2 ? PLANK : "#c78b55", s * (0.3 + r * 0.1) * (0.5 + bow * 0.75), -0.05 + r * 0.17 + u * u * 0.5, u * 2.4, { turn: [0, s * Math.sin(u * 2.7) * 0.7, 0] }); } c.add(bevel(0.8, 0.08, 1.8, 0.03), DARK, 0, 0, 0); c.add(bevel(1, 0.08, 0.3, 0.03), "#d39c62", 0, 0.3, -0.2); folk(c, { x: 0, y: 0.2, z: -0.1, color: "#f0c24b", hat: "straw", trim: RED, pose: "sit", size: 0.85 }); beam(c, ROPE, [0.25, 0.9, 0.3], [0.9, 1.7, 1.6], 0.03); beam(c, BONE, [0.9, 1.7, 1.6], [0.9, 0, 1.9], 0.012); }

const isles = (h: { w: number; h: number }): Isle[] => [{ x: h.w * 0.12, z: -5.4, r: 3 }, { x: h.w + 5.2, z: h.h * 0.24, r: 2.9 }, { x: -5, z: h.h * 0.48, r: 2.7 }, { x: h.w + 4.8, z: h.h * 0.74, r: 2.6 }, { x: -4.9, z: h.h * 0.86, r: 2.2 }];

export default {
  look: { key: "#ffd3a6", power: 3.7, fill: 1.35, sky: "#b7c0fa", ground: "#a07a62", hazeFrom: 34, hazeTo: 130 },
  ground: { light: "#96c25e", tee: "#7b4a3a", line: "#ffe9bd", sand: ["#ffeec2", "#ecc987"], bank: ["#e2bf85", "#4a9c9c"], slope: ["#d9b46a", "#a87a45"],
    // Grass that turns into beach close to the sea.
    code: { grass: `float wide = 2.7, s = sin((dot(at, vec2(.88, .47)) + (n.r - .5) * 1.6) * 6.2831853 / (wide * 2.)); s = smoothstep(-.25, .25, s); c = mix(base, second, s * .55 + (n.g - .5) * .4); float blade = k.b * .6 + m.b * .4; c *= mix(1., .86 + .28 * blade, fade); float shore = smoothstep(-.42 + (m.r - .5) * .3, -.26 + (m.r - .5) * .3, A.y); c = mix(c, vec3(.98, .8, .5) * (.9 + .12 * k.b), shore); c = mix(c, base * .74, smoothstep(.42 + (k.g - .5) * .3, .08, A.x) * .7 * (1. - shore)); h = (blade * .03 * (1. - shore) + s * .01) * fade; r = .1 - .06 * s;` } },
  land: { colors: ["#f6d697", "#e9bf7a", "#7fb04f"], code: `c = mix(base, second, smoothstep(.35, .7, n.r * .5 + m.g * .5)); float rip = sin((at.y + (m.r - .5) * 1.4) * 9.); h = (k.b * .03 + rip * .012) * fade; c *= .94 + .1 * k.b; float up = smoothstep(.12, .3, vAt.y + (m.r - .5) * .25); c = mix(c, third * (.85 + .3 * k.b), up); c = mix(c * .7, c, smoothstep(-.28, -.08, vAt.y)); r = .1;` },
  kerb: { shape: ROUND(0.42, 0.44), piece: 1.7, gap: 0.05, colors: ["#a86f42", "#97613a", "#b97f4e"], uneven: 0.45 }, wall: { colors: ["#a86f42", "#c48b57"], piece: 0.9 },
  // Rope around the logs, where two of them meet.
  cap: { shape: [[-0.0, 0.1], [0.0, 0.32], [0.05, 0.46], [0.21, 0.5], [0.37, 0.46], [0.45, 0.3], [0.45, 0]], piece: 1.7, gap: 1.46, colors: [ROPE], uneven: 0 },
  sea: true, isles, water: { shallow: "#5fe0d2", deep: "#1e6fae", foam: "#fff3e6", waves: 1.2 }, bed: "#d8b071",
  post: (c, p) => { c.add(lathe([[p.r * 0.9, 0], [p.r, 0.35], [p.r * 0.9, 0.75]], 18), PLANK, 0, 0, 0); c.add(hoop(p.r * 0.95, 0.05, Math.PI * 2, 20), ROPE, 0, 0.5, 0, { turn: [Math.PI / 2, 0, 0] }); },
  block: 0.5,
  // A crab, and he is angry.
  slider: (c, w, d, y) => { const r = Math.min(w, d) * 0.62, l = Math.max(w, d) * 0.5; at(c, 0, y, 0, w >= d ? 0 : Math.PI / 2, 1, () => { c.add(ball(16), "#ff5a36", 0, 0.12, 0, { size: [l * 0.72, 0.3, r], top: "#ff8f5c" }); for (const s of [-1, 1]) { beam(c, "#ff5a36", [s * 0.14, 0.3, r * 0.5], [s * 0.17, 0.58, r * 0.6], 0.04); c.add(ball(10), "#ffffff", s * 0.17, 0.62, r * 0.62, { size: 0.13 }); c.add(ball(6), "#1d1a2b", s * 0.17, 0.64, r * 0.62 + 0.1, { size: 0.06 }); c.add(ball(10), "#ff5a36", s * l * 0.8, 0.28, r * 0.35, { size: [0.23, 0.17, 0.2], top: "#ff8f5c" }); c.add(rod(0.1, 0.28, 0.02, 7), "#ff8f5c", s * l * 0.86, 0.36, r * 0.35 + 0.22, { turn: [1.2, 0, 0] }); } }); },
  // The arms of the kraken, still striped like everything that hits you.
  arm: (c, long) => { const n = Math.max(4, Math.round(long / 0.42)), step = long / n; for (let k = 0; k < n; k++) { const u = k / n, r = THIN * (1.25 - u * 0.25); c.add(rod(r, step * 1.02, r, 12), k % 2 ? "#fff3dc" : "#f2364f", step * (k + 0.5), 0.36, 0, { turn: [0, 0, Math.PI / 2] }); if (k % 2) for (const s of [-0.5, 0.5]) c.add(ball(6), SUCK, step * (k + 0.5) + s * step * 0.45, 0.36 + r * 0.92, 0, { size: [0.06, 0.03, 0.06] }); } c.add(ball(12), "#f2364f", long - 0.02, 0.36, 0, { size: [THIN, THIN * 1.1, THIN] }); },
  hub: (c) => { c.add(ball(20), INKY, 0, 0.5, 0, { size: [0.72, 0.62, 0.72], top: "#b17be8" }); c.add(ball(18), INKY, 0, 0.95, -0.08, { size: [0.6, 0.6, 0.62], top: "#c08cf0" }); for (const s of [-1, 1]) { c.add(ball(12), "#fff8e0", s * 0.24, 1.12, 0.42, { size: 0.2 }); c.add(ball(8), "#1d1530", s * 0.24, 1.18, 0.57, { size: 0.095 }); beam(c, "#5a2f8f", [s * 0.08, 1.33, 0.52], [s * 0.42, 1.45, 0.42], 0.05); } for (const [a, r] of [[2.4, 0.4], [3.6, 0.36], [3, 0.2]]) c.add(ball(8), SUCK, Math.sin(a) * r, 1.42 - r * 0.25, Math.cos(a) * r, { size: [0.09, 0.04, 0.09] }); },

  dress(y) {
    const { w, h } = y.hole, c = y.clay, list = isles(y.hole), land = (i: number, dx: number, dz: number) => ({ x: list[i].x + dx, z: list[i].z + dz, y: y.y(list[i].x + dx, list[i].z + dz) });
    // The ship lies behind the hole and rocks on the waves.
    const o = y.keep("pirates-ship", ship, w * 0.7, y.wet, -7.6, -0.95); y.take(w * 0.7, -7.6, 5); y.tick((t) => { o.position.y = y.wet + Math.sin(t * 0.9) * 0.09; o.rotation.z = Math.sin(t * 0.7) * 0.03; o.rotation.x = Math.sin(t * 0.55) * 0.045; });
    arms(y);
    for (const [i, trees] of ([[[-1, -0.6, 4], [0.9, -1, 3.2]], [[0.9, -0.7, 3.9], [1.3, 0.8, 3]], [[-0.7, -0.4, 3.8], [-1.1, 0.9, 3]], [[0.9, 0.3, 3.7]], [[-0.7, 0, 3.4]]] as [number, number, number][][]).entries()) for (const [dx, dz, high] of trees) { const p = land(i, dx, dz); if (y.free(p.x, p.z, high, 1.5)) palm(c, p.x, p.y - 0.1, p.z, high, 0.7, dx > 0 ? 0.5 : 2.6); }
    const a = land(1, -0.9, 0.5); if (y.free(a.x, a.z, 1.4, 1)) { y.keep("pirates-chest", chest, a.x, a.y, a.z, -0.4, 0.95); beam(c, RED, [a.x - 1.2, a.y + 0.06, a.z + 1], [a.x - 0.5, a.y + 0.06, a.z + 1.6], 0.09); beam(c, RED, [a.x - 0.5, a.y + 0.06, a.z + 1], [a.x - 1.2, a.y + 0.06, a.z + 1.6], 0.09); }
    const b = land(2, 0.7, 0.2); if (y.free(b.x, b.z, 1.8, 0.8)) { folk(c, { x: b.x, y: b.y, z: b.z, turn: 1, color: "#ff8a5c", hat: "pirate", pose: "wave" }); barrel(c, b.x - 0.4, b.y, b.z + 1.1, 0.8); crate(c, b.x - 1.2, b.y - 0.05, b.z + 0.9, 0.4, 0.85); at(c, b.x - 1.2, b.y + 0.75, b.z + 0.9, 0.7, 0.8, () => { c.add(ball(10), "#ff4b3e", 0, 0.32, 0, { size: [0.2, 0.32, 0.2] }); c.add(ball(10), "#ff4b3e", 0, 0.7, 0.04, { size: 0.18 }); c.add(rod(0.08, 0.2, 0.01, 6), "#ffcf3f", 0, 0.68, 0.24, { turn: [1.9, 0, 0] }); for (const s of [-1, 1]) c.add(ball(8), "#2f8fe0", s * 0.2, 0.32, -0.04, { size: [0.06, 0.28, 0.16] }); }); }
    const d = land(3, -0.4, 0.4); if (y.free(d.x, d.z, 1.6, 0.8)) { folk(c, { x: d.x, y: d.y + 0.1, z: d.z, turn: 0.6, color: "#f4a742", hat: "pirate", pose: "sleep" }); barrel(c, d.x - 0.9, d.y, d.z - 0.7, 0.8, undefined, undefined, 1); }
    const e = land(0, 0.6, 1); if (y.free(e.x, e.z, 1.6, 0.8)) { folk(c, { x: e.x, y: e.y, z: e.z, turn: 0.4, color: "#4fb0a0", hat: "pirate", pose: "cheer" }); skull(c, e.x + 1.3, e.y + 0.35, e.z - 0.2, 0.7, [0, 0.4, 0]); }
    // A fisherman, fins that go round, and things that fell overboard.
    for (const [x, z] of [[-3.6, h * 0.66], [w + 3.6, h * 0.5]]) if (y.free(x, z, 1.7, 1.4)) { const g = y.keep("pirates-boat", boat, x, y.wet + 0.1, z, x < 0 ? 0.7 : -0.8); y.tick((t) => { g.rotation.z = Math.sin(t * 1.1) * 0.07; g.position.y = y.wet + 0.12 + Math.sin(t * 1.3) * 0.05; }); break; }
    [[-3.4, h * 0.2], [w + 3.2, h * 0.94]].forEach(([x, z], i) => { const g = y.keep("pirates-fin", (k) => { for (let n = 0; n < 4; n++) k.add(bevel(0.09, 0.2, 0.62 - n * 0.14, 0.03), "#5f7391", 0, 0.05 + n * 0.17, -n * 0.1); }, x, y.wet, z); y.tick((t) => { const q = t * 0.5 + i * 2; g.position.set(x + Math.cos(q) * 1.1, y.wet, z + Math.sin(q) * 1.1); g.rotation.y = -q; }); });
    y.spots(9, 0.6, 0.6, { from: 1.4, to: 9, seed: 14, apart: 3, ok: (x, z) => y.y(x, z) < y.wet - 0.1 }).forEach((p, i) => { if (i % 3 === 0) barrel(c, p.x, y.wet - 0.3, p.z, 0.75, undefined, undefined, 0.6 + i); else if (i % 3 === 1) c.add(bevel(0.34, 0.1, 1.7, 0.03), PLANK, p.x, y.wet + 0.03, p.z, { turn: [0, i * 1.3, 0.05] }); else duck(c, p.x, y.wet - 0.05, p.z, i, 0.6); });
    y.rocks(y.spots(software ? 6 : 14, 0.8, 0.7, { from: 1.2, to: 16, seed: 31 }).map((p, i) => ({ ...p, y: y.wet - 0.12, size: 0.42 + (i % 4) * 0.17 })), "#a08a8a");
    gulls(y);
  },
} satisfies Place;

function arms(y: Yard): void {
  const { w, h } = y.hole; [[w + 2.4, -1.8, 2.7], [-2.5, h * 0.3, 2.3], [w + 2.6, h * 0.46, 2.2], [-2.6, -2, 2.9]].forEach(([x, z, high], i) => { if (!y.free(x, z, high, 1)) return; y.take(x, z, 1.2); const g = y.keep(`pirates-arm${i % 2}`, (c) => tentacle(c, i % 2 ? 2.4 : 2.9), x, y.wet, z, x < 0 ? 0.5 : -0.9); y.tick((t) => { g.rotation.z = Math.sin(t * 0.9 + i * 1.7) * 0.1; g.rotation.x = Math.sin(t * 0.7 + i) * 0.08; }); });
}
function gulls(y: Yard): void {
  const { w } = y.hole; for (let i = 0; i < 3; i++) { const g = y.keep("pirates-gull", (c) => { c.add(ball(10), "#ffffff", 0, 0, 0, { size: [0.14, 0.12, 0.34], top: "#ffffff" }); for (const s of [-1, 1]) { c.add(ball(8), "#ffffff", s * 0.35, 0.06, 0, { size: [0.34, 0.03, 0.13], turn: [0, 0, s * 0.3], top: "#ffffff" }); c.add(ball(8), "#7f8aa5", s * 0.78, 0.1, -0.05, { size: [0.24, 0.025, 0.09], turn: [0, s * 0.3, -s * 0.15] }); } c.add(rod(0.04, 0.14, 0.01, 6), "#ffb02e", 0, 0, 0.4, { turn: [Math.PI / 2, 0, 0] }); }); y.tick((t) => { const a = t * 0.3 + i * 2.1, r = 4.5 + i; g.position.set(w / 2 + Math.cos(a) * r, 4.6 + i * 0.4, -6 + Math.sin(a) * 2.2); g.rotation.set(0, -a, Math.sin(t * 2 + i) * 0.15 - 0.2); }); }
}

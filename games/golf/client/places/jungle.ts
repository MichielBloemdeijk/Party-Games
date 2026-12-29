import { ball, hoop, lathe, rod, star, type Clay } from "../../../../core/client/clay.ts";
import { software } from "../../../../core/client/device.ts";
import { flowers, grass } from "../../../../core/client/nature.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { at, folk } from "../folk.ts";
import { SQUARE } from "../kerb.ts";
import type { Place, Yard } from "../place.ts";
import { beam, bendy, crate, crocodile, palm, smoke } from "../props.ts";

// A temple that nobody was supposed to find. The monkeys sell tickets now.

const SAND = "#d9bd8a", LIGHT = "#f0dcb0", DARK = "#a98a5e", MOSS = "#7fae3f", DEEP = "#2f7a3c", LEAF = "#9ed24a", EYES = "#5dfff0";

function temple(c: Clay): void {
  // Steps, each a bit smaller, with a stair up the middle and a face at the top.
  for (let i = 0; i < 5; i++) { const w = 8.4 - i * 1.45; c.add(bevel(w, 0.95, w * 0.8, 0.12), i % 2 ? SAND : "#ccae7a", 0, 0.45 + i * 0.9, 0, { top: LIGHT }); for (const s of [-1, 1]) c.add(ball(10), MOSS, s * (w / 2 - 0.3), 0.92 + i * 0.9, w * 0.36, { size: [0.5, 0.1, 0.34], top: "#a9cf56" }); for (let k = 0; k < 4; k++) if (Math.abs(k - 1.5) > 0.6 || i > 3) c.add(bevel(0.5, 0.42, 0.1, 0.04), DARK, (k - 1.5) * w * 0.27, 0.48 + i * 0.9, w * 0.4 + 0.02); }
  for (let i = 0; i < 13; i++) c.add(bevel(1.9, 0.3, 0.5, 0.05), i % 2 ? LIGHT : SAND, 0, 0.2 + i * 0.3, 3.95 - i * 0.235, { top: LIGHT }); for (const s of [-1, 1]) for (let i = 0; i < 5; i++) c.add(bevel(0.36, 0.7, 0.7, 0.08), DARK, s * 1.15, 0.65 + i * 0.86, 3.6 - i * 0.6);
  c.add(bevel(2.5, 1.7, 1.9, 0.1), SAND, 0, 5.2, 0, { top: LIGHT }); c.add(bevel(3, 0.4, 2.3, 0.1), DARK, 0, 6.15, 0, { top: LIGHT }); c.add(bevel(1, 1, 0.2, 0.1), "#2a2030", 0, 4.95, 0.95); for (const s of [-1, 1]) { c.add(bevel(0.42, 0.26, 0.12, 0.05), EYES, s * 0.72, 5.62, 0.98, { glow: 1.5 }); c.add(bevel(0.62, 0.16, 0.2, 0.05), DARK, s * 0.72, 5.86, 0.98, { turn: [0, 0, s * 0.3] }); } for (let i = 0; i < 4; i++) c.add(rod(0.11, 0.24, 0.01, 4), LIGHT, -0.36 + i * 0.24, 5.34, 1.02, { turn: [Math.PI, 0, 0] });
}
function head(c: Clay): void {
  c.add(bevel(1.7, 2.3, 1.5, 0.22), SAND, 0, 1.1, 0, { top: LIGHT }); c.add(bevel(1.9, 0.5, 1.7, 0.16), DARK, 0, 2.35, 0, { top: LIGHT }); c.add(bevel(1.5, 0.28, 0.4, 0.1), SAND, 0, 1.8, 0.75); c.add(bevel(0.36, 0.8, 0.5, 0.12), SAND, 0, 1.3, 0.85, { top: LIGHT }); c.add(bevel(0.9, 0.2, 0.24, 0.07), DARK, 0, 0.65, 0.76); for (const s of [-1, 1]) { c.add(bevel(0.36, 0.2, 0.12, 0.04), "#3a2c34", s * 0.45, 1.52, 0.74); c.add(bevel(0.24, 0.8, 0.5, 0.08), DARK, s * 0.95, 1.3, 0); } c.add(ball(12), MOSS, -0.35, 2.62, 0.1, { size: [0.75, 0.16, 0.66], top: "#a9cf56" }); c.add(ball(10), MOSS, 0.6, 2.58, -0.3, { size: [0.4, 0.12, 0.4], top: "#a9cf56" });
}
/** As long as a bus, with a taste for golf balls. */
function snake(c: Clay): void {
  const line = bendy(c, [[-0.4, 0.05, -4.2, 0.07], [0.9, 0.24, -3.1, 0.26], [-0.8, 0.34, -1.6, 0.4], [0.9, 0.38, 0, 0.45], [-0.6, 0.38, 1.5, 0.44], [0.2, 0.75, 2.7, 0.4], [0.5, 1.35, 3.1, 0.36], [0.62, 1.5, 3.7, 0.34]], ["#f08a2c", "#ffd04a", "#f08a2c", "#7d3f86"], 40);
  const p = line[line.length - 1]; at(c, p.x, p.y, p.z, 0.15, 1, () => { c.add(ball(16), "#f08a2c", 0, 0.05, 0.25, { size: [0.52, 0.36, 0.66], top: "#ffb450" }); for (const s of [-1, 1]) { c.add(ball(10), "#fff8d8", s * 0.27, 0.32, 0.4, { size: 0.16 }); c.add(ball(6), "#22192c", s * 0.28, 0.36, 0.53, { size: [0.05, 0.1, 0.05] }); beam(c, "#ff3d64", [0, -0.05, 0.85], [s * 0.12, -0.08, 1.25], 0.025); } });
}
function monkey(c: Clay, x: number, y: number, z: number, turn: number, size: number, fun: number): void {
  const F = fun % 2 ? "#8a5a3a" : "#6f4630", S = "#f2c698"; at(c, x, y, z, turn, size, () => {
    c.add(ball(12), F, 0, 0.42, 0, { size: [0.32, 0.38, 0.28] }); c.add(ball(10), S, 0, 0.4, 0.13, { size: [0.21, 0.27, 0.18] }); c.add(ball(14), F, 0, 1, 0, { size: 0.34 }); c.add(ball(12), S, 0, 0.94, 0.14, { size: [0.26, 0.24, 0.24] }); for (const s of [-1, 1]) { c.add(ball(10), F, s * 0.36, 1.04, 0, { size: [0.13, 0.14, 0.07] }); c.add(ball(8), "#ffffff", s * 0.1, 1.05, 0.3, { size: 0.085 }); c.add(ball(6), "#1d1a24", s * 0.1, 1.05, 0.37, { size: 0.045 }); c.add(ball(8), F, s * 0.18, 0.08, 0.14, { size: [0.13, 0.09, 0.22] }); }
    bendy(c, [[0, 0.2, -0.25, 0.06], [0.1, 0.1, -0.6, 0.06], [0.3, 0.45, -0.8, 0.05], [0.15, 0.7, -0.7, 0.045]], [F], 9);
    if (fun % 3 === 0) for (const s of [-1, 1]) beam(c, F, [s * 0.28, 0.6, 0], [s * 0.6, 1.25, 0.05], 0.085); else { beam(c, F, [-0.28, 0.6, 0], [-0.42, 0.25, 0.25], 0.085); beam(c, F, [0.28, 0.6, 0], [0.45, 0.72, 0.4], 0.085); bendy(c, [[0.42, 0.62, 0.42, 0.04], [0.5, 0.82, 0.5, 0.09], [0.46, 1.06, 0.46, 0.04]], ["#ffdb3f"], 6); }
    if (fun % 4 === 1) { c.add(rod(0.2, 0.2, 0.2, 14), "#e23f46", 0, 1.38, 0); c.add(rod(0.03, 0.14, 0.03, 6), "#ffcf3f", 0.08, 1.52, 0); }
  });
}
function torch(c: Clay, x: number, y: number, z: number): void { c.add(rod(0.09, 1.5, 0.12, 9), "#8a5a3a", x, y + 0.75, z); c.add(lathe([[0.12, 0], [0.26, 0.2], [0.24, 0.32]], 14), DARK, x, y + 1.45, z); c.add(ball(10), "#ff9a2e", x, y + 1.88, z, { size: [0.17, 0.27, 0.17], glow: 1.7 }); c.add(ball(8), "#ffe27a", x, y + 1.82, z + 0.05, { size: [0.1, 0.17, 0.1], glow: 2 }); }
/** Large leaves, each with a fold in the middle. */
function leaves(c: Clay, x: number, y: number, z: number, r: number, n: number, turn: number): void { for (let i = 0; i < n; i++) { const a = turn + (i / n) * Math.PI * 2, up = i % 2 ? 0.75 : 0.35, l = r * (i % 2 ? 0.75 : 1); for (let k = 0; k < 3; k++) { const u = (k + 0.6) / 3; c.add(ball(8), DEEP, x + Math.cos(a) * l * u, y + 0.1 + Math.sin(u * 2.3) * up * r * 0.6, z + Math.sin(a) * l * u, { size: [l * 0.32, 0.045, l * 0.25 * Math.sin(0.5 + u * 2.3)], turn: [0, -a, 0.8 - u * 1.3], top: i % 3 ? LEAF : "#6cc04c" }); } } }
function camp(c: Clay): void {
  for (const x of [-1.6, 1.6]) c.add(rod(0.13, 2, 0.1, 9), "#8a5a3a", x, 1, 0); for (let i = 0; i < 9; i++) { const u = i / 8 - 0.5; c.add(bevel(0.38, 0.07, 1.05, 0.03), i % 2 ? "#fff3dc" : "#e8604c", u * 2.9, 0.75 + u * u * 3.2, 0, { turn: [0, 0, u * 2.1] }); } at(c, 0.5, 0.75, 0, -Math.PI / 2, 0.85, () => folk(c, { x: 0, y: 0, z: 0.1, color: "#d8b46a", hat: "straw", trim: "#8a5a3a", pose: "sleep" })); crate(c, -0.6, 0, 1.2, 0.3, 0.7); c.add(bevel(0.9, 0.03, 0.6, 0.01), "#fff3dc", -0.6, 0.66, 1.2, { turn: [0, 0.5, 0] }); beam(c, "#e23f46", [-0.85, 0.69, 1.1], [-0.4, 0.69, 1.3], 0.025);
}

export default {
  look: { power: 3.9, key: "#fff0c0", sky: "#bfe0e0", ground: "#6c8050", fill: 0.95, haze: "#c5e6cf", hazeFrom: 32, hazeTo: 120 },
  ground: { light: "#61914b", tee: "#80543c", line: "#ffefc4", bank: ["#9a7a50", "#3f8a78"], slope: ["#e9b26a", "#a8683c"], arrow: "#fff6d2", sand: ["#f3dfa4", "#d3b26a"] },
  // Old leaves and moss.
  land: { colors: ["#3f6f34", "#5f8f3a", "#6d5234"], code: `c = mix(base, second, smoothstep(.3, .7, n.r * .55 + m.g * .45)); float dirt = smoothstep(.52, .64, n.b * .5 + m.b * .3 + k.g * .2) ; c = mix(c, third, dirt * .75); vec2 q = at * 2.4 + k.rg, f = floor(q), p = fract(q) - .5; float a_ = rnd(f) * 6.28; p = mat2(cos(a_), -sin(a_), sin(a_), cos(a_)) * p; float leaf = smoothstep(.02, -.02, abs(p.y) - .16 * (1. - 5. * p.x * p.x)) * step(.62, rnd(f + 3.)) * fade; c = mix(c, mix(vec3(.55, .4, .14), vec3(.4, .55, .16), rnd(f + 8.)) * .8, leaf * .8); c *= .8 + .35 * mix(.5, k.b, fade); h = (m.r * .07 + leaf * .03 + k.b * .03) * fade; r = .1;` },
  kerb: { shape: SQUARE(0.46, 0.46, -0.75, 0.1), piece: 1.12, gap: 0.05, colors: ["#e2c896", "#d3b57f", "#ecd6a8", "#c4a673"], uneven: 0.5 }, wall: { colors: ["#e2c896", "#c4a673"], piece: 0.8 }, stuff: "plaster",
  cap: { shape: [[0.06, 0.4], [0.09, 0.5], [0.24, 0.54], [0.44, 0.49], [0.5, 0.36], [0.49, 0.1]], piece: 2.1, gap: 1.25, colors: ["#86b440", "#739f38", "#9cc650"], uneven: 0.95 },
  water: { shallow: "#5fd3b4", deep: "#16708a", foam: "#f2fff4" }, bed: "#7a6038",
  high: (x, z, d) => Math.max(0, d - 5) * 0.1 * (1.1 + Math.sin(x * 0.21) * Math.cos(z * 0.18)),
  post: (c, p, rnd) => { c.add(lathe([[p.r, 0], [p.r * 0.92, 0.1], [p.r * 0.92, 0.66], [p.r, 0.76], [0, 0.78]], 18, false), rnd() > 0.5 ? SAND : "#ccae7a", 0, 0, 0, { top: LIGHT }); c.add(ball(10), MOSS, 0, 0.78, 0, { size: [p.r * 0.7, 0.08, p.r * 0.6], top: "#a9cf56" }); },
  // Drums, tight enough to bounce on.
  bumper: (c, r, y) => { c.add(puck(r * 0.84, 0.08, 0.03, 28), "#ffe9c2", 0, y, 0, { top: "#fff6df" }); c.add(star(r * 0.42, 0.06), "#ff3f8e", 0, y + 0.05, 0, { turn: [-Math.PI / 2, 0, 0], top: "#ff3f8e" }); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; c.add(ball(6), "#ffcf3f", Math.cos(a) * r * 0.92, y - 0.02, Math.sin(a) * r * 0.92, { size: 0.075 }); } },
  block: 0.36,
  // A boulder that rolls in its cradle.
  slider: (c, w, d, y, i) => { const long = Math.max(w, d), thin = Math.min(w, d); at(c, 0, y, 0, w >= d ? 0 : Math.PI / 2, 1, () => { c.add(rod(thin * 0.44, long * 0.94, thin * 0.44, 20), "#b7a07c", 0, thin * 0.24, 0, { turn: [0, 0, Math.PI / 2], top: "#e0cba2" }); for (const s of [-1, 1]) { c.add(ball(16), "#b7a07c", s * long * 0.46, thin * 0.24, 0, { size: [thin * 0.1, thin * 0.43, thin * 0.43] }); c.add(hoop(thin * 0.445, 0.05, Math.PI * 2, 24), "#8a7350", s * long * 0.3, thin * 0.24, 0, { turn: [0, Math.PI / 2, 0] }); } for (let k = 0; k < 2; k++) { c.add(ball(8), "#4a3a30", (k ? 0.26 : -0.26) * 1.3 + i * 0, thin * 0.62, thin * 0.24, { size: [0.17, 0.08, 0.14] }); } c.add(bevel(0.8, 0.07, 0.12, 0.03), "#4a3a30", 0, thin * 0.5, thin * 0.4, { turn: [0.9, 0, 0] }); }); },
  hub: (c) => { c.add(bevel(0.62, 0.7, 0.62, 0.1), SAND, 0, 0.45, 0, { top: LIGHT }); for (const s of [-1, 1]) c.add(bevel(0.16, 0.08, 0.14, 0.03), EYES, s * 0.15, 0.82, 0.14, { glow: 1.5 }); c.add(bevel(0.36, 0.06, 0.1, 0.02), DARK, 0, 0.82, -0.08); },

  dress(y) {
    const { w, h } = y.hole, c = y.clay, lamps = y.lamps();
    const home = y.find([[w * 0.5, -7.4], [w * 0.35, -7.8], [w * 0.65, -8.5]], 6.4, 5.4); if (home) y.keep("jungle-temple", temple, home.x, home.y - 0.1, home.z, 0.05);
    const idol = y.find([[w + 2.7, h * 0.24], [-2.7, h * 0.24], [w + 2.7, h * 0.8]], 2.7, 1.4), idol2 = y.find([[-2.7, h * 0.66], [w + 2.7, h * 0.9]], 2.7, 1.4); for (const p of [idol, idol2]) if (p) y.keep("jungle-head", head, p.x, p.y - 0.1, p.z, p.x < 0 ? 0.7 : -0.7);
    const s = y.find([[-2.7, h * 0.42], [w + 2.7, h * 0.52], [-3.4, h * 0.5], [w + 3.6, h * 0.5]], 1.9, 2.3); if (s) { const g = y.keep("jungle-snake", snake, s.x, s.y, s.z, s.x < 0 ? 0.35 : -0.35, 0.92); y.tick((t) => { g.rotation.z = Math.sin(t * 0.8) * 0.02; }); y.take(s.x, s.z - 3, 1.2); y.take(s.x, s.z + 3, 1.2); }
    const nap = y.find([[w + 3, h * 0.74], [-3, h * 0.86], [w + 3.2, h * 0.94]], 2.1, 1.9); if (nap) y.keep("jungle-camp", camp, nap.x, nap.y, nap.z, nap.x < 0 ? 0.5 : -0.5);
    y.along(7, 1.05, (x, z) => z < h * 0.9 && (x < 1 || x > w - 1 || z < 1)).forEach((p, i) => { if (i > 9 || !y.free(p.x, p.z, 2.1, 0.12)) return; const g = y.y(p.x, p.z); torch(c, p.x, g, p.z); y.take(p.x, p.z, 0.5); lamps.add({ x: p.x, y: g + 1.9, z: p.z, color: "#ff9d3a", size: 0.9, pool: 2.4, floor: g, power: 0.55, flicker: 0.35 }); });
    y.spots(7, 1.5, 0.6, { from: 1.1, to: 4.5, seed: 9, apart: 2.6, near: true }).forEach((p, i) => monkey(c, p.x, p.y, p.z, Math.atan2(w / 2 - p.x, h / 2 - p.z), 0.95, i));
    y.water(2, 1, 8).forEach((p, i) => { const o = y.keep("jungle-croc", (k) => crocodile(k, 0, 0, 0, 0, 0.95), p.x, y.wet + 0.02, p.z, i * 2 + 0.3); y.tick((t) => { o.rotation.y = i * 2 + 0.3 + Math.sin(t * 0.4 + i) * 0.3; }); });
    y.water(7, 0.5, 12).forEach((p, i) => c.add(puck(0.32 + (i % 3) * 0.08, 0.04, 0.015, 16), "#2f8a4c", p.x, y.wet + 0.03, p.z, { top: "#7ccf5c" }));
    y.spots(software ? 5 : 11, 4.6, 1.8, { from: 2.6, to: 16, seed: 12, apart: 3.3 }).forEach((p, i) => y.keep(`jungle-palm${i % 3}`, (k) => palm(k, 0, 0, 0, 3.6 + (i % 3) * 0.55, 0.8, 0, ["#2f7d3a", "#98d24c"], i % 2 === 0), p.x, p.y - 0.1, p.z, i * 1.9));
    y.spots(software ? 8 : 20, 1, 0.95, { from: 1.15, to: 8, seed: 21, apart: 1.8, near: true }).forEach((p, i) => leaves(c, p.x, p.y - 0.05, p.z, 0.95 + (i % 3) * 0.25, 7, i));
    y.trees("round", y.spots(software ? 7 : 16, 4.4, 1.5, { from: 6, to: 25, seed: 15, apart: 3 }).map((p, i) => ({ ...p, size: 1 + (i % 4) * 0.16 })), { dark: "#1f5a30", light: "#86bf3f", dots: "#ffb52e" }, 0.26);
    for (const b of y.beds()) b.spots(8, 0.5).forEach((p, k) => leaves(c, p.x, 0.3, p.y, 0.62, 5, k));
    y.add(flowers(y.plants(software ? 0.4 : 1.1, (d, x, z, r) => (d < 1.6 && Math.sin(x * 0.9) * Math.cos(z * 0.8) > 0.1 && r() < 0.7 ? 1.2 : 0)).map((q, k) => ({ ...q, color: ["#ff5d8f", "#ffb52e", "#c77bff"][k % 3] })), 0.32)); y.add(grass(y.plants(software ? 1.2 : 5, (d, _x, _z, r) => (r() < (d < 1.3 ? 0.5 : 0.62) ? 0.9 + r() * 0.9 : 0), 6), { color: "#2f6b32", tip: "#8fc746", high: 0.42, blades: 5, wide: 0.07 }));
    if (home) steam(y, home.x, home.y + 6.4, home.z);
  },
} satisfies Place;
const steam = (y: Yard, x: number, h: number, z: number): void => smoke((o) => y.add(o), (f) => y.tick(f), x, h, z, "#e9fff4", 0.5, 2.4, 6);

import { ball, hoop, lathe, puffs, rod, type Clay } from "../../../../core/client/clay.ts";
import { software } from "../../../../core/client/device.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { at, folk } from "../folk.ts";
import { ROUND } from "../kerb.ts";
import type { Place, Yard } from "../place.ts";
import { beam, falling, flag, smoke } from "../props.ts";

// High up in the mountains. The penguins came for the winter sports and stayed for the chocolate.

const WOOD = "#8a5a3c", DARK = "#6b4430", SNOW = "#ffffff", SHADE = "#d3e3f7";

function chalet(c: Clay): void {
  for (let i = 0; i < 6; i++) { c.add(rod(0.24, 6.2, 0.24, 10), i % 2 ? WOOD : "#96643f", 0, 0.24 + i * 0.44, 2, { turn: [0, 0, Math.PI / 2] }); for (const s of [-1, 1]) c.add(rod(0.24, 4.6, 0.24, 10), i % 2 ? "#96643f" : WOOD, s * 2.8, 0.24 + i * 0.44, 0, { turn: [Math.PI / 2, 0, 0] }); }
  // A metre of snow on the roof, with a round edge.
  for (const s of [-1, 1]) { c.add(bevel(7.4, 0.2, 3.5, 0.08), DARK, 0, 3.35, s * 1.42, { turn: [s * 0.62, 0, 0] }); c.add(bevel(7.3, 0.6, 3.5, 0.28), SHADE, 0, 3.68, s * 1.36, { turn: [s * 0.62, 0, 0], top: SNOW }); } c.add(rod(0.42, 7.2, 0.42, 14), SNOW, 0, 4.62, 0, { turn: [0, 0, Math.PI / 2], top: SNOW });
  c.add(bevel(0.9, 1.9, 0.9, 0.06), "#8c90a6", 2, 4.7, -0.6); c.add(bevel(1.1, 0.3, 1.1, 0.12), SNOW, 2, 5.75, -0.6);
  c.add(bevel(1.1, 1.8, 0.2, 0.06), "#d9483b", 0, 0.95, 2.28); c.add(ball(8), "#ffcf3f", 0.36, 0.95, 2.42, { size: 0.08, metal: true }); for (const x of [-1.9, 1.9]) { c.add(bevel(1.2, 1, 0.16, 0.05), "#fff3dc", x, 1.5, 2.26); c.add(bevel(0.95, 0.75, 0.06, 0.02), "#ffc864", x, 1.5, 2.35, { glow: 1.4 }); c.add(bevel(0.07, 0.8, 0.09, 0.02), "#fff3dc", x, 1.5, 2.37); c.add(bevel(1.3, 0.2, 0.36, 0.09), SNOW, x, 0.96, 2.42); }
  for (const s of [-0.8, -1.02]) c.add(bevel(0.12, 1.9, 0.06, 0.03), s < -1 ? "#ff8c2e" : "#2f8fe0", s, 1, 2.5, { turn: [-0.15, 0, 0.08] });
}
function snowman(c: Clay): void {
  c.add(ball(20), SHADE, 0, 0.95, 0, { size: [1.25, 1.1, 1.25], top: SNOW }); c.add(ball(20), SHADE, 0, 2.35, 0, { size: 0.86, top: SNOW }); c.add(ball(20), SHADE, 0, 3.4, 0, { size: 0.6, top: SNOW });
  c.add(rod(0.12, 0.85, 0.01, 10), "#ff8a2b", 0, 3.4, 0.9, { turn: [Math.PI / 2, 0, 0] }); for (const s of [-1, 1]) { c.add(ball(8), "#20222e", s * 0.22, 3.6, 0.5, { size: 0.08 }); beam(c, DARK, [s * 0.75, 2.6, 0], [s * 1.75, 3.2, 0.2], 0.07, 0.04); beam(c, DARK, [s * 1.45, 3, 0.15], [s * 1.5, 3.4, 0.2], 0.04); } for (let i = 0; i < 3; i++) c.add(ball(8), "#20222e", 0, 1.9 + i * 0.35, 0.8 - i * 0.02, { size: 0.09 });
  c.add(hoop(0.56, 0.17, Math.PI * 2, 24), "#e5383b", 0, 3, 0, { turn: [Math.PI / 2, 0, 0] }); c.add(bevel(0.3, 1.1, 0.14, 0.05), "#e5383b", 0.4, 2.5, 0.75, { turn: [-0.15, 0.3, 0.1] }); c.add(puck(0.85, 0.09, 0.03, 24), "#2b2f4a", 0, 3.85, 0); c.add(rod(0.5, 0.85, 0.56, 20), "#2b2f4a", 0, 4.3, 0); c.add(rod(0.52, 0.18, 0.53, 20), "#ffb02e", 0, 4, 0);
}
function penguin(c: Clay, x: number, y: number, z: number, turn: number, size: number, scarf: string): void {
  at(c, x, y, z, turn, size, () => { c.add(ball(14), "#28304e", 0, 0.5, 0, { size: [0.36, 0.52, 0.34], top: "#37426a" }); c.add(ball(12), "#ffffff", 0, 0.46, 0.09, { size: [0.28, 0.43, 0.29], top: "#ffffff" }); c.add(ball(12), "#28304e", 0, 1.02, 0, { size: 0.27, top: "#37426a" }); for (const s of [-1, 1]) { c.add(ball(8), "#ffffff", s * 0.1, 1.05, 0.2, { size: [0.1, 0.12, 0.08] }); c.add(ball(6), "#17182a", s * 0.09, 1.06, 0.27, { size: 0.04 }); c.add(ball(8), "#28304e", s * 0.38, 0.55, 0, { size: [0.07, 0.3, 0.16], turn: [0, 0, s * 0.35] }); c.add(ball(8), "#ff9a2b", s * 0.15, 0.04, 0.16, { size: [0.13, 0.05, 0.2] }); } c.add(rod(0.09, 0.24, 0.01, 8), "#ff9a2b", 0, 0.97, 0.33, { turn: [Math.PI / 2, 0, 0] }); c.add(hoop(0.25, 0.075, Math.PI * 2, 16), scarf, 0, 0.83, 0, { turn: [Math.PI / 2, 0, 0] }); });
}
function igloo(c: Clay): void { c.add(ball(24), "#c5dbf3", 0, 0, 0, { size: [1.9, 1.75, 1.9], top: SNOW }); for (let i = 1; i < 5; i++) { const a = i * 0.32; c.add(hoop(1.91 * Math.cos(a), 0.025, Math.PI * 2, 36), "#9fbfe2", 0, 1.76 * Math.sin(a), 0, { turn: [Math.PI / 2, 0, 0] }); } c.add(rod(0.8, 1.3, 0.8, 20), "#d5e6f8", 0, 0.1, 1.9, { turn: [Math.PI / 2, 0, 0], top: SNOW }); c.add(rod(0.58, 0.1, 0.58, 18), "#1f3560", 0, 0.1, 2.54, { turn: [Math.PI / 2, 0, 0] }); }
/** He is on holiday. */
function bear(c: Clay): void {
  c.add(bevel(1.2, 0.1, 2, 0.04), "#ff8c2e", 0, 0.42, 0, { turn: [0.12, 0, 0] }); c.add(bevel(1.2, 0.1, 1.2, 0.04), "#ff8c2e", 0, 0.78, -1.3, { turn: [0.75, 0, 0] }); for (const x of [-0.5, 0.5]) for (const z of [-0.8, 0.8]) c.add(rod(0.05, 0.45, 0.05, 6), WOOD, x, 0.2, z);
  const F = "#fff9ee"; c.add(ball(14), F, 0, 0.95, -0.35, { size: [0.6, 0.45, 0.8], turn: [0.45, 0, 0], top: F }); c.add(ball(14), F, 0, 1.5, -1.05, { size: 0.42, top: F }); c.add(ball(10), F, 0, 1.45, -0.68, { size: [0.2, 0.15, 0.2] }); c.add(ball(8), "#20222e", 0, 1.52, -0.5, { size: 0.08 }); for (const s of [-1, 1]) { c.add(ball(8), F, s * 0.3, 1.86, -1.15, { size: 0.13 }); c.add(bevel(0.28, 0.17, 0.08, 0.04), "#20222e", s * 0.17, 1.62, -0.68); c.add(ball(10), F, s * 0.3, 0.72, 0.5, { size: [0.2, 0.2, 0.55] }); c.add(ball(10), F, s * 0.62, 0.95, -0.2, { size: [0.17, 0.17, 0.5] }); } c.add(rod(0.13, 0.32, 0.17, 12), "#ff5fa8", 0.72, 1.15, 0.25); c.add(rod(0.5, 0.3, 0.02, 14), "#ffd23f", 0.8, 1.45, 0.25);
}

export default {
  look: { sky: "#c6dcff", ground: "#a9bcd8", power: 3.5, key: "#fff0d8", hazeFrom: 34, hazeTo: 140, haze: "#dcecfb" },
  ground: { light: "#4f9c8c", tee: "#2f5c8c", line: "#ffffff", ice: ["#a6e4f7", "#67bfe6"], sand: ["#e9d7ae", "#c9ab74"], slope: ["#ffffff", "#bcd2ef"], arrow: "#2f7fd6", bank: ["#e8f2fd", "#2f7fa8"],
    // Snow that skis went over, always down the hill.
    code: { slope: `c = mix(second, base, clamp(low * .75 + .2 + (n.r - .5) * .3, 0., 1.)); float track = abs(sin((across + (n.r - .5) * 1.6) * 7.)); c *= 1. - .1 * smoothstep(.3, .05, track) * fade; h = (k.b * .02 + track * .012) * fade; r = -.12; c *= .97 + .05 * m.g;` } },
  land: { colors: ["#f3f8ff", "#d9e6f8", "#b9cfec"], code: `c = mix(base, second, smoothstep(.35, .7, n.r * .7 + m.g * .3)); float drift = nz(at * vec2(.05, .11)).g; h = drift * .35 * fade + k.b * .02 * fade; c = mix(c, third, smoothstep(.55, .3, drift) * .35); float spark = step(.9965, rnd(floor(at * 22.))) * fade; c += spark * .5; r = -.05;`, rough: 0.8 },
  kerb: { shape: ROUND(0.46, 0.4), piece: 2.1, gap: 0.07, colors: ["#8a5a3c", "#7d4f35", "#976642"], uneven: 0.35 }, wall: { colors: ["#8a5a3c", "#7d4f35"], piece: 1 },
  cap: { shape: [[0.03, 0.34], [0.045, 0.46], [0.13, 0.55], [0.24, 0.58], [0.36, 0.54], [0.45, 0.44], [0.46, 0.3]], piece: 1.7, gap: 0.16, colors: ["#ffffff", "#f1f7ff"], uneven: 0.9 },
  water: { shallow: "#5fcbe8", deep: "#15568f", foam: "#ffffff" }, bed: "#eaf3ff",
  high: (x, z, d) => Math.max(0, d - 5) * 0.13 * (1.1 + Math.sin(x * 0.23) * Math.cos(z * 0.19)),
  // A curling stone.
  post: (c, p) => { c.add(lathe([[p.r * 0.86, 0], [p.r, 0.12], [p.r, 0.4], [p.r * 0.86, 0.52], [0, 0.54]], 26), "#7d859c", 0, 0, 0, { top: "#aab2c6" }); c.add(rod(p.r * 1.005, 0.07, p.r * 1.005, 26), "#e8ecf5", 0, 0.26, 0); c.add(rod(p.r * 0.55, 0.05, p.r * 0.55, 20), "#ffb02e", 0, 0.55, 0); beam(c, "#ffb02e", [0, 0.55, 0], [0, 0.74, 0], 0.06); beam(c, "#ffb02e", [0, 0.74, 0], [0, 0.74, p.r * 0.62], 0.06); },
  block: 0.55,
  // A snow plough with somebody in it.
  slider: (c, w, d, y) => {
    const long = w >= d, r = Math.min(w, d) * 0.5, l = Math.max(w, d) * 0.5; at(c, 0, y, 0, long ? Math.PI / 2 : 0, 1, () => {
      c.add(bevel(r * 1.5, 0.34, l * 1.3, 0.09), "#ff8c1a", 0, 0.14, 0, { top: "#ffb04a" }); c.add(bevel(r * 1.25, 0.5, l * 0.62, 0.1), "#ffb02e", 0, 0.5, -l * 0.2, { top: "#ffd06a" }); c.add(bevel(r * 1.05, 0.26, l * 0.66, 0.05), "#22345c", 0, 0.55, -l * 0.2); c.add(ball(8), "#ff5a2e", 0, 0.84, -l * 0.2, { size: 0.12, glow: 1.5 }); for (const s of [-1, 1]) c.add(ball(8), "#fff2b0", s * r * 0.5, 0.22, l * 0.66, { size: 0.09, glow: 1.4 });
      for (const s of [-1, 1]) c.add(bevel(r * 1.7, 0.16, 0.2, 0.05), "#f4f9ff", 0, 0.05, s * l * 0.86); });
  },
  hub: (c) => { c.add(rod(0.2, 0.6, 0.2, 12), "#ffb02e", 0, 0.4, 0); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; beam(c, "#dff4ff", [0, 0.84, 0], [Math.cos(a) * 0.5, 0.84, Math.sin(a) * 0.5], 0.05); c.add(ball(8), "#ffffff", Math.cos(a) * 0.5, 0.84, Math.sin(a) * 0.5, { size: 0.09 }); } },

  dress(y) {
    const { w, h } = y.hole, c = y.clay;
    const house = y.find([[w * 0.26, -7], [w * 0.5, -7.6], [w * 0.74, -7.5], [w * 0.4, -9.5]], 5.4, 4.3); if (house) { y.keep("snow-chalet", chalet, house.x, house.y, house.z, 0.14); smoke((o) => y.add(o), (f) => y.tick(f), house.x + 2, house.y + 5.9, house.z - 0.8, "#f4f7ff", 0.55); }
    lift(y);
    const man = y.find([[w + 3, h * 0.34], [-3, h * 0.34], [w + 3, h * 0.55], [-3, h * 0.6]], 4.2, 1.6); if (man) y.keep("snow-man", snowman, man.x, man.y, man.z, man.x < 0 ? 0.6 : -0.6);
    const ice = y.find([[-3.8, h * 0.58], [w + 3.8, h * 0.7], [-3.8, h * 0.25], [w + 4, h * 0.15]], 1.8, 2.5); if (ice) y.keep("snow-igloo", igloo, ice.x, ice.y - 0.05, ice.z, ice.x < 0 ? 0.8 : -0.8);
    const sun = y.find([[-2.6, h * 0.85], [w + 2.6, h * 0.86], [-2.8, h * 0.12], [w + 2.8, h * 0.1]], 1.9, 1.7); if (sun) y.keep("snow-bear", bear, sun.x, sun.y, sun.z, sun.x < 0 ? 0.6 : -0.6);
    // Penguins in rows of three. They came to watch.
    y.spots(5, 1.3, 0.95, { from: 1.4, to: 5, seed: 8, apart: 3.4, near: true }).forEach((p, i) => { const turn = Math.atan2(w / 2 - p.x, h / 2 - p.z); for (let k = 0; k < (i % 2 ? 2 : 3); k++) penguin(c, p.x + Math.cos(turn) * (k - 1) * 0.72, p.y, p.z - Math.sin(turn) * (k - 1) * 0.72, turn + (k - 1) * 0.25, 0.86 + ((i + k) % 3) * 0.12, ["#ff5470", "#ffb02e", "#2f9fe0", "#7bc65a"][(i + k) % 4]); });
    y.water(6, 0.62).forEach((p, i) => { c.add(puck(0.44 + (i % 3) * 0.08, 0.16, 0.05, 7), "#cfe6fa", p.x, y.wet + 0.03, p.z, { turn: [0, i, 0], top: "#ffffff" }); if (i % 3 === 0) penguin(c, p.x, y.wet + 0.1, p.z, 0.4 * i, 0.62, "#ff5470"); });
    for (const b of y.beds()) b.spots(5, 0.7).forEach((p, i) => c.add(ball(12), SHADE, p.x, 0.36, p.y, { size: [0.7, 0.3 + (i % 3) * 0.08, 0.6], top: SNOW }));
    y.trees("pine", y.spots(software ? 9 : 20, 4.6, 1.3, { from: 3.4, to: 25, seed: 12, apart: 2.9 }).map((p, i) => ({ ...p, size: 0.72 + (i % 4) * 0.13 })), { dark: "#3c7f78", light: "#f4faff", bark: "#6b4430" }, 0.3);
    y.spots(16, 0.7, 0.75, { from: 1.2, to: 10, seed: 31 }).forEach((p, i) => puffs(c, [[p.x, p.y, p.z, 0.55 + (i % 3) * 0.14], [p.x + 0.55, p.y - 0.1, p.z + 0.1, 0.4]], "#cfe0f5", "#ffffff", 0.05, 2));
    for (const p of y.along(5.5, 1.1, (x, z) => x < 0.6 || x > w - 0.6 || z < 0.6).filter((q) => y.free(q.x, q.z, 1.3, 0.1))) flag(c, p.x, y.y(p.x, p.z), p.z, 1.25, p.x < w / 2 ? "#ff5a3c" : "#2f7fd6");
    if (!software) falling((o) => y.add(o), (f) => y.tick(f), w, h, "#ffffff", 60, 0.05);
  },
} satisfies Place;

/** Chairs that go up on one side and come down on the other, behind the hole. */
function lift(y: Yard): void {
  const { w } = y.hole, c = y.clay, z = -3.6, a = [w * 0.42, 3.4, z] as const, b = [w + 9, 6.4, z - 5] as const; if (!y.free(a[0], z, 3.6, 1)) return;
  for (const [x, top, d] of [a, b]) { const g = y.y(x, d); y.take(x, d, 1); c.add(rod(0.2, top - g, 0.14, 10), "#e5483b", x, (top + g) / 2, d); c.add(bevel(0.3, 0.2, 2, 0.05), "#e5483b", x, top, d); for (const s of [-1, 1]) c.add(rod(0.32, 0.12, 0.32, 14), "#39415e", x, top + 0.14, d + s * 0.85); }
  for (const s of [-1, 1]) beam(c, "#39415e", [a[0], a[1] + 0.2, a[2] + s * 0.85], [b[0], b[1] + 0.2, b[2] + s * 0.85], 0.035, 0.035, 5);
  for (let i = 0; i < 6; i++) { const o = y.keep(`snow-chair${i % 3}`, (k) => { beam(k, "#39415e", [0, 0, 0], [0, -0.9, 0], 0.035); k.add(bevel(1, 0.09, 0.45, 0.03), "#ffb02e", 0, -1.1, 0.1); k.add(bevel(1, 0.5, 0.09, 0.03), "#ffb02e", 0, -0.85, -0.14); if (i % 3 < 2) folk(k, { x: 0, y: -1.25, z: 0.1, size: 0.72, color: i % 3 ? "#37b0a0" : "#ff7f9f", hat: "wool", trim: "#4a6cf0", pose: i % 3 ? "sit" : "cheer" }); }); y.tick((t) => { const u = (t * 0.035 + i / 6) % 1, s = u < 0.5 ? 1 : -1, k = u < 0.5 ? u * 2 : 2 - u * 2; o.position.set(a[0] + (b[0] - a[0]) * k, a[1] + 0.2 + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k + s * 0.85); o.rotation.z = Math.sin(t * 1.6 + i) * 0.05; }); }
}

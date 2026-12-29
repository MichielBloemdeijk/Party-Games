import { ball, hoop, lathe, rod, star, type Clay } from "../../../../core/client/clay.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { at, duck, folk } from "../folk.ts";
import { ROUND } from "../kerb.ts";
import type { Place, Yard } from "../place.ts";
import { beam, bunting, flag, roof } from "../props.ts";

// A funfair late at night. Every lamp is on, and nobody ever won the big bear.

const GOLD = "#ffc83d", CREAM = "#fff1d6", BULBS = ["#ffd98a", "#ff9ac9", "#8ff0ff", "#ffd98a", "#b6ff9a"], CLOTH = ["#ffb52e", "#19b5a5", "#ff6fae", "#5d8bff"];

function bigTop(c: Clay): void {
  const r = 4.3; c.add(rod(r * 0.94, 2.2, r * 0.94, 32), "#f7dcb4", 0, 1.1, 0); for (let i = 0; i < 16; i += 2) { const a = ((i + 0.5) / 16) * Math.PI * 2; c.add(bevel(1.35, 2.2, 0.1, 0.03), "#e8604c", Math.sin(a) * r * 0.94, 1.1, Math.cos(a) * r * 0.94, { turn: [0, a, 0] }); }
  roof(c, 0, 2.2, 0, r * 1.06, 2.5, ["#f0553f", "#fff1d6"], 16, 0.45, 0.35); flag(c, 0, 4.6, 0, 1.5, GOLD, 0.2);
  // The way in, with light behind it.
  c.add(bevel(1.7, 1.9, 0.2, 0.08), "#2a1838", 0, 0.95, r * 0.95); c.add(bevel(1.2, 1.5, 0.1, 0.05), "#ffcf73", 0, 0.8, r * 0.98, { glow: 1.1 }); for (const s of [-1, 1]) c.add(bevel(0.5, 2, 0.24, 0.1), GOLD, s * 0.85, 1, r * 0.98, { turn: [0, 0, s * 0.12] });
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; c.add(ball(8), BULBS[i % 5], Math.cos(a) * r * 1.08, 1.75, Math.sin(a) * r * 1.08, { size: 0.12, glow: 1.6 }); }
}
/** The part of the ferris wheel that turns, around 0, 0. */
function wheel(c: Clay): void {
  const R = 3.6, n = 10; for (const z of [-0.35, 0.35]) { c.add(hoop(R, 0.1, Math.PI * 2, 48), "#ff6fae", 0, 0, z); c.add(hoop(R * 0.55, 0.06, Math.PI * 2, 36), "#8ff0ff", 0, 0, z); }
  for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, x = Math.cos(a), y = Math.sin(a); for (const z of [-0.35, 0.35]) beam(c, CREAM, [0, 0, z], [x * R, y * R, z], 0.05); c.add(ball(12), CLOTH[i % 4], x * R, y * R, 0, { size: [0.46, 0.46, 0.5], top: CREAM }); c.add(ball(8), "#ffe2a0", x * R, y * R, 0.44, { size: [0.24, 0.2, 0.1], glow: 1.2 }); for (const k of [0.3, 0.75]) c.add(ball(6), BULBS[i % 5], x * R * k, y * R * k, 0.44, { size: 0.09, glow: 1.7 }); const b = a + Math.PI / n; c.add(ball(6), BULBS[(i + 2) % 5], Math.cos(b) * R, Math.sin(b) * R, 0.46, { size: 0.11, glow: 1.7 }); }
  c.add(star(0.62, 0.3), GOLD, 0, 0, 0.5, { glow: 1.3 });
}
/** Everything of the carousel that goes round. */
function carousel(c: Clay): void {
  c.add(puck(2.6, 0.2, 0.06, 36), "#c9527e", 0, 0.3, 0, { top: "#e87aa0" }); c.add(rod(0.4, 2.3, 0.4, 14), GOLD, 0, 1.4, 0); roof(c, 0, 2.55, 0, 1.95, 0.95, ["#19b5a5", CREAM], 12, 0.3, 0.1); c.add(ball(10), GOLD, 0, 3.6, 0, { size: 0.24, metal: true });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, y = 0.95 + (i % 2) * 0.25, coat = ["#fff6e6", "#8a5b3c", "#ffb7d4"][i % 3]; c.add(rod(0.045, 2.2, 0.045, 7), GOLD, Math.cos(a) * 2.15, 1.4, Math.sin(a) * 2.15, { metal: true });
    at(c, Math.cos(a) * 2.15, y, Math.sin(a) * 2.15, -a + Math.PI, 1, () => { c.add(ball(10), coat, 0, 0, 0, { size: [0.2, 0.22, 0.42], top: coat }); c.add(ball(8), coat, 0, 0.36, 0.42, { size: [0.13, 0.17, 0.25], turn: [0.5, 0, 0] }); beam(c, coat, [0, 0.05, 0.25], [0, 0.35, 0.36], 0.14); c.add(ball(8), "#7a3f8f", 0, 0.2, -0.02, { size: [0.2, 0.08, 0.2] }); for (const [s, z] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) beam(c, coat, [s * 0.1, -0.1, z * 0.26], [s * 0.1, -0.45, z * 0.4], 0.055); c.add(ball(6), "#3a2440", 0, 0.05, -0.46, { size: [0.08, 0.22, 0.1] }); });
  }
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI * 2; c.add(ball(6), BULBS[i % 5], Math.cos(a) * 1.98, 2.25, Math.sin(a) * 1.98, { size: 0.09, glow: 1.6 }); }
}
/** A stall that looks to +z. `kind`: ducks to fish for, bears to win, or popcorn. */
function stall(c: Clay, kind: number): void {
  const color = CLOTH[(kind + 1) % 4]; c.add(bevel(3, 0.9, 0.5, 0.06), "#7c4a6c", 0, 0.45, 0.9); c.add(bevel(3.2, 0.12, 0.7, 0.04), CREAM, 0, 0.95, 0.9); c.add(bevel(3, 2, 0.2, 0.05), "#573259", 0, 1, -0.9); for (const x of [-1.5, 1.5]) for (const z of [-0.9, 1.1]) c.add(rod(0.07, 2.3, 0.07, 8), CREAM, x, 1.15, z);
  for (let i = 0; i < 8; i++) c.add(bevel(0.42, 0.1, 2.4, 0.04), i % 2 ? CREAM : color, -1.47 + i * 0.42, 2.36, -0.15, { turn: [0.3, 0, 0], top: i % 2 ? CREAM : color }); for (let i = 0; i < 8; i++) c.add(ball(8), i % 2 ? CREAM : color, -1.47 + i * 0.42, 1.98, 0.98, { size: [0.21, 0.17, 0.05] });
  for (let i = 0; i < 6; i++) c.add(ball(6), BULBS[i % 5], -1.3 + i * 0.52, 2.2, 1.12, { size: 0.09, glow: 1.6 });
  if (kind === 0) { c.add(bevel(2.6, 0.1, 0.44, 0.03), "#4cc3e8", 0, 1.02, 0.9); for (let i = 0; i < 4; i++) duck(c, -0.95 + i * 0.63, 0.98, 0.95, i % 2 ? 0.7 : -0.6, 0.46); }
  else if (kind === 1) for (let i = 0; i < 4; i++) at(c, -1 + i * 0.66, 1, 0.9, 0, 0.62, () => { const fur = ["#d98e4a", "#ff9ac9", "#8a6cff", "#7fd0a0"][i]; c.add(ball(10), fur, 0, 0.3, 0, { size: [0.32, 0.34, 0.28] }); c.add(ball(10), fur, 0, 0.78, 0, { size: 0.27 }); for (const s of [-1, 1]) { c.add(ball(8), fur, s * 0.2, 1, 0, { size: 0.11 }); c.add(ball(6), "#20162c", s * 0.09, 0.84, 0.24, { size: 0.04 }); } c.add(ball(8), CREAM, 0, 0.72, 0.22, { size: [0.12, 0.09, 0.08] }); });
  else { c.add(bevel(1.1, 0.8, 0.44, 0.04), "#ffd98a", 0, 1.4, 0.9, { glow: 0.9 }); for (let i = 0; i < 14; i++) c.add(ball(6), "#fff6d8", -0.45 + (i % 7) * 0.15, 1.84 + (i > 6 ? 0.1 : 0), 0.82 + (i % 3) * 0.08, { size: 0.12 }); }
  folk(c, { x: 0.1, y: 0, z: 0.1, color: CLOTH[kind], hat: "straw", trim: "#ff5470", pose: kind === 1 ? "cheer" : "hold" });
}
function balloons(c: Clay): void {
  folk(c, { x: 0, y: 0, z: 0, color: "#f7f1ff", hat: "top", trim: "#ff5470", pose: "wave" });
  for (let i = 0; i < 9; i++) { const a = i * 2.4, r = 0.25 + (i % 3) * 0.3, x = 0.5 + Math.cos(a) * r, y = 2.55 + (i % 4) * 0.3, z = Math.sin(a) * r; beam(c, CREAM, [0.42, 1.35, 0.1], [x, y - 0.35, z], 0.014, 0.014, 4); c.add(ball(12), ["#ff5470", "#ffc83d", "#41c9e2", "#9b6bff", "#7bdc6a"][i % 5], x, y, z, { size: [0.31, 0.38, 0.31] }); }
}

export default {
  look: { key: "#e6d6ff", power: 2.3, fill: 1.4, sky: "#a99ae0", ground: "#7a4a6a", hazeFrom: 30, hazeTo: 120 },
  ground: { light: "#80606e", tee: "#4a2f63", line: "#ffe1a0", sand: ["#f3cd7d", "#d59d4e"], ice: ["#b9f0ff", "#79c8ee"], slope: ["#ef9d5a", "#a34f55"], arrow: "#fff0b8", bank: ["#4b3566", "#2f77a8"] },
  // Old boards, and what people threw in the air.
  land: { colors: ["#5a4157", "#735265"], code: `vec2 q = vec2(at.x + (rnd(vec2(floor(at.y / .62), 3.)) - .5) * 7., at.y / .62); float plank = floor(q.y), v = fract(q.y), u = fract(q.x / 4.6), tone = rnd(vec2(plank, floor(q.x / 4.6))); c = mix(base, second, tone * .75 + .25 * nz(vec2(at.x * .06, at.y * .9)).r); float gap = smoothstep(.0, .06, v) * smoothstep(1., .94, v) * smoothstep(0., .008, u); c *= mix(1., .45 + .55 * gap, .3 + .7 * fade); h = gap * .03 * fade;
      vec2 f = floor(at * 3.2), p = fract(at * 3.2) - .5; float bit = rnd(f + 7.); p += (vec2(rnd(f), rnd(f + 3.)) - .5) * .5; vec3 paper = .55 + .45 * cos(6.28 * (rnd(f + 11.) + vec3(0., .33, .67))); c = mix(c, paper, step(.86, bit) * smoothstep(.17, .1, abs(p.x) + abs(p.y) * .7) * .85); r = -.1;` },
  kerb: { shape: ROUND(0.46, 0.44), piece: 2.2, gap: 0.03, colors: ["#3a2f78", "#41358a"], uneven: 0.1 }, wall: { colors: ["#5949b0", "#4a3c98"], piece: 0.8 },
  cap: { shape: [[0.03, 0.4], [0.06, 0.5], [0.4, 0.5], [0.43, 0.4]], colors: [GOLD], uneven: 0 },
  water: { shallow: "#58d3f2", deep: "#1c5fb0", foam: "#e6fbff" }, bed: "#7a3f66",
  post: (c, p) => { c.add(lathe([[p.r, 0], [p.r, 0.5], [p.r * 0.9, 0.62]], 22, false), "#8d5be0", 0, 0, 0); c.add(puck(p.r * 0.9, 0.08, 0.03, 22), GOLD, 0, 0.64, 0); c.add(star(p.r * 0.6, 0.1), CREAM, 0, 0.72, 0, { turn: [-Math.PI / 2, 0, 0], glow: 1 }); },
  block: 0.5,
  // Three tin ducks on the shooting gallery.
  slider: (c, w, d, y) => { const long = w >= d, n = Math.max(2, Math.round(Math.max(w, d) / 0.9)); for (let i = 0; i < n; i++) { const u = ((i + 0.5) / n - 0.5) * Math.max(w, d); duck(c, long ? u : 0, y - 0.04, long ? 0 : u, long ? Math.PI / 2 : 0, Math.min(0.92, Math.min(w, d) * 0.85)); } },
  // A little carousel in the middle of its arms.
  hub: (c) => { c.add(rod(0.42, 0.5, 0.42, 18), CREAM, 0, 0.5, 0); roof(c, 0, 0.85, 0, 0.66, 0.5, ["#ff9f1c", CREAM], 10, 0.1); c.add(ball(8), GOLD, 0, 1.4, 0, { size: 0.12, glow: 1.5 }); },

  dress(y) {
    const { w, h } = y.hole, c = y.clay, lamps = y.lamps();
    const top = y.find([[w * 0.28, -7.4], [w * 0.5, -8], [w * 0.72, -8]], 4.6, 4.7); if (top) { y.keep("fair-top", bigTop, top.x, top.y, top.z, 0.1); lamps.add({ x: top.x, y: 1, z: top.z + 5, color: "#ffb45e", size: 1.5, pool: 4, floor: top.y }); }
    const ring = y.find([[w * 0.9, -6.4], [w + 2.5, -6], [-1.5, -6.5], [w * 0.5, -9]], 5, 3.6);
    // It leans back, so that you see all of it from above.
    if (ring) { const lean = -0.8, o = y.keep("fair-wheel", wheel, ring.x, ring.y + 3.2, ring.z); y.tick((t) => o.rotation.set(lean, 0, t * 0.22)); for (const s of [-1, 1]) { beam(c, "#5d8bff", [ring.x + s * 1.9, ring.y, ring.z + 1.6], [ring.x, ring.y + 3, ring.z - 0.5], 0.16); beam(c, "#5d8bff", [ring.x + s * 1.9, ring.y, ring.z - 2.6], [ring.x, ring.y + 3, ring.z - 0.5], 0.16); } c.add(bevel(4.6, 0.3, 3, 0.1), "#4a3f86", ring.x, ring.y + 0.1, ring.z + 0.4); lamps.add({ x: ring.x, y: ring.y + 3.2, z: ring.z + 0.6, color: "#ff8fd0", size: 4.5, pool: 5.5, floor: ring.y, power: 0.6 }); }
    const round = y.find([[w + 4, h * 0.36], [-4, h * 0.36], [w + 4.2, h * 0.55], [-4.2, h * 0.6], [w * 0.5, -5]], 3.4, 2.9); if (round) { const o = y.keep("fair-carousel", carousel, round.x, round.y, round.z); y.tick((t) => { o.rotation.y = t * 0.45; }); c.add(puck(2.9, 0.24, 0.08, 36), GOLD, round.x, round.y + 0.08, round.z); lamps.add({ x: round.x, y: 1.6, z: round.z, color: "#ffd07a", size: 3, pool: 4.6, floor: round.y, power: 0.8 }); }
    const side = [[-3.2, h * 0.24], [w + 3.2, h * 0.66], [-3.2, h * 0.62], [w + 3.2, h * 0.2], [-3.4, h * 0.85], [w + 3.4, h * 0.9]] as const; for (let i = 0; i < 3; i++) { const s = y.find(side, 2.6, 1.9); if (!s) break; y.keep(`fair-stall${i}`, (k) => stall(k, i), s.x, s.y, s.z, s.x < 0 ? 0.75 : -0.75); lamps.add({ x: s.x + (s.x < 0 ? 0.8 : -0.8), y: 1.7, z: s.z + 1, color: "#ffc978", size: 1.4, pool: 3.4, floor: s.y }); }
    const b = y.find([[w + 1.9, -1.4], [-1.9, -1.4], [w + 2, h * 0.9], [-2, h * 0.9]], 3.2, 0.8); if (b) y.keep("fair-balloons", balloons, b.x, b.y, b.z, -0.4);
    // Lamps along the edge that run round it, and lines of small flags behind the hole.
    const edge = y.along(1.15, 0.23); edge.forEach((p, i) => { c.add(rod(0.1, 0.08, 0.08, 8), GOLD, p.x, 0.52, p.z); c.add(ball(8), BULBS[i % 5], p.x, 0.62, p.z, { size: 0.115, glow: 1.7 }); if (i % 5 === 0 && i < 220) lamps.add({ x: p.x, y: 0.62, z: p.z, color: BULBS[i % 5], size: 0.55, pool: 1.9, floor: 0, power: 0.4 }); });
    poles(y);
    y.spots(11, 1.8, 0.55, { from: 1.2, to: 5.5, seed: 9, apart: 1.9, near: true }).forEach((p, i) => folk(c, { x: p.x, y: p.y, z: p.z, turn: Math.atan2(w / 2 - p.x, h / 2 - p.z), size: 0.82 + (i % 3) * 0.1, color: ["#ff7f9f", "#5fd0c0", "#ffb347", "#8aa0ff", "#d7e36a"][i % 5], hat: (["party", undefined, "cap", "straw", "party"] as const)[i % 5], trim: CLOTH[i % 4], pose: (["cheer", "stand", "wave", "hold"] as const)[i % 4] }));
    y.water(4, 0.7).forEach((p, i) => { const o = y.keep("fair-duck", (k) => duck(k, 0, 0, 0, 0, 0.62), p.x, y.wet, p.z, i); y.tick((t) => { o.rotation.y = i + Math.sin(t * 0.5 + i) * 0.8; o.position.y = y.wet - 0.03 + Math.sin(t * 2 + i) * 0.03; }); });
    for (const b2 of y.beds()) b2.spots(3, 0.55).forEach((p, i) => { c.add(rod(0.3, 0.3, 0.36, 14), CLOTH[i % 4], p.x, 0.52, p.y); c.add(star(0.24, 0.12), GOLD, p.x, 0.74, p.y, { turn: [-Math.PI / 2, 0, i], glow: 1.3 }); });
  },
} satisfies Place;

function poles(y: Yard): void {
  const { w } = y.hole, c = y.clay, spots: [number, number, number][] = []; for (const [x, z] of [[-2.2, -2.2], [w * 0.5, -3.1], [w + 2.2, -2.2]]) if (y.free(x, z, 3, 0.2)) { const g = y.y(x, z); c.add(rod(0.09, 3, 0.06, 8), "#5d4fc0", x, g + 1.5, z); c.add(ball(8), GOLD, x, g + 3.05, z, { size: 0.15, metal: true }); spots.push([x, g + 2.95, z]); }
  for (let i = 0; i + 1 < spots.length; i++) bunting(c, spots[i], spots[i + 1], CLOTH, 0.5);
}

import * as THREE from "three";
import { ball, hoop, lathe, rod, type Clay } from "../../../../core/client/clay.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { at, duck, folk } from "../folk.ts";
import { ROUND } from "../kerb.ts";
import type { Place, Yard } from "../place.ts";
import { barrel, beam, crate, smoke } from "../props.ts";

// Nine thousand rubber ducks a day, and one that is too big for the door.

const YELLOW = "#ffd23f", CREAM = "#fff3dc", STEEL = "#8c98ae", DARK = "#3b4560", TEAL = "#2fa79a", ORANGE = "#ff8a3c", RED = "#ef4a4f";

function gear(c: Clay, x: number, y: number, z: number, r: number, color: string): void { c.add(hoop(r * 0.8, r * 0.17, Math.PI * 2, 28), color, x, y, z); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; c.add(bevel(r * 0.3, r * 0.3, r * 0.3, 0.03), color, x + Math.cos(a) * r, y + Math.sin(a) * r, z, { turn: [0, 0, a] }); } for (let i = 0; i < 3; i++) c.add(bevel(r * 1.6, r * 0.18, r * 0.16, 0.02), color, x, y, z, { turn: [0, 0, (i * Math.PI) / 3] }); c.add(rod(r * 0.24, r * 0.5, r * 0.24, 14), CREAM, x, y, z, { turn: [Math.PI / 2, 0, 0] }); }
/** The machine that all ducks come out of. The belt in front of it is on its own. */
function machine(c: Clay): void {
  c.add(bevel(5.4, 3, 2.4, 0.16), TEAL, 0, 1.5, 0, { top: "#58cdbd" }); c.add(bevel(5.6, 0.4, 2.6, 0.1), DARK, 0, 0.2, 0); c.add(bevel(1.7, 1.3, 0.3, 0.1), DARK, -1.4, 0.95, 1.2); c.add(bevel(1.4, 1, 0.2, 0.08), "#ffb84a", -1.4, 0.95, 1.28, { glow: 0.9 });
  for (let i = 0; i < 3; i++) { c.add(rod(0.42, 0.14, 0.42, 20), CREAM, 0.5 + i * 0.95, 2.15, 1.22, { turn: [Math.PI / 2, 0, 0] }); c.add(bevel(0.06, 0.34, 0.06, 0.01), RED, 0.5 + i * 0.95, 2.22, 1.32, { turn: [0, 0, 0.8 - i * 0.7] }); } for (let i = 0; i < 5; i++) c.add(ball(8), [RED, YELLOW, "#5fe08a"][i % 3], 0.35 + i * 0.5, 1.3, 1.24, { size: 0.12, glow: 1.4 }); c.add(bevel(2.3, 0.14, 0.4, 0.04), CREAM, 1.4, 0.95, 1.3);
  // A funnel full of yellow, and pipes.
  c.add(lathe([[0.4, 0], [0.5, 0.35], [1.15, 1.1], [1.2, 1.25]], 24, false), CREAM, -1.3, 3, 0); c.add(puck(1.08, 0.1, 0.03, 24), YELLOW, -1.3, 4.1, 0, { top: "#ffe36e" }); for (const x of [0.6, 1.5]) { c.add(rod(0.32, 1.6, 0.32, 14), STEEL, x, 3.7, -0.3); c.add(hoop(0.32, 0.08, Math.PI * 2, 18), ORANGE, x, 4.4, -0.3, { turn: [Math.PI / 2, 0, 0] }); } c.add(hoop(0.8, 0.2, Math.PI, 18), ORANGE, 2.6, 2.4, 0, { turn: [0, 0, -Math.PI / 2] });
}
/** So big that they paint it with a ladder. */
function giant(c: Clay): void {
  c.add(puck(2.6, 0.4, 0.1, 36), DARK, 0, 0.2, 0, { top: STEEL }); for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; c.add(bevel(0.44, 0.3, 0.1, 0.03), i % 2 ? YELLOW : "#2b2b38", Math.sin(a) * 2.6, 0.2, Math.cos(a) * 2.6, { turn: [0, a, 0] }); } duck(c, 0, 0.35, 0, 0, 4.1); for (const s of [-1, 1]) c.add(ball(10), "#ffffff", s * 0.53, 3.72, 2.02, { size: 0.12, glow: 1.2 });
  for (const s of [-0.28, 0.28]) beam(c, CREAM, [2.3 + s * 0.2, 0.3, 0.9 + s], [1.3 + s * 0.2, 3, 0.2 + s], 0.06); for (let i = 0; i < 7; i++) beam(c, CREAM, [2.2 - i * 0.14, 0.6 + i * 0.37, 0.55 - i * 0.09], [2.3 - i * 0.14, 0.6 + i * 0.37, 1.1 - i * 0.09], 0.04); folk(c, { x: 1.62, y: 1.6, z: 0.55, turn: -1.9, color: "#5a8fd8", hat: "hard", trim: ORANGE, pose: "hold", size: 0.85 });
}
function vat(c: Clay, color: string): void { c.add(lathe([[1.1, 0], [1.2, 0.2], [1.2, 1.3], [1.25, 1.4]], 28, false), STEEL, 0, 0, 0, { top: "#c4cddc" }); c.add(puck(1.14, 0.1, 0.02, 28), color, 0, 1.24, 0, { top: color }); for (const h of [0.4, 1.05]) c.add(hoop(1.21, 0.05, Math.PI * 2, 30), DARK, 0, h, 0, { turn: [Math.PI / 2, 0, 0] }); c.add(rod(0.14, 0.7, 0.14, 10), ORANGE, 1.4, 0.5, 0, { turn: [0, 0, Math.PI / 2] }); }
function robot(c: Clay): void { c.add(puck(0.75, 0.4, 0.08, 22), DARK, 0, 0.2, 0); c.add(ball(16), ORANGE, 0, 0.65, 0, { size: 0.5, top: "#ffb072" }); beam(c, ORANGE, [0, 0.7, 0], [-0.2, 2.1, -0.5], 0.24, 0.18, 12); c.add(ball(14), CREAM, -0.2, 2.1, -0.5, { size: 0.3 }); beam(c, ORANGE, [-0.2, 2.1, -0.5], [0.1, 2.2, 1.1], 0.18, 0.13, 12); c.add(ball(12), CREAM, 0.1, 2.2, 1.1, { size: 0.2 }); for (const s of [-1, 1]) { beam(c, DARK, [0.1, 2.15, 1.15], [0.1 + s * 0.34, 1.85, 1.25], 0.06); beam(c, DARK, [0.1 + s * 0.34, 1.85, 1.25], [0.1 + s * 0.2, 1.5, 1.25], 0.06); } duck(c, 0.1, 1.15, 1.25, 0.4, 0.55); }

export default {
  look: { power: 3.1, key: "#fff2dc", sky: "#dfe8f6", ground: "#8a8490", fill: 1.1 },
  ground: { light: "#7aa898", tee: "#d97b36", line: "#fff6e0", ice: ["#bfeefb", "#86cfee"], sand: ["#f2d58e", "#d3a95c"], slope: ["#4b5571", "#333b54"], arrow: "#ffd23f", bank: ["#7d879b", "#2f8fb4"], rough: 0.7,
    code: {
      // Painted concrete, with a line where two pieces meet.
      grass: `float s = smoothstep(-.12, .12, sin((at.x + at.y) * 6.2831853 / 7.6)); c = mix(base, second, .25 + s * .45 + (n.g - .5) * .5); vec2 q = abs(fract(at / 4.) - .5) * 4.; float seam = smoothstep(.05, .015, min(2. - q.x, 2. - q.y)); c *= 1. - seam * .22; float lane = smoothstep(.06, .03, abs(A.x - .62)); c = mix(c, vec3(1., .95, .82), lane * .55 * smoothstep(.2, .35, k.r + .1)); c *= .95 + .08 * k.b * fade; h = (k.b * .008 - seam * .02) * fade; r = -.12 + m.r * .15;`,
      // A belt: ribs that run the way it pushes you.
      slope: `float rib = abs(fract(along * 1.25 - time * 1.9) - .5) * 2.; c = mix(second, base, .55 + .3 * smoothstep(.25, .75, rib)); float side_ = smoothstep(.34, .28, E.y); c = mix(c, vec3(.62, .66, .74), side_); h = smoothstep(.2, .5, rib) * .035 * (1. - side_) * fade + side_ * .05; r = -.15 - side_ * .25;`,
      // Water that somebody forgot, with soap in it.
      ice: `float deep = n.r * .6 + m.g * .4; c = mix(base, second, smoothstep(.3, .7, deep)); vec2 q = at * 1.5 + m.rg * .5, f = floor(q), p = fract(q) - .5 - (vec2(rnd(f), rnd(f + 4.)) - .5) * .5; float R_ = .1 + .22 * rnd(f + 9.), l_ = length(p), bub = smoothstep(.04, .0, abs(l_ - R_)) * step(.55, rnd(f + 2.)); c = mix(c, vec3(1.), bub * .7 + smoothstep(R_, 0., l_) * step(.55, rnd(f + 2.)) * .18); float foam = smoothstep(.55, .0, A.w + (m.r - .5) * .7); c = mix(c, vec3(.97, .99, 1.), foam * .85); float sweep = smoothstep(.6, .75, nz(at * vec2(.05, .16) + .2).r); c = mix(c, vec3(1.), sweep * .15); h = foam * (.03 + k.b * .02) + bub * .012; r = -.66 + foam * .6;`,
    } },
  land: { colors: ["#7f8798", "#8d95a5", "#ffcf4a"], code: `c = mix(base, second, smoothstep(.35, .7, n.r * .6 + m.g * .4)); vec2 q = abs(fract((at + 1.) / 5.) - .5) * 5.; float seam = smoothstep(.07, .02, min(2.5 - q.x, 2.5 - q.y)); c *= 1. - seam * .3; float w_ = smoothstep(.17, .13, abs(d - 1.15)), dash = smoothstep(-.05, .05, sin((at.x + at.y) * 4.4)); c = mix(c, mix(vec3(.14, .14, .19), third, dash), w_ * (.75 + .25 * k.r)); float stain = smoothstep(.62, .75, n.b * .6 + m.b * .4); c *= 1. - stain * .22; h = -seam * .02 * fade + k.b * .006 * fade; r = -.25 + stain * -.2;`, rough: 0.8 },
  kerb: { shape: ROUND(0.46, 0.46), piece: 2, gap: 0.03, colors: ["#fff1d4", "#f8e6c4"], uneven: 0.08 }, wall: { colors: ["#fff1d4", "#ffcf4a"], stripes: true, piece: 0.8, gap: 0.02, uneven: 0 },
  // A steel ring where two pieces are bolted together.
  cap: { shape: [[0, 0.1], [0, 0.34], [0.05, 0.48], [0.23, 0.52], [0.41, 0.48], [0.49, 0.34], [0.49, 0]], piece: 2, gap: 1.78, colors: ["#6f7b93"], uneven: 0 },
  water: { shallow: "#6fdcf0", deep: "#2380bd", foam: "#ffffff" }, bed: "#59627a",
  post: (c, p) => { c.add(lathe([[p.r, 0], [p.r, 0.7], [p.r * 0.85, 0.8], [0, 0.82]], 22, false), YELLOW, 0, 0, 0); for (const h of [0.2, 0.5]) c.add(hoop(p.r, 0.04, Math.PI * 2, 22), DARK, 0, h, 0, { turn: [Math.PI / 2, 0, 0] }); },
  block: 0.55,
  // Crates with ducks that want out, or a stamp that says no.
  slider: (c, w, d, y, i) => { const long = Math.max(w, d), thin = Math.min(w, d); at(c, 0, y, 0, w >= d ? 0 : Math.PI / 2, 1, () => { c.add(bevel(long * 0.86, 0.3, thin * 0.8, 0.05), "#c79456", 0, 0.12, 0, { top: "#dcb07a" }); c.add(bevel(long * 0.76, 0.06, thin * 0.66, 0.02), "#6b4a30", 0, 0.28, 0); const n = Math.max(2, Math.round(long / 0.8)); for (let k = 0; k < n; k++) at(c, ((k + 0.5) / n - 0.5) * long * 0.8, 0.2, 0, w >= d ? 0 : -Math.PI / 2, 1, () => duck(c, 0, 0, 0, (k + i) % 2 ? 0.5 : -0.4, Math.min(0.72, thin * 0.8), (k + i) % 4 === 3 ? "#ff8fb5" : YELLOW)); }); },
  // The mixer: a cog on top.
  hub: (c) => { c.add(rod(0.34, 0.7, 0.34, 18), DARK, 0, 0.4, 0); const old = c.frame.clone(); c.frame.multiply(new THREE.Matrix4().makeRotationX(-Math.PI / 2)); gear(c, 0, 0, 0.84, 0.44, YELLOW); c.frame.copy(old); },

  dress(y) {
    const { w, h } = y.hole, c = y.clay, lamps = y.lamps();
    const m = y.find([[w * 0.3, -5.6], [w * 0.5, -6], [w * 0.7, -6]], 4.6, 3.3); if (m) { y.keep("factory-machine", machine, m.x, m.y, m.z); smoke((o) => y.add(o), (f) => y.tick(f), m.x + 0.6, m.y + 4.5, m.z - 0.3, "#ffffff", 0.4, 1.8, 5); smoke((o) => y.add(o), (f) => y.tick(f), m.x + 1.5, m.y + 4.5, m.z - 0.3, "#ffffff", 0.34, 1.5, 5); lamps.add({ x: m.x - 1.4, y: m.y + 1, z: m.z + 1.7, color: "#ffb84a", size: 1.3, pool: 2.6, floor: m.y }); belt(y, m.x + 0.4, m.y, m.z + 2.15, 9.5); y.take(m.x + 0.4, m.z + 2.2, 4.2); }
    const big = y.find([[w + 3.8, h * 0.34], [-3.8, h * 0.36], [w + 4, h * 0.55], [-4, h * 0.62], [w * 0.85, -7]], 4.4, 2.8); if (big) y.keep("factory-giant", giant, big.x, big.y, big.z, big.x < 0 ? 0.7 : -0.7);
    for (const [k, [x, z]] of ([[-2.7, h * 0.2], [w + 2.7, h * 0.7], [-2.7, h * 0.78]] as const).entries()) { const v = y.find([[x, z]], 1.6, 1.5); if (!v) continue; const color = ["#ffd23f", "#ff8fb5", "#6fd8e8"][k]; y.keep(`factory-vat${k}`, (q) => vat(q, color), v.x, v.y, v.z, k * 2); bubbles(y, v.x, v.y + 1.28, v.z, color); }
    const arm = y.find([[-2.8, h * 0.5], [w + 2.8, h * 0.88], [w + 2.8, h * 0.15]], 2.6, 1.4); if (arm) { const o = y.keep("factory-robot", robot, arm.x, arm.y, arm.z); y.tick((t) => { o.rotation.y = (arm.x < 0 ? 0.6 : -0.6) + Math.sin(t * 0.6) * 0.6; }); }
    cogs(y);
    y.spots(6, 1.7, 0.6, { from: 1.6, to: 5, seed: 9, apart: 3, near: true }).forEach((p, i) => folk(c, { x: p.x, y: p.y, z: p.z, turn: Math.atan2(w / 2 - p.x, h / 2 - p.z), color: ["#5a8fd8", "#e98b4f", "#6fc08a"][i % 3], hat: "hard", trim: i % 2 ? YELLOW : ORANGE, pose: (["wave", "hold", "stand", "cheer"] as const)[i % 4], size: 0.92 }));
    y.spots(9, 1.9, 1, { from: 1.7, to: 9, seed: 14, apart: 2.6 }).forEach((p, i) => { if (i % 3 === 2) { barrel(c, p.x, p.y, p.z, 1, i % 2 ? "#4f8fd8" : ORANGE, CREAM); barrel(c, p.x + 0.95, p.y, p.z + 0.1, 1, TEAL, CREAM); return; } crate(c, p.x, p.y, p.z, i * 0.4, 1.05); if (i % 2) crate(c, p.x + 0.1, p.y + 0.96, p.z, i * 0.7, 0.8); duck(c, p.x, p.y + (i % 2 ? 1.72 : 0.96), p.z, i, 0.62); });
    // Ducks that got away.
    y.spots(12, 0.5, 0.35, { from: 0.9, to: 4, seed: 41, near: true, apart: 2.4 }).forEach((p, i) => duck(c, p.x, p.y, p.z, i * 1.3, 0.5, i % 5 === 4 ? "#ff8fb5" : YELLOW));
    y.water(6, 0.55).forEach((p, i) => { const o = y.keep(i % 4 === 3 ? "factory-duck-pink" : "factory-duck", (k) => duck(k, 0, 0, 0, 0, 0.62, i % 4 === 3 ? "#ff8fb5" : YELLOW), p.x, y.wet, p.z, i * 1.7); y.tick((t) => { o.position.y = y.wet - 0.04 + Math.sin(t * 2 + i * 1.3) * 0.04; o.rotation.y = i * 1.7 + Math.sin(t * 0.6 + i) * 0.7; o.rotation.z = Math.sin(t * 1.7 + i) * 0.08; }); });
    for (const b of y.beds()) b.spots(6, 0.55).forEach((p, i) => (i % 2 ? duck(c, p.x, 0.34, p.y, i, 0.6) : c.add(bevel(0.7, 0.3, 0.7, 0.04), "#c79456", p.x, 0.44, p.y, { turn: [0, i, 0], top: "#dcb07a" })));
  },
} satisfies Place;

/** A belt behind the hole with ducks that never stop coming. */
function belt(y: Yard, x: number, h: number, z: number, long: number): void {
  const c = y.clay, n = 9; c.add(bevel(long, 0.5, 1.1, 0.12), DARK, x, h + 0.35, z, { top: "#4b5571" }); for (const s of [-1, 1]) c.add(bevel(long + 0.1, 0.16, 0.12, 0.04), ORANGE, x, h + 0.58, z + s * 0.56); for (let i = 0; i < 4; i++) c.add(bevel(0.2, 0.4, 1, 0.04), STEEL, x + ((i + 0.5) / 4 - 0.5) * long, h + 0.1, z);
  for (let i = 0; i < n; i++) { const g = y.keep(i % 6 === 5 ? "factory-belt-pink" : "factory-belt-duck", (k) => duck(k, 0, 0, 0, 0, 0.78, i % 6 === 5 ? "#ff8fb5" : YELLOW), 0, h + 0.58, z); y.tick((t) => { const u = (t * 0.055 + i / n) % 1; g.position.x = x + (u - 0.5) * (long - 0.6); g.scale.setScalar(Math.min(1, u * 14, (1 - u) * 14) || 0.01); g.position.y = h + 0.58 + Math.abs(Math.sin(t * 5 + i)) * 0.03; g.rotation.y = 0.25 * Math.sin(t + i); }); }
}
function cogs(y: Yard): void {
  const { w, h } = y.hole, p = y.find([[w + 2.6, h * 0.02], [-2.6, h * 0.04], [w + 2.4, h * 0.96]], 1.3, 1.5); if (!p) return;
  for (const [k, [dx, dz, r]] of ([[0, 0, 0.95], [1.62, 0.5, 0.72]] as const).entries()) { const o = y.keep(`factory-gear${k}`, (c) => gear(c, 0, 0, 0, r, k ? RED : "#7c8cff"), p.x + dx, p.y + 0.4, p.z + dz); y.tick((t) => o.rotation.set(-Math.PI / 2, 0, (k ? -1 : 1) * t * 0.7 * (0.95 / r) + k * 0.2)); }
}
function bubbles(y: Yard, x: number, h: number, z: number, color: string): void { const g = Array.from({ length: 4 }, (_, i) => ({ o: y.keep(`factory-bubble${color}`, (c) => c.add(ball(10), color, 0, 0, 0, { size: 0.2, top: "#ffffff" })), a: i * 1.7 })); y.tick((t) => { for (const { o, a } of g) { const k = (t * 0.6 + a) % 1; o.position.set(x + Math.cos(a * 3) * 0.6, h + k * 0.1, z + Math.sin(a * 3) * 0.6); o.scale.setScalar(k < 0.85 ? 0.3 + k : 0.01); } }); }

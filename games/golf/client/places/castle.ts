import { ball, hoop, lathe, puffs, rod, type Clay } from "../../../../core/client/clay.ts";
import { software } from "../../../../core/client/device.ts";
import { flowers, grass } from "../../../../core/client/nature.ts";
import { bevel, puck } from "../../../../core/client/surface.ts";
import { at, duck, folk } from "../folk.ts";
import { SQUARE } from "../kerb.ts";
import type { Place } from "../place.ts";
import { barrel, beam, bendy, crocodile, flag, roof, smoke } from "../props.ts";

// A castle where the guards are bored, the dragon is asleep, and the king is not at home.

const STONE = "#c3c8d4", LIGHT = "#dfe3ea", DARK = "#979fb2", BLUE = "#3f6fd0", RED = "#d8443f", GOLD = "#ffc83d", WOOD = "#8d5e3a";

function tower(c: Clay, x: number, z: number, r: number, high: number, cone: string): void {
  c.add(rod(r * 1.08, high, r, 22), STONE, x, high / 2, z, { top: LIGHT }); c.add(rod(r * 1.05, 0.7, r * 1.28, 22), LIGHT, x, high + 0.2, z); for (let i = 0; i < 9; i++) { const a = (i / 9) * Math.PI * 2; c.add(bevel(r * 0.48, 0.5, 0.32, 0.06), LIGHT, x + Math.sin(a) * r * 1.14, high + 0.75, z + Math.cos(a) * r * 1.14, { turn: [0, a, 0] }); }
  roof(c, x, high + 0.65, z, r * 1.02, r * 2, [cone], 4, 0, 0.04); for (let i = 0; i < 7; i++) c.add(bevel(0.5, 0.26, 0.12, 0.04), i % 2 ? DARK : LIGHT, x + Math.sin(i * 0.9 - 2.4) * r * 1.05, 0.5 + (i * high) / 8, z + Math.cos(i * 0.9 - 2.4) * r * 1.05, { turn: [0, i * 0.9 - 2.4, 0] });
  c.add(bevel(0.36, 0.8, 0.14, 0.12), "#ffd071", x, high * 0.62, z + r * 1.03, { glow: 1.1 }); flag(c, x, high + 0.6 + r * 1.9, z, 1.1, cone === BLUE ? GOLD : BLUE);
}
function keep(c: Clay): void {
  c.add(bevel(7, 3.2, 3, 0.1), STONE, 0, 1.6, 0, { top: LIGHT }); for (let i = 0; i < 9; i++) for (const s of [-1, 1]) if (i % 2 === 0) c.add(bevel(0.62, 0.6, 0.4, 0.07), LIGHT, -3.05 + i * 0.76, 3.45, s * 1.35); for (let i = 0; i < 12; i++) c.add(bevel(0.62, 0.28, 0.12, 0.04), i % 3 ? DARK : LIGHT, -3 + ((i * 1.7) % 6), 0.5 + ((i * 0.83) % 2.4), 1.5);
  c.add(bevel(2.1, 2.5, 0.3, 0.1), DARK, 0, 1.2, 1.5); c.add(rod(1.05, 0.3, 1.05, 24), DARK, 0, 2.4, 1.5, { turn: [Math.PI / 2, 0, 0] }); c.add(bevel(1.6, 2.2, 0.2, 0.05), WOOD, 0, 1.1, 1.62); c.add(rod(0.8, 0.2, 0.8, 22), WOOD, 0, 2.25, 1.62, { turn: [Math.PI / 2, 0, 0] }); for (const h of [0.6, 1.7]) c.add(bevel(1.65, 0.16, 0.08, 0.02), "#4c5166", 0, h, 1.74); for (const s of [-1, 1]) c.add(hoop(0.12, 0.03, Math.PI * 2, 12), GOLD, s * 0.25, 1.15, 1.78, { metal: true });
  for (const s of [-1, 1]) { c.add(bevel(0.8, 1.7, 0.08, 0.02), s < 0 ? RED : BLUE, s * 1.85, 2.2, 1.56); c.add(ball(10), GOLD, s * 1.85, 2.3, 1.6, { size: [0.22, 0.26, 0.06] }); tower(c, s * 3.9, 0.3, 1.15, 4.4, s < 0 ? BLUE : RED); }
}
/** Curled up around his gold. */
function dragon(c: Clay): void {
  const G = "#49a56b", B = "#f3dc91"; c.add(ball(16), "#d9a62e", 0.1, 0.05, 0.1, { size: [1.35, 0.55, 1.2], top: "#ffd84f" }); for (let i = 0; i < 16; i++) c.add(puck(0.14, 0.05, 0.02, 10), "#ffe27a", Math.cos(i * 2.4) * (0.4 + (i % 4) * 0.33), 0.55 - (i % 4) * 0.1, 0.1 + Math.sin(i * 2.4) * (0.35 + (i % 4) * 0.3), { turn: [i, 0, 0.4], metal: true });
  const line = bendy(c, [[0.7, 0.4, 1.75, 0.3], [-0.5, 0.55, 1.65, 0.46], [-1.55, 0.7, 0.7, 0.68], [-1.35, 0.75, -0.8, 0.82], [0.1, 0.7, -1.5, 0.76], [1.5, 0.45, -0.8, 0.5], [1.85, 0.25, 0.5, 0.27], [1.35, 0.15, 1.5, 0.12]], [G, "#3f9862"], 30, "#7fcf86");
  line.forEach((p, i) => { if (i % 2 === 0 && i > 2 && i < 27) c.add(rod(0.17, 0.4, 0.01, 5), "#ff9f3a", p.x, p.y + [0.4, 0.55, 0.75, 0.85, 0.78, 0.52, 0.3][Math.min(6, Math.floor(i / 4.4))], p.z); });
  c.add(ball(14), G, 1.05, 0.42, 1.8, { size: [0.56, 0.36, 0.42], top: "#7fcf86" }); c.add(ball(12), G, 1.5, 0.34, 1.85, { size: [0.36, 0.25, 0.33], top: "#7fcf86" }); for (const s of [-1, 1]) { c.add(ball(6), "#245c3d", 1.76, 0.48, 1.85 + s * 0.13, { size: 0.05 }); c.add(bevel(0.24, 0.04, 0.05, 0.01), "#1d3a2b", 1.2, 0.66, 1.8 + s * 0.27, { turn: [s * 0.4, 0, 0] }); beam(c, B, [0.75, 0.62, 1.78 + s * 0.22], [0.35, 0.98, 1.76 + s * 0.34], 0.09, 0.02); }
  for (const s of [-1, 1]) c.add(ball(12), "#ff9f3a", -1.4 + s * 0.34, 1.35, -0.55 + s * 0.42, { size: [0.95, 0.07, 0.52], turn: [s * 0.35, 0.5, 0.35], top: "#ffc06b" });
}
function guard(c: Clay, x: number, y: number, z: number, turn: number, i: number): void {
  folk(c, { x, y, z, turn, color: i % 2 ? "#5e7fd8" : "#d8604f", hat: "knight", trim: i % 2 ? GOLD : BLUE, pose: i % 3 === 2 ? "sleep" : "hold", size: 0.95 }); if (i % 3 !== 2) at(c, x, y, z, turn, 1, () => { beam(c, WOOD, [0.52, 0, 0.12], [0.52, 1.9, 0.05], 0.035); c.add(rod(0.1, 0.34, 0.01, 6), "#cfd6e6", 0.52, 2.05, 0.04, { metal: true }); });
}
function catapult(c: Clay): void {
  for (const s of [-1, 1]) { c.add(bevel(0.2, 0.24, 2.6, 0.04), WOOD, s * 0.6, 0.45, 0); beam(c, WOOD, [s * 0.6, 0.5, -0.5], [s * 0.6, 1.5, 0.1], 0.09); beam(c, WOOD, [s * 0.6, 0.5, 0.7], [s * 0.6, 1.5, 0.1], 0.09); for (const z of [-0.95, 0.95]) { c.add(rod(0.4, 0.14, 0.4, 18), "#6e4629", s * 0.82, 0.4, z, { turn: [0, 0, Math.PI / 2] }); c.add(rod(0.12, 0.2, 0.12, 10), GOLD, s * 0.85, 0.4, z, { turn: [0, 0, Math.PI / 2] }); } }
  c.add(rod(0.1, 1.5, 0.1, 10), "#6e4629", 0, 1.5, 0.1, { turn: [0, 0, Math.PI / 2] }); beam(c, "#a8733f", [0, 0.6, 1.15], [0, 2, -1.1], 0.09); c.add(lathe([[0, 0], [0.32, 0.08], [0.4, 0.3]], 14), WOOD, 0, 2, -1.25, { turn: [-0.5, 0, 0] }); duck(c, 0, 2.05, -1.3, 0.6, 0.62);
}

export default {
  look: { power: 3.7, key: "#ffeccf", sky: "#cfe0ff", ground: "#7d8470", fill: 1.05, haze: "#d6e4f2", hazeFrom: 34, hazeTo: 150 },
  ground: { light: "#5a9654", tee: "#8a3f4c", bank: ["#9aa1b2", "#3f7f86"], sand: ["#f1cf6e", "#c99a3c"], slope: ["#a2b55c", "#5f8648"], arrow: "#fff8d8",
    // Straw: lots of short lines, each its own way.
    code: { sand: `vec2 q = at * 2.1; float lay = 0.; for (int i = 0; i < 3; i++) { float t_ = 1.05 * float(i) + (n.g - .5) * 2.; vec2 z = mat2(cos(t_), -sin(t_), sin(t_), cos(t_)) * q; float s_ = nz(vec2(z.x * .12, z.y * 1.6) + float(i) * .37).b; lay = max(lay, smoothstep(.45, .75, s_) * (.7 + .15 * float(i))); } c = mix(second, base, .25 + .75 * lay); h = lay * .05 * fade; c *= 1. - .25 * smoothstep(.4, .0, A.z); r = .1;` } },
  // Grass with a path of old stones close to the wall.
  land: { colors: ["#6f9a4d", "#93b45c", "#b3b2aa"], code: `c = mix(base, second, smoothstep(.34, .7, n.r * .65 + m.g * .35)); c *= .86 + .22 * mix(.5, k.b, fade); vec2 q = at * 1.25 + (m.rg - .5) * .5, f = floor(q), o_ = fract(q); float a_ = 9., b_ = 9.; vec2 id = f; for (int i = -1; i <= 1; i++) for (int j = -1; j <= 1; j++) { vec2 g_ = vec2(float(i), float(j)), s_ = g_ + .2 + .6 * vec2(rnd(f + g_), rnd(f + g_ + 5.)) - o_; float l_ = length(s_); if (l_ < a_) { b_ = a_; a_ = l_; id = f + g_; } else b_ = min(b_, l_); }
      float edge_ = b_ - a_, path = smoothstep(2.5 + (m.r - .5) * 1.4, 2.2 + (m.r - .5) * 1.4, d) * step(.16, rnd(id + 2.)), stone = smoothstep(.05, .16, edge_); vec3 grey = third * (.82 + .3 * rnd(id)); c = mix(c, mix(c * .72, grey, stone), path); h = path * stone * .05 * fade + (1. - path) * (m.r * .05 + k.b * .03) * fade; r = .05 - path * .1;` },
  kerb: { shape: SQUARE(0.46, 0.36), piece: 0.86, gap: 0.05, colors: ["#c6ccd9", "#b2b9c9", "#d6dae3", "#a9b0c1"], uneven: 0.4 }, wall: { colors: ["#c6ccd9", "#a9b0c1"], piece: 0.7 }, stuff: "plaster",
  // The teeth of a castle.
  cap: { shape: SQUARE(0.4, 0.62, 0.3, 0.05).map(([o, k]) => [o + 0.03, k] as [number, number]), piece: 1.02, gap: 0.46, colors: ["#dfe3ec", "#cdd3df"], uneven: 0.12 },
  water: { shallow: "#5cc7c4", deep: "#1f6f94" }, bed: "#7c7f74",
  high: (x, z, d) => Math.max(0, d - 6) * 0.07 * (1 + Math.sin(x * 0.2 + 1) * Math.cos(z * 0.15)),
  post: (c, p) => { c.add(lathe([[p.r, 0], [p.r, 0.12], [p.r * 0.82, 0.2], [p.r * 0.82, 0.6], [p.r, 0.68], [p.r, 0.78], [0, 0.8]], 22, false), LIGHT, 0, 0, 0); c.add(lathe([[0.1, 0], [0.17, 0.28], [0, 0.3]], 12), GOLD, 0, 0.78, 0, { metal: true }); c.add(ball(10), GOLD, 0, 1.2, 0, { size: 0.15, metal: true }); },
  block: 0.62,
  // Thin ones are doors with iron on them, and the others are guards who walk up and down.
  slider: (c, w, d, y) => {
    const long = w >= d; at(c, 0, y, 0, long ? 0 : Math.PI / 2, 1, () => { const l = Math.max(w, d), t = Math.min(w, d);
      if (l / t > 3.1) { c.add(bevel(l * 0.96, 0.7, t * 0.62, 0.06), WOOD, 0, 0.3, 0, { top: "#b07c4c" }); for (let i = 0; i < 5; i++) { const x = (i / 4 - 0.5) * l * 0.82; c.add(bevel(0.09, 0.74, t * 0.7, 0.02), "#555b70", x, 0.3, 0); c.add(rod(0.08, 0.24, 0.01, 7), "#cfd6e6", x, 0.76, 0, { metal: true }); } }
      else { folk(c, { x: 0, y: -0.02, z: 0, size: Math.min(0.86, t * 1.3), color: "#6d8be0", hat: "knight", trim: "#ff5a4d", pose: "hold" }); for (const s of [-1, 1]) { c.add(puck(0.23, 0.08, 0.03, 16), RED, s * l * 0.34, 0.24, 0.14, { turn: [Math.PI / 2 - 0.6, 0, 0] }); c.add(ball(8), GOLD, s * l * 0.34, 0.29, 0.18, { size: 0.09, metal: true }); } } });
  },
  hub: (c) => { c.add(rod(0.36, 0.7, 0.3, 14), LIGHT, 0, 0.45, 0); for (let i = 0; i < 6; i++) c.add(bevel(0.16, 0.2, 0.14, 0.03), LIGHT, Math.sin(i * 1.047) * 0.3, 0.88, Math.cos(i * 1.047) * 0.3, { turn: [0, i * 1.047, 0] }); roof(c, 0, 0.84, 0, 0.26, 0.55, [BLUE], 4, 0); },

  dress(y) {
    const { w, h } = y.hole, c = y.clay;
    const home = y.find([[w * 0.5, -7.2], [w * 0.36, -7.6], [w * 0.65, -8]], 6.4, 5.2); if (home) y.keep("castle-keep", keep, home.x, home.y, home.z);
    const nest = y.find([[w + 3.6, h * 0.3], [-3.6, h * 0.42], [w + 3.8, h * 0.52], [-3.8, h * 0.7], [w + 4, h * 0.8]], 1.7, 2.4); if (nest) { const turn = nest.x < 0 ? 0 : Math.PI * 0.9; y.keep("castle-dragon", dragon, nest.x, nest.y, nest.z, turn, 1.12); smoke((o) => y.add(o), (f) => y.tick(f), nest.x + Math.cos(turn) * 2 + Math.sin(turn) * 2, nest.y + 0.7, nest.z - Math.sin(turn) * 2 + Math.cos(turn) * 2, "#eef0f6", 0.28, 1.8, 6); }
    const sling = y.find([[-3, h * 0.24], [w + 3, h * 0.72], [-3, h * 0.55], [w + 3, h * 0.12]], 2.4, 1.6); if (sling) y.keep("castle-catapult", catapult, sling.x, sling.y, sling.z, sling.x < 0 ? 2.4 : -2.3);
    const tents = [[-3, h * 0.82], [w + 3, h * 0.86], [w + 6.4, h * 0.45], [-6.4, h * 0.35]] as const; tents.forEach(([x, z], i) => { const p = y.find([[x, z]], 3, 1.7); if (!p) return; const two = i % 2 ? [BLUE, "#fff3dc"] : [RED, "#fff3dc"]; roof(c, p.x, p.y + 1.5, p.z, 1.65, 1.4, two, 10, 0.24); roof(c, p.x, p.y, p.z, 1.5, 1.4, [two[1], two[0]], 10, 0, 1.5); c.add(bevel(0.8, 1.2, 0.1, 0.04), "#4a3f58", p.x, p.y + 0.55, p.z + 1.48); flag(c, p.x, p.y + 2.8, p.z, 0.8, i % 2 ? RED : BLUE); });
    y.spots(6, 2.2, 0.6, { from: 1.1, to: 4, seed: 9, apart: 3.6, near: true }).forEach((p, i) => guard(c, p.x, p.y, p.z, Math.atan2(w / 2 - p.x, h / 2 - p.z) + (i % 3 === 1 ? 1 : 0), i));
    y.water(2, 1.1, 8).forEach((p, i) => { const o = y.keep("castle-croc", (k) => crocodile(k, 0, 0, 0, 0, 0.85), p.x, y.wet + 0.02, p.z, i * 2.2 + 0.4); y.tick((t) => { o.rotation.y = i * 2.2 + 0.4 + Math.sin(t * 0.4 + i) * 0.35; }); });
    y.spots(5, 1, 0.6, { from: 1.2, to: 5, seed: 14, apart: 3 }).forEach((p, i) => { if (i % 2) { barrel(c, p.x, p.y, p.z, 0.95); barrel(c, p.x + 0.9, p.y, p.z + 0.2, 0.85); } else { c.add(rod(0.62, 0.9, 0.62, 18), "#d8ac45", p.x, p.y + 0.6, p.z, { turn: [Math.PI / 2, 0, i], top: "#f4d272" }); c.add(rod(0.63, 0.1, 0.63, 18), "#a87a2c", p.x, p.y + 0.6, p.z, { turn: [Math.PI / 2, 0, i] }); } });
    for (const b of y.beds()) b.spots(8, 0.42).forEach((p, i) => (i % 3 ? puffs(c, [[p.x, 0.45, p.y, 0.4]], "#3f7d43", "#9cc964", 0.06, 2) : c.add(ball(10), LIGHT, p.x, 0.4, p.y, { size: [0.3, 0.22, 0.28] })));
    y.trees("tall", y.spots(software ? 7 : 14, 5, 1.3, { from: 5, to: 25, seed: 12, apart: 3.4 }).map((p, i) => ({ ...p, size: 0.85 + (i % 4) * 0.13 })), {}, 0.26); y.trees("bush", y.spots(software ? 6 : 14, 1, 0.7, { from: 2.4, to: 14, seed: 21, apart: 2.2 }).map((p, i) => ({ ...p, size: 0.8 + (i % 3) * 0.22 })), { light: "#a9cf62" }, 0.2);
    y.rocks(y.spots(10, 0.5, 0.4, { from: 1.6, to: 9, seed: 31 }).map((p, i) => ({ ...p, y: p.y - 0.05, size: 0.26 + (i % 3) * 0.13 })), "#b9bfcc", "#8fb35a");
    y.add(flowers(y.plants(software ? 0.4 : 1.1, (d, x, z, r) => (d > 2 && Math.sin(x * 0.5) * Math.cos(z * 0.6) > 0.3 && r() < 0.6 ? 1 : 0)).map((s, i) => ({ ...s, color: ["#ffffff", "#ff8f8f", "#ffe07a"][i % 3] })), 0.28)); y.add(grass(y.plants(software ? 1 : 4.5, (d, _x, _z, r) => (d < 2.4 ? (r() < 0.16 ? 0.7 : 0) : r() < 0.6 ? 0.8 + r() * 0.7 : 0), 6), { color: "#5b8a41", tip: "#a9c766", high: 0.32, blades: 5, wide: 0.05 }));
  },
} satisfies Place;

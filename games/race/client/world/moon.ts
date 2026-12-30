import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { noiseUniform, patch } from "../../../../core/client/shade.ts";
import type { Path, Track } from "../../track.ts";
import { nearest } from "../../track.ts";
import { CRATERS, SKY } from "../../tracks/moon.ts";
import { Canvases, earth, Glow, milkyWay, Plywood, ridges } from "./moonpaint.ts";
import { Kit, lamplit, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { filmFloor } from "./moonfloor.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { dot, paper, plain, poly, signs, type Cell } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { stone, tube } from "./shapes.ts";

// The Moon, until you drive through the sky. Then it is a shed with a film studio in it: the back of the stars, plywood walls, a canteen, a cardboard city with a
// man in a lizard suit who has a break, and a ramp through the title of the film, back onto the Moon.

const S = signs({
  title: plain("THIS TIME IT IS REAL", "#ff2e3f", "#fff6dc", undefined, { size: 62 }),
  quiet: plain("QUIET ON SET", "#ff2e3f", "#ffffff", undefined, { size: 80 }),
  space: plain("SPACE (KEEP DOOR CLOSED)", "#15182f", "#ffd23d", undefined, { size: 56 }),
  gravity: plain("GRAVITY: OUT OF ORDER", "#ffd23d", "#15182f", undefined, { size: 58 }),
  take: plain("SCENE 1, TAKE 4,017", "#17131f", "#ffffff", (g) => { for (let i = 0; i < 9; i++) { poly(g, "#ffffff", i * 64, 0, i * 64 + 32, 0, i * 64 + 14, 20, i * 64 - 18, 20); poly(g, "#ffffff", i * 64, 108, i * 64 + 32, 108, i * 64 + 14, 128, i * 64 - 18, 128); } }, { size: 58 }),
  up: plain("THIS WAY UP", "#d8a868", "#5a3418", (g) => { poly(g, "#5a3418", 410, 46, 450, 46, 450, 26, 496, 64, 450, 102, 450, 82, 410, 82); }, { x: 214, wide: 370, size: 72 }),
  stunt: plain("STUNT DRIVERS: ASK FIRST", "#f4f6ff", "#e02a4a", undefined, { size: 56 }),
  catering: plain("CATERING", "#0d8f4f", "#fff6dc", undefined, { size: 88, edge: "#075c31" }),
  soup: plain("SOUP OF THE MOON", "#fff3d8", "#b3341f", undefined, { size: 66 }),
  launch: plain("DO NOT LAUNCH", "#ff2e3f", "#ffffff", (g) => { for (const x of [28, 484]) dot(g, x, 64, 16, "#ffd23d"); }, { size: 72, wide: 400 }),
  sun: plain("THE SUN. DO NOT TOUCH", "#ffb000", "#3a1c08", undefined, { size: 58 }),
  earth: plain("EARTH: THIS SIDE OUT", "#d8a868", "#3a2412", undefined, { size: 60 }),
  lizard: plain("LIZARD: ON BREAK", "#5fbf4a", "#12301a", undefined, { size: 68 }),
  exit: plain("EXIT TO CAR PARK", "#0d8f4f", "#ffffff", undefined, { size: 68 }),
  stars: plain("FRAGILE: STARS", "#c99a5f", "#4a2a12", undefined, { size: 76 }),
  shoes: plain("PLEASE WIPE MOON OFF SHOES", "#4fa8ff", "#ffffff", undefined, { size: 52 }),
});

const GOLD = "#ffb000", RED = "#ff2e3f", NIGHT = ["#101434", "#131839", "#0e1130", "#151a40"], WOOD = ["#c98f55", "#d6a066", "#bd8249"], DARK = "#8a5a32", CARD = ["#d2a26a", "#c08e56", "#dfb680"], WARM = "#ffd49a";
const LOOK = { hazeFrom: 170, hazeTo: 1150, haze: "#0d1024", power: 4.3, fill: 1.15, key: "#fffaf0", from: [-0.55, 0.78, 0.42] as [number, number, number], sky: "#a9b8ee", ground: "#6f6a70", top: "#05060f", mid: "#090b1a", horizon: "#12152c", low: "#090b18", aurora: 0, edge: "#cfe0ff", edgePower: 1 };
/** The shed: its walls, how high the ceiling hangs, and its floor. The stars are as high as the ceiling, so that from the Moon you see nothing of it. */
const SHED = { x0: -312, x1: 268, z0: -266, high: 46, floor: -0.35 };
/** The gap in the stars where the ramp comes out, and the holes that cars have left: their middles, and how many next to each other. */
const DOOR = { x: -232, half: 27, high: 31 }, HOLES: [x: number, cars: number][] = [[126.7, 3], [86.6, 1]];
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Height of the Moon. It follows the road that is near, stays below it, and has a wall around both craters. */
function shapeOf(t: Track): (x: number, z: number) => number {
  const at: number[] = []; for (const p of t.paths) for (let i = 0; i < p.n; i += 3) { if (p.y[i] < SKY - 12) continue; const wide = p.half[i] + Math.max(p.left[i], p.right[i]); at.push(p.x[i], p.y[i], Math.min(p.z[i], p.z[(i + 1) % p.n]) - Math.abs(p.tilt[i]) * wide, wide); }
  const flat = new Float64Array(at);
  return (x, z) => {
    let sum = 0, w = 0, free = Infinity, top = Infinity;
    for (let i = 0; i < flat.length; i += 4) { const a = flat[i] - x, b = flat[i + 1] - z, d = Math.sqrt(a * a + b * b), f = d - flat[i + 3], e = d > 3 ? d : 3, k = 1 / (e * e * e); sum += flat[i + 2] * k; w += k; if (f < free) free = f; if (f < 30) top = Math.min(top, flat[i + 2] - 0.6 + Math.max(0, f - 9.5) * 0.55); }
    const room = ease(10, 46, free); let y = sum / w - 0.8 + room * (2 + 2.6 * Math.sin(x * 0.031 + 1) * Math.cos(z * 0.027) + 1.2 * Math.sin(x * 0.07 + z * 0.05)) + ease(60, 150, free) * 13;
    for (const c of CRATERS) { const d = Math.hypot(x - c.x, z - c.y); if (d < c.r) y = Math.min(y, -6.6 + 6 * Math.exp(-((d / 10) ** 2))); else y += 10 * Math.exp(-(((d - c.r - 36) / 13) ** 2)); }
    return SHED.floor + (Math.min(y, top) - SHED.floor) * ease(SKY, SKY + 18, z);
  };
}

let dust: THREE.Material | null = null;
/** Grey dust with small craters in it, lit from the side of the lamp. */
const moonMaterial = (): THREE.Material => (dust ??= lamplit(patch(solid({ vertexColors: true, roughness: 0.95 }), { key: software ? "racemoon" : "racemoonmax", uniforms: { noise: noiseUniform }, head: "varying vec3 vAt, vUp; uniform sampler2D noise; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }",
  vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = mat3(modelMatrix) * objectNormal;",
  color: `vec2 q = vAt.xz; vec4 n = nz(q * .011), m = nz(q * .13), g = nz(q * .8); float e = fwidth(q.x) + fwidth(q.y); vec3 c = diffuseColor.rgb * (.8 + .36 * n.r) * (.9 + .18 * m.g) * mix(1., .84 + .32 * g.b, 1. - smoothstep(.1, .8, e)); c *= mix(vec3(1.), vec3(.86, .89, 1.), smoothstep(.5, .68, n.g) * .8);
    for (int k = 0; k < ${software ? 2 : 3}; k++) { float z = k == 0 ? 13. : k == 1 ? 4.6 : 37.; vec2 p = q / z + float(k) * 7.3, i = floor(p), o = vec2(rnd(i + 2.), rnd(i + 5.)) * .4 - .2, f = fract(p) - .5 - o; float r = .1 + .17 * rnd(i + 9.), l = length(f) / r, on = step(.45, rnd(i)) * (1. - smoothstep(.15, .7, e / z * 3.)), side = dot(f / max(length(f), .001), vec2(-.79, .61));
      c *= 1. + on * (smoothstep(1.02, .86, l) * smoothstep(.35, .9, l) * side * ${software ? "-.42" : "-.66"} + smoothstep(.92, 1.05, l) * smoothstep(1.4, 1.08, l) * side * ${software ? ".3" : ".42"} - smoothstep(1., .5, l) * .12); }
    ${software ? "" : `c *= .9;
    // Dark seas, a warm side to the sun and a blue side away from it, and pebbles that throw a long shadow.
    float sea = smoothstep(.54, .6, nz(q * .0042 + .21).r + (m.r - .5) * .08); c *= mix(vec3(1.), vec3(.66, .69, .82), sea);
    float facing = dot(normalize(vUp), vec3(-.55, .78, .42)); c *= mix(vec3(.5, .57, .86), vec3(1.14, 1.08, .98), smoothstep(.52, .94, facing));
    for (int k = 0; k < 2; k++) { float z = k == 0 ? 2.3 : 5.9; vec2 p = q / z + float(k) * 3.1, i = floor(p), f = fract(p) - .5 - (vec2(rnd(i + 4.), rnd(i + 8.)) - .5) * .4; float r = .06 + .09 * rnd(i + 1.), on = step(.62, rnd(i + 6.)) * (1. - smoothstep(.06, .4, e / z));
      vec2 away = vec2(.79, -.61); float along = dot(f, away), off = abs(f.x * away.y - f.y * away.x); c *= 1. - on * .55 * smoothstep(r, r * .6, off) * smoothstep(0., r * .5, along) * smoothstep(r * 4., r * 2., along);
      c *= 1. + on * smoothstep(r, r * .75, length(f)) * (.14 - .5 * smoothstep(-r, r, along)); }
    // Rays of bright dust round the two big craters.
    ${CRATERS.map((k) => `{ vec2 d = q - vec2(${k.x}., ${k.y}.); float l = length(d), a = atan(d.y, d.x); c *= 1. + .34 * smoothstep(.56, .7, nz(vec2(a * .9, l * .004)).g) * smoothstep(${k.r + 12}., ${k.r + 22}., l) * smoothstep(${k.r + 110}., ${k.r + 30}., l); }`).join(" ")}`}
    diffuseColor.rgb = c;` })));

/** A car as you see it from the front, `u` metres from its middle: wheels at both sides, a nose with a wing, and the round helmet of whoever sits in it. */
const carShape = (u: number, size: number): number => { const a = Math.abs(u) / size; return size * (a < 0.15 ? 0.6 + Math.sqrt(0.15 ** 2 - a * a) * 1.25 : a < 0.24 ? 0.58 : a < 0.29 ? 0.58 - ((a - 0.24) / 0.05) * 0.2 : a < 0.4 ? 0.38 : a < 0.66 ? 0.36 + Math.sqrt(Math.max(0, 1 - ((a - 0.53) / 0.13) ** 2)) * 0.13 : 0); };
/** Where the paper begins above this place: 0 at the floor, more above a hole. */
function tornAt(x: number): number {
  if (Math.abs(x - DOOR.x) < DOOR.half) return DOOR.high;
  let h = 0; for (const [mid, cars] of HOLES) for (let i = 0; i < cars; i++) h = Math.max(h, carShape(x - mid - (i - (cars - 1) / 2) * 10.4, 9)); return h;
}

/** The sky: sheets of paper with stars, on a frame of wood that you only see from behind. */
function* stars(y: Yard): Steps {
  const { kit: k, rnd } = y, H = SHED.high, from = -430, to = 450, wide = 22, xs: number[] = []; for (let x = from; x <= to; x += wide) xs.push(x);
  for (const [mid, cars] of HOLES) { const r = cars * 5.2 + 3; for (let x = mid - r; x <= mid + r; x += 0.45) xs.push(x); } xs.push(DOOR.x - DOOR.half, DOOR.x - DOOR.half + 0.01, DOOR.x + DOOR.half - 0.01, DOOR.x + DOOR.half); xs.sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++) {
    if (!(i & 31)) yield; const a = xs[i], b = xs[i + 1]; if (b - a < 0.005) continue; const m = (a + b) / 2, ha = tornAt(a + 0.004), hb = tornAt(b - 0.004), sheet: Paint = { color: NIGHT[Math.abs(Math.floor((m - from) / wide) * 7) % 4], foot: 1, glow: 0.3 }, X = b - a; k.put(a, SHED.floor, SKY);
    k.quad([0, ha, 0.06], [X, hb, 0.06], [X, H, 0.06], [0, H, 0.06], sheet); k.quad([X, hb, -0.06], [0, ha, -0.06], [0, H, -0.06], [X, H, -0.06], { color: "#cbb391", foot: 0.9 });
    // The torn edge is white, so that you see from far where the holes are.
    if (ha > 0 || hb > 0) for (const e of [1, -1]) { const p: V3[] = [[0, ha - 0.02, 0.1 * e], [X, hb - 0.02, 0.1 * e], [X, hb + 0.42, 0.1 * e], [0, ha + 0.42, 0.1 * e]]; if (Math.abs(ha - hb) < 6) k.quad(...((e > 0 ? p : [p[1], p[0], p[3], p[2]]) as [V3, V3, V3, V3]), { color: "#ffffff", glow: 0.55 }); }
  }
  yield; const open = (x: number, h: number, r: number) => [-r, 0, r].every((d) => tornAt(x + d) < h - r - 1);
  // Seams, with tape over the worst of them.
  for (let x = from + wide, i = 0; x < to; x += wide, i++) { const lo = Math.max(tornAt(x), tornAt(x + 0.3)); k.put(x, SHED.floor, SKY + 0.1); k.quad([-0.12, lo, 0], [0.12, lo, 0], [0.12, H, 0], [-0.12, H, 0], { color: i % 3 ? "#262d5e" : "#8f8ab0", glow: 0.2 }); if (i % 3 === 0) for (const h of [16, 27, 38]) if (open(x, h, 1)) k.quad([-1.3, h - 0.3, 0.04], [1.3, h + 0.2, 0.04], [1.25, h + 0.9, 0.04], [-1.35, h + 0.4, 0.04], { color: "#c9ccd6", glow: 0.35 }); }
  const star = (x: number, h: number, r: number, c: string, glow = 2.2) => { k.put(x, h + SHED.floor, SKY + 0.16); for (const [a, b] of [[r, r * 0.24], [r * 0.24, r]]) k.quad([-a, 0, 0], [0, -b, 0], [a, 0, 0], [0, b, 0], { color: c, glow }); };
  yield; for (let i = 0; i < (software ? 170 : 340); i++) { const x = from + rnd() * (to - from), h = 2 + rnd() * (H - 4), r = 0.22 + rnd() ** 3 * 1.3; if (open(x, h, r)) star(x, h, r, ["#ffffff", "#ffe9b0", "#bcd4ff"][i % 3]); }
  // What the painter liked: a planet with a ring, a comet, and a car made of stars.
  yield; k.put(12, SHED.floor + 27, SKY + 0.2); disc(k, 0, 0, 0, 7.5, "#ff9a5a", 0.7); for (const [h, w] of [[2.2, 6.9], [-1.6, 7.2]] as const) k.quad([-w, h - 0.6, 0.02], [w, h - 0.6, 0.02], [w, h + 0.6, 0.02], [-w, h + 0.6, 0.02], { color: "#ffc48a", glow: 0.8 }); for (let i = 0; i < 24; i++) { const f = (n: number, r: number): V3 => { const a = (n / 24) * 6.2832; return [Math.cos(a) * r, Math.sin(a) * r * 0.24 + Math.cos(a) * r * 0.2, 0.05]; }; if (i > 1 && i < 10) continue; k.quad(f(i, 10), f(i, 13), f(i + 1, 13), f(i + 1, 10), { color: "#ffe9b0", glow: 0.9 }); }
  k.put(226, SHED.floor + 30, SKY + 0.2); disc(k, 0, 0, 0, 2.6, "#ffffff", 1.6); for (const [a, l] of [[0.5, 17], [0.66, 22], [0.82, 15]] as const) k.tri([Math.sin(a) * 2, -Math.cos(a) * 2, 0], [Math.cos(a) * l, Math.sin(a) * l * 0.7, 0], [-Math.sin(a) * 2, Math.cos(a) * 2, 0], { color: "#8fc8ff", glow: 0.9 });
  const car: [number, number][] = [[-12, 0], [-11, 4], [-4, 5], [-1, 9], [5, 9], [8, 5], [13, 4], [13, 0], [8, 0], [-7, 0]]; car.forEach(([a, b], i) => { const [c, d] = car[(i + 1) % car.length]; star(-108 + a, 22 + b, 0.95, "#ffe9b0", 3); k.put(-108, SHED.floor + 22, SKY + 0.12); k.beam([a, b, 0], [c, d, 0], 0.13, { color: "#7f8ad0", glow: 0.9 }); });
  // Behind it: a frame, struts to the floor, and sandbags.
  yield; for (let x = from + wide / 2, i = 0; x < SHED.x1; x += wide / 2, i++) { if (x < SHED.x0) continue; const lo = Math.max(tornAt(x - 0.5), tornAt(x), tornAt(x + 0.5)), w: Paint = { color: WOOD[i % 3] }; k.put(x, SHED.floor, SKY - 0.4); k.box(0, lo, 0, 0.5, H - lo, 0.4, w); if (lo || y.free(x, SKY - 10) < 3) continue; k.beam([0, 21, -0.2], [0, 0, -9.5], 0.4, { color: DARK }); k.beam([0, 10, -0.2], [0, 0.2, -5], 0.3, { color: DARK }); k.box(0, 0, -9.4, 1.7, 0.6, 1, { color: "#8c8468" }); }
  for (const h of [9.5, 20, 32, 45]) for (let x = SHED.x0; x < SHED.x1 - 1; x += 20) { if (tornAt(x) > h || tornAt(x + 20) > h || tornAt(x + 10) > h) continue; k.put(x, SHED.floor, SKY - 0.5); k.box(10, h, 0, 20, 0.4, 0.4, { color: DARK }, { under: true }); }
  // The frame of the big door.
  k.put(DOOR.x, SHED.floor, SKY); for (const e of [-1, 1]) for (let h = 0, i = 0; h < DOOR.high; h += 2.6, i++) k.box(e * (DOOR.half + 0.5), h, 0, 1.6, 2.6, 1.2, { color: i % 2 ? "#17131f" : GOLD, glow: i % 2 ? 0 : 0.5 }); k.box(0, DOOR.high, 0, DOOR.half * 2 + 2.6, 1.4, 1.2, { color: GOLD, glow: 0.4 }, { under: true });
}
/** A flat round that looks towards +z. */
function disc(k: Kit, x: number, h: number, z: number, r: number, color: string, glow = 0, n = 18): void { for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, b = ((i + 1) / n) * 6.2832; k.tri([x, h, z], [x + Math.cos(a) * r, h + Math.sin(a) * r, z], [x + Math.cos(b) * r, h + Math.sin(b) * r, z], { color, glow }); } }

/** Somebody in a suit for space. He looks along +x. */
function astro(k: Kit, x: number, h: number, z: number, turn: number, size = 1.5, visor = GOLD, arms = 1): void {
  k.put(x, h, z, turn, size); const w: Paint = { color: "#f4f6ff" }, g: Paint = { color: "#aab0c6" }; for (const e of [-1, 1]) { k.round(0, 0, e * 0.2, [[0.17, 0], [0.19, 0.3], [0.17, 0.6]], 6, w); k.box(0.06, 0, e * 0.2, 0.46, 0.16, 0.28, g); const up = arms > 0 || e > 0 ? 0.55 : -0.35; k.beam([0, 1.1, e * 0.3], [0.12, 1.1 + up * 0.5, e * 0.62], 0.2, w); k.beam([0.12, 1.1 + up * 0.5, e * 0.62], [0.24, 1.1 + up, e * 0.68], 0.18, w); }
  k.round(0, 0.5, 0, [[0.3, 0], [0.36, 0.3], [0.32, 0.72], [0.14, 0.82]], 8, w); k.box(-0.38, 0.62, 0, 0.3, 0.72, 0.56, g); k.box(0.34, 0.86, 0, 0.1, 0.2, 0.3, { color: RED }); k.ball(0, 1.66, 0, 0.42, w); k.ball(0.14, 1.66, 0, 0.34, { color: visor, glow: 0.35 }, 0.84);
}
/** A lamp on three legs, as big as a car. It shines along `turn`. */
function flood(y: Yard, x: number, z: number, turn: number, high = 9, color = WARM, size = 1): void {
  const { kit: k } = y, h0 = y.ground(x, z), d: Paint = { color: "#23263a" }; k.put(x, h0, z, turn, size); for (let i = 0; i < 3; i++) { const a = i * 2.094 + 0.5; k.beam([Math.cos(a) * 2.6, 0, Math.sin(a) * 2.6], [0, high * 0.62, 0], 0.2, d); } k.pole(0, high * 0.4, 0, 0.17, high * 0.6, d);
  k.box(-0.2, high, 0, 2.6, 2.9, 3.1, d, { under: true }); k.quad([1.14, high + 0.2, 1.4], [1.14, high + 0.2, -1.4], [1.14, high + 2.7, -1.4], [1.14, high + 2.7, 1.4], { color, glow: 3.6 }); for (const e of [-1, 1]) { k.beam([1.1, high + 0.1, e * 1.6], [2.5, high + 0.1, e * 2.5], 0.12, d, 0.2); k.quad(...((e > 0 ? [[1.1, high, 1.6], [2.5, high - 0.3, 2.6], [2.5, high + 3.2, 2.6], [1.1, high + 2.9, 1.6]] : [[2.5, high - 0.3, -2.6], [1.1, high, -1.6], [1.1, high + 2.9, -1.6], [2.5, high + 3.2, -2.6]]) as [V3, V3, V3, V3]), { color: "#3a3f5c" }); k.quad(...((e > 0 ? [[2.5, high - 0.3, 2.6], [1.1, high, 1.6], [1.1, high + 2.9, 1.6], [2.5, high + 3.2, 2.6]] : [[1.1, high, -1.6], [2.5, high - 0.3, -2.6], [2.5, high + 3.2, -2.6], [1.1, high + 2.9, -1.6]]) as [V3, V3, V3, V3]), { color: "#c9ccd6" }); }
  const [a, b, c] = k.world(3, high + 1.2, 0); y.lamp(a, b, c, color, { size: 3.4 * size, power: 2, reach: 26, bright: 0.55, floor: h0 });
}
/** A film camera with two reels, on a stand with wheels. It looks along `turn`. */
function filmCamera(k: Kit, x: number, h: number, z: number, turn: number, size = 1.6): void {
  k.put(x, h, z, turn, size); const d: Paint = { color: "#2a2e48" }; for (let i = 0; i < 3; i++) { const a = i * 2.094; k.beam([Math.cos(a) * 0.9, 0.1, Math.sin(a) * 0.9], [0, 1.5, 0], 0.12, d); } k.box(0, 1.5, 0, 1.5, 0.8, 0.6, { color: "#4a5070" }); k.box(0.95, 1.7, 0, 0.5, 0.36, 0.36, { color: "#17131f" }); k.box(1.24, 1.72, 0, 0.1, 0.3, 0.3, { color: "#8fd8ff", glow: 0.9 });
  for (const a of [-0.42, 0.42]) for (const e of [-1, 1]) { const n = 10, p = (i: number, r: number): V3 => [a + Math.cos((i / n) * 6.2832) * r, 2.72 + Math.sin((i / n) * 6.2832) * r, e * 0.13]; for (let i = 0; i < n; i++) if (e > 0) k.tri(p(0, 0), p(i, 0.42), p(i + 1, 0.42), { color: i % 2 ? "#17131f" : "#c9ccd6" }); else k.tri(p(0, 0), p(i + 1, 0.42), p(i, 0.42), { color: i % 2 ? "#17131f" : "#c9ccd6" }); } k.ball(-0.8, 2.1, 0.34, 0.1, { color: RED, glow: 4 }, 1, 0);
}
function crate(k: Kit, x: number, h: number, z: number, turn: number, w: number, cell?: Cell): void {
  k.put(x, h, z, turn); k.box(0, 0, 0, w, w * 0.8, w, { color: WOOD[Math.floor(w * 7) % 3] }); for (const e of [-1, 1]) for (const f of [-1, 1]) k.box(e * w * 0.47, 0, f * w * 0.47, w * 0.12, w * 0.83, w * 0.12, { color: DARK }); if (cell) for (const e of [-1, 1]) { const Z = e * (w / 2 + 0.03), X = w * 0.4 * e; k.quad([-X, w * 0.3, Z], [X, w * 0.3, Z], [X, w * 0.5, Z], [-X, w * 0.5, Z], { color: "#ffffff", cell, glow: 0.2 }); }
}

function* build(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, rnd, main, t } = y, c = paper().cells, B = S(), L = main.length, cut = t.paths[1], inside = t.where(2.66), lip = t.jumps[0].s; k.thinShadow = true;
  // The Moon lies on the floor of the shed like a carpet, and has a wooden edge.
  const pale = rgb("#b4b8c6"), grey = rgb("#8d92a4"), color = (x: number, _h: number, z: number, steep: number): RGB => { const f = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.sin(x * 0.023 + 2) * Math.cos(z * 0.031) - steep * 0.9)); return [0, 1, 2].map((i) => grey[i] + (pale[i] - grey[i]) * f) as unknown as RGB; };
  yield; { const land = yield* landOf({ xs: lines(-324, 396, 8, 60), zs: [SKY, ...lines(18, 394, 8, 0)], high, color, style: 1, light: y.light, edge: { deep: 5, color: WOOD[0], cap: WOOD[1] } }); for (const m of land) m.material = moonMaterial(); y.extra.push(...land); }
  const glow = software ? null : new Glow();
  yield* stars(y); yield* shed(y); yield; lights(y, inside, lip, glow);
  if (!software) { const lamps: V3[] = []; for (let s = inside + 16; s < lip - 26; s += 25) { const q = y.at(s, 0); lamps.push([q.x, q.y + 12.5, q.z]); } y.extra.push(filmFloor(t, y.moving, lamps)); }

  // Along the road on the Moon.
  yield; for (let s = 16, n = 0; s < L; s += 44, n++) { if (s > inside - 34 && s < lip + 70) continue; y.post(s, n % 2 ? 1 : -1, "#dfeaff", { pole: "#aab0c6", power: 1, reach: 17 }); }
  yield; y.stand(-58, 1, 60, { rows: 7, roof: GOLD, board: c.start, color: "#4a4f6e", seats: ["#e8ebf5", RED, GOLD] }); yield; y.stand(36, 1, 48, { rows: 6, roof: RED, color: "#4a4f6e", seats: ["#e8ebf5", "#4fa8ff", GOLD] }); yield; y.stand(-150, -1, 36, { rows: 6, roof: "#f4f6ff", color: "#4a4f6e", seats: [RED, GOLD, "#e8ebf5"] }); yield; y.stand(430, -1, 36, { rows: 6, roof: RED, color: "#4a4f6e", seats: ["#e8ebf5", RED, GOLD] }); yield; y.stand(1712, -1, 36, { rows: 6, roof: GOLD, color: "#4a4f6e", seats: ["#4fa8ff", "#e8ebf5", RED] });
  yield; for (const [s, side] of [[214, 1], [520, -1], [788, -1], [980, 1], [1210, 1], [1440, 1], [1846, 1]] as const) y.brake(s, side);
  yield; y.arch(118, c.volt, { high: 7.4, color: "#aab0c6", glow: 0.7, lamp: "#dfeaff" }); y.arch(1768, c.juice, { high: 7.6, color: "#aab0c6", glow: 0.7, lamp: "#dfeaff" }); y.arch(1085, B.quiet, { high: 7.2, color: DARK, glow: 1.2, lamp: RED }); y.arch(1392, B.take, { high: 7.2, color: DARK, glow: 0.9, lamp: WARM });
  yield; for (const [s, side, cell, w] of [[94, 1, B.gravity, 8], [172, -1, c.moo, 6], [400, 1, c.nope, 6], [476, 1, B.shoes, 8], [628, 1, B.stunt, 8], [676, 1, B.stars, 6], [1648, 1, c.bzzt, 6], [1690, 1, B.gravity, 7], [1800, -1, c.snore, 6], [1960, 1, c.whoosh, 7], [2010, -1, c.socks, 6]] as const) y.sign(s, side, cell, { w, up: 1.7, off: 1.6, glow: 0.6, pole: "#aab0c6" });
  yield* moonThings(y, high, glow);

  // Backstage.
  yield; flats(y, inside, 1008); yield; y.way(1, B.catering, { color: "#6dffb0", high: 5.2, glow: 1.3 }); yield; canteen(y, cut);
  yield; backstage(y); yield* city(y); yield; lizard(y, -131, -186, 0.5); yield; title(y, lip);
  if (glow) { yield; paintings(y, glow); yield; y.extra.push(...glow.meshes()); }
}

/** Everything that stands on the Moon, or hangs above it. */
function* moonThings(y: Yard, high: (x: number, z: number) => number, glow: Glow | null): Steps {
  const { kit: k, rnd, main } = y, B = S(), ok = (x: number, z: number, r: number) => z > SKY + r + 2 && y.free(x, z) > r + 1.2 && y.taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r);
  yield; lander(y, 112, 264, high); if (glow) { y.kit.put(112, Math.min(high(120, 264), high(104, 264), high(112, 272), high(112, 256)), 264, 0.6, 1.75); for (let i = 0; i < 60; i++) glow.glint(...y.kit.world(Math.cos(i * 2.4) * 3.6, 1.9 + ((i * 0.37) % 2.4), Math.sin(i * 2.4) * 3.6)); } yield; rocket(y, -74, 150, high);
  yield; base(y, -172, 128, high); yield; base(y, 262, 352, high); yield; saucer(y, high); yield; golf(y, high);
  yield; for (const [s, side, lat, turn] of [[150, 1, 8, 0.5], [496, -1, 8, 0.3], [690, 1, 9, 2.6], [1756, 1, 8, 0.4], [1915, 1, 9, -0.4], [2062, -1, 10, 3]] as const) { const q = y.at(s, side * (y.wall(s, side) + lat)); if (ok(q.x, q.z, 3)) { buggy(k, q.x, high(q.x, q.z), q.z, q.turn + turn); y.taken.push({ x: q.x, z: q.z, r: 3 }); } }
  // Little lights on the walls, as on a runway.
  yield; for (let s = 6, n = 0; s < main.length; s += 13, n++) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side) + 0.17), 0.95); if (q.z < SKY + 3 || main.hole[nearest(main, s)] || y.blocks(q.x, q.z, q.y, main, 0.2)) continue; const c = n % 2 ? "#6fd0ff" : GOLD; k.put(q.x, q.y, q.z); k.round(0, 0, 0, [[0.2, 0], [0.2, 0.16], [0, 0.34]], 6, { color: c, glow: 3.4 }); y.glows.push({ x: q.x, y: q.y + 0.3, z: q.z, color: c, size: 0.55, power: 0.4, floor: -400 }); }
  // Round craters, stones, and people in suits who practise how to walk.
  yield; for (let i = 0, n = 0; i < 260 && n < 46; i++) { if (!(i & 15)) yield; const x = -310 + rnd() * 690, z = 30 + rnd() * 350, r = 2.5 + rnd() ** 2 * 9; if (!ok(x, z, r * 1.4)) continue; n++; y.taken.push({ x, z, r: r * 1.35 }); const h = Math.min(high(x, z), high(x + r, z), high(x - r, z), high(x, z + r), high(x, z - r)); k.put(x, h, z, rnd() * 6); k.round(0, 0, 0, [[r * 1.4, -0.6], [r * 1.06, r * 0.2 + 0.4], [r * 0.9, r * 0.2 + 0.4], [r * 0.62, 0.34], [0, 0.3]], software ? 14 : 22, (j, m) => { const c = j === 0 ? "#9a9fb0" : j === 1 ? "#c4c8d4" : j === 2 ? "#6f7488" : "#7d8296"; return { color: !software && j < 3 && (m * 7 + n) % 5 === 0 ? (j === 2 ? "#666b80" : "#b0b4c4") : c, foot: 0.85 }; }, { smooth: false }); }
  yield; for (let i = 0; i < 420; i++) { if (!(i & 15)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 2.4 + rnd() ** 2 * 50)), r = 0.35 + rnd() ** 2 * 2.6; if (ok(q.x, q.z, r)) { stone(k, rnd, q.x, high(q.x, q.z) - 0.1, q.z, r, ["#8b90a2", "#a3a8b8", "#767b90"][i % 3]); if (!software && r > 0.8) longShadow(k, high, q.x, q.z, r * 0.8, r * 3.4); } }
  yield; for (const [s, side, lat, turn] of [[24, -1, 6, 1.2], [64, -1, 9, 0.4], [196, -1, 9, 2], [330, 1, 4, -1.6], [372, 1, 5, -2], [452, 1, 7, 1], [545, 1, 5, 2], [612, 1, 8, 0.6], [656, -1, 5, 1.8], [1672, 1, 5, -1.2], [1735, 1, 7, -2], [1800, 1, 5, -1], [1930, -1, 8, 1], [1990, -1, 6, 2]] as const) { const q = y.at(s, side * (y.wall(s, side) + lat)); if (ok(q.x, q.z, 1)) astro(k, q.x, high(q.x, q.z), q.z, q.turn + turn, 1.7, s % 4 ? GOLD : "#d2a26a", s % 3 - 1); }
  // Groups of boulders close behind the wall, high enough to be seen over it, with their long shadows.
  if (!software) { const at = dice(23); yield; for (let i = 0, n = 0; i < 400 && n < 46; i++) { if (!(i & 15)) yield; const s = at() * main.length, side = at() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 3.5 + at() * 9)), r = 1.3 + at() ** 2 * 1.9; if (!ok(q.x, q.z, r + 0.6)) continue; n++; y.taken.push({ x: q.x, z: q.z, r: r + 0.6 });
    for (const [dx, dz, size] of [[0, 0, 1], [r * 1.1, r * 0.4, 0.5], [-r * 0.6, r, 0.34]] as const) { const x = q.x + dx, z = q.z + dz, w = r * size; if (y.free(x, z) < w + 0.5 || z < SKY + w + 1) continue; stone(k, at, x, high(x, z) - w * 0.25, z, w * 1.15, ["#9a9fb2", "#b6bac8", "#7d8298"][(n + Math.round(size * 3)) % 3]); longShadow(k, high, x, z, w * 0.85, w * 4.2); } } }
  // The crew at the wall of the main straight.
  yield; for (let i = 0; i < 70; i++) { const s = -210 + rnd() * 400, side = rnd() < 0.7 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 1.6 + rnd() * 2)); if (ok(q.x, q.z, 0.3)) y.people.add(q.x, high(q.x, q.z), q.z, 1); }
  for (const [s, side] of [[-22, -1], [262, 1], [585, -1], [1880, 1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 4)); if (ok(q.x, q.z, 1.6)) filmCamera(k, q.x, high(q.x, q.z), q.z, q.turn - side * 1.9, 2); }
  // Lamps and a camera on rails for whoever comes back from the studio and now knows better.
  yield; for (const [s, side] of [[1668, 1], [1782, -1], [1846, 1], [1945, -1], [2024, 1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 8)); if (ok(q.x, q.z, 3)) { y.taken.push({ x: q.x, z: q.z, r: 3 }); flood(y, q.x, q.z, q.turn - side * 1.57 + side * 0.5, 8, "#fff0d0", 1.15); } }
  yield; for (let s = 1948; s < 2036; s += 4) { const q = y.at(s, -(y.wall(s, -1) + 2.2)); k.put(q.x, high(q.x, q.z) + 0.1, q.z, q.turn); for (const e of [-0.7, 0.7]) k.box(0, 0.12, e, 4, 0.14, 0.12, { color: "#c9ccd6" }); k.box(0, 0, 0, 0.4, 0.12, 2.2, { color: DARK }); }
  // Mountains of cardboard on the edge of the set, with a strut behind each.
  yield; const peaks = (x0: number, z0: number, x1: number, z1: number, n: number) => { for (let i = 0; i < n; i++) { const f = (i + 0.5) / n, x = x0 + (x1 - x0) * f, z = z0 + (z1 - z0) * f, turn = Math.atan2(z1 - z0, x1 - x0), w = Math.hypot(x1 - x0, z1 - z0) / n * (0.75 + rnd() * 0.5), h = 16 + rnd() * 26, a = -0.2 + rnd() * 0.4, tone = ["#7f8498", "#9196a8", "#6b7086"][i % 3]; if (!software) { if (i % 2) { k.put(x, high(x, z) - 3, z, turn); k.beam([0, h * 0.45, -1], [0, 0, -h * 0.35], 0.4, { color: DARK }); } continue; } k.put(x, high(x, z) - 3, z + (i % 2) * 2, turn); const top: V3 = [a * w, h, 0], l: V3 = [-w, 0, 0], r: V3 = [w, 0, 0], m: V3 = [a * w - w * 0.22, h * 0.5, 0.02]; k.tri(l, r, top, { color: tone, foot: 0.8 }); k.tri(r, l, top, { color: WOOD[0], foot: 0.8 }); k.tri(m, [a * w + w * 0.04, h * 0.36, 0.03], [a * w, h, 0.02], { color: "#c4c8d4" }); k.beam([a * w, h * 0.7, -0.1], [a * w, 0, -h * 0.35], 0.4, { color: DARK }); } };
  // They look at the road, so on every side of the set they go round it the same way.
  peaks(-330, 392, -330, 40, 8); peaks(400, 40, 400, 392, 8); peaks(396, 396, -320, 396, 15);
  if (!software) { y.extra.push(ridges([[-330, 34], [-330, 396], [400, 396], [400, 34]], high), milkyWay([20, 60])); }
  // The Earth on a string. It turns a little in the draught.
  yield; { const m = new Kit(y.light, true), R = 27, n = software ? 14 : 24, rows = software ? 9 : 15; m.put(0, 0, 0); const ball = Array.from({ length: rows + 1 }, (_, j): [number, number] => { const a = -Math.PI / 2 + (j / rows) * Math.PI; return [Math.max(0, Math.cos(a) * R), Math.sin(a) * R]; }); if (software) m.round(0, 0, 0, ball, n, (j, i) => { const a = (i / n) * 6.283, b = j / rows, land = Math.sin(a * 2 + b * 5) + Math.sin(a * 3 - b * 7 + 1) * 0.8 + Math.sin(b * 11 + a) * 0.6; return { color: j < 1 || j >= rows - 2 ? "#f4f8ff" : land > 0.55 ? (land > 1.3 ? "#d8c27a" : "#4fb85e") : land < -1.5 ? "#dff0ff" : "#2f7be0", glow: 0.42, foot: 1 }; });
    m.beam([0, R - 1, 0], [0, R + 330, 0], 0.55, { color: "#f4f0e0", glow: 0.7 }); m.round(0, R - 0.8, 0, [[2.6, 0], [2.6, 1.6], [0.7, 2.6]], 10, { color: "#c9ccd6" }); m.beam([0, -R, 0], [0, -R - 7, 0], 0.3, { color: "#f4f0e0", glow: 0.5 }); for (const e of [0, Math.PI]) { const co = Math.cos(e), W = 11 * co, z = 0.2 * co; m.quad([-W, -R - 12.5, z], [W, -R - 12.5, z], [W, -R - 7, z], [-W, -R - 7, z], { color: "#ffffff", cell: B.earth, glow: 0.6 }); }
    const o = m.whole(false), g = new THREE.Group(); if (!software) o.add(earth(R)); g.add(o); g.position.set(408, 98, 176); g.rotation.y = -0.9; y.extra.push(g); y.moving.push((time) => { o.rotation.y = Math.sin(time * 0.13) * 0.5; g.rotation.z = Math.sin(time * 0.31) * 0.02; }); }
  // A cow that jumps over the road, for a film that is about the Moon after all.
  yield; { const m = new Kit(y.light, true), s = 436, q = y.at(s, 0), white: Paint = { color: "#ffffff" }, black: Paint = { color: "#1b1826" }; m.put(0, 0, 0, 0, 1.7); tube(m, [[-1.7, 0, 0], [-1.5, 0.05, 0], [-0.6, 0, 0], [0.5, 0, 0], [1.4, 0.15, 0], [1.7, 0.2, 0]], (f) => (f < 0.05 || f > 0.95 ? 0.4 : 0.82), 9, (i, j) => (((i * 5 + j * 3) % 7) < 2 ? black : white)); m.ball(2.3, 0.75, 0, 0.55, white); m.ball(2.78, 0.6, 0, 0.36, { color: "#ffb4c0" }); for (const e of [-1, 1]) { m.ball(2.62, 0.98, e * 0.26, 0.12, black, 1, 0); m.beam([2.1, 1.2, e * 0.3], [2, 1.55, e * 0.5], 0.13, { color: "#e8d8b0" }); m.beam([1.1, -0.5, e * 0.45], [1.9, -1.4, e * 0.5], 0.3, white); m.beam([-1.1, -0.5, e * 0.45], [-1.9, -1.3, e * 0.5], 0.3, white); m.ball(1.95, -1.45, e * 0.5, 0.2, black, 1, 0); m.ball(-1.95, -1.35, e * 0.5, 0.2, black, 1, 0); }
    m.ball(-0.6, -0.85, 0, 0.36, { color: "#ffb4c0" }); m.beam([-1.7, 0.3, 0], [-2.5, 0.9, 0], 0.1, white); m.box(-0.1, 0.75, 0, 1.4, 0.7, 0.9, { color: "#c9ccd6" }); for (const x of [-0.8, 0.8]) m.beam([x, 0.8, 0], [x * 0.7, 30, 0], 0.05, { color: "#f4f0e0", glow: 0.6 }); for (let i = 0; i < 12; i++) { const f = (n: number): V3 => [2.35 + Math.cos((n / 12) * 6.283) * 0.86, 0.75 + Math.sin((n / 12) * 6.283) * 0.86, 0]; m.beam(f(i), f(i + 1), 0.09, { color: GOLD, glow: 0.7 }); }
    const o = m.whole(true), a = new THREE.Group(); a.add(o); a.position.set(q.x, q.y + 54, q.z); a.rotation.y = 0.15; o.position.y = -42; y.extra.push(a); y.moving.push((time) => { a.rotation.z = Math.sin(time * 0.55) * 0.22; o.rotation.z = Math.sin(time * 0.55 + 0.7) * 0.25; }); }
  // The sun is a lamp on a tower, and you see it when you come back from the studio.
  yield; { const x = -262, z = 372, h0 = high(x, z) - 1, H = 44, d: Paint = { color: "#3a3f5c" }; k.put(x, h0, z, Math.atan2(250 - z, -225 - x)); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.beam([a * 4, 0, b * 4], [a * 2, H, b * 2], 0.5, d); for (let h = 0; h < H - 5; h += 8) { const f = 1 - (h / H) * 0.5, g = 1 - ((h + 8) / H) * 0.5; if (a === b) k.beam([a * 4 * f, h, b * 4 * f], [a * 4 * g, h + 8, -b * 4 * g], 0.22, d); else k.beam([a * 4 * f, h, b * 4 * f], [-a * 4 * g, h + 8, b * 4 * g], 0.22, d); } }
    const f = (a: number, r: number, o: number): V3 => [o + Math.sin(a) * r * 0.24, H + 6 + Math.sin(a) * r, Math.cos(a) * r]; for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.2832, b = ((i + 1) / 20) * 6.2832; k.tri([2.4, H + 6, 0], f(b, 7.4, 2), f(a, 7.4, 2), { color: "#fff3cc", glow: 5 }); k.quad(f(b, 7.4, 2), f(b, 8.4, 3.4), f(a, 8.4, 3.4), f(a, 7.4, 2), { color: GOLD, glow: 0.8 }); k.quad(f(a, 8.4, 3.4), f(b, 8.4, 3.4), f(b, 5, -4), f(a, 5, -4), { color: "#4a4f6e" }); }
    for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785; k.beam(f(a, 8.4, 3.4), f(a, 13, 5.4), 0.4, d, 5); } k.quad([4.4, 14, -9], [4.4, 14, 9], [4.4, 18.5, 9], [4.4, 18.5, -9], { color: "#1b2040" }); k.quad([4.5, 14.2, 8.8], [4.5, 14.2, -8.8], [4.5, 18.3, -8.8], [4.5, 18.3, 8.8], { color: "#ffffff", cell: B.sun, glow: 0.9 }); const [a, b, e] = k.world(4, H + 6, 0); y.glows.push({ x: a, y: b, z: e, color: "#fff0c0", size: 30, power: 0.75, floor: -400 }); }
}

/** A hard black-blue shadow on the dust, away from the sun. */
function longShadow(k: Kit, high: (x: number, z: number) => number, x: number, z: number, wide: number, long: number): void {
  const ux = 0.8, uz = -0.6, at = (along: number, side: number): V3 => { const a = x + ux * along - uz * side, b = z + uz * along + ux * side; return [a - x, high(a, b) + 0.12 - high(x, z), b - z]; }, c: Paint = { color: "#3a4166", foot: 1 };
  if (z + uz * long < SKY + 1) return; k.put(x, high(x, z), z); for (let i = 0; i < 3; i++) { const f = i / 3, g = (i + 1) / 3; k.quad(at(f * long, wide * (1 - f * 0.8)), at(f * long, -wide * (1 - f * 0.8)), at(g * long, -wide * (1 - g * 0.8)), at(g * long, wide * (1 - g * 0.8)), c); }
}

/** A base for people who stay longer: domes with lit windows, tubes between them, a dish and a greenhouse. */
function base(y: Yard, x: number, z: number, high: (x: number, z: number) => number): void {
  const { kit: k } = y, spots: [number, number, number, string][] = [[0, 0, 9, "#f4f6ff"], [17, 7, 6.4, "#e4e7f0"], [-9, 16, 5.6, "#8dffb8"], [12, -12, 4.6, GOLD]], list = spots.filter(([a, b, r]) => y.free(x + a, z + b) > r + 1.5).map(([a, b, r, c]) => [x + a, Math.min(high(x + a, z + b), high(x + a + r, z + b), high(x + a - r, z + b), high(x + a, z + b + r), high(x + a, z + b - r)), z + b, r, c] as const);
  for (const [i, [a, h, b, r, c]] of list.entries()) {
    y.taken.push({ x: a, z: b, r: r + 1 }); k.put(a, h, b, i); k.round(0, -1, 0, [[r * 1.04, 0], [r * 1.04, 2.6]], software ? 16 : 28, { color: "#8a92a8" }); k.round(0, 1.6, 0, [[r, 0], [r * 0.92, r * 0.36], [r * 0.7, r * 0.68], [r * 0.38, r * 0.9], [0, r * 0.98]], software ? 16 : 28, (j, n) => ({ color: j === 1 && n % 2 ? "#ffe2a0" : (n + j) % 4 ? c : "#c9ccd6", glow: j === 1 && n % 2 ? 1.8 : c === "#8dffb8" ? 0.5 : 0.04 }));
    if (!software) for (let e = 0; e < 18; e++) { const a = (e / 18) * 6.2832, [c0, s0] = [Math.cos(a), Math.sin(a)], w = (d: number, h: number): V3 => [c0 * (r * 1.05) - s0 * d, h, s0 * (r * 1.05) + c0 * d]; k.quad(w(0.3, 0.1), w(-0.3, 0.1), w(-0.3, 0.9), w(0.3, 0.9), e % 3 ? { color: "#ffe2a0", glow: 2 } : { color: "#8fd8ff", glow: 1.4 }); }
    k.ball(0, 1.8 + r, 0, 0.32, { color: RED, glow: 4 }, 1, 0); for (const e of [0, 2.1, 4.2]) { const [lx, ly, lz] = k.world(Math.cos(e) * (r + 2), 3, Math.sin(e) * (r + 2)); y.light.add(lx, ly, lz, "#ffd98a", 1.1, 13); } y.glows.push({ x: a, y: h + r * 0.6 + 1.6, z: b, color: "#ffd98a", size: r * 1.3, power: 0.22, floor: -400 });
    if (i) { const [a0, h0, b0] = list[0]; k.put(a0, h0, b0); const n = 5; for (let m = 0; m < n; m++) { const f = m / n, g = (m + 1) / n; k.beam([(a - a0) * f, 1.8 + (h - h0) * f, (b - b0) * f], [(a - a0) * g, 1.8 + (h - h0) * g, (b - b0) * g], 2.2, { color: m % 2 ? RED : "#f4f6ff" }); }}
  }
  const dx = x - 13, dz = z - 9; if (y.free(dx, dz) < 6) return; k.put(dx, high(dx, dz), dz, 0.8); k.pole(0, -1, 0, 0.5, 6, { color: "#8a92a8" }, 8); for (let i = 0; i < 14; i++) { const f = (n: number, r: number, o: number): V3 => { const a = (n / 14) * 6.2832; return [o + Math.sin(a) * r * -0.5, 7 + Math.sin(a) * r * 0.86, Math.cos(a) * r]; }; k.quad(f(i + 1, 4.6, 1.6), f(i, 4.6, 1.6), f(i, 0.4, 0), f(i + 1, 0.4, 0), { color: i % 2 ? "#f4f6ff" : "#dfe3ee" }); k.quad(f(i, 4.6, 1.6), f(i + 1, 4.6, 1.6), f(i + 1, 0.4, 0), f(i, 0.4, 0), { color: "#8a92a8" }); } k.beam([0, 7, 0], [3.4, 8.8, 0], 0.18, { color: "#8a92a8" }); k.ball(3.4, 8.8, 0, 0.4, { color: RED, glow: 3.4 }, 1, 0);
}
/** A saucer that did not brake in time. It lies in the middle of the first crater, so you drift all the way round it. */
function saucer(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k } = y, { x, y: z } = CRATERS[0], h = high(x, z), tilt = 0.42, R = 11, n = 24, ring = (r: number, up: number, i: number): V3 => { const a = (i / n) * 6.2832, u = Math.cos(a) * r, v = Math.sin(a) * r; return [u * Math.cos(tilt) - up * Math.sin(tilt), 4 + u * Math.sin(tilt) + up * Math.cos(tilt), v]; }; y.taken.push({ x, z, r: 21 }); k.put(x, h, z, 2.4, 1.35);
  const line: [number, number][] = [[2, -2.6], [7.5, -1.7], [R, 0], [R, 0.7], [6.4, 2.1], [5, 2.4], [4.4, 4.4], [2.6, 5.8], [0, 6.3]]; for (let j = 0; j + 1 < line.length; j++) for (let i = 0; i < n; i++) k.quad(ring(...line[j], i + 1), ring(...line[j], i), ring(...line[j + 1], i), ring(...line[j + 1], i + 1), j === 2 ? { color: i % 2 ? "#6dffb0" : "#ff5fc8", glow: 2.8 } : j > 4 ? { color: "#8dffd0", glow: 0.75 } : { color: (i >> 1) % 2 ? "#8f86c8" : "#a79fe0", glow: 0.1 });
  for (const e of [-1, 1]) { const g: Paint = { color: "#8dff6a", glow: 0.3 }, [a, b] = [9 + e, e * 6 + 4]; k.round(a, 0, b, [[0.5, 0], [0.75, 0.9], [0.4, 1.9]], 8, g); k.ball(a, 2.8, b, 1.1, g, 0.9); k.ball(a + 0.95, 2.95, b, 0.42, { color: "#17131f" }, 1.2, 1); for (const f of [-0.5, 0.5]) { k.beam([a, 3.6, b + f * 0.6], [a, 4.6, b + f * 1.6], 0.12, g); k.ball(a, 4.7, b + f * 1.6, 0.2, { color: GOLD, glow: 2.6 }, 1, 0); } }
  for (let i = 0; i < 6; i++) { const a = i * 1.05, [lx, ly, lz] = k.world(Math.cos(a) * 14, 3, Math.sin(a) * 14); y.light.add(lx, ly, lz, i % 2 ? "#6dffb0" : "#ff5fc8", 1.4, 22); } y.glows.push({ x, y: h + 6, z, color: "#6dffb0", size: 20, power: 0.35, floor: -400 });
}
/** The second crater is hole number one. */
function golf(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k } = y, { x, y: z } = CRATERS[1], h = high(x, z); y.taken.push({ x, z, r: 12 }); k.put(x, h - 0.6, z); k.round(0, 0, 0, [[13, 0], [12, 0.9], [0, 1]], 20, (j, i) => ({ color: j ? (i % 2 ? "#4fb85e" : "#5fc96c") : "#8a5a32" })); k.round(0, 1.02, 0, [[1.8, 0], [0, 0.02]], 14, { color: "#17131f" }); k.pole(0, 0, 0, 0.22, 20, { color: "#f4f6ff" }, 7);
  for (const e of [0, 1]) for (let i = 0; i < 3; i++) { const p: V3[] = [[0, 19.6 - i * 2, 0], [7, 16.8, 1.4], [0, 17.6 - i * 2, 0]]; k.tri(p[0], e ? p[1] : p[2], e ? p[2] : p[1], { color: i % 2 ? "#ffffff" : RED, glow: 0.4 }); } k.ball(-6.4, 3.8, 3.4, 3, { color: "#ffffff" }, 1, 2); for (const [a, b, q] of [[-4, 5.4, 4.6], [-7.8, 5.6, 5.2], [-6.2, 4.4, 6.3], [-9, 3.4, 4.4], [-6.8, 6.6, 2.8]] as const) k.ball(a, b, q, 0.34, { color: "#c9ccd6" }, 1, 0); astro(k, x + 8.6, h + 0.3, z + 4, 2.6, 2.6);
}
/** A car for the Moon, with wheels of wire and an umbrella that is a dish. */
function buggy(k: Kit, x: number, h: number, z: number, turn: number): void {
  k.put(x, h, z, turn, 1.35); const g: Paint = { color: "#c9ccd6" }; k.box(0, 0.75, 0, 3.8, 0.3, 1.7, g, { under: true }); for (const a of [-1.5, 1.5]) for (const e of [-1, 1]) { const f = (n: number): V3 => [a + Math.cos((n / 10) * 6.283) * 0.62, 0.62 + Math.sin((n / 10) * 6.283) * 0.62, e * 1.15]; for (let i = 0; i < 10; i++) { k.beam(f(i), f(i + 1), 0.34, { color: i % 2 ? "#4a4f6e" : "#8a92a8" }, 0.16); } k.beam([a, 0.62, 0], [a, 0.62, e * 1.2], 0.18, g); }
  for (const e of [-0.45, 0.45]) { k.box(-0.3, 1.05, e, 0.7, 0.3, 0.7, { color: RED }); k.box(-0.7, 1.3, e, 0.14, 0.9, 0.7, { color: RED }); } k.box(-1.5, 1.05, 0, 0.8, 0.7, 1.5, { color: GOLD }); k.pole(1.4, 1, 0, 0.06, 2.4, g, 5); k.round(1.4, 3.3, 0, [[0.1, 0], [0.8, 0.3], [1.1, 0.75]], 10, { color: "#f4f6ff" }); k.round(1.4, 3.3, 0, [[1.1, 0.75], [0.8, 0.34], [0, 0.06]], 10, { color: GOLD }); for (const e of [-0.6, 0.6]) k.ball(1.98, 0.95, e, 0.17, { color: "#fff0c0", glow: 3.6 }, 1, 0);
}

/** The lander, made of foil, and a flag that waves. There is a fan. */
function lander(y: Yard, x: number, z: number, high: (x: number, z: number) => number): void {
  const { kit: k } = y, h0 = Math.min(high(x + 8, z), high(x - 8, z), high(x, z + 8), high(x, z)), foil = [GOLD, "#ffc93d", "#e89400", "#ffd76a"], grey: Paint = { color: "#c9ccd6" }; y.taken.push({ x, z, r: 11 }); k.put(x, h0, z, 0.6, 1.75);
  k.round(0, 1.9, 0, [[2.5, 0], [3.5, 0.5], [3.4, 2.3], [2.9, 2.7], [0, 2.8]], 8, (j, i) => ({ color: foil[(i * 3 + j) % 4], glow: 0.1 }), { smooth: false }); k.round(0, 0.9, 0, [[1.3, 0], [0.7, 1.1]], 10, { color: "#4a4f6e" });
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.785, p = (r: number, h: number): V3 => [Math.cos(a) * r, h, Math.sin(a) * r]; k.beam(p(3.2, 4), p(5.4, 0.4), 0.26, { color: foil[i] }); k.beam(p(3, 2.2), p(5, 1), 0.16, grey); k.round(...p(5.5, 0.1), [[0.95, 0], [0.95, 0.2], [0.2, 0.4]], 8, { color: foil[1] }); }
  k.round(0, 4.6, 0, [[1.9, 0], [2.3, 0.7], [2.2, 2.1], [1.2, 3], [0, 3.1]], 7, (j, i) => ({ color: (i + j) % 3 ? "#e4e7f0" : "#aab0c6" }), { smooth: false }); k.box(2, 5, 0, 0.6, 1.5, 1.4, { color: "#17131f" }); for (const e of [-1, 1]) k.box(1.9, 6.4, e * 0.75, 0.6, 0.5, 0.6, { color: "#8fd8ff", glow: 1.6 }); for (const e of [-0.4, 0.4]) k.beam([3.2, 4.6, e], [4.9, 0.1, e], 0.1, grey); for (let i = 0; i < 7; i++) k.beam([3.35 + i * 0.23, 4.2 - i * 0.62, -0.4], [3.35 + i * 0.23, 4.2 - i * 0.62, 0.4], 0.08, grey);
  k.pole(-0.8, 7.5, 0.6, 0.06, 1.6, grey); k.round(-0.8, 9, 0.6, [[0, 0], [0.7, 0.25], [1.05, 0.75]], 10, { color: "#f4f6ff" }); k.round(-0.8, 9, 0.6, [[1.05, 0.75], [0.7, 0.27], [0, 0.02]], 10, { color: "#aab0c6" }); k.ball(1, 7.9, -0.6, 0.16, { color: RED, glow: 4 }, 1, 0); const [lx, ly, lz] = k.world(5, 3, 0); y.light.add(lx, ly, lz, GOLD, 1.2, 16);
  // The flag, with waves in it, and the fan that makes them.
  const fx = x + 14, fz = z + 10, fh = high(fx, fz); k.put(fx, fh, fz); k.pole(0, 0, 0, 0.13, 10.5, { color: "#f4f6ff" }, 6); k.ball(0, 10.7, 0, 0.3, { color: GOLD, glow: 1 }, 1, 0);
  const m = new Kit(y.light, true); m.put(0, 0, 0); const wave = (i: number): number => Math.sin(i * 0.95) * 0.09 * i; for (let i = 0; i < 9; i++) for (let j = 0; j < 4; j++) { const X = 0.15 + i * 0.72, h = j * 1.05, p: V3[] = [[X, h, wave(i)], [X + 0.72, h, wave(i + 1)], [X + 0.72, h + 1.05, wave(i + 1)], [X, h + 1.05, wave(i)]], q: Paint = { color: (i + j) % 2 ? "#17131f" : "#ffffff", glow: 0.15 }; m.quad(p[0], p[1], p[2], p[3], q); m.quad(p[1], p[0], p[3], p[2], q); }
  const flag = m.whole(true); flag.position.set(fx, fh + 6.1, fz); y.extra.push(flag); y.moving.push((time) => { flag.rotation.y = 0.5 + Math.sin(time * 2.6) * 0.11 + Math.sin(time * 4.3) * 0.05; flag.scale.z = 1 + Math.sin(time * 5.2) * 0.5; });
  const gx = fx - 6, gz = fz + 1.5, gh = high(gx, gz); k.put(gx, gh, gz, -0.25, 1.5); k.box(0, 0, 0, 1.3, 0.25, 1.3, { color: "#2a2e48" }); k.pole(0, 0.2, 0, 0.1, 2.3, { color: "#2a2e48" }); for (let i = 0; i < 12; i++) { const f = (n: number): V3 => [0.15, 3.4 + Math.sin((n / 12) * 6.283) * 1.25, Math.cos((n / 12) * 6.283) * 1.25]; k.beam(f(i), f(i + 1), 0.12, { color: RED }); }
  const b = new Kit(y.light, true); b.put(0, 0, 0); b.ball(0, 0, 0, 0.3, { color: "#ffffff" }, 1, 0); for (let i = 0; i < 4; i++) { const a = i * 1.5708, co = Math.cos(a), si = Math.sin(a), p: V3[] = [[0.1, si * 0.2, co * 0.2], [0.1, si * 1.6 - co * 0.5, co * 1.6 + si * 0.5], [-0.1, si * 1.6 + co * 0.5, co * 1.6 - si * 0.5]]; b.tri(p[0], p[1], p[2], { color: "#4fa8ff" }); b.tri(p[0], p[2], p[1], { color: "#4fa8ff" }); } const fan = b.whole(false); fan.rotation.order = "YXZ"; fan.position.set(gx, gh + 5.1, gz); fan.rotation.y = 0.25; y.extra.push(fan); y.moving.push((time) => { fan.rotation.x = time * 14; });
}

/** A rocket of plywood that stays where it is. */
function rocket(y: Yard, x: number, z: number, high: (x: number, z: number) => number): void {
  const { kit: k } = y, h0 = high(x, z) + 0.4, white = "#f4f6ff", n = 16, B = S(); y.taken.push({ x, z, r: 20 }); k.put(x, h0, z, 0.2); k.round(0, -3, 0, [[15, 0], [14, 4], [0, 4.1]], 12, (j, i) => ({ color: j ? "#7d8296" : i % 2 ? "#17131f" : GOLD }));
  k.round(0, 5, 0, [[3, 0], [4.6, 3], [5.6, 11], [5.6, 18], [4.9, 26], [3.4, 33], [1.5, 39], [0, 42]], n, (j, i) => ({ color: j === 0 || j > 4 ? RED : j === 2 || j === 1 ? ((i >> 1) + j) % 2 ? "#17131f" : white : white, foot: 0.9 })); k.round(0, 2.2, 0, [[3.4, 0], [2.2, 3]], 12, { color: "#4a4f6e" });
  for (let i = 0; i < 4; i++) { const a = i * 1.5708 + 0.5, co = Math.cos(a), si = Math.sin(a), p = (r: number, h: number, w: number): V3 => [co * r - si * w, h, si * r + co * w]; for (const e of [-1, 1]) { const q: V3[] = [p(4.6, 7, e * 0.35), p(10, 1.4, e * 0.35), p(10, 7, e * 0.35), p(5.4, 17, e * 0.35)]; k.quad(...((e > 0 ? [q[1], q[0], q[3], q[2]] : q) as [V3, V3, V3, V3]), { color: RED }); } k.beam(p(10, 1.2, 0), p(10, 7.2, 0), 0.7, { color: "#b81f30" }); }
  for (const e of [0, 1.57, 3.14, 4.71]) { const co = Math.cos(e), si = Math.sin(e); for (let i = 0; i < 10; i++) { const f = (m: number, r: number): V3 => { const a = (m / 10) * 6.283, u = Math.cos(a) * r, v = Math.sin(a) * r, R = 5.75; return [co * R - si * u, 27 + v, si * R + co * u]; }; k.tri(f(0, 0), f(i + 1, 1.7), f(i, 1.7), { color: "#8fd8ff", glow: 1.5 }); k.quad(f(i, 1.7), f(i + 1, 1.7), f(i + 1, 2.3), f(i, 2.3), { color: GOLD, glow: 0.5 }); } }
  // The tower next to it, with an arm for people and a board.
  const g: Paint = { color: "#e0563a" }; for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) k.beam([a * 2, 0, -13 + b * 2], [a * 2, 40, -13 + b * 2], 0.4, g); for (let h = 2; h < 38; h += 6) for (const [a, b, d, e] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { k.beam([a * 2, h, -13 + b * 2], [d * 2, h + 6, -13 + e * 2], 0.2, g); k.beam([a * 2, h, -13 + b * 2], [d * 2, h, -13 + e * 2], 0.2, g); } k.box(0, 22, -8.2, 1.8, 0.3, 6, { color: "#c9ccd6" }, { under: true }); k.ball(0, 40.6, -13, 0.5, { color: RED, glow: 4 }, 1, 0);
  const [a, b, d] = k.world(0, 47.4, 0); k.ball(0, 47.2, 0, 0.55, { color: RED, glow: 4 }, 1, 0); y.glows.push({ x: a, y: b, z: d, color: RED, size: 6, power: 0.7, floor: -400 }); k.put(x + 19, h0 - 0.6, z + 22, Math.PI * 0.5 - 0.5); for (const e of [-5, 5]) k.box(0, -2, e, 0.4, 5, 0.4, { color: "#aab0c6" }); k.box(0, 2.6, 0, 0.3, 3.6, 14, { color: "#1b2040" }); for (const e of [-1, 1]) { const X = e * 0.18, Z = 6.8 * e; k.quad([X, 2.7, Z], [X, 2.7, -Z], [X, 6.1, -Z], [X, 6.1, Z], { color: "#ffffff", cell: B.launch, glow: 0.8 }); }
}

/** The inside of the shed: walls of iron, a dark ceiling with beams, a floor, and a door to the car park that somebody left open. */
function* shed(y: Yard): Steps {
  const { kit: k } = y, { x0, x1, z0, high: H, floor } = SHED, m = new Kit(y.light, true), B = S(), PART = 7; m.put(0, 0, 0);
  // Every sheet of a wall has its own tone, and knows how much light falls on it.
  const wall = (ax: number, az: number, bx: number, bz: number, gap?: [number, number, number]) => { const n = Math.round(Math.hypot(bx - ax, bz - az) / PART), at = (i: number, h: number): V3 => [ax + ((bx - ax) * i) / n, floor + h, az + ((bz - az) * i) / n]; for (let i = 0; i < n; i++) for (const [lo, hi, j] of [[0, 3, 0], [3, 17, 1], [17, 31, 2], [31, H, 3]] as const) { if (gap && i >= gap[0] && i < gap[1] && hi <= gap[2]) continue; m.quad(at(i, lo), at(i + 1, lo), at(i + 1, hi), at(i, hi), { color: j === 0 ? "#6b4a36" : ["#4d6072", "#435465", "#48596b", "#3f5060"][(i * 3 + (j > 2 ? 1 : 0)) % 4], foot: 1 }); } };
  wall(x0, z0, x1, z0); wall(x1, z0, x1, SKY); wall(x0, SKY, x0, z0, [28, 36, 17]); yield;
  for (let x = x0; x < x1 - 1; x += 29) for (let z = z0; z < SKY - 1; z += 27.6) m.quad([x, floor + H, z], [x + 29, floor + H, z], [x + 29, floor + H, z + 27.6], [x, floor + H, z + 27.6], { color: "#2a3145" }); y.extra.push(...m.meshes(false)); yield;
  // The floor, painted where people should not stand.
  const slab = rgb("#7d7468"), worn = rgb("#94897a"), xs: number[] = [], zs: number[] = []; for (let i = 0; i <= 58; i++) xs.push(x0 + ((x1 - x0) * i) / 58); for (let i = 0; i <= 28; i++) zs.push(z0 + ((SKY - z0) * i) / 28); y.extra.push(...yield* landOf({ xs, zs, high: () => floor, color: (x, _h, z) => (Math.sin(x * 0.07) * Math.cos(z * 0.06) > 0.2 ? worn : slab), style: 0, light: y.light }));
  // Beams below the ceiling.
  for (let z = z0 + 20; z < SKY; z += 42) { yield; for (let x = x0; x < x1 - 5; x += 29) { k.put(x, floor + H - 5, z); k.beam([0, 0, 0], [29, 0, 0], 0.5, { color: "#6f7f96" }); k.beam([0, 3.6, 0], [29, 3.6, 0], 0.5, { color: "#6f7f96" }); for (let i = 0; i < 4; i++) k.beam([i * 7.25, i % 2 ? 3.6 : 0, 0], [(i + 1) * 7.25, i % 2 ? 0 : 3.6, 0], 0.3, { color: "#5c6a80" }); } }
  // Outside it is a normal evening.
  yield; { const n = (SKY - z0) / Math.round((SKY - z0) / 7), za = SKY - 28 * n, zb = SKY - 36 * n, X = x0 - 26, mid = (za + zb) / 2; k.put(x0, floor, mid); for (const [lo, hi, c] of [[0, 5, "#ffb27a"], [5, 11, "#ff8f7a"], [11, 26, "#8a6ab8"]] as const) k.quad([X - x0, lo, 60], [X - x0, lo, -60], [X - x0, hi, -60], [X - x0, hi, 60], { color: c, glow: 0.9 }); k.quad([X - x0, 0, 60], [0.2, 0, 60], [0.2, 0, -60], [X - x0, 0, -60], { color: "#4a4658" });
    for (let i = 0; i < 5; i++) { const z = (i - 2) * 10, c = ["#e8435a", "#4fa8ff", "#ffd23d", "#f4f6ff", "#6fe38c"][i]; k.box(-13, 0.7, z, 9, 1.8, 4.6, { color: c }); k.box(-13.6, 2.5, z, 5, 1.6, 4, { color: "#2a2e48" }, { tip: 0.8 }); for (const e of [-1, 1]) k.box(-8.45, 1.4, z + e * 1.5, 0.1, 0.6, 0.9, { color: "#fff0c0", glow: 2.4 }); }
    for (const e of [-1, 1]) k.box(0.4, 0, e * (za - zb) / 2, 1, 17.4, 1.4, { color: GOLD }); k.box(0.4, 17, 0, 1.2, 1.4, za - zb + 2, { color: GOLD }, { under: true }); k.quad([1.1, 19.4, 13], [1.1, 19.4, -13], [1.1, 25.6, -13], [1.1, 25.6, 13], { color: "#ffffff", cell: B.exit, glow: 1.3 }); y.light.add(x0 + 12, 8, mid, "#ff9a7a", 1.8, 46); }
}
/** Lamps above the road in the studio, and big ones on legs beside it. */
function lights(y: Yard, from: number, lip: number, glow: Glow | null): void {
  const { kit: k } = y; for (let s = from + 16, n = 0; s < lip - 26; s += 25, n++) { const q = y.at(s, 0), h = 12.5; k.put(q.x, q.y, q.z, q.turn); k.beam([0, h + 1.6, 0], [0, SHED.high - q.y - 5, 0], 0.09, { color: "#8a92a8" }); k.round(0, h, 0, [[1.9, 0], [1.5, 0.7], [0.5, 1.5], [0, 1.7]], 10, { color: n % 3 ? "#3a3f5c" : RED }); k.round(0, h + 0.05, 0, [[0, 0], [1.8, 0.02]], 10, { color: WARM, glow: 3.2 }); k.quad([-1.2, h, -1.2], [1.2, h, -1.2], [1.2, h, 1.2], [-1.2, h, 1.2], { color: WARM, glow: 3.4 }); y.lamp(q.x, q.y + h - 1, q.z, WARM, { size: 2.6, power: 2, reach: 25, bright: 0.4, floor: q.y }); glow?.beam([q.x, q.y + h - 0.1, q.z], [q.x, q.y + 0.3, q.z], 6.5, n % 3 ? WARM : "#ffb48a", 0.05, 26); }
  for (const [x, z, a, h] of [[60, -20, 0.2, 9], [172, -10, 2.4, 10], [226, -52, 2.5, 9], [236, -170, 2.7, 10], [156, -126, -0.4, 9], [40, -244, 1.2, 11], [-20, -176, 2.8, 10], [-84, -92, -1.2, 9], [-180, -92, -0.9, 10], [-262, -150, 0.3, 11], [-160, -244, 1.2, 12], [-206, -30, 3.1, 9], [-40, -40, 2, 10], [40, -110, 0.6, 9]] as const) if (y.free(x, z) > 3.5) { y.taken.push({ x, z, r: 3.5 }); flood(y, x, z, a, h); if (glow) { const to = k.world(15, 0.12, 0); glow.beam(k.world(1.3, h + 1.4, 0), to, 6.5, WARM, 0.13, 70); glow.pool(to[0], to[1], to[2], 10, "#ffc47a", 0.3); cable(y, x, z, a + 3.14); } }
}

/** Painted canvases along the walls of the shed, with a lamp above each stroke of them, and spots of light below. */
function paintings(y: Yard, glow: Glow): void {
  const { kit: k } = y, { x0, x1, z0, floor } = SHED, all = new Canvases(); let n = 0;
  const hang = (ax: number, az: number, bx: number, bz: number, inX: number, inZ: number) => {
    all.add([ax, az], [bx, bz], floor + 3.2, floor + 29, [0, 2, 1, 3][n++ % 4]);
    const wide = Math.hypot(bx - ax, bz - az), turn = Math.atan2(bz - az, bx - ax);
    for (let s = 5.75; s < wide; s += 11.5) { k.put(ax + ((bx - ax) * s) / wide + inX * 1.6, floor + 29.6, az + ((bz - az) * s) / wide + inZ * 1.6, turn); k.box(0, 0, 0, 1.5, 0.7, 1, { color: "#23263a" }, { under: true }); k.quad([-0.6, -0.04, -0.4], [0.6, -0.04, -0.4], [0.6, -0.04, 0.4], [-0.6, -0.04, 0.4], { color: WARM, glow: 3.4 }); }
    k.put(ax, floor, az, turn); k.beam([0, 29.2, 0], [wide, 29.2, 0], 0.45, { color: DARK }); k.beam([0, 3, 0], [wide, 3, 0], 0.45, { color: DARK }); for (const s of [0.6, wide - 0.6]) k.beam([s, 0, 0], [s, 29.2, 0], 0.4, { color: DARK });
    glow.pool((ax + bx) / 2 + inX * 9, floor + 0.1, (az + bz) / 2 + inZ * 9, 14, "#ffb46a", 0.2);
  };
  for (let x = x0 + 8; x + 46 < x1; x += 52) hang(x, z0 + 0.8, x + 46, z0 + 0.8, 0, 1);
  for (let z = z0 + 10; z + 46 < SKY - 12; z += 52) hang(x1 - 0.8, z, x1 - 0.8, z + 46, -1, 0);
  for (let z = -160; z + 46 < SKY - 12; z += 52) hang(x0 + 0.8, z + 46, x0 + 0.8, z, 1, 0);
  y.extra.push(all.mesh());
  // Spots from the beams of the roof: on the man in the lizard suit, and in colours over his city.
  for (const [x, z, tx, tz, color, power] of [[-118, -170, -131, -186, "#fff0c8", 0.16], [-70, -150, -96, -170, "#ff6fb4", 0.12], [-190, -200, -170, -222, "#5fd8ff", 0.12], [-150, -110, -178, -138, "#ffd23d", 0.11], [-40, -205, -62, -232, "#8dff9a", 0.1], [-205, -120, -214, -92, "#ff8a5a", 0.11]] as const) { glow.beam([x, SHED.high - 6, z], [tx, floor + 1, tz], 13, color, power, 90); k.put(x, SHED.high - 6, z, Math.atan2(tz - z, tx - x)); k.box(0, 0, 0, 2, 1.6, 1.6, { color: "#23263a" }, { under: true }); k.ball(0.6, 0.2, 0, 0.7, { color, glow: 3 }, 1, 0); }
  // The back of the stars: what the crew has painted on it in large letters, with lamps that stand on the floor.
  const B = S(), boards: [number, Cell][] = [[-196, B.stars], [-128, B.space], [-62, B.stars], [8, B.up], [178, B.stars], [232, B.space]];
  for (const [i, [x, cell]] of boards.entries()) { const z = SKY - 1.1, h = floor + 12 + (i % 2) * 6; k.put(x, h, z); k.quad([12, 0, 0], [-12, 0, 0], [-12, 6, 0], [12, 6, 0], { color: "#ffffff", cell, glow: 0.55 }); if (y.free(x, SKY - 12) > 2) { glow.beam([x, floor + 0.6, SKY - 11], [x, h + 4, z - 0.6], 11, "#ffc47a", 0.11, 30); glow.pool(x, floor + 0.12, SKY - 10, 8, "#ffc47a", 0.35); k.put(x, floor, SKY - 11); k.box(0, 0, 0, 1.4, 0.8, 1, { color: "#23263a" }); k.ball(0, 0.9, 0.3, 0.45, { color: WARM, glow: 3.4 }, 1, 0); } }
}

/** A thick cable that somebody let lie, from a lamp away over the floor, as far as there is room. */
function cable(y: Yard, x: number, z: number, way: number): void {
  const { kit: k } = y, at = dice(Math.abs(Math.round(x * 7 + z * 3))); let px = x, pz = z; k.put(x, SHED.floor + 0.08, z);
  for (let i = 0; i < 26; i++) { way += (at() - 0.5) * 0.9; const nx = px + Math.cos(way) * 1.6, nz = pz + Math.sin(way) * 1.6; if (y.free(nx, nz) < 2 || nz > SKY - 2) break; k.beam([px - x, 0, pz - z], [nx - x, 0, nz - z], 0.28, { color: i % 9 === 8 ? GOLD : "#15131c" }, 0.14); px = nx; pz = nz; }
}

/** Walls of plywood beside the road: high on the outside of a corner, and low on the inside, so that you see where it goes. */
function flats(y: Yard, from: number, to: number): void {
  const { kit: k, main } = y, B = S(), ply = software ? null : new Plywood(), step = 5.2, bendAt = (s: number) => { let b = 0; for (let d = -14; d <= 26; d += 4) { const v = main.bend[nearest(main, s + d)]; if (Math.abs(v) > Math.abs(b)) b = v; } return b; };
  for (const side of [-1, 1]) for (let s = from, n = 0; s < to; s += step, n++) {
    const lat = (at: number) => side * (y.wall(at, side) + 1.1), a = y.at(s, lat(s)), b = y.at(s + step, lat(s + step)); if (y.blocks(a.x, a.z, 0, main, 1.4) || y.blocks(b.x, b.z, 0, main, 1.4)) continue; const bend = bendAt(s), H = Math.abs(bend) > 0.012 && Math.sign(bend) === side ? 2.1 : 6 + (n * 5 % 3) * 0.7, look = Math.floor(n / 3) % 4;
    k.put(a.x, SHED.floor, a.z); const o = (h: number, end: number, up = 0): V3 => (end ? [b.x - a.x, h + up, b.z - a.z] : [0, h + up, 0]), board = (l: number, lo: number, hi: number, q: Paint) => { const c = [o(lo, l), o(lo, 1 - l), o(hi, 1 - l), o(hi, l)]; if (ply) ply.quad(c.map(([a0, b0, c0]): V3 => [a.x + a0, SHED.floor + b0, a.z + c0]), q.color, s); else k.quad(c[0], c[1], c[2], c[3], q); }, face = (lo: number, hi: number, q: Paint) => board(side > 0 ? 1 : 0, lo, hi, q), back = (lo: number, hi: number, q: Paint) => board(side > 0 ? 0 : 1, lo, hi, q);
    if (look === 1) { face(0, H * 0.34, { color: "#7a4632" }); face(H * 0.34, H, { color: n % 2 ? "#5fb8b0" : "#52a89f" }); } else if (look === 3) for (let h = 0, i = 0; h < H; h += H / 5, i++) face(h, h + H / 5, { color: (i + n) % 2 ? "#c25a44" : "#ad4a38" }); else face(0, H, { color: WOOD[n % 3], foot: 0.7 });
    back(0, H, { color: WOOD[(n + 1) % 3] }); k.beam(o(H, 0), o(H, 1), 0.22, { color: H > 3 ? DARK : GOLD, glow: H > 3 ? 0 : 0.7 }); k.box(0, 0, 0, 0.26, H, 0.26, { color: DARK });
  }
  if (ply) y.extra.push(ply.mesh());
  // Boards that hang on the plywood itself.
  for (const [s, side, cell, w] of [[from + 14, 1, B.space, 8.4], [from + 34, -1, B.up, 7], [884, 1, B.up, 7], [928, 1, B.stars, 7], [980, 1, B.space, 7.6]] as const) { const a = y.at(s, side * (y.wall(s, side) + 0.7)), b = y.at(s + w, side * (y.wall(s + w, side) + 0.7)), [l, q] = side > 0 ? [b, a] : [a, b], h = w / 4; k.put(l.x, SHED.floor, l.z); const X = q.x - l.x, Z = q.z - l.z; k.quad([0, 2.5, 0], [X, 2.5, Z], [X, 2.5 + h, Z], [0, 2.5 + h, 0], { color: "#ffffff", cell, glow: 0.7 }); k.beam([0, 2.45, 0], [X, 2.45, Z], 0.2, { color: DARK }); k.beam([0, 2.55 + h, 0], [X, 2.55 + h, Z], 0.2, { color: DARK }); }
}

/** The canteen: tables with soup, actors in half a costume, and a striped roof. */
function canteen(y: Yard, p: Path): void {
  const { kit: k, rnd } = y, B = S(), half = (s: number) => y.wall(s, 1, p);
  for (let s = 72; s < 250; s += 6.4) for (const side of [-1, 1]) { const q = y.at(s, side * (half(s) + 2.9), 0, p); if (y.free(q.x, q.z) < 1.5) continue; k.put(q.x, SHED.floor, q.z, q.turn); k.box(0, 1.05, 0, 4.6, 0.14, 1.7, { color: side > 0 ? "#f4f6ff" : "#ffe9c4" }, { under: true }); for (const a of [-1.9, 1.9]) k.box(a, 0, 0, 0.16, 1.05, 1.2, { color: "#5a6078" });
    for (const a of [-1.4, 0, 1.4]) { k.round(a, 1.19, -side * 0.25, [[0.22, 0], [0.4, 0.24]], 8, { color: "#4fa8ff" }); k.round(a, 1.4, -side * 0.25, [[0.38, 0], [0, 0.01]], 8, { color: "#ff8a3d", glow: 0.7 }); } const far = y.at(s + (rnd() - 0.5) * 2, side * (half(s) + 4.6), 0, p); if (rnd() < 0.4) astro(k, far.x, SHED.floor, far.z, far.turn - side * 1.57, 1.3, ["#e8a070", GOLD, "#5fbf4a"][Math.floor(rnd() * 3)], 0); else y.people.add(far.x, SHED.floor, far.z, 1.05); if (rnd() < 0.6) y.people.add(far.x + 1.2, SHED.floor, far.z + 0.6, 1); }
  // The roof, on poles.
  for (const [a, b] of [[84, 122], [182, 236]]) { sweep(k, p, a, b, 3, (s) => bow(half(s) + 1.6, 7.4, 6, 5.2), (i) => ({ color: i % 2 ? RED : "#fff6e8", glow: 0.12 })); sweep(k, p, a, b, 3, (s) => bow(half(s) + 1.7, 7.55, 6, 5.25), (i) => ({ color: i % 2 ? RED : "#fff6e8" }), false); for (let s = a; s <= b; s += 9) { for (const e of [-1, 1]) { const q = y.at(s, e * (half(s) + 1.6), 0, p); k.put(q.x, SHED.floor, q.z); k.pole(0, 0, 0, 0.13, 5.7, { color: "#f4f6ff" }, 6); } const q = y.at(s, 0, 5.9, p); k.put(q.x, q.y, q.z); k.ball(0, 0, 0, 0.3, { color: WARM, glow: 3.6 }, 1, 1); y.lamp(q.x, q.y, q.z, WARM, { size: 1.8, power: 1.9, reach: 14, bright: 0.5, floor: 0 }); } }
  y.arch(178, B.soup, { p, high: 5.4, tall: 1.6, wide: 8, color: "#0d8f4f", glow: 1.1 });
  // The kitchen: pans on a stove.
  for (const [s, side] of [[258, -1], [266, -1], [244, 1]] as const) { const q = y.at(s, side * (half(s) + 3), 0, p); if (y.free(q.x, q.z) < 1.5) continue; k.put(q.x, SHED.floor, q.z, q.turn); k.box(0, 0, 0, 4, 1.4, 1.8, { color: "#c9ccd6" }); for (const a of [-1.1, 1]) { k.round(a, 1.4, 0, [[0.75, 0], [0.8, 0.9]], 10, { color: "#8a92a8" }); k.round(a, 2.26, 0, [[0.76, 0], [0, 0.02]], 10, { color: "#ff8a3d", glow: 1 }); } }
}

/** Boxes, cameras, ladders, racks with costumes and people with a sandwich, wherever there is room in the shed. */
function backstage(y: Yard): void {
  const { kit: k, rnd } = y, B = S(), f = SHED.floor, room = (x: number, z: number, r: number) => x > SHED.x0 + r && x < SHED.x1 - r && z > SHED.z0 + r && z < SKY - 11 - r && y.free(x, z) > r + 2 && y.taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r);
  for (let i = 0, n = 0; i < 900 && n < 150; i++) {
    const s = 740 + rnd() * 860, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 5 + rnd() ** 1.6 * 44)), a = rnd() * 6.3, kind = n % 9, r = kind < 3 ? 2.6 : 2; if ((q.x < -56 && q.x > -222 && q.z < -138) || (q.x < -90 && q.z > -50) || !room(q.x, q.z, r)) continue; n++; y.taken.push({ x: q.x, z: q.z, r });
    if (kind < 3) { crate(k, q.x, f, q.z, a, 2.6, kind ? undefined : B.stars); if (kind !== 1) crate(k, q.x + 0.3, f + 2.1, q.z, a + 0.4, 1.9, kind ? B.up : undefined); } else if (kind === 3) filmCamera(k, q.x, f, q.z, q.turn - side * 1.57, 1.8);
    else if (kind === 4) { k.put(q.x, f, q.z, a); for (const e of [-1, 1]) { k.beam([-1.2, 0, e * 0.7], [0, 6, e * 0.45], 0.16, { color: GOLD }); k.beam([1.2, 0, e * 0.7], [0, 6, e * 0.45], 0.16, { color: GOLD }); } for (let h = 0.8; h < 6; h += 0.8) k.beam([-1.2 + h * 0.2, h, -0.65], [-1.2 + h * 0.2, h, 0.65], 0.12, { color: "#ffd76a" }); }
    else if (kind === 5) { k.put(q.x, f, q.z, a); for (const e of [-2, 2]) k.beam([e, 0, 0], [e, 3, 0], 0.12, { color: "#c9ccd6" }); k.beam([-2, 3, 0], [2, 3, 0], 0.12, { color: "#c9ccd6" }); for (let j = 0; j < 7; j++) k.box(-1.6 + j * 0.54, 0.9 + (j % 3) * 0.2, 0, 0.34, 2 - (j % 3) * 0.2, 0.9, { color: ["#f4f6ff", "#5fbf4a", RED, "#4fa8ff", "#c77dff", GOLD, "#ff7ab4"][j] }, { tip: 0.6 }); }
    else if (kind === 6) { k.put(q.x, f, q.z, a); for (const e of [-0.6, 0.6]) { k.beam([-0.6, 0, e], [0.6, 1.3, e], 0.12, { color: DARK }); k.beam([0.6, 0, e], [-0.6, 1.3, e], 0.12, { color: DARK }); } k.box(0, 1.1, 0, 1.1, 0.1, 1.3, { color: RED }, { under: true }); k.box(-0.6, 1.3, 0, 0.1, 1.2, 1.3, { color: RED }); y.people.add(q.x + 1.5, f, q.z, 1.1); }
    else if (kind === 7) { k.put(q.x, f, q.z, a); k.round(0, 0, 0, [[1.6, 0], [1.6, 1]], 14, (_, j) => ({ color: j % 2 ? "#2a2e48" : "#c9ccd6" })); k.round(0, 1, 0, [[1.6, 0], [0, 0.04]], 14, (_, j) => ({ color: j % 2 ? "#4a5070" : "#e4e7f0" })); } else for (let j = 0; j < 4; j++) y.people.add(q.x + (rnd() - 0.5) * 3, f, q.z + (rnd() - 0.5) * 3, 1 + rnd() * 0.1);
  }
  // Seats for the crew at the long street, and a camera on a long arm that looks down on it.
  y.stand(1118, 1, 36, { rows: 6, roof: RED, color: "#4a4f6e", seats: [GOLD, "#e8ebf5", "#4fa8ff"], board: B.quiet }); { const q = y.at(1178, y.wall(1178, 1) + 9), g: Paint = { color: GOLD }; k.put(q.x, f, q.z, q.turn); k.box(0, 0, 0, 4, 1.4, 3, { color: "#2a2e48" }); k.pole(0, 1.4, 0, 0.5, 4, g); if (software) { k.beam([0, 5.4, 4.5], [0, 13, -14], 0.6, g); k.beam([0, 6.6, 4.5], [0, 13, -14], 0.24, g); k.box(0, 4, 5, 2, 2.2, 1.6, { color: "#4a5070" }); const [a, h, b] = k.world(0, 10.8, -14); filmCamera(k, a, h, b, q.turn, 1.6); return; }
    // The arm swings slowly along the street, with the camera and whoever holds it.
    const m = new Kit(y.light, true); m.put(0, 0, 0); m.beam([0, 0, 4.5], [0, 7.6, -14], 0.6, g); m.beam([0, 1.2, 4.5], [0, 7.6, -14], 0.24, g); m.box(0, -1.4, 5, 2, 2.2, 1.6, { color: "#4a5070" }); filmCamera(m, 0, 5.4, -14, 0, 1.6);
    const arm = m.whole(true), at = new THREE.Group(); at.add(arm); at.position.set(q.x, f + 5.4, q.z); at.rotation.y = -q.turn; y.extra.push(at); y.moving.push((time) => { arm.rotation.y = Math.sin(time * 0.35) * 0.35; arm.rotation.x = Math.sin(time * 0.23) * 0.05; }); }
}

/** A town of cardboard that comes up to your roof. */
function* city(y: Yard): Steps {
  const { kit: k, rnd } = y, B = S(), f = SHED.floor, fronts = ["#ff8f7a", "#6fc8d8", "#ffd97a", "#9ad88a", "#d8a0e0", ...CARD], used: [number, number, number][] = [];
  const house = (x: number, z: number, turn: number, w: number, h: number, d: number) => {
    const col = fronts[Math.floor(rnd() * fronts.length)], tilt = rnd() < 0.12; k.put(x, f, z, turn); k.box(0, 0, 0, w, h, d, { color: col }, { top: { color: CARD[1] } }); if (tilt) k.box(w * 0.2, h, 0, w * 0.5, 0.6, d * 0.6, { color: CARD[0] }, { tip: 0.3 }); else for (const e of [-1, 1]) k.beam([-w / 2, h, e * d * 0.5], [-w / 2 - 0.5, h + 0.7, e * d * 0.5], 0.1, { color: CARD[2] }, 0.6);
    // Windows on the sides that people see, and somebody forgot to turn off the light.
    const cols = Math.max(1, Math.floor(w / 1.2)), rows = Math.max(1, Math.floor(h / 1.3)); for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) for (const e of [-1, 1]) { const X = (i - (cols - 1) / 2) * 1.15, Y = 0.5 + j * 1.25, s = 0.32 * e, Z = e * (d / 2 + 0.03); k.quad([X - s, Y, Z], [X + s, Y, Z], [X + s, Y + 0.7, Z], [X - s, Y + 0.7, Z], rnd() < 0.6 ? { color: "#ffe2a0", glow: 1.7 } : { color: "#3a4468" }); }
    // Where the card was folded it shows lighter.
    if (!software) for (const e of [-1, 1]) { const Z = e * (d / 2 + 0.05), X = w / 2; k.quad([-X * e, h - 0.16, Z], [X * e, h - 0.16, Z], [X * e, h, Z], [-X * e, h, Z], { color: "#f4d9a8" }); k.quad([-X * e, 0, Z], [(-X + 0.14) * e, 0, Z], [(-X + 0.14) * e, h - 0.16, Z], [-X * e, h - 0.16, Z], { color: "#f4d9a8" }); }
  };
  const fit = (x: number, z: number, r: number) => y.free(x, z) > r + 0.8 && Math.hypot(x + 131, z + 186) > 21 + r && y.taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + r) && used.every(([a, b, q]) => Math.hypot(a - x, b - z) > r + q);
  // First along the road, and then blocks behind it, higher the further they are away.
  yield; for (let s = 1206; s < 1452; s += 5.6) for (const side of [-1, 1]) { const w = 3.4 + rnd() * 1.6, d = 3 + rnd(), q = y.at(s, side * (y.wall(s, side) + 1.6 + d / 2)); if (!fit(q.x, q.z, 2.3)) continue; used.push([q.x, q.z, 2.3]); house(q.x, q.z, q.turn, w, 1.8 + rnd() * 2.4, d); }
  yield; for (let x = -214; x < -20; x += 7.4) { yield; for (let z = -252; z < -92; z += 7.6) { if ((x > -64 && z > -140) || !fit(x, z, 2.9)) continue; used.push([x, z, 2.9]); const far = Math.min(1, y.free(x, z) / 34); if (rnd() < 0.1) { for (let i = 0; i < 3; i++) k.put(x + i * 1.6 - 1.6, f, z + (i % 2) * 1.6), k.pole(0, 0, 0, 0.14, 0.9, { color: DARK }, 5), k.ball(0, 1.6, 0, 0.95, { color: i % 2 ? "#5fbf4a" : "#4aa05a" }, 1.2, 0); continue; } house(x, z, rnd() < 0.5 ? 0 : Math.PI / 2, 4 + rnd() * 1.6, 2.4 + rnd() * 2.4 + far * 7 * rnd(), 4 + rnd()); } }
  yield; y.sign(1286, -1, B.lizard, { w: 7, up: 3.6, off: 1.2, glow: 0.9, pole: DARK }); y.sign(1344, 1, B.lizard, { w: 7, up: 3.8, off: 1.2, glow: 0.9, pole: DARK });
  // A helicopter and a saucer on strings, for the attack after lunch.
  yield; for (const [x, h, z, saucer] of [[-96, 21, -160, 0], [-168, 24, -158, 1], [-78, 17, -196, 1]] as const) { k.put(x, h, z, x); k.beam([0, 1, 0], [0, SHED.high - h - 1, 0], 0.07, { color: "#c9ccd6" }); if (saucer) { k.round(0, -0.8, 0, [[0.8, 0], [3.6, 0.9], [3.6, 1.1], [1.5, 1.9]], 14, (j, i) => ({ color: j === 1 ? (i % 2 ? "#6dffb0" : GOLD) : "#aab0c6", glow: j === 1 ? 2.4 : 0 })); k.ball(0, 1.1, 0, 1.4, { color: "#8fd8ff", glow: 0.7 }, 0.9); } else { k.ball(0, 0, 0, 1.4, { color: RED }, 0.9); k.beam([-1, 0.2, 0], [-5, 0.8, 0], 0.4, { color: RED }); k.box(0.7, -0.1, 0, 1.2, 0.8, 1.6, { color: "#8fd8ff", glow: 0.6 }); for (const e of [0, 1.57]) k.beam([-Math.cos(e) * 4, 1.5, -Math.sin(e) * 4], [Math.cos(e) * 4, 1.5, Math.sin(e) * 4], 0.16, { color: "#17131f" }); } }
}

/** A man in a lizard suit as high as a house, who sits on a tower block and has a sandwich. */
function lizard(y: Yard, x: number, z: number, turn: number): void {
  const { kit: k } = y, skin: Paint = { color: "#5fbf4a", glow: 0.08 }, dark = "#3f9438", belly: Paint = { color: "#ece48f", glow: 0.08 }, SIZE = 2.35; k.put(x, SHED.floor, z, turn, SIZE);
  // The block below him has suffered.
  k.box(-0.6, 0, 0, 4.6, 2.6, 5, { color: CARD[0] }, { top: { color: CARD[1] } }); for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) k.quad([1.72, 0.4 + j * 1.1, 1.9 - i * 1.15], [1.72, 0.4 + j * 1.1, 1.3 - i * 1.15], [1.72, 1.05 + j * 1.1, 1.3 - i * 1.15], [1.72, 1.05 + j * 1.1, 1.9 - i * 1.15], { color: "#ffe2a0", glow: 1.5 });
  k.round(0, 2.4, 0, [[1.6, 0], [2.1, 0.9], [1.9, 2.2], [1.35, 3.4], [0.95, 4.2], [0, 4.4]], 14, (_, i) => (i === 0 || i === 13 || i === 1 || i === 12 ? belly : skin)); k.box(2.02, 3.1, 0, 0.16, 2.1, 0.12, { color: "#c9ccd6", glow: 0.5 }); k.box(1.9, 4.9, 0, 0.3, 0.3, 0.3, { color: GOLD, glow: 0.8 });
  // Legs that hang over the edge, arms, a cup and lunch.
  for (const e of [-1, 1]) { tube(k, [[0.6, 3, e * 1.2], [1.9, 3.2, e * 1.5], [2.6, 2.5, e * 1.6], [2.7, 1, e * 1.6]], (t) => 0.75 - t * 0.2, 8, () => skin); k.box(3.1, 0.35, e * 1.6, 1.9, 0.6, 1.3, skin); for (const i of [-0.4, 0, 0.4]) k.round(4, 0.4, e * 1.6 + i, [[0.2, 0], [0, 0.45]], 5, { color: "#fff6e8" }); }
  tube(k, [[0.4, 6, 1.3], [1.4, 5.3, 2.1], [2.6, 5.7, 1.7], [3, 6.3, 1.3]], (t) => 0.5 - t * 0.14, 7, () => skin); tube(k, [[0.4, 6, -1.3], [1.1, 4.9, -2.3], [2.5, 4.8, -2.1], [3, 5, -1.9]], (t) => 0.5 - t * 0.14, 7, () => skin);
  k.box(3.3, 6.2, 1.2, 1.1, 0.24, 1.2, { color: "#e8c48a" }, { under: true }); k.box(3.3, 6.44, 1.2, 1.2, 0.12, 1.3, { color: "#6fe38c" }, { under: true }); k.box(3.3, 6.56, 1.2, 1.1, 0.12, 1.2, { color: "#ff7a6a" }); k.box(3.3, 6.68, 1.2, 1.1, 0.24, 1.2, { color: "#e8c48a" }); k.round(3.2, 4.9, -1.9, [[0.32, 0], [0.44, 1]], 10, { color: "#ffffff" }); k.round(3.2, 5.88, -1.9, [[0.42, 0], [0, 0.02]], 10, { color: "#5a3418" });
  // The head is pushed back, and in the mouth is the man, who has been in there since six o'clock.
  k.round(-0.1, 6.5, 0, [[1, 0], [1.5, 0.7], [1.5, 1.7], [1, 2.5], [0, 2.8]], 12, skin); k.box(1.2, 8.1, 0, 2.6, 0.8, 2, skin, { tip: 0.8, under: true }); k.box(1.1, 6.35, 0, 2, 0.45, 1.8, skin); for (let i = 0; i < 6; i++) for (const e of [-1, 1]) { k.round(0.6 + i * 0.36, 8.1, e * 0.85, [[0, -0.42], [0.15, 0]], 4, { color: "#fff6e8" }); } for (const e of [-1, 1]) { k.ball(0.7, 9.1, e * 0.75, 0.55, { color: "#ffd23d", glow: 0.5 }); k.box(1.18, 8.8, e * 0.75, 0.16, 0.75, 0.16, { color: "#17131f" }); k.ball(2.4, 8.95, e * 0.35, 0.13, { color: dark }, 1, 0); }
  k.ball(1.1, 7.4, 0, 0.72, { color: "#f0b088", glow: 0.15 }); k.box(1.75, 7.1, 0, 0.12, 0.14, 0.66, { color: "#5a3418" }); k.ball(1.84, 7.32, 0, 0.14, { color: "#e08a64" }, 1, 0); for (const e of [-1, 1]) { k.ball(1.66, 7.56, e * 0.24, 0.13, { color: "#ffffff", glow: 0.5 }, 1, 0); k.ball(1.76, 7.56, e * 0.24, 0.06, { color: "#17131f" }, 1, 0); k.box(1.72, 7.74, e * 0.25, 0.08, 0.06, 0.26, { color: "#5a3418" }); }
  // Plates on his back, and a tail that has knocked over a street.
  for (let i = 0; i < 7; i++) { const h = 3.4 + i * 0.95, X = -1.9 + Math.max(0, i - 1) * 0.16; for (const e of [-1, 1]) { const p: V3[] = [[X, h - 0.5, e * 0.07], [X - 1.1, h + 0.7, 0], [X + 0.2, h + 0.7, e * 0.07]]; if (e > 0) k.tri(p[0], p[2], p[1], { color: "#ff8a3d", glow: 0.3 }); else k.tri(p[0], p[1], p[2], { color: "#ff8a3d", glow: 0.3 }); } }
  tube(k, [[-1.2, 3, 0], [-2.8, 1.6, 0.4], [-4.4, 0.7, 1.4], [-5.4, 0.6, 3.2], [-5, 0.5, 5], [-3.6, 0.45, 6.2]], (t) => 1.15 - t * 0.95, 8, (i, j) => ((i + j) % 4 ? skin : { color: dark })); for (const [a, h, b] of [[6, 4, 0], [2, 9.5, 4], [2, 8, -4]] as const) { const [X, Y, Z] = k.world(a, h, b); y.light.add(X, Y, Z, "#fff0c8", 1.4, 26); } y.taken.push({ x, z, r: 14 });
}

/** The title of the film in letters as high as the shed. The road goes up a ramp and through the last O. */
function title(y: Yard, lip: number): void {
  const { kit: k } = y, B = S(), q = y.at(lip - 5, 0), D = 2.6, face: Paint = { color: "#fff0c8", glow: 0.55, foot: 1 }, side: Paint = { color: RED, glow: 0.35, foot: 1 }; k.put(q.x, SHED.floor, q.z, q.turn);
  // x is along the road and z to the right of it, so whoever comes reads from low z to high z.
  const bulb = (h: number, z: number) => k.round(-D - 0.2, h - 0.35, z, [[0, 0], [0.42, 0.35], [0, 0.7]], 4, { color: "#ffe08a", glow: 3.6 });
  const O = (mid: number, h: number, a: number, b: number, w: number) => { const n = 28, p = (i: number, x: number, r: number): V3 => { const g = (i / n) * 6.2832; return [x, h + Math.sin(g) * (b + r), mid + Math.cos(g) * (a + r)]; }; for (let i = 0; i < n; i++) { k.quad(p(i + 1, -D, 0), p(i, -D, 0), p(i, -D, w), p(i + 1, -D, w), face); k.quad(p(i, D, 0), p(i + 1, D, 0), p(i + 1, D, w), p(i, D, w), face); k.quad(p(i, -D, w), p(i, D, w), p(i + 1, D, w), p(i + 1, -D, w), side); k.quad(p(i, D, 0), p(i, -D, 0), p(i + 1, -D, 0), p(i + 1, D, 0), side); const m = p(i, 0, w / 2); if (m[1] > 0.8) bulb(m[1], m[2]); } };
  const bar = (z0: number, h0: number, z1: number, h1: number, w: number) => { const p = (z: number, h: number, x: number): V3 => [x, h, z], a = w / 2; k.quad(p(z0 - a, h0, -D), p(z0 + a, h0, -D), p(z1 + a, h1, -D), p(z1 - a, h1, -D), face); k.quad(p(z0 + a, h0, D), p(z0 - a, h0, D), p(z1 - a, h1, D), p(z1 + a, h1, D), face); k.quad(p(z0 + a, h0, -D), p(z0 + a, h0, D), p(z1 + a, h1, D), p(z1 + a, h1, -D), side); k.quad(p(z0 - a, h0, D), p(z0 - a, h0, -D), p(z1 - a, h1, -D), p(z1 - a, h1, D), side); k.quad(p(z1 - a, h1, -D), p(z1 + a, h1, -D), p(z1 + a, h1, D), p(z1 - a, h1, D), side); const n = Math.round(Math.hypot(z1 - z0, h1 - h0) / 4.4); for (let i = 0; i <= n; i++) bulb(h0 + 1 + ((h1 - h0 - 2) * i) / n, z0 + ((z1 - z0) * i) / n); };
  O(0, 21, 18.6, 15, 6); O(-50, 21, 15, 15, 6); { const m = -96; bar(m - 16, 0, m - 16, 42, 7); bar(m + 16, 0, m + 16, 42, 7); bar(m - 15, 42, m, 16, 7); bar(m + 15, 42, m, 16, 7); } { const n = 43; bar(n - 12, 0, n - 12, 42, 7); bar(n + 12, 0, n + 12, 42, 7); bar(n + 11, 0, n - 11, 42, 7.4); }
  // What it is called this time, in the upper half of the O.
  k.box(-D - 0.6, 30.2, 0, 0.5, 5.4, 21, { color: "#17131f" }, { under: true }); k.quad([-D - 0.9, 30.5, -10.2], [-D - 0.9, 30.5, 10.2], [-D - 0.9, 35.3, 10.2], [-D - 0.9, 35.3, -10.2], { color: "#ffffff", cell: B.title, glow: 1.3 });
  for (const [h, z] of [[12, -24], [34, -24], [12, 24], [34, 24], [20, -50], [20, -96], [36, -76]] as const) { const [a, b, d] = k.world(-9, h, z); y.lamp(a, b, d, "#ffd98a", { size: 0.1, power: 1.7, reach: 26, bright: 0.01, floor: 0 }); }
}

export const moon: Site = {
  look: () => ({ mood: "space", light: { below: "none", look: LOOK }, air: 0.85, wet: 0, gate: { glow: 0.8, color: "#aab0c6", lamp: "#ffe9b0" }, fence: "#aab0c6", tyres: ["#f4f6ff", RED],
  road: { style: 1, swept: (_x, z) => z < SKY, road: "#474b60", kerb: [RED, "#f4f6ff"], line: "#ffe9b0", ground: { tarmac: "#b98048", grass: "#8d92a4", sand: "#a4a9b8", snow: "#a9aebc" }, wall: { tall: 0.95, color: "#e4e7f0", cap: GOLD, back: "#aab0c6", boards: 0.4 }, deck: { color: "#b07c48", leg: DARK, every: 14 }, sign: paper().cells.turn } }),
  plan: (t) => { const high = shapeOf(t); return { ground: (x, z) => (z < SKY ? SHED.floor : high(x, z)), build: (y) => build(y, high) }; },
};

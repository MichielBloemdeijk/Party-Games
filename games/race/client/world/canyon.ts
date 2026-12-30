import * as THREE from "three";
import { LOOKS } from "../../../../core/client/light.ts";
import { software } from "../../../../core/client/device.ts";
import { dice, water } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { clock } from "../../../../core/client/shade.ts";
import { spot, type Track } from "../../track.ts";
import { drift, floorOf, near, roadsOf, verge } from "./green.ts";
import { Kit, rgb, type RGB, type V3, type Steps } from "./kit.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { bushes, GORGE, gorge, mine as cave, trail } from "./deepcanyon.ts";
import { birds, flags, lanes, stories, tumbleweeds, wisps } from "./canyonlife.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { boulderShape, cactusShape, Rock, scatter, type Spot } from "./redrock.ts";
import { balloon, cactus, dave, mesa, stall, stone } from "./shapes.ts";

// Red rock at sundown: table mountains, a river with a waterfall, a bridge with a train, an old mine and balloons in the air.

const RIVER: [number, number][] = [[96, 60], [92, 180], [104, 250], [58, 320], [-8, 384], [-60, 450], [-90, 620], [-80, 900]], LAKE = { x: 88, z: 170, r: 46 }, LOW = -1.6;
const MINE = { from: 88, to: 194 };
const ROCKS = ["#a8482f", "#c4623a", "#b5533a", "#d47a48", "#93402f", "#d98850"];
const lineTo = (x: number, z: number, list: readonly (readonly [number, number])[]) => { let least = Infinity; for (let i = 0; i + 1 < list.length; i++) { const [ax, az] = list[i], bx = list[i + 1][0] - ax, bz = list[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))); least = Math.min(least, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return least; };
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Table mountains: middle, radius and height. None of them stands on the road. */
const MESAS: [number, number, number, number][] = [[180, 90, 34, 40], [-60, 120, 40, 34], [60, 80, 22, 26], [-160, 190, 36, 46], [-200, 60, 30, 30], [170, 320, 30, 58], [330, 270, 46, 62], [440, 60, 44, 54], [420, 210, 40, 70], [20, 470, 40, 52], [170, 480, 50, 66], [-190, 410, 46, 58], [-300, 390, 44, 72], [-420, 190, 46, 60], [-500, 60, 46, 52], [-430, -120, 44, 60], [-250, -170, 48, 48], [-90, -110, 40, 40], [80, -120, 46, 56], [240, -90, 40, 46], [360, -70, 36, 60], [-340, 330, 26, 40]];

function shapeOf(t: Track): (x: number, z: number) => number {
  // The land follows the road that is near, stays below it, and rises to all sides where there is room.
  const at: [number, number, number, number, number][] = []; t.paths.forEach((p, n) => { for (let i = 0; i < p.n; i += 2) { const s = i * p.step; if (n && s > MINE.from - 4 && s < MINE.to + 4) continue; const wide = p.half[i] + Math.max(p.left[i], p.right[i]) + (n ? 1 : 0); at.push([p.x[i], p.y[i], Math.min(p.z[i], p.z[(i + 1) % p.n], p.z[(i + p.n - 1) % p.n]) - Math.abs(p.tilt[i]) * wide, wide, n]); } });
  const cut = t.paths[1], under: [number, number, number][] = []; for (let i = 0; i < cut.n; i += 2) { const s = i * cut.step; if (s >= MINE.from - 2 && s <= MINE.to + 2) under.push([cut.x[i], cut.y[i], cut.z[i]]); }
  // In front of its doors nothing lies on top.
  const ends = [MINE.from, MINE.to].map((s) => { const w = spot(cut, s), way = s === MINE.from ? 1 : -1; return { x: w.x, z: w.y, c: Math.cos(w.a) * way, s: Math.sin(w.a) * way }; });
  const known = new Map<number, Map<number, number>>(), high = (x: number, z: number): number => {
    let sum = 0, w = 0, free = Infinity, top = Infinity, lap = Infinity;
    for (const [a, b, h, wide, n] of at) { const d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)), f = d - wide, e = d > 3 ? d : 3, k = 1 / (e * e * e); sum += h * k; w += k; if (f < free) free = f; if (!n && f < 12.8) lap = Math.min(lap, h - 0.6 + Math.max(0, f - 9) * 2); if (f < 17) top = Math.min(top, h - 0.6 + Math.max(0, f - 12.8) * 0.9); }
    const room = ease(12, 60, free); let y = sum / w - 0.8 + room * (3 + 5 * Math.sin(x * 0.021 + 1) * Math.cos(z * 0.017) + 2.5 * Math.sin(x * 0.06 + z * 0.045)) + ease(70, 220, free) * 9;
    let over = -Infinity; for (const [a, b, h] of under) { const d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)); if (d < 15) over = Math.max(over, h + 6.4 + 1.4 - Math.max(0, d - 8) * 0.35); }
    if (top < y) y = top;
    if (over > y && !ends.some((e) => { const a = (x - e.x) * e.c + (z - e.z) * e.s; return a < 0 && a > -24 && Math.abs((z - e.z) * e.c - (x - e.x) * e.s) < 24; })) y = Math.min(over, lap);
    const river = Math.min(lineTo(x, z, RIVER.slice(2)), Math.max(0, Math.hypot(x - LAKE.x, z - LAKE.z) - LAKE.r), lineTo(x, z, [[90, 200], [104, 250]])); return LOW - 2.6 + (Math.max(y, Math.min(top, LOW + 0.5)) - LOW + 2.6) * ease(6, 19, river + Math.sin(x * 0.11 + z * 0.09) * 1.8);
  };
  // Many ask for the same places, and it takes long to find out.
  return (x, z) => { let row = known.get(x); if (!row) known.set(x, (row = new Map())); let h = row.get(z); if (h === undefined) row.set(z, (h = high(x, z))); return h; };
}

/** `mesa` draws this many numbers. They are still drawn when the rock is made another way, so that all that comes after stands where it did. */
const skip = (rnd: () => number, high: number, sides = 11) => { for (let i = sides + 2 * (Math.max(3, Math.round(high / 5)) - 1); i > 0; i--) rnd(); };

function* build(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, rnd, main, t } = y, c = paper().cells, P = paper().sponsors, mine = t.paths[1]; k.thinShadow = true;
  // In front of the mine there is no land: the doors stand there.
  const door = (x: number, z: number) => { for (const s of [MINE.from, MINE.to]) { const w = y.at(s, 0, 0, mine), co = Math.cos(w.turn), si = Math.sin(w.turn), a = (x - w.x) * co + (z - w.z) * si, b = -(x - w.x) * si + (z - w.z) * co; const inside = s === MINE.from ? a : -a; if (inside > -7.5 && inside < 13 && Math.abs(b) < 8.5) return true; } return false; };
  const sand = rgb("#d8a05c"), rock = rgb("#a8422e"), pale = rgb("#eec07e"), ochre = rgb("#c87436"), rose = rgb("#c4705a"), color = (x: number, h: number, z: number, steep: number): RGB => { const a = Math.min(1, steep * 3.4), b = ease(-0.6, 0.9, Math.sin(x * 0.043 + z * 0.028 + h * 0.1) + 0.5 * Math.sin(z * 0.061 - x * 0.019)), o = ease(0.2, 1.3, Math.sin(x * 0.031 - z * 0.012 + 2 + 2 * Math.sin(z * 0.023))), r = ease(0.4, 1.3, Math.sin(z * 0.037 + x * 0.008 + 4 + 2.4 * Math.sin(x * 0.017))); return [0, 1, 2].map((i) => { let v = sand[i] + (pale[i] - sand[i]) * b * 0.8; v += (ochre[i] - v) * o * 0.75; v += (rose[i] - v) * r * 0.7; return v * (1 - a) + rock[i] * a; }) as unknown as RGB; };
  const XS = lines(-470, 460, 9, 420), ZS = lines(-160, 470, 9, 420), floor = floorOf(XS, ZS, high), red = software ? null : new Rock(), scrub: Spot[] = [];
  yield; y.extra.push(...yield* landOf({ xs: XS, zs: ZS, high, hole: door, color, style: 1, light: y.light }));

  // Rock beside the road, small near it and large further away.
  yield; for (const [n, [x, z, r, h]] of MESAS.entries()) { const room = y.free(x, z) - 5; if (room < 10) continue; const low = Math.min(high(x, z), high(x + r * 0.7, z), high(x - r * 0.7, z), high(x, z + r * 0.7), high(x, z - r * 0.7)), R = Math.min(r, room / 1.5); if (!red) { mesa(k, rnd, x, low, z, R, h, ROCKS); continue; }
    skip(rnd, h); yield; red.butte(`near${x > 0 ? 1 : 0}${z > 150 ? 1 : 0}`, 100 + n, x, low, z, R, h);
    // A broken-off tower beside some of them.
    const d = dice(400 + n), a = d() * 6.283, tx = x + Math.cos(a) * R * 1.55, tz = z + Math.sin(a) * R * 1.55, tr = R * (0.16 + d() * 0.1); if (n % 2 === 0 && y.free(tx, tz) > tr * 1.7 + 5) red.butte(`near${x > 0 ? 1 : 0}${z > 150 ? 1 : 0}`, 500 + n, tx, high(tx, tz) - 1, tz, tr, h * (0.45 + d() * 0.3), { sides: 18 }); }
  const far = new Kit(y.light, true); far.put(0, 0, 0); for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283 + rnd() * 0.12, d = 560 + rnd() * 260, x = Math.cos(a) * d * 1.05, z = 150 + Math.sin(a) * d, R = 50 + rnd() * 60, h = 70 + rnd() ** 2 * 120; if (!red) { mesa(far, rnd, x, 6, z, R, h, ROCKS, 9); continue; } skip(rnd, h, 9); yield; red.butte("far", 200 + i, x, 6, z, R, h, { sides: 28, cliffs: 3 }); } if (!red) y.extra.push(...far.meshes(false));
  // Rocks that stand on a thin neck, close enough to the road to drive past.
  if (red) for (const [n, s] of [108, 250, 395, 540, 815, 930, 1140, 1360, 1480, 1665, 1905, 2060].entries()) { const d = dice(700 + n), side = d() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 13 + d() * 14)), R = 1.6 + d() * 2.2; if (s === 1360 /* its foot would hang into the mine */ || y.free(q.x, q.z) < R * 2 + 6 || high(q.x, q.z) < LOW + 1) continue; yield; for (let i = 0; i < 2; i++) { const x = q.x + i * R * 2.1, z = q.z + i * R * 0.8, r = i ? R * 0.6 : R; if (y.free(x, z) > r * 1.7 + 5) red.butte(`near${x > 0 ? 1 : 0}${z > 150 ? 1 : 0}`, 800 + n * 2 + i, x, floor(x, z) - 0.6, z, r, r * (3 + d() * 2.5), { sides: 16, cliffs: 3, spread: 1.6, foot: 1.5 }); } }
  if (red) { yield; gorge(y, red); }
  const tall: Spot[] = [], bloom: Spot[] = [], stones: Spot[] = [];
  yield; for (let i = 0; i < 900; i++) { if (!(i & 15)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 3 + rnd() ** 2 * 46)), f = y.free(q.x, q.z), h = high(q.x, q.z); if (f < 2 || h < LOW + 1 || door(q.x, q.z)) continue; const kind = rnd();
    if (kind < 0.2) { if (f <= 2.6) continue; if (software) { cactus(k, rnd, q.x, h, q.z); continue; }
      // The same numbers as `cactus` draws.
      const size = 0.8 + rnd() * 0.7, turn = rnd() * 6.3, tone = rnd(); for (let n = 0; n < 5; n++) rnd(); const flower = rnd() < 0.5; (flower ? bloom : tall).push({ x: q.x, y: floor(q.x, q.z) - 0.2, z: q.z, s: size * (flower ? 0.85 : 1.05), turn, tint: tone < 0.5 ? "#ffffff" : "#e8f2c8" }); }
    else if (kind < 0.62) { const r = 0.4 + rnd() * Math.min(3.4, f * 0.35), color = ROCKS[Math.floor(rnd() * 6)]; if (software) { stone(k, rnd, q.x, h - 0.1, q.z, r, color); continue; } const turn = rnd() * 6.3; rnd(); rnd(); const at = { x: q.x, y: floor(q.x, q.z) - r * 0.15, z: q.z, s: r, turn, tint: color }; stones.push(at);
      // Small ones lie around it.
      const d = dice(i + 1); for (let n = 0; n < 2; n++) { const a = d() * 6.283, x = q.x + Math.cos(a) * r * 1.6, z = q.z + Math.sin(a) * r * 1.6; if (y.free(x, z) > 2) stones.push({ x, y: floor(x, z) - 0.08, z, s: 0.18 + d() * r * 0.22, turn: a, tint: ROCKS[(i + n) % 6] }); } }
    else { k.put(q.x, h, q.z, rnd() * 6); const g = ["#7f8a4a", "#9a8f4a", "#6f8250"][Math.floor(rnd() * 3)]; if (!software) { for (let n = 0; n < 9; n++) rnd(); scrub.push({ x: q.x, y: floor(q.x, q.z), z: q.z, s: 0.8 + (i % 5) * 0.12, turn: i, tint: g }); continue; } for (let n = 0; n < 3; n++) k.ball(rnd() - 0.5, 0.2, rnd() - 0.5, 0.35 + rnd() * 0.4, { color: g }, 0.8, 0, 0.5); } }

  // Lamps of a race that goes on till dark, stands and boards.
  yield; for (let s = 14, n = 0; s < main.length; s += 46, n++) { if (Math.abs(s - 915) < 30 || Math.abs(s - 1395) < 12 || (red && s > GORGE.from && s < GORGE.to)) continue; y.post(s, n % 2 ? 1 : -1, "#ffd08a", { pole: "#5a3a34", power: 1.1, reach: 18 }); }
  yield; y.stand(-45, 1, 60, { rows: 7, roof: "#e8503a", board: c.start, color: "#6a4038" }); yield; y.stand(30, 1, 48, { rows: 6, roof: "#ffd23d", color: "#6a4038" }); yield; y.stand(-120, -1, 36, { rows: 6, roof: "#3fb0a0", color: "#6a4038" }); yield; y.stand(1612, -1, 48, { rows: 7, roof: "#ffd23d", color: "#6a4038" }); yield; y.stand(985, 1, 24, { rows: 5, roof: "#e8503a", color: "#6a4038" }); yield; y.stand(372, -1, 24, { rows: 5, roof: "#3fb0a0", color: "#6a4038" });
  yield; for (const [s, side] of [[172, -1], [340, -1], [646, -1], [1272, -1], [1575, -1], [1712, -1]] as const) y.brake(s, side);
  yield; y.arch(120, c.wobble, { high: 7.2, color: "#5a3a34", glow: 0.25 }); y.arch(560, c.crumble, { high: 7.2, color: "#5a3a34", glow: 0.25 }); y.arch(1080, c.river, { high: 7.2, color: "#5a3a34", glow: 0.25 }); y.arch(1990, c.juice, { high: 7.2, color: "#5a3a34", glow: 0.25 });
  yield; for (const s of [20, 70, 230, 430, 600, 745, 1010, 1150, 1700, 1800, 2070, 2130]) { const side = rnd() < 0.5 ? -1 : 1, name = P[Math.floor(rnd() * 14)]; if (red && s > GORGE.from && s < GORGE.to) continue; y.sign(s, side, name, { w: 7, up: 1.6, off: 3, glow: 0.35, pole: "#6a4634" }); }
  // An arch of rock over the climb.
  if (red) { yield; arch(y, red, 462); }
  else for (const s of [462]) { const lean = (n: number) => 1 + 0.12 * Math.sin(n * 2.3); sweep(k, main, s - 7, s + 7, 3.5, (_, p) => bow(y.wall(s, 1) + 3.2 - Math.sin(p * 3.14) * 1.2, 13 - p * 1.4, 9, -3, 0.7), (i, j) => ({ color: ROCKS[(i + j * 2) % 6] })); sweep(k, main, s - 7, s + 7, 3.5, (_, p) => bow(y.wall(s, 1) + 9 * lean(p * 3) + 3, 21 * lean(p * 2 + 1), 9, -6, 0.8), (i, j) => ({ color: ROCKS[(i * 2 + j) % 6] }), false); for (const [at, way] of [[s - 7, 1], [s + 7, -1]] as const) { const p = way > 0 ? 0 : 1, a = bow(y.wall(s, 1) + 3.2, 13 - p * 1.4, 9, -3, 0.7), b = bow(y.wall(s, 1) + 9 * lean(p * 3) + 3, 21 * lean(p * 2 + 1), 9, -6, 0.8), q = y.at(at, 0); k.put(q.x, q.y, q.z, q.turn); for (let j = 0; j < 9; j++) { const A: V3 = [0, a[j][1], a[j][0]], B: V3 = [0, b[j][1], b[j][0]], C: V3 = [0, b[j + 1][1], b[j + 1][0]], D: V3 = [0, a[j + 1][1], a[j + 1][0]]; if (way > 0) k.quad(D, A, B, C, { color: ROCKS[j % 6] }); else k.quad(A, D, C, B, { color: ROCKS[j % 6] }); } } }

  yield; if (red) { yield* cave(y, mine, MINE.from, MINE.to, floor); y.extra.push(trail(y)); } shaft(y, red); train(y, high, red);

  // The river, and the fall that feeds the lake.
  const look = { ...LOOKS.dusk, ...LOOK }, wet = (x: number, z: number) => LOW - high(x, z);
  // How deep it is takes long to find out, so that is done in steps, and the water only has to look it up.
  const deep = new Map<string, number>(), key = (x: number, z: number) => `${Math.round(x * 4)} ${Math.round(z * 4)}`, known = (x: number, z: number) => deep.get(key(x, z)) ?? wet(x, z);
  for (const [x0, z0, x1, z1, n] of [[20, 100, 150, 320, 40], [-160, 300, 110, 700, 56]]) for (let i = 0; i <= n; i++) { if (!(i & 3)) yield; for (let j = 0; j <= n; j++) { const x = x0 + ((x1 - x0) * i) / n, z = z0 + ((z1 - z0) * j) / n; deep.set(key(x, z), wet(x, z)); } }
  yield; y.extra.push(water(20, 100, 150, 320, LOW, look, known, { shallow: "#5fc9bb", deep: "#1f6f8f", foam: "#fff0dc", depth: 2.4, waves: 0.9, parts: 40, flow: [-0.2, 0.7] }), water(-160, 300, 110, 700, LOW - 0.02, look, known, { shallow: "#5fc9bb", deep: "#1f6f8f", foam: "#fff0dc", depth: 2.4, waves: 1.1, parts: 56, flow: [-1.1, 1.4] }));
  yield; if (!red) { mesa(k, rnd, 86, 0, 104, 21, 33, ROCKS, 12); mesa(k, rnd, 122, 0, 118, 14, 25, ROCKS, 9); } else { skip(rnd, 33, 12); skip(rnd, 25, 9); red.butte("near10", 301, 86, 0, 104, 17, 33, { foot: 1.12, spread: 0.4 }); red.butte("near10", 302, 122, 0, 118, 11, 25, { foot: 1.15, spread: 0.5 }); }
  const fall = new THREE.Mesh(new THREE.PlaneGeometry(9, 32, 6, 12), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]), vertexShader: "varying vec2 q;\n#include <fog_pars_vertex>\nvoid main() { q = uv; vec3 p = position; p.z += sqrt(max(0., 1. - uv.y)) * 5.; p.x *= 1. + (1. - uv.y) * .35; vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}", fragmentShader: "varying vec2 q; uniform float time;\n#include <fog_pars_fragment>\nfloat r(float x) { return fract(sin(x * 91.7) * 4375.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(r(i.x + i.y * 57.), r(i.x + 1. + i.y * 57.), f.x), mix(r(i.x + i.y * 57. + 57.), r(i.x + i.y * 57. + 58.), f.x), f.y); } void main() { float a = n(vec2(q.x * 15., q.y * 5. + time * 2.6)), b = n(vec2(q.x * 34., q.y * 9. + time * 3.8)), k = a * .6 + b * .4, e = smoothstep(0., .16, q.x) * smoothstep(1., .84, q.x); vec3 c = mix(vec3(.3, .62, .68), vec3(1., .93, .86), smoothstep(.3, .75, k)); gl_FragColor = vec4(c, e * (.62 + .38 * k) * smoothstep(1., .97, q.y));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}" }));
  (fall.material as THREE.ShaderMaterial).uniforms.time = clock; fall.position.set(88, LOW + 16, 125.5); fall.renderOrder = 2; y.extra.push(fall);

  // A diner with charging posts beside the main straight, and windmills.
  yield; { const q = y.at(2120, -(y.wall(2120, -1) + 15)); k.put(q.x, high(q.x, q.z), q.z, q.turn); k.box(0, -1, 0, 18, 5, 8, { color: "#e9e2d4" }); k.box(0, 4, 0, 19, 0.6, 9, { color: "#e8503a" }); for (let i = 0; i < 6; i++) k.quad([-7.8 + i * 2.7, 1, 4.03], [-5.8 + i * 2.7, 1, 4.03], [-5.8 + i * 2.7, 3.1, 4.03], [-7.8 + i * 2.7, 3.1, 4.03], { color: "#ffd98a", glow: 1.6 }); k.box(0, 4.6, 3.4, 12, 3.2, 0.3, { color: "#1b2040" }); k.board(0, 4.8, 3.58, 11.2, 2.8, c.diner, 1.6); for (let i = 0; i < 4; i++) { k.box(-8 + i * 5, -1, 9.5, 0.7, 2.6, 0.5, { color: "#f4f6ff" }); k.quad([-8.25 + i * 5, 0.6, 9.77], [-7.75 + i * 5, 0.6, 9.77], [-7.75 + i * 5, 1.3, 9.77], [-8.25 + i * 5, 1.3, 9.77], { color: "#7dffb0", glow: 2.4 }); } y.light.add(q.x + 2, q.y + 5, q.z + 9, "#ffc58a", 1.6, 20); }
  const mill = new THREE.InstancedMesh(new THREE.BufferGeometry(), new THREE.MeshLambertMaterial({ color: "#fff3e4", side: THREE.DoubleSide }), 9), blade: number[] = [], mo = new THREE.Object3D(); for (let i = 0; i < 3; i++) { const a = (i / 3) * 6.283, co = Math.cos(a), si = Math.sin(a), p = (r: number, w: number) => [co * r - si * w, si * r + co * w, 0]; blade.push(...p(0, 0.5), ...p(3, 1), ...p(17, 0.1), ...p(0, 0.5), ...p(17, 0.1), ...p(1, -0.4)); } mill.geometry.setAttribute("position", new THREE.Float32BufferAttribute(blade, 3)); mill.geometry.computeVertexNormals(); mill.frustumCulled = false;
  const mills = [[-20, 100], [-70, 60], [-120, 95], [150, 150], [-90, 230], [-30, 200], [190, 60], [250, 110], [-170, 130]].map(([x, z]) => [x, high(x, z), z]); for (const [x, h, z] of mills) { k.put(x, h - 1, z); k.round(0, 0, 0, [[1.1, 0], [0.55, 33]], 8, { color: "#f4ece0", foot: 0.85 }); k.box(0, 32.6, 0.4, 1.4, 1.5, 3.4, { color: "#f4ece0" }); k.ball(0, 34.4, 0, 0.25, { color: "#ff3040", glow: 4 }, 1, 0); } y.extra.push(mill); y.moving.push((time) => { mills.forEach(([x, h, z], i) => { mo.position.set(x, h + 32.4, z + 2.3); mo.rotation.z = time * (0.55 + (i % 3) * 0.12) + i; mo.updateMatrix(); mill.setMatrixAt(i, mo.matrix); }); mill.instanceMatrix.needsUpdate = true; });
  // Dave missed his flight, and now he waits for a bus.
  yield; { const s = 300, q = y.at(s, y.wall(s, 1) + 2.6); k.put(q.x, q.y, q.z, q.turn); k.box(0, -4, 0.3, 5, 4.5, 2.6, { color: "#8a5a3c" }, { top: { color: "#e8d0a8" } }); dave(k, q.x, q.y + 0.5, q.z, q.turn - Math.PI / 2 - 0.7, "wait", 1.7); y.sign(s + 5, 1, c.bus, { w: 4.4, up: 2.4, off: 2.4, pole: "#6a4634" }); }
  // Balloons, which drift a little.
  const air: [number, number, number, number, string, string][] = [[120, 62, 240, 9, "#ff5a4a", "#ffe6b8"], [40, 80, 60, 8, "#3fb8d0", "#fff3dc"], [-110, 70, 250, 9, "#ffc53d", "#e0447c"], [300, 74, 60, 8, "#8a5ad8", "#ffd98a"], [-360, 66, 60, 9, "#ff5a4a", "#ffd23d"], [-60, 92, -160, 10, "#3fb8a0", "#fff3dc"]];
  yield; air.forEach(([x, h, z, r, a, b], i) => { const s = new Kit(y.light, true); s.put(0, 0, 0); balloon(s, r, a, b); const m = s.whole(false); y.extra.push(m); y.moving.push((time) => m.position.set(x + Math.sin(time * 0.05 + i) * 9, h + Math.sin(time * 0.21 + i * 2) * 1.6, z + Math.cos(time * 0.04 + i) * 9)); });
  yield; for (const [s, side, cell] of [[-88, -1, c.juice], [-78, -1, c.crumble], [-68, -1, c.soup]] as const) { const q = y.at(s, side * (y.wall(s, side) + 5)); stall(k, q.x, high(q.x, q.z), q.z, q.turn, "#e8503a", "#8a5a3c", cell); }
  yield; for (let i = 0; i < 60; i++) { const s = -112 + rnd() * 70, q = y.at(s, -(y.wall(s, -1) + 1.4 + rnd() * 1.6)); y.people.add(q.x, high(q.x, q.z), q.z, 1); }
  const line = skyline("mountains", look, { near: 880, far: 1150, high: 200, foot: -30, layers: software ? 2 : 3, color: "#8a4668", seed: 5 }); y.extra.push(line);
  if (software) return;
  /** Ground where something can stand or roll: no water, not before the mine, and outside every rock. */
  const open = (x: number, z: number) => high(x, z) > LOW + 0.35 && !door(x, z) && MESAS.every(([a, b, r]) => Math.hypot(x - a, z - b) > r * 1.55);
  yield; stories(y, open);
  const road = roadsOf(t, 1.2);
  yield; flags(y, open, road);
  const roll = lanes(y, open, road, 6), clear = (p: Spot) => !y.taken.some((o) => Math.hypot(o.x - p.x, o.z - p.z) < o.r + Math.min(p.s, 2)) && !roll.some((l) => l.points.some(([x, z]) => Math.hypot(x - p.x, z - p.z) < 1.6 + p.s));
  yield; tumbleweeds(y, roll, floor);
  yield; y.extra.push(near(y, scatter(y, boulderShape(), stones.filter(clear), true), 175), near(y, scatter(y, cactusShape(false), tall.filter(clear), false), 210), near(y, scatter(y, cactusShape(true), bloom.filter(clear), false), 210)); bushes(y, scrub.filter(clear));
  yield; yield* red!.bake(y);
  const bare = y.taken.slice();
  yield* verge(y, { floor, ok: (x, h, z) => h > LOW + 0.35 && !door(x, z) && bare.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > o.r * o.r), grass: 3, flowers: 0.7, size: 3.6, look: { color: "#a0803c", tip: "#f0d480" }, colors: ["#ff5f9e", "#ffd23d", "#b06ae8", "#fff2dc"] });
  yield; birds(y, [[60, 40, 130], [190, 66, 300], [-250, 62, 180], [330, 70, 120]]);
  wisps(y, open, road);
  drift(y, ["#e8a060", "#f4c890", "#c87048"], { many: 120, size: 0.05, fall: 0.1, along: 3.5 });
}
const LOOK = { hazeFrom: 130, hazeTo: 900, haze: "#e8b39a", power: 4, fill: 1.5, key: "#ffd2a0", sky: "#8fa4ff", ground: "#8a7078" };

/** A worn arch of rock over the road: an inner side you drive under, a rough outer side, and both faces. */
function arch(y: Yard, red: Rock, s: number): void {
  const N = 22, M = 11, d = dice(91), lean = (n: number) => 1 + 0.12 * Math.sin(n * 2.3);
  const skin = (outer: boolean) => Array.from({ length: M + 1 }, (_, i): V3[] => { const p = i / M, at = s - 7 + p * 14, w = spot(y.main, at), base = y.at(at, 0).y, line = outer ? bow(y.wall(s, 1) + 9 * lean(p * 3) + 3, 21 * lean(p * 2 + 1), N, -6, 0.8) : bow(y.wall(s, 1) + 3.2 - Math.sin(p * 3.14) * 1.2, 13 - p * 1.4, N, -3, 0.7);
    return line.map(([lat, up], j) => { const rough = (outer ? 1.3 * (d() - 0.5) + 0.8 * Math.sin(j * 1.7 + i * 0.9) : d() * 0.7) * (outer ? 1 : Math.min(1, j / 3, (N - j) / 3)), grow = 1 + rough / Math.max(6, Math.hypot(lat, up)), l = lat * grow; return [w.x - Math.sin(w.a) * l, base + up * grow, w.y + Math.cos(w.a) * l]; }); });
  const inner = skin(false), outer = skin(true), middle = (row: readonly V3[]): V3 => [(row[0][0] + row[N][0]) / 2, row[0][1] + 4, (row[0][2] + row[N][2]) / 2];
  // Seen from the road the inner side faces the middle of the hole, so for that one the rock lies far outside.
  const out = (i: number): V3 => { const m = middle(inner[i]); return [m[0], m[1] + 60, m[2]]; };
  red.sheet("arch", inner, inner.map((_, i) => (i === 0 || i === M ? 1.35 : 1.15)), false, out);
  red.sheet("arch", outer, outer.map(() => 1.2), false, (i) => middle(outer[i]));
  for (const i of [0, M]) { const other = middle(inner[i ? 0 : M]), half = inner[i].map((p, j): V3 => [(p[0] + outer[i][j][0]) / 2 + (p[0] - other[0]) * 0.07, (p[1] + outer[i][j][1]) / 2, (p[2] + outer[i][j][2]) / 2 + (p[2] - other[2]) * 0.07]); red.sheet("arch", [inner[i], half, outer[i]], [1.25, 1.45, 1.3], false, () => other); }
}

/** The old mine: beams, lamps, crystals that glow, and rails. */
function shaft(y: Yard, red: Rock | null): void {
  const { kit: k, rnd, t } = y, p = t.paths[1], c = paper().cells, half = (s: number) => y.wall(s, 1, p) + 1.5, wob = (n: number) => Math.sin(n * 12.9898) * 0.5;
  y.way(1, c.mine, { color: "#ffb24a", at: 50, high: 5.2, glow: 1.3 });
  if (software) sweep(k, p, MINE.from - 0.2, MINE.to + 0.2, 4, (s) => bow(half(s), 6, 8, -0.8, 0.72).map(([a, b], i) => [a * (1 + 0.07 * wob(i + Math.round(s))), b + 0.35 * wob(i * 3 + Math.round(s) * 2)]), (i, j) => ({ color: ["#7a4632", "#8f5238", "#6a3c30", "#9c5c3c"][(i * 3 + j * 5) % 4] }));
  // On Max the mine is another one, see deepcanyon.ts. The numbers are drawn all the same.
  for (let s = MINE.from + 3, i = 0; s < MINE.to; s += 8, i++) { if (red) { for (let n = 0; n < 12; n++) rnd(); continue; } const q = y.at(s, 0, 0, p), r = half(s) - 0.35; k.put(q.x, q.y, q.z, q.turn); const w = { color: "#8a5a34" }; for (const e of [-1, 1]) k.box(0, -0.5, e * r, 0.5, 5.4, 0.5, w); k.box(0, 4.75, 0, 0.55, 0.5, r * 2 + 0.6, w, { under: true }); for (const e of [-1, 1]) k.beam([0, 3.7, e * r], [0, 4.8, e * (r - 1.3)], 0.32, w); k.ball(0, 4.3, 0, 0.2, { color: "#ffd08a", glow: 4 }, 1.3, 0); y.lamp(q.x, q.y + 4.2, q.z, "#ffb45a", { size: 1.4, power: 2.1, reach: 13, bright: 0.5, floor: q.y });
    const e = i % 2 ? 1 : -1, col = i % 3 ? "#4af0ff" : "#ff6af0"; for (let n = 0; n < 4; n++) { const x = 2 + rnd() * 3, h = 0.9 + rnd() * 1.6; k.round(x, 0.5 + rnd(), e * (r + 0.1), [[0.22, 0], [0.26, h * 0.6], [0, h]], 5, { color: col, glow: 1.9 }); } y.light.add(...k.world(3.5, 1.6, e * (r - 1)), col, 1, 8); }
  for (const [s, way] of [[MINE.from, 1], [MINE.to, -1]] as const) {
    // The door: rock around it, a frame of beams, a name and lamps.
    const q = y.at(s, 0, 0, p), r = half(s); k.put(q.x, q.y, q.z, q.turn + (way > 0 ? 0 : Math.PI)); const w = { color: "#9a6438" }, rock = (a: V3, b: V3, d: V3, e: V3, n: number) => k.quad(a, b, d, e, { color: ROCKS[n % 6], foot: 0.8 });
    const inn = bow(r, 6, 8, -1, 0.72), big = bow(r + 5.5, 12.5, 8, -4, 0.6), out = big.map((v, j): [number, number] => { let f = 1; for (; f > 0; f -= 0.1) { const a = inn[j][0] + (v[0] - inn[j][0]) * f, b = inn[j][1] + (v[1] - inn[j][1]) * f; if ([-1, 5, 12].every((x) => { const [wx, wy, wz] = k.world(x, b, a); return !y.blocks(wx, wz, Math.min(wy, y.main.z[0] + 4), p, 0.6); })) return [a, b]; } return inn[j]; }); if (red) {
      // On Max the rock around it is the same as everywhere.
      const fine = (l: [number, number][]) => Array.from({ length: 25 }, (_, i): [number, number] => { const j = Math.min(7, Math.floor(i / 3)), f = i / 3 - j; return [l[j][0] + (l[j + 1][0] - l[j][0]) * f, l[j][1] + (l[j + 1][1] - l[j][1]) * f]; }), a = fine(inn), b = fine(out), d = dice(33 + way);
      const row = (f: number, x: number, rough: number) => a.map(([l, h], j): V3 => { const g = f + (d() - 0.5) * rough; return k.world(x + (d() - 0.5) * rough * 4, h + (b[j][1] - h) * g, l + (b[j][0] - l) * g); }), near_ = `near${q.x > 0 ? 1 : 0}${q.z > 150 ? 1 : 0}`, rows = [a.map(([l, h]) => k.world(0.4, h, l)), row(0.06, -0.7, 0.05), row(0.4, -0.3, 0.16), row(0.75, 0.6, 0.16), row(0.97, 2.2, 0.05), /* only where there is room beside the tunnel does it go in further */ a.map(([l, h], j) => k.world(Math.hypot(b[j][0] - l, b[j][1] - h) > 2.5 ? 12 : 0.8, h + (b[j][1] - h) * 0.98, l + (b[j][0] - l) * 0.98))];
      red.sheet(near_, rows, [1.1, 1.6, 1.4, 1.4, 1.3, 1], false, () => k.world(40, -6, 0));
    } else for (let j = 0; j < 8; j++) { const f = (v: [number, number], x: number): V3 => [x, v[1], v[0]]; rock(f(inn[j + 1], -0.6), f(inn[j], -0.6), f(out[j], 0.9 + (j % 2) * 0.8), f(out[j + 1], 0.9 + ((j + 1) % 2) * 0.8), j * 2 + 1); rock(f(out[j + 1], 0.9 + ((j + 1) % 2) * 0.8), f(out[j], 0.9 + (j % 2) * 0.8), f([out[j][0] * 0.94, out[j][1] - 0.6], 12), f([out[j + 1][0] * 0.94, out[j + 1][1] - 0.6], 12), j); }
    for (const e of [-1, 1]) k.box(-1, -0.6, e * r, 0.8, 6.6, 0.8, w); k.box(-1, 5.8, 0, 0.9, 0.9, r * 2 + 2, w, { under: true }); k.box(-1.3, 6.9, 0, 0.2, 1.7, 6.8, { color: "#4a2a16" }); k.quad([-1.42, 7, -3.2], [-1.42, 7, 3.2], [-1.42, 8.5, 3.2], [-1.42, 8.5, -3.2], { color: "#ffffff", cell: c.mine, glow: 0.9 });
    for (const e of [-1, 1]) { k.ball(-1.6, 5.2, e * (r - 0.2), 0.26, { color: "#ffd08a", glow: 4 }, 1.2, 0); const [x, h, z] = k.world(-2, 5, e * (r - 0.4)); y.lamp(x, h, z, "#ffb45a", { size: 2, power: 2, reach: 15, bright: 0.6, floor: q.y }); }
  }
}

/** A wooden bridge over the main straight, with a train that comes by. */
function train(y: Yard, high: (x: number, z: number) => number, red: Rock | null): void {
  const { kit: k } = y, s = 1846, q = y.at(s, 0), top = q.y + 11.5, w = { color: "#7a4a32" }, dark = { color: "#5a3626" }, L = 96;
  k.put(q.x, 0, q.z, q.turn + Math.PI / 2); // along the bridge is x now
  const near = [y.wall(s, 1) + 3, y.wall(s, -1) + 3];
  for (let x = -L; x < L; x += 8) { k.box(x + 4, top - 0.5, 0, 8, 0.5, 3.6, dark, { under: true }); for (const e of [-1, 1]) { k.box(x + 4, top + 0.02, e * 0.8, 8, 0.16, 0.16, { color: "#cfc6c0" }); k.beam([x, top - 0.6, e * 1.7], [x + 8, top - 2.4, e * 1.7], 0.26, w); k.beam([x, top - 2.4, e * 1.7], [x + 8, top - 0.6, e * 1.7], 0.26, w); k.beam([x, top - 2.5, e * 1.7], [x + 8, top - 2.5, e * 1.7], 0.36, w); k.box(x + 4, top, e * 1.75, 8, 0.9, 0.12, w); } for (let i = 0; i < 8; i++) k.box(x + i + 0.5, top, 0, 0.3, 0.1, 2.3, w); }
  for (const x0 of [near[0], near[0] + 14, near[0] + 28, near[0] + 42, near[0] + 56, -near[1], -near[1] - 14, -near[1] - 28, -near[1] - 42, -near[1] - 56]) { const [wx, , wz] = k.world(x0, 0, 0), low = high(wx, wz) - 1; if (low > top - 3) continue; for (const e of [-1, 1]) { k.beam([x0, low, e * 4], [x0, top - 2.4, e * 1.6], 0.6, w); k.beam([x0 + 1.6, low, e * 2], [x0, top - 2.4, e * 1], 0.4, w); } for (let h = low + 2; h < top - 5; h += 3.4) { k.box(x0, h, 0, 0.35, 0.35, 7, w); k.beam([x0, h, -3], [x0, h + 3.4, 3], 0.22, dark); } }
  const arc = { cell: paper().cells.noodles }; k.quad([-5, top - 0.2, 1.9], [5, top - 0.2, 1.9], [5, top + 2.3, 1.9], [-5, top + 2.3, 1.9], { color: "#ffffff", cell: arc.cell, glow: 0.6 }); k.quad([5, top - 0.2, -1.9], [-5, top - 0.2, -1.9], [-5, top + 2.3, -1.9], [5, top + 2.3, -1.9], { color: "#ffffff", cell: paper().cells.moo, glow: 0.6 });
  const m = new Kit(y.light, true); m.put(0, 0, 0);
  m.round(0, 0, 0, [[0, 0], [0, 0.01]], 3, dark); m.box(0, 0.5, 0, 7, 0.7, 2.2, { color: "#c4342f" }); m.box(-1.9, 1.2, 0, 2.8, 2.6, 2.3, { color: "#1f3f6a" }); m.box(-1.9, 3.8, 0, 3.3, 0.3, 2.7, { color: "#ffd23d" }); for (const e of [-1, 1]) m.quad([-2.8 * e, 2.2, 1.17 * e], [-1 * e, 2.2, 1.17 * e], [-1 * e, 3.3, 1.17 * e], [-2.8 * e, 3.3, 1.17 * e], { color: "#ffd98a", glow: 1.6 }); for (const h of [0]) for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, b = ((i + 1) / 10) * 6.283, f = (g: number, x: number): V3 => [x, 2.1 + Math.sin(g) * 0.95 + h, Math.cos(g) * 0.95]; m.quad(f(b, -0.5), f(b, 3.4), f(a, 3.4), f(a, -0.5), { color: "#1f3f6a" }); m.tri([3.4, 2.1, 0], f(b, 3.4), f(a, 3.4), { color: "#ffd23d" }); } m.pole(2.5, 3, 0, 0.3, 1.4, { color: "#20263f" }, 8, 0.5); m.ball(3.5, 2.1, 0, 0.35, { color: "#fff1c4", glow: 4 }, 1, 0);
  const cars = ["#e8a13a", "#3fb0a0", "#c4342f", "#e9e2d4", "#5f6fd0"]; for (let i = 0; i < 4; i++) { const x = -8 - i * 7.6, col = cars[i % 5]; m.box(x, 0.5, 0, 7, 0.4, 2.3, { color: "#3a2a2e" }); if (i % 3 === 2) { m.box(x, 0.9, 0, 6.4, 1.2, 2.3, { color: col }); for (let n = 0; n < 5; n++) m.ball(x - 2.4 + n * 1.2, 2.1, (n % 2) * 0.6 - 0.3, 0.75, { color: "#4a3040" }, 0.8, 0); } else { m.box(x, 0.9, 0, 6.6, 2.5, 2.4, { color: col }); m.box(x, 3.4, 0, 6.9, 0.25, 2.6, { color: "#f1e6d8" }); } }
  for (let x = -34; x < 4; x += 1.9) for (const e of [-1, 1]) m.box(x, 0.02, e * 0.8, 0.8, 0.8, 0.16, { color: "#1c1a28" });
  const mesh = m.whole(true); mesh.frustumCulled = false; y.extra.push(mesh); mesh.rotation.y = -(q.turn + Math.PI / 2); const dx = Math.cos(q.turn + Math.PI / 2), dz = Math.sin(q.turn + Math.PI / 2);
  // It goes from one rock into the other.
  for (const e of [-1, 1]) { const [x, , z] = [q.x + dx * e * (L + 16), 0, q.z + dz * e * (L + 16)]; const h = top - high(x, z) + 22; if (!red) mesa(k, y.rnd, x, high(x, z), z, 21, h, ROCKS); else { skip(y.rnd, h); red.butte(`near${x > 0 ? 1 : 0}${z > 150 ? 1 : 0}`, 310 + e, x, high(x, z), z, 19, h); } }
  y.moving.push((time) => { const at = -L - 2 + ((time * 15) % (L * 2 + 170)); mesh.visible = at < L + 38; mesh.position.set(q.x + dx * at, top + 0.1, q.z + dz * at); });
}

export const canyon: Site = {
  look: () => ({ mood: "dusk", light: { below: "none", look: LOOK }, air: 0.8, wet: 0, gate: { glow: 0.35, color: "#5a3a34", lamp: "#ffd08a" }, fence: "#6a4a44", tyres: ["#fff2dc", "#e8503a"],
  road: { style: 1, road: "#41566a", kerb: ["#e8432f", "#fff2dc"], line: "#fff0d4", ground: { tarmac: "#5a6274", grass: "#8f8a4a", sand: "#e2bd7c", snow: "#dfe8f5" }, wall: { tall: 0.95, color: "#e9d3bb", cap: "#e8503a", back: "#a06a50", boards: 0.4 }, deck: { color: "#8a5a44", leg: "#7a4a36", every: 22 }, sign: paper().cells.turn } }),
  plan: (t) => { const high = shapeOf(t); return { ground: high, build: (y) => build(y, high), sides: { skip: (path, s) => path === 1 && s > MINE.from + 1 && s < MINE.to - 1 } }; },
};

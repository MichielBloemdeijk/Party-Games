import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { clock } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { spot, type Track } from "../../track.ts";
import { Beads, JUMBO, wetFilm } from "./dawnwet.ts";
import { birds, concreteMaterial, Fleet, Glass, horizon, meadowMaterial } from "./airfield.ts";
import { floorOf, Leaves, verge } from "./green.ts";
import { Kit, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { dice } from "../../../../core/client/nature.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { dot, fill, paper, plain, poly, signs, words, type Draw } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { balloon, dave, tube } from "./shapes.ts";

// An airport at sunrise: two runways that cross, a jumbo that you drive round, gates with air bridges, a fire station, a hangar, and a terminal with a baggage belt through it.

const FLOOR = -0.3, WHITE = "#f6f4ef", STEEL = "#8d93ad", DARK = "#2c3150", ORANGE = "#ff6b35", TEAL = "#1fb5a8", YELLOW = "#ffd23d", GLASS = "#7fb9d6", RUBBER = "#23232f";
/** Slabs of concrete: x from and to, z from and to. Everywhere else is grass. */
const APRONS: [number, number, number, number][] = [[-26, 92, -160, -22], [-130, 200, -350, -160], [-214, -26, -248, -94], [-250, 74, -72, -20], [-235, 62, 20, 98], [92, 226, 30, 152], [-162, -130, -94, -72], [288, 420, -72, 62]];
const HANGAR = { x0: -128, x1: -62, z0: -199, z1: -129, wall: 15, top: 25 }, HALL = { from: 74, to: 214 }, STATION = { x: -164, z: -205 };

/** On the picture of a scanner: what is in the bag, in the colours that these machines have. */
const scan = (thing: Draw): Draw => (g) => { fill(g, "#07281f"); g.fillStyle = "#0d4a38"; g.fillRect(56, 14, 400, 104); g.fillRect(206, 4, 100, 12); thing(g); };
const two = (a: string, b: string, back: string, ink: string, sizes: [number, number]): Draw => (g) => { fill(g, back); words(g, a, ink, { y: 42, size: sizes[0] }); words(g, b, ink, { y: 98, size: sizes[1] }); };
const S = signs({
  oops: (g) => { fill(g, "#15182f"); words(g, "ARRIVALS", YELLOW, { x: 100, size: 50, wide: 172 }); words(g, "DEPARTURES", "#ffffff", { x: 292, size: 50, wide: 184 }); words(g, "OOPS", ORANGE, { x: 444, size: 50, wide: 104 }); },
  gate: plain("GATE 7\u00bd", YELLOW, "#15182f", undefined, { size: 92 }), maybe: plain("GATE 8, MAYBE", YELLOW, "#15182f"),
  liquids: two("LIQUIDS UNDER 100 ML", "(NOT YOU, JOLT JUICE)", "#1f6fb8", "#ffffff", [52, 44]), run: two("DO NOT RUN", "DRIVING IS FINE", "#e02a4a", "#ffffff", [58, 48]),
  screws: plain("FOUND: 2 SCREWS", "#15182f", "#ffffff", undefined, { size: 72 }), belt: plain("BAGGAGE BELT", "#0f3a5c", YELLOW, undefined, { edge: "#082238" }),
  brush: scan((g) => { g.fillStyle = "#ffb03d"; g.fillRect(110, 66, 290, 14); for (let i = 0; i < 7; i++) g.fillRect(320 + i * 11, 36, 7, 30); }),
  cactus: scan((g) => { g.strokeStyle = "#5dffa0"; g.lineCap = "round"; g.lineWidth = 30; g.beginPath(); g.moveTo(256, 100); g.lineTo(256, 40); g.stroke(); g.lineWidth = 18; g.beginPath(); g.moveTo(256, 80); g.lineTo(206, 80); g.lineTo(206, 52); g.moveTo(256, 70); g.lineTo(306, 70); g.lineTo(306, 40); g.stroke(); }),
  cat: scan((g) => { const c = "#ff9a4a"; dot(g, 220, 78, 34, c); dot(g, 296, 84, 30, c); g.fillRect(220, 60, 80, 54); poly(g, c, 190, 62, 194, 24, 222, 48); poly(g, c, 220, 48, 248, 24, 250, 62); for (const x of [207, 235]) { dot(g, x, 72, 9, "#fff"); dot(g, x + 3, 74, 4, "#111"); } g.strokeStyle = c; g.lineWidth = 12; g.beginPath(); g.moveTo(318, 88); g.quadraticCurveTo(372, 92, 360, 44); g.stroke(); }),
  clock: plain("06:00", "#15182f", "#ff8a3d", undefined, { size: 112 }), student: plain("STUDENT PILOT", "#ffffff", "#e02a4a"),
  low: plain("LOW FLYING CARS", YELLOW, "#15182f", (g) => { for (let i = 0; i < 12; i++) for (const y of [0, 112]) poly(g, "#15182f", i * 48 - 10, y, i * 48 + 14, y, i * 48 + 2, y + 16, i * 48 - 22, y + 16); }, { size: 66 }),
  fire: plain("FIRE STATION", "#ffffff", "#c4202f"), lost: plain("LOST LUGGAGE: ALL OF IT", "#6a4bb0", "#ffffff", undefined, { size: 62 }), air: plain("PERHAPS AIRWAYS", TEAL, "#ffffff", undefined, { lean: 0.12 }),
});

/** Flat, and lower where a banked road next to it goes down. */
function groundOf(t: Track): (x: number, z: number) => number {
  const low: [number, number, number, number][] = []; for (const p of t.paths) for (let i = 0; i < p.n; i += 2) { const wide = p.half[i] + Math.max(p.left[i], p.right[i]), down = FLOOR + 0.12 - (p.z[i] - Math.abs(p.tilt[i]) * wide); if (down > 0) low.push([p.x[i], p.y[i], wide, down]); }
  return (x, z) => { let most = 0; for (const [a, b, wide, down] of low) { const f = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)) - wide; if (f < 20) most = Math.max(most, down * Math.min(1, (20 - f) / 8)); } return FLOOR - most; };
}

/** A flat piece with some thickness: wings, fins and doors. */
function plate(k: Kit, p: readonly [V3, V3, V3, V3], thick: number, q: Paint): void {
  const [a, b, , d] = p, u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [d[0] - a[0], d[1] - a[1], d[2] - a[2]], n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = (Math.hypot(...n) || 1) * 2 / thick, off = (e: number) => p.map((w): V3 => [w[0] + (n[0] / l) * e, w[1] + (n[1] / l) * e, w[2] + (n[2] / l) * e]), f = off(1), g = off(-1);
  k.quad(f[0], f[1], f[2], f[3], q); k.quad(g[1], g[0], g[3], g[2], { ...q, foot: 0.75 }); for (let i = 0; i < 4; i++) { const j = (i + 1) % 4; k.quad(g[i], g[j], f[j], f[i], q); }
}
interface Livery { body?: string; tail: string; engines?: boolean; /** Wheels down. */ wheels?: boolean; size?: number; /** From the middle to the end of a wing. */ span?: number; /** How much longer its legs are. */ tall?: number }
/** A chubby plane of 36 m that looks along x, with its middle where `put` was called last. */
function plane(k: Kit, o: Livery): void {
  const R = 2.7, Y = 4.4 + (o.tall ?? 0), body = o.body ?? WHITE, tail: Paint = { color: o.tail }, A = o.span ?? 17, B = o.span ? 1 : 1.5, n = software ? 9 : 14, thick = (t: number) => (t < 0.16 ? R * Math.sqrt(Math.max(0.0004, 1 - (1 - t / 0.16) ** 2)) : t > 0.62 ? R * (1 - 0.86 * ((t - 0.62) / 0.38) ** 1.4) : R), at = (t: number) => (t < 0.16 ? (t / 0.16) ** 1.7 * 0.16 : t), lift = (t: number) => (t > 0.62 ? ((t - 0.62) / 0.38) ** 2 * 1.7 : 0);
  const line = Array.from({ length: n + 1 }, (_, i): V3 => { const t = at(i / n); return [18 - t * 36, Y + lift(t), 0]; });
  tube(k, line, (i) => thick(at(i)), 10, (i, j) => ({ color: i > n * 0.74 ? o.tail : j === 0 || j === 1 || j === 9 ? "#b9bdd0" : j === 3 || j === 7 ? o.tail : body }));
  // The front window, and a row of small ones.
  for (const e of [-1, 1]) { const f = (a: V3, b: V3, c: V3, d: V3, q: Paint) => (e > 0 ? k.quad(a, b, c, d, q) : k.quad(b, a, d, c, q)); f([13.9, Y + 1.3, e * 2.32], [16.1, Y + 1.15, e * 1.2], [15.4, Y + 1.95, e * 0.9], [13.7, Y + 2.15, e * 1.65], { color: "#1f2a48", glow: 0.1 }); for (let i = 0; i < 13; i++) { const x = -5.6 + i * 1.4; f([x, Y + 0.55, e * 2.66], [x + 0.7, Y + 0.55, e * 2.66], [x + 0.7, Y + 1.3, e * 2.46], [x, Y + 1.3, e * 2.46], { color: "#ffe2a0", glow: 0.9 }); } }
  k.quad([15.6, Y + 1.1, 1.3], [15.6, Y + 1.1, -1.3], [15.1, Y + 1.98, -1], [15.1, Y + 1.98, 1], { color: "#1f2a48", glow: 0.1 });
  for (const e of [-1, 1]) {
    const side = (a: V3, b: V3, c: V3, d: V3, th: number, q: Paint) => plate(k, e > 0 ? [a, b, c, d] : [d, c, b, a], th, q);
    side([-4.4, Y - 0.9, e * 2], [4.4, Y - 0.9, e * 2], [-4.2, Y + B, e * A], [-7, Y + B, e * A], 0.5, { color: "#d5d8e6" }); side([-7, Y + B - 0.1, e * A], [-4.2, Y + B - 0.1, e * A], [-6, Y + B + 2.1, e * (A + 0.6)], [-7.4, Y + B + 2.1, e * (A + 0.6)], 0.24, tail);
    side([-17.4, Y + 2, e * 0.5], [-13.8, Y + 2, e * 0.8], [-17, Y + 2.7, e * 6.4], [-18.6, Y + 2.7, e * 6.4], 0.3, tail);
    if (o.engines !== false) for (const [x, z] of (o.size ?? 1) > 2 ? [[2.4, 5.4], [-1.4, 10]] : [[1.8, 6.2]]) turbine(k, x, Y - 1.9 + z * 0.13, e * z, o.tail);
    if (o.wheels !== false) { k.beam([-2.6, Y - 2, e * 1.9], [-2.6, 1, e * 2.2], 0.36, { color: STEEL }); k.box(-2.6, 0, e * 2.2, 2.3, 1.2, 0.8, { color: RUBBER }); }
  }
  plate(k, [[-18.6, Y + 1.9, 0], [-12, Y + 2.2, 0], [-16.6, Y + 9.6, 0], [-19.6, Y + 9.6, 0]], 0.42, tail); plate(k, [[-18.3, Y + 6.4, 0], [-15.4, Y + 6.4, 0], [-16.4, Y + 8, 0], [-18.9, Y + 8, 0]], 0.5, { color: YELLOW });
  if (o.wheels !== false) { k.beam([12.4, Y - 2, 0], [12.4, 1, 0], 0.36, { color: STEEL }); k.box(12.4, 0, 0, 1.2, 1.1, 0.9, { color: RUBBER }); }
}
/** Everything round of one build: on Max all planes that stand still are one mesh, and all walls of glass another. */
const fleets = new WeakMap<Yard, { fleet: Fleet; glass: Glass; beads: Beads }>();
const own = (y: Yard) => { let v = fleets.get(y); if (!v) fleets.set(y, (v = { fleet: new Fleet(), glass: new Glass(), beads: new Beads() })); return v; };
/** A plane that stands: round and shiny on Max, and of boxes on Low. */
function park(y: Yard, x: number, h: number, z: number, turn: number, size: number, o: Livery): void {
  if (software) { y.kit.put(x, h, z, turn, size); plane(y.kit, o); return; }
  const { fleet } = own(y); fleet.put(x, h, z, turn, size); fleet.plane(o);
}
/** An engine of a plane, looking along x. */
function turbine(k: Kit, x: number, y: number, z: number, color: string): void { const r = [0.02, 0.92, 1.22, 1.16, 0.6]; tube(k, [[x + 2, y, z], [x + 2.02, y, z], [x + 2.1, y, z], [x - 0.6, y, z], [x - 2, y, z]], (t) => r[Math.round(t * 4)], 9, (i) => ({ color: i === 0 ? "#2a2f48" : i === 1 ? "#ffffff" : i === 3 ? STEEL : color })); }

/** A suitcase that stands on its side. */
const case_ = (k: Kit, x: number, y: number, z: number, size: number, color: string): void => { k.box(x, y, z, 1.1 * size, 0.8 * size, 0.42 * size, { color }); k.box(x, y + 0.8 * size, z, 0.36 * size, 0.12 * size, 0.1 * size, { color: RUBBER }); };
const CASES = ["#ff5f5f", "#4cc9f0", "#ffd166", "#6fe38c", "#c77dff", "#ff9f1c", "#8a5a3c", "#ff7ab4"];
function pile(y: Yard, x: number, z: number, many: number, wide = 2.4): void { const { kit: k, rnd } = y; k.put(x, y.ground(x, z), z, rnd() * 6); for (let i = 0; i < many; i++) { const h = Math.floor(i / 4); case_(k, (rnd() - 0.5) * wide * (1 - h * 0.2), h * 0.75, (rnd() - 0.5) * wide * (1 - h * 0.2), 0.9 + rnd() * 0.5, CASES[Math.floor(rnd() * 8)]); } }

/** What is painted on the ground. A layer of its own, that never flickers with what is below it. */
class Marks {
  private k: Kit; constructor(y: Yard) { this.k = new Kit(y.light, true); this.k.put(0, 0, 0); }
  /** A stripe from one place to another. */
  line(a: V3, b: V3, wide: number, color: string): void { const l = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, x = (-(b[2] - a[2]) / l) * wide / 2, z = ((b[0] - a[0]) / l) * wide / 2, up = 0.04; this.k.quad([a[0] + x, a[1] + up, a[2] + z], [b[0] + x, b[1] + up, b[2] + z], [b[0] - x, b[1] + up, b[2] - z], [a[0] - x, a[1] + up, a[2] - z], { color }); }
  /** A stripe on the lap: metres along it, and to the right. */
  road(y: Yard, s0: number, s1: number, l0: number, l1: number, wide: number, color: string): void { const a = y.at(s0, l0), b = y.at(s1, l1); this.line([a.x, a.y, a.z], [b.x, b.y, b.z], wide, color); }
  mesh(): THREE.Mesh { const m = this.k.whole(false); m.material = new THREE.MeshLambertMaterial({ vertexColors: true, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }); m.renderOrder = 1; return m; }
}

function* build(y: Yard, t: Track): Steps {
  const { kit: k, rnd, main, ground } = y, c = paper().cells, P = paper().sponsors, s = S(), L = main.length; k.thinShadow = true;
  const inApron = (x: number, z: number) => APRONS.some(([a, b, d, e]) => x > a && x < b && z > d && z < e), marks = new Marks(y);

  // The land: grass, and slabs of concrete where planes stand.
  const edge = (from: number, to: number, own: number[]) => { const all = lines(from, to, 11, 480).filter((v) => !own.some((w) => Math.abs(w - v) < 4)); return [...new Set([...all, ...own])].sort((a, b) => a - b); }, xs = edge(-360, 430, APRONS.flatMap((a) => [a[0], a[1]])), zs = edge(-370, 250, APRONS.flatMap((a) => [a[2], a[3]]));
  const green = rgb(software ? "#86b654" : "#6fae4a"), gold = rgb("#c9b765"), slab = rgb("#b9bccb"), pale = rgb("#cfd0da"), mix = (a: RGB, b: RGB, f: number): RGB => [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * f) as unknown as RGB, wave = (x: number, z: number) => 0.5 + 0.5 * Math.sin(x * 0.031 + Math.sin(z * 0.023) * 2) * Math.cos(z * 0.027);
  yield; const grassLand = yield* landOf({ xs, zs, high: ground, hole: inApron, color: (x, _h, z) => mix(green, gold, wave(x, z) * (software ? 0.75 : 0.45)), style: 1, light: y.light });
  yield; const slabLand = yield* landOf({ xs, zs, high: ground, hole: (x, z) => !inApron(x, z), color: (x, _h, z) => mix(slab, pale, wave(z, x)), style: 0, light: y.light });
  if (!software) { for (const m of grassLand) m.material = meadowMaterial(); for (const m of slabLand) m.material = concreteMaterial(); }
  y.extra.push(...grassLand, ...slabLand); const green2 = new Leaves();

  // The start: stands on both sides, the clock of this hour, and Dave.
  yield; y.stand(-52, 1, 60, { rows: 7, color: "#8189ab", roof: ORANGE, board: c.start }); yield; y.stand(-58, -1, 48, { rows: 6, color: "#8189ab", roof: TEAL, board: s.air }); yield; y.stand(118, -1, 48, { rows: 7, color: "#8189ab", roof: YELLOW, board: s.low });
  yield; y.stand(392, 1, 36, { rows: 6, color: "#8189ab", roof: TEAL }); yield; y.stand(905, 1, 36, { rows: 6, color: "#8189ab", roof: TEAL, board: s.low }); yield; y.stand(1500, 1, 36, { rows: 6, color: "#8189ab", roof: ORANGE }); yield; y.stand(1925, 1, 36, { rows: 6, color: "#8189ab", roof: YELLOW });
  yield; { const q = y.at(13, 0); for (const [z, cell] of [[-10.6, s.clock], [10.6, s.air]] as const) { k.put(q.x, q.y, q.z, q.turn); k.box(-0.5, 9.3, z, 0.4, 2.7, 8.4, { color: "#15182f" }, { under: true }); k.quad([-0.74, 9.5, z - 4], [-0.74, 9.5, z + 4], [-0.74, 11.8, z + 4], [-0.74, 11.8, z - 4], { color: "#ffffff", cell, glow: 1.2 }); } }
  yield; y.sign(70, 1, c.dave, { w: 9, up: 2.2, off: 3.4, glow: 0.8 }); { const d = new Kit(y.light, true); d.put(0, 0, 0); dave(d, 0, 0, 0, 0, "run", 2); const m = d.whole(false); y.extra.push(m); y.moving.push((time) => { const u = (time * 7) % 128, q = y.at(28 + u, y.wall(28 + u, 1) + 1.5); m.position.set(q.x, FLOOR + 0.35 + Math.abs(Math.sin(time * 9)) * 0.45, q.z); m.rotation.y = -q.turn; }); y.looking.push((cam) => { m.visible = cam.position.distanceTo(m.position) < 170; }); }

  // Lamps, and the lights along both runways.
  yield; for (let at = 300, n = 0; at < L - 130; at += 44, n++) { if ((at > 640 && at < 900) || (at > 1555 && at < 1650) || Math.abs(at - 1802) < 20) continue; y.post(at, n % 2 ? 1 : -1, "#ffe2b0", { pole: "#5a6080", power: 0.9, reach: 17 }); }
  if (!software) dawnLights(y);
  yield; for (let at = -210; software && at < 252; at += 22) for (const e of [-1, 1]) { const q = y.at(at, e * (y.wall(at, e) - 7.2)); k.put(q.x, q.y, q.z); k.box(0, 0, 0, 0.34, 0.2, 0.34, { color: at < -150 ? "#6dffb0" : "#fff0c8", glow: 3 }); y.glows.push({ x: q.x, y: q.y + 0.3, z: q.z, color: at < -150 ? "#6dffb0" : "#ffe2a8", size: 0.8, power: 0.5, floor: q.y }); }
  for (let at = 640; software && at < 975; at += 16) for (const e of [-1, 1]) { const q = y.at(at, e * (y.wall(at, e) + 0.17), 1.05); if (main.hole[Math.round(at / main.step)]) continue; k.put(q.x, q.y, q.z); k.box(0, 0, 0, 0.3, 0.26, 0.3, { color: "#7fd4ff", glow: 3 }); y.glows.push({ x: q.x, y: q.y + 0.2, z: q.z, color: "#7fd4ff", size: 0.9, power: 0.5, floor: q.y - 1 }); }
  // Stripes, numbers and yellow lines.
  yield; for (let i = -6; i <= 6; i++) if (i) { marks.road(y, L - 178, L - 154, i * 2 - Math.sign(i), i * 2 - Math.sign(i), 1.1, "#f4f2ea"); marks.road(y, 652, 668, i * 1.5 - Math.sign(i) * 0.7, i * 1.5 - Math.sign(i) * 0.7, 0.8, "#f4f2ea"); }
  marks.road(y, L - 146, L - 134, 0, 0, 1.3, "#f4f2ea"); marks.road(y, L - 146, L - 145, -2, 2, 1.1, "#f4f2ea"); marks.road(y, L - 134.6, L - 137, 0, -2, 0.9, "#f4f2ea"); // 1
  for (const [a, b, d, e] of [[850, 850, -2, 2], [856, 856, -2, 2], [862, 862, -2, 2], [850, 856, -2, -2], [856, 862, 2, 2]]) marks.road(y, a === b ? a - 0.01 : a, b, d, e, 1.1, "#f4f2ea"); // 2
  for (const at of [100, 116, 176, 192]) for (const e of [-1, 1]) for (const n of [6, 8.4]) marks.road(y, at, at + 11, e * n, e * n, 1.7, "#f4f2ea");
  const taxi = (...p: number[]) => { for (let i = 0; i + 3 < p.length; i += 2) { const n = Math.max(1, Math.round(Math.hypot(p[i + 2] - p[i], p[i + 3] - p[i + 1]) / 12)), f = (j: number): V3 => { const x = p[i] + ((p[i + 2] - p[i]) * j) / n, z = p[i + 1] + ((p[i + 3] - p[i + 1]) * j) / n; return [x, ground(x, z), z]; }; for (let j = 0; j < n; j++) marks.line(f(j), f(j + 1), 0.55, YELLOW); } };
  taxi(-228, 84, 56, 84); for (let i = 0; i < 6; i++) taxi(-210 + i * 48, 84, -210 + i * 48, 50); taxi(-20, -44, 84, -44); taxi(8, -44, 8, -92); taxi(52, -44, 52, -92); taxi(100, 88, 222, 88); taxi(-205, -222, -178, -222); taxi(-205, -205, -178, -205); taxi(-205, -188, -178, -188);
  yield; y.extra.push(marks.mesh());

  yield; crossing(y, s.low); yield; jumbo(y); yield; tower(y, s.clock); yield* terminal(y, s); yield* gates(y, s); yield; station(y, s.fire); yield; hangar(y, s.screws, s.run); yield; ramp(y, s.lost);

  // Planes that wait: a row of tail fins south of the start, and two in front of the terminal.
  const FINS = [ORANGE, TEAL, YELLOW, "#e0447c", "#5f6fd0", "#e8503a"];
  yield; for (let i = 0; i < 6; i++) { const x = -210 + i * 48; if (y.taken.some((q) => Math.hypot(q.x - x, q.z - 62) < q.r + 17)) continue; const z = software ? 64 : 60; park(y, x, ground(x, z), z, Math.PI / 2 + (i % 2 ? 0.05 : -0.04), software ? 0.94 : 1.28, { tail: FINS[i] }); }
  for (const [x, tail] of [[8, "#e0447c"], [52, ORANGE]] as const) { yield; park(y, x, ground(x, -72), -72, -Math.PI / 2, 0.92, { tail }); }
  // One more beside the back straight, that looks at who comes round the corner and has a wing over the road. Only on Max.
  if (!software) park(y, 158, ground(158, 126), 126, 0, 2, { tail: "#e0447c", body: "#ffe3a8" });
  // Fences with people who should be on one of them, their trolleys, and heaps of what stayed behind.
  yield; for (const [from, to, side] of [[176, 236, 1], [466, 580, 1], [985, 1040, 1], [1340, 1400, 1], [1700, 1760, -1], [1880, 1900, 1], [1990, 2060, 1]] as const) for (let at = from, n = 0; at < to; at += 1 + rnd() * 1.1, n++) { const q = y.at(at, side * (y.wall(at, side) + 1.5 + rnd() * 1.8)), h = ground(q.x, q.z); if (q.y - h > 2.4) continue; y.people.add(q.x, h, q.z, 1 + rnd() * 0.15); if (n % 7 === 3) { const w = y.at(at, side * (y.wall(at, side) + 4.6)); k.put(w.x, ground(w.x, w.z), w.z, w.turn); k.box(0, 0.35, 0, 1.7, 0.14, 1, { color: STEEL }); k.beam([-0.9, 0.4, 0], [-1.2, 1.5, 0], 0.1, { color: STEEL }); case_(k, 0, 0.5, 0.2, 1.1, CASES[n % 8]); case_(k, 0.1, 1.4, 0, 0.9, CASES[(n * 3) % 8]); } }
  yield; for (const [at, side] of [[288, -1], [352, 1], [604, -1], [960, 1], [1128, -1], [1452, -1], [1720, 1], [1780, -1], [1880, -1], [2050, -1]] as const) { const q = y.at(at, side * (y.wall(at, side) + 3)); if (y.free(q.x, q.z) > 1) pile(y, q.x, q.z, 9); }
  // Windsocks: they all say something else.
  yield; for (const [x, z, a] of [[-120, 30, 0.4], [84, 34, 2.4], [272, -34, 1.2], [-300, -110, 3.6], [180, -200, 5.2]] as const) { if (y.free(x, z) < 1.5) continue; const h = ground(x, z); k.put(x, h, z, a); k.pole(0, 0, 0, 0.16, 8, { color: WHITE }); tube(k, [[0.1, 7.7, 0], [1.4, 7.8, 0], [2.7, 7.6, 0.1], [4, 7.3, 0.2], [5.2, 6.8, 0.3]], (v) => 0.85 - v * 0.45, 8, (i) => ({ color: i % 2 ? WHITE : ORANGE, glow: 0.15 })); }
  // Boards and arches.
  yield; y.arch(356, c.volt, { high: 7.2, color: "#4a5270" }); y.arch(935, s.air, { high: 7.2, color: "#4a5270" }); y.arch(1445, c.juice, { high: 7.2, color: "#4a5270" }); y.arch(1905, c.wobble, { high: 7.2, color: "#4a5270" });
  yield; for (const [at, side, cell, w] of [[210, -1, s.run, 9], [500, -1, s.liquids, 9], [1300, 1, s.lost, 9], [1850, -1, s.lost, 9], [2085, -1, s.liquids, 9]] as const) y.sign(at, side, cell, { w, up: 1.7, off: 3, glow: 0.5 });
  yield; for (const at of [330, 440, 610, 990, 1355, 1410, 1530, 1960, 2030, 2110]) y.sign(at, rnd() < 0.5 ? -1 : 1, P[Math.floor(rnd() * 14)], { w: 7, up: 1.5, off: 2.6, glow: 0.3 });
  y.brake(1652, -1);
  // Tufts, flowers and low bushes on the grass.
  yield; for (let i = 0; i < (software ? 120 : 620); i++) { if (!(i & 15)) yield; const at = rnd() * L, side = rnd() < 0.5 ? -1 : 1, q = y.at(at, side * (y.wall(at, side) + 2.5 + rnd() ** 2 * 60)); if (inApron(q.x, q.z) || y.free(q.x, q.z) < 1.8 || y.taken.some((r) => Math.hypot(r.x - q.x, r.z - q.z) < r.r + 2)) continue; k.put(q.x, ground(q.x, q.z), q.z, rnd() * 6); const big = rnd() < 0.2, col = ["#6f9a45", "#88ad50", "#a9a94e"][i % 3]; for (let n = 0; n < (big ? 3 : 2); n++) k.ball((rnd() - 0.5) * (big ? 3 : 1.2), 0.15, (rnd() - 0.5) * (big ? 3 : 1.2), (big ? 0.9 : 0.35) + rnd() * 0.4, { color: col }, 0.8, 0, 0.5); if (!big && i % 3 === 0) for (let n = 0; n < 4; n++) k.ball((rnd() - 0.5) * 2, 0.45, (rnd() - 0.5) * 2, 0.13, { color: n % 2 ? "#fff3c4" : "#ff8ab4" }, 1, 0); }

  yield* around(y, green2); yield; crew(y); sky(y, s.student);
  y.taken.push({ x: JUMBO.x, z: -36, r: 14 });
  if (!software) { yield* roadTrees(y, green2); yield* green2.bake(y, 99, [105, 190]); }
  // Long grass and flowers beside every road, where no concrete lies.
  const bare = y.taken.slice(); yield* verge(y, { floor: floorOf(xs, zs, ground), ok: (x, _h, z) => !inApron(x, z) && !inApron(x + 1.5, z + 1.5) && !inApron(x - 1.5, z - 1.5) && bare.every((o) => (o.x - x) ** 2 + (o.z - z) ** 2 > o.r * o.r),
    look: { color: "#5f9438", tip: "#d8dc70" }, colors: ["#fff6e0", "#ffd23d", "#ff8ab4", "#b58cf0"], grass: 11, flowers: 4, size: 5, wide: 16, far: 80 });
  yield; life(y);
  if (!software) { undersides(y); const { fleet, glass, beads } = own(y); y.extra.push(wetFilm(y, { ...HANGAR, high: 18.2 }, (s_, p) => p !== main && s_ > HALL.from && s_ < HALL.to), beads.mesh(), fleet.mesh(), glass.mesh()); const flight = birds(-190, 40, -110, 80); y.extra.push(flight); y.looking.push((cam) => { flight.visible = Math.hypot(cam.position.x + 190, cam.position.z + 110) < 300; }); }
  const look = { ...LOOKS.day, ...LOOK }; yield; y.extra.push(software ? skyline("hills", look, { near: 640, far: 980, high: 95, foot: -20, layers: 3, color: "#a58fb4", seed: 11 }) : horizon());
}

/** Rows of small lamps along the whole lap, that show where it goes: green where Runway One begins, gold along it and red where it ends, and blue beside every other road. */
function dawnLights(y: Yard): void {
  const { kit: k, main } = y, { beads } = own(y), L = main.length;
  const put = (at: number, lat: number, up: number, color: string, size: number, stripe: number) => { if (main.hole[Math.round(((at + L) % L) / main.step) % main.n]) return; const q = y.at(at, lat), a = y.at(at + 1, lat), b = y.at(at, lat + 1), v = new THREE.Vector3(b.x - q.x, b.y - q.y, b.z - q.z).cross(new THREE.Vector3(a.x - q.x, a.y - q.y, a.z - q.z)).normalize(); if (v.y < 0) v.negate(); k.put(q.x, q.y + up, q.z, q.turn); k.box(0, 0, 0, 0.22, 0.22, 0.22, { color: "#8d93ad", foot: 1 }); beads.add(q.x, q.y + up + 0.3, q.z, q.y, color, size, stripe, [v.x, v.y, v.z]); };
  for (let at = -210; at < 262; at += 11) for (const e of [-1, 1]) put(at, e * (y.wall(at, e) - 7.2 + (at < -140 || at > 246 ? 1.6 : 0)), 0, at < -176 ? "#4dff8a" : at > 205 ? "#ff4a30" : "#ffb84a", 0.52, 1);
  for (let at = 640; at < 975; at += 12) for (const e of [-1, 1]) put(at, e * (y.wall(at, e) + 0.17), 1.05, "#4aa0ff", 0.5, 0);
  for (let at = 276; at < L - 216; at += 12) if (at < 640 || at > 975) for (const e of [-1, 1]) put(at, e * (y.wall(at, e) - 0.55), 0, "#3f8cff", 0.5, 1);
}

/** What hangs over your head: the two ends of Runway Two, and the air bridges at the gates. */
function undersides(y: Yard): void {
  const { fleet } = own(y), { main } = y; let a = 0; while (!main.hole[Math.round(a / main.step)]) a += main.step; let b = a; while (main.hole[Math.round(b / main.step)]) b += main.step;
  for (const [from, to] of [[a - 34, a - 1], [b, b + 34]]) for (let s = from; s < to - 1; s += 3) { const n = Math.min(to, s + 3), f = (at: number, e: number): V3 => { const q = y.at(at, e * (y.wall(at, e) + 0.3)); return [q.x, q.y - 1.24, q.z]; }; const A = f(s, -1), B = f(n, -1), C = f(n, 1), D = f(s, 1); fleet.under(A, B, C, D, n - s, 26.8, s); }
  for (const at of [1062, 1116, 1168, 1218]) { const w = y.wall(at, 1) + 5, f = (d: number, e: number): V3 => { const q = y.at(at, 0); return [q.x + Math.cos(q.turn) * d - Math.sin(q.turn) * e, 6.86, q.z + Math.sin(q.turn) * d + Math.cos(q.turn) * e]; }; fleet.under(f(-2.2, -w), f(2.2, -w), f(2.2, w), f(-2.2, w)); }
}

/** A few trees close enough to see them rush past, on the grass outside the corners. Only on Max. */
function* roadTrees(y: Yard, green: Leaves): Steps {
  const { kit: k, main, ground } = y, rnd = dice(41), L = main.length;
  for (let i = 0; i < 700; i++) {
    if (!(i & 31)) yield; const at = rnd() * L, side = rnd() < 0.5 ? -1 : 1, q = y.at(at, side * (y.wall(at, side) + 8 + rnd() * 16));
    if (APRONS.some(([a, b, c, d]) => q.x > a - 5 && q.x < b + 5 && q.z > c - 5 && q.z < d + 5) || y.free(q.x, q.z) < 7 || y.taken.some((r) => Math.hypot(r.x - q.x, r.z - q.z) < r.r + 6)) continue;
    const size = 0.8 + rnd() * 0.7, blossom = rnd() < 0.14, leaf: Paint = blossom ? { color: "#c4608a", sun: "#ffc0cc" } : [{ color: "#3f7a3e", sun: "#a8cc4c" }, { color: "#53883a", sun: "#d0c84a" }, { color: "#35704c", sun: "#86c060" }][i % 3];
    k.put(q.x, ground(q.x, q.z) - 0.2, q.z, rnd() * 6, size); k.pole(0, 0, 0, 0.32, 2.6, { color: "#7a5340" }, 6, 0.2);
    green.ball(k, 0, 3.8, 0, 1.9, leaf, 1, 1, 0.5); green.ball(k, 1.1, 3.2, 0.5, 1.2, leaf, 0.9, 1, 0.55); green.ball(k, -0.5, 5.2, -0.3, 1.3, leaf, 1, 1, 0.6); y.taken.push({ x: q.x, z: q.z, r: 2.5 * size });
  }
}

/** What moves far off and close by: a plane that leaves, and a tractor with carts in front of the terminal. Only on Max. */
function life(y: Yard): void {
  if (software) return;
  // Somebody does get away: along a runway in the north, up and gone.
  const jet = new Fleet(); jet.put(0, -4.4, 0); jet.plane({ tail: "#5f6fd0", wheels: false }); const j = jet.mesh(false); j.matrixAutoUpdate = true; j.rotation.order = "YZX"; y.extra.push(j);
  y.moving.push((time) => { const u = ((time + 6) % 26) / 26, x = -520 + u * u * 700 + u * 420, up = Math.max(0, x + 120); j.position.set(x, 4 + up * up / (up + 260) * 0.45, -415); j.rotation.z = Math.min(0.26, up / 500); });
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.soft = 0.2; m.box(3.6, 0.45, 0, 3, 0.9, 1.9, { color: YELLOW }); m.box(2.9, 1.35, 0, 1.3, 1, 1.7, { color: ORANGE }); m.soft = 0; m.ball(2.9, 2.75, 0, 0.42, { color: "#ffd9b8" }); m.ball(2.9, 2.95, 0, 0.45, { color: ORANGE }, 0.7); m.ball(3.6, 2, 0, 0.16, { color: "#ffb03d", glow: 4 }, 1, 0);
  for (let i = 0; i < 3; i++) { const x = -0.4 - i * 3.6; m.box(x, 0.5, 0, 3, 0.25, 2, { color: "#4a5270" }); m.box(x + 1.7, 0.6, 0, 0.7, 0.12, 0.2, { color: DARK }); for (let n = 0; n < 5; n++) case_(m, x - 0.9 + (n % 3) * 0.95, 0.75 + Math.floor(n / 3) * 0.9, n % 2 ? 0.42 : -0.42, 1, CASES[(n * 5 + i) % 8]); }
  for (let i = 0; i < 4; i++) for (const e of [-0.95, 0.95]) for (const a of [0.9, -0.9]) if (i || a) m.round(3.6 - i * 3.6 + a, 0, e, [[0.3, 0], [0.45, 0.45], [0.3, 0.9]], 7, { color: RUBBER });
  const cart = m.whole(false); cart.matrixAutoUpdate = true; y.extra.push(cart);
  // To and fro on the taxi line before the gates of the terminal, far from the road.
  y.moving.push((time) => { const u = (time * 7) % 180, back = u > 90; cart.position.set(back ? 80 - (u - 90) : -10 + u, FLOOR, back ? -47 : -41); cart.rotation.y = back ? Math.PI : 0; });
  // From further away it is a dot, so it is not drawn.
  y.looking.push((cam) => { cart.visible = cam.position.distanceTo(cart.position) < 170; });
}

/** Runway Two, high over Runway One: pillars, stripes on its edges, and a warning for whoever drives below. */
function crossing(y: Yard, low: readonly [number, number, number, number]): void {
  const { kit: k, main } = y; let a = 0; for (let i = 0; i < main.n; i++) if (main.hole[i]) { a = i * main.step; break; } let b = a; while (main.hole[Math.round(b / main.step)]) b += main.step;
  for (const at of [a - 19, b + 22]) { const w = y.wall(at, 1); for (const e of [-1, 1]) { const q = y.at(at, e * (w - 1.6)); if (Math.abs(q.z) < 23) continue; k.put(q.x, FLOOR, q.z, q.turn); k.box(0, 0, 0, 3, q.y - 1.6, 3, { color: "#a5a9bd" }); for (let n = 0; n < 4; n++) k.box(0, 0.2 + n * 0.9, 0, 3.1, 0.45, 3.1, { color: n % 2 ? "#15182f" : YELLOW, foot: 1 }); } const q = y.at(at, 0); k.put(q.x, q.y - 2.5, q.z, q.turn); k.box(0, 0, 0, 3.4, 1.5, w * 2, { color: "#8d93ad" }, { under: true }); }
  // Two boards on the side of the bridge that you see from the start, and lamps at the end of the road.
  for (const at of [a - 8, b + 7]) { const q = y.at(at, -y.wall(at, -1) - 0.42); k.put(q.x, q.y - 1.15, q.z, q.turn + Math.PI); k.box(0, 0, 0, 11.4, 2.9, 0.16, { color: "#15182f" }, { under: true }); k.board(0, 0.1, 0.12, 11, 2.7, low, 0.3); }
  for (const at of [a - 1, b + 1]) for (const e of [-1, 1]) { const q = y.at(at, e * (y.wall(at, e) + 0.2)); k.put(q.x, q.y, q.z, q.turn); k.box(0, 0, 0, 0.6, 4, 0.6, { color: WHITE }); for (let i = 0; i < 4; i++) k.box(0, 0.4 + i * 0.95, 0, 0.66, 0.48, 0.66, { color: ORANGE, glow: 1.4, foot: 1 }); y.lamp(q.x, q.y + 4.1, q.z, "#ff7a3d", { size: 1.8, power: 1.2, reach: 14, bright: 0.6, floor: q.y }); }
}

/** As long as a street, and parked across Runway One: you drive below its belly, between its wheels, and one of its wings hangs over Runway Two as well. */
function jumbo(y: Yard): void {
  const { kit: k } = y, { x, turn, size, tall, span } = JUMBO, h = y.ground(x, JUMBO.z), z = 88; park(y, x, h, JUMBO.z, turn, size, { tail: TEAL, size: 3, span, tall }); k.put(x, h, JUMBO.z, turn, size);
  for (const e of [-1, 1]) { const w: V3 = [-5.6, 5.1 + tall, e * 24.8]; k.ball(...w, 0.16, { color: e > 0 ? "#6dff9a" : "#ff4a5a", glow: 4 }, 1, 0); const [a, b, c] = k.world(...w); y.glows.push({ x: a, y: b, z: c, color: e > 0 ? "#6dff9a" : "#ff4a5a", size: 3, power: 0.8, floor: 0 }); }
  // Steps to its back door, a tanker, and carts that were forgotten.
  k.put(142, FLOOR, 60, Math.PI / 2, 1.2); for (let i = 0; i < 9; i++) k.box(0, 0, 6 - i * 1.3, 4, 1.3 + i * 1.5, 1.35, { color: i % 2 ? WHITE : "#d9dbe6" }); for (const e of [-1, 1]) k.beam([e * 2, 2.6, 6.4], [e * 2, 14.6, -4.4], 0.22, { color: ORANGE });
  k.put(x - 32, FLOOR, z - 6, 0.3); k.box(0, 1, 0, 9, 0.5, 3, { color: DARK }); tube(k, [[-4.4, 2.9, 0], [-4.2, 2.9, 0], [2, 2.9, 0], [2.2, 2.9, 0]], (t) => (t < 0.1 || t > 0.9 ? 0.1 : 1.5), 9, () => ({ color: YELLOW })); k.box(3.7, 1.4, 0, 2, 2.6, 2.8, { color: ORANGE }); for (const a of [-3, -1, 3.4]) k.box(a, 0, 0, 1.4, 1.2, 3.2, { color: RUBBER }); for (let i = 0; i < 5; i++) pile(y, x - 30 + i * 19, z + (i % 2 ? 30 : -30), 7);
}

/** It stands where the sun comes up, at the end of the first straight. */
function tower(y: Yard, time: readonly [number, number, number, number]): void {
  const { kit: k } = y, x = 322, z = -30, h = y.ground(x, z); k.put(x, h, z);
  k.box(0, 0, 0, 34, 8, 26, { color: "#d9d3d0" }, { top: { color: "#a9abbd" } }); if (!software) own(y).glass.quad([x - 17.1, h + 1.2, z - 11.5], [x - 17.1, h + 1.2, z + 11.5], [x - 17.1, h + 6.6, z + 11.5], [x - 17.1, h + 6.6, z - 11.5]); else for (let i = 0; i < 6; i++) k.quad([-17.05, 2.4, -10.6 + i * 3.7], [-17.05, 2.4, -7.8 + i * 3.7], [-17.05, 5.6, -7.8 + i * 3.7], [-17.05, 5.6, -10.6 + i * 3.7], { color: "#ffe2a0", glow: 1 });
  k.round(0, 7, 0, [[6, 0], [4.6, 14], [4.2, 36], [8.6, 44]], 12, (i, j) => ({ color: i === 2 ? "#c9ccda" : j % 3 ? WHITE : "#e4dfe0" })); k.round(0, 51, 0, [[8.6, 0], [9, 0.8], [10.6, 6]], 12, (i, j) => (i ? { color: j % 2 ? "#ffd9a0" : "#8fd0e8", glow: 0.9 } : { color: ORANGE })); k.round(0, 57, 0, [[11.4, 0], [11.4, 1], [5, 3], [0, 3.2]], 12, (i) => ({ color: i ? "#e4e6f0" : ORANGE }));
  k.put(x, h, z, Math.PI / 2); k.box(0, 24, 5, 15, 4.6, 0.8, { color: "#15182f" }); k.board(0, 24.4, 5.45, 14, 3.8, time, 1.5);
  k.put(x, h, z); k.pole(-4, 60, 3, 0.2, 10, { color: "#e8503a" }, 5, 0.08); k.ball(-4, 70, 3, 0.5, { color: "#ff3040", glow: 4 }, 1, 0); y.glows.push({ x: x - 4, y: h + 70, z: z + 3, color: "#ff4050", size: 6, power: 0.8, floor: -400 });
  // The radar goes round and has never seen anything.
  const r = new Kit(y.light, true); r.put(0, 0, 0); r.pole(0, 0, 0, 0.5, 3, { color: STEEL }); r.round(0, 2.6, 0, [[4.4, 0], [4.6, 0.1], [4.6, 2.6], [4.4, 2.7]], 8, { color: WHITE }, { sweep: 1.5, from: -0.75 }); r.round(0, 2.6, 0, [[4.2, 2.6], [4.2, 0]], 8, { color: ORANGE }, { sweep: 1.5, from: -0.75 }); r.beam([0, 3, 0], [4.4, 3.9, 0], 0.3, { color: STEEL }); const m = r.whole(false); m.position.set(x, h + 60, z); y.extra.push(m); y.moving.push((v) => { m.rotation.y = v * 0.9; }); y.looking.push((cam) => { m.visible = cam.position.distanceTo(m.position) < 430; });
}

type Own = ReturnType<typeof S>;
/** The hall with the baggage belt that the shortcut goes through, and the big building behind it. */
function* terminal(y: Yard, s: Own): Steps {
  const { kit: k, t } = y, p = t.paths[1], half = 8.2, high = 7, { from, to } = HALL; y.way(1, s.belt, { color: "#ffc93d", at: 46, high: 5.4, glow: 1.3 });
  // Inside: white walls with a strip of light, and a ceiling with lamps.
  sweep(k, p, from, to, 5, () => [[half, -0.7], [half, 1.2], [half, 4.6], [half, 5], [half - 1, high], [2, high], [-2, high], [1 - half, high], [-half, 5], [-half, 4.6], [-half, 1.2], [-half, -0.7]], (i, j) => (j === 5 ? { color: "#fff2d8", glow: i % 2 ? 1.7 : 0.7 } : j === 2 || j === 8 ? { color: "#59d6ff", glow: 1.8 } : j === 0 || j === 10 ? { color: "#5b6488" } : !software && (j === 1 || j === 9) ? { color: i % 2 ? "#2f6f96" : "#38809f" } : !software && (j === 3 || j === 7) ? { color: ORANGE } : !software && (j === 4 || j === 6) ? { color: i % 2 ? "#b8a3bd" : "#c7b2c6" } : { color: i % 2 ? "#eceef6" : "#dfe2ee" }));
  if (!software) for (let at = from + 7, n = 0; at < to - 6; at += 7, n++) for (const e of [-1, 1]) { if ([22, 36, 50].some((w) => Math.abs(at - from - w) < 8) || Math.abs(at - (from + to) / 2 - 6) < 8) continue; const q = y.at(at, e * (half - 0.45), 2, p); k.put(q.x, q.y, q.z, q.turn); k.box(0, 0, 0, 5.6, 0.16, 0.8, { color: "#2c3150" }, { under: true }); for (let i = 0; i < 4; i++) case_(k, -2 + i * 1.35, 0.16, 0, 0.9 + ((n + i) % 3) * 0.22, CASES[(n * 5 + i * 3 + (e > 0 ? 1 : 0)) % 8]); }
  yield; sweep(k, p, from, to, 5, () => [[half + 2.4, -1], [half + 2.4, 6.2], [half + 2.4, 9.4], [0, 11.6], [-half - 2.4, 9.4], [-half - 2.4, 6.2], [-half - 2.4, -1]], (i, j) => (j === 1 || j === 4 ? { color: i % 2 ? "#ffd9a0" : GLASS, glow: i % 2 ? 0.7 : 0.25 } : j === 2 || j === 3 ? { color: i % 2 ? "#e9ebf4" : "#d8dbe8" } : { color: "#c3c6d6" }), false);
  if (!software) { const g = own(y).glass, n = Math.round((to - from) / 5), out = half + 2.46; for (let i = 0; i < n; i++) for (const e of [-1, 1]) for (const [h0, h1] of [[1.2, 5.4], [6.3, 9.3]]) { const a = y.at(from + ((to - from) * (e > 0 ? i : i + 1)) / n, e * out, h0, p), b = y.at(from + ((to - from) * (e > 0 ? i + 1 : i)) / n, e * out, h0, p); g.quad([a.x, a.y, a.z], [b.x, b.y, b.z], [b.x, b.y + h1 - h0, b.z], [a.x, a.y + h1 - h0, a.z]); } }
  for (let at = from + 6; at < to; at += 11) { const q = y.at(at, 0, 5.6, p); y.light.add(q.x, q.y, q.z, "#fff0d0", 1.5, 13); }
  for (const [at, way] of [[from, 1], [to, -1]] as const) {
    // The way in and out: a front of steel, and rubber flaps that hang just above your head.
    const q = y.at(at, 0, 0, p), out = half + 2.4; k.put(q.x, q.y, q.z, q.turn + (way > 0 ? 0 : Math.PI)); for (const e of [-1, 1]) k.box(0, -1, e * (out + 5.4) / 2, 0.8, 8, out - 5.4, { color: "#5b6488" }); k.box(0, high - 0.4, 0, 0.8, 3.6, out * 2, { color: "#5b6488" }, { under: true }); k.box(-0.5, high + 0.2, 0, 0.2, 2.4, 9.4, { color: "#15182f" }); k.quad([-0.62, high + 0.3, -4.4], [-0.62, high + 0.3, 4.4], [-0.62, high + 2.5, 4.4], [-0.62, high + 2.5, -4.4], { color: "#ffffff", cell: way > 0 ? s.belt : s.lost, glow: 1 });
    for (let i = -7; i < 7; i++) { const d = i % 2 ? 0.16 : -0.1, low = 3.1 + 0.3 * Math.abs((i * 37) % 3) * 0.4, col: Paint = { color: i % 2 ? "#33364a" : "#45495f" }; plate(k, [[d - 0.2, low, i * 0.77 + 0.04], [d - 0.2, low, i * 0.77 + 0.74], [d, high - 0.4, i * 0.77 + 0.74], [d, high - 0.4, i * 0.77 + 0.04]], 0.08, col); } for (const e of [-1, 1]) k.box(-0.5, 0, e * 5.7, 0.3, high - 0.3, 0.5, { color: YELLOW, glow: 1.2, foot: 1 });
  }
  // The scanner in the middle, and what it saw in the last three bags.
  yield; { const at = (from + to) / 2 + 6, q = y.at(at, 0, 0, p); k.put(q.x, q.y, q.z, q.turn); for (const e of [-1, 1]) { k.box(0, -0.3, e * 5.3, 5, 5.3, 0.9, { color: "#39427a" }); for (const x of [-1.7, 0, 1.7]) k.box(x, 0, e * 4.82, 0.3, 4.6, 0.12, { color: "#59ff9a", glow: 2.4, foot: 1 }); } k.box(0, 4.9, 0, 5, 1.2, 11.5, { color: "#39427a" }, { under: true }); k.quad([-2.55, 5, -2.4], [-2.55, 5, 2.4], [-2.55, 6, 2.4], [-2.55, 6, -2.4], { color: "#ffffff", cell: s.cat, glow: 1.6 }); y.light.add(q.x, q.y + 3, q.z, "#59ff9a", 1.6, 12); }
  for (const [at, side, cell] of [[from + 22, 1, s.brush], [from + 36, -1, s.cactus], [from + 50, 1, s.cat]] as const) { const q = y.at(at, side * (half - 0.2), 1.6, p); k.put(q.x, q.y, q.z, q.turn + (side > 0 ? Math.PI : 0) + side * 0.12); k.box(0, -0.2, 0, 10.6, 3, 0.2, { color: "#15182f" }); k.board(0, 0, 0.14, 10, 2.6, cell, 1.4); }
  // The belts beside the road, and the carousel outside, with suitcases that go round for ever.
  yield; for (const e of [-1, 1]) sweep(k, p, from + 2, to - 2, 5, () => (e > 0 ? [[7.6, 0.9], [5.4, 0.9], [5.4, -0.4]] : [[-5.4, -0.4], [-5.4, 0.9], [-7.6, 0.9]]), (_, j) => ({ color: (e > 0 ? j === 0 : j === 1) ? RUBBER : STEEL }), true);
  const O = { x: -84, z: -219, r: 7.4 }, oh = y.ground(O.x, O.z); k.put(O.x, oh, O.z); k.round(0, 0, 0, [[9, 0], [9, 0.9], [5.6, 1.5], [5.4, 2.6], [0, 3.6]], 16, (i, j) => ({ color: i === 1 ? (j % 2 ? "#30334a" : "#3b3f58") : i === 0 ? STEEL : ORANGE })); k.box(0, 3, 0, 0.4, 3, 0.4, { color: STEEL }); for (const a of [0, Math.PI]) { k.put(O.x, oh, O.z, a); k.box(0, 5.6, 0.1, 9, 2.3, 0.2, { color: "#15182f" }); k.board(0, 5.75, 0.25, 8.6, 2, s.lost, 0.8); }
  const long = to - from - 8, MANY = software ? 16 : 34, ROUND = software ? 8 : 14, bag = new THREE.InstancedMesh(new THREE.BoxGeometry(1.5, 1.05, 0.7).translate(0, 0.52, 0), new THREE.MeshLambertMaterial(), MANY + ROUND), o = new THREE.Object3D(), tint = new THREE.Color(); bag.frustumCulled = false; y.looking.push((cam) => { bag.visible = cam.position.x > -190 && cam.position.z < -75; }); for (let i = 0; i < MANY + ROUND; i++) bag.setColorAt(i, tint.set(CASES[(i * 5 + (i >> 3)) % 8]));
  y.extra.push(bag); y.moving.push((time) => { for (let i = 0; i < MANY + ROUND; i++) { if (i < MANY) { const e = i % 2 ? 1 : -1, at = from + 4 + ((i * long) / MANY + time * 3) % long, w = spot(p, at), h = y.at(at, 0, 0.9, p).y; o.position.set(w.x - Math.sin(w.a) * 6.5 * e, h, w.y + Math.cos(w.a) * 6.5 * e); o.rotation.y = -w.a + (i % 5) * 0.2; } else { const a = ((i - MANY) / ROUND) * 6.283 + time * 0.35; o.position.set(O.x + Math.cos(a) * O.r, oh + 1.1, O.z + Math.sin(a) * O.r); o.rotation.y = -a + 1.57; } o.updateMatrix(); bag.setMatrixAt(i, o.matrix); } bag.instanceMatrix.needsUpdate = true; });
  // The building itself: glass towards both runways, a roof like a wing, and the only honest board of the airport.
  yield; const B = { x0: -12, x1: 78, z0: -148, z1: -112, h: 12 }, X = (B.x0 + B.x1) / 2, Z = (B.z0 + B.z1) / 2; k.put(X, FLOOR, Z); k.box(0, 0, 0, B.x1 - B.x0, B.h, B.z1 - B.z0, { color: "#c3c6d6" });
  for (let i = 0; i < 15; i++) { const x = -44.6 + i * 6; if (software) for (const [h0, h1] of [[1, 5.4], [6.4, 11]]) k.quad([x, h0, 18.1], [x + 5.2, h0, 18.1], [x + 5.2, h1, 18.1], [x, h1, 18.1], { color: (i * 7 + h0) % 3 < 1 ? GLASS : "#ffd9a0", glow: (i * 7 + h0) % 3 < 1 ? 0.3 : 0.85 }); }
  if (!software) { const g = own(y).glass, f = (h: number) => FLOOR + h; for (const [h0, h1] of [[0.6, 5.6], [6.2, 11.4]]) { g.quad([X - 45, f(h0), Z + 18.15], [X + 45, f(h0), Z + 18.15], [X + 45, f(h1), Z + 18.15], [X - 45, f(h1), Z + 18.15]); for (const e of [-1, 1]) g.quad([X + e * 45.15, f(h0), Z + e * 18], [X + e * 45.15, f(h0), Z - e * 18], [X + e * 45.15, f(h1), Z - e * 18], [X + e * 45.15, f(h1), Z + e * 18]); } }
  // Ribs of the floor between the two rows of windows, and round columns that carry the roof.
  if (!software) { k.box(0, 5.6, 18.3, 91, 0.6, 0.8, { color: WHITE, foot: 1 }, { under: true }); for (let i = 0; i <= 10; i++) k.pole(-45 + i * 9, 0, 20.6, 0.45, B.h + 0.2 + 5.4 * Math.sin((i / 10) * Math.PI) ** 0.8, { color: WHITE }, 10, 0.3); } if (software) for (let i = 0; i < 6; i++) for (const e of [-1, 1]) for (const [h0, h1] of [[1, 5.4], [6.4, 11]]) { const z = -17 + i * 5.8, a: V3[] = [[e * 45.1, h0, z + 5], [e * 45.1, h0, z], [e * 45.1, h1, z], [e * 45.1, h1, z + 5]]; k.quad(...((e > 0 ? a : [a[1], a[0], a[3], a[2]]) as [V3, V3, V3, V3]), { color: i % 2 ? GLASS : "#ffd9a0", glow: i % 2 ? 0.3 : 0.85 }); }
  for (let i = 0; i < 10; i++) { const f = (u: number) => 2.2 + 5.4 * Math.sin((u / 10) * Math.PI) ** 0.8, x0 = -48 + i * 9.6, h0 = B.h + f(i) - 2, h1 = B.h + f(i + 1) - 2; plate(k, [[x0, h0, 24], [x0 + 9.6, h1, 24], [x0 + 9.6, h1 + 1, -21], [x0, h0 + 1, -21]], 0.8, { color: i % 2 ? WHITE : "#e6e4e8" }); if (software) k.quad([x0, B.h - 0.1, 18], [x0 + 9.6, B.h - 0.1, 18], [x0 + 9.6, h1, 18], [x0, h0, 18], { color: GLASS, glow: 0.3 }); else own(y).glass.quad([X + x0, FLOOR + B.h - 0.1, Z + 18], [X + x0 + 9.6, FLOOR + B.h - 0.1, Z + 18], [X + x0 + 9.6, FLOOR + h1, Z + 18], [X + x0, FLOOR + h0, Z + 18]); }
  k.box(0, 14.5, 25, 45, 11.4, 0.8, { color: "#15182f" }); k.board(0, 14.8, 25.45, 44, 10.8, s.oops, 0.6); for (const e of [-1, 1]) k.beam([e * 20, 12, 18], [e * 20, 16, 24.6], 0.6, { color: STEEL });
}

/** An air bridge: a lit corridor with travellers in it on the side that you come from, a round waiting room of glass with the fin of its airline on the roof, and a hood that folds towards the plane. */
function bridge(k: Kit, R: number, a: number, b: number, lo: number, hi: number, tail: string): void {
  const mid = (a + b) / 2, long = b - a, night: Paint = { color: "#26304f" }, lit: Paint = { color: "#ffc67c", glow: 0.75, foot: 0.8 }, pale: Paint = { color: "#dfe2ee" }, bold: Paint = { color: tail, foot: 1 }, trim: Paint = { color: tail, glow: 0.9, foot: 1 };
  // A piece of the side that looks at whoever comes.
  const face = (z0: number, z1: number, y0: number, y1: number, out: number, q: Paint) => k.quad([-out, y0, z0], [-out, y0, z1], [-out, y1, z1], [-out, y1, z0], q);
  k.box(0, lo, mid, 4.4, hi - lo, long, pale, { under: true, top: { color: "#b9bdd0" } }); k.box(2.26, lo, mid, 0.1, 0.5, long, bold); k.box(2.24, lo + 1.1, mid, 0.08, 1.1, long - 1, { color: "#ffd9a0", glow: 1.2, foot: 1 });
  k.box(0, lo - 0.08, mid, 4.7, 0.55, long, bold); k.box(0, hi, mid, 4.9, 0.22, long, bold); face(a, b, lo + 0.62, lo + 2.72, 2.23, night);
  const wide = 2.5; for (let z = a + 0.4, i = 0; z + wide < b - 4; z += wide, i++) {
    // Behind the board with the name there is nothing to see.
    if (z > -6.3 && z + wide < 6.3) continue; face(z + 0.1, z + wide - 0.1, lo + 0.78, lo + 2.58, 2.25, lit); face(z + 0.1, z + wide - 0.1, lo + 2.12, lo + 2.2, 2.27, night);
    if (i % 3 === 1) continue; const m = z + 0.7 + ((i * 7) % 5) * 0.22, tall = 1.08 + ((i * 3) % 4) * 0.09, who: Paint = { color: ["#5a3a5e", "#3c4a7c", "#7a4048"][i % 3] }; face(m - 0.24, m + 0.24, lo + 0.78, lo + 0.78 + tall * 0.76, 2.28, who); face(m - 0.15, m + 0.15, lo + 0.8 + tall * 0.78, lo + 0.8 + tall * 1.04, 2.28, who); if (i % 2) face(m + 0.34, m + 0.74, lo + 0.78, lo + 1.3, 2.28, { color: CASES[i % 8] });
  }
  for (let z = a + 2; z < b - 4; z += 5) k.box(0.4, hi + 0.2, z, 1.7, 0.5, 2.2, { color: "#9aa0ba" });
  // The hood, in folds.
  for (let i = 0; i < 6; i++) { const e = i % 2 ? 0 : 0.28; k.box(0, lo - 0.25 - e / 2, b - 3.9 + i * 0.62, 4.9 + e * 2, hi - lo + 0.5 + e, 0.62, { color: i % 2 ? "#2a3048" : "#5a6284" }); }
  k.round(0, lo - 0.4, b, [[3.4, 0], [3.5, 0.5], [3.4, 0.5], [3.4, 1.3]], 14, bold); k.round(0, lo + 0.9, b, [[3.42, 0], [3.42, 1.7]], 14, (_, i) => (i % 2 ? night : lit)); k.round(0, lo + 2.6, b, [[3.6, 0], [3.6, 0.7], [0, 1.6]], 14, bold);
  for (const e of [-1, 1]) { const z = e * (R + 2.4); k.box(0, FLOOR - 2, z, 1.6, lo - FLOOR + 2, 1.6, { color: STEEL }); k.box(0, FLOOR, z, 2.1, 0.9, 2.1, { color: "#5a6284" }); k.box(0, lo - 1.5, z, 1.8, 0.35, 1.8, trim); k.beam([0, lo - 2.4, z], [0, lo, z + e * 2.2], 0.5, { color: STEEL }); }
  // The waiting room: a white foot with a door, two floors of glass, and a wide roof with light below its edge.
  const c = a - 3, N = 16, at = (r: number, h: number, i: number): V3 => [Math.cos((i / N) * 6.2832) * r, h, c + Math.sin((i / N) * 6.2832) * r];
  k.round(0, FLOOR - 2, c, [[5, 0], [5, 5.4]], N, (_, i) => ({ color: i % 4 === 1 ? "#3a4568" : WHITE, foot: 0.75 })); k.round(0, 3.1, c, [[5.25, 0], [5.25, 0.7], [5, 0.7]], N, bold);
  k.round(0, 3.8, c, [[4.9, 0], [4.9, 2.9], [5.05, 2.9], [5.05, 3.4], [4.9, 3.4], [4.9, 6.6]], N, (j, i) => (j === 0 || j === 4 ? { color: (i * 5 + j) % 7 === 2 ? "#6f9cc0" : "#ffc67c", glow: (i * 5 + j) % 7 === 2 ? 0.3 : 0.7, foot: 0.7 } : { color: WHITE }), { smooth: false });
  for (let i = 0; i < N; i++) { k.beam(at(4.98, 3.8, i), at(4.98, 10.4, i), 0.2, night); if (i % 3 === 0) continue; const f = (u: number, h: number): V3 => at(4.96, h, i + u), y0 = i % 2 ? 7.2 : 3.8, who: Paint = { color: i % 4 < 2 ? "#4a3a62" : "#6e3f50" }; k.quad(f(0.62, y0), f(0.36, y0), f(0.36, y0 + 1.15), f(0.62, y0 + 1.15), who); k.quad(f(0.57, y0 + 1.2), f(0.41, y0 + 1.2), f(0.41, y0 + 1.55), f(0.57, y0 + 1.55), who); }
  k.round(0, 10.4, c, [[4.9, 0], [6.5, 0.3], [6.5, 1.1], [3, 2], [3, 2.7], [0, 3.1]], N, (j) => (j === 0 ? { color: "#ffd9a0", glow: 1, foot: 1 } : j === 1 ? bold : { color: j === 3 ? tail : "#d5d8e6" }));
  // The fin of a plane, with a white stripe.
  for (const [w, h, x, q, o] of [[1, 1, 0, bold, 0.22], [0.86, 0.16, -0.62, { color: WHITE, foot: 1 }, 0.26]] as const) { const y0 = x ? 15.1 : 13, sw = x ? 1.35 : 0, p = (u: number, v: number, e: number): V3 => [e * o, y0 + v * 5.2 * h, c - 2.4 + sw + (u * 4.6 + v * h * 3.1 * (1 - u * 0.42)) * w]; k.quad(p(0, 0, -1), p(1, 0, -1), p(1, 1, -1), p(0, 1, -1), q); k.quad(p(1, 0, 1), p(0, 0, 1), p(0, 1, 1), p(1, 1, 1), q); if (!x) { k.quad(p(0, 0, 1), p(0, 0, -1), p(0, 1, -1), p(0, 1, 1), q); k.quad(p(0, 1, -1), p(1, 1, -1), p(1, 1, 1), p(0, 1, 1), q); } }
}

/** Planes with their noses at the road, and air bridges that go over it. */
function* gates(y: Yard, s: Own): Steps {
  const { kit: k } = y, FIN = ["#e0447c", "#5f6fd0", ORANGE, TEAL]; let n = 0;
  for (const at of [1062, 1116, 1168, 1218]) {
    yield; const R = y.wall(at, 1), q = y.at(at, 0), tail = FIN[n], cell = [s.gate, s.maybe, s.run, s.liquids][n]; n++; k.put(q.x, 0, q.z, q.turn); const wall = { color: WHITE }, lo = 6.9, hi = 10, a = -(R + 6), b = R + 9;
    if (!software) bridge(k, R, a, b, lo, hi, tail); else {
      k.box(0, lo, (a + b) / 2, 4.4, hi - lo, b - a, { color: "#e4e6f0" }, { under: true, top: { color: "#c3c6d6" } }); for (const e of [-1, 1]) { k.box(e * 2.24, lo + 1.1, (a + b) / 2, 0.08, 1.1, b - a - 1, { color: "#ffd9a0", glow: 1.2, foot: 1 }); k.box(e * 2.26, lo, (a + b) / 2, 0.1, 0.5, b - a, { color: tail, foot: 1 }); }
      for (const z of [-(R + 2.4), R + 2.4]) k.box(0, FLOOR - 2, z, 1.6, lo - FLOOR + 2, 1.6, { color: STEEL }); k.round(0, FLOOR - 2, a - 3, [[5, 0], [5, 12.6], [5.6, 12.7], [5.6, 13.6], [0, 14.6]], 12, (i, j) => (i === 0 ? (j % 2 ? { color: GLASS, glow: 0.4 } : wall) : { color: tail })); k.round(0, lo - 0.3, b, [[3.4, 0], [3.4, 3.7], [0, 4.4]], 10, { color: tail });
    }
    k.box(-2.5, lo + 0.05, 0, 0.3, 3.4, 12.6, { color: "#15182f" }); k.quad([-2.68, lo + 0.2, -6.1], [-2.68, lo + 0.2, 6.1], [-2.68, lo + 3.25, 6.1], [-2.68, lo + 3.25, -6.1], { color: "#ffffff", cell, glow: 0.12 });
    const w = y.at(at + 3, R + 31), h = y.ground(w.x, w.z); park(y, w.x, h, w.z, q.turn - Math.PI / 2, 1.05, { tail });
    for (let i = 0; i < 5; i++) { const g = y.at(at - 14 - i * 2.4, R + 5 + (i % 2) * 2); pile(y, g.x, g.z, 5, 1.6); }
  }
}

/** Red doors, three engines, and water over the road for no reason at all. */
function station(y: Yard, name: readonly [number, number, number, number]): void {
  const { kit: k } = y, { x, z } = STATION, h = y.ground(x, z), red: Paint = { color: "#d8323f" }; k.put(x, h, z);
  k.box(0, 0, 0, 20, 10, 56, { color: "#e9ddd2" }, { top: { color: "#8d6a70" } }); k.box(0, 10, 0, 21, 0.9, 57, red); k.box(4, 10, -20, 8, 14, 8, { color: "#e0cfc4" }); k.box(4, 24, -20, 9, 0.8, 9, red); k.box(4, 24.8, -20, 6, 4, 6, { color: YELLOW }, { tip: 0.1 });
  for (const d of [-17, 0, 17]) { k.quad([-10.05, 0, d - 5.6], [-10.05, 0, d + 5.6], [-10.05, 7, d + 5.6], [-10.05, 7, d - 5.6], { color: "#463a4a" }); for (let i = 0; i < 2; i++) k.box(-10.1, 5.5 + i * 0.8, d, 0.3, 0.7, 11.2, { color: "#d8323f", foot: 1 }); }
  k.box(-10.4, 7.9, 0, 0.3, 4.8, 18, { color: "#c4202f" }); k.quad([-10.6, 8.1, -8.6], [-10.6, 8.1, 8.6], [-10.6, 12.4, 8.6], [-10.6, 12.4, -8.6], { color: "#ffffff", cell: name, glow: 0.7 });
  for (const d of [-22, -11, 0, 11, 22]) for (const u of [1.4, 5.6]) k.quad([10.05, u, d + 3], [10.05, u, d - 3], [10.05, u + 2.8, d - 3], [10.05, u + 2.8, d + 3], { color: "#ffd9a0", glow: 0.8 }); for (const e of [-1, 1]) { k.put(x, h, z, e > 0 ? 0 : Math.PI); k.box(0, 0, 28, 20.2, 1.6, 0.3, red); for (const u of [-6.4, 0, 6.4]) k.box(u, 2.6, 28, 3.6, 2.6, 0.2, { color: "#ffd9a0", glow: 0.8 }); k.box(0, 6, 28, 17, 4, 0.5, { color: "#c4202f" }); k.board(0, 6.2, 28.3, 16.4, 3.6, name, 0.6); }
  const arcs: { a: V3; b: V3; high: number }[] = [];
  for (const [d, turn] of [[-17, 0.14], [0, 0], [17, -0.14]] as const) {
    k.put(x - 31, y.ground(x - 31, z + d), z + d, Math.PI + turn); k.box(-1, 1, 0, 9, 2.6, 3, red); k.box(4.4, 1, 0, 2.4, 3.4, 3, red); k.box(4.5, 2.9, 0, 2.5, 1.1, 3.1, { color: "#bfe6f4", glow: 0.3 }); k.box(0, 1.5, 0, 11, 0.4, 3.1, { color: WHITE }); for (const a of [-3.6, 3.6]) k.box(a, 0, 0, 1.6, 1.5, 3.2, { color: RUBBER }); k.box(4.4, 4.4, 0, 0.8, 0.5, 2.2, { color: "#4aa8ff", glow: 3.4 }); for (const e of [-0.5, 0.5]) k.beam([-5, 4, e], [3, 5, e], 0.16, { color: "#d9dbe6" }); k.box(-0.6, 3.6, 0, 1.4, 1, 1.4, { color: YELLOW });
    const [ax, ay, az] = k.world(0.4, 4.8, 0), g = k.world(5, 5, 0); y.glows.push({ x: g[0], y: g[1], z: g[2], color: "#5ab4ff", size: 2.6, power: 0.8, floor: 0 }); arcs.push({ a: [ax, ay, az], b: [ax - 62, FLOOR - 2, az + turn * -52], high: 14 + Math.abs(d) * 0.05 });
  }
  // The water: ribbons that cross each other, so there is something to see from every side.
  const at: number[] = [], uv: number[] = [], index: number[] = [], N = software ? 14 : 26; for (const { a, b, high } of arcs) for (const flat of [0, 1]) for (let i = 0; i <= N; i++) { const v = i / N, w = 0.25 + v * 1.7, px = a[0] + (b[0] - a[0]) * v, pz = a[2] + (b[2] - a[2]) * v, py = a[1] + (b[1] - a[1]) * v + high * 4 * v * (1 - v), n = at.length / 3; for (const e of [-1, 1]) { at.push(px, py + (flat ? 0 : e * w), pz + (flat ? e * w : 0)); uv.push(v, e); } if (i) index.push(n - 2, n - 1, n, n - 1, n + 1, n); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(index); g.computeBoundingSphere();
  const water = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { time: clock }, vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "uniform float time; varying vec2 q; float r(vec2 p) { return fract(sin(dot(p, vec2(91.7, 37.3))) * 4375.5); } float n(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(r(i), r(i + vec2(1., 0.)), f.x), mix(r(i + vec2(0., 1.)), r(i + 1.), f.x), f.y); } void main() { float a = n(vec2(q.x * 26. - time * 5., q.y * 2.2)), b = n(vec2(q.x * 60. - time * 8., q.y * 5.)), k = a * .6 + b * .4, e = 1. - q.y * q.y; gl_FragColor = vec4(mix(vec3(.62, .84, .95), vec3(1., .98, .94), k), e * smoothstep(.25 + q.x * .2, .75, k + .22) * .85 * smoothstep(1., .9, q.x));\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}" })); water.renderOrder = 3; y.extra.push(water);
  // And what water in the morning sun gives you.
  const bowed = new THREE.Mesh(new THREE.RingGeometry(27, 33, 48, 1, 0, Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: "varying vec3 p_; void main() { p_ = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec3 p_; void main() { float v = (length(p_.xy) - 27.) / 6.; vec3 c = clamp(vec3(abs(v * 6. - 3.) * -1. + 2.6, 2. - abs(v * 6. - 2.4), 2. - abs(v * 6. - 1.2)), 0., 1.); c.r = max(smoothstep(.45, .8, v), smoothstep(.18, .0, v) * .5); gl_FragColor = vec4(c * .34 * smoothstep(0., .15, v) * smoothstep(1., .85, v) * smoothstep(0., 9., p_.y), 1.); }" })); bowed.position.set(-234, 0, z - 8); bowed.renderOrder = 4; y.extra.push(bowed);
  // From the other end of the airport they are a few dots.
  y.looking.push((cam) => { water.visible = bowed.visible = cam.position.distanceTo(bowed.position) < 330; });
}

/** In at one door and out at the other, past a plane that misses a few parts. */
function hangar(y: Yard, found: readonly [number, number, number, number], run: readonly [number, number, number, number]): void {
  const { kit: k, rnd } = y, { x0, x1, z0, z1, wall, top } = HANGAR, Z = (z0 + z1) / 2, W = (z1 - z0) / 2, X = (x0 + x1) / 2, D = x1 - x0, base = -2.4; k.put(X, 0, Z);
  const arc = bow(W, top, 10, wall, 0.9), rib = (i: number) => (i % 2 ? "#7b86ad" : "#8b95b8"), H = D / 2;
  for (let j = 0; j < 10; j++) { const [a, ah] = arc[j], [b, bh] = arc[j + 1]; for (let i = 0; i < 6; i++) { const u = -H + (i * D) / 6, v = u + D / 6; k.quad([v, ah + 0.7, a], [u, ah + 0.7, a], [u, bh + 0.7, b], [v, bh + 0.7, b], { color: j % 2 ? "#e07a4a" : ORANGE }); k.quad([u, ah, a], [v, ah, a], [v, bh, b], [u, bh, b], { color: rib(i + j) }); }
    // The two fronts above the doors.
    for (const e of [-1, 1]) { const g: V3[] = [[e * H, wall, a], [e * H, wall, b], [e * H, bh + 0.7, b], [e * H, ah + 0.7, a]], flip = [g[1], g[0], g[3], g[2]], q: Paint = { color: "#d9dbe6" }; k.quad(...((e > 0 ? g : flip) as [V3, V3, V3, V3]), q); k.quad(...((e > 0 ? flip : g) as [V3, V3, V3, V3]), { color: "#6a7398" }); } }
  for (const e of [-1, 1]) { k.box(0, base, e * W, D, wall - base, 0.8, { color: "#a4abc8" }); for (let i = 0; i < 7; i++) k.box(-H + 1 + (i * (D - 2)) / 6, base, e * (W - 0.8), 0.8, wall - base + 1, 0.9, { color: "#5b6690" }); for (const f of [-1, 1]) { const n = f > 0 ? 2 : 8; for (let i = 0; i < n; i++) k.box(e * H, base, f * (W - 1.6 - i * 2.4), i % 2 ? 0.5 : 0.8, wall - base, 2.4, { color: i % 2 ? "#c3c8da" : "#d9dbe6" }); } k.box(e * H, wall - 0.6, 0, 1.4, 1.2, W * 2, { color: YELLOW }, { under: true }); }
  for (let i = 0; i < 5; i++) for (const z of [-12, 14]) { const x = -26 + i * 13; k.box(x, wall + 3.4, z, 3.4, 0.3, 1.4, { color: "#fff2d0", glow: 2.8, foot: 1 }, { under: true }); y.light.add(X + x, wall - 3, Z + z, "#ffe6bc", 1.5, 24); }
  for (const [e, cell] of [[-1, found], [1, run]] as const) { k.put(X + e * (H + 0.6), 0, Z, e < 0 ? Math.PI / 2 : -Math.PI / 2); k.box(e < 0 ? 10 : -10, wall + 0.9, 0, 27, 6.8, 0.5, { color: "#15182f" }); k.board(e < 0 ? 10 : -10, wall + 1.1, 0.35, 26, 6.4, cell, 0.35); }
  // The plane, its engines on the floor, two people who are sure that it is fine, and a ladder.
  park(y, X, y.ground(X, z0 + 18), z0 + 18, Math.PI, 0.86, { tail: "#e0447c", engines: false }); const f = y.ground(X, -166); k.put(X + 14, f, -168.5, 0.5); turbine(k, 0, 1.3, 0, "#e0447c"); k.put(X - 16, f, -167.5, 2.4); turbine(k, 0, 1.3, 0, "#e0447c"); k.put(X + 2, f, -166.5, 0.2); k.box(0, 0, 0, 2.4, 1.3, 1.1, { color: "#e02a4a" }); k.box(3, 0, 0.3, 1, 0.8, 1, { color: YELLOW }); for (const e of [-0.45, 0.45]) k.beam([-6, 0, e], [-4, 7, e], 0.16, { color: YELLOW }); for (let i = 1; i < 8; i++) k.beam([-6 + i * 0.25, i * 0.88, -0.45], [-6 + i * 0.25, i * 0.88, 0.45], 0.12, { color: YELLOW });
  for (const x of [-20, -8, 6, 9, 22]) y.people.add(X + x, f, -165 - rnd() * 1.5, 1.1, { color: YELLOW });
}

/** The road goes up some aircraft steps, and hops over a train with luggage that never stops. */
function ramp(y: Yard, lost: readonly [number, number, number, number]): void {
  const { kit: k, t } = y, j = t.jumps[1], q = y.at(j.s + j.hole / 2, 0);
  for (const e of [-1, 1]) for (let i = 0; i < 16; i++) { const s = j.s - 34 + i * 2.1, w = y.at(s, e * (y.wall(s, e) + 1.7)); if (w.y < 0.4) continue; k.put(w.x, FLOOR, w.z, w.turn); k.box(0, 0, 0, 2.15, w.y - FLOOR + 0.1, 2.4, { color: i % 2 ? WHITE : "#c9ccda" }); k.box(0, w.y - FLOOR + 0.1, e * 1.1, 0.16, 1.2, 0.16, { color: ORANGE }); if (i) k.beam([-1.05, w.y - FLOOR + 1.2, e * 1.1], [1.05, w.y - FLOOR + 1.45, e * 1.1], 0.18, { color: ORANGE }); }
  y.arch(j.s - 42, lost, { high: 7.4, color: "#4a5270", glow: 0.9 });
  // Sheds that it comes out of and goes into.
  for (const e of [-1, 1]) { const w = y.at(j.s + j.hole / 2, e * 35); k.put(w.x, FLOOR, w.z, w.turn + Math.PI / 2); for (const f of [-1, 1]) k.box(0, 0, f * 2.4, 9, 4, 0.4, { color: "#5b6488" }); k.box(0, 4, 0, 9.6, 0.5, 5.8, { color: e > 0 ? TEAL : ORANGE }, { under: true }); }
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.box(3.4, 0.4, 0, 3, 1, 1.9, { color: ORANGE }); m.box(2.8, 1.4, 0, 1.4, 0.8, 1.7, { color: DARK }); m.ball(2.8, 2.7, 0, 0.42, { color: YELLOW }, 1, 1); m.ball(4.95, 0.9, 0.6, 0.2, { color: "#fff1c4", glow: 3 }, 1, 0); m.ball(4.95, 0.9, -0.6, 0.2, { color: "#fff1c4", glow: 3 }, 1, 0); for (let i = 0; i < 4; i++) { const x = -0.6 - i * 4; m.box(x, 0.5, 0, 3.4, 0.25, 2, { color: "#4a5270" }); m.box(x + 1.9, 0.6, 0, 0.8, 0.12, 0.2, { color: DARK }); for (let n = 0; n < 5; n++) case_(m, x - 1 + (n % 3) * 1, 0.75 + Math.floor(n / 3) * 0.95, n % 2 ? 0.45 : -0.45, 1.05, CASES[(n * 3 + i) % 8]); } for (let i = 0; i < 5; i++) for (const e of [-0.9, 0.9]) m.box(3.4 - i * 4, 0, e, 0.7, 0.6, 0.2, { color: RUBBER });
  let gone = false; const mesh = m.whole(true), dx = -Math.sin(q.turn), dz = Math.cos(q.turn); y.extra.push(mesh); mesh.rotation.y = -(q.turn + Math.PI / 2); y.moving.push((time) => { const at = -36 + ((time * 8) % 90); gone = at >= 50; mesh.position.set(q.x + dx * at, FLOOR, q.z + dz * at); }); y.looking.push((cam) => { mesh.visible = !gone && cam.position.distanceTo(mesh.position) < 210; });
}

/** What lies around an airport: a car park where nobody finds anything, tanks, a white ball that listens, lights on poles, and trees. */
function* around(y: Yard, green: Leaves): Steps {
  const { kit: k, rnd, ground } = y, free = (x: number, z: number, r: number) => y.free(x, z) > r && !y.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + r);
  // One car is a box with a smaller one on it, and there are many.
  for (const [x0, x1, z0, z1] of [[172, 236, -176, -56], [276, 330, 24, 176]] as const) for (let x = x0; x <= x1; x += 9) { yield; for (let z = z0; z <= z1; z += 4.2) { if (rnd() < 0.24 || !free(x, z, 4)) continue; k.put(x, ground(x, z), z, (rnd() - 0.5) * 0.14 + (rnd() < 0.5 ? Math.PI : 0)); k.box(0, 0.35, 0, 4.6, 0.95, 2.1, { color: CASES[Math.floor(rnd() * 8)] }); k.box(-0.3, 1.3, 0, 2.5, 0.8, 1.8, { color: GLASS }, { tip: 0.8 }); if (rnd() < 0.16) case_(k, -0.3, 2.1, 0, 1.3, CASES[Math.floor(rnd() * 8)]); } }
  yield; for (const [x, z, a, b] of [[92, 226, TEAL, WHITE], [120, 236, ORANGE, WHITE], [148, 226, YELLOW, WHITE], [176, 236, "#5f6fd0", WHITE]] as const) { k.put(x, ground(x, z), z); k.round(0, 0, 0, [[11, 0], [11, 4], [11, 8], [11, 12], [0, 14.5]], 14, (i) => ({ color: i % 2 ? a : b })); k.beam([-11.4, 0, 0], [-3, 13.6, 11], 0.4, { color: STEEL }); }
  { const x = 250, z = 236; k.put(x, ground(x, z), z); k.box(0, 0, 0, 22, 7, 16, { color: "#d9d3d0" }); k.pole(0, 7, 0, 4, 5, { color: STEEL }, 10); k.ball(0, 21, 0, 11, { color: "#f4f2f4" }, 1, 1); k.box(0, 2, 8.1, 16, 2.6, 0.2, { color: "#ffd9a0", glow: 0.9 }); }
  // The lights before Runway One, where planes come in.
  yield; for (let i = 0; i < 7; i++) { const x = -352 - i * 15, h = ground(x, 0); if (y.free(x, 0) < 2) continue; for (const z of [-7, 0, 7]) { k.put(x, h, z); k.pole(0, 0, 0, 0.16, 3 + i * 0.4, { color: ORANGE }); k.box(0, 3 + i * 0.4, 0, 0.5, 0.5, 1.4, { color: "#fff2c8", glow: 3.4 }); y.glows.push({ x, y: h + 3.4 + i * 0.4, z, color: "#ffe2a8", size: 2, power: 0.7, floor: h }); } }
  // Trees stand together in rows and in heaps, and always outside of the fence.
  yield; const LEAF = ["#5d9a52", "#79ac4e", "#4c8a5c", "#a3b04c"]; for (let i = 0, heap: [number, number] = [0, 0]; i < (software ? 95 : 300); i++) { if (!(i & 15)) yield; if (i % 9 === 0) { const a = rnd() * 6.283, d = 0.62 + rnd() * 0.62; heap = [-30 + Math.cos(a) * 480 * d, -60 + Math.sin(a) * 400 * d]; } const x = heap[0] + (rnd() - 0.5) * 46, z = heap[1] + (rnd() - 0.5) * 46; if (!free(x, z, 14) || APRONS.some(([a, b, c, d]) => x > a - 6 && x < b + 6 && z > c - 6 && z < d + 6) || (x > 160 && x < 345 && z > -185 && z < 185) || (z > 205 && x > 70 && x < 280)) continue; const size = 1.1 + rnd() * 1.3; k.put(x, ground(x, z) - 0.2, z, rnd() * 6, size); k.pole(0, 0, 0, 0.35, 2.4, { color: "#8a6248" }, 5, 0.25); const leaf = LEAF[(i + (i / 9 | 0)) % 4]; const sunny = { color: leaf, sun: "#c4cc58" }; green.ball(k, 0, 4, 0, 2.3, sunny, 1.05, 1, 0.55); green.ball(k, 0.8, 5.9, 0.4, 1.5, sunny, 1, software ? 0 : 1, 0.7); }
}

/** People with glowing sticks, who all mean something else. */
function crew(y: Yard): void {
  const at: V3[] = []; for (const [s, side] of [[232, 1], [300, 1], [560, 1], [975, 1], [1110, 1], [1180, 1], [1250, 1], [1420, 1], [1690, -1], [1965, 1], [2070, -1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 2)), h = Math.max(y.ground(q.x, q.z), q.y - 1.5); y.kit.put(q.x, h - 2, q.z); y.kit.box(0, 0, 0, 2.2, 3, 2.2, { color: YELLOW }); at.push([q.x, h + 1, q.z]); y.people.add(q.x, h + 1, q.z, 1.35, { color: "#ff9f1c" }); }
  const sticks = new THREE.InstancedMesh(new THREE.BoxGeometry(0.16, 1.5, 0.16).translate(0, 0.75, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color("#ff5a2a").multiplyScalar(2.2) }), at.length * 2), o = new THREE.Object3D(); sticks.frustumCulled = false; y.extra.push(sticks);
  y.moving.push((time) => { at.forEach(([x, h, z], i) => { for (const e of [0, 1]) { const v = time * (3 + (i % 3)) + i * 2 + e * (i % 2 ? Math.PI : 0); o.position.set(x + (e ? 0.62 : -0.62), h + 1.15, z); o.rotation.set(Math.cos(v) * 0.5 * (i % 3 ? 1 : 0), 0, Math.sin(v) * 1.1 + (e ? -0.5 : 0.5)); o.updateMatrix(); sticks.setMatrixAt(i * 2 + e, o.matrix); } }); sticks.instanceMatrix.needsUpdate = true; });
}

/** Balloons where they should not be, and somebody who nearly lands, every time. */
function sky(y: Yard, student: readonly [number, number, number, number]): void {
  const air: [number, number, number, number, string, string][] = [[-430, 58, -30, 10, ORANGE, "#fff3dc"], [-380, 84, -150, 9, TEAL, "#ffe6b8"], [-250, 70, 150, 9, "#e0447c", YELLOW], [60, 92, -430, 11, "#5f6fd0", "#ffe6b8"], [-120, 76, -420, 9, YELLOW, "#ff5a4a"], [430, 88, 160, 10, "#ff5a4a", "#fff3dc"]];
  // All in one shape, so that they cost one draw call together.
  const all = new Kit(y.light, true); for (const [x, h, z, r, a, b] of air) { all.put(x, h, z); balloon(all, r, a, b); } const flock = all.whole(false); flock.matrixAutoUpdate = true; y.extra.push(flock); y.moving.push((time) => flock.position.set(Math.sin(time * 0.05) * 9, Math.sin(time * 0.21) * 1.8, Math.cos(time * 0.04) * 9));
  const p = new Kit(y.light, true); p.put(0, 0, 0, 0, 1.15); plane(p, { tail: "#e8503a", body: "#ffe9b8" }); p.beam([-19, 6, 0], [-28, 5, 0], 0.12, { color: DARK }); for (const e of [-1, 1]) p.quad(...((e > 0 ? [[-52, 2.4, 0.05], [-28, 2.4, 0.05], [-28, 8.4, 0.05], [-52, 8.4, 0.05]] : [[-28, 2.4, -0.05], [-52, 2.4, -0.05], [-52, 8.4, -0.05], [-28, 8.4, -0.05]]) as [V3, V3, V3, V3]), { color: "#ffffff", cell: student, glow: 0.4 });
  const m = p.whole(!!software); m.frustumCulled = !software; y.extra.push(m); m.rotation.order = "YZX"; y.moving.push((time) => { const u = ((time + 9) % 30) / 30, x = -700 + u * 1500, d = Math.max(0, 1 - Math.abs(x - 20) / 420), dip = d * d * (3 - 2 * d); m.position.set(x, 112 - dip * 90 + Math.sin(time * 1.7) * 1.2, 128); m.rotation.set(Math.sin(time * 1.3) * 0.16, 0, x < 20 ? -0.12 * dip : 0.24 * dip); });
}

const LOOK = { from: [1, 0.3, -0.1] as [number, number, number], key: "#ffc684", power: 4.2, sky: "#d6e0ff", ground: "#b8a08c", fill: 1.75, haze: "#ffcfae", hazeFrom: 150, hazeTo: 950, top: "#3f80dc", mid: "#fb9d9c", horizon: "#ffd98c", low: "#f0c8a8", clouds: 0.8, edge: "#ffd2a4", edgePower: 1 };

export const airport: Site = {
  look: () => ({ mood: "day", grain: 0.3, light: { below: "none", look: LOOK }, air: 0.95, wet: 0, gate: { glow: 0.45, color: "#4a5270", lamp: "#ffe2b0" }, fence: "#6a7398", tyres: ["#ffffff", ORANGE],
    road: { style: 0, road: software ? "#5f6877" : "#434a66", kerb: [ORANGE, "#fff6e8"], line: "#fff6e0", ground: { tarmac: "#80849a", grass: "#86b654", sand: "#d8b888", snow: "#eef4ff" }, wall: { tall: 0.95, color: "#e2e3ec", cap: ORANGE, back: "#7a82a4", boards: 0.4 }, deck: { color: "#8d93ad", leg: "#a5a9bd", every: 24 }, sign: paper().cells.turn } }),
  plan: (t) => { const ground = groundOf(t); return { ground, build: (y) => build(y, t), sides: { low: (path) => path === 1 } }; },
};

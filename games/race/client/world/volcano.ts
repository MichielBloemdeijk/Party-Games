import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { dice } from "../../../../core/client/nature.ts";
import { heightAt, spot, type Track } from "../../track.ts";
import { BEND, CRATER } from "../../tracks/volcano.ts";
import { bore, cliff, Cones, rock } from "./basalt.ts";
import { Puffs } from "./frost.ts";
import { drift } from "./green.ts";
import { Kit, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { crusted, ribs, SPAN, span, WAVE, wave } from "./obsidian.ts";
import { paper, plain, poly, signs } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { crane, stall, stone, string, tube } from "./shapes.ts";

// A volcano that is awake: a crater with a lake of lava and somebody who lives in it, a tube to drive in, rivers that glow, and a camp of miners.

const S = signs({
  tube: plain("LAVA TUBE", "#3a1420", "#ffb347", undefined, { edge: "#1a0810" }),
  jump: plain("JUMP!", "#ffd23d", "#c21f2a", undefined, { size: 104 }),
  floor: plain("THE FLOOR IS LAVA", "#ffd23d", "#2a1420", (g) => { for (let i = 0; i < 12; i++) for (const y of [0, 110]) poly(g, "#2a1420", i * 48 - 10, y, i * 48 + 14, y, i * 48 + 2, y + 18, i * 48 - 22, y + 18); }, { size: 62 }),
  swim: plain("NO SWIMMING", "#f4f6ff", "#e02a4a"),
  toast: plain("MARSHMALLOWS", "#ff7ab4", "#fff6e8", undefined, { edge: "#a3265f" }),
  spa: plain("HOT SPRING SPA", "#0f8f8a", "#eafffb", undefined, { edge: "#07504e" }),
  gap: plain("LAKE VIEW AHEAD", "#1c6a86", "#eafcff", undefined, { size: 68 }),
  days: plain("0 DAYS SINCE ERUPTION", "#0f5c3a", "#eafff2", undefined, { size: 60 }),
  dig: plain("DIG DEEPER MINING", "#ffb52e", "#33160f", undefined, { size: 66 }),
  slag: plain("SLAG HEAP", "#4a3340", "#ffd9a0", undefined, { edge: "#22141c" }),
  bones: plain("PLEASE DO NOT WAKE", "#2a1428", "#fff0dc", undefined, { size: 66 }),
  ice: plain("ICE CREAM (SOUP)", "#8fe6ff", "#8a2a6a", undefined, { size: 66 }),
});

const LAVA = -1.6, FLOOR = 0.4, ROCK = ["#4a3a52", "#5a4560", "#43334a", "#664d66", "#50405a"], TOP = "#7d6478", HOT = "#ff8a2a", GOLD = "#ffc24a";
const LOOK = { hazeFrom: 140, hazeTo: 950, haze: "#8c3a4a", power: 3, fill: 1.75, key: "#ffd2b0", sky: "#a096f0", ground: "#a85a50", top: "#231240", mid: "#8c2438", horizon: "#ff8a3c", low: "#5a2836", stars: 0.35, clouds: 0.9 };
/** Where the tube begins and ends, where the road is inside the crater, and where it goes over it, in metres of the lap. */
const TUBE = { from: 392, to: 506 }, CLIMB = { from: 506, to: 878 }, OVER = { from: 1220, to: 1368 };
/** Here the road goes over the way into the crater, so nothing beside it has a floor to stand on. */
const BRIDGE = { from: 866, to: 928 };
/** The wall at the end of the tube stands straight across the road there. */
const FACE = 54, DOOR = { x: -58, half: 13 };
const RIVER: [number, number][] = [[24, 118], [6, 160], [-34, 214], [-60, 306], [-78, 400], [-40, 560], [-60, 900]], POND: [number, number][] = [[176, 60], [216, 92], [262, 84], [330, 40], [430, -40], [600, -160], [900, -260]];
const lineTo = (x: number, z: number, list: readonly (readonly [number, number])[]) => { let least = Infinity; for (let i = 0; i + 1 < list.length; i++) { const [ax, az] = list[i], bx = list[i + 1][0] - ax, bz = list[i + 1][1] - az, t = Math.max(0, Math.min(1, ((x - ax) * bx + (z - az) * bz) / (bx * bx + bz * bz))); least = Math.min(least, Math.hypot(x - ax - bx * t, z - az - bz * t)); } return least; };
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
const mix = (a: number, b: number, t: number) => a + (b - a) * t, DEG = Math.PI / 180;
/** The angle around the crater, in degrees from 112, where the climb ends, to 472. */
const angle = (x: number, z: number) => { let a = Math.atan2(z - CRATER.y, x - CRATER.x) / DEG; while (a < 112) a += 360; return a; };
const jag = (a: number) => Math.sin(a * 0.21) * 0.5 + Math.sin(a * 0.47 + 2) * 0.3 + Math.sin(a * 0.93 + 1) * 0.2;

interface Shape {
  /** The land everywhere, the crater too. */ high(x: number, z: number): number;
  /** Only the slope around it. */ slope(x: number, z: number): number;
  /** The road that climbs, at its inner and outer edge, or the floor where there is none. */ shelf(a: number): [number, number];
  /** How far the wall stands from the middle, and how high its top is. */ wall(a: number): number; rim(a: number): number;
  /** Is this inside the ring of rock? */ inside(x: number, z: number): boolean;
}
function shapeOf(t: Track): Shape {
  const p = t.paths[0], at: [number, number, number, number][] = [], under: [number, number, number][] = [], climb: [number, number, number][] = [];
  t.paths.forEach((q, n) => { for (let i = 0; i < q.n; i += 2) {
    const s = i * q.step; if (!n && s > TUBE.from + 2 && s < TUBE.to) under.push([q.x[i], q.y[i], q.z[i]]);
    if (!n && ((s > TUBE.from && s < CLIMB.to) || (s > OVER.from && s < OVER.to))) continue;
    const wide = q.half[i] + Math.max(q.left[i], q.right[i]) + (n ? 1 : 0); at.push([q.x[i], q.y[i], Math.min(q.z[i], q.z[(i + 1) % q.n], q.z[(i + q.n - 1) % q.n]) - Math.abs(q.tilt[i]) * wide, wide]);
  } });
  for (let s = 545; s < 866; s += 4) { const w = spot(p, s); climb.push([angle(w.x, w.y), heightAt(p, s, 9.6) - 0.75, heightAt(p, s, -9.6) - 0.75]); }
  const shelf = (a: number): [number, number] => {
    if (a > 472) a -= 360; if (a < climb[0][0]) { const k = ease(124, 113, a), e = climb.at(-1)!, f = ease(168, climb[0][0], a), b = climb[0]; return [mix(mix(FLOOR, b[1], f), e[1], k), mix(mix(FLOOR, b[2], f), e[2], k)]; }
    let i = 0; while (i < climb.length - 2 && climb[i + 1][0] < a) i++; const [a0, l0, h0] = climb[i], [a1, l1, h1] = climb[i + 1], k = Math.max(0, Math.min(1, (a - a0) / (a1 - a0))); return [mix(l0, l1, k), mix(h0, h1, k)];
  };
  const wall = (a: number) => { if (a > 472) a -= 360; const own = 73.5 + jag(a) * 1.2; if (a < 131) return mix(own, FACE / Math.sin(131 * DEG), ease(120, 131, a)); if (a <= 150) return FACE / Math.sin(a * DEG); return mix(FACE / Math.sin(150 * DEG), own, ease(150, 166, a)); };
  // Roads that go through the edge, and how high they are there.
  const doors: [number, number, number, number][] = []; for (const [from, to] of [[CLIMB.to - 60, CLIMB.to + 50], [OVER.from - 30, OVER.from + 60], [OVER.to - 60, OVER.to + 30]]) for (let s = from; s < to; s += 3) { const w = spot(p, s); doors.push([w.x, w.y, heightAt(p, s, 0), s]); }
  const cap = (x: number, z: number) => { let top = Infinity; for (const [a, b, h] of doors) { const f = Math.max(0, Math.hypot(a - x, b - z) - 13); if (f < 26) top = Math.min(top, h - 1.7 + f * 1.7); } return top; };
  const slope = (x: number, z: number): number => {
    let sum = 0, w = 0, free = Infinity, top = Infinity;
    for (const [a, b, h, wide] of at) { const d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)), f = d - wide, e = d > 3 ? d : 3, k = 1 / (e * e * e); sum += h * k; w += k; if (f < free) free = f; if (f < 24) top = Math.min(top, h - 0.6 + Math.max(0, f - 8) * 0.9); }
    const d = Math.hypot(x - CRATER.x, z - CRATER.y), cone = 1.4 + 22 * Math.max(0, 1 - Math.max(0, d - 80) / 150) ** 1.7, room = ease(8, 46, free);
    let y = mix(sum / w - 0.8, cone + 2.2 * Math.sin(x * 0.03 + 1) * Math.cos(z * 0.026) + 1.2 * Math.sin(x * 0.08 + z * 0.06) + 0.8, room) + ease(80, 260, free) * 12 * (d > 200 ? 1 : 0);
    if (top < y) y = top; let over = -Infinity; for (const [a, b, h] of under) { const q = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)); if (q < 24) over = Math.max(over, h + 10 - Math.max(0, q - 11) * 0.5); }
    if (over > y) y = Math.min(over, Math.max(y, top)); y = Math.min(y, cap(x, z));
    const river = Math.min(lineTo(x, z, RIVER) - 1, lineTo(x, z, POND) - 13); return LAVA - 2.6 + (Math.max(y, LAVA + 1.2) - LAVA + 2.6) * ease(5, 15, river + Math.sin(x * 0.13 + z * 0.1) * 1.6);
  };
  const rim = (a: number) => { const g = a > 472 ? a - 360 : a, W = wall(g) + 5, x = CRATER.x + Math.cos(g * DEG) * W, z = CRATER.y + Math.sin(g * DEG) * W, crown = ease(236, 268, g) * ease(388, 350, g); return Math.min(24 + jag(g * 1.3) * 3.4 + crown * (24 + 13 * jag(g * 2.1 + 4)), g > 126 && g < 158 ? 12.4 : 99, cap(x, z)); };
  const inside = (x: number, z: number) => Math.hypot(x - CRATER.x, z - CRATER.y) < wall(angle(x, z)) + 4;
  const high = (x: number, z: number): number => {
    const d = Math.hypot(x - CRATER.x, z - CRATER.y); if (d > 125) return slope(x, z); const a = angle(x, z), W = wall(a); if (d > W + 4) return Math.min(slope(x, z), rim(a)); const [low, out] = shelf(a);
    return d < 43 ? LAVA - 2 : d < 47 ? mix(LAVA - 2, low, (d - 43) / 4) : mix(low, out, Math.min(1, (d - 47) / 21));
  };
  return { high, slope, shelf, wall, rim, inside };
}

function* build(y: Yard, land: Shape): Steps {
  const { kit: k, rnd, main, t } = y, c = paper().cells, P = paper().sponsors, own = S(), { high } = land; k.thinShadow = true;
  // What glows lights up everything around it.
  yield; for (let i = 0; i < 26; i++) { const a = (i / 26) * 6.283; y.light.add(CRATER.x + Math.cos(a) * 41, LAVA + 3, CRATER.y + Math.sin(a) * 41, "#ff6a1f", 1.5, 21); if (i % 3 === 0) y.light.add(CRATER.x + Math.cos(a) * 62, 20, CRATER.y + Math.sin(a) * 62, "#ff8a4a", 0.7, 26); }
  yield; for (const list of [RIVER, POND]) for (let i = 0; i + 1 < list.length; i++) { const [ax, az] = list[i], [bx, bz] = list[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 13); if (Math.abs(ax) > 450 || az > 420) continue; for (let j = 0; j < n; j++) y.light.add(mix(ax, bx, j / n), LAVA + 2.5, mix(az, bz, j / n), "#ff6a1f", 1.5, 19); }

  // The land. In front of the tube there is none, and in the crater the rock has a shape of its own.
  const mouth = (x: number, z: number) => { const w = y.at(TUBE.from, 0), a = (x - w.x) * Math.cos(w.turn) + (z - w.z) * Math.sin(w.turn), b = -(x - w.x) * Math.sin(w.turn) + (z - w.z) * Math.cos(w.turn); return a > -6 && a < 33 && Math.abs(b) < 14; };
  const ash = rgb("#5e5068"), dark = rgb("#3d3048"), warm = rgb("#7a5a62"), color = (x: number, h: number, z: number, steep: number): RGB => { const a = Math.min(1, steep * 3.2), b = Math.max(0, Math.min(1, 0.5 + 0.5 * Math.sin(x * 0.034 + z * 0.023 + h * 0.12))); return [0, 1, 2].map((i) => mix(mix(ash[i], warm[i], b * 0.7), dark[i], a)) as unknown as RGB; };
  yield; y.extra.push(...yield* landOf({ xs: lines(-330, 480, 9, 420), zs: lines(-170, 400, 9, 420), high: land.slope, hole: (x, z) => land.inside(x, z) || mouth(x, z), color, style: 1, light: y.light }));
  if (!software) for (const m of y.extra) (m as THREE.Mesh).material = rock(LAVA);
  yield; y.extra.push(lava());
  yield; yield* crater(y, land); yield; monster(y); yield; pipe(y, land);

  yield; chute(y, land, 263); yield; chute(y, land, 347); fall(y, 23, high(23, 100) + 1, 107, 13, 0, 7); fall(y, 168, high(158, 58) + 2, 62, 16, -Math.PI / 2, 8);
  yield; const chimneys = camp(y, high); yield; digger(y, 430, 64, high); yield; carts(y, high); yield; spa(y, high);

  // On Max something huge stands over each straight, and the road is made of what the volcano left behind. Boards and lamps make room for it.
  const huge = !software, room = (s: number) => huge && ((s > WAVE.from - 8 && s < WAVE.to + 6) || (s > SPAN - 24 && s < SPAN + 16));
  if (huge) { yield; wave(y, FAR_ONES); yield; const pours = span(y, LAVA); for (const q of pours) fall(y, q.x, q.y, q.z, 7, Math.atan2(Math.cos(q.a), -Math.sin(q.a)), 10, "vec3(.85, .55, .4)"); y.extra.push(crusted(y, TUBE, FAR_ONES, pours)); }

  // Stands, boards and lamps.
  const beam = "#6a4c5c"; yield; y.stand(-48, 1, 60, { rows: 7, roof: "#ff5a2f", board: c.start, color: beam }); yield; y.stand(26, -1, 48, { rows: 6, roof: GOLD, color: beam }); yield; if (!huge) y.stand(-120, -1, 36, { rows: 6, roof: "#3fb8b0", color: beam }); yield; y.stand(1052, -1, 48, { rows: 7, roof: "#3fb8b0", color: beam }); yield; y.stand(1538, 1, 36, { rows: 6, roof: GOLD, color: beam }); yield; y.stand(222, -1, 24, { rows: 6, roof: GOLD, color: beam }); yield; y.stand(330, -1, 36, { rows: 6, roof: "#ff5a2f", color: beam }); yield; y.stand(1900, -1, 36, { rows: 6, roof: "#ff5a2f", color: beam });
  yield; for (let s = 16, n = 0; s < main.length; s += 40, n++) { if ((s > TUBE.from - 22 && s < TUBE.to + 24) || (s > OVER.from - 4 && s < OVER.to) || (s > BRIDGE.from && s < BRIDGE.to) || room(s)) continue; y.post(s, s > CLIMB.from && s < CLIMB.to ? -1 : n % 2 ? 1 : -1, "#ffe0b4", { pole: "#5a4458", power: 1.7, reach: 19 }); }
  yield; for (const [s, side] of [[188, -1], [1664, -1], [1520, 1], [1880, -1]] as const) y.brake(s, side); for (const m of [100, 50] as const) y.sign(992 - m * 0.62, -1, c[String(m)], { w: 1.25, h: 1.25, up: 1.5, glow: 0.45, off: 0.7 }); // the board of 150 would stand on the bridge
  yield; y.arch(330, own.days, { high: 7.4, color: "#4a3650", lamp: "#ffd9a0", tall: 2 }); y.arch(1400, c.juice, { high: 7.4, color: "#4a3650", lamp: "#ffd9a0" }); y.arch(huge ? 2118 : 2075, own.floor, { high: 7.4, color: "#4a3650", lamp: "#ffd9a0", tall: 1.9 }); y.arch(1186, own.gap, { high: 7.8, color: "#4a3650", lamp: "#ffd9a0" });
  y.way(1, own.slag, { color: GOLD, at: 40, high: 5, glow: 1.3 });
  yield; for (const [s, side, cell] of [[84, 1, own.swim], [66, -1, c.nope], [120, -1, own.toast], [250, 1, c.soup], [366, 1, c.snore], [935, 1, own.spa], [970, -1, c.volt], [1130, -1, c.bzzt], [1440, -1, own.swim], [1465, 1, c.crumble], [1640, 1, own.dig], [1705, -1, c.flare], [1790, -1, c.moo], [1846, 1, own.dig], [2052, -1, c.heist], [2110, 1, own.ice]] as const) if (!room(s)) y.sign(s, side, cell, { w: 6.6, up: 1.6, off: 2, glow: 0.7, pole: beam });
  yield; bones(y, 1962, high);
  // Fires on both sides of the edge where everybody leaps, and of the place where they land.
  for (const [s, size] of [[1277, 1.3], [1257, 1], [1237, 0.8], [1312, 1.1]] as const) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side) + 1)); k.put(q.x, q.y, q.z, 0, size); k.round(0, -1.4, 0, [[0.5, 0], [0.4, 3.4], [1.1, 4.3], [0.8, 4.4]], 7, { color: "#3a2c44" }); if (software) k.round(0, 2.7, 0, [[0.8, 0], [1, 0.7], [0.4, 2], [0, 3]], 6, { color: "#ff9a2c", glow: 1.45 }, { smooth: false }); if (software) k.round(0, 2.8, 0, [[0.5, 0], [0.55, 0.6], [0, 2]], 5, { color: "#ffb52e", glow: 2.2 }, { smooth: false }); y.lamp(q.x, q.y + 4, q.z, "#ff9a4a", { size: 3 * size, power: 1.7, reach: 17, bright: 0.5, floor: q.y }); }
  if (!software) { const fire = new Puffs(), roll = dice(9); for (const [s, size] of [[1277, 1.3], [1257, 1], [1237, 0.8], [1312, 1.1]] as const) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side) + 1)), foot = q.y + 2.8 * size; for (let n = 0; n < 16; n++) fire.add([q.x + (roll() - 0.5) * size, foot, q.z + (roll() - 0.5) * size], [(roll() - 0.5) * 0.9, (2.4 + roll() * 2) * size, (roll() - 0.5) * 0.9], { life: 0.7 + roll() * 0.5, from: roll(), size: (n % 3 ? 1.3 : 0.8) * size, grow: 0.25, color: n % 3 ? "#ff6a14" : "#ffd050", alpha: 0.95 }); } y.extra.push(fire.mesh()); }
  // Beside the start the river comes down over a step of pillars.
  yield; { const z = 268, h = 15; for (const [x, n, r, up] of [[-68, 13, 3.4, h + 4], [-36, 13, 3.2, h + 7], [-52, 7, 3.6, h - 1.2], [-86, 7, 2.6, 9], [-20, 7, 2.4, 8]] as const) { pillars(k, rnd, x, LAVA - 1, z - (x === -52 ? 6 : 1), n, r, up); y.taken.push({ x, z, r: r * 3.6 }); } k.put(-52, h - 0.6, z - 4); k.quad([-4.6, 0, 6.6], [4.6, 0, 6.6], [4.6, 0.3, -8], [-4.6, 0.3, -8], { color: "#ff9a2c", glow: 1.45 }); fall(y, -52, h - 0.4, z + 2.6, 9.4, 0, 4); }
  // Bulbs on posts where the wall is gone: you see from far where the road ends.
  yield; for (let s = 1564, n = 0; s < 1664; s += 4, n++) { const i = Math.round(s / main.step); if (!main.leftOpen[i]) continue; const q = y.at(s, -y.wall(s, -1) + 0.05); k.put(q.x, q.y, q.z); k.pole(0, -0.3, 0, 0.09, 0.9, { color: "#fff3dc" }, 5); k.round(0, 0.56, 0, [[0, 0], [0.25, 0.2], [0.25, 0.3], [0, 0.5]], 6, { color: n % 2 ? "#fff0c0" : "#5ce0ff", glow: 3.4 }); if (n % 2) y.light.add(q.x, q.y + 1, q.z, "#ffe0b0", 1, 8); }
  // People with a marshmallow on a stick, at the river.
  yield; for (let i = 0; i < 70; i++) { const z = 232 + rnd() * 110, e = rnd() < 0.5 ? -1 : 1, mid = mix(-40, -72, (z - 220) / 120), x = mid + e * (15 + rnd() * 5), h = high(x, z); if (h < LAVA + 1.6 || y.free(x, z) < 1.5) continue; y.people.add(x, h, z, 1); if (i % 3 === 0) { k.put(x, h, z); k.beam([0, 0.8, 0.3], [-e * 2.6, 1.5, 0.3], 0.08, { color: "#7a5236" }); k.box(-e * 2.7, 1.4, 0.3, 0.42, 0.36, 0.42, { color: "#fff6ee", glow: 0.4 }); } }
  yield; for (const [s, a, b, cell] of [[-104, "#ff7ab4", "#8a2a5a", own.toast], [-94, "#8fe6ff", "#2a5a8a", own.ice], [92, "#ff7ab4", "#8a2a5a", own.toast], [102, GOLD, "#8a3a1f", c.soup]] as const) { const q = y.at(s, y.wall(s, 1) + 6); if (y.free(q.x, q.z) < 3) continue; stall(k, q.x, high(q.x, q.z), q.z, q.turn + Math.PI, a, b, cell); y.taken.push({ x: q.x, z: q.z, r: 3.5 }); const f = y.at(s, y.wall(s, 1) + 3.4); y.light.add(f.x, f.y + 2.4, f.z, "#ffcf80", 1.6, 10); for (let n = 0; n < 4; n++) { const g = y.at(s + (rnd() - 0.5) * 7, y.wall(s, 1) + 2 + rnd() * 1.6); y.people.add(g.x, high(g.x, g.z), g.z, 1); } }

  // Pillars of basalt beside the road, small near it and higher further away, stones, burnt trees and glowing cracks.
  const clear = (x: number, z: number, r: number) => y.free(x, z) > r && !land.inside(x, z) && !mouth(x, z) && high(x, z) > LAVA + 1.4 && !y.taken.some((o) => Math.hypot(o.x - x, o.z - z) < o.r + r);
  yield; for (let i = 0; i < 620; i++) { if (!(i & 7)) yield; const s = rnd() * main.length, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 3 + rnd() ** 1.7 * 60)), f = y.free(q.x, q.z), kind = rnd(); if (!clear(q.x, q.z, 2.6)) continue; const h = high(q.x, q.z);
    if (kind < 0.34 && f > 5) pillars(k, rnd, q.x, h, q.z, 3 + Math.floor(rnd() * 5), Math.min(1.9, 0.7 + f * 0.05), 2 + Math.min(17, f * 0.42) * (0.5 + rnd() * 0.7)); else if (kind < 0.62) stone(k, rnd, q.x, h - 0.1, q.z, 0.4 + rnd() * Math.min(2.6, f * 0.3), ROCK[i % 5]); else if (kind < 0.8) burnt(k, rnd, q.x, h, q.z); else if (f > 3.4) crack(y, q.x, h, q.z); }
  yield; horizon(y); yield; smoke(y, high); embers(y);
  if (!software) { yield; miners(y, high); life(y, chimneys); drift(y, ["#9a849c", "#6a5470", "#c4aab8", "#ff9a3a", "#7a6480"], { many: 110, size: 0.07, fall: -0.45, along: 1.8 }); }
}

/** One floor of lava below everything: it shows wherever the land is lower. Dark plates that drift, with light between them. */
function lava(): THREE.Mesh {
  const g = new THREE.PlaneGeometry(2400, 2400); g.rotateX(-Math.PI / 2); const m = new THREE.ShaderMaterial({ fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: "varying vec2 q;\n#include <fog_pars_vertex>\nvoid main() { vec4 w = modelMatrix * vec4(position, 1.); q = w.xz; vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: `varying vec2 q; uniform float time; uniform sampler2D noise;\n#include <fog_pars_fragment>
      void main() { vec2 p = q + vec2(time * .35, time * .5), w = (texture2D(noise, p * .011).rg - .5) * 9.; vec4 a = texture2D(noise, (p + w) * .021), b = texture2D(noise, (p * vec2(.8, 1.1) - w + time * .4) * .058);
        float d = abs(a.r - .5) + abs(b.g - .5) * .45, far = clamp(length(fwidth(q)) * .25, 0., 1.), seam = 1. - smoothstep(.03, .15, d), hot = smoothstep(.56, .72, a.b + (b.r - .5) * .4), k = mix(max(seam, hot * .85), .55, far * .6);
        vec3 c = mix(vec3(.17, .018, .03), vec3(.95, .13, .015), smoothstep(0., .5, k)); c = mix(c, vec3(1.7, .72, .1), smoothstep(.5, 1., k)); c *= .92 + .12 * sin(time * 1.1 + a.g * 20.);
        gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}` });
  // Plates of black crust that drift and push against each other, with light in the joints. Here and there the crust breaks open into a pool.
  if (!software) m.fragmentShader = `varying vec2 q; uniform float time; uniform sampler2D noise;\n#include <fog_pars_fragment>
      vec2 at2(vec2 p) { p = fract(p * vec2(.1031, .1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p); }
      void main() { vec2 p = q + vec2(time * .35, time * .5), w = (texture2D(noise, p * .011).rg - .5) * 9. + (texture2D(noise, p * .047).rg - .5) * 3.4, u = (p + w) * .15, i = floor(u), f = fract(u);
        float one = 9., two = 9., id = 0.;
        for (int y = -1; y <= 1; y++) for (int x = -1; x <= 1; x++) { vec2 o = vec2(float(x), float(y)), r = at2(i + o), v = o + .5 + .38 * sin(time * .22 + 6.2832 * r) - f; float d = dot(v, v); if (d < one) { two = one; one = d; id = r.x; } else if (d < two) two = d; }
        float edge = sqrt(two) - sqrt(one), far = clamp(length(fwidth(q)) * .2, 0., 1.);
        vec4 a = texture2D(noise, (p + w) * .019), b = texture2D(noise, (p * vec2(.8, 1.1) - w * 2. + time * .6) * .06), fine = texture2D(noise, (p + w * 2.) * .19);
        float broke = smoothstep(.63, .76, a.b + (b.r - .5) * .45), wide = .07 + .16 * smoothstep(.35, .7, a.g), seam = smoothstep(wide, wide * .25, edge + (fine.r - .5) * .09), glow = exp(-edge * 5.);
        float rope = sin(sqrt(one) * 24. + fine.g * 9.) * .5 + .5;
        vec3 c = mix(vec3(.045, .008, .022), vec3(.13, .022, .032), id) * (.7 + .6 * fine.b) * (.75 + .5 * rope);
        c += vec3(.55, .055, .006) * glow * (.6 + .4 * b.g);
        c = mix(c, mix(vec3(1.25, .24, .012), vec3(1.9, .85, .12), smoothstep(.35, .75, b.r)), seam);
        c = mix(c, mix(vec3(.9, .1, .008), vec3(2.1, 1.05, .2), smoothstep(.4, .68, b.g * .6 + fine.r * .4)), broke);
        c = mix(c, vec3(.42, .06, .012) + vec3(.6, .3, .03) * broke, far * .7);
        c *= .92 + .12 * sin(time * 1.1 + id * 20.);
        gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}`;
  m.uniforms.time = clock; m.uniforms.noise = noiseUniform; const mesh = new THREE.Mesh(g, m); mesh.position.y = LAVA; mesh.updateMatrix(); mesh.matrixAutoUpdate = false; mesh.renderOrder = 1; return mesh;
}
/** Lava that falls. It begins at x, y, z and comes down in the direction that `turn` looks at. */
function fall(y: Yard, x: number, top: number, z: number, wide: number, turn: number, out = 4, tint = ""): void {
  const tall = top - LAVA, g = new THREE.PlaneGeometry(wide, tall, 6, 12), m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, fog: true, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { out_: { value: out } }]),
    vertexShader: "varying vec2 q; uniform float out_;\n#include <fog_pars_vertex>\nvoid main() { q = vec2(position.x, uv.y); vec3 p = position; p.z += sqrt(max(0., 1. - uv.y)) * out_; p.x *= 1. + (1. - uv.y) * .3; vec4 mvPosition = modelViewMatrix * vec4(p, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}",
    fragmentShader: "varying vec2 q; uniform float time; uniform sampler2D noise;\n#include <fog_pars_fragment>\nvoid main() { float a = texture2D(noise, vec2(q.x * .045, q.y * .22 + time * .12)).r, b = texture2D(noise, vec2(q.x * .12, q.y * .4 + time * .2)).g, k = smoothstep(.36, .66, a * .6 + b * .4); vec3 c = mix(vec3(.75, .07, .015), vec3(1.75, .8, .12), k); gl_FragColor = vec4(c, 1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n#include <fog_fragment>\n}" });
  if (!software) m.fragmentShader = m.fragmentShader.replace("gl_FragColor = vec4(c, 1.);", "float l = texture2D(noise, vec2(q.x * .09 + .3, q.y * .16 + time * .09)).b, side = abs(fract(q.x * .21 + a * .4) - .5); c = mix(c, vec3(.09, .012, .02), smoothstep(.58, .68, l) * .85); c += vec3(.8, .5, .12) * smoothstep(.16, .0, side) * k; gl_FragColor = vec4(c, 1.);");
  if (tint) m.fragmentShader = m.fragmentShader.replace("#include <tonemapping_fragment>", `gl_FragColor.rgb *= ${tint};\n#include <tonemapping_fragment>`);
  m.uniforms.time = clock; m.uniforms.noise = noiseUniform; const mesh = new THREE.Mesh(g, m); mesh.position.set(x, LAVA + tall / 2, z); mesh.rotation.y = -turn; y.extra.push(mesh);
  const way: V3 = [-Math.sin(turn), 0, Math.cos(turn)]; for (let h = LAVA + 3; h < top; h += 7) y.light.add(x + way[0] * 5, h, z + way[2] * 5, "#ff7a2a", 1.6, 20); y.glows.push({ x: x + way[0] * out, y: LAVA + 1, z: z + way[2] * out, color: "#ff7a2a", size: wide * 0.9, power: 0.35, floor: LAVA });
}

/** The inside of the volcano: steps of rock up to the edge, the shelf below the road, and the cliff down to the lake. */
function* crater(y: Yard, land: Shape): Steps {
  const { kit: k } = y, { x: X, y: Z } = CRATER, steps: number[] = []; for (let a = 112; a < 472; a += 5) { steps.push(a); if (a === 127) steps.push(131); if (a === 142) steps.push(144); } steps.splice(steps.indexOf(132), 1); steps.push(472);
  const lines_ = steps.map((a, i) => {
    const [low, out] = land.shelf(a), W = land.wall(a), top = Math.max(land.rim(a), out + 1), H = top - out, w = 0.5 * Math.sin(i * 12.9), g = a * DEG, wide = 12 + Math.max(0, top - 22) * 0.8, foot = land.slope(X + Math.cos(g) * (W + wide), Z + Math.sin(g) * (W + wide)) - 1.2;
    const line: [number, number][] = [[43, LAVA - 1.5], [44.6 + w, mix(LAVA, low, 0.45)], [45.6 + w, mix(LAVA, low, 0.5)], [47.2, low], [68.6, out], [W, out], [W + 0.7, out + H * 0.34], [W + 1.9 + w, out + H * 0.37], [W + 2.6 + w, out + H * 0.7], [W + 3.7, out + H * 0.73], [W + 4.6, top], [W + 7.5, top - 0.4 - H * 0.03], [W + wide, foot]];
    return line.map(([d, h]): V3 => [Math.cos(g) * d, h, Math.sin(g) * d]);
  });
  // On Max the walls are one rough face of rock, cut by gullies. The road's shelf stays exact, and the rock only goes back, so what hangs before it stays in sight.
  const rough: V3[][] = [];
  if (!software) {
    const grid = rough, from: number[] = [], rows: [number, number][] = []; for (let j = 0; j < 13; j++) { rows.push([j, 0]); if (j >= 5 && j < 12) rows.push([j, 1 / 3], [j, 2 / 3]); }
    for (let i = 0; i + 1 < steps.length; i++) for (let e = 0; e < 4; e++) { if (e === 0 && i) continue; const u = e / 3, deg = mix(steps[i], steps[i + 1], u), g = deg * DEG; from.push(i);
      grid.push(rows.map(([j, f]): V3 => { const p = (n: number): number => mix(mix(lines_[i][j][n], lines_[i][Math.min(12, j + 1)][n], f), mix(lines_[i + 1][j][n], lines_[i + 1][Math.min(12, j + 1)][n], f), u), x = p(0), h = p(1), z = p(2);
        const wallish = j > 5 || (j === 5 && f > 0), gully = Math.max(0, Math.sin(deg * 0.52 + Math.sin(h * 0.21 + deg * 0.05) * 1.4)) ** 3, lump = Math.sin(deg * 1.9 + h * 0.9) * Math.sin(deg * 0.77 - h * 0.53);
        const out = wallish ? gully * 2.2 + (lump + 1) * 0.55 : j === 1 || j === 2 ? lump * 0.5 : 0; return [X + x + Math.cos(g) * out, h + (wallish && j < 12 ? lump * 0.35 : 0), Z + z + Math.sin(g) * out]; })); }
    yield; const stone_ = [rgb("#4a3a52"), rgb("#55405a"), rgb("#6a5266")];
    y.extra.push(cliff(grid, (i, n) => { const j = rows[n][0]; return j === 3 || j === 4 ? rgb("#6a5464") : stone_[j === 7 || j === 9 || j === 10 ? 2 : (i >> 2) & 1]; }, y.light, LAVA, (i, n) => { const s = steps[from[i + 1]], j = rows[n][0]; return !(s >= 131 && steps[from[i + 1] + 1] <= 144 && j >= 5 && j < 10); }));
  }
  for (let i = 0; i + 1 < steps.length; i++) { if (!(i & 7)) yield; if (i % 7 === 3 && !software && !(steps[i] >= 131 && steps[i + 1] <= 144)) run(y, rough[i * 3 + 1], rough[i * 3 + 2], (steps[i] + 2.5) * DEG, 5 + (i % 3), i); const a = lines_[i], b = lines_[i + 1], hole = steps[i] >= 131 && steps[i + 1] <= 144; k.put(X + a[5][0], 0, Z + a[5][2]); const o = (v: V3): V3 => [v[0] - a[5][0], v[1], v[2] - a[5][2]];
    // Here and there something hot runs down, on both sides.
    if (i % 7 === 3 && !hole && software) { const u = (j: number) => 0.5 + 0.22 * Math.sin(j * 1.9 + i), P = (j: number, e: number): V3 => { const w = u(j) + e * (0.05 + 0.03 * j / 4), v = o(a[j]), n = o(b[j]), g = ((steps[i] + 2.5) * DEG), out = j > 9 ? 0.12 : -0.2; return [mix(v[0], n[0], w) + Math.cos(g) * out, mix(v[1], n[1], w) + 0.16, mix(v[2], n[2], w) + Math.sin(g) * out]; }; for (let j = 5 + (i % 3); j + 1 < a.length; j++) k.quad(P(j, -1), P(j, 1), P(j + 1, 1), P(j + 1, -1), { color: "#ff9a2c", glow: 1.45 }); const [lx, ly, lz] = [X + a[8][0] * 0.94, a[8][1], Z + a[8][2] * 0.94]; y.light.add(lx, ly, lz, "#ff6a1f", 1.1, 15); }
    if (software) for (let j = 0; j + 1 < a.length; j++) { if (hole && j >= 5 && j < 10) continue; const flat = j === 2 || j === 4 || j === 7 || j === 9 || j === 10; k.quad(o(a[j]), o(b[j]), o(b[j + 1]), o(a[j + 1]), { color: j === 3 || j === 4 ? "#6a5464" : flat ? TOP : ROCK[(i * 3 + j) % 5], foot: flat ? 1 : 0.8 }); } }
}

/** Lava that finds its way down the wall between two lines of the rock: it winds, gets wide and thin, and hangs a hand in front of the stone. */
function run(y: Yard, left: readonly V3[], right: readonly V3[], g: number, from: number, i: number): void {
  const { kit: k } = y, rows = left.map((v, j) => j).filter((j) => j >= 5 && j < left.length - 2).slice(Math.max(0, (from - 5) * 3)), c = Math.cos(g) * 0.3, s = Math.sin(g) * 0.3;
  const at = (n: number, e: number): V3 => { const j = rows[n], mid = 0.5 + 0.38 * Math.sin(n * 0.83 + i) + 0.1 * Math.sin(n * 2.3), wide = (0.055 + 0.04 * Math.sin(n * 1.7 + i * 2)) * (n < 2 ? 2.6 : 1) * Math.min(1, (rows.length - 1 - n) / 5), u = mid + e * wide; return [mix(left[j][0], right[j][0], u) - c, mix(left[j][1], right[j][1], u) + 0.2, mix(left[j][2], right[j][2], u) - s]; };
  if (rows.length < 3) return; const [ox, , oz] = at(0, 0), o = (v: V3): V3 => [v[0] - ox, v[1], v[2] - oz]; k.put(ox, 0, oz);
  for (let n = 0; n + 1 < rows.length; n++) { const q = [o(at(n, -1)), o(at(n, 1)), o(at(n + 1, 1)), o(at(n + 1, -1))] as const; k.quad(q[0], q[1], q[2], q[3], { color: n % 3 ? "#e03c08" : "#ff7a1c", glow: 0.85 }); }
  for (const n of [1, rows.length >> 1]) { const [x, h, z] = at(n, 0); y.light.add(x - c * 4, h, z - s * 4, "#ff6a1f", 1.1, 14); }
}

/** The lava tube: rough walls with cracks that glow, a door of rock at each end, and lamps for who does not trust it. */
function pipe(y: Yard, land: Shape): void {
  const { kit: k, main } = y, own = S(), half = (s: number) => y.wall(s, 1) + 1.1, wob = (n: number) => Math.sin(n * 12.9898) * 0.5;
  // The feet of the walls come in under the road, or you see the lava below through the gap beside it.
  const feet = (l: [number, number][]): [number, number][] => [[l[0][0] - 2.4, -1.1], ...l, [l.at(-1)![0] + 2.4, -1.1]];
  if (software) sweep(k, main, TUBE.from, TUBE.to, 4.2, (s, p) => feet(bow(half(s), 8, 10, -0.9, 0.8).map(([a, b], i) => (p < 0.01 || p > 0.99 ? [a, b] : [a * (1 + 0.06 * wob(i + Math.round(s))), b + 0.4 * wob(i * 3 + Math.round(s) * 2)]))), (i, j) => ({ color: ["#6a4a5e", "#7a5468", "#5c4054", "#855c6c"][(i * 3 + j * 5) % 4] }));
  if (!software) {
    const many = 52, step = (TUBE.to - TUBE.from) / many, rings = Array.from({ length: many + 1 }, (_, i) => { const s = TUBE.from + i * step, w = spot(main, s), base = heightAt(main, s, 0), end = i === 0 || i === many;
      return feet(bow(half(s), 8, 28, -0.9, 0.8).map(([a, b], j): [number, number] => { const g = end ? 0 : Math.sin(s * 0.23 + j * 0.9) * 0.045 + Math.sin(s * 0.61 - j * 0.47) * 0.028 + Math.max(0, Math.sin(j * 1.5 + Math.sin(s * 0.11) * 1.6)) * 0.035; return [a * (1 + g), b * (1 + g * 1.3)]; })).map(([lat, up]): V3 => [w.x - Math.sin(w.a) * lat, base + up, w.y + Math.cos(w.a) * lat]); });
    y.extra.push(bore(rings, step));
    // Drops of rock that stayed hanging when the river ran out, some still warm at the tip.
    const drip = dice(23); for (let i = 0; i < 46; i++) { const s = TUBE.from + 5 + drip() * (TUBE.to - TUBE.from - 10), g = 0.85 + drip() * 1.45, long = 0.5 + drip() * 1.1, q = y.at(s, Math.cos(g) * (half(s) - 0.25)), top = -0.9 + Math.sin(g) ** 0.8 * 8.9; k.put(q.x, q.y + top, q.z); k.round(0, -long, 0, [[0, 0], [0.1, long * 0.45], [0.3, long + 0.2]], 5, { color: "#4a2638" }); if (i % 3 === 0) k.ball(0, -long, 0, 0.09, { color: "#ff9a2c", glow: 2.4 }, 1.4, 0); }
  }
  if (software) for (let n = 0; n < 13; n++) { let s = TUBE.from + 5 + n * 7.7, g = 0.35 + 2.4 * ((n * 0.618) % 1), was: V3 | null = null; for (let i = 0; i < 6; i++) { const r = half(s) - 0.35, w = y.at(s, 0), p: V3 = [w.x - Math.sin(w.turn) * Math.cos(g) * r, w.y + Math.sin(g) ** 0.8 * 7.55, w.z + Math.cos(w.turn) * Math.cos(g) * r]; if (was) { k.put(...was); k.beam([0, 0, 0], [p[0] - was[0], p[1] - was[1], p[2] - was[2]], 0.34 - i * 0.04, { color: "#ff9a2c", glow: 1.45 }); } else y.light.add(p[0], p[1] - 1, p[2], "#ff6a1f", 1.3, 9); was = p; s += 1.3 + wob(n * 5 + i); g = Math.max(0.2, Math.min(2.95, g + 0.16 * Math.sin(n * 7.1 + i * 2.6))); } }
  for (let s = TUBE.from + 6, i = 0; s < TUBE.to - 3; s += 11, i++) { const e = i % 2 ? 1 : -1, q = y.at(s, e * (half(s) - 1.6), 5.4); k.put(q.x, q.y, q.z, q.turn); k.ball(0, 0, 0, 0.34, { color: "#ffe2b0", glow: 3.6 }, 1, 0); k.beam([0, 0.2, 0], [0, 1.4, e * 0.7], 0.12, { color: "#2a2030" }); y.lamp(q.x, q.y, q.z, "#ffb46a", { size: 1.6, power: 1.9, reach: 17, bright: 0.45, floor: q.y - 5.4 }); }
  // The door outside.
  const q = y.at(TUBE.from, 0), r = half(TUBE.from), inn = bow(r, 8, 10, -1, 0.8), out = bow(r + 9, 15.5, 10, -4, 0.62); k.put(q.x, q.y, q.z, q.turn);
  const x = (j: number) => -1.6 + (j % 2) * 1.5, f = (v: readonly [number, number], d: number): V3 => [d, v[1], v[0]];
  if (!software) { // A mound of rock with knobs, instead of flat slabs.
    const grid = Array.from({ length: 21 }, (_, i) => { const u = i / 2, j = Math.floor(u), t = u - j, J = Math.min(10, j + 1), a = [mix(inn[j][0], inn[J][0], t), mix(inn[j][1], inn[J][1], t)] as const, b = [mix(out[j][0], out[J][0], t), mix(out[j][1], out[J][1], t)] as const, far = mix(x(j), x(J), t);
      return ([[0, 0], [0.33, 1], [0.66, 1], [1, 0.6]] as const).map(([v, r]): V3 => { const n = Math.sin(i * 2.3 + v * 7) * r, m = Math.sin(i * 1.3 + v * 13 + 2) * r; return k.world(far * v - Math.abs(n) * 1.3, mix(a[1], b[1], v) + m * 0.7, mix(a[0], b[0], v) * (1 + m * 0.02)); })
        .concat([0.5, 1].map((v): V3 => k.world(mix(far, 41, v), b[1] - 4.5 * v + Math.sin(i * 1.9 + v * 5) * 1.4 * (1 - v * 0.6), b[0] * (1 - 0.04 * v)))); }).reverse();
    y.extra.push(cliff(grid, (i, j) => rgb(j > 2 && i % 4 < 2 ? TOP : ROCK[(i >> 2) % 3]), y.light, LAVA));
  }
  if (software) for (let j = 0; j < 10; j++) { k.quad(f(inn[j + 1], 0), f(inn[j], 0), f(out[j], x(j)), f(out[j + 1], x(j + 1)), { color: ROCK[(j * 2) % 5], foot: 0.85 }); k.quad(f(out[j + 1], x(j + 1)), f(out[j], x(j)), [41, out[j][1] - 4.5, out[j][0] * 0.96], [41, out[j + 1][1] - 4.5, out[j + 1][0] * 0.96], { color: j % 2 ? TOP : ROCK[1] }); }
  for (let j = 0; j < 10; j++) k.beam([-0.25, inn[j][1], inn[j][0]], [-0.25, inn[j + 1]?.[1] ?? inn[j][1], inn[j + 1]?.[0] ?? inn[j][0]], 0.4, { color: "#ff9a2c", glow: 1.45 });
  k.box(-2.1, 9.6, 0, 0.3, 2.9, 11.2, { color: "#2a1420", foot: 1 }, { under: true }); k.quad([-2.28, 9.75, -5.4], [-2.28, 9.75, 5.4], [-2.28, 12.35, 5.4], [-2.28, 12.35, -5.4], { color: "#ffffff", cell: own.tube, glow: 1.2 }); { const [a, b, d] = k.world(-4, 9, 0); y.lamp(a, b, d, "#ffb46a", { size: 3, power: 2, reach: 22, bright: 0.4, floor: q.y }); }
  // And the one in the crater: a flat wall across the road.
  { const w = y.at(TUBE.to, 0), h = 12.4, side = DOOR.half, arch = bow(half(TUBE.to), 8, 10, -1, 0.8), floor = land.high(DOOR.x, FACE - 1) - w.y; k.put(DOOR.x, w.y, FACE, -Math.PI / 2); const edge = arch.map(([a, b]): [number, number] => { const n = Math.max(Math.abs(a) / side, Math.max(0, b) / (h - w.y), 0.01); return [a / n, b < 0 ? b : b / n]; }); if (software) for (let j = 0; j < 10; j++) k.quad([0, edge[j][1], edge[j][0]], [0, arch[j][1], arch[j][0]], [0, arch[j + 1][1], arch[j + 1][0]], [0, edge[j + 1][1], edge[j + 1][0]], { color: ROCK[j % 5] });
    else y.extra.push(cliff([0, 0.5, 1].map((v) => edge.map((e, j): V3 => k.world(v === 0.5 ? Math.sin(j * 2.6) * 0.9 : 0, mix(e[1], arch[j][1], v), mix(e[0], arch[j][0], v)))), () => rgb(ROCK[1]), y.light, LAVA));
    // The step from below the road up to the floor of the crater.
    k.quad([0, -3.5, -side], [0, -3.5, side], [0, floor, side], [0, floor, -side], { color: ROCK[0] }); }
}

/** Somebody lives in the lake, and is a fan. */
function monster(y: Yard): void {
  const m = new Kit(y.light, true), own = S(), at = { x: 19, z: -23 }, skin = ["#5c4660", "#6e5268", "#4e3b56"], glow: Paint = { color: "#ff8a2a", glow: 2 }; m.put(0, 0, 0);
  // It looks along +z.
  m.round(0, -4, 0, [[10.5, 0], [10, 5], [8.6, 10], [9, 13], [8.2, 18], [5.4, 22], [0, 23.4]], software ? 11 : 22, (j, i) => ((i * 5 + j * 3) % 13 === 0 && j < 5 ? { color: "#ff7a22", glow: 1.5 } : { color: skin[software ? (i + j * 2) % 3 : 0], foot: 0.9 }), { smooth: !software });
  for (const e of [-1, 1]) { m.ball(e * 3.5, 12.6, 6.6, 2.3, { color: "#fff3c4", glow: 1.3 }, 1.1, 1); m.ball(e * 3.3 , 12.4, 8.5, 1, { color: "#2a1020" }, 1.2, 1); m.beam([e * 1.2, 15.4, 7.6], [e * 6, 16.2, 6.4], 1.2, { color: skin[2] }); }
  m.quad([-4, 7.4, 8.1], [4, 7.4, 8.1], [5, 9.6, 7.9], [-5, 9.6, 7.9], { color: "#ffb52e", glow: 1.8 }); for (const x of [-3, -1, 1, 3]) m.box(x, 8.7, 8.1, 1.1, 1, 0.5, { color: "#f4e6dc" });
  // A miner lost this helmet. It has not dared to ask for it back.
  m.round(0, 16.6, 0, [[8.6, 0], [8.4, 0.7], [6.6, 1], [6, 4.4], [3.6, 6.6], [0, 7.4]], 14, { color: "#ffc72e", glow: 0.15 }); m.round(0, 18.6, 6.2, [[0, 0], [1.3, 0.2], [1.3, 2.2], [0, 2.4]], 8, { color: "#fff6d8", glow: 3 });
  const arm = (line: V3[]) => { tube(m, line, (u) => 2.5 - u * 0.7, 7, (i, j) => ((i + j) % 6 === 0 ? glow : { color: skin[(i + j) % 3] })); const h = line.at(-1)!; m.ball(...h, 2.5, { color: skin[1] }, 1, 1); for (let i = 0; i < 3; i++) m.beam(h, [h[0] + (i - 1) * 1.7, h[1] + 3.6, h[2] + 0.6], 1.1, { color: skin[i] }); };
  arm([[8, 3, 0], [13, 6, 1], [15.5, 12, 2], [14.5, 19, 3]]); arm([[-8, 3, 0], [-12.5, 6, 2], [-14, 11, 4], [-12, 16, 5]]);
  m.pole(-12, 14, 5.6, 0.35, 12, { color: "#7a5236" }, 6); m.box(-12, 23, 5.7, 11, 3.4, 0.4, { color: "#2a1420" }); m.board(-12, 23.2, 5.95, 10.6, 3, own.jump, 0.8);
  const mesh = m.whole(true); mesh.position.set(at.x, LAVA, at.z); const face = -40 * DEG; mesh.rotation.y = 0; y.extra.push(mesh); y.moving.push((time) => { mesh.position.y = LAVA + Math.sin(time * 0.9) * 0.7; mesh.rotation.y = Math.PI / 2 * -1 + face + Math.sin(time * 0.5) * 0.14; });
}

/** Pillars with six sides, as lava makes them when it cools. */
function pillars(k: Kit, rnd: () => number, x: number, y: number, z: number, n: number, r: number, high: number): void {
  const turn = rnd() * 6.3, odd = dice(Math.floor(turn * 1000) + 1); k.put(x, y - 0.6, z, turn); for (let i = 0; i < n; i++) { const a = i ? ((i - 1) % 6) * 1.047 : 0, d = i ? (i > 6 ? 3.46 : 1.76) * r : 0, h = high * (i ? 0.35 + rnd() * 0.55 : 1), c = ROCK[Math.floor(rnd() * 5)], X = Math.cos(a) * d, Z = Math.sin(a) * d;
    if (software) { k.round(X, 0, Z, [[r, 0], [r, h], [0, h + 0.05]], 6, (j) => ({ color: j ? TOP : c, foot: j ? 1 : 0.6 }), { smooth: false }); continue; }
    // On Max each is a bundle of thinner ones of unequal height, like the pipes of an organ, as basalt cracks when it cools.
    for (let m = 0; m < 3; m++) { const b = m * 2.094 + i, R = r * (0.6 - m * 0.04), H = h * (m ? 0.5 + odd() * 0.42 : 1);
      // Warm where the evening sun stands, cool on the other side, and still hot at some feet.
      k.round(X + Math.cos(b) * r * 0.5, 0, Z + Math.sin(b) * r * 0.5, [[R * 1.1, 0], [R, Math.min(1.1, H * 0.2)], [R * 0.96, H - 0.16], [R * 0.66, H], [0, H + 0.12]], 6, (j, f) => { const sun = Math.cos((f + 0.5) * 1.047 - turn - 2.45); return j === 0 && (i + m) % 4 === 0 ? { color: "#b4453a", glow: 0.35 } : j > 1 ? { color: j > 2 ? "#6e5670" : TOP } : { color: sun > 0.4 ? "#84505c" : sun < -0.4 ? "#382c54" : c, foot: j ? 1 : 0.65 }; }, { smooth: false }); } }
}
function burnt(k: Kit, rnd: () => number, x: number, y: number, z: number): void {
  k.put(x, y - 0.2, z, rnd() * 6.3); const h = 3 + rnd() * 2.6, q: Paint = { color: "#2e2233" }; k.pole(0, 0, 0, 0.3, h, q, 5, 0.12); for (let i = 0; i < 4; i++) { const a = i * 1.7 + rnd(), u = h * (0.45 + i * 0.13), l = 1.6 - i * 0.25; k.beam([0, u, 0], [Math.cos(a) * l, u + 1, Math.sin(a) * l], 0.16, q); if (i % 2) k.ball(Math.cos(a) * l, u + 1, Math.sin(a) * l, 0.12, { color: HOT, glow: 3 }, 1, 0); }
}
/** The ground is open here, and something shines through. */
function crack(y: Yard, x: number, h: number, z: number): void {
  const { kit: k, rnd } = y; k.put(x, h, z, rnd() * 6.3); const n = 4; let was: [number, number, number] = [-3, 0, 0]; for (let i = 1; i <= n; i++) { const now: [number, number, number] = [-3 + (i / n) * 6, (rnd() - 0.5) * 1.6, i === n ? 0 : 0.35 + rnd() * 0.3]; k.quad([was[0], 0.22, was[1] + was[2]], [now[0], 0.22, now[1] + now[2]], [now[0], 0.22, now[1] - now[2]], [was[0], 0.22, was[1] - was[2]], { color: "#ff9a2c", glow: 1.45 }); was = now; }
  for (let i = 0; i < 5; i++) k.box((rnd() - 0.5) * 5, -0.3, (rnd() < 0.5 ? -1 : 1) * (1 + rnd() * 0.8), 0.9, 0.6 + rnd() * 0.5, 0.7, { color: ROCK[i] }, { tip: 0.7 }); y.light.add(x, h + 0.9, z, "#ff6a1f", 1.2, 8);
}

/** A gutter of stone that carries lava over the road and into the lake. */
function chute(y: Yard, land: Shape, a: number): void {
  const { kit: k } = y, g = a * DEG, [, out] = land.shelf(a), W = land.wall(a) + 3, h = out + 9.4, c = Math.cos(g), s = Math.sin(g), at = (d: number): [number, number] => [CRATER.x + c * d, CRATER.y + s * d], [x, z] = at(W), long = W - 42;
  // x goes from the wall to the middle.
  k.put(x, 0, z, g + Math.PI); for (let i = 0; i < 6; i++) { const u = (i / 6) * long, v = ((i + 1) / 6) * long, H = h + 1.6 - i * 0.3, G = H - 0.3; k.box((u + v) / 2, H - 2.4, 0, v - u, 1.9, 7 - (i % 2) * 0.5, { color: ROCK[i % 5], foot: 0.8 }, { under: true }); for (const e of [-1, 1]) k.box((u + v) / 2, H - 0.6, e * 3, v - u + 0.1, 1.2 + (i % 2) * 0.3, 1.1, { color: i % 2 ? TOP : ROCK[1] }); k.quad([u, H - 0.1, 2.5], [v, G - 0.1, 2.5], [v, G - 0.1, -2.5], [u, H - 0.1, -2.5], { color: "#ff9a2c", glow: 1.45 }); }
  for (const e of [-1, 1]) k.beam([-1, h - 9, e * 2.6], [12, h - 1, e * 2.6], 1.5, { color: ROCK[2] });
  k.quad([1.2, h, 2.4], [1.2, h, -2.4], [-2.6, Math.min(land.rim(a) - 1, h + 14), -1.5], [-2.6, Math.min(land.rim(a) - 1, h + 14), 1.5], { color: "#ff8a2a", glow: 1.8 }); const [fx, fz] = at(42.4); fall(y, fx, h - 0.4, fz, 5.2, Math.atan2(c, -s), 3); const [lx, lz] = at(58); y.light.add(lx, h - 3.4, lz, "#ff7a2a", 1.2, 13);
}

/** The camp of the miners: sheds, heaps of ore, a drill as high as a church, cranes and a belt over the short way. */
function camp(y: Yard, high: (x: number, z: number) => number): V3[] {
  const chimneys: V3[] = [], { kit: k, rnd } = y, own = S(), wood = ["#a8683e", "#96583a", "#b87a48"], ore = ["#5a4560", "#ffb52e", "#3fd0e0"], ok = (x: number, z: number, r: number) => y.free(x, z) > r + 0.8 && high(x, z) > LAVA + 1.5 && y.taken.every((o) => Math.hypot(o.x - x, o.z - z) > o.r + r);
  // Sheds with light in them, that look at the road.
  const w = y.t.paths[1], list: [number, number, number][] = []; for (let s = 1690; s < 1880; s += 15) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side) + 9)); list.push([q.x, q.z, q.turn + (side > 0 ? Math.PI : 0)]); } for (let s = 24; s < w.length - 20; s += 15) for (const side of [-1, 1]) { const q = y.at(s, side * 14, 0, w); list.push([q.x, q.z, q.turn + (side > 0 ? Math.PI : 0)]); }
  list.forEach(([x, z, turn], i) => { if (!ok(x, z, 4.6)) return; const h = high(x, z); y.taken.push({ x, z, r: 5 });
    if (i % 3 === 2 && !software) { const c = ore[(i >> 1) % 3], roll = dice(100 + i); k.put(x, h - 0.4, z, turn); k.round(0, 0, 0, [[4.6, 0], [3.7, 1.4], [2, 3.1], [0, 4.1]], 14, (j, n) => ({ color: (n * 5 + j * 3) % 7 ? "#5a4260" : "#6e5270" }), { smooth: false }); for (let n = 0; n < 16; n++) { const a = n * 2.4, u = roll(), r = 4.4 * (1 - u * 0.85), s = 0.35 + roll() * 0.45; k.put(x, h - 0.4, z, turn); if (n % 3) k.round(Math.cos(a) * r, u * 3.6, Math.sin(a) * r, [[s, 0], [s * 0.8, s * 0.7], [0, s * 1.1]], 5, { color: ROCK[n % 5] }, { smooth: false }); else k.round(Math.cos(a) * r, u * 3.6, Math.sin(a) * r, [[s * 0.5, 0], [s * 0.6, s * 0.8], [0, s * 1.9]], 5, { color: c, glow: c === ore[0] ? 0.2 : 1 }, { smooth: false }); } return; }
    if (i % 3 === 2) { const c = ore[(i >> 1) % 3]; k.put(x, h - 0.4, z, turn); k.round(0, 0, 0, [[4.6, 0], [3, 2.2], [0, 4.4]], 9, (j, n) => ({ color: (n + j) % 3 ? "#6a5268" : c, glow: (n + j) % 3 ? 0 : 0.5 }), { smooth: false }); return; }
    k.put(x, h - 0.5, z, turn); const a: Paint = { color: wood[i % 3] }, L = 7, D = 5; k.soft = 0.3; k.box(0, 0, 0, L, 3.9, D, a); k.soft = 0;
    if (!software) { k.pole(-2.2, 4, -1.4, 0.34, 2.6, { color: "#4a3a52" }, 7); chimneys.push(k.world(-2.2, 6.8, -1.4)); for (const e of [-3.5, -1.2, 1.2, 3.5]) k.beam([e, 0, 2.55], [e, 3.9, 2.55], 0.16, { color: "#5a3428" }); for (const e of [-2, 2]) { k.box(e, 1.55, 2.56, 1.9, 0.14, 0.16, { color: "#5a3428" }); k.beam([e, 1.7, 2.57], [e, 3, 2.57], 0.09, { color: "#5a3428" }); } for (let n = 0; n < 2; n++) k.round(3.2 + n * 0.3, 0.3, 3.4 - n * 0.9, [[0.5, 0], [0.62, 0.55], [0.5, 1.1], [0, 1.12]], 9, { color: n ? "#8a5a38" : "#c8503a" }); } for (const e of [-1, 1]) k.quad(...((e > 0 ? [[-4, 3.6, 3.2], [4, 3.6, 3.2], [4, 5.8, 0], [-4, 5.8, 0]] : [[4, 3.6, -3.2], [-4, 3.6, -3.2], [-4, 5.8, 0], [4, 5.8, 0]]) as [V3, V3, V3, V3]), { color: ["#3fa8a8", "#d8503a", "#e8a13a"][i % 3] }); for (const e of [-1, 1]) { const tri: [V3, V3, V3] = [[e * L / 2, 3.8, D / 2], [e * L / 2, 3.8, -D / 2], [e * L / 2, 5.6, 0]]; k.tri(...(e > 0 ? tri : [tri[1], tri[0], tri[2]] as [V3, V3, V3]), a); }
    for (const e of [-2, 2]) k.quad([e - 0.8, 1.7, 2.53], [e + 0.8, 1.7, 2.53], [e + 0.8, 3, 2.53], [e - 0.8, 3, 2.53], { color: "#ffd98a", glow: 1.7 }); k.box(0, 0, 2.5, 1.2, 2.7, 0.12, { color: "#4a2c28" }); if (i % 2) k.board(0, 4, 2.9, 5.6, 1.4, i % 4 === 1 ? own.dig : paper().cells.noodles, 0.9); const [lx, ly, lz] = k.world(0, 2.6, 5); y.light.add(lx, ly, lz, "#ffc070", 1.6, 13); for (let n = 0; n < 2; n++) { const [px, , pz] = k.world(rnd() * 6 - 3, 0, 4 + rnd()); if (y.free(px, pz) > 1) y.people.add(px, high(px, pz), pz, 1, { color: "#ffc72e" }); } });
  // The drill.
  const X = 232, Z = 226, h = high(X, Z) - 0.5, H = 46, red: Paint = { color: "#e8503a" }, pale: Paint = { color: "#f0e4e8" }; y.taken.push({ x: X, z: Z, r: 12 }); k.put(X, h, Z, 0.5); for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.beam([a * 7, 0, b * 7], [a * 1.8, H, b * 1.8], 0.8, red); k.box(a * 7, 0, b * 7, 2, 1.4, 2, { color: "#4a3a52" }); }
  for (let i = 0; i < 6; i++) { const u = i / 6, v = (i + 1) / 6, A = 7 - 5.2 * u, B = 7 - 5.2 * v; for (const [a, b, d, e] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) { k.beam([a * A, H * u, b * A], [d * B, H * v, e * B], 0.34, i % 2 ? pale : red); k.beam([a * B, H * v, b * B], [d * B, H * v, e * B], 0.34, pale); } }
  k.box(0, H, 0, 5, 1.6, 5, { color: "#ffc72e" }); k.ball(0, H + 2.6, 0, 0.6, { color: "#ff3040", glow: 4 }, 1, 0); y.glows.push({ x: X, y: h + H + 2.6, z: Z, color: "#ff3040", size: 5, power: 0.7, floor: -400 }); k.pole(0, 0, 0, 0.7, H, { color: "#8a90a8" }, 8); for (let i = 1; i < 7; i++) { const a = [[-1, -1], [1, 1]][i % 2], R = 7 - 5.2 * (i / 7); k.ball(a[0] * R, (H * i) / 7, a[1] * R, 0.32, { color: "#ffe2b0", glow: 3.4 }, 1, 0); }
  for (const [turn, up] of [[0, 11], [Math.PI / 2, 11], [Math.PI, 11], [-Math.PI / 2, 11]]) { k.put(X, h + up, Z, 0.5 + turn); k.box(0, -0.2, 6, 12, 3.3, 0.3, { color: "#2a1420" }); k.board(0, 0, 6.2, 11.6, 2.9, own.dig, 1); } for (const e of [-1, 1]) y.light.add(X + e * 9, h + 8, Z + 9, "#ffd0a0", 1.4, 20);
  for (const [x, z, turn, col, arm] of [[150, 214, 0.9, "#ffc72e", 30], [402, 214, 2.4, "#3fb8b0", 30]] as const) if (ok(x, z, 8)) { crane(k, x, high(x, z) - 0.5, z, turn, col, arm); y.taken.push({ x, z, r: 9 }); }
  // The belt over the short way.
  { const s = w.length * 0.47, q = y.at(s, 0, 0, w); k.put(q.x, q.y, q.z, q.turn + Math.PI / 2 + 0.2); const at = (u: number): V3 => [-19 + u * 38, 4.6 + u * 5.4, 0]; for (let i = 0; i < 10; i++) { const a = at(i / 10), b = at((i + 1) / 10); k.beam(a, b, 2.4, { color: "#4a3a52" }, 0.5); for (const e of [-1.2, 1.2]) k.beam([a[0], a[1] + 0.3, e], [b[0], b[1] + 0.3, e], 0.24, { color: GOLD }); k.ball(a[0] + 1, a[1] + 0.9, (i % 3) * 0.4 - 0.4, 0.75, { color: ore[i % 3], glow: i % 3 ? 0.5 : 0 }, 0.8, 0); } for (const x of [-18, -8, 8, 18]) for (const e of [-1, 1]) k.beam([x, -1.5, e * 1.9], [x, at((x + 19) / 38)[1] - 0.2, e], 0.32, pale); }
  return chimneys;
}

/** Miners at work on heaps of rock beside the road, swinging at ore that glows, with a lamp on a pole. */
function miners(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k, main } = y, roll = dice(41), spots: { x: number; y: number; z: number; turn: number; t: number }[] = [], chips = new Puffs();
  for (const [s, side] of [[150, -1], [352, 1], [948, 1], [1010, -1], [1610, -1], [1650, 1], [1712, -1], [1748, 1], [1800, -1], [1868, 1], [1925, 1], [2020, -1]] as const) {
    if (s > main.length) continue; const q = y.at(s, side * (y.wall(s, side) + 5.5)); if (y.free(q.x, q.z) < 4 || high(q.x, q.z) < LAVA + 1.4 || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 1.5)) continue;
    const low = high(q.x, q.z), top = q.y + 0.5, face = q.turn - side * Math.PI / 2; y.taken.push({ x: q.x, z: q.z, r: 4 });
    stone(k, roll, q.x, low - 0.2, q.z, Math.max(1.6, (top - low) / 0.95), ROCK[1]);
    // Two of them, one on each side of the lump of ore.
    for (const e of [-1, 1]) { k.put(q.x, top, q.z, q.turn); const [x, , z] = k.world(e * 1.5, 0, 0); spots.push({ x, y: top - 0.1, z, turn: q.turn + (e > 0 ? Math.PI : 0), t: roll() * 6.3 }); }
    const ore = roll() < 0.5 ? "#5ce0ff" : "#ffb52e"; k.put(q.x, top - 0.15, q.z, face); k.round(0, 0, 0, [[0.75, 0], [0.55, 0.6], [0, 1]], 6, { color: ore, glow: 0.9 }, { smooth: false }); y.light.add(q.x, top + 1.4, q.z, ore, 1.3, 8);
    k.pole(0, -0.4, -1.8, 0.09, 4.2, { color: "#4a3a52" }, 5); k.ball(0, 3.9, -1.8, 0.28, { color: "#ffe2b0", glow: 3.6 }, 1, 0); y.lamp(q.x, top + 3.6, q.z, "#ffcf80", { size: 1.3, power: 1.5, reach: 11, bright: 0.45, floor: top });
    for (let i = 0; i < 6; i++) chips.add([q.x, top + 0.9, q.z], [(roll() - 0.5) * 5, 2 + roll() * 3, (roll() - 0.5) * 5], { life: 0.75, from: roll(), size: 0.16, color: "#ffd890", down: 14, alpha: 1 });
  }
  const whole = (make: (m: Kit) => void) => { const m = new Kit(y.light, true); m.put(0, 0, 0); make(m); return m.whole(true); };
  // They look along +x.
  const body = whole((m) => { for (const e of [-0.22, 0.22]) m.box(0, 0, e, 0.34, 0.8, 0.3, { color: "#3a2f48" }); m.round(0, 0.72, 0, [[0.4, 0], [0.48, 0.45], [0.34, 0.86], [0, 0.9]], 9, { color: "#3fb8b0" }); m.ball(0.04, 1.85, 0, 0.3, { color: "#f0b890" }, 1, 1); m.round(0, 1.96, 0, [[0.44, 0], [0.34, 0.08], [0.3, 0.3], [0, 0.42]], 10, { color: "#ffc72e" }); m.ball(0.34, 2.14, 0, 0.11, { color: "#fff6d8", glow: 3 }, 1, 0); });
  const arms = whole((m) => { for (const e of [-0.36, 0.36]) m.beam([0, 0, e], [0.66, -0.1, e * 0.3], 0.17, { color: "#2f9a94" }); m.beam([0.5, -0.2, 0], [1.25, 0.55, 0], 0.13, { color: "#8a5a38" }); m.beam([0.95, 0.9, 0], [1.3, 0.55, 0], 0.17, { color: "#c8c0d8" }); m.beam([1.3, 0.55, 0], [1.5, 0.05, 0], 0.13, { color: "#c8c0d8" }); });
  const bodies = new THREE.InstancedMesh(body.geometry, body.material as THREE.Material, spots.length), swing = new THREE.InstancedMesh(arms.geometry, arms.material as THREE.Material, spots.length), o = new THREE.Object3D(), size = 1.15; o.rotation.order = "YXZ";
  const set = (time: number) => { for (const [i, p] of spots.entries()) { const u = (time * 0.9 + p.t) % 1, lift = u < 0.7 ? Math.sin((u / 0.7) * 1.5708) : 1 - ((u - 0.7) / 0.3) ** 2 * 1.0; o.position.set(p.x, p.y, p.z); o.rotation.set(0, -p.turn, 0); o.scale.setScalar(size); o.updateMatrix(); bodies.setMatrixAt(i, o.matrix); o.position.y = p.y + 1.45 * size; o.rotation.set(0, -p.turn, -0.35 + lift * 1.5); o.updateMatrix(); swing.setMatrixAt(i, o.matrix); } bodies.instanceMatrix.needsUpdate = swing.instanceMatrix.needsUpdate = true; };
  set(0); for (const m of [bodies, swing]) { m.frustumCulled = false; y.extra.push(m); } y.moving.push(set); y.extra.push(chips.mesh());
}

/** Smoke from the sheds, lumps of lava that jump out of the lake, and splashes where it falls. */
function life(y: Yard, chimneys: readonly V3[]): void {
  const roll = dice(57), p = new Puffs();
  for (const c of chimneys) for (let i = 0; i < 7; i++) p.add([c[0], c[1], c[2]], [0.5 + roll() * 0.4, 1.7 + roll() * 0.5, roll() * 0.4], { life: 4.5, from: i / 7, size: 0.75, grow: 3.4, color: "#c0a4b8", alpha: 0.55 });
  for (let n = 0; n < 22; n++) { const a = (n / 22) * 6.283 + roll() * 0.2, r = 22 + roll() * 20, x = CRATER.x + Math.cos(a) * r, z = CRATER.y + Math.sin(a) * r, life = 2.6 + roll() * 2, from = roll();
    for (let i = 0; i < 5; i++) p.add([x, LAVA, z], [(roll() - 0.5) * 3, 5 + roll() * 6, (roll() - 0.5) * 3], { life, from: from + roll() * 0.05, size: 0.25 + roll() * 0.6, color: i % 2 ? "#ffd04a" : "#ff6a1a", down: 9, alpha: 1, solid: true }); }
  for (const [x, z] of [[23, 108], [166, 62], [-52, 271]] as const) for (let i = 0; i < 26; i++) p.add([x + (roll() - 0.5) * 9, LAVA, z + (roll() - 0.5) * 4], [(roll() - 0.5) * 4, 3 + roll() * 6, (roll() - 0.5) * 4], { life: 1.5, from: roll(), size: 0.2 + roll() * 0.4, color: i % 3 ? "#ff9a2c" : "#ffe070", down: 11, alpha: 1 });
  y.extra.push(p.mesh());
}

/** A machine as big as a street, that digs with a wheel full of buckets. */
function digger(y: Yard, x: number, z: number, high: (x: number, z: number) => number): void {
  const { kit: k } = y, h = high(x, z) - 0.6, yellow: Paint = { color: "#ffbf2e" }, dark: Paint = { color: "#3a2f48" }, pale: Paint = { color: "#f0e4e8" }, turn = 0.1; y.taken.push({ x, z, r: 24 }); k.put(x, h, z, turn);
  for (const e of [-1, 1]) { k.box(2, 0, e * 8, 24, 4.4, 5, dark, { tipX: 0.84 }); for (let i = 0; i < 6; i++) k.round(-6.5 + i * 3.4, 2.1, e * 10.6, [[1.4, -0.1], [1.4, 0.1]], 8, { color: "#8a7a94" }); } k.box(2, 4, 0, 17, 2.4, 15, { color: "#d88a1f" }, { under: true }); k.round(2, 6.4, 0, [[6.4, 0], [6.4, 1.6]], 14, dark); k.box(5, 8, 0, 17, 7.5, 11, yellow); k.box(-1.5, 15.5, 2.6, 6, 4.4, 5, pale); k.quad([-4.56, 16.6, 0.4], [-4.56, 16.6, 4.8], [-4.56, 19, 4.8], [-4.56, 19, 0.4], { color: "#ffe2a0", glow: 1.9 }); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) k.quad(...((e > 0 ? [[-1 + i * 3.6, 10.4, 5.56], [1.2 + i * 3.6, 10.4, 5.56], [1.2 + i * 3.6, 12.6, 5.56], [-1 + i * 3.6, 12.6, 5.56]] : [[1.2 + i * 3.6, 10.4, -5.56], [-1 + i * 3.6, 10.4, -5.56], [-1 + i * 3.6, 12.6, -5.56], [1.2 + i * 3.6, 12.6, -5.56]]) as [V3, V3, V3, V3]), { color: "#ffd98a", glow: 1.7 });
  // The arm with the wheel, the arm with the weight, and the mast that holds both.
  for (const e of [-1.6, 1.6]) { k.beam([-2, 13, e], [-36, 13, e], 0.8, yellow); k.beam([-2, 9.4, e], [-36, 12.4, e], 0.7, yellow); for (let i = 0; i < 7; i++) k.beam([-4 - i * 4.6, 13, e], [-6.3 - i * 4.6, 10.2 + i * 0.35, e], 0.4, yellow), k.beam([-6.3 - i * 4.6, 10.2 + i * 0.35, e], [-8.6 - i * 4.6, 13, e], 0.4, yellow); k.beam([5, 15, e], [3, 31, e * 0.5], 0.8, pale); k.beam([3, 31, e * 0.5], [-34, 13.4, e], 0.26, pale); k.beam([3, 31, e * 0.5], [28, 15.4, e], 0.26, pale); k.beam([10, 14, e], [29, 15, e], 0.9, yellow); } k.box(28, 12, 0, 6, 6, 8, dark); k.ball(3, 32, 0, 0.6, { color: "#ff3040", glow: 4 }, 1, 0); k.board(5, 8.6, 5.7, 13, 1.7, S().dig, 0.7);
  const [wx, wy, wz] = k.world(-37, 12.6, 0), m = new Kit(y.light, true); m.put(0, 0, 0); for (const e of [-1.1, 1.1]) for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, b = ((i + 1) / 16) * 6.283; m.beam([Math.cos(a) * 9, Math.sin(a) * 9, e], [Math.cos(b) * 9, Math.sin(b) * 9, e], 0.7, yellow); if (i % 2) m.beam([0, 0, e], [Math.cos(a) * 9, Math.sin(a) * 9, e], 0.4, pale); } for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, c = Math.cos(a), s = Math.sin(a); m.beam([c * 8.6, s * 8.6, 0], [c * 11.4 + s * 0.9, s * 11.4 - c * 0.9, 0], 3, { color: i % 2 ? "#e8503a" : "#f0e4e8" }, 1.7); } m.beam([0, 0, -2], [0, 0, 2], 2.2, dark);
  const wheel = m.whole(true); wheel.position.set(wx, wy, wz); wheel.rotation.y = -turn; y.extra.push(wheel); y.moving.push((time) => { wheel.rotation.z = time * 0.5; }); y.light.add(wx, wy + 4, wz + 8, "#ffd9a0", 1.6, 22); y.light.add(x - 6, h + 16, z + 10, "#ffd9a0", 1.6, 22); y.light.add(x - 6, h + 16, z - 10, "#ffd9a0", 1.6, 22);
}

/** Carts full of ore on rails that go round above the camp. */
function carts(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k } = y, at = (t: number): V3 => { const a = t * 6.2832; return [338 + Math.cos(a) * 66 + 6 * Math.cos(a * 3), 13.4 + 1.6 * Math.sin(a * 2 + 1) + 0.8 * Math.sin(a * 3), 178 + Math.sin(a) * 58 - 7 * Math.cos(a * 2)]; }, N = 84, p = Array.from({ length: N + 1 }, (_, i) => at(i / N)), w: Paint = { color: "#9a6240" }, rail: Paint = { color: "#d8d0dc", glow: 0.15 };
  for (let i = 0; i < N; i++) { const a = p[i], b = p[i + 1], d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / d, nz = (b[0] - a[0]) / d, o = (v: V3, e: number, h: number): V3 => [v[0] - a[0] + nx * e, v[1] - a[1] + h, v[2] - a[2] + nz * e]; k.put(a[0], a[1], a[2]); for (const e of [-0.8, 0.8]) { k.beam(o(a, e, 0), o(b, e, 0), 0.2, rail); k.beam(o(a, e, -0.5), o(b, e, -0.5), 0.42, w); } for (const u of [0, 0.33, 0.66]) { const v: V3 = [mix(a[0], b[0], u), mix(a[1], b[1], u), mix(a[2], b[2], u)]; k.beam(o(v, -1.3, -0.16), o(v, 1.3, -0.16), 0.3, { color: "#6a4434" }); }
    if (i % 3 === 0 && y.free(a[0], a[2]) > 2.8) { const low = high(a[0], a[2]) - 1, h = a[1] - 0.7; for (const e of [-1, 1]) k.beam([nx * e * (h - low) * 0.18, low - a[1], nz * e * (h - low) * 0.18], [nx * e * 0.7, h - a[1], nz * e * 0.7], 0.42, w); for (let v = low + 3; v < h - 2; v += 4) { const g = (h - v) * 0.18 + 0.4; k.beam([nx * g, v - a[1], nz * g], [-nx * g, v + 2.4 - a[1], -nz * g], 0.24, w); } } if (i % 6 === 2) { k.ball(nx * 1.4, 0.6, nz * 1.4, 0.22, { color: "#ffe2b0", glow: 3.4 }, 1, 0); y.light.add(a[0], a[1], a[2], "#ffcf90", 1.2, 13); } }
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.box(0, 0.45, 0, 2.6, 1.5, 2, { color: "#ffffff" }, { under: true, tip: 1.16 }); for (const e of [-0.8, 0.8]) for (const f of [-0.8, 0.8]) m.box(e, 0, f, 0.7, 0.6, 0.2, { color: "#2a2238" }); for (const [a, b, c] of [[-0.8, -0.4, "#5ce0ff"], [0.1, 0.4, "#ffb52e"], [0.8, -0.2, "#ff7ae0"], [-0.4, 0.6, "#ffb52e"], [0.5, -0.7, "#8a6a94"]] as const) m.ball(a, 2, b, 0.62, { color: c, glow: 0.8 }, 0.9, 0);
  const cm = m.whole(false), many = 9, cars = new THREE.InstancedMesh(cm.geometry, cm.material as THREE.Material, many), o = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < many; i++) cars.setColorAt(i, c.set(["#e8503a", "#3fb8b0", "#ffbf2e"][i % 3])); cars.frustumCulled = false; y.extra.push(cars); const v = new THREE.Vector3();
  y.moving.push((time) => { for (let i = 0; i < many; i++) { const g = (time * 0.026 + Math.floor(i / 3) / 3 + (i % 3) * 0.0098) % 1, a = at(g), b = at((g + 0.004) % 1); o.position.set(...a); o.rotation.set(0, 0, 0); o.lookAt(v.set(...b)); o.rotateY(-Math.PI / 2); o.updateMatrix(); cars.setMatrixAt(i, o.matrix); } cars.instanceMatrix.needsUpdate = true; });
}

/** Something large slept here before there was a road. Nobody dared to move it, so you drive between its ribs. */
function bones(y: Yard, from: number, high: (x: number, z: number) => number): void {
  const { kit: k } = y, bone: Paint = { color: "#fff0dc", foot: 0.8, glow: 0.12 }, dim: Paint = { color: "#e2cdbf" }, many = 8, each = 8; for (let n = software ? 0 : many; n < many; n++) {
    const s = from + n * each, q = y.at(s, 0), big = 0.72 + 0.28 * Math.sin(((n + 1.2) / (many + 0.6)) * 3.14), W = y.wall(s, 1) + 2.4 + big * 1.6, H = 13.5 * big + 0.5; k.put(q.x, q.y, q.z, q.turn);
    const P = (u: number): V3 => { const a = u * 1.62; return [-(1 - u) * 0.6 - Math.sin(a * 1.6) * 1.6, H * Math.cos(a) ** 0.75 * (a < 1.57 ? 1 : 0) - (u > 0.94 ? 2.4 : 0), W * Math.sin(Math.min(1.57, a)) ** 0.8]; }; for (const e of [-1, 1]) for (let i = 0; i < 7; i++) { const f = (v: V3): V3 => [v[0], v[1], v[2] * e]; k.beam(f(P((i / 7) * 0.96)), f(P(((i + 1) / 7) * 0.96)), 1.15 - i * 0.1, bone, 1.5 - i * 0.12); }
    k.ball(0, H + 0.5, 0, 1.5, dim, 0.8, 1); k.box(0, H + 0.9, 0, 1.3, 2.2, 0.6, bone, { tip: 0.4 }); k.beam([0, H + 0.3, 0], [each, 13.5 * (0.72 + 0.28 * Math.sin((Math.min(many, n + 2.2) / (many + 0.6)) * 3.14)) + 0.8, 0], 1.1, dim); y.light.add(q.x, q.y + 6, q.z, "#ffe0c0", 0.8, 15); }
  // The neck goes down to the head, that lies beside the road and grins at who comes. The tail ends on the other side.
  const a = y.at(from, 0), head = y.at(from - 26, -(y.wall(from - 26, -1) + 9)), h = high(head.x, head.z), line = (u: number): V3 => { const v = 1 - u, m = y.at(from - 16, -(y.wall(from, -1) + 3)); return [a.x * v * v + 2 * m.x * u * v + head.x * u * u, (a.y + 10.6) * v * v + 2 * (a.y + 15) * u * v + (h + 4.4) * u * u, a.z * v * v + 2 * m.z * u * v + head.z * u * u]; }; for (let i = software ? 0 : 8; i < 8; i++) { const p = line(i / 8), q = line((i + 1) / 8); k.put(...p); k.beam([0, 0, 0], [q[0] - p[0], q[1] - p[1], q[2] - p[2]], 1, dim); k.ball(0, 0, 0, 1.35, bone, 0.85, 1); }
  k.put(head.x, h, head.z, head.turn + 0.35); y.taken.push({ x: head.x, z: head.z, r: 9 }); if (!software) ribs(y, from, FAR_ONES, (v) => k.world(...v)); else { k.box(-3, 2.6, 0, 11, 3.6, 6.4, bone, { tip: 0.72, tipX: 0.8, under: true }); k.box(1.6, 5.4, 0, 5.4, 2.6, 7, bone, { tip: 0.6 }); k.box(-3.6, -0.4, 0, 10.6, 1.4, 5.8, dim); } for (const e of [-1, 1]) { k.ball(-0.6, 5.7, e * 2.7, 1.25, { color: "#2a1428" }, 1, 1); k.ball(-0.9, 5.7, e * 3.3, 0.42, { color: "#ffb52e", glow: 3 }, 1, 0); k.beam([1.6, 7, e * 2.4], [4.6, 10.6, e * 4], 0.9, dim); for (let i = 0; i < 6; i++) k.round(-7.8 + i * 1.6, 1.2, e * 2.7, [[0, 0], [0.42, 1.6]], 4, { color: "#ffffff" }); } for (const e of [-1.7, 0, 1.7]) k.round(-8.1, 1.2, e, [[0, 0], [0.42, 1.6]], 4, { color: "#ffffff" });
  const end = from + (many - 1) * each, z0 = y.at(end, 0); for (let i = software ? 0 : 9; i < 9; i++) { const P = (u: number): V3 => { const q = y.at(end + u * 34, u * u * (y.wall(end, 1) + 15)); return [q.x, u < 1 ? mix(z0.y + 10.2, high(q.x, q.z) + 0.5, u ** 1.5) + 3.5 * Math.sin(u * 3.14) : high(q.x, q.z), q.z]; }, p = P(i / 9), q = P((i + 1) / 9); k.put(...p); k.beam([0, 0, 0], [q[0] - p[0], q[1] - p[1], q[2] - p[2]], 1.1 - i * 0.09, dim); k.ball(0, 0, 0, 1.3 - i * 0.1, bone, 0.85, 0); }
  y.sign(from - 44, -1, S().bones, { w: 7, up: 1.7, off: 2, glow: 0.9, pole: "#6a4c5c" });
}

/** Warm springs inside the horseshoe: everybody else takes it easy here. */
function spa(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k, rnd } = y; for (const [dx, dz, r] of [[-6, -6, 11], [12, 7, 8], [-9, 14, 6.5]] as const) { const x = BEND.x + dx, z = BEND.y + dz, h = high(x, z); if (y.free(x, z) < r + 1) continue; y.taken.push({ x, z, r: r + 2 }); let top = h; for (let i = 0; i < 8; i++) top = Math.max(top, high(x + Math.cos(i * 0.785) * r, z + Math.sin(i * 0.785) * r)); k.put(x, top, z); k.round(0, -3, 0, [[r + 2.6, 0], [r + 1.6, 3.2], [r, 3.4], [r - 0.4, 3]], 14, (j, i) => ({ color: j ? "#e8dfe6" : i % 2 ? "#b8a8bc" : "#a898b0" }), { smooth: false }); k.round(0, 0.1, 0, [[r, 0], [0, 0.05]], 14, { color: "#2fd8d0", glow: 0.9 }); y.light.add(x, top + 3, z, "#5cf0e8", 1.4, r + 9);
    for (let i = 0; i < r; i++) { const a = rnd() * 6.283, d = rnd() * (r - 2); y.people.add(x + Math.cos(a) * d, top - 0.55, z + Math.sin(a) * d, 1); } k.put(x + r * 0.3, top + 0.1, z - r * 0.2, 1); k.ball(0, 0.5, 0, 1, { color: "#ffd23d", glow: 0.3 }, 0.7, 1); k.ball(0.8, 1.6, 0, 0.62, { color: "#ffd23d", glow: 0.3 }, 1, 1); k.box(1.45, 1.4, 0, 0.6, 0.24, 0.5, { color: "#ff8a2a" });
    for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.5, u = x + Math.cos(a) * (r + 4.2), v = z + Math.sin(a) * (r + 4.2); if (y.free(u, v) < 1.6) continue; k.put(u, high(u, v), v); k.pole(0, 0, 0, 0.1, 3, { color: "#f4f0ff" }, 5); k.round(0, 2.7, 0, [[2.2, 0], [0, 1.1]], 8, (_, n) => ({ color: n % 2 ? "#fff3e4" : ["#ff7ab4", "#3fb8d8"][i % 2] }), { smooth: false }); } }
  const ring: V3[] = []; for (let s = 985; s < 1180; s += 17) { const q = y.at(s, y.wall(s, 1) + 1.6); ring.push([q.x, q.y + 4.6, q.z]); k.put(q.x, q.y - 1.5, q.z); k.pole(0, 0, 0, 0.09, 6.2, { color: "#f4f0ff" }, 5); } for (let i = 0; i + 1 < ring.length; i++) string(k, ring[i], ring[i + 1], 0.9, ["#fff0c0", "#5ce0ff", "#ff9ad0"], 1.9, 0.17);
}

/** Mountains all around, and between them more like this one. */
/** The volcanoes far away: which way, how far, how wide and how high. */
const FAR_ONES = [[178, 700, 210, 250], [212, 860, 200, 200], [318, 640, 190, 235], [20, 760, 200, 260], [78, 900, 220, 210], [122, 720, 150, 150], [262, 800, 170, 170]] as const;
function horizon(y: Yard): void {
  const far = new Kit(y.light, true), cones = new Cones(), n = 12; far.put(0, 0, 0); for (const [a, d, r, h] of FAR_ONES) { const x = 60 + Math.cos(a * DEG) * d, z = 110 + Math.sin(a * DEG) * d; if (!software) { cones.add(a, x, -14, z, r, h); y.glows.push({ x, y: h * 0.96, z, color: "#ff6a2a", size: r * 0.5, power: 0.38, floor: -400 }); continue; } const wob = Array.from({ length: n }, (_, i) => 0.86 + 0.28 * Math.abs(Math.sin(i * 2.7 + a))), P = (i: number, u: number): V3 => { const g = (i / n) * 6.283, R = r * (1 - 0.8 * u ** 0.62) * mix(1, wob[i % n], 0.6 * (1 - u)); return [x + Math.cos(g) * R, -14 + h * u * (u > 0.99 ? 0.94 + 0.08 * wob[i % n] : 1), z + Math.sin(g) * R]; }, rows = [0, 0.3, 0.62, 1];
    for (let i = 0; i < n; i++) { for (let j = 0; j < 3; j++) far.quad(P(i + 1, rows[j]), P(i, rows[j]), P(i, rows[j + 1]), P(i + 1, rows[j + 1]), { color: ["#5c3a58", "#523352", "#6a4260"][(i + j) % 3] }); const t = P(i, 1), u = P(i + 1, 1), top = -14 + h * 0.9; far.tri(u, t, [x, top, z], { color: "#ff7a2a", glow: 2 });
      if (i % 3 === 1) { let w = 0.5; for (let j = 0; j < 12; j++) { const u0 = 1 - j / 13, u1 = 1 - (j + 1) / 13, b = Math.max(0.2, Math.min(0.8, w + Math.sin(j * 2.1 + i + a) * 0.16)), e = 0.1 * (1 - j / 14), L = (v: number, s: number): V3 => { const m = P(i, v), o = P(i + 1, v); return [mix(m[0], o[0], s) + (m[0] - x) * 0.012, mix(m[1], o[1], s) + 1, mix(m[2], o[2], s) + (m[2] - z) * 0.012]; }; far.quad(L(u1, b + e), L(u1, b - e), L(u0, w - e), L(u0, w + e), { color: "#ff6a1f", glow: 1.8 }); w = b; } } }
    y.glows.push({ x, y: h * 0.92, z, color: "#ff6a2a", size: r * 0.42, power: 0.3, floor: -400 }); }
  y.extra.push(...(software ? far.meshes(false) : [cones.mesh()]), skyline("hills", { ...LOOKS.dusk, ...LOOK }, { near: 980, far: 1200, high: 150, foot: -30, layers: 2, color: "#4a2440", seed: 8 }));
}

/** Smoke from the top of the crater and steam from the ground: round puffs that rise and grow. All of them are one draw call. */
function smoke(y: Yard, high: (x: number, z: number) => number): void {
  const vents: { x: number; y: number; z: number; r: number; up: number; long: number }[] = [], top = (a: number) => { const d = 82; return { x: CRATER.x + Math.cos(a * DEG) * d, z: CRATER.y + Math.sin(a * DEG) * d }; }; for (const a of [300, 312]) vents.push({ ...top(a), y: 40, r: 13, up: 130, long: 26 }); for (const a of [335]) vents.push({ ...top(a), y: 34, r: 8, up: 80, long: 18 });
  for (const [s, lat] of [[215, -26], [345, 24], [990, 30], [1450, 24], [1590, -26], [1870, 26], [2090, -26], [60, -30]]) { const q = y.at(s, lat); if (y.free(q.x, q.z) > 6) vents.push({ x: q.x, y: high(q.x, q.z), z: q.z, r: 1.7, up: 15, long: 6 }); }
  if (!software) for (const [a, d, r, h] of [FAR_ONES[0], FAR_ONES[2], FAR_ONES[3]]) vents.push({ x: 60 + Math.cos(a * DEG) * d, y: h - 24, z: 110 + Math.sin(a * DEG) * d, r: r * 0.14, up: h * 0.75, long: 60 });
  const each = software ? 5 : 9, all = vents.length * each, mesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: "#ffffff", emissive: "#3a1c30" }), all), o = new THREE.Object3D(), c = new THREE.Color(), warm = new THREE.Color("#ff8a4a"), grey = new THREE.Color("#6a4a68"), pale = new THREE.Color("#d8c4d4"); mesh.frustumCulled = false; mesh.castShadow = false; y.extra.push(mesh);
  // Round and soft at the edges, or a column of smoke looks like a bunch of grapes.
  if (!software) { mesh.geometry.setAttribute("normal", mesh.geometry.getAttribute("position").clone()); const soft = mesh.material as THREE.Material; soft.transparent = true; soft.depthWrite = false; patch(soft, { key: "smoke", last: "float f = abs(dot(normalize(vNormal), normalize(vViewPosition))); gl_FragColor.a = smoothstep(.02, .85, f) * .8;" }); mesh.renderOrder = 3; }
  y.moving.push((time) => { let n = 0; for (const [i, v] of vents.entries()) for (let j = 0; j < each; j++, n++) { const u = (time / v.long + j / each + i * 0.37) % 1, big = v.r > 5; o.position.set(v.x + (u * u * 0.55 + Math.sin(j * 2.4 + i) * 0.07) * v.up, v.y + u * v.up, v.z + Math.cos(j * 1.7) * 0.07 * v.up + u * v.up * 0.1); o.scale.setScalar(v.r * (0.35 + u * 1.1) * Math.min(1, u * 8, (1 - u) * 5)); o.rotation.set(j, u * 2 + j, 0); o.updateMatrix(); mesh.setMatrixAt(n, o.matrix); mesh.setColorAt(n, big ? c.copy(warm).lerp(grey, Math.min(1, u * 3)) : c.copy(pale)); } mesh.instanceMatrix.needsUpdate = true; mesh.instanceColor!.needsUpdate = true; });
}

/** Sparks that float up around you, wherever you are. Only the shader moves them. */
function embers(y: Yard): void {
  const many = software ? 90 : 240, at = Array.from({ length: many * 3 }, () => y.rnd()), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: clock }, vertexShader: "uniform float time; varying float k; void main() { vec3 b = vec3(110., 34., 110.), p = position; p.y += time * (.05 + .05 * position.x); p.x += sin(time * .7 + position.z * 40.) * .012; vec3 w = (fract(p - cameraPosition / b) - .5) * b + cameraPosition; vec4 v = viewMatrix * vec4(w, 1.); k = (.6 + .4 * sin(time * 7. + position.x * 90.)) * smoothstep(54., 30., -v.z) * smoothstep(3., 9., -v.z); gl_PointSize = clamp(90. / -v.z, 1.5, 7.); gl_Position = projectionMatrix * v; }", fragmentShader: "varying float k; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(vec3(2.2, .8, .18) * k * smoothstep(.5, .1, d), 1.); }" });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 4; y.extra.push(p);
}

export const volcano: Site = {
  look: () => ({ mood: "dusk", light: { below: "none", look: LOOK }, air: 0.6, wet: 0, gate: { glow: 0.5, color: "#3a2c44", lamp: "#ffe2b0" }, sea: { high: LAVA, splash: "#ff9a3a" }, fence: "#6a5468", tyres: ["#ffffff", "#ff5a2f"],
    road: { style: 1, road: "#4e5674", kerb: ["#e8322f", "#fff6ea"], line: "#fff6e6", ground: { tarmac: "#6c6f8c", grass: "#6f9a4a", sand: "#8c86a2", snow: "#eef4ff" }, wall: { tall: 0.95, color: "#cdbfd0", cap: "#ffd9a0", strip: "#ffcf8a", back: "#5a4660", boards: 0.4 }, deck: { color: "#5a4660", leg: "#8a6a5c", every: 22 }, sign: paper().cells.turn } }),
  plan: (t) => { const land = shapeOf(t); return { ground: land.high, build: (y) => build(y, land), sides: { skip: (path, s) => !path && s > TUBE.from + 1 && s < TUBE.to - 1, low: (path, s, side) => !path && ((side > 0 && s > 540 && s < 870) || (s > 66 && s < 118)) } }; },
};

import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { clock, noiseUniform, patch } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { spot, type Track } from "../../track.ts";
import { GLITTER, Mountains, Pines, Puffs, Soft, tunnel } from "./frost.ts";
import { floorOf, roadsOf } from "./green.ts";
import { dice } from "../../../../core/client/nature.ts";
import { Kit, kitMaterial, lamplit, rgb, type Paint, type RGB, type V3, type Steps } from "./kit.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { paper, plain, poly, dot, signs } from "./paper.ts";
import type { Yard } from "./parts.ts";
import { piste } from "./piste.ts";
import type { Site } from "./place.ts";
import { boat, string, tube } from "./shapes.ts";

// A mountain on a bright morning: a village with a market, a chair lift, a cave of blue ice, a ski jump into a stadium, a frozen lake, and a yeti who came to watch.

const S = signs({
  village: plain("FROSTBITE PASS", "#c8283c", "#ffffff", undefined, { edge: "#7a1020", size: 74 }),
  lift: plain("SKI LIFT", "#1f5fc4", "#ffffff", (g) => { poly(g, "#ffd23d", 22, 20, 30, 20, 30, 108, 22, 108); poly(g, "#ffd23d", 26, 74, 84, 74, 84, 86, 26, 86); }, { x: 296, wide: 370 }),
  cocoa: plain("HOT COCOA", "#5a2f1c", "#ffe9c4", (g) => { poly(g, "#ffffff", 26, 44, 86, 44, 78, 104, 34, 104); poly(g, "#5a2f1c", 32, 50, 80, 50, 79, 58, 33, 58); }, { x: 300, wide: 370 }),
  waffles: plain("WAFFLES", "#ffb83d", "#6a2a10"), mittens: plain("LEFT MITTENS", "#2f9e6b", "#ffffff"), snowballs: plain("FRESH SNOWBALLS", "#e8f3ff", "#1f5fc4"), icecream: plain("ICE CREAM (WHY?)", "#ff7fb4", "#ffffff", undefined, { edge: "#a82c64" }),
  brrr: plain("HOTEL BRRR", "#123a6b", "#9ff0ff", undefined, { edge: "#0a2244" }),
  yeti: plain("YETI CROSSING", "#ffd23d", "#1b2040", (g) => { dot(g, 58, 60, 34, "#1b2040"); for (const [x, y] of [[24, 24], [48, 12], [74, 14], [96, 30]]) dot(g, x, y, 10, "#1b2040"); dot(g, 58, 92, 20, "#1b2040"); }, { x: 306, wide: 370 }),
  lick: plain("DO NOT LICK THE WALLS", "#0d3f8f", "#aef4ff", undefined, { size: 66 }),
  cave: plain("COOL CAVE", "#0a2f6b", "#8ff4ff", undefined, { edge: "#051a40", size: 90 }),
  brakes: plain("BRAKES ARE FOR LATER", "#e8283c", "#ffffff", undefined, { size: 64 }),
  thin: plain("THIN ICE", "#1787c9", "#ffffff", (g) => { for (const x of [18, 430]) poly(g, "#ffd23d", x + 32, 16, x + 64, 108, x, 108); }, { wide: 300, size: 88, edge: "#0b4a7a" }),
  probably: plain("ICE: PROBABLY FINE", "#ffffff", "#1787c9"), fishing: plain("NO FISH TODAY", "#f4f6ff", "#c8283c"), hugs: plain("FREE HUGS", "#7a4ad8", "#ffffff", undefined, { edge: "#3f1f8f" }),
  ten: plain("10", "#f4f6ff", "#15182f", undefined, { size: 120 }), nine: plain("9.9", "#f4f6ff", "#15182f", undefined, { size: 120 }), herring: plain("FISH!", "#f4f6ff", "#e8283c", undefined, { size: 110 }),
});

const ICE = 0.02, LAKE = { x: 58, z: 305, w: 208, d: 118 }, CAVE = { from: 600, to: 738 }, POND = { x: 38, z: 293, r: 30 };
/** The lift goes from the village over three pieces of road to the top. */
const LIFT = [[104, 78], [128, -50], [143, -136], [158, -222], [168, -276]] as const;
const WHITE = "#e9f0fb", SHADE = "#c3d3ec", ROCKS = ["#66758f", "#73839d", "#5a6883", "#8090aa"], GOLD = "#ffc85a", BULBS = ["#ffcf4a", "#ff4a5e", "#4ade8a", "#4ab8ff"], WOOD = ["#a5663a", "#8a4f2e", "#b87a48", "#7a4630"];
const ease = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
/** Below 1 is on the lake. */
const shore = (x: number, z: number) => Math.hypot((x - LAKE.x) / LAKE.w, (z - LAKE.z) / LAKE.d) + Math.sin(x * 0.045 + z * 0.02) * 0.025;
/** Mountains: middle, radius and height. */
const PEAKS: [number, number, number, number][] = [[190, -390, 170, 190], [-20, -330, 120, 120], [400, -330, 130, 150], [-190, -210, 90, 84], [520, -120, 110, 120], [560, 110, 110, 104], [500, 330, 110, 118], [290, 520, 110, 96], [90, 600, 130, 124], [-250, 580, 120, 130], [-360, 330, 110, 104], [-400, 110, 100, 116], [-350, -90, 90, 92]];

/** Where the brake boards and the boards beside the road stand: the banks of snow leave them free. */
const BRAKES = [[455, -1], [795, -1], [1300, 1], [1440, -1], [2064, -1]] as const;
const SIGNS = [[396, -1, "yeti"], [430, 1, "nope"], [566, 1, "lift"], [770, 1, "volt"], [900, 1, "snore"], [1290, -1, "socks"], [1470, 1, "fishing"], [1700, 1, "wobble"], [1800, -1, "yeti"], [1905, 1, "moo"], [1960, -1, "flare"], [2030, 1, "snowballs"], [2140, 1, "soup"]] as const;

function shapeOf(t: Track): { land: (x: number, z: number) => number; ground: (x: number, z: number) => number } {
  const p = t.paths[0], at: [number, number, number, number][] = [], under: [number, number, number][] = [], lip = t.jumps[0].s;
  for (let i = 0; i < p.n; i += 2) {
    const s = i * p.step; if (s > CAVE.from - 2 && s < CAVE.to + 2) under.push([p.x[i], p.y[i], p.z[i]]); if (s > CAVE.from + 3 && s < CAVE.to - 3) continue;
    const wide = p.half[i] + Math.max(p.left[i], p.right[i]), gap = ease(lip - 34, lip - 2, s) * (1 - ease(lip + 16, lip + 34, s)) * 9;
    at.push([p.x[i], p.y[i], Math.min(p.z[i], p.z[(i + 2) % p.n], p.z[(i + p.n - 2) % p.n]) - Math.abs(p.tilt[i]) * wide - gap, wide]);
  }
  // In front of the doors of the cave nothing lies on top.
  const ends = [CAVE.from, CAVE.to].map((s) => { const w = spot(p, s), way = s === CAVE.from ? 1 : -1; return { x: w.x, z: w.y, c: Math.cos(w.a) * way, s: Math.sin(w.a) * way }; });
  const land = (x: number, z: number) => {
    let sum = 0, w = 0, free = Infinity, top = Infinity;
    for (const [a, b, h, wide] of at) { const d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)), f = d - wide, e = d > 3 ? d : 3, k = 1 / (e * e * e); sum += h * k; w += k; if (f < free) free = f; if (f < 60) top = Math.min(top, h - 0.6 + Math.max(0, f - 11) * 0.95); }
    const room = ease(10, 60, free), hill = Math.max(0, 1 - Math.hypot((x - 200) / 150, (z + 262) / 92)); let y = sum / w - 0.7 + room * (2.5 + 4 * Math.sin(x * 0.023 + 2) * Math.cos(z * 0.019) + 1.8 * Math.sin(x * 0.055 + z * 0.05)) + ease(60, 260, free) * 16 + hill * 46;
    let over = -Infinity, cave = Infinity; for (const [a, b, h] of under) { const d = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)); cave = Math.min(cave, d); if (d < 30) over = Math.max(over, h + 12.5 - Math.max(0, d - 15) * 0.7); }
    if (top < y) y = top;
    // Right above the cave the road in front of its doors does not pull it down, or there would be a slope of snow inside.
    if (over > y && !ends.some((e) => { const a = (x - e.x) * e.c + (z - e.z) * e.s; return a < 0 && a > -34 && Math.abs((z - e.z) * e.c - (x - e.x) * e.s) < 34; })) y = cave < 24 ? over : Math.min(over, top);
    const wet = shore(x, z); return -2.4 + (Math.max(y, Math.min(top, 0.5)) + 2.4) * ease(0.97, 1.1, wet);
  };
  return { land, ground: (x, z) => { const h = land(x, z); return shore(x, z) < 1.03 ? Math.max(h, ICE) : h; } };
}

/** A mountain with snow on it: grey where it is steep and low, white above. */
function peak(k: Kit, rnd: () => number, x: number, y: number, z: number, r: number, high: number, sides = 12): void {
  k.put(x, y, z); const RINGS: [number, number][] = [[1.25, -0.08], [0.86, 0.2], [0.56, 0.47], [0.27, 0.77], [0, 1]], turn = rnd() * 6.28, wob = RINGS.map(() => Array.from({ length: sides }, (_, i) => (0.82 + rnd() * 0.36) * (i % 2 ? 0.86 : 1.1)));
  const at = (j: number, i: number): V3 => { const n = i % sides, a = turn + ((n + (j % 2) * 0.35) / sides) * 6.2832, R = RINGS[j][0] * r * wob[j][n]; return [Math.cos(a) * R, (RINGS[j][1] + (j && j < 4 ? (wob[j][(n + 3) % sides] - 0.98) * 0.24 : 0)) * high, Math.sin(a) * R]; };
  for (let j = 0; j < 4; j++) for (let i = 0; i < sides; i++) {
    const rock: Paint = { color: ROCKS[(i * 3 + j) % 4] }, snow: Paint = { color: (i + j) % 3 ? WHITE : SHADE }, a = at(j, i + 1), b = at(j, i), c = at(j + 1, i), d = at(j + 1, i + 1);
    if (j === 3) { k.tri(a, b, c, snow); continue; } const white = j === 2 || (j === 0 ? (i * 7) % 5 < 2 : (i * 5) % 4 > 1); k.tri(a, b, c, white ? snow : rock); k.tri(a, c, d, j === 0 && (i * 7) % 5 > 2 ? rock : snow);
  }
}
/** A fir with snow on its branches. */
function fir(k: Kit, pines: Pines, rnd: () => number, x: number, y: number, z: number, high = 6 + rnd() * 6, sides = 6): void {
  const turn = rnd() * 6.3; k.put(x, y - 0.3, z, turn); const r = high * 0.27, green = ["#2f7a5c", "#256a55", "#3a8a5f"][Math.floor(rnd() * 3)]; k.round(0, 0, 0, [[high * 0.045, 0], [high * 0.035, high * 0.2]], 4, { color: "#6a4630" });
  // Two layers for a small one, three for a tall one. The white caps are single triangles, because there are hundreds of these.
  const n = high > 8 ? 3 : 2; if (!software) pines.add(x, y - 0.3, z, high, n, turn);
  const cap: Paint = { color: "#f1f6ff", foot: 0.94 }; for (let i = 0; i < n; i++) { const t = i / n, q = r * (1 - t * 0.78), h = high * (0.14 + t * 0.75), l = high * (n > 2 ? 0.4 - i * 0.035 : 0.5 - i * 0.02), up = h + l * 0.42, o = i * 0.5; k.round(0, h, 0, [[q, 0], [q * 0.6, l * 0.42]], sides, { color: green, foot: 0.62 }, { smooth: false, from: o }); for (let j = 0; j < sides; j++) { const a = o + (j / sides) * 6.2832, b = o + ((j + 1) / sides) * 6.2832, R = q * 0.6; k.tri([Math.cos(b) * R, up, Math.sin(b) * R], [Math.cos(a) * R, up, Math.sin(a) * R], [0, h + l, 0], cap); } }
}
/** A wooden house with a thick white roof. It looks towards +z. */
function chalet(k: Kit, rnd: () => number, x: number, y: number, z: number, turn: number, w: number, d: number, floors = 2): void {
  k.put(x, y, z, turn); const wood = WOOD[Math.floor(rnd() * 4)], H = 1.4 + floors * 2.9, W = w / 2, D = d / 2, top = H + w * 0.36, trim: Paint = { color: "#fff3e0" }; k.box(0, -4, 0, w + 0.3, 5.4, d + 0.3, { color: "#98a2b8" }); k.box(0, 1.4, 0, w, H - 1.4, d, { color: wood });
  for (const e of [-1, 1]) { const g: V3[] = [[-W, H, e * D], [W, H, e * D], [0, top, e * D]]; if (e > 0) k.tri(g[0], g[1], g[2], { color: wood }); else k.tri(g[1], g[0], g[2], { color: wood }); }
  // The roof sticks out, with snow on top as thick as a mattress.
  const X = W + 1.3, Z = D + 1.6, low = H - (1.3 * (top - H)) / W; for (const e of [-1, 1]) for (const [lift, c, foot] of [[0, "#5a3a2c", 1], [0.75, "#f3f7ff", 1]] as const) {
    const a: V3 = [e * X, low + lift, Z], b: V3 = [e * X, low + lift, -Z], c2: V3 = [0, top + lift, -Z], d2: V3 = [0, top + lift, Z], q: Paint = { color: c, foot }; if (lift) { if (e > 0) k.quad(a, b, c2, d2, q); else k.quad(b, a, d2, c2, q); const o = (v: V3): V3 => [v[0], v[1] - 0.75, v[2]]; if (e > 0) { k.quad(o(a), o(b), b, a, { color: SHADE }); k.quad(o(d2), o(a), a, d2, { color: "#dbe6f8" }); k.quad(o(b), o(c2), c2, b, { color: SHADE }); } else { k.quad(o(b), o(a), a, b, { color: SHADE }); k.quad(o(a), o(d2), d2, a, { color: "#dbe6f8" }); k.quad(o(c2), o(b), b, c2, { color: SHADE }); } } else if (e > 0) k.quad(b, a, d2, c2, q); else k.quad(a, b, c2, d2, q);
  }
  const n = Math.max(2, Math.floor(w / 2.6)); for (let f = 0; f < floors; f++) for (let i = 0; i < n; i++) { const u = -W + (w * (i + 0.5)) / n, h = 1.9 + f * 2.9; if (!f && i === n >> 1) { k.quad([u - 0.6, 0.6, D + 0.18], [u + 0.6, 0.6, D + 0.18], [u + 0.6, 3.2, D + 0.18], [u - 0.6, 3.2, D + 0.18], { color: "#c8283c" }); continue; } k.box(u, h - 0.12, D, 1.5, 1.7, 0.14, trim); k.quad([u - 0.58, h, D + 0.1], [u + 0.58, h, D + 0.1], [u + 0.58, h + 1.4, D + 0.1], [u - 0.58, h + 1.4, D + 0.1], { color: "#ffcf7a", glow: 0.9 }); }
  for (const e of [-1, 1]) for (let f = 0; f < floors; f++) for (const v of [-D * 0.45, D * 0.45]) { const h = 1.9 + f * 2.9, a: V3 = [e * (W + 0.05), h, v + 0.55], b: V3 = [e * (W + 0.05), h, v - 0.55], up = (q: V3): V3 => [q[0], h + 1.4, q[2]]; if (e > 0) k.quad(a, b, up(b), up(a), { color: "#ffcf7a", glow: 0.9 }); else k.quad(b, a, up(a), up(b), { color: "#ffcf7a", glow: 0.9 }); }
  if (floors > 1) { k.box(0, 4.2, D + 0.7, w * 0.94, 0.2, 1.4, { color: "#6a4028" }, { under: true }); k.box(0, 4.4, D + 1.35, w * 0.94, 0.8, 0.12, { color: "#c98a54" }); k.box(0, 5.2, D + 1.35, w * 0.96, 0.18, 0.3, { color: "#f3f7ff" }); }
  k.box(W * 0.45, H, -D * 0.4, 1.1, top - H + 1.6, 1.1, { color: "#98a2b8" }); k.box(W * 0.45, top + 1.6, -D * 0.4, 1.4, 0.4, 1.4, { color: "#f3f7ff" });
}
/** Smoke or steam that rises from a place and grows. */
function smoke(puffs: Puffs, at: V3, life: number, size: number): void {
  for (let i = 0; i < 9; i++) puffs.add(at, [0.25 * Math.sin(i * 2.3), 1.5, 0.25 * Math.cos(i * 1.7)], { life, from: i / 9, size, grow: 3.8, color: "#e6e9f6", alpha: 0.75 });
}
/** What makes a house warm: thick rounded snow on its roof, smoke from its chimney and lights along its eaves. The kit still stands where `chalet` put it. */
function cosy(k: Kit, soft: Soft, puffs: Puffs, w: number, d: number, floors: number): void {
  const H = 1.4 + floors * 2.9, W = w / 2, D = d / 2, top = H + w * 0.36, X = W + 1.3, Z = D + 1.6, low = H - (1.3 * (top - H)) / W, along = [-1, -0.5, 0, 0.5, 1];
  soft.roll(along.map((u) => k.world(0, top + 0.55, u * (Z + 0.3))), 1.15, 0.95);
  for (const e of [-1, 1]) { soft.roll(along.map((u) => k.world(e * (X - 0.25), low + 0.62, u * Z)), 0.6, (i) => 0.62 + 0.16 * (i % 2)); for (let z = -Z + 0.5; z < Z; z += 1.25) k.ball(e * (X + 0.04), low - 0.12 - 0.1 * Math.abs(Math.sin(z * 2.4)), z, 0.14, { color: BULBS[Math.abs(Math.round(z * 0.8)) % 4], glow: 1.6 }, 1.25, 0); }
  const [cx, cy, cz] = k.world(W * 0.45, top + 2.05, -D * 0.4); soft.dome(cx, cy - 0.05, cz, 0.85 * k.size, 0.45, 7); smoke(puffs, [cx, cy + 0.4, cz], 6, 0.9);
}
/** Banks of snow behind the walls, rounded and lumpy, with powder that the wind takes off their tops. */
function* banks(y: Yard, floor: (x: number, z: number) => number, door: (x: number, z: number) => boolean, soft: Soft, puffs: Puffs): Steps {
  const p = y.main, L = p.length, rnd = dice(91), road = roadsOf(y.t, 0);
  for (const side of [-1, 1]) {
    let line: V3[] = [], high: number[] = [];
    const end = () => { if (line.length > 2) { const h = high; soft.roll(line, (i) => 0.55 + h[i] * 0.55, (i) => h[i]); } line = []; high = []; };
    for (let s = 0, n = 0; s < L; s += 3, n++) {
      if (!(n & 15)) yield;
      // Inside a corner it stays low, so that you see where the road goes.
      const bend = Math.atan2(Math.sin(spot(p, s + 18).a - spot(p, s - 6).a), Math.cos(spot(p, s + 18).a - spot(p, s - 6).a)), inside = bend * side > 0.12;
      // The wall is 1 m high and the land lies below the road: `over` is how high the crest comes above the road.
      const over = inside ? 1.15 : 2.05 + 0.6 * Math.sin(s * 0.21 + side) * Math.sin(s * 0.057 + 2 * side) + rnd() * 0.2, wide = 1.6 + over * 0.55, lat = side * (y.wall(s, side) + wide + 0.3), q = y.at(s, lat), i = Math.round(s / p.step) % p.n;
      // On the lake they lie on the ice, but not in the open water.
      const ground = shore(q.x, q.z) < 1.03 ? ICE : floor(q.x, q.z), wet = Math.hypot(q.x - POND.x, q.z - POND.z) < POND.r + 9;
      if (p.hole[i] || SIGNS.some(([at, e]) => e === side && Math.abs(s - at) < 9) || BRAKES.some(([at, e]) => e === side && at - s > 25 && at - s < 100) || (s > CAVE.from - 8 && s < CAVE.to + 8) || door(q.x, q.z) || wet || ground < q.y - 2.2 || ground > q.y + 3 || [0.9 - wide, 0, wide].some((d) => { const w = y.at(s, lat + d); return road(w.x, w.z); }) || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 0.5)) { end(); continue; }
      const base = Math.max(ground, q.y - 1) - 0.05, h = q.y + over - base;
      line.push([q.x, base, q.z]); high.push(h); if (line.length === 14) { end(); line.push([q.x, base, q.z]); high.push(h); }
      // Here and there the wind blows the top off a bank.
      if (n % 9 === (side > 0 ? 0 : 4)) for (let j = 0; j < 14; j++) { const at: V3 = [q.x + (rnd() - 0.5) * 6 * Math.cos(q.turn), base + h * 0.85 + rnd() * 0.3, q.z + (rnd() - 0.5) * 6 * Math.sin(q.turn)]; puffs.add(at, [-Math.sin(q.turn) * side * 0.8 + Math.cos(q.turn) * 2.2, 0.5 + rnd() * 0.9, Math.cos(q.turn) * side * 0.8 + Math.sin(q.turn) * 2.2], { life: 1.6 + rnd(), from: rnd(), size: 0.22 + rnd() * 0.3, grow: 2.6, color: "#ffffff", alpha: 0.75, down: 0.5 }); }
    }
    end();
  }
}
/** Two teams behind snow walls, and the balls that fly between them. */
function fight(y: Yard, floor: (x: number, z: number) => number, puffs: Puffs): void {
  const rnd = dice(53);
  for (const [s, side] of [[300, -1], [930, -1], [1345, 1], [1930, 1]] as const) {
    const lat = side * (y.wall(s, side) + 7), ends = [-6, 6].map((d) => { const q = y.at(s + d, lat); return [q.x, floor(q.x, q.z), q.z] as V3; });
    if (ends.some(([x, , z]) => y.free(x, z) < 3 || shore(x, z) < 1.05)) continue;
    ends.forEach(([x, g, z], team) => {
      const [ox, og, oz] = ends[1 - team];
      for (let i = 0; i < 4; i++) { const px = x + (rnd() - 0.5) * 3, pz = z + (rnd() - 0.5) * 3; y.people.add(px, floor(px, pz), pz, 1.15 + rnd() * 0.2, { color: team ? "#e8435a" : "#2f7fe0" }); const life = 1.1 + rnd() * 0.5, down = 9; puffs.add([px, g + 1.8, pz], [(ox - px) / life, (og - g) / life + (down * life) / 2, (oz - pz) / life], { life, from: rnd(), size: 0.42, color: "#ffffff", down, solid: true }); }
    });
  }
}
/** Where people ski and skate beside the road: pieces of road and on which side. */
const RUNS: [number, number][] = [[205, -1], [372, 1], [520, 1], [960, 1], [1010, -1], [1290, 1], [1890, -1], [2100, -1], [1385, 1], [1470, -1], [1590, 1], [1700, -1], [1795, 1]];
/** Skiers who carve from side to side along the road, some of them jumping. */
function lanes(y: Yard, ground: (x: number, z: number) => number, claim: (x: number, z: number, r: number) => void): void {
  const at = RUNS.map(([s, side]) => y.at(s, side * (y.wall(s, side) + 9))).filter((q) => y.free(q.x, q.z) > 6 && (shore(q.x, q.z) > 1.08 || (shore(q.x, q.z) < 0.97 && Math.hypot(q.x - POND.x, q.z - POND.z) > POND.r + 14)));
  for (const q of at) claim(q.x, q.z, 7);
  if (!at.length) return;
  const s = new Kit(y.light, true); s.put(0, 0, 0, 0, 1.35); const suit: Paint = { color: "#ffffff" };
  for (const e of [-0.24, 0.24]) { s.box(0.15, 0.02, e, 2.1, 0.07, 0.16, { color: "#e8283c" }, { under: true }); s.beam([0, 0.1, e], [0.15, 0.62, e], 0.2, { color: "#1f2a55" }); s.beam([0.1, 1.2, e * 1.8], [0.55, 0.85, e * 2.8], 0.14, suit); s.beam([0.55, 0.9, e * 2.8], [-0.5, 0.15, e * 3.2], 0.05, { color: "#1b2036" }); }
  s.beam([0.1, 0.6, 0], [0.45, 1.35, 0], 0.52, suit); s.ball(0.55, 1.66, 0, 0.27, { color: "#ffd9b8" }, 1, 1); s.ball(0.53, 1.76, 0, 0.29, suit, 0.75, 1);
  const N = at.length * 3, list = new THREE.InstancedMesh(s.whole(false).geometry, kitMaterial(), N), o = new THREE.Object3D(), col = new THREE.Color();
  for (let i = 0; i < N; i++) list.setColorAt(i, col.set(["#ff4a5e", "#ffb000", "#3ad07a", "#3a9cff", "#c45cff"][i % 5]));
  list.frustumCulled = false; y.extra.push(list);
  y.moving.push((time) => { for (let i = 0; i < N; i++) { const q = at[i % at.length], g = time * 1.5 + i * 2.1, along = Math.sin(g * 0.42) * 6, across = Math.sin(g) * 2.6, c = Math.cos(q.turn), n = Math.sin(q.turn), x = q.x + c * along - n * across, z = q.z + n * along + c * across, skating = shore(q.x, q.z) < 1, va = Math.cos(g * 0.42) * 2.52, vc = Math.cos(g) * 2.6, jump = skating ? 0 : Math.max(0, Math.sin(g * 0.84 + 1) - 0.82) * 7; o.position.set(x, skating ? ICE : ground(x, z) + jump, z); o.rotation.set(Math.sin(g) * 0.3, -Math.atan2(n * va + c * vc, c * va - n * vc), 0, "YXZ"); o.updateMatrix(); list.setMatrixAt(i, o.matrix); } list.instanceMatrix.needsUpdate = true; });
}
/** A wooden stall with a striped roof below its snow. It looks towards +z. */
function booth(k: Kit, x: number, y: number, z: number, turn: number, a: string, b: string, cell: readonly [number, number, number, number]): void {
  k.put(x, y, z, turn); const w = 5.4, W = w / 2; k.box(0, -1, -1.6, w, 4, 0.2, { color: b }); for (const e of [-1, 1]) k.box(e * W, -1, -0.3, 0.2, 4, 2.8, { color: b }); k.box(0, -1, 0.9, w, 2.05, 0.5, { color: a }, { top: { color: "#fff3dc" } }); k.quad([-W + 0.1, 1, -1.48], [W - 0.1, 1, -1.48], [W - 0.1, 2.9, -1.48], [-W + 0.1, 2.9, -1.48], { color: "#ffcf80", glow: 0.7 });
  for (let i = 0; i < 4; i++) k.box(-W + 0.9 + i * 1.2, 1.05, 0.9, 0.6, 0.55, 0.4, { color: BULBS[i] }, { tip: 0.5 }); const n = 6; for (let i = 0; i < n; i++) { const l = -W - 0.2 + ((w + 0.4) * i) / n, r = l + (w + 0.4) / n; k.quad([l, 2.15, 1.96], [r, 2.15, 1.96], [r, 2.75, 1.9], [l, 2.75, 1.9], { color: i % 2 ? "#fff6e8" : a }); }
  k.quad([-W - 0.3, 3.05, 2], [W + 0.3, 3.05, 2], [W + 0.3, 3.95, -1.9], [-W - 0.3, 3.95, -1.9], { color: "#f3f7ff" }); k.quad([-W - 0.3, 2.7, 2], [W + 0.3, 2.7, 2], [W + 0.3, 3.05, 2], [-W - 0.3, 3.05, 2], { color: "#dbe6f8" }); k.box(0, 3.5, 0.5, w * 0.86, 1.15, 0.14, { color: "#1b2040" }); k.board(0, 3.56, 0.6, w * 0.82, 1.03, cell, 0.5);
}
function snowman(k: Kit, x: number, y: number, z: number, turn: number, size: number, hat: string, scarf: string): void {
  const near = size > 4 ? 2 : 1, N = size > 4 ? 14 : 8, white: Paint = { color: "#f4f8ff" }, coal: Paint = { color: "#1b2036" }; k.put(x, y, z, turn, size); k.ball(0, 0.75, 0, 1, white, 0.9, near, 0.72); k.ball(0, 2.05, 0, 0.74, white, 0.92, near, 0.78); k.ball(0, 3.1, 0, 0.54, white, 0.95, near, 0.82);
  k.round(0, 2.5, 0, [[0.5, 0], [0.62, 0.1], [0.56, 0.26], [0.42, 0.3]], N, { color: scarf }); k.beam([0.1, 2.62, 0.55], [0.22, 1.75, 0.82], 0.26, { color: scarf }, 0.1);
  k.round(0, 3.5, 0, [[0.78, 0], [0.78, 0.1], [0.46, 0.12], [0.42, 0.85], [0, 0.88]], N, { color: hat }); k.round(0, 3.62, 0, [[0.475, 0], [0.465, 0.18]], N, { color: "#ffd23d" });
  for (const e of [-1, 1]) { k.ball(e * 0.2, 3.24, 0.46, 0.085, coal, 1, 0); k.beam([e * 0.6, 2.2, 0], [e * 1.5, 2.95 + e * 0.25, 0.1], 0.1, { color: "#6a4630" }); k.beam([e * 1.3, 2.8 + e * 0.2, 0.1], [e * 1.62, 2.72 + e * 0.2, 0.25], 0.07, { color: "#6a4630" }); }
  tube(k, [[0, 3.08, 0.48], [0, 3.05, 0.85], [0, 3.02, 1.25]], (t) => 0.13 * (1 - t) + 0.01, 6, () => ({ color: "#ff8a2a" })); for (let i = 0; i < 5; i++) k.ball((i - 2) * 0.1, 2.86 + Math.abs(i - 2) * 0.035, 0.5, 0.04, coal, 1, 0); for (let i = 0; i < 3; i++) k.ball(0, 1.75 + i * 0.28, 0.7 - Math.abs(i - 1) * 0.03, 0.07, coal, 1, 0);
}
/** It looks towards +x. */
function penguin(k: Kit, scarf: string): void {
  const dark: Paint = { color: "#232a48" }; k.ball(0, 0.72, 0, 0.5, dark, 1.4, 1, 0.8); k.ball(0.14, 0.64, 0, 0.42, { color: "#ffffff" }, 1.32, 1, 0.85); k.ball(0.02, 1.42, 0, 0.34, dark, 1, 1, 0.85); k.ball(0.14, 1.36, 0, 0.26, { color: "#ffffff" }, 0.95, 0, 0.9); k.round(0.02, 1.08, 0, [[0.36, 0], [0.42, 0.08], [0.34, 0.18]], 8, { color: scarf });
  k.round(0.36, 1.3, 0, [[0.12, 0], [0, 0.14]], 4, { color: "#ff9a2a" }); for (const e of [-1, 1]) { k.ball(0.33, 1.48, e * 0.12, 0.05, { color: "#15182f" }, 1, 0); k.beam([0, 1, e * 0.42], [0.05, 0.45, e * 0.72], 0.1, dark, 0.26); k.box(0.16, 0, e * 0.2, 0.42, 0.1, 0.24, { color: "#ff9a2a" }); }
}

function* build(y: Yard, high: (x: number, z: number) => number, land: (x: number, z: number) => number): Steps {
  const { kit: k, rnd, main } = y, c = paper().cells, P = paper().sponsors, M = S(), L = main.length;
  const door = (x: number, z: number) => { for (const s of [CAVE.from, CAVE.to]) { const w = y.at(s, 0), co = Math.cos(w.turn), si = Math.sin(w.turn), a = ((x - w.x) * co + (z - w.z) * si) * (s === CAVE.from ? 1 : -1), b = -(x - w.x) * si + (z - w.z) * co; if (a > -9 && a < 11 && Math.abs(b) < 13) return true; } return false; };
  const XS = lines(-290, 450, 9, 430), floor_ = floorOf(XS, XS, land);
  const white = rgb("#dfe9f8"), blue = rgb("#b9cdec"), rock = rgb("#74839f"), color = (x: number, _: number, z: number, steep: number): RGB => { const a = ease(0.2, 0.36, steep + 0.05 * Math.sin(x * 0.13 + z * 0.11)), b = 0.5 + 0.5 * Math.sin(x * 0.03 + z * 0.021); return [0, 1, 2].map((i) => (white[i] + (blue[i] - white[i]) * b * 0.45) * (1 - a) + rock[i] * a) as unknown as RGB; };
  yield; const floor = yield* landOf({ xs: XS, zs: XS, high: land, hole: door, color, style: 1, light: y.light }); for (const m of floor) m.material = snowy(); y.extra.push(...floor);
  yield; y.extra.push(lake());
  // The same numbers are taken from the dice on Low and on Max, so that everything after it stands in the same place.
  const near_ = new Mountains(), beyond = new Mountains(), mountain = (kit: Kit, to: Mountains, x: number, y_: number, z: number, r: number, h: number, sides: number, fine: number) => { if (software) return peak(kit, rnd, x, y_, z, r, h, sides); const seed = Math.floor(rnd() * 1e6); for (let i = 0; i < 5 * sides; i++) rnd(); to.add(seed, x, y_, z, r, h, fine); };
  for (const [x, z, r, h] of PEAKS) { yield; mountain(k, near_, x, 4, z, r, h, 14, 40); }
  const far = new Kit(y.light, true); far.put(0, 0, 0); for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283 + rnd() * 0.14, d = 700 + rnd() * 160; mountain(far, beyond, 70 + Math.cos(a) * d, -10, 90 + Math.sin(a) * d, 120 + rnd() * 60, 130 + rnd() * 130, 9, 22); }
  if (!software) { yield; y.extra.push(near_.mesh(true)); yield; y.extra.push(beyond.mesh(false)); } y.extra.push(...far.meshes(false));

  const taken: [number, number, number][] = [], bare = (x: number, z: number) => PEAKS.every(([a, b, q]) => Math.hypot(a - x, b - z) > q * 1.2), ok = (x: number, z: number, r: number) => y.free(x, z) > r + 1 && !door(x, z) && taken.every(([a, b, q]) => Math.hypot(a - x, b - z) > r + q) && y.taken.every((q) => Math.hypot(q.x - x, q.z - z) > r + q.r + 1.5), claim = (x: number, z: number, r: number) => { taken.push([x, z, r]); };
  for (const [x, z] of LIFT) claim(x, z, 3);
  // Stands first, so that nothing else comes in front of them.
  yield; y.stand(-46, -1, 60, { rows: 7, roof: "#e8435a", board: c.start, color: "#4a6496" }); yield; y.stand(34, 1, 36, { rows: 6, roof: "#2f7fe0", color: "#4a6496" });
  yield; for (const side of [-1, 1]) { y.stand(1108, side, 48, { rows: 10, roof: side > 0 ? "#ffc93d" : "#e8435a", color: "#4a6496", off: 3 }); yield; } for (const [s, col] of [[1158, "#2f7fe0"], [1188, "#ffc93d"], [1218, "#e8435a"]] as const) { yield; y.stand(s, -1, 24, { rows: 9, roof: col, color: "#4a6496", off: 5, board: s === 1188 ? M.hugs : undefined }); }
  yield; y.stand(1590, -1, 36, { rows: 6, roof: "#2f7fe0", color: "#4a6496" }); yield; y.stand(330, 1, 12, { rows: 5, roof: "#ffc93d", color: "#4a6496" }); yield; y.stand(2062, -1, 24, { rows: 6, roof: "#e8435a", color: "#4a6496" });

  const soft = new Soft(), pines = new Pines(), puffs = new Puffs();
  if (!software) { yield; lanes(y, floor_, claim); }
  yield; yield* village(y, high, ok, claim, soft, puffs); yield; yield* cave(y); yield; lift(y, high); yield; jump(y, high); under(y, high, claim); yield; yield* onIce(y, claim);
  // The one who is as high as a church and the one who came to see it fly.
  yield; snowman(k, -290, high(-290, 44) - 1, 44, -0.95, 10.5, "#243056", "#e8435a"); claim(-290, 44, 18); yield; yeti(y, 372, high(372, 268), 268);

  yield; palace(k, -138, high(-138, 412) - 1, 412, -0.95, 1.65); claim(-138, 412, 46); yield; for (const [x, z, r] of [[-205, 232, 5.5], [-222, 212, 4.4], [-122, 206, 5.2], [-108, 190, 4.2], [-150, 172, 5], [-172, 262, 4.6], [246, 246, 5.4], [262, 256, 4.2], [214, 386, 5], [-248, 170, 5]] as const) if (ok(x, z, r + 1.5)) { igloo(k, x, high(x, z) - 0.2, z, Math.atan2(-(x + 160), z - 215) + Math.PI, r); claim(x, z, r + 2); }
  yield; frozen(y, high); claim(18, -136, 10);

  // Boards and gates over the road.
  yield; y.arch(64, M.village, { high: 7.4, color: "#8a4f2e", glow: 0.25, tall: 2 }); y.arch(870, M.brakes, { high: 7.4, color: "#4a6496", glow: 0.25 }); y.arch(1262, c.juice, { high: 7.4, color: "#4a6496", glow: 0.25 }); y.arch(1560, M.probably, { high: 7.4, color: "#4a6496", glow: 0.25 }); y.arch(1986, c.crumble, { high: 7.4, color: "#4a6496", glow: 0.25 });
  // The one on the lake stands on blocks of ice.
  for (const e of [-1, 1]) { const q = y.at(1560, e * (y.wall(1560, e) + 0.9)); k.put(q.x, ICE - 0.2, q.z, q.turn); k.box(0, 0, 0, 1.7, q.y - ICE, 1.7, { color: "#c8ecff" }); }
  y.way(1, M.thin, { color: "#4ad8ff", at: 40, high: 5, glow: 0.5 });
  yield; for (const [s, side] of BRAKES) y.brake(s, side);
  const cells: Record<string, typeof c.nope> = { ...c, ...M };
  yield; for (const [s, side, cell] of SIGNS) y.sign(s, side, cells[cell], { w: 6.4, up: 1.6, off: 2.4, glow: 0.2, pole: "#6a4630" });
  // Poles for when the snow is deep, with flags between them.
  yield; for (let s = 8, n = 0; s < L; s += 16, n++) { const side = n % 2 ? 1 : -1, i = Math.round(s / main.step) % main.n; if (main.hole[i] || (s > CAVE.from - 12 && s < CAVE.to + 12) || y.taken.some((q) => { const w = y.at(s, side * (y.wall(s, side) + 1)); return Math.hypot(q.x - w.x, q.z - w.z) < q.r + 1; })) continue; const w = y.at(s, side * (y.wall(s, side) + 0.8)); if (y.blocks(w.x, w.z, w.y, main)) continue; const low = Math.min(0, high(w.x, w.z) - w.y); k.put(w.x, w.y, w.z, w.turn); for (let j = 0; j < 3; j++) k.pole(0, j ? j * 1.2 : low, 0, 0.1, j ? 1.2 : 1.2 - low, { color: j % 2 ? "#ffffff" : "#ff5a2a", foot: 1 }, 4); if (n % 3 === 0) { const col = BULBS[(n / 3) % 4]; for (const f of [1, -1]) { const a: V3 = [0, 3.5, 0], b: V3 = [0, 2.5, 0], d: V3 = [-1.5, 3, 0]; if (f > 0) k.tri(a, d, b, { color: col }); else k.tri(a, b, d, { color: col }); } } }

  // Forest, stones and snowmen: thick near the road, so that there is always something to pass.
  yield; for (let i = 0; i < 1100; i++) {
    if (!(i & 15)) yield; const s = rnd() * L, side = rnd() < 0.5 ? -1 : 1, q = y.at(s, side * (y.wall(s, side) + 3 + rnd() ** 1.7 * 62)), f = y.free(q.x, q.z), h = high(q.x, q.z); if (f < 2 || (s > 1060 && s < 1236 && f < 14) || !bare(q.x, q.z) || shore(q.x, q.z) < 1.1 || q.z < -40 && q.x > 100 && Math.abs(q.x - 118 + (q.z - 48) * 0.19) < 6 || !ok(q.x, q.z, 1.2)) continue;
    const kind = rnd(); if (kind < 0.62) { if (f < 2.6) continue; const tall = Math.min(5 + rnd() * 7, 3 + f * 0.9); fir(k, pines, rnd, q.x, h, q.z, tall, tall > 7 ? 6 : 5); claim(q.x, q.z, tall * 0.17); } else if (kind < 0.8) { const r = 0.5 + rnd() * Math.min(2.4, f * 0.3); k.put(q.x, h, q.z, rnd() * 6.3); k.round(0, -0.4, 0, [[r * 1.15, 0], [r, r * 0.7], [r * 0.62, r * 1.15], [0, r * 1.3]], 6, (ring) => ({ color: ring ? "#f1f6ff" : ROCKS[i % 4], foot: 0.7 }), { smooth: false }); if (!software) soft.dome(q.x, h + r * 0.62, q.z, r * 0.82, r * 0.82); claim(q.x, q.z, r); } else if (kind < 0.988) { const r = 1 + rnd() * 1.8; k.put(q.x, h - 0.2, q.z, rnd() * 6); if (software) k.round(0, 0, 0, [[r, 0], [r * 0.72, r * 0.34], [0, r * 0.5]], 7, { color: "#f0f5ff", foot: 0.9 }); else soft.dome(q.x, floor_(q.x, q.z), q.z, r * 1.15, r * 0.6); } else { snowman(k, q.x, h - 0.1, q.z, Math.atan2(Math.sin(q.turn + 1.57 * side), Math.cos(q.turn + 1.57 * side)) + 1.57 + 0.5, 0.75 + rnd() * 0.4, ["#243056", "#c8283c", "#2f7a5c"][i % 3], BULBS[i % 4]); claim(q.x, q.z, 1.6); }
  }
  yield; for (let i = 0; i < 130; i++) { if (!(i & 15)) yield; const a = rnd() * 6.283, d = 1.11 + rnd() ** 1.5 * 0.32, x = LAKE.x + Math.cos(a) * LAKE.w * d, z = LAKE.z + Math.sin(a) * LAKE.d * d; if (shore(x, z) > 1.09 && bare(x, z) && ok(x, z, 1.8)) { fir(k, pines, rnd, x, high(x, z), z, 7 + rnd() * 7, 5); claim(x, z, 1.6); } }
  yield; for (let i = 0; i < 400; i++) { if (!(i & 15)) yield; const x = -330 + rnd() * 830, z = -300 + rnd() * 790; if (shore(x, z) < 1.14 || !bare(x, z) || y.free(x, z) < 34 || !ok(x, z, 3)) continue; fir(k, pines, rnd, x, high(x, z), z, 10 + rnd() * 6, 5); }
  if (!software) { yield; yield* banks(y, floor_, door, soft, puffs); yield; fight(y, floor_, puffs); yield; yield* pines.bake(y); yield* soft.bake(y); y.extra.push(puffs.mesh()); }
  if (!software) { yield; y.extra.push(flakes(), piste(y)); }
  y.extra.push(skyline("mountains", { ...LOOKS.day, ...LOOK }, { near: 1000, far: 1200, high: 210, foot: -30, layers: 2, color: "#8fb0dc", seed: 3 }));
}

/** The village on both sides of the start, with a market, a tree full of lights and a church. */
function* village(y: Yard, high: (x: number, z: number) => number, ok: (x: number, z: number, r: number) => boolean, claim: (x: number, z: number, r: number) => void, soft: Soft, puffs: Puffs): Steps {
  const { kit: k, rnd } = y, M = S(), c = paper().cells;
  // The big tree, on the square behind the stand.
  { const x = 74, z = 44, h = high(x, z); k.put(x, h - 0.5, z); k.pole(0, 0, 0, 1.1, 5, { color: "#6a4630" }, 8); for (let i = 0; i < 5; i++) { const r = 8.6 - i * 1.55, b = 3 + i * 4.4; k.round(0, b, 0, [[r, 0], [r * 0.62, 3], [r * 0.3, 6.4]], 12, (ring) => ({ color: ring ? "#4a9a6c" : "#2a7a58", foot: 0.6 }), { smooth: false, from: i * 0.3 }); k.round(0, b - 0.1, 0, [[r * 1.03, 0], [r * 0.9, 0.7]], 12, { color: "#f3f7ff" }, { smooth: false, from: i * 0.3 }); for (let n = 0; n < 11; n++) { const a = (n / 11) * 6.283 + i; k.ball(Math.cos(a) * r * 0.86, b + 1.2, Math.sin(a) * r * 0.86, 0.5, { color: BULBS[(n + i) % 4], glow: 1.8 }, 1, 1); } }
    const star = (r: number, a: number, e: number): V3 => [Math.cos(a) * r, 29.4 + Math.sin(a) * r, e]; for (const e of [-1, 1]) for (let i = 0; i < 10; i++) { const a = 1.5708 + (i / 10) * 6.283, b = a + 0.6283, r0 = i % 2 ? 0.8 : 2, r1 = i % 2 ? 2 : 0.8; if (e > 0) k.tri([0, 29.4, 0.6], star(r0, a, 0), star(r1, b, 0), { color: "#ffd23d", glow: 1.6 }); else k.tri([0, 29.4, -0.6], star(r1, b, 0), star(r0, a, 0), { color: "#ffd23d", glow: 1.6 }); } claim(x, z, 10); }
  // The church.
  { const x = 20, z = -58, h = high(x, z); k.put(x, h, z, 0.12); k.box(0, -4, 0, 18, 12, 9, { color: "#f0e6d6" }); for (const e of [-1, 1]) { const a: V3 = [-10, 7.4, e * 5.6], b: V3 = [10, 7.4, e * 5.6], d: V3 = [10, 13.4, 0], f: V3 = [-10, 13.4, 0]; if (e > 0) k.quad(a, b, d, f, { color: "#f3f7ff" }); else k.quad(b, a, f, d, { color: "#dbe6f8" }); for (let i = 0; i < 4; i++) { const u = -6 + i * 4, v: V3[] = [[u - 0.6, 2.6, e * 4.56], [u + 0.6, 2.6, e * 4.56], [u + 0.6, 5.8, e * 4.56], [u - 0.6, 5.8, e * 4.56]]; k.quad(...((e > 0 ? v : [v[1], v[0], v[3], v[2]]) as [V3, V3, V3, V3]), { color: ["#ff7a9a", "#6fd0ff", "#ffd23d", "#7ae0a0"][i], glow: 0.8 }); } } for (const e of [-1, 1]) { const v: V3[] = [[e * 9, 7.9, 4.5], [e * 9, 7.9, -4.5], [e * 9, 13.2, 0]]; if (e > 0) k.tri(v[0], v[1], v[2], { color: "#f0e6d6" }); else k.tri(v[1], v[0], v[2], { color: "#f0e6d6" }); }
    k.box(11, -4, 0, 6.4, 25, 6.4, { color: "#f0e6d6" }); k.box(11, 21, 0, 7.4, 0.8, 7.4, { color: "#f3f7ff" }); k.box(11, 21.8, 0, 6.6, 13, 6.6, { color: "#c8283c" }, { tip: 0 }); k.ball(11, 35, 0, 0.6, { color: "#ffd23d", glow: 0.6 }, 1, 1); for (const e of [-1, 1]) { k.quad(...((e > 0 ? [[9.4, 15.6, 3.24], [12.6, 15.6, 3.24], [12.6, 18.8, 3.24], [9.4, 18.8, 3.24]] : [[12.6, 15.6, -3.24], [9.4, 15.6, -3.24], [9.4, 18.8, -3.24], [12.6, 18.8, -3.24]]) as [V3, V3, V3, V3]), { color: "#243056" }); k.beam([11, 17.2, e * 3.3], [11, 18.5, e * 3.3], 0.18, { color: "#ffd23d" }); k.beam([11, 17.2, e * 3.3], [12, 16.8, e * 3.3], 0.18, { color: "#ffd23d" }); } claim(x, z, 12); claim(x + 11, z + 1, 6); }
  // Stalls along the street, then houses behind them.
  const names = [M.cocoa, M.waffles, M.mittens, M.snowballs, M.icecream, c.noodles, M.cocoa, c.candy], cols = [["#e8435a", "#8a4f2e"], ["#2f7fe0", "#6a4028"], ["#2f9e6b", "#8a4f2e"], ["#ffb83d", "#8a4f2e"]];
  yield; for (let s = -150, i = 0; s < 196; s += 9) for (const side of [-1, 1]) { yield; const lat = side * (y.wall(s, side) + 5), q = y.at(s, lat); if (!ok(q.x, q.z, 2.9)) continue; const [a, b] = cols[i % 4], h = Math.max(high(q.x, q.z), q.y - 1); booth(k, q.x, h, q.z, q.turn + (side > 0 ? Math.PI : 0), a, b, names[i++ % 8]); claim(q.x, q.z, 3.2); if (!software) { soft.roll([-3.1, -1.5, 0, 1.5, 3.1].map((u) => k.world(u, 3.02, 1.98)), 0.34, 0.42); if (i % 8 === 1) smoke(puffs, k.world(1.8, 4.2, -1.2), 5, 0.5); } for (let n = 0; n < 3; n++) { const g = y.at(s + (rnd() - 0.5) * 6, lat - side * (2.4 + rnd() * 0.7)); y.people.add(g.x, Math.max(high(g.x, g.z), g.y - 1), g.z, 0.95 + rnd() * 0.15); } }
  yield; const homes: [number, number, number, number][] = [[-178, -38, 13, 3], [-150, -34, 11, 2], [-118, -40, 14, 3], [-84, -44, 12, 2], [-50, -46, 13, 3], [-18, -40, 11, 2], [56, -38, 12, 2], [82, -44, 13, 3], [150, -36, 11, 2], [176, -40, 12, 2], [-150, 36, 12, 2], [-122, 40, 13, 3], [-92, 34, 11, 2], [-62, 42, 14, 3], [-30, 38, 12, 2], [2, 44, 13, 3], [36, 46, 11, 2], [140, 40, 13, 2], [168, 38, 12, 3], [-136, 76, 13, 2], [-88, 74, 13, 3], [-40, 80, 12, 2], [20, 82, 13, 2], [196, 72, 12, 2], [-108, -78, 13, 2], [-60, -84, 12, 2], [-168, 84, 12, 2]];
  for (const [x, z, w, floors] of homes) { yield; if (!ok(x, z, w * 0.72)) continue; const h = Math.min(high(x, z), high(x + w / 2, z), high(x - w / 2, z), high(x, z + w / 2), high(x, z - w / 2)); chalet(k, rnd, x, h + 0.3, z, (z > 0 ? Math.PI : 0) + (rnd() - 0.5) * 0.3, w, w * 0.8, floors); if (!software) cosy(k, soft, puffs, w, w * 0.8, floors); claim(x, z, w * 0.72); }
  // The hotel, straight ahead when you climb.
  yield; { const x = -34, z = -122, h = high(x, z); chalet(k, rnd, x, h + 0.5, z, -1.5, 30, 16, 5); if (!software) cosy(k, soft, puffs, 30, 16, 5); k.put(x, h, z, -1.5); k.box(0, 17, 10, 17, 4.6, 0.5, { color: "#1b2040" }); k.board(0, 17.2, 10.3, 16.4, 4.1, M.brrr, 0.7); claim(x, z, 21); }
  // Strings of lights over the street.
  yield; for (let s = -150; s < 200; s += 25) { if (s > -40 && s < 24) continue; const a = y.at(s, -y.wall(s, -1) - 0.7, 7), b = y.at(s, y.wall(s, 1) + 0.7, 7); string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 1.3, BULBS, 1.9, 0.24); for (const q of [a, b]) { k.put(q.x, q.y - 7.5, q.z); k.pole(0, 0, 0, 0.12, 7.7, { color: "#c8283c" }, 6); for (let j = 0; j < 5; j++) k.round(0, 0.9 + j * 1.4, 0, [[0.14, 0], [0.14, 0.6]], 6, { color: "#ffffff" }); } }
}

/** A palace of ice on the far shore, with flags and light behind its windows. */
function palace(k: Kit, x: number, y: number, z: number, turn: number, size: number): void {
  k.put(x, y, z, turn, size); const ICES = ["#8fdcff", "#b4ebff", "#74c8f6"], tower = (a: number, b: number, r: number, h: number, flag: string) => { k.round(a, -3, b, [[r * 1.15, 0], [r, 4], [r, h], [r * 1.25, h + 1], [r * 1.25, h + 3]], 9, (ring, i) => ({ color: ICES[(ring + i) % 3], glow: 0.12 }), { smooth: false }); k.round(a, h, b, [[r * 1.3, 0], [r * 0.5, r * 2], [0, r * 3.6]], 9, (ring) => ({ color: ring ? "#ffffff" : "#5aa8ee", glow: 0.06 }), { smooth: false }); const t = h + r * 3.6; k.pole(a, t - 0.5, b, 0.15, 4, { color: "#f4f8ff" }, 5); for (const e of [1, -1]) { const v: V3[] = [[a, t + 3.4, b], [a, t + 1.4, b], [a - 3.2, t + 2.4, b]]; if (e > 0) k.tri(v[0], v[1], v[2], { color: flag }); else k.tri(v[1], v[0], v[2], { color: flag }); } for (let i = 0; i < 6; i++) { const g = i * 1.047 + 0.2, c = Math.cos(g), s = Math.sin(g), o = r * 1.03, m = (u: number, v: number): V3 => [a + c * o - s * u, v, b + s * o + c * u]; k.quad(m(0.7, h * 0.55), m(-0.7, h * 0.55), m(-0.5, h * 0.55 + 3), m(0.5, h * 0.55 + 3), { color: "#ffe08a", glow: 0.9 }); } };
  tower(0, 0, 6.5, 26, "#e8435a"); tower(-13, 5, 4.2, 17, "#ffd23d"); tower(13, 5, 4.2, 19, "#ffd23d"); tower(-23, -3, 3.4, 12, "#4ade8a"); tower(23, -3, 3.4, 12, "#4ade8a"); tower(-8, -10, 3.6, 22, "#ff7fb4"); tower(9, -10, 3.4, 20, "#ff7fb4");
  for (const [x0, z0, x1, z1] of [[-23, -3, -13, 5], [-13, 5, 13, 5], [13, 5, 23, -3]]) { const n = Math.round(Math.hypot(x1 - x0, z1 - z0) / 3); k.beam([x0, 2.4, z0], [x1, 2.4, z1], 2, { color: "#a4e2ff", glow: 0.1 }, 11); for (let i = 0; i <= n; i++) k.box(x0 + ((x1 - x0) * i) / n, 7.9, z0 + ((z1 - z0) * i) / n, 1.5, 1.6, 2.2, { color: "#f3f8ff" }); }
  for (const e of [-1, 1]) k.quad(...((e > 0 ? [[-2.6, -1, 6.1], [2.6, -1, 6.1], [2.2, 5.6, 6.1], [-2.2, 5.6, 6.1]] : [[2.6, -1, 3.9], [-2.6, -1, 3.9], [-2.2, 5.6, 3.9], [2.2, 5.6, 3.9]]) as [V3, V3, V3, V3]), { color: "#1f5fae" });
}
/** A round house of snow, with a door towards +z. */
function igloo(k: Kit, x: number, y: number, z: number, turn: number, r: number): void {
  k.put(x, y, z, turn); const n = 11, ring = [0, 0.32, 0.6, 0.85, 1].map((v): [number, number] => [Math.cos(v * 1.5708) * r, Math.sin(v * 1.5708) * r * 0.86]); k.round(0, 0, 0, ring, n, (j, i) => ({ color: (i + j) % 2 ? "#f3f8ff" : "#cfe0f8", foot: 0.85 }), { smooth: false });
  const w = r * 0.42, d = r * 1.4; for (const e of [-1, 1]) { const v: V3[] = [[e * w, 0, r * 0.6], [e * w, 0, d], [e * w, r * 0.44, d], [e * w, r * 0.44, r * 0.6]]; if (e > 0) k.quad(v[1], v[0], v[3], v[2], { color: "#dbe6f8" }); else k.quad(v[0], v[1], v[2], v[3], { color: "#dbe6f8" }); const a: V3[] = [[0, r * 0.66, d], [0, r * 0.66, r * 0.4], [e * w, r * 0.44, r * 0.4], [e * w, r * 0.44, d]]; if (e > 0) k.quad(a[3], a[2], a[1], a[0], { color: "#f6faff" }); else k.quad(a[2], a[3], a[0], a[1], { color: "#f6faff" }); }
  k.quad([-w, 0, d], [w, 0, d], [w, r * 0.44, d], [-w, r * 0.44, d], { color: "#cfe0f8" }); k.tri([-w, r * 0.44, d], [w, r * 0.44, d], [0, r * 0.66, d], { color: "#cfe0f8" }); k.quad([-w * 0.7, 0, d + 0.05], [w * 0.7, 0, d + 0.05], [w * 0.6, r * 0.46, d + 0.05], [-w * 0.6, r * 0.46, d + 0.05], { color: "#ffb45a", glow: 0.9 });
}
/** A waterfall that froze on its way down, outside the hairpin. */
function frozen(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k, rnd } = y, x = 16, z = -134, h = high(x, z); k.put(x, h, z, 0.1); const cliff = ["#6b7a96", "#7888a4", "#5c6a86"]; for (const [a, b, r, t] of [[-4, 0, 9, 23], [-3, -12, 8, 17], [-4, 12, 8, 18], [-14, 4, 10, 27]]) { k.round(a, -4, b, [[r * 1.15, 0], [r, t * 0.4], [r * 0.86, t * 0.42], [r * 0.7, t]], 7, (j, i) => ({ color: cliff[(i + j) % 3], foot: 0.7 }), { smooth: false }); k.round(a, t - 4, b, [[r * 0.8, 0], [r * 0.7, 1.2], [0, 2.4]], 7, { color: "#f3f8ff" }, { smooth: false }); }
  for (let i = 0; i < 17; i++) { const b = -7 + i * 0.86, l = 10 + rnd() * 9, r = 0.7 + rnd() * 0.5; k.round(5.4 - Math.abs(b) * 0.16 + rnd() * 0.5, 19.4 - l, b, [[0, 0], [r, l * 0.5], [r * 1.1, l]], 6, { color: ["#7fd4fa", "#b8ecff", "#5fbcf0"][i % 3], glow: 0.22 }, { smooth: false }); if (i % 2) k.round(6 + rnd() * 2, -0.5, b, [[1.2, 0], [0.8, 1 + rnd() * 3], [0, 3 + rnd() * 3]], 6, { color: "#a8e6ff", glow: 0.18 }, { smooth: false }); }
}

/** The cave: walls of ice that glow, icicles, and things that froze long ago. */
function* cave(y: Yard): Steps {
  const { kit: k, rnd, main: p } = y, M = S(), half = (s: number) => y.wall(s, 1) + 0.5, wob = (n: number) => Math.sin(n * 12.9898) * 0.5, TINT = ["#2f8fe0", "#4ab4f0", "#2478cc", "#6fd0fa", "#3aa0ea"];
  const line = (s: number) => bow(half(s) + 0.6, 10, 10, -0.6, 0.72).map(([a, b], i): [number, number] => [a * (1 + (i % 10 ? 0.08 * wob(i * 5 + Math.round(s)) : 0)), b + (i % 10 ? 0.7 * wob(i * 3 + Math.round(s) * 2) : 0)]);
  if (software) sweep(k, p, CAVE.from - 0.2, CAVE.to + 0.2, 4.6, (s) => line(s), (i, j) => ({ color: TINT[(i * 3 + j * 7) % 5], glow: 0.16 + ((i * 5 + j * 3) % 7 === 0 ? 0.5 : 0) + 0.1 * Math.sin(i * 0.7) }));
  // Deep ice with light far inside it, rounder than on Low.
  else { const n = Math.ceil((CAVE.to - CAVE.from + 0.4) / 2.3), step = (CAVE.to - CAVE.from + 0.4) / n; y.extra.push(tunnel(Array.from({ length: n + 1 }, (_, i) => { const s = CAVE.from - 0.2 + i * step, q = y.at(s, 0); return bow(half(s) + 0.6, 10, 20, -0.6, 0.72).map(([lat, up], j): V3 => { const rough = j % 20 ? 0.45 * wob(j * 5 + i * 3) + 0.3 * wob(j * 2 + i * 11) : 0; return [q.x - Math.sin(q.turn) * lat * (1 + rough * 0.09), q.y + up + rough * 0.5, q.z + Math.cos(q.turn) * lat * (1 + rough * 0.09)]; }); }), step)); }
  for (let s = CAVE.from + 4, i = 0; s < CAVE.to; s += 5, i++) {
    if (!(i & 3)) yield; const q = y.at(s, 0), r = half(s); k.put(q.x, q.y, q.z, q.turn); for (let n = 0; n < 3; n++) { const z = (rnd() - 0.5) * r * 1.3, l = 0.8 + rnd() * 1.5; k.round(rnd() * 4, 9.4 - Math.abs(z) * 0.16, z, [[0, -l], [0.28, 0.5]], 5, { color: "#c8f2ff", glow: 0.7, foot: 1 }); }
    const e = i % 2 ? 1 : -1, col = i % 3 === 0 ? "#b48aff" : "#7ff0ff"; for (let n = 0; n < 4; n++) { const h = 1 + rnd() * 2.4; k.round(rnd() * 4, -0.2, e * (r + 0.1 - rnd() * 0.5), [[0.34, 0], [0.42, h * 0.65], [0, h]], 5, { color: col, glow: 1 }, { smooth: false }); }
    if (i % 2 === 0) { const [x, h, z] = k.world(2, 4, e * (r - 1)); y.lamp(x, h, z, col, { size: 4.5, power: 1.1, reach: 17, bright: 0.22, floor: q.y }); }
  }
  // Behind the ice: a fish, a car and somebody who would not wait.
  for (const [s, side] of [[628, -1], [668, 1], [706, -1]] as const) { const q = y.at(s, side * (half(s) - 0.3)); k.put(q.x, q.y, q.z, q.turn + (side > 0 ? Math.PI : 0)); k.box(0, -0.2, 0, 5, 4.2, 1.6, { color: "#8fe4ff", glow: 0.45 }, { tip: 0.86 }); k.board(0, 4.4, 0.6, 5, 1.25, s === 628 ? M.lick : s === 668 ? paper().cells.fish : M.hugs, 0.7); const d: Paint = { color: "#1c4f9a" }; if (s === 668) { k.ball(-0.2, 1.8, 0.62, 1, d, 0.6, 1); k.tri([1, 1.8, 0.9], [2, 1.1, 0.8], [2, 2.5, 0.8], d); } else { k.box(0, 0.5, 0.6, 1.7, 2, 0.6, d); k.ball(0, 3, 0.62, 0.62, d, 1, 1); for (const e of [-1, 1]) k.beam([e * 0.8, 2.3, 0.75], [e * 1.7, 3.4, 0.75], 0.45, d); } }
  for (const [s, way] of [[CAVE.from, 1], [CAVE.to, -1]] as const) {
    yield; const q = y.at(s, 0), r = half(s) + 0.6, inn = line(s), out = bow(r + 11, 21, 10, -7, 0.75); k.put(q.x, q.y, q.z, q.turn + (way > 0 ? 0 : Math.PI)); const f = (v: readonly [number, number], x: number): V3 => [x, v[1], v[0]], push = (j: number) => 1 + (j % 2) * 1.8, my = way > 0 ? inn : inn.map(([a, b]): [number, number] => [-a, b]).reverse();
    for (let j = 0; j < 10; j++) { const mid = (n: number): [number, number] => [(my[n][0] + out[n][0]) / 2, (my[n][1] + out[n][1]) / 2]; k.quad(f(my[j + 1], -0.8), f(my[j], -0.8), f(mid(j), -2 - (j % 3)), f(mid(j + 1), -2 - ((j + 1) % 3)), { color: ["#8fdcff", "#b8ecff", "#6cc6f6"][j % 3], glow: 0.22 }); k.quad(f(mid(j + 1), -2 - ((j + 1) % 3)), f(mid(j), -2 - (j % 3)), f(out[j], push(j)), f(out[j + 1], push(j + 1)), { color: j % 2 ? WHITE : "#cfe6fb" }); k.quad(f(out[j + 1], push(j + 1)), f(out[j], push(j)), f([out[j][0] * 0.94, out[j][1] - 1], 19), f([out[j + 1][0] * 0.94, out[j + 1][1] - 1], 19), { color: WHITE }); k.quad(f(my[j], -0.8), f(my[j + 1], -0.8), f(my[j + 1], 0.6), f(my[j], 0.6), { color: "#b8ecff", glow: 0.3 }); }
    for (let i = 0; i < 9; i++) { const z = -8 + i * 2, l = 1.2 + ((i * 7) % 4) * 0.7; k.round(-1.6, 10.2 - Math.abs(z) * 0.2, z, [[0, -l], [0.42, 0.8]], 5, { color: "#e0f8ff", glow: 0.35, foot: 1 }); }
    for (const e of [-1, 1]) for (let i = 0; i < 4; i++) { const h = 3 + ((i * 5 + (e > 0 ? 2 : 0)) % 4) * 1.5; k.round(-3 - i * 0.7, -1, e * (r + 1.8 + i * 1.7), [[0.8, 0], [1, h * 0.65], [0, h]], 6, { color: i % 2 ? "#7fd8ff" : "#a8ecff", glow: 0.35 }, { smooth: false }); }
    k.box(-4.7, 12.6, 0, 0.4, 3.2, 12.6, { color: "#0a2f6b" }); k.quad([-4.96, 12.75, -6.1], [-4.96, 12.75, 6.1], [-4.96, 15.65, 6.1], [-4.96, 15.65, -6.1], { color: "#ffffff", cell: way > 0 ? M.cave : paper().cells.whoosh, glow: 0.5 });
  }
}

/** The lift: posts, two ropes and chairs that go round, with skiers on them. */
function lift(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k } = y, M = S(), steel: Paint = { color: "#4a6496" }, tops = LIFT.map(([x, z], i): V3 => [x, high(x, z) + (i === 0 || i === LIFT.length - 1 ? 8 : i === 1 ? 21 : 16), z]), turn = Math.atan2(LIFT[4][1] - LIFT[0][1], LIFT[4][0] - LIFT[0][0]), nx = -Math.sin(turn), nz = Math.cos(turn), R = 2.6;
  tops.forEach(([x, h, z], i) => { const low = high(x, z) - 1; k.put(x, low, z, turn); if (i === 0 || i === tops.length - 1) { k.box(0, 0, 0, 9, 5, 9, { color: "#b87a48" }); k.box(0, 5, 0, 11, 0.4, 11, { color: "#c8283c" }, { under: true }); k.box(0, h - low + 1.4, 0, 12, 0.5, 11, { color: "#c8283c" }, { under: true }); k.box(0, h - low + 1.9, 0, 11.6, 0.8, 10.6, { color: "#f3f7ff" }); for (const a of [-5, 5]) for (const b of [-4.6, 4.6]) k.beam([a, 5, b], [a, h - low + 1.4, b], 0.4, steel); if (!i) for (const e of [-1, 1]) { k.put(x, low, z, e > 0 ? 0 : Math.PI); k.box(0, h - low + 2.6, 0, 12, 3, 0.5, { color: "#1b2040" }); k.board(0, h - low + 2.75, 0.3, 11, 2.7, M.lift, 0.4); } return; } k.round(0, 0, 0, [[0.75, 0], [0.45, h - low]], 8, steel); k.box(0, h - low, 0, 0.7, 0.6, R * 2 + 1, { color: "#ffd23d" }, { under: true }); });
  for (let i = 0; i + 1 < tops.length; i++) for (const e of [-1, 1]) { const a = tops[i], b = tops[i + 1], at = (u: number): V3 => [a[0] + (b[0] - a[0]) * u + nx * R * e, a[1] + (b[1] - a[1]) * u - 4 * u * (1 - u) * 1.8, a[2] + (b[2] - a[2]) * u + nz * R * e]; k.put(a[0], 0, a[2]); for (let j = 0; j < 6; j++) { const m = at(j / 6), n = at((j + 1) / 6); k.beam([m[0] - a[0], m[1], m[2] - a[2]], [n[0] - a[0], n[1], n[2] - a[2]], 0.12, { color: "#2a3454", glow: 0.01 }); } }
  const s = new Kit(y.light, true); s.put(0, 0, 0); s.beam([0, 0, 0], [0, -2.4, 0], 0.12, steel); s.box(-0.5, -3.9, 0, 0.12, 1.5, 2.6, { color: "#c8283c" }); s.box(0, -4, 0, 1, 0.14, 2.6, { color: "#c8283c" }, { under: true }); for (const e of [-1, 1]) { const col = e > 0 ? "#ffd23d" : "#4ade8a"; s.beam([0, -2.4, 0], [-0.4, -2.5, e * 1.3], 0.1, steel); s.box(0, -3.9, e * 0.62, 0.5, 0.95, 0.62, { color: col }); s.ball(0.05, -2.65, e * 0.62, 0.36, { color: col }, 1, 1); s.ball(0.2, -2.65, e * 0.62, 0.27, { color: "#1b2036" }, 0.7, 0); s.box(0.5, -4.6, e * 0.62, 0.24, 0.8, 0.4, { color: "#243056" }); s.box(0.7, -4.7, e * 0.62, 2.2, 0.08, 0.34, { color: "#ff5a2a" }, { under: true }); }
  const N = 16, chair = new THREE.InstancedMesh(s.whole(false).geometry, kitMaterial(), N), o = new THREE.Object3D(), part: number[] = [0]; chair.boundingSphere = new THREE.Sphere(new THREE.Vector3(140, 30, -114), 185); for (let i = 0; i + 1 < tops.length; i++) part.push(part[i] + Math.hypot(tops[i + 1][0] - tops[i][0], tops[i + 1][1] - tops[i][1], tops[i + 1][2] - tops[i][2])); const long = part[part.length - 1];
  y.extra.push(chair); y.moving.push((time) => { for (let n = 0; n < N; n++) { const d = (time * 3.4 + (n / N) * long * 2) % (long * 2), up = d < long, at = up ? d : long * 2 - d; let i = 0; while (i < part.length - 2 && part[i + 1] < at) i++; const u = (at - part[i]) / (part[i + 1] - part[i]), a = tops[i], b = tops[i + 1], e = up ? 1 : -1; o.position.set(a[0] + (b[0] - a[0]) * u + nx * R * e, a[1] + (b[1] - a[1]) * u - 4 * u * (1 - u) * 1.8, a[2] + (b[2] - a[2]) * u + nz * R * e); o.rotation.set(0, -turn + (up ? 0 : Math.PI), Math.sin(time * 1.1 + n * 2) * 0.05); o.updateMatrix(); chair.setMatrixAt(n, o.matrix); } chair.instanceMatrix.needsUpdate = true; });
}

/** Somebody has parked four snow ploughs right below the leap. And there is a slope with gates for skiers, outside the first hairpin. */
function under(y: Yard, high: (x: number, z: number) => number, claim: (x: number, z: number, r: number) => void): void {
  const { kit: k, rnd, t } = y, s = t.jumps[0].s; [5, 10, 15, 20].forEach((d, i) => { const q = y.at(s + d, (i % 2 ? 1 : -1) * 1.5), low = Math.min(high(q.x, q.z - 2), high(q.x, q.z + 2)), col: Paint = { color: BULBS[i] }, dark: Paint = { color: "#1b2036" }; k.put(q.x, low, q.z, q.turn + (i % 2 ? 1 : -1) * Math.PI / 2); for (const e of [-1, 1]) { k.box(-0.4, 0, e * 1.35, 7.4, 1.1, 0.8, dark); } k.box(-1.4, 0.8, 0, 5.4, 1.7, 2.6, col); k.box(1.9, 0.8, 0, 2.2, 3, 2.7, col); k.box(1.9, 3.8, 0, 2.5, 0.4, 3, { color: "#f3f7ff" }); k.quad([3.03, 2.2, 1.1], [3.03, 2.2, -1.1], [3.03, 3.5, -1.1], [3.03, 3.5, 1.1], { color: "#9fe4ff", glow: 0.3 }); k.quad([4.4, 0.1, 2.3], [4.4, 0.1, -2.3], [4, 1.8, -2.3], [4, 1.8, 2.3], { color: "#ffd23d" }); k.quad([4.4, 0.1, -2.3], [4.4, 0.1, 2.3], [4, 1.8, 2.3], [4, 1.8, -2.3], { color: "#8a6a1a" }); k.ball(1.9, 4.5, 0, 0.3, { color: "#ff9a2a", glow: 2 }, 1, 0); });
  for (let i = 0; i < 9; i++) { const u = i / 8, x = 332 - u * 48, z = -92 + u * 66 + (i % 2 ? 7 : -7), h = high(x, z), col: Paint = { color: i % 2 ? "#e8435a" : "#2f7fe0" }; if (y.free(x, z) < 4) continue; claim(x, z, 4); k.put(x, h, z, 0.94); for (const e of [-1.5, 1.5]) k.pole(0, 0, e, 0.09, 2.8, col, 5); for (const way of [1, -1]) k.quad([0, 1.4, 1.5 * way], [0, 1.4, -1.5 * way], [0, 2.7, -1.5 * way], [0, 2.7, 1.5 * way], col); if (i % 2) { const [a, , b] = k.world(-3.4, 0, 3), g = high(a, b); k.put(a, g, b, 0.94 + Math.PI); const suit = BULBS[(i >> 1) % 4]; for (const e of [-0.3, 0.3]) { k.box(0.2, 0.05, e, 2.6, 0.08, 0.2, { color: "#ff5a2a" }, { under: true }); k.beam([0, 0.1, e], [-0.1, 0.9, e], 0.24, { color: "#243056" }); k.beam([0, 1.3, e * 1.4], [0.5, 0.95, e * 3], 0.16, { color: suit }); k.beam([0.5, 1, e * 3], [-0.8, 0.1, e * 3.4], 0.06, { color: "#1b2036" }); } k.beam([-0.15, 0.8, 0], [0.25, 1.6, 0], 0.7, { color: suit }); k.ball(0.4, 1.95, 0, 0.36, { color: suit }, 1, 1); k.ball(0.56, 1.95, 0, 0.26, { color: "#1b2036" }, 0.7, 0); } }
  for (let i = 0; i < 24; i++) { const u = rnd(), x = 316 - u * 46 - rnd() * 3, z = -72 + u * 62; if (y.free(x, z) > 1.5) y.people.add(x, high(x, z), z, 0.95 + rnd() * 0.15); }
}

/** What stands around the leap: towers beside the ramp, judges, and flags down the hill. */
function jump(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k, t } = y, M = S(), s = t.jumps[0].s, red: Paint = { color: "#e8435a" }, steel: Paint = { color: "#4a6496" };
  // Below the lip it is built of beams, like a real one.
  for (const d of [3, 12, 21, 30]) { const q = y.at(s - d, 0), r = y.wall(s - d, 1) + 0.2, low = Math.min(high(q.x - 10, q.z), high(q.x + 10, q.z)) - 2 - q.y; k.put(q.x, q.y, q.z, q.turn); for (const e of [-1, 1]) k.beam([0, low, e * (r + 1.4)], [0, -0.9, e * r], 0.7, red); k.box(0, -1.9, 0, 0.7, 0.8, r * 2, red, { under: true }); k.beam([0, low, -r - 1.2], [0, -1.6, r], 0.4, steel); k.beam([0, low, r + 1.2], [0, -1.6, -r], 0.4, steel); }
  for (const e of [-1, 1]) {
    // A tower on each side of the lip, with a rope of flags between them.
    const q = y.at(s - 5, e * (y.wall(s - 5, e) + 3.4)), low = high(q.x, q.z) - 1 - q.y; k.put(q.x, q.y, q.z, q.turn); for (const [a, b] of [[-1.2, -1.2], [1.2, -1.2], [-1.2, 1.2], [1.2, 1.2]]) k.beam([a, low, b], [a, 12, b], 0.36, red); for (let h = low + 1; h < 11; h += 3) { k.beam([-1.2, h, -1.2], [-1.2, h + 3, 1.2], 0.2, steel); k.beam([1.2, h + 3, -1.2], [1.2, h, 1.2], 0.2, steel); } k.box(0, 12, 0, 4.4, 3, 4.4, { color: "#f4f8ff" }, { under: true }); k.box(0, 15, 0, 5.4, 0.8, 5.4, { color: "#f3f7ff" }); k.box(0, 15.8, 0, 5, 3, 5, red, { tip: 0.05 }); k.quad([-2.24, 12.6, -1.8], [-2.24, 12.6, 1.8], [-2.24, 14.4, 1.8], [-2.24, 14.4, -1.8], { color: "#7fd8ff", glow: 0.3 });
    for (let d = 34, i = 0; d < 124; d += 15, i++) { const w = y.at(s + d, e * (y.wall(s + d, e) + 1.6)); if (y.taken.some((o) => Math.hypot(o.x - w.x, o.z - w.z) < o.r)) continue; const f = Math.min(0, high(w.x, w.z) - w.y); k.put(w.x, w.y, w.z, w.turn); k.pole(0, f, 0, 0.12, 8 - f, { color: "#f4f8ff" }, 6); const col = BULBS[i % 4]; for (const side of [1, -1]) { const v: V3[] = [[0, 3.6, 0], [-1.7, 3.9, 0], [-1.7, 7.4, 0], [0, 7.8, 0]]; k.quad(...((side > 0 ? [v[1], v[0], v[3], v[2]] : v) as [V3, V3, V3, V3]), { color: col }); } }
  }
  const a = y.at(s - 5, -(y.wall(s - 5, -1) + 3.4), 11.6), b = y.at(s - 5, y.wall(s - 5, 1) + 3.4, 11.6); k.put(a.x, a.y, a.z, a.turn); const wide = Math.hypot(b.x - a.x, b.z - a.z); for (let i = 0; i < 16; i++) { const u = (i / 16) * wide, v = ((i + 1) / 16) * wide, h = (m: number) => -((m / wide) * (1 - m / wide)) * 8; k.beam([0, h(u), u], [0, h(v), v], 0.08, { color: "#2a3454", glow: 0.01 }); const m = (u + v) / 2, q: Paint = { color: BULBS[i % 4] }; k.tri([0, h(u) - 0.05, u + 0.12], [0, h(v) - 0.05, v - 0.12], [0, h(m) - 1.4, m], q); k.tri([0, h(v) - 0.05, v - 0.12], [0, h(u) - 0.05, u + 0.12], [0, h(m) - 1.4, m], q); }
  // The judges. One of them is a penguin.
  const j = y.at(s + 66, -(y.wall(s + 66, -1) + 6)), low = high(j.x, j.z); if (!y.taken.some((o) => Math.hypot(o.x - j.x, o.z - j.z) < o.r + 5)) { k.put(j.x, low - 1, j.z, j.turn - Math.PI / 2 - 0.7); k.box(0, 0, 0, 10, 5, 3.4, { color: "#b87a48" }); k.box(0, 5, 0, 10.8, 0.4, 4, { color: "#f3f7ff" }); [M.ten, M.herring, M.nine].forEach((cell, i) => { k.box((i - 1) * 3.2, 5.4, 0.9, 2.9, 1.1, 0.4, { color: ["#e8435a", "#2f7fe0", "#ffc93d"][i] }); k.box((i - 1) * 3.2, 7.9, 0.7, 3, 0.95, 0.16, { color: "#15182f" }); k.board((i - 1) * 3.2, 7.95, 0.8, 2.9, 0.85, cell, 0.3); k.beam([(i - 1) * 3.2, 6.4, 0.6], [(i - 1) * 3.2, 8, 0.6], 0.12, steel); }); y.people.add(...k.world(-3.2, 5.4, 0), 1.2, { color: "#e8435a" }); y.people.add(...k.world(3.2, 5.4, 0), 1.2, { color: "#ffc93d" }); const [px, py, pz] = k.world(0, 5.4, 0); k.put(px, py, pz, j.turn - 0.7 - Math.PI / 2 + Math.PI / 2, 1.2); penguin(k, "#2f7fe0"); }
}

let field: THREE.Material | null = null, ice: THREE.Material | null = null;
/** Snow with soft waves and a few sparks, and rock where it is too steep for it. The land of the other places has sand and grass in it. */
const snowy = (): THREE.Material => (field ??= lamplit(patch(solid({ vertexColors: true, roughness: 0.9 }), { key: "racesnow", uniforms: { noise: noiseUniform }, head: "varying vec3 vAt, vUp; uniform sampler2D noise; vec4 nz(vec2 p) { return texture2D(noise, p); } float rnd(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz; vUp = normal;",
  color: `vec2 q = vAt.xz; vec4 n = nz(q * .012), m = nz(q * .09), g = nz(q * .7); float e = fwidth(q.x) + fwidth(q.y), fade = 1. - smoothstep(.1, 1.2, e), steep = smoothstep(.8, .7, normalize(vUp).y + (m.r - .5) * .16 + (n.g - .5) * .08);
    float wave = sin(q.x * .5 + q.y * .9 + n.r * 16. + m.g * 3.) * .5 + .5; vec3 snow_ = vec3(.74, .82, .93) * mix(vec3(.86, .92, 1.), vec3(1.06, 1.04, 1.), n.r * .7 + m.b * .3) * (.95 + .07 * wave) * mix(1., .93 + .13 * g.b, fade); snow_ += step(.996, rnd(floor(q * 9.))) * fade * .25;
    vec2 sun_ = vec2(-.8, .6); float hump = (nz(q * .021).g - nz(q * .021 + sun_ * .035).g) * 1.6 + (nz(q * .055).b - nz(q * .055 + sun_ * .045).b) * .9 + dot(normalize(vUp).xz, sun_) * .9; snow_ *= mix(vec3(1.), vec3(.62, .73, 1.), smoothstep(.0, .34, -hump)) * mix(vec3(1.), vec3(1.16, 1.08, .96), smoothstep(.0, .3, hump));
    float y = vAt.y * .5 + (nz(q * .03).g - .5) * 3., band = rnd(vec2(floor(y), 3.)); vec3 rock = vec3(.2, .25, .36) * (.78 + .4 * band) * (.75 + .5 * m.b); rock = mix(rock, snow_, smoothstep(.56, .66, m.g * .6 + n.b * .4)); diffuseColor.rgb = mix(snow_, rock, steep); ${GLITTER}` })));
/** The lake: blue ice with white cracks, snow that blew over it, and open water where the short way has a gap. */
function lake(): THREE.Mesh {
  const at: number[] = [], up: number[] = [], col: number[] = [], index: number[] = [], N = 64, RINGS = [0, 0.12, 0.25, 0.4, 0.6, 0.8, 1, 1.12], a = rgb("#5fb0e0"), b = rgb("#a8daf4");
  RINGS.forEach((r, j) => { for (let i = 0; i < N; i++) { const g = (i / N) * 6.2832, x = LAKE.x + Math.cos(g) * LAKE.w * r, z = LAKE.z + Math.sin(g) * LAKE.d * r, wet = software && Math.hypot(x - POND.x, z - POND.z) < POND.r; at.push(x, ICE, z); up.push(0, 1, 0); const q = r ** 2; col.push(...(wet ? rgb("#1f5f9a") : [0, 1, 2].map((n) => a[n] + (b[n] - a[n]) * q))); if (j) { const n = (i + 1) % N, o = (j - 1) * N; index.push(o + i, o + n, j * N + i, o + n, j * N + n, j * N + i); } } });
  const g = new THREE.BufferGeometry(), f = (v: number[]) => new THREE.Float32BufferAttribute(v, 3); g.setAttribute("position", f(at)); g.setAttribute("normal", f(up)); g.setAttribute("color", f(col)); g.setIndex(index);
  ice ??= patch(solid({ vertexColors: true, roughness: 0.3 }), { key: "racelake", uniforms: { noise: noiseUniform, time: clock }, head: "varying vec3 vAt; uniform sampler2D noise; uniform float time; float iceR; vec4 nz(vec2 p) { return texture2D(noise, p); }", vertex: "vAt = (modelMatrix * vec4(transformed, 1.)).xyz;",
    color: `vec2 q = vAt.xz; vec4 n = nz(q * .011), m = nz(q * .07), w = nz(q * .023 + 4.); vec3 c = diffuseColor.rgb * (.78 + .4 * n.r);
      float e = fwidth(q.x) + fwidth(q.y), k1 = abs(w.r - .5 + (m.g - .5) * .12), k2 = abs(nz(q * .049 + 9.).g - .5 + (m.r - .5) * .1); c = mix(c, vec3(.86, .95, 1.), max(smoothstep(.012 + e * .004, .004, k1) * .75, smoothstep(.011 + e * .004, .003, k2) * .45) * (1. - smoothstep(.8, 4., e) * .6));
      float dust = smoothstep(.54, .7, n.g * .6 + m.b * .25 + n.b * .2); c = mix(c, vec3(.78, .86, .95), dust * .85); iceR = dust * .6;
      float d = length(q - vec2(${POND.x.toFixed(1)}, ${POND.z.toFixed(1)})) + (nz(q * .045).r - .5) * 26. + (m.g - .5) * 7., open_ = smoothstep(${POND.r.toFixed(1)}, ${(POND.r - 0.5).toFixed(1)}, d), rim = smoothstep(${(POND.r + 2.6).toFixed(1)}, ${(POND.r + 1).toFixed(1)}, d);
      vec4 v = nz(q * .05 + time * vec2(.012, .008)); vec3 sea = mix(vec3(.02, .12, .27), vec3(.08, .34, .52), v.r) + smoothstep(.62, .7, v.g * .6 + v.b * .4) * .25; c = mix(mix(c, vec3(.9, .96, 1.), rim), sea, open_); diffuseColor.rgb = c;`, rough: "roughnessFactor = clamp(roughnessFactor + iceR, .2, 1.);" });
  const mesh = new THREE.Mesh(g, ice); mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; return mesh;
}
/** Everything on the ice: floes in the open water, huts of people who fish, a boat that came too late, and penguins who slide about. */
function* onIce(y: Yard, claim: (x: number, z: number, r: number) => void): Steps {
  const { kit: k, rnd } = y, M = S(), free = (x: number, z: number, r: number) => y.free(x, z) > r + 1;
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.283, d = 6 + rnd() * 21, x = POND.x + Math.cos(a) * d, z = POND.z + Math.sin(a) * d, r = 1.4 + rnd() * 2.2; if (!free(x, z, r)) continue; k.put(x, -0.25, z, rnd() * 6); k.round(0, 0, 0, [[r * 0.94, 0], [r, 0.55], [0, 0.62]], 6, (ring) => ({ color: ring ? "#f3f8ff" : "#8fd4f4", foot: 0.8 }), { smooth: false }); if (rnd() < 0.42) { k.put(x, 0.35, z, rnd() * 6, 1.1); penguin(k, BULBS[i % 4]); } }
  yield; for (const [x, z, turn, col] of [[120, 270, 0.4, "#e8435a"], [96, 318, 2, "#2f7fe0"], [-30, 330, 1, "#ffb83d"], [-70, 306, 5, "#2f9e6b"], [120, 215, 3.4, "#ffb83d"], [-10, 226, 4, "#e8435a"], [190, 388, 1, "#2f7fe0"], [-80, 372, 2.4, "#e8435a"]] as const) { if (!free(x, z, 4)) continue; k.put(x, ICE, z, turn); k.box(0, 0, 0, 3.4, 2.6, 3, { color: col }); k.box(0, 2.6, 0, 4.2, 1.5, 3.8, { color: "#f3f7ff" }, { tip: 0.2, tipX: 1, under: true }); k.quad([-0.6, 0, 1.53], [0.6, 0, 1.53], [0.6, 2, 1.53], [-0.6, 2, 1.53], { color: "#5a3626" }); k.pole(1.2, 3, -0.8, 0.16, 1.7, { color: "#4a5a7a" }, 6); k.round(0, 0.02, 4, [[1.1, 0], [0.9, 0.16], [0.75, 0.16], [0.7, 0.02], [0, 0.03]], 9, (r) => ({ color: r < 2 ? "#ffffff" : "#1f5f9a", foot: 1 })); k.beam([1.4, 0.9, 3.2], [0.2, 2, 4], 0.07, { color: "#6a4630" }); const [a, b, d] = k.world(1.7, 0, 3.1); k.put(a, b, d, turn + 2.4, 1.15); penguin(k, col); claim(x, z, 5); }
  yield; { const x = 96, z = 236; boat(k, x, 0.1, z, 0.5, "#c8283c", 3.4); k.put(x, 0, z, 0.5, 3.4); k.pole(0.4, 0.9, 0, 0.09, 7, { color: "#8a4f2e" }, 6); k.tri([0.3, 7.4, 0.02], [0.3, 2.2, 0.02], [-3, 2.4, 0.02], { color: "#fff3e0" }); k.tri([0.3, 2.2, -0.02], [0.3, 7.4, -0.02], [-3, 2.4, -0.02], { color: "#e8dcc8" }); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; k.put(x + Math.cos(a) * 14, -0.2, z + Math.sin(a) * 9, a); k.round(0, 0, 0, [[1.7, 0], [1.2, 0.8 + rnd() * 1.2], [0, 1.4 + rnd()]], 5, { color: i % 2 ? "#c8ecff" : "#f3f8ff" }, { smooth: false }); } claim(x, z, 15); }
  // A little fair next to the road, on the ice as well.
  yield; const fair = [M.cocoa, M.icecream, M.waffles, M.snowballs, M.mittens]; for (const [s, side] of [[1412, -1], [1428, -1], [1444, -1], [1500, 1], [1516, 1], [1532, 1], [1640, 1], [1656, 1], [1672, 1], [1722, -1], [1738, -1], [1754, -1], [1770, -1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 5.5)), i = Math.round(s / 16), up = q.y - 1; if (!free(q.x, q.z, 2.4) || y.taken.some((o) => Math.hypot(o.x - q.x, o.z - q.z) < o.r + 3)) continue; const on = shore(q.x, q.z) < 1.02 ? ICE : y.ground(q.x, q.z);
    // Where the road lies high they stand on a bank of snow.
    if (up > on + 0.2) { const m = y.at(s, side * (y.wall(s, side) + 4.2)); k.put(m.x, on - 0.3, m.z, m.turn); k.box(0, 0, 0, 13, up - on + 0.3, 7, { color: "#f3f7ff", foot: 0.85 }); }
    booth(k, q.x, Math.max(on, up) + 0.9, q.z, q.turn + (side > 0 ? Math.PI : 0), BULBS[i % 4], "#8a4f2e", fair[i % 5]); claim(q.x, q.z, 3.4); for (let n = 0; n < 5; n++) { const g = y.at(s + (rnd() - 0.5) * 12, side * (y.wall(s, side) + 1.8 + rnd() * 1.4)); y.people.add(g.x, Math.max(on, up), g.z, 0.95 + rnd() * 0.15); } }
  yield; for (const s of [1424, 1444, 1500, 1524, 1548, 1650, 1674, 1730, 1756]) { const a = y.at(s, -y.wall(s, -1) - 0.7, 6.8), b = y.at(s, y.wall(s, 1) + 0.7, 6.8); if (y.blocks(a.x, a.z, a.y - 6, y.main, 1) || y.blocks(b.x, b.z, b.y - 6, y.main, 1)) continue; string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 1.2, BULBS, 2, 0.24); for (const q of [a, b]) { k.put(q.x, ICE - 0.2, q.z); k.pole(0, 0, 0, 0.12, q.y - ICE + 0.4, { color: "#2f7fe0" }, 5); } }
  // Blocks of ice cut into shapes, that catch the light.
  yield; for (const [x, z] of [[150, 246], [140, 330], [66, 340], [10, 344], [-62, 268], [-100, 236], [212, 268], [206, 320], [90, 398], [0, 402]]) { if (!free(x, z, 3)) continue; k.put(x, ICE, z, rnd() * 6); for (let i = 0; i < 4; i++) { const h = 2.4 + rnd() * 5; k.round((rnd() - 0.5) * 3, -0.2, (rnd() - 0.5) * 3, [[0.9, 0], [1.1, h * 0.6], [0, h]], 6, { color: i % 2 ? "#7fd4fa" : "#c0ecff", glow: 0.14 }, { smooth: false }); } }
  k.put(150, 0, 292, -0.3); if (free(150, 292, 3)) { for (const e of [-2.4, 2.4]) k.box(e, 0, 0, 0.3, 3.6, 0.3, { color: "#6a4630" }); k.box(0, 2, 0, 6.6, 1.65, 0.2, { color: "#6a4630" }); k.board(0, 2.05, 0.14, 6.4, 1.55, M.probably, 0.2); k.quad([3.2, 2.05, -0.14], [-3.2, 2.05, -0.14], [-3.2, 3.6, -0.14], [3.2, 3.6, -0.14], { color: "#ffffff", cell: M.fishing, glow: 0.2 }); }
  yield; const s = new Kit(y.light, true); s.put(0, 0, 0); penguin(s, "#e8435a"); const N = 14, list = new THREE.InstancedMesh(s.whole(false).geometry, kitMaterial(), N), o = new THREE.Object3D(), rounds = ([[94, 282, 14, 9], [-36, 304, 13, 12], [150, 268, 8, 12], [60, 224, 16, 8]] as const); list.boundingSphere = new THREE.Sphere(new THREE.Vector3(55, 0, 265), 130); y.extra.push(list);
  // They go round, some on their feet and some on their belly.
  y.moving.push((time) => { for (let i = 0; i < N; i++) { const [x, z, a, b] = rounds[i % 4], g = time * (0.35 + (i % 3) * 0.07) + i * 1.7, flat = i % 3 === 0; o.position.set(x + Math.cos(g) * a, flat ? 0.55 : ICE, z + Math.sin(g) * b); o.rotation.set(0, -Math.atan2(Math.cos(g) * b, -Math.sin(g) * a), flat ? -1.45 : Math.sin(time * 5 + i) * 0.08, "YXZ"); o.scale.setScalar(1.15); o.updateMatrix(); list.setMatrixAt(i, o.matrix); } list.instanceMatrix.needsUpdate = true; });
}

/** A yeti behind the stadium, who waves at everybody who flies. */
function yeti(y: Yard, x: number, h: number, z: number): void {
  const k = y.kit, turn = -Math.PI / 2, size = 2.15, fur: Paint = { color: "#dfeaff" }, face: Paint = { color: "#7fa8e8" }, dark: Paint = { color: "#1b2444" }; k.put(x, h - 3, z, turn, size);
  k.round(0, 0, 0, [[7, 0], [7.6, 4], [6.8, 9], [4.6, 13], [0, 14]], 14, fur, { smooth: false }); for (const [r, b] of [[7.7, 3], [7, 7.4], [5.6, 11]] as const) for (let i = 0; i < 14; i++) { const a = (i / 14) * 6.283 + b; k.round(Math.cos(a) * r * 0.86, b - 1.6, Math.sin(a) * r * 0.86, [[0, -1.6], [1.5, 0.8], [0, 2.4]], 5, { color: i % 2 ? "#f3f8ff" : "#cddffa" }, { smooth: false }); }
  k.ball(0.6, 16.5, 0, 5, fur, 1.05, 2, 0.75); k.ball(2.4, 16.2, 0, 3.7, face, 0.98, 2, 0.8); for (const e of [-1, 1]) { k.ball(5.3, 17.6, e * 1.35, 0.95, { color: "#ffffff" }, 1.2, 1, 0.95); k.ball(6, 17.6, e * 1.25, 0.5, dark, 1.15, 1); k.round(0.2, 20, e * 3, [[1, 0], [0.8, 1.6], [0, 3.4]], 7, { color: "#ffd9a0" }); k.beam([5.2, 19.3, e * 0.8], [4.9, 19.5, e * 2.4], 0.5, { color: "#f3f8ff" }); }
  k.ball(5.9, 16.3, 0, 0.6, dark, 0.7, 1); k.box(5.3, 13.4, 0, 1.2, 1.7, 3.6, { color: "#7a1f3a" }); for (const e of [-1, 1]) k.box(5.8, 14.4, e * 1, 0.5, 0.75, 0.7, { color: "#ffffff" }); k.round(0.4, 11.6, 0, [[4.8, 0], [5.4, 0.9], [4.9, 2]], 14, (_, i) => ({ color: (i >> 1) % 2 ? "#e8435a" : "#ffffff" }));
  const s = new Kit(y.light, true); s.put(0, 0, 0, 0, size); tube(s, [[0, 0, 0], [0.4, 3.4, 1.8], [0.8, 7.2, 2.6], [1, 9.6, 2.4]], (t) => 2.1 - t * 0.5, 8, (i) => ({ color: i % 2 ? "#f3f8ff" : "#dfeaff" })); s.ball(1, 11, 2.3, 2.1, face, 1, 1, 0.8); for (let i = 0; i < 4; i++) { const a = -0.9 + i * 0.6; s.beam([1.2, 11.6, 2.3 + Math.sin(a) * 1.4], [1.4, 14, 2.3 + Math.sin(a) * 2.9], 0.8, face); }
  const arm = new THREE.InstancedMesh(s.whole(false).geometry, kitMaterial(), 2), o = new THREE.Object3D(); arm.boundingSphere = new THREE.Sphere(new THREE.Vector3(x, h + 20, z), 45); y.extra.push(arm);
  y.moving.push((time) => { for (const [i, e] of [1, -1].entries()) { o.position.set(x - Math.sin(turn) * 5.4 * e * size, h - 3 + 9.6 * size, z + Math.cos(turn) * 5.4 * e * size); o.rotation.set(0, -turn + (e < 0 ? Math.PI : 0), 0); o.rotateX(0.25 + Math.sin(time * 2.6 + i * 0.5) * 0.3); o.updateMatrix(); arm.setMatrixAt(i, o.matrix); } arm.instanceMatrix.needsUpdate = true; });
}

/** Snow that falls around whoever looks, but not in the cave. */
function flakes(): THREE.Object3D {
  const n = 700, at = new Float32Array(n * 3); for (let i = 0; i < n * 3; i++) at[i] = ((Math.sin(i * 127.1) * 43758.5453) % 1 + 1) % 1; const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.BufferAttribute(at, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock }, vertexShader: `uniform float time; varying float a; void main() { vec3 box = vec3(56., 26., 56.), p = position * box + vec3(time * 1.1 + sin(time * .7 + position.y * 40.) * .8, -time * (2. + position.x * 1.4), time * .5); vec3 w = mod(p - cameraPosition, box) - box * .5 + cameraPosition; vec4 v = viewMatrix * vec4(w, 1.); float inside = step(106., w.x) * step(w.x, 262.) * step(-196., w.z) * step(w.z, -154.); a = smoothstep(28., 16., -v.z) * smoothstep(1.5, 5., -v.z) * (1. - inside); gl_Position = projectionMatrix * v; gl_PointSize = projectionMatrix[1][1] * (34. + 40. * fract(position.z * 9.)) / max(1., -v.z); }`,
    fragmentShader: "varying float a; void main() { float r = length(gl_PointCoord - .5) * 2.; if (r > 1. || a < .02) discard; gl_FragColor = vec4(vec3(1.), a * smoothstep(1., .45, r) * .8); }" });
  const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 7; return p;
}

const LOOK = { key: "#ffe6c4", power: 3.1, from: [-0.62, 0.62, 0.46] as [number, number, number], sky: "#a8c8ff", ground: "#8fa4cc", fill: 0.95, top: "#2f7fdc", mid: "#6db4f2", horizon: "#d8ecfa", low: "#b4d0ec", clouds: 0.55, haze: "#c4def5", hazeFrom: 180, hazeTo: 1150 };

export const snow: Site = {
  look: () => ({ mood: "day", light: { below: "none", look: LOOK }, air: 0.95, wet: 0, gate: { glow: 0.3, color: "#4a6496", lamp: GOLD }, fence: "#5f7698", tyres: ["#ffffff", "#e8435a"], sea: { high: -0.2 },
    road: { style: 1, road: "#4c5a78", kerb: ["#e02c48", "#ffffff"], line: "#ffffff", ground: { tarmac: "#8fcdf0", grass: "#6f9a4a", sand: "#e4edfa", snow: "#dbe6f7" }, wall: { tall: 1, color: "#a9c4ec", cap: "#2f7fe0", back: "#8aa8d8", boards: 0.4 }, deck: { color: "#6a4630", leg: "#8a4f2e", every: 24 }, sign: paper().cells.turn } }),
  plan: (t) => { const { land, ground } = shapeOf(t); return { ground, build: (y) => build(y, ground, land), sides: { skip: (path, s) => !path && s > CAVE.from && s < CAVE.to, low: (path, s) => path === 1 || (s > 1340 && s < 1830) } }; },
};

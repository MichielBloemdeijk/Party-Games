import * as THREE from "three";
import { LOOKS } from "../../../../core/client/light.ts";
import { water } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { TOWER } from "../../tracks/funfair.ts";
import { Kit, rgb, type Paint, type RGB, type V3, type Steps } from "./kit.ts";
import { bow, landOf, lines, sweep } from "./land.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { boat, palm, stall, string, tent, tube } from "./shapes.ts";

// A funfair on a pier in the sea by night: a helter-skelter as high as a church, a wheel over the road, a roller coaster, tents, and a whale that swallows you.

const SEA = -5, PIER = -1.15, PINK = "#ff5fc8", CYAN = "#3df0ff", GOLD = "#ffd35a", GREEN = "#7dff9a", BULBS = [GOLD, PINK, CYAN, GREEN], NAVY = "#2a2160";
/** Where the pier is: around everything that is low, but not below the open edges, so that who falls gets wet. */
function pierOf(y: Pick<Yard, "main" | "t">): (x: number, z: number) => boolean {
  const { main, t } = y, at: [number, number, number, boolean, boolean][] = []; for (let i = 0; i < main.n; i += 4) at.push([main.x[i], main.y[i], main.a[i], !!main.leftOpen[i], !!main.rightOpen[i]]); void t;
  return (x, z) => {
    if (((x - 262) / 62) ** 2 + ((z + 42) / 86) ** 2 < 1 || ((x + 268) / 58) ** 2 + ((z + 42) / 34) ** 2 < 1) return false;
    let least = Infinity, best = at[0]; for (const q of at) { const d = (q[0] - x) ** 2 + (q[1] - z) ** 2; if (d < least) { least = d; best = q; } }
    const right = -(x - best[0]) * Math.sin(best[2]) + (z - best[1]) * Math.cos(best[2]) > 0; if ((right && best[4]) || (!right && best[3])) return false;
    return least < 40 ** 2 || Math.hypot(x - TOWER.x, z - TOWER.y) < 74 || Math.hypot(x - 90, z - 5) < 70 || Math.hypot(x + 120, z - 25) < 70;
  };
}
const ground = (pier: (x: number, z: number) => boolean) => (x: number, z: number): number => (pier(x, z) ? PIER : SEA - 1);

function* build(y: Yard, pier: (x: number, z: number) => boolean): Steps {
  const { kit: k, rnd, main } = y, c = paper().cells, P = paper().sponsors, high = ground(pier);
  // Lamps: warm light on the wood, so that the colours are for what you should look at. On the tower there are bulbs instead.
  yield; for (let s = 10, n = 0; s < main.length; s += 30, n++) { if ((s > 350 && s < 760) || Math.abs(s - 1355) < 22 || (s > 1138 && s < 1190)) continue; y.post(s, n % 2 ? 1 : -1, n % 5 === 4 ? PINK : "#ffc878", { pole: n % 2 ? "#ff5fa8" : "#f4f0ff", power: 1.8, reach: 18 }); }
  yield; for (let s = 352; s < 770; s += 13) for (const side of [1]) { const q = y.at(s, side * (y.wall(s, side) + 0.5)); k.put(q.x, q.y, q.z, q.turn); k.pole(0, -1, 0, 0.1, 4.6, { color: "#f4f0ff" }, 5); k.ball(0, 3.8, 0, 0.36, { color: BULBS[Math.floor(s / 13) % 4], glow: 3.2 }, 1, 1); y.lamp(q.x, q.y + 3.8, q.z, Math.floor(s / 13) % 4 ? "#ffc878" : PINK, { size: 1.6, power: 1.9, reach: 15, bright: 0.55, floor: q.y }); }
  yield; y.stand(-52, -1, 48, { rows: 7, roof: "#ff5fa8", board: c.start }); yield; y.stand(-105, 1, 36, { rows: 6, roof: "#ffd23d" }); yield; y.stand(1092, 1, 36, { rows: 6, roof: "#3dbbff" }); yield; y.stand(2094, -1, 36, { rows: 6, roof: "#7a5cff" }); yield; y.stand(872, 1, 24, { rows: 5, roof: "#ff8a3d" });
  yield; for (const [s, side] of [[860, 1], [1040, 1], [1595, -1], [1880, -1], [2076, -1]] as const) y.brake(s, side);
  yield; y.arch(-150, c.candy, { high: 7.4, color: "#6a3aa8", lamp: PINK }); y.arch(1230, c.splat, { high: 7.4, color: "#6a3aa8", lamp: CYAN }); y.arch(1500, c.bzzt, { high: 7.4, color: "#6a3aa8", lamp: GOLD }); y.arch(812, c.prizes, { high: 7.4, color: "#6a3aa8", lamp: PINK }); y.arch(1930, c.juice, { high: 7.4, color: "#6a3aa8", lamp: GOLD });
  yield; y.way(1, c.plank, { color: GOLD, at: 40, high: 5, glow: 1.4 });

  yield; tower(y); yield; wheel(y); yield; coaster(y, high); yield; whale(y); 

  // Tents and stalls where there is room on the pier.
  const tents: [number, number, number, string, string][] = [[70, -8, 15, "#ff4f86", "#fff3e4"], [112, 26, 11, "#3d7bff", "#ffe9a8"], [30, -58, 12, "#ffb43d", "#7a2fb0"], [-130, 30, 17, "#e23a5e", "#fff3e4"], [-172, 4, 11, "#2fb8a0", "#fff3e4"], [-95, 0, 10, "#7a5cff", "#ffe14a"], [-190, 60, 12, "#ff8a3d", "#fff3e4"], [160, 60, 11, "#e23a5e", "#ffe9a8"], [-205, -60, 12, "#3d7bff", "#fff3e4"]];
  const taken: [number, number, number][] = []; const ok = (x: number, z: number, r: number) => y.free(x, z) > r + 1.5 && pier(x, z) && pier(x + r, z) && pier(x - r, z) && pier(x, z + r) && pier(x, z - r) && taken.every(([a, b, q]) => Math.hypot(a - x, b - z) > r + q + 1);
  yield; for (const [x, z, r, a, b] of tents) { if (!ok(x, z, r * 1.1)) continue; tent(k, x, PIER, z, r, a, b); taken.push([x, z, r * 1.2]); for (let i = 0; i < 8; i++) { const g = (i / 8) * 6.283; y.light.add(x + Math.cos(g) * r * 1.3, 5, z + Math.sin(g) * r * 1.3, i % 2 ? GOLD : PINK, 1, 12); } string(k, [x, PIER + r * 1.5, z], [x + r * 1.5, PIER + 4, z + r * 0.8], 0.6, BULBS); string(k, [x, PIER + r * 1.5, z], [x - r * 1.5, PIER + 4, z + r * 0.8], 0.6, BULBS); }
  yield; carousel(y, -60, 104, taken, ok);
  const names = [c.prizes, c.candy, c.ducks, c.noodles, c.crumble, c.arcade, c.juice, c.fish], cols = [["#ff4f86", "#5b2f8f"], ["#3d9bff", "#23408f"], ["#ffb43d", "#8f3a2f"], ["#4ac07a", "#1f5f5a"]];
  yield; for (let s = 0, i = 0; s < main.length; s += 7.4) for (const side of [-1, 1]) {
    yield;
    const lat = side * (y.wall(s, side) + 5.2 + rnd() * 1.5), q = y.at(s, lat), room = y.free(q.x, q.z); if (q.y > 3.4 || room < 3.4 || !ok(q.x, q.z, 3) || rnd() < 0.12) continue; const [a, b] = cols[i % 4]; stall(k, q.x, PIER, q.z, q.turn + (side > 0 ? Math.PI : 0), a, b, names[i++ % 8]); taken.push([q.x, q.z, 3.3]); const f = y.at(s, lat - side * 2.8); y.light.add(f.x, 2, f.z, "#ffcf80", 1.7, 10); if (rnd() < 0.75) for (let n = 0; n < 3; n++) { const g = y.at(s + (rnd() - 0.5) * 5, lat - side * (2.4 + rnd() * 0.8)); y.people.add(g.x, PIER, g.z, 0.95 + rnd() * 0.15); }
  }
  // Below the raised roads: lights on strings and more people walking about.
  yield; for (let i = 0; i < 500; i++) { if (!(i & 15)) yield; const x = -400 + rnd() * 780, z = -240 + rnd() * 440; if (!ok(x, z, 0.8)) continue; y.people.add(x, PIER, z, 0.95 + rnd() * 0.15); }
  yield; for (let i = 0; i < 90; i++) { if (!(i & 7)) yield; const x = -400 + rnd() * 780, z = -240 + rnd() * 440; if (!ok(x, z, 1.5)) continue; if (rnd() < 0.45) palm(k, rnd, x, PIER, z, 6 + rnd() * 2, "#3f9a83"); else { k.put(x, PIER, z); k.pole(0, 0, 0, 0.1, 4.4, { color: "#f4f0ff" }, 5); const col = BULBS[Math.floor(rnd() * 4)]; k.ball(0, 4.7, 0, 0.42, { color: col, glow: 3 }, 1, 1); y.lamp(x, PIER + 4.7, z, col, { size: 1.9, power: 1.7, reach: 15, bright: 0.5, floor: PIER }); } taken.push([x, z, 1.5]); }
  yield; for (const [s, side] of [[60, -1], [100, 1], [840, 1], [920, 1], [985, -1], [1000, -1], [1210, 1], [1250, -1], [1410, -1], [1450, 1], [1540, 1], [1700, 1], [1790, 1], [1850, 1], [2030, -1], [2050, 1], [2170, 1]] as const) y.sign(s, side, P[Math.floor(rnd() * 14)], { w: 6, up: 1.5, off: 1.2, glow: 0.8, pole: "#6a3aa8", turn: 0 });
  // Strings of bulbs over the straights.
  yield; for (const [from, to, every] of [[170, 330, 20], [780, 960, 22], [1200, 1320, 20], [1390, 1590, 22], [2170, 2290, 20]] as const) for (let s = from, i = 0; s < to; s += every, i++) { const a = y.at(s, -y.wall(s, -1) - 0.6, 6.8), b = y.at(s, y.wall(s, 1) + 0.6, 6.8); string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 1.2, BULBS, 1.3, 0.17); for (const q of [a, b]) { k.put(q.x, q.y - 7.2, q.z); k.pole(0, 0, 0, 0.09, 7.4, { color: i % 2 ? PINK : "#f4f0ff" }, 5); } y.light.add((a.x + b.x) / 2, a.y - 1, (a.z + b.z) / 2, BULBS[i % 4], 1, 13); }
  // Posts with bright bulbs along the open edges, with stripes on the wood before them: you see from far where it ends.
  const cut = y.t.paths[1]; for (const p of [main, cut]) for (let s = 0, n = 0; s < p.length; s += 4, n++) for (const side of [-1, 1]) {
    const i = Math.min(p.n - 1, Math.round(s / p.step)); if (p.hole[i] || !(side < 0 ? p.leftOpen[i] : p.rightOpen[i])) continue; const q = y.at(s, side * (y.wall(s, side, p) - 0.05), 0, p); if (y.blocks(q.x, q.z, q.y, p, 0.2)) continue;
    k.put(q.x, q.y, q.z); k.pole(0, -0.3, 0, 0.09, 0.9, { color: "#fff3dc" }, 5); k.round(0, 0.56, 0, [[0, 0], [0.25, 0.2], [0.25, 0.3], [0, 0.5]], 6, { color: n % 2 ? GOLD : "#ff4a6a", glow: 3.6 }); if (n % 2) y.light.add(q.x, q.y + 1, q.z, GOLD, 1.1, 8); if (n % 4 === 0) y.glows.push({ x: q.x, y: q.y + 0.8, z: q.z, color: GOLD, size: 1.1, power: 0.5, floor: SEA, sea: true });
  }
  yield; octopus(y, 1742); yield; ship(y, 300, -52, 1.62); yield; drop(y, 1642, -1);

  const planks = rgb("#a87648"), dark = rgb("#83582f"), color = (x: number, _h: number, z: number): RGB => (Math.sin(x * 0.05) * Math.cos(z * 0.043) > 0.1 ? planks : dark);
  yield; y.extra.push(...yield* landOf({ xs: lines(-424, 424, 8, 0), zs: lines(-256, 208, 8, 0), high: () => PIER, hole: (x, z) => !pier(x, z), color, style: 2, light: y.light, edge: { deep: 1.3, color: "#6e4a2c", cap: "#ffe2b0" } }));
  // Posts below the pier, and boats around it.
  yield; for (let x = -420; x < 420; x += 16) for (let z = -252; z < 204; z += 16) { if (z === -252) yield; if (!pier(x + 4, z + 4)) continue; if (pier(x + 20, z + 4) && pier(x - 12, z + 4) && pier(x + 4, z + 20) && pier(x + 4, z - 12)) continue; k.put(x + 4, SEA - 1, z + 4); k.pole(0, 0, 0, 0.42, SEA * -1 + PIER + 0.8, { color: "#5a4030" }, 6); }
  yield; for (const [x, z, a] of [[262, -10, 0.4], [280, -78, 2], [244, -30, 4], [-285, -30, 1], [-250, -52, 3.4], [396, -40, 1.5], [402, 20, 1.7], [388, -110, 1.2], [300, 190, 0.2], [-400, 60, 1.5], [90, -190, 0.3], [-20, -170, 3]] as const) if (!pier(x, z) && y.free(x, z) > 5) { boat(k, x, SEA + 0.1, z, a, ["#ff5a7a", "#ffd23d", "#3dbbff", "#8a6aff"][Math.floor(rnd() * 4)]); y.light.add(x, SEA + 5, z, "#ffe0a0", 1, 10); }
  const look = { ...LOOKS.night, ...LOOK }; y.extra.push(water(-1500, -1500, 1500, 1500, SEA, look, () => 3, { shallow: "#1c5a96", deep: "#0d2258", foam: "#c8d8ff", depth: 2, waves: 1.1, parts: 8, lamps: [{ x: TOWER.x, y: 30, z: TOWER.y, color: "#ffb0e0" }, { x: -86, y: 30, z: -56, color: "#ffd35a" }, { x: 160, y: 18, z: -14, color: "#3df0ff" }, { x: 344, y: 14, z: -40, color: "#ff5fc8" }] }));
  const line = skyline("city", look, { near: 760, far: 980, high: 60, foot: -10, layers: 2, color: "#27307c", seed: 4 }); y.extra.push(line);
  yield; fireworks(y);
}
const LOOK = { power: 2.1, fill: 1.6, hazeFrom: 90, hazeTo: 620, haze: "#4a4699", top: "#0e0f42", mid: "#322c88", horizon: "#8062c4", low: "#241f60", key: "#ffdcb8", sky: "#8c9cff" };

/** The tower in the middle of the spiral: stripes that turn with you, windows, a roof with a flag. */
function tower(y: Yard): void {
  const { kit: k, main } = y, c = paper().cells, { x, y: z, r } = TOWER, inner = r - 13.5, H = 44; k.put(x, PIER, z); const n = 32, rings: [number, number][] = []; for (let i = 0; i <= 11; i++) rings.push([inner * (1 - 0.36 * (i / 11)) + (i === 0 ? 1 : 0), (i / 11) * H]);
  k.round(0, 0, 0, rings, n, (j, i) => ({ color: ["#ff3f7f", "#fff3e4", "#ff3f7f", "#fff3e4", "#7a3fe0", "#fff3e4", "#ffb52e", "#fff3e4"][(((i + j * 2) >> 2) % 8 + 8) % 8], foot: 0.86, glow: 0.12 }));
  const top = rings[11][0]; k.round(0, H, 0, [[top + 3.4, 0], [top + 3.4, 1], [top + 0.4, 1.2], [top + 0.4, 5.4]], n, (j, i) => (j === 0 ? { color: i % 2 ? GOLD : PINK, glow: 2.6 } : j === 2 ? (i % 4 < 2 ? { color: "#ffe2a0", glow: 1.8 } : { color: "#fff3e4" }) : { color: NAVY })); k.round(0, H + 5.4, 0, [[top + 3, 0], [top * 0.55, 6.5], [1.2, 14], [0, 17]], n, (_, i) => ({ color: (i >> 1) % 2 ? "#ff3f7f" : "#ffb52e", foot: 0.85, glow: 0.2 }));
  k.pole(0, H + 21, 0, 0.18, 7, { color: "#fff3e4" }); k.ball(0, H + 28.3, 0, 0.7, { color: GOLD, glow: 4 }, 1, 1); y.glows.push({ x, y: PIER + H + 28.3, z, color: GOLD, size: 7, power: 0.9, floor: -400 }); for (let i = 0; i < 3; i++) k.quad([0, H + 24.4, 0], [5.4, H + 25, 0.4], [5.4, H + 26.4, 0.4], [0, H + 27, 0], { color: PINK, glow: 0.7 }), k.quad([5.4, H + 25, 0.4], [0, H + 24.4, 0], [0, H + 27, 0], [5.4, H + 26.4, 0.4], { color: PINK, glow: 0.7 });
  // Boards around it at the height of the road, windows, and rings of bulbs.
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 6.283 + 0.4, h = 30 - (i % 2) * 7, R = inner * (1 - 0.36 * (h / H)) + 0.7; k.put(x + Math.cos(a) * R, PIER + h, z + Math.sin(a) * R, a - Math.PI / 2); k.box(0, -0.2, -0.3, 13.6, 3.7, 0.3, { color: NAVY }); k.board(0, 0, 0, 13.2, 3.3, i % 2 ? c.start : c.tower, 1.3); }
  k.put(x, PIER, z); for (let h = 4; h < H; h += 6.2) { const R = inner * (1 - 0.36 * (h / H)) + 0.35; for (let i = 0; i < 40; i++) { const a = (i / 40) * 6.283; k.round(Math.cos(a) * R, h, Math.sin(a) * R, [[0, -0.24], [0.24, 0], [0, 0.24]], 4, { color: BULBS[i % 4], glow: 3.4 }); } } for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283; y.light.add(x + Math.cos(a) * (inner + 5), 6 + (i % 3) * 7, z + Math.sin(a) * (inner + 5), i % 2 ? PINK : GOLD, 1.3, 20); y.light.add(x + Math.cos(a) * 20, 30 + (i % 2) * 14, z + Math.sin(a) * 20, "#ffc8e8", 0.9, 24); }
  // Beams from the tower that carry the road.
  for (let s = 380; s < 745; s += 21) { const q = y.at(s, -y.wall(s, -1) - 0.4), a = Math.atan2(q.z - z, q.x - x), far = Math.hypot(q.z - z, q.x - x), h = q.y - 1.7 - PIER, R0 = inner * (1 - 0.36 * (h / H)) - 0.6; if (h < 3) continue; k.beam([Math.cos(a) * R0, h, Math.sin(a) * R0], [Math.cos(a) * (far + 1), h, Math.sin(a) * (far + 1)], 0.8, { color: "#ffd35a" }); k.beam([Math.cos(a) * R0, Math.max(0.5, h - 6), Math.sin(a) * R0], [Math.cos(a) * far, h - 0.3, Math.sin(a) * far], 0.55, { color: "#ffd35a" }); } void main;
}

/** An octopus as big as a house that sits in the sea outside the bowl, with one arm over the road. */
function octopus(y: Yard, s: number): void {
  const { kit: k } = y, w = y.wall(s, -1), o = y.at(s, -(w + 25)), road = y.at(s, 0), skin = "#ff6b4a", pale = "#ffd9a8", turn = o.turn; k.put(o.x, SEA + 6, o.z, turn);
  // x is along the road, z towards it.
  k.round(0, 0, 0, [[12, -8], [9, 0], [10.5, 5], [9, 10], [10.8, 14], [13, 20], [12.4, 26], [8.6, 31], [3.6, 33.6], [0, 34]], 18, (j, i) => ({ color: j === 3 || (j > 5 && (i * 7 + j * 3) % 11 === 0) ? "#ff9a5a" : skin, glow: 0.16 }));
  for (const e of [-1, 1]) { const x = -3.2 + e * 5.2, z = 10.4 - (e < 0 ? 2.2 : 0); k.ball(x, 21, z, 3.5, { color: "#fffdf2", glow: 0.75 }, 1.1, 2); k.ball(x - 1.5, 20.4, z + 2.4, 1.75, { color: "#15163a" }, 1.2, 1); k.ball(x - 2, 21.7, z + 3.7, 0.55, { color: "#ffffff", glow: 2 }, 1, 0); k.beam([x - 2.8, 25.4 + e * 0.6, z + 1.6], [x + 2.6, 25.4 - e * 0.6, z + 1.6], 0.8, { color: "#c23a2a" }); }
  k.round(1.5, 33, 0, [[7, 0], [7, 0.8], [4.2, 1], [4.4, 6.4], [0, 6.6]], 16, (j, i) => ({ color: j === 2 ? (i % 2 ? "#3dbbff" : "#fff6e0") : "#2a3ba8", glow: 0.3 })); k.round(1.5, 34.2, 0, [[4.5, 0], [4.55, 1.2]], 16, () => ({ color: GOLD, glow: 1.6 }));
  // Arms: each is a line through four places. The first two reach over the road and hold on to it.
  const up = road.y - (SEA + 6), arms: [V3, V3, V3, V3, number][] = [
    [[-7, -7, 8], [-14, up + 30, 14], [-12, up + 21, 25 + w], [-11, up - 1, 27 + w * 2.1], 2.1], [[8, -7, 5], [22, 20, 0], [24, up + 16, 14], [15, up + 9, 17], 1.9], [[-9, -7, 2], [-26, 14, -4], [-27, up + 15, 10], [-20, up + 7, 14], 1.9],
    [[4, -7, -8], [16, 12, -16], [26, 30, -14], [19, 32, -8], 1.8], [[-5, -7, -8], [-20, 10, -18], [-30, 28, -16], [-23, 31, -9], 1.8]];
  for (const [a, b, c2, d, r] of arms) { const at = (t: number): V3 => { const u = 1 - t, f = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t]; return [0, 1, 2].map((q) => a[q] * f[0] + b[q] * f[1] + c2[q] * f[2] + d[q] * f[3]) as unknown as V3; }, n = 16, line = Array.from({ length: n + 1 }, (_, i) => at(i / n)); tube(k, line, (t) => r * (1 - 0.78 * t), 7, (_, i) => ({ color: i === 0 || i === 6 ? pale : skin, glow: 0.18 }));
    for (let i = 3; i < n; i++) { const [x, h, z] = line[i], R = r * (1 - (0.78 * i) / n); k.ball(x, h - R * 0.95, z, 0.28 + R * 0.14, { color: BULBS[i % 4], glow: 3 }, 1, 0); if (i % 4 === 0) { const [lx, ly, lz] = k.world(x, h - R - 1, z); y.light.add(lx, ly, lz, GOLD, 1.2, 14); } } }
  for (const [x, h, z] of [[-14, 12, 16], [14, 14, 15], [0, 24, 20], [0, 8, 18]] as const) { const [a, b, c2] = k.world(x, h, z); y.light.add(a, b, c2, "#ffe0b8", 1.6, 24); } for (const e of [-9, 0, 9]) { const [a, , b] = k.world(e, 0, 11); y.glows.push({ x: a, y: 12, z: b, color: "#ff7a4a", size: 0, power: 0.8, floor: SEA, sea: true }); }
}

/** A pirate ship in the water between the Plank and the bowl. */
function ship(y: Yard, x: number, z: number, turn: number): void {
  const { kit: k } = y, N = 9, L = 17, wood = ["#8a4a2a", "#a45c34", "#6e3a22"]; k.put(x, SEA - 0.6, z, turn);
  const half = (t: number) => 4.6 * Math.sin(Math.min(1, 0.32 + t * 0.95) * Math.PI) ** 0.55, deck = (t: number) => 5 + 3 * (2 * t - 1) ** 2 + (t < 0.24 ? 2.6 : 0), X = (t: number) => (t - 0.5) * L * 2;
  for (let i = 0; i < N; i++) { const t = i / N, t2 = (i + 1) / N, a = half(t), b = Math.max(0.05, half(t2)), h = deck(t), h2 = i === 1 ? deck(0.239) : deck(t2);
    for (const e of [-1, 1]) for (let j = 0; j < 3; j++) { const lo = j / 3, hi = (j + 1) / 3, f = 0.62 + 0.38 * lo, g = 0.62 + 0.38 * hi, A: V3 = [X(t), h * lo, e * a * f], B: V3 = [X(t2), h2 * lo, e * b * f], C: V3 = [X(t2), h2 * hi, e * b * g], D: V3 = [X(t), h * hi, e * a * g], q: Paint = { color: wood[j], foot: 0.85, glow: 0.05 }; if (e > 0) k.quad(A, B, C, D, q); else k.quad(B, A, D, C, q); }
    k.quad([X(t), h - 0.7, a], [X(t2), h2 - 0.7, b], [X(t2), h2 - 0.7, -b], [X(t), h - 0.7, -a], { color: "#c99a62" }); for (const e of [-1, 1]) { k.beam([X(t), h + 0.1, e * a], [X(t2), h2 + 0.1, e * b], 0.34, { color: GOLD, glow: 0.7 }); if (i > 1 && i < 8) k.round(X(t) + 1.6, 3.1, e * (a * 0.93 + 0.05), [[0, -0.5], [0.55, 0], [0, 0.5]], 5, { color: "#ffd98a", glow: 1.8 }); } }
  { const a = half(0); k.quad([-L, 0, -a * 0.62], [-L, 0, a * 0.62], [-L, deck(0), a], [-L, deck(0), -a], { color: "#7a3f24" }); for (const e of [-1, 0, 1]) k.quad([-L - 0.05, 6.6, e * 1.5 - 0.5], [-L - 0.05, 6.6, e * 1.5 + 0.5], [-L - 0.05, 8.4, e * 1.5 + 0.5], [-L - 0.05, 8.4, e * 1.5 - 0.5], { color: "#ffdc94", glow: 2 }); k.beam([L - 1.5, 7.4, 0], [L + 7, 11, 0], 0.5, { color: "#6e3a22" }); }
  for (const [mx, H, sw] of [[-7, 24, 5.6], [5, 27, 6.4]] as const) { k.pole(mx, 4, 0, 0.36, H, { color: "#6e3a22" }, 7, 0.2); for (const [lo, hi, s2] of [[9, 16.5, 1], [17.6, 23, 0.74]] as const) { const w2 = sw * s2; k.beam([mx + 0.3, hi + 0.2, -w2 - 0.6], [mx + 0.3, hi + 0.2, w2 + 0.6], 0.3, { color: "#6e3a22" });
      for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) { const P = (u: number, v: number): V3 => [mx + 0.5 + 2.1 * Math.sin(v * Math.PI) * (1 - 0.5 * (2 * u - 1) ** 2), lo + (hi - lo) * v, (2 * u - 1) * w2 * (1.06 - 0.06 * v)], q: Paint = { color: i % 2 ? "#ff3f5f" : "#fff6e0", glow: 0.22 }, a = P(i / 6, j / 3), b = P((i + 1) / 6, j / 3), c = P((i + 1) / 6, (j + 1) / 3), d = P(i / 6, (j + 1) / 3); k.quad(a, b, c, d, q); k.quad(b, a, d, c, q); } }
    for (const e of [-1, 1]) for (let i = 1; i < 9; i++) { const t = i / 9; k.round(mx, 4 + H * (1 - t) + 2.2 * t, e * 4.4 * t, [[0, 0], [0.2, 0.2], [0, 0.4]], 4, { color: BULBS[i % 4], glow: 3.2 }); } k.tri([mx, 4 + H + 1.8, 0], [mx, 4 + H, 0], [mx - 4, 4 + H + 0.9, 0], { color: "#ffd23d", glow: 0.5 }); k.tri([mx, 4 + H, 0], [mx, 4 + H + 1.8, 0], [mx - 4, 4 + H + 0.9, 0], { color: "#ffd23d", glow: 0.5 }); }
  for (const [a, h, b] of [[-L - 0.6, 10.5, 0], [L + 6, 9.4, 0], [-1, 9, 4], [-1, 9, -4]] as const) { const [p, q, r] = k.world(a, h, b); k.ball(a, h, b, 0.42, { color: "#ffe0a0", glow: 3.4 }, 1.2, 0); y.lamp(p, q, r, "#ffc070", { size: 2.4, power: 2, reach: 18, bright: 0.6, floor: SEA, sea: true }); }
  for (const e of [-1, 1]) for (const a of [-8, 6]) { const [p, q, r] = k.world(a + 6, 16, e * 6); y.light.add(p, q, r, "#ffe6c8", 1.5, 18); }
}

/** A tower that lifts a ring of seats and lets it fall. */
function drop(y: Yard, s: number, side: number): void {
  const { kit: k } = y, o = y.at(s, side * (y.wall(s, side) + 13)), H = 66, B = 1.5, w: Paint = { color: "#f4f0ff", glow: 0.12 }; k.put(o.x, SEA - 1, o.z, 0.4); k.round(0, 0, 0, [[7, 0], [7, 5], [0, 5.05]], 12, { color: "#8a5c34" }); k.round(0, 5, 0, [[4.4, 0], [4.4, 1.6], [0, 1.65]], 12, (_, i) => ({ color: i % 2 ? "#ff3f7f" : "#fff3dc", glow: 0.3 }));
  for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { k.beam([a * B, 5, b * B], [a * B, H, b * B], 0.42, { color: "#3dbbff", glow: 0.5 }); for (let h = 8; h < H - 1; h += 3) k.round(a * (B + 0.3), h, b * (B + 0.3), [[0, 0], [0.24, 0.24], [0, 0.48]], 4, { color: BULBS[(h / 3 + a) & 3], glow: 3.4 }); }
  for (let h = 6; h < H - 4; h += 6) for (const [a, b, c, d] of [[-1, -1, 1, -1], [1, -1, 1, 1], [1, 1, -1, 1], [-1, 1, -1, -1]]) k.beam([a * B, h, b * B], [c * B, h + 6, d * B], 0.2, w);
  k.round(0, H, 0, [[2.6, 0], [3.4, 1.6], [0, 5]], 10, (_, i) => ({ color: i % 2 ? GOLD : "#ff3f7f", glow: 1.2 })); k.ball(0, H + 6, 0, 1.1, { color: GOLD, glow: 4 }, 1, 1); y.glows.push({ x: o.x, y: SEA + H + 5, z: o.z, color: GOLD, size: 9, power: 0.8, floor: SEA, sea: true }); for (let h = 8; h < H; h += 9) y.light.add(o.x, SEA + h, o.z, h % 2 ? "#ffd8a0" : CYAN, 1.2, 15);
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.round(0, 0, 0, [[2.2, 0], [3.6, 0.3], [3.6, 1], [2.2, 1.2]], 16, (j, i) => ({ color: j === 1 ? (i % 2 ? GOLD : "#ff5fa8") : "#fff3dc", glow: j === 1 ? 2 : 0.3 })); for (let i = 0; i < 12; i++) { const a = (i / 12) * 6.283, x = Math.cos(a) * 4, z = Math.sin(a) * 4; m.ball(x, 0.6, z, 0.42, { color: ["#ff5f5f", "#4cc9f0", "#ffd166", "#6fe38c"][i % 4], glow: 0.2 }, 1.2, 0); m.ball(x, 1.35, z, 0.36, { color: ["#ff5f5f", "#4cc9f0", "#ffd166", "#6fe38c"][i % 4], glow: 0.2 }, 1, 1); }
  const ring = m.whole(false); ring.position.set(o.x, SEA + 8, o.z); y.extra.push(ring); y.moving.push((time) => { const t = (time % 11) / 11, h = t < 0.6 ? (t / 0.6) ** 0.9 : t < 0.74 ? 1 : t < 0.86 ? 1 - ((t - 0.74) / 0.12) ** 2 * 0.94 : 0.06 * (1 - (t - 0.86) / 0.14); ring.position.y = SEA + 8 + h * (H - 14); ring.rotation.y = time * 0.3; });
}

/** A big wheel that stands over the road. You drive through below its cabins. */
function wheel(y: Yard): void {
  const { kit: k } = y, s = 92, q = y.at(s, 0), R = 25, h = q.y + 34, m = new Kit(y.light, true), turn = q.turn + Math.PI / 2, metal: Paint = { color: "#f4f0ff", glow: 0.15 }; m.put(0, 0, 0);
  const n = 24, P = (i: number, r: number, z: number): V3 => { const a = (i / n) * 6.2832; return [Math.cos(a) * r, Math.sin(a) * r, z]; };
  for (const z of [-1.6, 1.6]) for (let i = 0; i < n; i++) { m.beam(P(i, R, z), P(i + 1, R, z), 0.34, metal); m.beam(P(i, R - 3, z), P(i + 1, R - 3, z), 0.2, metal); m.beam(P(i, R, z), P(i + 1, R - 3, z), 0.14, metal); if (i % 2 === 0) m.beam(P(i, 1.4, z * 0.6), P(i, R, z), 0.2, metal); for (let b = 0; b < 3; b++) { const [x, u] = P(i + b / 3, R + 0.35, 0); m.round(x, u - 0.26, z * 1.12, [[0, 0], [0.26, 0.26], [0, 0.52]], 4, { color: BULBS[(i + b) % 4], glow: 3.6 }); } if (i % 2 === 0) for (let b = 3; b < 22; b += 2.6) { const [x, u] = P(i, b, 0); m.round(x, u - 0.18, z * (0.7 + b * 0.02), [[0, 0], [0.18, 0.18], [0, 0.36]], 4, { color: i % 4 ? CYAN : PINK, glow: 3 }); } }
  for (let i = 0; i < n; i += 2) m.beam(P(i, R, -1.6), P(i, R, 1.6), 0.24, metal); m.beam([0, 0, -3.4], [0, 0, 3.4], 1.6, { color: "#ff5fa8" }); for (const e of [-1, 1]) m.round(0, 0, 0, [], 3, metal), m.ball(0, 0, e * 3.4, 1.3, { color: GOLD, glow: 2.4 }, 1, 1);
  const w = m.whole(false), spin = new THREE.Group(); spin.add(w); w.matrixAutoUpdate = true; spin.position.set(q.x, h, q.z); spin.rotation.y = -turn; y.extra.push(spin);
  const cab = new Kit(y.light, true); cab.put(0, 0, 0); cab.round(0, -2.6, 0, [[0.5, 0], [1.25, 0.35], [1.25, 1.25]], 10, { color: "#ffffff" }); cab.round(0, -1.35, 0, [[1.1, 0], [1.1, 0.75]], 10, { color: "#ffe0a0", glow: 1.5 }); cab.round(0, -0.6, 0, [[1.5, 0], [0.9, 0.55], [0, 0.7]], 10, { color: "#fff3e4" }); const cm = cab.whole(false), cabs = new THREE.InstancedMesh(cm.geometry, cm.material as THREE.Material, 12), o = new THREE.Object3D(), col = new THREE.Color(); for (let i = 0; i < 12; i++) cabs.setColorAt(i, col.set(["#ff5f8f", "#ffd23d", "#5cc8ff", "#8dff9a"][i % 4])); cabs.frustumCulled = false; y.extra.push(cabs);
  y.moving.push((time) => { const a = time * 0.16; w.rotation.z = a; for (let i = 0; i < 12; i++) { const g = a + (i / 12) * 6.2832, u = Math.cos(g) * R; o.position.set(q.x + Math.cos(turn) * u, h + Math.sin(g) * R, q.z + Math.sin(turn) * u); o.rotation.set(0, -turn, 0.1 * Math.sin(time * 0.9 + i)); o.updateMatrix(); cabs.setMatrixAt(i, o.matrix); } cabs.instanceMatrix.needsUpdate = true; });
  // Two legs on each side of the road.
  k.put(q.x, 0, q.z, turn); const wide = Math.max(y.wall(s, 1), y.wall(s, -1)) + 4; for (const z of [-3, 3]) for (const e of [-1, 1]) { k.beam([e * (wide + 8), PIER, z * 1.8], [0, h, z], 1, { color: "#ff5fa8" }); for (let b = 0; b < 12; b++) { const t = b / 12; k.round(e * (wide + 8) * (1 - t), PIER + (h - PIER) * t + 0.3, z * 1.8 + (z - z * 1.8) * t + Math.sign(z) * 0.6, [[0, 0], [0.24, 0.24], [0, 0.48]], 4, { color: GOLD, glow: 3.4 }); } } y.glows.push({ x: q.x, y: h, z: q.z, color: PINK, size: 16, power: 0.35, floor: -400 }); for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283; y.light.add(q.x + Math.cos(turn) * Math.cos(a) * R, h + Math.sin(a) * R, q.z + Math.sin(turn) * Math.cos(a) * R, BULBS[i % 4], 1.4, 24); }
}

/** A roller coaster that goes over the road, with a train. */
function coaster(y: Yard, high: (x: number, z: number) => number): void {
  const { kit: k } = y, at = (t: number): V3 => { const a = t * 6.2832, r = 1 + 0.12 * Math.sin(a * 2 + 1); return [158 + Math.cos(a) * 70 * r, 20 + 9 * Math.sin(a * 2 + 0.6) + 5 * Math.sin(a * 5), -12 + Math.sin(a) * 60 * r]; }, N = 110, p = Array.from({ length: N + 1 }, (_, i) => at(i / N)), red: Paint = { color: "#ff3f7f", glow: 0.35 }, w: Paint = { color: "#e9e0ff" };
  for (let i = 0; i < N; i++) { const a = p[i], b = p[i + 1]; k.put(a[0], a[1], a[2]); const d = Math.hypot(b[0] - a[0], b[2] - a[2]) || 1, nx = -(b[2] - a[2]) / d, nz = (b[0] - a[0]) / d, o = (v: V3, e: number, h: number): V3 => [v[0] - a[0] + nx * e, v[1] - a[1] + h, v[2] - a[2] + nz * e]; for (const e of [-0.9, 0.9]) k.beam(o(a, e, 0), o(b, e, 0), 0.26, red); k.beam(o(a, 0, -0.9), o(b, 0, -0.9), 0.4, red); k.beam(o(a, -0.9, 0), o(a, 0.9, 0), 0.16, w); k.beam(o(a, -0.9, 0), o(a, 0, -0.9), 0.14, w); k.beam(o(a, 0.9, 0), o(a, 0, -0.9), 0.14, w); if (i % 2 === 0) k.round(0, -1.5, 0, [[0, 0], [0.22, 0.22], [0, 0.44]], 4, { color: BULBS[(i >> 1) % 4], glow: 3.2 });
    if (i % 5 === 0 && y.free(a[0], a[2]) > 2.6) { const low = high(a[0], a[2]) - 1, h = a[1] - 1.1; for (const e of [-1, 1]) k.beam([nx * e * (h - low) * 0.16, low - a[1], nz * e * (h - low) * 0.16], [0, h - a[1], 0], 0.36, w); for (let v = low + 5; v < h - 3; v += 6) { const g = (h - v) * 0.16; k.beam([nx * g, v - a[1], nz * g], [-nx * g, v - a[1], -nz * g], 0.22, w); } } }
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.box(0, 0.15, 0, 2.3, 0.9, 1.7, { color: "#ffffff" }, { tipX: 1.12, under: true }); m.box(-0.8, 1, 0, 0.35, 0.8, 1.6, { color: "#2a2160" }); for (const e of [-0.42, 0.42]) { m.ball(0, 1.55, e, 0.36, { color: "#ffe14a" }, 1, 1); m.ball(0.2, 1.52, e, 0.24, { color: "#14142a" }, 0.8, 0); m.beam([0, 1.1, e], [0.15, 2.3, e * 1.5], 0.14, { color: "#fff3e4" }); }
  const cm = m.whole(false), cars = new THREE.InstancedMesh(cm.geometry, cm.material as THREE.Material, 6), o = new THREE.Object3D(), c = new THREE.Color(); for (let i = 0; i < 6; i++) cars.setColorAt(i, c.set(["#ffb52e", "#ff5f8f", "#5cc8ff"][i % 3])); cars.frustumCulled = false; y.extra.push(cars); const v = new THREE.Vector3();
  let t = 0; y.moving.push((_, dt) => { t = (t + dt * 0.046 * (1.25 - (at(t)[1] - 10) / 40)) % 1; for (let i = 0; i < 6; i++) { const g = (t - i * 0.0062 + 1) % 1, a = at(g), b = at((g + 0.004) % 1); o.position.set(...a); o.rotation.set(0, 0, 0); o.lookAt(v.set(...b)); o.rotateY(-Math.PI / 2); o.updateMatrix(); cars.setMatrixAt(i, o.matrix); } cars.instanceMatrix.needsUpdate = true; });
}

/** A whale of wood and paint. The road goes in at its mouth and out at its tail. */
function whale(y: Yard): void {
  const { kit: k, main } = y, from = 1143, to = 1187, skin = ["#3d8fe0", "#4aa2f0", "#3582d0"], size = (p: number) => Math.sin(Math.min(1, 0.3 + p * 0.95) * Math.PI * 0.86 + 0.16) ** 0.6, W = y.wall(1160, 1) + 1.6;
  const body = (p: number, inside: boolean): [number, number][] => { const g = 0.82 + 0.34 * Math.sin(Math.min(1, p * 1.05 + 0.18) * 2.8), wide = W + (inside ? 0 : 3.6 * g), h = inside ? 8.6 : 9 + 5.4 * g; return bow(wide, h, 12, -1.5, 0.82); }; void size;
  sweep(k, main, from, to, 4, (_, p) => body(p, false), (i, j) => ({ color: j < 1 || j > 10 ? "#dff1ff" : skin[(i + j) % 3] }), false); sweep(k, main, from, to, 4, (_, p) => body(p, true), (i, j) => ({ color: i % 2 ? "#ff7a9c" : "#ff94b0", foot: 0.8, glow: j % 3 === 1 ? 0.5 : 0.16 }));
  for (const [s, p, way] of [[from, 0, 1], [to, 1, -1]] as const) { const q = y.at(s, 0), a = body(p, true), b = body(p, false); k.put(q.x, q.y, q.z, q.turn); for (let j = 0; j < 12; j++) { const A: V3 = [0, a[j][1], a[j][0]], B: V3 = [0, b[j][1], b[j][0]], C: V3 = [0, b[j + 1][1], b[j + 1][0]], D: V3 = [0, a[j + 1][1], a[j + 1][0]]; if (way > 0) k.quad(D, A, B, C, { color: "#ffd9e4", glow: 0.35 }); else k.quad(A, D, C, B, { color: skin[1] }); } }
  const q = y.at(from, 0), b = body(0, false), a = body(0, true); k.put(q.x, q.y, q.z, q.turn);
  // Teeth, eyes that look at you, a fountain on its back, and a tail.
  for (let j = 2; j < 11; j++) { const [z, u] = a[j], [z2, u2] = a[j - 1], mz = (z + z2) / 2, mu = (u + u2) / 2; k.quad([-0.1, mu - 1.9, mz * 0.9 - 0.12], [-0.1, mu - 1.9, mz * 0.9 + 0.12], [-0.1, mu + 0.3, mz + 0.95], [-0.1, mu + 0.3, mz - 0.95], { color: "#fffdf4", glow: 0.7 }); }
  for (const e of [-1, 1]) { const z = e * b[3][0] * 0.92, u = b[3][1] + 0.3; k.ball(-0.2, u, z, 2.1, { color: "#ffffff", glow: 0.7 }, 1.15, 1, 0.85); k.ball(-1.5, u - 0.1, z - e * 0.45, 1.15, { color: "#15163a" }, 1.2, 1); k.ball(-2.35, u + 0.5, z - e * 0.15, 0.36, { color: "#ffffff", glow: 1.6 }, 1, 0); k.beam([-1, u + 2.6, z - e * 1.6], [-1, u + 3.2, z + e * 1.6], 0.55, { color: "#1f5fa8" }); }
  { const m = y.at((from + to) / 2, 0); k.put(m.x, m.y + 14, m.z, m.turn); k.pole(0, -0.6, 0, 0.9, 1.2, { color: "#2a6ab8" }, 10); for (let i = 0; i < 9; i++) { const g = (i / 9) * 6.283; k.beam([0, 0.5, 0], [Math.cos(g) * 1.4, 4.6, Math.sin(g) * 1.4], 0.3, { color: CYAN, glow: 2 }); k.beam([Math.cos(g) * 1.4, 4.6, Math.sin(g) * 1.4], [Math.cos(g) * 3.4, 3.2, Math.sin(g) * 3.4], 0.26, { color: CYAN, glow: 2 }); } y.lamp(m.x, m.y + 19, m.z, CYAN, { size: 6, power: 1.3, reach: 22, bright: 0.5 }); }
  { const m = y.at(to + 3, y.wall(to, -1) * -1 - 6); k.put(m.x, m.y + 5, m.z, m.turn); for (const e of [-1, 1]) for (const way of [0, 1]) { const Q: [V3, V3, V3] = [[0, 0, 0], [5.5, 7.5, e * 6], [1.6, 7, e * 1.2]]; if ((e > 0) === !!way) k.tri(Q[0], Q[1], Q[2], { color: skin[1] }); else k.tri(Q[1], Q[0], Q[2], { color: skin[0] }); } k.beam([-5, -5, 2], [0.6, 2, 0], 2.2, { color: skin[2] }); }
  for (let s = from + 4; s < to; s += 9) { const m = y.at(s, 0, 7.6); y.light.add(m.x, m.y, m.z, s % 2 ? PINK : "#ffb0d0", 1.8, 14); for (const e of [-1, 1]) { const g = y.at(s, e * (W - 1.2), 5.4); k.put(g.x, g.y, g.z); k.ball(0, 0, 0, 0.3, { color: "#fff0b0", glow: 3.4 }, 1, 0); } }
  y.light.add(q.x - Math.cos(q.turn) * 5, q.y + 9, q.z - Math.sin(q.turn) * 5, "#cfe8ff", 1.5, 20);
}

/** Horses under a roof of bulbs. */
function carousel(y: Yard, x: number, z: number, taken: [number, number, number][], ok: (x: number, z: number, r: number) => boolean): void {
  if (!ok(x, z, 9)) { x = -140; z = 78; if (!ok(x, z, 9)) return; } taken.push([x, z, 10]);
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.round(0, 0, 0, [[8, 0], [8, 0.6], [0, 0.61]], 20, { color: "#ffd6ea" }); m.round(0, 0.6, 0, [[2, 0], [2, 5.4]], 12, (_, i) => ({ color: i % 2 ? "#ff5fa8" : "#fff3e4", glow: 0.4 })); m.round(0, 5.6, 0, [[8.4, 0], [8.4, 1.1]], 20, (_, i) => ({ color: i % 2 ? GOLD : "#fff3e4", glow: 1.1 })); m.round(0, 6.7, 0, [[8.6, 0], [3, 2.4], [0, 3.8]], 20, (_, i) => ({ color: i % 2 ? "#ff5fa8" : "#fff3e4", glow: 0.25 })); m.round(0, 5.58, 0, [[0, 0], [8.4, 0.01]], 20, { color: "#ffe6b0", glow: 0.8 });
  for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, h = 1.6 + Math.sin(i * 2.4) * 0.5, X = Math.cos(a) * 6, Z = Math.sin(a) * 6; m.pole(X, 0.6, Z, 0.07, 5, { color: GOLD, glow: 0.6 }, 5); m.ball(X, h, Z, 0.62, { color: ["#ffffff", "#ffb0d0", "#a8e0ff"][i % 3] }, 0.8, 1); const f: V3 = [-Math.sin(a), 0, Math.cos(a)]; m.beam([X + f[0] * 0.5, h + 0.2, Z + f[2] * 0.5], [X + f[0] * 0.95, h + 1, Z + f[2] * 0.95], 0.34, { color: ["#ffffff", "#ffb0d0", "#a8e0ff"][i % 3] }); m.beam([X + f[0] * 0.85, h + 1, Z + f[2] * 0.85], [X + f[0] * 1.4, h + 0.8, Z + f[2] * 1.4], 0.26, { color: "#ffffff" }); for (const e of [-0.4, 0.4]) m.beam([X + f[0] * e, h - 0.3, Z + f[2] * e], [X + f[0] * e * 1.6, h - 1, Z + f[2] * e * 1.6], 0.14, { color: "#ffffff" }); }
  const mesh = m.whole(false); mesh.position.set(x, PIER, z); y.extra.push(mesh); y.moving.push((t) => { mesh.rotation.y = -t * 0.5; }); for (let i = 0; i < 5; i++) y.light.add(x + Math.cos(i * 1.257) * 9, 4, z + Math.sin(i * 1.257) * 9, GOLD, 1.4, 13); y.glows.push({ x, y: PIER + 6, z, color: GOLD, size: 9, power: 0.4, floor: PIER });
}

/** Rockets over the sea now and then: points that only the shader moves. */
function fireworks(y: Yard): void {
  const each = 90, sets = 5, at: number[] = [], id: number[] = []; for (let s = 0; s < sets; s++) for (let i = 0; i < each; i++) { const u = y.rnd() * 2 - 1, a = y.rnd() * 6.283, r = Math.sqrt(1 - u * u) * (0.85 + y.rnd() * 0.15); at.push(Math.cos(a) * r, u, Math.sin(a) * r); id.push(s, y.rnd()); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("who", new THREE.Float32BufferAttribute(id, 2)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: clock }, vertexShader: "attribute vec2 who; uniform float time; varying vec3 c; float r(float x) { return fract(sin(x * 78.233) * 43758.5); } void main() { float T = time / 4.6 + who.x * .37, n = floor(T), t = fract(T) * 4.6, k = r(n * 1.7 + who.x * 9.); float a = k * 6.283; vec3 o = vec3(cos(a) * 330., 95. + 40. * r(n + who.x), sin(a) * 300.); float b = 1. - exp(-t * 1.9); vec3 p = o + position * b * (30. + 18. * k) + vec3(0., -3.2 * t * t, 0.); vec3 h = .55 + .45 * cos(6.283 * (k * 3. + vec3(0., .33, .67))); c = h * 3. * smoothstep(3.4, .6, t) * step(.35, r(n * 3.1 + who.x)) * (.6 + .4 * sin(time * 30. + who.y * 90.)); vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp(900. / -v.z, 1.5, 6.); gl_Position = projectionMatrix * v; }", fragmentShader: "varying vec3 c; void main() { float d = length(gl_PointCoord - .5); gl_FragColor = vec4(c * smoothstep(.5, .1, d), 1.); }" }); const p = new THREE.Points(g, m); p.frustumCulled = false; p.renderOrder = 4; y.extra.push(p);
}

export const funfair: Site = {
  look: () => ({ mood: "night", light: { below: "none", look: LOOK }, air: 0.42, wet: 0.35, gate: { glow: 0.75, color: "#2a3058", lamp: "#fff0d0" }, sea: { high: -5 }, fence: "#c8a8ff", tyres: ["#ffd23d", "#ff4fa0"],
  road: { style: 2, road: "#a5865a", kerb: ["#ff3f7f", "#fff3dc"], line: "#fff3c8", ground: { tarmac: "#8a6a42", grass: "#4f8a4a", sand: "#c98d55", snow: "#dfe8f5" }, wall: { tall: 1, color: "#3a56c8", cap: "#ffe6b0", strip: "#ffc24a", back: "#2c3f98", boards: 0.5 }, deck: { color: "#7a5230", leg: "#f0e6ff", every: 20 }, sign: paper().cells.turn } }),
  plan: (t) => { const pier = pierOf({ main: t.paths[0], t }); return { ground: ground(pier), build: (y) => build(y, pier) }; },
};

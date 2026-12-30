import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { water } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { Town } from "../../../../core/client/town.ts";
import { nearest, type Track } from "../../track.ts";
import type { RGB } from "./kit.ts";
import { rgb, type Steps, type Paint, type V3 } from "./kit.ts";
import { landOf, lines, sweep } from "./land.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { OWN_ROAD, quayRoad } from "./quayroad.ts";
import type { Sides } from "./road.ts";
import { beacon, cat, facade, fishStall, liner, roof, skySign, steam, tiles, umbrella, wetRoad } from "./wetnight.ts";
import { boat, container, crane, dave, ferry, palm, stall, string, yacht } from "./shapes.ts";

// A harbour city by night, just after rain: the quay with ships, a drawbridge that stands open, a tunnel below a hotel, and the fish market. What makes it wet and lived in is in wetnight.ts.

const TUNNEL = [1168, 1292] as const;
const CANAL = [109, 143] as const, QUAY = -14.6, WATER = -1.5, STREET = -0.24, WARM = "#ffb765", COLD = "#9fd8ff", PINK = "#ff5fc8", CYAN = "#3df0ff";
const inCanal = (x: number, z: number) => x > CANAL[0] && x < CANAL[1] && z > 178;
const hole = (x: number, z: number) => z < QUAY || inCanal(x, z);

/** The street, and lower where a banked road next to it goes down. */
function groundOf(t: Track): (x: number, z: number) => number {
  const low: [number, number, number, number][] = []; for (const p of t.paths) for (let i = 0; i < p.n; i += 2) { const wide = p.half[i] + Math.max(p.left[i], p.right[i]), down = STREET + 0.12 - (p.z[i] - Math.abs(p.tilt[i]) * wide); if (down > 0) low.push([p.x[i], p.y[i], wide, down]); }
  return (x, z) => { if (hole(x, z)) return WATER; let most = 0; for (const [a, b, wide, down] of low) { const f = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)) - wide; if (f < 20) most = Math.max(most, down * Math.min(1, (20 - f) / 8)); } return STREET - most; };
}

/** Low walls where there is water to look at: along the quay, and on the bridge over the canal. */
const low = (t: Track): NonNullable<Sides["low"]> => (path, s, side) => { if (path) return false; const p = t.paths[0], i = nearest(p, s), x = p.x[i], z = p.y[i]; return (side < 0 && Math.abs(z) < 3 && x > -240 && x < 306) || (z > 205 && x > CANAL[0] - 52 && x < CANAL[1] + 46); };

/** The windows of the town are drawn by a shader. The light version of the graphics has none, so there the walls get a small picture with windows. */
let panes: THREE.MeshLambertMaterial | null = null;
function lights(m: THREE.Mesh): THREE.Mesh {
  if (!software) return m;
  const draw = (wall: string, glass: (n: number) => string) => { const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!; g.fillStyle = wall; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 64; i++) { const x = (i & 7) * 32 + 10, y = (i >> 3) * 32 + 8; g.fillStyle = glass(i); g.fillRect(x, y, 12, 17); g.fillStyle = wall; g.fillRect(x + 5, y, 2, 17); g.fillRect(x, y + 6, 12, 2); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }, on = (n: number) => (n * 37 + (n >> 3) * 11) % 64 < 23, warm = ["#ffd58a", "#ffe6b8", "#f2b45c", "#ffcf80", "#bfe0ff"];
  panes ??= new THREE.MeshLambertMaterial({ vertexColors: true, map: draw("#ffffff", (n) => (on(n) ? warm[n % 5] : n % 3 ? "#59618a" : "#7480ac")), emissive: "#ffffff", emissiveMap: draw("#000000", (n) => (on(n) ? ["#c08a42", "#a88e62", "#a5702c", "#b8843c", "#5c7c98"][n % 5] : "#000000")) });
  const w = m.geometry.getAttribute("wall"), k = m.geometry.getAttribute("kind"), uv = new Float32Array(w.count * 2); for (let i = 0; i < w.count; i++) if (k.getX(i) < 0.5) { const s = Math.round(k.getY(i)); uv[i * 2] = w.getX(i) / 13.6 + s / 8; uv[i * 2 + 1] = w.getY(i) / 15.2 + (s % 5) / 8; } else uv[i * 2] = uv[i * 2 + 1] = 0.01;
  m.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); (m.material as THREE.Material).dispose(); m.material = panes; return m;
}

/** On slow computers roofs are empty: what stands on them is most of the shape of a town, and you hardly see it. */
class City extends Town { override box(x: number, y: number, z: number, w: number, h: number, d: number, color: THREE.ColorRepresentation, kind?: number): void { if (software && (h < 0.5 || Math.max(w, d) < 2)) return; super.box(x, y, z, w, h, d, color, kind); } }

function* build(y: Yard): Steps {
  const { kit: k, rnd, main } = y, c = paper().cells, P = paper().sponsors;
  // Lamps along the road: warm in the streets, cold on the bridge, and none in the tunnel, which has its own.
  const [T0, T1] = TUNNEL;
  yield; for (let s = 8, n = 0; s < main.length; s += 27, n++) { if ((s > T0 - 6 && s < T1 + 6) || Math.abs(s - 1031) < 20) continue; const up = s > 700 && s < T0; y.post(s, n % 2 ? 1 : -1, up ? COLD : WARM, { pole: up ? "#4a568c" : "#2b3050", power: up ? 2.6 : 3 }); }

  // The start: stands on the side of the city, and the lights.
  yield; y.stand(-52, 1, 60, { rows: 8, roof: "#ff4f86", board: c.start }); yield; y.stand(28, 1, 48, { rows: 7, roof: "#3d7bff" }); yield; y.stand(-128, 1, 48, { rows: 6, roof: "#ffc93d" });
  yield; y.arch(120, c.whoosh, { high: 7.4, glow: 1.2, lamp: WARM }); y.arch(-190, c.volt, { high: 7.4, glow: 1.2, lamp: WARM });
  yield; y.stand(1358, -1, 36, { rows: 7, off: 3, roof: "#29c3a5" }); yield; y.stand(527, -1, 36, { rows: 6, off: 2.6, roof: "#ff8a3d" }); yield; y.stand(1692, 1, 36, { rows: 5, roof: "#b46bff" });
  yield; for (const [s, side] of [[268, -1], [492, -1], [660, -1], [1340, -1], [1552, 1], [1770, -1], [1838, -1]] as const) y.brake(s, side);
  yield; y.arch(735, c.juice, { high: 7, lamp: COLD }); y.arch(1412, c.flare, { high: 7, lamp: PINK }); y.arch(598, c.bzzt, { high: 7, lamp: CYAN });

  yield; bridge(y); yield; tunnel(y, T0, T1); yield; market(y);

  // Which way the road lies from a place.
  const toRoad = (x: number, z: number): [number, number] => { let least = Infinity, a = 0, b = 0; for (const p of y.t.paths) for (let i = 0; i < p.n; i += 3) { const d = (p.x[i] - x) ** 2 + (p.y[i] - z) ** 2; if (d < least) { least = d; a = p.x[i] - x; b = p.y[i] - z; } } const l = Math.hypot(a, b) || 1; return [a / l, b / l]; };
  // The town: lots on a grid, high at the back, shops and lower houses along the road.
  const towns = Array.from({ length: 15 }, (_, i) => new City({ street: STREET, seed: 11 + i, lit: 0.4, haze: "#6a4a3c", walls: ["#5c6aa8", "#7a63a8", "#4a7fa8", "#8a6aa0", "#a86f78", "#5f8f96", "#9a7a62"], roofs: ["#4a4f86", "#6b4a78", "#3f6a80"] })), town = (x: number, z: number) => towns[Math.max(0, Math.min(4, Math.floor((x + 372) / 186))) + 5 * Math.max(0, Math.min(2, Math.floor((z + 8) / 150)))];
  yield; for (let x = -372; x < 560; x += 19) for (let z = -8; z < 440; z += 19) {
    yield;
    const px = x + (rnd() - 0.5) * 3, pz = z + (rnd() - 0.5) * 3, free = y.free(px, pz); if (free < 11.5 || pz < 20 || free > 105 || (px > CANAL[0] - 13 && px < CANAL[1] + 13 && pz > 164)) continue;
    // Nothing on stands, and room for the docks.
    if ((pz < 44 && px > -145 && px < 75) || (px > 340 && px < 440 && pz > 150 && pz < 270 && free < 40) || (px > -240 && px < -180 && pz > 262) || (Math.abs(px + 155) < 22 && pz > 74 && pz < 148)) continue;
    if (y.taken.some((q) => Math.hypot(q.x - px, q.z - pz) < q.r + 8.5)) continue;
    const near = free < 26, w = 12.5 + rnd() * 3.5, d = 12.5 + rnd() * 3.5, tall = near ? 7 + rnd() ** 2 * 15 : 13 + rnd() ** 1.7 * 42; if (!near && rnd() < 0.18) continue;
    const high = 3.2 + Math.round(tall / 1.9) * 1.9;
    town(px, pz).house({ x: px, z: pz, w, d, top: STREET + high, roof: tall > 13 ? "flat" : undefined });
    if (!software) {
      const seed = Math.round((px + 400) * 7 + (pz + 10) * 911), [dx, dz] = toRoad(px, pz);
      if (tall > 13 && free < 40) roof(k, px, STREET + high, pz, w, d, seed);
      // Further back, a sign here and there, high enough to rise above the houses in front.
      if (free >= 23 && free < 52 && tall > 14 && seed % 3 === 0) { const [nx, nz] = Math.abs(dx) > Math.abs(dz) ? [Math.sign(dx), 0] : [0, Math.sign(dz)]; skySign(k, px + (nx * w) / 2, STREET, pz + (nz * d) / 2, Math.atan2(-nx, nz), nx ? d : w, high, [c.noodles, c.hotel, c.arcade, c.fish, c.ferry][seed % 5], seed); }
      // The sides that look at the road get a front.
      if (near && free < 23) for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (nx * dx + nz * dz > 0.6) facade(y, px + (nx * w) / 2, STREET, pz + (nz * d) / 2, Math.atan2(-nx, nz), nx ? d : w, high, seed + nx * 3 + nz * 5);
    }
    if (near && rnd() < 0.5) { const h = 4 + rnd() * 3, side = rnd() < 0.5 ? 1 : -1, cell = [c.noodles, c.hotel, c.arcade, c.fish, c.ferry][Math.floor(rnd() * 5)], color = [PINK, CYAN, "#ffcf6a", "#8dff9a"][Math.floor(rnd() * 4)]; k.put(px, STREET, pz + side * (d / 2 + 0.3), side > 0 ? 0 : Math.PI); k.box(0, h - 0.1, -0.1, 5.8, 1.6, 0.25, { color }); k.board(0, h, 0.04, 5.6, 1.4, cell, 1.5); y.light.add(px, h, pz + side * (d / 2 + 2), color, 1.1, 13); }
  }
  // Towers that you see from everywhere, with a red lamp on top.
  yield; for (const [x, z, h, w] of [[60, 120, 74, 20], [28, 98, 58, 16], [96, 96, 66, 17], [250, 160, 86, 22], [286, 190, 60, 17], [395, 210, 52, 15], [-55, 190, 64, 18], [510, 60, 70, 20], [-300, 330, 70, 22], [40, 330, 80, 22], [200, 360, 66, 20], [-120, 360, 58, 20]] as const) { const t = town(x, z); if (y.free(x, z) < w * 0.75) continue; t.walls(x, z, w, w, STREET, h * 0.72, "#4f5d9c"); t.top(x, z, w, w, h * 0.72, "#30375f"); t.walls(x, z, w * 0.7, w * 0.7, h * 0.72, h, "#5f6db0"); t.top(x, z, w * 0.7, w * 0.7, h, "#30375f"); k.put(x, h, z); k.pole(0, 0, 0, 0.3, 9, { color: "#4a5488" }, 5, 0.1); y.glows.push({ x, y: h + 9, z, color: "#ff3048", size: 5, power: 0.8, floor: -400 }); for (const e of [-1, 1]) for (const f of [-1, 1]) k.box((e * w) / 2, -h * 0.28, (f * w) / 2, 0.35, 0.35, 0.35, { color: CYAN, glow: 2 }); for (const [a, b, u, v] of [[0, w / 2 + 0.1, w, 0.2], [0, -w / 2 - 0.1, w, 0.2], [w / 2 + 0.1, 0, 0.2, w], [-w / 2 - 0.1, 0, 0.2, w]]) k.box(a, -h * 0.28 - 0.25, b, u, 0.3, v, { color: [CYAN, PINK, "#ffd23d"][Math.floor(x + 400) % 3], glow: 2.2, foot: 1 }); }
  yield; for (const t of towns) { yield; const m = t.mesh(false); if (m.geometry.getAttribute("position").count) y.extra.push(lights(m)); }

  // The quay: palms, lanterns, and right behind the wall the water with boats, a ferry, and a crane on a barge.
  yield; for (let x = -243; x < 306; x += 31) palm(k, rnd, x + rnd() * 3, STREET, -13.7);
  yield; for (let x = -228; x < 300; x += 31) { k.put(x, STREET, QUAY + 0.8); k.pole(0, 0, 0, 0.1, 3.6, { color: "#2b3050" }); k.ball(0, 3.9, 0, 0.34, { color: "#ffe2b0", glow: 3.6 }, 1, 1); y.lamp(x, 3.9, QUAY + 0.8, "#ffc27a", { size: 1.2, power: 1.5, reach: 12, bright: 0.7, floor: WATER, sea: true }); }
  yield; for (let x = -240; x < 306; x += 7) { k.put(x, STREET, QUAY + 0.45); k.round(0, 0, 0, [[0.26, 0], [0.2, 0.4], [0.34, 0.5], [0.3, 0.7], [0, 0.72]], 6, { color: "#39427a" }); }
  // The last ferry has left without Dave.
  dave(k, -34, STREET, -13.7, -2.5, "wave");
  const PAINT = ["#ff5a5a", "#3dbbff", "#ffd23d", "#5fe08c", "#f4f6ff"], STRING = ["#ffd98a", "#ff8ad0", "#8ae6ff"], sea = (x: number, h: number, z: number, color: string, power = 0.7, size = 0) => { y.glows.push({ x, y: h, z, color, size, power, floor: WATER, sea: true }); };
  for (const [x, z, turn, size, hull, band] of [[-75, -46, 0.03, 1.12, "#24469c", "#f4f6ff"], [255, -84, 0.5, 1.5, "#a02348", "#fff4e6"], [-330, -120, -0.4, 1.3, "#0f6a6a", "#f4f6ff"]] as const) if (software) ferry(k, x, WATER, z, turn, size, [hull, band]); else liner(k, x, WATER, z, turn, size, hull, band);
  yield; for (let i = 0; i < 7; i++) sea(-108 + i * 11, 6 + (i % 3) * 3, -38, "#ffcf8a", 0.55); for (let i = 0; i < 5; i++) sea(222 + i * 14, 8 + (i % 2) * 5, -68 - i * 6, "#ffcf8a", 0.55);
  yield; for (let i = 0; i < 22; i++) { const x = -236 + i * 24.5 + rnd() * 5; if (x < -20 && x > -130 && i % 2) continue; const z = -20.5 - rnd() * 3 - (i % 3 === 1 ? 9 : 0), a = (i % 2 ? 0 : Math.PI) + (rnd() - 0.5) * 0.5; if (i % 3 === 2) { yacht(k, x, WATER + 0.1, z - 4, a, PAINT[(i + 1) % 5], STRING); for (const [d, h] of [[-3, 5], [0.6, 12], [3.5, 6]]) sea(x + d, h, z - 4, STRING[(i + Math.round(h)) % 3], 0.5); } else { boat(k, x, WATER + 0.1, z, a, PAINT[i % 5], 1.6); sea(x, 3, z, "#ffdc94", 0.5); } }
  yield; { const x = 178, z = -44; k.put(x, WATER, z); k.box(0, -0.6, 0, 40, 2.6, 17, { color: "#7a2f3a" }); k.box(0, 2, 0, 40.6, 0.3, 17.6, { color: "#f4f6ff" }); crane(k, x + 6, WATER + 2.2, z, 0.25, "#ffd23d", 30); for (let i = 0; i < 6; i++) for (let n = 0; n < 2 + (i % 2); n++) container(k, x - 14 + Math.floor(i / 2) * 6.6, WATER + 2.3 + n * 2.55, z - 4 + (i % 2) * 5, 0, ["#d8453f", "#2f7fd0", "#e8a13a", "#2fa77a", "#e8ebf5"][(i * 3 + n) % 5], n === 1 + (i % 2)); y.lamp(x - 6, 16, z + 7, "#cfe4ff", { size: 4, power: 2.6, reach: 30, bright: 0.8, floor: WATER, sea: true }); sea(x + 6, 24, z + 4, "#ff3040", 0.9); }
  // The other side of the harbour: houses with lights in the water below them.
  yield; { const shore = new City({ street: WATER + 1.6, seed: 77, lit: 0.55, haze: "#6a4a3c", walls: ["#5c6aa8", "#7a63a8", "#a86f78", "#4a7fa8", "#9a7a62"], roofs: ["#4a4f86", "#6b4a78"] }), Z = -205; k.put(90, WATER - 1, Z); k.box(0, 0, -45, 900, 2.6, 116, { color: "#39406e" }, { top: { color: "#2f3764" } });
    for (let x = -330, i = 0; x < 540; i++) { const w = 13 + rnd() * 9, tall = 8 + rnd() ** 2 * 34; shore.house({ x: x + w / 2, z: Z - 2 - rnd() * 9, w, d: 14, top: WATER + 4.8 + Math.round(tall / 1.9) * 1.9, roof: tall > 15 ? "flat" : undefined }); if (i % 2) sea(x + w / 2, 5 + tall * 0.6, Z + 6, ["#ffc27a", "#ffb765", "#ff9ad0", "#9fd8ff"][i % 4], 1.1); x += w + 1 + (rnd() < 0.2 ? 14 : 0); }
    for (let x = -320; x < 540; x += 43) { k.put(x, WATER + 1.6, Z + 11); k.box(0, 0, 0, 0.3, 5, 0.3, { color: "#2b3050" }); k.ball(0, 5.3, 0, 0.6, { color: "#ffe2b0", glow: 3.4 }, 1, 0); y.glows.push({ x, y: 5, z: Z + 11, color: "#ffc27a", size: 3.4, power: 1.3, floor: WATER, sea: true }); } y.extra.push(lights(shore.mesh(false))); }
  yield; for (let i = 0; i < 6; i++) { const x = CANAL[0] + 6 + (i % 2) * 20, z = 190 + i * 17; if (Math.abs(z - 236) < 13) continue; boat(k, x, WATER + 0.1, z, Math.PI / 2 * (i % 2 ? 1 : 3), PAINT[i % 3], 1.2); sea(x, 2, z, "#ffdc94", 0.6); }
  yield; for (let i = 0; i < 9; i++) for (const e of [CANAL[0] + 0.7, CANAL[1] - 0.7]) { const z = 186 + i * 15; if (Math.abs(z - 236) < 11) continue; k.put(e, STREET, z); k.pole(0, 0, 0, 0.09, 3.2, { color: "#2b3050" }); k.ball(0, 3.4, 0, 0.3, { color: "#ffe2b0", glow: 3.4 }, 1, 0); y.lamp(e, 3.4, z, i % 3 ? "#ffc27a" : PINK, { size: 1.2, power: 1.4, reach: 12, bright: 0.8, floor: WATER, sea: true }); }
  // Docks to the east, between corner 2 and 3, where the big ships are unloaded.
  yield; for (const [x, z, t] of [[500, 160, 0], [500, 205, 0], [505, 262, 0.1]] as const) crane(k, x, STREET, z, t + Math.PI / 2, ["#ff8a2b", "#ffd23d", "#ff5a4a"][Math.floor(z / 50) % 3], 30);
  const stack = ["#d8453f", "#2f7fd0", "#e8a13a", "#2fa77a", "#8a5ad0", "#e8ebf5"];
  yield; for (let x = 478; x < 560; x += 7) for (let z = 128; z < 300; z += 3.2) { if (y.free(x, z) < 7 || (Math.abs(x - 502) < 9 && [160, 205, 262].some((q) => Math.abs(q - z) < 8)) || rnd() < 0.3 || x > 520) continue; const n = 1 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) container(k, x, STREET + i * 2.55, z, 0, stack[Math.floor(rnd() * 6)], i === n - 1); }
  yield; for (const z of [140, 182, 234, 286]) { k.put(486, STREET, z); k.pole(0, 0, 0, 0.2, 15, { color: "#3a4270" }); k.box(-0.4, 14.6, 0, 0.7, 0.8, 3, { color: "#eef4ff", glow: 3.2 }); y.lamp(484, 14.6, z, "#cfe4ff", { size: 4, power: 2.4, reach: 30, bright: 0.6 }); }
  // A lighthouse at the end of the pier, and light strings over the first street.
  yield; k.put(388, WATER, -64); k.round(0, -1, 0, [[11, 0], [9.6, 3.4], [0, 3.5]], 10, { color: "#39406a" }); k.round(0, 2.3, 0, [[3.6, 0], [3.2, 6], [2.9, 12], [2.5, 18]], 14, (i) => ({ color: i % 2 ? "#f4f6ff" : "#ff4658" })); k.round(0, 20.3, 0, [[3.3, 0], [3.3, 0.5], [1.9, 0.5], [1.9, 3]], 14, (i) => (i === 2 ? { color: "#fff1c4", glow: 3.4 } : { color: "#2a3058" })); k.round(0, 23.3, 0, [[2.6, 0], [0, 2.2]], 14, { color: "#ff4658" }); y.lamp(388, 19.4, -64, "#fff1c4", { size: 12, bright: 0.9, power: 2, reach: 30, floor: WATER });
  yield; for (const s of [318, 338, 358, 378]) { const a = y.at(s, -y.wall(s, -1) - 2.5, 6.6), b = y.at(s, y.wall(s, 1) + 2.5, 6.6); string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 1.1, ["#ffd98a", "#ff8ad0", "#8ae6ff"]); for (const q of [a, b]) { k.put(q.x, STREET, q.z); k.pole(0, 0, 0, 0.09, 7, { color: "#2b3050" }); } y.light.add((a.x + b.x) / 2, 6, (a.z + b.z) / 2, "#ffc890", 1.2, 13); }
  // People at the corners.
  yield; for (const [from, to, side] of [[300, 370, -1], [1640, 1664, 1]] as const) for (let s = from; s < to; s += 0.95 + rnd() * 0.7) { const q = y.at(s, side * (y.wall(s, side) + 1.2 + rnd() * 1.4)); y.people.add(q.x, STREET, q.z, 0.95 + rnd() * 0.2); const n = Math.round(s * 7); if (!software && n % 3 === 0) umbrella(k, q.x, STREET, q.z, ["#ff5fa8", "#3dbbff", "#ffd23d", "#5fe08c"][n % 4]); }
  yield; for (let i = 0; i < 9; i++) { const s = 158 + i * 13; y.sign(s, -1, P[(i * 3) % P.length], { w: 5.2, up: 1.3, off: 0.9, glow: 0.8, turn: Math.PI / 2 * 0.72 }); }

  const near = rgb("#6b75a6"), far = rgb("#4a5284"), color = (x: number, _y: number, z: number): RGB => (y.free(x, z) < 14 ? near : far);
  const m = yield* landOf({ xs: lines(-376, 568, 8, 380), zs: [QUAY, -7, ...lines(0, 420, 8, 0), 460, 540], high: y.ground, hole, color, style: 0, light: y.light, edge: { deep: 3.2, color: "#4a5280", cap: "#8f98c4" } }); y.extra.push(...m);
  const look = { ...LOOKS.night, ...LOOK };
  yield; y.extra.push(water(-1500, -1500, 1500, QUAY + 0.5, WATER, look, () => 3, { shallow: "#1a4478", deep: "#0a1a44", foam: "#9fb4e8", depth: 2, waves: 1.3, parts: 8, lamps: [{ x: 388, y: 19, z: -64, color: "#fff1c4" }, { x: -70, y: 8, z: -40, color: "#ffcf8a" }, { x: 262, y: 9, z: -70, color: "#ffb0a0" }] }), water(CANAL[0], 170, CANAL[1], 700, WATER, look, () => 3, { shallow: "#1a4478", deep: "#0a1a44", foam: "#9fb4e8", depth: 2, waves: 1.1, parts: 4, lamps: [{ x: 126, y: 14, z: 236, color: "#ff5fc8" }] }));
  const line = skyline("city", look, { near: 620, far: 900, high: 120, foot: -10, layers: 3, color: "#2b3272", seed: 8 }); line.position.set(90, 0, 160); y.extra.push(line);
  // Two spotlights that turn over the city.
  const beams = new THREE.Mesh(new THREE.ConeGeometry(16, 260, 20, 1, true).translate(0, -130, 0).rotateX(Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: "varying vec2 q; varying float f; void main() { q = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); f = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec2 q; varying float f; void main() { gl_FragColor = vec4(vec3(.5, .62, 1.) * f * f * pow(clamp(q.y, .0001, 1.), 1.6) * .14, 1.); }" }));
  const two = beams.clone(); beams.position.set(60, 70, 120); two.position.set(510, 66, 60); for (const b of [beams, two]) { b.frustumCulled = false; b.renderOrder = 4; y.extra.push(b); } y.moving.push((t) => { beams.rotation.set(0.4 * Math.sin(t * 0.23), 0, 0.5 * Math.cos(t * 0.17)); two.rotation.set(0.45 * Math.cos(t * 0.19), 0, 0.4 * Math.sin(t * 0.27)); });
  // Last, because every lamp is in it.
  if (!software) { y.extra.push(beacon(y, 388, 21.8, -64)); yield; yield; y.extra.push(wetRoad(y), quayRoad(y)); }
}
const LOOK = { power: 2.1, fill: 1.5, hazeFrom: 90, hazeTo: 560, haze: "#3f4590" };

/** The road at 6 m up breaks open here: two leaves, four towers with a lamp, and the canal below. */
function bridge(y: Yard): void {
  const { kit: k, main } = y, c = paper().cells; let a = 0; for (let i = 0; i < main.n; i++) if (main.hole[i]) { a = i * main.step; break; } let b = a; while (main.hole[nearest(main, b)]) b += main.step;
  for (const s of [a - 15, b + 13]) for (const side of [-1, 1]) {
    const q = y.at(s, side * (y.wall(s, side) + 3.2)); k.put(q.x, 0, q.z, q.turn); const red = { color: "#e8435a" }, w = { color: "#f4f6ff" };
    k.box(0, WATER - 1, 0, 5.4, 9.5, 5, { color: "#5a659c" }); k.box(0, 6.4, 0, 4.4, 10, 4, w); k.box(0, 16.4, 0, 5, 0.7, 4.6, red); k.box(0, 17.1, 0, 4, 3.2, 3.6, { color: "#39427a" }, { tip: 0.05 }); k.ball(0, 20.6, 0, 0.4, { color: "#ff3048", glow: 4 }, 1, 0);
    for (const e of [-1, 1]) k.quad([-1.2 * e, 11.5, 2.03 * e], [1.2 * e, 11.5, 2.03 * e], [1.2 * e, 14.6, 2.03 * e], [-1.2 * e, 14.6, 2.03 * e], { color: "#ffd98a", glow: 1.7 }); k.quad([-2.23, 11.5, -1], [-2.23, 11.5, 1], [-2.23, 14.6, 1], [-2.23, 14.6, -1], { color: "#ffd98a", glow: 1.7 });
    for (const h of [8, 9.6]) k.box(0, h, 0, 4.6, 0.5, 4.2, red); y.lamp(q.x, 20.6, q.z, "#ff3048", { size: 3, power: 0.6, reach: 12, bright: 0.7, floor: WATER });
    // Cables from the towers to the edge of the road.
    const way = s < a ? 1 : -1; for (const d of [5, 9, 13]) k.beam([0, 16.2, -side * 2], [way * d, 7.4, -side * 2.9], 0.12, { color: "#cfd6f5" });
  }
  for (const s of [a - 1.2, b + 1.2]) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side) + 0.2)); k.put(q.x, q.y, q.z, q.turn); k.box(0, 0, 0, 0.5, 4.2, 0.5, { color: "#1d2340" }); for (let i = 0; i < 4; i++) k.box(0, 0.5 + i * 0.95, 0, 0.56, 0.5, 0.56, { color: "#ffd23d", glow: 2.6, foot: 1 }); y.lamp(q.x, q.y + 3, q.z, "#ffd23d", { size: 1.4, power: 1.5, reach: 13, bright: 0.5 }); }
  // Next to the road the bridge is open: two leaves on each side that stand up in the air, red and white, with lamps along their edges. That is what you see from far.
  for (const [s, way] of [[a - 1.5, 1], [b + 1.5, -1]] as const) for (const side of [-1, 1]) {
    const w = y.wall(s, side) + 2.7, q = y.at(s, side * w), L = 15, W = 1.9, tilt = 1.02, co = Math.cos(tilt), si = Math.sin(tilt), at = (d: number, u: number, z: number): V3 => [way * (d * co - u * si), d * si + u * co, z]; k.put(q.x, q.y - 0.4, q.z, q.turn);
    const face = (p: V3, r: V3, v: V3, o: V3, paint: Paint) => (way > 0 ? k.quad(p, r, v, o, paint) : k.quad(r, p, o, v, paint)), N = 10;
    for (let i = 0; i < N; i++) { const d0 = (i / N) * L, d1 = ((i + 1) / N) * L, red: Paint = i % 2 ? { color: "#ff3048", glow: 1.5 } : { color: "#ffffff", glow: 1.1 };
      face(at(d0, 0.5, -W), at(d0, 0.5, W), at(d1, 0.5, W), at(d1, 0.5, -W), i % 2 ? { color: "#7a86b8" } : { color: "#6a76a8" }); face(at(d0, 0, W), at(d0, 0, -W), at(d1, 0, -W), at(d1, 0, W), i % 2 ? { color: "#ff3048", glow: 0.35 } : { color: "#f4f6ff", glow: 0.25 });
      for (const e of [-1, 1]) { const E = e * W, O = e * (W + 0.3); face(at(d0, 0.75, Math.min(E, O)), at(d0, 0.75, Math.max(E, O)), at(d1, 0.75, Math.max(E, O)), at(d1, 0.75, Math.min(E, O)), red); face(at(d0, -0.25, Math.max(E, O)), at(d0, -0.25, Math.min(E, O)), at(d1, -0.25, Math.min(E, O)), at(d1, -0.25, Math.max(E, O)), red); if ((e > 0) === way > 0) k.quad(at(d0, -0.25, O), at(d1, -0.25, O), at(d1, 0.75, O), at(d0, 0.75, O), red); else k.quad(at(d1, -0.25, O), at(d0, -0.25, O), at(d0, 0.75, O), at(d1, 0.75, O), red); } }
    const [tx, ty, tz] = k.world(...at(L, 0.6, 0)); k.ball(...at(L + 0.2, 0.5, 0), 0.45, { color: "#ff3048", glow: 4.5 }, 1, 0); y.lamp(tx, ty, tz, "#ff3048", { size: 3.4, power: 1, reach: 16, bright: 0.9, floor: WATER, sea: true });
  }
  y.arch(a - 62, c.bridge, { high: 7, lamp: "#ffd23d", glow: 1.3 });
}

/** Below the hotel: tiles, strips of light that rush by, and a front that you see from far. */
function tunnel(y: Yard, from: number, to: number): void {
  const { kit: k, main } = y, c = paper().cells, high = 6.4;
  const line = (s: number): [number, number][] => { const r = y.wall(s, 1) + 0.45, l = -y.wall(s, -1) - 0.45; return [[r, -0.6], [r, 1.35], [r, 3.1], [r, 3.5], [r, 5.2], [r - 1.3, high], [2.4, high], [-2.4, high], [l + 1.3, high], [l, 5.2], [l, 3.5], [l, 3.1], [l, 1.35], [l, -0.6]]; };
  if (!software) y.extra.push(tiles(y, from, to, line)); else sweep(k, main, from, to, 4, line, (i, j) => (j === 2 || j === 10 ? { color: i % 2 ? "#ff5fc8" : "#3df0ff", glow: 2.4, foot: 1 } : j === 6 ? { color: "#5a6596" } : j === 1 || j === 11 ? { color: i % 2 ? "#e9edff" : "#c9d2f2" } : j < 1 || j > 11 ? { color: "#3a4270" } : { color: j === 3 || j === 9 ? "#8a97cc" : "#6a76ac" }));
  // From outside: a base with ribs that follows the road, as wide as the fronts.
  sweep(k, main, from, to, 4, (s) => { const r = y.wall(s, 1) + 9.4, l = -y.wall(s, -1) - 9.4; return [[r, -2], [r, 4.4], [r, 9.6], [l, 9.6], [l, 4.4], [l, -2]]; }, (i, j) => (j === 2 ? { color: "#39406e" } : { color: j === 1 || j === 3 ? (i % 2 ? "#5b679f" : "#54609a") : i % 2 ? "#48528a" : "#414a7e", foot: 0.7 }), false);
  for (let s = from + 3; s < to; s += 8) for (const side of [-1, 1]) { const q = y.at(s, side * 3.4, high - 0.1); k.put(q.x, q.y, q.z, q.turn); k.quad([-1.9, 0, -0.35], [1.9, 0, -0.35], [1.9, 0, 0.35], [-1.9, 0, 0.35], { color: "#fff0cf", glow: 3 }); y.light.add(q.x, q.y - 0.4, q.z, "#ffe3b0", 1.35, 12.5); if (side > 0) y.glows.push({ x: q.x, y: q.y - 0.3, z: q.z, color: "#ffd9a0", size: 1, power: 0.25, floor: q.y - high + 0.1 }); }
  // The fronts, and the hotel on top.
  const front = (s: number, way: number, cell: readonly [number, number, number, number], color: string) => { const q = y.at(s, 0), r = y.wall(s, 1) + 0.4, h = 11; k.put(q.x, q.y, q.z, q.turn + (way > 0 ? 0 : Math.PI)); const W = r + 9; for (const e of [-1, 1]) { k.box(0, -1.8, e * (r + 4.6), 1.4, h + 1.8, 9, { color: "#54609a" }); k.box(-0.75, 0.2, e * (r + 0.5), 0.3, high + 0.6, 0.5, { color, glow: 2.4, foot: 1 }); } k.box(0, high, 0, 1.4, h - high, r * 2 + 0.3, { color: "#54609a", foot: 1 }, { under: true }); k.box(-0.75, high + 0.1, 0, 0.3, 0.45, r * 2 + 1.4, { color, glow: 2.4, foot: 1 }); k.box(0, h, 0, 1.9, 0.7, W * 2 + 0.6, { color: "#8a95cc" }); k.quad([-0.82, high + 0.9, -8.2], [-0.82, high + 0.9, 8.2], [-0.82, h - 0.2, 8.2], [-0.82, h - 0.2, -8.2], { color: "#ffffff", cell, glow: 1.3 }); const [x, z] = [k.world(-3, high, 0)[0], k.world(-3, high, 0)[2]]; y.light.add(x, q.y + high, z, color, 1.6, 17); };
  front(from, 1, c.hotel, "#3df0ff"); front(to, -1, c.heist, "#ff5fc8");
  const mid = y.at((from + to) / 2, 0), hotel = new City({ street: 6, seed: 5, lit: 0.62, haze: "#50406a" }); const len = to - from - 3;
  // The hill of buildings above it. They stand on the roof of the tunnel.
  for (let i = 0; i < 6; i++) { const s = from + 17 + (i * (len - 8)) / 6, q = y.at(s, 0), top = 24 + ((i * 7) % 5) * 5; hotel.walls(q.x, q.z, 19.5, 26, 6.5, top, ["#6a5aa8", "#4a7fa8", "#a86f78"][i % 3]); hotel.top(q.x, q.z, 20, 26.5, top, "#39406e"); hotel.box(q.x, top + 0.3, q.z, 20.2, 0.6, 26.6, "#a9b2dc"); } y.extra.push(lights(hotel.mesh(false)));
}

/** An alley between stalls: awnings, crates with fish and ice, and bulbs above your head. */
function market(y: Yard): void {
  const { kit: k, rnd, t } = y, p = t.paths[1], c = paper().cells; y.way(1, c.market, { color: "#3df0ff", at: 22, high: 4.8, glow: 1.6 });
  const vapour: [number, number, number, number, number][] = [];
  for (let s = 34, i = 0; s < p.length - 32; s += 6.2, i++) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side, p) + 2.2), 0, p); if ([[-2.9, -1.5], [2.9, -1.5], [2.9, 1.5], [-2.9, 1.5]].some(([a, b]) => y.free(q.x + a * Math.cos(q.turn) - b * Math.sin(q.turn), q.z + a * Math.sin(q.turn) + b * Math.cos(q.turn)) < 0.35)) continue; const front = q.turn + (side > 0 ? Math.PI : 0), cloth = ["#ff5a6a", "#2fa7c9", "#ffb43d", "#4ac07a"][(i + (side > 0 ? 2 : 0)) % 4], board = [c.fish, c.noodles, c.prizes, c.soup][(i * 3 + (side > 0 ? 1 : 0)) % 4];
    if (software) stall(k, q.x, STREET, q.z, front, cloth, "#8a5a3c", board); else fishStall(k, q.x, STREET, q.z, front, cloth, board, i * 2 + (side > 0 ? 1 : 0)); y.light.add(q.x, 2.2, q.z, "#ffcf80", software ? 0.85 : 0.5, 8);
    if (!software) {
      // A cat on the roof here and there, one that waits below the fish, and a pot that steams.
      k.put(q.x, STREET, q.z, front);
      const fur = ["#e8a050", "#e9e6f2", "#6a6490"][i % 3];
      if ((i * 2 + (side > 0 ? 1 : 0)) % 5 === 1) cat(k, i % 2 ? 2 : -2, 3.62, 1.7, fur);
      if (i % 4 === 2) cat(k, -0.6, 1.25, 1.62, fur);
      if ((i + (side > 0 ? 2 : 0)) % 3 === 0) { k.round(2, 1.2, 1.3, [[0.3, 0], [0.38, 0.45]], 10, { color: "#6a70a0" }); const [a, b, c] = k.world(2, 1.9, 1.3); vapour.push([a, b, c, 0.6, 2.6]); }
    }
    for (let n = 0; n < 2; n++) { k.put(q.x, STREET, q.z, q.turn + rnd()); k.box(-2.8 + n * 0.3, n * 0.55, -side * 0.6, 1.1, 0.55, 0.8, { color: "#b07a48" }, { top: { color: "#dff2ff" } }); } if (rnd() < 0.7) y.people.add(q.x + rnd() - 0.5, STREET + 0.05, q.z - side * 0.2, 1); }
  for (let s = 30; s < p.length - 26; s += 6.2) { const r = y.wall(s, 1, p) + 1.6, a = y.at(s, -r, 5.2, p), b = y.at(s + 3, r, 5.2, p); string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 0.8, ["#ffe1a0", "#ff9ad8", "#8af0ff"], 1.1); y.lamp((a.x + b.x) / 2, 4.6, (a.z + b.z) / 2, "#ffcf90", { size: 1.5, power: software ? 1.3 : 0.75, reach: 11, bright: 0.25 }); }
  if (!software) y.extra.push(steam(vapour, "#cfd8ff"));
  // From the main road: a big fish that points the way.
  const q = y.at(1481, y.wall(1481, 1) + 3.4); k.put(q.x, 6.4, q.z, 0.2); k.round(0, 0, 0, [[0, -1.2], [1.4, -0.7], [1.8, 0], [1.4, 0.7], [0, 1.2]], 10, { color: "#3df0ff", glow: 1.4 }); k.tri([-1.6, 0, 0], [-3.4, 1.4, 0], [-3.4, -1.4, 0], { color: "#3df0ff", glow: 1.6 }); k.tri([-3.4, 1.4, 0], [-1.6, 0, 0], [-3.4, -1.4, 0], { color: "#3df0ff", glow: 1.6 }); k.pole(0, -6.6, 0, 0.12, 6, { color: "#2b3050" });
}

export const harbour: Site = {
  look: () => ({ mood: "night", light: { below: "none", look: LOOK }, air: 0.34, wet: 1, gate: { glow: 0.75, color: "#2a3058", lamp: "#fff0d0" }, sea: { high: -2.4 }, fence: "#5f6aa6", tyres: ["#f4f6ff", "#ff4d6d"],
  road: { style: 0, own: OWN_ROAD, road: "#474b60", kerb: ["#ff3f60", "#f4f6ff"], line: "#eef1ff", ground: { tarmac: "#646a80", grass: "#4f8a4a", sand: "#c98d55", snow: "#dfe8f5" }, wall: { tall: 1.15, color: "#aeb8e6", cap: "#dfe5ff", strip: "#46b8ff", back: "#4d578a", boards: 0.7, fence: true }, deck: { color: "#59649c", leg: "#6a76b0", every: 26 }, sign: paper().cells.turnneon } }),
  plan: (t) => ({ ground: groundOf(t), build, sides: { low: low(t) } }),
};

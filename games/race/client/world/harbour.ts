import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { water } from "../../../../core/client/nature.ts";
import { skyline } from "../../../../core/client/sky.ts";
import { Town } from "../../../../core/client/town.ts";
import { nearest, type Track } from "../../track.ts";
import type { RGB } from "./kit.ts";
import { rgb } from "./kit.ts";
import { landOf, lines, sweep } from "./land.ts";
import { paper } from "./paper.ts";
import type { Yard } from "./parts.ts";
import { boat, container, crane, ferry, palm, stall, string } from "./shapes.ts";

// A harbour city by night, just after rain: the quay with ships, a drawbridge that stands open, a tunnel below a hotel, and the fish market.

export const TUNNEL = [1168, 1292] as const;
const CANAL = [109, 143] as const, QUAY = -19, WATER = -2.4, STREET = -0.24, WARM = "#ffb765", COLD = "#9fd8ff", PINK = "#ff5fc8", CYAN = "#3df0ff";
const inCanal = (x: number, z: number) => x > CANAL[0] && x < CANAL[1] && z > 178;
const hole = (x: number, z: number) => z < QUAY || inCanal(x, z);

/** The street, and lower where a banked road next to it goes down. */
export function groundOf(t: Track): (x: number, z: number) => number {
  const low: [number, number, number, number][] = []; for (const p of t.paths) for (let i = 0; i < p.n; i += 2) { const wide = p.half[i] + Math.max(p.left[i], p.right[i]), down = STREET + 0.12 - (p.z[i] - Math.abs(p.tilt[i]) * wide); if (down > 0) low.push([p.x[i], p.y[i], wide, down]); }
  return (x, z) => { if (hole(x, z)) return WATER; let most = 0; for (const [a, b, wide, down] of low) { const f = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)) - wide; if (f < 20) most = Math.max(most, down * Math.min(1, (20 - f) / 8)); } return STREET - most; };
}

/** The windows of the town are drawn by a shader. The light version of the graphics has none, so there the walls get a small picture with windows. */
let panes: THREE.MeshLambertMaterial | null = null;
function lights(m: THREE.Mesh): THREE.Mesh {
  if (!software) return m;
  const draw = (wall: string, glass: (n: number) => string) => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d")!; g.fillStyle = wall; g.fillRect(0, 0, 128, 128); for (let i = 0; i < 16; i++) { g.fillStyle = glass(i); g.fillRect((i & 3) * 32 + 9, (i >> 2) * 32 + 8, 14, 18); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; return t; }, on = (n: number) => (n * 7) % 16 < 7;
  panes ??= new THREE.MeshLambertMaterial({ vertexColors: true, map: draw("#ffffff", (n) => (on(n) ? "#ffd58a" : "#5a628c")), emissive: "#ffffff", emissiveMap: draw("#000000", (n) => (on(n) ? "#d8963c" : "#000000")) });
  const w = m.geometry.getAttribute("wall"), k = m.geometry.getAttribute("kind"), uv = new Float32Array(w.count * 2); for (let i = 0; i < w.count; i++) if (k.getX(i) < 0.5) { const s = Math.round(k.getY(i)); uv[i * 2] = w.getX(i) / 7.2 + s / 4; uv[i * 2 + 1] = w.getY(i) / 7.6 + (s % 5) / 4; } else uv[i * 2] = uv[i * 2 + 1] = 0.01;
  m.geometry.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); (m.material as THREE.Material).dispose(); m.material = panes; return m;
}

export function build(y: Yard): void {
  const { kit: k, rnd, main } = y, c = paper().cells, P = paper().sponsors;
  // Lamps along the road: warm in the streets, cold on the bridge, and none in the tunnel, which has its own.
  const [T0, T1] = TUNNEL;
  for (let s = 8, n = 0; s < main.length; s += 27, n++) { if ((s > T0 - 6 && s < T1 + 6) || Math.abs(s - 1031) < 20) continue; const up = s > 700 && s < T0; y.post(s, n % 2 ? 1 : -1, up ? COLD : WARM, { pole: up ? "#4a568c" : "#2b3050", power: up ? 2.6 : 3 }); }

  // The start: stands on the side of the city, and the lights.
  y.stand(-52, 1, 60, { rows: 8, roof: "#ff4f86", board: c.start }); y.stand(28, 1, 48, { rows: 7, roof: "#3d7bff" }); y.stand(-128, 1, 48, { rows: 6, roof: "#ffc93d" });
  y.arch(120, c.whoosh, { high: 7.4, glow: 1.2, lamp: WARM }); y.arch(-190, c.volt, { high: 7.4, glow: 1.2, lamp: WARM });
  y.stand(1358, -1, 36, { rows: 7, off: 3, roof: "#29c3a5" }); y.stand(527, -1, 36, { rows: 6, off: 2.6, roof: "#ff8a3d" }); y.stand(1692, 1, 36, { rows: 5, roof: "#b46bff" });
  for (const [s, side] of [[268, -1], [492, -1], [660, -1], [1340, -1], [1552, 1], [1770, -1], [1838, -1]] as const) y.brake(s, side);
  y.arch(735, c.juice, { high: 7, lamp: COLD }); y.arch(1412, c.flare, { high: 7, lamp: PINK }); y.arch(598, c.bzzt, { high: 7, lamp: CYAN });

  bridge(y); tunnel(y, T0, T1); market(y);

  // The town: lots on a grid, high at the back, shops and lower houses along the road.
  const towns = Array.from({ length: 15 }, (_, i) => new Town({ street: STREET, seed: 11 + i, lit: 0.4, haze: "#6a4a3c", walls: ["#5c6aa8", "#7a63a8", "#4a7fa8", "#8a6aa0", "#a86f78", "#5f8f96", "#9a7a62"], roofs: ["#4a4f86", "#6b4a78", "#3f6a80"] })), town = (x: number, z: number) => towns[Math.max(0, Math.min(4, Math.floor((x + 372) / 186))) + 5 * Math.max(0, Math.min(2, Math.floor((z + 8) / 150)))];
  for (let x = -372; x < 560; x += 19) for (let z = -8; z < 440; z += 19) {
    const px = x + (rnd() - 0.5) * 3, pz = z + (rnd() - 0.5) * 3, free = y.free(px, pz); if (free < 11.5 || pz < 20 || free > 105 || (px > CANAL[0] - 13 && px < CANAL[1] + 13 && pz > 164)) continue;
    // Nothing on stands, and room for the docks.
    if ((pz < 44 && px > -145 && px < 75) || (px > 340 && px < 440 && pz > 150 && pz < 270 && free < 40) || (px > -240 && px < -180 && pz > 262) || (Math.abs(px + 155) < 22 && pz > 74 && pz < 148)) continue;
    if (y.taken.some((q) => Math.hypot(q.x - px, q.z - pz) < q.r + 8.5)) continue;
    const near = free < 26, w = 12.5 + rnd() * 3.5, d = 12.5 + rnd() * 3.5, tall = near ? 7 + rnd() ** 2 * 15 : 13 + rnd() ** 1.7 * 42; if (!near && rnd() < 0.18) continue;
    town(px, pz).house({ x: px, z: pz, w, d, top: STREET + 3.2 + Math.round(tall / 1.9) * 1.9, roof: tall > 13 ? "flat" : undefined });
    if (near && rnd() < 0.5) { const h = 4 + rnd() * 3, side = rnd() < 0.5 ? 1 : -1, cell = [c.noodles, c.hotel, c.arcade, c.fish, c.ferry][Math.floor(rnd() * 5)], color = [PINK, CYAN, "#ffcf6a", "#8dff9a"][Math.floor(rnd() * 4)]; k.put(px, STREET, pz + side * (d / 2 + 0.3), side > 0 ? 0 : Math.PI); k.box(0, h - 0.1, -0.1, 5.8, 1.6, 0.25, { color }); k.board(0, h, 0.04, 5.6, 1.4, cell, 1.5); y.light.add(px, h, pz + side * (d / 2 + 2), color, 1.1, 13); }
  }
  // Towers that you see from everywhere, with a red lamp on top.
  for (const [x, z, h, w] of [[60, 120, 74, 20], [28, 98, 58, 16], [96, 96, 66, 17], [250, 160, 86, 22], [286, 190, 60, 17], [395, 210, 52, 15], [-55, 190, 64, 18], [510, 60, 70, 20], [-300, 330, 70, 22], [40, 330, 80, 22], [200, 360, 66, 20], [-120, 360, 58, 20]] as const) { const t = town(x, z); if (y.free(x, z) < w * 0.75) continue; t.walls(x, z, w, w, STREET, h * 0.72, "#4f5d9c"); t.top(x, z, w, w, h * 0.72, "#30375f"); t.walls(x, z, w * 0.7, w * 0.7, h * 0.72, h, "#5f6db0"); t.top(x, z, w * 0.7, w * 0.7, h, "#30375f"); k.put(x, h, z); k.pole(0, 0, 0, 0.3, 9, { color: "#4a5488" }, 5, 0.1); y.glows.push({ x, y: h + 9, z, color: "#ff3048", size: 5, power: 0.8, floor: -400 }); for (const e of [-1, 1]) for (const f of [-1, 1]) k.box((e * w) / 2, -h * 0.28, (f * w) / 2, 0.35, 0.35, 0.35, { color: CYAN, glow: 2 }); for (const [a, b, u, v] of [[0, w / 2 + 0.1, w, 0.2], [0, -w / 2 - 0.1, w, 0.2], [w / 2 + 0.1, 0, 0.2, w], [-w / 2 - 0.1, 0, 0.2, w]]) k.box(a, -h * 0.28 - 0.25, b, u, 0.3, v, { color: [CYAN, PINK, "#ffd23d"][Math.floor(x + 400) % 3], glow: 2.2, foot: 1 }); }
  for (const t of towns) { const m = t.mesh(false); if (m.geometry.getAttribute("position").count) y.extra.push(lights(m)); }

  // The quay: palms, lanterns, boats, a ferry, and cranes with containers.
  for (let x = -250; x < 310; x += 15.5) if (Math.abs(x - 32) > 14) palm(k, rnd, x + rnd() * 2, STREET, -14.6 - (x > 170 ? 0 : rnd() * 0.8));
  for (let x = -262; x < 330; x += 31) { k.put(x, STREET, QUAY + 1.4); k.pole(0, 0, 0, 0.1, 3.6, { color: "#2b3050" }); k.ball(0, 3.9, 0, 0.34, { color: "#ffe2b0", glow: 3.6 }, 1, 1); y.lamp(x, 3.9, QUAY + 1.4, "#ffc27a", { size: 1.2, power: 1.5, reach: 12, bright: 0.5, floor: WATER }); }
  for (let x = -240; x < 320; x += 6) { k.put(x, STREET, QUAY + 0.5); k.round(0, 0, 0, [[0.26, 0], [0.2, 0.4], [0.34, 0.5], [0.3, 0.7], [0, 0.72]], 7, { color: "#1d2340" }); }
  ferry(k, -70, WATER, -46, 0.03, 1.12); ferry(k, 262, WATER, -78, 0.5, 1.5, ["#a02348", "#fff4e6"]); ferry(k, -330, WATER, -120, -0.4, 1.3, ["#0f6a6a", "#f4f6ff"]);
  for (let i = 0; i < 16; i++) boat(k, 60 + i * 9.5, WATER + 0.1, -25.5 - (i % 2) * 1.4, Math.PI / 2 + (rnd() - 0.5) * 0.2, ["#ff5a5a", "#3dbbff", "#ffd23d", "#5fe08c", "#f4f6ff"][i % 5]);
  for (let i = 0; i < 6; i++) boat(k, CANAL[0] + 6 + (i % 2) * 20, WATER + 0.1, 198 + i * 34, Math.PI / 2 * (i % 2 ? 1 : 3), ["#ff5a5a", "#3dbbff", "#ffd23d"][i % 3]);
  // Docks to the east, between corner 2 and 3, where the big ships are unloaded.
  for (const [x, z, t] of [[500, 160, 0], [500, 205, 0], [505, 262, 0.1]] as const) crane(k, x, STREET, z, t + Math.PI / 2, ["#ff8a2b", "#ffd23d", "#ff5a4a"][Math.floor(z / 50) % 3], 30);
  const stack = ["#d8453f", "#2f7fd0", "#e8a13a", "#2fa77a", "#8a5ad0", "#e8ebf5"];
  for (let x = 478; x < 560; x += 7) for (let z = 128; z < 300; z += 3.2) { if (y.free(x, z) < 7 || (Math.abs(x - 502) < 9 && [160, 205, 262].some((q) => Math.abs(q - z) < 8)) || rnd() < 0.3 || x > 520) continue; const n = 1 + Math.floor(rnd() * 3); for (let i = 0; i < n; i++) container(k, x, STREET + i * 2.55, z, rnd() < 0.5 ? 0 : Math.PI, stack[Math.floor(rnd() * 6)]); }
  for (const z of [140, 182, 234, 286]) { k.put(486, STREET, z); k.pole(0, 0, 0, 0.2, 15, { color: "#3a4270" }); k.box(-0.4, 14.6, 0, 0.7, 0.8, 3, { color: "#eef4ff", glow: 3.2 }); y.lamp(484, 14.6, z, "#cfe4ff", { size: 4, power: 2.4, reach: 30, bright: 0.6 }); }
  // A lighthouse at the end of the pier, and light strings over the first street.
  k.put(388, WATER, -64); k.round(0, -1, 0, [[11, 0], [9.6, 3.4], [0, 3.5]], 10, { color: "#39406a" }); k.round(0, 2.3, 0, [[3.6, 0], [3.2, 6], [2.9, 12], [2.5, 18]], 14, (i) => ({ color: i % 2 ? "#f4f6ff" : "#ff4658" })); k.round(0, 20.3, 0, [[3.3, 0], [3.3, 0.5], [1.9, 0.5], [1.9, 3]], 14, (i) => (i === 2 ? { color: "#fff1c4", glow: 3.4 } : { color: "#2a3058" })); k.round(0, 23.3, 0, [[2.6, 0], [0, 2.2]], 14, { color: "#ff4658" }); y.lamp(388, 19.4, -64, "#fff1c4", { size: 12, bright: 0.9, power: 2, reach: 30, floor: WATER });
  for (const s of [318, 338, 358, 378]) { const a = y.at(s, -y.wall(s, -1) - 2.5, 6.6), b = y.at(s, y.wall(s, 1) + 2.5, 6.6); string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 1.1, ["#ffd98a", "#ff8ad0", "#8ae6ff"]); for (const q of [a, b]) { k.put(q.x, STREET, q.z); k.pole(0, 0, 0, 0.09, 7, { color: "#2b3050" }); } y.light.add((a.x + b.x) / 2, 6, (a.z + b.z) / 2, "#ffc890", 1.2, 13); }
  // People behind the fence of the quay, and at the corners.
  for (const [from, to, side] of [[1960, 2040, -1], [70, 150, -1], [300, 370, -1], [1640, 1664, 1]] as const) for (let s = from; s < to; s += 0.95 + rnd() * 0.7) { const q = y.at(s, side * (y.wall(s, side) + 1.2 + rnd() * 1.4)); y.people.add(q.x, STREET, q.z, 0.95 + rnd() * 0.2); }
  for (let i = 0; i < 9; i++) { const s = 158 + i * 13; y.sign(s, -1, P[(i * 3) % P.length], { w: 5.2, up: 1.3, off: 0.9, glow: 0.8, turn: Math.PI / 2 * 0.72 }); }

  const near = rgb("#6b75a6"), far = rgb("#4a5284"), color = (x: number, _y: number, z: number): RGB => (y.free(x, z) < 14 ? near : far);
  const m = landOf({ xs: lines(-376, 568, 8, 380), zs: [-19, -13, -7, ...lines(0, 420, 8, 0).slice(0), 460, 540], high: y.ground, hole, color, style: 0, light: y.light, edge: { deep: 3.2, color: "#4a5280", cap: "#8f98c4" } }); y.extra.push(...m);
  const look = { ...LOOKS.night, ...LOOK };
  y.extra.push(water(-1500, -1500, 1500, QUAY + 0.5, WATER, look, () => 3, { shallow: "#1c4a78", deep: "#0f2350", foam: "#9fb4e8", depth: 2, waves: 1.15, parts: 8, lamps: [{ x: 388, y: 19, z: -64, color: "#fff1c4" }, { x: -70, y: 8, z: -40, color: "#ffcf8a" }, { x: 262, y: 9, z: -70, color: "#ffb0a0" }] }), water(CANAL[0], 170, CANAL[1], 700, WATER, look, () => 3, { shallow: "#1c4a78", deep: "#0f2350", foam: "#9fb4e8", depth: 2, waves: 1, parts: 4, lamps: [{ x: 126, y: 14, z: 236, color: "#ff5fc8" }] }));
  const line = skyline("city", look, { near: 620, far: 900, high: 120, foot: -10, layers: 3, color: "#2b3272", seed: 8 }); line.position.set(90, 0, 160); y.extra.push(line);
  // Two spotlights that turn over the city.
  const beams = new THREE.Mesh(new THREE.ConeGeometry(16, 260, 20, 1, true).translate(0, -130, 0).rotateX(Math.PI), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, vertexShader: "varying vec2 q; varying float f; void main() { q = uv; vec4 p = modelViewMatrix * vec4(position, 1.); vec3 n = normalize(normalMatrix * normal); f = abs(dot(n, normalize(p.xyz))); gl_Position = projectionMatrix * p; }", fragmentShader: "varying vec2 q; varying float f; void main() { gl_FragColor = vec4(vec3(.5, .62, 1.) * f * f * pow(clamp(q.y, .0001, 1.), 1.6) * .14, 1.); }" }));
  const two = beams.clone(); beams.position.set(60, 70, 120); two.position.set(510, 66, 60); for (const b of [beams, two]) { b.frustumCulled = false; b.renderOrder = 4; y.extra.push(b); } y.moving.push((t) => { beams.rotation.set(0.4 * Math.sin(t * 0.23), 0, 0.5 * Math.cos(t * 0.17)); two.rotation.set(0.45 * Math.cos(t * 0.19), 0, 0.4 * Math.sin(t * 0.27)); });
}
export const LOOK = { power: 2.1, fill: 1.5, hazeFrom: 90, hazeTo: 560, haze: "#3f4590" };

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
  y.arch(a - 62, c.splat, { high: 7, lamp: "#9fd8ff" });
}

/** Below the hotel: tiles, strips of light that rush by, and a front that you see from far. */
function tunnel(y: Yard, from: number, to: number): void {
  const { kit: k, main } = y, c = paper().cells, high = 6.4;
  const line = (s: number): [number, number][] => { const r = y.wall(s, 1) + 0.45, l = -y.wall(s, -1) - 0.45; return [[r, -0.6], [r, 1.35], [r, 3.1], [r, 3.5], [r, 5.2], [r - 1.3, high], [2.4, high], [-2.4, high], [l + 1.3, high], [l, 5.2], [l, 3.5], [l, 3.1], [l, 1.35], [l, -0.6]]; };
  sweep(k, main, from, to, 4, line, (i, j) => (j === 2 || j === 10 ? { color: i % 2 ? "#ff5fc8" : "#3df0ff", glow: 2.4, foot: 1 } : j === 6 ? { color: "#5a6596" } : j === 1 || j === 11 ? { color: i % 2 ? "#e9edff" : "#c9d2f2" } : j < 1 || j > 11 ? { color: "#3a4270" } : { color: j === 3 || j === 9 ? "#8a97cc" : "#6a76ac" }));
  // From outside: a base with ribs that follows the road, as wide as the fronts.
  sweep(k, main, from, to, 4, (s) => { const r = y.wall(s, 1) + 9.4, l = -y.wall(s, -1) - 9.4; return [[r, -2], [r, 4.4], [r, 9.6], [l, 9.6], [l, 4.4], [l, -2]]; }, (i, j) => (j === 2 ? { color: "#39406e" } : { color: j === 1 || j === 3 ? (i % 2 ? "#5b679f" : "#54609a") : i % 2 ? "#48528a" : "#414a7e", foot: 0.7 }), false);
  for (let s = from + 3; s < to; s += 8) for (const side of [-1, 1]) { const q = y.at(s, side * 3.4, high - 0.1); k.put(q.x, q.y, q.z, q.turn); k.quad([-1.9, 0, -0.35], [1.9, 0, -0.35], [1.9, 0, 0.35], [-1.9, 0, 0.35], { color: "#fff0cf", glow: 3 }); y.light.add(q.x, q.y - 0.4, q.z, "#ffe3b0", 1.35, 12.5); if (side > 0) y.glows.push({ x: q.x, y: q.y - 0.3, z: q.z, color: "#ffd9a0", size: 1, power: 0.25, floor: q.y - high + 0.1 }); }
  // The fronts, and the hotel on top.
  const front = (s: number, way: number, cell: readonly [number, number, number, number], color: string) => { const q = y.at(s, 0), r = y.wall(s, 1) + 0.4, h = 11; k.put(q.x, q.y, q.z, q.turn + (way > 0 ? 0 : Math.PI)); const W = r + 9; for (const e of [-1, 1]) { k.box(0, -1.8, e * (r + 4.6), 1.4, h + 1.8, 9, { color: "#54609a" }); k.box(-0.75, 0.2, e * (r + 0.5), 0.3, high + 0.6, 0.5, { color, glow: 2.4, foot: 1 }); } k.box(0, high, 0, 1.4, h - high, r * 2 + 0.3, { color: "#54609a", foot: 1 }, { under: true }); k.box(-0.75, high + 0.1, 0, 0.3, 0.45, r * 2 + 1.4, { color, glow: 2.4, foot: 1 }); k.box(0, h, 0, 1.9, 0.7, W * 2 + 0.6, { color: "#8a95cc" }); k.quad([-0.82, high + 0.9, -8.2], [-0.82, high + 0.9, 8.2], [-0.82, h - 0.2, 8.2], [-0.82, h - 0.2, -8.2], { color: "#ffffff", cell, glow: 1.3 }); const [x, z] = [k.world(-3, high, 0)[0], k.world(-3, high, 0)[2]]; y.light.add(x, q.y + high, z, color, 1.6, 17); };
  front(from, 1, c.hotel, "#3df0ff"); front(to, -1, c.heist, "#ff5fc8");
  const mid = y.at((from + to) / 2, 0), hotel = new Town({ street: 6, seed: 5, lit: 0.62, haze: "#50406a" }); const len = to - from - 3;
  // The hill of buildings above it. They stand on the roof of the tunnel.
  for (let i = 0; i < 6; i++) { const s = from + 17 + (i * (len - 8)) / 6, q = y.at(s, 0), top = 24 + ((i * 7) % 5) * 5; hotel.walls(q.x, q.z, 19.5, 26, 6.5, top, ["#6a5aa8", "#4a7fa8", "#a86f78"][i % 3]); hotel.top(q.x, q.z, 20, 26.5, top, "#39406e"); hotel.box(q.x, top + 0.3, q.z, 20.2, 0.6, 26.6, "#a9b2dc"); } y.extra.push(lights(hotel.mesh(false)));
}

/** An alley between stalls: awnings, crates with fish and ice, and bulbs above your head. */
function market(y: Yard): void {
  const { kit: k, rnd, t } = y, p = t.paths[1], c = paper().cells; y.way(1, c.market, { color: "#3df0ff", at: 22, high: 4.8, glow: 1.6 });
  for (let s = 34, i = 0; s < p.length - 32; s += 6.2, i++) for (const side of [-1, 1]) { const q = y.at(s, side * (y.wall(s, side, p) + 2.2), 0, p); if ([[-2.9, -1.5], [2.9, -1.5], [2.9, 1.5], [-2.9, 1.5]].some(([a, b]) => y.free(q.x + a * Math.cos(q.turn) - b * Math.sin(q.turn), q.z + a * Math.sin(q.turn) + b * Math.cos(q.turn)) < 0.35)) continue; stall(k, q.x, STREET, q.z, q.turn + (side > 0 ? Math.PI : 0), ["#ff5a6a", "#2fa7c9", "#ffb43d", "#4ac07a"][(i + (side > 0 ? 2 : 0)) % 4], "#8a5a3c", [c.fish, c.noodles, c.prizes, c.soup][(i * 3 + (side > 0 ? 1 : 0)) % 4]); y.light.add(q.x, 2.2, q.z, "#ffcf80", 0.85, 8);
    for (let n = 0; n < 2; n++) { k.put(q.x, STREET, q.z, q.turn + rnd()); k.box(-2.8 + n * 0.3, n * 0.55, -side * 0.6, 1.1, 0.55, 0.8, { color: "#b07a48" }, { top: { color: "#dff2ff" } }); } if (rnd() < 0.7) y.people.add(q.x + rnd() - 0.5, STREET + 0.05, q.z - side * 0.2, 1); }
  for (let s = 30; s < p.length - 26; s += 6.2) { const r = y.wall(s, 1, p) + 1.6, a = y.at(s, -r, 5.2, p), b = y.at(s + 3, r, 5.2, p); string(k, [a.x, a.y, a.z], [b.x, b.y, b.z], 0.8, ["#ffe1a0", "#ff9ad8", "#8af0ff"], 1.1); y.lamp((a.x + b.x) / 2, 4.6, (a.z + b.z) / 2, "#ffcf90", { size: 1.5, power: 1.3, reach: 11, bright: 0.25 }); }
  // From the main road: a big fish that points the way.
  const q = y.at(1481, y.wall(1481, 1) + 3.4); k.put(q.x, 6.4, q.z, 0.2); k.round(0, 0, 0, [[0, -1.2], [1.4, -0.7], [1.8, 0], [1.4, 0.7], [0, 1.2]], 10, { color: "#3df0ff", glow: 1.4 }); k.tri([-1.6, 0, 0], [-3.4, 1.4, 0], [-3.4, -1.4, 0], { color: "#3df0ff", glow: 1.6 }); k.tri([-3.4, 1.4, 0], [-1.6, 0, 0], [-3.4, -1.4, 0], { color: "#3df0ff", glow: 1.6 }); k.pole(0, -6.6, 0, 0.12, 6, { color: "#2b3050" });
}

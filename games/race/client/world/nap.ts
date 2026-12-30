import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { clock } from "../../../../core/client/shade.ts";
import { heightAt, nearest, spot, type Path, type Track } from "../../track.ts";
import { BED, SHELF } from "../../tracks/nap.ts";
import { Bag, Kit, kitMaterial, lamplit, rgb, type Light, type Paint, type Steps, type V3 } from "./kit.ts";
import { sweep } from "./land.ts";
import { dot, paper, plain, signs, words, type Cell } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { curve, fluff, mattress, mix, moonbeam, plushDino, quilt, shafts, Soft, starry, teddy } from "./bedtime.ts";
import { dreamRoad, sheep, sleepyMoon, tent, Village, wardrobe } from "./dreaming.ts";
import { sock, tube } from "./shapes.ts";

// The bedroom of a child, long after bedtime. A rug for the start, dust under the bed, a blanket with somebody below it, and a cat as large as a hill that
// sleeps across the only way out. On the last lap one of its eyes opens. x goes to the wall with the lamp, z to the wall behind the bed.

const FLOOR = -0.35, ROOM = { x0: -400, x1: 380, z0: -110, z1: 392, high: 186 }, BOX = { x0: -66, x1: 300, z0: 118, z1: 324 }, LOW = 13;
const WARM = "#ffd27a", PLUM = "#5b2e6e", MINT = "#8fe3c4", BRICK = "#d9483b", STAR = "#c8ff8a", CREAM = "#fff3dc", INK = "#241a3d", GINGER = "#e8893a", RUST = "#b85a1e", WOOD = "#c98d52", DARKWOOD = "#8f5c34", BLUE = "#4f8fe0", WHITE: Paint = { color: "#ffffff" };
/** Where the night lamp stands that throws the stars. */
const NIGHT: V3 = [-262, 22, 168];
const TOYS = [BRICK, WARM, MINT, BLUE, "#ff8fc0", "#8a6cff"];

const S = signs({
  shh: plain("SHHHH", INK, WARM, (g) => { for (const [x, y, r] of [[40, 30, 5], [470, 40, 7], [80, 100, 4], [430, 100, 5]]) dot(g, x, y, r, "#fff6cf"); }, { size: 104 }), cat: plain("BEWARE OF THE CAT (SHE IS NICE)", WARM, INK), five: plain("5 MORE MINUTES", MINT, INK), toy: plain("THIS IS NOT A TOY", BRICK, "#ffffff"),
  fort: plain("THE PILLOW FORT", "#ff8fc0", "#ffffff", undefined, { edge: "#a83a72" }), dust: plain("DUST BUNNIES. DO NOT FEED", "#3a3152", STAR), monster: plain("NO MONSTERS (WE CHECKED)", STAR, INK), late: plain("BEDTIME WAS AN HOUR AGO", INK, MINT), pillows: plain("PILLOWS AHEAD. AIM WELL", "#fff3dc", BRICK), quiet: plain("NO HONKING. CHILD ASLEEP", PLUM, CREAM),
  sheep: plain("1001 SHEEP", BLUE, "#ffffff"), nine: plain("HOW TO SLEEP, PART 9", BRICK, CREAM), tax: plain("MY FIRST TAX FORM", MINT, INK), train: plain("THE VERY LATE TRAIN", INK, WARM), ghost: plain("MONSTERS A TO Y", "#8a6cff", "#ffffff"),
  // One letter for each building block.
  letters: (g) => { g.fillStyle = CREAM; g.fillRect(0, 0, 512, 128); [..."WHOOSH"].forEach((c, i) => words(g, c, TOYS[i], { x: 42.7 + i * 85.3, size: 104, wide: 70 })); },
});

/** Where the parts of the lap begin, in metres. */
const partsOf = (t: Track) => { const j = t.jumps.find((q) => !q.path)!; return { books: t.where(3.75), bed: t.where(5.62), legs: t.where(8.35), case_: t.where(8.8), lip: j.s, land: j.s + j.hole, blocks: t.where(9.96), down: t.where(12.35) }; };
/** The road where something already holds it up, and the blanket or the floor everywhere else. */
function groundOf(t: Track, high: (x: number, z: number) => number): (x: number, z: number, y?: number) => number {
  const p = t.paths[0], cut = t.paths[1], g = partsOf(t), held: [number, number][] = [], add = (q: Path, from: number, to: number) => { for (let s = from; s < to; s += 5) { const w = spot(q, s); held.push([w.x, w.y]); } };
  add(p, g.books, g.legs - 20); add(p, g.case_ + 10, g.lip); add(p, g.land, g.down); add(cut, 45, cut.length);
  return (x, z, y = 0) => { if (y > 0.9 && held.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 230)) return y - 0.5; return y > BED - 3 && x > BOX.x0 && x < BOX.x1 && z > BOX.z0 && z < BOX.z1 ? high(x, z) : FLOOR; };
}
/** How high the blanket is: soft hills, a child below it, and flat where the road lies. */
function blanketOf(t: Track): (x: number, z: number) => number {
  const g = partsOf(t), at: number[] = []; for (const [p, from, to] of [[t.paths[0], g.bed - 24, g.legs + 45], [t.paths[1], t.paths[1].length - 34, t.paths[1].length]] as const) for (let s = from; s < to; s += 3) { const w = spot(p, s), i = nearest(p, s); at.push(w.x, w.y, Math.cos(w.a), Math.sin(w.a), p.z[i], p.tilt[i], p.half[i] + Math.max(p.left[i], p.right[i]) + 0.4); }
  const bump = (x: number, z: number, cx: number, cz: number, rx: number, rz: number) => Math.exp(-(((x - cx) / rx) ** 2) - ((z - cz) / rz) ** 2);
  return (x, z) => {
    const hill = BED - 0.4 + 0.9 * Math.sin(x * 0.07 + 1) * Math.sin(z * 0.09) + 13 * bump(x, z, 8, 200, 34, 15) + 9 * bump(x, z, 62, 204, 42, 13) + 12 * bump(x, z, 34, 222, 15, 12) + 9 * bump(x, z, 112, 206, 13, 14); let least = Infinity, on = 0;
    for (let i = 0; i < at.length; i += 7) { const dx = x - at[i], dz = z - at[i + 1], d = Math.sqrt(dx * dx + dz * dz) - at[i + 6]; if (d < least) { least = d; const lat = dz * at[i + 2] - dx * at[i + 3]; on = at[i + 4] + at[i + 5] * Math.max(-at[i + 6], Math.min(at[i + 6], lat)) - 0.45; } }
    const k = Math.max(0, Math.min(1, least / 13)); return on + (hill - on) * k * k * (3 - 2 * k);
  };
}

// ---------------------------------------------------------------- the room

const made: Partial<Record<"boards" | "walls", THREE.Material>> = {};
/** Floorboards and wallpaper, from small pictures, so that slow computers have them too. */
function papered(kind: "boards" | "walls"): THREE.Material {
  if (made[kind]) return made[kind];
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!;
  if (kind === "boards") for (let i = 0; i < 4; i++) { const y = i * 64, cut = (i * 101) % 256; g.fillStyle = ["#ffffff", "#e6dcd6", "#f3ebe4", "#dbd0ca"][i]; g.fillRect(0, y, 256, 64); g.strokeStyle = "rgba(90,50,40,.16)"; g.lineWidth = 2; for (let n = 0; n < 5; n++) { g.beginPath(); for (let x = 0; x <= 256; x += 16) g.lineTo(x, y + 9 + n * 11 + Math.sin((x / 256) * 6.283 + n + i * 2) * 3.4); g.stroke(); } g.fillStyle = "rgba(45,20,35,.6)"; g.fillRect(0, y + 61, 256, 3); g.fillRect(cut, y, 3, 64); }
  else {
    for (let i = 0; i < 4; i++) { g.fillStyle = i & 1 ? "#746ad5" : "#827ad9"; g.fillRect(i * 64, 0, 64, 256); } g.fillStyle = "#d8c9b8";
    const star = (x: number, y: number, r: number) => { g.beginPath(); for (let i = 0; i < 10; i++) { const a = i * 0.6283 - 1.571, q = i & 1 ? r * 0.45 : r; g.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } g.fill(); }; star(32, 50, 13); star(160, 178, 13); star(224, 60, 7); star(96, 200, 7); star(96, 90, 5); g.beginPath(); g.arc(160, 60, 15, 0.7, 5.2); g.arc(167, 57, 12, 4.9, 0.9, true); g.fill();
  }
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.wrapS = m.wrapT = THREE.RepeatWrapping; m.anisotropy = 8; const out = lamplit(solid({ vertexColors: true, map: m, roughness: kind === "boards" ? 0.6 : 0.95 })); return (made[kind] = kind === "walls" ? starry(out, NIGHT) : out);
}
function* room(light: Light): Steps<THREE.Mesh[]> {
  const { x0, x1, z0, z1, high } = ROOM, top = FLOOR + high, out: THREE.Mesh[] = [], W = x1 - x0, D = z1 - z0;
  const face = (o: V3, u: V3, v: V3, w: number, h: number, n: V3, kind: "boards" | "walls", size: number, color: (j: number) => string) => {
    const b = new Bag(), step = 26, I = Math.ceil(w / step), J = Math.ceil(h / step); for (let i = 0; i < I; i++) for (let j = 0; j < J; j++) { const c = rgb(color(j)), k = ([[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] as const).map(([p, q]) => { const a = Math.min(w, p * step), e = Math.min(h, q * step); return b.point(o[0] + u[0] * a + v[0] * e, o[1] + u[1] * a + v[1] * e, o[2] + u[2] * a + v[2] * e, ...n, software ? c : rgb(color(q)), 1, a / size, e / size, 0); }); b.index.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
    const m = new THREE.Mesh(b.shape(light), papered(kind)); m.receiveShadow = true; m.matrixAutoUpdate = false; out.push(m);
  };
  for (const [from, to] of [[x0, -10], [-10, x1]]) { yield; face([from, FLOOR, z1], [1, 0, 0], [0, 0, -1], to - from, D, [0, 1, 0], "boards", 84, () => (software ? "#8a5b66" : "#5d5480")); }
  const wall = (j: number) => (software ? (j < 4 ? "#d9cfe6" : "#c0b7d4") : ["#c9b2c8", "#b3a3c6", "#9a90bd", "#8580b2", "#716fa4", "#605f96", "#535389", "#4a4a7e"][Math.min(7, j)]); yield; face([x0, FLOOR, z0], [1, 0, 0], [0, 1, 0], W, high, [0, 0, 1], "walls", 78, wall); face([x1, FLOOR, z1], [-1, 0, 0], [0, 1, 0], W, high, [0, 0, -1], "walls", 78, wall);
  yield; face([x0, FLOOR, z1], [0, 0, -1], [0, 1, 0], D, high, [1, 0, 0], "walls", 78, wall); face([x1, FLOOR, z0], [0, 0, 1], [0, 1, 0], D, high, [-1, 0, 0], "walls", 78, wall);
  // The ceiling, a skirting board, and stars that still glow.
  yield; const k = new Kit(light, true); k.put(0, 0, 0); if (software) k.quad([x0, top, z0], [x1, top, z0], [x1, top, z1], [x0, top, z1], { color: "#2c2560" }); else face([x0, top, z0], [1, 0, 0], [0, 0, 1], W, D, [0, -1, 0], "walls", 78, () => "#584a9a");
  for (const [x, z, w, d] of [[(x0 + x1) / 2, z0 + 1, W, 2], [(x0 + x1) / 2, z1 - 1, W, 2], [x0 + 1, (z0 + z1) / 2, 2, D], [x1 - 1, (z0 + z1) / 2, 2, D]]) { k.box(x, FLOOR, z, w, 11, d, { color: CREAM }); k.box(x, top - 5, z, w, 5, d, { color: CREAM }, { under: true }); }
  const star = (x: number, z: number, r: number, turn: number) => { const P = (i: number): V3 => { const a = turn + i * 0.6283, q = i & 1 ? r * 0.45 : r; return [x + Math.cos(a) * q, top - 0.6, z + Math.sin(a) * q]; }; for (let i = 0; i < 10; i++) k.tri([x, top - 0.6, z], P(i), P(i + 1), { color: STAR, glow: 1.5 }); };
  for (let i = 0; i < 64; i++) star(x0 + 22 + ((i * 137.5) % (W - 44)), z0 + 22 + ((i * 89.3) % (D - 44)), 2.6 + ((i * 7) % 5) * 0.9, i);
  // Somebody made a car out of them.
  for (const [a, b] of [[0, 0], [14, 0], [28, 0], [42, 0], [56, 0], [70, -4], [60, -14], [44, -18], [34, -28], [18, -28], [8, -16], [-4, -12], [14, 9], [56, 9]]) star(-46 + a * 1.6, 214 + b * 1.6, 4.6, a);
  out.push(...(k.meshes(false) as THREE.Mesh[])); return out;
}

/** A door that stands ajar, because somebody asked for that, and its light over the floor. */
function door(y: Yard, z: number): void {
  const k = y.kit, X = ROOM.x0, H = 146, W = 34, frame: Paint = { color: CREAM }; k.put(X + 0.6, FLOOR, z, -Math.PI / 2); k.quad([-W, 0, 0], [W, 0, 0], [W, H, 0], [-W, H, 0], { color: "#ffe0a0", glow: 1.5 });
  for (const e of [-1, 1]) k.box(e * (W + 4), 0, 1.5, 8, H + 8, 5, frame); k.box(0, H, 1.5, W * 2 + 16, 8, 5, frame, { under: true });
  // The door itself hangs into the room, with a knob far out of reach and a dressing gown on a hook.
  k.put(X + 3, FLOOR, z - W, 0.62); k.box(30, 0, 0, 60, H - 2, 4, { color: "#f0e4ff" }); for (const h of [14, 78]) for (const e of [-1, 1]) k.box(30, h, e * 2.2, 42, 50, 0.8, { color: "#d6c4f2" }); for (const e of [-1, 1]) { k.ball(54, 68, e * 5, 3.4, { color: WARM, glow: 0.3 }, 1, 1); }
  const g = new THREE.PlaneGeometry(1, 1, 1, 1), a = g.getAttribute("position"); ([[0, -20], [0, 22], [470, -30], [470, 34]] as const).forEach(([far, side], i) => a.setXYZ(i, X + 3 + far, 0.12, z + side)); g.setIndex([0, 1, 2, 2, 1, 3]);
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1, vertexShader: "varying vec2 q; void main() { q = uv; gl_Position = projectionMatrix * viewMatrix * vec4(position, 1.); }", fragmentShader: "varying vec2 q; void main() { float side = smoothstep(0., .07, q.x) * smoothstep(1., .93, q.x), far = smoothstep(0., .75, q.y); gl_FragColor = vec4(vec3(1., .74, .38) * side * far * .34, 1.); }" });
  const beam = new THREE.Mesh(g, m); beam.renderOrder = 1; beam.frustumCulled = false; y.extra.push(beam); for (const [x, power] of [[X + 26, 2], [X + 90, 1.1]]) y.light.add(x, 34, z, "#ffd08a", power, 95); y.glows.push({ x: X + 6, y: 70, z, color: "#ffcf8a", size: 46, power: 0.3, floor: -400 });
}
/** The window: a moon, some roofs, and curtains with a train on them that nobody chose. */
function outside(y: Yard, z: number): void {
  const k = y.kit, W = 56, B = 58, H = 84; k.put(ROOM.x0, FLOOR, z, -Math.PI / 2); k.quad([-W, B, 0.6], [W, B, 0.6], [W, B + H, 0.6], [-W, B + H, 0.6], { color: "#1f2f78", glow: 0.9, foot: 1.7 });
  for (let i = 0; i < 20; i++) { const a = (i / 20) * 6.283, b = ((i + 1) / 20) * 6.283; k.tri([-22, B + 58, 0.9], [-22 + Math.cos(a) * 15, B + 58 + Math.sin(a) * 15, 0.9], [-22 + Math.cos(b) * 15, B + 58 + Math.sin(b) * 15, 0.9], { color: "#fff6cf", glow: 2 }); } for (let i = 0; i < 24; i++) k.box(-52 + ((i * 37) % 104), B + 28 + ((i * 23) % 52), 0.9, 0.9, 0.9, 0.1, { color: "#ffffff", glow: 2.2 });
  [[-44, 18, 16], [-22, 24, 11], [2, 26, 20], [26, 20, 13], [47, 18, 22]].forEach(([x, w, h], i) => { const c: Paint = { color: i & 1 ? "#141a4a" : "#10143c", glow: 0.35 }; k.quad([x - w / 2, B, 1], [x + w / 2, B, 1], [x + w / 2, B + h, 1], [x - w / 2, B + h, 1], c); k.tri([x - w / 2 - 2, B + h, 1], [x + w / 2 + 2, B + h, 1], [x, B + h + 9, 1], c); for (const e of [-0.22, 0.22]) if ((i + (e > 0 ? 1 : 0)) % 3) k.box(x + w * e, B + h * 0.45, 1.1, 2.4, 3.2, 0.1, { color: WARM, glow: 2 }); });
  const wood: Paint = { color: CREAM }; for (const e of [-1, 0, 1]) k.box(e * W, B - 2, 1.8, e ? 5 : 3, H + 4, 3, wood); for (const h of [B - 3, B + H * 0.52, B + H]) k.box(0, h, 1.8, W * 2 + 5, 4, 3, wood); k.box(0, B - 7, 6, W * 2 + 18, 4, 13, wood, { under: true }); k.beam([-W - 34, B + H + 12, 9], [W + 34, B + H + 12, 9], 2.4, { color: DARKWOOD });
  for (const e of [-1, 1]) for (let i = 0; i < 7; i++) { const V = (n: number, h: number): V3 => [e * (W - 6 + n * 5.6), h, 8 + (n & 1 ? 3.4 : -1)]; const [l, r] = e > 0 ? [i, i + 1] : [i + 1, i]; for (const [h0, h1, color] of [[B - 34, B - 26, MINT], [B - 26, B + H + 11, i & 1 ? "#d9483b" : "#c43c36"]] as const) k.quad(V(l, h0), V(r, h0), V(r, h1), V(l, h1), { color, foot: 0.86 }); }
  y.light.add(ROOM.x0 + 60, 100, z, "#9fb4ff", 1.6, 130);
}
/** The lamp next to the bed, as large as a sun here, and an alarm clock that has given up. */
function nightstand(y: Yard, x: number, z: number): void {
  const k = y.kit, H = 44, w: Paint = { color: "#e9dcff" }; k.put(x, FLOOR, z); k.box(0, 6, 0, 78, H - 9, 78, w); k.box(0, H - 3, 0, 84, 4, 84, { color: CREAM }, { under: true }); for (const a of [-1, 1]) for (const b of [-1, 1]) k.round(a * 32, 0, b * 32, [[2.4, 0], [4, 6]], 10, { color: WOOD });
  for (const h of [10, 25]) { k.box(-39.4, h, 0, 1, 12.5, 66, { color: "#cdb6f4" }); k.ball(-41.4, h + 6, 0, 2.8, { color: WARM, glow: 0.3 }, 1, 1); }
  const L = H + 0.6; k.round(8, L, 6, [[17, 0], [18, 2], [8, 5], [5, 9], [10, 17], [12, 24], [8, 31], [2.6, 34], [2.6, 42]], 18, { color: MINT }); k.round(8, L + 38, 6, [[31, 0], [17, 31]], 24, (_, i) => ({ color: i % 4 === 0 ? "#ffe6a8" : "#ffc96a", glow: 1.7, foot: 1.1 })); k.round(8, L + 37, 6, [[31.6, 0], [31.6, 2]], 24, { color: BRICK, glow: 0.4 }); k.round(8, L + 69, 6, [[17, 0], [0, 0.4]], 24, { color: "#fff6d8", glow: 3 });
  y.lamp(x + 8, L + 46, z + 6, WARM, { size: 78, power: 1.9, reach: 175, bright: 0.42, floor: -400 }); y.light.add(x - 60, 40, z + 10, WARM, 1.2, 90);
  // Five past nine. It has been five past nine for years.
  k.put(x - 22, L, z - 20, Math.PI / 2 + 0.35); for (const e of [-1, 1]) { k.beam([e * 5, 0, 0], [e * 4, 4, 0], 1.8, { color: BRICK }); k.ball(e * 6.5, 21.6, 0, 4, { color: BRICK }, 0.8, 1); } const N = 20, P = (i: number, r: number, d: number): V3 => { const a = (i / N) * 6.283; return [Math.cos(a) * r, 12 + Math.sin(a) * r, d]; }; for (let i = 0; i < N; i++) { k.quad(P(i, 10, 3.4), P(i, 10, -3.4), P(i + 1, 10, -3.4), P(i + 1, 10, 3.4), { color: BRICK }); k.quad(P(i + 1, 8.4, 3.4), P(i, 8.4, 3.4), P(i, 10, 3.4), P(i + 1, 10, 3.4), { color: "#ff7a66" }); k.tri([0, 12, 3], P(i, 8.5, 3), P(i + 1, 8.5, 3), { color: "#fffbe8", glow: 0.9 }); } k.beam([0, 12, 3.6], [-4.6, 12.3, 3.6], 1.1, { color: INK }); k.beam([0, 12, 3.7], [3, 18, 3.7], 0.8, { color: INK });
}

// ---------------------------------------------------------------- the bed

function* bed(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, rnd } = y, { x0, x1, z0, z1 } = BOX, STEP_ = 6, X = Math.round((x1 - x0) / STEP_), Z = Math.round((z1 - z0) / STEP_), h: number[] = [], at = (i: number, j: number) => h[Math.max(0, Math.min(X, i)) + Math.max(0, Math.min(Z, j)) * (X + 1)], px = (i: number) => x0 + ((x1 - x0) * i) / X, pz = (j: number) => z0 + ((z1 - z0) * j) / Z;
  for (let j = 0; j <= Z; j++) { yield; for (let i = 0; i <= X; i++) h.push(high(px(i), pz(j))); }
  // The blanket: patches of four by four, each with a frame, and here and there a star.
  const patch = ["#7a3f92", "#4d57b8", "#a44a7c", "#4c8494", "#6a3a86", "#b8604e"], [u, v] = paper().blank, cloth = software ? kitMaterial() : quilt(x0, z0);
  for (let I = 0; I < X; I += 16) { yield; const b = new Bag(); for (let i = I; i < Math.min(X, I + 16); i++) for (let j = 0; j < Z; j++) {
    const a = i >> 2, c = j >> 2, own = patch[(a * 5 + c * 3 + ((a * c) % 4)) % patch.length], seam = software && ((i & 3) === 0 || (j & 3) === 0), col = rgb(seam ? "#e8c8e0" : own), k0 = seam ? 0.62 : !software || (i + j) & 1 ? 1 : 0.92;
    const q = ([[i, j + 1], [i + 1, j + 1], [i + 1, j], [i, j]] as const).map(([m, n]) => { const dx = (at(m + 1, n) - at(m - 1, n)) / (2 * STEP_), dz = (at(m, n + 1) - at(m, n - 1)) / (2 * STEP_), l = Math.hypot(dx, 1, dz); return b.point(px(m), at(m, n), pz(n), -dx / l, 1 / l, -dz / l, col, k0, u, v, 0); }); b.index.push(q[0], q[1], q[2], q[0], q[2], q[3]);
  } const m = new THREE.Mesh(b.shape(y.light), cloth); m.receiveShadow = true; m.matrixAutoUpdate = false; y.extra.push(m); }
  // It hangs over the sides, with a border and tassels.
  yield; const hang = (n: number, P: (i: number) => V3, out: V3, flip: boolean) => { for (let i = 0; i < n; i++) { const a = P(i), b = P(i + 1), w = (q: number, down: number, far: number): V3 => { const o = q ? b : a, f = far * (1 + 0.5 * Math.sin((i + q) * 1.4)); return [o[0] + out[0] * f, down === 0 ? o[1] : LOW + 7 - down, o[2] + out[2] * f]; }; k.put(0, 0, 0); for (const [d0, f0, d1, f1, color] of [[0, 0, 5, 1.6, i & 3 ? "#7a3f92" : "#5f2f76"], [5, 1.6, 7.6, 2, WARM]] as const) { const q = [w(0, d1, f1), w(1, d1, f1), w(1, d0, f0), w(0, d0, f0)] as [V3, V3, V3, V3]; if (flip) k.quad(q[1], q[0], q[3], q[2], { color }); else k.quad(...q, { color }); } } };
  hang(X, (i) => [px(i), at(i, Z), z1], [0, 0, 1], false); hang(X, (i) => [px(i), at(i, 0), z0], [0, 0, -1], true); hang(Z, (j) => [x0, at(0, j), pz(j)], [-1, 0, 0], false); hang(Z, (j) => [x1, at(X, j), pz(j)], [1, 0, 0], true);
  // The bed itself: legs, rails, slats that you see from below, a high end behind the pillow and one behind the cat.
  yield; k.put(0, 0, 0); if (software) k.quad([x0, LOW, z0], [x1, LOW, z0], [x1, LOW, z1], [x0, LOW, z1], { color: "#3b2c5c" }); else { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(Math.PI / 2); g.translate((x0 + x1) / 2, LOW, (z0 + z1) / 2); const m = new THREE.Mesh(g, mattress(x0, z0, x1, z1)); m.matrixAutoUpdate = false; y.extra.push(m); } for (let x = x0 + 9; x < x1; x += 15) { k.put(x, 0, (z0 + z1) / 2); k.box(0, LOW - 1.2, 0, 4.6, 1.2, z1 - z0 - 3, { color: software ? "#a8713f" : "#4a3a5e" }, { under: true }); }
  for (const z of [z0 + 1, z1 - 1]) { k.put((x0 + x1) / 2, 0, z); k.box(0, LOW - 1.6, 0, x1 - x0, 3, 2.4, { color: WOOD }, { under: true }); }
  for (const [x, z, top] of [[x0 - 1, z0, 58], [x0 - 1, 238, 58], [x1 + 2, z0, 74], [x1 + 2, z1, 74], [x0 + 3, z1, 13]] as const) { k.put(x, FLOOR, z); k.round(0, 0, 0, [[4.4, 0], [5.4, 3], [5.4, top], [3, top + 1]], 12, { color: WOOD }); if (top > 20) k.ball(0, top + 5, 0, 5.4, { color: WARM, glow: 0.15 }, 1, 1); }
  for (const [x, a, b, top] of [[x0 - 1, z0, 238, 52], [x1 + 2, z0, z1, 66]] as const) { const n = 8, d = (b - a) / n, arc = (i: number) => top - 14 + 14 * Math.sin((i / n) * Math.PI); for (let i = 0; i < n; i++) { k.put(x, 0, a + d * (i + 0.5)); const l = arc(i), r = arc(i + 1); for (const e of [-1, 1]) { const q: [V3, V3, V3, V3] = [[e * 1.6, LOW, -d / 2], [e * 1.6, LOW, d / 2], [e * 1.6, r, d / 2], [e * 1.6, l, -d / 2]]; if (e > 0) k.quad(q[1], q[0], q[3], q[2], { color: i & 1 ? WOOD : "#d89c60" }); else k.quad(...q, { color: i & 1 ? WOOD : "#d89c60" }); } k.beam([0, l, -d / 2], [0, r, d / 2], 4.4, { color: DARKWOOD }); } }
  // The child, who hears nothing. The pillow is as white as snow.
  yield; const PX = -44, PZ = 196, skin: Paint = { color: "#f2b48a" }, hair: Paint = { color: "#6b3a24" }; k.put(PX, BED - 1, PZ); for (const [a, b, r] of [[0, 0, 19], [-3, -17, 15], [-3, 17, 15]]) k.ball(a, 1, b, r, { color: "#fff6ee" }, 0.46, 2, 0.8);
  k.ball(6, 13, 0, 13.4, skin, 0.96, 2, 0.8); k.ball(18.6, 12, 0, 2.2, { color: "#e89a72" }, 0.8, 1); for (const e of [-1, 1]) { k.ball(5, 12, e * 13, 3, skin, 1, 1); k.ball(16.4, 8.6, e * 6, 2.4, { color: "#ff9a86" }, 0.7, 1); for (let i = 0; i < 3; i++) k.beam([18.1 - Math.abs(i - 1) * 0.3, 15.2 - (i === 1 ? 0.8 : 0), e * (3.2 + i * 1.5)], [18.1 - Math.abs(i) * 0.3, 15.2 - (i === 0 ? 0.8 : 0), e * (4.7 + i * 1.5)], 0.6, { color: INK }); } k.ball(18, 7, 0, 1.6, { color: "#8a2f3a" }, 1, 1);
  for (let i = 0; i < 9; i++) { const a = -1.2 + i * 0.3; k.ball(10 - Math.abs(a) * 3, 23 - a * a * 4, a * 10.4, 4, hair, 0.8, 1); } k.round(-1, 19, 0, [[13.6, 0], [13.8, 2.6]], 16, { color: "#ffffff" }); k.round(-1, 21, 0, [[12.8, 0], [9, 7], [0, 11]], 16, (_, i) => ({ color: i & 2 ? BRICK : "#ff9a86" })); tube(k, [[-1, 29, 0], [-8, 32, 2], [-15, 28, 6], [-18, 20, 9]], (q) => 4.6 - q * 2.6, 8, (i) => ({ color: i & 1 ? BRICK : "#ff9a86" })); k.ball(-18, 17, 9, 3.4, WHITE, 1, 1);
  // Z z z.
  { const from = rnd(), m = new Kit(y.light, true), c: Paint = { color: "#e6dcff", glow: 1.1 }; m.put(0, 0, 0); m.beam([0, 5, -3], [0, 5, 3], 1.4, c); m.beam([0, 5, 3], [0, -5, -3], 1.4, c); m.beam([0, -5, -3], [0, -5, 3], 1.4, c); const one = m.whole(false), all = new THREE.InstancedMesh(one.geometry, one.material as THREE.Material, 3), o = new THREE.Object3D(); all.frustumCulled = false; y.extra.push(all); y.moving.push((time) => { for (let i = 0; i < 3; i++) { const t = (time * 0.14 + from + i / 3) % 1; o.position.set(PX + 22 + t * 14, BED + 22 + t * 42, PZ + Math.sin(t * 7 + i) * 7); o.rotation.set(Math.sin(time * 0.8 + i * 2) * 0.25, 0.5, 0); o.scale.setScalar(Math.sin(Math.min(1, t * 1.15) * Math.PI) * (0.5 + t)); o.updateMatrix(); all.setMatrixAt(i, o.matrix); } all.instanceMatrix.needsUpdate = true; }); }
}

/** The cat. It breathes, the tip of its tail twitches, and you drive below its arm. On the last lap it opens one eye and looks at whoever is nearest. */
function* cat(y: Yard): Steps {
  const FUR = "#d9741f", DEEP = "#8f3a12", BELLY = "#ffe9c8", PINK = "#ff8f9c";
  const smooth = (a: number, b: number, v: number) => { const t = Math.max(0, Math.min(1, (v - a) / (b - a))); return t * t * (3 - 2 * t); };
  /** Tabby: dark bands that waver. */
  const bands = (at: number, wave: number, much = 1): number => smooth(0.25, 0.8, Math.sin(at + Math.sin(wave) * 1.3)) * much;
  // Lamps first, so that the fur catches them.
  for (const [lx, ly, lz, power] of [[150, 44, 268, 0.9], [186, 34, 262, 0.55], [172, 58, 214, 0.6], [176, 40, 160, 0.5]]) y.light.add(lx, BED + ly, lz, WARM, power, 85);
  const s = new Soft();
  // The body: a round back, a haunch and a shoulder, and a cream front.
  const coat = (u: number, v: number, p: V3) => mix(mix(FUR, DEEP, bands(p[2] * 0.3, p[1] * 0.12 + p[0] * 0.05, smooth(14, 30, p[1] - BED))), BELLY, smooth(0.55, 0.95, (222 - p[0]) / 32 - (p[1] - BED - 12) / 40));
  s.ball([248, BED + 14, 214], [41, 46, 56], { colour: coat, glow: 0.05, tufts: 2600, long: 3 }, 64, 40, (d) => 1 + 0.035 * Math.sin(d[0] * 3 + 1) * Math.sin(d[2] * 4));
  s.ball([246, BED + 16, 185], [35, 34, 34], { colour: coat, glow: 0.05, tufts: 700, long: 2.6 }, 40, 24);
  s.ball([240, BED + 12, 250], [28, 30, 27], { colour: coat, glow: 0.05, tufts: 500, long: 2.6 }, 32, 20);
  s.ball([222, BED + 4, 182], [17, 15, 20], { colour: coat, glow: 0.05, tufts: 220, long: 2.2 }, 24, 16);
  const body = s.mesh(y.light, { centre: [246, BED, 216] }); y.extra.push(body); y.moving.push((time) => { const b = 0.5 + 0.5 * Math.sin(time * 1.25); body.scale.set(1 + b * 0.008, 1.02 + b * 0.04, 1 + b * 0.008); });
  // Both front legs: one along the road, and one over it, with the soft pink of its foot to drive below.
  yield;
  const ring = (n: number) => (u: number, v: number) => mix(FUR, DEEP, bands(v * n, u * 12.6, 0.95));
  const paw = (x: number, h: number, z: number, r: number) => { s.ball([x, h, z], [r, r * 0.72, r], { colour: () => BELLY, glow: 0.06, tufts: 150, long: 1.4 }, 24, 16); for (const e of [-1, 0, 1]) s.ball([x - r * 0.76, h - r * 0.12, z + e * r * 0.52], [r * 0.38, r * 0.36, r * 0.34], { colour: () => BELLY, glow: 0.06 }, 14, 10); };
  s.limb([[238, BED + 12, 289], [212, BED + 10, 297], [190, BED + 6.5, 295], [166, BED + 6, 290], [153, BED + 5.6, 289]], (t) => 8.6 - t * 1.6, { colour: ring(26), glow: 0.05, tufts: 500, long: 1.8 }, 20, 40); paw(149, BED + 4.6, 289, 8.6);
  const arm = curve([[234, BED + 12, 232], [222, BED + 17.6, 230], [208, BED + 20.6, 228], [194, BED + 21.6, 227], [181, BED + 21, 227], [170, BED + 16.6, 229], [162, BED + 9.4, 231], [158, BED + 5, 232]]);
  s.limb(Array.from({ length: 8 }, (_, i) => arm(i / 7)), (t) => 8.4 - t * 2.2 + Math.max(0, 0.42 - t) * 22, { colour: ring(30), glow: 0.05, tufts: 800, long: 1.8 }, 22, 48); paw(156, BED + 4.4, 232, 8.4);
  y.extra.push(s.mesh(y.light));
  // The tail, ringed, with a pale tip that cannot lie still.
  yield;
  const AT: V3 = [262, BED + 6, 162], T = (line: V3[]) => line.map(([a, b, c]): V3 => [AT[0] + a, AT[1] + b, AT[2] + c]);
  s.limb(T([[0, 0, 0], [-10, 7, -17], [-32, 14, -23], [-56, 18, -22], [-76, 18.6, -18], [-90, 15.4, -13.5]]), (t) => 7 - t * 1.6, { colour: ring(30), glow: 0.05, tufts: 800, long: 2.4 }, 18, 40);
  const tail = s.mesh(y.light, { centre: AT }); y.extra.push(tail);
  const TIP: V3 = [AT[0] - 87, AT[1] + 16, AT[2] - 14.6];
  s.limb(T([[-87, 16, -14.6], [-97, 10, -9.5], [-101, 3, -6], [-106, 1.6, -2]]), (t) => 5.4 - t * 2, { colour: (u, v) => mix(FUR, BELLY, smooth(0.35, 0.6, v)), glow: 0.06, tufts: 260, long: 2.6 }, 16, 20);
  const tip = s.mesh(y.light, { centre: TIP }); y.extra.push(tip);
  y.moving.push((time) => { const x = 0.022 * Math.sin(time * 0.7), z = 0.014 * Math.sin(time * 0.9 + 1), flick = Math.max(0, Math.sin(time * 1.1)) ** 6; tail.rotation.set(0, x, z); tip.rotation.set(flick * Math.sin(time * 9) * 0.22, flick * Math.sin(time * 9 + 1.4) * 0.3, 0); tip.position.set(...TIP).sub(tail.position).applyEuler(tail.rotation).add(tail.position); });
  // The head looks along its own x, and is turned to whoever comes over the blanket.
  yield;
  const HX = 216, HZ = 291, LOOK_ = Math.PI - 0.24, where = new THREE.Matrix4().compose(new THREE.Vector3(HX, BED, HZ), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), LOOK_), new THREE.Vector3(1.3, 1.3, 1.3));
  const side = curve([[11, 0, 0], [15, 1.4, 0], [21.4, 6, 0], [23.4, 14, 0], [21.4, 23, 0], [15.6, 31, 0], [8, 35.8, 0], [0, 37.2, 0]]);
  const face = (u: number, v: number, p: V3) => { const a = Math.atan2(p[2], p[0]), h = p[1], brow = smooth(24, 28, h) * bands(a * 13 + 1.6, h * 0.2) * smooth(1, 0.7, Math.abs(a)), cheek = smooth(0.75, 1.05, Math.abs(a)) * bands(h * 0.75, a * 3, 0.9), pale = smooth(12, 7, h) * smooth(1, 0.6, Math.abs(a)); return mix(mix(FUR, DEEP, Math.max(brow, cheek)), BELLY, pale); };
  s.surface(56, 36, (u, v) => { const [r, h] = v <= 0 ? [0.01, 0] : side(Math.min(1, v)), a = u * 6.28319, wide = 1 + 0.09 * Math.sin(a) ** 2 * Math.exp(-(((h - 11) / 9) ** 2)); return [Math.cos(a) * Math.max(0.01, r), h, Math.sin(a) * Math.max(0.01, r) * wide]; }, { colour: face, glow: 0.05 });
  // Longer hairs at the cheeks.
  for (const e of [-1, 1]) s.ball([4, 11, e * 17], [10, 8.5, 7.5], { colour: face, glow: 0.05, tufts: 190, long: 3.4 }, 20, 14);
  for (const e of [-1, 1]) {
    s.ball([20.4, 9.6, e * 5], [7, 5.9, 7], { colour: () => BELLY, glow: 0.07 }, 24, 16);
    s.limb([[-3, 27, e * 13.5], [-2.6, 34, e * 15], [-3, 40, e * 16.4], [-3.4, 45.5, e * 17.4]], (t) => 9.4 * (1 - t) ** 0.75 + 0.3, { colour: (u, v) => mix(FUR, DEEP, smooth(0.6, 0.9, v)), glow: 0.05, tufts: 60, long: 1.6 }, 20, 18);
    s.limb([[3.4, 29, e * 13.7], [3.6, 34, e * 15], [1.4, 39, e * 16.3], [-1.4, 42.6, e * 17]], (t) => 5.4 * (1 - t) ** 0.8 + 0.2, { colour: (u, v) => mix(PINK, "#c4586e", v), glow: 0.12 }, 14, 14);
    for (let i = 0; i < 3; i++) s.limb([[25, 9.4 + i * 1.5, e * 8], [28.4 - i, 10 + i * 2.6, e * 16], [27 - i * 2.4, 7.4 + i * 4.4, e * 27]], (t) => 0.36 - t * 0.28, { colour: () => "#fffaf0", glow: 0.75 }, 5, 10);
    // The mouth, smiling in its sleep.
    s.limb([[26.6, 9.4, 0], [27.2, 7.4, e * 2.2], [26, 7.8, e * 4.6]], () => 0.32, { colour: () => "#5a2012" }, 5, 10);
  }
  s.ball([26.6, 12.6, 0], [2.2, 1.9, 2.9], { colour: () => PINK, glow: 0.14 }, 16, 10); s.limb([[27.4, 11.2, 0], [27.2, 9.4, 0]], () => 0.34, { colour: () => "#5a2012" }, 5, 4);
  s.ball([21, 4.6, 0], [5, 3.5, 5], { colour: () => BELLY, glow: 0.07 }, 18, 12);
  // The lids: always shut on one side.
  lid(s, [15.6, 20.4, -8.8], FUR, DEEP);
  const head = s.mesh(y.light, { to: where }); head.position.set(HX, BED, HZ); head.rotation.y = LOOK_; head.scale.setScalar(1.3); y.extra.push(head);
  yield;
  const eye = new THREE.Group(), seen = where.clone().multiply(new THREE.Matrix4().makeTranslation(15.6, 20.4, 8.8));
  s.ball([0, 0, 0], [6.1, 6.1, 6.1], { colour: (u, v, p) => { const d = p[0] / 6.1, slit = Math.abs(p[2]) < 1.15 * Math.max(0, 1 - (p[1] / 4.6) ** 2) && d > 0.5; return slit ? "#17112a" : mix("#e8ff5a", "#3fae4a", smooth(0.97, 0.6, d)); }, glow: 0.85 }, 40, 28);
  s.ball([5.7, 2.4, 1.9], [0.75, 0.75, 0.75], { colour: () => "#ffffff", glow: 2.4 }, 8, 6);
  const white = s.mesh(y.light, { to: seen, shadow: false });
  lid(s, [0, 0, 0], FUR, DEEP); const cover = s.mesh(y.light, { to: seen, shadow: false }); eye.position.set(15.6, 20.4, 8.8); eye.add(white, cover); head.add(eye); head.userData.eye = eye;
  let open = 0, yaw = 0, pitch = 0; const to = new THREE.Vector3(), dead = new THREE.Vector3(HX, BED + 26, HZ);
  y.moving.push((time, dt, race) => {
    // Everybody sees it look at the same car: the one that is nearest to it.
    let least = Infinity; if (race?.final) for (const p of race.players.values()) { const d = (p.x - dead.x) ** 2 + (p.y - dead.z) ** 2; if (d < least) { least = d; to.set(p.x, p.z + 1, p.y); } }
    const want = race?.final ? 1 : 0; open += (want - open) * (1 - Math.exp(-dt * 1.3)); white.visible = open > 0.02; cover.rotation.z = open * 1.92; head.position.y = BED + 0.25 * Math.sin(time * 1.25 - 0.6);
    if (least < Infinity) { const a = -Math.atan2(to.z - dead.z, to.x - dead.x) - LOOK_, far = Math.sqrt(least); const k = 1 - Math.exp(-dt * 5); yaw += (Math.max(-0.75, Math.min(0.75, Math.atan2(Math.sin(a), Math.cos(a)))) - yaw) * k; pitch += (Math.max(-0.5, Math.min(0.3, Math.atan2(to.y - dead.y, far))) - pitch) * k; } white.rotation.set(0, yaw, pitch, "YXZ");
  });
}
/** Half a ball in front of an eye, with lashes below it. */
function lid(s: Soft, [x, y, z]: V3, color: string, dark: string): void {
  const R = 6.6, P = (a: number, b: number, r = R): V3 => [x + Math.cos(a) * Math.cos(b) * r, y + Math.sin(b) * r, z + Math.sin(a) * Math.cos(b) * r];
  s.surface(20, 20, (u, v) => P((u - 0.5) * 3.14159, (v - 0.5) * 3.14159), { colour: (u, v) => mix(color, dark, (v - 0.68) * 5), glow: 0.05 });
  s.limb([-1.2, -0.6, 0, 0.6, 1.2].map((a) => P(a, -0.56 + a * a * 0.16, R + 0.2)), (t) => 0.3 + Math.sin(t * 3.14159) * 0.42, { colour: () => "#3a1c12" }, 6, 14);
}

/** Below the bed: boxes that nobody opens, a sock, and dust that looks back. */
function* below(y: Yard): Steps {
  const { kit: k, t, rnd } = y, c = S(), P = paper().sponsors, from = t.where(1.45), to = t.where(3.3);
  // The boxes close in on the road, so that you see where it gets narrow.
  const town = software ? null : new Village(), CARD = ["#b0855c", "#9c7452", "#a88a78", "#8d7c9a"], LID = ["#5b4f92", "#8a4a5c", "#4a6a86", "#7a5a48"], GATE: [number, number] = [512, 544];
  let n = 0; for (let s = from; s < to; s += 19 + (n % 3) * 3, n++) for (const e of [-1, 1]) { if ((n + (e > 0 ? 1 : 0)) % 3 === 2) continue; const w = 13 + rnd() * 4, h = 6.5 + rnd() * 3.6, d = 9 + rnd() * 5, q = y.at(s + e * 3, e * (y.wall(s, e) + 1.4 + d / 2)); if (y.free(q.x, q.z) < d / 2 - 1 || q.x < BOX.x0 + 6 || (e < 0 && s > t.cuts[0].from - 85)) continue; if (town) { const a = 3 + (n % 3), b = 2 + ((n + (e > 0 ? 1 : 0)) % 2), r = 2 + ((n * 2 + (e > 0 ? 1 : 0)) % 3 === 0 ? 1 : 0), o = y.at(s + e * 3, e * (y.wall(s, e) + 2.2 + (b * 3 + 1) / 2)), far = Math.max(a, b) * 1.5 + 0.5; if (s + e * 3 > GATE[0] - 10 && s + e * 3 < GATE[1] + 10) continue; town.house(o.x, FLOOR, o.z, o.turn, a, b, r, CARD[(n * 3 + (e > 0 ? 1 : 0)) % 4], LID[(n + (e > 0 ? 2 : 0)) % 4]); y.taken.push({ x: o.x, z: o.z, r: far * 1.1 }); continue; }
    const color = ["#c99a66", "#b98552", "#d2a878"][n % 3]; k.put(q.x, FLOOR, q.z, q.turn + (rnd() - 0.5) * 0.12); k.soft = 0.5; k.box(0, 0, 0, w, h, d, { color }); k.box(0, h, 0, w + 0.8, 1.1, d + 0.8, { color: ["#8a6cff", BRICK, MINT, BLUE][(n * 2 + (e > 0 ? 1 : 0)) % 4] }, { under: true }); k.soft = 0; if (!software) k.box(0, h + 1.1, 0, w + 1, 0.15, 2, { color: "#f4dfae" }); k.put(q.x, FLOOR, q.z, q.turn + (e > 0 ? Math.PI : 0)); k.board(0, h * 0.3, d / 2 + 0.4, Math.min(w - 2, 10), 2.5, P[(n * 5 + (e > 0 ? 3 : 0)) % 14], 0.45); y.taken.push({ x: q.x, z: q.z, r: w * 0.6 }); }
  // Behind the first houses there are more of them, until it is too dark to see.
  if (town) {
    let i = 0; for (const off of [20, 38, 58]) for (let s = from - 6; s < to + 30; s += 17 + (i % 4) * 2, i++) for (const e of [-1, 1]) { const q = y.at(s, e * (y.wall(s, e) + off + ((i * 7) % 5))), a = 2 + (i % 4), b = 2 + (i % 2), r = 1 + ((i * 5 + (e > 0 ? 1 : 0)) % 3), size = Math.max(a, b) * 1.5 + 1.5; if (q.x < BOX.x0 + 8 || q.x > BOX.x1 - 8 || q.z < BOX.z0 + 8 || q.z > BOX.z1 - 8 || y.free(q.x, q.z) < size + 2 || y.taken.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < v.r + size)) continue; town.house(q.x, FLOOR, q.z, q.turn + ((i * 13) % 7 - 3) * 0.12, a, b, r, CARD[i % 4], LID[(i * 3 + 1) % 4]); y.taken.push({ x: q.x, z: q.z, r: size }); }
    town.gate(y, ...GATE, 10.6); town.mesh(y); for (const s of [518, 538]) { const q = y.at(s, 0, 7); y.light.add(q.x, q.y, q.z, "#ffb060", 1.5, 24); }
  }
  // Light falls between the slats on both sides of the road, and a sock that was looked for everywhere hangs there.
  if (!software) {
    const light: [number, number, number, number][] = [], near = y.at(from, 0), far = y.at(to, 0);
    for (let x = BOX.x0 + 16.5; x < BOX.x1; x += 15) {
      if (x < Math.min(near.x, far.x) - 10 || x > Math.max(near.x, far.x) + 10) continue;
      let s = from; for (let q = from; q < to; q += 2) if (Math.abs(y.at(q, 0).x - x) < Math.abs(y.at(s, 0).x - x)) s = q;
      const mid = y.at(s, 0), i = Math.round((x - BOX.x0) / 15), e = i & 1 ? 1 : -1, off = y.wall(s, e) + 9 + (i % 3) * 3;
      light.push([x, mid.z + e * off, 7, LOW], [x, mid.z - e * (y.wall(s, -e) + 17), 8, LOW]);
    }
    y.extra.push(shafts(light, FLOOR));
    for (let s = from + 24, i = 0; s < to; s += 41, i++) { if (town && s > GATE[0] - 6 && s < GATE[1] + 6) continue; const e = i & 1 ? -1 : 1, q = y.at(s, e * (y.wall(s, e) + 2.6)); if (y.taken.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < v.r + 4)) continue; k.put(0, 0, 0); k.beam([q.x, LOW, q.z], [q.x, LOW - 2.6, q.z], 0.25, { color: CREAM }); sock(k, q.x, LOW - 7.4, q.z, q.turn + 1.2 + i, 1.9, TOYS[(i * 2 + 2) % 6], CREAM); }
  }
  yield; for (let s = from + 6, i = 0; s < to; s += 27, i++) { const e = i & 1 ? 1 : -1, q = y.at(s, e * (y.wall(s, e) + 0.9)); k.put(q.x, FLOOR, q.z); k.pole(0, 0, 0, 0.35, 3.4, { color: CREAM }, 6); k.round(0, 3.1, 0, [[2.5, 0], [2.1, 1.5], [0, 2.8]], 12, software ? { color: i % 2 ? STAR : "#ffb36a", glow: 1.7 } : { color: i % 2 ? "#6fae5a" : "#d98a4e", glow: 0.75 }); y.lamp(q.x, q.y + 4.4, q.z, i % 2 ? STAR : "#ffb36a", { size: 2.6, power: 1.8, reach: 27, bright: 0.45, floor: 0 }); }
  // Fluff with ears. Two green dots look back from the dark, and blink.
  yield; const dust = new Soft(), bunny = (x: number, z: number, r: number, turn: number) => { k.put(x, FLOOR, z, turn, r); if (!software) { fluff(dust, x, FLOOR, z, r, turn); } else for (let i = 0; i < 8; i++) { const a = i * 2.4, d = i ? 0.55 : 0; k.ball(Math.cos(a) * d, 0.8 + (i % 3) * 0.25, Math.sin(a) * d, 0.75, { color: i & 1 ? "#a79cc0" : "#8d82a8" }, 1, 1, 0.75); } for (const e of [-1, 1]) { if (software) k.beam([0.1, 1.6, e * 0.35], [-0.2, 3, e * 0.55], 0.42, { color: "#a79cc0" }, 0.3); k.ball(software ? 0.95 : 1.2, 1.25, e * 0.4, 0.26, { color: "#ffffff", glow: software ? 1.2 : 0.6 }, 1.2, software ? 1 : 2, 1); k.ball(software ? 1.17 : 1.42, 1.25, e * 0.4, 0.12, { color: INK }, 1.2, software ? 0 : 1); } };
  for (let i = 0, s = from + 16; s < to; s += 22, i++) for (const e of [-1, 1]) { const w = y.wall(s, e) + 4 + rnd() * 6, q = y.at(s, e * w); if (y.taken.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < v.r + 2) || y.free(q.x, q.z) < 3) continue; bunny(q.x, q.z, 2.1 + rnd() * 1.6, q.turn - e * 1.571 + (rnd() - 0.5)); }
  if (!software) y.extra.push(dust.mesh(y.light, { shadow: false }));
  { const m = new Kit(y.light, true); m.put(0, 0, 0); for (const e of [-1, 1]) { m.ball(0, 0, e * 2.6, 1.3, { color: STAR, glow: 3 }, 1.2, 1, 1); } const eyes = m.whole(false); eyes.position.set(-34, 5, 206); y.extra.push(eyes); y.moving.push((time) => { const u = time % 5.3; eyes.scale.y = u < 0.16 ? 0.08 : 1; eyes.position.z = 206 + Math.sin(time * 0.2) * 6; });
    // More of them further on, who blink when you are not looking.
    if (!software) for (const [i, part] of [1.95, 2.4, 2.85].entries()) { const s = t.where(part), e = i & 1 ? -1 : 1, q = y.at(s, e * (y.wall(s, e) + 13 + i * 2)), other = eyes.clone(); other.position.set(q.x, 4.2 + i, q.z); other.rotation.y = -q.turn + Math.PI; y.extra.push(other); y.moving.push((time) => { other.scale.y = (time + i * 1.9) % 4.1 < 0.16 ? 0.08 : 1; }); } }
  { const q = y.at(t.where(2.55), y.wall(t.where(2.55), 1) + 8.5); k.put(0, 0, 0); sock(k, q.x, FLOOR, q.z, q.turn + 2.6, 2.7); } y.sign(from - 14, 1, c.dust, { w: 9, up: 1.8, off: 1.6, glow: 0.8, pole: CREAM }); y.sign(t.where(2.75), -1, c.monster, { w: 7, up: 1.5, off: 0.9, glow: 0.8, pole: CREAM });
}

// ---------------------------------------------------------------- what the road lies on

/** One book that lies down: a cover, and pages on three sides. */
function book(k: Kit, x: number, y: number, z: number, turn: number, long: number, wide: number, high: number, color: string): void { k.put(x, y, z, turn); k.box(0, 0, 0, long, high * 0.16, wide, { color, foot: 1 }); k.box(0.5, high * 0.16, 0, long - 1.6, high * 0.68, wide - 1.2, { color: "#fff3dc", foot: 0.86 }); k.box(0, high * 0.84, 0, long, high * 0.16, wide, { color, foot: 1 }); k.box(0, 0, -wide / 2 + 0.3, long, high, 0.7, { color, foot: 0.9 }); }
/** Picture books up to the blanket, the bookcase, cushions below the leap, and building blocks down to the floor. */
function* props(y: Yard): Steps {
  const { kit: k, main: p, t, rnd } = y, c = S(), g = partsOf(t), names: Cell[] = [c.sheep, c.nine, c.tax, c.train, c.ghost], cut = t.paths[1];
  let n = 0; for (let s = g.books + 4; s < g.bed - 2; s += 13, n++) { yield; const top = Math.min(heightAt(p, s - 7, 0), heightAt(p, s + 7, 0)) - 0.9, q = y.at(s, 0), many = Math.max(1, Math.round(top / 3)), each = top / many, w = (y.wall(s, 1) + 2.6) * 2; if (top < 0.8) continue;
    // Where the shortcut runs through the stack, it stops below it.
    let under = Infinity; for (let i = 0; i < cut.n; i++) { const dx = cut.x[i] - q.x, dz = cut.y[i] - q.z, long = dx * Math.cos(q.turn) + dz * Math.sin(q.turn), across = dz * Math.cos(q.turn) - dx * Math.sin(q.turn); if (Math.abs(long) < 9 + cut.half[i] && Math.abs(across) < w / 2 + 2.5 + cut.half[i]) under = Math.min(under, cut.z[i] - 0.3); }
    for (let i = 0; i < many; i++) { const turn = q.turn + (rnd() - 0.5) * 0.16, long = 15 + rnd() * 2, wide = w + rnd() * 5; if (FLOOR + (i + 1) * each <= under) book(k, q.x, FLOOR + i * each, q.z, turn, long, wide, each, TOYS[(n * 2 + i) % 6]); } }
  // Something to lie on for the fort: long cushions, one after the other.
  yield; const soft = (q: Path, from: number, to: number, over: number, cols: string[], step = 3) => sweep(k, q, from, to, step, (s) => { const L = y.wall(s, -1, q), R = y.wall(s, 1, q), h = heightAt(q, s, 0) - FLOOR, u = ((s - from) % 21) / 21, o = over * (0.45 + 0.55 * Math.sin(u * Math.PI)) * Math.min(1, h / 5) * Math.min(1, (s - from + 2) / 14); return [[-L - 0.3, -h], [-L - o, -h * 0.62], [-L - o * 0.9, -h * 0.3], [-L - 0.36, -0.5], [R + 0.36, -0.5], [R + o * 0.9, -h * 0.3], [R + o, -h * 0.62], [R + 0.3, -h]]; }, (i, j) => (j === 3 ? null : { color: cols[Math.floor((i * step) / 21) % cols.length], foot: j === 0 || j === 6 ? 0.8 : 1 }), true);
  soft(cut, 45, cut.length - 16, 3.4, ["#ff8fc0", "#8a6cff", MINT, WARM]); soft(p, g.land + 0.5, g.blocks, 6, [MINT, "#ff8fc0", WARM, "#8a6cff", "#ff9a86"]);
  { const q = y.at(g.land + 0.5, 0), h = q.y - FLOOR; k.put(q.x, FLOOR, q.z, q.turn); const w = y.wall(g.land, 1) + 1; k.quad([0, 0, -w], [0, 0, w], [0, h - 1, w], [0, h - 1, -w], { color: MINT, foot: 0.8 }); }
  for (let i = 0; i < 15; i++) { const s = g.land + 4 + i * 6.4, e = i & 1 ? 1 : -1, q = y.at(s, e * (y.wall(s, e) + 11 + rnd() * 5)); if (y.free(q.x, q.z) < 6) continue; k.put(q.x, FLOOR - 1, q.z, q.turn + (rnd() - 0.5) * 0.5); pillow(k, 21, 16 + rnd() * 4, 7, TOYS[i % 6], i % 2 ? CREAM : TOYS[(i + 2) % 6], i % 3); }
  // Blocks below the way down. Every one has another colour, as it should be.
  yield; n = 0; for (let s = g.blocks + 5; s < g.down; s += 10.5, n++) { yield; const q = y.at(s, 0), top = Math.min(heightAt(p, s - 5, 0), heightAt(p, s + 5, 0)) - 1.5, w = y.wall(s, 1) * 2 + 1; if (top < 1) continue; k.put(q.x, FLOOR, q.z, q.turn); const rows = top > 11 ? 2 : 1, h = (top - FLOOR) / rows; for (let i = 0; i < rows; i++) for (const e of [-1, 1]) { k.box(0, i * h, (e * w) / 4, 9.6, h, w / 2 - 0.5, { color: TOYS[(n + i * 2 + (e > 0 ? 3 : 0)) % 6], foot: 0.82 }); } }
  // The bookcase, open on both sides, with everything that has to be read before the light goes out.
  yield; const x0 = y.at(g.lip, 0).x + 0.3, x1 = 150, Z = 64, D = 19, T = SHELF - 1.2; k.put((x0 + x1) / 2, FLOOR, Z); k.box(0, T - 1.6, 0, x1 - x0, 1.9, D, { color: CREAM }, { under: true }); k.box(0, 0, 0, x1 - x0, 2.4, D, { color: CREAM }); k.box(0, 12.8, 0, x1 - x0, 1.5, D, { color: CREAM }, { under: true }); for (let i = 0; i <= 4; i++) k.box(-(x1 - x0) / 2 + ((x1 - x0 - 1.6) * i) / 4 + 0.8, 0, 0, 1.6, T, D, { color: CREAM });
  let m = 0; for (const [base, room_] of [[2.4, 10.4], [14.3, 9.8]]) for (let x = x0 + 2.4; x < x1 - 4; m++) { if (!(m & 7)) yield; const w = 2.6 + rnd() * 3.4, h = room_ * (0.72 + rnd() * 0.24), wall = [0, 1, 2, 3, 4].some((i) => Math.abs(x0 + ((x1 - x0 - 1.6) * i) / 4 + 0.8 - (x + w / 2)) < w / 2 + 1); if (wall || m % 13 === 12) { x += wall ? 1 : 4; continue; } const color = TOYS[(m * 5 + (base > 5 ? 2 : 0)) % 6]; k.put(x + w / 2, base, Z); k.box(0, 0, 0, w - 0.3, h, D - 3.4, { color, foot: 0.8 }, { top: { color: CREAM } });
    if (w > 3.6) for (const e of [-1, 1]) { const f = (a: number, b: number): V3 => [-e * a * (w * 0.32), h * (0.5 + b * 0.44), -e * (D / 2 - 1.6)], cell = names[m % 5]; k.quad(f(-1, 1), f(-1, -1), f(1, -1), f(1, 1), { color: "#ffffff", cell, glow: 0.45 }); } else k.box(0, h * 0.72, 0, w - 0.2, h * 0.08, D - 3.2, { color: WARM }); x += w; }
  if (!software) { yield; upright(y, names, Z - 17, x0); }
  // A toy chest at the corner, and a ruler from there to the bed.
  yield; k.put(180, FLOOR, 78); k.box(0, 0, 0, 58, T - 3, 52, { color: BRICK, foot: 0.8 }); k.box(0, T - 3, 0, 61, 3, 55, { color: "#f06a55" }, { under: true }); for (const [turn, w] of [[Math.PI, 58], [Math.PI / 2, 52], [-Math.PI / 2, 52]] as const) { k.put(180, FLOOR, 78, turn); const d = w === 58 ? 26 : 29; for (const e of [-1, 1]) k.box(e * w * 0.38, 0, d, 4, T - 3, 0.8, { color: WARM }); k.board(0, 9, d + 0.3, 30, 7.5, c.toy, 0.7); }
}
/** The next case, a little lower than the road and well away from it, with the tallest books of the room on top: they lean on each other, with a toy here and there. */
function upright(y: Yard, names: Cell[], z: number, x0: number): void {
  const { kit: k } = y, base = SHELF - 5, D = 9, gold: Paint = { color: WARM, glow: 0.3, foot: 1 }, ok = (x: number) => Math.min(y.free(x, z), y.free(x, z + D / 2), y.free(x, z - D / 2)) > 2.6 && y.taken.every((q) => Math.hypot(q.x - x, q.z - z) > q.r + 5); let from = 130, to = x0 + 6; while (from > to && !ok(from)) from--; let end = from; while (end > to && ok(end)) end--; if (from - end < 24) return; to = end;
  const mid = (from + to) / 2, long = from - to; k.put(mid, FLOOR, z); k.box(0, 0, 0, long, base - FLOOR, D, { color: CREAM, foot: 0.7 }); k.put(mid, base, z); k.box(0, 0, 0, long + 1.4, 0.9, D + 1, { color: WARM }, { under: true });
  // You come from where x is large, so a book shows its cover to you, and its back to the road.
  let n = 0; for (let x = from - 1; x > to + 8; n++) {
    if (n % 7 === 6) { k.put(x - 4, base + 0.9, z + 0.5); if (n % 2) { k.box(0, 0, 0, 5, 5, 5, { color: BLUE }); k.box(0.4, 5, 0, 4.2, 4.2, 4.2, { color: "#ff8fc0" }); } else { k.ball(0, 3.2, 0, 3.2, { color: BRICK, sun: "#ffb09a" }, 1, 2); k.round(0, 2.6, 0, [[3.22, 0], [3.26, 0.6], [3.22, 1.2]], 20, { color: CREAM }); } x -= 9; continue; }
    const w = 2.2 + ((n * 37) % 5) * 0.42, h = 9.5 + ((n * 23) % 7) * 0.72, color = TOYS[(n * 5) % 6], first = n % 7 === 0, a = x - w, d = D - 1.6; k.put(a + w / 2, base + 0.9, z);
    k.box(0, 0, -0.3, w - 0.5, h - 0.35, d - 0.5, { color: "#fff3dc", foot: 0.85 }); for (const e of [-1, 1]) k.box(e * (w / 2 - 0.16), 0, 0, 0.3, h, d, { color, foot: 0.75 });
    // Its back is round, with golden lines and a title.
    const W = w / 2, line = [[-W, 0], [-W * 0.5, 0.42], [W * 0.5, 0.42], [W, 0]], F = d / 2, ring = (y0: number, y1: number, out: number, q: Paint) => { for (let i = 0; i < 3; i++) { const [p, u] = line[i], [r, v] = line[i + 1]; k.quad([p, y0, F + u + out], [r, y0, F + v + out], [r, y1, F + v + out], [p, y1, F + u + out], q); } };
    ring(0, h, 0, { color, foot: 0.75 }); for (const t of [0.07, 0.13, 0.86, 0.92]) ring(h * t, h * t + 0.22, 0.05, gold);
    if (w > 2.9) { const u = w * 0.23, cell = names[n % 5]; k.quad([-u, h * 0.8, F + 0.5], [-u, h * 0.2, F + 0.5], [u, h * 0.2, F + 0.5], [u, h * 0.8, F + 0.5], { color: "#ffffff", cell, glow: 0.4 }); } else { const r = w * 0.2; for (const t of [0.35, 0.5, 0.65]) k.quad([0, h * t - r * 1.5, F + 0.5], [r, h * t, F + 0.5], [0, h * t + r * 1.5, F + 0.5], [-r, h * t, F + 0.5], gold); }
    // The cover of the first one of a row: a frame, a title and a moon.
    if (first) { k.put(a + w + 0.02, base + 0.9, z, -Math.PI / 2); const f = (x1: number, x2: number, y1: number, y2: number) => k.quad([x1, y1, 0.02], [x2, y1, 0.02], [x2, y2, 0.02], [x1, y2, 0.02], gold); f(-3, 3, 0.7, 0.9); f(-3, 3, h - 0.9, h - 0.7); f(-3, -2.8, 0.7, h - 0.7); f(2.8, 3, 0.7, h - 0.7); k.board(0, h * 0.68, 0.05, 5.2, 1.3, names[(n / 7 + 2) % 5 | 0], 0.5); for (const [r, u, c, o] of [[1.7, 0, WARM, 0.04], [1.5, 0.75, color, 0.07]] as const) for (let i = 0; i < 18; i++) { const g = (j: number): V3 => [u + Math.cos(j * 0.349) * r, h * 0.4 + Math.sin(j * 0.349) * r, o]; k.tri([u, h * 0.4, o], g(i), g(i + 1), { color: c, glow: r > 1.6 ? 0.4 : 0 }); } }
    x -= w + 0.08;
  }
  for (let x = from - 10; x > to; x -= 26) y.light.add(x, base + 13, z + 9, WARM, 0.9, 20);
}
/** A pillow that stands on its side: thick in the middle, thin at the edge, with corners that stick out and a pattern. */
function pillow(k: Kit, w: number, h: number, thick: number, a: string, b: string, kind: number): void {
  const N = software ? 5 : 7, P = (i: number, j: number, e: number): V3 => { const u = (i / N) * 2 - 1, v = (j / N) * 2 - 1, out = 1 - 0.05 * (1 - Math.abs(u * v)), d = ((1 - u ** 4) * (1 - v ** 4)) ** 0.55; return [(u * out * w) / 2, h / 2 + (v * out * h) / 2, (e * d * thick) / 2]; };
  for (const e of [-1, 1]) for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const edge = i === 0 || j === 0 || i === N - 1 || j === N - 1, on = kind === 0 ? i & 1 : kind === 1 ? edge : (i + j) & 1, q: Paint = { color: on ? b : a, foot: j === 0 ? 0.7 : 1 }; if (e > 0) k.quad(P(i, j, e), P(i + 1, j, e), P(i + 1, j + 1, e), P(i, j + 1, e), q); else k.quad(P(i + 1, j, e), P(i, j, e), P(i, j + 1, e), P(i + 1, j + 1, e), q); }
}
/** The fort: pillows on their sides, a sheet for a roof, and lamps on a string. */
function* fort(y: Yard): Steps {
  const { kit: k, t } = y, p = t.paths[1]; if (!software) { for (let s = 66; s < 132; s += 12) { const q = y.at(s, 0, 6, p); y.light.add(q.x, q.y, q.z, "#ffb468", 1.5, 17); } yield* tent(y, p, 60, 132); }
  const stand = (s: number, side: number, size: number, n: number) => { const q = y.at(s, side * (y.wall(s, side, p) + 2.2 + size), 0, p); if (y.blocks(q.x, q.z, q.y, p, 6.5) || (!software && s > 55 && s < 134)) return; k.put(q.x, q.y - 1.7 - (n % 2) * 0.6, q.z, q.turn + ((n * 7) % 5 - 2) * 0.06, size); pillow(k, 12.4, 9.4, 4.2, cols[n % 6], n % 3 === 1 ? cols[(n + 2) % 6] : CREAM, n % 3); };
  const cols = ["#ff8fc0", MINT, "#8a6cff", WARM, "#ff9a86", BLUE]; let n = 0; for (let s = 46; s < p.length - 36; s += 10.5, n++) for (const e of [-1, 1]) stand(s, e, 0.86 + ((n * 3 + (e > 0 ? 1 : 0)) % 3) * 0.12, n * 5 + (e > 0 ? 3 : 0));
  yield; const roof = (from: number, to: number, a: string, b: string) => { sweep(k, p, from, to, 3, (s, part) => { const w = 7.6, sag = Math.sin(part * Math.PI) * 1.2; return [[-w, 6.6 - sag], [-w * 0.5, 9.4 - sag], [0, 10 - sag], [w * 0.5, 9.4 - sag], [w, 6.6 - sag]]; }, (i, j) => ({ color: (i + j) & 1 ? a : b, glow: 0.2 }), true); sweep(k, p, from, to, 3, (s, part) => { const w = 7.6, sag = Math.sin(part * Math.PI) * 1.2; return [[-w, 6.7 - sag], [-w * 0.5, 9.5 - sag], [0, 10.1 - sag], [w * 0.5, 9.5 - sag], [w, 6.7 - sag]]; }, (i, j) => ({ color: (i + j) & 1 ? a : b }), false); };
  if (software) roof(62, 86, "#fff3dc", "#ffb3cf"); if (software) roof(112, 134, "#fff3dc", "#a8efd2");
  yield; for (let s = 44, i = 0; s < p.length - 24; s += 4, i++) for (const e of [-1, 1]) { if (!software && i % 3) continue; const q = y.at(s, e * 4.9, 5.6 + Math.abs(Math.sin(s * 0.196)) * 0.9, p); if (y.blocks(q.x, q.z, q.y - 5, p, 0.5)) continue; const color = [WARM, "#ff8fc0", STAR, "#8fd0ff"][i % 4]; k.put(q.x, q.y, q.z); k.ball(0, 0, 0, 0.34, { color, glow: 3.4 }, 1.2, software ? 0 : 1); if (i % 3 === 0) y.lamp(q.x, q.y, q.z, color, { size: 1.3, power: 1.6, reach: 14, bright: 0.4, floor: q.y - 6 }); }
}

// ---------------------------------------------------------------- toys

/** Stands a soft toy somewhere, turned and sized as a kit would. */
function put(y: Yard, s: Soft, x: number, h: number, z: number, turn: number, size: number): void {
  const to = new THREE.Matrix4().compose(new THREE.Vector3(x, h, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), -turn), new THREE.Vector3(size, size, size)), m = s.mesh(y.light, { to }); m.applyMatrix4(to); y.extra.push(m);
}
/** A dinosaur with a long neck, or a short one with a large mouth. Friendly, and up far too late. */
function dino(yard: Yard, x: number, y: number, z: number, turn: number, size: number, color: string, long: boolean): void {
  if (!software) { const s = new Soft(); plushDino(s, color, long); put(yard, s, x, y, z, turn, size); return; }
  const k = yard.kit; k.put(x, y, z, turn, size); const q: Paint = { color }, belly: Paint = { color: CREAM }; k.ball(0, 5, 0, 4.4, q, 0.85, 2, 0.75); tube(k, [[-3, 5, 0], [-7, 3.6, 0], [-11, 1.6, 0.6], [-14, 1.2, 1.4]], (t) => 2.8 - t * 2.4, 8, () => q); for (const a of [-1, 1]) for (const b of [-1, 1]) k.pole(a * 2.2, 0, b * 2.2, 1.15, 3.6, q, 8);
  const H: V3 = long ? [7.6, 14, 0] : [5, 10.4, 0]; tube(k, long ? [[2.6, 6, 0], [5, 8.4, 0], [6.2, 12, 0], H] : [[2.2, 5.6, 0], [3.2, 7.4, 0], [4.2, 9, 0], H], (t) => (long ? 2 - t * 0.7 : 2.6), 8, () => q); k.ball(H[0] + 0.8, H[1] + 0.4, 0, long ? 1.9 : 3, q, 0.85, 1, 0.8); k.ball(H[0] + (long ? 2.4 : 3.2), H[1] - 0.2, 0, long ? 1.2 : 2, belly, 0.7, 1, 0.8);
  for (const e of [-1, 1]) { k.ball(H[0] + (long ? 1.6 : 2.4), H[1] + (long ? 1.2 : 1.9), e * (long ? 1.1 : 1.6), 0.6, WHITE, 1.2, 1, 1); k.ball(H[0] + (long ? 2.06 : 2.9), H[1] + (long ? 1.2 : 1.9), e * (long ? 1.2 : 1.7), 0.28, { color: INK }, 1.2, 0); } for (let i = 0; i < 6; i++) k.round(-6 + i * 1.9, 6.4 + Math.sin(i * 0.6) * 2.4, 0, [[0.9, 0], [0, 1.7]], 4, { color: BRICK });
}
/** Knights with torches. They guard the bed, and whisper. */
function knights(y: Yard, at: readonly [number, number, number, number][]): void {
  const k = y.kit, tin: Paint = { color: "#cfd6ea" }, dark: Paint = { color: "#8f9ac0" }; at.forEach(([x, h, z, turn], i) => { const own: Paint = { color: TOYS[i % 6] }; k.put(x, h, z, turn, 1.5); k.round(0, 0, 0, [[2, 0], [2, 0.5]], 12, { color: DARKWOOD }); for (const e of [-1, 1]) k.beam([0, 0.5, e * 0.5], [0, 2.2, e * 0.5], 0.7, dark); k.round(0, 2, 0, [[1.1, 0], [1.4, 1], [1.1, 2.4]], 8, own); k.round(0, 4.4, 0, [[0.9, 0], [1, 1], [0.7, 1.9], [0, 2.2]], 8, tin); k.box(0.86, 5.2, 0, 0.3, 0.34, 1.3, { color: INK }); k.ball(-0.2, 7, 0, 0.6, own, 1.3, 0); k.beam([0, 3.8, 1.2], [1.1, 3.4, 2], 0.5, tin); k.beam([1.1, 2, 2], [1.1, 5.8, 2], 0.3, { color: DARKWOOD }); k.round(1.1, 5.7, 2, [[0.34, 0], [0.55, 0.6], [0, 2]], 6, { color: "#ffb347", glow: 4 }); k.box(1.1, 2, -1.3, 0.3, 2, 1.7, { color: WARM }); const [a, b, c] = k.world(1.1, 6.6, 2); y.lamp(a, b, c, "#ffb765", { size: 2.2, power: 1.5, reach: 16, bright: 0.4, floor: h }); });
}
/** A bear that is as high as a house and keeps an eye on the start. */
function bear(k: Kit, x: number, z: number, turn: number, size: number): void {
  k.put(x, FLOOR, z, turn, size); const f: Paint = { color: "#b97a4a" }, l: Paint = { color: "#f0cfa0" }; k.ball(0, 14, 0, 14, f, 1.05, 2, 0.75); k.ball(6, 13, 0, 9.6, l, 1.05, 2, 0.8); k.ball(1, 34, 0, 11, f, 0.92, 2, 0.8); k.ball(9.6, 31.4, 0, 5, l, 0.8, 2, 0.85); k.ball(13.8, 33.4, 0, 1.6, { color: INK }, 0.8, 1); for (const e of [-1, 1]) { k.ball(-1, 43, e * 8, 4.4, f, 1, 1); k.ball(1.6, 43, e * 8, 2.8, l, 1, 1); k.ball(10.2, 37, e * 4.4, 1.3, { color: INK }, 1.2, 1); k.ball(11.2, 37.7, e * 4.4, 0.42, { color: "#ffffff", glow: 1.6 }, 1, 0); tube(k, [[2, 22, e * 11], [8, 17, e * 16], [14, 13, e * 15]], (t) => 4.8 - t * 0.8, 9, () => f); tube(k, [[4, 5, e * 9], [14, 4.6, e * 13], [21, 5, e * 14]], () => 5.4, 9, () => f); k.ball(25.6, 6, e * 14, 4.6, l, 1, 1); } for (const e of [-1, 1]) { k.round(10, 24, e * 3.4, [[0.6, -2.4], [2.6, 0], [0.6, 2.4]], 6, { color: BRICK }); } k.ball(10.6, 24, 0, 1.7, { color: "#ff7a66" }, 1, 1);
}
/** A wooden train that goes round and round next to the start. Nobody has ever got off. */
function train(y: Yard, X: number, Z: number, long: number, r: number): void {
  const k = y.kit, L = 2 * long + 2 * Math.PI * r, at = (s: number): [number, number, number] => { s = ((s % L) + L) % L; if (s < long) return [X - long / 2 + s, Z - r, 0]; s -= long; if (s < Math.PI * r) { const a = s / r; return [X + long / 2 + Math.sin(a) * r, Z - Math.cos(a) * r, a]; } s -= Math.PI * r; if (s < long) return [X + long / 2 - s, Z + r, Math.PI]; const a = (s - long) / r; return [X - long / 2 - Math.sin(a) * r, Z + Math.cos(a) * r, Math.PI + a]; };
  const N = Math.round(L / 5); for (let i = 0; i < N; i++) { const [x, z, a] = at((i / N) * L), [x2, z2] = at(((i + 1) / N) * L); k.put(x, FLOOR, z, a); k.box(0, 0.05, 0, 1.6, 0.35, 5.4, { color: DARKWOOD }); k.put(0, FLOOR, 0); for (const e of [-1.5, 1.5]) k.beam([x - Math.sin(a) * e, 0.6, z + Math.cos(a) * e], [x2 - Math.sin(at(((i + 1) / N) * L)[2]) * e, 0.6, z2 + Math.cos(at(((i + 1) / N) * L)[2]) * e], 0.5, { color: "#e0b070" }); }
  const wagon = (i: number) => { const m = new Kit(y.light, true), own: Paint = { color: TOYS[i % 6], glow: 0.08 }; m.put(0, 0, 0); m.box(0, 1.2, 0, 7.6, 1, 4.2, { color: DARKWOOD }); for (const a of [-2.4, 2.4]) for (const e of [-1, 1]) m.ball(a, 1.2, e * 2.1, 1.15, { color: INK }, 1, 1); if (i) { m.box(0, 2.2, 0, 7.2, 3, 4, own); for (let n = 0; n < 3; n++) m.ball(-2.2 + n * 2.2, 5.6, 0, 1.3, { color: TOYS[(i + n + 1) % 6], glow: 0.1 }, 1, 1); } else { m.beam([-1, 4.2, 0], [3.6, 4.2, 0], 3.2, own); m.box(-2.4, 2.2, 0, 2.8, 5.4, 4, own); m.box(-2.4, 7.6, 0, 3.6, 0.7, 4.8, { color: WARM }); m.round(2.2, 5.6, 0, [[0.7, 0], [1.1, 2]], 8, { color: INK }); m.ball(3.8, 4.4, 0, 0.8, { color: "#fff1b0", glow: 3 }, 1, 1); } const o = m.whole(); y.extra.push(o); return o; }, cars = [0, 1, 2, 3].map(wagon); y.moving.push((time) => cars.forEach((o, i) => { const [x, z, a] = at(time * 13 - i * 8.6); o.position.set(x, FLOOR + 0.8, z); o.rotation.y = -a; }));
}
/** Moons, planes and a sheep on threads. It turns over the bed. */
function mobile(y: Yard, x: number, z: number): void {
  const m = new Kit(y.light, true), top = FLOOR + ROOM.high; m.put(0, 0, 0); m.pole(0, 0, 0, 0.4, top - 88, { color: CREAM }, 5); m.ball(0, 0, 0, 3, { color: BRICK }, 1, 1);
  for (let i = 0; i < 6; i++) { const a = i * 1.047, r = i & 1 ? 26 : 36, X = Math.cos(a) * r, Z = Math.sin(a) * r, h = -14 - (i % 3) * 6; m.beam([0, 0, 0], [X, 0, Z], 1.1, { color: WOOD }); m.beam([X, 0, Z], [X, h, Z], 0.3, { color: CREAM }); if (i % 3 === 0) { m.ball(X, h - 5, Z, 5.6, { color: "#fff1b0", glow: 0.9 }, 1, 1); } else if (i % 3 === 1) { m.ball(X, h - 4, Z, 5, { color: "#ffffff", glow: 0.25 }, 0.8, 1); m.ball(X + 4.4, h - 3, Z, 2.2, { color: "#4a4560" }, 1, 1); for (const e of [-2, 2]) m.box(X + e, h - 9.4, Z, 1, 3, 1, { color: "#4a4560" }); } else { m.beam([X - 5, h - 4, Z], [X + 6, h - 4, Z], 2.6, { color: BLUE, glow: 0.15 }); m.box(X + 1, h - 4.4, Z, 3.4, 0.7, 14, { color: WARM, glow: 0.15 }); m.box(X - 4.4, h - 3, Z, 2, 3.4, 0.7, { color: BRICK, glow: 0.15 }); } }
  const o = m.whole(false); o.position.set(x, 88, z); y.extra.push(o); y.moving.push((time) => { o.rotation.y = time * 0.16; });
}
/** The night lamp: a drum with stars cut out of it, that turns. */
function nightlamp(y: Yard): void {
  const [x, h, z] = NIGHT, k = y.kit, m = new Kit(y.light, true); k.put(x, FLOOR, z); k.round(0, 0, 0, [[13, 0], [12, 3], [5, 6], [3.4, 12]], 16, { color: BLUE });
  m.put(0, 0, 0); m.round(0, -10, 0, [[11, 0], [13.4, 10], [11, 20]], 20, { color: "#c46a3a", glow: 0.5 }); for (const e of [-10, 10]) m.round(0, e - 0.6, 0, [[11.8, 0], [11.8, 1.4]], 20, { color: WARM, glow: 0.8 }); m.round(0, 10.8, 0, [[11, 0], [0, 7]], 20, { color: BRICK });
  for (let i = 0; i < 8; i++) { m.put(0, 0, 0, (i / 8) * 6.2832); const r = i & 1 ? 2 : 3.4, c: Paint = { color: "#fff1b0", glow: 3.2 }, P = (n: number): V3 => { const a = n * 0.6283, q = n & 1 ? r * 0.45 : r; return [Math.sin(a) * q, (i & 1 ? 4 : -2) + Math.cos(a) * q, 13.7]; }; for (let n = 0; n < 10; n++) m.tri([0, i & 1 ? 4 : -2, 13.7], P(n + 1), P(n), c); }
  const drum = m.whole(false); drum.position.set(x, h, z); y.extra.push(drum); y.moving.push((time) => { drum.rotation.y = -time * 0.28; });
  y.light.add(x, h, z, "#ffb060", 1.6, 80); y.glows.push({ x, y: h, z, color: "#ffc070", size: 30, power: 0.45, floor: -400 }); y.taken.push({ x, z, r: 16 });
}
/** A castle for the knights, who are never home. You see it when you climb. */
function castle(y: Yard, x: number, z: number): void {
  const k = y.kit, stone_: Paint = { color: "#b9b4e0" }, dark: Paint = { color: "#9a94cc" }; k.put(x, FLOOR, z);
  const teeth = (r: number, h: number, n: number, size: number, px = 0, pz = 0) => { for (let i = 0; i < n; i++) { const a = (i / n) * 6.283; k.box(px + Math.cos(a) * r, h, pz + Math.sin(a) * r, size, size, size, dark); } };
  for (const [px, pz, r, h, color] of [[-34, -12, 10, 40, BRICK], [34, -12, 10, 40, BLUE], [0, 10, 14, 58, "#ff8fc0"], [-20, 14, 7, 48, MINT], [22, 14, 7, 50, WARM]] as const) {
    k.round(px, 0, pz, [[r * 1.08, 0], [r, 4], [r, h], [r * 1.2, h + 2], [r * 1.2, h + 5]], 14, (j) => (j > 1 ? dark : stone_)); teeth(r * 1.1, h + 5, 7, r * 0.3, px, pz); k.round(px, h + 5, pz, [[r, 0], [0, r * 1.9]], 14, { color, glow: 0.1 }); k.pole(px, h + 5 + r * 1.8, pz, 0.4, 8, { color: CREAM }, 5); k.tri([px, h + r * 1.8 + 12.6, pz], [px, h + r * 1.8 + 8, pz], [px + 8, h + r * 1.8 + 10.3, pz], { color, glow: 0.3 }); k.tri([px, h + r * 1.8 + 8, pz], [px, h + r * 1.8 + 12.6, pz], [px + 8, h + r * 1.8 + 10.3, pz], { color, glow: 0.3 });
    for (const u of [0.45, 0.72]) k.box(px, h * u, pz - r - 0.1, r * 0.34, r * 0.6, 0.8, { color: "#ffd98a", glow: 2 });
  }
  k.box(0, 0, -14, 58, 26, 8, stone_); for (let i = 0; i < 9; i++) k.box(-26 + i * 6.5, 26, -14, 3.6, 3.4, 8, dark); k.box(0, 0, -18.2, 17, 17, 0.8, { color: DARKWOOD }); for (let i = -2; i <= 2; i++) k.box(i * 3.4, 0, -18.8, 0.7, 17, 0.6, { color: INK }); k.put(x, FLOOR, z, Math.PI); k.board(0, 18.6, 18.4, 22, 5.5, S().quiet, 0.8); y.light.add(x, 34, z - 46, WARM, 1.5, 74);
}
/** The name of the game in blocks, straight ahead when you leap off the bookcase. */
function tower(y: Yard, x: number, z: number): void {
  const k = y.kit, c = S().letters, A = 17.5, w = (c[2] - c[0]) / 6, block = (Y: number, Z: number, turn: number, color: string, letter?: number) => { k.put(x, FLOOR + Y, z + Z, -Math.PI / 2 + turn); k.box(0, 0, 0, A, A, A, { color, foot: 0.85 }); if (letter === undefined) { for (const e of [0, 1.571, -1.571]) { k.put(x, FLOOR + Y, z + Z, -Math.PI / 2 + turn + e); k.box(0, 3.4, A / 2, A - 6.8, A - 6.8, 0.4, { color: CREAM }); } return; } k.board(0, 1.2, A / 2 + 0.1, A - 2.4, A - 2.4, [c[0] + w * letter, c[1], c[0] + w * (letter + 1), c[3]], 0.95); };
  for (let i = 0; i < 6; i++) block(0, (2.5 - i) * (A + 1.4), ((i * 7) % 5 - 2) * 0.03, TOYS[(i + 2) % 6]); for (let i = 0; i < 6; i++) block(A, (2.5 - i) * (A + 0.8), ((i * 3) % 5 - 2) * 0.035, TOYS[i], i); for (let i = 0; i < 3; i++) block(A * 2, (1 - i) * (A + 7), i * 0.2 - 0.2, TOYS[(i * 2 + 1) % 6]); k.put(x, FLOOR + A * 3, z); k.round(0, 0, 0, [[12, 0], [0, 17]], 4, { color: BRICK });
  for (const e of [-34, 0, 34]) y.lamp(x + 26, 6, z + e, WARM, { size: 3, power: 2.2, reach: 46, bright: 0.4 });
}

function* build(y: Yard, high: (x: number, z: number) => number): Steps {
  const { kit: k, main, t, rnd } = y, c = S(), P = paper().sponsors, g = partsOf(t), L = t.length;
  // Lamps. Below the bed there are toadstools instead, and on the bookcase only small ones along the edge.
  yield; for (let s = 8, n = 0; s < L; s += 31, n++) { if ((s > t.where(1.3) && s < t.where(3.55)) || (s > t.where(7.75) && s < t.where(8.4)) || (s > t.where(9.1) && s < g.land + 6)) continue; y.post(s, n % 2 ? 1 : -1, n % 3 === 2 ? MINT : WARM, { pole: CREAM, power: 2.3, reach: 23 }); }
  yield; for (let s = t.where(9.14), n = 0; s < g.lip; s += 5, n++) for (const e of [-1, 1]) { const q = y.at(s, e * (y.wall(s, e) - 0.05)); k.put(q.x, q.y, q.z); k.round(0, 0, 0, [[0.36, 0], [0.44, 0.36], [0, 0.78]], 6, { color: n % 2 ? BRICK : STAR, glow: 2.4 }); if (n % 3 === 0) y.lamp(q.x, q.y + 1, q.z, WARM, { size: 1, power: 1.5, reach: 13, bright: 0.35, floor: FLOOR }); }
  // The rug, in rings, with a fringe.
  yield; { const X = -44, ring = (r: number, i: number): V3 => { const a = (i / 48) * 6.2832; return [Math.sign(Math.cos(a)) * Math.abs(Math.cos(a)) ** 0.62 * (242 + r), FLOOR + 0.14, Math.sign(Math.sin(a)) * Math.abs(Math.sin(a)) ** 0.8 * (46 + r)]; }; k.put(X, 0, 0); const pile = new Soft(), strip = (a: V3, b: V3, c: V3, d: V3, color: string) => { if (software) k.quad(a, b, c, d, { color }); else pile.quad([a, b, c, d].map(([p, q, r]): V3 => [p + X, q, r]) as [V3, V3, V3, V3], color); }; (software ? [[4, BRICK], [-3, CREAM], [-7, MINT], [-14, PLUM], [-18, WARM], [-24, BRICK]] : [[4, "#6d4a86"], [-3, "#cdb3b4"], [-7, "#4b4f8f"], [-14, "#6d4a86"], [-18, "#cdb3b4"], [-21, "#343c78"]]).forEach(([r, color], j, all) => { const next = (all[j + 1]?.[0] ?? all[all.length - 1][0]) as number; for (let i = 0; i < 48; i++) { if (j < all.length - 1) strip(ring(r as number, i + 1), ring(r as number, i), ring(next, i), ring(next, i + 1), color as string); else { const a = ring(next, i), b = ring(next, i + 1); strip([b[0], a[1], b[2]], [a[0], a[1], a[2]], [a[0], a[1], 0], [b[0], a[1], 0], software ? "#c8403a" : "#343c78"); } } }); for (let i = 0; i < 48; i++) for (const u of [0.25, 0.75]) { const a = ring(4, i), b = ring(4, i + 1), px = a[0] + (b[0] - a[0]) * u, pz = a[2] + (b[2] - a[2]) * u, l = Math.hypot(px / 4, pz) || 1; k.beam([px, FLOOR + 0.4, pz], [px + (px / 4 / l) * 5, FLOOR + 0.3, pz + (pz / l) * 5], 1.2, { color: CREAM }, 0.5); } if (!software) y.extra.push(pile.mesh(y.light, { shadow: false })); }
  yield; y.stand(-52, -1, 48, { rows: 6, off: 3, roof: BRICK, seats: [WARM, MINT, "#ff8fc0"], color: "#5a4a9a", board: c.late }); yield; y.stand(52, -1, 48, { rows: 6, off: 3, roof: WARM, seats: [MINT, BRICK, BLUE], color: "#5a4a9a", board: c.five }); yield; y.stand(-120, 1, 36, { rows: 5, off: 3, roof: MINT, seats: ["#ff8fc0", WARM], color: "#5a4a9a", board: c.quiet }); yield; y.stand(t.where(1) - 44, -1, 24, { rows: 5, off: 2, roof: "#ff8fc0", seats: [MINT, WARM], color: "#5a4a9a" });
  yield; y.arch(t.where(1.42), c.monster, { high: 7.4, color: "#5a4a9a", lamp: STAR }); y.arch(t.where(5.35), c.quiet, { high: 7.8, color: "#5a4a9a", lamp: WARM, p: main }); y.arch(t.where(9.22), c.shh, { high: 7.4, color: CREAM, lamp: WARM }); y.arch(g.lip - 34, c.pillows, { high: 8, color: CREAM, lamp: WARM, glow: 1 });
  yield; y.way(1, c.fort, { color: "#ff8fc0", glow: 1, high: 5.6 }); for (const [s, side] of [[t.where(4) - 24, 1], [t.where(8) - 24, 1], [t.where(12) - 16, -1]] as const) y.brake(s, side);
  yield; for (const [s, side, cell, w] of [[t.where(0) - 40, -1, c.shh, 9], [t.where(4.5), 1, c.five, 8], [t.where(6) + 10, 1, c.shh, 8], [t.where(6.55), -1, c.cat, 11], [t.where(8.7), 1, c.late, 7], [t.where(10.4), 1, c.toy, 7], [t.where(11.4), -1, P[5], 7], [t.where(12.6), -1, c.late, 9], [L - 170, 1, c.five, 7]] as const) y.sign(s, side, cell, { w, up: 1.7, off: 1.4, glow: 0.7, pole: CREAM });
  if (!software) { dreamRoad(y, NIGHT); sleepyMoon(y, FLOOR + ROOM.high); sheep(y, high); }
  yield* bed(y, high); yield* cat(y); yield* below(y); yield* props(y); yield* fort(y);
  yield; if (!software) { nightlamp(y); y.extra.push(...moonbeam(ROOM.x0, 236, 52, 60, 140, FLOOR)); } door(y, -4); outside(y, 236); nightstand(y, 322, -34); tower(y, -334, 62); castle(y, -160, 352); mobile(y, 52, 250); train(y, 88, 36, 92, 9);
  // Whoever is still up. Everybody on the blanket has a torch.
  yield; const on = (s: number, side: number, off: number): [number, number, number, number] => { const q = y.at(s, side * (y.wall(s, side) + off)); return [q.x, high(q.x, q.z), q.z, q.turn - (side * Math.PI) / 2]; }; knights(y, [on(t.where(5.8), 1, 5), on(t.where(6.2), -1, 6), on(t.where(6.45), 1, 5), on(t.where(6.7), -1, 6), on(t.where(7.05), 1, 7), on(t.where(7.35), -1, 7), on(t.where(8.55), -1, 6)]);
  yield; for (const [s, side, off, size, color, long] of [[t.where(6.3), 1, 9, 1.1, MINT, true], [t.where(5.95), 1, 9, 1.2, "#ff8fc0", false], [t.where(6.85), -1, 11, 1, BLUE, true]] as const) { const [x, h, z, turn] = on(s, side, off); dino(y, x, h, z, turn, size, color, long); }
  dino(y, 172, FLOOR, -62, 1.4, 4.2, MINT, true); dino(y, -170, FLOOR, -66, 1.2, 3.6, "#ff9a5a", false); if (software) bear(k, 118, -84, 1.5, 1.5); else { const s = new Soft(); teddy(s); put(y, s, 118, FLOOR, -84, 1.5, 1.5); } dino(y, -226, FLOOR, 200, -0.4, 3.4, "#8a6cff", true);
  // Things whose size everybody knows: a coin, crayons, a drum, a ball and a marble or two.
  yield; const crayon = (x: number, z: number, turn: number, color: string) => { k.put(x, FLOOR, z, turn); k.beam([-22, 2.6, 0], [18, 2.6, 0], 5.2, { color }); k.beam([-12, 2.6, 0], [8, 2.6, 0], 5.4, { color: INK }); for (let i = 0; i < 4; i++) k.beam([18 + i * 2, 2.6, 0], [20.2 + i * 2, 2.6, 0], 4.2 - i, { color }); }; crayon(-196, 30, 0.35, BRICK); crayon(-184, 42, 0.12, BLUE); crayon(262, 176, 0.5, MINT); crayon(-262, 300, 1.1, WARM);
  k.put(-232, FLOOR, 60); k.round(0, 0, 0, [[13, 0], [13, 11]], 20, (_, i) => ({ color: i & 1 ? BRICK : "#f06a55" })); for (const h of [0, 10]) k.round(0, h, 0, [[13.6, 0], [13.6, 1.8]], 20, { color: WARM }); k.round(0, 11.4, 0, [[13, 0], [0, 0.2]], 20, { color: CREAM }); for (const e of [-1, 1]) k.beam([e * 9, 12.4, -8], [-e * 6, 12.8, 9], 1, { color: WOOD });
  for (const [x, z, r] of [[262, 42, 9], [-250, 330, 17], [-112, 34, 5]]) { k.put(x, FLOOR, z); k.round(0, 0, 0, Array.from({ length: 9 }, (_, i): [number, number] => [Math.sin((i / 8) * Math.PI) * r, r - Math.cos((i / 8) * Math.PI) * r]), 18, (_, i) => ({ color: [BRICK, CREAM, BLUE][(i / 3) % 3 | 0] })); }
  { const q = y.at(t.where(3.8), 20); k.put(q.x, FLOOR, q.z, 0.4); k.round(0, 0, 0, [[8, 0], [8, 1.4]], 24, { color: "#e0a83a" }); k.round(0, 1.4, 0, [[8, 0], [6.6, 0], [6.4, -0.3], [0, -0.3]], 24, { color: "#ffd86a" }); }
  // Pictures on the wall, and a moon that is plugged in.
  yield; [[-250, 0], [-150, 9], [-44, 13], [226, 6]].forEach(([x, i], n) => { k.put(x, 74 + (n & 1) * 12, ROOM.z0 + 1.4); k.box(0, -3, 0, 62, 21, 1.6, { color: [WARM, MINT, BRICK, WARM][n] }, { under: true }); k.board(0, 0, 1, 56, 14, P[i], 0.35); }); { const R = 17, N = 14, V = (i: number, r: number, o: number): V3 => { const a = 0.9 + (i / N) * 4.5; return [Math.cos(a) * r + o, 110 + Math.sin(a) * r, 0]; }; k.put(40, FLOOR, ROOM.z0 + 3); for (let i = 0; i < N; i++) k.quad(V(i + 1, 12.6, 5.4), V(i, 12.6, 5.4), V(i, R, 0), V(i + 1, R, 0), { color: "#fff1b0", glow: 1.9 }); y.lamp(34, 108, ROOM.z0 + 12, "#fff1b0", { size: 34, power: 1.2, reach: 95, bright: 0.35, floor: -400 }); }
  { const Z = ROOM.z1 - 1.4; [[-330, 74, 2], [-212, 66, 1], [-112, 82, 4], [204, 78, 7], [318, 70, 12]].forEach(([x, h, i], n) => { k.put(x, h, Z, Math.PI); k.box(0, -3, 0, 70, 23, 1.6, { color: [MINT, WARM, "#ff8fc0", BRICK, WARM][n] }, { under: true }); k.board(0, 0, 1, 64, 16, P[i], 0.4); });
    // Flags from one end to the other.
    k.put(0, 0, 0); for (const [a, b, sag] of [[-398, -196, 20], [-196, -14, 18], [134, 378, 22]]) { const n = Math.round((b - a) / 13), V = (i: number): V3 => [a + ((b - a) * i) / n, 140 - sag * 4 * (i / n) * (1 - i / n), Z - 3]; for (let i = 0; i < n; i++) { const p0 = V(i), p1 = V(i + 1); k.beam(p0, p1, 0.6, { color: CREAM }); k.tri([p1[0] - 1, p1[1], p1[2]], [p0[0] + 1, p0[1], p0[2]], [(p0[0] + p1[0]) / 2, (p0[1] + p1[1]) / 2 - 14, p0[2]], { color: TOYS[i % 6], glow: 0.15 }); } } }
  // A wardrobe behind the bed. One of its doors is open, and somebody in there would like you to forget that.
  yield; { const X = 60, Z = ROOM.z1 - 22; k.put(X, FLOOR, Z, Math.PI); k.box(0, 0, 0, 130, 150, 40, { color: software ? "#8f78d8" : "#4a4088" }); k.box(0, 150, 0, 138, 6, 46, { color: software ? CREAM : "#8a78b8" }, { under: true }); if (!software) wardrobe(y, X, FLOOR, Z - 20.4, 130, 150); for (const e of [-1, 1]) { if (!software) { k.put(X, FLOOR, Z, Math.PI); k.ball(e * 8, 74, 23.4, 2.6, { color: WARM, glow: 0.3 }, 1, 1); continue; } k.box(e * 32, 8, 20.6, 56, 134, 1.6, { color: "#a992ee" }); k.ball(e * 8, 74, 23.4, 2.6, { color: WARM, glow: 0.3 }, 1, 1); for (const [h, tall] of [[14, 46], [66, 70]]) { k.box(e * 34, h, 21.6, 42, tall, 0.8, { color: "#c4b0f8" }); k.box(e * 34, h + 3, 22.2, 36, tall - 6, 0.5, { color: "#9d85e6" }); } k.board(e * 34, 92, 22.8, 32, 8, e < 0 ? c.monster : c.toy, 0.5); k.put(X + e * 34, FLOOR, Z, Math.PI); for (let i = 0; i < 5; i++) k.ball(-12 + i * 6, 26 + (i % 2) * 12, -22.6 + 45.2, 2.2, { color: TOYS[(i + (e > 0 ? 2 : 0)) % 6], glow: 0.25 }, 1, 0); k.put(X, FLOOR, Z, Math.PI); } k.box(0, 8, 21.8, 9, 134, 0.6, { color: "#120c24", foot: 1 }); for (const e of [-1, 1]) { k.ball(e * 2.3, 60, 22.4, 1.7, { color: "#fff6a0", glow: 2.6 }, 1.2, 1, 1); k.ball(e * 2.3, 59.8, 24, 0.7, { color: INK }, 1.4, 0); } }
  yield; y.extra.push(...yield* room(y.light)); yield; if (!software) motes(y); for (let i = 0; i < 26; i++) { const s = t.where(9.2) + rnd() * 10 + i * 6, e = i & 1 ? 1 : -1; if (s < g.lip - 40) continue; const q = y.at(g.lip + 40 + rnd() * 60, e * (y.wall(g.land + 20, e) + 2.6 + rnd() * 2)); y.people.add(q.x, q.y - 1.4, q.z, 1.1, { close: true }); }
}
/** Dust in the light of the door: a few points that only the shader moves. */
function motes(y: Yard): void {
  const at: number[] = []; for (let i = 0; i < 240; i++) at.push(-380 + y.rnd() * 640, 2 + y.rnd() * 46, -60 + y.rnd() * 330); const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { time: clock }, vertexShader: "uniform float time; varying float a; void main() { vec3 p = position + vec3(sin(time * .13 + position.y) * 7., sin(time * .21 + position.x) * 3., cos(time * .11 + position.x) * 7.); a = .5 + .5 * sin(time * .6 + position.z); vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp(170. / -v.z, 1.5, 7.); a *= smoothstep(4., 14., -v.z); gl_Position = projectionMatrix * v; }", fragmentShader: "varying float a; void main() { float d = 1. - length(gl_PointCoord * 2. - 1.); if (d < 0.) discard; gl_FragColor = vec4(vec3(1., .85, .6) * d * a * .5, 1.); }" });
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 4; y.extra.push(o);
}
/** One warm lamp, and the blue of the night wherever it does not reach. */
const LOOK = { ...LOOKS.indoor, key: "#ffc98a", power: 1.9, from: [0.62, 0.74, -0.26] as [number, number, number], sky: "#9a9cff", ground: "#6a4a8c", fill: 1.05, shine: 0.4, edge: "#ffcf9a", edgePower: 1, top: "#2c2560", mid: "#4a3f8f", horizon: "#6a5ab0", low: "#3a2a58", haze: "#4a3a86", hazeFrom: 220, hazeTo: 1500 };

export const nap: Site = {
  look: () => ({ grain: 0.25, mood: "indoor", light: { below: "none", look: LOOK }, air: 0.72, wet: 0.2, gate: { glow: 0.9, color: "#5a4a9a", lamp: WARM }, fence: CREAM, tyres: [BRICK, CREAM],
    road: { style: software ? 2 : 0, road: software ? "#e0bd8c" : "#6a6288", kerb: [BRICK, CREAM], line: "#fff6e0", ground: { tarmac: "#8d78c8", grass: "#e0604e", sand: WARM, snow: "#a878c8" }, wall: { tall: 1, color: CREAM, cap: BRICK, strip: "#ffdc94", back: "#7a68c4", boards: 0.4 }, deck: { color: WOOD, leg: BRICK, every: 20 }, sign: paper().cells.turn } }),
  plan: (t) => { const high = blanketOf(t); return { ground: groundOf(t, high), build: (y) => build(y, high), sides: { low: (path, s) => path === 0 && s > t.where(5.7) && s < t.where(7.6) } }; },
};

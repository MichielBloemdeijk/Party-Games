import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { LOOKS } from "../../../../core/client/light.ts";
import { water } from "../../../../core/client/nature.ts";
import { clock } from "../../../../core/client/shade.ts";
import { heightAt, nearest, spot, type Path, type Track } from "../../track.ts";
import { FULL, RIM } from "../../tracks/bath.ts";
import { Bag, Kit, lamplit, rgb, type Light, type Paint, type Steps, type V3 } from "./kit.ts";
import { sweep } from "./land.ts";
import { dot, fill, paper, plain, poly, signs, words } from "./paper.ts";
import { DUCK_AT, floating, lit, stream, WASHER, washing, wetRoad } from "./nightbath.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import type { Sides } from "./road.ts";
import { sock, tube } from "./shapes.ts";
import { bubble, finish, finished, froth, glaze, mood, shine, SCONCES } from "./suds.ts";

// A bathroom in the evening: a full bath as large as a lake with the road on its rim, a duck that looks at you, a tap that never stops dripping, and a
// soap bar and two sponges for whoever wants to go straight across. x goes to the wall with the toilet, z to the wall with the mirror.

const FLOOR = -0.35, WATER = RIM - FULL, ROOM = { x0: -330, x1: 420, z0: -432, z1: 122, high: 178 };
const TILE = "#2ec4c6", FOAM = "#f7fdff", DUCK = "#ffd60a", CORAL = "#ff7f6b", NAVY = "#1b2a5c", CHROME: Paint = { color: "#cfe3ee" }, WARM = "#ffcf8a", WHITE: Paint = { color: FOAM };

const S = signs({
  diving: plain("NO DIVING", "#ffffff", "#e0304f"), bombing: plain("NO BOMBING", "#ffffff", "#e0304f"), pee: plain("NO PEEING (WE CAN TELL)", "#ffffff", "#e0304f", undefined, { size: 66 }),
  shampoo: plain("SHAMPOO: REPEAT. REPEAT. REPEAT.", "#ff7f6b", "#fff7e6"), watching: plain("THIS DUCK IS WATCHING YOU", "#ffd60a", "#1b2a5c"), hot: plain("HOT", "#e0304f", "#ffffff", undefined, { size: 104 }), hotter: plain("VERY HOT", "#e0304f", "#ffffff", undefined, { size: 96 }),
  soap: plain("SOAP OPERA", "#ff8fc0", "#ffffff", (g) => { for (const [x, y, r] of [[40, 34, 22], [76, 88, 28], [470, 40, 26], [436, 96, 18]]) { dot(g, x, y, r, "#ffd3e6"); dot(g, x - r * 0.3, y - r * 0.3, r * 0.3, "#ffffff"); } }, { edge: "#c23a7a", wide: 330 }),
  brush: plain("DO NOT ASK ABOUT THE BRUSH", "#1b2a5c", "#ffd60a"), bubbles: plain("BUBBLES XXL", "#7a5cff", "#ffffff"), maybe: plain("CONDITIONER?", "#2ec4c6", "#ffffff"), tears: plain("ONLY SOME TEARS", "#ffd60a", "#1b2a5c"), floor: plain("WET FLOOR. OBVIOUSLY", "#ffd60a", "#1b2a5c"),
  plop: plain("PLOP", "#e8f6ff", "#1f6fb8", undefined, { size: 104 }), scale: plain("ONE AT A TIME PLEASE", "#1b2a5c", "#8dffb8"),
  // Somebody drew on the steamed-up mirror with a finger: a car, a duck and a smile.
  mirror: (g) => {
    fill(g, "#bfe6e8"); for (const [x, y, r] of [[70, 20, 60], [300, 130, 90], [470, 20, 70], [180, 40, 50]]) dot(g, x, y, r, "#cdeef0"); g.strokeStyle = "#4b8f9c"; g.lineWidth = 9; g.lineCap = g.lineJoin = "round";
    const line = (...p: number[]) => { g.beginPath(); for (let i = 0; i < p.length; i += 2) g.lineTo(p[i], p[i + 1]); g.stroke(); }, ring = (x: number, y: number, r: number, a = 0, b = 6.3) => { g.beginPath(); g.arc(x, y, r, a, b); g.stroke(); };
    line(40, 84, 40, 62, 74, 58, 92, 34, 130, 34, 146, 58, 196, 66, 200, 84, 168, 84); line(136, 84, 100, 84); line(66, 84, 40, 84); ring(83, 86, 15); ring(152, 86, 15); for (const h of [44, 60, 76]) line(2, h, 24, h);
    ring(300, 76, 28); ring(334, 44, 17); line(350, 42, 366, 48, 350, 52); ring(452, 62, 40); ring(438, 52, 3); ring(468, 52, 3); ring(452, 64, 20, 0.3, 2.8); for (const x of [96, 304, 448]) line(x, 108, x, 124);
  },
});

/** Where the parts of the lap begin, in metres. */
const partsOf = (t: Track) => ({ towel: t.where(2.12), rim: t.where(3.36), slide: t.where(8.36), end: t.where(10.2), tap: t.where(4.5), hop: t.jumps.find((j) => !j.path)!.s });
/** The inside edge of the bath, all the way round: along the road, and at the end without a road a round piece of its own. */
function tubOf(t: Track): { ring: [number, number][]; foot: number } {
  const p = t.paths[0], { rim, slide } = partsOf(t), ring: [number, number][] = [], at = (s: number): [number, number] => { const w = spot(p, s), i = nearest(p, s), lat = p.half[i] + p.left[i] + 0.34; return [w.x + Math.sin(w.a) * lat, w.y - Math.cos(w.a) * lat]; };
  for (let s = rim; s < slide; s += 5) ring.push(at(s)); ring.push(at(slide)); const foot = ring.length - 1, a = ring[foot], b = ring[0], N = 12;
  // Two handles pull it outward, so that it leaves the road the way the road goes.
  const c: [number, number] = [a[0] + 62, a[1] - 14], d: [number, number] = [b[0] + 52, b[1] + 14]; for (let i = 1; i < N; i++) { const u = i / N, v = 1 - u, f = [v * v * v, 3 * v * v * u, 3 * v * u * u, u * u * u]; ring.push([a[0] * f[0] + c[0] * f[1] + d[0] * f[2] + b[0] * f[3], a[1] * f[0] + c[1] * f[1] + d[1] * f[2] + b[1] * f[3]]); }
  return { ring, foot };
}
/** Metres to the edge of the bath: above 0 is in the water. */
function depthOf(ring: readonly [number, number][]): (x: number, z: number) => number {
  return (x, z) => { let least = Infinity, inside = false; for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) { const [ax, az] = ring[j], [bx, bz] = ring[i], dx = bx - ax, dz = bz - az, u = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); least = Math.min(least, (ax + dx * u - x) ** 2 + (az + dz * u - z) ** 2); if ((az > z) !== (bz > z) && x < ((bx - ax) * (z - az)) / (bz - az) + ax) inside = !inside; } return Math.sqrt(least) * (inside ? 1 : -1); };
}
/** The floor, the water, and just below the road where the bath or the towel already holds it up. */
function groundOf(t: Track, depth: (x: number, z: number) => number): (x: number, z: number, y?: number) => number {
  const p = t.paths[0], { towel, slide } = partsOf(t), held: [number, number][] = []; for (let s = towel; s < slide + 6; s += 5) { const w = spot(p, s); held.push([w.x, w.y]); }
  return (x, z, y = 0) => { if (y > 0.9 && held.some(([a, b]) => (a - x) ** 2 + (b - z) ** 2 < 170)) return y - 0.5; return x > -120 && x < 260 && z < -120 && depth(x, z) > 0 ? WATER : FLOOR; };
}

// ---------------------------------------------------------------- tiles

let tiles: THREE.Material | null = null;
/** Tiles with a seam and a shine, from a small picture, so that they are also there on slow computers. */
function tileMaterial(): THREE.Material {
  if (tiles) return tiles;
  const c = document.createElement("canvas"); c.width = c.height = 256; const g = c.getContext("2d")!; g.fillStyle = "#a9c4c6"; g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 4; i++) { const x = (i & 1) * 128 + 3, y = (i >> 1) * 128 + 3, tone = ["#ffffff", "#f1f6f6", "#f5f9f9", "#eaf1f1"][i], l = g.createLinearGradient(x, y, x + 122, y + 122); l.addColorStop(0, "#ffffff"); l.addColorStop(0.35, tone); l.addColorStop(1, "#dde8e9"); g.fillStyle = l; g.fillRect(x, y, 122, 122); g.fillStyle = "rgba(255,255,255,.75)"; g.fillRect(x + 5, y + 5, 112, 4); g.fillRect(x + 5, y + 5, 4, 112); }
  const m = new THREE.CanvasTexture(c); m.colorSpace = THREE.SRGBColorSpace; m.wrapS = m.wrapT = THREE.RepeatWrapping; m.anisotropy = 8; return (tiles = glaze(lamplit(solid({ vertexColors: true, map: m, roughness: 0.42 }))));
}
/** A room full of tiles: the floor as a chessboard, the walls with a band around them. */
function* tiled(light: Light): Steps<THREE.Mesh[]> {
  const { x0, x1, z0, z1, high } = ROOM, top = FLOOR + high, out: THREE.Mesh[] = [], SIZE = 13;
  const face = (o: V3, u: V3, v: V3, w: number, h: number, n: V3, step: number, color: (a: number, b: number) => string) => {
    const b = new Bag(), W = Math.ceil(w / step), H = Math.ceil(h / step); for (let i = 0; i < W; i++) for (let j = 0; j < H; j++) { const a0 = i * step, a1 = Math.min(w, a0 + step), b0 = j * step, b1 = Math.min(h, b0 + step), c = rgb(color(i, j)), k = ([[a0, b0], [a1, b0], [a1, b1], [a0, b1]] as const).map(([a, e]) => b.point(o[0] + u[0] * a + v[0] * e, o[1] + u[1] * a + v[1] * e, o[2] + u[2] * a + v[2] * e, ...n, c, 1, a / SIZE / 2, e / SIZE / 2, 0)); b.index.push(k[0], k[1], k[2], k[0], k[2], k[3]); }
    const m = new THREE.Mesh(b.shape(light), tileMaterial()); m.receiveShadow = true; m.matrixAutoUpdate = false; out.push(m);
  };
  // The floor in pieces, because most of it is always behind you.
  const mid = (x0 + x1) / 2; for (const [from, to] of [[x0, mid], [mid, x1]]) { yield; face([from, FLOOR, z1], [1, 0, 0], [0, 0, -1], to - from, z1 - z0, [0, 1, 0], SIZE, (i, j) => ((i + j) & 1 ? "#d9f3f0" : "#58c9cb")); }
  const wall = (_: number, j: number) => (j === 0 ? "#1f8f9c" : j === 6 ? CORAL : j > 6 ? "#7d78b8" : j & 1 ? TILE : "#3bcbcc");
  yield; face([x0, FLOOR, z0], [1, 0, 0], [0, 1, 0], x1 - x0, high, [0, 0, 1], SIZE * 1.5, wall); face([x1, FLOOR, z1], [-1, 0, 0], [0, 1, 0], x1 - x0, high, [0, 0, -1], SIZE * 1.5, wall);
  yield; face([x0, FLOOR, z1], [0, 0, -1], [0, 1, 0], z1 - z0, high, [1, 0, 0], SIZE * 1.5, wall); face([x1, FLOOR, z0], [0, 0, 1], [0, 1, 0], z1 - z0, high, [-1, 0, 0], SIZE * 1.5, wall); face([x0, top, z0], [1, 0, 0], [0, 0, 1], x1 - x0, z1 - z0, [0, -1, 0], SIZE * 4, () => "#3a3f86");
  return out;
}

// ---------------------------------------------------------------- the bath

/** The bath below the road: white on the inside, round on the outside, on feet of gold. */
function* tub(y: Yard, ring: readonly [number, number][], foot: number): Steps {
  const { main: p, t } = y, k = finished(y, "china"), gold = finished(y, "chrome"), terry = finished(y, "terry"), { rim, slide, towel } = partsOf(t), L = (s: number) => -y.wall(s, -1) - 0.34, R = (s: number) => y.wall(s, 1) + 0.34, shell: Paint[] = [{ color: "#ffffff" }, { color: "#f2fbff" }, { color: "#dcf0f6" }, { color: "#c3e2ea" }];
  // Inside: down into the water, with the ring that every bath has.
  sweep(k, p, rim, slide, 8, (s) => [[L(s), 0], [L(s) - 0.5, -0.9], [L(s) - 1.1, -FULL + 0.7], [L(s) - 1.4, -FULL + 0.1], [L(s) - 2.4, -FULL - 3]], (_, j) => (j === 2 ? { color: "#8fd6cf" } : { color: "#ffffff", foot: 0.9 }), false); yield;
  // Outside: a round belly down to the floor.
  sweep(k, p, t.where(3) - 8, slide + 4, 9, (s) => { const r = R(s), h = heightAt(p, s, 0) - FLOOR; return [[r, -1], [r + 1.6, -h * 0.16], [r + 1.2, -h * 0.45], [r - 2.4, -h * 0.75], [r - 9, -h]]; }, (_, j) => shell[j], true); yield;
  // The end without a road: a rim of its own, and a wall below it.
  const end = [...ring.slice(foot), ring[0]], n = end.length - 1, out = (i: number, far: number): [number, number] => { const a = end[Math.max(0, i - 1)], b = end[Math.min(n, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1; return [end[i][0] - (dz / l) * far, end[i][1] + (dx / l) * far]; }, wide = (i: number) => 0.6 + 9.4 * Math.sin((Math.min(1, (i / n) * 1.15) * Math.PI) / 2) ** 1.5;
  for (let i = 0; i < n; i++) { const [ox, oz] = end[i]; k.put(ox, 0, oz); const P = (j: number, far: number, h: number): V3 => { const [a, b] = out(j, far); return [a - ox, h, b - oz]; }, line = (j: number): V3[] => { const w = wide(j); return [P(j, -2, WATER - 3), P(j, -1, WATER + 0.6), P(j, 0, RIM - 0.25), P(j, w * 0.5, RIM + 0.25), P(j, w, RIM - 0.25), P(j, w + 1.4, RIM * 0.8), P(j, w + 0.6, RIM * 0.4), P(j, w - 7, FLOOR)]; }, a = line(i), b = line(i + 1); for (let j = 0; j < 7; j++) k.quad(a[j + 1], a[j], b[j], b[j + 1], shell[j < 5 ? 0 : j - 3]); }
  yield;
  for (const [s, side] of [[t.where(4), 1], [t.where(5), 1], [t.where(6.4), 1], [t.where(3.5), 1]] as const) { const q = y.at(s, side * (y.wall(s, side) - 1)); gold.put(q.x, FLOOR, q.z, q.turn); gold.round(0, 0, 0, [[4.4, 0], [5, 1.6], [3.4, 3.4], [2.2, 5.6], [3.6, 8.4]], 12, { color: "#ffc93d", foot: 0.7 }); for (const e of [-1, 0, 1]) gold.ball(e * 2.6, 1, 4, 1.7, { color: "#ffc93d" }, 0.8, 1); }
  // The towel that you climb hangs over the side, with stripes and a fringe.
  const cloth = (side: number, from: number, to: number) => sweep(terry, p, from, to, 3.4, (s) => { const w = side * ((side < 0 ? -L(s) : R(s)) + 0.1), h = Math.max(0.5, heightAt(p, s, 0) - FLOOR), wave = Math.sin(s * 0.55) * Math.min(1.1, h * 0.16); return [[w - side * 0.5, 1.22], [w + side * 0.7, 1.1], [w + side * (1.5 + wave), -h * 0.5], [w + side * (2 + wave * 1.5), -h + 0.05]]; }, (i) => ({ color: i % 6 < 3 ? CORAL : i % 6 === 4 ? DUCK : "#fff1e2", foot: 0.85 }), side > 0);
  cloth(-1, towel, rim - 14); cloth(1, towel, t.where(3) + 4);
}

/** The duck. As big as a ship, and it turns to look at whoever goes past. */
function duck(y: Yard, x: number, z: number): void {
  const m = new Kit(y.light, true), body: Paint = { color: DUCK, glow: 0.1 }, beak: Paint = { color: "#ff8a1f", glow: 0.08 }; m.put(0, 0, 0);
  m.round(0, -4, 0, [[9, 0], [16.5, 3], [19, 8], [17.6, 13], [11, 17], [0, 18.4]], 22, body); for (let i = 0; i < 6; i++) m.ball(-12 - i * 2.1, 8 + i * 1.7, 0, 9 - i * 1.35, body, 0.8, 2);
  for (const e of [-1, 1]) for (let i = 0; i < 4; i++) m.ball(1 - i * 4, 6.5 + i * 1.1, e * (16.6 - i * 0.9), 6.4 - i * 1.1, { color: "#ffc400", glow: 0.08 }, 0.7, 1);
  const H = 23.5, X = 8.5; m.ball(X, H, 0, 11, body, 0.96, 2, 0.78); m.round(X, H + 9, 0, [[1.8, 0], [0.9, 2.4], [0, 3.4]], 7, body);
  m.round(X + 0.5, H + 1.6, 0, [[11.15, -0.7], [11.15, 0.7]], 24, { color: "#ffcf1a" });
  for (const e of [-1, 1]) { m.ball(X + 7.6, H + 3.6, e * 5.4, 3, { color: "#ffffff", glow: 0.5 }, 1.2, 2, 1); m.ball(X + 9.9, H + 3.7, e * 5.7, 1.6, { color: "#15163a" }, 1.25, 1, 1); m.ball(X + 11.1, H + 4.7, e * 5.5, 0.5, { color: "#ffffff", glow: 1.4 }, 1, 0); m.beam([X + 8.4, H + 8.1, e * 3], [X + 7, H + 7.4, e * 8], 0.8, { color: "#e09a00" }); }
  m.ball(X + 11.6, H - 1.2, 0, 4.4, beak, 0.36, 2); m.ball(X + 11, H - 3.2, 0, 3.6, { color: "#e06a10" }, 0.36, 1);
  // Somebody gave it a bath cap.
  m.round(X - 0.6, H + 4.4, 0, [[10.9, 0], [11.1, 1.2], [9.4, 4.6], [5.4, 7.6], [0, 8.8]], 18, (_, i) => ({ color: i % 3 ? "#ff8fc0" : "#ffffff", glow: 0.12 })); for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.283; m.ball(X - 0.6 + Math.cos(a) * 11.1, H + 4.5, Math.sin(a) * 11.1, 1.35, { color: "#ffd3e6" }, 0.8, 0); }
  const obj = shine(m.whole(), "china"), eye = new THREE.Vector3(1e3, 0, 0); let turn = 0; obj.position.set(x, WATER, z); obj.scale.setScalar(DUCK_AT.size); y.extra.push(obj); obj.onBeforeRender = (_r, _s, camera) => { eye.setFromMatrixPosition(camera.matrixWorld); };
  y.moving.push((time, dt) => { const to = -Math.atan2(eye.z - z, eye.x - x), off = Math.atan2(Math.sin(to - turn), Math.cos(to - turn)); turn += off * (1 - Math.exp(-dt * 1.1)); obj.rotation.set(0.025 * Math.sin(time * 0.8), turn, 0.03 * Math.sin(time * 0.63)); obj.position.y = WATER + 0.35 * Math.sin(time * 0.7); });
}
/** Small ducks that came to watch. They bob, and all look at the big one. */
function ducklings(y: Yard, at: readonly [number, number][], big: readonly [number, number]): void {
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.round(0, -0.8, 0, [[1.3, 0], [2.5, 0.9], [2.4, 2], [0, 3]], 10, { color: "#ffffff" }); m.beam([-1.6, 1.2, 0], [-3.4, 2.5, 0], 1.3, { color: "#ffffff" }); m.ball(1.2, 3.3, 0, 1.6, { color: "#ffffff" }, 1, 1, 0.8); m.beam([2.4, 3.1, 0], [3.6, 3, 0], 1, { color: "#ff9a2f" }, 0.45); for (const e of [-1, 1]) m.ball(2.3, 3.8, e * 0.8, 0.34, { color: "#15163a" }, 1.2, 0);
  const one = shine(m.whole(false), "china"), all = new THREE.InstancedMesh(one.geometry, one.material as THREE.Material, at.length), o = new THREE.Object3D(), c = new THREE.Color(); at.forEach((_, i) => all.setColorAt(i, c.set([DUCK, "#ff9fc6", "#8fe3c4", DUCK, "#9fd0ff"][i % 5]))); all.frustumCulled = false; y.extra.push(all);
  y.moving.push((time) => { at.forEach(([x, z], i) => { o.position.set(x, WATER + 0.3 * Math.sin(time * 1.3 + i * 2), z); o.rotation.set(0.1 * Math.sin(time * 1.1 + i), -Math.atan2(big[1] - z, big[0] - x) + 0.3 * Math.sin(time * 0.4 + i * 3), 0.08 * Math.sin(time * 1.7 + i)); o.scale.setScalar(1 + (i % 3) * 0.28); o.updateMatrix(); all.setMatrixAt(i, o.matrix); }); all.instanceMatrix.needsUpdate = true; });
}

/** Foam: a heap of white balls that floats. */
function foam(y: Yard, x: number, z: number, r: number, many: number, high = 1): void {
  const { kit: k, rnd } = y; k.put(x, WATER, z, rnd() * 6.3); for (let i = 0; i < many; i++) { const a = i * 2.4, d = r * Math.sqrt(i / many), size = (0.36 + rnd() * 0.24) * r * (1.15 - (0.55 * d) / r); if (software) k.ball(Math.cos(a) * d, size * 0.25 * high, Math.sin(a) * d, size, { color: i % 4 ? FOAM : "#e2f4ff", glow: 0.06 }, 0.85 * high, i % 3 ? 0 : 1, 0.8); else { const [bx, by, bz] = k.world(Math.cos(a) * d, size * 0.25 * high, Math.sin(a) * d); bubble(y, bx, by, bz, size * 0.96, 0.85 * high); } }
}
/** A sheep of foam. Nobody knows who made them, but there are more of them every evening. */
function sheep(y: Yard, x: number, z: number, turn: number): void {
  const k = y.kit; k.put(x, WATER, z, turn, 1.5); for (let i = 0; i < 11; i++) { const a = i * 2.4, d = 1.9 * Math.sqrt(i / 11); k.ball(Math.cos(a) * d * 1.3, 1.5 + (i % 3) * 0.5 - d * 0.2, Math.sin(a) * d, 1.15, { color: FOAM, glow: 0.08 }, 1, 1, 0.8); }
  k.ball(3.2, 2.7, 0, 0.95, { color: "#4a4560" }, 1.15, 1); k.ball(3, 3.7, 0, 0.7, WHITE, 0.8, 0); for (const e of [-1, 1]) { k.ball(3.9, 3, e * 0.42, 0.26, { color: "#ffffff", glow: 0.4 }, 1.2, 0); k.ball(4.12, 3, e * 0.42, 0.12, { color: "#15163a" }, 1.2, 0); k.beam([3, 3.1, e * 0.8], [2.8, 2.8, e * 1.7], 0.34, { color: "#4a4560" }); }
}

/** The tap: pipes from the floor, two handles, and a long neck over the road with a drop that never quite falls. */
function tap(y: Yard, s: number): V3 {
  const k = finished(y, "chrome"), signs_ = y.kit, c = S(), w = y.wall(s, 1), q = y.at(s, w + 17), far = w * 2 + 17 + 11, top = RIM + 27, dark: Paint = { color: "#8fb0c4" }; k.put(q.x, FLOOR, q.z, q.turn);
  // z is away from the bath here.
  k.round(0, 0, 0, [[8, 0], [8, 2], [4.6, 3.4], [4.2, RIM + 4], [6.4, RIM + 5], [6.4, RIM + 12], [4, RIM + 14]], 14, (j) => (j === 1 || j === 4 ? dark : CHROME));
  const N = 14, neck = Array.from({ length: N + 1 }, (_, i): V3 => { const u = i / N, a = Math.PI * Math.min(1, u * 1.12); return [0, RIM + 13 + (top - RIM - 13) * Math.sin(Math.min(Math.PI * 0.93, a)) ** 0.7, -far * (1 - Math.cos(a)) * 0.5]; }); tube(k, neck, (u) => 3.7 - u * 0.9, 12, (_, j) => (j > 4 && j < 8 ? { color: "#ffffff", glow: 0.12 } : j < 2 ? dark : CHROME));
  const [mx, my, mz] = neck[N]; k.round(mx, my - 2.2, mz, [[3.6, 0], [3.8, 0.4], [3.8, 2.4], [3, 3]], 14, { color: "#e6f3fa" });
  for (const e of [-1, 1]) { const x = e * 13.5, col = e < 0 ? "#e0304f" : "#2f7de0"; k.beam([0, RIM + 8.5, 0], [x, RIM + 8.5, 0], 3.4, CHROME); k.round(x, RIM + 6, 0, [[3, 0], [3.4, 2], [3.4, 6], [2, 7.4]], 12, CHROME); for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.5; k.beam([x, RIM + 14, 0], [x + Math.cos(a) * 5.6, RIM + 14.6, Math.sin(a) * 5.6], 2, CHROME); k.ball(x + Math.cos(a) * 5.8, RIM + 14.6, Math.sin(a) * 5.8, 1.5, { color: "#ffffff" }, 1, 1); } k.ball(x, RIM + 15, 0, 2.4, { color: col, glow: 0.5 }, 0.6, 1); }
  // Both of them are red, and nobody has ever dared to complain.
  for (const e of [-1, 1]) { const [x, h, z] = k.world(e * 13.5, RIM - 0.6, -4.2); signs_.put(x, h, z, q.turn + Math.PI); signs_.box(0, -0.3, -0.2, 14.6, 4.3, 0.4, { color: "#ffffff" }); signs_.board(0, 0, 0.05, 14, 3.7, e < 0 ? c.hotter : c.hot, 0.6); }
  const [dx, dy, dz] = k.world(mx, my - 2.4, mz); y.light.add(dx, dy - 5, dz, "#c8f4ff", 1.2, 24); if (!software) { stream(y, [dx, dy + 0.5, dz]); for (let i = 0; i < 14; i++) { const a = i * 2.4, d = 3 + (i % 4) * 1.5; bubble(y, dx + Math.cos(a) * d, WATER, dz + Math.sin(a) * d, 1 + (i % 3) * 0.5, 0.8); } return [dx, dy, dz]; }
  const m = new Kit(y.light, true); m.put(0, 0, 0); m.round(0, -4.6, 0, [[0, 0], [1.5, 0.5], [2.1, 1.7], [1.5, 3.1], [0.5, 4.2], [0.2, 4.7]], 12, { color: "#9be8ff", glow: 0.7 }); const drop = shine(m.whole(false), "china"); drop.position.set(dx, dy, dz); y.extra.push(drop);
  y.moving.push((time) => { const u = (time % 6.5) / 6.5, grow = u < 0.8 ? 0.35 + 0.75 * (u / 0.8) ** 1.4 : 1.1 - 0.75 * ((u - 0.8) / 0.2) ** 0.5, shake = u > 0.6 && u < 0.8 ? Math.sin(time * 22) * 0.05 : 0; drop.scale.set(grow * (1 - shake), grow * (1.05 + shake * 2 + Math.max(0, u - 0.5) * (u < 0.8 ? 0.9 : 0)), grow * (1 - shake)); });
  return [dx, dy, dz];
}

/** What the shortcut is made of: a sponge, a bar of soap, a wash board and another sponge. The road itself lies on top. */
function* soap(y: Yard): Steps {
  const { kit: k, t, rnd } = y, p = t.paths[1], j = t.jumps.find((q) => q.path === 1)!, lip = j.s, land = j.s + j.hole, half = p.half[0] + p.left[0] + 0.3;
  const slab = (from: number, to: number, step: number, over: number, paint: (i: number, j: number) => Paint) => { const down = (s: number) => WATER - 1.6 - heightAt(p, s, 0), W = half + over; sweep(k, p, from, to, step, (s) => [[-W + 1, down(s)], [-W, down(s) * 0.5], [-W + over * 0.3, -0.3], [-half + 0.2, -0.08], [half - 0.2, -0.08], [W - over * 0.3, -0.3], [W, down(s) * 0.5], [W - 1, down(s)]], (i, q) => (q === 3 ? null : paint(i, q))); for (const [s, way] of [[from, -1], [to, 1]] as const) { const q = y.at(s, 0, 0, p); k.put(q.x, q.y, q.z, q.turn); const d = down(s); if (way < 0) k.quad([0, d, -W + 0.6], [0, d, W - 0.6], [0, -0.1, W - 0.4], [0, -0.1, -W + 0.4], paint(0, 1)); else k.quad([0, d, W - 0.6], [0, d, -W + 0.6], [0, -0.1, -W + 0.4], [0, -0.1, W - 0.4], paint(0, 1)); } };
  const sponge = (i: number, q: number): Paint => ({ color: q === 2 || q === 4 ? "#ffe27a" : (i + q) & 1 ? "#ffc93d" : "#f2b52c", foot: 0.85 });
  slab(17, lip - 26, 4, 2, sponge); slab(p.length - 58, p.length - 17, 4, 2, (i, q) => ({ ...sponge(i, q), color: q === 2 || q === 4 ? "#a8efcf" : (i + q) & 1 ? "#6fdcb0" : "#58c89c" }));
  yield; slab(lip - 26, lip - 0.4, 5, 3, (_, q) => ({ color: q === 2 || q === 4 ? "#ffc4de" : "#ff8fc0", foot: 0.86, glow: 0.06 }));
  // The wash board: wood, with ribs at its sides.
  yield; slab(land, p.length - 58, 6, 1.4, (_, q) => ({ color: q === 2 || q === 4 ? "#d9a566" : "#b87f45", foot: 0.8 })); for (let s = land + 1; s < p.length - 58; s += 2.6) for (const e of [-1, 1]) { const q = y.at(s, e * (half + 0.75), 0, p); k.put(q.x, q.y, q.z, q.turn); k.box(0, -0.4, 0, 1, 0.62, 1.1, { color: "#f4d29a" }); }
  // Holes in the sponges, and lights where it ends.
  for (let i = 0; i < 46; i++) { const first = i & 1, s = first ? 20 + rnd() * (lip - 48) : p.length - 56 + rnd() * 36, e = rnd() < 0.5 ? -1 : 1, q = y.at(s, e * (half + 1.75), -0.7 - rnd() * 1.6, p); k.put(q.x, q.y, q.z); k.ball(0, 0, 0, 0.28 + rnd() * 0.3, { color: first ? "#c98a12" : "#2f9a72" }, 1, 0, 0.8); }
  for (const s of [lip, land]) for (const e of [-1, 1]) { const q = y.at(s, e * (half + 0.4), 0, p); k.put(q.x, q.y, q.z); k.pole(0, -1, 0, 0.16, 2.6, WHITE, 6); k.ball(0, 2, 0, 0.6, { color: CORAL, glow: 3 }, 1, 1); y.lamp(q.x, q.y + 2, q.z, CORAL, { size: 1.8, power: 1.4, reach: 12, bright: 0.5, floor: WATER, sea: true }); }
}

// ---------------------------------------------------------------- what stands around

/** A bottle with a label and a cap. */
function bottle(k: Kit, x: number, y: number, z: number, turn: number, r: number, h: number, color: string, cap: string, cell: readonly [number, number, number, number], pump = false): void {
  k.put(x, y, z, turn); k.round(0, 0, 0, [[r * 0.92, 0], [r, h * 0.05], [r, h * 0.72], [r * 0.8, h * 0.82], [r * 0.36, h * 0.88]], 14, { color, foot: 0.8, glow: 0.05 }); k.round(0, h * 0.88, 0, pump ? [[r * 0.42, 0], [r * 0.42, h * 0.06], [r * 0.14, h * 0.07], [r * 0.14, h * 0.18]] : [[r * 0.44, 0], [r * 0.44, h * 0.13], [0, h * 0.14]], 10, { color: cap }); if (pump) { k.box(r * 0.35, h * 1.05, 0, r * 1.2, h * 0.05, r * 0.4, { color: cap }); }
  const w = r * 1.36, H = w * 0.32; for (const e of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) { k.put(x, y, z, turn + e); k.box(0, h * 0.36, r * 0.99, w + 0.3, H + 0.3, 0.1, { color: "#ffffff" }); k.board(0, h * 0.36 + 0.15, r * 1.05, w, H, cell, 0.25); }
}
/** Bottles on both sides of the rim. Outside they stand on a shelf that hangs on the bath, inside they stand in the water. */
function* bottles(y: Yard): Steps {
  const { kit: k, t, rnd } = y, c = S(), from = t.where(5.75), to = t.where(8.2), names = [c.shampoo, c.bubbles, c.maybe, c.tears], cols = [["#ff7f6b", "#ffffff"], ["#7a5cff", DUCK], ["#2ec4c6", "#ffffff"], ["#ffd60a", CORAL], ["#ff8fc0", "#ffffff"], ["#6fdc8c", NAVY]];
  sweep(k, y.main, from, to, 7, (s) => { const w = y.wall(s, 1) + 0.4; return [[w, -0.5], [w + 15, -0.5], [w + 15, -1.7], [w, -1.7]]; }, (_, j) => ({ color: j === 0 ? "#e0ad6c" : "#b87f45" }), true); for (const s of [from, to]) { const w = y.wall(s, 1) + 0.4, q = y.at(s, w); k.put(q.x, q.y, q.z, q.turn); k.box(0, -1.7, 7.5, 0.3, 1.2, 15, { color: "#b87f45" }); }
  yield; for (let s = from + 6, i = 0; s < to - 4; s += 13.5, i++) { yield; const r = 3.4 + rnd() * 1.5, h = 13 + rnd() * 9, q = y.at(s, y.wall(s, 1) + 6.2 + rnd() * 2), [a, b] = cols[i % 6]; bottle(finished(y, "china"), q.x, RIM - 0.5, q.z, q.turn, r, h, a, b, names[i % 4], i % 3 === 1); if (i % 2) for (let n = 0; n < 5; n++) { const g = y.at(s + 6 + rnd() * 3, y.wall(s, 1) + 2.4 + rnd() * 3.5); y.people.add(g.x, RIM - 0.5, g.z, 1 + rnd() * 0.15, { close: n < 2 }); } }
  // Three towers in the water, on the inside of the bends.
  for (const [at, lat, r, h, i] of [[6.15, 9.4, 4.2, 25, 1], [7, 10, 4.8, 30, 0], [7.9, 9.6, 4.2, 24, 3]] as const) { const s = t.where(at), q = y.at(s, -y.wall(s, -1) - lat); bottle(finished(y, "china"), q.x, WATER - 4, q.z, q.turn, r, h, cols[i][0], cols[i][1], names[i], i === 1); foam(y, q.x, q.z, r * 1.9, 14); y.light.add(q.x, RIM + 7, q.z + 8, WARM, 1.2, 22); }
}
/** Tooth brushes in a glass, with faces. They have the best seats. */
function brushes(y: Yard, x: number, h: number, z: number, turn: number, size = 1): void {
  const k = finished(y, "china"); k.put(x, h, z, turn, size); k.round(0, 0, 0, [[6, 0], [7.4, 13], [7, 13], [5.6, 1]], 14, (j, i) => ({ color: i % 2 ? "#bff0f4" : "#e8fbff", glow: 0.12, foot: 0.85 }));
  [["#ff7f6b", -0.32, -0.1], ["#ffd60a", 0.02, 0.3], ["#7a5cff", 0.34, -0.16], ["#6fdc8c", -0.08, -0.36]].forEach(([color, a, b], i) => { const q: Paint = { color: color as string }, A = a as number, B = b as number, H = 27 + (i % 2) * 3, P = (u: number, out = 0): V3 => [A * u * 0.62 + 0, u, B * u * 0.62 + out]; k.beam(P(1), P(H), 2, q, 1.4); k.beam(P(H), P(H + 7), 3.2, q, 1.8); for (let n = 0; n < 4; n++) k.beam(P(H + 0.8 + n * 1.7, 0.6), P(H + 0.8 + n * 1.7, 3.2), 1.3, { color: n & 1 ? "#ffffff" : "#bfe6ff" }); for (const e of [-1, 1]) { const [px, py, pz] = P(H - 2.6, 1); k.ball(px + e * 0.8, py, pz, 0.8, { color: "#ffffff", glow: 0.4 }, 1.2, 1, 1); k.ball(px + e * 0.8, py, pz + 0.65, 0.36, { color: "#15163a" }, 1.2, 0); } });
}
/** The toilet, with its lid up, and the brush next to it. */
function toilet(y: Yard, x: number, z: number): void {
  const k = finished(y, "china"), w: Paint = { color: "#ffffff" }, s: Paint = { color: "#e8f5fa" }; k.put(x, FLOOR, z);
  k.round(0, 0, 0, [[17, 0], [16, 4], [12, 14], [15, 24], [24, 32], [26, 38]], 22, (j) => (j & 1 ? s : w)); k.round(0, 38, 0, [[26.5, 0], [27, 1.8], [18, 2.2], [15, -6], [0, -14]], 22, (j) => ({ color: j < 2 ? CORAL : "#d5ecf2" }));
  k.soft = 0.35; k.box(38, 30, 0, 20, 44, 48, w); k.box(38, 74, 0, 23, 4, 52, s); k.soft = 0; k.round(38, 78, 0, [[5, 0], [5, 1.4], [0, 1.6]], 14, CHROME); k.box(30, 0, 0, 18, 30, 18, s);
  for (let i = 0; i < 12; i++) { const a = (i / 12) * Math.PI, b = ((i + 1) / 12) * Math.PI, A: V3 = [26.5, 42 + Math.sin(a) * 40, Math.cos(a) * 23], B: V3 = [26.5, 42 + Math.sin(b) * 40, Math.cos(b) * 23]; k.tri([26.5, 42, 0], B, A, { color: "#ff9a88" }); k.tri([25, 42, 0], [25, A[1], A[2]], [25, B[1], B[2]], { color: CORAL }); }
  k.put(x - 48, FLOOR, z - 25); k.round(0, 0, 0, [[7.5, 0], [8, 1], [6.4, 13], [5.4, 13]], 14, (j) => (j === 1 ? { color: "#fff1e2" } : { color: NAVY })); k.pole(0, 8, 0, 1.1, 44, { color: "#fff1e2" }, 8); k.ball(0, 53, 0, 2.2, { color: CORAL }, 1, 1); for (let i = 0; i < 16; i++) { const a = i * 2.4; k.beam([0, 14 + (i % 4), 0], [Math.cos(a) * 5.6, 15.5 + (i % 4) * 1.4, Math.sin(a) * 5.6], 0.7, { color: "#dff4f8" }); }
}
/** A basin on the wall over the start, a cupboard with a mirror, and the one warm lamp of this evening. */
function sink(y: Yard, x: number): void {
  const k = finished(y, "china"), c = S(), Z = ROOM.z1, w: Paint = { color: "#ffffff" }; k.put(x, FLOOR, Z);
  k.round(0, 0, -34, [[14, 0], [13, 4], [9, 12], [8, 44], [16, 54]], 16, w); k.round(0, 52, -42, [[14, 0], [34, 7], [45, 17], [47, 20], [42, 20.6], [30, 12]], 26, (j) => (j < 3 ? { color: j & 1 ? "#f2fbff" : "#e2f3f8" } : w)); k.box(0, 60, -4, 66, 13, 12, w);
  k.pole(0, 72, -10, 2.4, 13, CHROME, 10); k.beam([0, 84, -10], [0, 82, -34], 3.6, CHROME); k.pole(0, 77, -34, 1.7, 5, CHROME, 8); for (const e of [-1, 1]) k.round(e * 11, 73, -10, [[2.4, 0], [3.2, 4], [0, 5]], 10, CHROME);
  // The mirror is steamed up, and somebody has drawn on it.
  k.box(0, 98, -1.5, 104, 54, 2.4, { color: "#ffd98a" }); k.quad([50, 100, -3], [-50, 100, -3], [-50, 150, -3], [50, 150, -3], { color: "#ffffff", cell: c.mirror, glow: 0.45 });
  k.round(0, 157, -8, [[2, 0], [12, 0.5], [9, 9], [0, 10]], 14, { color: "#fff1c8", glow: 2 }); y.lamp(x, 154, Z - 13, WARM, { size: 26, power: 1.6, reach: 120, bright: 0.5, floor: -400 });
}
/** The window: it is dark outside, the moon is up, and a cat would like to know what this is. */
function windowWithCat(y: Yard, x: number): void {
  const k = y.kit, Z = ROOM.z0, W = 58, B = 62, H = 78, wood: Paint = { color: "#fff3df" }; k.put(x, FLOOR, Z); k.quad([-W, B, 0.6], [W, B, 0.6], [W, B + H, 0.6], [-W, B + H, 0.6], { color: NAVY, glow: 0.7, foot: 1.7 });
  { const flat = (x0: number, h0: number, x1: number, h1: number, d: number, q: Paint) => k.quad([x0, B + h0, d], [x1, B + h0, d], [x1, B + h1, d], [x0, B + h1, d], q), dark: Paint = { color: "#141b45", glow: 0.35 }, lamp: Paint = { color: "#ffb347", glow: 1.5 };
    flat(4, 0, W, 48, 0.75, dark); k.tri([0, B + 48, 0.75], [W, B + 48, 0.75], [W, B + 70, 0.75], dark); flat(17, 30, 43, 62, 0.95, lamp); flat(-W, 0, -14, 26, 0.75, dark); for (const x of [-48, -32]) flat(x, 12, x + 8, 21, 0.95, lamp);
    // The other cat.
    flat(25, 30, 35, 42, 1.05, dark); flat(26, 42, 34, 49, 1.05, dark); for (const e of [-1, 1]) { k.tri([30 + e * 2.5 - 1.6, B + 49, 1.05], [30 + e * 2.5 + 1.6, B + 49, 1.05], [30 + e * 3, B + 52.5, 1.05], dark); flat(30 + e * 1.9 - 0.6, 45, 30 + e * 1.9 + 0.6, 46.6, 1.15, { color: "#d8ff6a", glow: 2 }); } } for (let i = 0; i < (software ? 14 : 22); i++) k.box(-52 + ((i * 37) % 48), B + 32 + ((i * 23) % 42), 0.9, 0.8, 0.8, 0.1, { color: "#ffffff", glow: 2.2 });
  for (const e of [-1, 0, 1]) k.box(e * W, B - 2, 1.6, e ? 5 : 3, H + 4, 3, wood); for (const h of [B - 3, B + H * 0.5, B + H]) k.box(0, h, 1.6, W * 2 + 5, 4, 3, wood); k.box(0, B - 7, 6, W * 2 + 18, 4, 13, wood, { under: true });
  const m = new Kit(y.light, true), fur: Paint = { color: "#4a3f6b", glow: 0.12 }; m.put(0, 0, 0); m.round(0, 0, 0, [[11, 0], [12, 5], [9, 15], [6, 21]], 14, fur); m.ball(0, 25, 1.5, 8.6, fur, 0.88, 2, 0.8); for (const e of [-1, 1]) { m.round(e * 5, 30, 1, [[3.2, 0], [0, 6.4]], 4, fur); m.ball(e * 3.4, 26.4, 8.7, 2.3, { color: "#d8ff6a", glow: 1.4 }, 1.15, 1, 1); m.ball(e * 3.4, 26.2, 10.6, 0.8, { color: "#15163a" }, 2, 0); m.ball(e * 5, 1.6, 9, 3, { color: "#ffffff" }, 0.8, 1); for (const h of [22.6, 24]) m.beam([e * 3, 23.4, 9], [e * 10, h, 9.6], 0.22, WHITE); } m.ball(0, 23.6, 9.9, 1, { color: "#ff9fb8", glow: 0.3 }, 0.8, 0);
  tube(m, [[8, 2, -2], [14, 3, 1], [19, 4, 6], [20, -6, 9], [18, -15, 10], [20, -22, 11]], (u) => 2 - u * 0.7, 7, () => fur); const cat = m.whole(false); y.extra.push(cat);
  // It walks along the sill, sits down, and lowers its head to look at the cars.
  y.moving.push((time) => { const u = Math.sin(time * 0.11), rest = Math.abs(Math.cos(time * 0.11)) ** 3; cat.position.set(x - 14 + u * 30, FLOOR + B - 3 + Math.abs(Math.sin(time * 2.2)) * 0.8 * rest, Z + 8); cat.rotation.set(0.1 + 0.07 * Math.sin(time * 0.5), 0.35 * Math.sin(time * 0.37), 0.04 * Math.sin(time * 1.1)); }); y.light.add(x, 90, Z + 30, "#9fb8ff", 1.2, 70);
}

/** The washing machine at the end of the room. It is still going, and one of the cars is in it. */
function washer(y: Yard, z: number): void {
  const k = finished(y, "china"), chrome = finished(y, "chrome"), X = WASHER.x, Z = WASHER.size, c = S(), w: Paint = { color: "#ffffff" }; k.put(X, FLOOR, z, -Math.PI / 2, Z); k.box(0, 0, 0, 62, 5, 40, { color: NAVY }); if (!software) { const pile = finished(y, "terry"); pile.put(X, FLOOR, z, -Math.PI / 2, Z); pile.soft = 0.45; [[CORAL, 40], ["#fff1e2", 37], [DUCK, 39], [TILE, 33]].forEach(([color, wide], i) => pile.box(i & 1 ? -5 : -3, 80 + i * 5.2, 0, wide as number, 5.6, 26, { color: color as string })); pile.soft = 0; } k.soft = 0.35; k.box(0, 5, 0, 66, 72, 42, software ? w : { color: "#c4d2f6" }); k.soft = 0; k.box(0, 77, 0, 69, 3, 44, { color: "#dfe9f6" }); chrome.put(X, FLOOR, z, -Math.PI / 2, Z);
  k.box(0, 64, 21, 62, 10, 0.6, { color: "#dfe9f6" }); k.board(-13, 65.5, 21.6, 28, 7, c.scale, 0.9); for (const [x, color] of [[10, "#8dffb8"], [16, DUCK], [22, CORAL]] as const) k.ball(x, 69, 21.6, 1.7, { color, glow: 2 }, 1, 1);
  // The door: a ring of chrome around a window with light behind it.
  const N = 28, H = 35, at = (i: number, r: number, d: number): V3 => { const a = (i / N) * 6.2832; return [Math.cos(a) * r, H + Math.sin(a) * r, d]; }; for (let i = 0; i < N; i++) { chrome.quad(at(i + 1, 19, 21.2), at(i, 19, 21.2), at(i, 24.5, 21.2), at(i + 1, 24.5, 21.2), CHROME); chrome.quad(at(i, 24.5, 21.1), at(i, 24.5, 23), at(i + 1, 24.5, 23), at(i + 1, 24.5, 21.1), CHROME); k.quad(at(i + 1, 19, 23.4), at(i, 19, 23.4), at(i, 24.5, 23), at(i + 1, 24.5, 23), { color: i & 1 ? "#e8f4ff" : "#d3e4f4" }); k.tri([0, H, 21.3], at(i, 19, 21.3), at(i + 1, 19, 21.3), { color: "#0a5fc8", glow: 0.9 }); }
  const [wx, wy, wz] = k.world(0, H, 21.8), m = new Kit(y.light, true); m.put(0, 0, 0); [[CORAL, 9, 5.6], [DUCK, 11, 4.6], ["#8fe3c4", 10, 5], ["#ff8fc0", 12, 4.4], ["#ffffff", 5, 5]].forEach(([color, d, r], i) => { const a = i * 1.257; m.ball(1.2, Math.sin(a) * (d as number), Math.cos(a) * (d as number), r as number, { color: color as string, glow: 0.35 }, 0.8, 1); });
  // A small car, upside down half of the time.
  m.box(3.4, -8.2, 2, 1.6, 2.6, 9, { color: "#e0304f", glow: 0.5 }); m.box(3.6, -5.8, 2.6, 1.6, 2, 3.4, { color: NAVY, glow: 0.3 }); for (const e of [-3, 3]) m.ball(4.6, -8.4, 2 + e, 1.5, { color: "#15163a" }, 1, 1);
  const drum = m.whole(false); drum.position.set(wx, wy, wz); drum.scale.set(0.45 * Z, Z, Z); y.extra.push(drum); y.moving.push((time) => { drum.rotation.x = time * 1.6 + Math.sin(time * 1.6) * 0.5; }); y.light.add(wx + 14, wy, wz, "#8fdcff", 1.8, 60); y.glows.push({ x: wx + 3, y: wy, z: wz, color: "#7fd0ff", size: 46, power: 0.4, floor: -400 });
}

/** A submarine that looks up now and then, and finds that it is still in the bath. */
function submarine(y: Yard, x: number, z: number): void {
  const m = new Kit(y.light, true), a: Paint = { color: CORAL, glow: 0.08 }; m.put(0, 0, 0); for (let i = 0; i < 5; i++) m.ball(-7 + i * 3.5, 0, 0, [3, 4.1, 4.6, 4.3, 3.3][i], a, 0.92, 1, 0.75); m.round(0, 3, 0, [[2.8, 0], [2.4, 4.4], [0, 4.6]], 12, { color: DUCK }); m.pole(0.6, 7, 0, 0.45, 5.4, { color: "#ffffff" }, 7); m.beam([0.6, 12.2, 0], [2.8, 12.2, 0], 1.1, { color: "#ffffff" }); m.ball(2.9, 12.2, 0, 0.75, { color: "#8ff0ff", glow: 1.8 }, 1, 1);
  for (const e of [-1, 1]) for (let i = 0; i < 3; i++) { m.ball(-3.6 + i * 3.8, 0.8, e * 4.1, 1.05, { color: "#fff1b0", glow: 1.4 }, 1, 1); } m.beam([-10, 0, -3], [-10, 0, 3], 0.7, { color: DUCK }, 1.4); m.beam([-10, -3, 0], [-10, 3, 0], 0.7, { color: DUCK });
  const obj = shine(m.whole(false), "china"); y.extra.push(obj); y.moving.push((time) => { const u = (time % 17) / 17, up = u < 0.12 ? u / 0.12 : u < 0.55 ? 1 : u < 0.68 ? 1 - (u - 0.55) / 0.13 : 0, a2 = time * 0.12; obj.position.set(x + Math.cos(a2) * 13, WATER - 14 + 14.4 * up * up * (3 - 2 * up), z + Math.sin(a2) * 9); obj.rotation.y = -a2 - 1.57 + (up === 1 ? Math.sin(time * 0.9) * 0.5 : 0); });
}

/** Bubbles that rise from the water: rings that only the shader moves. And steam, which stays over the middle of the bath, where nobody drives. */
function air(y: Yard, depth: (x: number, z: number) => number, mouth: V3): void {
  const at: number[] = [], who: number[] = [], many = software ? 60 : 170; for (let i = 0; i < many * 6 && who.length < many * 2; i++) { const x = -96 + y.rnd() * 320, z = -276 + y.rnd() * 122; if (depth(x, z) < 6) continue; at.push(x, WATER, z); who.push(y.rnd(), y.rnd()); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("who", new THREE.Float32BufferAttribute(who, 2));
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock }, vertexShader: "attribute vec2 who; uniform float time; varying float a, h; void main() { float t = fract(time * (.045 + who.y * .05) + who.x); vec3 p = position + vec3(sin(time * .7 + who.x * 40.) * 2.4, t * (26. + who.y * 26.), cos(time * .6 + who.y * 40.) * 2.4); h = who.x; a = smoothstep(0., .06, t) * smoothstep(1., .93, t); vec4 v = viewMatrix * vec4(p, 1.); gl_PointSize = clamp((900. + 1500. * who.y) / -v.z, 2., 46.) * smoothstep(3., 12., -v.z); gl_Position = projectionMatrix * v; }", fragmentShader: "varying float a, h; void main() { vec2 p = gl_PointCoord * 2. - 1.; float d = length(p); if (d > 1.) discard; float rim = smoothstep(.62, .95, d) * smoothstep(1., .96, d), dot_ = smoothstep(.24, .12, length(p - vec2(-.38, -.4))); vec3 c = .75 + .35 * cos(6.283 * (h + d * .6 + vec3(0., .33, .67)) + p.x); gl_FragColor = vec4(mix(c, vec3(1.3), dot_), (rim * .75 + dot_ * .9 + .07) * a); }" });
  const bubbles = new THREE.Points(g, m); bubbles.frustumCulled = false; bubbles.renderOrder = 4; y.extra.push(bubbles); if (software) return;
  const N = 16, s = new THREE.InstancedBufferGeometry(), a = new Float32Array((N + 4) * 4); s.setAttribute("position", new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); s.setIndex([0, 1, 2, 0, 2, 3]); for (let i = 0; i < N; i++) a.set([-20 + (i / N) * 205, WATER + 5 + y.rnd() * 9, -222 + y.rnd() * 26, y.rnd()], i * 4); for (let i = 0; i < 4; i++) a.set([mouth[0] + (i - 1.5) * 3, WATER + 1, mouth[2], i / 4], (N + i) * 4); s.setAttribute("at", new THREE.InstancedBufferAttribute(a, 4)); s.instanceCount = N + 4;
  const f = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { time: clock }, vertexShader: "attribute vec4 at; uniform float time; varying vec2 q; varying float a; void main() { float t = fract(time * .03 + at.w); q = position.xy; a = smoothstep(0., .3, t) * smoothstep(1., .5, t); vec4 v = viewMatrix * vec4(at.xyz + vec3(sin(time * .1 + at.w * 9.) * 8., t * 22., 0.), 1.); a *= smoothstep(20., 60., -v.z); v.xy += position.xy * vec2(26., 15.) * (.6 + t * .7); gl_Position = projectionMatrix * v; }", fragmentShader: "varying vec2 q; varying float a; void main() { float d = 1. - length(q); if (d < 0.) discard; gl_FragColor = vec4(.62, .92, 1., d * d * a * .2); }" });
  const steam = new THREE.Mesh(s, f); steam.frustumCulled = false; steam.renderOrder = 5; y.extra.push(steam);
}

/** The mat, the flannel, the puddle, and everything that somebody dropped. */
function* things(y: Yard): Steps {
  const { kit: k, main: p, t, rnd } = y, c = S(), { hop } = partsOf(t);
  // Tufts along the edge of the bath mat, outside the wall.
  for (let s = t.where(13.35) - t.length; s < t.where(0) - 12; s += 3.4) for (const e of [-1, 1]) { const q = y.at(s, e * (y.wall(s, e) + 1.5 + rnd() * 0.5)); if (y.taken.some((v) => Math.hypot(v.x - q.x, v.z - q.z) < v.r)) continue; k.put(q.x, FLOOR, q.z); k.ball(0, 0.4, 0, 1.5 + rnd() * 0.4, { color: Math.floor(s / 10.2) & 1 ? "#ffb3a6" : "#fff1e2" }, 0.75, 0, 0.8); } yield;
  // The flannel below the hairpin: checks, and a fold at its edge.
  { const w = spot(p, t.where(12.5)), N = 9, size = 11; k.put(w.x + 30, 0, w.y, 0.06); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const X = (i - N / 2) * size, Z = (j - N / 2) * size, h = FLOOR + 0.12; k.quad([X, h, Z + size], [X + size, h, Z + size], [X + size, h, Z], [X, h, Z], { color: (i + j) & 1 ? "#ffe67a" : (i & 1) ? "#ff9f43" : "#fff6d0" }); } } yield;
  // The puddle that you jump over. The road goes on behind it.
  const q = y.at(hop + 9, 0), dark = { color: "#58d3e6", glow: 0.16 }; k.put(q.x, 0, q.z, q.turn); const edge = (a: number, r: number): V3 => { const w = r * (1 + 0.1 * Math.sin(a * 3 + 1) + 0.07 * Math.sin(a * 5)); return [Math.cos(a) * w * 13, FLOOR + 0.16, Math.sin(a) * w * 25]; }; for (let i = 0; i < 30; i++) { const a = (i / 30) * 6.283, b = ((i + 1) / 30) * 6.283; k.tri([0, FLOOR + 0.17, 0], edge(b, 0.93), edge(a, 0.93), dark); k.quad(edge(b, 0.93), edge(a, 0.93), edge(a, 1), edge(b, 1), { color: "#d8fbff", glow: 0.3 }); }
  const sign = (s: number, side: number, off = 9) => { const g = y.at(s, side * (y.wall(s, side) + off)); k.put(g.x, FLOOR, g.z, g.turn); for (const e of [-1, 1]) k.quad(...((e < 0 ? [[-3.4, 0, -5], [-3.4, 0, 5], [0, 13, 3.4], [0, 13, -3.4]] : [[3.4, 0, 5], [3.4, 0, -5], [0, 13, -3.4], [0, 13, 3.4]]) as [V3, V3, V3, V3]), { color: DUCK }); k.quad([-2.62, 4.2, -4], [-2.62, 4.2, 4], [-1.95, 6.8, 4], [-1.95, 6.8, -4], { color: "#ffffff", cell: c.floor, glow: 0.5 }); }; sign(hop - 58, 1); sign(hop - 58, -1);
  yield;
  // Between the bath and the road below it: slippers and a scale.
  const slipper = (x: number, z: number, turn: number) => { k.put(x, FLOOR, z, turn); k.round(0, 0, 0, [[6.4, 0], [6.8, 1.8], [6, 2.4], [0, 2.5]], 16, { color: "#7a5cff" }); k.round(14, 0, 0, [[7.4, 0], [7.8, 1.8], [7, 2.4], [0, 2.5]], 16, { color: "#7a5cff" }); k.box(7, 0, 0, 14, 2.4, 13.4, { color: "#7a5cff" }); for (let i = 0; i < 7; i++) { const a = (i / 7) * Math.PI, b = ((i + 1) / 7) * Math.PI, P = (x2: number, g: number, r: number): V3 => [x2, 2 + Math.sin(g) * r, Math.cos(g) * 7.4]; k.quad(P(9, a, 6), P(20, a, 3), P(20, b, 3), P(9, b, 6), { color: "#9a80ff" }); k.quad(P(20, a, 3), P(9, a, 6), P(9, b, 6), P(20, b, 3), { color: "#5a3fd0" }); } k.ball(13, 8, 0, 2.6, { color: "#ffd3e6" }, 1, 1); for (const e of [-1, 1]) { k.ball(19.5, 6.4, e * 2.2, 1, { color: "#ffffff" }, 1, 1, 1); k.ball(20.3, 6.4, e * 2.2, 0.5, { color: "#15163a" }, 1, 0); } };
  slipper(-78, -103, 0.3); slipper(-52, -112, 0.75); { const X = 78, Z = -101; k.put(X, FLOOR, Z, 0.12); k.box(0, 0, 0, 40, 3, 24, { color: "#fff1e2" }, { tip: 0.94 }); k.box(-11, 3, 0, 13, 0.3, 18, { color: TILE }); k.box(8, 3, 0, 13, 0.3, 18, { color: TILE }); k.box(0, 3, 9, 26, 4.8, 2, { color: NAVY }); k.board(0, 3.4, 10.1, 24, 4, c.scale, 0.9); for (let i = 0; i < 26; i++) { const [a, b, d] = k.world(-17 + rnd() * 32, 3.3, -8 + rnd() * 14); y.people.add(a, b, d, 1.1); } }
  yield;
  // Rolls of paper, as high as a house.
  const roll = (x: number, h: number, z: number) => { k.put(x, h, z); k.round(0, 0, 0, [[13, 0], [13, 22], [5, 22], [5, 14]], 20, (j) => ({ color: j === 2 ? "#c9a070" : j === 1 ? "#f1f7fa" : "#ffffff" })); }; roll(388, FLOOR, -168); roll(388, FLOOR + 22, -168); roll(384, FLOOR, -204);
}

function* build(y: Yard, ring: readonly [number, number][], foot: number, depth: (x: number, z: number) => number): Steps {
  const { kit: k, rnd, main, t } = y, c = S(), P = paper().sponsors, { towel, rim, slide, end, hop } = partsOf(t), cut = t.paths[1], L = t.length;
  // Down on the floor there are lamps on poles, and on the rim a tealight every few metres.
  yield; for (let s = 10, n = 0; s < L; s += 32, n++) { if ((s > towel + 20 && s < slide + 20) || (s > hop - 10 && s < hop + 30)) continue; y.post(s, n % 2 ? 1 : -1, n % 4 === 2 ? "#a8fff0" : WARM, { pole: "#f4fbff", power: 2.3, reach: 22 }); }
  yield; for (let s = towel + 26, n = 0; s < slide + 24; s += 17, n++) {
    if (s > t.where(5.7) && s < t.where(8.2) && n % 2) continue; const q = y.at(s, y.wall(s, 1) + 1.7); k.put(q.x, q.y, q.z); k.round(0, -0.8, 0, [[1.15, 0], [1.3, 1.9], [1.1, 1.9], [1.1, 1.6], [0, 1.6]], 10, (j) => (j < 2 ? { color: "#e6eef4" } : { color: "#fff1c8", glow: 0.9 })); k.round(0, 0.9, 0, [[0.34, 0], [0.46, 0.5], [0, 1.7]], 6, { color: "#ffb347", glow: 4 }); y.lamp(q.x, q.y + 1.9, q.z, "#ffb765", { size: 1.9, power: 1.7, reach: 17, bright: 0.55, floor: WATER, sea: n % 2 === 0 });
  }
  yield; y.stand(-50, -1, 48, { rows: 6, off: 4, roof: CORAL, seats: [TILE, DUCK, CORAL], color: "#2a7f8c", board: c.watching }); yield; y.stand(48, 1, 48, { rows: 6, off: 4, roof: DUCK, seats: [CORAL, FOAM, TILE], color: "#2a7f8c" }); yield; y.stand(hop + 82, -1, 36, { rows: 5, off: 3, roof: TILE, seats: [DUCK, CORAL], color: "#2a7f8c" }); yield; y.stand(372, 1, 24, { rows: 5, off: 3, roof: CORAL, seats: [TILE, DUCK], color: "#2a7f8c" });
  yield; y.arch(towel - 6, c.floor, { high: 7.4, color: "#2a7f8c", lamp: WARM }); y.arch(rim + 6, c.diving, { high: 7.6, color: "#f4fbff", lamp: WARM, glow: 0.9 }); y.arch(slide - 4, c.bombing, { high: 7.6, color: "#f4fbff", lamp: WARM, glow: 0.9 }); y.arch(1690, paper().cells.juice, { high: 7.4, color: "#2a7f8c", lamp: WARM });
  yield; y.way(1, c.soap, { color: "#ff8fc0", glow: 1 }); for (const [s, side] of [[t.where(0) - 22, 1], [t.where(2) - 22, 1], [t.where(12) - 22, 1]] as const) y.brake(s, side);
  yield; for (const [s, side, cell, w] of [[rim + 66, 1, c.pee, 9], [t.where(4) - 44, 1, c.watching, 8], [t.where(5) + 40, 1, c.diving, 7], [t.where(1) + 14, 1, c.brush, 8], [130, -1, c.tears, 7], [hop - 36, 1, c.plop, 6], [t.where(11) + 30, -1, P[10], 7], [L - 150, 1, c.maybe, 7]] as const) y.sign(s, side, cell, { w, up: 1.7, off: 1.5, glow: 0.6, pole: "#f4fbff" });
  yield* tub(y, ring, foot);
  // Where you can fall in, there are bright beads along the edge that you see from the other side too.
  yield; for (const p of [main, cut]) for (let s = 0, n = 0; s < p.length; s += 5, n++) for (const side of [-1, 1]) { const i = nearest(p, s); if (p.hole[i] || !(side < 0 ? p.leftOpen[i] : p.rightOpen[i])) continue; const q = y.at(s, side * (y.wall(s, side, p) - 0.05), 0, p); if (y.blocks(q.x, q.z, q.y, p, 0.3)) continue; k.put(q.x, q.y, q.z); k.round(0, 0, 0, [[0.34, 0], [0.42, 0.34], [0, 0.72]], 6, { color: n % 2 ? CORAL : DUCK, glow: 2.4 }); if (n % 3 === 0) y.light.add(q.x, q.y + 1, q.z, "#ffd9a8", 1, 8); }
  yield* soap(y); yield; const mouth = tap(y, partsOf(t).tap); yield* bottles(y); yield; duck(y, DUCK_AT.x, DUCK_AT.z); ducklings(y, [[12, -262], [24, -256], [150, -262], [172, -236], [178, -200], [150, -172], [20, -170], [6, -182], [-86, -236], [-84, -196]], [DUCK_AT.x, DUCK_AT.z]); submarine(y, 26, -218);
  yield; for (const [x, z, a] of [[128, -258, 2.2], [140, -248, 2.6], [196, -218, 3.3], [-6, -232, 0.3], [2, -245, 0.7], [44, -172, -1]] as const) if (depth(x, z) > 5) sheep(y, x, z, a);
  // Foam against the sides, in heaps that never reach the road, and some islands.
  yield; for (let i = 0; i < ring.length; i += 2) { yield; const [x, z] = ring[i], r = 2.4 + rnd() * 2.6, a = Math.atan2(-214 - z, 60 - x), X = x + Math.cos(a) * r, Z = z + Math.sin(a) * r; let near = Infinity; for (let n = 0; n < cut.n; n += 3) near = Math.min(near, Math.hypot(cut.x[n] - X, cut.y[n] - Z)); if (near > r + 9) foam(y, X, Z, r, 7, 0.75); }
  yield; for (const [x, z, r] of [[128, -254, 8], [60, -254, 6], [186, -222, 9], [2, -240, 8], [44, -168, 5], [-85, -216, 5], [120, -176, 6]] as const) foam(y, x, z, r, 16, 0.8); { k.put(0, 0, 0); sock(k, 128, WATER + 3.6, -254, 0.6, 2.7); }
  yield; toilet(y, 324, -44); sink(y, 60); washer(y, WASHER.z); windowWithCat(y, 60); yield* things(y);
  // The slide: a yellow gutter with high sides, and people who wait for a turn.
  yield; for (const e of [-1, 1]) for (const inside of [true, false]) sweep(k, main, slide + 6, end + 26, 4, (s) => { const w = e * (y.wall(s, e) + 0.4), h = 1.3 * Math.min(1, (s - slide) / 18, (end + 30 - s) / 18); return [[w - e * 0.1, 0.5], [w + e * 0.9, 1 + h], [w + e * 2.1, 1.1 + h], [w + e * 2.3, -1.7]]; }, (i, j) => ({ color: j === 1 ? "#fff6b0" : (i >> 1) & 1 ? DUCK : "#ffc400", glow: 0.1 }), inside); sweep(k, main, slide + 6, end + 26, 6, (s) => [[-y.wall(s, -1) - 2.7, -1.7], [y.wall(s, 1) + 2.7, -1.7]], () => ({ color: "#e0a800" }), true);
  // A shelf on the wall with the rest of the family, a row of brushes, towels on hooks, and a curtain at the end of the bath.
  yield; { const X = -152, H = 58; k.put(X, H, ROOM.z0 + 9); k.box(0, -2.4, 0, 170, 2.4, 18, { color: "#e0ad6c" }, { under: true }); for (const e of [-1, 1]) k.beam([e * 70, -2, 6], [e * 70, -16, -8], 2.4, { color: "#b87f45" }); [["#ff7f6b", 8, 30, 0], ["#6fdc8c", 7, 38, 2], ["#7a5cff", 9, 28, 1], ["#ffd60a", 7, 34, 3]].forEach(([color, r, h, i], n) => bottle(finished(y, "china"), X - 62 + n * 25, H, ROOM.z0 + 10, 0, r as number, h as number, color as string, "#ffffff", [c.shampoo, c.bubbles, c.maybe, c.tears][i as number], n % 2 === 1)); brushes(y, X + 58, H, ROOM.z0 + 10, 0); }
  brushes(y, 168, FLOOR, 58, Math.PI, 1.15); brushes(y, -190, FLOOR, 66, Math.PI - 0.5, 0.9); yield;
  for (const [z, color] of [[-330, CORAL], [-262, DUCK], [-300, "#ffffff"]] as const) { const X = ROOM.x1, k = finished(y, "terry"), peg = finished(y, "chrome"); k.put(X, FLOOR, z, Math.PI / 2); peg.put(X, FLOOR, z, Math.PI / 2); peg.ball(0, 122, 4, 3.4, CHROME, 1, 1); for (let i = 0; i < 6; i++) for (const s of [0, 1, 2, 3]) { const f = (n: number) => 3 + Math.sin(n * 1.9 + z) * 2, w = (h: number) => 4 + (1 - h) * 9, a = i / 6 - 0.5, b = (i + 1) / 6 - 0.5, h0 = s / 4, h1 = (s + 1) / 4, V = (u: number, h: number, n: number): V3 => [u * w(h) * 2.6, 44 + h * 78, 1.4 + f(n) * (1 - h * 0.6)]; k.quad(V(a, h0, i), V(b, h0, i + 1), V(b, h1, i + 1), V(a, h1, i), { color: s === 1 ? "#fff1e2" : color, foot: 0.86 }); } }
  { const X = 262, H = 168, N = 26, col = [CORAL, "#fff6e8", DUCK, "#fff6e8"]; k.put(X, 0, ROOM.z0 + 4); finished(y, "chrome").put(X, 0, ROOM.z0 + 4); finished(y, "chrome").beam([-6, H, 0], [150, H, 0], 2, CHROME); for (let i = 0; i < N; i++) { const V = (n: number, h: number): V3 => [n * 5, h, 9 + Math.sin(n * 1.7) * 4.4 * (1.2 - h / 260)]; for (const [h0, h1] of [[20, 90], [90, H]]) k.quad(V(i, h0), V(i + 1, h0), V(i + 1, h1), V(i, h1), { color: col[(i >> 1) % 4], foot: 0.84 }); if (i % 2) k.round(i * 5, H - 1, 9, [[1.6, 0], [1.6, 2]], 8, CHROME); } }
  const wax = ([[-70, -250], [-88, -206], [-10, -196], [150, -216], [196, -190], [110, -262], [20, -272], [160, -160]] as const).filter(([x, z]) => depth(x, z) > 5 && Math.hypot(x - DUCK_AT.x, z - DUCK_AT.z) > 40);
  yield; mood(y, FLOOR, depth); froth(y); yield* finish(y);
  yield; y.extra.push(...yield* tiled(y.light));
  // Finer than the bath is long, because the edge of the water has to lie behind its side.
  yield; y.extra.push(lit(water(-104, -286, 236, -128, WATER, { ...LOOKS.indoor, ...LOOK }, (x, z) => (depth(x, z) + 2.4) * 0.22, { shallow: "#a4f6e8", deep: "#0d6c9c", foam: "#ffffff", depth: 3.4, waves: 0.9, parts: software ? 30 : 56, flow: [0.12, 0.05], lamps: [{ x: 60, y: 150, z: 105, color: "#ffcf8a" }, { x: 195, y: 66, z: -420, color: "#ffb060" }, ...(software ? [] : wax.map(([x, z]) => ({ x, y: WATER + 4, z, color: "#ff9c40" })))] }), LAMPS, mouth));
  if (!software) { floating(y, wax); washing(y, 1590); y.extra.push(wetRoad(y, { towel, rim, slide, end, length: L }, LAMPS, mouth)); } yield; air(y, depth, mouth);
}
const LAMPS = SCONCES.map(([x, h, z, a, c]): V3 => [x + a * 9, h, z + c * 9]);
/** The moon through the big window, and the blue of the evening everywhere it does not reach. */
const LOOK = { key: "#cfd8ff", power: 2.1, from: [0.72, 0.62, 0.12] as [number, number, number], sky: "#8f9cff", ground: "#8a5f78", fill: 1.15, shine: 0.5, edge: "#ffc27a", edgePower: 1.2, top: "#3a4296", mid: "#4a74b8", horizon: "#6fa0cc", low: "#39407c", haze: "#40589c", hazeFrom: 260, hazeTo: 2200 };

/** Low walls on the rim, so that you see the room. */
const low = (t: Track): NonNullable<Sides["low"]> => { const { rim, slide } = partsOf(t); return (path, s) => path === 0 && s > rim && s < slide; };

export const bath: Site = {
  look: () => ({ mood: "indoor", grain: 0.25, light: { below: "none", look: LOOK }, air: 0.85, wet: 0.3, gate: { glow: 0.6, color: "#2a7f8c", lamp: "#fff0d0" }, sea: { high: WATER }, fence: "#e8fbff", tyres: [DUCK, FOAM],
    road: { style: 0, road: "#727ea6", kerb: [CORAL, "#ffffff"], line: "#ffffff", ground: { tarmac: "#b9c6e0", grass: "#ff9a88", sand: "#ffdf6a", snow: "#ffd9ce" }, wall: { tall: 1, color: "#f4fbff", cap: TILE, strip: "#a8fff0", back: "#2a9fa8", boards: 0.4 }, deck: { color: "#e4f2f6", leg: "#f4fbff", every: 22 }, sign: paper().cells.turn } }),
  plan: (t) => { const { ring, foot } = tubOf(t), depth = depthOf(ring); return { ground: groundOf(t, depth), build: (y) => build(y, ring, foot, depth), sides: { low: low(t) } }; },
};

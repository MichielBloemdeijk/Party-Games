import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { Clay, ball, hoop, lathe, puffs, rod, star } from "./clay.ts";
import { software, solid } from "./device.ts";
import { GAMES } from "./games.ts";
import { Logo } from "./logo.ts";
import { ground, round, ROUND, type PartyPlanet, type Place, type Shot } from "./party-planet.ts";
import { bevel, puck } from "./surface.ts";
import { toys } from "./toys.ts";

/** What stands at every place of the planet. Each one builds its things around its own middle, where the player stands, and looks at +z. */
type Build = (w: PartyPlanet) => void;
const TAU = Math.PI * 2;
const WARM = "#ffd38a", GOLD = "#ffbf3d", INK = "#2a1d5c", PLUM = "#4a2f8f", CREAM = "#fff3d8";
/** Lamps in a row, as on a fair. */
function bulbs(c: Clay, at: (k: number) => [number, number, number], n: number, r = 0.075, color = "#ffe0a0", glow = 1.9): void { for (let i = 0; i < n; i++) { const [x, y, z] = at(i / n); c.add(ball(10), color, x, y, z, { size: r, glow }); } }
/** A round floor with a rim. */
function floor(c: Clay, r: number, h: number, color: string, edge: string): void {
  c.add(puck(r, h, 0.09), edge, 0, h / 2 - 0.03, 0, { top: edge }); c.add(puck(r - 0.22, 0.1, 0.04), color, 0, h - 0.02, 0, { top: color });
}
const wires = (c: Clay, a: [number, number, number], b: [number, number, number], sag: number, n: number, colors: string[]) => {
  let old: THREE.Vector3 | null = null;
  for (let i = 0; i <= n; i++) {
    const k = i / n, p = new THREE.Vector3(a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - Math.sin(k * Math.PI) * sag, a[2] + (b[2] - a[2]) * k);
    if (old) { const d = p.clone().sub(old), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q); c.add(rod(0.012, 1, 0.012, 5), "#2b2250", (p.x + old.x) / 2, (p.y + old.y) / 2, (p.z + old.z) / 2, { turn: [e.x, e.y, e.z], size: [1, d.length(), 1] }); }
    if (i && i < n) c.add(ball(9), colors[i % colors.length], p.x, p.y - 0.09, p.z, { size: [0.075, 0.1, 0.075], glow: 1.9 });
    old = p;
  }
};
/** The rocket that stands on the planet and on every card. The paint is the colour of the player. */
export function rocket(paint: THREE.Material): THREE.Group {
  const g = new THREE.Group(), c = new Clay(), own = new Clay();
  c.add(lathe([[0.66, 0.75], [1.0, 1.35], [1.16, 2.3], [1.08, 3.3], [0.82, 4.1]]), "#d9dcf0", 0, 0, 0, { top: "#ffffff" });
  c.add(lathe([[0.5, 0.95], [0.62, 0.6], [0.86, 0.16]], 32), "#2b2550", 0, 0, 0, { metal: true });
  for (const [y, r] of [[4.12, 0.83], [1.36, 1.02]] as const) c.add(hoop(r, 0.065), GOLD, 0, y, 0, { turn: [Math.PI / 2, 0, 0], metal: true, top: GOLD });
  for (const [y, r, z, a] of [[3.05, 0.36, 1.07, -0.13], [2.05, 0.24, 1.13, 0]] as const) {
    c.add(hoop(r, 0.085), GOLD, 0, y, z, { turn: [a, 0, 0], metal: true, top: "#ffe08a" }); c.add(ball(20), "#ffcf7a", 0, y, z - 0.05, { size: [r, r, 0.12], glow: 1.35 });
  }
  for (let i = 0; i < 18; i++) { const a = (i / 18) * TAU; c.add(ball(6), "#a9aed0", Math.cos(a) * 0.94, 3.8, Math.sin(a) * 0.94, { size: 0.03 }); c.add(ball(6), "#a9aed0", Math.cos(a) * 1.12, 1.62, Math.sin(a) * 1.12, { size: 0.03 }); }
  own.add(lathe([[0.83, 4.08], [0.6, 4.75], [0.3, 5.3], [0.05, 5.62], [0.001, 5.64]]), "#d0d0d0", 0, 0, 0, { top: "#ffffff" });
  const fin = new THREE.Shape(); fin.moveTo(-0.12, 0.55); fin.bezierCurveTo(0.45, 0.5, 0.95, -0.2, 1.02, -1.3); fin.bezierCurveTo(1.0, -1.42, 0.8, -1.42, 0.74, -1.3); fin.bezierCurveTo(0.55, -0.85, 0.2, -0.75, -0.16, -0.72); fin.closePath();
  const plate = new THREE.ExtrudeGeometry(fin, { depth: 0.16, bevelEnabled: true, bevelSize: 0.06, bevelThickness: 0.06, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.08);
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; own.add(plate, "#c4c4c4", Math.cos(a) * 1.0, 1.5, Math.sin(a) * 1.0, { turn: [0, -a, 0], top: "#ffffff" }); }
  own.add(lathe([[1.155, 2.42], [1.17, 2.5], [1.16, 2.62]], 40, false), "#ffffff", 0, 0, 0);
  const o = own.bake(); (o.children[0] as THREE.Mesh).material = paint; plate.dispose();
  (paint as THREE.MeshStandardMaterial).vertexColors = true;
  c.add(ball(16), "#ffffff", 0, 5.72, 0, { size: 0.09, glow: 2.4 });
  g.add(c.bake(), o); return g;
}

/** These have a place of their own. The war and the party are made of the other games, and your ship is not a game at all: it is where you live. */
export const OWN = ["party", "war", "ship"];
/** Every big game that you can play by itself has a machine. The little ones take their turn on the same machines. */
export const MACHINES = Object.keys(GAMES).filter((id) => !OWN.includes(id) && !GAMES[id].hidden && !GAMES[id].collection);
/** What a machine shows: a picture, and a name above it. */
export interface Shown { name: string; image: string }
/** The roundabout with the machines. */
interface Arcade { /** Brings number `i` of a list to the front, and puts the ones around it on the machines next to it. At once when `at`. */ show(list: readonly Shown[], i: number, at?: boolean): void; /** Goes along with a finger. */ drag(angle: number): void; /** How many machines somebody dragged it on, back or forth. */ dragged(): number; /** Nobody chooses any more: it goes round slowly. */ rest(): void; /** How far the machine below a finger is from the one in front, or null. */ hit(ray: THREE.Ray): number | null }
export const parts: { arcade?: Arcade; war?: { hop(): void }; ship?: { /** The ship jumps on its legs. */ hop(): void }; logo?: Logo; rocket?: THREE.Group; mirror?: { /** Turns with whoever stands on it. */ plate: THREE.Object3D; glass: THREE.Group }; tiles?: (at: { x: number; z: number; color: string; ready?: boolean }[], /** Nobody has to do anything any more. */ waiting?: boolean) => void; /** A wave of light over the floor. */ blast?: () => void; screens?: (id: string) => void } = {};

const BUILD: Record<Place, Build> = {
  // ------------------------------------------------------------ the name of the game, with a rocket behind it
  sign: (w) => {
    const s = w.site("sign"), c = new Clay(), logo = (parts.logo = new Logo(ROUND)); logo.obj.position.set(0, 0, -0.9); s.root.add(logo.obj);
    // Blocks below the letters, so that they stand.
    for (let i = -4; i <= 4; i++) { const a = i * 0.072; c.add(bevel(1.22, 0.3, 1.5, 0.08), PLUM, Math.sin(a) * (ROUND + 0.02), Math.cos(a) * (ROUND + 0.02) - ROUND, -0.95, { turn: [0, 0, -a], top: "#7a55d0" }); }
    bulbs(c, (k) => { const a = (k - 0.482) * 0.62; return [Math.sin(a) * (ROUND + 0.06), Math.cos(a) * (ROUND + 0.06) - ROUND, -0.16]; }, 26, 0.07);
    const pad = new THREE.Group(), ship = (parts.rocket = rocket(w.paint)), x = 8.6, z = -2.2, a = x / ROUND; pad.position.set(Math.sin(a) * ROUND, Math.cos(a) * ROUND - ROUND, z); pad.rotation.z = -a * 0.72; ship.scale.setScalar(1.12); ship.position.y = 0.25; ship.rotation.y = -0.35; pad.add(ship); s.root.add(pad);
    const p = new Clay(); p.add(puck(2.1, 0.5, 0.1), "#4b4478", 0, 0.05, 0, { top: "#8b83c4" }); bulbs(p, (k) => [Math.cos(k * TAU) * 1.95, 0.32, Math.sin(k * TAU) * 1.95], 16, 0.07, "#ff8ac4"); pad.add(p.bake());
    for (const [px, pz, h] of [[-8.6, -1.4, 4.4], [6.0, -2.6, 3.9]] as const) { const y = round(px, pz); c.add(rod(0.07, h, 0.05, 10), "#5a4a94", px, y + h / 2, pz); c.add(ball(12), "#ffd98f", px, y + h + 0.05, pz, { size: 0.17, glow: 2.2 }); }
    // Close to the camera, in the corners: toadstools on one side and large flowers on the other.
    const stool = (px: number, pz: number, k: number, lean: number, cap: string, top: string) => {
      const y = round(px, pz) - 0.15, up = (h: number): [number, number, number] => [px - Math.sin(lean) * h * k, y + Math.cos(lean) * h * k, pz], turn: [number, number, number] = [0, 0, lean];
      c.add(lathe([[0.17, 0], [0.11, 0.3], [0.12, 0.62]], 18), "#d9c3b4", ...up(0), { size: k, turn, top: "#fff4e2" }); c.add(lathe([[0.03, 0], [0.4, 0.02], [0.46, 0.12], [0.36, 0.32], [0.18, 0.43], [0.001, 0.46]], 30), cap, ...up(0.5), { size: k, turn, top });
      for (let i = 0; i < 7; i++) { const b = i * 0.9 + k, r = i % 2 ? 0.4 : 0.24, h = i % 2 ? 0.68 : 0.88, [ux, uy, uz] = up(h); c.add(ball(10), "#fff3dc", ux + Math.cos(b) * r * k * Math.cos(lean), uy + Math.cos(b) * r * k * Math.sin(lean), uz + Math.sin(b) * r * k, { size: [0.075 * k, 0.05 * k, 0.075 * k] }); }
    };
    stool(-7.5, 5.6, 3.3, 0.1, "#d8324a", "#ff7d63"); stool(-5.7, 6.4, 1.8, -0.2, "#d8324a", "#ff7d63"); stool(-9.0, 4.6, 2.3, 0.3, "#7a4bd8", "#b99bff");
    for (const [fx, fz, h, k, col] of [[6.0, 6.4, 1.15, 0.62, "#ff8ac4"], [7.3, 5.8, 2.1, 0.9, "#ffd23f"], [8.7, 5.0, 1.5, 0.75, "#7ce0ff"]] as const) {
      const y = round(fx, fz) - 0.1, ty = y + h; c.add(rod(0.06, h, 0.045, 8), "#1f8a55", fx, y + h / 2, fz, { top: "#7fdc7a" });
      for (let i = 0; i < 7; i++) { const b = (i / 7) * TAU; c.add(ball(12), col, fx + Math.cos(b) * k * 0.55, ty + Math.sin(b) * k * 0.55, fz + 0.04, { size: [k * 0.34, k * 0.2, k * 0.1], turn: [0, 0, b], top: "#ffffff" }); } c.add(ball(14), "#ff9f1c", fx, ty, fz + 0.12, { size: [k * 0.32, k * 0.32, k * 0.16], top: "#ffd23f" });
      c.add(ball(10), "#27975c", fx + 0.24, y + h * 0.4, fz, { size: [0.3, 0.09, 0.12], turn: [0, 0, 0.5], top: "#8fe27f" });
    }
    s.root.add(c.bake());
    s.lamps.push({ x: 0, y: 0.6, z: 1.6, color: WARM, size: 0, pool: 6, power: 0.55 }, { x: -8.6, y: round(-8.6, -1.4) + 4.4, z: -1.4, color: WARM, size: 1.6, pool: 0 }, { x: 6, y: round(6, -2.6) + 3.9, z: -2.6, color: WARM, size: 1.6, pool: 0 });
    s.tick = (dt) => { logo.update(dt); ship.rotation.z = Math.sin(w.time * 1.3) * 0.012; };
  },

  // ------------------------------------------------------------ the stage where the party is decided
  party: (w) => {
    const s = w.site("party"), c = new Clay(), back = new Clay();
    floor(c, 4.3, 0.34, "#7a3fc2", GOLD); bulbs(c, (k) => [Math.cos(k * TAU) * 4.33, 0.16, Math.sin(k * TAU) * 4.33], 34, 0.075);
    c.add(puck(2.6, 0.34, 0.08), "#ff5f9e", 0, 0.46, -1.3, { top: "#ff8cba" }); c.add(puck(1.25, 0.5, 0.08), "#ffd25a", 0, 0.8, -1.5, { top: "#fff0b0" });
    // The sun behind the stage: rays that go up, with lamps on their ends.
    for (let i = 0; i < 13; i++) {
      const a = (i / 12) * Math.PI, long = i % 2 ? 3.5 : 4.3, col = ["#ff4f7f", "#ff9a3d", "#ffd23f", "#3fd0a0", "#3fa8ff", "#9a6bff"][i % 6];
      const g = new THREE.BufferGeometry().copy(rod(0.16, 1, 0.42, 4)); back.add(g, col, Math.cos(a) * (long / 2 + 0.6), 0.5 + Math.sin(a) * (long / 2 + 0.6), -3.3, { turn: [0, 0, a - Math.PI / 2], size: [1, long, 0.42], top: col });
      back.add(ball(12), "#fff0c0", Math.cos(a) * (long + 0.75), 0.5 + Math.sin(a) * (long + 0.75), -3.2, { size: 0.15, glow: 2 });
    }
    back.add(puck(1.5, 0.5, 0.1), INK, 0, 0.6, -3.1, { turn: [Math.PI / 2, 0, 0], top: PLUM }); back.add(star(1.05, 0.4), "#ff3f86", 0, 2.35, -2.75, { top: "#ff9ac4" });
    // Towers of loudspeakers.
    for (const x of [-3.7, 3.7]) for (let i = 0; i < 2; i++) { const y = 0.3 + i * 1.45, t = -x * 0.13; c.add(bevel(1.35, 1.4, 1.1, 0.12), "#2c2358", x, y + 0.7, -1.7, { turn: [0, t, 0], top: "#4a3a8c" }); c.add(hoop(0.42, 0.07), "#ff8ac4", x + Math.sin(t) * 0.56, y + 0.62, -1.7 + Math.cos(t) * 0.57, { turn: [0, t, 0] }); c.add(ball(14), "#ffd25a", x + Math.sin(t) * 0.56 + 0.32, y + 1.18, -1.7 + Math.cos(t) * 0.57, { size: [0.13, 0.13, 0.06] }); }
    s.root.add(c.bake(), back.bake());
    const cones: THREE.Mesh[] = [];
    for (const x of [-3.7, 3.7]) for (let i = 0; i < 2; i++) { const m = new THREE.Mesh(lathe([[0.001, 0.06], [0.14, 0.08], [0.16, 0.0], [0.4, 0.1]], 24, false), solid({ color: "#191338", roughness: 0.5 })), t = -x * 0.13; m.rotation.set(Math.PI / 2, 0, -t); m.position.set(x + Math.sin(t) * 0.56, 0.92 + i * 1.45, -1.7 + Math.cos(t) * 0.55); s.root.add(m); cones.push(m); }
    const cup = new THREE.Group(); cup.position.set(0, 1.05, -1.5); s.root.add(cup); toys("prizes").whenReady(() => { const t = toys("prizes").make("rocketcup", ["#ffcf4a"], true); if (t) { t.scale.setScalar(1.05); cup.add(t); } });
    const colors = ["#ff5f7f", "#ffd23f", "#4fd68c", "#57b6ff", "#b98aff", "#ff9a3d"], balloons: THREE.Object3D[] = [];
    colors.forEach((col, i) => { const b = new Clay(); b.add(lathe([[0.001, 0], [0.1, 0.1], [0.36, 0.5], [0.4, 0.8], [0.26, 1.08], [0.001, 1.18]], 24), col, 0, 0, 0, { top: `#${new THREE.Color(col).lerp(new THREE.Color("#ffffff"), 0.35).getHexString()}` }); b.add(rod(0.008, 1.5, 0.008, 4), "#ffffff", 0, -0.75, 0); const o = b.bake(); o.position.set((i < 3 ? -1 : 1) * (4.6 + (i % 3) * 0.55), 1.7 + (i % 3) * 0.7 + ground(4.7, -1), -1.9 - (i % 2) * 0.8); s.root.add(o); balloons.push(o); });
    const beams = [[-3.4, "#ff6bb0"], [3.4, "#5fc8ff"], [0, "#ffe08a"]].map(([x, col]) => { const b = w.beam(col as string, 7.5, 1.35, 0.42); b.position.set(x as number, 7.2, -2.6); s.root.add(b); return b; });
    s.lamps.push({ x: 0, y: 1.2, z: -0.4, color: "#ffd9a0", size: 0, pool: 4, floor: 0.35, power: 0.7 }, { x: -3, y: 3, z: 0, color: "#ff5fb0", size: 0, pool: 3.4, floor: 0.35, power: 0.6 }, { x: 3, y: 3, z: 0, color: "#4fb8ff", size: 0, pool: 3.4, floor: 0.35, power: 0.6 }, { x: 0, y: 2.55, z: -2.4, color: "#ffc04a", size: 2.6, pool: 0, power: 0.7 });
    s.tick = (dt, t, beat) => {
      const hit = (1 - (beat % 1)) ** 3; cones.forEach((m) => m.scale.set(1 + hit * 0.06, 1 + hit * 0.9, 1 + hit * 0.06)); cup.rotation.y += dt * 0.8; cup.position.y = 1.12 + Math.sin(t * 1.7) * 0.05;
      beams.forEach((b, i) => b.rotation.set(0.32 + Math.sin(t * 0.7 + i * 2) * 0.1, 0, Math.sin(t * 0.9 + i * 2.1) * 0.35)); balloons.forEach((b, i) => { b.rotation.z = Math.sin(t * 0.9 + i) * 0.09; });
    };
  },

  // ------------------------------------------------------------ the outpost from which the galaxy is conquered
  war: (w) => {
    const s = w.site("war"), c = new Clay();
    floor(c, 4.4, 0.26, "#3d4f8a", "#8c9ad0"); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; c.add(bevel(0.9, 0.05, 0.12, 0.02), "#ffc13d", Math.cos(a) * 3.8, 0.3, Math.sin(a) * 3.8, { turn: [0, -a + Math.PI / 2, 0], top: "#ffc13d" }); }
    // The table with the map of the stars.
    c.add(lathe([[0.95, 0], [0.7, 0.2], [0.62, 0.5], [1.05, 0.8], [1.15, 0.92]], 40), "#2c3566", 0.2, 0.24, -1.4, { top: "#7a8ad0" }); c.add(hoop(1.08, 0.06), "#63e6ff", 0.2, 1.17, -1.4, { turn: [Math.PI / 2, 0, 0], glow: 2 }); c.add(puck(1.0, 0.06, 0.02), "#123a63", 0.2, 1.14, -1.4);
    // A command post with a dish.
    c.add(lathe([[1.7, 0], [1.75, 0.6], [1.55, 1.5], [1.0, 2.15], [0.001, 2.4]], 36), "#cdd3ee", -2.9, 0.1, -3.1, { top: "#ffffff" }); c.add(hoop(1.72, 0.1), "#ff5f57", -2.9, 0.85, -3.1, { turn: [Math.PI / 2, 0, 0] });
    c.add(bevel(0.9, 1.3, 0.3, 0.1), INK, -2.3, 0.78, -1.62, { turn: [0, 0.35, 0], top: "#4a3a8c" }); for (let i = 0; i < 3; i++) c.add(ball(14), "#8ff0ff", -3.95 + i * 0.52, 1.35 + (i === 1 ? 0.1 : 0), -1.75 + (i - 1) * 0.14, { size: [0.17, 0.17, 0.08], glow: 1.5 });
    // Crates of planks, held together by iron straps.
    for (const [x, y, z, r, q] of [[3.2, 0.24, 0.35, 0.4, 0.85], [3.95, 0.24, -0.6, -0.2, 0.75], [3.5, 1.09, -0.05, 0.9, 0.6]]) {
      c.frame.compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r, 0)), new THREE.Vector3(q, q, q)); c.add(bevel(0.92, 0.92, 0.92, 0.03), "#5e3416", 0, 0.5, 0);
      for (let i = 0; i < 4; i++) { const u = -0.36 + i * 0.24, tone = ["#c07a3a", "#b06c30", "#cc8846", "#b87436"][i]; for (const [X, Z, a] of [[0, 0.47, 0], [0, -0.47, 0], [0.47, 0, 1], [-0.47, 0, 1]]) c.add(bevel(0.92, 0.215, 0.06, 0.02), tone, X, 0.5 + u, Z, { turn: [0, a * Math.PI / 2, 0], top: "#e8b070" }); c.add(bevel(0.215, 0.06, 0.94, 0.02), tone, u, 0.97, 0, { top: "#f0bc7c" }); }
      for (const u of [-0.3, 0.3]) c.add(bevel(0.1, 1.03, 1.05, 0.02), "#4b5a9a", u, 0.51, 0, { top: "#8ea0e0" }); for (const u of [-0.3, 0.3]) for (const v of [0.12, 0.88]) c.add(ball(8), "#dfe6ff", u, v, 0.53, { size: 0.035 });
    }
    c.frame.identity();
    // A flag that the wind plays with.
    c.add(rod(0.06, 3.7, 0.045, 12), "#d9def2", 4.25, 2.0, -1.5, { top: "#ffffff" }); c.add(ball(16), GOLD, 4.25, 3.92, -1.5, { size: 0.15, metal: true, top: "#ffe79a" }); c.add(puck(0.34, 0.2, 0.06), "#6b78b8", 4.25, 0.3, -1.5, { top: "#aab6ee" });
    const cloth = new THREE.PlaneGeometry(1.7, 1.05, 14, 5).translate(0.85, 0, 0), rest = cloth.getAttribute("position").clone(), paint = Object.assign(document.createElement("canvas"), { width: 256, height: 160 }), p2 = paint.getContext("2d")!; p2.fillStyle = "#ff4f57"; p2.fillRect(0, 0, 256, 160); p2.fillStyle = "#ffd23f"; p2.fillRect(0, 128, 256, 32); p2.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 22 : 48; p2.lineTo(118 + Math.cos(a) * r, 66 + Math.sin(a) * r); } p2.fillStyle = "#fff3d8"; p2.fill();
    const print = new THREE.CanvasTexture(paint); print.colorSpace = THREE.SRGBColorSpace; const flag = new THREE.Mesh(cloth, new THREE.MeshStandardMaterial({ map: print, side: THREE.DoubleSide, roughness: 0.75 })); flag.position.set(4.28, 3.2, -1.5); flag.castShadow = true; s.root.add(flag);
    s.root.add(c.bake());
    const dish = new Clay(); dish.add(lathe([[0.001, 0], [0.5, 0.08], [0.85, 0.32], [0.95, 0.5], [0.9, 0.53], [0.79, 0.38], [0.46, 0.15], [0.001, 0.07]], 32), "#e9ecfb", 0, 0, 0, { top: "#ffffff" }); dish.add(rod(0.03, 0.7, 0.02, 8), "#ff5f57", 0, 0.4, 0); dish.add(ball(10), "#ff7b6b", 0, 0.78, 0, { size: 0.09, glow: 2.4 }); const d = dish.bake(); d.position.set(-2.9, 2.55, -3.1); s.root.add(d);
    const map = new THREE.Group(); map.position.set(0.2, 2.35, -1.4); s.root.add(map);
    const worlds: THREE.Object3D[] = [], ships: THREE.Object3D[] = [], T = toys("war");
    T.whenReady(() => {
      ["energy", "candy", "ice", "ocean", "desert"].forEach((name, i) => { const o = T.make(name, [], true); if (!o) return; const a = (i / 5) * TAU, r = i ? 1.0 : 0; o.scale.setScalar(i ? 0.17 : 0.3); o.userData.a = a; o.userData.r = i ? r + (i % 2) * 0.25 : 0; map.add(o); worlds.push(o); });
      for (let i = 0; i < 3; i++) { const o = T.make("dart", ["#ff5f57", "#ffd23f", "#57b6ff"][i], true); if (!o) continue; o.scale.setScalar(0.9); s.root.add(o); ships.push(o); }
      const more = new Clay(); more.toy("war", "tank", ["#ff5f57"], 2.7, 0.55, -2.2, { size: 3.1, turn: [0, -0.7, 0] }); more.toy("ship", "telescope", [], -3.2, 0.24, 0.6, { size: 1.05, turn: [0, 0.7, 0] }); s.root.add(more.bake());
    });
    const holo = w.beam("#4fdcff", 1.6, 1.25, 0.5); holo.rotation.x = Math.PI; holo.position.set(0.2, 1.1, -1.4); s.root.add(holo);
    s.lamps.push({ x: 0.2, y: 1.6, z: -0.6, color: "#58dcff", size: 0, pool: 3.6, floor: 0.26, power: 0.8 }, { x: 0.2, y: 1.9, z: -1.4, color: "#58dcff", size: 2.4, pool: 0, power: 0.6 }, { x: -2.6, y: 2, z: -0.8, color: "#ffb070", size: 0, pool: 2.4, floor: 0.26, power: 0.7 }, { x: 3, y: 2, z: 0, color: "#ff8a70", size: 0, pool: 2.6, floor: 0.26, power: 0.5 });
    // The planets hop when somebody comes to look, or touches them.
    let hop = 9, turns = 0; parts.war = { hop: () => { hop = 0; } };
    s.tick = (dt, t) => {
      hop += dt; turns += dt * (0.35 + 5 * Math.exp(-hop * 2.2)); const at = cloth.getAttribute("position") as THREE.BufferAttribute; for (let i = 0; i < at.count; i++) { const x = rest.getX(i), y = rest.getY(i); at.setXYZ(i, x * 0.97, y - x * 0.06 + Math.sin(t * 5.2 - x * 2.6) * 0.05 * x, Math.sin(t * 6 - x * 3.4 + y * 0.6) * 0.17 * Math.min(1, x * 1.3)); } at.needsUpdate = true; cloth.computeVertexNormals();
      map.rotation.y = turns; map.scale.setScalar(1 + Math.max(0, Math.sin(hop * 9)) * 0.35 * Math.exp(-hop * 2.4)); worlds.forEach((o) => { o.position.set(Math.cos(o.userData.a) * o.userData.r, Math.sin(t * 1.2 + o.userData.a * 2) * 0.08, Math.sin(o.userData.a) * o.userData.r); o.rotation.y = t * 0.5; });
      ships.forEach((o, i) => { const a = t * (0.55 + i * 0.13) + i * 2.1, r = 3.4 + i * 0.5; o.position.set(Math.cos(a) * r, 4.6 + i * 0.5 + Math.sin(t + i) * 0.2, -1.6 + Math.sin(a) * r * 0.55); o.rotation.set(0, -a - Math.PI, 0.3); });
      d.rotation.set(0.7, Math.sin(t * 0.4) * 1.2, 0, "YXZ");
    };
  },

  // ------------------------------------------------------------ the hall with a machine for every game
  arcade: (w) => {
    const s = w.site("arcade"), c = new Clay(), ids = MACHINES, n = ids.length, look = ["#ff4f7f", "#ff9a3d", "#3fb6ff", "#4fd68c", "#b06bff", "#ffd23f", "#2fd0c0", "#ff7ac0", "#5c7cfa", "#ff6a4a"];
    floor(c, 4.4, 0.24, "#2c2a68", "#ff6bb0");
    for (let i = 0; i < 40; i++) { const a = i * 2.4, r = Math.sqrt(i / 40) * 3.9; c.add(star(0.12, 0.03), ["#ffd23f", "#57d6ff", "#ff7ac0"][i % 3], Math.cos(a) * r, 0.275, Math.sin(a) * r, { turn: [-Math.PI / 2, 0, i], top: ["#ffd23f", "#57d6ff", "#ff7ac0"][i % 3] }); }
    s.root.add(c.bake());
    // A roundabout of machines: every game has its own, and the one that you choose comes to the front.
    const wheel = new THREE.Group(), m = new Clay(), size = 0.88, step = TAU / n, inside = (1.5 * size) / 2 / Math.tan(step / 2), front = inside + 1.05 * size; wheel.position.set(0, 0, 0.75 - front); s.root.add(wheel);
    m.add(puck(front + 0.28, 0.16, 0.05), "#ffb63d", 0, 0.28, 0, { top: "#ffd98a" }); bulbs(m, (k) => [Math.cos(k * TAU) * (front + 0.27), 0.29, Math.sin(k * TAU) * (front + 0.27)], 40, 0.055);
    const cell = [448, 368, 128] as const, few = software ? 0.5 : 1, cols = 5, W = cell[0] * cols, H = (cell[1] + cell[2]) * Math.ceil(n / cols), sheet = Object.assign(document.createElement("canvas"), { width: W * few, height: H * few }), g = sheet.getContext("2d")!; g.scale(few, few); g.fillStyle = "#2a1d6c"; g.fillRect(0, 0, W, H);
    const flat: THREE.BufferGeometry[] = [], turn = new THREE.Matrix4();
    ids.forEach((_, i) => {
      const a = i * step, r = inside + 0.5 * size, col = look[i % look.length], at = new THREE.Vector3(Math.sin(a) * r, 0.34, Math.cos(a) * r); m.frame.compose(at, new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, 0)), new THREE.Vector3(size, size, size));
      m.add(bevel(1.3, 1.05, 1.0, 0.08), INK, 0, 0.52, 0, { top: PLUM }); m.add(bevel(1.3, 1.5, 0.62, 0.08), INK, 0, 1.7, -0.19, { top: PLUM });
      for (const q of [-0.68, 0.68]) { m.add(bevel(0.1, 2.75, 1.06, 0.05), col, q, 1.38, -0.02, { top: "#ffffff" }); m.add(bevel(0.12, 0.6, 0.35, 0.05), col, q, 2.38, 0.4, { turn: [-0.35, 0, 0] }); }
      m.add(bevel(1.3, 0.12, 0.62, 0.05), "#e9e4ff", 0, 1.1, 0.42, { turn: [0.22, 0, 0], top: "#ffffff" }); m.add(rod(0.03, 0.26, 0.03, 8), "#1b1440", -0.32, 1.28, 0.42); m.add(ball(12), "#ff4f5f", -0.32, 1.44, 0.42, { size: 0.09, top: "#ff9a8a" });
      for (let k = 0; k < 3; k++) m.add(rod(0.07, 0.07, 0.07, 14), ["#ffd23f", "#4fd68c", "#57b6ff"][k], 0.06 + k * 0.2, 1.19, 0.46 - (k % 2) * 0.1, { glow: 1.25 });
      m.add(bevel(1.24, 0.46, 0.34, 0.06), col, 0, 2.6, 0.2, { turn: [0.12, 0, 0], top: "#fff3d8" }); bulbs(m, (k) => [-0.56 + k * 1.4, 0.16, 0.53], 6, 0.04, col, 2.2);
      // Its screen and its name are cut out of one large picture, so that all of them together are drawn once.
      const x = (i % cols) * cell[0], y = Math.floor(i / cols) * (cell[1] + cell[2]);
      for (const [wide, high, up, out, lean, top, tall] of [[1.12, 0.92, 1.98, 0.14, 0, 0, cell[1]], [1.14, 0.325, 2.61, 0.392, -0.12, cell[1], cell[2]]] as const) {
        const q = new THREE.PlaneGeometry(wide, high), uv = q.getAttribute("uv"); for (let k = 0; k < 4; k++) uv.setXY(k, (x + 3 + uv.getX(k) * (cell[0] - 6)) / W, 1 - (y + top + 2 + (1 - uv.getY(k)) * (tall - 4)) / H);
        q.rotateX(lean).translate(0, up, out).applyMatrix4(turn.copy(m.frame)); flat.push(q);
      }
    });
    m.frame.identity();
    // In the middle a pole with a roof in stripes, and on top the biggest stick of all.
    m.add(rod(0.5, 3.4, 0.5, 20), "#5a3aa8", 0, 1.9, 0, { top: "#a98bff" }); const roof = inside + 0.75;
    for (let i = 0; i < n * 2; i++) { const a = (i / (n * 2)) * TAU, long = Math.hypot(roof, 0.75), b = new THREE.BufferGeometry().copy(rod(0.02, long, ((roof * TAU) / (n * 2)) * 0.51, 4)); m.frame.makeRotationY(a); m.add(b, i % 2 ? "#fff3d8" : "#ff3f86", 0, 3.52, roof * 0.5, { turn: [Math.PI / 2 + Math.atan2(0.75, roof), 0, 0], size: [1, 1, 0.12], top: i % 2 ? "#ffffff" : "#ff8ab8" }); }
    m.frame.identity(); bulbs(m, (k) => [Math.sin(k * TAU) * roof, 3.12, Math.cos(k * TAU) * roof], n * 2, 0.075);
    m.add(lathe([[0.62, 0], [0.55, 0.16], [0.2, 0.26]], 28), INK, 0, 3.78, 0, { top: PLUM });
    wheel.add(m.bake()); const stick = new THREE.Group(), k = new Clay(); k.add(rod(0.1, 0.95, 0.1, 14), "#d9dcf0", 0, 0.45, 0, { metal: true, top: "#ffffff" }); k.add(ball(28), "#ff3f55", 0, 1.1, 0, { size: 0.42, top: "#ff8a7a" }); stick.add(k.bake()); stick.position.set(0, 3.95, wheel.position.z); s.root.add(stick);
    const map = new THREE.CanvasTexture(sheet), shown = new THREE.MeshBasicMaterial({ map }); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4; wheel.add(new THREE.Mesh(mergeGeometries(flat), shown));
    const fit = (i: number, title: string, img: HTMLImageElement | null) => {
      const x = (i % cols) * cell[0], y = Math.floor(i / cols) * (cell[1] + cell[2]);
      if (img) { const q = Math.max(cell[0] / img.width, cell[1] / img.height), a = cell[0] / q, b = cell[1] / q; g.drawImage(img, (img.width - a) / 2, (img.height - b) / 2, a, b, x, y, cell[0], cell[1]); }
      g.fillStyle = look[i % look.length]; g.fillRect(x, y + cell[1], cell[0], cell[2]); g.textAlign = "center"; g.textBaseline = "middle"; g.lineJoin = "round"; g.fillStyle = "#fff"; g.strokeStyle = "#1b1240"; // A long name stands on two lines, broken where they are most alike.
      const words = title.toUpperCase().split(" "), size = (lines: string[], most: number) => { let px = most; do { px -= 3; g.font = `400 ${px}px Party, sans-serif`; } while (Math.max(...lines.map((l) => g.measureText(l).width)) > cell[0] - 40); return px; };
      let lines = [words.join(" ")], px = size(lines, 84);
      for (let k = 1; k < words.length && px < 48; k++) { const two = [words.slice(0, k).join(" "), words.slice(k).join(" ")], q = size(two, 51); if (q > px) { px = q; lines = two; } }
      size(lines, px + 3); g.lineWidth = px * 0.24; lines.forEach((l, k) => { const at = [x + cell[0] / 2, y + cell[1] + cell[2] / 2 + 5 + (k - (lines.length - 1) / 2) * px * 0.98] as const; g.strokeText(l, ...at); g.fillText(l, ...at); }); map.needsUpdate = true;
    };
    /** What is on every machine now, and the pictures that came in. */
    const on: (Shown | null)[] = ids.map(() => null), came = new Map<string, HTMLImageElement>(), ready = document.fonts.load("40px Party").catch(() => {});
    const put = (k: number, what: Shown) => {
      if (on[k] === what) return; on[k] = what;
      const old = came.get(what.image); if (old) { void ready.then(() => { if (on[k] === what) fit(k, what.name, old); }); return; }
      const img = new Image(); img.onload = () => { came.set(what.image, img); void ready.then(() => { if (on[k] === what) fit(k, what.name, img); }); }; img.src = what.image;
    };
    ids.forEach((id, i) => put(i, GAMES[id]));
    s.lamps.push({ x: 0, y: 1, z: 1.6, color: "#c59bff", size: 0, pool: 4.6, floor: 0.24, power: 0.85 }, { x: -2.6, y: 1, z: 0.9, color: "#ff6bb0", size: 0, pool: 2.6, floor: 0.24, power: 0.7 }, { x: 2.6, y: 1, z: 0.9, color: "#58c8ff", size: 0, pool: 2.6, floor: 0.24, power: 0.7 }, { x: 0, y: 5.05, z: wheel.position.z, color: "#ff5f7a", size: 2.2, pool: 0, power: 0.4 });
    let want = 0, now = 0, idle = true, tilt = 0, chosen = 0;
    /** The short way round. */
    const short = (d: number) => ((((d + (n >> 1)) % n) + n) % n) - (n >> 1);
    parts.arcade = {
      show: (list, i, at = false) => {
        idle = false; chosen = i % n; for (let d = -(n >> 1); d < n - (n >> 1); d++) put((chosen + d + n) % n, list[(((i + d) % list.length) + list.length) % list.length]);
        const best = -chosen * step, off = Math.round((now - best) / TAU) * TAU; want = best + off; if (at) now = want;
      },
      drag: (d: number) => { idle = false; want += d; now += d; }, dragged: () => short((Math.round(-want / step) % n) - chosen), rest: () => { idle = true; },
      hit: (ray) => { const p = new THREE.Vector3(); let best = -1, near = 0.75, far = 1e9; ids.forEach((_, i) => { const a = i * step; wheel.localToWorld(p.set(Math.sin(a) * (inside + 0.7), 1.7, Math.cos(a) * (inside + 0.7))); const d = ray.distanceToPoint(p), away = p.distanceTo(ray.origin); if (d < near && away < far - 1.2) { near = Math.max(d, 0.3) + 0.25; far = away; best = i; } }); return best < 0 ? null : short(best - chosen); },
    };
    s.tick = (dt, t) => {
      if (idle) { want -= dt * 0.16; now = want; } const old = now; now += (want - now) * (1 - Math.exp(-dt * 7)); wheel.rotation.y = now;
      // The stick on top leans the way it goes round.
      const v = idle ? Math.sin(t * 1.3) * 0.12 : Math.max(-0.5, Math.min(0.5, ((now - old) / Math.max(dt, 0.001)) * 0.35)); tilt += (v - tilt) * (1 - Math.exp(-dt * 12)); stick.rotation.z = -tilt; shown.color.setScalar(1.06 + 0.05 * Math.sin(t * 2.3));
    };
  },

  // ------------------------------------------------------------ your own ship, landed, with the door open
  ship: (w) => {
    const s = w.site("ship"), c = new Clay();
    floor(c, 4.5, 0.26, "#2f8f8a", GOLD); bulbs(c, (k) => [Math.cos(k * TAU) * 4.52, 0.12, Math.sin(k * TAU) * 4.52], 30, 0.07);
    for (let i = 0; i < 24; i++) { const a = (i / 24) * TAU; if (i % 2) c.add(bevel(0.8, 0.05, 0.13, 0.02), CREAM, Math.cos(a) * 3.85, 0.3, Math.sin(a) * 3.85, { turn: [0, -a + Math.PI / 2, 0], top: CREAM }); }
    s.root.add(c.bake());
    // It is as wide as the stage, and shows its side and a bit of its nose.
    const at = new THREE.Group(), ship = new THREE.Group(), body = new Clay(), own = new Clay(); at.position.set(0.75, 0.26, -1.25); at.rotation.y = 0.4; at.add(ship); s.root.add(at);
    // Three rockets below, one of them long, with a striped nose.
    const tube = (x: number, y: number, z: number, long: number, r: number, stripes: boolean) => {
      const turn: [number, number, number] = [0, 0, Math.PI / 2];
      body.add(lathe([[r * 0.94, 0], [r, 0.1], [r, long - 0.1], [r * 0.96, long]], 30), "#e6dcc4", x + long / 2, y, z, { turn, top: CREAM }); body.add(lathe([[r * 0.55, 0.3], [r * 0.7, 0.12], [r * 0.95, -0.22]].reverse() as [number, number][], 26), "#3a3560", x + long / 2, y, z, { turn: [0, 0, -Math.PI / 2], metal: true });
      own.add(lathe([[r, 0], [r * 0.86, r * 0.8], [r * 0.5, r * 1.7], [r * 0.12, r * 2.25], [0.001, r * 2.3]], 30), "#c9c9c9", x - long / 2, y, z, { turn, top: "#ffffff" });
      if (stripes) for (const [k, q] of [[0.55, 0.915], [1.2, 0.71]]) body.add(hoop(r * q, 0.055), CREAM, x - long / 2 - r * k, y, z, { turn: [0, Math.PI / 2, 0], top: "#ffffff" });
      body.add(hoop(r * 1.01, 0.045), GOLD, x - long / 2, y, z, { turn: [0, Math.PI / 2, 0], metal: true, top: "#ffe08a" }); body.add(ball(12), "#fff6da", x - long / 2 - r * 2.36, y, z, { size: r * 0.16, glow: 2 });
    };
    tube(-0.35, 0.86, 0, 4.3, 0.5, true); tube(1.25, 1.32, 1.36, 1.9, 0.27, false); tube(1.25, 1.32, -1.36, 1.9, 0.27, false);
    // The hull: a cream belly, walls in your own colour and a roof to stand on.
    body.add(bevel(4.5, 0.62, 2.1, 0.24), "#d8cdb2", 0.25, 1.46, 0, { top: CREAM }); own.add(bevel(4.6, 1.42, 2.2, 0.2), "#c6c6c6", 0.25, 2.28, 0, { top: "#ffffff" }); body.add(bevel(4.78, 0.24, 2.38, 0.1), "#d8cdb2", 0.25, 3.02, 0, { top: CREAM }); body.add(bevel(4.36, 0.06, 1.96, 0.02), "#b9743a", 0.25, 3.16, 0, { top: "#e9ab69" });
    body.add(bevel(4.66, 0.09, 2.26, 0.04), GOLD, 0.25, 1.72, 0, { top: "#ffe08a" });
    // Round windows with the light on.
    for (const x of [-1.2, 0.0, 2.15]) { body.add(hoop(0.35, 0.085), GOLD, x, 2.38, 1.12, { metal: true, top: "#ffe08a" }); body.add(ball(22), "#ffc870", x, 2.38, 1.06, { size: [0.34, 0.34, 0.1], glow: 1.35 }); body.add(rod(0.022, 0.64, 0.022, 8), GOLD, x, 2.38, 1.17); body.add(rod(0.022, 0.64, 0.022, 8), GOLD, x, 2.38, 1.17, { turn: [0, 0, Math.PI / 2] }); }
    // The door stands open, and a plank with steps comes down.
    body.add(bevel(0.92, 1.42, 0.1, 0.05), GOLD, 1.03, 2.12, 1.09, { top: "#ffe08a" }); body.add(bevel(0.72, 1.24, 0.1, 0.03), "#c8562a", 1.03, 2.08, 1.115, { top: "#ffb457", glow: 0.9 }); body.add(bevel(0.72, 0.16, 0.06, 0.02), "#7a3f24", 1.03, 1.56, 1.15, { top: "#a85f34" });
    // In there: a lamp, a rug and somebody's plant. The door itself is swung to the side.
    body.add(ball(12), "#fff3c4", 1.03, 2.5, 1.17, { size: [0.12, 0.1, 0.03], glow: 2.2 }); body.add(rod(0.012, 0.16, 0.012, 5), "#5a2f1c", 1.03, 2.63, 1.17); body.add(ball(12), "#2f8a4a", 0.82, 1.86, 1.17, { size: [0.11, 0.18, 0.03], top: "#8fe27f" }); body.add(bevel(0.13, 0.12, 0.04, 0.02), "#d8573a", 0.82, 1.68, 1.17, { top: "#ff9a6a" });
    own.add(bevel(0.74, 1.26, 0.09, 0.04), "#c6c6c6", 1.6, 2.1, 1.42, { turn: [0, -1.15, 0], top: "#ffffff" }); body.add(hoop(0.15, 0.04), GOLD, 1.55, 2.4, 1.4, { turn: [0, -1.15, 0], metal: true, top: "#ffe08a" });
    const slope = Math.atan2(1.42, 1.75); body.add(bevel(0.84, 0.09, 2.3, 0.03), "#b9743a", 1.03, 0.76, 1.98, { turn: [slope, 0, 0], top: "#eeb06e" }); for (let i = 0; i < 6; i++) { const k = (i + 0.5) / 6; body.add(bevel(0.84, 0.07, 0.08, 0.02), "#8a4f22", 1.03, 1.44 - k * 1.42 + 0.05, 1.13 + k * 1.75, { turn: [slope, 0, 0], top: "#c98a4c" }); }
    // The nose is a cockpit of glass.
    for (const a of [-0.9, -0.3, 0.3, 0.9]) body.add(hoop(1.0, 0.035, Math.PI / 2, 20), GOLD, -2.05, 1.62, 0, { turn: [0, Math.PI + a, 0], size: [0.98, 1.22, 0.98], metal: true, top: "#ffe08a" }); body.add(hoop(1.0, 0.07), GOLD, -2.05, 1.64, 0, { turn: [Math.PI / 2, 0, 0], metal: true, top: "#ffe08a" }); body.add(lathe([[0.3, -0.42], [0.8, -0.2], [1.0, 0]], 30), "#d8cdb2", -2.05, 1.62, 0, { top: CREAM });
    // Fins, a flag of lamps and things that you stick on when you live somewhere.
    const fin = new THREE.Shape(); fin.moveTo(-0.7, 0); fin.bezierCurveTo(-0.3, 0.3, 0.1, 1.2, 0.75, 1.4); fin.bezierCurveTo(0.95, 1.42, 0.95, 1.2, 0.85, 1.0); fin.bezierCurveTo(0.65, 0.6, 0.6, 0.3, 0.6, 0); fin.closePath(); const plate = new THREE.ExtrudeGeometry(fin, { depth: 0.14, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 12 }).translate(0, 0, -0.07);
    own.add(plate, "#c4c4c4", 1.95, 3.1, 0, { top: "#ffffff" }); for (const q of [-1, 1]) own.add(plate, "#c4c4c4", 1.95, 1.9, q * 1.08, { turn: [q * 1.75, 0, 0], size: 0.72, top: "#ffffff" });
    body.add(star(0.3, 0.05), "#ffd23f", -0.55, 1.98, 1.13, { turn: [0, 0, 0.25], top: "#fff0a8" }); body.add(star(0.17, 0.05), "#ff6fa8", 1.62, 2.72, 1.13, { turn: [0, 0, -0.3], top: "#ffc0da" }); body.add(ball(14), "#6fe0ff", -1.75, 1.95, 1.11, { size: [0.17, 0.17, 0.03], top: "#d9f7ff" });
    for (const [x, z] of [[-1.5, 0.75], [-1.5, -0.75], [1.9, 0.75], [1.9, -0.75]]) { body.add(rod(0.075, 1.2, 0.075, 12), "#6d7ab8", x + Math.sign(x) * 0.12, 0.72, z * 1.25, { turn: [z * -0.35, 0, Math.sign(x) * 0.18], top: "#c5cff5" }); body.add(puck(0.26, 0.12, 0.04), "#4b5a9a", x + Math.sign(x) * 0.24, 0.07, z * 1.5, { top: "#8ea0e0" }); }
    const o = own.bake(); (o.children[0] as THREE.Mesh).material = w.paint; w.paint.vertexColors = true; plate.dispose(); ship.add(body.bake(), o);
    const glass = new THREE.Mesh(new THREE.SphereGeometry(0.98, 32, 16, 0, TAU, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: "#bfeaff", transparent: true, opacity: 0.24, roughness: 0.06, metalness: 0.1, depthWrite: false })); glass.scale.y = 1.22; glass.position.set(-2.05, 1.64, 0); glass.renderOrder = 3; ship.add(glass);
    let sheep: THREE.Object3D | null = null;
    toys("ship").whenReady(() => {
      const t = new Clay(), g = new Clay(); t.toy("ship", "shed", [], 1.1, 3.18, -0.3, { size: 0.7, turn: [0, -0.35, 0] }); t.toy("ship", "antenna", [], -1.3, 3.18, -0.45, { size: 0.8 }); t.toy("ship", "chair", ["#ff7a9a"], -2.0, 1.62, 0, { size: 0.62, turn: [0, -Math.PI / 2, 0] }); t.toy("ship", "crate", [], -0.72, 3.18, 0.15, { size: 0.6, turn: [0, 0.4, 0] }); ship.add(t.bake());
      g.toy("ship", "sheep", [], 0, 0, 0, { size: 0.7 }); sheep = g.bake(); sheep.position.set(0.12, 3.18, 0.35); sheep.rotation.y = -0.6; ship.add(sheep);
      const f = new Clay(); f.toy("ship", "gnome", ["#ff5f57"], 3.55, 0.27, 1.35, { size: 1.05, turn: [0, -0.5, 0] }); f.toy("ship", "plant", [], -3.3, 0.27, -0.9, { size: 1.05 }); s.root.add(f.bake());
    });
    let up = 0, v = 0, smoke = 1; parts.ship = { hop: () => { v = 3.4; w.puffs.add(0.6, 0.35, 0.6, 12, 1.5, "#fff3dc"); } };
    s.lamps.push({ x: 1.5, y: 1.6, z: 1.7, color: WARM, size: 0, pool: 2.6, floor: 0.27, power: 0.9 }, { x: -2.4, y: 2, z: 1.2, color: "#8ff0ff", size: 0, pool: 2.4, floor: 0.27, power: 0.5 }, { x: 0.8, y: 2.6, z: 0.4, color: WARM, size: 2.2, pool: 0, power: 0.35 });
    s.tick = (dt, t) => {
      v -= 16 * dt; up += v * dt; if (up < 0) { up = 0; if (v < -2) { v *= -0.32; w.puffs.add(0.6, 0.35, 0.6, 7, 1.1, "#fff3dc"); } else v = 0; }
      ship.position.y = up; ship.rotation.z = Math.sin(t * 1.4) * 0.006 + up * 0.05; if (sheep) { sheep.position.y = 3.18 + up * 0.35 + Math.abs(Math.sin(t * 2.6)) * 0.03; sheep.rotation.y = -0.6 + Math.sin(t * 0.5) * 0.5; }
      if ((smoke -= dt) < 0) { smoke = 0.9 + Math.sin(t) * 0.3; if (w.off("ship") < 0.05) w.puffs.add(3.4, 1.0, -2.3, 1, 0.7, "#ffffff"); }
    };
  },

  // ------------------------------------------------------------ the dressing room
  mirror: (w) => {
    const s = w.site("mirror"), c = new Clay();
    c.add(puck(3.9, 0.22, 0.08), "#e8a96a", 0, 0.1, 0, { top: "#ffd29a" }); c.add(puck(2.9, 0.06, 0.02), "#d63f72", 0, 0.23, 0, { top: "#ff6f9a" }); c.add(hoop(2.62, 0.05), "#ffe0a0", 0, 0.26, 0, { turn: [Math.PI / 2, 0, 0], top: "#ffe0a0" });
    // The wall is a theatre curtain in folds, below a golden rail.
    for (let i = 0; i < 34; i++) { const a = -1.02 + (i / 33) * 2.04, r = 3.75 + (i % 2) * 0.12; c.add(rod(0.2, 4.0, 0.17, 10), i % 2 ? "#5b2aa8" : "#46208c", Math.sin(a) * r, 2.15, -Math.cos(a) * r + 0.35, { size: [1, 1, 0.8], top: i % 2 ? "#a670ff" : "#7f4be0" }); }
    for (let i = 0; i < 20; i++) { const a = -1.05 + (i / 19) * 2.1; c.add(ball(12), GOLD, Math.sin(a) * 3.82, 4.18, -Math.cos(a) * 3.82 + 0.35, { size: [0.24, 0.1, 0.12], top: "#ffe79a" }); }
    s.root.add(c.bake());
    // The mirror. What you see in it is a second you on the other side of a hole.
    const glass = new THREE.Group(), frame = new Clay(); glass.position.set(0, 0, -1.75); s.root.add(glass);
    for (const q of [-1, 1]) { frame.add(bevel(0.24, 3.1, 0.24, 0.08), "#e9912a", q * 1.13, 1.95, -0.08, { top: "#ffd56a" }); frame.add(bevel(2.5, 0.24, 0.24, 0.08), "#f2a63a", 0, 1.95 + q * 1.43, -0.08, { top: "#ffd56a" }); }
    frame.add(bevel(2.2, 2.8, 0.06, 0.02), "#5d86e0", 0, 1.95, -0.98, { top: "#a9c8ff", glow: 0.75 }); frame.add(bevel(2.2, 0.06, 0.95, 0.02), "#a9376a", 0, 0.6, -0.5, { top: "#ff8ab4" });
    bulbs(frame, (k) => { const p = k * 10.32, W = 2.28, H = 2.88; const q = p < H ? [-W / 2, -H / 2 + p] : p < H + W ? [-W / 2 + (p - H), H / 2] : p < 2 * H + W ? [W / 2, H / 2 - (p - H - W)] : [W / 2 - (p - 2 * H - W), -H / 2]; return [q[0], 1.95 + q[1], 0.06]; }, 24, 0.085, "#fff0c8", 2.1);
    glass.add(frame.bake());
    const plate = new THREE.Group(), p = new Clay(); p.add(puck(1.0, 0.16, 0.05), "#ffbf3d", 0, 0.08, 0, { top: "#ffe79a" }); p.add(puck(0.86, 0.06, 0.02), CREAM, 0, 0.16, 0, { top: CREAM }); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; p.add(ball(8), i % 2 ? "#ff8ac4" : "#ffe0a0", Math.cos(a) * 0.98, 0.09, Math.sin(a) * 0.98, { size: 0.05, glow: 1.9 }); }
    plate.add(p.bake()); plate.position.set(0, 0.22, 0.35); s.root.add(plate); parts.mirror = { plate, glass };
    // Shelves with hats, a rail with clothes, and a place to sit. The paint is in dressing.ts.
    const more = new Clay(); more.add(rod(0.05, 2.5, 0.05, 10), GOLD, -3.05, 1.45, -0.7, { metal: true, top: GOLD }); more.add(rod(0.05, 2.5, 0.05, 10), GOLD, -2.0, 1.45, -1.5, { metal: true, top: GOLD }); more.add(rod(0.045, 1.4, 0.045, 10), GOLD, -2.52, 2.68, -1.1, { turn: [0, 0.65, Math.PI / 2], metal: true, top: GOLD });
    ["#ff5f7f", "#ffd23f", "#3fc7a0", "#57a8ff"].forEach((col, i) => { const k = (i + 0.5) / 4, x = -2.98 + k * 0.92, z = -0.75 - k * 0.7; more.add(lathe([[0.5, 0], [0.42, 0.5], [0.3, 0.95], [0.1, 1.12]], 14), col, x, 1.42, z, { size: [0.62, 1.05, 0.3], turn: [0, 0.65 + Math.PI / 2, 0], top: "#ffffff" }); });
    for (const [i, y] of [1.0, 2.0].entries()) { more.add(bevel(1.6, 0.1, 0.6, 0.04), "#b9743a", 2.75, y, -0.95, { turn: [0, -0.6, 0], top: "#eeb06e" }); more.add(lathe([[0.42, 0], [0.4, 0.04], [0.22, 0.06], [0.2, 0.42], [0.16, 0.46]], 20, false), i ? "#e0443f" : "#3b2f78", 2.42, y + 0.05, -1.15, { size: 0.8, top: i ? "#ff8a6a" : "#7a66d8" }); more.add(lathe([[0.26, 0], [0.24, 0.2], [0.12, 0.6], [0.001, 0.8]], 18), i ? "#57b6ff" : "#ffd23f", 3.05, y + 0.05, -0.72, { size: 0.85, top: "#ffffff" }); }
    for (const q of [-0.7, 0.7]) more.add(rod(0.05, 2.1, 0.05, 8), "#8a4f22", 2.75 + q * 0.82, 1.1, -0.95 + q * 0.56);
    s.root.add(more.bake());
    toys("ship").whenReady(() => { const t = new Clay(); t.toy("ship", "sofa", ["#ff7a9a"], -3.05, 0.22, 0.15, { turn: [0, 1.0, 0], size: 0.85 }); t.toy("ship", "plant", [], 3.35, 0.05, 0.4, { size: 1.2 }); s.root.add(t.bake()); });
    const spot = w.beam("#fff0d0", 5.6, 1.35, 0.34); spot.position.set(0, 5.8, 0.4); s.root.add(spot);
    s.lamps.push({ x: 0, y: 3, z: 0.6, color: "#fff0cf", size: 0, pool: 2.4, floor: 0.27, power: 0.9 }, { x: -1.2, y: 1.9, z: -1.5, color: WARM, size: 1.4, pool: 0, power: 0.4 }, { x: 1.2, y: 1.9, z: -1.5, color: WARM, size: 1.4, pool: 0, power: 0.4 }, { x: 2.7, y: 2.5, z: -0.3, color: WARM, size: 0, pool: 1.8, floor: 0.25, power: 0.5 }, { x: -2.6, y: 2, z: 0.4, color: "#ff9ac0", size: 0, pool: 1.9, floor: 0.25, power: 0.5 });
  },

  // ------------------------------------------------------------ the floor where everybody waits, and dances
  lobby: (w) => {
    const s = w.site("lobby"), c = new Clay();
    floor(c, 5.3, 0.2, "#231a4c", GOLD); bulbs(c, (k) => [Math.cos(k * TAU) * 5.33, 0.08, Math.sin(k * TAU) * 5.33], 40, 0.065);
    // Poles with strings of lamps between them.
    const pole: [number, number, number][] = [[-5.6, 4.6, -1.4], [-3.4, 5.1, -4.4], [3.4, 5.1, -4.4], [5.6, 4.6, -1.4]]; for (const [x, h, z] of pole) { const y = ground(x, z); c.add(rod(0.09, h - y + 0.3, 0.06, 10), "#5a3fa8", x, (h + y - 0.3) / 2, z, { top: "#b79aff" }); c.add(star(0.24, 0.12), "#ffd23f", x, h + 0.2, z, { glow: 1.7 }); }
    const col = ["#ffd98a", "#ff8ac4", "#7ce0ff", "#a9f08a"]; for (let i = 0; i < 3; i++) wires(c, [pole[i][0], pole[i][1], pole[i][2]], [pole[i + 1][0], pole[i + 1][1], pole[i + 1][2]], 0.75, 12, col);
    // A step in a half circle, so that whoever stands at the back is higher.
    const step = (from: number, to: number, high: number) => { const s = new THREE.Shape(); s.absarc(0, 0, to, 0, Math.PI, false); s.absarc(0, 0, from, Math.PI, 0, true); s.closePath(); return new THREE.ExtrudeGeometry(s, { depth: high, bevelEnabled: true, bevelSize: 0.05, bevelThickness: 0.05, bevelSegments: 3, curveSegments: 48 }).rotateX(-Math.PI / 2); };
    c.add(step(RISER.from + 0.05, RISER.to, RISER.high - 0.05), "#3a2a80", 0, 0.24, 0, { top: "#6a4fd0" }); c.add(step(RISER.from + 0.2, RISER.to - 0.15, 0.03), "#7d5ae0", 0, 0.2 + RISER.high, 0, { top: "#9a78ff" });
    bulbs(c, (k) => { const a = Math.PI * (0.02 + k * 1.0); return [Math.cos(a) * RISER.from, 0.27 + RISER.high * 0.45, -Math.sin(a) * RISER.from]; }, 26, 0.05, "#ff9ad0", 1.9);
    // The desk of the DJ, on a stand between loudspeakers.
    c.add(bevel(6.4, 0.75, 1.2, 0.1), "#2b2060", 0, 0.45, -4.85, { top: "#4a3596" });
    c.add(bevel(2.5, 1.0, 0.8, 0.14), "#ff3f86", 0, 1.3, -4.75, { top: "#ff8a5a" }); c.add(bevel(2.7, 0.12, 0.95, 0.05), "#efe9ff", 0, 1.86, -4.75, { top: "#ffffff" }); c.add(star(0.34, 0.1), "#ffe07a", 0, 1.32, -4.3, { glow: 1.7 }); for (const x of [-0.72, 0.72]) { c.add(puck(0.36, 0.07, 0.02), "#17112f", x, 1.96, -4.75); c.add(puck(0.12, 0.09, 0.02), "#ffd23f", x, 1.97, -4.75, { top: "#ffd23f" }); }
    for (const x of [-2.3, 2.3]) for (let i = 0; i < 2; i++) { c.add(bevel(1.2, 1.25, 0.95, 0.12), "#2c2358", x, 1.42 + i * 1.28, -4.85, { turn: [0, -x * 0.1, 0], top: "#5a48a8" }); c.add(hoop(0.4, 0.06), i ? "#6fe0ff" : "#ff8ac4", x, 1.4 + i * 1.28, -4.35, { turn: [0, -x * 0.1, 0], glow: 1.3 }); }
    s.root.add(c.bake());
    const ship = (parts.rocket ??= rocket(w.paint)); if (!ship.parent) { const g = new THREE.Group(), x = -7.6, z = -5.2; g.position.set(x, ground(x, z) + 0.15, z); g.rotation.set(-0.2, 0.4, 0.3); g.scale.setScalar(1.0); g.add(ship); s.root.add(g); }
    toys("ship").whenReady(() => { const t = new Clay(); t.toy("ship", "sofa", ["#57b6ff"], 4.95, 0.1, -1.5, { turn: [0, -1.25, 0], size: 0.95 }); t.toy("ship", "piano", ["#ff7a9a"], -5.0, 0.1, -1.7, { turn: [0, 1.2, 0], size: 1.3 }); t.toy("ship", "gnome", ["#ff5f57"], 5.5, ground(5.5, 0.6), 0.6, { size: 1.3, turn: [0, -0.9, 0] }); t.toy("ship", "mushroom", [], -6.1, ground(-6.1, 0.4), 0.4, { size: 1 }); s.root.add(t.bake()); });
    // A ball of mirrors, and tiles that light up below your feet.
    const mirror = new THREE.Mesh(new THREE.IcosahedronGeometry(0.55, 4), new THREE.MeshStandardMaterial({ color: "#ffffff", roughness: 0.12, metalness: 1, flatShading: true })); mirror.position.set(0, 5.0, -1.6); s.root.add(mirror); const string = new Clay(); string.add(rod(0.02, 1, 0.02, 5), INK, 0, 0.5, 0); mirror.add(string.bake());
    const cell = 0.86, at: [number, number][] = []; for (let x = -5; x <= 5; x++) for (let z = -4; z <= 5; z++) if (Math.hypot(x * cell, z * cell) < 4.75 && (z >= 0 || Math.hypot(x * cell, z * cell) < RISER.from - 0.5)) at.push([x * cell, z * cell + 0.2]);
    const tiles = new THREE.InstancedMesh(bevel(cell - 0.06, 0.1, cell - 0.06, 0.04), new THREE.MeshStandardMaterial({ roughness: 0.25, metalness: 0.1 }), at.length), m4 = new THREE.Matrix4(), dark = new THREE.Color("#4a3596"), now = at.map(() => new THREE.Color("#4a3596")), glow = new THREE.Color(), pal = ["#ff5fa8", "#ffb03d", "#45d6ff", "#8d6bff", "#5fe08a"].map((v) => new THREE.Color(v));
    at.forEach(([x, z], i) => { tiles.setMatrixAt(i, m4.makeTranslation(x, 0.21, z)); tiles.setColorAt(i, dark); }); tiles.receiveShadow = true; s.root.add(tiles);
    if (!software) { const mat = tiles.material as THREE.MeshStandardMaterial; mat.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n totalEmissiveRadiance += vColor.rgb * vColor.rgb * .55;"); }; }
    let stand: { x: number; z: number; c: THREE.Color; wide: number }[] = [], hush = 0, blast = -1; const gold = new THREE.Color("#ffd45a"), white = new THREE.Color("#fff6da");
    parts.tiles = (all, waiting) => { stand = all.map((p) => ({ x: p.x, z: p.z, c: new THREE.Color(p.color).multiplyScalar(p.ready ? 1.5 : 1), wide: p.ready ? 1.25 : 0.95 })); hush = waiting ? 1 : 0; }; parts.blast = () => { blast = 0; };
    const beams = ([[-3.4, "#ff6bb0"], [3.4, "#5fc8ff"], [-1.2, "#ffe08a"], [1.2, "#a98aff"]] as const).map(([x, k]) => { const b = w.beam(k, 7, 1.2, 0.3); b.position.set(x, 6.4, -4.6); s.root.add(b); return b; });
    s.lamps.push({ x: 0, y: 2, z: -2.6, color: "#ff8ac4", size: 0, pool: 3.6, floor: 0.28, power: 0.4 }, { x: 0, y: 5, z: -2.9, color: "#d9c9ff", size: 1.8, pool: 0, power: 0.5 }, ...pole.map(([x, h, z]) => ({ x, y: h + 0.2, z, color: WARM, size: 1.3, pool: 0, power: 0.8 })));
    s.tick = (dt, t, beat) => {
      mirror.rotation.y = t * 0.5; beams.forEach((b, i) => b.rotation.set(0.5 + Math.sin(t * 0.8 + i * 1.7) * 0.16, 0, Math.sin(t * 0.7 + i * 1.9) * 0.42));
      if (blast >= 0 && (blast += dt) > 1.2) blast = -1;
      const wave = Math.floor(beat / 8) % 3, hit = 1 - (beat % 1), k = 1 - Math.exp(-dt * 9);
      at.forEach(([x, z], i) => {
        const d = Math.hypot(x, z), pick = wave === 0 ? Math.floor(d * 1.1 - beat) : wave === 1 ? Math.floor((x + z) * 0.7 - beat) : Math.floor(Math.abs(x) - beat) + Math.floor(Math.abs(z)), on = ((pick % 3) + 3) % 3 === 0 ? 0.35 + 0.35 * hit : 0.0;
        glow.copy(dark).lerp(pal[((pick % 5) + 5) % 5], on);
        // Everybody is ready: the floor goes quiet, and gold rings run to the middle.
        if (hush) { const ring = (d * 0.55 + beat) % 2; glow.copy(dark).multiplyScalar(0.55).lerp(gold, ring < 0.6 ? 0.75 : 0); }
        for (const p of stand) { const q = Math.hypot(p.x - x, p.z - z); if (q < p.wide) glow.lerp(p.c, 1 - (q / p.wide) * 0.8); }
        if (blast >= 0) { const q = Math.abs(d - blast * 9); if (q < 1.1) glow.lerp(white, 1 - q / 1.1); }
        tiles.setColorAt(i, now[i].lerp(glow, blast >= 0 ? 0.7 : k));
      });
      tiles.instanceColor!.needsUpdate = true;
    };
  },
};
/** The step at the back of the dance floor: a half ring, and how high it is above the floor. */
export const RISER = { from: 2.75, to: 4.2, high: 0.5 };
/** Puts everything on its place. */
export function furnish(w: PartyPlanet, places: readonly Place[]): void { for (const p of places) BUILD[p](w); }
/** Where the camera stands at every place, on a wide screen and on a phone that is held upright. */
/** Close to one machine. All the games stand to the left of it and its own words below, and on an upright phone everything is below. */
export const MACHINE = { wide: { from: [-2.05, 1.95, 9.2], to: [-2.35, 0.95, 0], fov: 32 }, tall: { from: [0.2, 2.9, 15.5], to: [0, -1.25, 0], fov: 38 } } satisfies { wide: Shot; tall: Shot };
export const SHOTS: Record<Place, { wide: Shot; tall: Shot }> = {
  sign: { wide: { from: [0, 1.9, 25.5], to: [0, 2.35, 0], fov: 31 }, tall: { from: [0, 3.5, 47], to: [0, 3.2, 0], fov: 41 } },
  party: { wide: { from: [-2.2, 2.7, 12.2], to: [-1.9, 1.35, -1], fov: 34 }, tall: { from: [0, 3.4, 17], to: [0, 0.6, -1], fov: 40 } },
  war: { wide: { from: [-2.4, 2.8, 12], to: [-1.9, 1.2, -1], fov: 34 }, tall: { from: [0, 3.4, 16.5], to: [0, 0.5, -1], fov: 40 } },
  arcade: { wide: { from: [-2.4, 2.6, 12.4], to: [-2.1, 1.8, -1], fov: 34 }, tall: { from: [0, 3.2, 18.5], to: [0, 0.7, -1], fov: 40 } },
  ship: { wide: { from: [-2.4, 2.9, 12.8], to: [-1.9, 1.2, -1], fov: 34 }, tall: { from: [0, 3.6, 18.5], to: [0.45, 0.35, -1], fov: 40 } },
  mirror: { wide: { from: [2.0, 1.85, 7.0], to: [-0.12, 1.42, 0], fov: 32 }, tall: { from: [2.4, 2.1, 9.8], to: [-0.1, -0.05, 0], fov: 38 } },
  lobby: { wide: { from: [0, 5.0, 12.4], to: [0.25, 1.05, -0.9], fov: 34 }, tall: { from: [0, 6.6, 16.0], to: [0, 0.2, -0.4], fov: 38 } },
};

import * as THREE from "three";
import { software, solid, type Solid } from "../../../core/client/device.ts";
import { gunKind, type GunKind } from "../../../core/client/look.ts";
import { patch, rim } from "../../../core/client/shade.ts";
import { bevel, puck } from "./bits.ts";
import type { WeaponDef } from "../spec.ts";

/** How shiny a part is: rough and metal. */
const FEEL = { rubber: [0.85, 0], cloth: [0.95, 0], plastic: [0.42, 0], gloss: [0.2, 0], metal: [0.32, 0.75], paint: [0.12, 0] } as const;
type Feel = keyof typeof FEEL;
const M = new THREE.Matrix4(), N = new THREE.Matrix3(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), S = new THREE.Vector3(), V = new THREE.Vector3(), C = new THREE.Color();

/** Small parts that become one shape with one material. Every part has its own colour and shine. */
export class Parts {
  private at: number[] = []; private up: number[] = []; private rgb: number[] = []; private feel: number[] = [];
  add(g: THREE.BufferGeometry, feel: Feel, color: string, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1): this {
    const p = g.getAttribute("position"), n = g.getAttribute("normal"), e = g.getAttribute("edge"), ix = g.index, count = ix ? ix.count : p.count, f = FEEL[feel];
    M.compose(P.set(x, y, z), Q.setFromEuler(E.set(rx, ry, rz)), S.set(sx, sy, sz)); N.getNormalMatrix(M); C.set(color);
    for (let i = 0; i < count; i++) {
      const k = ix ? ix.getX(i) : i, worn = 1 + (e ? e.getX(k) * 0.35 : 0);
      V.fromBufferAttribute(p, k).applyMatrix4(M); this.at.push(V.x, V.y, V.z); V.fromBufferAttribute(n, k).applyMatrix3(N).normalize(); this.up.push(V.x, V.y, V.z); this.rgb.push(C.r * worn, C.g * worn, C.b * worn); this.feel.push(f[0], f[1]);
    }
    return this;
  }
  /** A tube through points. */
  tube(points: number[][], r: number, feel: Feel, color: string, parts = 14, sides = 8): this { return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...(p as [number, number, number])))), parts, r, sides), feel, color, 0, 0, 0); }
  geometry(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry();
    for (const [name, a, n] of [["position", this.at, 3], ["normal", this.up, 3], ["color", this.rgb, 3], ["feel", this.feel, 2]] as const) g.setAttribute(name, new THREE.Float32BufferAttribute(a, n));
    g.computeBoundingSphere(); this.at = []; this.up = []; this.rgb = []; this.feel = [];
    return g;
  }
}
const feel = (m: Solid): Solid => patch(m, { key: "parts", attributes: "attribute vec2 feel;", head: "varying vec2 vFeel;", vertex: "vFeel = feel;", rough: "roughnessFactor = vFeel.x;", normal: "metalnessFactor = vFeel.y;" });
/** For things that others see. */
export const PARTS = rim(feel(solid({ color: "#ffffff", vertexColors: true })), 0.5);

/** The view of whoever holds it: things close to the eye are drawn less wide than the world, and always in front of it. */
export const closeBy = { value: new THREE.Matrix4() };
export function close<T extends THREE.Material>(m: T): T {
  if (software) return m;
  const before = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { before.call(m, s, r); s.uniforms.closeBy = closeBy; s.vertexShader = s.vertexShader.replace("void main() {", "uniform mat4 closeBy;\nvoid main() {").replace("#include <project_vertex>", "#include <project_vertex>\ngl_Position = closeBy * mvPosition; gl_Position.z = gl_Position.z * .03 - gl_Position.w * .97;"); };
  m.customProgramCacheKey = () => `${key}|close`;
  return m;
}
export const CLOSE = close(feel(solid({ color: "#ffffff", vertexColors: true })));

const BALL = new THREE.SphereGeometry(1, 18, 12), HALF = new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), RING = (r: number, t: number, arc = 6.2832) => new THREE.TorusGeometry(r, t, 8, 18, arc);
const DARK = "#2a2f45", GREY = "#8d95ad", STEEL = "#c4cad8", BLACK = "#1b1e30", FLAT = Math.PI / 2;

export interface Marker { geometry: THREE.BufferGeometry; /** Where the paint comes out. */ tip: THREE.Vector3; /** Where the round thing with paint sits, and how big it is. */ hopper: THREE.Vector3; round: number; /** What you look along, and how high that is. */ sight: number; /** Where the other hand holds it. */ front: THREE.Vector3; /** Barrels that turn. */ spin?: THREE.BufferGeometry }

/** A paintball marker: forward is +z, the hand is at the middle. `color` is the weapon, `paint` whoever holds it. */
/** Which of the five it looks like. Only what you look through from far away is the long one. */
export const kindOf = (w: WeaponDef | undefined): GunKind => { const k = gunKind(w); return k === "sniper" && (w?.zoom ?? 1) < 2 ? (w!.fireRate >= 9 ? "minigun" : "blaster") : k; };
export function buildMarker(w: WeaponDef | undefined, paint: string, gold = false): Marker {
  if (w && w.look !== "gun") return buildTool(w, paint);
  const p = new Parts(), kind = kindOf(w), main = gold ? "#ffc62e" : (w?.color ?? "#ffffff"), dark = gold ? "#a8741c" : DARK, grey = gold ? "#ffe08a" : GREY, deep = `#${new THREE.Color(main).offsetHSL(0, 0.02, -0.14).getHexString()}`;
  // The grip with a trigger, and a tank of air behind it.
  const grip = () => {
    p.add(bevel(0.085, 0.27, 0.12, 0.03), "rubber", BLACK, 0, -0.08, -0.015, 0.22); for (let i = 0; i < 4; i++) p.add(bevel(0.092, 0.02, 0.1, 0.008), "rubber", "#343a55", 0, -0.02 - i * 0.045, -0.004 - i * 0.01, 0.22);
    p.add(RING(0.062, 0.011), "metal", dark, 0, -0.012, 0.105, 0, FLAT, 0, 1, 0.8, 1).add(bevel(0.016, 0.075, 0.022, 0.006), "metal", main, 0, -0.005, 0.09, -0.3);
  };
  const tank = (y: number, z: number, r: number, l: number, tilt: number) => {
    // `k` is how far along the tank, whose nose goes down when it tilts.
    const on = (k: number, wide: number, long: number, edge: number, sides: number) => p.add(puck(r * wide, long, edge, sides), "metal", STEEL, 0, y - Math.sin(tilt) * l * k, z + Math.cos(tilt) * l * k, FLAT + tilt);
    p.add(puck(r, l, r * 0.55, 22), "gloss", paint, 0, y, z, FLAT + tilt); on(0.2, 1.05, 0.035, 0.008, 22); on(0.53, 0.5, 0.09, 0.02, 14); on(-0.2, 1.05, 0.02, 0.006, 22);
  };
  const barrel = (y: number, z0: number, z1: number, r: number, x = 0) => {
    p.add(puck(r, z1 - z0 - 0.02, 0.008, 18), "metal", dark, x, y, (z0 + z1) / 2 + 0.01, FLAT).add(puck(r * 1.35, 0.1, 0.012, 18), "plastic", main, x, y, z0 + 0.05, FLAT).add(puck(r * 1.4, 0.09, 0.016, 18), "gloss", main, x, y, z1 - 0.03, FLAT).add(puck(r * 0.75, 0.02, 0.004, 14), "rubber", "#0c0e18", x, y, z1 + 0.012, FLAT);
    for (let z = z0 + 0.15; z < z1 - 0.1; z += 0.05) for (const s of [-1, 1]) p.add(puck(r * 0.24, 0.006, 0.001, 8), "rubber", "#0c0e18", x + s * r * 0.98, y + r * 0.12, z, 0, 0, FLAT);
  };
  const sights = (y: number, z0: number, z1: number, foot: number) => {
    for (const s of [-1, 1]) p.add(bevel(0.018, 0.055, 0.035, 0.005), "plastic", BLACK, s * 0.034, y - 0.022, z0).add(bevel(0.012, 0.012, 0.01, 0.002), "gloss", "#eafff0", s * 0.034, y - 0.006, z0 - 0.02);
    p.add(bevel(0.086, 0.018, 0.045, 0.005), "plastic", BLACK, 0, y - 0.052, z0).add(bevel(0.04, y - 0.055 - foot, 0.05, 0.006), "plastic", BLACK, 0, (y - 0.055 + foot) / 2, z0).add(bevel(0.016, y - foot - 0.012, 0.024, 0.004), "plastic", BLACK, 0, (y - 0.012 + foot) / 2, z1).add(BALL, "gloss", main, 0, y - 0.008, z1, 0, 0, 0, 0.0115, 0.0115, 0.0115);
  };
  const bolts = (list: number[][], r = 0.011) => { for (const [x, y, z] of list) for (const s of [-1, 1]) p.add(puck(r, 0.012, 0.003, 8), "metal", STEEL, s * x, y, z, 0, 0, FLAT); };
  const neck = (h: THREE.Vector3, y: number) => p.tube([[h.x * 0.2, y, h.z], [h.x * 0.7, y + (h.y - y) * 0.35, h.z], [h.x, h.y - 0.08, h.z]], 0.034, "plastic", BLACK, 8, 10);
  let tip = new THREE.Vector3(0, 0.13, 0.95), hopper = new THREE.Vector3(-0.15, 0.31, 0.12), round = 0.115, sight = 0.31, front = new THREE.Vector3(0, -0.03, 0.42), spin: THREE.BufferGeometry | undefined;
  switch (kind) {
    case "minigun": {
      // The Sprayer: a drum of paint on the side and a bundle of barrels that turns.
      grip(); p.add(puck(0.12, 0.42, 0.03, 26), "plastic", main, 0, 0.13, 0.13, FLAT).add(puck(0.128, 0.058, 0.012, 26), "metal", STEEL, 0, 0.13, 0.33, FLAT).add(puck(0.128, 0.06, 0.012, 26), "plastic", dark, 0, 0.13, -0.06, FLAT).add(puck(0.066, 0.02, 0.006, 22), "plastic", main, 0, 0.13, -0.09, FLAT);
      p.add(bevel(0.05, 0.05, 0.42, 0.016), "rubber", BLACK, 0, 0.3, 0.16).add(bevel(0.04, 0.09, 0.05, 0.012), "metal", dark, 0, 0.255, 0.33).add(bevel(0.04, 0.09, 0.05, 0.012), "metal", dark, 0, 0.255, 0);
      for (let i = 0; i < 6; i++) { const a = i * 1.047; p.add(bevel(0.03, 0.02, 0.28, 0.006), "plastic", deep, Math.cos(a) * 0.12, 0.13 + Math.sin(a) * 0.12, 0.13, 0, 0, a + FLAT); }
      p.tube([[-0.13, 0.02, 0.05], [-0.2, 0.09, 0.1], [-0.15, 0.17, 0.2], [-0.1, 0.16, 0.28]], 0.022, "rubber", BLACK).add(puck(0.045, 0.2, 0.02, 14), "rubber", BLACK, 0, -0.07, 0.36);
      const s = new Parts(); for (let i = 0; i < 6; i++) { const a = i * 1.047; s.add(puck(0.026, 0.56, 0.006, 12), "metal", dark, Math.cos(a) * 0.072, Math.sin(a) * 0.072, 0.63, FLAT); } for (const [z, c] of [[0.5, STEEL], [0.76, main]] as const) s.add(puck(0.107, 0.05, 0.012, 24), z > 0.6 ? "gloss" : "metal", c, 0, 0, z, FLAT); s.add(puck(0.05, 0.5, 0.01, 12), "metal", grey, 0, 0, 0.6, FLAT); spin = s.geometry();
      hopper.set(-0.21, -0.02, 0.08); round = 0.14; sight = 0.4; front.set(0, -0.05, 0.36); tip.set(0, 0.13, 0.95); sights(sight, -0.02, 0.32, 0.31); break;
    }
    case "sniper": {
      grip(); tank(-0.02, -0.3, 0.062, 0.34, 0.05); p.add(bevel(0.11, 0.15, 0.66, 0.035), "plastic", main, 0, 0.12, 0.14).add(bevel(0.116, 0.05, 0.5, 0.014), "plastic", deep, 0, 0.1, 0.15).add(bevel(0.07, 0.17, 0.09, 0.025), "rubber", BLACK, 0, 0.05, -0.5).add(bevel(0.05, 0.05, 0.3, 0.015), "plastic", dark, 0, 0.12, -0.32);
      barrel(0.13, 0.44, 1.24, 0.034); p.add(puck(0.05, 0.12, 0.014, 18), "metal", STEEL, 0, 0.13, 1.24, FLAT);
      // The scope.
      p.add(puck(0.042, 0.26, 0.008, 20), "metal", dark, 0, 0.31, 0.14, FLAT).add(puck(0.06, 0.09, 0.012, 22), "metal", dark, 0, 0.31, 0.3, FLAT, 0, 0).add(puck(0.052, 0.07, 0.012, 22), "metal", dark, 0, 0.31, -0.01, FLAT).add(puck(0.05, 0.012, 0.003, 20), "paint", "#5fd0ff", 0, 0.31, 0.345, FLAT).add(puck(0.022, 0.05, 0.008, 12), "metal", main, 0, 0.365, 0.15); for (const z of [0.06, 0.22]) p.add(bevel(0.05, 0.1, 0.04, 0.01), "metal", STEEL, 0, 0.235, z);
      for (const s of [-1, 1]) p.add(puck(0.011, 0.24, 0.003, 8), "metal", STEEL, s * 0.045, 0.0, 0.78, 0.5, 0, s * 0.32);
      hopper.set(-0.13, 0.22, 0.02); round = 0.085; neck(hopper, 0.16); sight = 0.31; front.set(0, 0.0, 0.42); p.add(bevel(0.075, 0.09, 0.26, 0.03), "rubber", BLACK, 0, 0.04, 0.42); bolts([[0.055, 0.15, 0.36], [0.055, 0.15, -0.1]]); tip.set(0, 0.13, 1.32); break;
    }
    case "shotgun": {
      grip(); p.add(bevel(0.19, 0.16, 0.44, 0.04), "plastic", main, 0, 0.12, 0.06).add(bevel(0.196, 0.05, 0.3, 0.012), "plastic", deep, 0, 0.1, 0.08).add(bevel(0.07, 0.12, 0.3, 0.03), "rubber", BLACK, 0, 0.05, -0.28, 0.12); for (const s of [-1, 1]) barrel(0.14, 0.26, 0.84, 0.046, s * 0.058);
      p.add(bevel(0.13, 0.08, 0.27, 0.03), "rubber", BLACK, 0, 0.055, 0.5); for (let i = 0; i < 5; i++) p.add(bevel(0.137, 0.05, 0.016, 0.005), "rubber", "#343a55", 0, 0.05, 0.41 + i * 0.045); p.add(bevel(0.24, 0.03, 0.05, 0.01), "metal", STEEL, 0, 0.14, 0.7);
      hopper.set(-0.17, 0.29, 0.04); round = 0.11; neck(hopper, 0.18); sight = 0.29; sights(sight, -0.06, 0.78, 0.19); front.set(0, 0.0, 0.5); bolts([[0.095, 0.16, 0.2], [0.095, 0.16, -0.08]]); tip.set(0, 0.14, 0.88); break;
    }
    case "launcher": {
      grip(); p.add(puck(0.115, 0.86, 0.02, 26), "plastic", main, 0, 0.17, 0.2, FLAT).add(puck(0.145, 0.12, 0.03, 26), "gloss", main, 0, 0.17, 0.66, FLAT).add(puck(0.1, 0.02, 0.004, 22), "rubber", "#0c0e18", 0, 0.17, 0.725, FLAT).add(puck(0.135, 0.1, 0.03, 26), "metal", STEEL, 0, 0.17, -0.22, FLAT); for (const z of [0.42, 0.1]) p.add(puck(0.122, 0.04, 0.01, 26), "metal", dark, 0, 0.17, z, FLAT); p.add(bevel(0.06, 0.05, 0.4, 0.015), "rubber", BLACK, 0, 0.3, 0.16).add(puck(0.04, 0.2, 0.02, 14), "rubber", BLACK, 0, -0.03, 0.4);
      p.add(puck(0.13, 0.14, 0.03, 24), "plastic", dark, 0, 0.0, 0.2, FLAT); for (let i = 0; i < 5; i++) { const a = i * 1.2566 - 0.94; p.add(BALL, "paint", paint, Math.cos(a) * 0.075, Math.sin(a) * 0.075, 0.27, 0, 0, 0, 0.036, 0.036, 0.03); }
      hopper.set(-0.17, 0.33, -0.02); round = 0.1; neck(hopper, 0.24); sight = 0.44; sights(sight, 0, 0.42, 0.32); front.set(0, -0.02, 0.4); tip.set(0, 0.17, 0.75); break;
    }
    default: {
      grip(); tank(-0.04, -0.27, 0.075, 0.36, 0.08); p.add(bevel(0.122, 0.12, 0.6, 0.04), "gloss", main, 0, 0.155, 0.14).add(bevel(0.112, 0.085, 0.52, 0.02), "plastic", "#343d63", 0, 0.075, 0.12).add(bevel(0.129, 0.018, 0.57, 0.006), "gloss", "#ffffff", 0, 0.115, 0.14);
      // Stripes in the colour of the paint, a window on the side and a plate with screws.
      for (let i = 0; i < 3; i++) p.add(bevel(0.127, 0.07, 0.026, 0.006), "gloss", i === 1 ? "#ffffff" : paint, 0, 0.162, 0.3 - i * 0.036, -0.5);
      p.add(bevel(0.128, 0.05, 0.13, 0.012), "metal", dark, 0, 0.165, 0.02).add(bevel(0.132, 0.026, 0.1, 0.008), "gloss", paint, 0, 0.165, 0.02).add(bevel(0.118, 0.05, 0.1, 0.012), "plastic", deep, 0, 0.075, -0.06).add(bevel(0.05, 0.04, 0.5, 0.012), "metal", dark, 0, 0.215, 0.15).add(puck(0.05, 0.06, 0.016, 18), "metal", STEEL, 0, 0.15, -0.18, FLAT).add(puck(0.036, 0.03, 0.01, 18), "plastic", dark, 0, 0.15, -0.215, FLAT);
      for (let i = 0; i < 4; i++) for (const s of [-1, 1]) p.add(bevel(0.012, 0.055, 0.02, 0.004), "rubber", BLACK, s * 0.06, 0.075, 0.17 + i * 0.04, 0.35); p.add(bevel(0.1, 0.045, 0.24, 0.015), "metal", dark, 0, 0.045, 0.3);
      barrel(0.14, 0.42, 0.9, 0.034); p.add(puck(0.036, 0.2, 0.018, 14), "rubber", BLACK, 0, -0.055, 0.4, 0.12).tube([[0.0, -0.06, -0.1], [0.05, -0.1, 0.06], [0.05, -0.03, 0.22], [0.0, 0.03, 0.28]], 0.012, "metal", STEEL);
      neck(hopper, 0.2); sights(sight, -0.08, 0.4, 0.23); bolts([[0.062, 0.18, 0.02], [0.062, 0.08, -0.1], [0.062, 0.18, 0.4]]); tip.set(0, 0.14, 0.93);
    }
  }
  // The hopper: a bowl with a lid. Whoever holds it sees the balls inside.
  p.add(BALL, "gloss", `#${new THREE.Color(paint).lerp(new THREE.Color("#20243a"), 0.62).getHexString()}`, hopper.x, hopper.y - round * 0.12, hopper.z, 0, 0, 0, round * 0.98, round * 0.72, round * 1.32).add(RING(round, round * 0.09), "plastic", dark, hopper.x, hopper.y + round * 0.02, hopper.z, FLAT, 0, 0, 1, 1.33, 1);
  return { geometry: p.geometry(), tip, hopper, round, sight, front, spin };
}

/** Where things are on a bow: how far forward the grip is, how high the arrow lies and how far next to it, where the string is at rest, and how far it can go back. */
export const BOW = { grip: 0.08, arrow: 0.1, side: 0.042, rest: -0.1, pull: 0.46, end: 0.62 } as const;
function bowFrame(p: Parts, main: string, paint: string): Parts {
  p.tube([[0, BOW.end, BOW.rest], [0, 0.5, 0.06], [0, 0.26, 0.13], [0, 0.0, BOW.grip], [0, -0.26, 0.13], [0, -0.5, 0.06], [0, -BOW.end, BOW.rest]], 0.026, "gloss", main, 34, 10).add(bevel(0.06, 0.24, 0.075, 0.02), "rubber", BLACK, 0, -0.03, BOW.grip);
  for (const s of [-1, 1]) p.add(BALL, "gloss", paint, 0, s * BOW.end, BOW.rest, 0, 0, 0, 0.034, 0.034, 0.034);
  return p;
}
/** Two straight pieces, from both ends to the hand. */
function bowString(p: Parts, z: number, draw: number): Parts {
  for (const s of [-1, 1]) { const y = s * BOW.end - BOW.arrow, l = Math.hypot(y, draw * BOW.pull); p.add(puck(0.007, l, 0.001, 6), "cloth", "#ffffff", 0, BOW.arrow + y / 2, z - (draw * BOW.pull) / 2, Math.atan2(draw * BOW.pull, y)); }
  return p;
}
/** A brush, dipped in paint. The string holds it at `z`. */
function bowArrow(p: Parts, paint: string, z: number, x = 0, y: number = BOW.arrow): Parts {
  p.add(puck(0.013, 0.76, 0.005, 10), "plastic", "#c98f55", x, y, z + 0.38, FLAT).add(puck(0.024, 0.08, 0.008, 12), "metal", STEEL, x, y, z + 0.78, FLAT).add(BALL, "paint", paint, x, y, z + 0.87, 0, 0, 0, 0.034, 0.034, 0.09);
  for (let i = 0; i < 3; i++) p.add(bevel(0.004, 0.05, 0.11, 0.001), "plastic", paint, x + Math.sin(i * 2.094) * 0.028, y + Math.cos(i * 2.094) * 0.028, z + 0.09, 0, 0, -i * 2.094);
  return p;
}
/** The parts of a bow that move. The string goes back over `BOW.pull`, times its scale, and the arrow starts at 0 where the string holds it. */
export const buildBow = (w: WeaponDef, paint: string): { frame: THREE.BufferGeometry; string: THREE.BufferGeometry; arrow: THREE.BufferGeometry } => ({ frame: bowFrame(new Parts(), w.color, paint).geometry(), string: bowString(new Parts(), 0, 1).geometry(), arrow: bowArrow(new Parts(), paint, 0, 0, 0).geometry() });

/** What is not a gun: a brush, a roller, a bow or a can. The hand holds it at the middle, just like a marker. */
function buildTool(w: WeaponDef, paint: string): Marker {
  const p = new Parts(), main = w.color, tip = new THREE.Vector3(0, 0.12, 0.9), front = new THREE.Vector3(0, -0.02, 0.34); let sight = 0.34;
  if (w.look === "brush") {
    p.add(puck(0.034, 0.95, 0.016, 14), "gloss", main, 0, 0.02, 0.12, FLAT).add(puck(0.037, 0.2, 0.014, 14), "rubber", BLACK, 0, 0.02, 0.02, FLAT).add(BALL, "gloss", main, 0, 0.02, -0.36, 0, 0, 0, 0.042, 0.042, 0.05);
    p.add(bevel(0.24, 0.1, 0.16, 0.025), "metal", STEEL, 0, 0.02, 0.66).add(bevel(0.25, 0.025, 0.03, 0.008), "metal", GREY, 0, 0.068, 0.64);
    for (let i = 0; i < 7; i++) p.add(bevel(0.036, 0.085, 0.24 + (i % 3) * 0.025, 0.012), "cloth", "#e9d3ae", (i - 3) * 0.033, 0.02, 0.84);
    for (let i = 0; i < 7; i++) p.add(BALL, "paint", paint, (i - 3) * 0.034, 0.02 - (i % 2) * 0.012, 0.97 + (i % 3) * 0.02, 0, 0, 0, 0.034, 0.056, 0.085);
    tip.set(0, 0.02, 1.05);
  } else if (w.look === "roller") {
    p.add(puck(0.036, 0.5, 0.014, 14), "rubber", BLACK, 0, 0.0, 0.05, FLAT).tube([[0, 0, 0.28], [0, 0, 0.5], [0.2, 0.0, 0.56], [0.24, 0.0, 0.7], [0.2, 0.0, 0.78]], 0.017, "metal", STEEL, 22);
    p.add(puck(0.1, 0.4, 0.025, 22), "cloth", main, 0, 0, 0.78, 0, 0, FLAT).add(puck(0.105, 0.33, 0.03, 22), "paint", paint, 0, 0, 0.78, 0, 0, FLAT);
    for (let i = 0; i < 4; i++) p.add(BALL, "paint", paint, -0.13 + i * 0.09, -0.11 - (i % 2) * 0.03, 0.78, 0, 0, 0, 0.018, 0.04 + (i % 3) * 0.012, 0.018);
    tip.set(0, 0, 0.9);
  } else if (w.look === "bow") {
    // One picture of all of it, with the string a bit back. Whoever holds it has the parts, see `Bow`.
    bowFrame(p, main, paint); bowString(p, BOW.rest, 0.3); bowArrow(p, paint, BOW.rest - 0.3 * BOW.pull);
    tip.set(0, 0.13, 0.8); front.set(0, 0.13, -0.16); sight = 0.24;
  } else {
    p.add(puck(0.19, 0.4, 0.02, 28), "metal", STEEL, 0, 0.12, 0.24).add(puck(0.194, 0.24, 0.006, 28), "gloss", main, 0, 0.11, 0.24).add(puck(0.196, 0.06, 0.004, 28), "gloss", "#ffffff", 0, 0.11, 0.24).add(RING(0.19, 0.014), "metal", GREY, 0, 0.325, 0.24, FLAT).add(puck(0.175, 0.03, 0.008, 26), "paint", paint, 0, 0.325, 0.24);
    p.add(RING(0.2, 0.011, 3.1416), "metal", GREY, 0, 0.3, 0.24, 0.25);
    for (let i = 0; i < 5; i++) { const a = i * 1.35 - 2.2, l = 0.07 + (i % 3) * 0.05; p.add(BALL, "paint", paint, Math.cos(a) * 0.192, 0.31 - l * 0.6, 0.24 + Math.sin(a) * 0.192, 0, 0, 0, 0.03, l, 0.03); }
    tip.set(0, 0.2, 0.5); front.set(-0.17, -0.02, 0.24); sight = 0.46;
  }
  return { geometry: p.geometry(), tip, hopper: new THREE.Vector3(), round: 0, sight, front };
}

/** A gloved hand around a pole that stands up at the middle, with the arm behind it. `side` is 1 for right. */
export function buildHand(side: number, glove: string, suit: string, arm: [number, number, number]): THREE.BufferGeometry {
  const p = new Parts(), pad = `#${new THREE.Color(glove).offsetHSL(0, 0, -0.1).getHexString()}`, dark = "#262b42", t = 0.027;
  for (let i = 0; i < 4; i++) { const y = 0.07 - i * 0.05, r = 0.066 - (i === 3 ? 0.006 : 0); p.add(RING(r, t - (i === 3 ? 0.004 : 0), 3.7), "cloth", dark, 0, y, 0.004, FLAT, 0, side > 0 ? -1.1 : 0.54).add(BALL, "cloth", dark, side * -0.045, y, 0.045 - (i % 2) * 0.006, 0, 0, 0, t, t, t).add(bevel(0.036, 0.034, 0.05, 0.012), "plastic", glove, side * 0.078, y + 0.002, 0.038, 0, side * 0.5); }
  p.add(BALL, "cloth", dark, side * 0.05, -0.005, -0.045, 0, 0, 0, 0.058, 0.108, 0.07).add(bevel(0.03, 0.15, 0.1, 0.014), "plastic", glove, side * 0.092, 0.0, -0.035, 0, side * 0.25).add(bevel(0.034, 0.05, 0.05, 0.012), "plastic", pad, side * 0.096, 0.01, -0.035, 0, side * 0.25);
  p.add(new THREE.CapsuleGeometry(0.029, 0.075, 6, 12), "cloth", dark, side * -0.055, 0.075, -0.012, 1.15, 0, side * 0.25).add(BALL, "plastic", glove, side * -0.066, 0.088, 0.03, 0, 0, 0, 0.026, 0.02, 0.032);
  // The arm goes from the wrist towards `arm`.
  const from = new THREE.Vector3(side * 0.045, -0.03, -0.09), to = new THREE.Vector3(...arm), way = to.clone().sub(from), l = way.length(), q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize()), e = new THREE.Euler().setFromQuaternion(q), near = Math.min(1, 0.8 / l), at = (k: number) => from.clone().addScaledVector(way, k * near);
  const ring = (k: number, r: number, h: number, feel_: Feel, c: string, r2 = r) => { const o = at(k); p.add(puck(r, h, Math.min(0.02, h * 0.3), 18, r2), feel_, c, o.x, o.y, o.z, e.x, e.y, e.z); };
  ring(0.06, 0.056, 0.1, "cloth", dark); ring(0.17, 0.078, 0.075, "plastic", glove, 0.07); ring((0.2 + 1 / near) / 2, 0.125 + (1 / near - 1) * 0.04, l * (1 - 0.2 * near), "cloth", suit, 0.074); ring(0.27, 0.088, 0.022, "cloth", "#ffffff", 0.086); ring(0.42, 0.108, 0.03, "cloth", pad);
  for (let i = 0; i < 3; i++) { const o = at(0.34 + i * 0.14); p.add(new THREE.TorusGeometry(0.094 + i * 0.013, 0.012, 6, 18), "cloth", suit, o.x, o.y, o.z, e.x + FLAT, e.y, e.z); }
  return p.geometry();
}
/** The tube of paint that goes into the hopper. */
export function buildPod(paint: string): THREE.BufferGeometry {
  const p = new Parts(); p.add(puck(0.05, 0.26, 0.02, 18), "gloss", paint, 0, 0, 0).add(puck(0.054, 0.03, 0.008, 18), "plastic", DARK, 0, -0.12, 0).add(puck(0.054, 0.024, 0.008, 18), "plastic", "#ffffff", 0, 0.12, 0).add(bevel(0.03, 0.02, 0.05, 0.006), "plastic", DARK, 0.05, 0.13, 0);
  return p.geometry();
}
export const shapesOf = { ball: BALL, half: HALF };

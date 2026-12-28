import * as THREE from "three";
import type { LoadDef } from "../spec.ts";
import { Many, Mold, glowing, paint } from "./shapes.ts";

/** What a load looks like at this moment. */
export interface LoadPose {
  /** Where its trailer is. */ at: THREE.Matrix4;
  /** How far it leans, how much of it is left, how awake it is (0 to 1, above 1 is panic), and seconds. */
  sway: number; left: number; mood: number; t: number;
}
interface Kit { parts: Many[]; put(p: LoadPose): void }
const M = new THREE.Matrix4(), N = new THREE.Matrix4(), O = new THREE.Matrix4();
/** The floor of a trailer, and the middle of the load on it. */
export const FLOOR = 1.32, MID = -4.6;
const lean = (k: number) => N.set(1, 0, 0, 0, 0, 1, 0, 0, 0, k, 1, 0, 0, 0, 0, 1);
const place = (p: LoadPose, x: number, y: number, z: number) => M.copy(p.at).multiply(O.makeTranslation(x, y, z));

/** A giraffe that lies down. The neck is a part of its own, because it stands up when it wakes. */
function giraffe(coat: string, spot: string, max: number, shiny = false): Kit {
  const look = paint(shiny ? { roughness: 0.2, metalness: 0.75, emissive: "#7a4a00" } : { roughness: 0.75 }), body = new Mold(), neck = new Mold();
  body.ball(coat, 0, 0.95, 0, 1, [1.75, 0.95, 0.95], 14);
  for (const [x, z] of [[1.1, 0.75], [1.1, -0.75], [-1, 0.8], [-1, -0.8]]) { body.tube(coat, x + 0.35, 0.28, z, 0.2, 1.7, "x", 8); body.ball(spot, x + 1.25, 0.28, z, 0.24, [1, 1, 1], 8); }
  for (const [x, y, z, r] of [[-0.9, 1.6, 0.35, 0.34], [0, 1.78, 0.3, 0.36], [0.8, 1.6, 0.42, 0.3], [-0.4, 1.7, -0.42, 0.36], [0.6, 1.72, -0.36, 0.32], [-1.3, 1.15, 0.55, 0.3], [-1.2, 1.2, -0.6, 0.3], [0.1, 1.05, 0.88, 0.32], [0.2, 1, -0.88, 0.34], [-0.7, 0.95, 0.86, 0.26], [0.95, 1.1, -0.74, 0.24]]) body.ball(spot, x, y, z, r, [1, 0.62, 1], 7);
  body.tube(coat, -1.95, 0.8, 0, 0.07, 0.9, "x", 6); body.ball(spot, -2.4, 0.8, 0, 0.17, [1, 1, 1], 7);
  // From the shoulder to the ears, straight up.
  neck.tube(coat, 0, 1.35, 0, 0.38, 2.9, "y", 10, 0.26);
  for (let i = 0; i < 5; i++) { const a = i * 2.4, r = 0.33 - i * 0.02; neck.ball(spot, Math.cos(a) * r, 0.35 + i * 0.5, Math.sin(a) * r, 0.17, [1, 1.2, 1], 6); }
  neck.box(spot, -0.28, 1.4, 0, 0.16, 2.6, 0.1, 0.03);
  neck.ball(coat, 0.28, 2.95, 0, 0.42, [1.35, 0.85, 0.85], 10); neck.ball("#f3dcae", 0.78, 2.82, 0, 0.27, [1.1, 0.8, 1], 8);
  for (const z of [0.2, -0.2]) { neck.tube(spot, 0.02, 3.42, z * 0.8, 0.045, 0.42, "y", 6); neck.ball(spot, 0.02, 3.65, z * 0.8, 0.095, [1, 1, 1], 7); neck.ball(coat, -0.05, 3.12, z * 2.4, 0.17, [0.5, 0.7, 1.4], 7); neck.ball("#1b1420", 0.52, 3.1, z * 1.55, 0.085, [1, 1, 0.7], 7); neck.ball("#6b4638", 1.02, 2.86, z * 0.45, 0.035, [1, 1, 1], 5); }
  const a = new Many(body.make(), look, max), b = new Many(neck.make(), look, max);
  return { parts: [a, b], put(p) {
    const panic = Math.max(0, p.mood - 1), up = panic > 0 ? 1 : p.mood * 0.55, breath = 1 + Math.sin(p.t * 1.6) * 0.025 * (1 - up);
    a.put(place(p, MID, FLOOR, 0).multiply(lean(p.sway * 0.18)).multiply(O.makeScale(1, breath, 1)));
    // Asleep it hangs over its own legs, forwards. Awake it stands straight up and swings around.
    const x = Math.PI / 2 - 0.2 - up * 1.35, wild = panic > 0 ? Math.sin(p.t * 17) * 0.4 : Math.sin(p.t * 1.6) * 0.03;
    b.put(place(p, MID + 1.15, FLOOR + 1.1, 0).multiply(lean(p.sway * 0.18)).multiply(O.makeRotationZ(-x + (panic > 0 ? Math.sin(p.t * 13) * 0.25 : 0))).multiply(N.makeRotationX(wild + p.sway * 0.25)));
  } };
}
/** Five rings that shear over each other. What falls off starts at the top. */
function jelly(color: string, max: number): Kit {
  const c = new THREE.Color(color), m = new Mold(), top = new Mold(), look = paint({ roughness: 0.12, metalness: 0, transparent: true, opacity: 0.86, emissive: new THREE.Color(color).multiplyScalar(0.18).getHex() });
  m.tube("#ffffff", 0, 0.32, 0, 1.25, 0.62, "y", 20, 1.14).ball("#ffffff", 0, 0.62, 0, 1.13, [1, 0.12, 1], 20);
  top.ball("#e8262f", 0, 0.24, 0, 0.3, [1, 1, 1], 12).tube("#4a7a35", 0.05, 0.62, 0, 0.03, 0.45, "y", 5).ball("#ffffff", 0, 0, 0, 0.5, [1, 0.35, 1], 12);
  const plate = new Many(new Mold().tube("#f4f0ff", 0, 0.05, 0, 1.45, 0.1, "y", 22).make(), paint(), max), rings = new Many(m.make(), look, max * 5), cherry = new Many(top.make(), paint({ roughness: 0.3 }), max), tint = new THREE.Color();
  return { parts: [plate, rings, cherry], put(p) {
    const n = Math.max(1, Math.round(p.left * 5)), shake = Math.sin(p.t * 9) * 0.012;
    plate.put(place(p, MID, FLOOR, 0));
    let z = 0, tilt = 0;
    for (let i = 0; i < n; i++) {
      const s = 1 - i * 0.1;
      tilt = (p.sway + shake * i) * 0.14 * i;
      rings.put(place(p, MID, FLOOR + 0.1 + i * 0.62, z).multiply(O.makeRotationX(tilt)).multiply(N.makeScale(s, 1, s)), tint.copy(c).offsetHSL(i * 0.025, 0, i * 0.03));
      z += (p.sway + shake) * 0.16 * (i + 1);
    }
    cherry.put(place(p, MID, FLOOR + 0.15 + n * 0.62, z).multiply(O.makeRotationX(tilt)));
  } };
}
function piano(color: string, max: number): Kit {
  const m = new Mold(), s = new THREE.Shape(), w = 1.25;
  s.moveTo(-1.6, -w); s.lineTo(0.9, -w); s.bezierCurveTo(1.7, -w, 1.9, -0.4, 1.2, 0); s.bezierCurveTo(0.6, 0.3, 0.4, 0.5, 0.2, 0.9); s.bezierCurveTo(0, w, -0.4, w, -1.6, w); s.closePath();
  const flat = (deep: number) => new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: 0.04, bevelThickness: 0.04, bevelSegments: 1, curveSegments: 8 }).rotateX(Math.PI / 2);
  m.add(flat(0.5), color, [0, 1.6, 0]);
  m.add(flat(0.06), color, [0, 2.5, -0.75], [0.62, 0, 0]);
  m.add(flat(0.05), "#b8863a", [0, 1.63, 0], [0, 0, 0], [0.92, 1, 0.92]);
  m.box("#f7f2e4", -1.78, 1.3, 0, 0.42, 0.12, 2.3, 0.02);
  for (let i = 0; i < 9; i++) if (i % 3 !== 2) m.box("#15121c", -1.72, 1.39, -1 + i * 0.25, 0.28, 0.09, 0.1, 0.01);
  for (const [x, z] of [[-1.3, 1], [-1.3, -1], [1, -0.8]]) { m.tube(color, x, 0.62, z, 0.1, 1.05, "y", 8, 0.15); m.ball("#d9a441", x, 0.1, z, 0.11, [1, 1, 1], 7); }
  m.box(color, 1.35, 2, -1.15, 0.05, 1, 0.05, 0.01);
  const a = new Many(m.make(), paint({ roughness: 0.18 }), max);
  return { parts: [a], put(p) { a.put(place(p, MID, FLOOR, 0).multiply(lean(p.sway * 0.1 + Math.sin(p.t * 5) * 0.004))); } };
}
function soup(color: string, max: number): Kit {
  const m = new Mold(), liquid = new Mold();
  // A pan as large as a car, with the lid ajar.
  m.tube("#c9ced8", 0, 0.95, 0, 1.28, 1.8, "y", 24).tube("#e9edf4", 0, 1.86, 0, 1.36, 0.12, "y", 24).tube("#8b91a0", 0, 0.12, 0, 1.3, 0.12, "y", 24).tube(color, 0, 1.05, 0, 1.3, 0.55, "y", 24);
  for (const z of [1.5, -1.5]) m.box("#33303c", 0, 1.35, z, 0.9, 0.18, 0.34, 0.06);
  liquid.tube(color, 0, 0, 0, 1.24, 0.12, "y", 24);
  for (let i = 0; i < 9; i++) liquid.ball(["#f7d55a", "#d8423c", "#7fae45"][i % 3], Math.cos(i * 2.4) * 0.3 * Math.sqrt(i), 0.07, Math.sin(i * 2.4) * 0.3 * Math.sqrt(i), 0.17, [1, 0.6, 1], 7);
  const a = new Many(m.make(), paint({ roughness: 0.25, metalness: 0.4 }), max), b = new Many(liquid.make(), paint({ roughness: 0.3 }), max);
  return { parts: [a, b], put(p) { a.put(place(p, MID, FLOOR, 0)); b.put(place(p, MID, FLOOR + 1.2 + p.left * 0.72, 0).multiply(O.makeRotationZ(p.sway * 0.42)).multiply(N.makeRotationX(Math.sin(p.t * 3) * 0.03))); } };
}
function wheel(color: string, max: number): Kit {
  const m = new Mold(), tyre = new THREE.TorusGeometry(1.75, 0.62, 10, 26);
  m.add(tyre, color).tube("#f2b632", 0, 0, 0, 1.25, 0.5, "z", 20).tube("#7a5a1c", 0, 0, 0, 0.42, 0.7, "z", 12);
  for (let i = 0; i < 26; i++) { const a = (i / 26) * Math.PI * 2; m.box(color, Math.cos(a) * 2.34, Math.sin(a) * 2.34, 0, 0.24, 0.3, 0.95, 0.05, [0, 0, a]); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.ball("#fff3cf", Math.cos(a) * 0.85, Math.sin(a) * 0.85, 0.26, 0.12, [1, 1, 0.5], 6); }
  const block = new Mold();
  for (const x of [1.7, -1.7]) block.box("#b07a45", x, 0.3, 0, 0.7, 0.6, 1.7, 0.08);
  const a = new Many(m.make(), paint({ roughness: 0.8 }), max), b = new Many(block.make(), paint({ roughness: 0.8 }), max);
  // It stands across the wind: it leans over, and rolls a bit between its blocks.
  return { parts: [a, b], put(p) { b.put(place(p, MID, FLOOR, 0)); a.put(place(p, MID, FLOOR + 0.1, 0).multiply(O.makeRotationX(p.sway * 0.26)).multiply(N.makeTranslation(0, 2.35, 0)).multiply(O.makeRotationZ(p.sway * 0.5))); } };
}
function rockets(color: string, max: number): Kit {
  const m = new Mold(), tips = new Mold();
  m.box("#a8703c", 0, 0.55, 0, 3.4, 1.1, 2.3, 0.08);
  for (const x of [-1.55, 1.55]) m.box("#7d4f28", x, 0.55, 0, 0.2, 1.16, 2.36, 0.04);
  m.box("#ffd34d", 0, 0.6, 1.16, 1.3, 0.7, 0.04, 0.02).box("#ffd34d", 0, 0.6, -1.16, 1.3, 0.7, 0.04, 0.02);
  const C = [color, "#ffd34d", "#4ea3ff", "#ffffff", "#7bd957"];
  for (let i = 0; i < 9; i++) { const x = -1.15 + (i % 3) * 1.15 + (i > 5 ? 0.2 : 0), z = -0.7 + Math.floor(i / 3) * 0.7, h = 1.5 + ((i * 7) % 5) * 0.14; m.tube(C[i % 5], x, h, z, 0.21, 1.1, "y", 10); m.tube(C[(i + 2) % 5], x, h + 0.78, z, 0.29, 0.5, "y", 10, 0.01); m.tube("#e8dcc4", x + 0.2, h - 0.5, z, 0.035, 1.3, "y", 5); }
  tips.ball("#ffe08a", 0, 0, 0, 0.09, [1, 1, 1], 6);
  const a = new Many(m.make(), paint({ roughness: 0.6 }), max), b = new Many(tips.make(), glowing(3), max * 2, false);
  return { parts: [a, b], put(p) { a.put(place(p, MID, FLOOR, 0)); for (let i = 0; i < 2; i++) if (p.left < 0.999 && Math.sin(p.t * 30 + i * 2) > -0.4) b.put(place(p, MID - 0.6 + i * 1.3, FLOOR + 1.2, i - 0.5)); } };
}
function crate(color: string, max: number): Kit {
  const m = new Mold().box(color, 0, 1, 0, 3.6, 2, 2.3, 0.1).box("#8a5a30", 0, 1, 1.17, 3.6, 0.25, 0.08, 0.02).box("#8a5a30", 0, 1, -1.17, 3.6, 0.25, 0.08, 0.02), a = new Many(m.make(), paint({ roughness: 0.8 }), max);
  return { parts: [a], put(p) { a.put(place(p, MID, FLOOR, 0).multiply(lean(p.sway * 0.1))); } };
}

/** All loads there are. */
export class Loads {
  readonly obj = new THREE.Group();
  private kits = new Map<string, Kit>();
  private made = "";
  /** Builds a shape for every kind of load in the settings. */
  set(defs: Record<string, LoadDef>, max = 40): void {
    const key = Object.entries(defs).map(([k, d]) => k + d.looks + d.loadColor).join();
    if (key === this.made) return;
    this.made = key;
    for (const k of this.kits.values()) for (const p of k.parts) { this.obj.remove(p.mesh); p.mesh.geometry.dispose(); p.mesh.dispose(); }
    this.kits.clear();
    for (const [id, d] of Object.entries(defs)) {
      const c = d.loadColor, kit = d.looks === "giraffe" ? giraffe(c, "#8a4f24", max) : d.looks === "gold" ? giraffe(c, "#ffe9a0", max, true) : d.looks === "jelly" ? jelly(c, max) : d.looks === "piano" ? piano(c, max) : d.looks === "soup" ? soup(c, max) : d.looks === "wheel" ? wheel(c, max) : d.looks === "rockets" ? rockets(c, max) : crate(c, max);
      this.kits.set(id, kit);
      for (const p of kit.parts) this.obj.add(p.mesh);
    }
  }
  put(kind: string, p: LoadPose): void { this.kits.get(kind)?.put(p); }
  end(): void { for (const k of this.kits.values()) for (const p of k.parts) p.end(); }
}

import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { fuse } from "../../../core/client/fuse.ts";
import { glowMat, split, toyMat, toys, type Dyes } from "../../../core/client/toys.ts";
import type { Unit } from "../finale.ts";
import type { Look } from "./art.ts";

/** The models of the map, made by art/models/war.py. Without them art.ts draws simple shapes. */
export const MODELS = toys("war");

/** Which planet belongs to which ground: what it gives, or just another one for each. */
const WORLDS: Record<string, string> = {
  "#f0b93a": "energy", "#8f7cf0": "minerals", "#4fc3a1": "science",
  "#e88f5a": "desert", "#7bc96f": "forest", "#5fb4d9": "ocean", "#c98adf": "shrooms", "#e6c15a": "cheese", "#e2788f": "candy", "#62c9b0": "ice", "#a9b86a": "rocks",
};
const R = 1.35, STILL = new THREE.Color("#6d7a96"), GOLD = new THREE.Color("#ffc21f");
const asleep = (c: THREE.Color) => { c.lerp(STILL, 0.85); };
const golden = (c: THREE.Color) => { const l = c.r * 0.3 + c.g * 0.59 + c.b * 0.11; c.copy(GOLD).multiplyScalar(0.45 + l * 1.1); };

/** A planet with everything that stands on it, or null when there are no models. */
export function planetModel(o: Look): { obj: THREE.Group; free: () => void } | null {
  if (!MODELS.ready) return null;
  const g = new THREE.Group(), off = o.grey || o.dark, put = (name: string, dyes: Dyes, x: number, y: number, z: number, turn: [number, number, number] = [0, 0, 0], size = 1, gold = false) => {
    const t = MODELS.get(name, dyes, off ? asleep : gold ? golden : undefined, off ? "asleep" : gold ? "gold" : "");
    if (t) for (const [geo, mat] of [[t.body, toyMat], [t.glow, glowMat]] as const) if (geo) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(...turn); m.scale.setScalar(size); g.add(m); }
  };
  put(WORLDS[o.ground] ?? "rocks", [], 0, 0, 0, [0, [0, 0.55, -0.5][o.seed % 3], 0], 1, o.gold);
  if (o.owner) { put("hoop", o.owner, 0, 0, 0); put("flag", o.owner, 0.95, 0.92, -0.12); }
  if (o.building) put(o.building + Math.max(1, Math.min(3, o.level)), o.owner || "#c3cbdc", -0.1, R * 1.04, 0, [0, 0, 0], 0.9 + o.level * 0.06);
  // A wonder is a ring around the planet, that grows one part at a time.
  for (let i = 0; i < o.wonder; i++) put("wonder", [], 0, 0, 0, [0, (i / 5) * Math.PI * 2, 0]);
  for (let i = 0; i < o.laws; i++) { const a = -0.85 - i * 0.9, h = 0.5; put("law", [], Math.sin(a) * Math.cos(h) * R, Math.sin(h) * R + 0.2, Math.cos(a) * Math.cos(h) * R, [-0.35, 0.1, 0.12]); }
  return { obj: g, free: fuse(g, () => false) };
}
/** The ship of a side on this map, or null when there are no models. */
export function homeModel(color: string, top: string, legs: string): { obj: THREE.Group; free: () => void } | null {
  const obj = MODELS.make("home", [top, color, legs]);
  return obj && { obj, free: () => {} };
}
/** A unit in two parts: one that takes the colour of its side, and the rest. */
export function unitModel(u: Unit): { dyed: THREE.BufferGeometry; rest: THREE.BufferGeometry; mat: THREE.MeshLambertMaterial } | null {
  const t = MODELS.get(u);
  if (!t?.body) return null;
  const [dyed, rest] = split(t.body);
  return { dyed, rest: t.glow ? mergeGeometries([rest, t.glow])! : rest, mat: new THREE.MeshLambertMaterial({ vertexColors: true, emissive: "#20263a" }) };
}

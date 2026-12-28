import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { software, solid } from "../../../core/client/device.ts";
import { dice } from "../../../core/client/nature.ts";
import { clock, patch } from "../../../core/client/shade.ts";
import type { Grid } from "../grid.ts";
import type { ThemeId } from "./themes.ts";

type Add = (x: number, y: number, z: number, size: number, turn?: number, tint?: string, lean?: number) => void;
/** Something small that belongs to a tile, and goes down with it. All of one kind is one draw call. */
export interface Decor {
  /** `s` is the number of the tile, 0..1: it also decides what the floor looks like there. */
  put(rnd: () => number, s: number, kind: Grid["kind"], add: Add): void;
  shape(): THREE.BufferGeometry; material(): THREE.Material; shadow?: boolean;
}

const paint = (g: THREE.BufferGeometry, color: (y: number, i: number) => THREE.Color): THREE.BufferGeometry => {
  const p = g.attributes.position, c = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i++) color(p.getY(i), i).toArray(c, i * 3);
  g.setAttribute("color", new THREE.BufferAttribute(c, 3)); return g;
};
/** Everything that is joined needs the same parts. */
const bare = (g: THREE.BufferGeometry) => { const n = g.index ? g.toNonIndexed() : g; for (const k of Object.keys(n.attributes)) if (!["position", "normal", "color"].includes(k)) n.deleteAttribute(k); return n; };
const join = (list: THREE.BufferGeometry[]) => mergeGeometries(list.map(bare))!;

/** A tuft of grass. The light falls on it as on the ground, so that it is soft. */
function tuft(low: string, high: string, blades = 8, tall = 1): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], rgb: number[] = [], rnd = dice(4), a = new THREE.Color(low), b = new THREE.Color(high), m = a.clone().lerp(b, 0.55);
  for (let i = 0; i < blades; i++) {
    const t = (i / blades) * 6.283 + rnd(), x = Math.cos(t), z = Math.sin(t), r = 0.05 + rnd() * 0.05, h = (0.22 + rnd() * 0.16) * tall, w = 0.034, o = 0.09 + rnd() * 0.1, p = (k: number, y: number, s: number) => [x * k - z * s, y, z * k + x * s];
    for (const [v, c] of [[p(r, 0, -w), a], [p(r, 0, w), a], [p(r + o * 0.4, h * 0.6, -w * 0.8), m], [p(r + o * 0.4, h * 0.6, -w * 0.8), m], [p(r, 0, w), a], [p(r + o * 0.4, h * 0.6, w * 0.8), m], [p(r + o * 0.4, h * 0.6, -w * 0.8), m], [p(r + o * 0.4, h * 0.6, w * 0.8), m], [p(r + o, h, 0), b]] as [number[], THREE.Color][]) { at.push(...v); up.push(x * 0.3, 0.95, z * 0.3); c.toArray(rgb, rgb.length); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  return g;
}
const sway = (o: THREE.MeshStandardMaterialParameters = {}) => patch(solid({ color: "#fff", vertexColors: true, roughness: 0.95, side: THREE.DoubleSide, ...o }), {
  key: "crumble-sway", uniforms: { time: clock }, head: "uniform float time;",
  move: "vec3 q = instanceMatrix[3].xyz; float b = sin(time * 1.6 + q.x * .55 + q.z * .4) * .6 + sin(time * 3.7 + q.x * 1.9) * .4; transformed.x += b * .22 * abs(transformed.y); transformed.z += b * .1 * abs(transformed.y);",
});
function flower(): THREE.BufferGeometry {
  const petals = Array.from({ length: 5 }, (_, i) => new THREE.CircleGeometry(0.05, 6).rotateX(-Math.PI / 2).translate(0.055, 0.27, 0).rotateY((i / 5) * 6.283)), white = new THREE.Color("#fff"), gold = new THREE.Color("#ffd13e"), green = new THREE.Color("#5fa84a");
  return join([...petals.map((g) => paint(g, () => white)), paint(new THREE.SphereGeometry(0.035, 6, 4).translate(0, 0.28, 0), () => gold), paint(new THREE.CylinderGeometry(0.01, 0.014, 0.26, 4).translate(0, 0.13, 0), () => green)]);
}
/** A root or a vine: a thin tube that wriggles down. */
function strand(top: string, end: string, leaves = false): THREE.BufferGeometry {
  const line = new THREE.CatmullRomCurve3([[0, 0.25, -0.08], [0.02, -0.15, 0.04], [0.1, -0.6, 0.06], [-0.04, -1.05, 0.02], [0.07, -1.5, 0.05], [0.0, -1.9, 0]].map(([x, y, z]) => new THREE.Vector3(x, y, z))), a = new THREE.Color(top), b = new THREE.Color(end), tube = new THREE.TubeGeometry(line, 14, 0.045, 5), p = tube.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const u = Math.min(1, Math.max(0, (0.25 - v.y) / 2.15)), c = line.getPoint(u); v.lerp(c, u * 0.75); p.setXYZ(i, v.x, v.y, v.z); }
  tube.computeVertexNormals();
  const parts = [paint(tube, (y) => a.clone().lerp(b, Math.min(1, Math.max(0, (0.25 - y) / 2.15))))];
  if (leaves) for (let i = 0; i < 9; i++) { const g = new THREE.SphereGeometry(0.1, 6, 4); g.scale(1, 0.45, 0.8); g.rotateY(i * 2.4); const c = line.getPoint(i / 9); g.translate(c.x + Math.cos(i * 2.4) * 0.09, c.y, c.z + Math.sin(i * 2.4) * 0.09); parts.push(paint(g, () => b.clone().offsetHSL(0, 0, (i % 3) * 0.04))); }
  return join(parts);
}
function spike(sides: number, h: number, r: number, top: string, end: string): THREE.BufferGeometry { const a = new THREE.Color(top), b = new THREE.Color(end); return paint(bare(new THREE.ConeGeometry(r, h, sides).rotateX(Math.PI).translate(0, -h / 2, 0)), (y) => a.clone().lerp(b, -y / h)); }
function stones(color: string): THREE.BufferGeometry {
  const c = new THREE.Color(color), g = join([[0, 0, 0.12], [0.17, 0.05, 0.07], [-0.08, 0.16, 0.055]].map(([x, z, r], i) => { const s = new THREE.IcosahedronGeometry(r, 0); s.scale(1, 0.65, 0.85); s.rotateY(i); s.translate(x, r * 0.3, z); return paint(s, () => c.clone().offsetHSL(0, 0, i * 0.03)); }));
  g.computeVertexNormals(); return g;
}
function lantern(): THREE.BufferGeometry {
  const glow = new THREE.Color("#ffb35a").multiplyScalar(1.6), dark = new THREE.Color("#3a1818"), ball = new THREE.SphereGeometry(0.17, 12, 8); ball.scale(1, 0.85, 1);
  return join([paint(ball, (y) => glow.clone().multiplyScalar(0.75 + 0.4 * Math.abs(Math.sin(y * 40)))), paint(new THREE.CylinderGeometry(0.09, 0.09, 0.05, 8).translate(0, 0.15, 0), () => dark), paint(new THREE.CylinderGeometry(0.08, 0.08, 0.05, 8).translate(0, -0.15, 0), () => dark), paint(new THREE.CylinderGeometry(0.008, 0.008, 0.3, 3).translate(0, 0.3, 0), () => dark), paint(new THREE.ConeGeometry(0.03, 0.16, 5).translate(0, -0.25, 0), () => new THREE.Color("#d8392f"))]);
}
const rock = (o: THREE.MeshStandardMaterialParameters = {}) => solid({ color: "#fff", vertexColors: true, roughness: 0.9, ...o });

/** Somewhere on the tile, `r` from the middle to the edge. */
const spot = (rnd: () => number, from: number, to: number): [number, number] => { const a = rnd() * 6.283, r = from + (to - from) * Math.sqrt(rnd()); return [Math.cos(a) * r, Math.sin(a) * r]; };
const rim = (rnd: () => number, kind: Grid["kind"], out: number): [number, number, number] => { const n = kind === "hex" ? 6 : 4, a = (Math.floor(rnd() * n) / n) * Math.PI * 2, r = (kind === "hex" ? 1 : 0.75) * out, s = (rnd() - 0.5) * (kind === "hex" ? 1 : 1.2); return [Math.cos(a) * r - Math.sin(a) * s, Math.sin(a) * r + Math.cos(a) * s, -a + Math.PI / 2]; };
const hang = (n: number, y: number, size: number, out = 0.96): Decor["put"] => (rnd, _s, kind, add) => { for (let i = Math.floor(rnd() * (n + 1)) * half; i > 0; i--) { const [x, z, a] = rim(rnd, kind, out); add(x, y - rnd() * 0.35, z, size * (0.6 + rnd() * 0.7), a); } };
const half = software ? 0 : 1;

export const DECOR: Record<ThemeId, Decor[]> = {
  meadow: [
    { put: (rnd, s, _k, add) => { const on = s <= 0.27, wild = (s * 7.31) % 1 > 0.62; for (let i = 0; i < (on ? 2 : wild ? 9 : 2) * half; i++) { const [x, z] = spot(rnd, on ? 0.86 : 0.1, 0.95); add(x, on ? -0.03 : 0, z, 0.75 + rnd() * 0.75, undefined, rnd() < 0.3 ? "#f3ffb8" : "#ffffff"); } }, shape: () => tuft("#4a8f42", "#a9cf66"), material: sway },
    { put: (rnd, s, _k, add) => { if (s > 0.62 && s < 0.86) for (let i = 0; i < 4 * half; i++) { const [x, z] = spot(rnd, 0.1, 0.8); add(x, 0, z, 0.8 + rnd() * 0.5, undefined, ["#ffffff", "#ff9ec4", "#ffe27a", "#c9b2ff"][Math.floor(s * 997) % 4]); } }, shape: flower, material: sway },
    { put: (rnd, _s, _k, add) => { if (rnd() < 0.25) { const [x, z] = spot(rnd, 0.6, 0.85); add(x, 0, z, 0.8 + rnd() * 0.5); } }, shape: () => stones("#c3b9a6"), material: rock },
    { put: hang(3, -0.55, 0.95), shape: () => strand("#7a5236", "#b48a5c"), material: sway },
    { put: (rnd, _s, kind, add) => { if (rnd() < 0.55 * half) { const [x, z, a] = rim(rnd, kind, 0.99); add(x, -0.18, z, 0.5 + rnd() * 0.6, a); } }, shape: () => strand("#4f8f3a", "#86c94e", true), material: sway },
  ],
  blossom: [
    { put: (rnd, _s, kind, add) => { if (rnd() < 0.5 * half) { const [x, z, a] = rim(rnd, kind, 1.01); add(x, -0.85, z, 0.9 + rnd() * 0.35, a); } }, shape: lantern, material: () => new THREE.MeshBasicMaterial({ vertexColors: true }) },
    { put: hang(2, -0.6, 0.9), shape: () => strand("#5e3a34", "#9a6a58"), material: sway },
    { put: (rnd, _s, kind, add) => { if (rnd() < 0.5 * half) { const [x, z, a] = rim(rnd, kind, 0.99); add(x, -0.2, z, 0.5 + rnd() * 0.6, a); } }, shape: () => strand("#8a4a5e", "#ff9cc4", true), material: sway },
  ],
  ice: [
    { put: hang(6, -0.2, 0.75, 0.97), shape: () => join([spike(6, 1.5, 0.12, "#dff4ff", "#8fdcff"), spike(6, 0.9, 0.09, "#dff4ff", "#8fdcff").translate(0.17, 0, 0.02), spike(5, 0.6, 0.07, "#dff4ff", "#8fdcff").translate(-0.15, 0, 0)]), material: () => rock({ roughness: 0.12, emissive: new THREE.Color("#0e4a70"), emissiveIntensity: 0.8 }) },
    { put: (rnd, s, _k, add) => { if (s < 0.24) for (let i = 0; i < 3; i++) { const [x, z] = spot(rnd, 0.68, 0.86); add(x, -0.02, z, 0.5 + rnd() * 0.5, undefined, "#ffffff", (rnd() - 0.5) * 0.7); } }, shape: () => { const g = bare(new THREE.ConeGeometry(0.09, 0.5, 5).translate(0, 0.2, 0)), a = new THREE.Color("#5fb8ff"), b = new THREE.Color("#e8fbff"); return paint(g, (y) => a.clone().lerp(b, y * 2)); }, material: () => rock({ roughness: 0.1, emissive: new THREE.Color("#1c7ab0"), emissiveIntensity: 0.7 }), shadow: true },
  ],
  lava: [
    { put: (rnd, _s, _k, add) => { if (rnd() < 0.35) { const [x, z] = spot(rnd, 0.55, 0.85); add(x, 0, z, 0.8 + rnd() * 0.7); } }, shape: () => stones("#5d4d56"), material: rock },
    { put: hang(3, -1.4, 1), shape: () => spike(5, 1.6, 0.13, "#5a3b3c", "#ff6a1a"), material: () => rock({ emissive: new THREE.Color("#ff4a08"), emissiveIntensity: 0.35 }) },
  ],
  ruins: [
    { put: (rnd, s, _k, add) => { if (s > 0.25 && s < 0.62) for (let i = 0; i < 3 * half; i++) { const [x, z] = spot(rnd, 0.6, 0.93); add(x, 0, z, 0.8 + rnd() * 0.6); } }, shape: () => tuft("#a07a3c", "#f0d98a", 7), material: sway },
    { put: (rnd, _s, _k, add) => { if (rnd() < 0.4) { const [x, z] = spot(rnd, 0.6, 0.85); add(x, 0, z, 0.9 + rnd() * 0.7); } }, shape: () => stones("#cfa36c"), material: rock },
    { put: hang(3, -0.55, 0.95), shape: () => strand("#8a6242", "#c79c68"), material: sway },
  ],
  city: [],
};

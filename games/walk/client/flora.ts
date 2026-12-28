import * as THREE from "three";
import { trees, type TreeColors, type TreeKind } from "../../../core/client/nature.ts";
import type { Entry } from "../spec.ts";
import { luck } from "./path.ts";

export interface Plant { geo: THREE.BufferGeometry; /** The same with a third of the leaves, for further away. */ low: THREE.BufferGeometry; mat: THREE.Material }
export interface Flora { /** Along the road and in rows. */ big: Plant[]; /** For the bank of the canal, or between the others. */ other: Plant[]; bush: Plant[]; /** Bushes in bloom. */ bloom: Plant[]; free(): void }

/** Takes the shapes out of the trees of the graphics kit, so that every piece of land can plant them again. */
function shapes(kind: TreeKind, colors: TreeColors, fine: number, seed: number, n = 2): Plant[] {
  const all = (f: number) => trees(kind, Array.from({ length: n }, (_, i) => ({ x: i, z: 0 })), colors, f, seed).children as THREE.InstancedMesh[], low = all(fine * 0.34);
  return all(fine).map((m, i) => { const p = { geo: m.geometry, low: low[i].geometry, mat: m.material as THREE.Material }; m.dispose(); low[i].dispose(); return p; });
}
/** A pollard willow: a thick bent trunk with a fist at the top, and a crown of thin branches. Nothing else says canal like this. */
function willow(like: Plant, seed: number, dark: string, light: string): Plant { return { geo: crown(seed, dark, light, 150, 1), low: crown(seed, dark, light, 48, 1.9), mat: like.mat }; }
function crown(seed: number, dark: string, light: string, n: number, thick: number): THREE.BufferGeometry {
  const at: number[] = [], up: number[] = [], col: number[] = [], leaf: number[] = [], index: number[] = [], bark = new THREE.Color("#6b5648"), c = new THREE.Color(), a0 = new THREE.Color(dark), b0 = new THREE.Color(light), sides = 9, rings = 7, high = 5.4;
  const lean = (luck(seed, 1) - 0.5) * 0.5;
  for (let i = 0; i <= rings; i++) { const u = i / rings, r = 0.42 - 0.12 * Math.sin(u * 2.6) + (i === rings ? -0.1 : 0) + (u > 0.75 ? 0.16 : 0) + 0.16 * Math.exp(-u * 9), y = u * 2.3 - 0.3; for (let k = 0; k < sides; k++) { const a = (k / sides) * 6.283, w = r * (0.86 + 0.28 * luck(k + seed * 7, 2 + (i % 3))), x = Math.cos(a), z = Math.sin(a), e = 0.6 + 0.5 * luck(k * 3 + i, 5); at.push(x * w + lean * u * u, y, z * w); up.push(x, i === rings ? 0.8 : 0.1, z); col.push(bark.r * e, bark.g * e, bark.b * e); leaf.push((y / high) * 0.3, 0); if (i) { const p = (i - 1) * sides + k, q = (i - 1) * sides + ((k + 1) % sides); index.push(p, p + sides, q, q, p + sides, q + sides); } } }
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996, out = 0.1 + 0.9 * Math.sqrt(luck(i + seed * 31, 6)), len = 1.7 + luck(i, 7) * 1.5, x = Math.cos(a), z = Math.sin(a), tx = -z, tz = x, w = (0.03 + luck(i, 8) * 0.03) * thick, r0 = 0.28, bend = out * 1.15, i0 = at.length / 3;
    c.copy(a0).lerp(b0, luck(i, 9) * 0.8 + out * 0.15);
    for (const [k, wide] of [[0, 0.7], [0.4, 1.8], [0.75, 2.6], [1, 0.2]]) for (const s of [-1, 1]) { const h = 1.95 + len * (k - 0.42 * out * k * k * 1.5), d = r0 + bend * (0.35 * k + 0.75 * k * k); at.push(x * d + tx * w * wide * s + lean, h, z * d + tz * w * wide * s); up.push(x * 0.7, 0.7, z * 0.7); const e = 0.55 + k * 0.6; col.push(c.r * e, c.g * e, c.b * e); leaf.push(h / high, k); }
    for (let k = 0; k < 3; k++) { const p = i0 + k * 2; index.push(p, p + 1, p + 2, p + 1, p + 3, p + 2); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setAttribute("leaf", new THREE.Float32BufferAttribute(leaf, 2)); g.setIndex(index); g.computeBoundingSphere();
  return g;
}

export function flora(L: Entry<"levels">, light: boolean): Flora {
  const fine = light ? 0.28 : 0.55, t = new THREE.Color(L.treeColor), by = (h: number, s: number, l: number) => `#${t.clone().offsetHSL(h, s, l).getHexString()}`, dark = by(0.01, 0.06, -0.1), sun = by(-0.06, 0.16, 0.13);
  const bush = shapes("bush", { dark, light: sun }, fine, 5, 1), far = { ...bush[0] };
  let big: Plant[], other: Plant[], bloom: Plant[];
  if (L.plants === "forest") { big = [...shapes("pine", { dark: "#173f3a", light: "#4d8a5c" }, light ? 0.5 : 0.85, 3), ...shapes("tall", { dark: "#6e4a1c", light: "#dca446", bark: "#d8cfc2" }, fine, 4, 1)]; other = shapes("round", { dark: "#4a3f1c", light: "#c98f3a" }, fine, 6); bloom = shapes("bush", { dark: "#24452c", light: "#6e8f3e", dots: "#d8503a" }, fine, 9, 1); }
  else if (L.plants === "coast") { big = shapes("round", { dark, light: sun, bark: "#8a7462" }, fine, 3); other = shapes("pine", { dark: "#2b4a40", light: "#7d9a5c" }, light ? 0.4 : 0.7, 8, 1); bloom = shapes("bush", { dark: "#4d5e3c", light: "#97a35c", dots: "#f2a0b4" }, fine, 9, 1); }
  else { big = [...shapes("tall", { dark: by(0.02, 0.1, -0.08), light: by(-0.07, 0.2, 0.16) }, fine, 3), ...shapes("round", { dark, light: sun }, fine, 4, 1)]; other = [willow(far, 1, "#5f6b36", "#c3b45c"), willow(far, 2, "#56683a", "#aeb05e")]; bloom = shapes("bush", { dark: "#4a2a5c", light: "#c06ad0", dots: "#e8a8f0" }, fine, 9, 1); }
  return { big, other, bush, bloom, free: () => { for (const p of [...big, ...other, ...bush, ...bloom]) { p.geo.dispose(); p.low.dispose(); } } };
}

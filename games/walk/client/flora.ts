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
/** Points, colours and corners of one plant, piece by piece. `leaf` is how much the wind moves a point, and where on its leaf it is. */
class Shape {
  at: number[] = []; up: number[] = []; col: number[] = []; leaf: number[] = []; index: number[] = [];
  point(x: number, y: number, z: number, nx: number, ny: number, nz: number, c: THREE.Color, e: number, wind: number, tip = 0): number { this.at.push(x, y, z); this.up.push(nx, ny, nz); this.col.push(c.r * e, c.g * e, c.b * e); this.leaf.push(wind, tip); return this.at.length / 3 - 1; }
  /** A branch or a trunk, from thick to thin through these points. */
  limb(line: [x: number, y: number, z: number, r: number][], sides: number, c: THREE.Color, seed: number, high: number): void {
    line.forEach(([x, y, z, r], i) => { for (let k = 0; k < sides; k++) { const a = (k / sides) * 6.283, w = r * (0.85 + 0.3 * luck(k + seed * 7, 2 + (i % 3))), nx = Math.cos(a), nz = Math.sin(a), p = this.point(x + nx * w, y, z + nz * w, nx, 0.15, nz, c, 0.55 + 0.5 * luck(k * 3 + i + seed, 5), Math.max(0, y / high) * 0.25); if (i) { const q = p - sides, k1 = (k + 1) % sides - k; this.index.push(q, p, q + k1, q + k1, p, p + k1); } } });
  }
  done(): THREE.BufferGeometry {
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(this.at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(this.up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3)); g.setAttribute("leaf", new THREE.Float32BufferAttribute(this.leaf, 2)); g.setIndex(this.index); g.computeBoundingSphere(); return g;
  }
}
const wave = (x: number, y: number, z: number) => Math.sin(x * 3.1 + Math.sin(z * 2.3) * 1.3) * 0.4 + Math.sin(y * 3.7 + x * 1.9) * 0.3 + Math.sin(z * 5.3 - y * 4.1 + x * 2.7) * 0.3;
type Lump = [x: number, y: number, z: number, wide: number, high: number];
/**
 * A tree with a crown of a few soft lumps, like people draw them: light on top, dark underneath and in between,
 * and loose leaves only around the edge. `round` is a tree with arms, `tall` a poplar.
 */
function leafy(kind: "round" | "tall", seed: number, dark: string, light: string, bark: string, fine: boolean): THREE.BufferGeometry {
  const S = new Shape(), a0 = new THREE.Color(dark), b0 = new THREE.Color(light), wood = new THREE.Color(bark), c = new THREE.Color(), L = (k: number) => luck(seed * 13 + k, 71), high = kind === "tall" ? 6.6 : 5, lumps: Lump[] = [];
  if (kind === "tall") for (let i = 0; i < 6; i++) { const u = i / 5, r = 0.4 + 0.46 * Math.sin((0.18 + u * 0.74) * Math.PI); lumps.push([Math.cos(i * 2.4 + seed) * 0.26 * (1 - u * 0.5), 1.45 + u * 4.3, Math.sin(i * 2.4 + seed) * 0.26 * (1 - u * 0.5), r, r * 1.4]); }
  else { lumps.push([0, 3.75, 0, 1.15, 0.95]); for (let i = 0; i < 6; i++) { const a = i * 1.047 + L(1), r = 0.72 + L(i + 2) * 0.34, d = 0.95 + L(i + 9) * 0.35; lumps.push([Math.cos(a) * d, 2.75 + (i % 2) * 0.55 + L(i + 16) * 0.3, Math.sin(a) * d, r, r * 0.8]); } }
  const mid = kind === "tall" ? 3.6 : 3.1, lean = (L(30) - 0.5) * 0.3;
  if (kind === "tall") S.limb([[0, -0.3, 0, 0.2], [0, 0.8, 0, 0.13], [0, 2.4, 0, 0.09]], 6, wood, seed, high);
  else { S.limb([[0, -0.3, 0, 0.34], [lean * 0.3, 0.3, 0, 0.2], [lean, 1.5, 0, 0.16], [lean, 2.3, 0, 0.14], [0, 3.2, 0, 0.05]], fine ? 8 : 5, wood, seed, high); if (fine) for (const i of [1, 3, 5]) { const [x, y, z] = lumps[i]; S.limb([[lean, 1.7, 0, 0.1], [x * 0.5, 2.3, z * 0.5, 0.075], [x * 0.9, y, z * 0.9, 0.03]], 5, wood, seed + i, high); } }
  const ball = new THREE.IcosahedronGeometry(1, fine ? 3 : 1), p = ball.attributes.position, n = p.count, seen = new Map<string, number>();
  for (const [q, [x, y, z, w, h]] of lumps.entries()) {
    seen.clear();
    for (let i = 0; i < n; i++) {
      const nx = p.getX(i), ny = p.getY(i), nz = p.getZ(i), key = `${nx.toFixed(3)} ${ny.toFixed(3)} ${nz.toFixed(3)}`; let at = seen.get(key);
      if (at === undefined) {
        const r = 1 + wave(nx * 1.6 + q * 3, ny * 1.6 + seed, nz * 1.6) * 0.17 + (fine ? wave(nx * 5 + q, ny * 5, nz * 5 + seed) * 0.07 : 0), X = x + nx * w * r, Y = y + (ny < 0 ? ny * 0.72 : ny) * h * r, Z = z + nz * w * r;
        // Dark where another lump is close, and at the bottom.
        let inside = 0; lumps.forEach(([lx, ly, lz, lw, lh], o) => { if (o !== q) inside = Math.max(inside, 1.25 - Math.hypot((X - lx) / lw, (Y - ly) / lh, (Z - lz) / lw)); });
        const sun = Math.max(0, Math.min(1, 0.36 + ny * 0.42 + ((Y - mid) / high) * 0.75 + wave(X * 2.2, Y * 2.2, Z * 2.2) * 0.13)); c.copy(a0).lerp(b0, sun);
        const ox = X / 2, oy = (Y - mid) / 2, oz = Z / 2; at = S.point(X, Y, Z, nx * 0.6 + ox * 0.5, ny * 0.6 + oy * 0.5 + 0.42, nz * 0.6 + oz * 0.5, c, Math.max(0.74, (0.95 + sun * 0.5) * (1 - Math.max(0, inside) * 0.5)), (Y / high) * 0.7, 0.4); seen.set(key, at);
      }
      S.index.push(at);
    }
    // Leaves that lie on it like shingles, and stick out a bit at the edge.
    const many = fine ? 74 : 26;
    for (let i = 0; i < many; i++) {
      const u = 1 - ((i + 0.5) / many) * 1.75, a = i * 2.39996 + q, k = Math.sqrt(Math.max(0, 1 - u * u)), nx = Math.cos(a) * k, nz = Math.sin(a) * k, r = 0.97 + L(i + q * 9) * 0.12, X = x + nx * w * r, Y = y + (u < 0 ? u * 0.72 : u) * h * r, Z = z + nz * w * r; if (lumps.some(([lx, ly, lz, lw, lh], o) => o !== q && Math.hypot((X - lx) / lw, (Y - ly) / lh, (Z - lz) / lw) < 0.9)) continue;
      const size = (0.13 + L(i + q * 3) * 0.09) * (fine ? 1 : 1.7), tx = -Math.sin(a), tz = Math.cos(a), sun = Math.max(0, Math.min(1, 0.36 + u * 0.4 + ((Y - mid) / high) * 0.75 + (L(i * 3 + q) - 0.5) * 0.3)), wind = (Y / high) * 0.8, ny = u + 0.42; c.copy(a0).lerp(b0, sun);
      // Down along the surface, and a bit away from it.
      const dx = nx * (u * 0.8 + 0.5), dy = -k - 0.1 + Math.max(0, u) * 0.2, dz = nz * (u * 0.8 + 0.5), e = 0.9 + sun * 0.5, bent = (L(i + 700) - 0.5) * 1.1, ax = tx + dx * bent, ay = dy * bent, az = tz + dz * bent;
      const i0 = S.point(X - dx * size * 0.7, Y - dy * size * 0.7, Z - dz * size * 0.7, nx, ny, nz, c, e * 0.85, wind, 0.1); S.point(X - ax * size * 0.62, Y - ay * size * 0.62, Z - az * size * 0.62, nx, ny, nz, c, e, wind, 0.4); S.point(X + ax * size * 0.62, Y + ay * size * 0.62, Z + az * size * 0.62, nx, ny, nz, c, e, wind, 0.4); S.point(X + dx * size * 1.2 + nx * size * 0.25, Y + dy * size * 1.2, Z + dz * size * 1.2 + nz * size * 0.25, nx, ny, nz, c, e * 1.12, wind, 1); S.index.push(i0, i0 + 1, i0 + 2, i0 + 1, i0 + 3, i0 + 2);
    }
  }
  ball.dispose(); return S.done();
}
const leafyPlant = (like: Plant, kind: "round" | "tall", seed: number, dark: string, light: string, bark = "#6b5648"): Plant => ({ geo: leafy(kind, seed, dark, light, bark, true), low: leafy(kind, seed, dark, light, bark, false), mat: like.mat });
/** A pollard willow: a thick bent trunk with a fist at the top, and thin twigs that stand up from it like hair. Nothing else says canal like this. */
function willow(like: Plant, seed: number, dark: string, light: string): Plant { return { geo: crown(seed, dark, light, 34, 1), low: crown(seed, dark, light, 16, 2), mat: like.mat }; }
function crown(seed: number, dark: string, light: string, n: number, thick: number): THREE.BufferGeometry {
  const S = new Shape(), bark = new THREE.Color("#6b5648"), c = new THREE.Color(), a0 = new THREE.Color(dark), b0 = new THREE.Color(light), high = 4.6, lean = (luck(seed, 1) - 0.5) * 0.6, L = (k: number) => luck(seed * 17 + k, 81);
  S.limb([[0, -0.3, 0, 0.5], [lean * 0.1, 0.2, 0, 0.34], [lean * 0.5, 1, 0, 0.3], [lean, 1.6, 0, 0.36], [lean, 1.95, 0, 0.52], [lean, 2.25, 0, 0.42], [lean, 2.42, 0, 0.12]], 9, bark, seed, high);
  for (let i = 0; i < 6; i++) { const a = i * 1.05 + L(i), x = lean + Math.cos(a) * 0.4, z = Math.sin(a) * 0.4; S.limb([[x, 1.85, z, 0.12], [x + Math.cos(a) * 0.1, 2.08, z + Math.sin(a) * 0.1, 0.17], [x + Math.cos(a) * 0.1, 2.3, z + Math.sin(a) * 0.1, 0.05]], 5, bark, seed + i, high); }
  for (let i = 0; i < n; i++) {
    const a = i * 2.39996 + seed, out = Math.sqrt((i + 0.5) / n), len = 1.5 + L(i + 20) * 0.9 - out * 0.25, X = Math.cos(a), Z = Math.sin(a), r0 = 0.12 + out * 0.34, w = 0.014 * thick, spot = (k: number): [number, number, number] => { const d = r0 + out * len * (0.5 * k + 0.22 * k * k); return [lean + X * d, 2.12 + len * k * (1 - out * 0.32) - out * 0.12, Z * d]; };
    c.copy(bark).lerp(b0, 0.45); let last = -1;
    for (const k of [0, 0.5, 1]) { const [x, y, z] = spot(k), p = S.point(x - Z * w * (1.3 - k), y, z + X * w * (1.3 - k), X, 0.4, Z, c, 0.75, (y / high) * 0.8, k * 0.5); S.point(x + Z * w * (1.3 - k), y, z - X * w * (1.3 - k), X, 0.4, Z, c, 0.75, (y / high) * 0.8, k * 0.5); if (last >= 0) S.index.push(last, last + 1, p, last + 1, p + 1, p); last = p; }
    const many = thick > 1 ? 7 : 15; for (let q = 0; q < many; q++) {
      const k = 0.16 + 0.86 * ((q + L(i * 9 + q)) / many), [x, y, z] = spot(k), b = L(i * 31 + q + 90) * 6.283, bx = Math.cos(b), bz = Math.sin(b), s = (0.11 + L(q + i) * 0.09) * (thick > 1 ? 1.7 : 1), sun = Math.min(1, 0.15 + k * 0.6 + L(i + q * 7) * 0.3); c.copy(a0).lerp(b0, sun);
      const p = S.point(x - bz * s * 0.22, y, z + bx * s * 0.22, bx * 0.6 + X * 0.4, 0.6, bz * 0.6 + Z * 0.4, c, 0.6 + k * 0.5, y / high, 0.2); S.point(x + bz * s * 0.22, y, z - bx * s * 0.22, bx * 0.6 + X * 0.4, 0.6, bz * 0.6 + Z * 0.4, c, 0.6 + k * 0.5, y / high, 0.2); S.point(x + bx * s, y + s * 0.75, z + bz * s, bx * 0.6 + X * 0.4, 0.6, bz * 0.6 + Z * 0.4, c, 0.75 + k * 0.5, y / high, 1); S.index.push(p, p + 1, p + 2);
    }
  }
  return S.done();
}

export function flora(L: Entry<"levels">, light: boolean): Flora {
  const fine = light ? 0.28 : 0.55, t = new THREE.Color(L.treeColor), by = (h: number, s: number, l: number) => `#${t.clone().offsetHSL(h, s, l).getHexString()}`, dark = by(0.01, 0.06, -0.1), sun = by(-0.06, 0.16, 0.13);
  const bush = shapes("bush", { dark, light: sun }, fine, 5, 1), far = { ...bush[0] };
  let big: Plant[], other: Plant[], bloom: Plant[];
  if (L.plants === "forest") { big = [...shapes("pine", { dark: "#173f3a", light: "#4d8a5c" }, light ? 0.5 : 0.85, 3), leafyPlant(far, "tall", 4, "#6e4a1c", "#e0a844", "#d8cfc2")]; other = [leafyPlant(far, "round", 6, "#5a3f1c", "#d0913a"), leafyPlant(far, "round", 7, "#5f3a1c", "#c97a35")]; bloom = shapes("bush", { dark: "#24452c", light: "#6e8f3e", dots: "#d8503a" }, fine, 9, 1); }
  else if (L.plants === "coast") { big = [leafyPlant(far, "round", 3, dark, sun, "#8a7462"), leafyPlant(far, "round", 5, dark, sun, "#8a7462")]; other = shapes("pine", { dark: "#2b4a40", light: "#7d9a5c" }, light ? 0.4 : 0.7, 8, 1); bloom = shapes("bush", { dark: "#4d5e3c", light: "#97a35c", dots: "#f2a0b4" }, fine, 9, 1); }
  else { big = [leafyPlant(far, "tall", 3, by(0.02, 0.1, -0.08), by(-0.07, 0.2, 0.14)), leafyPlant(far, "tall", 8, by(0.02, 0.1, -0.08), by(-0.06, 0.2, 0.14)), leafyPlant(far, "round", 4, dark, sun)]; other = [willow(far, 1, "#5f6b36", "#c3b45c"), willow(far, 2, "#56683a", "#aeb05e")]; bloom = shapes("bush", { dark: "#4a2a5c", light: "#c06ad0", dots: "#e8a8f0" }, fine, 9, 1); }
  return { big, other, bush, bloom, free: () => { for (const p of new Set([...big, ...other, ...bush, ...bloom])) { p.geo.dispose(); p.low.dispose(); } } };
}

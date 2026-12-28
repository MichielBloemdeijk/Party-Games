import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { GRID, POST, SIDES } from "../deck.ts";
import { C, H, partOf } from "../parts.ts";
import { PAINT, ROOF } from "../pieces.ts";
import { bowOf } from "../bridge.ts";
import type { Room } from "../schema.ts";
import type { Fab } from "./craft.ts";
import { ball, box, clear, cone, cyl, fab, fine, fuse, glow, group, mat, melt, mesh, random, ring, rock, sign, solidMesh } from "./kit.ts";
import type { Around, Live } from "./pieces.ts";
import { THEME_DECOR } from "./themes.ts";
import { TOY_DECOR, TOY_TINT } from "./toys.ts";

const TINT: Record<string, string> = {
  bathtub: "#7fb9d6", chair: "#e3b968", toilet: "#86c7a6", rocket: "#e08a63", fan: "#7fa6d8", plank: "#e6c98e", crate: "#7dbb8a", trampoline: "#b391d6", anchor: "#7f95b8", plunger: "#e39191",
  balloon: "#86c9ea", shed: "#d2a763", disco: "#5a48a0", sheep: "#a9c978", blower: "#e8b860", fishtank: "#5fb4dc", bottle: "#dc9a6c", piano: "#cf8f74", coop: "#e6c961", phonebox: "#e08d80", booth: "#a193d2", cannon: "#e29a5a", gnome: "#9bc777", washer: "#8cc3d2", copier: "#a5afc0", bridge: "#4f6d9e", ...TOY_TINT,
};
/** Rooms with a wooden floor, the others have tiles. */
const WOOD = new Set(["plank", "shed", "chair", "crate", "coop", "piano", "cannon", "cuckoo"]);
/** Rooms without windows, so with whole walls for stickers. */
export const BLIND = new Set(["plank", "disco"]);
export const colorOfRoom = (r: Pick<Room, "part" | "color">): string => PAINT[r.color] || TINT[r.part] || TINT.plank;
export type Has = (x: number, y: number) => boolean;
export interface Shell { obj: THREE.Group; still: THREE.Mesh[]; /** Windows and domes. */ glass: THREE.Mesh[]; does: Live[]; /** The skin, which only shades itself while you look at it from outside. */ skin: THREE.Mesh[] }

const CREAM = "#f1ead9", BRASS = "#d9a441", OAK = "#a9713c", DARK = "#2f3550";
const kept = new Map<string, THREE.Material>();
/** The same material every time, because a room has hundreds of small things. */
export const of = (color: string, kind: Fab): THREE.Material => { const k = color + kind; let m = kept.get(k); if (!m) { kept.set(k, (m = fab(color, kind))); m.userData.keep = true; } return m; };
/** Darker, lighter, stronger or paler. */
export const tone = (c: string, light: number, strong = 1): string => { const h = { h: 0, s: 0, l: 0 }; new THREE.Color(c).getHSL(h, THREE.SRGBColorSpace); return `#${new THREE.Color().setHSL(h.h, Math.min(1, h.s * strong), Math.max(0.03, Math.min(0.97, h.l * light)), THREE.SRGBColorSpace).getHexString()}`; };

// ---------------------------------------------------------------- the tools of the carpenter

const rect = (w: number, h: number, r: number, x = 0, y = 0): THREE.Shape => {
  const s = new THREE.Shape(), a = x - w / 2, b = y - h / 2;
  if (r < 0.002) return s.moveTo(a, b).lineTo(a + w, b).lineTo(a + w, b + h).lineTo(a, b + h).closePath() as THREE.Shape;
  s.moveTo(a + r, b).lineTo(a + w - r, b).absarc(a + w - r, b + r, r, -Math.PI / 2, 0, false).lineTo(a + w, b + h - r).absarc(a + w - r, b + h - r, r, 0, Math.PI / 2, false).lineTo(a + r, b + h).absarc(a + r, b + h - r, r, Math.PI / 2, Math.PI, false).lineTo(a, b + r).absarc(a + r, b + r, r, Math.PI, Math.PI * 1.5, false);
  return s;
};
const round = (s: THREE.Shape, y: number, r: number, x = 0) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); s.holes.push(h); return s; };
/** Something flat with soft edges, from z = 0 towards you. */
export const pad = (s: THREE.Shape, depth: number, soft = 0.012, steps = 1, curve = 10): THREE.BufferGeometry => new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, depth - soft), bevelEnabled: true, bevelSize: soft, bevelOffset: -soft, bevelThickness: soft, bevelSegments: fine.k < 1 ? Math.ceil(steps / 2) : steps, curveSegments: Math.max(1, Math.round(curve * fine.k)) });
export const board = (w: number, h: number, d: number, soft = 0.012, r = 0.004): THREE.BufferGeometry => pad(rect(w, h, r), d, soft, 1, 2);
const inks = new Map<string, THREE.Material>();
/** The same material every time, for a shape with colours of its own. */
const inked = (kind: Fab): THREE.Material => { let m = inks.get(kind); if (!m) { inks.set(kind, (m = fab("#ffffff", kind, { vertexColors: true }))); m.userData.keep = true; } return m; };
const lin = new THREE.Color(), lin2 = new THREE.Color();
/**
 * Thread through cloth: short round stitches along a line, a little askew. Both ends go down into a hole, and the cloth around it is pulled in.
 * `bed` is the colour of the cloth. Where `may` says no there is no cloth, so no stitch either.
 */
export function stitches(at: (t: number) => [number, number], long: number, z: number, color: string, bed: string, kind: Fab = "felt", wide = 0.0065, may?: (x: number, y: number) => boolean): THREE.Object3D {
  const pitch = wide * 14, n = Math.max(3, Math.round(long / pitch)), g = new THREE.Group();
  if (fine.k < 0.5) return g;
  const P: number[] = [], N: number[] = [], K: number[] = [], P2: number[] = [], N2: number[] = [], K2: number[] = [], S = fine.k < 1 ? 2 : 4, R = fine.k < 1 ? 2 : 3, rnd = random(Math.round(long * 97) + n);
  for (let i = 0; i < n; i++) {
    const [x, y] = at((i + 0.18) / n), [u, v] = at((i + 0.82) / n), l = Math.hypot(u - x, v - y) || 1, mx = (x + u) / 2, my = (y + v) / 2, slant = 0.14 + (rnd() - 0.5) * 0.16, half = (l / 2) * (0.92 + rnd() * 0.14);
    if (l < pitch * 0.3 || l > pitch * 0.9 || (may && !may(mx, my))) continue;
    const c = Math.cos(slant), s = Math.sin(slant), dx = ((u - x) * c - (v - y) * s) / l, dy = ((u - x) * s + (v - y) * c) / l;
    lin.set(color).multiplyScalar(0.86 + rnd() * 0.24);
    /** A point on the thread: how far along, and how far round. */
    const pt = (a: number, b: number): [number[], number[]] => { const t = -1 + (2 * a) / S, q = (b / R) * Math.PI, thick = wide * (0.72 + 0.28 * Math.sqrt(1 - t * t * 0.9)), up = wide * 1.05 * (1 - t ** 4) - wide * 0.75, cq = Math.cos(q), sq = Math.sin(q), tilt = t * t * t * 0.75; return [[mx + dx * t * half - dy * cq * thick, my + dy * t * half + dx * cq * thick, z + up + sq * thick * 0.85], [-dy * cq + dx * tilt * sq, dx * cq + dy * tilt * sq, sq]]; };
    for (let a = 0; a < S; a++) for (let b = 0; b < R; b++) { const q = [pt(a, b), pt(a + 1, b), pt(a, b + 1), pt(a + 1, b + 1)]; for (const k of [0, 2, 1, 1, 2, 3]) { P.push(...q[k][0]); N.push(...q[k][1]); const e = Math.abs(-1 + (2 * (a + (k % 2))) / S), d = e > 0.99 ? 0.45 : 1; K.push(lin.r * d, lin.g * d, lin.b * d); } }
    // The cloth is darker where it is pulled down, and as light as ever at the edge.
    lin2.set(bed);
    const M = fine.k < 1 ? 5 : 8, spot = (q: number, r: number): number[] => { const a = Math.cos(q) * (half + wide * 2.6) * r, b = Math.sin(q) * wide * 3.6 * r; return [mx + dx * a - dy * b, my + dy * a + dx * b, z + 0.0024]; };
    for (let k = 0; k < M; k++) { const q = (k / M) * 6.2832, q2 = ((k + 1) / M) * 6.2832; for (const [w, r] of [[0, 0], [q, 1], [q2, 1]]) { P2.push(...spot(w, r)); const sl = r ? 0.0 : 0; N2.push(sl, sl, 1); const d = r ? 1 : 0.34; K2.push(lin2.r * d, lin2.g * d, lin2.b * d); } }
  }
  if (!P.length) return g;
  const made = (p: number[], nn: number[], k: number[]) => { const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); o.setAttribute("normal", new THREE.Float32BufferAttribute(nn, 3)); o.setAttribute("color", new THREE.Float32BufferAttribute(k, 3)); return o; };
  g.add(mesh(made(P, N, K), inked("cloth")), mesh(made(P2, N2, K2), inked(kind)));
  return g;
}
export const around = (w: number, h: number, x = 0, y = 0) => (t: number): [number, number] => { const l = 2 * (w + h), d = t * l; return d < w ? [x - w / 2 + d, y - h / 2] : d < w + h ? [x + w / 2, y - h / 2 + d - w] : d < 2 * w + h ? [x + w / 2 - (d - w - h), y + h / 2] : [x - w / 2, y + h / 2 - (d - 2 * w - h)]; };
const screws = new Map<string, THREE.BufferGeometry>();
/** A round flat head with a slot that is cut out of it. */
function head(color: string): THREE.BufferGeometry {
  const key = color + fine.k; let g = screws.get(key);
  if (g) return g;
  const R = 0.026, T = 0.0205, h = 0.011, w = 0.0036, deep = 0.0055, n = fine.k < 1 ? 6 : 10, P: number[] = [], N: number[] = [], K: number[] = [], c = new THREE.Color(color), k = new THREE.Color(color).multiplyScalar(0.16);
  const tri = (a: number[], b: number[], d: number[], q: THREE.Color, na?: number[], nb?: number[], nd?: number[]) => { P.push(...a, ...b, ...d); const u = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]).cross(new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2])).normalize().toArray(); N.push(...(na ?? u), ...(nb ?? u), ...(nd ?? u)); for (let i = 0; i < 3; i++) K.push(q.r, q.g, q.b); };
  for (let i = 0; i < n; i++) {
    const a = (i / n) * 6.28319, b = ((i + 1) / n) * 6.28319, A = [Math.cos(a), Math.sin(a)], B = [Math.cos(b), Math.sin(b)];
    tri([A[0] * R, A[1] * R, -0.002], [B[0] * R, B[1] * R, -0.002], [B[0] * T, B[1] * T, h], c, [A[0], A[1], 0.3], [B[0], B[1], 0.3], [B[0] * 0.5, B[1] * 0.5, 0.86]);
    tri([A[0] * R, A[1] * R, -0.002], [B[0] * T, B[1] * T, h], [A[0] * T, A[1] * T, h], c, [A[0], A[1], 0.3], [B[0] * 0.5, B[1] * 0.5, 0.86], [A[0] * 0.5, A[1] * 0.5, 0.86]);
  }
  const x = Math.sqrt(T * T - w * w), m = Math.ceil(n / 2), arc = Array.from({ length: m + 1 }, (_, i) => { const q = Math.asin(w / T) + (i / m) * (Math.PI - 2 * Math.asin(w / T)); return [Math.cos(q) * T, Math.sin(q) * T]; });
  for (const s of [1, -1]) {
    for (let i = 1; i < m; i++) tri([s * arc[0][0], s * arc[0][1], h], [s * arc[i][0], s * arc[i][1], h], [s * arc[i + 1][0], s * arc[i + 1][1], h], c);
    tri([s * x, s * w, h], [-s * x, s * w, h], [-s * x, s * w, h - deep], k); tri([s * x, s * w, h], [-s * x, s * w, h - deep], [s * x, s * w, h - deep], k);
  }
  tri([-x, -w, h - deep], [x, -w, h - deep], [x, w, h - deep], k); tri([-x, -w, h - deep], [x, w, h - deep], [-x, w, h - deep], k);
  g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(N, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(K, 3)); g.userData.keep = true;
  screws.set(key, g); return g;
}
/** A screw with its slot, on a wall that looks towards you. From far away nobody sees it. */
export function screw(x: number, y: number, z: number, k = 1, color = BRASS): THREE.Object3D[] { return fine.k < 0.5 ? [new THREE.Object3D()] : [mesh(head(color), inked("metal"), [x, y, z], [0, 0, x * 7.3 + y * 3.1], k)]; }

/** Every player has a ship of their own shape: how it is painted, its nose and its fins. It comes from their name, so it always stays the same. */
export const LIVERY = { paint: 0, nose: 0, fins: 0, key: "000" };
export function wear(name: string): string {
  let h = 2166136261; for (const c of name) h = Math.imul(h ^ c.codePointAt(0)!, 16777619); h = (h ^ (h >>> 13)) >>> 0;
  LIVERY.paint = h % 4; LIVERY.nose = (h >>> 4) % 4; LIVERY.fins = (h >>> 9) % 3; return (LIVERY.key = `${LIVERY.paint}${LIVERY.nose}${LIVERY.fins}`);
}
/** The colours of the outside: the walls, the edge of the roof, the round belly, and the thin line along it. */
const paint = (color: string): { wall: THREE.Material; brow: THREE.Material; keel: THREE.Material; belt: THREE.Material } => {
  const cream = of(CREAM, "hull"), own = of(color, "hull"), deep = of(tone(color, 0.62), "hull"), hot = of(accent(color), "hull");
  return [{ wall: cream, brow: own, keel: own, belt: own }, { wall: own, brow: cream, keel: deep, belt: cream }, { wall: cream, brow: hot, keel: own, belt: hot }, { wall: own, brow: hot, keel: cream, belt: hot }][LIVERY.paint];
};
/** How the skin of the ship bulges: how far out, and how high. Below, all rooms run into one round belly, like the bottom of a boat. */
const KEEL: [number, number][] = [[-1.2, -1.62], [-1.0, -1.58], [-0.72, -1.42], [-0.42, -1.12], [-0.12, -0.74], [0.08, -0.4], [0.18, -0.12], [0.21, 0.06], [0.2, 0.16]];
/** The second colour of a ship: always one that stands out next to its own. */
export const accent = (c: string): string => { const h = { h: 0, s: 0, l: 0 }; new THREE.Color(c).getHSL(h, THREE.SRGBColorSpace); return h.s < 0.12 || (h.h > 0.07 && h.h < 0.24) ? "#e2483a" : h.h <= 0.07 || h.h > 0.93 ? "#2f56a8" : h.h > 0.7 ? "#ffc23d" : "#ff7a3a"; };
const BROW: [number, number][] = [[0.2, 2.36], [0.2, 2.5], [0.17, 2.68], [0.09, 2.83], [-0.03, 2.92], [-0.2, 2.955], [-0.42, 2.96]];
const BAND = (y: number, h: number, o = 0.2): [number, number][] => [[o - 0.02, y - h], [o + 0.035, y - h * 0.8], [o + 0.05, y - h * 0.3], [o + 0.05, y + h * 0.3], [o + 0.035, y + h * 0.8], [o - 0.02, y + h]];
const OUT = 0.2, BENT = 0.45;
/** Draws a line of the skin along a wall, or around the corner next to it. The wall looks to +z, so outside is -z. */
function sweep(line: readonly [number, number][], from: number, to: number, corner = 0, cut: readonly [number, number] = [0, 0]): THREE.BufferGeometry {
  const n = line.length, m = corner ? 7 : 2, pos: number[] = [], nor: number[] = [], ix: number[] = [];
  for (let i = 0; i < n; i++) {
    const a = line[Math.max(0, i - 1)], b = line[Math.min(n - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, no = (b[1] - a[1]) / l, ny = -(b[0] - a[0]) / l, [o, y] = line[i];
    for (let j = 0; j < m; j++) {
      if (corner) { const q = (j / (m - 1)) * Math.PI / 2, s = Math.sin(q), c = Math.cos(q), r = Math.max(0, BENT + o); pos.push(corner * (C / 2 - BENT + s * r), y, BENT - c * r); nor.push(corner * s * no, ny, -c * no); }
      else { const d = Math.max(0, -o - BENT); pos.push(j ? to - d * cut[1] : from + d * cut[0], y, -o); nor.push(0, ny, -no); }
    }
  }
  const flip = corner > 0;
  for (let i = 0; i + 1 < n; i++) for (let j = 0; j + 1 < m; j++) { const a = i * m + j, b = a + 1, c = a + m, d = c + 1; if (flip || !corner) ix.push(a, c, b, b, c, d); else ix.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
  return g;
}

// ---------------------------------------------------------------- walls

/** How a theme makes the walls, the floor and the ceiling. Without one, a room looks like what it is for. */
export interface Style { upper: Fab; lower: "boards" | "rivets" | "blocks" | "tiles" | "bamboo" | "mirror"; floor: "wood" | "cork" | "check" | "grate" | "flags" | "grass" | "glow"; up: string; low: string; trim: string; trimFab: Fab; lamp: string }
export const THEME: Record<number, (tint: string) => Style> = {
  1: () => ({ upper: "painted", lower: "tiles", floor: "check", up: "#8fd9cf", low: "#e8574f", trim: "#dfe6ee", trimFab: "metal", lamp: "#ffd9a0" }),
  2: () => ({ upper: "hull", lower: "rivets", floor: "grate", up: "#5f8f8a", low: "#3f6a6c", trim: "#c98b3a", trimFab: "metal", lamp: "#ffb765" }),
  3: () => ({ upper: "stone", lower: "blocks", floor: "flags", up: "#a49a8b", low: "#877d70", trim: "#7a5230", trimFab: "wood", lamp: "#ff9a45" }),
  4: () => ({ upper: "cloth", lower: "mirror", floor: "glow", up: "#4b2a86", low: "#c8c4ea", trim: "#ff5fa2", trimFab: "metal", lamp: "#c77dff" }),
  5: () => ({ upper: "card", lower: "bamboo", floor: "grass", up: "#5e9a55", low: "#c9a653", trim: "#8a6a34", trimFab: "wood", lamp: "#ffe08a" }),
};
const FABS: Fab[] = ["felt", "cloth", "card", "felt", "painted"];
export const styleOf = (r: Pick<Room, "part" | "color"> & { theme?: number; look?: number }): Style => {
  const tint = colorOfRoom(r), t = THEME[r.theme ?? 0]?.(tint), n = [...r.part].reduce((a, c) => a + c.charCodeAt(0), 0);
  if (t) return r.color ? { ...t, up: tint } : t;
  if (r.part === "bridge") return { upper: "felt", lower: "boards", floor: "cork", up: r.color ? tint : "#3d5686", low: r.color ? tone(tint, 0.6, 1.2) : "#28395f", trim: BRASS, trimFab: "metal", lamp: "#ffd49a" };
  return { upper: FABS[n % FABS.length], lower: "boards", floor: WOOD.has(r.part) ? "wood" : "cork", up: tint, low: r.color ? tone(tint, 0.62, 1.15) : n % 3 ? tone(tint, 0.58, 1.1) : "#8a5a33", trim: OAK, trimFab: "wood", lamp: r.part === "disco" ? "#ff8fd0" : "#ffc987" };
};

/** What is at the ends of a wall: a corner that sticks out, or more ship. */
interface Ends { left: boolean; right: boolean }
/** The outside of one wall, with its half of the corners. */
function skin(g: THREE.Group, ends: Ends, color: string, open: boolean, bow: boolean): void {
  const a = -C / 2 + (ends.left ? BENT : 0), b = C / 2 - (ends.right ? BENT : 0), { wall: hull, brow, keel, belt } = paint(color), own = belt, deep = of(tone(color, 0.62), "hull"), trim = of("#cfd5de", "metal"), cut = [Number(ends.left), Number(ends.right)] as const;
  const lines: [readonly [number, number][], THREE.Material][] = [[KEEL.slice(0, 4), deep], [KEEL.slice(3), keel], [BAND(0.2, 0.05), trim], [BROW, brow], [BAND(2.3, 0.055), trim]];
  if (!bow) lines.push([BAND(0.62, 0.075), belt]);
  for (const [line, m] of lines) { if (!bow || line[0][1] > 2) g.add(mesh(sweep(line, a, b, 0, cut), m)); if (ends.right) g.add(mesh(sweep(line, 0, 0, 1), m)); }
  if (ends.right) g.add(mesh(sweep([[OUT, 0.16], [OUT, 2.36]], 0, 0, 1), hull));
  if (bow) return;
  const s = rect(b - a, 2.2, 0, -(a + b) / 2, 1.26);
  if (open) round(s, 1.5, 0.6);
  g.add(mesh(new THREE.ShapeGeometry(s, Math.round(20 * fine.k)), hull, [0, 0, -OUT], [0, Math.PI, 0]));
  if (open) {
    g.add(mesh(ring(0.64, 0.085, 52, 10), own, [0, 1.5, -OUT - 0.02], [0, 0, 0], [1, 1, 0.8]), mesh(ring(0.565, 0.035, 48), of("#30354a", "rubber"), [0, 1.5, -OUT - 0.045]));
    for (let i = 0; i < 8; i++) { const q = i * 0.785 + 0.39; for (const o of screw(Math.cos(q) * 0.64, 1.5 + Math.sin(q) * 0.64, 0, 1.25, "#e8edf4")) { const w = group(o); w.position.z = -OUT - 0.082; o.rotation.y = Math.PI; g.add(w); } }
    // A little roof over the window.
    g.add(mesh(new THREE.TorusGeometry(0.76, 0.05, 6, Math.round(24 * fine.k), Math.PI * 0.6), own, [0, 1.5, -OUT - 0.04], [0, 0, Math.PI * 0.2], [1, 1, 1.6]));
  }
}
/** The inside of one wall. */
function inner(g: THREE.Group, st: Style, ends: Ends, color: string, open: boolean, inside: boolean, rnd: () => number, look: number): void {
  // At a round corner the back stays under the skin.
  const l = ends.left ? 0.16 : 0, r = ends.right ? 0.16 : 0, back = rect(C - l - r, H, 0, (l - r) / 2, H / 2);
  if (open) round(back, 1.5, 0.6);
  g.add(mesh(new THREE.ShapeGeometry(back, Math.round(20 * fine.k)), of(tone(st.low, 0.7), "painted"), [0, 0, -0.012]));
  if (open) g.add(mesh(new THREE.CylinderGeometry(0.56, 0.56, 0.26, Math.round(48 * fine.k), 1, true), of(tone(st.trim, 0.8), st.trimFab === "metal" ? "metal" : "wood"), [0, 1.5, -0.09], [Math.PI / 2, 0, 0], [-1, 1, 1]));
  if (!inside) { const f = rect(C, 1.8, 0, 0, 1.75); if (open) round(f, 1.5, 0.6); g.add(mesh(new THREE.ShapeGeometry(f), of(st.up, st.upper), [0, 0, 0.002])); return; }
  const upper = look ? of(st.up, "plain") : of(st.up, st.upper);
  // ---- the top half
  if (st.lower === "blocks") {
    for (let r = 0; r < 5; r++) for (let c = 0, x = -C / 2; x < C / 2 - 0.02; c++) {
      const w = Math.min(C / 2 - x, (r % 2 && !c ? 0.32 : 0.52) + rnd() * 0.16), y = 0.97 + r * 0.345, cx = x + w / 2, hit = open && Math.hypot(Math.max(0, Math.abs(cx) - w / 2), Math.max(0, Math.abs(y + 0.17 - 1.5) - 0.17)) < 0.62;
      x += w;
      if (hit) continue;
      g.add(mesh(board(w - 0.02, 0.325, 0.035 + rnd() * 0.03, 0.022, 0.03), of(tone(st.up, 0.9 + rnd() * 0.2), "stone"), [cx, y + 0.17, 0]));
    }
    if (open) for (let i = 0; i < 14; i++) { const q = (i / 14) * Math.PI * 2; g.add(mesh(board(0.3, 0.2, 0.09, 0.02, 0.03), of(tone(st.up, 0.95 + rnd() * 0.2), "stone"), [Math.cos(q) * 0.7, 1.5 + Math.sin(q) * 0.7, 0], [0, 0, q + Math.PI / 2])); }
  } else {
    const p = rect(C - 0.14, 1.62, 0.09, 0, 1.77);
    if (open) round(p, 1.5, 0.62);
    g.add(mesh(pad(p, 0.045, 0.028, 3, 20), upper));
    if (st.upper === "felt" || st.upper === "cloth" || st.upper === "card") {
      const line = tone(st.up, st.up < "#6" ? 1.9 : 0.55, 0.7);
      // Only through the cloth: not in the window, and not over the wood.
      g.add(stitches(around(C - 0.3, 1.46, 0, 1.76), 5.4, 0.045, line, st.up, st.upper, 0.0065, (x, y) => !open || Math.hypot(x, y - 1.5) > 0.84));
      if (open) g.add(stitches((t) => [Math.cos(t * 6.283) * 0.78, 1.5 + Math.sin(t * 6.283) * 0.78], 4.9, 0.045, line, st.up, st.upper, 0.0065, (_x, y) => y > 1.04 && y < 2.48));
      // A patch where it once tore.
      if (rnd() < 0.6) { const x = (rnd() < 0.5 ? -1 : 1) * 1.08, y = 1.2 + rnd() * 1.05, w = 0.26 + rnd() * 0.12, c = ["#e8574f", "#f0b13c", "#6fbf73", "#e98fb0", "#5b8def"][Math.floor(rnd() * 5)], kind: Fab = rnd() < 0.5 ? "cloth" : "felt", b = group(mesh(board(w, w * 0.9, 0.018, 0.01, 0.03), of(c, kind)), stitches(around(w - 0.05, w * 0.9 - 0.05), 1.05, 0.018, "#fff2d8", c, kind, 0.0055)); b.position.set(x, y, 0.044); b.rotation.z = (rnd() - 0.5) * 0.5; g.add(b); }
    } else for (const x of [-1.34, 1.34]) for (const y of [1.06, 2.48]) g.add(...screw(x, y, 0.046, 1.2));
  }
  // ---- the bottom half
  const low = (x: number, w: number, k = 1) => mesh(board(w - 0.012, 0.76, 0.034, 0.012), of(tone(st.low, k), "painted"), [x, 0.47, 0]);
  if (st.lower === "boards") for (let i = 0; i < 9; i++) { const w = C / 9; g.add(low(-C / 2 + (i + 0.5) * w, w, 0.93 + rnd() * 0.16)); if (i % 2) g.add(...screw(-C / 2 + (i + 0.5) * w, 0.2, 0.034, 0.7), ...screw(-C / 2 + (i + 0.5) * w, 0.76, 0.034, 0.7)); }
  if (st.lower === "blocks") for (let r = 0; r < 2; r++) for (let i = 0; i < 4; i++) g.add(mesh(board(0.73, 0.36, 0.06 + rnd() * 0.03, 0.025, 0.03), of(tone(st.low, 0.88 + rnd() * 0.22), "stone"), [-C / 2 + (i + 0.5) * 0.75, 0.28 + r * 0.38, 0]));
  if (st.lower === "rivets") { g.add(mesh(board(C - 0.04, 0.78, 0.03, 0.02), of(st.low, "hull"), [0, 0.47, 0])); for (let i = 0; i < 15; i++) for (const y of [0.16, 0.8]) g.add(mesh(ball(0.022, 6), of(st.trim, "metal"), [-1.42 + i * 0.203, y, 0.032], [0, 0, 0], [1, 1, 0.6])); }
  if (st.lower === "tiles") for (let r = 0; r < 4; r++) for (let i = 0; i < 15; i++) g.add(mesh(board(0.19, 0.188, 0.022, 0.012, 0.01), of((i + r) % 2 ? "#f7f3e8" : st.low, "china"), [-1.4 + i * 0.2, 0.19 + r * 0.195, 0]));
  if (st.lower === "bamboo") for (let i = 0; i < 22; i++) { const x = -1.43 + i * 0.136, k = 0.85 + rnd() * 0.3; g.add(mesh(cyl(0.062, 0.062, 0.8, 8), of(tone(st.low, k), "painted"), [x, 0.48, 0.02])); g.add(mesh(ring(0.062, 0.012, 8), of(tone(st.low, 0.6), "wood"), [x, 0.3 + (i % 3) * 0.17, 0.02], [Math.PI / 2, 0, 0])); }
  if (st.lower === "mirror") for (let r = 0; r < 4; r++) for (let i = 0; i < 15; i++) g.add(mesh(board(0.19, 0.188, 0.02, 0.014, 0.01), of(["#d9d4f4", "#b7aee6", "#f0c4e4"][(i * 5 + r * 3) % 3], "metal"), [-1.4 + i * 0.2, 0.19 + r * 0.195, 0], [(rnd() - 0.5) * 0.09, (rnd() - 0.5) * 0.09, 0]));
  // ---- the rails
  const T = of(st.trim, st.trimFab);
  g.add(mesh(box(C, 0.085, 0.085, 0.025), T, [0, 0.895, 0.035]), mesh(box(C, 0.11, 0.06, 0.024), T, [0, 0.055, 0.03]), mesh(box(C, 0.12, 0.09, 0.03), T, [0, H - 0.075, 0.035]));
  for (const x of [-1.05, -0.35, 0.35, 1.05]) g.add(...screw(x, 0.895, 0.078, 0.85, st.trimFab === "metal" ? "#f2f4f8" : BRASS));
  if (open) {
    const frame = of(st.trimFab === "metal" ? st.trim : color, st.trimFab === "metal" ? "metal" : "painted");
    g.add(mesh(ring(0.63, 0.085, 56, 12), frame, [0, 1.5, 0.05], [0, 0, 0], [1, 1, 0.85]), mesh(ring(0.55, 0.03, 52), of("#2b2f42", "rubber"), [0, 1.5, 0.055]));
    for (let i = 0; i < 8; i++) { const q = i * 0.785 + 0.39; g.add(...screw(Math.cos(q) * 0.63, 1.5 + Math.sin(q) * 0.63, 0.12, 1.15)); }
  } else if (!look) dressed(g, st, rnd);
}
/** A wall without a window gets the pipes of the ship, a meter and a picture made of felt. */
function dressed(g: THREE.Group, st: Style, rnd: () => number): void {
  const s = rnd() < 0.5 ? -1 : 1, copper = of("#c9793f", "metal"), brass = of(BRASS, "metal"), dark = of("#30354a", "rubber"), z = 0.1;
  const pipe = (pts: [number, number][], r: number) => { const c = new THREE.CurvePath<THREE.Vector3>(), v = pts.map(([x, y]) => new THREE.Vector3(x, y, z)); let from = v[0]; v.forEach((p, i) => { if (!i) return; if (i === v.length - 1) { c.add(new THREE.LineCurve3(from, p)); return; } const a = p.clone().addScaledVector(p.clone().sub(v[i - 1]).normalize(), -0.1), b = p.clone().addScaledVector(v[i + 1].clone().sub(p).normalize(), 0.1); c.add(new THREE.LineCurve3(from, a)); c.add(new THREE.QuadraticBezierCurve3(a, p, b)); from = b; }); g.add(mesh(new THREE.TubeGeometry(c as unknown as THREE.Curve<THREE.Vector3>, 60, r, 10), copper)); };
  pipe([[s * 1.24, 0.1], [s * 1.24, 2.36], [s * 0.1, 2.36], [s * 0.1, 2.66]], 0.034); pipe([[s * 1.13, 0.1], [s * 1.13, 2.02], [s * 0.86, 2.02]], 0.026);
  for (const [x, y, r] of [[1.24, 0.36, 0.05], [1.24, 1.3, 0.05], [1.13, 0.36, 0.042], [1.13, 1.3, 0.042]]) g.add(mesh(cyl(r, r, 0.07, 14), brass, [s * x, y, z]));
  for (const x of [0.9, 0.4]) g.add(mesh(cyl(0.05, 0.05, 0.07, 14), brass, [s * x, 2.36, z], [0, 0, Math.PI / 2]), mesh(box(0.05, 0.12, 0.08, 0.015), dark, [s * (x - 0.12), 2.36, 0.06]));
  for (const y of [0.62, 1.66]) g.add(mesh(box(0.27, 0.05, 0.07, 0.015), dark, [s * 1.185, y, 0.06]));
  // A tap like a flower, and a meter that says that all is well.
  g.add(mesh(ring(0.075, 0.016, 18), of("#e2433f", "painted"), [s * 1.24, 1.0, z + 0.1]), mesh(cyl(0.014, 0.014, 0.09, 8), brass, [s * 1.24, 1.0, z + 0.055], [Math.PI / 2, 0, 0]));
  for (const q of [0, Math.PI / 2]) g.add(mesh(box(0.14, 0.018, 0.014, 0.005), of("#e2433f", "painted"), [s * 1.24, 1.0, z + 0.1], [0, 0, q]));
  g.add(mesh(cyl(0.15, 0.15, 0.07, 26), brass, [s * 0.76, 2.02, z - 0.01], [Math.PI / 2, 0, 0]), mesh(new THREE.CircleGeometry(0.128, 24), of("#fdf6e3", "card"), [s * 0.76, 2.02, z + 0.0285]), mesh(box(0.012, 0.1, 0.006, 0.002), of("#e2433f", "plain"), [s * 0.76 - 0.025, 2.05, z + 0.033], [0, 0, 0.55]), mesh(ball(0.016, 8), dark, [s * 0.76, 2.02, z + 0.033]));
  for (let i = 0; i < 7; i++) { const q = -0.6 + (i / 6) * (Math.PI + 1.2); g.add(mesh(box(0.026, 0.008, 0.004, 0.001), i > 5 ? of("#5fae5a", "plain") : dark, [s * 0.76 + Math.cos(q) * 0.105, 2.02 + Math.sin(q) * 0.105, z + 0.03], [0, 0, q])); }
  // The picture: a hill, a sun and a small rocket, cut out of felt.
  const day = rnd() < 0.5, f = new THREE.Group(), felt = (c: string) => of(c, "felt"), cut = (pts: [number, number][], c: string, d: number) => { const h = new THREE.Shape(); h.moveTo(-0.4, -0.27); h.lineTo(-0.4, pts[0][1]); h.splineThru(pts.map(([x, y]) => new THREE.Vector2(x, y))); h.lineTo(0.4, -0.27); h.closePath(); f.add(mesh(pad(h, 0.012, 0.004, 1, 8), felt(c), [0, 0, d])); };
  f.add(mesh(board(0.82, 0.56, 0.02, 0.004, 0.01), felt(day ? "#8ccbe6" : "#2f3370")), mesh(cyl(0.085, 0.085, 0.014, 22), felt(day ? "#ffd15c" : "#f4ecd2"), [0.2, 0.12, 0.026], [Math.PI / 2, 0, 0]));
  cut([[-0.4, -0.06], [-0.15, 0.04], [0.12, -0.08], [0.4, 0.0]], day ? "#7fbf6a" : "#5a4a94", 0.022); cut([[-0.4, -0.16], [-0.1, -0.13], [0.2, -0.03], [0.4, -0.1]], day ? "#4f9a55" : "#3e6f7c", 0.036);
  const tiny = group(mesh(ball(0.05, 12), felt("#f4ecd9"), [0, 0, 0], [0, 0, 0], [0.8, 1.7, 0.35]), mesh(cone(0.034, 0.06, 10), felt("#e8574f"), [0, 0.075, 0], [0, 0, 0], [1, 1, 0.5]), mesh(box(0.11, 0.035, 0.012, 0.004), felt("#e8574f"), [0, -0.055, 0]), mesh(ball(0.015, 8), felt("#4aa3b8"), [0, 0.015, 0.016]));
  tiny.position.set(-0.17, 0.1, 0.045); tiny.rotation.z = -0.6; f.add(tiny);
  const wood = of(st.trimFab === "metal" ? "#8a5a33" : tone(st.trim, 0.8), "wood");
  for (const q of [-1, 1]) f.add(mesh(box(0.96, 0.075, 0.06, 0.02), wood, [0, q * 0.3, 0.03]), mesh(box(0.075, 0.6, 0.06, 0.02), wood, [q * 0.44, 0, 0.03]));
  f.position.set(-s * 0.5, 1.62, 0.05); f.rotation.z = (rnd() - 0.5) * 0.07; g.add(f, mesh(ball(0.02, 8), brass, [-s * 0.5, 2.08, 0.06]));
}
/** A wall of one room. */
function wall(st: Style, ends: Ends, open: boolean, color: string, glass: THREE.Group, turn: number, at: [number, number, number], inside: boolean, rnd: () => number, look: number): { in: THREE.Group; out: THREE.Group } {
  const a = new THREE.Group(), b = new THREE.Group();
  inner(a, st, ends, color, open, inside, rnd, look); skin(b, ends, color, open, false);
  if (open) { const p = group(mesh(new THREE.CircleGeometry(0.56, 48), "#ffffff", [0, 1.5, -0.1])); p.position.set(...at); p.rotation.y = turn; glass.add(p); }
  for (const g of [a, b]) { g.position.set(...at); g.rotation.y = turn; }
  return { in: a, out: b };
}

// ---------------------------------------------------------------- the nose with the bridge in it

const NX = 1.52, NY = 1.56, NZ = 1.95, MID = 1.3, LOW = -0.52, TOP = 0.6;
/** A piece of the round nose: between two heights, seen from outside. Heights go from -1 to 1. */
function nose(from: number, to: number, a0: number, a1: number, grow = 0, n = 6, m = 26): THREE.BufferGeometry {
  const pos: number[] = [], nor: number[] = [], ix: number[] = [], w = Math.max(2, Math.round((m * (a1 - a0)) / Math.PI));
  for (let i = 0; i <= n; i++) for (let j = 0; j <= w; j++) {
    const q = Math.asin(Math.max(-1, Math.min(1, from + ((to - from) * i) / n))), t = a0 + ((a1 - a0) * j) / w, x = Math.cos(q) * Math.cos(t), y = Math.sin(q), z = Math.cos(q) * Math.sin(t), l = Math.hypot(x / NX, y / NY, z / NZ);
    pos.push(x * (NX + grow), MID + y * (NY + grow), -z * (NZ + grow)); nor.push(x / NX / l, y / NY / l, -z / NZ / l);
    if (i < n && j < w) { const k = i * (w + 1) + j; ix.push(k, k + 1, k + w + 1, k + 1, k + w + 2, k + w + 1); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix);
  return g;
}
/** The front of the bridge: a big round window in the nose, with a desk full of buttons under it. */
function bow(st: Style, ends: Ends, color: string, glass: THREE.Group, live: THREE.Group, turn: number, at: [number, number, number], inside: boolean): { in: THREE.Group; out: THREE.Group; does?: Live } {
  const a = new THREE.Group(), b = new THREE.Group(), own = of(color, "hull"), y0 = MID + LOW * NY, y1 = MID + TOP * NY, two = (c: string, k: Fab) => { const m = of(c, k).clone(); m.side = THREE.DoubleSide; m.userData = { ...of(c, k).userData }; return m; };
  skin(b, ends, color, false, true);
  // Around the hole.
  const s = rect(C - (ends.left || ends.right ? 0.3 : 0), 2.5, 0.05, 0, 1.2), hole = new THREE.Path();
  hole.absellipse(0, MID, NX * 0.965, NY * 0.965, 0, Math.PI * 2, true); s.holes.push(hole);
  b.add(mesh(nose(-1, LOW - 0.28, 0, Math.PI, 0.01, 5), of(tone(color, 0.62), "hull")), mesh(nose(LOW - 0.3, LOW, 0, Math.PI, 0, 4), own), mesh(nose(TOP, 0.8, 0, Math.PI, 0, 4), of(CREAM, "hull")), mesh(nose(0.79, 1, 0, Math.PI, 0.012, 5), own));
  const lip = (h: number, w: number, k: number, m: THREE.Material) => mesh(new THREE.TorusGeometry(1, w, 8, 40, Math.PI).rotateX(-Math.PI / 2), m, [0, MID + h * NY, 0], [0, 0, 0], [Math.sqrt(1 - h * h) * (NX + k), 1, Math.sqrt(1 - h * h) * (NZ + k)]);
  b.add(lip(LOW, 0.055, 0.015, of("#cfd5de", "metal")), lip(TOP, 0.06, 0.015, own), lip(LOW - 0.29, 0.03, 0.015, of("#cfd5de", "metal")));
  // Ribs between the panes.
  for (const t of [0.52, 1.18, Math.PI - 1.18, Math.PI - 0.52]) { const pts = Array.from({ length: 9 }, (_, i) => { const h = LOW + ((TOP - LOW) * i) / 8, c = Math.sqrt(1 - h * h); return new THREE.Vector3(Math.cos(t) * c * NX, MID + h * NY, -Math.sin(t) * c * NZ); }); b.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.042, 8), own)); }
  // The lamp on the tip, and two on the cheeks.
  for (const [t, h] of [[Math.PI / 2, -0.62], [0.75, -0.7], [Math.PI - 0.75, -0.7]]) { const c = Math.sqrt(1 - h * h), p: [number, number, number] = [Math.cos(t) * c * NX, MID + h * NY, -Math.sin(t) * c * NZ]; b.add(mesh(ball(0.13, 14), of("#cfd5de", "metal"), p), mesh(ball(0.1, 12), glow("#fff0c4", 1.4), [p[0] * 1.045, p[1] - 0.02, p[2] * 1.045])); }
  const pane = group(mesh(nose(LOW, TOP, 0, Math.PI, -0.02, 4), "#ffffff")); pane.children[0].userData.big = true; pane.position.set(...at); pane.rotation.y = turn; glass.add(pane);
  let does: Live | undefined;
  if (inside) {
    // The frame that you look through, the sill, and the desk.
    const w = rect(C, H, 0, 0, H / 2), h2 = new THREE.Path(), r = 0.42, x = 1.34, lo = y0 + 0.02, hi = y1 - 0.02;
    h2.moveTo(-x + r, lo).lineTo(x - r, lo).absarc(x - r, lo + r, r, -Math.PI / 2, 0, false).lineTo(x, hi - r).absarc(x - r, hi - r, r, 0, Math.PI / 2, false).lineTo(-x + r, hi).absarc(-x + r, hi - r, r, Math.PI / 2, Math.PI, false).lineTo(-x, lo + r).absarc(-x + r, lo + r, r, Math.PI, Math.PI * 1.5, false);
    w.holes.push(h2);
    a.add(mesh(pad(w, 0.09, 0.03, 2, 12), of(st.up, st.upper), [0, 0, -0.05]));
    const line = new THREE.CatmullRomCurve3(h2.getSpacedPoints(60).slice(0, -1).map((p) => new THREE.Vector3(p.x, p.y, 0.05)), true);
    a.add(mesh(new THREE.TubeGeometry(line, 90, 0.05, 8, true), of(st.trim, st.trimFab)));
    for (let i = 0; i < 9; i++) { const k = C / 9; a.add(mesh(board(k - 0.012, 0.4, 0.034, 0.012), of(tone(st.low, 0.93 + (i % 3) * 0.06), "painted"), [-C / 2 + (i + 0.5) * k, 0.25, 0.04])); }
    a.add(mesh(box(C, 0.11, 0.07, 0.024), of(st.trim, st.trimFab), [0, 0.055, 0.06]), mesh(box(C, 0.12, 0.09, 0.03), of(st.trim, st.trimFab), [0, H - 0.075, 0.05]));
    const top = new THREE.Shape(); top.absellipse(0, 0, NX * 0.83, NZ * 0.8, 0, Math.PI, false);
    const desk = group(mesh(pad(top, 0.06, 0.02, 2, 26), of("#2c3a5e", "painted"), [0, 0, 0], [-Math.PI / 2, 0, 0]));
    desk.position.set(0, y0 - 0.12, 0); desk.rotation.x = -0.13;
    const put = (o: THREE.Object3D, px: number, pz: number, y = 0.06) => { o.position.x += px; o.position.z -= pz; o.position.y += y; desk.add(o); };
    // Three plates with things to push, turn and read.
    for (const [px, pz, q] of [[-0.78, 0.3, 0.42], [0, 0.42, 0], [0.78, 0.3, -0.42]]) {
      const plate = group(mesh(board(0.56, 0.42, 0.03, 0.012, 0.05), of("#d8dbe0", "metal"), [0, 0, 0], [-Math.PI / 2, 0, 0]));
      for (const u of [-0.24, 0.24]) for (const v of [-0.17, 0.17]) { const k = group(...screw(0, 0, 0, 0.8)); k.position.set(u, 0.03, v); k.rotation.x = -Math.PI / 2; plate.add(k); }
      plate.rotation.y = q; put(plate, px, pz, 0.05);
    }
    for (const u of [-0.17, 0, 0.17]) put(group(mesh(cyl(0.012, 0.012, 0.16, 6), of("#dfe5ee", "metal"), [0, 0.07, 0], [0.35 + u, 0, 0]), mesh(ball(0.035, 10), of(["#e2433f", "#ffd166", "#4cc9f0"][Math.round(u * 6 + 1)], "china"), [0, 0.15, 0.03 + u * 0.1])), u, 0.36, 0.07);
    for (const [u, k] of [[-0.95, 0.11], [-0.68, 0.08], [0.95, 0.11], [0.68, 0.08]]) put(group(mesh(ring(k, 0.016, 20), of(BRASS, "metal"), [0, 0.012, 0], [Math.PI / 2, 0, 0]), mesh(cyl(k, k, 0.01, 20), of("#fdf6e3", "card"), [0, 0.005, 0]), mesh(box(0.012, 0.006, k * 0.9), "#e2433f", [0, 0.016, k * 0.2], [0, u * 2, 0])), u, 0.33 + Math.abs(u) * 0.05, 0.09);
    // A mug, a rubber duck and a small cactus: somebody works here.
    put(group(mesh(cyl(0.055, 0.05, 0.12, 14), of("#e8574f", "china"), [0, 0.06, 0]), mesh(ring(0.035, 0.011, 10), of("#e8574f", "china"), [0.065, 0.065, 0]), mesh(cyl(0.047, 0.047, 0.01, 14), of("#3a2114", "plain"), [0, 0.108, 0])), -0.42, 0.88);
    put(group(mesh(ball(0.075, 14), of("#ffd23f", "china"), [0, 0.06, 0], [0, 0, 0], [0.85, 0.8, 1.15]), mesh(ball(0.05, 12), of("#ffd23f", "china"), [0, 0.15, 0.04]), mesh(cone(0.022, 0.05, 8), of("#ff8a2b", "plain"), [0, 0.145, 0.1], [Math.PI / 2, 0, 0], [1.3, 1, 0.5])), 0.42, 0.95);
    put(group(mesh(cyl(0.06, 0.045, 0.08, 12), of("#c96f45", "felt"), [0, 0.04, 0]), mesh(ball(0.05, 12), of("#4e9a57", "felt"), [0, 0.14, 0], [0, 0, 0], [1, 1.6, 1]), mesh(ball(0.02, 8), of("#ff8fb3", "felt"), [0, 0.23, 0])), 0, 1.15);
    a.add(desk);
    // The small lights blink. All of them are one shape.
    const N = 46, lights = new THREE.InstancedMesh(new THREE.BoxGeometry(0.034, 0.016, 0.034), new THREE.MeshBasicMaterial(), N), o = new THREE.Object3D(), cols = ["#ff6b6b", "#ffd166", "#80ed99", "#4cc9f0", "#fff4d6"].map((c) => new THREE.Color(c)), c = new THREE.Color(), panel = new THREE.Group();
    const spots: [number, number][] = [];
    for (let i = 0; i < 15; i++) spots.push([-0.2 + (i % 5) * 0.1, 0.5 + Math.floor(i / 5) * 0.085]);
    for (const q of [-1, 1]) for (let i = 0; i < 12; i++) { const u = (i % 4) * 0.095 - 0.14, v = Math.floor(i / 4) * 0.085; spots.push([q * 0.78 + Math.cos(q * 0.42) * u + Math.sin(q * 0.42) * v * 0.8, 0.4 + v * 0.9 - q * u * 0.42]); }
    for (let i = spots.length; i < N; i++) { const q = 0.55 + ((i - 39) / 6) * (Math.PI - 1.1); spots.push([Math.cos(q) * NX * 0.76, Math.sin(q) * NZ * 0.74]); }
    spots.forEach(([u, v], i) => { o.position.set(u, 0.095, -v); o.updateMatrix(); lights.setMatrixAt(i, o.matrix); lights.setColorAt(i, cols[(i * 7) % 5]); });
    panel.add(lights); panel.position.copy(desk.position); panel.rotation.copy(desk.rotation);
    const hold = group(panel); hold.position.set(...at); hold.rotation.y = turn; live.add(hold);
    let beat = -1;
    does = { tick: (_dt, w2) => { const k = Math.floor(w2.t * 5); if (k === beat) return; beat = k; for (let i = 0; i < N; i++) { const on = ((i * 37 + k * (i % 7 + 3)) % 11) > 3; lights.setColorAt(i, c.copy(cols[(i * 7) % 5]).multiplyScalar(on ? 1.5 : 0.18)); } lights.instanceColor!.needsUpdate = true; } };
  }
  for (const g of [a, b]) { g.position.set(...at); g.rotation.y = turn; }
  return { in: a, out: b, does };
}

// ---------------------------------------------------------------- ceiling and floor

/** The tower as the body of a rocket, with its nose over the big window. It looks to +z, and `far` says how long the nose is. */
function fuselage(base: number, color: string, far: number): THREE.Group {
  const g = new THREE.Group(), W = 1.6, B = 0.8, { wall: cream, brow: own } = paint(color), hot = of(accent(color), "hull"), steel = of("#cfd5de", "metal");
  // How wide it is, and how high its middle, at every point of its length.
  const at = (z: number): [number, number] => { const t = Math.max(0, (z - 0.9) / (far - 0.9)), b = Math.max(0, (-1.2 - z) / 0.42), k = t ? Math.max(0, 1 - t ** 1.9) ** 0.72 : Math.sqrt(Math.max(0, 1 - b * b * 0.72)); return [k, base + 0.58 - t * t * 0.12]; };
  const skin = (from: number, to: number, grow: number, m: THREE.Material, n = 10) => {
    // Over the room there is no belly, because the tower is open there.
    const N = 40, pos: number[] = [], ix: number[] = [], low = (j: number) => { const d = Math.sin((j / N) * Math.PI * 2); return d < -0.62; };
    for (let i = 0; i <= n; i++) { const z = from + ((to - from) * i) / n, [k, y] = at(z); for (let j = 0; j <= N; j++) { const q = (j / N) * Math.PI * 2, c = Math.cos(q), d = Math.sin(q), e = 2 / (2 + 1.2 * k); pos.push(Math.sign(c) * Math.abs(c) ** e * (W * k + grow), Math.max(z < 1.56 ? base + 0.004 - grow * 0.3 : -9, y + Math.sign(d) * Math.abs(d) ** e * (B * k + grow)), z); if (i < n && j < N && !(z < 1.5 && low(j) && low(j + 1))) { const a = i * (N + 1) + j; ix.push(a, a + 1, a + N + 1, a + 1, a + N + 2, a + N + 1); } } }
    const o = new THREE.BufferGeometry(); o.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); o.setIndex(ix); o.computeVertexNormals();
    // The two ends of the seam are one line.
    const v = o.attributes.normal; for (let i = 0; i <= n; i++) { const a = i * (N + 1), b = a + N, x = v.getX(a) + v.getX(b), y = v.getY(a) + v.getY(b), z = v.getZ(a) + v.getZ(b), l = Math.hypot(x, y, z) || 1; v.setXYZ(a, x / l, y / l, z / l); v.setXYZ(b, x / l, y / l, z / l); }
    g.add(mesh(o, m));
  };
  const neck = 1.18;
  skin(-1.62, -1.05, 0, own, 6); skin(-1.05, neck, 0, cream, 6); skin(neck, far - 0.0005, 0, own, 22);
  for (const [z, m, w, o] of [[-1.05, steel, 0.05, 0.03], [neck, steel, 0.05, 0.03], [neck - 0.24, hot, 0.09, 0.012] ] as const) skin(z - w, z + w, o, m, 2);
  // The back is a round lid with a hatch.
  const [k, y] = at(-1.62), lid = new THREE.Shape(); for (let j = 0; j < 40; j++) { const q = (j / 40) * Math.PI * 2, c = Math.cos(q), d = Math.sin(q), e = 2 / (2 + 1.2 * k); lid[j ? "lineTo" : "moveTo"](Math.sign(c) * Math.abs(c) ** e * W * k, Math.sign(d) * Math.abs(d) ** e * B * k); }
  g.add(mesh(new THREE.ShapeGeometry(lid), own, [0, y, -1.62], [0, Math.PI, 0]), mesh(ring(0.36, 0.04, 24), steel, [0, y + 0.1, -1.63]), mesh(cyl(0.34, 0.34, 0.04, 24), hot, [0, y + 0.1, -1.63], [Math.PI / 2, 0, 0]));
  g.add(mesh(ball(0.085, 12), glow("#fff0c4", 1.5), [0, at(far)[1], far + 0.02]));
  // Two round lamps under the nose, like the eyes of a train.
  for (const s of [-1, 1]) { const z = neck + 0.42, x = s * W * at(z)[0] * 0.93; g.add(mesh(cyl(0.15, 0.17, 0.2, 18), steel, [x, base + 0.5, z], [Math.PI / 2, 0, 0]), mesh(ball(0.125, 14), glow("#fff3cf", 1.4), [x, base + 0.5, z + 0.09], [0, 0, 0], [1, 1, 0.5])); }
  return g;
}
/** How the big glass looks from outside: clear in the middle, and bright along the edge, with the light of a lamp in it. From inside it is not there, so nobody looks through it. */
const SHEEN = new THREE.ShaderMaterial({ transparent: true, depthWrite: false,
  vertexShader: "varying vec3 n, v; void main() { vec4 p = modelViewMatrix * vec4(position, 1.0); n = normalize(normalMatrix * normal); v = normalize(-p.xyz); gl_Position = projectionMatrix * p; }",
  fragmentShader: `varying vec3 n, v; void main() {
    vec3 q = normalize(n); float edge = pow(1.0 - clamp(dot(q, normalize(v)), 0.0, 1.0), 2.2), spot = smoothstep(0.955, 0.975, dot(q, normalize(vec3(-0.5, 0.62, 0.6))));
    gl_FragColor = vec4(mix(vec3(0.36, 0.7, 0.86), vec3(0.93, 0.98, 1.0), clamp(edge + spot, 0.0, 1.0)), clamp(0.2 + edge * 0.6 + spot * 0.5, 0.0, 0.85));
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }` });
SHEEN.userData.keep = true;
function roof(part: string, st: Style, color: string, glass: THREE.Group, has: (dx: number, dy: number) => boolean, inside: boolean, live: THREE.Group, front: readonly [number, number] | null): Live | undefined {
  const g = live.userData.top as THREE.Group, def = partOf(part), tall = def.dome, D = ROOF - H, { wall: hull, brow: own } = paint(color), up = tone(st.up, 1.25, 0.6), wide = part === "bridge" ? 1.14 : 1.12;
  /** The whole square, round where the ship has a corner. */
  const plate = (inset: number) => { const s = new THREE.Shape(), e = C / 2 - inset; [[1, 1], [-1, 1], [-1, -1], [1, -1]].forEach(([a, b], i) => { const cut = !has(a, 0) && !has(0, -b) ? 0.46 : 0, q = i * Math.PI / 2; if (!cut) { s[i ? "lineTo" : "moveTo"](a * e, b * e); return; } const x = a * (e - cut), y = b * (e - cut); if (!i) s.moveTo(x + Math.cos(q) * cut, y + Math.sin(q) * cut); s.absarc(x, y, cut, q, q + Math.PI / 2, false); }); s.closePath(); return s; };
  const lid = (hole: number, square = false) => { const s = plate(0), h = new THREE.Path(); if (square) { h.moveTo(-hole, -hole).lineTo(-hole, hole).lineTo(hole, hole).lineTo(hole, -hole).closePath(); s.holes.push(h); } else if (hole) { h.absarc(0, 0, hole, 0, Math.PI * 2, true); s.holes.push(h); } return s; };
  const inset = (dx: number, dy: number) => (has(dx, dy) ? 0 : 0.36), w = C - inset(1, 0) - inset(-1, 0), d = C - inset(0, 1) - inset(0, -1), mx = (inset(-1, 0) - inset(1, 0)) / 2, mz = (inset(0, -1) - inset(0, 1)) / 2;
  const hole = part === "bridge" ? wide : tall ? 1.12 : 0;
  // Seen from inside: beams, with cloth or boards between them.
  g.add(mesh(new THREE.ExtrudeGeometry(lid(hole, part === "bridge"), { depth: 0.05, bevelEnabled: false, curveSegments: 22 }), of(inside ? tone(st.low, 0.85) : CREAM, "painted"), [0, H + 0.06, 0], [Math.PI / 2, 0, 0]));
  g.add(mesh(new THREE.ExtrudeGeometry(lid(hole, part === "bridge"), { depth: 0.12, bevelEnabled: false, curveSegments: 22 }), hull, [0, ROOF, 0], [Math.PI / 2, 0, 0]));
  if (inside && part !== "bridge") {
    if (!tall) { for (const x of [-0.75, 0.75]) g.add(mesh(box(0.15, 0.13, C, 0.026), of(st.trimFab === "metal" ? st.trim : OAK, st.trimFab), [x, H - 0.03, 0])); for (const x of [-1.13, 0, 1.13]) g.add(mesh(board(x ? 0.5 : 1.26, C - 0.2, 0.03, 0.02, 0.05), of(up, "cloth"), [x, H + 0.015, 0], [Math.PI / 2, 0, 0])); }
    else for (const [x, z, l, t] of [[-1.3, 0, C, 0], [1.3, 0, C, 0], [0, -1.3, C - 0.4, Math.PI / 2], [0, 1.3, C - 0.4, Math.PI / 2]]) g.add(mesh(box(0.15, 0.13, l, 0.026), of(st.trimFab === "metal" ? st.trim : OAK, st.trimFab), [x, H - 0.03, z], [0, t, 0]));
  }
  if (part === "bridge") {
    // A tower that is higher than the rest, so there is place for the big screen.
    const h = 1.12, y = ROOF + h / 2, box2 = (x: number, yy: number, z: number, a: number, b: number, c: number, m: THREE.Material, r = 0.03) => g.add(mesh(box(a, b, c, r), m, [x, yy, z]));
    const side = of(CREAM, "hull"), line = of(st.up, "felt");
    for (const s of [-1, 1]) {
      box2(s * (wide + 0.1), y - 0.02, 0, 0.18, h, wide * 2 + 0.38, side, 0.08); box2(0, y - 0.02, s * (wide + 0.1), wide * 2 + 0.38, h, 0.18, side, 0.08);
      if (inside) { g.add(mesh(board(wide * 2 - 0.1, h + 0.1, 0.03, 0.02, 0.06), line, [s * wide, y - 0.08, 0], [0, -s * Math.PI / 2, 0]), mesh(board(wide * 2 - 0.1, h + 0.1, 0.03, 0.02, 0.06), line, [0, y - 0.08, s * wide], [0, s > 0 ? Math.PI : 0, 0])); g.add(mesh(box(0.05, 0.05, wide * 1.7, 0.024), glow("#ffd9a0", 1.25), [s * (wide - 0.05), ROOF + h - 0.13, 0])); }
    }
    const f = fuselage(ROOF, color, front ? 2.35 : 1.75);
    if (front) f.rotation.y = Math.atan2(front[0], front[1]);
    g.add(f);
    if (inside) {
      // A sky of felt, with stars sewn on it.
      g.add(mesh(new THREE.PlaneGeometry(wide * 2, wide * 2), of(tone(st.up, 0.5), "felt"), [0, ROOF + h - 0.16, 0], [Math.PI / 2, 0, 0]));
      const r = random(8), star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = (i * Math.PI) / 5, k = i % 2 ? 0.45 : 1; star[i ? "lineTo" : "moveTo"](Math.sin(q) * k, Math.cos(q) * k); } star.closePath();
      for (let i = 0; i < 22; i++) { const k = 0.03 + r() * 0.055; g.add(mesh(new THREE.ShapeGeometry(star), i % 3 ? glow("#ffdf9a", 0.9 + r() * 0.3) : of("#e8edf4", "metal"), [(r() - 0.5) * wide * 1.8, ROOF + h - 0.166, (r() - 0.5) * wide * 1.8], [Math.PI / 2, 0, r() * 6], k)); }
    }
    // The ears of the ship.
    g.add(mesh(cyl(0.035, 0.05, 0.5, 8), of("#cfd5de", "metal"), [0.62, ROOF + h + 0.45, 0.5]), mesh(cyl(0.012, 0.018, 1.1, 6), of("#cfd5de", "metal"), [-0.75, ROOF + h + 0.7, -0.6]), mesh(ball(0.06, 10), glow("#ff5a4d", 1.6), [-0.75, ROOF + h + 1.27, -0.6]));
    const dish = group(mesh(new THREE.LatheGeometry([[0, 0], [0.2, 0.03], [0.36, 0.11], [0.46, 0.22], [0.48, 0.21], [0.37, 0.09], [0.2, 0.0], [0, -0.03]].map(([a, b]) => new THREE.Vector2(a, b)), 22), of(CREAM, "hull"), [0, 0.12, 0], [1.05, 0, 0]), mesh(cyl(0.012, 0.012, 0.3, 6), of("#cfd5de", "metal"), [0, 0.2, 0.15], [1.05, 0, 0]), mesh(ball(0.035, 8), of(color, "china"), [0, 0.28, 0.28]));
    fuse(dish); dish.position.set(0.62, ROOF + h + 0.55, 0.5); live.add(dish);
    if (w > 0 && d > 0) return { tick: (_dt, a) => { dish.rotation.y = Math.sin(a.t * 0.35) * 1.9; } };
    return undefined;
  }
  if (tall) {
    // A cockpit: a wall with a band around it, and few but thick ribs in the colour of the ship. Thin steel ones made a birdcage of it.
    const wall = 0.3, turned = (l: readonly (readonly [number, number])[], m: THREE.Material) => g.add(mesh(new THREE.LatheGeometry(l.map(([r, y]) => new THREE.Vector2(r, y)), 36), m, [0, ROOF, 0]));
    turned([[1.34, 0], [1.3, 0.05], [1.2, 0.1], [1.18, wall], [1.08, wall], [1.08, -0.02]], hull); turned([[1.195, 0.13], [1.215, 0.15], [1.215, 0.22], [1.195, 0.24]], of(accent(color), "hull"));
    g.add(mesh(ring(1.13, 0.075, 36), own, [0, ROOF + wall, 0], [Math.PI / 2, 0, 0]), mesh(ring(1.12, 0.05, 36), of(st.trim, st.trimFab), [0, H - 0.01, 0], [Math.PI / 2, 0, 0]), mesh(ring(1.12, 0.055, 36), own, [0, ROOF + tall, 0], [Math.PI / 2, 0, 0]));
    for (let i = 0; i < 4; i++) { const q = ((i + 0.5) * Math.PI) / 2, rib = [new THREE.Vector3(Math.cos(q) * 1.12, ROOF + wall, Math.sin(q) * 1.12), ...Array.from({ length: 7 }, (_, k) => { const t = (k / 6) * Math.PI / 2; return new THREE.Vector3(Math.cos(q) * Math.cos(t) * 1.12, ROOF + tall + Math.sin(t) * 1.12, Math.sin(q) * Math.cos(t) * 1.12); })]; g.add(mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(rib, false, "centripetal"), 12, 0.05, 7), own)); }
    g.add(mesh(cyl(0.2, 0.26, 0.08, 18), own, [0, ROOF + tall + 1.12, 0]), mesh(ball(0.1, 12), glow("#fff0c4", 1.4), [0, ROOF + tall + 1.2, 0]));
    const pane = mesh(new THREE.LatheGeometry([[1.1, wall], ...Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI / 2; return [Math.max(0.001, Math.cos(t) * 1.1), tall + Math.sin(t) * 1.1]; })].map(([r, y]) => new THREE.Vector2(r, y)), 28), "#ffffff", [0, ROOF, 0]); pane.userData.big = true; glass.add(pane);
    // Bulbs around the hole, like around the mirror of a star.
    if (inside) for (let i = 0; i < 10; i++) { const q = (i / 10) * Math.PI * 2; g.add(mesh(cyl(0.035, 0.045, 0.04, 10), of(BRASS, "metal"), [Math.cos(q) * 1.27, H - 0.02, Math.sin(q) * 1.27]), mesh(ball(0.038, 10), glow(st.lamp, 1.5), [Math.cos(q) * 1.27, H - 0.06, Math.sin(q) * 1.27])); }
  } else {
    g.add(mesh(board(w - 0.1, d - 0.1, 0.03, 0.015, 0.16), own, [mx, ROOF - 0.005, mz], [-Math.PI / 2, 0, 0]), mesh(board(w - 0.3, d - 0.3, 0.05, 0.015, 0.12), hull, [mx, ROOF - 0.001, mz], [-Math.PI / 2, 0, 0]));
    for (const a of [-1, 1]) for (const b of [-1, 1]) { const k = group(...screw(0, 0, 0, 1.7, "#e8edf4")); k.position.set(mx + a * (w / 2 - 0.27), ROOF + 0.049, mz + b * (d / 2 - 0.27)); k.rotation.x = -Math.PI / 2; g.add(k); }
  }
  return undefined;
}
function ground(st: Style, color: string, inside: boolean, rnd: () => number): THREE.Group {
  const f = group(mesh(new THREE.PlaneGeometry(C, C), of("#1c2030", "plain"), [0, -0.055, 0], [-Math.PI / 2, 0, 0])), flat = (geo: THREE.BufferGeometry, m: THREE.Material, x: number, z: number, y = 0, q = 0) => f.add(mesh(geo, m, [x, y, z], [-Math.PI / 2, 0, q]));
  if (!inside) { flat(new THREE.PlaneGeometry(C, C), of(st.floor === "wood" ? "#b67a43" : tone(st.low, 1.1), "wood"), 0, 0, -0.01); return f; }
  if (st.floor === "wood") for (let i = 0; i < 9; i++) {
    const w = C / 9, cut = -0.7 + rnd() * 1.4, x = -C / 2 + (i + 0.5) * w;
    for (const [a, b] of [[-C / 2, cut], [cut, C / 2]]) { const t = ["#b3773f", "#a2683a", "#c08a50", "#8f5a30"][Math.floor(rnd() * 4)]; flat(board(w - 0.008, b - a - 0.008, 0.04, 0.007), of(t, "wood"), x, -(a + b) / 2, -0.04); for (const e of [a + 0.07, b - 0.07]) for (const u of [-0.09, 0.09]) flat(new THREE.CircleGeometry(0.009, 6), of("#3a2a1c", "plain"), x + u, -e, 0.0015); }
  }
  if (st.floor === "cork") { const a = tone(st.low, 1.25, 0.5), b = tone(st.low, 1.05, 0.55); for (let i = 0; i < 36; i++) flat(board(0.488, 0.488, 0.04, 0.012, 0.03), of((i + Math.floor(i / 6)) % 2 ? a : b, rnd() < 0.5 ? "rubber" : "felt"), -1.25 + (i % 6) * 0.5, -1.25 + Math.floor(i / 6) * 0.5, -0.04); }
  if (st.floor === "check") for (let i = 0; i < 64; i++) flat(board(0.367, 0.367, 0.04, 0.008, 0.01), of((i + (i >> 3)) % 2 ? "#f4efe4" : "#23252f", "tile"), -1.3125 + (i % 8) * 0.375, -1.3125 + (i >> 3) * 0.375, -0.04);
  if (st.floor === "flags") for (let r = 0; r < 5; r++) for (let c = 0, x = -C / 2; x < C / 2 - 0.02; c++) { const w = Math.min(C / 2 - x, 0.45 + rnd() * 0.4); flat(board(w - 0.02, 0.58, 0.05, 0.02, 0.05), of(tone("#968c80", 0.8 + rnd() * 0.35), "stone"), x + w / 2, -1.2 + r * 0.6, -0.05); x += w; }
  if (st.floor === "grate") { for (let i = 0; i < 9; i++) for (let j = 0; j < 9; j++) flat(board(0.31, 0.31, 0.03, 0.02, 0.03), of(tone("#4c5a63", 0.9 + ((i * 3 + j) % 3) * 0.1), "metal"), -1.333 + i * 0.3333, -1.333 + j * 0.3333, -0.035); }
  if (st.floor === "grass") { flat(new THREE.PlaneGeometry(C, C), of("#5f9a3f", "shag"), 0, 0, -0.004); for (let i = 0; i < 90; i++) { const x = (rnd() - 0.5) * 2.8, z = (rnd() - 0.5) * 2.8; f.add(mesh(cone(0.018, 0.1 + rnd() * 0.08, 4), of(tone("#6fb04a", 0.8 + rnd() * 0.5), "felt"), [x, 0.04, z], [rnd() * 0.5 - 0.25, 0, rnd() * 0.5 - 0.25])); } }
  if (st.floor === "glow") for (let i = 0; i < 16; i++) flat(board(0.735, 0.735, 0.04, 0.014, 0.03), of(["#3b2a68", "#5a2f83", "#7a2f78", "#2f3f86"][(i * 5 + (i >> 2)) % 4], "china"), -1.125 + (i % 4) * 0.75, -1.125 + (i >> 2) * 0.75, -0.04);
  return f;
}
/** A lamp on a cord. It swings when somebody walks past, and it never hangs quite still. */
function pendant(live: THREE.Group, st: Style, theme: number, rnd: () => number): Live {
  const g = new THREE.Group(), y = -0.42, steel = of("#3b4157", "metal"), hot = glow(st.lamp, 1.9);
  g.add(mesh(cyl(0.012, 0.012, 0.42, 6), of("#2a2d3c", "rubber"), [0, y / 2, 0]));
  if (theme === 3) { g.add(mesh(ring(0.34, 0.035, 20), of("#5c3d24", "wood"), [0, y, 0], [Math.PI / 2, 0, 0])); for (let i = 0; i < 6; i++) { const q = i * 1.047; g.add(mesh(cyl(0.028, 0.032, 0.11, 8), of("#f3ead2", "plain"), [Math.cos(q) * 0.34, y + 0.07, Math.sin(q) * 0.34]), mesh(ball(0.026, 8), hot, [Math.cos(q) * 0.34, y + 0.155, Math.sin(q) * 0.34], [0, 0, 0], [1, 1.7, 1])); if (i % 2) g.add(mesh(cyl(0.008, 0.008, 0.52, 5), steel, [Math.cos(q) * 0.17, y / 2, Math.sin(q) * 0.17], [Math.sin(q) * 0.68, 0, -Math.cos(q) * 0.68])); } }
  else if (theme === 2) { g.add(mesh(cyl(0.09, 0.12, 0.09, 12), of(st.trim, "metal"), [0, y + 0.1, 0]), mesh(ball(0.095, 14), hot, [0, y - 0.02, 0], [0, 0, 0], [1, 1.25, 1])); for (let i = 0; i < 3; i++) g.add(mesh(ring(0.12, 0.011, 18), steel, [0, y - 0.03, 0], [0, i * 1.047, 0], [1, 1.25, 1])); }
  else if (theme === 5) { g.add(mesh(ball(0.19, 14), hot, [0, y - 0.04, 0], [0, 0, 0], [1, 0.8, 1]), mesh(cyl(0.05, 0.08, 0.05, 10), of("#8a6a34", "wood"), [0, y + 0.13, 0])); for (const v of [-0.1, 0, 0.1]) g.add(mesh(ring(0.19 * Math.sqrt(1 - (v / 0.16) ** 2) + 0.004, 0.007, 16), of("#c9a653", "wood"), [0, y - 0.04 + v, 0], [Math.PI / 2, 0, 0])); }
  else if (theme === 1) g.add(mesh(ball(0.17, 18), hot, [0, y - 0.05, 0]), mesh(cyl(0.07, 0.1, 0.07, 16), of("#dfe6ee", "metal"), [0, y + 0.11, 0]), mesh(ring(0.175, 0.014, 24), of(st.low, "metal"), [0, y - 0.05, 0], [Math.PI / 2, 0, 0]));
  else {
    const shade = new THREE.LatheGeometry([[0.05, 0.12], [0.07, 0.1], [0.12, 0.05], [0.24, -0.06], [0.3, -0.13], [0.31, -0.14], [0.29, -0.135], [0.22, -0.06], [0.1, 0.03], [0.045, 0.06]].map(([a, b]) => new THREE.Vector2(a, b)), 22);
    g.add(mesh(shade, of(["#e8574f", "#2f8f83", "#f0b13c", "#4a6fb5"][Math.floor(rnd() * 4)], "metal"), [0, y, 0]), mesh(ball(0.085, 14), hot, [0, y - 0.07, 0]), mesh(cyl(0.05, 0.05, 0.07, 12), steel, [0, y + 0.12, 0]));
  }
  fuse(g); g.position.set(0, H + 0.02, 0); live.add(g);
  let a = rnd() * 0.05, b = 0, va = 0, vb = 0;
  const was = new THREE.Vector3();
  return { tick: (dt, w) => {
    const me = w.me(), step = Math.min(0.05, dt), t = w.t + g.id;
    if (me) { const d = Math.hypot(me.x, me.z), push = d < 1 ? (1 - d) * 5 : 0; if (push) { va += (me.z - was.z) * push * 2.4; vb -= (me.x - was.x) * push * 2.4; } was.copy(me); }
    va += (-a * 26 - va * 0.9 + Math.sin(t * 1.1) * 0.12) * step; vb += (-b * 26 - vb * 0.9 + Math.cos(t * 0.8) * 0.12 + (w.engines ? Math.sin(t * 31) * 0.8 : 0)) * step; a += va * step; b += vb * step;
    g.rotation.set(Math.max(-0.7, Math.min(0.7, a)), 0, Math.max(-0.7, Math.min(0.7, b)));
  } };
}
/** Everything around a room. `inside` adds what you only see when you are in it. */
export function shell(r: Pick<Room, "part" | "x" | "y" | "color" | "look"> & { theme?: number }, has: Has, color: string, inside: boolean): Shell {
  const top = new THREE.Group(), walls = new THREE.Group(), skins = new THREE.Group(), glass = new THREE.Group(), obj = new THREE.Group(), live = new THREE.Group(), st = styleOf(r), does: Live[] = [], rnd = random(Math.abs(r.x * 31 + r.y * 17 + r.part.length * 5) + 3), front = r.part === "bridge" ? bowOf(r, has) : null;
  live.userData.top = top;
  for (const [dx, dy] of SIDES) {
    if (has(r.x + dx, r.y + dy)) continue;
    // Seen from inside, with your face to the wall: is there a corner at each end?
    const ends = { left: !has(r.x - dy, r.y + dx), right: !has(r.x + dy, r.y - dx) }, turn = dx ? (-dx * Math.PI) / 2 : dy > 0 ? Math.PI : 0, at: [number, number, number] = [(dx * C) / 2, 0, (dy * C) / 2];
    // The wall looks to the middle, so its own right is the other way round.
    const own = { left: ends.right, right: ends.left };
    const w = front && front[0] === dx && front[1] === dy ? bow(st, own, color, glass, live, turn, at, inside) : wall(st, own, !BLIND.has(r.part), color, glass, turn, at, inside, rnd, r.look);
    walls.add(w.in); skins.add(w.out);
    if ("does" in w && w.does) does.push(w.does as Live);
  }
  const spin = roof(r.part, st, color, glass, (dx, dy) => has(r.x + dx, r.y + dy), inside, live, front);
  if (spin) does.push(spin);
  // The belly.
  const inset = (dx: number, dy: number) => (has(r.x + dx, r.y + dy) ? 0 : 1.19), w = C - inset(1, 0) - inset(-1, 0), d = C - inset(0, 1) - inset(0, -1);
  skins.add(mesh(new THREE.PlaneGeometry(w, d), of(tone(color, 0.62), "hull"), [(inset(-1, 0) - inset(1, 0)) / 2, -1.62, (inset(0, -1) - inset(0, 1)) / 2], [Math.PI / 2, 0, 0]));
  top.add(ground(st, color, inside, rnd));
  if (inside) { const a = DECOR[r.part]?.(top, live), b = THEME_DECOR[r.theme ?? 0]?.(top, live, (dx, dy) => has(r.x + dx, r.y + dy), rnd); if (a) does.push(a); if (b) does.push(b); }
  if (inside && r.part !== "bridge" && !partOf(r.part).dome) does.push(pendant(live, st, r.theme ?? 0, rnd));
  let glassy: THREE.Mesh | undefined; const big = glass.children.flatMap((o) => (o.userData.big ? [o] : o.children.filter((q) => q.userData.big))) as THREE.Mesh[];
  if (big.length) { glass.updateWorldMatrix(true, true); const one = new THREE.Mesh(mergeGeometries(big.map((o) => { const q = o.geometry.clone().applyMatrix4(o.matrixWorld); q.deleteAttribute("uv"); return q; })), SHEEN); one.renderOrder = 2; glassy = one; }
  const skin = melt(skins).map(solidMesh), still = [...[...melt(walls, { look: r.look || undefined }), ...melt(top)].map(solidMesh), ...skin], panes = melt(glass, { look: "pane" }).map(solidMesh);
  obj.add(...still, ...panes, live); if (glassy) obj.add(glassy);
  // A few flat walls with the same holes throw the shadow of the whole room.
  if (inside) { for (const m of still) m.castShadow = false; obj.add(shade(r, has)); }
  return { obj, still, glass: panes, does, skin };
}
const unseen = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, side: THREE.DoubleSide }); unseen.userData.keep = true;
/** What of a room keeps the sun out. */
function shade(r: Pick<Room, "part" | "x" | "y">, has: Has): THREE.Mesh {
  const g = new THREE.Group(), round2 = Math.round(20 * fine.k), dome = !!partOf(r.part).dome, bow2 = r.part === "bridge" ? bowOf(r, has) : null, put = (s: THREE.Shape, at: [number, number, number], turn: [number, number, number]) => { const m = new THREE.Mesh(new THREE.ShapeGeometry(s, round2)); m.position.set(...at); m.rotation.set(...turn); g.add(m); };
  for (const [dx, dy] of SIDES) {
    if (has(r.x + dx, r.y + dy)) continue;
    const s = rect(C + 0.1, ROOF + 0.7, 0, 0, ROOF / 2 - 0.35);
    if (bow2 && bow2[0] === dx && bow2[1] === dy) { const h = new THREE.Path(); h.absellipse(0, 1.35, 1.3, 0.85, 0, Math.PI * 2, true); s.holes.push(h); } else if (!BLIND.has(r.part)) round(s, 1.5, 0.57);
    put(s, [(dx * (C + 0.1)) / 2, 0, (dy * (C + 0.1)) / 2], [0, dx ? (-dx * Math.PI) / 2 : dy > 0 ? Math.PI : 0, 0]);
  }
  const lid = rect(C + 0.2, C + 0.2, 0); if (dome) round(lid, 0, 1.12); put(lid, [0, H + 0.1, 0], [Math.PI / 2, 0, 0]); put(rect(C + 0.2, C + 0.2, 0), [0, -0.5, 0], [Math.PI / 2, 0, 0]);
  g.updateMatrixWorld(true);
  const list = g.children.map((o) => { const q = (o as THREE.Mesh).geometry.toNonIndexed().applyMatrix4(o.matrixWorld); q.deleteAttribute("uv"); return q; }), m = new THREE.Mesh(mergeGeometries(list)!, unseen); m.castShadow = true; m.raycast = () => {}; return m;
}
/** A stolen room says whose it is: on every wall outside, and on a board under the ceiling. */
export function property(r: Pick<Room, "x" | "y">, rooms: readonly { x: number; y: number }[], name: string, inside: boolean): THREE.Group {
  const g = new THREE.Group(), board = (w: number, h: number, both: boolean) => {
    const b = group(mesh(box(w + 0.08, h + 0.08, 0.06, 0.02), "#ffffff"));
    for (const x of [-1, 1]) b.add(mesh(ball(0.035, 8), "#8f9bb3", [x * (w / 2 - 0.08), h / 2 - 0.07, 0.04]));
    fuse(b);
    for (const back of both ? [0, 1] : [0]) { const s = sign(w, h, [`Property of ${name}`], "#d13a45", "#fbeecb"); s.position.z = back ? -0.036 : 0.036; s.rotation.y = back * Math.PI; b.add(s); }
    return b;
  };
  for (const [dx, dy] of SIDES) {
    if (rooms.some((q) => q.x === r.x + dx && q.y === r.y + dy)) continue;
    const b = board(2.5, 0.5, false);
    b.position.set(dx * (C / 2 + 0.2), 2.42, dy * (C / 2 + 0.2));
    b.rotation.set(0, dx ? (dx * Math.PI) / 2 : dy > 0 ? 0 : Math.PI, 0.05, "YXZ");
    g.add(b);
  }
  if (inside) { const b = board(1.5, 0.3, true); b.position.set(0, 2.2, 0); b.rotation.set(0, Math.PI / 4, 0.04, "YXZ"); g.add(b, ...[-0.6, 0.6].map((x) => mesh(cyl(0.012, 0.012, 0.3, 6), "#8f9bb3", [x * 0.707, 2.47, -x * 0.707]))); }
  g.position.set(r.x * C, 0, r.y * C);
  return g;
}
/** A post in the last corner of the ship stands a little inside, because the skin is round there. */
export function postAt(rooms: readonly { x: number; y: number }[], px: number, py: number): [number, number] {
  const near = rooms.filter((r) => Math.abs(r.x * C - px) < C * 0.6 && Math.abs(r.y * C - py) < C * 0.6), one = near.length === 1 ? near[0] : null;
  return [px + (one ? Math.sign(one.x * C - px) * 0.21 : 0), py + (one ? Math.sign(one.y * C - py) * 0.21 : 0)];
}
/** Posts in the corners and beams between rooms, for a whole ship. */
export function frame(rooms: readonly { x: number; y: number; theme?: number }[], posts: readonly [number, number][], color: string): THREE.Mesh[] {
  const g = new THREE.Group(), has = (x: number, y: number) => rooms.some((r) => r.x === x && r.y === y);
  for (const [px, py] of posts) {
    const [x, y] = postAt(rooms, px, py), near = rooms.filter((r) => Math.abs(r.x * C - px) < C * 0.6 && Math.abs(r.y * C - py) < C * 0.6).map((r) => r.theme ?? 0).filter(Boolean), look = near.sort((a, b) => near.filter((q) => q === b).length - near.filter((q) => q === a).length)[0] ?? 0, m = timber(look, color), lathe = (l: [number, number][], q: THREE.Material) => g.add(mesh(new THREE.LatheGeometry(l.map(([r, h]) => new THREE.Vector2(r, h)), Math.round(26 * Math.max(0.55, fine.k))), q, [x, 0, y]));
    g.add(mesh(cyl(POST * m.thin, POST * m.thin, H - 0.1, 26), m.post, [x, H / 2, y]));
    lathe([[POST + 0.045, 0], [POST + 0.045, 0.16], [POST + 0.02, 0.2], [POST * 0.9, 0.235]], m.foot); lathe([[POST * 0.9, H - 0.78], [POST + 0.035, H - 0.75], [POST + 0.055, H - 0.71], [POST + 0.055, H - 0.665], [POST + 0.03, H - 0.645], [POST * 0.9, H - 0.64]], m.beam); lathe([[POST * 0.9, H - 0.26], [POST + 0.02, H - 0.2], [POST + 0.05, H - 0.1], [POST + 0.05, H]], m.foot);
    for (const [h, k, q] of m.rings) g.add(mesh(ring(POST * m.thin + 0.006, k, 26), q, [x, h, y], [Math.PI / 2, 0, 0]));
    // Something that belongs to the look: a torch, a vine, a light tube.
    if (look === 5) for (let i = 0; i < 16; i++) { const a = i * 0.82, h = 0.3 + i * 0.14, r = POST * m.thin + 0.02; g.add(mesh(ball(0.075, 6), of(i % 3 ? "#4f9a4a" : "#79bd57", "felt"), [x + Math.cos(a) * r, h, y + Math.sin(a) * r], [0.4, -a, 0.5], [0.35, 1, 0.7]), mesh(ball(0.028, 6), of("#3f7a3c", "felt"), [x + Math.cos(a + 0.4) * r, h + 0.07, y + Math.sin(a + 0.4) * r])); }
    if (look === 4) for (let i = 0; i < 4; i++) { const a = i * 1.571 + 0.785; g.add(mesh(cyl(0.014, 0.014, H - 0.7, 6), glow(i % 2 ? "#ff5fa2" : "#6f8bff", 1.35), [x + Math.cos(a) * (POST + 0.005), H / 2, y + Math.sin(a) * (POST + 0.005)])); }
  }
  for (const p of rooms) for (const [dx, dy] of [[1, 0], [0, 1]]) { const q = rooms.find((r) => r.x === p.x + dx && r.y === p.y + dy); if (q) {
    const look = p.theme || q.theme || 0, m = timber(look, color), a = group(mesh(box(C, 0.2, 0.2, 0.035), m.beam, [0, H - 0.1, 0]), mesh(box(C, 0.012, 0.16, 0.004), of(look === 3 ? "#6d6459" : "#d9a441", look === 3 ? "stone" : "metal"), [0, 0.003, 0]), mesh(box(C - 0.3, 0.06, 0.23, 0.024), m.line, [0, H - 0.215, 0]));
    for (const s of [-1, 1]) { const k = new THREE.Shape(); k.moveTo(0, 0).lineTo(0.56, 0).lineTo(0.56, -0.055).bezierCurveTo(0.34, -0.09, 0.2, -0.2, 0.165, -0.46).lineTo(0, -0.46).closePath(); a.add(mesh(pad(k, 0.12, 0.022, 2, 10), m.beam, [s * -(C / 2 - 0.02), H - 0.2, s * 0.06 * -1], [0, s > 0 ? 0 : Math.PI, 0]), mesh(box(0.1, 0.035, 0.17, 0.012), m.line, [s * -(C / 2 - 0.56), H - 0.252, 0])); for (const q of screw(s * 1.2, H - 0.1, 0.1, 1.1)) a.add(q); for (const q of screw(s * 1.2, H - 0.1, 0, 1.1)) { const b = group(q); b.rotation.y = Math.PI; b.position.z = -0.1; a.add(b); } }
    a.position.set((p.x + dx / 2) * C, 0, (p.y + dy / 2) * C); a.rotation.y = dx ? Math.PI / 2 : 0;
    g.add(a);
  } }
  return fuse(g);
}
/** What the posts and beams of a look are made of. */
function timber(look: number, color: string): { post: THREE.Material; foot: THREE.Material; beam: THREE.Material; line: THREE.Material; thin: number; rings: [number, number, THREE.Material][] } {
  const m = (c: string, f: Fab) => of(c, f), belt = (hs: number[], k: number, q: THREE.Material) => hs.map((h) => [h, k, q] as [number, number, THREE.Material]);
  if (look === 1) return { post: m("#fff4e4", "painted"), foot: m("#dfe6ee", "metal"), beam: m("#8fd9cf", "painted"), line: m("#e8574f", "painted"), thin: 0.86, rings: [...belt([0.9, 1.06], 0.022, m("#dfe6ee", "metal")), ...belt([0.98], 0.05, m("#e8574f", "painted"))] };
  if (look === 2) return { post: m("#4d7a7a", "hull"), foot: m("#c8743a", "metal"), beam: m("#3f6a6c", "hull"), line: m("#c98b3a", "metal"), thin: 0.92, rings: belt([0.55, 0.95, 1.35, 1.75, 2.15], 0.03, m("#c98b3a", "metal")) };
  if (look === 3) return { post: m("#9a9184", "stone"), foot: m("#7d7468", "stone"), beam: m("#5c3d24", "wood"), line: m("#6e4a2c", "wood"), thin: 0.95, rings: belt([0.62, 1.04, 1.46, 1.88], 0.016, m("#6d6459", "stone")) };
  if (look === 4) return { post: m("#3a2470", "cloth"), foot: m("#c8c4ea", "metal"), beam: m("#4b2a86", "painted"), line: m("#c93f86", "metal"), thin: 0.86, rings: belt([0.4, 2.2], 0.024, m("#c8c4ea", "metal")) };
  if (look === 5) return { post: m("#c9a653", "wood"), foot: m("#8a6a34", "wood"), beam: m("#a5814a", "wood"), line: m("#5e9a55", "felt"), thin: 0.84, rings: belt([0.5, 0.92, 1.34, 1.76, 2.18], 0.022, m("#a5803c", "wood")) };
  return { post: m(CREAM, "painted"), foot: m(OAK, "wood"), beam: m(OAK, "wood"), line: m(color, "painted"), thin: 0.9, rings: [...belt([0.95, 1.02], 0.03, m(color, "cloth")), ...belt([1.95], 0.018, m("#d9a441", "metal"))] };
}
/** What makes a rocket of a few rooms: fins, tail pipes and feet. The fire comes out at `jets`. */
const KR = 1.12, KY = -1.72;
/** The bell of an engine, looking back. */
const nozzle = (hot: THREE.Material, steel: THREE.Material, dark: THREE.Material): THREE.Group => group(mesh(new THREE.LatheGeometry([[0.24, 0.16], [0.3, 0.1], [0.32, 0], [0.38, -0.2], [0.5, -0.48], [0.54, -0.52], [0.5, -0.53], [0.4, -0.36], [0.28, -0.05], [0, 0.0]].map(([a, b]) => new THREE.Vector2(a, b)), Math.round(30 * Math.max(0.6, fine.k))), dark), mesh(ring(0.35, 0.05, 24), hot, [0, -0.08, 0], [Math.PI / 2, 0, 0]), mesh(ring(0.52, 0.035, 26), steel, [0, -0.51, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.CircleGeometry(0.27, 20), glow("#ff8a3a", 0.8), [0, -0.12, 0], [Math.PI / 2, 0, 0]));
/** Where the big rocket is that carries all rooms: its middle, its back and the end of its straight part. */
export function spineOf(rooms: readonly { x: number; y: number; part?: string }[]): { x: number; back: number; front: number } {
  const y0 = Math.min(...rooms.map((r) => r.y)), y1 = Math.max(...rooms.map((r) => r.y)), bridge = rooms.find((r) => r.part === "bridge"), count = (x: number) => rooms.filter((r) => r.x === x).length;
  const x = bridge ? bridge.x : rooms.reduce((a, r) => (count(r.x) > count(a) ? r.x : a), 0);
  return { x: x * C, back: (y0 - 0.5) * C - 0.5, front: (y1 + 0.5) * C + 0.2 };
}
/** One big toy rocket under all rooms: a red nose, a round belly, a big engine and three fins. The rooms ride on it, whatever the floor plan is. */
function rocket(g: THREE.Group, rooms: readonly { x: number; y: number; part?: string }[], color: string, fin: (at: THREE.Vector3, out: THREE.Vector3, k: number) => void): THREE.Vector4 {
  const { x, back, front } = spineOf(rooms), own = of(color, "hull"), hot = of(accent(color), "hull"), cream = LIVERY.paint === 1 || LIVERY.paint === 3 ? own : of(CREAM, "hull"), steel = of("#b9c1cd", "metal"), dark = of("#3a4056", "metal"), brass = of(BRASS, "metal"), N = Math.round(44 * Math.max(0.6, fine.k));
  const turned = (l: readonly (readonly [number, number])[], m: THREE.Material) => g.add(mesh(new THREE.LatheGeometry(l.map(([r, z]) => new THREE.Vector2(r, z)), N).rotateX(Math.PI / 2), m, [x, KY, 0]));
  const band = (z: number, w: number, m: THREE.Material, o: number, r = KR) => turned([[r, z - w], [r + o, z - w * 0.7], [r + o, z + w * 0.7], [r, z + w]], m), [NOSE, bend, full] = [[2.9, 1.9, 0.74], [4.5, 1.45, 1], [2.1, 2.7, 0.6], [3.4, 2.1, 0.8]][LIVERY.nose], tip = (t: number): [number, number] => [KR * Math.max(0, 1 - t ** bend) ** full, front + t * NOSE];
  turned([[0.6, back - 0.62], [0.78, back - 0.42], [1.0, back + 0.1], [KR, back + 0.7]], own); turned([[KR, back + 0.7], [KR, front]], cream);
  turned(Array.from({ length: 8 }, (_, i) => tip((i / 7) * 0.42)), own); turned(Array.from({ length: 12 }, (_, i) => tip(0.42 + (i / 11) * 0.58)), hot);
  // A nose with stripes, one with a bumper around it, and the rest are plain.
  if (LIVERY.nose === 3) for (const t of [0.5, 0.66, 0.82]) turned(Array.from({ length: 4 }, (_, i) => { const [u, v] = tip(t + i * 0.025); return [u + 0.012, v] as const; }), cream);
  if (LIVERY.nose === 2) { const [u, v] = tip(0.36); g.add(mesh(ring(u + 0.06, 0.15, 44, 12), of("#30354a", "rubber"), [x, KY, v])); }
  band(back + 0.7, 0.06, steel, 0.035); band(front, 0.06, steel, 0.035); band(front - 0.55, 0.16, hot, 0.012); band(front - 0.9, 0.05, own, 0.014); band(back + 1.15, 0.16, hot, 0.012); { const [r, z] = tip(0.42); band(z, 0.045, brass, 0.03, r); }
  g.add(mesh(cyl(0.05, 0.08, 0.5, 10), steel, [x, KY, front + NOSE + 0.12], [Math.PI / 2, 0, 0]), mesh(ball(0.13, 14), glow("#fff0c4", 1.6), [x, KY, front + NOSE + 0.42]));
  // Small round windows along the belly, with light behind them.
  const n = Math.max(2, Math.floor((front - back - 3.4) / 1.3)), gap = (front - back - 3.4) / n;
  for (const s of [-1, 1]) for (let i = 0; i <= n; i++) { const q = -0.7, z = back + 1.75 + i * gap, w = group(mesh(ring(0.2, 0.05, 22), brass), mesh(cyl(0.18, 0.18, 0.03, 20), glow("#ffcf86", 1.25), [0, 0, 0], [Math.PI / 2, 0, 0])); w.position.set(x + s * Math.cos(q) * (KR + 0.01), KY + Math.sin(q) * (KR + 0.01), z); w.rotation.set(0, s * Math.PI / 2, 0); w.rotateX(-q); g.add(w); }
  for (const z of [back + 0.9, front - 0.25]) for (let i = 0; i < 22; i++) { const t = (i / 22) * Math.PI * 2; g.add(mesh(ball(0.026, 6), steel, [x + Math.cos(t) * KR, KY + Math.sin(t) * KR, z])); }
  const bell = nozzle(hot, steel, dark); bell.rotation.x = Math.PI / 2; bell.scale.setScalar(1.75); bell.position.set(x, KY, back - 0.66); g.add(bell);
  for (const [a, k] of [[[0.42, 1.75], [Math.PI - 0.42, 1.75], [-Math.PI / 2, 1.05]], [[0.36, 1.55], [Math.PI - 0.36, 1.55], [-0.8, 1.2], [Math.PI + 0.8, 1.2]], [[0.2, 1.7], [Math.PI - 0.2, 1.7], [-Math.PI / 2, 1.2]]][LIVERY.fins]) { const out = new THREE.Vector3(Math.cos(a), Math.sin(a), 0); fin(new THREE.Vector3(x, KY, back + 0.95).addScaledVector(out, KR - 0.12), out, k); }
  return new THREE.Vector4(x, KY, back - 1.35, 2.1);
}
/** The name of the ship, lit: on both sides of the tower, and on the big rocket where no room or booster hangs in front of it. One shape, so one thing to draw. */
export function nameOn(rooms: readonly { x: number; y: number; part?: string }[], name: string, color: string): THREE.Mesh[] {
  if (!name || !rooms.length) return [];
  const { x, back, front } = spineOf(rooms), bridge = rooms.find((r) => r.part === "bridge"), bow = bridge && bowOf(bridge, (x, y) => rooms.some((r) => r.x === x && r.y === y)), c = document.createElement("canvas"), g = c.getContext("2d")!, text = name.toUpperCase().slice(0, 14); c.height = 160; g.font = "900 128px 'Avenir Next', 'Trebuchet MS', system-ui, sans-serif"; c.width = Math.ceil(g.measureText(text).width) + 60;
  Object.assign(g, { font: "900 128px 'Avenir Next', 'Trebuchet MS', system-ui, sans-serif", textAlign: "center", textBaseline: "middle", lineJoin: "round" }); g.lineWidth = 22; g.strokeStyle = "#fff6e2"; g.strokeText(text, c.width / 2, 86); g.fillStyle = tone(color, 0.5, 1.2); g.fillText(text, c.width / 2, 86);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const m = new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), k = c.width / c.height, all: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) {
    if (bridge) { const w = Math.min(1.86, k * 0.56), o = new THREE.PlaneGeometry(w, w / k).rotateY(s * Math.PI / 2).translate(s * 1.615, ROOF + 0.6, -0.1).rotateY(bow ? Math.atan2(bow[0], bow[1]) : 0); all.push(o.translate(bridge.x * C, 0, bridge.y * C)); }
    if (rooms.some((r) => Math.sign(r.x - x / C) === s)) continue;
    const long = Math.min(front - back - 3.2, k * 0.78), q = long / k / KR, o = new THREE.CylinderGeometry(KR + 0.02, KR + 0.02, long, 10, 1, true, -q / 2, q), uv = o.attributes.uv; for (let i = 0; i < uv.count; i++) { const u = uv.getX(i), v = uv.getY(i); uv.setXY(i, s > 0 ? 1 - v : v, s > 0 ? u : 1 - u); }
    // The middle of the piece looks to +z: lay it along the ship, and turn it to its side, a little up.
    all.push(o.rotateX(Math.PI / 2).rotateZ(s > 0 ? Math.PI / 2 : -Math.PI / 2).rotateZ(-s * 0.1).translate(x, KY, (back + front) / 2 + 0.1));
  }
  if (!all.length) return [];
  const w = new THREE.Mesh(mergeGeometries(all), m); w.renderOrder = 1; return [w];
}
export function trimmings(rooms: readonly { x: number; y: number; part?: string }[], color: string): { still: THREE.Mesh[]; jets: THREE.Vector4[] } {
  const g = new THREE.Group(), jets: THREE.Vector4[] = [], own = of(color, "hull"), hot = of(accent(color), "hull"), cream = of(CREAM, "hull"), steel = of("#b9c1cd", "metal"), dark = of("#3a4056", "metal"), has = (x: number, y: number) => rooms.some((r) => r.x === x && r.y === y);
  if (!rooms.length) return { still: [], jets };
  const back = Math.min(...rooms.map((r) => r.y)), left = Math.min(...rooms.map((r) => r.x)), right = Math.max(...rooms.map((r) => r.x)), tail = rooms.filter((r) => r.y === back), mid = (left + right) / 2;
  for (const r of tail) {
    const x = r.x * C, z = (r.y - 0.5) * C - 0.2;
    // Under the window: one big tail pipe and two small ones.
    for (const [dx, y, k] of [[0, 0.02, 1], [-0.92, 0.0, 0.55], [0.92, 0.0, 0.55]]) {
      const bell = group(mesh(new THREE.LatheGeometry([[0.24, 0.16], [0.3, 0.1], [0.32, 0], [0.38, -0.2], [0.5, -0.48], [0.54, -0.52], [0.5, -0.53], [0.4, -0.36], [0.28, -0.05], [0, 0.0]].map(([a, b]) => new THREE.Vector2(a, b)), 24), dark), mesh(ring(0.35, 0.05, 24), hot, [0, -0.08, 0], [Math.PI / 2, 0, 0]), mesh(ring(0.52, 0.035, 26), steel, [0, -0.51, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.CircleGeometry(0.27, 20), glow("#ff8a3a", 0.8), [0, -0.12, 0], [Math.PI / 2, 0, 0]));
      bell.scale.setScalar(k); bell.rotation.x = Math.PI / 2; bell.position.set(x + dx, y, z - 0.02);
      g.add(bell); jets.push(new THREE.Vector4(x + dx, y, z - 0.3 * k, k > 0.9 ? 0.7 : 0.45));
    }
  }
  /** A thick fin with a coloured edge and a lamp on its tip. In the shape, x is out and y is back. */
  const fin = (at: THREE.Vector3, out: THREE.Vector3, k: number) => {
    const bent = (grow: number) => { const s = new THREE.Shape(), w = grow;
      // Straight and swept back, or round like the tail of a fish.
      if (LIVERY.fins === 1) return s.moveTo(-0.25, -0.75 - w).lineTo(0.05, -0.75 - w).bezierCurveTo(0.5, -0.45 - w, 1.1 + w, 0.55, 1.42 + w, 1.2).bezierCurveTo(1.6 + w, 1.6, 1.52 + w, 1.8 + w, 1.2, 1.78 + w).lineTo(-0.25, 1.5 + w).closePath(), s;
      if (LIVERY.fins === 2) return s.moveTo(-0.25, -0.25 - w).bezierCurveTo(0.35, -0.2 - w, 0.45, 0.0 - w, 0.95, -0.1 - w).bezierCurveTo(1.75 + w, -0.15 - w, 1.85 + w, 1.5 + w, 1.0, 1.5 + w).bezierCurveTo(0.55, 1.5 + w, 0.4, 1.0 + w, -0.25, 1.1 + w).closePath(), s;
      s.moveTo(-0.25 + grow * 0.2, -0.35 - grow).bezierCurveTo(0.5, -0.3 - grow, 1.05 + grow, 0.35, 1.55 + grow, 1.5).bezierCurveTo(1.66 + grow, 1.95 + grow, 1.3, 2.0 + grow, 1.12, 1.74 + grow).bezierCurveTo(0.8, 1.36 + grow, 0.4, 1.3 + grow, -0.25 + grow * 0.2, 1.36 + grow).closePath(); return s; };
    const f = group(mesh(pad(bent(0), 0.2, 0.07, 4, 12).translate(0, 0, -0.1), own), mesh(pad(bent(0.075), 0.11, 0.04, 3, 12).translate(0, 0, -0.055), hot), mesh(ball(0.055, 10), glow("#fff0c4", 1.3), [LIVERY.fins === 2 ? 1.5 : 1.36, LIVERY.fins === 2 ? 0.7 : 1.62, 0], [0, 0, 0], [1, 1, 2.6]));
    // A stripe and a big star on both sides.
    const star = new THREE.Shape(); for (let i = 0; i < 10; i++) { const q = i * 0.6283 - 1.571, r = i % 2 ? 0.13 : 0.29; star[i ? "lineTo" : "moveTo"](Math.cos(q) * r, Math.sin(q) * r); } star.closePath();
    for (const s of [-1, 1]) f.add(mesh(pad(star, 0.03, 0.012, 1, 2), cream, [0.62, 0.95, s * 0.095], [s < 0 ? Math.PI : 0, 0, 0.3]));
    const back = new THREE.Vector3(0, 0, -1), side = new THREE.Vector3().crossVectors(out, back);
    f.scale.setScalar(k); f.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(out, back, side)); f.position.copy(at);
    g.add(f);
  };
  // One on each side of the tail, a little up, and one on top.
  // On each side hangs a booster, with the fin on it. They stay under the windows.
  const booster = (x: number, z: number, long: number, q: number) => {
    const R = 0.62, line = (l: readonly (readonly [number, number])[]) => new THREE.LatheGeometry(l.map(([u, v]) => new THREE.Vector2(u, v)), 28).rotateX(Math.PI / 2), tip: [number, number][] = Array.from({ length: 9 }, (_, i) => { const t = (i / 8) * Math.PI / 2; return [Math.cos(t) ** 0.8 * R, Math.sin(t) * 1.25]; }), e = long / 2, y = -0.3;
    const o = group(mesh(line([[R, -e], [R, e]]), cream), mesh(line(tip), hot, [0, 0, e]), mesh(ball(0.075, 12), glow("#fff0c4", 1.3), [0, 0, e + 1.27]), mesh(line([[0.36, -0.34], [0.5, -0.2], [R, 0]]), own, [0, 0, -e]));
    for (const v of [e, -e, e - 0.42, -e + 0.42]) o.add(mesh(ring(R + 0.005, Math.abs(v) === e ? 0.045 : 0.022, 32), Math.abs(v) === e ? steel : own, [0, 0, v]));
    // Two broad painted bands, and rows of rivets next to them.
    o.add(mesh(line([[R + 0.012, -0.18], [R + 0.012, 0.18]]), hot, [0, 0, e - 0.95]));
    for (const v of [e - 1.18, e - 0.72, -e + 0.6]) for (let i = 0; i < 14; i++) { const t = (i / 14) * Math.PI * 2; o.add(mesh(ball(0.02, 6), steel, [Math.cos(t) * R, Math.sin(t) * R, v])); }
    const bell = group(mesh(new THREE.LatheGeometry([[0.24, 0.16], [0.3, 0.1], [0.32, 0], [0.38, -0.2], [0.5, -0.48], [0.54, -0.52], [0.5, -0.53], [0.4, -0.36], [0.28, -0.05], [0, 0.0]].map(([u, v]) => new THREE.Vector2(u, v)), 24), dark), mesh(ring(0.52, 0.035, 26), steel, [0, -0.51, 0], [Math.PI / 2, 0, 0]), mesh(new THREE.CircleGeometry(0.27, 20), glow("#ff8a3a", 0.8), [0, -0.12, 0], [Math.PI / 2, 0, 0]));
    bell.rotation.x = Math.PI / 2; bell.position.z = -e - 0.42; bell.scale.setScalar(0.95); o.add(bell);
    // What it hangs on.
    for (const v of [e - 0.5, -e + 0.7]) o.add(mesh(box(0.5, 0.2, 0.3, 0.05), steel, [-q * 0.6, 0.12, v], [0, 0, -q * 0.1]));
    o.position.set(x + q * 0.92, y, z); g.add(o); jets.push(new THREE.Vector4(x + q * 0.92, y, z - e - 0.8, 1));
  };
  for (const s of [-1, 1]) {
    // The outermost wall, or a longer one that lies one square in.
    let best = { x: 0, y: 0, n: 0, k: -99 };
    for (const r of rooms) if (!has(r.x + s, r.y) && !(has(r.x, r.y - 1) && !has(r.x + s, r.y - 1))) { let n = 1; while (has(r.x, r.y + n) && !has(r.x + s, r.y + n)) n++; const k = r.x * s * 1.5 + Math.min(n, 2) - r.y * 0.1; if (k > best.k) best = { x: r.x, y: r.y, n, k }; }
    const long = Math.min(4.6, best.n * C - 0.3); booster(best.x * C + (s * C) / 2, best.y * C - C / 2 + 0.05 + long / 2, long, s);
  }
  { const r = tail.reduce((a, b) => (Math.abs(b.x - mid) < Math.abs(a.x - mid) ? b : a)); fin(new THREE.Vector3(r.x * C, ROOF - 0.05, (r.y - 0.5) * C + 0.85), new THREE.Vector3(0, 1, 0), 1.35); }
  jets.unshift(rocket(g, rooms, color, fin)); return { still: fuse(g), jets };
}
/** Places where the next room could go. */
export function openings(rooms: readonly { x: number; y: number }[]): { x: number; y: number; from: { x: number; y: number }; dx: number; dy: number }[] {
  const at = new Set(rooms.map((r) => `${r.x},${r.y}`));
  return rooms.flatMap((r) => SIDES.filter(([dx, dy]) => !at.has(`${r.x + dx},${r.y + dy}`) && Math.abs(r.x + dx) <= GRID && Math.abs(r.y + dy) <= GRID).map(([dx, dy]) => ({ x: r.x + dx, y: r.y + dy, from: { x: r.x, y: r.y }, dx, dy })));
}
/** The round yellow button on a wall that builds a room. */
export function plusSign(dx: number, dy: number): THREE.Group {
  const g = group(mesh(cyl(0.17, 0.17, 0.05, 22), mat("#ffd166", { roughness: 0.4 }), [0, 0, 0], [Math.PI / 2, 0, 0]), mesh(box(0.2, 0.05, 0.03, 0.01), "#1d1430", [0, 0, 0.03]), mesh(box(0.05, 0.2, 0.03, 0.01), "#1d1430", [0, 0, 0.03]));
  g.position.set(dx * (C / 2 - 0.05) + (dy ? 1.05 : 0), 0.62, dy * (C / 2 - 0.05) + (dx ? 1.05 : 0));
  g.rotation.y = dx ? (-dx * Math.PI) / 2 : dy > 0 ? Math.PI : 0;
  fuse(g);
  return g;
}

const straw = (g: THREE.Group, n: number) => { for (let i = 0; i < n; i++) g.add(mesh(box(0.03, 0.02, 0.34), i % 2 ? "#e8c65a" : "#d9b040", [Math.sin(i * 7.1) * 1.1, 0.02 + (i % 4) * 0.012, Math.cos(i * 4.3) * 1.1], [0, i * 1.7, 0])); };
/** A round rug of braids, laid from the outside to the middle. */
const braid = (g: THREE.Group, r: number, cols: string[], z = 0, long = 1) => { const n = Math.round(r / 0.1); g.add(mesh(cyl(r, r, 0.012, 36), fab(cols[0], "cloth"), [0, 0.008, z], [0, 0, 0], [1, 1, long])); for (let i = 0; i < n; i++) { const k = r - 0.045 - (i * (r - 0.05)) / n; g.add(mesh(ring(k, 0.056, 40, 5), fab(cols[Math.floor(i / 2) % cols.length], "shag"), [0, 0.016, z], [Math.PI / 2, 0, 0], [1, long, 0.42])); } };
/** What belongs to a room and can't be moved. `still` is melted into the room. */
const DECOR: Record<string, (still: THREE.Group, live: THREE.Group) => Live | void> = {
  ...TOY_DECOR,
  bathtub: (g) => { braid(g, 0.82, ["#f6e7c8", "#e2604a", "#f6e7c8", "#3f8f9c"], -0.2, 1.18); },
  chair: (g) => { braid(g, 1.08, ["#3f8fc4", "#f6e7c8", "#f2b134"]); },
  rocket: (g) => { for (const s of [-1, 1]) g.add(mesh(cyl(0.07, 0.07, 2.7, 12), mat("#c9d1dd", { metalness: 0.5 }), [s * 1.36, 1.35, -1.2]), mesh(ring(0.09, 0.03, 16), "#ffd166", [s * 1.36, 1.2, -1.2], [Math.PI / 2, 0, 0])); },
  balloon: (_g, live) => { const b = group(...Array.from({ length: 6 }, (_, i) => mesh(ball(0.2 + (i % 3) * 0.05, 16), mat(["#ff6b6b", "#ffd166", "#80ed99", "#c77dff"][i % 4], { roughness: 0.15 }), [Math.sin(i * 1.9) * 1.05, 2.42, Math.cos(i * 1.9)]))); fuse(b); live.add(b); return { tick: (_dt, a) => { b.position.y = Math.sin(a.t * 0.9) * 0.03; } }; },
  sheep: (g) => straw(g, 40),
  coop: (g) => straw(g, 26),
  gnome: (g) => { g.add(mesh(cyl(1.25, 1.25, 0.02, 34), "#8cc46a", [0, 0.012, 0])); for (let i = 0; i < 26; i++) g.add(mesh(cone(0.03, 0.1, 5), i % 3 ? "#7ab859" : "#a3d67e", [Math.sin(i * 7.1) * 1.05, 0.06, Math.cos(i * 4.3) * 1.05])); for (const [x, z, k] of [[-0.9, 0.8, 1], [-0.65, 0.98, 0.6]]) g.add(mesh(cyl(0.05 * k, 0.06 * k, 0.2 * k, 10), "#fff4d6", [x, 0.1 * k, z]), mesh(ball(0.14 * k, 16), "#e2433f", [x, 0.2 * k, z], [0, 0, 0], [1, 0.6, 1])); },
  cannon: (g) => { braid(g, 1.1, ["#c93a34", "#f6e7c8"]); },
  fishtank: (g, live) => {
    const water = mesh(new THREE.BoxGeometry(C - 0.02, 1.26, C - 0.02), clear("#2fa8ea", 0.26, { side: THREE.DoubleSide }), [0, 0.64, 0]);
    water.renderOrder = 5;
    live.add(water);
    for (let i = 0; i < 9; i++) g.add(mesh(cone(0.07, 0.5 + (i % 3) * 0.25, 7), i % 2 ? "#4fbf6a" : "#3aa557", [Math.sin(i * 2.3) * 1.2, 0.3, Math.cos(i * 2.3) * 1.2]), mesh(rock(0.14, 0), mat("#d8c49a", { flatShading: true }), [Math.sin(i * 1.7 + 1) * 1.05, 0.05, Math.cos(i * 1.7 + 1) * 1.05]));
    const fish = (k: number, c: string) => {
      const f = group(mesh(ball(k, 14), mat(c, { roughness: 0.3 }), [0, 0, 0], [0, 0, 0], [0.6, 0.9, 1.3]), mesh(cone(k * 0.7, k, 8), c, [0, 0, -k * 1.5], [Math.PI / 2, 0, 0], [0.4, 1, 1]));
      for (const s of [-1, 1]) f.add(mesh(ball(k * 0.24, 8), "#ffffff", [s * k * 0.42, k * 0.25, k * 0.75]), mesh(ball(k * 0.12, 6), "#1b1f2e", [s * k * 0.5, k * 0.27, k * 0.94]));
      fuse(f);
      live.add(f);
      return f;
    };
    const small = [fish(0.09, "#ff8a2b"), fish(0.08, "#ffd166"), fish(0.09, "#ff5fa2")], fat = fish(0.27, "#ff7a45");
    fat.position.set(1, 0.85, 0.9);
    return { tick: (dt: number, a: Around) => {
      small.forEach((f, i) => { const q = a.t * (0.5 + i * 0.13) + i * 2; f.position.set(Math.sin(q) * 1.15, 0.5 + i * 0.22 + Math.sin(a.t * 1.3 + i) * 0.08, Math.cos(q) * 1.15); f.rotation.y = q + Math.PI / 2; });
      fat.position.y = 0.85 + Math.sin(a.t) * 0.07;
      const me = a.me();
      if (me) { const w = Math.atan2(me.x - 1, me.z - 0.9) - fat.rotation.y; fat.rotation.y += Math.atan2(Math.sin(w), Math.cos(w)) * Math.min(1, dt * 2); }
    } };
  },
  disco: (_g, live) => {
    const COL = ["#ff5fa2", "#ffd166", "#4cc9f0", "#80ed99", "#c77dff"].map((c) => new THREE.Color(c)), tiles = new THREE.InstancedMesh(new THREE.BoxGeometry(0.7, 0.03, 0.7), new THREE.MeshBasicMaterial(), 16), o = new THREE.Object3D(), c = new THREE.Color();
    for (let i = 0; i < 16; i++) { o.position.set(((i % 4) - 1.5) * 0.73, 0.012, (Math.floor(i / 4) - 1.5) * 0.73); o.updateMatrix(); tiles.setMatrixAt(i, o.matrix); }
    tiles.frustumCulled = false;
    live.add(tiles);
    let beat = -1;
    return { tick: (_dt, a) => {
      const k = Math.floor(a.t * 2.2);
      if (k !== beat) { beat = k; for (let i = 0; i < 16; i++) tiles.setColorAt(i, c.copy(COL[(i * 7 + k * 3 + (i >> 2)) % 5]).multiplyScalar(0.62)); tiles.instanceColor!.needsUpdate = true; }
    } };
  },
};

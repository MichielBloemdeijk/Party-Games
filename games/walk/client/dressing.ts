import * as THREE from "three";
import { clock, patch } from "../../../core/client/shade.ts";
import { Town } from "../../../core/client/town.ts";
import { AIR } from "./air.ts";
import { cow } from "./props.ts";
import { dry, BARRIER, LANE, SPLIT, TITLE, YARD, ZONE, bumpsIn, rails, type Kind } from "./road.ts";
import type { Entry } from "../spec.ts";
import type { World } from "./road.ts";
import { SEA, luck, type Path } from "./path.ts";
import { G, drawn, mat, put, still } from "./shapes.ts";

/** What a piece of road needs to know to put things next to it. */
export interface Piece {
  g: THREE.Group; P: Path; W: World; L: Entry<"levels">; x0: number; x1: number;
  kind: Kind; at: number; part: number; light: boolean; stretch: number; last: number;
  offered: (part: number) => [string, string];
  /** Put what turns in here. */
  spin: Set<THREE.Object3D>;
  /** What stands still, and becomes one shape. */
  fixed?: THREE.Group;
}
const boards = new Map<string, THREE.Material>();
/** A painted board. The first line is big. */
export function board(text: string, sub = "", back = "#2f4a66", ink = "#fff6e0", glow = 0, wide = 1): THREE.Material {
  const key = [text, sub, back, ink, wide].join("|");
  let m = boards.get(key);
  if (!m) {
    const map = drawn(wide > 1 ? 1024 : 512, (g, all) => {
      const s = 512, w = s * wide; g.scale(all / w, all / s);
      g.fillStyle = back; g.fillRect(0, 0, w, s);
      g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(16, 16, w - 32, s - 32);
      g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
      const words = text.split(" "), lines = words.length > 1 && text.length > 9 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : [text];
      let px = wide > 1 ? 300 : 170;
      do g.font = `900 ${px}px system-ui, sans-serif`; while (Math.max(...lines.map((l) => g.measureText(l).width)) > w * 0.84 && (px -= 8) > 30);
      const mid = sub ? s * 0.4 : s / 2;
      lines.forEach((l, i) => g.fillText(l, w / 2, mid + (i - (lines.length - 1) / 2) * px * 1.02));
      if (sub) { let q = wide > 1 ? 110 : 64; do g.font = `700 ${q}px system-ui, sans-serif`; while (g.measureText(sub).width > w * 0.84 && (q -= 4) > 20); g.fillText(sub, w / 2, s * 0.84); }
    });
    boards.set(key, (m = glow ? new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.5, 1.5) }) : new THREE.MeshLambertMaterial({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.28 })));
  }
  return m;
}
const FACE = new THREE.PlaneGeometry(1, 1).rotateY(-Math.PI / 2);
const wood = "#6d5040", dark = "#2c2a38";
const wires = new THREE.LineBasicMaterial({ color: "#1d1a26" }), rope = new THREE.LineBasicMaterial({ color: "#e0c79a" });

/** Everything next to and on the road that does not move. */
export function dress(D: Piece): void {
  const { g, P, W, x0, x1, kind, at, part, light } = D, fixed = new THREE.Group(), edge = W.half + W.verge, v = new THREE.Vector3(), L = W.part;
  g.add(fixed); D.fixed = fixed;
  /** A group on the road: +x is ahead, +z is right. */
  const spot = (x: number, y: number, up = P.land(x, y)) => { const o = new THREE.Group(); P.at(x, y, up, o.position); o.rotation.y = -P.turn(x); fixed.add(o); return o; };
  const here = (x: number) => x >= x0 && x < x1, B = G.box, T = G.tube;
  const lines = (points: THREE.Vector3[], m: THREE.LineBasicMaterial) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), m); l.userData.own = true; g.add(l); };
  const post = (o: THREE.Object3D, h: number, z = 0, color = wood, r = 0.07) => put(o, T, mat(color), 0, h / 2, z, [r, h, r]);
  const plate = (o: THREE.Object3D, m: THREE.Material, y: number, z: number, w: number, h: number, x = -0.08) => { const p = put(o, FACE, m, x, y, z, [1, h, w], false); const b = put(o, B, mat(wood), 0, y, z, [0.1, h + 0.08, w + 0.08]); b.castShadow = true; return p; };
  // Telegraph poles go all the way, except through a tunnel and over the sea.
  if (!P.inTunnel(x0) && !P.inTunnel(x1) && P.river(x0) < 0.1 && kind !== "last") {
    const y = -edge - 1.6, o = spot(x0, y);
    put(o, T, mat("#4a3a34"), 0, 3.1, 0, [0.11, 6.6, 0.11]); put(o, B, mat("#4a3a34"), 0, 5.9, 0, [0.1, 0.12, 1.9]);
    const pts: THREE.Vector3[] = [];
    if (P.river(x1) < 0.1) for (const s of [-0.8, 0, 0.8]) for (let k = 0; k < 7; k++) for (const q of [k, k + 1]) { const x = x0 + (q / 7) * (x1 - x0), sag = ((q / 7) * (1 - q / 7)) * 4 * 0.9, h0 = P.h(x0) + P.land(x0, y), h1 = P.h(x1) + P.land(x1, y); P.at(x, y + s, 0, v); v.y = h0 + (h1 - h0) * (q / 7) + 5.95 - sag; pts.push(v.clone()); }
    if (pts.length) lines(pts, wires);
  }
  // A stone for every hundred metres
  for (let m = Math.ceil(x0 / 100) * 100; m < x1; m += 100) if (m > 0 && !P.inTunnel(m) && P.river(m) < 0.1) { const o = spot(m, W.half + 0.6); put(o, B, mat("#cfc7bb"), 0, 0.35, 0, [0.22, 0.75, 0.42]); put(o, G.half, mat("#cfc7bb"), 0, 0.72, 0, [0.11, 0.16, 0.21]); plate(o, board(String(m), "m", "#cfc7bb", "#3a3344"), 0.45, 0, 0.34, 0.34, -0.12); }
  // Announces what comes, at the start of a part
  if (here(at + 4) && part > 0 && kind !== "road" && kind !== "?" && kind !== "last" && kind !== "stop") { const o = spot(at + 4, -W.half - 0.9); post(o, 2.6, -0.5); post(o, 2.6, 0.5); plate(o, board(TITLE[kind][0], "", "#a8482f"), 2, 0, 1.7, 1.15); }

  if (kind === "bridge") {
    // Rocks that fell down the banks and lie in the water.
    for (const s of [-1, 1]) { const x = at + (s < 0 ? 0.28 : 0.72) * L - s * 0.6; if (x >= x0 && x < x1) for (let k = 0; k < 22; k++) { const y = (luck(k, 131 + s) - 0.5) * 78, r = 0.4 + luck(k, 133 + s) ** 2 * 1.5; if (Math.abs(y) < W.half + 1.2) continue; const o = spot(x - s * luck(k, 135 + s) * 2.2, y, -6.5); o.rotation.y = luck(k, 137) * 6; put(o, G.low, mat("#6b5d68", { rough: 0.95 }), 0, 0.1, 0, [r * 1.3, r * 0.9, r]); } }
    const a = at + ZONE.bridge[0] * L, b = at + ZONE.bridge[1] * L, pts: THREE.Vector3[] = [];
    for (let x = Math.max(a - 0.4, x0); x < Math.min(b + 0.4, x1); x += 0.62) { const o = spot(x, (luck(x * 3) - 0.5) * 0.12, -0.02 - Math.sin(((x - a) / (b - a)) * Math.PI) * 0.02); put(o, B, mat(luck(x) > 0.5 ? "#8d6a48" : "#7d5c40"), 0, -0.05, 0, [0.5, 0.1, 3.3]); }
    for (let x = a; x <= b; x += 4.4) if (here(x)) for (const s of [-1.75, 1.75]) { const o = spot(x, s, -0.1); put(o, T, mat("#5b4234"), 0, 0.55, 0, [0.06, 1.3, 0.06]); }
    for (let x = Math.max(a, x0); x < Math.min(b, x1) - 0.1; x += 1.1) for (const s of [-1.75, 1.75]) for (const z of [0.55, 1.1]) for (const q of [x, Math.min(b, x + 1.1)]) pts.push(P.at(q, s, z - Math.abs(Math.sin(((q - a) / 4.4) * Math.PI)) * 0.2, v).clone());
    if (pts.length) lines(pts, rope);
    for (const x of [a - 0.6, b + 0.6]) if (here(x)) for (const s of [-1.9, 1.9]) { const o = spot(x, s, -0.1); put(o, T, mat("#4a352a"), 0, 1.1, 0, [0.14, 2.6, 0.14]); put(o, G.ball, mat("#d8b98a"), 0, 2.45, 0, 0.17); }
  }
  if (kind === "mud") {
    // Ragged at both ends, clods along the dry path, and a boot that somebody lost
    const a = at + ZONE.mud[0] * L, b = at + ZONE.mud[1] * L, brown = mat("#5a3a26"), light_ = mat("#77503a");
    for (const e of [a, b]) for (let i = 0; i < 12; i++) { const x = e + (luck(i, e) - 0.5) * 1.6; if (here(x)) { const r = 0.45 + luck(i, 61) * 0.6; put(spot(x, ((i + 0.5) / 12 - 0.5) * W.half * 2, 0.05), G.coin, brown, 0, 0, 0, [r, 0.07, r * 0.8], false); } }
    for (let x = Math.max(a, x0); x < Math.min(b, x1); x += 0.75) { const mid = dry(P.seed, W, x - at), i = Math.round(x * 4); for (const s of [-1, 1]) if (luck(i, s + 63) < 0.8) { const r = 0.12 + luck(i, s + 65) * 0.2; put(spot(x + luck(i, 66) * 0.5, mid + s * (1.1 + luck(i, s + 67) * 0.35), 0.08), G.low, luck(i, s) < 0.5 ? brown : light_, 0, 0, 0, [r * 1.3, r * 0.6, r], false); } const y = (luck(i, 68) - 0.5) * 2 * W.half; if (Math.abs(y - mid) > 1.4) put(spot(x, y, 0.06), G.low, light_, 0, 0, 0, [0.5, 0.06 + luck(i, 69) * 0.1, 0.16], false); }
    const x = a + (b - a) * 0.6; if (here(x)) { const y = dry(P.seed, W, x - at) > 0 ? -1.9 : 1.9, o = spot(x, y, 0.02); put(o, G.tube, mat("#e8b52c"), 0, 0.3, 0, [0.15, 0.55, 0.15]).rotation.z = 0.3; put(o, G.soft, mat("#e8b52c"), 0.2, 0.08, 0, [0.42, 0.2, 0.26]); }
  }
  if (kind === "gap") {
    const a = at + ZONE.gap[0] * L, b = at + ZONE.gap[1] * L;
    for (let x = Math.max(a, x0); x < Math.min(b, x1); x += 1.3) { const o = spot(x, LANE - 0.35), h = 1.1 + luck(x, 2) * 0.35; put(o, G.low, mat(luck(x) > 0.5 ? "#41603f" : "#4b6b45"), 0, h / 2, 0, [0.95, h * 0.75, 0.42]); }
    if (here(a - 7)) { const o = spot(a - 7, edge - 0.6); post(o, 2.5); plate(o, board("Shortcut", "only a few", "#3e7a54"), 1.9, 0, 1.5, 1.2); }
  }
  if (kind === "hill" && here(at + 0.56 * L)) { const o = spot(at + 0.56 * L, edge - 0.3); post(o, 1.6); plate(o, board("Nice view", "", "#7a5a3a"), 1.3, 0, 1.2, 0.7); put(o, B, mat(wood), -1.4, 0.45, 0, [1.6, 0.1, 0.5]); for (const s of [-0.6, 0.6]) put(o, B, mat(wood), -1.4 + s, 0.2, 0, [0.12, 0.45, 0.4]); }
  if (kind === "fork") {
    const [l, r] = D.offered(part + 1 - 1), end = at + ZONE.fork[1] * L;
    // The nose of the island: cones, an arrow to each side, and a light that nobody can miss.
    for (const x of [at + SPLIT[0] * L - 1.5, at + SPLIT[0] * L + 0.5, at + SPLIT[1] * L - 0.6]) if (here(x)) { const o = spot(x, 0); put(o, G.cone, mat("#ff7a3c"), 0, 0.32, 0, [0.2, 0.64, 0.2]); put(o, T, mat("#ffffff"), 0, 0.34, 0, [0.125, 0.12, 0.125]); }
    if (here(at + SPLIT[0] * L + 2)) { const o = spot(at + SPLIT[0] * L + 2, 0); put(o, T, mat(dark), 0, 0.7, 0, [0.07, 1.4, 0.07]); plate(o, board("< >", "", "#e0a92e", "#2b2230", 1.4), 1.35, 0, 1, 0.75); }
    for (const [s, k, c] of [[-1, l, "#2f6f94"], [1, r, "#9a4a6e"]] as const) if (here(at + 0.2 * L)) { const o = spot(at + 0.2 * L, s * (W.half + 4.6)); for (const z of [-0.9, 0.9]) put(o, T, mat(dark), 0.08, 1.7, z, [0.07, 3.4, 0.07]); plate(o, board(TITLE[k as Kind][0], s < 0 ? "left" : "right", c), 2.9, 0, 2.5, 1.5); }
  }
  if (kind === "piano" && here(at + ZONE.piano[1] * L)) {
    const o = spot(at + ZONE.piano[1] * L, 0, 0);
    for (const s of [-1, 1]) put(o, T, mat(dark), 0, 2.2, s * (W.half + 0.4), [0.08, 4.4, 0.08]);
    plate(o, board("Pianos here please", "", "#5b4694"), 4, 0, 3.4, 1.3);
  }
  if (kind === "dog" && here(at + 0.32 * L)) farm(spot(at + 0.32 * L, -15, P.land(at + 0.32 * L, -15)), spot(at + 0.3 * L, -edge - 0.8));
  if (kind === "cows" || kind === "dog") for (let x = x0; x < x1; x += 2.5) for (const s of [-1, 1]) { const o = spot(x, s * (edge + 0.5)); put(o, B, mat("#8a6f58"), 0, 0.5, 0, [0.12, 1.1, 0.12]); for (const h of [0.45, 0.85]) put(o, B, mat("#97795f"), 1.25, h, 0, [2.5, 0.09, 0.05]); }
  if (kind === "stop") {
    const x = at + ZONE.stop[0] * L + 12;
    if (here(x)) {
      const o = spot(x, edge - 0.3);
      // The shelter, with a bench and a very old timetable
      put(o, B, mat("#3f5f74"), 0, 2.65, 0, [6.4, 0.14, 2.3]); for (const [a, b] of [[-3, -0.9], [3, -0.9], [-3, 0.9], [3, 0.9]]) put(o, B, mat("#33485c"), a, 1.3, b, [0.12, 2.7, 0.12]);
      put(o, B, mat("#9fc4d6", { clear: 0.35 }), 0, 1.4, 1, [6, 2, 0.06], false); put(o, B, mat(wood), 0, 0.5, 0.5, [4.6, 0.1, 0.6]); for (const s of [-1.9, 1.9]) put(o, B, mat(dark), s, 0.25, 0.5, [0.12, 0.5, 0.5]);
      put(o, B, GLOW, 0, 2.55, 0, [4, 0.05, 0.3], false);
      const s = spot(x - 5, W.half + 0.8); post(s, 3, 0, dark); plate(s, board("BUS", "last one left", "#e0a92e", "#2b2230"), 2.7, 0, 1.1, 1);
    }
  }
  if (kind === "crossing") railway(D, spot, here);
  if (kind === "station") station(D, spot, here);
  if (kind === "last") village(D, spot, here);
  // What somebody left on the road, and everybody stumbles over
  for (const p of [part, part + 1]) for (const b of x0 < 0 ? [] : bumpsIn(P.seed, p, W, P.kind(p * L + 1))) if (here(b.x) && Math.floor(b.x / L) === p && (kind !== "last" || b.x < at + stretchEnd(D))) {
    const o = spot(b.x, b.y, 0.03), r = luck(b.x, 3) * 6.28; o.rotation.y += r;
    if (b.kind === "branch") { put(o, T, mat("#6b4a34"), 0, 0.08, 0, [0.07, 1.5, 0.07]).rotation.set(Math.PI / 2, 0, 0.1); put(o, T, mat("#6b4a34"), 0.24, 0.13, 0.2, [0.04, 0.7, 0.04]).rotation.set(1.2, 0, -0.9); put(o, T, mat("#7a5640"), -0.2, 0.14, -0.3, [0.035, 0.6, 0.035]).rotation.set(1.9, 0, 0.8); for (let i = 0; i < 3; i++) put(o, G.low, mat("#7d8a3a"), 0.4 - i * 0.35, 0.16, 0.45 - i * 0.4, [0.16, 0.07, 0.13]); }
    else if (b.kind === "brick") for (let i = 0; i < 3; i++) put(o, G.soft, mat(i ? "#b0533f" : "#c8694e"), i * 0.3 - 0.3, 0.09, luck(b.x, i) * 0.5 - 0.25, [0.42, 0.17, 0.21]).rotation.y = luck(b.x, i + 4) * 3;
    else if (b.kind === "bag") { put(o, G.ball, mat("#2f3340"), 0, 0.24, 0, [0.34, 0.28, 0.3]); put(o, G.cone, mat("#2f3340"), 0, 0.54, 0, [0.1, 0.2, 0.1]); put(o, G.ball, mat("#c9c3b4"), 0.3, 0.09, 0.2, [0.11, 0.09, 0.09]); }
    else { put(o, G.spot, HOLE, 0, 0.006, 0, [0.5, 1, 0.4], false); for (let i = 0; i < 7; i++) put(o, G.low, mat("#4a4552"), Math.cos(i * 0.9) * 0.52, 0.02, Math.sin(i * 0.9) * 0.43, [0.12, 0.05, 0.1]); }
  }
  if (kind !== "last" && kind !== "tunnel" && kind !== "bridge") country(D, spot, here);
  still(fixed);
  if (light) fixed.traverse((o) => { o.castShadow = false; });
}
const HOLE = new THREE.MeshBasicMaterial({ color: "#120e14" });
const stretchEnd = (D: Piece) => D.stretch - 14;
/** Lit things that only shine when it gets dark, like windows. */
const lit = (day: number, night: string) => { const m = new THREE.MeshBasicMaterial({ color: night }); m.userData.day = day; m.userData.night = new THREE.Color(night); return m; };
export const GLOW = lit(0.42, "#ffd98a"), NEON = lit(1, "#ff5a8c");
type Spot = (x: number, y: number, up?: number) => THREE.Group;

/** What people put in the country: windmills, farms, hay, a gate, a bench, and signs that nobody reads. */
function country(D: Piece, spot: Spot, here: (x: number) => boolean): void {
  const { P, W, x0, kind, L } = D, i = Math.round(x0 / 30), edge = W.half + W.verge, B = G.box, coast = L.plants === "coast", at = (k: number) => x0 + 3 + luck(i * 7, k) * 24;
  if (L.plants !== "forest" && ((i % 5) + 5) % 5 === 1) { const s = coast || luck(i, 70) < 0.6 ? -1 : 1, y = s * (34 + luck(i, 71) * 14); mill(spot(at(72), y), D, 1.25 + luck(i, 73) * 0.35, i); }
  if (coast && x0 >= 0 && P.river(x0 + 15) < 0.01 && !P.inTunnel(x0)) groyne(D, spot, i);
  if (L.plants !== "forest" && ((i % 5) + 5) % 5 === 3) { const s = coast || luck(i, 74) < 0.5 ? -1 : 1, x = at(75), y = s * (33 + luck(i, 76) * 12), o = spot(x, y); o.rotation.y += s > 0 ? Math.PI : 0; farmhouse(o, i); }
  if (L.plants === "field" && luck(i, 77) < 0.5) for (let k = 0; k < 4; k++) { const o = spot(at(78 + k), -(15 + luck(i, 80 + k) * 9)); put(o, G.coin, mat(k % 2 ? "#d9b866" : "#cda551"), 0, 0.72, 0, [0.78, 1.3, 0.78]).rotation.z = Math.PI / 2; o.rotation.y += luck(i, 84 + k) * 3; }
  if (L.plants === "forest" && luck(i, 86) < 0.6) for (let k = 0; k < 5; k++) { const o = spot(at(87), 9 * (luck(i, 88) < 0.5 ? -1 : 1)); put(o, G.tube, mat(k % 2 ? "#7a5b44" : "#8a694e"), 0, 0.3 + (k > 2 ? 0.5 : 0), (k % 3) * 0.62 - 0.6 + (k > 2 ? 0.3 : 0), [0.3, 3, 0.3]).rotation.z = Math.PI / 2; }
  // Cows, who have seen a bus before
  if (L.plants !== "forest" && luck(i, 98) < 0.75) for (let k = 0; k < 3; k++) { const y = -(14 + luck(i, 99 + k) * 12), x = at(102 + k); if (x > D.x1 - 1) continue; const o = spot(x, y); o.rotation.y += luck(i, 105 + k) * 6.28; const g = new THREE.Group(), f = new THREE.Group(); g.add(f); cow(g, f); g.scale.setScalar(1.15); o.add(g); }
  // White posts with a red band along the road
  for (let x = Math.ceil(x0 / 15) * 15; here(x); x += 15) if (P.river(x) < 0.05 && !(kind === "station" || kind === "crossing" || kind === "gap")) for (const s of [-1, 1]) { const o = spot(x + 4, s * (W.half + 0.75)); put(o, G.soft, mat("#e8e2d8"), 0, 0.42, 0, [0.11, 0.9, 0.13]); put(o, B, REFLECT, -0.062, 0.68, 0, [0.01, 0.13, 0.09], false); put(o, B, mat("#3a3644"), 0, 0.8, 0, [0.115, 0.1, 0.135]); }
  if (luck(i, 90) < 0.35 && kind === "road") { const o = spot(at(91), -edge - 0.2); put(o, G.soft, mat("#8a6a4c"), 0, 0.5, 0, [1.8, 0.1, 0.5]); put(o, G.soft, mat("#8a6a4c"), 0, 0.9, -0.24, [1.8, 0.35, 0.08]); for (const s of [-0.7, 0.7]) put(o, B, mat("#3a3644"), s, 0.24, 0, [0.1, 0.5, 0.4]); }
}
const REFLECT = new THREE.MeshBasicMaterial({ color: "#ff4a3a" });

/** A windmill. The sails turn, so they are not part of the rest. */
function mill(o: THREE.Object3D, D: Piece, s: number, seed: number): void {
  const thatch = mat("#7c5f45"), cap = mat("#4c3a38"), white = mat("#e9e2d2"), red = mat("#a8483a"); o.scale.setScalar(s); o.rotation.y += luck(seed, 95) * 0.9 - 0.45;
  put(o, FRUSTUM, mat("#9c5a48"), 0, 1.6, 0, [2.9, 3.4, 2.9]); put(o, FRUSTUM, thatch, 0, 6, 0, [2.35, 6, 2.35]); put(o, G.coin, white, 0, 3.3, 0, [3.7, 0.16, 3.7]); for (let i = 0; i < 16; i++) put(o, G.box, white, Math.cos(i * 0.3927) * 3.6, 3.75, Math.sin(i * 0.3927) * 3.6, [0.07, 0.8, 0.07]); put(o, G.ring, white, 0, 4.15, 0, [3.6, 0.5, 3.6]);
  put(o, G.ball, cap, 0, 9.3, 0, [1.95, 1.5, 1.75]); put(o, G.tube, cap, -1.9, 9.6, 0, [0.2, 1.6, 0.2]).rotation.z = Math.PI / 2; put(o, G.box, mat("#4a3040"), -2.65, 1.2, 0, [0.4, 2, 1]);
  for (const [y, a] of [[1.9, 1.1], [1.9, -1.1], [6, 0.7], [6, -0.7], [7.6, 0]] as const) { const w = put(o, G.box, GLOW, -Math.cos(a) * (y < 3 ? 2.62 : 2.42 - y * 0.075), y, Math.sin(a) * (y < 3 ? 2.62 : 2.42 - y * 0.075), [0.12, 0.7, 0.5], false); w.rotation.y = a; }
  const sails = new THREE.Group(), g = new THREE.Group(); g.add(sails); D.g.add(g); o.updateWorldMatrix(true, false); g.applyMatrix4(o.matrixWorld);
  for (let i = 0; i < 4; i++) { const a = new THREE.Group(); a.rotation.x = (i * Math.PI) / 2; sails.add(a); put(a, G.box, red, 0, 3.4, 0, [0.18, 6.8, 0.2]); put(a, G.box, mat("#ece2cc"), 0.05, 4.2, 0.62, [0.05, 5, 1]); for (let k = 0; k < 6; k++) put(a, G.box, red, 0, 1.8 + k * 0.96, 0.6, [0.12, 0.07, 1.1]); }
  put(sails, G.ball, red, 0, 0, 0, 0.35); still(sails); sails.position.set(-2.75, 9.6, 0); sails.rotation.x = luck(seed, 96) * 6; sails.userData.speed = 0.45 + luck(seed, 97) * 0.4; D.spin.add(sails);
}
const FRUSTUM = new THREE.CylinderGeometry(0.72, 1, 1, 8);
function farmhouse(o: THREE.Object3D, n: number): void {
  const wall = mat(luck(n, 1) < 0.5 ? "#a65a45" : "#d9cdb8"), roof = mat(luck(n, 2) < 0.5 ? "#5b4048" : "#8a4a3c"); put(o, G.box, wall, 0, 1.6, 0, [12, 3.2, 7]); gable(o, wall, roof, 12, 7, 3.2, 3.9);
  for (const x of [-4.4, -1.6, 3.4]) { put(o, G.box, mat("#efe8da"), x, 1.7, 3.5, [1.5, 1.5, 0.08]); put(o, G.box, GLOW, x, 1.7, 3.54, [1.15, 1.15, 0.08], false); put(o, G.box, mat("#efe8da"), x, 1.7, 3.6, [0.08, 1.2, 0.06]); } put(o, G.box, mat("#3f6a50"), 0.9, 1.15, 3.52, [1.1, 2.2, 0.08]); put(o, G.box, mat("#8a4f48"), -3, 6.6, 0, [0.8, 1.8, 0.8]);
  put(o, G.tube, mat("#a8adb8"), 9, 3, -1.5, [1.5, 6, 1.5]); put(o, G.half, mat("#c3c8d2"), 9, 6, -1.5, [1.5, 1, 1.5]);
}
/** A roof with two sides, along x. */
function gable(o: THREE.Object3D, wall: THREE.Material, roof: THREE.Material, w: number, d: number, y: number, up: number): void { put(o, PRISM, wall, 0, y, 0, [w - 0.3, up - 0.25, d - 0.3]); const l = Math.hypot(d / 2 + 0.4, up), a = Math.atan2(up, d / 2); for (const s of [-1, 1]) { const r = put(o, G.box, roof, 0, y + up / 2 - 0.05, (s * (d / 2 + 0.25)) / 2, [w + 0.7, 0.2, l + 0.1]); r.rotation.x = s * a; } }
const PRISM = (() => { const g = new THREE.BufferGeometry(), p: number[] = []; const a = [-0.5, 0, 0.5], b = [0.5, 0, 0.5], c = [0.5, 0, -0.5], d = [-0.5, 0, -0.5], e = [-0.5, 1, 0], f = [0.5, 1, 0]; for (const t of [[a, b, f], [a, f, e], [c, d, e], [c, e, f], [b, c, f], [d, a, e]]) for (const v of t) p.push(...v); g.setAttribute("position", new THREE.Float32BufferAttribute(p, 3)); g.computeVertexNormals(); g.setIndex(Array.from({ length: p.length / 3 }, (_, i) => i)); return g; })();

function farm(o: THREE.Object3D, kennel: THREE.Object3D): void {
  farmhouse(o, 1); o.rotation.y += 0.06;
  put(kennel, G.soft, mat("#b5713e"), 0, 0.5, 0, [1.3, 1, 1.1]); for (const s of [-1, 1]) { const r = put(kennel, G.box, mat("#6b2f35"), 0, 1.15, s * 0.32, [1.5, 0.08, 0.85]); r.rotation.x = s * 0.7; } put(kennel, G.box, mat("#1b1420"), 0, 0.42, 0.56, [0.6, 0.7, 0.02]);
}

/** A row of old posts into the sea, and rocks that got left behind. */
function groyne(D: Piece, spot: Spot, i: number): void {
  const { P, x0 } = D, wood = mat("#4a3b3a"), rock = mat("#6f6878", { rough: 0.95 }), x = x0 + 6 + luck(i, 120) * 16, s = P.shore(x);
  for (let k = 0; k < 13; k++) { const y = s - 3.6 + k * 1.05, h = 1.5 - k * 0.05 + luck(i * 9 + k, 121) * 0.35, o = spot(x + (luck(k, 122) - 0.5) * 0.14, y, SEA - 0.9 - P.h(x)); put(o, G.tube, wood, 0, h / 2 + 0.3, 0, [0.15, h + 0.5, 0.15]).rotation.z = (luck(k + i, 123) - 0.5) * 0.12; }
  for (let k = 0; k < 6; k++) { const rx = x0 + luck(i * 5 + k, 124) * 29, y = P.shore(rx) + (luck(k + i, 125) - 0.6) * 7, r = 0.28 + luck(k * 3 + i, 126) ** 2 * 0.9, o = spot(rx, y, P.land(rx, y)); o.rotation.y = luck(k, 127) * 6; put(o, G.low, rock, 0, r * 0.2, 0, [r * 1.3, r * 0.8, r]); }
}

/** Rails across the road, with red lights that blink. The barriers and the train move, so they are in props.ts. */
function railway(D: Piece, spot: Spot, here: (x: number) => boolean): void {
  const { W, part, P } = D, x = rails(part, W);
  if (!here(x)) return;
  const o = spot(x, 0, 0), reach = 100;
  put(o, G.box, mat("#6a5f63"), 0, -0.12, 0, [3.6, 0.22, reach * 2]); put(o, G.box, mat("#57505c"), 0, 0.045, 0, [3.1, 0.05, W.half * 2 + 1.4]);
  for (let z = -reach; z < reach; z += 1.5) if (Math.abs(z) > W.half + 0.6) put(o, G.box, mat("#5a4334"), 0, 0.02, z, [2.5, 0.12, 0.34]);
  for (const s of [-0.75, 0.75]) put(o, G.box, STEEL, s, 0.1, 0, [0.1, 0.12, reach * 2]);
  void P;
}
const STEEL = mat("#b9bccb", { metal: 0.7, rough: 0.3 });

/** Two pumps under a roof full of light, a small shop, and coffee. */
function station(D: Piece, spot: Spot, here: (x: number) => boolean): void {
  const { W, at } = D, x = at + 0.5 * W.part;
  if (!here(x)) return;
  const o = spot(x, YARD - 0.4, 0.05), white = mat("#efeae2"), red = mat("#e0483c"), dark = mat("#2f3240"), pale = mat("#cfd3dc");
  put(o, G.soft, white, 0, 4.7, 0, [17, 0.7, 6.4]); put(o, G.box, red, 0, 4.72, -3.24, [17, 0.34, 0.06]); put(o, G.box, NEON, 0, 4.42, -3.25, [17, 0.07, 0.07], false);
  for (const [a, b] of [[-3.8, 0], [3.8, 0]] as const) for (const k of [-1.9, 1.9]) put(o, G.box, WHITE, a + k, 4.33, b, [1.7, 0.06, 3.4], false);
  for (const s of [-1, 1]) { put(o, G.soft, white, s * 5, 2.2, 0.6, [0.4, 4.6, 0.4]); const p = s * 5 - s * 1.5; put(o, G.soft, pale, p, 0.14, 0.6, [2.2, 0.26, 1.3]); put(o, G.soft, red, p, 1.2, 0.6, [0.95, 2, 0.65]); put(o, G.box, WHITE, p, 1.68, 0.26, [0.66, 0.34, 0.04], false); put(o, G.box, dark, p, 1.12, 0.26, [0.66, 0.36, 0.04]); for (const k of [-0.56, 0.56]) { put(o, G.soft, dark, p + k, 1.15, 0.6, [0.12, 0.5, 0.24]); put(o, G.tube, dark, p + k * 1.15, 0.72, 0.6, [0.03, 0.9, 0.03]); } }
  put(o, G.soft, white, 0, 1.75, 8, [15, 3.6, 5]); put(o, G.box, red, 0, 3.5, 5.44, [15.1, 0.5, 0.1]); put(o, G.box, WARM, -2.4, 1.6, 5.46, [8.6, 2.1, 0.06], false); put(o, G.box, WARM, 5.2, 1.35, 5.46, [1.7, 2.6, 0.06], false);
  for (let i = 0; i < 5; i++) put(o, G.box, white, -6.7 + i * 2.15, 1.6, 5.42, [0.12, 2.2, 0.08]); for (let i = 0; i < 9; i++) put(o, G.box, mat(["#e0483c", "#f2b33c", "#4a9ad4", "#6fb35a"][i % 4]), -6 + i * 0.85, 0.95 + (i % 2) * 0.05, 5.38, [0.55, 0.8, 0.04]);
  const s = spot(x - 14, W.half + 1.3); put(s, G.soft, white, 0, 3.1, 0, [0.4, 6.2, 1.9]); put(s, FACE, board("COFFEE", "open all night", "#d8402f", "#fff6e0", 1), -0.22, 4.7, 0, [1, 2.4, 1.7], false); put(s, FACE, board("2.19", "too much", "#1d2030", "#ffd84a", 1), -0.22, 2.6, 0, [1, 1.3, 1.7], false);
  const t = spot(x - 4, YARD - 3.4, 0.05); put(t, G.soft, mat("#8a6a4c"), 0, 0.82, 0, [2.2, 0.1, 0.8]); for (const k of [-0.9, 0.9]) put(t, G.box, dark, k, 0.4, 0, [0.08, 0.8, 0.6]);
}
const WHITE = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.7, 1.75, 1.85) }), WARM = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.05, 0.55) });

const o_ = (D: Piece) => { const g = D.fixed!; return g; };
/** A single strip of pennants for each string of bulbs. Their top edge stays on the cable. */
const CLOTH = patch(new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }), {
  key: "walk-flags", uniforms: { time: clock }, head: "uniform float time;", attributes: "attribute float drop;",
  move: `float wind = sin(position.z * 1.4 - time * 3.2 + drop * 3.) + .3 * sin(time * 7. + position.x * 2.);
    transformed.x += drop * (.16 + .22 * wind);
    transformed.y += drop * .06 * wind * wind;`,
});
const FLAGS = ["#ff5257", "#ffcb46", "#44ded6", "#fff5d0", "#ff7fa1"].map((c) => new THREE.Color(c));
function flags(D: Piece, x: number, cable: THREE.CatmullRomCurve3): void {
  const pos: number[] = [], rgb: number[] = [], drop: number[] = [], indices: number[] = [];
  for (let k = 1; k < 13; k++) {
    const color = FLAGS[(k + Math.floor(x)) % FLAGS.length], base = drop.length;
    for (const h of [0, 0.32, 1]) for (const side of [-1, 1]) {
      const t = (k + side * (1 - h) * 0.36) / 13, p = cable.getPoint(t), shade = side < 0 ? 1 : 0.76;
      pos.push(p.x, p.y - h * 0.96, p.z);
      rgb.push(color.r * shade, color.g * shade, color.b * shade); drop.push(h);
    }
    indices.push(base, base + 1, base + 2, base + 1, base + 3, base + 2, base + 2, base + 3, base + 4);
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute("color", new THREE.Float32BufferAttribute(rgb, 3));
  geo.setAttribute("drop", new THREE.Float32BufferAttribute(drop, 1));
  geo.setIndex(indices);
  const mesh = new THREE.Mesh(geo, CLOTH); mesh.userData.own = true; D.g.add(mesh);
}

/** Houses with their lights on, and the snack bar at the end. */
function village(D: Piece, spot: Spot, here: (x: number) => boolean): void {
  const { g, P, x0, x1, at, W, stretch } = D, edge = W.half + W.verge, end = at + stretch, mid = (x0 + x1) / 2;
  const ball = D.light ? G.low : G.ball;
  const town = new Town({ street: 0, lit: 0.62, walls: ["#a8604c", "#8c4c44", "#c9a27c", "#b8785c", "#7a4a50", "#d3b896"], roofs: ["#5b3c46", "#474660", "#7a4038"], seed: Math.round(x0 + 700) }), wall = new THREE.Group();
  let n = 0;
  // Narrow houses shoulder to shoulder, each a bit different, like in every old street.
  for (const s of [-1, 1]) for (let x = x0; x < x1;) { const w = 4.6 + luck(x * 3, s) * 3.2; if (x + w / 2 > at + 6 && x + w / 2 < end + 2 && x + w <= x1 + 1) { town.house({ x: x + w / 2 - mid, z: s * (edge + 5.4 + luck(x, s + 3) * 1.1), w: w - 0.1, d: 7, top: 5 + luck(x * 5, s) * 3.4, roof: "gable" }); n++; } x += w; }
  // Behind the glass: a frame, a shelf, and what they sell. Every shop sells one sort of thing.
  for (const s of [-1, 1]) for (let x = x0; x < x1;) {
    const w = 4.6 + luck(x * 3, s) * 3.2, c = x + w / 2;
    if (c > at + 6 && c < end + 2 && x + w <= x1 + 1) {
      const o = spot(c, s * (edge + 1.82 + luck(x, s + 3) * 1.1), 0), dark = mat("#3a2636"), sort = Math.floor(luck(x, s + 31) * 4), many = Math.floor(w / 0.62), wide = w - 1.1;
      put(o, G.box, dark, 0, 1.28, 0, [w - 0.7, 0.07, 0.12]);
      // A wooden front with panels below the glass, a door, and the name over all of it.
      const paint = mat(FRONTS[Math.floor(luck(x, s + 33) * FRONTS.length)]), side = luck(x, s + 34) < 0.5 ? -1 : 1, d = side * (w / 2 - 0.95);
      put(o, G.soft, paint, 0, 2.5, -s * 0.04, [w - 0.36, 0.52, 0.22]); put(o, G.box, dark, 0, 2.79, -s * 0.08, [w - 0.24, 0.07, 0.34]); put(o, G.box, paint, 0, 0.3, -s * 0.02, [w - 0.44, 0.6, 0.14]);
      for (let i = 0; i < 4; i++) put(o, G.box, dark, (i - 1.5) * (w - 1) / 4, 0.32, -s * 0.095, [(w - 1.6) / 4, 0.34, 0.02], false);
      for (const q of [-1, 1]) put(o, G.soft, paint, q * (w / 2 - 0.26), 1.3, -s * 0.04, [0.26, 2.6, 0.24]);
      put(o, G.soft, paint, d, 1.06, -s * 0.07, [0.98, 2.12, 0.12]); put(o, G.box, GLOW, d, 1.45, -s * 0.14, [0.62, 0.95, 0.02], false); put(o, G.box, dark, d, 1.45, -s * 0.15, [0.05, 0.95, 0.02], false); put(o, ball, mat("#ffcf4a"), d - side * 0.38, 0.98, -s * 0.16, 0.05); put(o, G.box, mat("#8d8794"), d, 0.06, -s * 0.3, [1.2, 0.12, 0.5]);
      const name = put(o, NAMES[sort], SHOP, -side * 0.4, 2.51, -s * 0.156, [2.5, 0.42, 1], false); name.rotation.y = s > 0 ? Math.PI : 0;
      for (let i = 0; i <= 3; i++) put(o, G.box, dark, (i / 3 - 0.5) * (w - 0.7), 1.45, 0, [0.07, 1.9, 0.1]);
      for (let i = 0; i < many; i++) {
        const q = ((i + 0.5) / many - 0.5) * wide, m = mat(GOODS[sort][i % 3]), h = 0.3 + luck(i, x) * 0.16;
        if (sort === 0) { put(o, G.tube, m, q, 1.32 + h * 0.6, 0, [0.09, h * 1.2, 0.09]); put(o, G.tube, m, q, 1.4 + h * 1.3, 0, [0.035, 0.2, 0.035]); }
        else if (sort === 1) put(o, ball, m, q, 1.42, 0, [0.24, 0.13, 0.14]);
        else if (sort === 2) { put(o, G.tube, dark, q, 1.4, 0, [0.03, 0.2, 0.03]); put(o, ball, m, q, 1.62, 0, [0.2, 0.16, 0.14]); }
        else put(o, G.box, m, q, 1.32 + h, 0, [0.4, h * 2, 0.1]);
        if (i % 2) put(o, G.box, m, q, 0.72 + h * 0.4, 0, [0.42, h * 0.8, 0.12]);
      }
    }
    x += w;
  }
  // Over the shop windows an awning, and now and then a sign that sticks out
  for (const s of [-1, 1]) for (let x = x0; x < x1;) { const w = 4.6 + luck(x * 3, s) * 3.2, c = x + w / 2; if (c > at + 6 && c < end + 2 && x + w <= x1 + 1 && luck(x, s + 21) < 0.6) { const o = spot(c, s * (edge + 1.25 + luck(x, s + 3) * 1.1), 0), k = Math.floor(luck(x, s + 22) * AWNINGS.length), many = Math.max(5, Math.round((w - 0.9) / 0.62)); for (let i = 0; i < many; i++) { const q = ((i + 0.5) / many - 0.5) * (w - 0.8), m = mat(i % 2 ? "#fff3e0" : AWNINGS[k]); put(o, G.box, m, q, 2.72, 0, [(w - 0.8) / many, 0.07, 1.5]).rotation.x = s * -0.42 * -1 * -1; put(o, ball, m, q, 2.4, s * -0.7, [(w - 0.8) / many / 2, 0.17, 0.05]); } if (luck(x, s + 23) < 0.5) { put(o, G.box, mat("#2c2434"), w / 2 - 0.5, 4.1, 0.1 * s, [0.06, 0.06, 1.3]); put(o, G.coin, mat(AWNINGS[(k + 1) % 5]), w / 2 - 0.5, 3.6, -0.35 * s, [0.42, 0.12, 0.42]).rotation.z = Math.PI / 2; } } x += w; }
  if (n) { P.at(mid, 0, -0.04, wall.position); wall.rotation.y = -P.turn(mid); const m = town.mesh(true); m.receiveShadow = false; wall.add(m); wall.userData.free = m.userData.free; g.add(wall); }
  // A pair of striped beacons marks the turn into the village.
  const gate = at + 10;
  if (here(gate)) {
    const posts = edge + 0.45;
    for (const side of [-1, 1]) {
      const o = spot(gate, side * posts, 0);
      put(o, G.box, mat("#332337"), 0, 3.35, 0, [0.46, 6.7, 0.46]);
      for (let j = 0; j < 11; j++) put(o, G.box, j % 2 ? mat("#e73850") : WARM, 0, 0.5 + j * 0.56, 0, [0.53, 0.55, 0.53]);
      put(o, G.low, BULBS[0], 0, 6.9, 0, 0.39);
      put(o, G.box, mat("#431f37"), 0, 3.25, 0, [0.67, 1.5, 2.8]);
      for (let j = -1; j <= 1; j++) for (const s of [-1, 1]) {
        put(o, G.box, BULBS[0], -0.36, 3.25 + 0.27 * s, side * j * 0.78, [0.08, 0.81, 0.3], false).rotation.x = side * s * 0.72;
      }
    }
    const cord = new THREE.CatmullRomCurve3([-1, -0.5, 0, 0.5, 1].map((t) => P.at(gate, t * posts, 5.85 + t * t * 0.75)));
    put(o_(D), new THREE.TubeGeometry(cord, 20, 0.035, 4), mat("#241f30"), 0, 0, 0, 1, false).userData.own = true;
    flags(D, gate, cord);
  }
  // Little lamps on one long cable over the road, more of them the closer you get
  for (let x = Math.ceil(x0 / 10) * 10; x < x1; x += x > end - 70 ? 10 : 20) if (x > at + 20 && x < end - 3) {
    const wide = edge + 2.2, hang = (y: number) => 8.2 - (1 - (y / wide) ** 2) * 1.2, line = Array.from({ length: 15 }, (_, k) => { const y = (k / 14 - 0.5) * 2 * wide; return P.at(x + Math.sin(k * 0.9 + x) * 0.05, y, hang(y)); });
    const cord = new THREE.CatmullRomCurve3(line);
    if (x % 20 === 0) flags(D, x, cord);
    const cable = put(o_(D), new THREE.TubeGeometry(cord, 26, 0.022, 4), mat("#241f30"), 0, 0, 0, 1, false); cable.userData.own = true;
    for (let k = 0; k < 13; k++) { const y = ((k + 0.5) / 13 - 0.5) * 2 * wide, o = spot(x + Math.sin(((y / wide + 1) * 7) * 0.9 + x) * 0.05, y, hang(y)); put(o, G.tube, mat("#241f30"), 0, -0.06, 0, [0.035, 0.09, 0.035], false); put(o, ball, BULBS[(k + Math.round(x / 10)) % 4], 0, -0.18, 0, [0.095, 0.12, 0.095], false); }
  }
  for (let x = x0 + 4; x < x1; x += 7) if (x > at + 8 && x < end - 4) for (const s of [-1, 1]) if (luck(x, s + 8) < 0.7) { const o = spot(x, s * (edge - 0.2)), k = luck(x, s + 9); if (k < 0.45) { put(o, G.soft, mat("#7a5440"), 0, 0.25, 0, [1.3, 0.5, 0.5]); for (let i = 0; i < 5; i++) put(o, G.low, mat(["#e8506a", "#ffd76a", "#c86ae0"][i % 3]), i * 0.26 - 0.52, 0.62, 0, 0.17); } else if (k < 0.75) { for (const q of [-0.45, 0.45]) put(o, G.ring, mat("#2c2a38"), q, 0.36, 0, [0.34, 0.4, 0.34]).rotation.x = Math.PI / 2; put(o, G.box, mat(k < 0.6 ? "#d9584f" : "#4a8ad0"), 0, 0.62, 0, [0.8, 0.07, 0.05]); put(o, G.box, mat("#2c2a38"), -0.3, 0.9, 0, [0.3, 0.07, 0.14]); } else { put(o, G.coin, mat("#5a6a78"), 0, 0.55, 0, [0.33, 1.1, 0.33]); } }
  if (!here(end - 0.01)) return;
  snackbar(spot(end + 7.4, 0, -0.02));
  // A line on the road in squares, and a cone of chips as big as a person
  const line = spot(end, 0, 0.05); for (let i = 0; i < 28; i++) put(line, G.box, mat((i + Math.floor(i / 14)) % 2 ? "#f6f0e2" : "#1d1a26"), Math.floor(i / 14) * 0.5 - 0.25, 0, (i % 14) * 0.5 - 3.25, [0.5, 0.02, 0.5]);
  for (const s of [-1, 1]) { const chips = spot(end + 1.4, s * (W.half + 1.9), 0); put(chips, G.cone, mat("#f3ead8"), 0, 0.95, 0, [0.75, 1.9, 0.75]).rotation.x = Math.PI; put(chips, G.cone, mat("#d8443c"), 0, 1.35, 0, [0.63, 1.12, 0.63]).rotation.x = Math.PI; for (let i = 0; i < 14; i++) { const c = put(chips, G.soft, FRIES, Math.cos(i * 2.4) * 0.45 * luck(i), 2.1 + luck(i, 2) * 0.35, Math.sin(i * 2.4) * 0.45, [0.14, 1, 0.14]); c.rotation.set((luck(i, 3) - 0.5) * 0.7, 0, (luck(i, 4) - 0.5) * 0.7); } }
}
const FRONTS = ["#2f5a56", "#7a3040", "#3a4a80", "#6a4a2c", "#4a5a34"];
/** What the shops are called, in one picture. */
const SHOP = new THREE.MeshLambertMaterial({ transparent: true, emissive: "#ffffff", emissiveIntensity: 0.5, map: drawn(512, (g, s) => { ["LATE WINE", "OLD BREAD", "NICE HATS", "SAD BOOKS"].forEach((t, i) => { g.font = "900 78px system-ui, sans-serif"; g.textAlign = "center"; g.textBaseline = "middle"; g.fillStyle = "#ffe9b0"; g.fillText(t, s / 2, (i + 0.5) * s / 4, s * 0.94); }); }) }); SHOP.emissiveMap = SHOP.map;
const NAMES = [0, 1, 2, 3].map((i) => { const p = new THREE.PlaneGeometry(1, 1), uv = p.attributes.uv; for (let k = 0; k < 4; k++) uv.setY(k, (3 - i + uv.getY(k)) / 4); return p; });
/** Bottles, bread, hats and books. */
const GOODS = [["#2f7a5c", "#8a3a4a", "#c98a2c"], ["#c9853c", "#a8602c", "#e0a85a"], ["#c2527e", "#4a68b8", "#3f8a78"], ["#b8423c", "#35608a", "#d8a03a"]];
const AWNINGS = ["#d8443c", "#3f8a78", "#e8a02c", "#4a68b8", "#c2527e"];
const BULBS = ["#ffd27a", "#ff8a6a", "#8ae0ff", "#ffa0d8"].map((c) => { const m = new THREE.MeshBasicMaterial({ color: c }); m.color.multiplyScalar(1.9); return m; }), FRIES = mat("#ffcf4a", { glow: 0.3 });

/** The end of every evening: an open hatch full of light, a name in neon, and the smell of hot fat. The road ends at its counter. Who works there is in finale.ts. */
function snackbar(o: THREE.Object3D): void {
  const cream = mat("#f3e6cc"), red = mat("#d8443c"), dark = mat("#2c2434"), steel = mat("#c9ccd8", { metal: 0.6, rough: 0.3 }), tile = mat("#ffe2a8", { glow: 0.42 }), wood = mat("#8a5a3a"), W = 13.4;
  // Outside: a red front, two walls, a roof and an awning.
  put(o, G.soft, red, -2.2, 0.5, 0, [0.5, 1.05, W + 1.2]); for (let i = 0; i < 15; i++) put(o, G.box, cream, -2.47, 0.52, -6.6 + i * 0.943, [0.02, 0.74, 0.5], false); for (const z of [-1, 1]) { put(o, G.soft, cream, 0.6, 1.75, z * (W / 2 + 0.35), [6, 3.7, 0.7]); put(o, G.soft, red, -2.46, 1.75, z * (W / 2 + 0.35), [0.14, 3.6, 0.8]); }
  put(o, G.soft, cream, 3.4, 1.75, 0, [0.4, 3.7, W + 1]); put(o, G.soft, dark, 0.5, 3.66, 0, [6.6, 0.34, W + 2]); put(o, G.soft, steel, -2.7, 1.1, 0, [1.15, 0.12, W + 0.5]);
  for (let i = 0; i < 16; i++) { const m = mat(i % 2 ? "#fff8ea" : "#e0483c"), z = -(W + 1.2) / 2 + (i + 0.5) * ((W + 1.2) / 16), s = put(o, G.box, m, -3.2, 3.14, z, [1.9, 0.08, (W + 1.2) / 16]); s.rotation.z = 0.34; put(o, G.ball, m, -4.08, 2.78, z, [0.09, 0.15, (W + 1.2) / 32]); }
  // Inside: warm tiles, a menu that shines, shelves, fryers, a grill, and lamps over the counter.
  put(o, G.box, tile, 1.2, 1.8, 0, [0.1, 3.3, W], false); put(o, G.box, wood, -0.4, 0.06, 0, [4, 0.1, W], false); for (let z = -6; z <= 6; z += 1.5) put(o, G.box, mat("#e0a860", { glow: 0.25 }), 1.13, 1.8, z, [0.03, 3.2, 0.04], false); for (const y of [1.2, 2.1]) put(o, G.box, mat("#e0a860", { glow: 0.25 }), 1.13, y, 0, [0.03, 0.04, W], false);
  for (const [z, a, b, c] of [[-4.2, "Fries", "2.19", "#8c2350"], [-1.35, "Kebab", "still warm", "#2f6f94"], [3.5, "Soup", "do not ask", "#3e7a54"]] as const) put(o, FACE, board(a, b, c, "#fff3c8", 1.2), 1.1, 2.55, z, [1, 1, 2.2], false);
  put(o, G.soft, steel, 0.5, 0.75, 0, [1.1, 1.3, W - 0.6], false); for (let i = 0; i < 4; i++) { const z = -5 + i * 1.25; put(o, G.soft, dark, 0.3, 1.42, z, [0.7, 0.1, 0.9], false); put(o, G.box, mat("#ffb52e", { glow: 0.5 }), 0.3, 1.475, z, [0.56, 0.02, 0.74], false); put(o, G.tube, steel, -0.1, 1.58, z, [0.02, 0.5, 0.02], false).rotation.z = 1.1; }
  put(o, G.tube, mat("#b0603a", { glow: 0.12 }), 0.35, 2.05, 5.6, [0.34, 1.15, 0.34], false); put(o, G.tube, mat("#8a4028"), 0.35, 2.68, 5.6, [0.24, 0.14, 0.24], false); put(o, G.box, mat("#ff5a2a", { glow: 1 }), 0.78, 2.05, 5.6, [0.05, 1, 0.6], false);
  for (let i = 0; i < 9; i++) if (i < 3 || i > 5) { const z = -6 + i * 1.5; put(o, G.tube, dark, -2.1, 2.75, z, [0.015, 0.5, 0.015], false); put(o, G.cone, red, -2.1, 2.5, z, [0.2, 0.2, 0.2], false); put(o, G.ball, WARM, -2.1, 2.4, z, 0.09, false); }
  // On the counter: sauces, napkins, a bell, and a row of paper cones.
  for (const [z, c] of [[-3.2, "#e8402f"], [-3, "#ffcf4a"], [-2.8, "#fff6e0"], [4, "#e8402f"], [4.2, "#ffcf4a"]] as const) { put(o, G.tube, mat(c), -2.75, 1.33, z, [0.065, 0.34, 0.065]); put(o, G.cone, mat(c), -2.75, 1.57, z, [0.05, 0.14, 0.05]); }
  put(o, G.half, steel, -2.9, 1.17, 3.1, 0.12); put(o, G.ball, dark, -2.9, 1.3, 3.1, 0.025); put(o, G.soft, dark, -2.7, 1.27, -4.4, [0.3, 0.22, 0.3]); put(o, G.box, mat("#ffffff"), -2.7, 1.4, -4.4, [0.2, 0.1, 0.2]);
  for (const z of [-5.6, -5.3, 5.4]) { put(o, G.cone, mat("#f6f0e2"), -2.7, 1.34, z, [0.12, 0.36, 0.12]).rotation.x = Math.PI; for (let i = 0; i < 5; i++) put(o, G.box, FRIES, -2.7 + Math.cos(i * 2.4) * 0.05, 1.56, z + Math.sin(i * 2.4) * 0.05, [0.03, 0.16, 0.03]); }
  // Its name
  for (const z of [-4, 4]) put(o, G.tube, dark, -1.6, 4, z, [0.07, 0.8, 0.07]); put(o, G.soft, dark, -1.6, 5.1, 0, [0.4, 2.3, 9.4]); put(o, FACE, board("SNACKS", "still open", "#2a1038", "#ffe05a", 1, 4), -1.82, 5.1, 0, [1, 2, 9], false); for (const y of [4.02, 6.18]) put(o, G.box, NEON, -1.84, y, 0, [0.1, 0.09, 9.3], false); for (const z of [-4.6, 4.6]) put(o, G.box, NEON, -1.84, 5.1, z, [0.1, 2.2, 0.09], false);
  void BARRIER;
}

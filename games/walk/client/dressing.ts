import * as THREE from "three";
import { LANE, TITLE, ZONE, type Kind } from "../road.ts";
import type { Entry, World } from "../spec.ts";
import { luck, type Path } from "./path.ts";
import { G, drawn, mat, put, still } from "./shapes.ts";

/** What a piece of road needs to know to put things next to it. */
export interface Piece {
  g: THREE.Group; P: Path; W: World; L: Entry<"levels">; x0: number; x1: number;
  kind: Kind; at: number; part: number; light: boolean; stretch: number; last: number;
  offered: (part: number) => [string, string];
}
const boards = new Map<string, THREE.Material>();
/** A painted board. The first line is big. */
function board(text: string, sub = "", back = "#2f4a66", ink = "#fff6e0", glow = 0): THREE.Material {
  const key = [text, sub, back, ink].join("|");
  let m = boards.get(key);
  if (!m) {
    const map = drawn(512, (g, s) => {
      g.fillStyle = back; g.fillRect(0, 0, s, s);
      g.strokeStyle = ink; g.lineWidth = 10; g.strokeRect(16, 16, s - 32, s - 32);
      g.fillStyle = ink; g.textAlign = "center"; g.textBaseline = "middle";
      const words = text.split(" "), lines = words.length > 1 && text.length > 9 ? [words.slice(0, Math.ceil(words.length / 2)).join(" "), words.slice(Math.ceil(words.length / 2)).join(" ")] : [text];
      let px = 170;
      do g.font = `900 ${px}px system-ui, sans-serif`; while (Math.max(...lines.map((l) => g.measureText(l).width)) > s * 0.84 && (px -= 8) > 30);
      const mid = sub ? s * 0.4 : s / 2;
      lines.forEach((l, i) => g.fillText(l, s / 2, mid + (i - (lines.length - 1) / 2) * px * 1.02));
      if (sub) { let q = 64; do g.font = `700 ${q}px system-ui, sans-serif`; while (g.measureText(sub).width > s * 0.84 && (q -= 4) > 20); g.fillText(sub, s / 2, s * 0.82); }
    });
    boards.set(key, (m = glow ? new THREE.MeshBasicMaterial({ map }) : new THREE.MeshLambertMaterial({ map, emissive: "#ffffff", emissiveMap: map, emissiveIntensity: 0.28 })));
  }
  return m;
}
const FACE = new THREE.PlaneGeometry(1, 1).rotateY(-Math.PI / 2);
const wood = "#6d5040", dark = "#2c2a38";
const wires = new THREE.LineBasicMaterial({ color: "#1d1a26" }), rope = new THREE.LineBasicMaterial({ color: "#e0c79a" });

/** Everything next to and on the road that does not move. */
export function dress(D: Piece): void {
  const { g, P, W, x0, x1, kind, at, part, light } = D, fixed = new THREE.Group(), edge = W.half + W.verge, v = new THREE.Vector3(), L = W.part;
  g.add(fixed);
  /** A group on the road: +x is ahead, +z is right. */
  const spot = (x: number, y: number, up = P.land(x, y)) => { const o = new THREE.Group(); P.at(x, y, up, o.position); o.rotation.y = -P.turn(x); fixed.add(o); return o; };
  const here = (x: number) => x >= x0 && x < x1, B = G.box, T = G.tube;
  const lines = (points: THREE.Vector3[], m: THREE.LineBasicMaterial) => { const l = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(points), m); l.userData.own = true; g.add(l); };
  const post = (o: THREE.Object3D, h: number, z = 0, color = wood, r = 0.07) => put(o, T, mat(color), 0, h / 2, z, [r, h, r]);
  const plate = (o: THREE.Object3D, m: THREE.Material, y: number, z: number, w: number, h: number, x = -0.08) => { const p = put(o, FACE, m, x, y, z, [1, h, w], false); const b = put(o, B, mat(wood), 0, y, z, [0.1, h + 0.08, w + 0.08]); b.castShadow = true; return p; };
  const lamp = (x: number, y: number, lit = true) => { const o = spot(x, y), s = y > 0 ? -1 : 1; post(o, 5, 0, dark, 0.07); put(o, B, mat(dark), 0, 5, s * 0.6, [0.08, 0.08, 1.3]); put(o, B, mat(dark), 0, 4.95, s * 1.2, [0.3, 0.12, 0.5]); if (lit) { put(o, B, GLOW, 0, 4.86, s * 1.2, [0.24, 0.06, 0.42], false); const c = put(o, SHINE, BEAM, 0, 2.4, s * 1.2, [1.9, 4.9, 1.9], false); c.receiveShadow = false; } };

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
    const a = at + ZONE.bridge[0] * L, b = at + ZONE.bridge[1] * L, pts: THREE.Vector3[] = [];
    for (let x = Math.max(a - 0.4, x0); x < Math.min(b + 0.4, x1); x += 0.62) { const o = spot(x, (luck(x * 3) - 0.5) * 0.12, -0.02 - Math.sin(((x - a) / (b - a)) * Math.PI) * 0.02); put(o, B, mat(luck(x) > 0.5 ? "#8d6a48" : "#7d5c40"), 0, -0.05, 0, [0.5, 0.1, 3.3]); }
    for (let x = a; x <= b; x += 4.4) if (here(x)) for (const s of [-1.75, 1.75]) { const o = spot(x, s, -0.1); put(o, T, mat("#5b4234"), 0, 0.55, 0, [0.06, 1.3, 0.06]); }
    for (let x = Math.max(a, x0); x < Math.min(b, x1) - 0.1; x += 1.1) for (const s of [-1.75, 1.75]) for (const z of [0.55, 1.1]) for (const q of [x, Math.min(b, x + 1.1)]) pts.push(P.at(q, s, z - Math.abs(Math.sin(((q - a) / 4.4) * Math.PI)) * 0.2, v).clone());
    if (pts.length) lines(pts, rope);
    for (const x of [a - 0.6, b + 0.6]) if (here(x)) for (const s of [-1.9, 1.9]) { const o = spot(x, s, -0.1); put(o, T, mat("#4a352a"), 0, 1.1, 0, [0.14, 2.6, 0.14]); put(o, G.ball, mat("#d8b98a"), 0, 2.45, 0, 0.17); }
  }
  if (kind === "gap") {
    const a = at + ZONE.gap[0] * L, b = at + ZONE.gap[1] * L;
    for (let x = Math.max(a, x0); x < Math.min(b, x1); x += 1.3) { const o = spot(x, LANE - 0.35), h = 1.1 + luck(x, 2) * 0.35; put(o, G.low, mat(luck(x) > 0.5 ? "#41603f" : "#4b6b45"), 0, h / 2, 0, [0.95, h * 0.75, 0.42]); }
    if (here(a - 7)) { const o = spot(a - 7, edge - 0.6); post(o, 2.5); plate(o, board("Shortcut", "only a few", "#3e7a54"), 1.9, 0, 1.5, 1.2); }
  }
  if (kind === "hill" && here(at + 0.56 * L)) { const o = spot(at + 0.56 * L, edge - 0.3); post(o, 1.6); plate(o, board("Nice view", "", "#7a5a3a"), 1.3, 0, 1.2, 0.7); put(o, B, mat(wood), -1.4, 0.45, 0, [1.6, 0.1, 0.5]); for (const s of [-0.6, 0.6]) put(o, B, mat(wood), -1.4 + s, 0.2, 0, [0.12, 0.45, 0.4]); }
  if (kind === "fork") {
    const [l, r] = D.offered(part + 1 - 1), end = at + ZONE.fork[1] * L;
    for (let x = Math.max(at + 0.3 * L, x0); x < Math.min(end, x1); x += 4) { const o = spot(x, 0); put(o, G.cone, mat("#ff7a3c"), 0, 0.32, 0, [0.2, 0.64, 0.2]); put(o, T, mat("#ffffff"), 0, 0.34, 0, [0.125, 0.12, 0.125]); }
    for (const x of [at + 0.34 * L, end - 1]) if (here(x)) for (const [s, k, c] of [[-1, l, "#2f6f94"], [1, r, "#9a4a6e"]] as const) {
      const o = spot(x, 0); for (const z of [s * 0.25, s * (W.half + 0.4)]) put(o, T, mat(dark), 0, 2.2, z, [0.08, 4.4, 0.08]);
      plate(o, board(TITLE[k as Kind][0], s < 0 ? "left" : "right", c), 3.7, s * (W.half / 2 + 0.3), 2.5, 1.7);
    }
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
      lamp(x + 6, W.half + 1); lamp(x - 14, -W.half - 1);
    }
  }
  if (kind === "last") village(D, spot, here, lamp);
  still(fixed);
  if (light) fixed.traverse((o) => { o.castShadow = false; });
}
const SHINE = new THREE.ConeGeometry(1, 1, 20, 1, true);
const GLOW = new THREE.MeshBasicMaterial({ color: "#ffe2a0" }), BEAM = new THREE.MeshBasicMaterial({ color: "#ffcf80", transparent: true, opacity: 0.3, map: drawn(64, (g, s) => { const r = g.createLinearGradient(0, 0, 0, s); r.addColorStop(0, "#ffffff"); r.addColorStop(0.3, "#ffffff55"); r.addColorStop(1, "#ffffff00"); g.fillStyle = r; g.fillRect(0, 0, s, s); }), depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });

function farm(o: THREE.Object3D, kennel: THREE.Object3D): void {
  put(o, G.box, mat("#9b4a3a"), 0, 2, 0, [9, 4, 6]); const roof = put(o, G.box, mat("#4a3b44"), 0, 4.8, -1.6, [9.8, 0.25, 4.6]); roof.rotation.x = -0.62; const other = put(o, G.box, mat("#4a3b44"), 0, 4.8, 1.6, [9.8, 0.25, 4.6]); other.rotation.x = 0.62;
  put(o, G.box, mat("#9b4a3a"), 0, 4.4, 0, [8.9, 1.6, 2.4]);
  put(o, G.box, mat("#efe8da"), 0, 1.3, 3.03, [2.2, 2.6, 0.08]); for (const x of [-3, 3]) put(o, G.box, GLOW, x, 2.2, 3.03, [1.1, 1, 0.08], false);
  put(kennel, G.box, mat("#b5713e"), 0, 0.5, 0, [1.3, 1, 1.1]); for (const s of [-1, 1]) { const r = put(kennel, G.box, mat("#6b2f35"), 0, 1.15, s * 0.32, [1.5, 0.08, 0.85]); r.rotation.x = s * 0.7; } put(kennel, G.box, mat("#1b1420"), 0, 0.42, 0.56, [0.6, 0.7, 0.02]);
}

/** Houses with their lights on, and the snack bar at the end. */
function village(D: Piece, spot: (x: number, y: number, up?: number) => THREE.Group, here: (x: number) => boolean, lamp: (x: number, y: number) => void): void {
  const { x0, x1, at, W, stretch } = D, edge = W.half + W.verge, end = at + stretch, walls = ["#b98a72", "#a8796f", "#c4a184", "#8f8aa6", "#a69a7c"];
  for (let x = x0 + 5; x < x1; x += 15) if (x < end + 6) for (const s of [-1, 1]) {
    const n = Math.round(x * 3 + s), o = spot(x + luck(n) * 3, s * (edge + 7 + luck(n, 1) * 2)), h = 3.4 + luck(n, 2) * 2.2, w = 7 + luck(n, 3) * 3, f = -s;
    put(o, G.box, mat(walls[Math.floor(luck(n, 4) * 5)]), 0, h / 2, 0, [w, h, 6]);
    for (const q of [-1, 1]) { const r = put(o, G.box, mat(luck(n, 5) > 0.5 ? "#5a3c44" : "#40405a"), 0, h + 1.15, q * 1.65, [w + 0.7, 0.2, 4.3]); r.rotation.x = q * 0.62; }
    for (const q of [-1, 1]) put(o, G.box, mat(walls[Math.floor(luck(n, 4) * 5)]), q * (w / 2 - 0.12), h + 0.75, 0, [0.2, 1.6, 2.8]);
    for (const q of [-0.28, 0.28]) put(o, G.box, luck(n, 6 + q) > 0.35 ? GLOW : mat("#33324a"), q * w, h * 0.55, f * 3.03, [1.2, 1.1, 0.06], false);
    put(o, G.box, mat("#4a3040"), 0, 1.05, f * 3.03, [1, 2.1, 0.08]);
  }
  for (let x = Math.ceil(x0 / 20) * 20; x < x1; x += 20) if (x > at && x < end) lamp(x, ((x / 20) % 2 ? 1 : -1) * (W.half + 0.9));
  if (!here(end)) return;
  // The road ends at its door.
  const o = spot(end + 6.4, 0, -0.02);
  put(o, G.box, mat("#e8dcc4"), 0, 1.8, 0, [7, 3.8, 14]); put(o, G.box, mat("#c23b3b"), -3.55, 3.35, 0, [0.3, 0.8, 14.2]);
  put(o, G.box, mat("#5d3a3a"), 0, 3.85, 0, [7.6, 0.25, 14.8]);
  for (let i = 0; i < 16; i++) { const s = put(o, G.box, mat(i % 2 ? "#ffffff" : "#d8443c"), -4.2, 2.75, -6.75 + i * 0.9, [1.6, 0.08, 0.88]); s.rotation.z = 0.32; }
  put(o, G.box, GLOW, -3.52, 1.75, -3.8, [0.06, 1.3, 4.6], false); put(o, G.box, GLOW, -3.52, 1.75, 3.8, [0.06, 1.3, 4.6], false);
  put(o, G.box, mat("#7a2f3a"), -3.55, 1.15, 0, [0.12, 2.3, 1.6]); put(o, G.box, GLOW, -3.62, 1.5, 0, [0.06, 0.9, 1], false);
  put(o, FACE, board("SNACKS", "still open", "#3a1030", "#ffd84a", 1), -3.7, 5.3, 0, [1, 2.6, 5.4], false);
  put(o, G.box, mat("#2a1622"), -3.5, 5.3, 0, [0.3, 2.8, 5.6]);
  // A cone of chips as big as a person
  const chips = spot(end + 1.6, -W.half - 1.6, 0); put(chips, G.cone, mat("#f3ead8"), 0, 0.95, 0, [0.7, 1.9, 0.7]).rotation.x = Math.PI;
  for (let i = 0; i < 12; i++) { const c = put(chips, G.box, mat("#ffcf4a", { glow: 0.25 }), Math.cos(i * 2.4) * 0.4 * luck(i), 2 + luck(i, 2) * 0.3, Math.sin(i * 2.4) * 0.4, [0.12, 0.9, 0.12]); c.rotation.set((luck(i, 3) - 0.5) * 0.7, 0, (luck(i, 4) - 0.5) * 0.7); }
}

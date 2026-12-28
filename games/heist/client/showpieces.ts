import * as THREE from "three";
import type { Tones } from "./furniture.ts";
import { G, mat, put, shade, soft, some, turned } from "./shapes.ts";

/** One big thing in the middle of a room, that nobody forgets. Drawn at the origin: `L` squares wide (2 or 3), two deep, +z is the front. */
export interface Showpiece {
  /** What people shout when somebody runs through it. */
  name: string;
  /** Higher than people, so that it sinks into the floor when somebody is behind it. */
  high?: boolean;
  /** The colour of the pieces. */
  bits: string;
  draw: (g: THREE.Object3D, L: number, c: Tones) => void;
  /** Light above it. */
  light?: string;
}
const H = Math.PI / 2, brass = () => mat("#e0ae4e", { metal: 0.75, rough: 0.28 }), gold = () => mat("#ffc83d", { metal: 0.8, rough: 0.22, glow: 0.08 }), leaf = (i: number) => mat(["#2f7a50", "#3f9160", "#57ac66", "#2a6a55"][i % 4], { rough: 0.85 });
/** A bar from one point to another. */
function bar(g: THREE.Object3D, m: THREE.Material, r: number, a: [number, number, number], b: [number, number, number]): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]), o = put(g, G.tube, m, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2, [r, d.length(), r]);
  o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
}
/** A low stage with a gold edge. */
function podium(g: THREE.Object3D, L: number, color: string, h = 0.2, deep = 1.86): void { put(g, soft(L - 0.1, h, deep, 0.05), mat(color, { rough: 0.35 }), 0, h / 2, 0); put(g, soft(L - 0.02, 0.05, deep + 0.08, 0.02), brass(), 0, h - 0.03, 0); put(g, soft(L - 0.24, 0.03, deep - 0.14, 0.01), mat(shade(color, 0.06), { rough: 0.5 }), 0, h + 0.005, 0); }
function roundBase(g: THREE.Object3D, r: number, h: number, color: string): void { put(g, turned([[r, 0], [r, h * 0.7], [r - 0.05, h * 0.85], [r - 0.05, h], [0, h]], 36), mat(color, { rough: 0.3 }), 0, 0, 0); put(g, G.thin, brass(), 0, h * 0.72, 0, [r + 0.005, 0.6, r + 0.005]); }
function chairs(g: THREE.Object3D, c: Tones, at: [number, number, number][]): void { for (const [x, z, a] of at) { const s = new THREE.Group(); s.position.set(x, 0, z); s.rotation.y = a; put(s, soft(0.4, 0.1, 0.38, 0.04), mat(c.cloth, { rough: 0.95 }), 0, 0.42, 0); put(s, soft(0.4, 0.46, 0.08, 0.04), mat(c.cloth, { rough: 0.95 }), 0, 0.72, -0.18); for (const u of [-1, 1]) for (const v of [-1, 1]) put(s, G.box, mat(c.wood, { rough: 0.5 }), u * 0.16, 0.19, v * 0.15, [0.045, 0.38, 0.045]); g.add(s); } }
const candle = (g: THREE.Object3D, x: number, y: number, z: number) => { put(g, G.tube, mat("#fffbe8"), x, y + 0.09, z, [0.022, 0.18, 0.022]); put(g, G.ball, mat("#ffd98a", { glow: 3.4 }), x, y + 0.21, z, [0.022, 0.045, 0.022]); };

export const SHOWPIECES: Record<string, Showpiece> = {
  // ---------------------------------------------------------------- museum
  gallery: { name: "THE STATUE!", bits: "#f2eee4", high: true, light: "#ffe6c0", draw: (g, L, c) => {
    // A hero of white stone who takes himself very seriously, with a pigeon on his head.
    const m = mat("#f1ece2", { rough: 0.42 }), d = mat("#dcd5c6", { rough: 0.5 });
    podium(g, L, "#3b2f3f"); put(g, soft(1.05, 0.5, 0.95, 0.04), mat("#8a7f8c", { rough: 0.3 }), 0, 0.44, 0); put(g, G.box, brass(), 0, 0.46, 0.485, [0.5, 0.16, 0.02]);
    for (const s of [-1, 1]) { bar(g, m, 0.12, [s * 0.16, 0.68, s * 0.1], [s * 0.12, 1.2, 0]); put(g, soft(0.2, 0.1, 0.32, 0.04), m, s * 0.16, 0.73, s * 0.1 + 0.06); }
    put(g, turned([[0.24, 0], [0.2, 0.16], [0.3, 0.5], [0.24, 0.62], [0.09, 0.68]], 18), m, 0, 1.12, 0); put(g, turned([[0.34, 0], [0.26, 0.2], [0.23, 0.26]], 14), d, 0, 0.98, 0);
    put(g, G.ball, m, 0, 1.97, 0.02, [0.19, 0.21, 0.19]); put(g, G.ball, d, 0, 2.05, -0.05, [0.2, 0.17, 0.18]); put(g, G.ball, m, 0, 1.95, 0.21, [0.04, 0.05, 0.05]);
    bar(g, m, 0.075, [-0.28, 1.66, 0], [-0.62, 1.5, 0.18]); bar(g, m, 0.065, [-0.62, 1.5, 0.18], [-0.5, 1.92, 0.3]); bar(g, m, 0.075, [0.28, 1.66, 0], [0.44, 1.36, 0.04]); bar(g, m, 0.065, [0.44, 1.36, 0.04], [0.2, 1.2, 0.18]);
    bar(g, gold(), 0.03, [-0.52, 1.5, 0.3], [-0.46, 2.55, 0.34]); bar(g, gold(), 0.035, [-0.66, 1.78, 0.3], [-0.34, 1.8, 0.33]);
    put(g, G.ball, mat("#7f8aa0", { rough: 0.8 }), 0.02, 2.28, -0.02, [0.1, 0.08, 0.15]); put(g, G.ball, mat("#6a7590", { rough: 0.8 }), 0.02, 2.38, 0.12, 0.06); put(g, G.cone, mat("#ffb347"), 0.02, 2.38, 0.2, [0.02, 0.06, 0.02], [H, 0, 0]);
    if (L > 2) for (const s of [-1, 1]) { put(g, turned([[0.16, 0], [0.22, 0.12], [0.12, 0.2], [0.24, 0.42], [0.26, 0.44], [0, 0.4]], 18), mat(c.accent, { rough: 0.3 }), s * 1.05, 0.2, 0); for (let i = 0; i < 6; i++) put(g, G.low, leaf(i), s * 1.05 + Math.cos(i * 2.1) * 0.13, 0.74 + (i % 3) * 0.07, Math.sin(i * 2.1) * 0.13, 0.14); }
  } },
  egypt: { name: "THE SPHINX!", bits: "#e0b56a", light: "#ffd08a", draw: (g, L) => {
    const s = mat("#dcae66", { rough: 0.8 }), d = mat("#b98a4a", { rough: 0.85 }), b = mat("#2b5fa8", { rough: 0.4 }), k = L / 3;
    podium(g, L, "#a37c48"); put(g, soft(1.7 * k, 0.5, 0.78, 0.2), s, -0.35 * k, 0.5, 0); put(g, soft(0.6 * k, 0.6, 0.94, 0.22), s, -0.98 * k, 0.5, 0); put(g, soft(0.66 * k, 0.8, 0.74, 0.2), s, 0.42 * k, 0.66, 0);
    for (const z of [-0.26, 0.26]) { put(g, soft(0.95 * k, 0.17, 0.2, 0.07), s, 0.92 * k, 0.29, z); for (let i = 0; i < 3; i++) put(g, G.box, d, 1.39 * k, 0.29, z - 0.06 + i * 0.06, [0.03, 0.12, 0.012]); put(g, soft(0.7 * k, 0.16, 0.16, 0.06), s, -0.86 * k, 0.28, z * 1.9); }
    // The head: a blue and gold cloth, a proud face.
    const h = new THREE.Group(); h.position.set(0.48 * k, 0, 0); h.rotation.y = -0.85; g.add(h);
    put(h, soft(0.36, 0.7, 0.92, 0.12), gold(), -0.06, 1.16, 0); for (let i = 0; i < 5; i++) for (const z of [-1, 1]) put(h, G.box, b, -0.04 + 0.02, 0.92 + i * 0.12, z * 0.38, [0.36, 0.05, 0.2]); put(h, soft(0.38, 0.52, 0.46, 0.16), s, 0.08, 1.24, 0); put(h, soft(0.4, 0.14, 0.62, 0.05), gold(), 0.02, 1.5, 0);
    for (const z of [-0.11, 0.11]) { put(h, G.ball, mat("#fff8e8"), 0.08 + 0.18, 1.3, z, [0.02, 0.035, 0.055]); put(h, G.ball, mat("#1b1822"), 0.08 + 0.195, 1.3, z, [0.015, 0.03, 0.028]); } put(h, G.box, d, 0.08 + 0.19, 1.1, 0, [0.02, 0.025, 0.14]); put(h, G.box, b, 0.08 + 0.17, 0.92, 0, [0.09, 0.2, 0.09]); bar(h, gold(), 0.03, [0.08 + 0.17, 1.5, 0], [0.08 + 0.26, 1.68, 0]);
    bar(g, d, 0.04, [-1.26 * k, 0.5, 0.2], [-1.36 * k, 0.24, 0.5]);
  } },
  armoury: { name: "THE CANNON!", bits: "#8a5638", light: "#ffe2b4", draw: (g, L, c) => {
    const w = mat(c.wood, { rough: 0.5 }), i_ = mat("#3a4052", { metal: 0.75, rough: 0.3 }), k = L / 3;
    podium(g, L, "#5a2530"); for (const z of [-0.5, 0.5]) { put(g, G.ring, w, -0.1 * k, 0.72, z, [0.44, 0.5, 0.44], [H, 0, 0]); put(g, G.thin, i_, -0.1 * k, 0.72, z, [0.5, 1.4, 0.5], [H, 0, 0]); for (let n = 0; n < 5; n++) put(g, G.tube, w, -0.1 * k, 0.72, z, [0.028, 0.86, 0.028], [0, 0, n * 0.628]); put(g, G.tube, brass(), -0.1 * k, 0.72, z, [0.1, 0.2, 0.1], [H, 0, 0]); }
    put(g, G.tube, i_, -0.1 * k, 0.72, 0, [0.05, 1.1, 0.05], [H, 0, 0]); for (const z of [-0.17, 0.17]) bar(g, w, 0.08, [0.1 * k, 0.72, z], [-1.25 * k, 0.3, z * 0.6]);
    const b = new THREE.Group(); b.position.set(-0.05 * k, 0.92, 0); b.rotation.z = 0.16; g.add(b); put(b, turned([[0, -0.72 * k], [0.09, -0.7 * k], [0.09, -0.62 * k], [0.24, -0.52 * k], [0.25, -0.2 * k], [0.21, 0], [0.18, 0.8 * k], [0.2, 0.84 * k], [0.25, 0.98 * k], [0.24, 1.06 * k], [0.15, 1.08 * k], [0.13, 0.8 * k], [0, 0.8 * k]], 26), mat("#c08a3e", { metal: 0.8, rough: 0.3 }), 0, 0, 0, 1, [0, 0, -H]); for (const u of [-0.42, -0.02, 0.42]) put(b, G.ring, brass(), u * k, 0, 0, [0.24 - Math.abs(u) * 0.03, 0.4, 0.24], [0, 0, H]);
    for (let n = 0; n < 6; n++) put(g, G.ball, mat("#23283a", { metal: 0.6, rough: 0.35 }), 0.86 * k + (n < 3 ? 0 : n < 5 ? 0.115 : 0.23) * (n < 6 ? 1 : 0), n === 5 ? 0.47 : 0.33, -0.55 + (n % 3) * 0.24, 0.12);
    if (L > 2) for (const z of [-0.8, 0.8]) for (const x of [-1.38, 1.38]) { put(g, turned([[0.1, 0], [0.03, 0.05], [0.025, 0.5], [0.05, 0.55], [0, 0.6]], 10), brass(), x, 0.2, z); }
  } },
  bones: { name: "THE DINOSAUR!", bits: "#efe6d0", high: true, light: "#fff0c8", draw: (g, L) => {
    const b = mat("#f2e8d0", { rough: 0.7 }), d = mat("#d9c9a4", { rough: 0.8 }), i_ = mat("#2a2f3f", { metal: 0.6, rough: 0.4 }), k = L / 3, X = (x: number) => x * k;
    podium(g, L, "#2f4a40"); for (let i = 0; i < 9; i++) put(g, G.low, mat(i % 2 ? "#6d8a5a" : "#8a7a58", { rough: 0.95 }), X(-1.3 + some(i) * 2.6), 0.22, -0.8 + some(i + 7) * 1.6, [0.12, 0.05, 0.1]);
    // The spine goes from the tail to the neck, with a rib cage in the middle.
    const spine: [number, number][] = [[-1.42, 0.98], [-1.2, 0.92], [-0.98, 0.96], [-0.76, 1.06], [-0.54, 1.2], [-0.32, 1.32], [-0.1, 1.4], [0.12, 1.48], [0.32, 1.62], [0.46, 1.8], [0.58, 1.98]];
    spine.forEach(([x, y], i) => { const r = 0.05 + 0.055 * Math.sin((i + 1) / 12 * Math.PI); put(g, soft(0.18 * k, r * 2, r * 2.2, 0.03), b, X(x), y, 0, 1, [0, 0, i > 7 ? 1 : i > 3 ? 0.4 : 0]); put(g, G.cone, d, X(x) - 0.03, y + r + 0.05, 0, [0.03, 0.13, 0.03], [0, 0, 0.3]); if (i) bar(g, d, 0.03, [X(spine[i - 1][0]), spine[i - 1][1], 0], [X(x), y, 0]); });
    for (let i = 0; i < 5; i++) { const x = X(-0.26 + i * 0.13), top = 1.36 + i * 0.055, r = 0.3 - Math.abs(i - 2) * 0.035; put(g, G.thin, b, x, top - r, 0, [r * 1.15, 0.9, r], [0, 0, H]); }
    // Two strong legs, two silly little arms.
    for (const z of [-1, 1]) { bar(g, b, 0.075, [X(-0.5), 1.2, z * 0.16], [X(-0.24), 0.8, z * 0.32]); bar(g, b, 0.055, [X(-0.24), 0.8, z * 0.32], [X(-0.5), 0.48, z * 0.34]); bar(g, b, 0.05, [X(-0.5), 0.48, z * 0.34], [X(-0.36), 0.24, z * 0.34]); put(g, G.ball, d, X(-0.24), 0.8, z * 0.32, 0.085); for (const v of [-1, 0, 1]) bar(g, b, 0.035, [X(-0.36), 0.24, z * 0.34], [X(-0.12), 0.22, z * 0.34 + v * 0.1]);
      bar(g, b, 0.035, [X(0.3), 1.42, z * 0.16], [X(0.42), 1.24, z * 0.22]); bar(g, b, 0.028, [X(0.42), 1.24, z * 0.22], [X(0.56), 1.3, z * 0.2]); }
    // A head that is mostly teeth.
    const h = new THREE.Group(); h.position.set(X(0.72), 2.06, 0); h.rotation.z = -0.08; g.add(h); put(h, soft(0.38, 0.34, 0.36, 0.1), b, 0.02, 0.06, 0); put(h, soft(0.52, 0.2, 0.28, 0.07), b, 0.36, 0.02, 0); const j = new THREE.Group(); j.position.set(0, -0.1, 0); j.rotation.z = -0.34; h.add(j); put(j, soft(0.68, 0.09, 0.25, 0.04), b, 0.3, 0, 0);
    for (let i = 0; i < 6; i++) for (const z of [-1, 1]) { put(h, G.cone, mat("#fffaf0"), 0.2 + i * 0.076, -0.12, z * 0.11, [0.024, 0.1, 0.024], [Math.PI, 0, 0]); put(j, G.cone, mat("#fffaf0"), 0.24 + i * 0.07, 0.08, z * 0.09, [0.02, 0.08, 0.02]); }
    for (const z of [-1, 1]) { put(h, G.ball, mat("#1d1a24"), 0.08, 0.1, z * 0.17, [0.07, 0.07, 0.03]); put(h, G.ball, mat("#1d1a24"), 0.52, 0.06, z * 0.12, [0.035, 0.025, 0.03]); }
    bar(g, i_, 0.025, [X(-0.8), 0.2, 0], [X(-0.8), 1.04, 0]); bar(g, i_, 0.025, [X(0.12), 0.2, 0], [X(0.12), 1.44, 0]);
  } },
  porcelain: { name: "THE BIG VASE!", bits: "#dfe9fb", light: "#fff4e0", draw: (g, L) => {
    const w = mat("#f4f7ff", { rough: 0.12 }), b = mat("#2f5fb8", { rough: 0.15 });
    roundBase(g, 0.94, 0.2, "#2b3f6a"); if (L > 2) for (const s of [-1, 1]) { put(g, turned([[0.24, 0], [0.24, 0.3], [0.2, 0.34], [0, 0.34]], 20), mat("#2b3f6a", { rough: 0.3 }), s * 1.18, 0, 0); put(g, turned([[0.08, 0], [0.16, 0.1], [0.19, 0.22], [0.1, 0.36], [0.06, 0.42], [0.1, 0.48], [0.05, 0.42]], 20), s > 0 ? b : w, s * 1.18, 0.34, 0); put(g, G.ring, s > 0 ? w : b, s * 1.18, 0.56, 0, [0.185, 0.3, 0.185]); }
    put(g, turned([[0.28, 0], [0.3, 0.06], [0.24, 0.12], [0.42, 0.34], [0.56, 0.62], [0.52, 0.86], [0.3, 1.08], [0.21, 1.2], [0.22, 1.3], [0.34, 1.42], [0.36, 1.45], [0.28, 1.4], [0.17, 1.26], [0, 1.2]], 34), w, 0, 0.2, 0);
    for (const [y, r] of [[0.3, 0.29], [0.6, 0.485], [1.02, 0.535], [1.3, 0.29], [1.6, 0.345]]) put(g, G.thin, b, 0, y, 0, [r, 0.8, r]); put(g, G.thin, gold(), 0, 1.65, 0, [0.355, 0.7, 0.355]);
    // A blue dragon runs around it.
    for (let i = 0; i < 16; i++) { const a = i * 0.36 - 1.2, y = 0.82 + Math.sin(i * 0.9) * 0.1; put(g, G.ball, b, Math.cos(a) * 0.55, y, Math.sin(a) * 0.55, [0.075 - i * 0.002, 0.06, 0.075 - i * 0.002]); if (i % 3 === 0) put(g, G.cone, b, Math.cos(a) * 0.56, y + 0.08, Math.sin(a) * 0.56, [0.03, 0.09, 0.03]); }
    for (const s of [-1, 1]) { put(g, G.ring, b, s * 0.3, 1.4, 0, [0.1, 0.4, 0.13], [H, 0, 0]); }
  } },
  // ---------------------------------------------------------------- mansion
  salon: { name: "THE PIANO!", bits: "#2a2430", light: "#ffd9a0", draw: (g, L, c) => {
    const k = L / 3, p = mat("#1c1a26", { rough: 0.08 }), q = mat("#2b2736", { rough: 0.12 }), shape = new THREE.Shape(); shape.moveTo(-0.72, 0.78); shape.lineTo(-0.72, -0.72); shape.bezierCurveTo(-0.2, -0.86, 0.1, -0.5, 0.3, -0.18); shape.bezierCurveTo(0.6, 0.16, 1.24, 0.06, 1.26, 0.5); shape.bezierCurveTo(1.26, 0.72, 1.1, 0.78, 0.9, 0.78); shape.closePath();
    const body = new THREE.ExtrudeGeometry(shape, { depth: 0.26, bevelEnabled: true, bevelSize: 0.03, bevelThickness: 0.03, bevelSegments: 1, curveSegments: 10 }), lid = new THREE.ExtrudeGeometry(shape, { depth: 0.03, bevelEnabled: false, curveSegments: 10 });
    put(g, body, p, 0.1 * k, 0.62, 0, [k, 1, 1], [0, 0, 0]).rotation.set(-H, 0, 0); const o = new THREE.Group(); o.position.set(0.1 * k, 0.94, -0.76); o.rotation.x = -0.62; g.add(o); put(o, lid, p, 0, 0, 0.78, [k, 1, 1]).rotation.set(-H, 0, 0); put(g, G.box, gold(), 0.1 * k, 0.925, -0.1, [1.1 * k, 0.012, 0.9]); bar(g, q, 0.018, [0.7 * k, 0.9, 0.2], [0.66 * k, 1.46, 0.1]);
    put(g, soft(0.3, 0.1, 1.44, 0.03), p, -0.82 * k, 0.7, 0.02); put(g, G.box, mat("#fffdf4", { rough: 0.25 }), -0.84 * k, 0.76, 0.02, [0.2, 0.03, 1.3]); for (let i = 0; i < 17; i++) if (i % 7 !== 2 && i % 7 !== 6) put(g, G.box, mat("#16141c", { rough: 0.2 }), -0.79 * k, 0.785, -0.58 + i * 0.075, [0.12, 0.03, 0.035]);
    for (const [x, z] of [[-0.55, 0.6], [-0.55, -0.55], [0.95, -0.4]]) put(g, turned([[0.05, 0], [0.09, 0.08], [0.06, 0.2], [0.1, 0.62]], 12), p, x * k + 0.1, 0, z); for (let i = 0; i < 3; i++) put(g, G.box, mat("#fffdf4", { rough: 0.9 }), -0.5 * k, 1.08, -0.2 + i * 0.22, [0.015, 0.24, 0.19], [0, 0, 0.3]);
    put(g, soft(0.36, 0.12, 0.7, 0.05), mat(c.accent, { rough: 0.95 }), -1.28 * k, 0.44, 0); for (const u of [-1, 1]) for (const v of [-1, 1]) put(g, G.box, p, -1.28 * k + u * 0.12, 0.2, v * 0.26, [0.05, 0.4, 0.05]); candle(g, 0.9 * k, 0.94, -0.5);
  } },
  library: { name: "THE GLOBE!", bits: "#7fb0c4", light: "#ffcf8a", draw: (g, L, c) => {
    const w = mat(c.wood, { rough: 0.4 }); roundBase(g, 0.94, 0.14, shade(c.wood, -0.06)); for (let i = 0; i < 4; i++) { const a = i * H + H / 2; bar(g, w, 0.06, [Math.cos(a) * 0.7, 0.14, Math.sin(a) * 0.7], [Math.cos(a) * 0.72, 0.86, Math.sin(a) * 0.72]); put(g, G.ball, brass(), Math.cos(a) * 0.72, 0.94, Math.sin(a) * 0.72, 0.07); }
    put(g, G.ring, w, 0, 0.86, 0, [0.76, 0.7, 0.76]); put(g, G.thin, brass(), 0, 0.93, 0, [0.76, 1, 0.76]); put(g, new THREE.SphereGeometry(0.64, 32, 22), mat("#4f94ad", { rough: 0.35 }), 0, 0.92, 0);
    // Land, roughly where it should be, and a ship.
    for (let i = 0; i < 15; i++) { const a = some(i * 3 + 1) * 6.28, v = (some(i * 5 + 2) - 0.3) * 1.5, r = 0.605, n = put(g, G.low, mat(["#d8b56a", "#8fae62", "#c98f52"][i % 3], { rough: 0.7 }), Math.cos(a) * Math.cos(v) * r, 0.92 + Math.sin(v) * r, Math.sin(a) * Math.cos(v) * r, [0.12 + some(i) * 0.13, 0.05, 0.1 + some(i + 4) * 0.14]); n.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), new THREE.Vector3(Math.cos(a) * Math.cos(v), Math.sin(v), Math.sin(a) * Math.cos(v))); }
    put(g, G.thin, brass(), 0, 0.92, 0, [0.7, 1.2, 0.7], [H, 0.4, 0]); put(g, G.ball, brass(), 0, 1.62, 0, 0.06);
    if (L > 2) for (const s of [-1, 1]) { put(g, soft(0.44, 0.7, 0.9, 0.03), w, s * 1.24, 0.35, 0); for (let i = 0; i < 5; i++) put(g, G.box, mat(["#a33b3f", "#2f5d7c", "#c39a3f", "#3d6b4c", "#6b4a7a"][(i + (s > 0 ? 2 : 0)) % 5], { rough: 0.8 }), s * 1.24 + (some(i) - 0.5) * 0.06, 0.73 + i * 0.055, 0.16, [0.3, 0.05, 0.22], [0, (some(i * 3) - 0.5) * 0.8, 0]); put(g, soft(0.34, 0.03, 0.26, 0.01), mat("#f3ead2"), s * 1.24, 0.715, -0.22, 1, [0, s * 0.4, 0]); }
  } },
  kitchen: { name: "THE WHOLE DINNER!", bits: "#f3ead8", light: "#fff0c9", draw: (g, L, c) => {
    const k = L / 3; put(g, soft(L - 0.3, 0.8, 1.3, 0.05), mat("#3f8f8a", { rough: 0.5 }), 0, 0.42, 0); put(g, soft(L - 0.12, 0.09, 1.5, 0.03), mat("#c99058", { rough: 0.4 }), 0, 0.86, 0); for (let i = 0; i < L; i++) for (const s of [-1, 1]) { put(g, soft(0.72, 0.56, 0.04, 0.02), mat("#57a8a2", { rough: 0.5 }), i - (L - 1) / 2, 0.42, s * 0.655); put(g, G.ball, brass(), i - (L - 1) / 2, 0.62, s * 0.7, 0.035); }
    // A turkey, a cake, a pan, and somebody's half eaten sandwich.
    put(g, G.tube, mat("#e8edf4", { metal: 0.7, rough: 0.2 }), -0.7 * k, 0.92, 0.1, [0.36, 0.025, 0.28]); put(g, G.ball, mat("#c0723a", { rough: 0.3 }), -0.7 * k, 1.07, 0.1, [0.27, 0.17, 0.2]); for (const s of [-1, 1]) { bar(g, mat("#b5652f", { rough: 0.35 }), 0.06, [-0.62 * k, 1.05, 0.1 + s * 0.16], [-0.38 * k, 1.14, 0.1 + s * 0.2]); put(g, G.ball, mat("#fff4e0"), -0.34 * k, 1.17, 0.1 + s * 0.21, 0.045); } for (let i = 0; i < 7; i++) put(g, G.low, mat(i % 2 ? "#6db04f" : "#e8553f", { rough: 0.6 }), -0.7 * k + Math.cos(i * 0.9) * 0.3, 0.96, 0.1 + Math.sin(i * 0.9) * 0.23, 0.05);
    for (let i = 0; i < 3; i++) { put(g, G.tube, mat(i % 2 ? "#fff4ec" : "#f7a8b8", { rough: 0.7 }), 0.24 * k, 1.0 + i * 0.17, -0.22, [0.3 - i * 0.075, 0.17, 0.3 - i * 0.075]); for (let n = 0; n < 8 - i * 2; n++) put(g, G.ball, mat(i % 2 ? "#e8384f" : "#fffaf4", { rough: 0.5 }), 0.24 * k + Math.cos(n * 6.28 / (8 - i * 2)) * (0.29 - i * 0.075), 1.09 + i * 0.17, -0.22 + Math.sin(n * 6.28 / (8 - i * 2)) * (0.29 - i * 0.075), 0.035); } put(g, G.ball, mat("#e8384f", { rough: 0.2 }), 0.24 * k, 1.47, -0.22, 0.055);
    put(g, G.tube, mat("#d9804a", { metal: 0.7, rough: 0.25 }), 0.98 * k, 1.02, 0.12, [0.24, 0.24, 0.24]); put(g, G.tube, mat("#e8b04a", { rough: 0.6 }), 0.98 * k, 1.13, 0.12, [0.21, 0.03, 0.21]); bar(g, mat("#2a2430"), 0.03, [0.98 * k, 1.08, 0.34], [0.98 * k, 1.12, 0.68]); put(g, turned([[0.07, 0], [0.08, 0.2], [0.03, 0.3], [0.03, 0.38]], 12), mat("#3f7a4c", { rough: 0.15 }), 0.62 * k, 0.9, 0.34); void c;
  } },
  bedroom: { name: "THE BED!", bits: "#e9dff6", light: "#ffd2a4", draw: (g, L, c) => {
    // A round bed for somebody with far too much money.
    const w = mat(c.wood, { rough: 0.35 }); roundBase(g, 0.95, 0.2, shade(c.wood, -0.04)); put(g, turned([[0.88, 0], [0.92, 0.1], [0.9, 0.24], [0.8, 0.3], [0, 0.31]], 34), mat("#f7f1e6", { rough: 0.95 }), 0, 0.2, 0); put(g, turned([[0.94, 0], [0.96, 0.14], [0.86, 0.23], [0, 0.26]], 30), mat(c.cloth, { rough: 0.95 }), 0, 0.31, 0.08, [0.98, 1, 0.9]); put(g, G.thin, gold(), 0, 0.44, 0.08, [0.945, 0.8, 0.86]);
    for (const [x, z, a, m] of [[-0.34, -0.52, 0.2, "#fffaf0"], [0.34, -0.52, -0.2, "#fffaf0"], [0, -0.38, 0, c.accent]] as [number, number, number, string][]) put(g, soft(0.54, 0.18, 0.34, 0.09), mat(m, { rough: 0.95 }), x, 0.62, z, 1, [0.5, a, 0]);
    put(g, soft(1.5, 0.8, 0.14, 0.07), mat(shade(c.cloth, -0.05), { rough: 0.9 }), 0, 0.72, -0.86); for (let i = 0; i < 9; i++) put(g, G.ball, gold(), -0.54 + (i % 5) * 0.27 + (i > 4 ? 0.13 : 0), i > 4 ? 0.98 : 0.78, -0.78, 0.028);
    put(g, G.ball, mat("#ffb05a", { rough: 0.9 }), 0.36, 0.64, 0.28, [0.2, 0.1, 0.15]); put(g, G.ball, mat("#ffb05a", { rough: 0.9 }), 0.2, 0.7, 0.36, 0.085); for (const s of [-1, 1]) put(g, G.cone, mat("#e88f3c"), 0.2 + s * 0.045, 0.78, 0.36, [0.028, 0.06, 0.028]); bar(g, mat("#e88f3c"), 0.022, [0.54, 0.6, 0.28], [0.5, 0.6, 0.5]);
    if (L > 2) for (const s of [-1, 1]) { put(g, soft(0.42, 0.44, 0.42, 0.04), w, s * 1.24, 0.22, -0.4); put(g, turned([[0.07, 0], [0.03, 0.06], [0.03, 0.2]], 12), brass(), s * 1.24, 0.44, -0.4); put(g, turned([[0.17, 0], [0.1, 0.2]], 18), mat("#ffdf9e", { glow: 1.4 }), s * 1.24, 0.6, -0.4); }
  } },
  garden: { name: "THE FOUNTAIN!", bits: "#cfd8cf", light: "#e8f6ff", draw: (g, L) => {
    const s = mat("#d8d4c4", { rough: 0.6 }), w = mat("#7fd8ee", { rough: 0.05, glow: 0.25 }), r = 0.96; put(g, turned([[r, 0], [r + 0.02, 0.1], [r - 0.06, 0.16], [r - 0.04, 0.36], [r + 0.02, 0.4], [r + 0.02, 0.46], [r - 0.12, 0.46], [r - 0.14, 0.2], [0, 0.2]], 36), s, 0, 0, 0); put(g, G.tube, w, 0, 0.36, 0, [r - 0.13, 0.03, r - 0.13]);
    put(g, turned([[0.2, 0], [0.12, 0.12], [0.1, 0.5], [0.16, 0.56], [0.52, 0.72], [0.54, 0.76], [0.46, 0.75], [0, 0.66]], 28), s, 0, 0.2, 0); put(g, G.tube, w, 0, 0.93, 0, [0.46, 0.03, 0.46]); put(g, turned([[0.1, 0], [0.07, 0.2], [0.09, 0.3], [0.26, 0.4], [0.27, 0.43], [0, 0.38]], 22), s, 0, 0.9, 0); put(g, G.tube, w, 0, 1.31, 0, [0.22, 0.025, 0.22]);
    for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; put(g, G.tube, w, Math.cos(a) * 0.53, 0.66, Math.sin(a) * 0.53, [0.02, 0.58, 0.02]); put(g, G.ball, mat("#e8fbff", { rough: 0.3, glow: 0.4 }), Math.cos(a) * 0.54, 0.39, Math.sin(a) * 0.54, [0.09, 0.03, 0.09]); } put(g, G.cone, w, 0, 1.44, 0, [0.06, 0.26, 0.06]); put(g, G.ball, mat("#ffb347", { rough: 0.5 }), 0.6, 0.42, 0.42, [0.09, 0.07, 0.12]); put(g, G.ball, mat("#ffc85a", { rough: 0.5 }), 0.62, 0.52, 0.5, 0.06); put(g, G.cone, mat("#ff7a3c"), 0.64, 0.52, 0.57, [0.02, 0.05, 0.03], [H, 0, 0]);
    if (L > 2) for (const q of [-1, 1]) { put(g, soft(0.44, 0.4, 1.4, 0.05), mat("#9a6a40", { rough: 0.7 }), q * 1.26, 0.2, 0); for (let i = 0; i < 9; i++) { put(g, G.low, leaf(i), q * 1.26 + (some(i) - 0.5) * 0.24, 0.5 + some(i + 2) * 0.12, -0.56 + i * 0.14, 0.17); put(g, G.low, mat(["#ff8a5c", "#ffd05a", "#ff9fc0"][i % 3], { rough: 0.7 }), q * 1.26 + (some(i + 5) - 0.5) * 0.3, 0.68 + some(i + 2) * 0.1, -0.56 + i * 0.14, 0.06); } }
  } },
  // ---------------------------------------------------------------- hotel
  lobby: { name: "THE FLOWERS!", bits: "#a33b3f", light: "#ffd9a0", draw: (g, L, c) => {
    // A round sofa with a mountain of flowers in the middle.
    const v = mat(c.cloth, { rough: 0.95 }); put(g, turned([[0.86, 0], [0.86, 0.08], [0.95, 0.1], [0.97, 0.36], [0.9, 0.44], [0.5, 0.45]], 34), v, 0, 0, 0); put(g, turned([[0.56, 0], [0.58, 0.4], [0.5, 0.52], [0.36, 0.54], [0, 0.5]], 30), v, 0, 0.42, 0); for (let i = 0; i < 12; i++) { const a = i * Math.PI / 6; put(g, G.ball, gold(), Math.cos(a) * 0.575, 0.72, Math.sin(a) * 0.575, 0.03); bar(g, mat(shade(c.cloth, -0.09), { rough: 0.95 }), 0.014, [Math.cos(a) * 0.6, 0.455, Math.sin(a) * 0.6], [Math.cos(a) * 0.93, 0.42, Math.sin(a) * 0.93]); } put(g, G.thin, brass(), 0, 0.09, 0, [0.89, 1, 0.89]);
    put(g, turned([[0.16, 0], [0.24, 0.1], [0.14, 0.24], [0.3, 0.42], [0.32, 0.44], [0, 0.38]], 22), gold(), 0, 0.94, 0); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = 0.36 * Math.sqrt((i % 13) / 13), y = 1.44 + (1 - r * 2) * 0.22 + (i > 12 ? 0.04 : 0); put(g, i < 13 ? G.ball : G.low, i < 13 ? leaf(i) : mat(["#ff6f7d", "#fff4ec", "#ffc04a", "#ff9fc0"][i % 4], { rough: 0.7 }), Math.cos(a) * r, y, Math.sin(a) * r, i < 13 ? [0.13, 0.11, 0.13] : 0.085); }
    if (L > 2) for (const s of [-1, 1]) { const m = mat(["#8a4f34", "#2f5f8f"][s > 0 ? 1 : 0], { rough: 0.6 }); put(g, soft(0.44, 0.5, 0.8, 0.06), m, s * 1.24, 0.27, 0.1); for (const z of [-0.12, 0.32]) put(g, G.box, brass(), s * 1.24, 0.27, z, [0.46, 0.51, 0.05]); put(g, soft(0.38, 0.24, 0.56, 0.05), mat("#d9a441", { rough: 0.6 }), s * 1.24, 0.65, 0.04, 1, [0, 0.2 * s, 0]); }
  } },
  restaurant: { name: "THE BIG TABLE!", bits: "#fff6e8", light: "#ffcf8a", draw: (g, L, c) => {
    const r = 0.8; put(g, turned([[r + 0.06, 0], [r + 0.02, 0.3], [r, 0.7], [r - 0.02, 0.78], [0, 0.79]], 30), mat("#fff6ea", { rough: 0.9 }), 0, 0.02, 0); put(g, turned([[0.62, 0], [0.6, 0.012], [0, 0.014]], 30), mat(c.cloth, { rough: 0.95 }), 0, 0.81, 0); chairs(g, c, L > 2 ? [[-1.2, 0, H], [1.2, 0, -H]] : []);
    for (let i = 0; i < 6; i++) { const a = i * Math.PI / 3 + 0.5, x = Math.cos(a) * 0.58, z = Math.sin(a) * 0.58; put(g, turned([[0, 0], [0.09, 0.005], [0.14, 0.02], [0.13, 0.025], [0, 0.012]], 20), mat("#ffffff", { rough: 0.15 }), x, 0.83, z); put(g, G.ball, mat(["#e8553f", "#f0b84a", "#7db04f"][i % 3], { rough: 0.5 }), x, 0.86, z, [0.06, 0.035, 0.06]); put(g, turned([[0.035, 0], [0.008, 0.02], [0.008, 0.09], [0.04, 0.13], [0.035, 0.2]], 12), mat("#cfeaf6", { rough: 0.05, glow: 0.12 }), x * 0.72 + 0.1, 0.83, z * 0.72); }
    // A tower of glasses, and candles.
    for (let y = 0; y < 3; y++) for (let i = 0; i < 6 - y * 2 - (y > 1 ? 1 : 0); i++) { const n = 6 - y * 2 - (y > 1 ? 1 : 0), a = i * 6.28 / n + y; put(g, turned([[0.05, 0], [0.012, 0.025], [0.012, 0.1], [0.075, 0.15], [0.08, 0.17], [0, 0.13]], 12), mat("#ffe08a", { rough: 0.05, glow: 0.35 }), n > 1 ? Math.cos(a) * (0.19 - y * 0.07) : 0, 0.83 + y * 0.17, n > 1 ? Math.sin(a) * (0.19 - y * 0.07) : 0); } for (const s of [-1, 1]) candle(g, s * 0.36, 0.83, 0.02);
  } },
  suite: { name: "THE BATH!", bits: "#eafaff", light: "#ffe0c0", draw: (g, L, c) => {
    const k = L / 3; podium(g, L, "#e9d2c8", 0.12); const t = turned([[0.46, 0], [0.62, 0.12], [0.74, 0.46], [0.8, 0.5], [0.8, 0.55], [0.7, 0.55], [0.6, 0.3], [0, 0.26]], 34); put(g, t, mat("#fffaf4", { rough: 0.12 }), 0, 0.22, 0, [1.5 * k, 1, 1]); for (const u of [-1, 1]) for (const z of [-1, 1]) put(g, G.ball, gold(), u * 0.66 * k, 0.2, z * 0.38, [0.09, 0.12, 0.09]); put(g, G.thin, gold(), 0, 0.75, 0, [1.2 * k, 0.8, 0.8]);
    put(g, G.tube, mat("#8fdcec", { rough: 0.05, glow: 0.2 }), 0, 0.66, 0, [1.05 * k, 0.03, 0.68]); for (let i = 0; i < 26; i++) { const a = i * 2.4, r = Math.sqrt(i / 26); put(g, G.ball, mat("#ffffff", { rough: 0.6, glow: 0.12 }), Math.cos(a) * r * 0.92 * k, 0.7 + some(i) * 0.08, Math.sin(a) * r * 0.58, 0.1 + some(i + 3) * 0.08); }
    put(g, G.ball, mat("#ffd23c", { rough: 0.35 }), 0.32 * k, 0.86, 0.22, [0.13, 0.1, 0.1]); put(g, G.ball, mat("#ffd23c", { rough: 0.35 }), 0.4 * k, 0.99, 0.22, 0.08); put(g, G.cone, mat("#ff8a3c"), 0.4 * k + 0.1, 0.98, 0.22, [0.03, 0.07, 0.04], [0, 0, -H]); for (const s of [-1, 1]) put(g, G.ball, mat("#1b1822"), 0.4 * k + 0.045, 1.02, 0.22 + s * 0.05, 0.014);
    bar(g, gold(), 0.035, [-1.24 * k, 0.12, 0], [-1.24 * k, 1.12, 0]); bar(g, gold(), 0.035, [-1.24 * k, 1.12, 0], [-0.92 * k, 1.06, 0]); for (const s of [-1, 1]) put(g, G.ball, gold(), -1.24 * k, 0.94, s * 0.13, 0.06); if (L > 2) { put(g, soft(0.24, 0.3, 0.5, 0.04), mat(c.accent, { rough: 0.95 }), 1.32, 0.28, 0.4); candle(g, 1.3, 0.12, -0.4); candle(g, 1.2, 0.12, -0.6); }
  } },
  bar: { name: "THE POOL TABLE!", bits: "#2f8f6a", light: "#bfffd8", draw: (g, L, c) => {
    const w = mat(c.wood, { rough: 0.3 }), W = L - 0.3; put(g, soft(W, 0.26, 1.52, 0.06), w, 0, 0.72, 0); put(g, soft(W - 0.02, 0.1, 1.5, 0.04), mat(shade(c.wood, 0.1), { rough: 0.25 }), 0, 0.88, 0); put(g, G.box, mat("#1f9a6a", { rough: 0.95 }), 0, 0.935, 0, [W - 0.3, 0.02, 1.2]); for (const s of [-1, 1]) { put(g, soft(W - 0.32, 0.06, 0.06, 0.02), mat("#177a54", { rough: 0.95 }), 0, 0.955, s * 0.6); put(g, soft(0.06, 0.06, 1.18, 0.02), mat("#177a54", { rough: 0.95 }), s * (W / 2 - 0.16), 0.955, 0); }
    for (const x of [-1, 0, 1]) for (const z of [-1, 1]) if (x || L > 2) { put(g, G.tube, mat("#14121c"), x * (W / 2 - 0.15), 0.95, z * 0.6, [0.075, 0.03, 0.075]); put(g, G.ring, brass(), x * (W / 2 - 0.15), 0.965, z * 0.6, [0.08, 0.2, 0.08]); } for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, turned([[0.09, 0], [0.12, 0.1], [0.08, 0.24], [0.13, 0.5], [0.13, 0.62]], 14), w, x * (W / 2 - 0.24), 0, z * 0.54);
    const ball = ["#f2c230", "#2f62c8", "#e03a34", "#7a3fa0", "#f07f2c", "#2a9a5a", "#8f2a2f", "#1b1822"]; for (let i = 0; i < 15; i++) { const row = Math.floor((Math.sqrt(8 * i + 1) - 1) / 2), n = i - row * (row + 1) / 2; put(g, G.ball, mat(ball[i % 8], { rough: 0.08 }), W * 0.12 + row * 0.095, 1.0, (n - row / 2) * 0.108, 0.052); } put(g, G.ball, mat("#fffdf4", { rough: 0.08 }), -W * 0.28, 1.0, 0.08, 0.052);
    bar(g, mat("#d9a066", { rough: 0.3 }), 0.017, [-W * 0.34, 1.02, 0.12], [-W * 0.34 - 0.62, 1.12, 0.56]); bar(g, mat("#d9a066", { rough: 0.3 }), 0.017, [0.1, 0.98, -0.5], [0.95, 0.99, -0.2]);
  } },
  laundry: { name: "ALL THE LAUNDRY!", bits: "#fff6f0", light: "#f4fbff", draw: (g, L) => {
    // Far too many socks in a cart.
    const m = mat("#aeb9c8", { metal: 0.7, rough: 0.3 }), W = L - 0.4; put(g, soft(W, 0.62, 1.3, 0.1), mat("#f0b45a", { rough: 0.9 }), 0, 0.56, 0); for (const y of [0.3, 0.86]) for (const s of [-1, 1]) { put(g, G.tube, m, 0, y, s * 0.67, [0.03, W + 0.08, 0.03], [0, 0, H]); put(g, G.tube, m, s * (W / 2 + 0.03), y, 0, [0.03, 1.34, 0.03], [H, 0, 0]); } for (const x of [-1, 1]) for (const z of [-1, 1]) { put(g, G.tube, mat("#20222e"), x * (W / 2 - 0.12), 0.1, z * 0.52, [0.1, 0.07, 0.1], [H, 0, 0]); bar(g, m, 0.03, [x * (W / 2 + 0.03), 0.16, z * 0.66], [x * (W / 2 + 0.03), 0.92, z * 0.66]); }
    const cloth = ["#fff8f0", "#8fd0dc", "#ff9f7a", "#fff8f0", "#f7c5d0", "#6fa8d8"]; for (let i = 0; i < 24; i++) { const a = i * 2.4, r = Math.sqrt(i / 24); put(g, soft(0.44, 0.16, 0.34, 0.07), mat(cloth[i % 6], { rough: 0.95 }), Math.cos(a) * r * (W / 2 - 0.22), 0.92 + (1 - r) * 0.42, Math.sin(a) * r * 0.42, 1, [(some(i) - 0.5) * 0.7, a, (some(i + 3) - 0.5) * 0.7]); }
    for (let i = 0; i < 4; i++) { const x = -W / 2 + 0.3 + i * (W - 0.6) / 3; put(g, soft(0.13, 0.36, 0.05, 0.03), mat(cloth[(i * 2 + 1) % 6], { rough: 0.95 }), x, 0.72, 0.7); put(g, soft(0.24, 0.12, 0.05, 0.03), mat(cloth[(i * 2 + 1) % 6], { rough: 0.95 }), x + 0.06, 0.56, 0.7); }
  } },
  // ---------------------------------------------------------------- bank
  hall: { name: "THE COUNTER!", bits: "#5a3a28", light: "#ffe9c8", draw: (g, L, c) => {
    // An island where people used to wait for hours, with glass, brass and a clock.
    const w = mat(c.wood, { rough: 0.3 }); podium(g, L, "#8a93a6", 0.1, 1.9); put(g, soft(L - 0.4, 0.84, 1.3, 0.05), w, 0, 0.5, 0); put(g, soft(L - 0.24, 0.07, 1.48, 0.03), mat("#eef1f6", { rough: 0.1 }), 0, 0.95, 0); for (let i = 0; i < L; i++) for (const s of [-1, 1]) { put(g, soft(0.66, 0.54, 0.04, 0.02), mat(shade(c.wood, 0.08), { rough: 0.3 }), (i - (L - 1) / 2) * 0.86, 0.5, s * 0.66); put(g, G.box, brass(), (i - (L - 1) / 2) * 0.86, 0.5, s * 0.685, [0.4, 0.05, 0.02]); }
    put(g, G.box, mat("#cfeaf6", { clear: 1, rough: 0.04 }), 0, 1.24, 0, [L - 0.7, 0.5, 0.9]); for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, G.tube, brass(), x * (L / 2 - 0.35), 1.24, z * 0.45, [0.03, 0.54, 0.03]); put(g, soft(L - 0.62, 0.05, 0.98, 0.02), brass(), 0, 1.51, 0);
    put(g, G.box, w, 0, 1.68, 0, [0.42, 0.3, 0.42]); for (const [x, z, a] of [[0, 0.215, 0], [0, -0.215, Math.PI], [0.215, 0, H], [-0.215, 0, -H]]) { const f = new THREE.Group(); f.position.set(x, 1.7, z); f.rotation.y = a; g.add(f); put(f, G.tube, mat("#fff8e4", { glow: 1.1 }), 0, 0, 0, [0.13, 0.02, 0.13], [H, 0, 0]); put(f, G.box, mat("#1b1822"), 0, 0.035, 0.015, [0.018, 0.09, 0.01]); put(f, G.box, mat("#1b1822"), 0.03, 0, 0.015, [0.07, 0.018, 0.01]); } put(g, G.half, brass(), 0, 1.83, 0, [0.16, 0.12, 0.16]);
    for (let i = 0; i < 5; i++) put(g, G.box, mat(["#7fae7a", "#f3ecda"][i % 2], { rough: 0.8 }), -L / 2 + 0.5 + i * (L - 1) / 4, 1.0, 0.56 * (i % 2 ? 1 : -1), [0.2, 0.05, 0.12], [0, some(i) * 2, 0]);
  } },
  office: { name: "THE COFFEE MACHINE!", bits: "#8a5a38", light: "#fff0d0", draw: (g, L, c) => {
    // Four desks back to back, and the only thing that keeps this office going.
    const w = mat(c.wood, { rough: 0.45 }), W = L - 0.2; put(g, soft(W, 0.07, 1.7, 0.03), w, 0, 0.74, 0); for (const x of [-1, 1]) for (const z of [-1, 1]) put(g, soft(0.42, 0.7, 0.6, 0.03), mat(shade(c.wood, -0.05), { rough: 0.5 }), x * (W / 2 - 0.26), 0.36, z * 0.5); put(g, G.box, mat(c.cloth, { rough: 0.95 }), 0, 0.98, 0, [W - 0.1, 0.42, 0.05]);
    for (const x of L > 2 ? [-0.9, 0.9] : [-0.55]) for (const z of [-1, 1]) { put(g, soft(0.48, 0.34, 0.05, 0.02), mat("#22262f", { rough: 0.3 }), x, 1.05, z * 0.28); put(g, G.box, mat(z > 0 ? "#7fd0e8" : "#ffc27a", { glow: 1 }), x, 1.05, z * 0.31, [0.42, 0.28, 0.01]); put(g, G.box, mat("#22262f"), x, 0.83, z * 0.28, [0.06, 0.12, 0.06]); put(g, soft(0.42, 0.03, 0.15, 0.01), mat("#e8ecf2", { rough: 0.6 }), x, 0.79, z * 0.56); put(g, G.box, mat("#fffdf4", { rough: 0.9 }), x + 0.34, 0.785, z * 0.5, [0.2, 0.015, 0.27], [0, 0.3 * z, 0]); }
    const r = mat("#d8463c", { rough: 0.2 }), X = L > 2 ? 0 : 0.5; put(g, soft(0.46, 0.5, 0.4, 0.06), r, X, 1.24, 0); put(g, soft(0.5, 0.06, 0.44, 0.02), brass(), X, 1.5, 0); put(g, G.half, mat("#cfeaf6", { clear: 1, rough: 0.05 }), X, 1.52, 0, [0.17, 0.22, 0.17]); for (let i = 0; i < 8; i++) put(g, G.ball, mat("#4a2c1c", { rough: 0.6 }), X + Math.cos(i * 2.4) * 0.08, 1.56 + (i % 2) * 0.05, Math.sin(i * 2.4) * 0.08, 0.04); for (const s of [-1, 1]) { put(g, G.tube, mat("#eef2f6", { metal: 0.8, rough: 0.2 }), X, 1.2, s * 0.24, [0.05, 0.1, 0.05]); put(g, G.cup, mat("#fffaf0", { rough: 0.3 }), X, 1.03, s * 0.26, [0.05, 0.08, 0.05]); }
  } },
  security: { name: "THE MAP!", bits: "#5b6478", light: "#7fe0ff", draw: (g, L) => {
    // The whole building as a map of light.
    const m = mat("#2b3246", { metal: 0.5, rough: 0.35 }), W = L - 0.2; put(g, soft(W, 0.62, 1.7, 0.12), m, 0, 0.36, 0); put(g, soft(W + 0.06, 0.08, 1.78, 0.03), mat("#59637c", { metal: 0.6, rough: 0.3 }), 0, 0.7, 0); put(g, G.box, mat("#0f2c44", { rough: 0.1, glow: 0.6 }), 0, 0.745, 0, [W - 0.24, 0.02, 1.44]); const b = mat("#5fe6ff", { glow: 1.7, rough: 0.3 }), d = mat("#2a9ac8", { glow: 1.1 });
    for (let i = 1; i < 10; i++) { put(g, G.box, d, -W / 2 + 0.12 + i * (W - 0.24) / 10, 0.757, 0, [0.008, 0.004, 1.4]); if (i < 6) put(g, G.box, d, 0, 0.757, -0.7 + i * 0.234, [W - 0.28, 0.004, 0.008]); }
    for (const [x, z, w, h] of [[0, -0.52, 1.7, 0.03], [0, 0.52, 1.7, 0.03], [-0.84, 0, 0.03, 1.04], [0.84, 0, 0.03, 1.04], [-0.2, -0.2, 0.03, 0.64], [0.3, 0.1, 1.08, 0.03], [0.4, 0.32, 0.03, 0.4], [-0.52, 0.12, 0.62, 0.03]]) put(g, G.box, b, x * (W / 2.3), 0.84, z, [Math.max(0.03, w * (W / 2.3)), 0.17, h]); for (const [x, z, c] of [[-0.5, 0.3, "#ff5a4a"], [0.6, -0.2, "#ffd24a"], [0.1, 0.3, "#ff5a4a"]] as [number, number, string][]) put(g, G.ball, mat(c, { glow: 2.4 }), x * (W / 2.3), 0.84, z, 0.055);
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) put(g, G.box, mat(["#ffb347", "#7fe08a", "#ff6a5a"][(i + (s > 0 ? 1 : 0)) % 3], { glow: 1.2 }), -0.5 + i * 0.25, 0.55, s * 0.86, [0.1, 0.06, 0.02]);
  } },
  board: { name: "THE MEETING!", bits: "#5f3522", light: "#ffd9a0", draw: (g, L, c) => {
    const w = mat(c.wood, { rough: 0.14 }); put(g, soft(L - 0.5, 0.09, 1.0, 0.045), w, 0, 0.76, 0); put(g, soft(L - 0.44, 0.03, 1.06, 0.01), brass(), 0, 0.745, 0); put(g, soft(L - 1.1, 0.68, 0.4, 0.05), mat(shade(c.wood, -0.05), { rough: 0.35 }), 0, 0.36, 0); const n = L > 2 ? 3 : 2, list: [number, number, number][] = []; for (let i = 0; i < n; i++) for (const s of [-1, 1]) list.push([(i - (n - 1) / 2) * 0.68, s * 0.72, s > 0 ? Math.PI : 0]); chairs(g, c, list);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) { const x = (i - (n - 1) / 2) * 0.68; put(g, G.box, mat("#fffdf4", { rough: 0.9 }), x, 0.812, s * 0.3, [0.2, 0.012, 0.27], [0, (some(i * 3 + s) - 0.5) * 0.4, 0]); put(g, turned([[0.03, 0], [0.04, 0.1], [0, 0.02]], 10), mat("#cfeaf6", { rough: 0.05, glow: 0.12 }), x + 0.19, 0.806, s * 0.26); }
    // A model of a very big tower, for a very big plan.
    put(g, soft(0.5, 0.03, 0.36, 0.01), mat("#7db04f", { rough: 0.9 }), 0, 0.82, 0); for (const [x, h, s] of [[0, 0.62, 0.13], [-0.16, 0.34, 0.1], [0.16, 0.44, 0.1]]) { put(g, G.box, mat("#dfe8f4", { rough: 0.2 }), x, 0.83 + h / 2, 0, [s, h, s]); for (let i = 1; i < h * 12; i++) put(g, G.box, mat("#ffd98a", { glow: 1 }), x, 0.83 + i * 0.075, 0, [s + 0.008, 0.02, s * 0.8]); } bar(g, mat("#e8453a"), 0.008, [0, 1.45, 0], [0, 1.65, 0]);
  } },
  archive: { name: "ALL THE PAPERS!", bits: "#f3ecda", light: "#fff2cc", draw: (g, L, c) => {
    // A mountain of boxes that nobody ever opened, held together by a rope and hope.
    const k = mat("#c99a5c", { rough: 0.9 }), d = mat("#a87a44", { rough: 0.9 }), q = mat("#f3ecda", { rough: 0.9 }); put(g, soft(L - 0.2, 0.12, 1.8, 0.02), mat("#8a6a42", { rough: 0.85 }), 0, 0.08, 0);
    const box = (x: number, y: number, z: number, a: number, n: number) => { const b = new THREE.Group(); b.position.set(x, y, z); b.rotation.y = a; g.add(b); put(b, G.box, n % 3 ? k : mat(c.cloth, { rough: 0.9 }), 0, 0.2, 0, [0.7, 0.4, 0.56]); put(b, G.box, d, 0, 0.39, 0, [0.74, 0.08, 0.6]); put(b, G.box, q, 0, 0.2, 0.285, [0.26, 0.14, 0.01]); put(b, G.box, mat(["#c8453a", "#2f5f8f", "#2a2430"][n % 3]), 0, 0.2, 0.291, [0.18, 0.02, 0.01]); };
    let n = 0; for (let x = 0; x < L; x++) for (const z of [-0.42, 0.42]) box((x - (L - 1) / 2) * 0.86, 0.14, z, (some(n++) - 0.5) * 0.24, n); for (let x = 0; x < L - 1; x++) for (const z of [-0.3, 0.32]) box((x - (L - 2) / 2) * 0.86, 0.56, z, (some(n++) - 0.5) * 0.5, n); box(0.05, 0.98, 0, 0.5, 4);
    for (let i = 0; i < 9; i++) put(g, G.box, q, 0.05 + (some(i) - 0.5) * 0.05, 1.42 + i * 0.022, 0, [0.22, 0.018, 0.3], [0, 0.5 + (some(i + 4) - 0.5) * 0.6, 0]); for (let i = 0; i < 12; i++) put(g, G.box, q, (some(i * 3) - 0.5) * (L - 0.1), 0.15, (some(i * 7) > 0.5 ? 1 : -1) * (0.78 + some(i) * 0.1), [0.2, 0.012, 0.27], [0, some(i) * 3, 0]);
  } },
};

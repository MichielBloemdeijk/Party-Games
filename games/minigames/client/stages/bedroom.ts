import * as THREE from "three";
import { dice } from "../../../../core/client/nature.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { G, drawn, mat, put } from "../shapes.ts";
import { model } from "../models.ts";
import { noiseGrid } from "./quilt.ts";
import { bake } from "./snowtown.ts";

/** Everything in a child's bedroom at night, seen from the foot of the bed. The wall behind stands at WALL. */
export const WALL = -3.7, HIGH = 0.82, HEAD = -2.05, FOOT = 2.15;
/** The door is in the middle, on a step behind the bed: UP is how high. TALL is how high the door itself is, and BACK where the hall behind it ends. */
export const UP = 1, TALL = 3.5, BACK = WALL - 3.3;
const mesh = (to: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, shadow = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = shadow; o.receiveShadow = true; to.add(o); return o; };

/** A wall with holes in it, so that light really falls through a door and a window. Holes: x0, x1, y0, y1. */
export function wallWith(to: THREE.Object3D, x0: number, x1: number, high: number, thick: number, m: THREE.Material, holes: [number, number, number, number][]): void {
  const xs = [x0, ...holes.flatMap((h) => [h[0], h[1]]), x1].sort((a, b) => a - b);
  for (let i = 0; i + 1 < xs.length; i++) {
    const a = xs[i], b = xs[i + 1], hole = holes.find((h) => h[0] <= a + 0.01 && h[1] >= b - 0.01), part = (y0: number, y1: number) => { if (y1 - y0 > 0.01 && b - a > 0.01) mesh(to, new THREE.BoxGeometry(b - a, y1 - y0, thick), m, (a + b) / 2, (y0 + y1) / 2, WALL - thick / 2).userData.once = true; };
    if (!hole) part(0, high); else { part(0, hole[2]); part(hole[3], high); }
  }
}

let star: THREE.BufferGeometry | null = null;
/** A flat star with a radius of 1, that looks along z. */
export function starShape(): THREE.BufferGeometry { if (!star) { const s = new THREE.Shape(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 + Math.PI / 2, r = i % 2 ? 0.48 : 1; if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } star = new THREE.ShapeGeometry(s); } return star; }

/** What a window shows: the moon above roofs with snow. */
export function nightView(x: number, wide: number): THREE.Mesh {
  const map = drawn(512, (c, s) => {
    const g = c.createLinearGradient(0, 0, 0, s); g.addColorStop(0, "#1b2768"); g.addColorStop(0.55, "#4a62b8"); g.addColorStop(1, "#8fa0e2"); c.fillStyle = g; c.fillRect(0, 0, s, s);
    const rnd = dice(4); c.fillStyle = "#e8efff"; for (let i = 0; i < 90; i++) { c.globalAlpha = 0.3 + rnd() * 0.7; c.beginPath(); c.arc(rnd() * s, rnd() * s * 0.6, 0.8 + rnd() * 1.6, 0, 7); c.fill(); } c.globalAlpha = 1;
    const m = c.createRadialGradient(s * 0.62, s * 0.38, 20, s * 0.62, s * 0.38, 170); m.addColorStop(0, "rgba(255,250,220,.9)"); m.addColorStop(0.25, "rgba(190,210,255,.45)"); m.addColorStop(1, "rgba(160,190,255,0)"); c.fillStyle = m; c.fillRect(0, 0, s, s);
    c.fillStyle = "#fffbe6"; c.beginPath(); c.arc(s * 0.62, s * 0.38, 42, 0, 7); c.fill(); c.fillStyle = "#e6e0c8"; for (const [x, y, r] of [[-12, -8, 9], [14, 10, 7], [4, -20, 5]]) { c.beginPath(); c.arc(s * 0.62 + x, s * 0.38 + y, r, 0, 7); c.fill(); }
    for (let i = 0; i < 7; i++) { const w = 74 + rnd() * 34, x = i * 78 - 20, y = s * (0.72 + rnd() * 0.08); c.fillStyle = "#34407c"; c.fillRect(x, y, w, s); c.fillStyle = "#d5def8"; c.beginPath(); c.moveTo(x - 9, y + 4); c.lineTo(x + w / 2, y - 42); c.lineTo(x + w + 9, y + 4); c.fill(); c.fillStyle = "#34407c"; c.beginPath(); c.moveTo(x + 5, y + 8); c.lineTo(x + w / 2, y - 26); c.lineTo(x + w - 5, y + 8); c.fill(); c.fillStyle = "#ffcf6a"; if (i % 2) c.fillRect(x + w / 2 - 8, y + 14, 16, 20); }
    c.fillStyle = "#dfe6fb"; c.beginPath(); c.moveTo(0, s); c.lineTo(0, s * 0.93); c.bezierCurveTo(s * 0.3, s * 0.86, s * 0.6, s, s, s * 0.9); c.lineTo(s, s); c.fill();
  });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.15, 1.15, 1.15) })); o.position.set(x + 1.2, 1.7, WALL - 3.6);
  o.userData.free = () => { map.dispose(); o.geometry.dispose(); (o.material as THREE.Material).dispose(); };
  return o;
}

/** The sheet: fine cotton, with creases that somebody slept into it. */
function sheet(wide: number, deep: number): THREE.Mesh {
  const nx = Math.min(180, Math.round(wide * 12)), g = new THREE.PlaneGeometry(wide, deep, nx, 40).rotateX(-Math.PI / 2), P = g.getAttribute("position");
  const cotton = noiseGrid(9);
  for (let i = 0; i < P.count; i++) {
    const x = P.getX(i), z = P.getZ(i), fold = (a: number, w: number) => { const v = Math.abs(Math.sin(a)); return Math.exp(-((v / w) ** 2)); }, n = cotton(x * 0.13 + 5, z * 0.13 + 5), edge = Math.min(1, Math.min(wide / 2 - Math.abs(x), deep / 2 - Math.abs(z)) / 0.12);
    P.setY(i, (fold(x * 1.9 + z * 1.3 + n * 5, 0.13) * 0.028 * n + fold(x * 0.7 - z * 2.3 + n * 6, 0.1) * 0.022 * (1 - n) + n * 0.03) * edge);
  }
  g.computeVertexNormals(); const m = new THREE.Mesh(g, mat("#d3daf2", { rough: 0.95 })); m.receiveShadow = true; m.userData.once = true; return m;
}

/** A teddy that sits. Looks at +z. */
export function teddy(to: THREE.Object3D, x: number, y: number, z: number, s: number, turn: number, color = "#b9793f"): void {
  const g = new THREE.Group(), fur = surface("fabric", { color, own: true, size: 0.05 }), light = mat("#f0d3a2"), dark = mat("#2a2030", { rough: 0.25 }); g.position.set(x, y, z); g.rotation.y = turn; g.scale.setScalar(s);
  put(g, G.ball, fur, 0, 0.42, 0, [0.36, 0.42, 0.32]); put(g, G.ball, light, 0, 0.42, 0.13, [0.24, 0.3, 0.22]); put(g, G.ball, fur, 0, 1, 0.03, [0.36, 0.33, 0.33]); put(g, G.ball, light, 0, 0.93, 0.27, [0.16, 0.13, 0.14]); put(g, G.ball, dark, 0, 0.98, 0.4, [0.055, 0.045, 0.04]);
  for (const k of [-1, 1]) { put(g, G.ball, fur, k * 0.27, 1.27, 0, [0.14, 0.14, 0.08]); put(g, G.ball, light, k * 0.27, 1.27, 0.05, [0.08, 0.08, 0.05]); put(g, G.ball, dark, k * 0.13, 1.08, 0.31, 0.04); const a = put(g, G.ball, fur, k * 0.42, 0.52, 0.12, [0.13, 0.28, 0.13]); a.rotation.z = k * 0.6; const l = put(g, G.ball, fur, k * 0.25, 0.14, 0.36, [0.15, 0.15, 0.3]); l.rotation.y = k * 0.25; put(g, G.ball, light, k * 0.32, 0.15, 0.64, [0.1, 0.1, 0.04]); }
  put(g, G.ball, mat("#d9493f"), 0, 0.73, 0.28, 0.06); for (const k of [-1, 1]) put(g, G.ball, mat("#d9493f"), k * 0.12, 0.74, 0.27, [0.11, 0.07, 0.04]).rotation.z = k * 0.3;
  to.add(g);
}

/** A cat. Looks at +x, and lies on zero. Its parts: `head`, `tail` in pieces, and `body`. */
export function cat(): THREE.Group & { userData: { body: THREE.Group; head: THREE.Group; tail: THREE.Group[]; legs: THREE.Group } } {
  const g = new THREE.Group(), fur = mat("#f09a48", { rough: 0.9 }), white = mat("#fff3e2", { rough: 0.9 }), stripe = mat("#c96a2a", { rough: 0.9 }), dark = mat("#33202a"), pink = mat("#f08a94"), body = new THREE.Group(), head = new THREE.Group(), legs = new THREE.Group(), tail: THREE.Group[] = [];
  put(body, G.ball, fur, -0.06, 0.2, 0, [0.42, 0.23, 0.27]); put(body, G.ball, white, 0.2, 0.16, 0, [0.2, 0.17, 0.2]); for (const x of [-0.26, -0.08, 0.1]) put(body, G.ball, stripe, x, 0.25, 0, [0.045, 0.19, 0.24]);
  for (const s of [-1, 1]) { put(body, G.ball, white, 0.32, 0.05, s * 0.11, [0.11, 0.06, 0.07]); for (const x of [0.22, -0.3]) put(legs, G.tube, x > 0 ? white : fur, x, -0.02, s * 0.13, [0.05, 0.26, 0.05]); }
  put(head, G.ball, fur, 0, 0, 0, [0.21, 0.2, 0.23]); put(head, G.ball, white, 0.13, -0.06, 0, [0.12, 0.09, 0.13]); put(head, G.ball, pink, 0.245, -0.02, 0, [0.02, 0.018, 0.025]);
  for (const s of [-1, 1]) { const e = put(head, G.cone, fur, -0.02, 0.2, s * 0.13, [0.085, 0.18, 0.06]); e.rotation.x = s * 0.25; put(head, G.cone, pink, 0.015, 0.19, s * 0.13, [0.05, 0.12, 0.045]).rotation.x = s * 0.25; const lid = put(head, G.box, dark, 0.19, 0.035, s * 0.095, [0.02, 0.016, 0.085]); lid.rotation.x = s * 0.3; for (const y of [-0.05, -0.08]) put(head, G.box, white, 0.2, y, s * 0.2, [0.008, 0.008, 0.2]).rotation.x = s * (y + 0.1) * 4; }
  for (const y of [0.13, 0.18]) put(head, G.box, stripe, 0.09, y, 0, [0.14, 0.02, 0.05]);
  head.position.set(0.36, 0.36, 0);
  let at: THREE.Object3D = body; for (let i = 0; i < 5; i++) { const p = new THREE.Group(); p.position.set(i ? -0.13 : -0.42, i ? 0 : 0.16, 0); put(p, G.ball, i > 3 ? white : i % 2 ? stripe : fur, -0.06, 0, 0, [0.1, 0.062, 0.062]); at.add(p); at = p; tail.push(p); }
  body.add(head, legs); g.add(body); return bakeCat(g, body, head, tail, legs);
}
/** Its parts keep moving, but each of them is one shape. */
function bakeCat(g: THREE.Group, body: THREE.Group, head: THREE.Group, tail: THREE.Group[], legs: THREE.Group): ReturnType<typeof cat> {
  for (const part of [...tail, legs, head, body]) { const own = new THREE.Group(); for (const m of [...part.children]) if (m instanceof THREE.Mesh) own.add(m); bake(own); part.add(own); }
  g.userData.free = () => g.traverse((o) => { if (o !== g) o.userData.free?.(); }); g.userData = { body, head, tail, legs };
  return g as ReturnType<typeof cat>;
}

/** The hall behind the door, where the light is on. It makes its own light, so it is warm from far away. */
function hallway(to: THREE.Object3D): () => void {
  const map = drawn(512, (c, s) => {
    c.fillStyle = "#e8a65c"; c.fillRect(0, 0, s, s); for (let i = 0; i < 12; i++) { c.fillStyle = i % 2 ? "#dd9650" : "#f0b56c"; c.fillRect(i * s / 12, 0, s / 12, s * 0.7); c.fillStyle = "rgba(190,90,50,.55)"; for (let k = 0; k < 6; k++) { const x = (i + 0.5) * s / 12, y = (k + (i % 2) * 0.5) * s * 0.12 + 14; c.beginPath(); c.arc(x, y, 6, 0, 7); c.arc(x - 7, y + 8, 4, 0, 7); c.arc(x + 7, y + 8, 4, 0, 7); c.fill(); } }
    c.fillStyle = "#8f4f34"; c.fillRect(0, s * 0.68, s, s * 0.32); c.fillStyle = "#b06a44"; c.fillRect(0, s * 0.67, s, 10); for (let i = 0; i < 6; i++) { c.strokeStyle = "#6a3626"; c.lineWidth = 6; c.strokeRect(i * s / 6 + 12, s * 0.73, s / 6 - 24, s * 0.2); }
    // The light of the lamp on the wall, and darker corners.
    const g = c.createRadialGradient(s * 0.72, s * 0.3, 10, s * 0.6, s * 0.4, s * 0.75); g.addColorStop(0, "rgba(255,240,190,.95)"); g.addColorStop(0.3, "rgba(255,205,120,.35)"); g.addColorStop(1, "rgba(70,20,40,.62)"); c.fillStyle = g; c.fillRect(0, 0, s, s);
  }), paper = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.5, 1.4, 1.25) }), z = BACK, W = 3.8;
  const back = new THREE.Mesh(new THREE.PlaneGeometry(W, 4.6), paper); back.position.set(0, UP + 2.3, z + 0.02); to.add(back);
  for (const s of [-1, 1]) { const w = new THREE.Mesh(new THREE.PlaneGeometry(3.2, 4.6), paper); w.rotation.y = -s * Math.PI / 2; w.position.set(s * W / 2, UP + 2.3, z + 1.6); to.add(w); }
  // A box around it, so that no moonlight gets in.
  for (const [x, y, w, h, d] of [[0, UP + 4.65, W + 0.4, 0.1, 3.3], [-W / 2 - 0.1, UP + 2, 0.1, 6, 3.3], [W / 2 + 0.1, UP + 2, 0.1, 6, 3.3]]) mesh(to, new THREE.BoxGeometry(w, h, d), mat("#3a2436"), x, y, z + 1.62).userData.once = true;
  mesh(to, new THREE.BoxGeometry(W + 0.4, 6, 0.1), mat("#3a2436"), 0, UP + 2, z - 0.06).userData.once = true;
  const lit = (c: string, k = 0.75) => mat(c, { glow: k });
  mesh(to, new THREE.BoxGeometry(W, 0.1, 3.3), lit("#9a5634", 0.55), 0, UP - 0.05, z + 1.65, false).userData.once = true; mesh(to, new THREE.BoxGeometry(1.3, 0.03, 3.2), lit("#b83f4a", 0.6), 0, UP + 0.02, z + 1.65, false).userData.once = true;
  // A lamp, a portrait of her cat, and stairs that go up.
  put(to, G.ball, mat("#fff0c0", { glow: 2.6 }), 0.95, UP + 3, z + 0.3, [0.2, 0.24, 0.16], false); put(to, G.tube, lit("#d8a040"), 0.95, UP + 2.68, z + 0.2, [0.06, 0.28, 0.06], false);
  for (const [w, h, c, d] of [[0.9, 1.1, "#c98a3a", 0.05], [0.7, 0.9, "#5a7a8a", 0.07]] as const) mesh(to, bevel(w, h, d, 0.02), lit(c), -0.05, UP + 2.6, z + 0.06, false); put(to, G.ball, lit("#f09a48", 0.9), -0.05, UP + 2.45, z + 0.1, [0.2, 0.22, 0.03], false); for (const s of [-1, 1]) put(to, G.cone, lit("#f09a48", 0.9), -0.05 + s * 0.12, UP + 2.68, z + 0.1, [0.07, 0.16, 0.03], false);
  for (let i = 0; i < 6; i++) { mesh(to, bevel(1, 0.2, 0.36, 0.02), lit(i % 2 ? "#a5603a" : "#b56c42", 0.6), -1.4, UP + 0.1 + i * 0.3, z + 2.1 - i * 0.34, false); put(to, G.tube, lit("#f0dcc0", 0.6), -0.92, UP + 0.6 + i * 0.3, z + 2.1 - i * 0.34, [0.035, 0.8, 0.035], false); } const rail = put(to, G.tube, lit("#8a4a2c", 0.6), -0.92, UP + 1.78, z + 1.25, [0.06, 2.4, 0.06], false); rail.rotation.x = -0.85;
  return () => { map.dispose(); paper.dispose(); back.geometry.dispose(); };
}

/** The room itself. `w` is half the width of the bed. Returns where the window is. */
export function bedroom(room: THREE.Group, w: number): { window: number; wide: number } {
  const win = Math.max(4, w * 0.55 + 0.6), half = 1.75, X = w + 17, paper = surface("plaster", { color: "#6673ae", second: "#5c68a2", wear: 0.3 }), trim = surface("paint", { color: "#e8e2f2" }), oak = surface("wood", { color: "#b77a4a", size: 0.34 }), rnd = dice(6);
  wallWith(room, -X, X, 12, 0.4, paper, [[-1.1, 1.1, UP, UP + TALL], [win - half, win + half, 1.75, 4.5]]);
  for (const [a, b] of [[-X, -1.28], [1.28, X]]) { mesh(room, bevel(b - a, 0.42, 0.12, 0.04), trim, (a + b) / 2, 0.21, WALL + 0.05); mesh(room, bevel(b - a, 0.09, 0.07, 0.02), trim, (a + b) / 2, 1.52, WALL + 0.03); mesh(room, new THREE.BoxGeometry(b - a, 1.1, 0.05), surface("plaster", { color: "#a89cc8", second: "#9c90bc", wear: 0.3 }), (a + b) / 2, 0.97, WALL + 0.02).userData.once = true; }
  // Stars and a moon on the paper.
  for (let i = 0; i < 120; i++) { const x = -w - 7 + rnd() * (w * 2 + 14), y = 1.75 + rnd() * 6; if ((Math.abs(x) < 1.6 && y < UP + TALL + 0.5) || (x > win - half - 0.5 && x < win + half + 0.5 && y < 5)) continue; const s = put(room, starShape(), mat(i % 4 ? "#8d9ad6" : "#e8cf8c"), x, y, WALL + 0.012, 0.1 + rnd() * 0.09, false); s.rotation.z = rnd() * 0.8; }
  // Frames of the door and the window.
  for (const s of [-1, 1]) mesh(room, bevel(0.24, TALL + 0.2, 0.56, 0.05), trim, s * 1.22, UP + TALL / 2, WALL - 0.1); mesh(room, bevel(2.95, 0.3, 0.62, 0.06), trim, 0, UP + TALL + 0.14, WALL - 0.08); mesh(room, bevel(3.2, 0.12, 0.7, 0.04), trim, 0, UP + TALL + 0.34, WALL - 0.06);
  for (const s of [-1, 1]) { mesh(room, bevel(0.2, 2.95, 0.5, 0.05), trim, win + s * (half + 0.02), 3.12, WALL - 0.12); mesh(room, bevel(half * 2 + 0.6, 0.18, s < 0 ? 0.8 : 0.5, 0.05), trim, win, s < 0 ? 1.7 : 4.56, WALL + (s < 0 ? 0.05 : -0.1)); }
  // Behind the bed a step as wide as the bed, with a runner on it: from the door she can walk along everybody.
  mesh(room, new THREE.BoxGeometry(w * 2 + 1.7, UP, HEAD - 0.36 - WALL), surface("wood", { color: "#7d5546", size: 0.4 }), 0, UP / 2, (WALL + HEAD - 0.36) / 2).userData.once = true; mesh(room, new THREE.BoxGeometry(w * 2 + 1.5, 0.03, 0.8), surface("carpet", { color: "#a83a52", second: "#e8b46a", size: 0.7 }), 0, UP + 0.015, (WALL + HEAD - 0.3) / 2, false).userData.once = true;
  const free = hallway(room);

  // The bed.
  mesh(room, bevel(w * 2 + 0.7, 0.42, FOOT - HEAD + 0.3, 0.06), oak, 0, 0.36, 0.05); mesh(room, bevel(w * 2 + 0.3, 0.42, FOOT - HEAD, 0.13), mat("#c9d1ec", { rough: 0.95 }), 0, HIGH - 0.22, 0.05); const top = sheet(w * 2 + 0.24, FOOT - HEAD - 0.06); top.position.set(0, HIGH - 0.014, 0.05); room.add(top);
  const back = oak, slats = Math.round((w * 2) / 0.62); mesh(room, bevel(w * 2 + 0.9, 0.2, 0.3, 0.07), back, 0, 2.02, HEAD - 0.12); mesh(room, bevel(w * 2 + 0.7, 0.16, 0.2, 0.05), back, 0, 1.05, HEAD - 0.12);
  for (let i = 0; i <= slats; i++) mesh(room, bevel(0.34, 1.25, 0.09, 0.03), surface("wood", { color: "#c98d5a", size: 0.4 }), -w + (i / slats) * w * 2, 1.4, HEAD - 0.12);
  mesh(room, bevel(w * 2 + 0.8, 0.5, 0.16, 0.07), back, 0, 0.55, FOOT + 0.1);
  for (const s of [-1, 1]) for (const z of [HEAD - 0.12, FOOT + 0.12]) { const up = z < 0 ? 2.35 : 0.95; mesh(room, puck(0.17, up, 0.04, 14), back, s * (w + 0.42), up / 2, z); put(room, G.ball, mat("#f2c65a", { rough: 0.3 }), s * (w + 0.42), up + 0.14, z, 0.19); }

  // Next to it: drawers with a night lamp, a shelf, and all the toys.
  model(room, "nightstand", [], w + 1.55, 0, -1.9);
  mesh(room, puck(0.29, 0.58, 0.02, 20, 0.5), mat("#ffa45a", { glow: 1.5 }), w + 1.55, 1.7, -1.95, false);
  const sw = 2.3, sx = -3.35;
  mesh(room, bevel(sw, 0.1, 0.5, 0.03), oak, sx, 3.1, WALL + 0.28); const books = ["#d9493f", "#f0b03f", "#2f8f8c", "#e07a9a", "#5f7fd0", "#6aa86a"];
  for (let i = 0; i < Math.floor(sw * 3.2); i++) { const h = 0.36 + rnd() * 0.16; mesh(room, bevel(0.1, h, 0.32, 0.015), mat(books[i % 6]), sx - sw / 2 + 0.15 + i * 0.125, 3.15 + h / 2, WALL + 0.26).rotation.z = i % 7 === 6 ? 0.16 : 0; }
  teddy(room, sx + sw / 2 - 0.32, 3.15, WALL + 0.32, 0.55, 0.2, "#d8b48a");
  // Drawings on the wall
  const art = drawn(256, (c, s) => { c.fillStyle = "#fff8e8"; c.fillRect(0, 0, s, s); c.fillStyle = "#6cc3f0"; c.fillRect(10, 10, s - 20, 90); c.fillStyle = "#6fbf5f"; c.fillRect(10, 180, s - 20, 66); c.fillStyle = "#ffc93a"; c.beginPath(); c.arc(205, 50, 26, 0, 7); c.fill(); c.fillStyle = "#e85a4a"; c.fillRect(60, 110, 90, 84); c.beginPath(); c.moveTo(48, 112); c.lineTo(105, 62); c.lineTo(162, 112); c.fillStyle = "#8a4a3a"; c.fill(); c.fillStyle = "#fff"; c.fillRect(76, 128, 24, 24); c.fillStyle = "#3a5fa8"; c.fillRect(116, 142, 24, 52); });
  const paperMat = new THREE.MeshStandardMaterial({ map: art, roughness: 0.9 }); for (const [x, y, t] of [[-2.1, 4.3, 0.06], [-3, 4.6, -0.07], [win + half + 1.1, 2.9, -0.08], [win + half + 2.1, 2.5, 0.05], [2, 4.95, 0.05]]) { const p = put(room, G.box, paperMat, x, y, WALL + 0.03, [0.62, 0.62, 0.02], false); p.rotation.z = t; }
  room.userData.art = () => { art.dispose(); paperMat.dispose(); free(); };
  teddy(room, w + 2.6, 0, -0.2, 1.15, -0.75); teddy(room, -w - 1.35, 0, -0.9, 0.7, 0.7, "#8f7fc0");
  // A chest full of toys
  const cx = w + 3.6; mesh(room, bevel(1.7, 0.85, 1, 0.05), surface("wood", { color: "#5f9ea0", size: 0.3 }), cx, 0.45, -2.8); const lid = mesh(room, bevel(1.76, 0.12, 1.04, 0.05), surface("wood", { color: "#4f8a90", size: 0.3 }), cx, 1.3, -3.25); lid.rotation.x = -1.15; for (let i = 0; i < 7; i++) put(room, i % 3 ? G.ball : G.box, mat(books[i % 6]), cx - 0.6 + i * 0.2, 0.92 + (i % 2) * 0.1, -2.75 + (i % 3) * 0.15, i % 3 ? 0.2 : 0.26).rotation.set(i, i, 0);
  // Blocks, a ball, slippers
  const block = (x: number, y: number, z: number, i: number, t = 0, s = 0.44) => { mesh(room, bevel(s, s, s, 0.05), surface("wood", { color: books[i % 6], size: 0.6 }), x, y + s / 2, z).rotation.y = t; mesh(room, bevel(s * 0.62, s * 0.62, s + 0.02, 0.01), mat("#fff3d8"), x, y + s / 2, z).rotation.y = t; };
  const bx = -w - 1.5; block(bx, 0, 1.3, 0, 0.2); block(bx + 0.52, 0, 1.5, 1, -0.3); block(bx + 0.24, 0.44, 1.38, 2, 0.5); block(bx - 0.75, 0, 2.2, 3, 0.8); block(bx + 0.28, 0.88, 1.38, 4, 0.1);
  put(room, G.ball, mat("#d9493f", { rough: 0.3 }), w + 1.5, 0.42, 1.7, 0.42); put(room, G.ring, mat("#fff3d8", { rough: 0.3 }), w + 1.5, 0.42, 1.7, [0.415, 0.9, 0.415]).rotation.x = 0.7;
  const n = Math.max(2, Math.round((w * 2 - 1.6) / 1.3)); for (let i = 0; i < n; i++) model(room, "slippers", ["#e86a6a", "#6aa8e8", "#7fd08a", "#f0c050"][i % 4], (i - (n - 1) / 2) * 1.3 + (rnd() - 0.5) * 0.3, 0.05, 2.95 + rnd() * 0.35, 1, (rnd() - 0.5) * 0.9 + Math.PI);
  // A rug, and a railway on it.
  const rug = mesh(room, puck(1, 0.05, 0.02, 56), surface("carpet", { color: "#b8466a", second: "#f0c07a", size: 0.9 }), 0, 0.03, 4.3, false); rug.scale.set(Math.min(w + 1.2, 5.4), 1, 2.1);
  return { window: win, wide: half };
}

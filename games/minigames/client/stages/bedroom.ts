import * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { bevel, puck, surface } from "../../../../core/client/surface.ts";
import { G, drawn, mat, put } from "../shapes.ts";
import { model } from "../models.ts";
import { bake } from "./snowtown.ts";

/** Everything in a child's bedroom at night, seen from the foot of the bed. The wall behind stands at WALL. */
export const WALL = -3.7, HIGH = 0.82, HEAD = -2.05, FOOT = 2.15;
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
  const o = new THREE.Mesh(new THREE.PlaneGeometry(wide, wide), new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.15, 1.15, 1.15) })); o.position.set(x, 1.5, WALL - 3.4);
  o.userData.free = () => { map.dispose(); o.geometry.dispose(); (o.material as THREE.Material).dispose(); };
  return o;
}

/** Patches with prints, sewn together: the picture, and how thick it is there. It repeats after 4 patches. */
export function quilt(): { map: THREE.CanvasTexture; bump: THREE.CanvasTexture } {
  const N = 4, base = ["#d9493f", "#f5e3c0", "#2f8f8c", "#f0b03f", "#3b5fa8", "#f5e3c0", "#e07a9a", "#6aa86a"], print = ["#ffd9b0", "#d9493f", "#c9f0e2", "#fff3d0", "#ffd46a", "#3b5fa8", "#fff0e6", "#f5e3c0"], order = [0, 1, 2, 3, 5, 4, 7, 6, 3, 6, 1, 0, 2, 5, 4, 7];
  const star = (c: CanvasRenderingContext2D, x: number, y: number, r: number) => { c.beginPath(); for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2 - Math.PI / 2, q = i % 2 ? r * 0.45 : r; c.lineTo(x + Math.cos(a) * q, y + Math.sin(a) * q); } c.fill(); };
  const map = drawn(1024, (c, s) => {
    const p = s / N;
    order.forEach((k, n) => {
      const x = (n % N) * p, y = Math.floor(n / N) * p; c.save(); c.beginPath(); c.rect(x, y, p, p); c.clip(); c.fillStyle = base[k]; c.fillRect(x, y, p, p); c.fillStyle = c.strokeStyle = print[k];
      if (k % 4 === 0) for (let i = 0; i < 5; i++) for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(x + (i + 0.5 + (j % 2) * 0.5) * p / 5, y + (j + 0.5) * p / 5, 11, 0, 7); c.fill(); }
      if (k === 1) { c.lineWidth = 9; for (let i = 0; i < 6; i++) { c.globalAlpha = 0.75; c.beginPath(); c.moveTo(x + (i + 0.5) * p / 6, y); c.lineTo(x + (i + 0.5) * p / 6, y + p); c.moveTo(x, y + (i + 0.5) * p / 6); c.lineTo(x + p, y + (i + 0.5) * p / 6); c.stroke(); } }
      if (k === 2 || k === 7) { star(c, x + p / 2, y + p / 2, p * 0.33); if (k === 7) { c.fillStyle = base[7]; star(c, x + p / 2, y + p / 2, p * 0.2); } }
      if (k === 3) { c.lineWidth = 15; for (let i = -1; i < 9; i++) { c.beginPath(); c.moveTo(x + i * p / 4 - p, y + p); c.lineTo(x + i * p / 4, y); c.stroke(); } }
      if (k === 5) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) star(c, x + (i + 0.5) * p / 3, y + (j + 0.5) * p / 3, 20);
      if (k === 6) { const h = (X: number, Y: number, r: number) => { c.beginPath(); c.moveTo(X, Y + r); c.bezierCurveTo(X - r * 1.7, Y - r * 0.2, X - r * 0.8, Y - r * 1.4, X, Y - r * 0.45); c.bezierCurveTo(X + r * 0.8, Y - r * 1.4, X + r * 1.7, Y - r * 0.2, X, Y + r); c.fill(); }; h(x + p / 2, y + p / 2, p * 0.28); }
      c.restore();
      // Darker towards the seams, and white stitches next to them.
      const g = c.createRadialGradient(x + p / 2, y + p / 2, p * 0.3, x + p / 2, y + p / 2, p * 0.74); g.addColorStop(0, "rgba(30,10,50,0)"); g.addColorStop(1, "rgba(30,10,50,.42)"); c.fillStyle = g; c.fillRect(x, y, p, p);
      c.strokeStyle = "#fff6e2"; c.lineWidth = 5; c.setLineDash([15, 11]); c.strokeRect(x + 13, y + 13, p - 26, p - 26); c.setLineDash([]);
    });
  });
  const bump = drawn(software ? 64 : 512, (c, s) => {
    const p = s / N; c.fillStyle = "#000"; c.fillRect(0, 0, s, s);
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) for (let k = 0; k < 12; k++) { const d = p * 0.46 * (1 - k / 12), v = Math.round(255 * Math.sin((k / 11) * Math.PI / 2)); c.fillStyle = `rgb(${v},${v},${v})`; c.beginPath(); c.roundRect((i + 0.5) * p - d, (j + 0.5) * p - d, d * 2, d * 2, d * 0.5); c.fill(); }
  });
  for (const t of [map, bump]) t.wrapS = t.wrapT = THREE.RepeatWrapping; bump.colorSpace = THREE.NoColorSpace;
  return { map, bump };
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

/** The room itself. `w` is half the width of the bed. Returns where the door and the window are. */
export function bedroom(room: THREE.Group, w: number): { door: number; window: number; wide: number } {
  const door = -w - 2.5, win = w * 0.42 + 0.3, half = 1.9, X = w + 17, paper = surface("plaster", { color: "#6673ae", second: "#5c68a2", wear: 0.3 }), trim = surface("paint", { color: "#e8e2f2" }), oak = surface("wood", { color: "#b77a4a", size: 0.34 }), rnd = dice(6);
  wallWith(room, -X, X, 8, 0.4, paper, [[door - 1.1, door + 1.1, 0, 3.75], [win - half, win + half, 1.55, 4.25]]);
  for (const [a, b] of [[-X, door - 1.28], [door + 1.28, X]]) { mesh(room, bevel(b - a, 0.42, 0.12, 0.04), trim, (a + b) / 2, 0.21, WALL + 0.05); mesh(room, bevel(b - a, 0.09, 0.07, 0.02), trim, (a + b) / 2, 1.42, WALL + 0.03); mesh(room, new THREE.BoxGeometry(b - a, 1, 0.05), surface("plaster", { color: "#a89cc8", second: "#9c90bc", wear: 0.3 }), (a + b) / 2, 0.92, WALL + 0.02).userData.once = true; }
  // Stars and a moon on the paper.
  for (let i = 0; i < 70; i++) { const x = -w - 7 + rnd() * (w * 2 + 14), y = 1.75 + rnd() * 3.6; if ((x > door - 1.4 && x < door + 1.4 && y < 4.1) || (x > win - half - 0.5 && x < win + half + 0.5)) continue; const s = put(room, starShape(), mat(i % 4 ? "#8d9ad6" : "#e8cf8c"), x, y, WALL + 0.012, 0.1 + rnd() * 0.09, false); s.rotation.z = rnd() * 0.8; }
  // Frames of the door and the window.
  for (const s of [-1, 1]) mesh(room, bevel(0.22, 3.95, 0.56, 0.05), trim, door + s * 1.21, 1.97, WALL - 0.1); mesh(room, bevel(2.86, 0.26, 0.6, 0.06), trim, door, 3.9, WALL - 0.08);
  for (const s of [-1, 1]) { mesh(room, bevel(0.2, 2.95, 0.5, 0.05), trim, win + s * (half + 0.02), 2.9, WALL - 0.12); mesh(room, bevel(half * 2 + 0.6, 0.18, s < 0 ? 0.8 : 0.5, 0.05), trim, win, s < 0 ? 1.5 : 4.32, WALL + (s < 0 ? 0.05 : -0.1)); }
  // The corridor behind the door.
  mesh(room, new THREE.BoxGeometry(5, 5, 0.2), mat("#ffcf8a", { glow: 0.9 }), door + 0.6, 2.4, WALL - 3.6, false).userData.once = true;

  // The bed.
  mesh(room, bevel(w * 2 + 0.7, 0.42, FOOT - HEAD + 0.3, 0.06), oak, 0, 0.36, 0.05); mesh(room, bevel(w * 2 + 0.3, 0.42, FOOT - HEAD, 0.13), surface("fabric", { color: "#cfd6ee", second: "#bcc6e6", size: 0.05 }), 0, HIGH - 0.21, 0.05);
  const back = oak, slats = Math.round((w * 2) / 0.62); mesh(room, bevel(w * 2 + 0.9, 0.2, 0.3, 0.07), back, 0, 2.02, HEAD - 0.12); mesh(room, bevel(w * 2 + 0.7, 0.16, 0.2, 0.05), back, 0, 1.05, HEAD - 0.12);
  for (let i = 0; i <= slats; i++) mesh(room, bevel(0.34, 1.25, 0.09, 0.03), surface("wood", { color: "#c98d5a", size: 0.4 }), -w + (i / slats) * w * 2, 1.4, HEAD - 0.12);
  mesh(room, bevel(w * 2 + 0.8, 0.5, 0.2, 0.07), back, 0, 0.72, FOOT + 0.12);
  for (const s of [-1, 1]) for (const z of [HEAD - 0.12, FOOT + 0.12]) { const up = z < 0 ? 2.35 : 1.15; mesh(room, puck(0.17, up, 0.04, 14), back, s * (w + 0.42), up / 2, z); put(room, G.ball, mat("#f2c65a", { rough: 0.3 }), s * (w + 0.42), up + 0.14, z, 0.19); }

  // Next to it: drawers with a night lamp, a shelf, and all the toys.
  model(room, "nightstand", [], w + 1.55, 0, -1.9);
  mesh(room, puck(0.29, 0.58, 0.02, 20, 0.5), mat("#ffa45a", { glow: 1.5 }), w + 1.55, 1.7, -1.95, false);
  const sx0 = door + 1.75, sx1 = win - half - 0.55, sw = Math.max(1.5, Math.min(3.4, sx1 - sx0)), sx = (sx0 + sx1) / 2;
  mesh(room, bevel(sw, 0.1, 0.5, 0.03), oak, sx, 2.75, WALL + 0.28); const books = ["#d9493f", "#f0b03f", "#2f8f8c", "#e07a9a", "#5f7fd0", "#6aa86a"];
  for (let i = 0; i < Math.floor(sw * 3.2); i++) { const h = 0.36 + rnd() * 0.16; mesh(room, bevel(0.1, h, 0.32, 0.015), mat(books[i % 6]), sx - sw / 2 + 0.15 + i * 0.125, 2.8 + h / 2, WALL + 0.26).rotation.z = i % 7 === 6 ? 0.16 : 0; }
  teddy(room, sx + sw / 2 - 0.32, 2.8, WALL + 0.32, 0.5, 0.2, "#d8b48a");
  // Drawings on the wall
  const art = drawn(256, (c, s) => { c.fillStyle = "#fff8e8"; c.fillRect(0, 0, s, s); c.fillStyle = "#6cc3f0"; c.fillRect(10, 10, s - 20, 90); c.fillStyle = "#6fbf5f"; c.fillRect(10, 180, s - 20, 66); c.fillStyle = "#ffc93a"; c.beginPath(); c.arc(205, 50, 26, 0, 7); c.fill(); c.fillStyle = "#e85a4a"; c.fillRect(60, 110, 90, 84); c.beginPath(); c.moveTo(48, 112); c.lineTo(105, 62); c.lineTo(162, 112); c.fillStyle = "#8a4a3a"; c.fill(); c.fillStyle = "#fff"; c.fillRect(76, 128, 24, 24); c.fillStyle = "#3a5fa8"; c.fillRect(116, 142, 24, 52); });
  const paperMat = new THREE.MeshStandardMaterial({ map: art, roughness: 0.9 }); for (const [x, y, t] of [[door + 1.9, 2.05, 0.06], [win + half + 0.95, 2.6, -0.08], [win + half + 2, 2.3, 0.05]]) { const p = put(room, G.box, paperMat, x, y, WALL + 0.03, [0.62, 0.62, 0.02], false); p.rotation.z = t; }
  room.userData.art = () => { art.dispose(); paperMat.dispose(); };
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
  return { door, window: win, wide: half };
}

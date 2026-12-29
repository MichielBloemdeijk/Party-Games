import * as THREE from "three";
import { bevel, puck } from "../../../core/client/surface.ts";
import { G, mat, put } from "./shapes.ts";

/** The floor, drawn once for every ride: rubber with studs, a light path from the back to the wheel, and yellow lines that nobody respects. `seats` are the wheels, along and across. */
export function floorPicture(long: number, wide: number, seats: readonly (readonly [number, number])[]): THREE.CanvasTexture {
  const k = 1280 / long, c = document.createElement("canvas"), g = c.getContext("2d")!; c.width = 1280; c.height = Math.round(wide * k); const X = (x: number) => (x + long / 2) * k, Y = (y: number) => (y + wide / 2) * k, W = c.width, H = c.height;
  g.fillStyle = "#7f9bb0"; g.fillRect(0, 0, W, H);
  // Studs, like in every bus since 1960
  const dot = 0.2 * k; for (let i = 0, y = dot / 2; y < H; y += dot, i++) for (let x = i % 2 ? dot / 2 : 0; x < W; x += dot) { g.fillStyle = "#6d889e"; g.beginPath(); g.arc(x + 1, y + 1.4, dot * 0.24, 0, 7); g.fill(); g.fillStyle = "#93aec1"; g.beginPath(); g.arc(x, y, dot * 0.2, 0, 7); g.fill(); }
  // The path in the middle
  const p = 0.86; g.fillStyle = "#c4d2d6"; g.fillRect(0, Y(-p), W, 2 * p * k); g.fillStyle = "#b3c4ca"; for (let y = Y(-p) + 5; y < Y(p); y += 0.13 * k) g.fillRect(0, y, W, 1.6);
  g.fillStyle = "#ffc93d"; for (const s of [-1, 1]) g.fillRect(0, Y(s * p) - 0.045 * k, W, 0.09 * k);
  // Worn where everybody runs
  for (let i = 0; i < 26; i++) { const x = (Math.sin(i * 37.7) * 0.5 + 0.5) * W, y = Y(Math.sin(i * 12.3) * p * 0.8), r = (0.3 + (i % 5) * 0.12) * k, f = g.createRadialGradient(x, y, 0, x, y, r); f.addColorStop(0, "#8fa3ad55"); f.addColorStop(1, "#8fa3ad00"); g.fillStyle = f; g.fillRect(x - r, y - r, 2 * r, 2 * r); }
  // Around the wheel: keep out. Of course.
  for (const [x, y] of seats) {
    g.save(); g.beginPath(); g.arc(X(x), Y(y), 1.62 * k, 0, 7); g.clip(); g.fillStyle = "#ffc93d"; g.fillRect(X(x) - 2 * k, Y(y) - 2 * k, 4 * k, 4 * k); g.fillStyle = "#33384a"; g.lineWidth = 0.2 * k; g.strokeStyle = "#33384a"; for (let i = -20; i < 20; i++) { g.beginPath(); g.moveTo(X(x) + i * 0.4 * k, Y(y) - 2 * k); g.lineTo(X(x) + (i * 0.4 + 2) * k, Y(y) + 2 * k); g.stroke(); } g.restore();
    g.fillStyle = "#c4d2d6"; g.beginPath(); g.arc(X(x), Y(y), 1.42 * k, 0, 7); g.fill();
  }
  // Letters on the floor
  g.fillStyle = "#6b8296"; g.textAlign = "center"; g.textBaseline = "middle"; g.font = `900 ${0.5 * k}px system-ui, sans-serif`; g.save(); g.translate(X(seats.length > 1 ? 0 : -long * 0.2), Y(0)); g.fillText("HOLD ON", 0, 2); g.restore();
  const shade = g.createLinearGradient(0, 0, 0, H); shade.addColorStop(0, "#1d284838"); shade.addColorStop(0.14, "#1d284800"); shade.addColorStop(0.9, "#1d284800"); shade.addColorStop(1, "#1d284824"); g.fillStyle = shade; g.fillRect(0, 0, W, H);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}

/** Everything along the far side: a row of seats, windows without glass, and a rack with what people brought. It lies next to the floor, so nobody ever stands in it, and it flies off with the wall. */
export function farSide(to: THREE.Object3D, long: number, z: number): void {
  const red = mat("#d2413a", { rough: 0.32 }), cream = mat("#f6e8c8", { rough: 0.4 }), chrome = mat("#d3d6e2", { metal: 0.8, rough: 0.22 }), dark = mat("#2b2f42"), plush = [mat("#2a9d8f"), mat("#e9843a")], piping = mat("#ffe2a6"), hx = long / 2, D = 0.86;
  put(to, bevel(long + 0.1, 0.3, D, 0.08), red, 0, -0.16, z - D / 2); put(to, bevel(long - 0.05, 0.04, D - 0.04, 0.02), dark, 0, 0.01, z - D / 2); put(to, bevel(long + 0.1, 0.72, 0.12, 0.05), red, 0, 0.36, z - D); put(to, bevel(long + 0.14, 0.1, 0.2, 0.04), cream, 0, 0.74, z - D);
  const n = Math.floor((long - 2.9) / 0.95), from = -hx + 0.75; for (let i = 0; i < n; i++) {
    const x = from + i * 0.95, m = plush[i % 2]; put(to, bevel(0.86, 0.2, 0.56, 0.09), m, x, 0.42, z - 0.4); put(to, bevel(0.86, 0.66, 0.16, 0.08), m, x, 0.78, z - 0.68); put(to, bevel(0.5, 0.05, 0.3, 0.02), piping, x, 0.52, z - 0.4, 1, false); put(to, bevel(0.6, 0.1, 0.12, 0.04), piping, x, 1.1, z - 0.68, 1, false); put(to, G.box, chrome, x, 0.17, z - 0.4, [0.08, 0.34, 0.3], false);
  }
  // The machine that never gives change
  const mx = hx - 1.35; put(to, bevel(0.72, 1.5, 0.6, 0.1), mat("#ffb52e", { rough: 0.4 }), mx, 0.76, z - 0.45); put(to, bevel(0.76, 0.16, 0.64, 0.05), red, mx, 1.54, z - 0.45); put(to, bevel(0.5, 0.34, 0.06, 0.02), mat("#7fe8ff", { glow: 0.7 }), mx, 1.16, z - 0.14, 1, false); put(to, bevel(0.34, 0.07, 0.06, 0.02), dark, mx, 0.8, z - 0.14, 1, false); put(to, bevel(0.22, 0.34, 0.02, 0.01), mat("#fff6dd"), mx + 0.02, 0.66, z - 0.09, 1, false).rotation.x = -0.35; for (let i = 0; i < 3; i++) put(to, G.ball, mat(["#ff5a4f", "#4fd18b", "#4f8bff"][i], { glow: 0.4 }), mx - 0.16 + i * 0.16, 0.96, z - 0.13, 0.05, false);
  // The bags of people who got off a bit early, on a rack
  const y = 1.72, posts = Math.max(3, Math.round(long / 3.4)); for (let i = 0; i <= posts; i++) { const x = -hx + 0.2 + (i * (long - 2.3)) / posts; put(to, G.tube, chrome, x, 1.2, z - D + 0.06, [0.04, 1.15, 0.04]); } for (const d of [0.12, 0.34, 0.56]) put(to, G.tube, chrome, -0.92, y, z - D + d, [0.025, long - 2.4, 0.025]).rotation.z = Math.PI / 2;
  const colors = ["#ef6f9a", "#5aa9e6", "#ffcf4a", "#8bd17c", "#c08cf0", "#ff8a4a"], many = Math.floor((long - 3) / 1.5); for (let i = 0; i < many; i++) { const x = -hx + 0.9 + i * 1.5 + Math.sin(i * 5) * 0.25, m = mat(colors[(i * 5 + 2) % 6]); if (i % 3 === 2) { put(to, puck(0.24, 0.62, 0.08, 18), m, x, y + 0.27, z - D + 0.34).rotation.z = Math.PI / 2; put(to, puck(0.25, 0.07, 0.02, 18), dark, x + 0.15, y + 0.27, z - D + 0.34, 1, false).rotation.z = Math.PI / 2; } else { const h = 0.36 + (i % 2) * 0.12; put(to, bevel(0.72, h, 0.46, 0.09), m, x, y + h / 2 + 0.02, z - D + 0.34); put(to, bevel(0.08, h + 0.02, 0.48, 0.02), piping, x - 0.2, y + h / 2 + 0.02, z - D + 0.34, 1, false); put(to, bevel(0.24, 0.06, 0.08, 0.02), dark, x, y + h + 0.05, z - D + 0.34, 1, false); } }
}

/** Where the bus goes, in lamps. It also says what is different in this ride, and who should be ashamed. */
export class Sign {
  readonly obj = new THREE.Group(); private c = document.createElement("canvas"); private map: THREE.CanvasTexture; private text = ""; private face: THREE.Mesh; private turn = 0; private next = ""; private color = "";
  constructor() {
    this.c.width = 1024; this.c.height = 176; this.map = new THREE.CanvasTexture(this.c); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 4;
    const body = new THREE.Group(); put(body, bevel(4.3, 0.86, 0.22, 0.09), mat("#221f2e", { rough: 0.5 }), 0, 0, 0); put(body, bevel(4.4, 0.1, 0.28, 0.04), mat("#d2413a", { rough: 0.32 }), 0, 0.45, 0); put(body, bevel(4.4, 0.1, 0.28, 0.04), mat("#d2413a", { rough: 0.32 }), 0, -0.45, 0);
    this.face = put(body, new THREE.PlaneGeometry(4.06, 0.7), new THREE.MeshBasicMaterial({ map: this.map, color: new THREE.Color(1.5, 1.5, 1.5) }), 0, 0, 0.118, 1, false); this.obj.add(body); this.obj.userData.hero = true;
    // It stands on two posts, straight up while the sign itself looks down at you.
    const posts = new THREE.Group(); for (const x of [-1.7, 1.7]) put(posts, G.tube, mat("#d3d6e2", { metal: 0.8, rough: 0.22 }), x, -1.35, -0.12, [0.05, 2.7, 0.05]); posts.rotation.x = 0.5; this.obj.add(posts);
  }
  say(text: string, color = "#ffb63c"): void { if (text === this.next && color === this.color) return; this.next = text; this.color = color; this.turn = 0.001; }
  update(dt: number): void {
    if (!this.turn) return; this.turn += dt * 5; const body = this.obj.children[0];
    if (this.turn >= 1 && this.text !== this.next + this.color) { this.text = this.next + this.color; this.draw(); }
    body.rotation.x = this.turn < 1 ? this.turn * 1.5 : -Math.max(0, 2 - this.turn) * 1.5; if (this.turn >= 2) { this.turn = 0; body.rotation.x = 0; }
  }
  private draw(): void {
    const g = this.c.getContext("2d")!, w = this.c.width, h = this.c.height; g.fillStyle = "#15131f"; g.fillRect(0, 0, w, h); g.textAlign = "center"; g.textBaseline = "middle"; let px = 138; do g.font = `900 ${px}px system-ui, sans-serif`; while (g.measureText(this.next).width > w * 0.94 && (px -= 6) > 30);
    g.fillStyle = this.color; g.fillText(this.next, w / 2, h / 2 + 6); g.fillStyle = "#15131f"; for (let x = 0; x < w; x += 8) g.fillRect(x, 0, 2, h); for (let y = 0; y < h; y += 8) g.fillRect(0, y, w, 2); this.map.needsUpdate = true; (this.face.material as THREE.MeshBasicMaterial).map = this.map;
  }
}

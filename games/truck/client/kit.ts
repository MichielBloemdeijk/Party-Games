import * as THREE from "three";
import { solid, software } from "../../../core/client/device.ts";
import type { Country } from "../country.ts";
import { clears } from "./clear.ts";

// Everything in the country that stands still is made of flat shapes with one picture on them: walls, windows, roof tiles and all signs.
// That way a whole town costs one draw call, also with Low graphics. x is ahead, y is up and z is to the right.

/** A phone gets a picture of half the size. */
const small = software || matchMedia("(pointer: coarse)").matches;
const W = 2048, H = 2816, K = small ? 0.5 : 1, FONT = "Party, 'Arial Black', system-ui, sans-serif";
type Cell = [x: number, y: number, w: number, h: number];
type Pen = CanvasRenderingContext2D;
export type Wall = "plaster" | "timber" | "brick" | "planks";
const WALLS: Wall[] = ["plaster", "timber", "brick", "planks"];
/** What one piece of a wall, 5 by 2.8 metres, can have in it. */
const PIECES = ["lit", "dark", "half", "shop", "door", "gate", "blank", "cat"] as const;
export type Piece = (typeof PIECES)[number];

/** What a sign says: an arrow, a colour and a name for each place. `turn` is where it goes, in radians to the right. */
export interface SignRow { name: string; color: string; turn: number }
/** Things that people along the road find worth a billboard. */
const ADS: [big: string, small: string, back: string, ink: string][] = [
  ["SOUP", "It is wet. It is warm. It is soup", "#e4572e", "#fff3d6"], ["KNEES ZOO", "Now with 40% more knees", "#2c8c74", "#fff3d6"],
  ["THIN AIR INN", "Breathing costs extra", "#3d5a98", "#ffffff"], ["BIGGER HATS", "Your hat is too small", "#f2b632", "#3a2140"],
  ["DO NOT READ", "Watch the road", "#1d1b2c", "#ffd23f"], ["LOST: GIRAFFE", "Tall. Yellow. Says nothing", "#fff1cf", "#3a2140"],
  ["JELLY", "The brick that wobbles", "#e85d94", "#ffffff"], ["PIANO BRAKES", "Coming soon. Probably", "#26222e", "#f3efe4"],
];
export const ADS_MANY = ADS.length;

/** One big picture with everything that has to be on something, and a second one that says what gives light. */
export class Atlas {
  readonly look: THREE.Material;
  private cells = new Map<string, Cell>();
  private map: THREE.CanvasTexture; private lit: THREE.CanvasTexture;
  constructor(C: Country, colors: (n: number) => string, signs: SignRow[][]) {
    const a = document.createElement("canvas"), b = document.createElement("canvas");
    a.width = W * K; a.height = H * K; b.width = (W * K) / 2; b.height = (H * K) / 2;
    const g = a.getContext("2d")!, l = b.getContext("2d")!;
    g.scale(K, K); l.scale(K / 2, K / 2); g.fillStyle = "#ffffff"; g.fillRect(0, 0, W, H); l.fillStyle = "#000000"; l.fillRect(0, 0, W, H);
    this.put("plain", [0, 0, 64, 64]);
    ["#ffdca0", "#ffffff", "#ff3a2c", "#58ff8a", "#6cc6ff", "#ff9a3c", "#ff7ac0", "#ffe14a"].forEach((c, i) => { const x = 64 + i * 64; this.put(["warm", "white", "red", "green", "blue", "amber", "pink", "yellow"][i], [x, 0, 64, 64]); g.fillStyle = l.fillStyle = c; g.fillRect(x, 0, 64, 64); l.fillRect(x, 0, 64, 64); });
    WALLS.forEach((w, j) => PIECES.forEach((p, i) => { const c: Cell = [i * 256, 64 + j * 128, 256, 128]; this.put(`${w}-${p}`, c); wall(g, l, c, w, p); }));
    const big: [string, (g: Pen, l: Pen, c: Cell) => void][] = [["tiles", tiles], ["corrugated", ribs], ["gate", gate], ["awning", stripes], ["straw", straw], ["glass", glass], ["hazard", hazard], ["stone", stones]];
    big.forEach(([name, draw], i) => { const c: Cell = [i * 256, 576, 256, 256]; this.put(name, c); draw(g, l, c); });
    for (const d of C.depots) { const c: Cell = [(d.n % 4) * 512, 832 + Math.floor(d.n / 4) * 128, 512, 128]; this.put(`yard${d.n}`, c); yard(g, l, c, d.name, colors(d.n)); }
    { const c: Cell = [1536, 960, 512, 128], [x, y, w, h] = c; this.put("back", c); g.fillStyle = "#a7a6b4"; g.fillRect(x, y, w, h); g.fillStyle = "#8d8b9c"; for (const q of [22, 98]) g.fillRect(x, y + q, w, 9); g.save(); g.translate(x + w / 2, y + 66); g.scale(1, 0.5); write(g, "THIS IS", 0, -30, 58, w, "#5e5b6e"); write(g, "THE BACK", 0, 34, 58, w, "#5e5b6e"); g.restore(); }
    ADS.forEach((ad, i) => { const c: Cell = [(i % 4) * 512, 1088 + Math.floor(i / 4) * 256, 512, 256]; this.put(`ad${i}`, c); advert(g, l, c, ad); });
    signs.slice(0, 30).forEach((rows, i) => { const c: Cell = [(i % 5) * 384, 1600 + Math.floor(i / 5) * 192, 384, 192]; this.put(`sign${i}`, c); pointer(g, l, c, rows); });
    this.map = new THREE.CanvasTexture(a); this.map.colorSpace = THREE.SRGBColorSpace; this.map.anisotropy = 8;
    this.lit = new THREE.CanvasTexture(b); this.lit.colorSpace = THREE.SRGBColorSpace; this.lit.anisotropy = 4;
    this.look = clears(solid({ map: this.map, emissiveMap: this.lit, emissive: "#ffffff", emissiveIntensity: 1, vertexColors: true, roughness: 0.82 }));
  }
  /** How bright windows and lamps are. */
  set glow(k: number) { (this.look as THREE.MeshStandardMaterial).emissiveIntensity = k; }
  has(name: string): boolean { return this.cells.has(name); }
  private put(name: string, c: Cell): void { this.cells.set(name, c); }
  /** Left, right, low and high on the picture. Plain colours are one point, so nothing leaks in from far away. */
  uv(name: string): [number, number, number, number] {
    const [x, y, w, h] = this.cells.get(name) ?? this.cells.get("plain")!, in_ = w === 64 ? 32 : 3;
    return [(x + in_) / W, (x + w - in_) / W, 1 - (y + h - in_) / H, 1 - (y + in_) / H];
  }
  dispose(): void { this.map.dispose(); this.lit.dispose(); this.look.dispose(); }
}

// ---------------------------------------------------------------- drawing the picture

const noise = (n: number) => { const v = Math.sin(n * 127.1) * 43758.5453; return v - Math.floor(v); };
function wall(g: Pen, l: Pen, [x, y, w, h]: Cell, kind: Wall, piece: Piece): void {
  g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.translate(x, y); l.save(); l.beginPath(); l.rect(x, y, w, h); l.clip(); l.translate(x, y);
  if (kind === "brick") { g.fillStyle = "#f4e4dc"; g.fillRect(0, 0, w, h); for (let r = 0; r < 16; r++) for (let i = -1; i < 11; i++) { g.fillStyle = `rgba(${120 + noise(r * 31 + i) * 70},70,60,${0.18 + noise(r * 7 + i * 3) * 0.2})`; g.fillRect(i * 26 + (r % 2) * 13 + 1, r * 8 + 1, 24, 6); } }
  else if (kind === "planks") for (let i = 0; i < 16; i++) { g.fillStyle = `rgb(${225 - noise(i) * 38},${215 - noise(i) * 40},${205 - noise(i) * 40})`; g.fillRect(0, i * 8, w, 7); g.fillStyle = "rgba(60,35,35,.45)"; g.fillRect(0, i * 8 + 7, w, 1.5); }
  else { g.fillStyle = "#ffffff"; g.fillRect(0, 0, w, h); for (let i = 0; i < 26; i++) { g.fillStyle = `rgba(110,80,90,${0.03 + noise(i * 5) * 0.05})`; g.beginPath(); g.ellipse(noise(i) * w, noise(i + 40) * h, 10 + noise(i + 9) * 34, 5 + noise(i + 3) * 14, 0, 0, 7); g.fill(); } }
  if (kind === "timber") {
    g.strokeStyle = "#6a4238"; g.lineWidth = 9; g.beginPath(); g.moveTo(0, 4); g.lineTo(w, 4); g.moveTo(0, h - 3); g.lineTo(w, h - 3); g.moveTo(2, 0); g.lineTo(2, h); g.moveTo(w / 2, 0); g.lineTo(w / 2, h); g.moveTo(w - 2, 0); g.lineTo(w - 2, h); g.stroke();
    if (piece !== "shop" && piece !== "gate") { g.lineWidth = 7; g.beginPath(); g.moveTo(4, h - 4); g.lineTo(32, 8); g.moveTo(w - 4, h - 4); g.lineTo(w - 32, 8); g.stroke(); }
  }
  const shade = g.createLinearGradient(0, 0, 0, 26); shade.addColorStop(0, "rgba(50,20,50,.32)"); shade.addColorStop(1, "rgba(50,20,50,0)"); g.fillStyle = shade; g.fillRect(0, 0, w, 26);
  const light = (px: number, py: number, pw: number, ph: number, on: boolean, who = "") => {
    g.fillStyle = kind === "planks" ? "#fff8e6" : "#ffffff"; g.fillRect(px - 6, py - 6, pw + 12, ph + 12); g.fillStyle = "rgba(60,30,50,.4)"; g.fillRect(px - 8, py + ph + 6, pw + 16, 4);
    const s = g.createLinearGradient(px, py, px + pw * 0.6, py + ph); s.addColorStop(0, on ? "#ffe6a6" : "#7d95ba"); s.addColorStop(1, on ? "#f0a85a" : "#28365a"); g.fillStyle = s; g.fillRect(px, py, pw, ph);
    if (on) { const t = l.createLinearGradient(px, py, px, py + ph); t.addColorStop(0, "#ffd68a"); t.addColorStop(1, "#ff9a40"); l.fillStyle = t; l.fillRect(px, py, pw, ph); }
    for (const p of on ? [g, l] : [g]) {
      p.fillStyle = p === l ? "#5a2a14" : "rgba(120,60,50,.75)";
      if (on && who === "") { p.beginPath(); p.moveTo(px, py); p.quadraticCurveTo(px + pw * 0.34, py + ph * 0.4, px, py + ph); p.moveTo(px + pw, py); p.quadraticCurveTo(px + pw * 0.66, py + ph * 0.4, px + pw, py + ph); p.fill(); }
      p.fillStyle = p === l ? "#000" : "#3a2236";
      if (who === "cat") { const x = px + 13, y = py + ph; p.beginPath(); p.ellipse(x, y - 4, 11, 12, 0, 0, 7); p.fill(); p.beginPath(); p.ellipse(x, y - 21, 10, 8, 0, 0, 7); p.fill(); p.beginPath(); p.moveTo(x - 10, y - 20); p.lineTo(x - 10, y - 35); p.lineTo(x - 1, y - 27); p.lineTo(x + 1, y - 27); p.lineTo(x + 10, y - 35); p.lineTo(x + 10, y - 20); p.fill(); p.strokeStyle = p.fillStyle; p.lineWidth = 4; p.lineCap = "round"; p.beginPath(); p.moveTo(x + 9, y - 3); p.quadraticCurveTo(x + 26, y - 4, x + 25, y - 22); p.stroke(); }
      if (who === "man") { p.beginPath(); p.ellipse(px + 13, py + ph + 4, 13, 18, 0, 0, 7); p.fill(); p.beginPath(); p.ellipse(px + 13, py + ph - 24, 8, 9, 0, 0, 7); p.fill(); }
      p.fillStyle = p === l ? "#000" : "#ffffff"; p.fillRect(px + pw / 2 - 1.5, py, 3, ph); p.fillRect(px, py + ph * 0.38, pw, 3);
    }
  };
  const box = (px: number) => { g.fillStyle = "#7c4a3a"; g.fillRect(px - 8, 92, 64, 9); for (let i = 0; i < 9; i++) { g.fillStyle = ["#e4574f", "#ffd35a", "#ff8fb4", "#5f9a54"][i % 4]; g.beginPath(); g.arc(px - 4 + i * 7, 89 - noise(i) * 5, 5, 0, 7); g.fill(); } };
  if (piece === "lit") { light(40, 30, 48, 58, true); light(168, 30, 48, 58, true); box(40); }
  if (piece === "dark") { light(40, 30, 48, 58, false); light(168, 30, 48, 58, false); }
  if (piece === "half") { light(40, 30, 48, 58, false); light(168, 30, 48, 58, true, "man"); box(168); }
  if (piece === "cat") { light(40, 30, 48, 58, true, "cat"); light(168, 30, 48, 58, false); }
  if (piece === "shop") { light(20, 34, 216, 74, true, "x"); for (let i = 0; i < 12; i++) { const c = ["#d9513c", "#f1c13f", "#6aa84f", "#e87aa8", "#5b86c9"][i % 5], q = 30 + i * 17; g.fillStyle = c; g.beginPath(); g.arc(q, 98, 8, 0, 7); g.fill(); l.fillStyle = "#6a3a12"; l.beginPath(); l.arc(q, 98, 8, 0, 7); l.fill(); } }
  if (piece === "door") { g.fillStyle = "#ffffff"; g.fillRect(36, 18, 56, 110); g.fillStyle = "#6c3b34"; g.fillRect(42, 24, 44, 104); g.fillStyle = "#8d5444"; g.fillRect(48, 62, 32, 24); g.fillRect(48, 92, 32, 28); g.fillStyle = "#ffe0a0"; g.fillRect(48, 32, 32, 22); l.fillStyle = "#ffb45a"; l.fillRect(48, 32, 32, 22); g.fillStyle = "#ffd35a"; g.fillRect(78, 80, 5, 5); light(168, 30, 48, 58, true, "cat"); }
  if (piece === "gate") { g.fillStyle = "#ffffff"; g.fillRect(40, 14, 176, 114); g.fillStyle = "#b9b2ad"; g.fillRect(48, 22, 160, 106); g.fillStyle = "rgba(50,40,60,.4)"; for (let i = 0; i < 9; i++) g.fillRect(48, 32 + i * 11, 160, 2.5); }
  g.restore(); l.restore();
}
function tiles(g: Pen, _l: Pen, [x, y, w]: Cell): void {
  for (let r = 0; r < 16; r++) for (let i = -1; i < 17; i++) { const v = 205 + noise(r * 17 + i * 3) * 50; g.fillStyle = `rgb(${v},${v},${v})`; const px = x + i * 16 + (r % 2) * 8, a = Math.max(x, px), b = Math.min(x + w, px + 15); if (b > a) g.fillRect(a, y + r * 16, b - a, 16); g.fillStyle = "rgba(40,20,40,.42)"; if (b > a) g.fillRect(a, y + r * 16 + 13, b - a, 3); }
}
function ribs(g: Pen, _l: Pen, [x, y, w, h]: Cell): void { for (let i = 0; i < 16; i++) { const s = g.createLinearGradient(x + i * 16, 0, x + i * 16 + 16, 0); s.addColorStop(0, "#c2c0c8"); s.addColorStop(0.4, "#ffffff"); s.addColorStop(1, "#a9a6b2"); g.fillStyle = s; g.fillRect(x + i * 16, y, 16, h); } g.fillStyle = "rgba(70,40,50,.12)"; for (let i = 0; i < 14; i++) g.fillRect(x + noise(i) * w, y + noise(i + 5) * h * 0.4, 5, h * 0.5); }
function gate(g: Pen, l: Pen, [x, y, w, h]: Cell): void {
  g.fillStyle = "#2f2c3a"; g.fillRect(x, y, w, h); g.fillStyle = "#e6e3e8"; g.fillRect(x + 22, y + 26, w - 44, h - 26);
  for (let i = 0; i < 11; i++) { g.fillStyle = i % 2 ? "#cfccd6" : "#efedf2"; g.fillRect(x + 22, y + 26 + i * 21, w - 44, 21); g.fillStyle = "rgba(60,50,80,.35)"; g.fillRect(x + 22, y + 44 + i * 21, w - 44, 3); }
  g.fillStyle = l.fillStyle = "#ffe2a4"; for (const c of [g, l]) for (let i = 0; i < 4; i++) c.fillRect(x + 40 + i * 47, y + 72, 34, 18);
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "#23202b" : "#ffd23f"; g.fillRect(x + 4, y + i * 22, 14, 22); g.fillRect(x + w - 18, y + i * 22, 14, 22); }
}
function stripes(g: Pen, _l: Pen, [x, y, w, h]: Cell): void { for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? "#ffffff" : "#e2604f"; g.fillRect(x + (i * w) / 8, y, w / 8, h); } g.fillStyle = "rgba(60,20,40,.2)"; g.fillRect(x, y + h - 26, w, 26); }
function straw(g: Pen, _l: Pen, [x, y, w, h]: Cell): void { g.fillStyle = "#e9c878"; g.fillRect(x, y, w, h); for (let i = 0; i < 420; i++) { g.strokeStyle = `rgba(${noise(i) > 0.5 ? "130,85,30" : "255,235,160"},.4)`; g.lineWidth = 2; const px = x + noise(i * 3) * w, py = y + noise(i * 7 + 1) * h; g.beginPath(); g.moveTo(px, py); g.lineTo(Math.min(x + w, px + 6 + noise(i + 2) * 22), py + (noise(i + 8) - 0.5) * 8); g.stroke(); } }
function glass(g: Pen, l: Pen, [x, y, w, h]: Cell): void { g.fillStyle = "#3b3a4c"; g.fillRect(x, y, w, h); for (let i = 0; i < 4; i++) for (let j = 0; j < 3; j++) { const on = noise(i * 7 + j * 13) > 0.35; g.fillStyle = on ? "#ffdf9a" : "#7c98bd"; g.fillRect(x + 6 + i * 63, y + 6 + j * 84, 55, 76); if (on) { l.fillStyle = "#ffbf66"; l.fillRect(x + 6 + i * 63, y + 6 + j * 84, 55, 76); } } }
function hazard(g: Pen, _l: Pen, [x, y, w, h]: Cell): void { g.save(); g.beginPath(); g.rect(x, y, w, h); g.clip(); g.fillStyle = "#ffd23f"; g.fillRect(x, y, w, h); g.fillStyle = "#23202b"; for (let i = -4; i < 8; i++) { g.beginPath(); g.moveTo(x + i * 64, y + h); g.lineTo(x + i * 64 + 32, y + h); g.lineTo(x + i * 64 + 32 + h, y); g.lineTo(x + i * 64 + h, y); g.fill(); } g.restore(); }
function stones(g: Pen, _l: Pen, [x, y, w, h]: Cell): void { g.fillStyle = "#a49c98"; g.fillRect(x, y, w, h); for (let r = 0; r < 8; r++) for (let i = 0; i < 5; i++) { const v = 200 + noise(r * 9 + i) * 55, px = x + i * 52 + (r % 2) * 22, pw = Math.min(46, x + w - px - 2); g.fillStyle = `rgb(${v},${v - 6},${v - 12})`; if (pw > 0) g.fillRect(px + 2, y + r * 32 + 2, pw, 27); } }
function write(p: Pen, t: string, x: number, y: number, size: number, most: number, color: string): void { p.font = `900 ${size}px ${FONT}`; p.textAlign = "center"; p.textBaseline = "middle"; p.fillStyle = color; p.fillText(t, x, y, most); }
function yard(g: Pen, l: Pen, [x, y, w, h]: Cell, name: string, color: string): void {
  g.fillStyle = color; g.fillRect(x, y, w, h); g.fillStyle = "#17142a"; g.fillRect(x + 8, y + 8, w - 16, h - 16); write(g, name.toUpperCase(), x + w / 2, y + h / 2 + 3, 66, w - 56, "#ffffff");
  l.fillStyle = color; l.fillRect(x, y, w, h); l.fillStyle = "#000"; l.fillRect(x + 8, y + 8, w - 16, h - 16); write(l, name.toUpperCase(), x + w / 2, y + h / 2 + 3, 66, w - 56, "#fff2da");
}
function advert(g: Pen, l: Pen, [x, y, w, h]: Cell, [big, more, back, ink]: (typeof ADS)[number]): void {
  g.fillStyle = back; g.fillRect(x, y, w, h); g.fillStyle = "rgba(255,255,255,.12)"; g.beginPath(); g.arc(x + w * 0.82, y + h * 0.25, 150, 0, 7); g.save(); g.clip(); g.fillRect(x, y, w, h); g.restore();
  g.strokeStyle = ink; g.lineWidth = 8; g.strokeRect(x + 12, y + 12, w - 24, h - 24); write(g, big, x + w / 2, y + h * 0.42, 92, w - 60, ink); write(g, more, x + w / 2, y + h * 0.76, 34, w - 70, ink);
  l.globalAlpha = 0.4; l.drawImage(g.canvas, x * K, y * K, w * K, h * K, x, y, w, h); l.globalAlpha = 1;
}
function pointer(g: Pen, l: Pen, [x, y, w, h]: Cell, rows: SignRow[]): void {
  g.fillStyle = "#f7f3e6"; g.fillRect(x, y, w, h); g.fillStyle = "#1f5c55"; g.fillRect(x + 6, y + 6, w - 12, h - 12);
  const tall = (h - 24) / Math.max(2, rows.length);
  rows.forEach((r, i) => {
    const cy = y + h / 2 + (i - (rows.length - 1) / 2) * tall, right = r.turn > 0.5, ax = right ? x + w - 36 : x + 36;
    g.save(); g.translate(ax, cy); g.rotate(Math.max(-2.2, Math.min(2.2, r.turn))); g.strokeStyle = "#ffffff"; g.lineWidth = 8; g.lineCap = g.lineJoin = "round"; g.beginPath(); g.moveTo(0, 18); g.lineTo(0, -17); g.moveTo(-14, -4); g.lineTo(0, -19); g.lineTo(14, -4); g.stroke(); g.restore();
    g.fillStyle = r.color; g.beginPath(); g.arc(right ? x + 34 : x + 80, cy, 14, 0, 7); g.fill(); g.strokeStyle = "#ffffff"; g.lineWidth = 4; g.stroke();
    g.font = `900 34px ${FONT}`; g.textAlign = "left"; g.textBaseline = "middle"; g.fillStyle = "#ffffff"; g.fillText(r.name, right ? x + 58 : x + 104, cy + 2, w - 130);
  });
  l.globalAlpha = 0.28; l.drawImage(g.canvas, x * K, y * K, w * K, h * K, x, y, w, h); l.globalAlpha = 1;
}

// ---------------------------------------------------------------- building with it

type At = [x: number, y: number, z: number];
export interface Shape { turn?: At; cell?: string; /** How many times the picture is next to each other, and above each other. */ times?: [number, number]; /** Without the side that nobody sees. */ open?: boolean; /** Darker at the foot, 0 to 1. */ foot?: number }
interface Bin { at: number[]; up: number[]; rgb: number[]; uv: number[] }
const M = new THREE.Matrix4(), T = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(), P = new THREE.Vector3(), N = new THREE.Vector3(), ONE = new THREE.Vector3(1, 1, 1), U = new THREE.Vector3(), V = new THREE.Vector3(), R = new THREE.Matrix3();

/** Puts shapes together, in pieces of the country of `cell` metres, so that what is behind you costs nothing. */
export class Kit {
  private bins = new Map<number, Bin>(); private bin!: Bin; private here = new THREE.Matrix4(); private c = new THREE.Color();
  constructor(readonly atlas: Atlas, private cell = 200) { this.go(0, 0, 0); }
  /** Everything after this stands here. `a` is where its front points. */
  go(x: number, h: number, y: number, a = 0): this {
    const k = Math.floor(y / this.cell) * 512 + Math.floor(x / this.cell);
    this.bin = this.bins.get(k) ?? { at: [], up: [], rgb: [], uv: [] }; this.bins.set(k, this.bin);
    this.here.compose(P.set(x, h, y), Q.setFromEuler(E.set(0, -a, 0)), ONE);
    return this;
  }
  /** Four corners: left low, right low, right high and left high, for whoever looks at it. */
  quad(p: At[], color: THREE.ColorRepresentation, cell = "plain", foot = 0, m: THREE.Matrix4 = this.here, times: [number, number] = [1, 1]): this {
    const b = this.bin, [l, r, lo, hi] = this.atlas.uv(cell), q = p.map((v) => P.set(...v).applyMatrix4(m).toArray());
    N.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]).cross(U.set(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2])).normalize();
    this.c.set(color);
    const nx = Math.max(1, Math.round(times[0])), ny = Math.max(1, Math.round(times[1])), mix = (i: number, a: number, z: number) => { const s = (q[0][i] * (1 - a) + q[1][i] * a) * (1 - z) + (q[3][i] * (1 - a) + q[2][i] * a) * z; return s; };
    for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) for (const [u, v] of [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]) {
      const a = (i + u) / nx, z = (j + v) / ny, dark = 1 - foot * (1 - z);
      b.at.push(mix(0, a, z), mix(1, a, z), mix(2, a, z)); b.up.push(N.x, N.y, N.z); b.rgb.push(this.c.r * dark, this.c.g * dark, this.c.b * dark); b.uv.push(l + (r - l) * u, lo + (hi - lo) * v);
    }
    return this;
  }
  tri(a: At, b: At, c: At, color: THREE.ColorRepresentation, m: THREE.Matrix4 = this.here): this {
    const o = this.bin, [l, , lo] = this.atlas.uv("plain"), q = [a, b, c].map((v) => P.set(...v).applyMatrix4(m).toArray());
    N.set(q[1][0] - q[0][0], q[1][1] - q[0][1], q[1][2] - q[0][2]).cross(U.set(q[2][0] - q[0][0], q[2][1] - q[0][1], q[2][2] - q[0][2])).normalize(); this.c.set(color);
    for (const v of q) { o.at.push(...(v as At)); o.up.push(N.x, N.y, N.z); o.rgb.push(this.c.r, this.c.g, this.c.b); o.uv.push(l, lo); }
    return this;
  }
  /** x, y and z are the middle. The picture goes on all sides, or only on the front with `front`. */
  box(color: THREE.ColorRepresentation, x: number, y: number, z: number, w: number, h: number, d: number, o: Shape = {}): this {
    const m = T.compose(P.set(x, y, z), Q.setFromEuler(E.set(...(o.turn ?? [0, 0, 0]))), ONE).premultiply(this.here).clone(), X = w / 2, Y = h / 2, Z = d / 2, c = o.cell ?? "plain", f = o.foot ?? 0, t = o.times ?? [1, 1];
    this.quad([[X, -Y, Z], [X, -Y, -Z], [X, Y, -Z], [X, Y, Z]], color, c, f, m, t); this.quad([[-X, -Y, -Z], [-X, -Y, Z], [-X, Y, Z], [-X, Y, -Z]], color, c, f, m, t);
    this.quad([[-X, -Y, Z], [X, -Y, Z], [X, Y, Z], [-X, Y, Z]], color, c, f, m, [Math.max(1, (t[0] * w) / d), t[1]]); this.quad([[X, -Y, -Z], [-X, -Y, -Z], [-X, Y, -Z], [X, Y, -Z]], color, c, f, m, [Math.max(1, (t[0] * w) / d), t[1]]);
    this.quad([[X, Y, Z], [X, Y, -Z], [-X, Y, -Z], [-X, Y, Z]], color, c === "tiles" || c === "straw" || c === "awning" ? c : "plain", 0, m, t);
    if (!o.open) this.quad([[-X, -Y, Z], [-X, -Y, -Z], [X, -Y, -Z], [X, -Y, Z]], color, "plain", 0, m);
    return this;
  }
  /** Any shape, in one colour. */
  add(g: THREE.BufferGeometry, color: THREE.ColorRepresentation, at: At = [0, 0, 0], turn: At = [0, 0, 0], size: At = [1, 1, 1], cell = "plain"): this {
    const m = M.compose(P.set(...at), Q.setFromEuler(E.set(...turn)), U.set(...size)).premultiply(this.here), n = R.getNormalMatrix(m), p = g.getAttribute("position"), r = g.getAttribute("normal"), b = this.bin, [l, rr, lo, hi] = this.atlas.uv(cell), t = g.getAttribute("uv");
    this.c.set(color);
    const many = g.index ? g.index.count : p.count;
    for (let k = 0; k < many; k++) { const i = g.index ? g.index.getX(k) : k; V.fromBufferAttribute(p, i).applyMatrix4(m); b.at.push(V.x, V.y, V.z); V.fromBufferAttribute(r, i).applyMatrix3(n).normalize(); b.up.push(V.x, V.y, V.z); b.rgb.push(this.c.r, this.c.g, this.c.b); b.uv.push(cell === "plain" || !t ? l : l + (rr - l) * t.getX(i), cell === "plain" || !t ? lo : lo + (hi - lo) * t.getY(i)); }
    g.dispose();
    return this;
  }
  /** Stands along y, lies along x, or goes across along z. */
  tube(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, long: number, o: { way?: "x" | "y" | "z"; sides?: number; top?: number; cell?: string; open?: boolean } = {}): this { return this.add(new THREE.CylinderGeometry(o.top ?? r, r, long, o.sides ?? 8, 1, o.open), color, [x, y, z], o.way === "x" ? [0, 0, -Math.PI / 2] : o.way === "z" ? [Math.PI / 2, 0, 0] : [0, 0, 0], [1, 1, 1], o.cell); }
  ball(color: THREE.ColorRepresentation, x: number, y: number, z: number, r: number, size: At = [1, 1, 1], fine = 8): this { return this.add(new THREE.SphereGeometry(r, fine, Math.ceil(fine * 0.7)), color, [x, y, z], [0, 0, 0], size); }
  /** One shape for each piece of the country. */
  make(): THREE.BufferGeometry[] {
    const out: THREE.BufferGeometry[] = [];
    for (const b of this.bins.values()) {
      if (!b.at.length) continue;
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(b.at, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(b.up, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(b.rgb, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(b.uv, 2));
      g.computeBoundingSphere(); out.push(g);
    }
    this.bins.clear(); this.go(0, 0, 0);
    return out;
  }
}

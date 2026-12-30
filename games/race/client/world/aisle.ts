import type * as THREE from "three";
import { software } from "../../../../core/client/device.ts";
import type { Track } from "../../track.ts";
import { Goods, swaying, wisps, type Band, type Wisp } from "./grocer.ts";
import { Kit, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { landOf, lines, sweep } from "./land.ts";
import { dot, fill, paper, plain, poly, signs, words, type Cell, type Draw } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { room, sock, string } from "./shapes.ts";
import { bigTrolley, doughnut, HALL, iceCave, LAMPS, melon, neon, receipt, shopFloor, shopRoad, shopWalls, type Ring } from "./nightshop.ts";
import { dice } from "../../../../core/client/nature.ts";

// A supermarket after closing time, seen by somebody of ten centimetres: trolleys as high as houses, hills of oranges, shelves up to the ceiling with a
// gap below them that you can look through, a freezer with its door open, a puddle, and three tills that all look faster than yours.

let kinds = new Map<Cell, string>();
const FLOOR = -0.28, UP = 6, CEILING = HALL.top, WHITE = "#f3f8ff", RED = "#ff3347", YELLOW = "#ffe03d", ICE = "#57c7ff";
/** The inside of the shop. */
const { x0: X0, x1: X1, z0: Z0, z1: Z1 } = HALL;
/** The back of the shop lies higher, with a slope across the whole width. */
const step = (z: number) => { const t = Math.max(0, Math.min(1, (-112 - z) / 58)); return UP * t * t * (3 - 2 * t); };

/** Two lines on one board. */
const two = (a: string, b: string, back: string, ink: string, low = ink, more?: Draw): Draw => (g) => { fill(g, back); more?.(g); words(g, a, ink, { y: 42, size: 58 }); words(g, b, low, { y: 96, size: 42 }); };
/** Light on a flat picture, so that a pack looks as if it has a top, sides and a shine. */
const volume = (g: Parameters<Draw>[0]): void => {
  const across = g.createLinearGradient(0, 0, 128, 0); for (const [at, c] of [[0, "rgba(20,10,60,.42)"], [0.16, "rgba(20,10,60,.04)"], [0.25, "rgba(255,255,255,.34)"], [0.36, "rgba(255,255,255,0)"], [0.78, "rgba(20,10,60,0)"], [1, "rgba(20,10,60,.38)"]] as const) across.addColorStop(at, c); g.fillStyle = across; g.fillRect(0, 0, 128, 128);
  const down = g.createLinearGradient(0, 0, 0, 128); for (const [at, c] of [[0, "rgba(255,255,255,.3)"], [0.14, "rgba(255,255,255,0)"], [0.8, "rgba(20,10,60,0)"], [1, "rgba(20,10,60,.3)"]] as const) down.addColorStop(at, c); g.fillStyle = down; g.fillRect(0, 0, 128, 128);
};
/** Four small pictures next to each other. Each of them is the front of a pack. */
const four = (...list: [back: string, draw: Draw][]): Draw => (g) => list.forEach(([back, draw], i) => { g.save(); g.translate(i * 128, 0); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); fill(g, back); draw(g); volume(g); g.restore(); });
const say = (text: string, ink: string, y: number, size = 30): Draw => (g) => words(g, text, ink, { x: 64, y, wide: 112, size });
const both = (...all: Draw[]): Draw => (g) => { for (const d of all) d(g); };
/** Eyes and a mouth, because everything in a shop looks at you. */
const face = (x: number, y: number, r: number, ink = "#17131f"): Draw => (g) => { for (const e of [-1, 1]) { dot(g, x + e * r * 0.42, y - r * 0.1, r * 0.2, "#ffffff"); dot(g, x + e * r * 0.42 + 1, y - r * 0.08, r * 0.1, ink); } g.strokeStyle = ink; g.lineWidth = Math.max(2, r * 0.1); g.beginPath(); g.arc(x, y + r * 0.16, r * 0.36, 0.2, 2.94); g.stroke(); };
const bowl: Draw = (g) => { for (let i = 0; i < 9; i++) dot(g, 34 + i * 7.5, 82 - (i % 3) * 7, 8, i % 2 ? "#e8a13a" : "#ffc766"); g.fillStyle = "#ffffff"; g.beginPath(); g.arc(64, 86, 38, 0, Math.PI); g.fill(); };
const paw = (c: string): Draw => (g) => { dot(g, 64, 88, 20, c); for (const [x, y] of [[38, 66], [54, 52], [74, 52], [90, 66]]) dot(g, x, y, 9, c); };
const flake = (c: string): Draw => (g) => { g.strokeStyle = c; g.lineWidth = 7; for (let i = 0; i < 3; i++) { const a = i * 1.047; g.beginPath(); g.moveTo(64 - Math.cos(a) * 32, 78 - Math.sin(a) * 32); g.lineTo(64 + Math.cos(a) * 32, 78 + Math.sin(a) * 32); g.stroke(); } };

const S = signs({
  cereal: four(["#ff8a1f", both(say("FLAKES", "#ffffff", 28), bowl, face(64, 94, 24))], ["#7a3fd0", both(say("LOOPS", "#ffe14a", 28), (g) => { for (let i = 0; i < 7; i++) { dot(g, 26 + (i % 4) * 26, 66 + (i >> 2) * 30, 13, ["#ff5fa8", "#5ce0ff", "#ffe14a"][i % 3]); dot(g, 26 + (i % 4) * 26, 66 + (i >> 2) * 30, 5, "#7a3fd0"); } })], ["#e8323f", both(say("CRUNCH", "#ffe9b0", 28), (g) => { poly(g, "#ffd23d", 64, 46, 76, 74, 106, 74, 82, 92, 92, 120, 64, 102, 36, 120, 46, 92, 22, 74, 52, 74); }, face(64, 88, 20))], ["#1f9e6a", both(say("OOTS", "#ffffff", 28), (g) => dot(g, 64, 84, 34, "#ffe6a8"), face(64, 82, 28))]),
  tins: four(["#d8323f", both(say("SOUP", "#fff3d8", 34), (g) => dot(g, 64, 86, 28, "#fff3d8"), face(64, 84, 24))], ["#2f8f4a", both(say("PEAS", "#eaffd8", 34), (g) => { for (let i = 0; i < 5; i++) dot(g, 24 + i * 20, 86, 11, "#9be05a"); })], ["#f0a81f", both(say("BEANS", "#7a2f10", 34), (g) => { for (let i = 0; i < 6; i++) dot(g, 30 + (i % 3) * 33, 74 + (i > 2 ? 26 : 0), 12, "#b5471f"); })], ["#2f7fd0", both(say("TUNA", "#ffffff", 34), (g) => { dot(g, 58, 86, 22, "#cfe9ff"); poly(g, "#cfe9ff", 74, 86, 104, 66, 104, 106); dot(g, 48, 82, 4, "#17131f"); })]),
  pets: four(["#ffd23d", both(say("WOOF", "#7a3b1e", 28), paw("#7a3b1e"))], ["#ff7ab4", both(say("MEOW", "#ffffff", 28), (g) => { dot(g, 64, 86, 28, "#ffffff"); poly(g, "#ffffff", 38, 80, 40, 46, 62, 62); poly(g, "#ffffff", 90, 80, 88, 46, 66, 62); }, face(64, 86, 24))], ["#2ec4b6", both(say("BLUB", "#ffffff", 28), (g) => { dot(g, 58, 84, 24, "#ffb43d"); poly(g, "#ffb43d", 76, 84, 108, 62, 108, 106); dot(g, 48, 78, 5, "#17131f"); })], ["#8a5ad0", both(say("SQUEAK", "#ffe9ff", 28), (g) => { dot(g, 64, 90, 26, "#d9d4e8"); dot(g, 42, 66, 13, "#ffb7d0"); dot(g, 86, 66, 13, "#ffb7d0"); }, face(64, 90, 22))]),
  clean: four(["#3d9bff", both(say("SPLOSH", "#ffffff", 28), (g) => { for (const [x, y, r] of [[48, 84, 22], [80, 74, 15], [86, 102, 11]]) { dot(g, x, y, r, "#bfe6ff"); dot(g, x - r * 0.3, y - r * 0.3, r * 0.25, "#ffffff"); } })], ["#b6e33a", both(say("LEMON", "#2f5c10", 28), (g) => dot(g, 64, 84, 30, "#ffe14a"), face(64, 84, 26))], ["#ff5fa8", both(say("SCRUB", "#ffffff", 28), (g) => { poly(g, "#ffe9f4", 24, 66, 104, 66, 96, 88, 32, 88); for (let i = 0; i < 7; i++) poly(g, "#ffd23d", 32 + i * 10, 88, 39 + i * 10, 88, 36 + i * 10, 112); })], ["#f4f6ff", both(say("LEFT SOCK", "#1d3f8f", 28, 24), (g) => { poly(g, "#45c8ff", 48, 46, 76, 46, 76, 84, 104, 98, 100, 116, 60, 114, 48, 98); poly(g, "#ff6f61", 48, 46, 76, 46, 76, 56, 48, 56); })]),
  frozen: four(["#2f6fd8", both(say("FROST", "#ffffff", 28), flake("#cfeaff"))], ["#8fe0c8", both(say("PEAS?", "#0f5c4a", 28), (g) => { for (let i = 0; i < 8; i++) dot(g, 28 + (i % 4) * 24, 70 + (i >> 2) * 28, 11, "#4aa84a"); })], ["#ff9ad5", both(say("ICE", "#ffffff", 26), (g) => { dot(g, 64, 66, 22, "#fff3dc"); poly(g, "#d99a4e", 42, 72, 86, 72, 64, 122); })], ["#e8f6ff", both(say("BRRR", "#2f6fd8", 28), (g) => dot(g, 64, 84, 30, "#8fd8ff"), face(64, 84, 26))]),
  toys: four(["#ffb43d", both((g) => dot(g, 64, 64, 48, "#c98a4e"), face(64, 64, 40))], ["#4cc9f0", (g) => { poly(g, "#ff3347", 64, 12, 96, 66, 32, 66); dot(g, 64, 76, 24, "#ffd9b8"); face(64, 72, 20)(g); }], ["#c77dff", both(say("BOING", "#ffffff", 30), (g) => dot(g, 64, 84, 30, "#6fe38c"))], ["#ff5f7a", both(say("VROOM", "#ffffff", 30), (g) => { g.fillStyle = "#ffe14a"; g.fillRect(24, 74, 80, 24); g.fillRect(44, 58, 40, 20); dot(g, 42, 100, 11, "#17131f"); dot(g, 88, 100, 11, "#17131f"); })]),
  tills: four(["#1fbf63", say("1", "#ffffff", 68, 116)], ["#1fbf63", say("2", "#ffffff", 68, 116)], [RED, say("3", "#ffffff", 68, 116)], [YELLOW, say("%", RED, 68, 110)]),
  sale: plain("SALE", RED, "#ffffff", (g) => { for (let i = 0; i < 9; i++) poly(g, YELLOW, i * 64 - 20, 0, i * 64 + 14, 0, i * 64 - 3, 14); }, { size: 118 }),
  cookie: two("CRUMBLE COOKIES", "NOW WITH COOKIE", "#6b3d1e", "#ffdf9e", "#ffffff"),
  soup: two("GRANNY'S SOUP", "3 FOR THE PRICE OF 4", "#d8323f", "#fff3d8", YELLOW),
  socks: two("LEFT SOCK CO.", "PAIRS SOLD SEPARATELY", "#45c8ff", "#0c2350", "#ffffff"),
  till: two("TILL 3", "MAX 10 ITEMS OR 1 CAR", YELLOW, "#c8182c", "#17131f"),
  bag: two("UNEXPECTED CAR", "IN BAGGING AREA", "#12203f", "#ff6b7a", "#ffffff"),
  wet: plain("WET FLOOR", YELLOW, "#17131f", (g) => { poly(g, "#17131f", 60, 14, 110, 112, 10, 112); poly(g, YELLOW, 60, 34, 94, 104, 26, 104); g.fillStyle = "#17131f"; g.fillRect(56, 54, 8, 28); g.fillRect(56, 88, 8, 8); }, { x: 306, wide: 370 }),
  cereal2: plain("BEHIND THE CEREAL", "#ff8a1f", "#ffffff", undefined, { edge: "#a8440a", size: 70 }),
  shut: two("SORRY, WE ARE CLOSED", "PLEASE DRIVE IN", "#0f6f5c", "#ffffff", YELLOW),
});
type Boards = ReturnType<typeof S>;
/** One part of a board that has several pictures next to each other. */
const part = (c: Cell, i: number, of = 4): Cell => { const w = (c[2] - c[0]) / of, m = w * 0.02; return [c[0] + w * i + m, c[1], c[0] + w * (i + 1) - m, c[3]]; };

// ---------------------------------------------------------------- things from the shop

/** Metres to the nearest wall, like `free`, but it knows that the two sides of a road can be different: shelves stand close. */
function beside(y: Yard, x: number, z: number): number { let least = Infinity; for (const p of y.t.paths) for (let i = 0; i < p.n; i += 2) { const a = x - p.x[i], b = z - p.y[i], d = Math.sqrt(a * a + b * b) - p.half[i] - (b * Math.cos(p.a[i]) - a * Math.sin(p.a[i]) > 0 ? p.right[i] : p.left[i]); if (d < least) least = d; } return least; }
const DEEP = 8.6, LEVEL = 7.4, FOOT = 3.3, MODULE = 14;
/** The goods of this build, on good graphics. */
let goods: Goods | null = null;
const RIM = "#c6d2dc", INK = ["#d8323f", "#f0a81f", "#2f8f4a", "#2f7fd0"];
/** One thing on a shelf, `w` wide from `l`, its front at `out`: a box, tins on each other, a jar, a bottle or a bag, by what is sold there. */
function ware(k: Kit, turn: number, kind: string, d: number, l: number, h: number, out: number, w: number, tall: number, cell: Cell): void {
  const G = goods!, pic = part(cell, d), x = l + w / 2, r = Math.min(1.75, w / 2), side = ["#d9c3a0", "#c9d2e4", "#e0b8a8", "#b8d8c0"][d];
  // Far away only a flat picture.
  G.flat(k, turn, [l, h, out], [l + w, h, out], [l + w, h + tall, out], [l, h + tall, out], [0, 0, 1], "#ffffff", pic, true);
  const z = out - r - 0.1;
  if (kind === "tins" && d !== 1) { const e = Math.min(2.85, tall / 2); for (let n = 0; n < 2; n++) { const y = n * (e + 0.04); G.turned(k, turn, x + (n ? 0.12 : 0), h + y, z, [{ r0: r * 0.93, y0: 0, r1: r, y1: 0.18, color: RIM, gloss: 1 }, { r0: r * 0.96, y0: 0.18, r1: r * 0.96, y1: e - 0.3, color: INK[d], cell: pic, gloss: 0.4 }, { r0: r, y0: e - 0.3, r1: r, y1: e - 0.08, color: RIM, gloss: 1 }, { r0: r, y0: e - 0.08, r1: 0, y1: e + 0.06, color: "#aebccb", gloss: 0.6 }]); } }
  else if (kind === "tins") { const jam = ["#6fae2f", "#c8324a", "#e88a1a"][(d + Math.round(x)) % 3]; G.turned(k, turn, x, h, z, [{ r0: r * 0.85, y0: 0, r1: r, y1: 0.5, color: jam, gloss: 1 }, { r0: r, y0: 0.5, r1: r, y1: 1.1, color: jam, gloss: 1 }, { r0: r * 1.02, y0: 1.1, r1: r * 1.02, y1: 3.6, color: jam, cell: pic, gloss: 0.5 }, { r0: r, y0: 3.6, r1: r, y1: 4.1, color: jam, gloss: 1 }, { r0: r, y0: 4.1, r1: r * 0.74, y1: 4.7, color: "#d8f0e8", gloss: 1 }, { r0: r * 0.8, y0: 4.7, r1: r * 0.8, y1: 5.4, color: INK[(d + 2) % 4], gloss: 0.7 }, { r0: r * 0.8, y0: 5.4, r1: 0, y1: 5.55, color: INK[(d + 2) % 4], gloss: 0.4 }]); }
  else if (kind === "clean") { const c = ["#2f86f0", "#94cc22", "#f0408f", "#dfe6f6"][d], bands: Band[] = [{ r0: r * 0.86, y0: 0, r1: r, y1: 0.4, color: c, gloss: 0.8 }, { r0: r, y0: 0.4, r1: r * 0.94, y1: 1, color: c, gloss: 0.8 }, { r0: r * 0.95, y0: 1, r1: r * 0.95, y1: 3.7, color: c, cell: pic, gloss: 0.45 }, { r0: r * 0.94, y0: 3.7, r1: r * 0.42, y1: tall - 0.9, color: c, gloss: 0.9 }, { r0: r * 0.34, y0: tall - 0.9, r1: r * 0.34, y1: tall - 0.4, color: c, gloss: 0.8 }, { r0: r * 0.44, y0: tall - 0.4, r1: r * 0.44, y1: tall + 0.25, color: d === 3 ? RED : "#ffffff", gloss: 0.6 }, { r0: r * 0.44, y0: tall + 0.25, r1: 0, y1: tall + 0.35, color: "#ffffff" }]; G.turned(k, turn, x, h, z, bands); }
  else if (kind === "pets" || (kind === "cereal" && d === 1)) G.bag(k, turn, x, h, out, w * 0.98, tall, pic, x * 3 + h);
  else { G.flat(k, turn, [l, h, out], [l + w, h, out], [l + w, h + tall, out], [l, h + tall, out], [0, 0, 1], "#ffffff", pic); G.flat(k, turn, [l, h, out - 3], [l, h, out], [l, h + tall, out], [l, h + tall, out - 3], [-1, 0, 0], side, undefined, false, 0.6); G.flat(k, turn, [l + w, h, out], [l + w, h, out - 3], [l + w, h + tall, out - 3], [l + w, h + tall, out], [1, 0, 0], side, undefined, false, 0.6); G.flat(k, turn, [l, h + tall, out], [l + w, h + tall, out], [l + w, h + tall, out - 3], [l, h + tall, out - 3], [0, 1, 0], side, undefined, false, 1); }
}
/** Shelves up to the ceiling. They look along +z of the frame, begin above your head, and below them you see who drives in the next aisle. */
function shelf(y: Yard, x: number, z: number, turn: number, long: number, stock: Cell[], o: { rows?: number; frame?: string; strip?: string } = {}): void {
  const { kit: k, rnd } = y, warm = stock.some((c) => kinds.get(c) === "cereal" || kinds.get(c) === "tins"), lamp = warm ? "#ffc27a" : "#a8d8ff", rows = o.rows ?? 5, n = Math.max(1, Math.round(long / MODULE)), W = long / n, frame: Paint = { color: o.frame ?? "#e4ecf2" }, H = FOOT + rows * LEVEL, tag = part(S().tills, 3), co = Math.cos(turn), si = Math.sin(turn);
  for (let i = 0; i < n; i++) {
    const u = (i + 0.5) * W - long / 2, px = x + co * u, pz = z + si * u, back = [px + si * DEEP, pz - co * DEEP]; if (Math.min(beside(y, px, pz), beside(y, back[0], back[1])) < 0.8) continue;
    const base = y.ground(px, pz); k.put(px, base, pz, turn); const X = W / 2;
    for (const e of i === n - 1 ? [-1, 1] : [-1]) { k.box(e * X, 0, -0.3, 0.7, H + 1.2, 0.7, { color: "#9fb4c4" }); k.box(e * X, 0, -DEEP + 0.4, 0.7, FOOT, 0.7, { color: "#9fb4c4" }); }
    // The sides, which you only see at the ends of a row.
    if (i === 0) k.quad([-X - 0.4, FOOT, -DEEP], [-X - 0.4, FOOT, 0], [-X - 0.4, H, 0], [-X - 0.4, H, -DEEP], frame); if (i === n - 1) k.quad([X + 0.4, FOOT, 0], [X + 0.4, FOOT, -DEEP], [X + 0.4, H, -DEEP], [X + 0.4, H, 0], frame);
    // And a price tag on them.
    for (const e of [-1, 1]) if (i === (e < 0 ? 0 : n - 1)) for (const h of rows > 3 ? [8, 18] : [8]) { const x = e * (X + 0.5), a = e > 0 ? -0.8 : -7.8, b = e > 0 ? -7.8 : -0.8; k.quad([x, h, a], [x, h, b], [x, h + 7, b], [x, h + 7, a], { color: "#ffffff", cell: tag, glow: 0.35 }); }
    if (software) k.quad([-X, FOOT, -DEEP + 0.3], [X, FOOT, -DEEP + 0.3], [X, H, -DEEP + 0.3], [-X, H, -DEEP + 0.3], { color: "#8fa6b8", foot: 0.7 }); else for (let r = 0; r < rows; r++) { const lo = FOOT + r * LEVEL; k.quad([-X, lo, -DEEP + 0.3], [X, lo, -DEEP + 0.3], [X, lo + LEVEL, -DEEP + 0.3], [-X, lo + LEVEL, -DEEP + 0.3], { color: "#40566e", foot: 2.2 }); } k.quad([X, FOOT, -DEEP], [-X, FOOT, -DEEP], [-X, H, -DEEP], [X, H, -DEEP], { color: "#c9d6e0" });
    for (let r = 0; r <= rows; r++) {
      const h = FOOT + r * LEVEL; k.box(0, h - 0.5, -DEEP / 2, W, 0.5, DEEP, frame, { under: true }); k.quad([-X, h - 0.75, 0.12], [X, h - 0.75, 0.12], [X, h + 0.25, 0.12], [-X, h + 0.25, 0.12], { color: o.strip ?? YELLOW, glow: 0.35 });
      // A tube of light under every board.
      if (r) k.quad([-X, h - 0.78, -1.3], [X, h - 0.78, -1.3], [X, h - 0.78, -0.5], [-X, h - 0.78, -0.5], { color: warm ? "#ffe2b4" : "#dcf0ff", glow: 2.4 });
      for (let q = 0; q < 3; q++) if (r < 3 && rnd() < 0.7) k.quad([-X + 1 + q * 4.6, h - 0.62, 0.16], [-X + 3 + q * 4.6, h - 0.62, 0.16], [-X + 3 + q * 4.6, h + 0.1, 0.16], [-X + 1 + q * 4.6, h + 0.1, 0.16], { color: rnd() < 0.3 ? RED : "#ffffff", glow: 0.4 });
      if (r === rows) continue;
      const cell = stock[(i + r * 2) % stock.length];
      if (r > 2 || software && r > 1) { const d = (i + r) % 4; for (let q = 0; q < 2; q++) { const l = -X + 0.4 + q * X; k.quad([l, h, -1.4], [l + X - 0.8, h, -1.4], [l + X - 0.8, h + 5.9, -1.4], [l, h + 5.9, -1.4], { color: "#ffffff", cell: part(cell, (d + q) % 4), foot: 0.8 }); } continue; }
      // The lower ones have real packs, and here and there one is sold.
      let d = Math.floor(rnd() * 4), gap = true; for (let l = -X + 0.7; l < X - 3; ) { const w = 2.9 + rnd() * 1.1, tall = 5 + rnd() * 1.1, out = r ? -0.6 : -0.5 - rnd() * 1.3, r1 = Math.min(X - 0.5, l + w); if (rnd() < 0.3) d = Math.floor(rnd() * 4); const here = rnd() < 0.93; if (here && goods && r < 2) { goods.group(k); goods.thing(k, turn, (l + r1) / 2, h, out); ware(k, turn, kinds.get(cell) ?? "", d, l, h, out, r1 - l, tall, cell); } else if (here) { k.quad([l, h, out], [r1, h, out], [r1, h + tall, out], [l, h + tall, out], { color: "#ffffff", cell: part(cell, d), foot: 0.86, glow: 0.1 }); const side: Paint = { color: ["#d9c3a0", "#c9d2e4", "#e0b8a8", "#b8d8c0"][d], foot: 0.7 }; if (!r || gap) k.quad([l, h, out - 4], [l, h, out], [l, h + tall, out], [l, h + tall, out - 4], side); if (!r) k.quad([r1, h, out], [r1, h, out - 4], [r1, h + tall, out - 4], [r1, h + tall, out], side); } gap = !here; l = r1 + 0.12; }
    }
    if (i % 2 === 0) { const [a, b, c] = k.world(0, FOOT + LEVEL, 3); y.light.add(a, b, c, lamp, 1.15, 21); }
  }
}
/** A trolley, which was never meant to be seen from below. */
function trolley(k: Kit, x: number, y: number, z: number, turn: number, size = 1, color = RED): void {
  k.put(x, y, z, turn, size); const wire: Paint = { color: "#c9d4de" }, dark: Paint = { color: "#5a6a78" }, at = (u: number, h: number, e: number): V3 => { const t = (h - 7) / 7, w = 3.1 + t * 1.2; return [-6 - t * 0.7 + u * (11.5 + t * 2.7), h, e * w]; };
  for (const e of [-1, 1]) { for (const h of [7, 9.3, 11.6, 14]) k.beam(at(0, h, e), at(1, h, e), h === 14 ? 0.42 : 0.22, wire); for (let i = 0; i <= 8; i++) k.beam(at(i / 8, 7, e), at(i / 8, 14, e), 0.2, wire); k.beam([-6, 2, e * 3], [-6.4, 14.6, e * 4], 0.5, dark); k.beam([-6, 2, e * 3], [6, 2.4, e * 2.2], 0.5, dark); k.beam([6, 2.4, e * 2.2], [4, 7, e * 3], 0.4, dark); for (const [a, w] of [[-5.6, 3], [5.8, 2.2]] as const) { k.round(a, 0, e * w, [[0, 0], [0.95, 0.35], [0.95, 1.4], [0, 1.8]], 8, dark); } }
  for (const u of [0, 1]) for (let i = 0; i <= 4; i++) { const f = i / 2 - 1; k.beam(at(u, 7, f), at(u, 14, f), 0.2, wire); if (i < 4) k.beam(at(u, [7, 9.3, 11.6, 14][i], -1), at(u, [7, 9.3, 11.6, 14][i], 1), i === 3 ? 0.42 : 0.22, wire); }
  for (let i = 1; i < 5; i++) k.beam(at(0, 7, i / 2.5 - 1), at(1, 7, i / 2.5 - 1), 0.2, wire); k.beam([-7.3, 15.4, -4.4], [-7.3, 15.4, 4.4], 0.9, { color }); for (const e of [-1, 1]) k.beam([-6.5, 14, e * 4.2], [-7.3, 15.4, e * 4.2], 0.4, dark);
}
/** Boxes of one kind on a pallet: an offer that you can not refuse, because it stands in the way. */
function pile(y: Yard, x: number, z: number, turn: number, cell: Cell, o: { wide?: number; rows?: number; size?: number } = {}): void {
  const { kit: k } = y, n = o.wide ?? 3, rows = o.rows ?? 3, a = o.size ?? 5; if (y.free(x, z) < (n * a) / 2 + 1.5 || y.taken.some((q) => Math.hypot(q.x - x, q.z - z) < q.r + n * a * 0.5)) return; y.taken.push({ x, z, r: n * a * 0.6 });
  const base = y.ground(x, z); k.put(x, base, z, turn); for (let i = -1; i <= 1; i++) { k.box(i * n * a * 0.42, 0, 0, a * 0.5, 1.1, n * a, { color: "#b98a55" }); } k.box(0, 1.1, 0, n * a + 0.8, 0.5, n * a + 0.8, { color: "#d9a868" });
  for (let r = 0; r < rows; r++) { const m = Math.max(1, n - (r > 1 ? r - 1 : 0)), h = 1.6 + r * a * 1.2, W = (m * a) / 2; for (let q = 0; q < 4; q++) { k.put(x, base, z, turn + (q * Math.PI) / 2); for (let i = 0; i < m; i++) { const l = -W + i * a; k.quad([l + 0.08, h, W], [l + a - 0.08, h, W], [l + a - 0.08, h + a * 1.18, W], [l + 0.08, h + a * 1.18, W], { color: "#ffffff", cell: part(cell, (r + i + q) % 4), foot: 0.82 }); } } k.box(0, h, 0, W * 2 - 0.1, a * 1.18, W * 2 - 0.1, { color: "#d9b88a" }); }
}
/** A garden gnome. They come from the shelf with toys, and have seen everything. */
function gnome(k: Kit, x: number, y: number, z: number, coat = "#3d7bff", hat = RED): void {
  k.round(x, y, z, [[0.95, 0], [1.05, 0.7], [0.7, 1.9], [0.45, 2.3]], 8, { color: coat }); k.ball(x, y + 2.6, z, 0.72, { color: "#ffcfa8" }, 1, 0, 0.8); k.round(x, y + 2.95, z, [[0.88, 0], [0.5, 1.1], [0, 2.5]], 8, { color: hat });
  k.round(x, y + 1.25, z + 0.34, [[0, 0], [0.62, 0.95], [0.5, 1.4], [0, 1.5]], 6, { color: "#ffffff" }); k.ball(x, y + 2.62, z + 0.72, 0.2, { color: "#ff9a7a" }, 1, 0); for (const e of [-1, 1]) { k.ball(x + e * 0.27, y + 2.82, z + 0.62, 0.1, { color: "#17131f" }, 1, 0); k.beam([x + e * 0.7, y + 1.8, z], [x + e * 1.3, y + 2.9, z + 0.3], 0.34, { color: coat }); k.box(x + e * 0.45, y - 0.05, z + 0.5, 0.6, 0.4, 1, { color: "#4a2f1e" }); }
}
function teddy(k: Kit, x: number, y: number, z: number, fur = "#c98a4e"): void {
  const f: Paint = { color: fur }, pale: Paint = { color: "#f2d3a4" }; k.ball(x, y + 1.3, z, 1.25, f, 1.05); k.ball(x, y + 1.2, z + 0.62, 0.8, pale); k.ball(x, y + 3.1, z, 1, f); k.ball(x, y + 2.9, z + 0.75, 0.45, pale, 0.8, 0); k.ball(x, y + 3.05, z + 1.18, 0.15, { color: "#17131f" }, 1, 0);
  for (const e of [-1, 1]) { k.ball(x + e * 0.75, y + 3.9, z, 0.4, f, 1, 0); k.ball(x + e * 0.38, y + 3.35, z + 0.88, 0.12, { color: "#17131f" }, 1, 0); k.beam([x + e * 0.9, y + 2, z], [x + e * 1.8, y + 3.1, z + 0.4], 0.62, f); k.ball(x + e * 0.8, y + 0.4, z + 1, 0.58, f, 1, 0); }
}
/** A tin with a face and a lid that stands open like a cap. */
function tin(k: Kit, x: number, y: number, z: number, color = "#d8323f", size = 1, looks = true): void {
  const r = 1.25 * size, h = 3.2 * size; k.round(x, y, z, [[r, 0], [r, h * 0.12], [r * 0.95, h * 0.14], [r * 0.95, h * 0.86], [r, h * 0.88], [r, h], [0, h]], 12, (j) => ({ color: j === 2 ? color : "#dbe3ea" }));
  if (looks) { for (const e of [-1, 1]) { k.ball(x + e * r * 0.38, y + h * 0.6, z + r * 0.86, r * 0.24, { color: "#ffffff" }, 1.2, 0, 1); k.ball(x + e * r * 0.38, y + h * 0.6, z + r * 1.06, r * 0.11, { color: "#17131f" }, 1.2, 0, 1); } k.box(x, y + h * 0.34, z + r * 0.93, r * 0.6, r * 0.13, 0.08, { color: "#17131f" }); }
}
/** Where the lamp is on the skin. */
const SKIN: Record<string, string> = { "#ff8a1f": "#ffc04a", "#ff9f2e": "#ffd060", "#ff7a12": "#ffb038", "#e8323f": "#ff8a6a", "#f04a4a": "#ff9a72", "#c8242f": "#f2604e", "#ffe14a": "#fff7a8", "#ffd62e": "#fff090", "#8fd63a": "#d8f57a", "#a4e34a": "#e8fc8a" };
/** Oranges, or anything else that is round, on a crate. */
function hill(y: Yard, x: number, z: number, n: number, r: number, colors: string[], leaf = true): void {
  const { kit: k, rnd } = y, base = y.ground(x, z), W = n * r * 1.96 + 1.4, wood: Paint = { color: "#d9a868" }; k.put(x, base, z, rnd() * 0.3);
  for (const e of [-1, 1]) for (let j = 0; j < 3; j++) { k.box(0, 0.3 + j * 1.5, (e * W) / 2, W, 1.15, 0.5, j & 1 ? { color: "#c8935a" } : wood); k.box((e * W) / 2, 0.3 + j * 1.5, 0, 0.5, 1.15, W, j & 1 ? { color: "#c8935a" } : wood); } for (const e of [-1, 1]) for (const f of [-1, 1]) k.box((e * W) / 2, 0, (f * W) / 2, 1.1, 5.2, 1.1, { color: "#b57f48" }); k.box(0, 0, 0, W - 0.6, 3.4, W - 0.6, { color: "#8a5f38" });
  // Only the ones that you can see.
  for (let l = 0; l < n; l++) { const m = n - l, h = 3.4 + r * 0.6 + l * r * 1.5; for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) { if (l < n - 2 && a > 0 && b > 0 && a < m - 1 && b < m - 1) continue; const px = (a - (m - 1) / 2) * r * 1.96, pz = (b - (m - 1) / 2) * r * 1.96, c = colors[Math.floor(rnd() * colors.length)]; k.ball(px, h, pz, r, software ? { color: c, glow: 0.1 } : { color: c, sun: SKIN[c], glow: 0.04 }, 1, software ? 0 : 1, 0.5); if (!software && l >= n - 2) k.beam([px, h + r * 0.9, pz], [px + 0.18, h + r * 1.28, pz], 0.26, { color: "#5a4020" }); if (leaf && rnd() < 0.25) k.quad([px, h + r * 0.95, pz], [px + r * 0.6, h + r * 1.05, pz + 0.3], [px + r * 0.9, h + r * 1.2, pz], [px + r * 0.6, h + r * 1.05, pz - 0.3], { color: "#3f9a4a" }); } }
}
/** A straw with stripes and a bend in it, which is a fine street lamp. */
function straw(y: Yard, s: number, side: number, color: string): void {
  const { kit: k } = y, w = y.at(s, side * (y.wall(s, side) + 0.9)); if (y.blocks(w.x, w.z, w.y, y.main) || y.main.hole[Math.round(s / y.main.step) % y.main.n]) return; const foot = Math.min(0, y.ground(w.x, w.z) - w.y); k.put(w.x, w.y, w.z, w.turn);
  for (let i = 0; i < 6; i++) k.pole(0, foot + ((7 - foot) * i) / 6, 0, 0.27, (7 - foot) / 6, { color: i & 1 ? "#ffffff" : color }, 6); for (let i = 0; i < 3; i++) k.beam([0, 6.9 + i * 0.32, -side * i * 1.15], [0, 7.22 + i * 0.32, -side * (i + 1) * 1.15], 0.5, { color: i & 1 ? color : "#ffffff" }); k.ball(0, 7.5, -side * 3.6, 0.5, { color: "#ffffff", glow: 3.2 }, 1, 0);
  const [a, b, c] = k.world(0, 7.4, -side * 3.6); y.lamp(a, b, c, "#f3f8ff", { reach: 18, power: 1, size: 1.6, bright: 0.45, floor: w.y });
}
/** Everything that hangs and sways, as one shape, on good graphics. */
let hung: Kit | null = null;
/** A board that hangs from the ceiling on two wires. It looks along +z of the frame, and on its back is the same. */
function hang(main: Kit, x: number, y: number, z: number, turn: number, w: number, h: number, cell: Cell, glow = 0.7): void {
  const k = hung ?? main;
  k.put(x, y, z, turn); k.box(0, -0.3, 0, w + 0.8, h + 0.6, 0.7, { color: "#ffffff", foot: 1 }, { under: true }); k.board(0, 0, 0.4, w, h, cell, glow); k.quad([w / 2, 0, -0.4], [-w / 2, 0, -0.4], [-w / 2, h, -0.4], [w / 2, h, -0.4], { color: "#ffffff", cell, glow }); for (const e of [-1, 1]) k.beam([e * w * 0.4, h, 0], [e * w * 0.4, CEILING - y, 0], 0.16, { color: "#5a6a78" });
}
/** Something that dances, as one shape that hops up and down. */
function dance(y: Yard, x: number, up: number, z: number, turn: number, make: (k: Kit) => void, o: { high?: number; speed?: number; lean?: number } = {}): void {
  const k = new Kit(y.light, true); k.put(0, 0, 0); make(k); const m = k.whole(false), at = x * 0.37 + z * 0.11, high = o.high ?? 0.7, speed = o.speed ?? 5.2; y.extra.push(m); y.moving.push((t) => { const a = t * speed + at; m.position.set(x, up + Math.abs(Math.sin(a)) * high, z); m.rotation.set(0, -turn, Math.sin(a) * (o.lean ?? 0.07)); });
}

// ---------------------------------------------------------------- the shop

/** On good graphics three things stand over the road, each in its own part of these metres of the lap: a melon, a trolley and a doughnut. */
const OVER = { melon: [288, 332], trolley: [1598, 1658], nut: [1742, 1782] } as const, over = (s: number, more = 0) => !software && Object.values(OVER).some(([a, b]) => s > a - more && s < b + more);
/** The metres of the lap that are nearest to a place. */
const metres = (y: Yard, x: number, z: number): number => { const p = y.main; let k = 0, least = Infinity; for (let i = 0; i < p.n; i++) { const d = (p.x[i] - x) ** 2 + (p.y[i] - z) ** 2; if (d < least) { least = d; k = i; } } return k * p.step; };
const ringAt = (y: Yard, [a, b]: readonly [number, number], up: number, inner: number, outer: number): Ring => { const q = y.at((a + b) / 2, 0); return { at: [q.x, q.y + up, q.z], turn: q.turn, inner, outer }; };
/** What good graphics have instead: the big things, the signs and the road. */
function* night(y: Yard): Steps<[Ring, Ring]> {
  const M = ringAt(y, OVER.melon, 9, 14.5, 30), N = ringAt(y, OVER.nut, 4.5, 15.2, 32); melon(y, M, 34); yield; doughnut(y, N); yield; const [mx, my, mz] = M.at; y.light.add(mx, my + 2, mz, "#ff7a62", 2.2, 30);
  { const q = y.at((OVER.trolley[0] + OVER.trolley[1]) / 2, 0); bigTrolley(y.kit, q.x, q.y, q.z, q.turn); yield; shopping(y.kit); y.light.add(q.x, q.y + 12, q.z, "#ffd9a0", 1.4, 26); } yield;
  for (const [x, z, size, c] of [[-268, -124, 1.3, 0], [-300, -140, 1.6, 1], [-366, -88, 1.7, 2], [-366, -30, 1.5, 0], [-364, 10, 1.7, 1], [-286, -36, 1.2, 2], [-262, -30, 0.95, 1]] as const) cake(y, x, z, size, c);
  const face = (s: number, up: number) => { const q = y.at(s, 0, up); return { x: q.x, y: q.y, z: q.z, turn: q.turn + Math.PI / 2 }; };
  neon(y, [{ text: "JUICY CORNER", color: "#ff4a6a", ...face(286, 47), wide: 74 }, { text: "BREAD AHEAD", color: "#ff8a2a", x: X0 + 3, y: 42, z: -60, turn: -Math.PI / 2, wide: 120 }, { text: "BRRR!", color: "#4aa8ff", ...face(1163, 24), wide: 46 }]);
  receipt(y, -122, 4, 50, 23, 71);
  const parts = { wood: 236, tiles: metres(y, 262, -246), toys: metres(y, -82, -223), ice: 1164, wet: 1326, waffle: 1662, belt: metres(y, -232, 0), end: metres(y, -104, 0), length: y.main.length }; y.extra.push(shopRoad(y, parts, M, N)); return [M, N];
}
/** What lies in the large trolley. The frame of the kit is still that of the trolley. */
function shopping(k: Kit): void {
  for (const [x, z, r, c, sun] of [[-17, -7, 6.5, "#ff8a1f", "#ffc04a"], [-15, 7, 6, "#8fd63a", "#d8f57a"], [4, 9, 5.5, "#d8323f", "#ff8a6a"]] as const) k.ball(x, 18 + r, z, r, { color: c, sun }, 1, 2);
  k.box(-4, 17.6, -5, 11, 21, 8, { color: "#f4f6ff" }); k.box(-4, 38.6, -5, 11, 5, 8, { color: "#3d9bff" }, { tip: 0.12, tipX: 1 }); k.box(-4, 24, -5, 11.2, 6, 8.2, { color: "#3d9bff" });
  k.beam([8, 19, -8], [19, 47, -4], 5.5, { color: "#c98a4e" }); k.beam([10, 19, 0], [23, 44, 5], 5, { color: "#d99a52" }); k.round(16, 17.6, 9, [[4.6, 0], [4.6, 11], [2, 15], [1.8, 19], [2.3, 19], [2.3, 21], [0, 21]], 12, (j) => ({ color: j > 3 ? RED : "#ffd23d" }));
}
/** A cupcake: a pleated cup, icing in three rolls, and a cherry. */
function cake(y: Yard, x: number, z: number, size: number, kind: 0 | 1 | 2): void {
  if (y.free(x, z) < 9 * size || y.taken.some((t) => Math.hypot(t.x - x, t.z - z) < t.r + 7 * size)) return; y.taken.push({ x, z, r: 8 * size }); const { kit: k } = y, [cup, top] = ([["#8a5ad0", "#ff9fc4"], ["#2f86d0", "#fff0d8"], ["#e0567a", "#7a4326"]] as const)[kind]; k.put(x, y.ground(x, z), z, x, size);
  k.round(0, 0, 0, [[5.4, 0], [7.4, 8]], 20, (_, i) => ({ color: i % 2 ? cup : "#ffffff", foot: 0.6 }), { smooth: false }); k.round(0, 7.6, 0, [[7.6, 0], [8.6, 1.6], [7.8, 3.4], [6.2, 3.9], [6.6, 5.4], [5.6, 7], [4.1, 7.4], [4.3, 8.6], [3.2, 10], [0, 11.6]], 16, { color: top, glow: 0.05 }); k.ball(0, 20.2, 0, 1.9, { color: "#d8203a", sun: "#ff7a6a" }, 1, 1);
  for (let i = 0; i < 14; i++) { const a = i * 2.4, r = 8.1 - (i % 3) * 1.9, h = 10 + (i % 3) * 3.2; k.beam([Math.cos(a) * r, h, Math.sin(a) * r], [Math.cos(a + 0.12) * r, h + 0.9, Math.sin(a + 0.12) * r], 0.5, { color: [YELLOW, "#4cc9f0", "#ff5f7a", "#ffffff"][i % 4], glow: 0.2 }); }
}

function* build(y: Yard): Steps {
  const { kit: k, main } = y, c = paper().cells, b = S(), L = main.length, G = y.ground; k.thinShadow = true;
  goods = software ? null : new Goods(y.light); hung = software ? null : new Kit(y.light, true); hung?.put(0, 0, 0); kinds = new Map(Object.entries(b).map(([name, cell]) => [cell, name]));
  if (!software) for (const [a, b] of Object.values(OVER)) for (const side of [-1, 1]) for (let s = a; s <= b; s += 12) { const q = y.at(s, side * 22); y.taken.push({ x: q.x, z: q.z, r: 9 }); }
  yield; y.stand(-50, 1, 60, { rows: 7, roof: RED, color: "#4a6a78", seats: ["#2ec4c6", YELLOW, "#ff7a86"], board: c.start }); yield; y.stand(36, -1, 48, { rows: 6, roof: "#2ec4c6", color: "#4a6a78", seats: [YELLOW, "#2ec4c6", "#ff7a86"], board: b.cookie }); yield; y.stand(1600, -1, 36, { rows: 5, roof: YELLOW, color: "#4a6a78" });
  yield; for (let s = 20, n = 0; s < L; s += 29, n++) { if ((s > 545 && s < 1350) || (s > 1928 && s < 2130) || over(s, 8)) continue; straw(y, s, n % 2 ? 1 : -1, [RED, "#2ec4c6", "#ff9f1c"][n % 3]); }
  yield; for (const [s, side] of [[884, 1], [1778, 1]] as const) y.brake(s, side);
  yield; y.arch(600, b.sale, { high: 8, tall: 2.6, color: "#8fa6b8", lamp: WHITE }); y.arch(1386, b.wet, { high: 8, tall: 2.2, color: "#8fa6b8", lamp: YELLOW }); y.arch(software ? 1712 : 1576, b.socks, { high: 8, tall: 2.2, color: "#8fa6b8", lamp: WHITE });
  y.way(1, b.cereal2, { color: "#ffb43d", at: 24, high: 5.4, glow: 0.9 });
  yield; entrance(y, b); yield; fruit(y, b); yield; yield* aisles(y, b); yield; freezer(y, b); yield; cleaning(y, b); yield; tills(y, b); yield; yield* walls(y, b);
  let rings: [Ring, Ring] | null = null; if (!software) { pendants(y); mouse(y); rings = yield* night(y); }
  const near = rgb(software ? "#7fb8a6" : "#2c4a72"), pale = rgb(software ? "#a3cdbf" : "#4a5f94"), mat = rgb(software ? "#5fae70" : "#7a4a34"), color = (x: number, _y: number, z: number): RGB => (x > 236 && z < 30 && z > -236 ? mat : (Math.floor(x / 32) + Math.floor(z / 32)) & 1 ? near : pale);
  yield; const land = yield* landOf({ xs: lines(X0, X1, 8, 0), zs: lines(Z0, Z1, 8, 0), high: G, color, style: 0, light: y.light }); y.extra.push(...land);
  if (!goods || !hung || !rings) return;
  const floor = shopFloor(...rings); for (const m of land) m.material = floor;
  yield; const signs_ = hung.whole(false); signs_.material = swaying(CEILING); y.extra.push(signs_);
  yield; const soft: Wisp[] = []; mist(y, soft); moths(y, soft); y.extra.push(wisps(soft));
  yield; y.extra.push(...goods.meshes()); goods = hung = null;
}

/** Trolleys, baskets, balloons, and glass doors that forgot to close. */
function entrance(y: Yard, b: Boards): void {
  const { kit: k, rnd } = y, D = 104, door: Paint = { color: "#f4f8fb" }, glass: Paint = { color: "#9fdcf0", glow: 0.25, foot: 1 };
  for (let i = 0; i < 7; i++) trolley(k, 4 + i * 11, FLOOR, 41, 0, 1.25, i % 2 ? "#2ec4c6" : RED); trolley(k, 66, FLOOR, -34, 0.5, 1.4, YELLOW); trolley(k, -88, FLOOR, 40, 2.7, 1.2);
  // Stacks of baskets.
  for (const [x, z, n] of [[-78, -34, 6], [-66, -40, 4], [84, -34, 5]] as const) { k.put(x, FLOOR, z, rnd()); for (let i = 0; i < n; i++) { k.box(0, i * 2.3, 0, 8, 3.6, 5.6, { color: i % 2 ? RED : "#ff5a6a" }, { tip: 1.12, under: true, top: { color: "#a81f30" } }); k.box(0, i * 2.3 + 3.2, 0, 9.4, 0.5, 6.7, { color: "#ffffff" }); } k.beam([-4.4, n * 2.3 + 1, 0], [-2.6, n * 2.3 + 6, 0], 0.4, { color: "#17131f" }); k.beam([4.4, n * 2.3 + 1, 0], [2.6, n * 2.3 + 6, 0], 0.4, { color: "#17131f" }); k.beam([-2.6, n * 2.3 + 6, 0], [2.6, n * 2.3 + 6, 0], 0.7, { color: "#17131f" }); }
  // The doors: a frame over the road, and glass to both sides of it.
  k.put(D, FLOOR, 0); for (const e of [-1, 1]) { k.box(0, 0, e * 15.5, 2.4, 33, 2.2, door); k.box(-1.3, 1, e * 14.3, 0.2, 24, 0.4, { color: "#7dffc0", glow: 2 }); const far = e > 0 ? Z1 : -62; for (let z = e * 16.6; Math.abs(z) < Math.abs(far) - 2; z += e * 14) { const to = Math.abs(z + e * 14) > Math.abs(far) ? far : z + e * 14, l = Math.abs(to - z), m = (z + to) / 2; k.box(0, 0, to, 1.1, 33, 1.1, door); k.box(0, 0, m, 0.9, 1.6, l, door); k.box(0, 24.4, m, 0.9, 0.9, l, door); k.box(0, 32, m, 1, 1, l, door); k.box(0, 25.3, m, 0.3, 6.7, l, glass, { under: true }); for (const h of [5, 13]) for (const g of [0.25, 0.7]) k.beam([0, h, m + l * (g - 0.55)], [0, h + 5, m + l * (g - 0.3)], 0.22, { color: "#d8f6ff", glow: 0.7 }); } }
  k.box(0, 24, 0, 2.6, 9, 31, { color: "#0f6f5c", foot: 1 }, { under: true }); for (const e of [-1, 1]) k.quad([e * 1.36, 25, -e * -14], [e * 1.36, 25, -e * 14], [e * 1.36, 32, -e * 14], [e * 1.36, 32, -e * -14], { color: "#ffffff", cell: b.shut, glow: 0.9 }); k.box(-1.6, 23.2, 0, 1.2, 1, 3, { color: "#17131f" }); k.ball(-2.3, 23.7, 0, 0.35, { color: RED, glow: 4 }, 1, 0); y.lamp(D - 2, 23, 0, "#dffcff", { size: 3, power: 1.6, reach: 30, bright: 0.4 });
  // Balloons that somebody tied to a brick.
  for (const [x, z, n, h] of [[126, 32, 15, 26], [142, -32, 12, 22], [-104, -34, 13, 24]] as const) { k.put(x, FLOOR, z); k.box(0, 0, 0, 5, 2.4, 3, { color: "#c8553a" }); for (let i = 0; i < n; i++) { const a = i * 2.4, r = 1.8 + Math.sqrt(i) * 2.3, u: V3 = [Math.cos(a) * r, h + ((i * 7) % 5) * 2.4 - r * 0.6, Math.sin(a) * r]; k.beam([0, 2.4, 0], [u[0], u[1] - 3, u[2]], 0.1, { color: "#ffffff" }); k.ball(...u, 2.7, { color: [RED, YELLOW, "#2ec4c6", "#ff7ab4", "#8a6cff"][i % 5], glow: 0.25 }, 1.2, 1, 0.75); } }
  // Small ones wait for a trolley that they can reach.
  for (let i = 0; i < 16; i++) { const x = 6 + i * 5.6; y.people.add(x, FLOOR, 15.6 + rnd() * 3, 1 + rnd() * 0.2, { close: true }); }
}

/** Hills of oranges, apples, lemons and one very large melon. A few have rolled away. */
function fruit(y: Yard, b: Boards): void {
  const { kit: k, rnd } = y, OR = ["#ff8a1f", "#ff9f2e", "#ff7a12"], AP = ["#e8323f", "#f04a4a", "#c8242f"], LE = ["#ffe14a", "#ffd62e"], LI = ["#8fd63a", "#a4e34a"];
  if (software) hill(y, 338, 22, 5, 3.8, OR); else hill(y, 350, 30, 4, 3.8, OR); hill(y, 292, -78, software ? 4 : 5, 3, OR); hill(y, 418, -92, software ? 4 : 5, 3.4, AP); hill(y, 222, -122, 4, 2.8, LE); hill(y, 320, -196, 5, 3, LI); hill(y, 214, -60, 4, 2.6, AP); hill(y, 406, -30, 4, 3, LE); hill(y, 372, -178, 4, 3.2, OR);
  // A melon as big as a hall, with a slice out of it.
  k.put(414, y.ground(414, -230), -230, 0.4); k.round(0, 0, 0, [[9, 0], [19, 7], [22, 17], [19, 27], [9, 34], [0, 35]], 18, (_, i) => ({ color: i % 3 === 0 ? "#1f6f3a" : "#46a84f" })); k.pole(0, 34, 0, 0.9, 4, { color: "#7a8a3a" }); for (const [px, pz, a] of [[372, -222, 2.4], [396, -138, 1.6]] as const) { k.put(px, y.ground(px, pz), pz, a); for (const e of [-1, 1]) k.round(0, 0, e * 0.9, [[0, 0], [0.1, 0.1]], 3, { color: RED }); for (let i = 0; i < 8; i++) { const p = (i / 8) * Math.PI, q = ((i + 1) / 8) * Math.PI, at = (t: number, r: number, z: number): V3 => [Math.cos(t) * r, 11 - Math.sin(t) * r, z]; for (const e of [-1, 1]) { const A: V3 = [0, 11, e * 1.3], B = at(p, 9.6, e * 1.3), C = at(q, 9.6, e * 1.3); if (e > 0) k.tri(A, C, B, { color: "#ff4a55", glow: 0.15 }); else k.tri(A, B, C, { color: "#ff4a55", glow: 0.15 }); const o1 = at(p, 11, e * 1.3), o2 = at(q, 11, e * 1.3); if (e > 0) k.quad(B, C, o2, o1, { color: "#f2ffe0" }); else k.quad(C, B, o1, o2, { color: "#f2ffe0" }); k.ball(...at((p + q) / 2, 6, e * 1.36), 0.4, { color: "#17131f" }, 1.6, 0); } k.quad(at(p, 11, -1.3), at(p, 11, 1.3), at(q, 11, 1.3), at(q, 11, -1.3), { color: "#2f8f46" }); k.quad(at(q, 11, -1.3), at(q, 11, 1.3), at(p, 11, 1.3), at(p, 11, -1.3), { color: "#2f8f46" }); } }
  // The ones that got away, on the mats next to the road.
  for (const [s, side, col] of [[238, 1, 0], [300, -1, 1], [334, 1, 0], [352, 1, 2], [408, 1, 0], [432, -1, 0], [462, -1, 1], [520, 1, 2], [540, -1, 0]] as const) { if (over(s)) continue; const r = 1.5 + rnd() * 0.5, q = y.at(s, side * (y.wall(s, side) + r + 1)); if (y.blocks(q.x, q.z, q.y, y.main, r)) continue; k.put(q.x, Math.min(q.y, y.ground(q.x, q.z) + 0.2), q.z); k.ball(0, r, 0, r, { color: [OR, AP, LI][col][0], glow: 0.12 }, 1, software ? 0 : 1, 0.6); for (const e of [-1, 1]) { k.ball(e * r * 0.36, r * 1.25, r * 0.86, r * 0.2, { color: "#ffffff" }, 1.2, 0, 1); k.ball(e * r * 0.36, r * 1.25, r * 1.03, r * 0.1, { color: "#17131f" }, 1.2, 0, 1); } }
  // Bananas hang from above like the roof of a stadium.
  for (const [x, z] of [[318, -40], [372, -128], [300, -150]] as const) { if (!software && x === 318) continue; const h = 34; k.put(x, h, z, rnd() * 3); k.beam([0, 6, 0], [0, CEILING - h, 0], 0.4, { color: "#8a6a3a" }); for (let i = 0; i < 7; i++) { const a = i * 0.9, C = Math.cos(a), N = Math.sin(a); k.beam([C * 0.6, 6, N * 0.6], [C * 4, 3, N * 4], 1.7, { color: "#ffe14a", glow: 0.12 }); k.beam([C * 4, 3.1, N * 4], [C * 4.6, -2.4, N * 4.6], 1.6, { color: "#ffd62e", glow: 0.12 }); k.beam([C * 4.6, -2.3, N * 4.6], [C * 4, -4, N * 4], 0.8, { color: "#7a5a2a" }); } }
  // Price tags on sticks, as big as houses.
  for (const [x, z, t, cell] of [[312, 8, -1.2, part(b.tills, 3)], [326, -62, 1.1, part(b.tills, 3)], [398, -62, -2.2, part(b.tills, 3)]] as const) { const g = y.ground(x, z); if (y.free(x, z) < 1 || !software && x === 312) continue; k.put(x, g, z, t); k.pole(0, 0, 0, 0.5, 17, { color: "#ffffff" }); k.box(0, 14, 0, 9.6, 9.6, 0.6, { color: "#c8182c", foot: 1 }, { under: true }); k.board(0, 14.4, 0.4, 8.8, 8.8, cell, 0.6); k.quad([4.4, 14.4, -0.4], [-4.4, 14.4, -0.4], [-4.4, 23.2, -0.4], [4.4, 23.2, -0.4], { color: "#ffffff", cell, glow: 0.6 }); }
}

/** Two aisles next to each other, a tower of tins that has been about to fall for years, and a box of flakes with a hole in it. */
function* aisles(y: Yard, b: Boards): Steps {
  const { kit: k, rnd } = y, food = [b.cereal, b.cereal, b.tins], pets = [b.pets, b.pets, b.toys];
  shelf(y, 78, -264.6, 0, 336, food); yield; shelf(y, 98, -232.4, Math.PI, 252, food, { strip: "#ffb43d" }); yield; shelf(y, 98, -213.6, 0, 252, pets, { strip: "#ff7ab4" }); yield; shelf(y, 30, -186.6, Math.PI, 210, pets, { strip: "#ff7ab4" }); yield;
  shelf(y, 348, -284, 0, 182, [b.tins, b.cereal, b.pets], { strip: "#6fc27f" }); yield;
  // What you drive towards at the end of an aisle.
  shelf(y, -120, -223, -Math.PI / 2, 98, [b.tins, b.toys], { strip: RED }); shelf(y, -250, -176, 0, 252, [b.tins, b.cereal, b.toys], { strip: "#2ec4c6" }); yield;
  hang(k, -106, 17, -230, -Math.PI / 2, 52, 13, b.sale, 1.1); hang(k, 236, 26, -246, -Math.PI / 2, 26, 6.5, b.cookie, 0.9); hang(k, 40, 27, -246, -Math.PI / 2, 26, 6.5, b.soup, 0.9); hang(k, 60, 27, -200, Math.PI / 2, 26, 6.5, b.socks, 0.9); if (software) hang(k, 150, 27, -200, Math.PI / 2, 24, 6, b.wet, 0.8);
  for (const [x, w, cell] of [[104, 44, b.cookie], [50, 40, b.soup]] as const) { k.put(x, y.ground(x, -178) + 12, -177.7, 0); k.box(0, -1, -0.3, w + 2, w / 4 + 2, 0.4, { color: "#ffffff", foot: 1 }); k.board(0, 0, 0, w, w / 4, cell, 0.5); }
  // The tower: every layer a little beside the one below it.
  const tx = -58, tz = -223, g = y.ground(tx, tz); k.put(tx, g, tz); let ox = 0, oz = 0; const LAY = [7, 7, 6, 6, 5, 4, 4, 3, 2, 1]; k.round(0, 0, 0, [[10.6, 0], [10.6, 1.2], [0, 1.3]], 14, { color: RED });
  LAY.forEach((n, i) => { const R = n === 1 ? 0 : n * 1.28, h = 1.3 + i * 4.15; for (let q = 0; q < n; q++) { const a = (q / n) * 6.283 + i * 0.5; tin(k, ox + Math.cos(a) * R, h, oz + Math.sin(a) * R, ["#d8323f", "#f0a81f", "#2f8f4a", "#2f7fd0"][(q + i) % 4], 1.29, false); } k.round(ox, h - 0.1, oz, [[R + 1.7, 0], [R + 1.7, 0.25], [0, 0.3]], 12, { color: "#e9d9b8" }); ox += 0.42 * Math.sin(i * 1.3 + 0.5); oz += 0.36 * Math.cos(i * 1.7); });
  dance(y, tx + ox, g + 1.3 + LAY.length * 4.15, tz + oz, 1.2, (q) => gnome(q, 0, 0, 0, "#2ec4c6"), { high: 0.25, lean: 0.16, speed: 2.4 }); y.lamp(tx, g + 52, tz, YELLOW, { size: 4, power: 1.4, reach: 40, bright: 0.4 });
  // The way behind the cereal goes straight through the largest box in the shop.
  { const x = -39, w = 5.3, H = 6.9, T = 24, z0 = -232.6, z1 = -213.4, base = y.at(54, 0, 0, y.t.paths[1]).y; k.put(x, base, (z0 + z1) / 2); const Z = (z1 - z0) / 2, card: Paint = { color: "#ff8a1f" }, into: Paint = software ? { color: "#d9b88a" } : { color: "#a8793f", foot: 0.45 };
    for (const e of [-1, 1]) { const X = e * w, O = e * (w + 1.9); k.quad(...((e > 0 ? [[X, -0.6, -Z], [X, -0.6, Z], [X, H, Z], [X, H, -Z]] : [[X, -0.6, Z], [X, -0.6, -Z], [X, H, -Z], [X, H, Z]]) as [V3, V3, V3, V3]), into); k.quad(...((e > 0 ? [[O, -1, Z], [O, -1, -Z], [O, T, -Z], [O, T, Z]] : [[O, -1, -Z], [O, -1, Z], [O, T, Z], [O, T, -Z]]) as [V3, V3, V3, V3]), { color: "#e86f10" }); k.quad(...((e > 0 ? [[X, H - 0.5, -Z], [X, H - 0.5, Z], [X, H, Z], [X, H, -Z]] : [[X, H - 0.5, Z], [X, H - 0.5, -Z], [X, H, -Z], [X, H, Z]]).map((v) => [v[0] - e * 0.06, v[1] - 1.6, v[2]]) as unknown as [V3, V3, V3, V3]), { color: YELLOW, glow: 2.6 });
      for (const f of [-1, 1]) { const A = f * Math.min(X * f, O * f), B = f * Math.max(X * f, O * f); k.quad([A, -1, f * Z], [B, -1, f * Z], [B, H, f * Z], [A, H, f * Z], card); } }
    k.quad([-w, H, -Z], [w, H, -Z], [w, H, Z], [-w, H, Z], into);
    if (!software) { const flake = dice(47), FL = ["#e8942a", "#ffc766", "#b8681a", "#ffdc8c"];
      // Flakes that stayed stuck to the inside, in heaps at the bottom and a few higher up.
      for (let i = 0; i < 170; i++) { const e = i % 2 ? 1 : -1, z = -Z + 1 + flake() * (Z * 2 - 2), at = i % 5 ? flake() ** 2.2 * 1.7 : 1.5 + flake() * (H - 3.2), r = 0.2 + flake() * 0.28, X = e * (w - 0.05 - flake() * 0.04), v = (a: number): V3 => [X, at + Math.sin(a) * r * (0.7 + 0.5 * ((a * 7 + i) % 1)), z + e * Math.cos(a) * r * 1.2]; for (let n = 1; n < 5; n++) k.tri(v(i), v(i + n * 1.047), v(i + (n + 1) * 1.047), { color: FL[i % 4], glow: 0.22 }); }
      // And the pictures of the outside, which shine through the card.
      for (let i = 0; i < 4; i++) for (const e of [-1, 1]) { const z = -Z + 3.4 + i * 5.7, X = e * (w - 0.1); k.quad([X, 1.6, z - e * 1.9], [X, 1.6, z + e * 1.9], [X, 5.4, z + e * 1.9], [X, 5.4, z - e * 1.9], { color: "#ffb066", cell: part(b.cereal, (i + (e > 0 ? 2 : 0)) % 4), glow: 0.25 }); } }
    for (const f of [-1, 1]) { const O = f * (w + 1.9); k.quad([-O, H, f * Z], [O, H, f * Z], [O, T, f * Z], [-O, T, f * Z], { color: "#ffffff", cell: part(b.cereal, 0), glow: 0.35 }); for (let i = 0; i < 7; i++) { const a = (i / 6) * Math.PI, r = i % 2 ? 1.6 : 0.8; k.tri([Math.cos(a) * w - 1, H * 0.5 + Math.sin(a) * H * 0.5, f * (Z + 0.05)], [Math.cos(a) * w + 1, H * 0.5 + Math.sin(a) * H * 0.5, f * (Z + 0.05)], [Math.cos(a) * (w + r), H * 0.5 + Math.sin(a) * (H * 0.5 + r), f * (Z + 0.5)], into); } }
    k.quad([-w - 1.9, T, Z], [w + 1.9, T, Z], [w + 1.9, T, -Z], [-w - 1.9, T, -Z], { color: "#ffb45a" }); y.light.add(x, base + 5, (z0 + z1) / 2, "#ffc98a", 1.6, 18); for (let i = 0; i < 12; i++) { const e = i % 2 ? 1 : -1; k.ball(e * (w - 0.35 - rnd() * 0.3), 0.2, -Z + rnd() * Z * 2, 0.5, { color: "#e8a13a" }, 0.5, 0); } }
  // Toys that came down from their shelf to watch.
  for (const [x, z, t, kind] of [[-104, -212, -1.57, 0], [-104, -226, -1.57, 1], [-104, -240, -1.57, 0], [-104, -199, -1.57, 2]] as const) dance(y, x, y.ground(x, z), z, t, (q) => { for (const e of [-1, 0, 1]) if (kind === 0) gnome(q, e * 3.4, 0, 0, ["#3d7bff", "#2ec4c6", "#8a5ad0"][e + 1], e ? RED : YELLOW); else if (kind === 1) teddy(q, e * 4.4, 0, 0, e ? "#c98a4e" : "#a86f3c"); else tin(q, e * 3.4, 0, 0, e ? "#d8323f" : "#2f8f4a"); }, { speed: 4 + kind });
  for (let i = 0; i < 34; i++) { const x = -90 + i * 4.6 + rnd() * 2, z = -260.6 - rnd() * 1.6; if (y.free(x, z) > 0.8) y.people.add(x, y.ground(x, z), z, 1 + rnd() * 0.2, { close: true, flag: rnd() < 0.08 }); }
}

/** A freezer with its door open. You drive along its shelves, and one side of it is open so that you see the whole bend. */
function freezer(y: Yard, b: Boards): void {
  const { kit: k, main, rnd } = y, from = 1168, to = 1322, H = 17, W = (s: number) => -y.wall(s, -1) - 1;
  if (!software) iceCave(y, from, to, H, (s) => [W(s), y.wall(s, 1) + 1.2], b.frozen);
  else sweep(k, main, from, to, 5, (s) => { const l = W(s), r = y.wall(s, 1) + 1; return [[r, H - 2.4], [r, H], [0, H + 0.5], [l, H], [l, 11.4], [l, 10.6], [l, 5.6], [l, 4.8], [l, -1]]; }, (i, j) => (j === 0 ? { color: "#ffffff", glow: 0.5 } : j === 4 || j === 6 ? { color: "#c8f2ff", glow: 2 } : { color: j < 3 ? "#cfeeff" : i % 2 ? "#a9ddf6" : "#bce7fb", glow: 0.18, foot: 0.8 }));
  sweep(k, main, from, to, 5, (s) => { const l = W(s) - 1.2, r = y.wall(s, 1) + 1.6; return [[r, H - 2.4], [r, H + 1.4], [l, H + 1.4], [l, -2]]; }, (_, j) => ({ color: j === 1 ? "#dfe9f2" : "#f4f9fd", foot: 0.8 }), false);
  for (let s = from + 9, i = 0; s < to - 6; s += 17, i++) { const q = y.at(s, W(s) - 1.35); k.put(q.x, q.y, q.z, q.turn); k.quad([5.6, 3.6, 0], [-5.6, 3.6, 0], [-5.6, 14, 0], [5.6, 14, 0], { color: "#ffffff", cell: part(b.frozen, i % 4), glow: 0.3 }); k.quad([8.4, 1.4, 0.02], [-8.4, 1.4, 0.02], [-8.4, 2.6, 0.02], [8.4, 2.6, 0.02], { color: ICE, glow: 1.4 }); }
  for (let s = from; s <= to; s += 22) { const q = y.at(s, y.wall(s, 1) + 1.2); k.put(q.x, q.y, q.z, q.turn); k.box(0, -1.4, 0, 1, H + 1, 0.9, { color: "#eef6fb" }); k.box(0, 0, -0.5, 0.3, H - 2, 0.12, { color: ICE, glow: 2.2 }); }
  for (let s = from + 5, i = 0; s < to; s += 8, i++) { const l = W(s), q = y.at(s, l + 0.2); k.put(q.x, q.y, q.z, q.turn); if (software) for (const [h, tall] of [[1.3, 3.3], [6.2, 4.2], [12, 4.2]] as const) k.quad([-3.2, h, 0.1], [3.2, h, 0.1], [3.2, h + tall, 0.1], [-3.2, h + tall, 0.1], { color: "#ffffff", cell: part(b.frozen, (i + Math.round(h)) % 4), glow: 0.3 });
    const r = y.at(s, 0, H - 0.2); k.put(r.x, r.y, r.z, r.turn); if (software) k.quad([-2.6, 0.4, -1.1], [2.6, 0.4, -1.1], [2.6, 0.4, 1.1], [-2.6, 0.4, 1.1], { color: "#ffffff", glow: 2.6 }); y.light.add(r.x, r.y - 6, r.z, "#8fdcff", 1, 22);
    // Icicles along the open edge.
    for (let n = 0; n < 3; n++) { const e = y.at(s + n * 2.6, y.wall(s, 1) + 0.9, H - 2.4); k.put(e.x, e.y, e.z); const long = 1 + rnd() * 3; k.round(0, -long, 0, [[0, 0], [0.45, long]], 5, { color: "#dff6ff", glow: 0.5 }); } }
  // Frost that grew around the mouths: clumps down the sides, and thin ice from above.
  if (!software) { const ice = dice(53); for (const s of [from, to]) for (let i = 0; i < 44; i++) { const top = i % 2 === 0, side = i % 4 === 1 ? 1 : -1, lat = top ? -y.wall(s, -1) + ice() * (y.wall(s, -1) + y.wall(s, 1)) : side * (y.wall(s, side) + 0.9 + ice() * 0.4), up = top ? H - 2.4 : ice() ** 1.6 * (H - 3), p = y.at(s, lat, up), r = 0.35 + ice() * 0.6; k.put(p.x, p.y, p.z); if (top) { k.round(0, -r * 3.4, 0, [[0, 0], [r * 0.45, r * 3.4]], 5, { color: "#e6f8ff", glow: 0.55 }); k.ball(0, 0, 0, r * 1.2, { color: "#f4fcff", glow: 0.25 }, 0.55, 0, 0.8); } else k.ball(0, 0, 0, r * 1.3, { color: "#eefaff", glow: 0.2 }, 0.8, 0, 0.65); } }
  // The door stands wide open, flat along the aisle between the wall and the shelf, with a handle that nobody of this size can reach.
  { const q = y.at(from, W(from) - 0.55), a = y.at(from - 13, 0).turn + Math.PI; k.put(q.x, q.y, q.z, a); k.box(13, -1.4, 0, 26, H + 2.8, 1, { color: "#f4f9fd" }); k.box(13, 0.6, -0.55, 23, H - 1.6, 0.2, { color: "#a9ddf6", glow: 0.3 }); k.box(23.5, 4, -0.8, 1.2, 9, 0.6, { color: "#8fa6b8" }); for (const [u, n] of [[6.5, 0], [17, 3]] as const) k.quad([u + 4.5, 4, -0.7], [u - 4.5, 4, -0.7], [u - 4.5, 13, -0.7], [u + 4.5, 13, -0.7], { color: "#ffffff", cell: part(b.frozen, n), glow: 0.3 }); }
  // In the bend: a mountain of ice with lollies in it.
  const mx = 152, mz = -152, g = y.ground(mx, mz); for (const [dx, dz, r, h] of [[0, 0, 13, 15], [-15, 6, 9, 9], [6, 13, 8, 7], [4, -14, 8, 8], [-24, -4, 7, 5]]) { k.put(mx + dx, y.ground(mx + dx, mz + dz) - 0.5, mz + dz, dx); k.round(0, 0, 0, [[r, 0], [r * 0.72, h * 0.45], [r * 0.3, h * 0.85], [0, h]], 7, (j) => ({ color: j ? "#ffffff" : "#bfe9ff", glow: 0.12 }), { smooth: false }); }
  for (const [dx, dz, t, col, col2] of [[-8, 9, 0.3, "#ff5fa8", "#ffe14a"], [9, -5, -0.4, "#ff8a1f", "#ff3347"], [-13, -8, 0.8, "#6fe38c", "#4cc9f0"]] as const) { k.put(mx + dx, g + 3, mz + dz, t); k.box(0, 0, 0, 1.6, 7, 0.8, { color: "#e0b880" }); k.box(0, 6, 0, 7, 8, 2.6, { color: col, glow: 0.15 }, { under: true }); k.box(0, 14, 0, 7, 5, 2.6, { color: col2, glow: 0.15 }); k.box(0, 19, 0, 7, 1.8, 2.6, { color: col2, glow: 0.15 }, { tipX: 0.6, tip: 0.7 }); }
  // A snowman, who is the only one that likes it here.
  dance(y, 128, y.ground(128, -160), -160, 0.6, (q) => { q.ball(0, 1.8, 0, 2, { color: "#ffffff" }); q.ball(0, 4.6, 0, 1.4, { color: "#ffffff" }); q.ball(0, 6.8, 0, 1, { color: "#ffffff" }); q.beam([0, 6.8, 0.9], [0, 6.7, 2.2], 0.3, { color: "#ff8a1f" }); for (const e of [-1, 1]) q.ball(e * 0.36, 7.1, 0.86, 0.14, { color: "#17131f" }, 1, 0); q.round(0, 7.5, 0, [[1.3, 0], [1.3, 0.2], [0.8, 0.2], [0.8, 1.6], [0, 1.6]], 9, { color: RED }); }, { high: 0.3, speed: 2.6 });
}

/** A mop that fell over, the puddle it was meant for, and a robot that cleans on its own all night. */
function cleaning(y: Yard, b: Boards): void {
  const { kit: k, rnd, main } = y, j = y.t.jumps.find((q) => !q.path)!, lip = y.at(j.s, 0), px = lip.x - j.hole / 2, pz = lip.z;
  shelf(y, 26, -118.4, 0, 196, [b.clean, b.clean, b.tins], { strip: "#3d9bff" });
  // The puddle, with foam. It is what you see through the gap in the road.
  const water = software ? k : new Kit(y.light, true); water.put(px, FLOOR + 0.1, pz); for (const [dx, dz, r, col] of [[0, 0, 24, "#4ab8ef"], [9, 15, 15, "#4ab8ef"], [-10, 18, 13, "#4ab8ef"], [0, 1, 19, "#7fd4fa"], [-2, 17, 9, "#7fd4fa"]] as const) water.round(dx, r === 24 ? 0 : r > 18 ? 0.04 : r > 10 ? 0.02 : 0.05, dz, [[r, 0], [0, 0.01]], 18, software ? { color: col, glow: 0.35, foot: 1 } : { color: r > 18 || r === 13 || r === 15 ? "#1a4f8c" : "#2468a4", foot: 1 });
  if (!software) { const m = water.whole(false); m.material = shopFloor(ringAt(y, OVER.melon, 9, 14.5, 30), ringAt(y, OVER.nut, 4.5, 15.2, 32), true); y.extra.push(m); }
  k.put(px, FLOOR + 0.1, pz);
  for (let i = 0; i < 26; i++) { const a = rnd() * 6.28, r = 12 + rnd() * 12, q = 0.7 + rnd() * 1.6; k.ball(Math.cos(a) * r * 0.9, q * 0.35, Math.sin(a) * r, q, { color: i % 3 ? "#ffffff" : "#d8f4ff", glow: 0.25 }, 1, software ? 0 : 1, 0.8); }
  for (const [dx, dz, t] of [[-3, 17.5, 0.35], [14, 24, -0.5]] as const) { k.put(px + dx, FLOOR, pz + dz, -Math.PI / 2 + t); for (const e of [-1, 1]) k.quad(...((e > 0 ? [[-4.4, 0, 3.4], [4.4, 0, 3.4], [3.2, 13, 0.3], [-3.2, 13, 0.3]] : [[4.4, 0, -3.4], [-4.4, 0, -3.4], [-3.2, 13, -0.3], [3.2, 13, -0.3]]) as [V3, V3, V3, V3]), { color: YELLOW, glow: 0.2 }); k.quad([-3.6, 5, 2.35], [3.6, 5, 2.35], [3.4, 6.9, 1.9], [-3.4, 6.9, 1.9], { color: "#ffffff", cell: b.wet, glow: 0.3 }); }
  // The mop lies across, below the road.
  { const s = j.s - 19, q = y.at(s, 0); k.put(q.x, FLOOR, q.z, q.turn); k.beam([0, 1.1, -46], [0, 1.1, 17], 2, { color: "#3d9bff" }); k.beam([0, 1.1, -46], [0, 1.1, -50], 2.6, { color: RED }); k.box(0, 0, 18, 7, 3, 3.4, { color: "#ffffff" }); for (let i = 0; i < 15; i++) { const a = -0.9 + (i / 14) * 1.8, l = 7 + (i % 3) * 1.6; k.beam([Math.sin(a) * 2, 1.4, 19], [Math.sin(a) * l, 0.6, 19 + Math.cos(a) * Math.min(l, 4.2)], 1.1, { color: i % 2 ? "#f4f6ff" : "#cfe0ee" }); } }
  // Mops that stand up look like palms.
  for (const [x, z, h, col] of [[-56, -74, 30, "#ff5fa8"], [4, -66, 36, "#2ec4c6"], [92, -72, 32, "#ff9f1c"], [-250, -146, 30, "#3d9bff"]] as const) { if (y.free(x, z) < 3) continue; k.put(x, y.ground(x, z), z, rnd() * 3); k.round(0, 0, 0, [[6.5, 0], [7.4, 8.5]], 12, { color: col }); k.round(0, 8.5, 0, [[7.9, 0], [7.9, 0.8], [0, 0.6]], 12, { color: "#ffffff" }); k.pole(0, 0, 0, 0.75, h, { color: "#ffe9b0" }); k.round(0, h - 1, 0, [[1.8, 0], [1.8, 2.4], [0, 3]], 8, { color: col }); for (let i = 0; i < 16; i++) { const a = (i / 16) * 6.283, r = 5 + (i % 3), C = Math.cos(a), N = Math.sin(a), Q: Paint = { color: i % 2 ? "#f4f6ff" : "#d3e2ee" }; k.beam([C, h + 1, N], [C * r, h + 1.6, N * r], 1, Q); k.beam([C * r, h + 1.8, N * r], [C * (r + 1.6), h - 6 - (i % 4), N * (r + 1.6)], 1, Q); } }
  // Bottles as high as towers.
  for (const [x, z, h, col, cap] of [[-88, -78, 20, "#ff5fa8", "#ffffff"], [-108, -68, 15, "#b6e33a", "#2f8f4a"], [-28, -74, 17, "#3d9bff", YELLOW], [62, -74, 22, "#ffb43d", RED], [122, -70, 16, "#8a6cff", "#ffffff"], [-232, -134, 18, "#ff5f5f", "#ffffff"], [-212, -140, 23, "#2ec4c6", YELLOW], [-352, -128, 19, "#b6e33a", RED], [-362, -104, 24, "#3d9bff", "#ffffff"], [-358, -66, 16, "#ff9f1c", "#ffffff"]] as const) { if (y.free(x, z) < 5) continue; const r = h * 0.24; k.put(x, y.ground(x, z), z, rnd() * 6); k.round(0, 0, 0, [[r, 0], [r * 1.06, h * 0.1], [r, h * 0.62], [r * 0.4, h * 0.78], [r * 0.36, h * 0.86]], 12, { color: col, glow: 0.08 }); k.round(0, h * 0.86, 0, [[r * 0.5, 0], [r * 0.5, h * 0.12], [0, h * 0.13]], 10, { color: cap }); for (const e of [0, Math.PI]) { k.put(x, y.ground(x, z), z, 0.3 + e); k.box(0, h * 0.18, r * 0.86, r * 1.3, r * 1.3, r * 0.34, { color: "#ffffff" }); k.board(0, h * 0.18, r * 1.05, r * 1.24, r * 1.24, part(b.clean, Math.floor(h) % 3), 0.2); } }
  // The robot. It has a lamp, a brush and no friends.
  { const q = new Kit(y.light, true); q.put(0, 0, 0); q.round(0, 0.5, 0, [[7.6, 0], [8.4, 0.8], [8.4, 2.8], [7.2, 4], [0, 4.3]], 20, (i) => ({ color: i === 1 ? "#5a6a78" : "#f4f8fb" })); q.round(0, 4.2, 0, [[2.6, 0], [2.2, 0.9], [0, 1]], 14, { color: "#2ec4c6", glow: 0.8 }); q.box(8, 1.2, 0, 1, 2.6, 8, { color: "#17203f" }); for (const e of [-1, 1]) { q.ball(8.5, 2.9, e * 2, 0.85, { color: "#9ff0ff", glow: 2.4 }, 1.1, 1); q.beam([8.9, 4.3, e * 0.9], [8.9, 3.6, e * 3.2], 0.4, { color: "#f4f8fb" }); q.beam([8.7, 1.3, e * 1.5], [8.8, 1.7, 0], 0.26, { color: "#9ff0ff", glow: 2 }); for (let i = 0; i < 6; i++) q.beam([4, 0.6, e * 7.4], [4 + Math.cos(i) * 3.4, 0.2, e * 7.4 + Math.sin(i) * 3.4], 0.35, { color: "#ffb43d" }); } q.pole(-5, 4, 0, 0.18, 5, { color: "#5a6a78" }); q.ball(-5, 9.2, 0, 0.6, { color: RED, glow: 3.6 }, 1, 0);
    const m = q.whole(true); y.extra.push(m); y.moving.push((t) => { const a = t * 0.22, x = 176 + Math.cos(a) * 30, z = -54 + Math.sin(a) * 15; m.position.set(x, FLOOR, z); m.rotation.y = -Math.atan2(Math.cos(a) * 15, -Math.sin(a) * 30); }); }
  // Offers on pallets, wherever there was room.
  const offers = [[-268, -118, 0.2, b.cereal, 3, 3], [-300, -132, -0.2, b.pets, 3, 4], [-176, -126, 0.3, b.toys, 3, 3], [-146, -132, -0.15, b.cereal, 4, 4], [-122, -122, 0.1, b.tins, 3, 2], [-366, -84, 1.4, b.toys, 3, 4], [-368, -28, 1.7, b.cereal, 4, 4], [-362, 6, 1.5, b.tins, 3, 3], [-340, 40, 2.6, b.pets, 4, 3], [-300, 44, 3, b.clean, 4, 4], [-262, 42, 3.3, b.toys, 3, 3], [-232, -30, 0.2, b.tins, 3, 2], [-272, -46, 0.5, b.cereal, 4, 3], [-150, -52, -0.3, b.pets, 3, 3], [-124, -40, 0.4, b.clean, 3, 2], [-292, -30, 0.9, b.pets, 3, 2], [232, 40, 3, b.toys, 3, 3], [206, 44, 3.3, b.cereal, 4, 4], [180, 40, 2.9, b.tins, 3, 2], [128, -84, 0.2, b.toys, 3, 2], [214, -28, 0.3, b.pets, 3, 3]] as const; for (const [x, z, t, cell, wide, rows] of offers) if (software || !(x > 150 || x < -260 && z < 20 || x === -272 || x === -150 || x === -300 || x === -340)) pile(y, x, z, t, cell, { wide, rows });
  trolley(k, -374, y.ground(-374, -112), -112, 0.9, 1.6, YELLOW);
  // The left sock. The right one was never found.
  { const q = y.at(1664, y.wall(1664, 1) + 8); sock(k, q.x, y.ground(q.x, q.z), q.z, q.turn + 0.6, 2.8); }
  // Toys on a shelf between the start and the puddle, and the stage in front of it.
  shelf(y, 30, -46, 0, 126, [b.toys, b.toys, b.cereal], { rows: 3, strip: "#2ec4c6" }); shelf(y, 30, -63.6, Math.PI, 126, [b.toys, b.tins], { rows: 3, strip: "#2ec4c6" });
  for (const [s, side, kind] of [[1494, -1, 0], [1522, -1, 1], [1560, 1, 2], [1626, 1, 1], [1748, 1, 0], [1826, 1, 1]] as const) { const q = y.at(s, side * (y.wall(s, side) + 3.6)); if (y.blocks(q.x, q.z, q.y, main, 1) || y.taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < t.r + 5)) continue; dance(y, q.x, y.ground(q.x, q.z), q.z, q.turn + (side > 0 ? Math.PI : 0), (w) => { for (const e of [-1, 0, 1]) if (kind === 0) gnome(w, e * 3.2, 0, 0, ["#3d7bff", "#2f8f4a", "#ff9f1c"][e + 1]); else if (kind === 1) teddy(w, e * 4.2, 0, 0, e ? "#c98a4e" : "#e9e2d6"); else tin(w, e * 3.2, 0, 0, ["#d8323f", "#f0a81f", "#2f7fd0"][e + 1]); }); }
}

/** What lies beside the belt to make you want it: two shelves of sweets along both sides of a till that is `l` long, below a rail of steel. All of it is flat on the till. */
function sweets(k: Kit, l: number, wide: number, seed: number): void {
  const PACKS = ["#e8323f", "#ffb01f", "#7a3fd0", "#1f9e6a", "#ff6fae", "#2f7fe0", "#f4ead6", "#8a4a2a"];
  for (const e of [-1, 1]) {
    const f = (x0: number, x1: number, y0: number, y1: number, out: number, q: Paint) => { const z = e * (wide / 2 + out); k.quad([e * x0, y0, z], [e * x1, y0, z], [e * x1, y1, z], [e * x0, y1, z], q); }, h = l / 2;
    f(-h, h, 0.9, 2.62, 0.02, { color: "#2a2440" }); f(-h, h, 2.62, 2.8, 0.05, { color: "#c8d4e2", glow: 0.25 }); f(-h, h, 2.5, 2.6, 0.03, { color: "#fff0cc", glow: 1.5, foot: 1 });
    for (const [row, y0] of [0.98, 1.76].entries()) { f(-h, h, y0 - 0.1, y0, 0.05, { color: "#ffd23d", glow: 0.2 }); for (let x = -h + 0.3, i = 0; x < h - 1; i++) { const n = i * 3 + row * 5 + seed * 7 + (e > 0 ? 2 : 0), w = 0.66 + (n % 3) * 0.2, high = 0.46 + (n % 4) * 0.05, color = PACKS[(n >> 1) % 8]; f(x, x + w, y0, y0 + high, 0.04, { color, glow: 0.16, foot: 0.8 }); f(x + w * 0.2, x + w * 0.8, y0 + high * 0.36, y0 + high * 0.68, 0.05, { color: n % 4 < 2 ? "#fff6dc" : PACKS[(n + 3) % 8], glow: 0.2 }); x += w + 0.14; } }
  }
}
/** The screen of a till: what you bought, line by line, and what it costs. */
function bill(k: Kit, seed: number): void {
  const f = (z0: number, z1: number, y0: number, y1: number, out: number, q: Paint) => k.quad([-out, y0, z0], [-out, y0, z1], [-out, y1, z1], [-out, y1, z0], q), ink: Paint = { color: "#e9fff6", glow: 0.9 };
  f(-1.1, 1.1, 2.55, 4.2, 0.22, { color: "#155a52", glow: 0.7 }); f(-1.1, 1.1, 3.88, 4.2, 0.23, { color: "#2fd08a", glow: 1 });
  for (let i = 0; i < 3; i++) { const h = 3.66 - i * 0.2; f(-0.95, -0.1 + ((i * 5 + seed) % 4) * 0.12, h, h + 0.09, 0.23, ink); f(0.6, 0.95, h, h + 0.09, 0.23, ink); }
  f(-0.95, 0.95, 2.67, 3.05, 0.23, { color: "#ffd23d", glow: 1 }); f(0.2, 0.8, 2.76, 2.96, 0.24, { color: "#4a3410" });
}
/** A striped awning along the beam with the numbers, with a row of bulbs, so that the way out looks like the end of a fair. */
function awning(k: Kit): void {
  const N = 20, w = 50 / N;
  for (let i = 0; i < N; i++) { const z = -25 + i * w, q: Paint = { color: i % 2 ? "#fff2dc" : RED, glow: 0.22, foot: 0.9 }; k.quad([-2.9, 13.3, z], [-2.9, 13.3, z + w], [-0.5, 15.3, z + w], [-0.5, 15.3, z], q); k.quad([0.5, 13.6, z + w], [0.5, 13.6, z], [-0.5, 15.3, z], [-0.5, 15.3, z + w], q); k.quad([-2.92, 12.8, z], [-2.92, 12.8, z + w], [-2.9, 13.3, z + w], [-2.9, 13.3, z], q); k.tri([-2.92, 12.8, z + w], [-2.92, 12.8, z], [-2.92, 12.35, z + w / 2], q); k.ball(-2.95, 12.3, z, 0.2, { color: "#ffdf9a", glow: 3 }, 1, 0); }
}

/** The tills: three lanes with a number and a lamp, belts that never stop, and somebody at the end who has seen worse. */
function tills(y: Yard, b: Boards): void {
  const { kit: k, rnd } = y, X0_ = -196, X1_ = -134, belts: { x: number; z: number }[] = [];
  // From the outside in: next to till 1, between 1 and 2, between 2 and 3, and next to till 3.
  const rows = [-19.2, -4, 9.6, 26.6];
  rows.forEach((z, n) => {
    const wide = n === 1 ? 3.4 : n === 2 ? 2.4 : 4, ok = (x: number) => Math.min(y.free(x, z - wide / 2), y.free(x, z + wide / 2)) > 0.25; let a = X0_, e = X1_; while (a < e && !ok(a)) a += 1; while (e > a && !ok(e)) e -= 1; if (e - a < 8) return; const l = e - a, m = (a + e) / 2;
    k.put(m, FLOOR, z); k.box(0, 0, 0, l, 2.8, wide, { color: n % 2 ? "#e8eef4" : "#dfe8ee" }); if (software) k.box(0, 0.9, 0, l + 0.1, 0.7, wide + 0.1, { color: RED, glow: 0.3, foot: 1 }); else sweets(k, l, wide, n); k.box(-l * 0.14, 2.8, 0, l * 0.66, 0.24, wide * 0.74, { color: "#28303c" }); belts.push({ x: m - l * 0.14, z });
    // At the end is the one who works here, with a screen and a red beam.
    const bear = m + l * 0.34; k.put(bear, FLOOR + 2.8, z, Math.PI / 2); teddy(k, 0, 0, 0, ["#c98a4e", "#e9e2d6", "#8a5f3a", "#c98a4e"][n]); k.box(0, 1, 1.1, 1.5, 1.1, 0.2, { color: RED }); k.put(bear - 4.2, FLOOR + 2.8, z); k.box(0, 0, 0, 0.3, 2.6, 0.3, { color: "#5a6a78" }); k.box(0, 2.4, 0, 0.4, 2, 2.4, { color: "#17203f" }, { under: true }); if (software) k.quad([-0.22, 2.55, -1.1], [-0.22, 2.55, 1.1], [-0.22, 4.2, 1.1], [-0.22, 4.2, -1.1], { color: "#7dffc0", glow: 1.6 }); else bill(k, n); k.box(-2.4, 0.24, 0, 0.3, 0.1, wide * 0.72, { color: RED, glow: 3 });
    for (let i = 0; i < 4; i++) { const w = 1 + rnd(); k.box(bear - m > 0 ? 7 + i * 2.2 : 0, 0, (rnd() - 0.5) * wide * 0.3, w, 1 + rnd() * 1.6, w, { color: ["#f0d9b0", "#ffb43d", "#6fe38c", "#ff7ab4"][i] }); }
  });
  // A number above every lane. Two are green. Somebody has to be the red one.
  const over = (path: number, x: number): { x: number; z: number } => { const p = y.t.paths[path]; let q = { x, z: 0 }, least = 1e9; for (let i = 0; i < p.n; i++) if (Math.abs(p.y[i]) < 40 && Math.abs(p.x[i] - x) < least && p.y[i] > -40) { least = Math.abs(p.x[i] - x); q = { x: p.x[i], z: p.y[i] }; } return q; };
  k.put(-188, FLOOR, 4); k.box(0, 12.4, 0, 1.5, 1.2, 50, { color: "#f4f8fb" }, { under: true }); if (!software) awning(k); for (const z of [-21, 24]) k.box(0, 0, z, 1.5, 12.6, 1.5, { color: "#8fa6b8" }); for (const z of [-8, 5.6]) k.pole(0, 2.4, z, 0.4, 10.2, { color: "#8fa6b8" });
  for (const [n, path] of [[0, 2], [1, 3], [2, 0]] as const) { const q = over(path, -188), color = n === 2 ? RED : "#2fe07a"; k.put(-188, FLOOR, q.z); k.box(0, 7.4, 0, 1.2, 5.6, 6.6, { color: "#ffffff", foot: 1 }, { under: true }); for (const e of [-1, 1]) k.quad([e * 0.64, 7.7, -e * -3], [e * 0.64, 7.7, -e * 3], [e * 0.64, 12.7, -e * 3], [e * 0.64, 12.7, -e * -3], { color: "#ffffff", cell: part(b.tills, n), glow: 1 }); k.ball(0, 15.2, 0, 1.7, { color, glow: 3.2 }); y.lamp(-189.5, 15, q.z, color, { size: 6, power: 1.8, reach: 26, bright: 0.7, floor: 0 });
    for (const e of [-1, 1]) for (let i = 0; i < 7; i++) { const x = -186 + i * 7, w = over(path, x), half = path ? 4.4 : 5.4; k.put(x, FLOOR, w.z + e * half); if (y.free(x, w.z + e * (half + 0.6)) > -0.6) k.box(0, 1.1, 0, 3.6, 0.22, 0.22, { color, glow: 2.6 }); } }
  y.arch(2112, b.bag, { high: 8, tall: 2.6, color: "#8fa6b8", lamp: RED, glow: 1 }); if (software) hang(k, -226, 17, 27, Math.PI / 2, 34, 8.5, b.till, 0.9);
  // Shopping on the belts, one shape for all of them.
  if (belts.length) { const q = new Kit(y.light, true); q.put(0, 0, 0); belts.forEach((t, n) => { for (let i = 0; i < 4; i++) { const x = t.x - 15 + i * 8, h = FLOOR + 3.05; if (i % 3 === 0) tin(q, x, h, t.z, "#d8323f", 0.6, false); else if (i % 3 === 1) q.box(x, h, t.z, 1.6, 2.6, 0.9, { color: ["#ff8a1f", "#7a3fd0", "#1f9e6a", "#e8323f"][n] }); else q.ball(x, h + 0.9, t.z, 0.9, { color: "#ffe14a" }); } }); const m = q.whole(false); y.extra.push(m); y.moving.push((t) => { m.position.x = (t * 1.6) % 8; }); }
  for (let i = 0; i < 40; i++) { const x = -250 + i * 3.7 + rnd() * 1.4, z = 31.5 + (i % 2) * 2.4 + rnd(); if (y.free(x, z) > 0.8) y.people.add(x, FLOOR, z, 1 + rnd() * 0.25, { close: i % 2 === 0, flag: rnd() < 0.1 }); }
  if (software) string(k, [-196, 21, -24], [-128, 21, 30], 3, [RED, YELLOW, "#2ec4c6"], 3, 0.4);
}

/** Where the lamps hang that moths come to. */
let lamps: V3[] = [];
/** Lamps on long wires next to the road: warm ones where food is, cold ones by the freezer and the things for cleaning. */
function pendants(y: Yard): void {
  const { kit: k, main } = y; lamps = [];
  for (let s = 40, n = 0; s < main.length; s += 37, n++) {
    if ((s > 530 && s < 1360) || (s > 1900 && s < 2150) || over(s, 30) || [600, 1386, 1576, 884, 1778].some((a) => Math.abs(a - s) < 24)) continue;
    const side = n % 2 ? 1 : -1, q = y.at(s, side * (y.wall(s, side) + 1.6)); if (y.blocks(q.x, q.z, q.y, main) || main.hole[Math.round(s / main.step) % main.n]) continue;
    const warm = q.x > 150 || q.z > -20, color = warm ? "#ffa640" : "#6cc0ff", high = 10.5; k.put(q.x, q.y, q.z, q.turn);
    k.beam([0, high + 1.4, 0], [0, CEILING - q.y, 0], 0.14, { color: "#3a4858" }); k.round(0, high, 0, [[3, 0], [2, 1.4], [0.4, 1.9]], 10, { color: warm ? "#e8603a" : "#2f86c0", glow: 0.2 }); k.ball(0, high - 0.05, 0, 1.6, { color: warm ? "#fff0c8" : "#e6f6ff", glow: 2.6 }, 0.6, 1);
    y.lamp(q.x, q.y + high - 0.6, q.z, color, { size: 3.4, power: 3.2, reach: 28, bright: 0.42, floor: q.y }); lamps.push([q.x, q.y + high - 0.8, q.z]);
  }
}
/** Cold air that falls out of the freezer and creeps over the floor. */
function mist(y: Yard, list: Wisp[]): void {
  const rnd = dice(41), puff = (s: number, lat: number, up: number, out: number, down: number, size: number, alpha: number) => { const q = y.at(s, lat, up), side = Math.sign(lat); list.push({ x: q.x, y: q.y, z: q.z, go: [-Math.sin(q.turn) * out * side + (rnd() - 0.5) * 3, -down, Math.cos(q.turn) * out * side + (rnd() - 0.5) * 3], life: 5 + rnd() * 4, size: size * (0.7 + rnd() * 0.6), color: "#f0fbff", alpha }); };
  // Out of the door and both mouths, and along the open side.
  for (let i = 0; i < 90; i++) { const s = i % 3 === 0 ? 1300 + rnd() * 30 : 1150 + rnd() * 30, side = i % 2 ? 1 : -1; puff(s, side * (y.wall(s, side) + 0.6 + rnd() * 2), 0.8 + rnd() * 2.8, 4 + rnd() * 6, 0.6, 4.6, 0.55); }
  // Over the edge of the open side, low, all through the bend.
  for (let s = 1180; s < 1310; s += 2.6) puff(s, y.wall(s, 1) + 1.6 + rnd() * 2, 1 + rnd() * 2, 5 + rnd() * 5, 1.5, 4.2, 0.5);
  for (let s = 1170; s < 1325; s += 3.2) puff(s, y.wall(s, 1) + 1.4 + rnd(), 11 + rnd() * 4, 2, 8 + rnd() * 4, 3.4, 0.4);
}
function moths(y: Yard, list: Wisp[]): void {
  const rnd = dice(43);
  lamps.forEach(([x, up, z], n) => { for (let i = 0; i < 3; i++) list.push({ x, y: up - 0.6 + rnd(), z, go: [0, 0, 0], life: 1, size: 0.7 + rnd() * 0.35, color: i & 1 ? "#6a5238" : "#a8906a", alpha: 1, round: 2.4 + rnd() * 1.6 }); });
}
/** Somebody else who works nights: a mouse with a cheese, on a stack of crates next to the slow bend. */
function mouse(y: Yard): void {
  const { kit: k, main } = y;
  for (const [s, side] of [[872, -1], [1764, -1], [905, -1], [470, -1], [1500, 1]] as const) {
    const q = y.at(s, side * (y.wall(s, side) + 5.5)); if (y.blocks(q.x, q.z, q.y, main, 4) || y.free(q.x, q.z) < 3.5 || y.taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < t.r + 3)) continue;
    const g = y.ground(q.x, q.z), top = Math.max(2.6, q.y - g + 1.8), turn = q.turn + (side > 0 ? Math.PI : 0); k.put(q.x, g, q.z, turn); k.box(0, 0, 0, 7, top, 5.5, { color: "#b98a55" }); for (const h of [0.2, top - 0.6]) k.box(0, h, 0, 7.3, 0.45, 5.8, { color: "#d9a868" });
    // The cheese, with holes in it.
    const Y = top, C: Paint = { color: "#ffd03d", glow: 0.12 }; k.quad([0, Y, 1.6], [3.2, Y, 1.6], [3.2, Y + 2.6, 1.6], [0, Y + 0.5, 1.6], C); k.quad([3.2, Y, -1.2], [0, Y, -1.2], [0, Y + 0.5, -1.2], [3.2, Y + 2.6, -1.2], C); k.quad([0, Y + 0.5, 1.6], [3.2, Y + 2.6, 1.6], [3.2, Y + 2.6, -1.2], [0, Y + 0.5, -1.2], { color: "#ffe56a", glow: 0.12 }); k.quad([3.2, Y, 1.6], [3.2, Y, -1.2], [3.2, Y + 2.6, -1.2], [3.2, Y + 2.6, 1.6], { color: "#f2a81f" });
    for (const [hx, hy, r] of [[1.3, 0.5, 0.28], [2.5, 1.2, 0.4], [2.3, 0.35, 0.18]]) k.ball(hx, Y + hy, 1.55, r, { color: "#c8871a" }, 1, 0, 0.8);
    const m = new Kit(y.light, true), fur: Paint = { color: "#b9b4cc", sun: "#e8e2f0" }, pink: Paint = { color: "#ff9fb4" }; m.put(0, 0, 0);
    m.ball(0, 1.3, 0, 1.5, fur, 0.9); m.ball(1.5, 2.3, 0.2, 0.95, fur); m.ball(2.4, 2.1, 0.3, 0.45, fur, 0.8, 0); m.ball(2.8, 2.1, 0.34, 0.17, pink, 1, 0); for (const e of [-1, 1]) { m.ball(1.2, 3.25, e * 0.7, 0.62, fur, 1, 1); m.ball(1.42, 3.25, e * 0.7, 0.42, pink, 1, 0); m.ball(2.2, 2.55, 0.25 + e * 0.5, 0.15, { color: "#17131f" }, 1, 0); m.beam([2.5, 2.05, 0.3], [2.7, 2.2 + 0.2, 0.3 + e * 1.5], 0.06, { color: "#ffffff" }); m.ball(0.8, 0.2, e * 0.8, 0.35, pink, 0.6, 0); }
    for (let i = 0; i < 7; i++) { const at = (j: number): V3 => [-1.3 - j * 0.6, 0.6 + Math.sin(j * 0.8) * 0.5, Math.sin(j * 0.9) * 0.9]; m.beam(at(i), at(i + 1), 0.24 - i * 0.022, pink); }
    const mesh = m.whole(true), [mx, my, mz] = k.world(-1.6, Y, 0.3); y.extra.push(mesh); y.moving.push((t) => { const nib = Math.max(0, Math.sin(t * 0.7)); mesh.position.set(mx, my + Math.abs(Math.sin(t * 11)) * 0.12 * nib, mz); mesh.rotation.set(0, -turn + Math.sin(t * 0.9) * 0.12, -0.05 * nib); });
    y.taken.push({ x: q.x, z: q.z, r: 5 }); y.lamp(q.x, q.y + 9, q.z, "#ffd9a0", { size: 1.2, power: 1.4, reach: 14, bright: 0.3, floor: q.y }); return;
  }
}

/** The room itself: walls with large pictures, dark windows to the car park, and lines of light on the ceiling. */
function* walls(y: Yard, b: Boards): Steps {
  const { kit: k } = y, sides = room(y.light, { x0: X0, x1: X1, z0: Z0, z1: Z1, floor: FLOOR - 0.4, high: CEILING + 0.4, wall: "#b2d0d4", ceiling: "#27324a", skirting: RED }); y.extra.push(...sides); if (!software) { const paint = shopWalls(); for (const m of sides) m.traverse((o) => { if ((o as THREE.Mesh).isMesh) (o as THREE.Mesh).material = paint; }); } yield;
  for (let z = LAMPS.z, n = 0; z < Z1; z += LAMPS.dz, n++) for (let x = LAMPS.x; x < X1; x += LAMPS.dx) { k.put(x, CEILING - 5, z); k.box(0, 0, 0, 36, 0.9, 2.4, { color: n & 1 ? "#ffd29a" : "#cfe8ff", glow: 2.8, foot: 1 }, { under: true }); k.box(0, 0.9, 0, 38, 0.8, 3.6, { color: "#8fa6b8" }); }
  yield; if (software) for (let x = X0 + 24; x < X1 - 20; x += 42) { k.put(x, FLOOR, Z1 - 0.6, Math.PI); k.quad([-19, 5, 0], [19, 5, 0], [19, 50, 0], [-19, 50, 0], { color: "#22346e", glow: 0.5 }); k.quad([-19, 5, 0.02], [19, 5, 0.02], [19, 15, 0.02], [-19, 15, 0.02], { color: "#4a5aa0", glow: 0.5 }); for (const e of [-1, 0, 1]) k.box(e * 19.4, 4, 0.2, 1.2, 47, 0.8, { color: "#ffffff" }); for (const h of [4, 28, 50]) k.box(0, h, 0.2, 40, 1.2, 0.8, { color: "#ffffff" }); for (let i = 0; i < 4; i++) k.ball(-14 + i * 9 + (x % 5), 21 + ((x + i * 5) % 7), 0.2, 0.8, { color: "#ffd98a", glow: 3 }, 1, 0); }
  yield; for (const [x, z, t, w, cell] of [[X1 - 1, -60, Math.PI / 2, 120, b.soup], [X1 - 1, -210, Math.PI / 2, 110, b.cookie], [X0 + 1, -60, -Math.PI / 2, 120, b.socks], [X0 + 1, -230, -Math.PI / 2, 100, b.sale], [60, Z0 + 1, 0, 90, b.cookie], [-280, Z0 + 1, 0, 90, b.soup]] as const) { if (!software && z === -60) continue; k.put(x, 36 - w / 16, z, t); k.box(0, -1.4, 0, w + 2.8, w / 4 + 2.8, 0.8, { color: "#ffffff", foot: 1 }); k.board(0, 0, 0.6, w, w / 4, cell, 0.35); }
}

/** The floor, a little lower where a road next to it goes down. */
function groundOf(t: Track): (x: number, z: number) => number {
  const low: [number, number, number, number][] = []; for (const p of t.paths) for (let i = 0; i < p.n; i += 2) { const wide = p.half[i] + Math.max(p.left[i], p.right[i]), high = p.z[i] - Math.abs(p.tilt[i]) * wide - 0.3; if (high < step(p.y[i]) + FLOOR + 1) low.push([p.x[i], p.y[i], wide, high]); }
  return (x, z) => { let y = step(z) + FLOOR; for (const [a, b, wide, high] of low) { if (high >= y) continue; const f = Math.sqrt((a - x) * (a - x) + (b - z) * (b - z)) - wide; if (f < 22) y = Math.min(y, high + Math.max(0, f - 8) * 0.45); } return y; };
}

export const aisle: Site = {
  look: () => ({ mood: "indoor", grain: 0.25, light: { below: "none", look: software ? { key: "#eef4ff", power: 1.55, from: [-0.35, 1, 0.3], sky: "#c2d6fa", ground: "#86a8a4", fill: 0.78, shine: 0.6, edge: "#dff4ff", edgePower: 0.8, top: "#232c46", mid: "#5f7f94", horizon: "#a9c9d0", low: "#90bcb8", haze: "#8fb0c0", hazeFrom: 180, hazeTo: 1100 } : { key: "#ffe9cc", power: 1.25, from: [-0.35, 1, 0.3], sky: "#a8b4ff", ground: "#a0708a", fill: 0.66, shine: 0.6, edge: "#d8e4ff", edgePower: 0.9, top: "#0c1230", mid: "#2a3a6c", horizon: "#4a5a90", low: "#34406e", haze: "#2c3868", hazeFrom: 220, hazeTo: 1500 }, grade: { saturation: 1.14, bloom: 0.6 } }, air: 0.85, wet: 0.5, gate: { glow: 0.7, color: "#4a6a78", lamp: WHITE }, sea: { high: 0, splash: "#c8f0ff" }, fence: "#5a7a88", tyres: [YELLOW, RED],
    road: { style: 0, road: "#5f6f88", kerb: [RED, "#ffffff"], line: "#ffffff", ground: software ? { tarmac: "#a8c8c4", grass: "#6fc27f", sand: "#e0c89a", snow: "#dff2ff" } : { tarmac: "#4f6494", grass: "#3f7d50", sand: "#e0c89a", snow: "#a8d0f0" }, wall: { tall: 1.05, color: software ? "#eef6f4" : "#dbe2f4", cap: RED, back: "#8fa6b8", boards: 0.45 }, deck: { color: "#9fb4c4", leg: "#8fa6b8", every: 22 }, sign: paper().cells.turn } }),
  plan: (t) => ({ ground: groundOf(t), build }),
};

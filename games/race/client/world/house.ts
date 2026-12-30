import * as THREE from "three";
import { software, solid } from "../../../../core/client/device.ts";
import { dice } from "../../../../core/client/nature.ts";
import { noiseUniform, patch } from "../../../../core/client/shade.ts";
import { drift } from "./green.ts";
import type { Track } from "../../track.ts";
import { CABINET, STOOL, TABLE } from "../../tracks/house.ts";
import { BALL, decoOf, type Deco } from "./houseparty.ts";
import { Kit, lamplit, Light, rgb, type Paint, type RGB, type Steps, type V3 } from "./kit.ts";
import { landOf, lines } from "./land.ts";
import { dot, fill, paper, plain, poly, signs, words, type Cell, type Draw } from "./paper.ts";
import type { Yard } from "./parts.ts";
import type { Site } from "./place.ts";
import { neon } from "./nightshop.ts";
import { room, sock, string, tube } from "./shapes.ts";
import { claim, clear, club, CUP, cup, GLOBE, guest, mirrorBalls, partyRoad, record, tent } from "./wildparty.ts";

// A living room at one in the morning, seen by somebody of ten centimetres: a TV as high as a building, friends as high as towers who dance and play,
// a sofa with everything below it that was ever lost, a hill of books, a coffee table with crisps, and a pizza box that stands open.

const FLOOR = -0.28, HIGH = 128, PINK = "#ff4fb0", BLUE = "#4fa8ff", AMBER = "#ffb457", GREEN = "#2f8f6b", CREAM = "#fff3dc", MINT = "#5cf0c0", DARK = "#17131f";
const BULBS = [PINK, AMBER, MINT, BLUE], BOOKS = ["#e8435a", "#3d7bff", "#ffb43d", "#2ec4b6", "#8a5ad0", "#ff7a4a", "#f2e6c8", "#3f9a63"];
/** The inside of the room. */
const X0 = -346, X1 = 332, Z0 = -302, Z1 = 292;
/** The furniture, as [left, right, back, front]. The gap below the sofa is as high as its feet. */
const CAB = [-324, -236.5, -152, 72] as const, SOFA = [172, 294, -140, 84] as const, FEET = 11.5, SEAT = 33;
/** The round end of the coffee table: its middle, and how far its edge is from there. */
const RING = { x: -29, z: 57, r: 59 }, BACK = -106;
const inTable = (x: number, z: number) => Math.abs(x - RING.x) < RING.r && z > BACK && (z < RING.z || Math.hypot(x - RING.x, z - RING.z) < RING.r);
const inCabinet = (x: number, z: number) => x > CAB[0] && x < CAB[1] + 1 && z > CAB[2] && z < CAB[3];
const inStool = (x: number, z: number) => Math.abs(x + 200) < 67 && Math.abs(z - 178) < 64;
/** Metres along the lap where the road lies on books, and from where on they are the boxes of games. */
const CLIMB = { from: 1112, games: 1378, to: 1429 };

// ---------------------------------------------------------------- what is printed on things

const two = (a: string, b: string, back: string, ink: string, low = ink, more?: Draw): Draw => (g) => { fill(g, back); more?.(g); words(g, a, ink, { y: 42, size: 58 }); words(g, b, low, { y: 96, size: 42 }); };
/** Four small pictures next to each other. */
const four = (...list: [back: string, draw: Draw][]): Draw => (g) => list.forEach(([back, draw], i) => { g.save(); g.translate(i * 128, 0); g.beginPath(); g.rect(0, 0, 128, 128); g.clip(); fill(g, back); draw(g); g.restore(); });
const say = (text: string, ink: string, y: number, size = 28): Draw => (g) => words(g, text, ink, { x: 64, y, wide: 112, size });
const both = (...all: Draw[]): Draw => (g) => { for (const d of all) d(g); };
const slice = (x: number, y: number, r: number): Draw => (g) => { poly(g, "#e8a13a", x - r, y - r * 0.8, x + r, y - r * 0.8, x + r * 0.9, y - r * 0.5, x - r * 0.9, y - r * 0.5); poly(g, "#ffd23d", x - r * 0.88, y - r * 0.5, x + r * 0.88, y - r * 0.5, x, y + r); for (const [a, b] of [[-0.35, -0.2], [0.35, -0.15], [0, 0.3]]) dot(g, x + a * r, y + b * r, r * 0.17, "#d8323f"); };
const stripes = (c: string): Draw => (g) => { for (let i = 0; i < 9; i++) poly(g, c, i * 64 - 20, 0, i * 64 + 14, 0, i * 64 - 3, 16); };
const bunny: Draw = (g) => { poly(g, DARK, 62, 10, 116, 114, 8, 114); poly(g, "#ffd23d", 62, 30, 100, 105, 24, 105); dot(g, 62, 86, 17, "#8a7f9a"); dot(g, 54, 64, 6, "#8a7f9a"); dot(g, 70, 64, 6, "#8a7f9a"); dot(g, 56, 84, 4, "#ffffff"); dot(g, 68, 84, 4, "#ffffff"); };

const S = signs({
  pizza: plain("EXTRA LARGE", "#d8323f", CREAM, both(slice(58, 62, 46), slice(454, 62, 46)), { wide: 300, size: 78 }),
  sorry: two("DEAR NEIGHBOURS", "SORRY", "#f4f0ff", "#5a2f9a", PINK),
  turn: plain("WHOSE TURN IS IT?", "#3d7bff", "#ffffff", stripes("#ffe14a"), { size: 66 }),
  lava: two("THE FLOOR IS LAVA", "THE RUG IS FINE", "#ff5a2f", "#fff3b0", "#ffffff"),
  wifi: two("WI-FI PASSWORD", "whoosh", "#12203f", MINT, "#ffffff"),
  more: plain("ONE MORE RACE", "#ffe14a", DARK, undefined, { size: 70 }),
  dust: plain("DUST BUNNIES", "#ffd23d", DARK, bunny, { x: 312, wide: 360, size: 66 }),
  change: two("BANK OF SOFA", "ALL YOUR LOOSE CHANGE", "#0f6f5c", "#ffe08a", "#ffffff"),
  crisps: two("CRISPS", "NOW WITH 10% CRISPS", "#ff7a1f", "#ffffff", "#ffe9b0"),
  fizz: plain("FIZZ", "#ff2d6f", "#ffffff", (g) => { for (let i = 0; i < 26; i++) dot(g, (i * 83) % 512, (i * 47) % 128, 4 + (i % 4) * 3, "#ff7aa8"); }, { lean: 0.15, size: 108 }),
  loud: two("NOW PLAYING", "SOMETHING LOUD", "#5a1fae", "#6dffea", "#ffffff"),
  games: four(["#e8435a", both(say("OOPS!", "#ffffff", 30), (g) => { for (let i = 0; i < 4; i++) dot(g, 28 + i * 24, 84, 10, ["#ffe14a", "#45c8ff", "#6fe38c", "#ffffff"][i]); })], ["#2ec4b6", both(say("SHEEP", "#ffffff", 26), say("TAX", "#0c4a44", 60), (g) => { dot(g, 64, 98, 17, "#ffffff"); dot(g, 82, 94, 9, DARK); })], ["#ffb43d", both(say("LONG", "#7a2f10", 28), say("GAME", "#7a2f10", 60), say("8 HOURS", "#ffffff", 100, 24))], ["#8a5ad0", both(say("RULES", "#ffe9ff", 28), (g) => { for (let i = 0; i < 5; i++) { g.fillStyle = "#ffffff"; g.fillRect(24, 54 + i * 13, 80 - (i % 3) * 16, 6); } })]),
  titles: four(["#ffffff", say("HOW TO PARK", DARK, 64, 22)], ["#ffffff", say("SOUP: A LIFE", DARK, 64, 22)], ["#ffffff", say("LEFT & RIGHT", DARK, 64, 22)], ["#ffffff", say("THE END 2", DARK, 64, 22)]),
  sockless: two("LOST: RIGHT SOCK", "REWARD: LEFT SOCK", "#45c8ff", "#0c2350", "#ffffff"),
  art: four(["#ff9a5a", (g) => { dot(g, 64, 60, 30, "#ffe14a"); poly(g, "#5a2f9a", 0, 128, 0, 92, 40, 66, 70, 96, 96, 74, 128, 100, 128, 128); }], ["#fff3dc", (g) => { dot(g, 64, 70, 34, "#e8a13a"); dot(g, 52, 62, 6, DARK); dot(g, 76, 62, 6, DARK); poly(g, "#e8435a", 34, 44, 94, 44, 64, 8); }], ["#2ec4c6", (g) => { poly(g, "#ffd60a", 20, 78, 34, 62, 50, 54, 78, 54, 92, 64, 110, 70, 110, 88, 20, 88); dot(g, 40, 90, 12, DARK); dot(g, 92, 90, 12, DARK); }], ["#5a1fae", (g) => { for (let i = 0; i < 5; i++) dot(g, 64, 64, 56 - i * 11, i % 2 ? "#ffffff" : PINK); }]),
});
type Boards = ReturnType<typeof S>;
/** One part of a board that has several pictures next to each other. */
const part = (c: Cell, i: number, of = 4): Cell => { const w = (c[2] - c[0]) / of, m = w * 0.02; return [c[0] + w * i + m, c[1], c[0] + w * (i + 1) - m, c[3]]; };

// ---------------------------------------------------------------- friends and things

/** Something that dances, as one shape that hops up and down. It brings its own light, because it is built in the middle of nowhere. */
function dance(y: Yard, x: number, up: number, z: number, turn: number, make: (k: Kit) => void, o: { high?: number; speed?: number; lean?: number; light?: string; room?: number } = {}): void {
  const l = new Light(); l.add(7, 11, 6, o.light ?? "#ffc0e4", 0.7, 90); const k = new Kit(l, true); k.put(0, 0, 0); make(k); const m = k.whole(true), at = x * 0.37 + z * 0.11, high = o.high ?? 0.7, speed = o.speed ?? 5.2; y.extra.push(m); claim(y, x, z, o.room ?? 6);
  y.moving.push((t) => { const a = t * speed + at; m.position.set(x, up + Math.abs(Math.sin(a)) * high, z); m.rotation.set(Math.sin(a) * (o.lean ?? 0.07), -turn, 0, "YXZ"); });
}
interface Friend { coat: string; legs: string; socks: [string, string]; hat?: boolean }
const FRIENDS: Friend[] = [{ coat: "#ff5f5f", legs: "#33407a", socks: ["#ffe14a", "#5cf0c0"] }, { coat: "#4cc9f0", legs: "#4a2f6a", socks: ["#ff4fb0", "#ffffff"], hat: true }, { coat: "#ffd166", legs: "#1f5a5a", socks: ["#4fa8ff", "#ff7a4a"] }, { coat: "#c77dff", legs: "#2a3a66", socks: ["#6fe38c", "#ffb43d"], hat: true }, { coat: "#6fe38c", legs: "#5a3048", socks: ["#ffffff", "#e8435a"] }, { coat: "#ff9f1c", legs: "#2f4a7a", socks: ["#c77dff", "#5cf0c0"] }];
/** One of your friends, who looks like everybody else in these games, only a hundred times as large. He looks along x, about 10 high. */
function friend(k: Kit, f: Friend, sits: boolean, size: number): void {
  k.put(0, 0, 0, 0, size); const coat: Paint = { color: f.coat }, legs: Paint = { color: f.legs }, dark: Paint = { color: "#0d0a18" }, lean = sits ? 0.9 : 0, hip = sits ? 0.5 : 4.3, X = (h: number) => (lean * h) / 3.2;
  for (const e of [-1, 1]) {
    const w = e * 0.85, knee: V3 = sits ? [3.7, 0.75, w * 1.15] : [0.25, 2.5, w * 1.05], ankle: V3 = sits ? [3.75, -2.7, w * 1.15] : [0, 0.75, w * 1.1]; k.beam([0.2, hip, w], knee, 1.15, legs); k.beam([knee[0], knee[1] + 0.35, knee[2]], [ankle[0], ankle[1] + 0.9, ankle[2]], 0.98, legs);
    const c = f.socks[e > 0 ? 1 : 0]; k.round(ankle[0], ankle[1] - 0.3, ankle[2], [[0.44, 0], [0.42, 0.6], [0.5, 0.65], [0.5, 1.3]], 9, { color: c }); k.ball(ankle[0] + 0.55, ankle[1] - 0.28, ankle[2], 0.62, { color: c }, 0.72, 1); k.ball(ankle[0] - 0.1, ankle[1] - 0.24, ankle[2], 0.55, { color: c }, 0.8, 1); k.ball(ankle[0] + 0.98, ankle[1] - 0.3, ankle[2], 0.4, { color: e > 0 ? f.socks[0] : f.socks[1] }, 0.8, 1);
  }
  const line = [[1.25, -0.5], [1.55, 0.5], [1.45, 1.7], [0.95, 2.6], [0.4, 3]] as const; for (let i = 0; i + 1 < line.length; i++) k.round(X(line[i][1]), hip, 0, [line[i], line[i + 1]], 12, coat);
  // A round helmet, a visor and two eyes. Nobody has ever seen them without it.
  const hx = X(4.1) + 0.1, hy = hip + 4.1; k.ball(hx, hy, 0, 1.62, coat, 1, 2, 0.75); k.ball(hx + 0.62, hy - 0.05, 0, 1.17, dark, 0.74, 2, 1); for (const e of [-1, 1]) k.ball(hx + 1.68, hy + 0.02, e * 0.4, 0.2, { color: "#ffffff", glow: 0.9 }, 1.7, 1, 1); k.beam([hx - 1.3, hy + 1.02, 0], [hx + 0.6, hy + 1.56, 0], 0.5, { color: "#ffffff" }, 0.16);
  if (f.hat) { k.round(hx - 0.1, hy + 1.45, 0, [[0.85, 0], [0.42, 1.15]], 10, (_, i) => ({ color: i % 2 ? "#ffe14a" : PINK, glow: 0.15 })); k.round(hx - 0.1, hy + 2.6, 0, [[0.42, 0], [0, 1.1]], 10, (_, i) => ({ color: i % 2 ? MINT : "#ffffff", glow: 0.15 })); k.ball(hx - 0.1, hy + 3.75, 0, 0.3, { color: PINK, glow: 0.6 }, 1, 1); }
  for (const e of [-1, 1]) { const top: V3 = [X(2.3), hip + 2.3, e * 1.25], elbow: V3 = sits ? [2, hip + 1.1, e * 1.85] : [0.5, hip + 3, e * 2.6], hand: V3 = sits ? [3.35, hip + 1.75, e * 0.82] : [0.7, hip + 5, e * (2.5 + e * 0.35)]; k.beam(top, elbow, 0.72, coat); k.beam(elbow, hand, 0.6, coat); k.ball(...hand, 0.5, { color: CREAM }, 1, 1); }
  if (sits) { k.box(3.55, hip + 1.6, 0, 1, 0.42, 1.7, { color: "#f4f6ff" }); for (const e of [-1, 1]) { k.ball(3.6, hip + 1.65, e * 0.9, 0.42, { color: "#f4f6ff" }, 0.8, 1); k.ball(3.6, hip + 2.06, e * 0.5, 0.17, { color: e > 0 ? PINK : MINT, glow: 2 }, 0.6, 0); } }
}
/** A piece from a board game. They have waited for their turn since Tuesday. */
function pawn(k: Kit, x: number, y: number, z: number, color: string, size = 1): void { const q: Paint = { color, glow: 0.12 }; k.round(x, y, z, [[1.2, 0], [1.25, 0.4], [0.85, 0.7], [0.45, 2.2], [0.8, 2.4], [0.4, 2.6]].map(([r, h]) => [r * size, h * size] as const), 10, q); k.ball(x, y + 3.3 * size, z, 0.88 * size, q); for (const e of [-1, 1]) { k.ball(x + e * 0.3 * size, y + 3.4 * size, z + 0.78 * size, 0.2 * size, { color: "#ffffff" }, 1.4, 0, 1); k.ball(x + e * 0.3 * size, y + 3.4 * size, z + 0.94 * size, 0.1 * size, { color: DARK }, 1.4, 0, 1); } }
function die(k: Kit, x: number, y: number, z: number, turn: number, a: number, color = "#ffffff"): void { k.put(x, y, z, turn); k.box(0, 0, 0, a, a, a, { color, foot: 0.85 }); const c: Paint = { color: color === "#ffffff" ? "#e02a4a" : "#ffffff" }, h = a / 2 + 0.04, p = a * 0.24, r = a * 0.09, spot = (u: number, v: number) => k.round(u, a + 0.04, v, [[r, 0], [0, 0.02]], 8, c); for (const [u, v] of [[-p, -p], [p, p], [0, 0], [p, -p], [-p, p]]) spot(u, v); for (const [u, v] of [[-p, -p], [p, p]]) { k.box(u, a / 2 + v - r, h, r * 2, r * 2, 0.05, c); k.box(h, a / 2 + v - r, u, 0.05, r * 2, r * 2, c); k.box(-h, a / 2 + v - r, u, 0.05, r * 2, r * 2, c); } }
/** A fluffy thing that lives below the sofa and only looks. */
function dust(k: Kit, x: number, y: number, z: number, r: number): void { for (const [a, b, c, q] of [[0, 0.75, 0, 1], [-0.6, 0.55, 0.2, 0.68], [0.6, 0.5, -0.1, 0.72], [0.1, 0.5, -0.6, 0.7], [-0.1, 1.25, -0.1, 0.6]]) k.ball(x + a * r, y + b * r, z + c * r, q * r, { color: q > 0.7 ? "#a79dc0" : "#8d83a8" }, 0.9, software ? 0 : 1, 0.5); for (const e of [-1, 1]) { k.ball(x + e * 0.34 * r, y + 0.95 * r, z + 0.9 * r, 0.2 * r, { color: "#fff6b0", glow: 2.2 }, 1.3, 0, 1); k.ball(x + e * 0.34 * r, y + 0.95 * r, z + 1.08 * r, 0.09 * r, { color: DARK }, 1.3, 0, 1); k.ball(x + e * 0.4 * r, y + 1.9 * r, z, 0.24 * r, { color: "#a79dc0" }, 2, 0); } }
/** A tin of lemonade. */
function can(k: Kit, x: number, y: number, z: number, turn: number, cell: Cell, size = 1, color = "#ff2d6f"): void { k.put(x, y, z, turn, size); k.round(0, 0, 0, [[4.6, 0], [6, 1.6]], 16, { color: "#c9d4e4" }); k.round(0, 1.6, 0, [[6, 0], [6, 15]], 16, (_, i) => (i < 8 ? { color: "#ffffff", cell: [cell[0] + ((cell[2] - cell[0]) * i) / 8, cell[1], cell[0] + ((cell[2] - cell[0]) * (i + 1)) / 8, cell[3]], glow: 0.2 } : { color, glow: 0.1 })); k.round(0, 16.6, 0, [[6, 0], [5, 1.4], [5, 1.8], [4.6, 1.4], [0, 1.4]], 16, { color: "#dfe6f2" }); k.box(1, 18.1, 0, 3.4, 0.3, 1.8, { color: "#9fb0c8" }); }
/** A glass with something in it that glows, a straw and a small umbrella. */
function drink(k: Kit, x: number, y: number, z: number, h: number, color: string, umbrella = PINK): void { k.put(x, y, z, x); const r = h * 0.3; k.round(0, 0, 0, [[r * 0.8, 0], [r * 0.92, h * 0.72]], 12, { color, glow: 0.55, foot: 0.9 }); k.round(0, h * 0.72, 0, [[r * 0.92, 0], [0, 0.05]], 12, { color: "#ffffff", glow: 0.6 }); k.round(0, h * 0.72, 0, [[r * 0.93, 0], [r, h * 0.28], [r * 0.93, h * 0.28], [r * 0.88, 0]], 12, { color: "#bfe0ff", glow: 0.25 }); k.beam([r * 0.4, h * 0.5, 0], [r * 1.1, h * 1.45, r * 0.3], h * 0.05, { color: "#ffffff" }); k.beam([-r * 0.3, h * 0.7, 0], [-r * 1.1, h * 1.3, 0], h * 0.02, { color: "#e0b880" }); k.round(-r * 1.1, h * 1.12, 0, [[r * 1.1, 0], [0, h * 0.2]], 10, (_, i) => ({ color: i % 2 ? umbrella : "#ffffff" })); k.ball(r * 0.7, h, -r * 0.6, r * 0.42, { color: "#e8323f" }); }
/** A crisp is a bent piece of potato. */
function crisp(k: Kit, x: number, y: number, z: number, r: number, turn: number, tilt: number): void { k.put(x, y, z, turn); const n = 4, at = (i: number, e: number): V3 => { const u = i / n - 0.5, w = Math.sqrt(1 - u * u * 3.2) * r * 0.72; return [u * r * 2, tilt * u * r * 2 + (u * u * 2 - 0.2) * r * 0.7, e * w]; }; for (let i = 0; i < n; i++) { const q: Paint = { color: i & 1 ? "#ffcf5a" : "#f7bd45", glow: 0.12 }; k.quad(at(i, 1), at(i + 1, 1), at(i + 1, -1), at(i, -1), q); k.quad(at(i, -1), at(i + 1, -1), at(i + 1, 1), at(i, 1), { color: "#d99a34" }); } }
/** A candle from a cake, which is a fine street lamp. */
function candle(y: Yard, s: number, side: number, color: string): void {
  const { kit: k } = y, w = y.at(s, side * (y.wall(s, side) + 1)); if (!clear(y, w.x, w.z, 0.4) || y.main.hole[Math.round(s / y.main.step) % y.main.n] || y.blocks(w.x, w.z, w.y, y.main) || y.main.z[Math.round(s / y.main.step) % y.main.n] < 5 && inTable(w.x, w.z)) return;
  const foot = Math.min(0, Math.max(-9, y.ground(w.x, w.z, w.y) - w.y)), H = 5.6; k.put(w.x, w.y, w.z, w.turn); for (let i = 0; i < 7; i++) k.pole(0, foot + ((H - foot) * i) / 7, 0, 0.42, (H - foot) / 7, { color: i & 1 ? "#ffffff" : color, foot: 1 }, 7); k.pole(0, H, 0, 0.07, 0.5, { color: DARK }, 4); const deco = decoOf(y);
  if (!deco) k.round(0, H + 0.35, 0, [[0, 0], [0.42, 0.55], [0.26, 1.1], [0, 1.9]], 7, { color: "#ffd98a", glow: 3.4 });
  else {
    deco.flame(w.x, w.y + H + 0.35, w.z); const wax: Paint = { color: "#fff3e4", glow: 0.3 }, pick = dice(Math.round(s));
    // Wax that ran over the top and down the side.
    k.round(0, H - 0.15, 0, [[0.5, 0], [0.56, 0.18], [0.36, 0.34], [0, 0.26]], 12, wax); for (let i = 0; i < 4; i++) { const a = i * 1.7 + pick() * 1.2, C = Math.cos(a) * 0.43, S = Math.sin(a) * 0.43, long = 0.5 + pick() * 2.4; k.beam([C, H, S], [C, H - long, S], 0.17, wax); k.ball(C * 1.05, H - long, S * 1.05, 0.17, wax, 1.3, 0); }
    k.round(0, foot, 0, [[1.5, 0], [1.3, 0.25], [0.5, 0.45]], 12, wax);
  }
  y.lamp(w.x, w.y + H + 1.1, w.z, AMBER, { reach: 19, power: 1.5, size: 2, bright: 0.5, floor: w.y });
}
/** A box in which one side is a picture. */
function crate(k: Kit, x: number, y: number, z: number, turn: number, w: number, h: number, d: number, color: string, cell: Cell): void { k.put(x, y, z, turn); k.box(0, 0, 0, w, h, d, { color, foot: 0.85 }); for (const e of [-1, 1]) { const W = Math.min(w / 2 - 0.3, h * 2), f = (e * d) / 2 + e * 0.05; k.quad([-W * e, 0.3, f], [W * e, 0.3, f], [W * e, h - 0.3, f], [-W * e, h - 0.3, f], { color: "#ffffff", cell, glow: 0.25 }); } }

// ---------------------------------------------------------------- the room

function* build(y: Yard): Steps {
  const { kit: k, main } = y, b = S(), c = paper().cells, L = main.length, G = (x: number, z: number) => y.ground(x, z); k.thinShadow = false;
  yield; y.stand(-34, -1, 48, { rows: 6, roof: PINK, color: "#3a2a60", seats: [AMBER, PINK, BLUE], board: c.start }); yield; y.stand(62, -1, 48, { rows: 6, roof: BLUE, color: "#3a2a60", seats: [PINK, MINT, AMBER], board: b.more }); yield; y.stand(1500, 1, 36, { rows: 5, off: 3, roof: AMBER, color: "#3a2a60", seats: [BLUE, PINK, MINT], board: b.crisps });
  yield; for (let s = 24, n = 0; s < L; s += 31, n++) { if (s > 800 && s < 1064) continue; candle(y, s, s > 1430 && s < 1770 ? 1 : n % 2 ? 1 : -1, BULBS[n % 4]); }
  yield; y.brake(752, 1); y.arch(software ? 430 : 400, b.lava, { high: 8, tall: 2.6, color: "#6a4aa0", lamp: "#ff8a4a" }); y.arch(1130, b.turn, { high: 8, tall: 2.4, color: "#6a4aa0", lamp: BLUE }); y.arch(1890, b.loud, { high: 8, tall: 2.4, color: "#6a4aa0", lamp: MINT }); y.way(1, b.pizza, { color: "#ffb43d", at: 26, high: 5.6, glow: 1.1 }); y.sign(726, 1, b.dust, { w: 9, up: 2.4, glow: 0.8, off: 2.4 }); y.sign(1830, 1, b.sockless, { w: 8, up: 2, glow: 0.7 });
  // The huge things come first, so that everything else can keep away from them.
  if (!software) { yield; partyRoad(y); mirrorBalls(y); yield; record(y, FLOOR); cup(y, FLOOR); yield; const cloth = decoOf(y)!; guest(y, cloth.soft, FLOOR, cloth.cloth); yield; club(y, SOFA, FEET, FLOOR); }
  yield; tv(y, b); yield; cable(y); yield; sofa(y, b); yield; below(y); yield; rug(y); yield; party(y, b); yield; yield* books(y, b); yield; table(y, b); yield; pizza(y, b); yield; yield* walls(y, b);
  const deco = decoOf(y);
  if (deco) { yield; trimmings(y, deco); yield; deco.room(X0, X1, Z0, Z1, FLOOR, HIGH); deco.finish(); return; }
  const near = rgb("#9a5f3c"), far = rgb("#7f4c34"), color = (x: number, _y: number, z: number): RGB => ((Math.floor(x / 24) * 7 + Math.floor(z / 48) * 3) % 5 < 2 ? near : far);
  y.extra.push(...yield* landOf({ xs: lines(X0, X1, 8, 0), zs: lines(Z0, Z1, 8, 0), high: G, color, style: 2, light: y.light }));
}

/** Only on Max: what is new around the road. Plants, balloons on strings with flags between them, cake, crumbs as large as rocks, glasses with bubbles and confetti that falls. */
function trimmings(y: Yard, deco: Deco): void {
  const { kit: k, main } = y, rnd = dice(91);
  /** A free place beside the road, or nothing. */
  const beside = (s: number, side: number, off: number, room: number) => { const q = y.at(s, side * (y.wall(s, side) + off)); return y.free(q.x, q.z) > room && clear(y, q.x, q.z, room) && !y.blocks(q.x, q.z, q.y, main, room * 0.5) && !inTable(q.x, q.z) && !inCabinet(q.x, q.z) && !inStool(q.x, q.z) && !(q.x > SOFA[0] - 6 - room && q.x < SOFA[1] + 6 + room && q.z > SOFA[2] - 6 - room && q.z < SOFA[3] + 6 + room) && q.x > X0 + 14 && q.x < X1 - 14 && q.z > Z0 + 14 && q.z < Z1 - 14 ? q : null; };
  // Garlands of flags over the road, between two bunches of balloons.
  for (const s of [300, 1945, 2120]) { const at = [-1, 1].map((e) => y.at(s, e * (y.wall(s, e) + 7))), high = Math.max(at[0].y, at[1].y) + 17, ok = at.filter((q) => y.free(q.x, q.z) > 2 && !y.blocks(q.x, q.z, q.y, main, 2)); if (ok.length < 2) continue; at.forEach((q, i) => { const floor = y.ground(q.x, q.z, q.y); deco.bunch(q.x, floor, q.z, high + 5 - floor, 5, 2.6, s + i * 2); deco.cord([q.x, floor, q.z], [q.x, high, q.z], 0.3, "#fff3dc", 0, 0, 0); }); deco.bunting([at[0].x, high, at[0].z], [at[1].x, high, at[1].z], 3, 2.6); }
  const bent = (s: number) => [-40, -20, 0, 20, 40, 60].some((d) => Math.abs(main.bend[Math.round((s + d) / main.step) % main.n]) > 0.006);
  let plants = 0; for (let s = 40; s < main.length && plants < 5; s += 47) for (const side of [-1, 1]) { const q = beside(s, side, 15 + rnd() * 9, 12); if (!q || q.y > 4 || rnd() < 0.5 || plants >= 5 || bent(s) || [-20, 0, 20].some((a) => inTable(q.x + a, q.z) || inTable(q.x, q.z + a))) continue; claim(y, q.x, q.z, 11); deco.plant(q.x, FLOOR, q.z, 0.85 + rnd() * 0.3, ["#e8743a", "#4ca6d8", "#d84f8a"][plants % 3]); y.taken.push({ x: q.x, z: q.z, r: 14 }); y.light.add(q.x, 22, q.z + 9, BULBS[plants % 4], 0.9, 30); plants++; }
  // Cake that dropped, and crumbs of it and of the crisps.
  for (let s = 30, n = 0; s < main.length; s += 29) {
    const side = n % 2 ? 1 : -1, q = beside(s, side, 5 + rnd() * 6, 5); if (!q || q.y > 3) continue; n++;
    for (let i = 0; i < 5; i++) { const r = i ? 0.7 + rnd() * 1.2 : 2.2 + rnd() * 1.4, x = q.x + (rnd() - 0.5) * 9, z = q.z + (rnd() - 0.5) * 9; if (y.free(x, z) < r + 0.5 || !clear(y, x, z, r)) continue; deco.pillow(x, FLOOR + r * 0.6, z, r * 2.2, r * 1.5, r * 1.9, n % 3 ? ["#e8b062", "#d8924a"][i % 2] : ["#7a4028", "#f0c27a"][i % 2], { e: 0.75, turn: rnd() * 6, bumps: 0.3, sides: 10 }); }
    if (n % 3 === 0) { k.put(q.x, FLOOR, q.z, rnd() * 6); crisp(k, q.x, FLOOR + 3, q.z, 4.5, rnd() * 6, 0.7); }
  }
  let cakes = 0; for (const [s, side] of [[120, 1], [690, -1], [780, 1], [1975, 1], [2060, -1], [560, -1]] as const) { const q = beside(s, side, 16, 13); if (!q || q.y > 4 || cakes >= 2) continue; claim(y, q.x, q.z, 13); cake(y, deco, q.x, q.z, q.turn); cakes++; }
  let glasses = 0; for (const [s, side] of [[200, -1], [590, 1], [720, 1], [1900, -1], [2010, 1], [2180, -1]] as const) { const q = beside(s, side, 8, 5); if (!q || q.y > 4 || glasses >= 3) continue; claim(y, q.x, q.z, 7); const color = ["#ff8a3d", "#5cf0c0", "#ff5fa8", "#ffe14a"][glasses++]; drink(k, q.x, FLOOR, q.z, 14, color, BULBS[glasses % 4]); y.lamp(q.x, 9, q.z, color, { size: 6, power: 1, reach: 24, bright: 0.3, floor: FLOOR }); for (let i = 0; i < 14; i++) deco.balloon(q.x + Math.sin(i * 2.4) * 2.8, 2 + ((i * 1.7) % 8), q.z + Math.cos(i * 2.4) * 2.8 + 1.8, 0.3 + (i % 3) * 0.16, "#ffffff", 0.3, i); }
  // Below the coffee table hang blankets, for whoever is tired. A sign on its edge says so.
  { const wide = (z: number) => (z < RING.z ? RING.r : Math.sqrt(Math.max(0, RING.r ** 2 - (z - RING.z) ** 2))) - 1.5; tent(y, RING.x, BACK + 1, RING.z + RING.r - 2, TABLE - 3.4, wide); for (const z of [-90, -50, -10, 30, 75]) for (const e of [-1, 1]) y.light.add(RING.x + e * 27, 7, z, z % 20 ? AMBER : "#ff8a5a", 1.3, 36); }
  { const q = y.at(420, 0), m = y.at((CUP.from + CUP.to) / 2 - 18, 0); neon(y, [{ text: "BLANKET FORT", color: "#ff9a3c", x: q.x, y: TABLE + 6, z: BACK + 1, turn: Math.PI, wide: 50 }, { text: "PUNCH", color: PINK, x: m.x, y: 29, z: m.z, turn: m.turn + Math.PI / 2, wide: 34 }, { text: "DUST CLUB", color: "#c77dff", x: 219, y: FEET + 15, z: SOFA[3] + 1.2, turn: 0, wide: 52 }]); }
  // Light from the sides under the sofa, and the stool gets a seam.
  for (let z = SOFA[2] + 20; z < SOFA[3]; z += 45) { y.light.add(SOFA[0] + 4, 5, z, PINK, 1.3, 34); y.light.add(SOFA[1] - 4, 5, z, BLUE, 1.3, 34); }
  for (const [x, z, w, d] of [[-200, 242.6, 134, 1], [-200, 113.4, 134, 1], [-267.5, 178, 1, 128], [-132.5, 178, 1, 128]] as const) for (const h of [2.6, STOOL - 1.5]) deco.pillow(x, h, z, w + 1.6, 1.3, d + 1.6, "#ffb0d8", { e: 0.2, sides: 8 });
  drift(y, BULBS, { many: 60, size: 0.13, fall: 0.7, along: 0.6 });
}
/** A piece of a birthday cake that fell over on its side of the table and stayed up, with its candle still on. */
function cake(y: Yard, deco: Deco, x: number, z: number, turn: number): void {
  const { kit: k } = y, A = 1.5, R = 13; k.put(x, FLOOR, z, turn + 0.6);
  const layers = [[0, 2.6, "#e8b062"], [2.6, 3.3, "#e8435a"], [3.3, 5.6, "#f0c27a"], [5.6, 6.3, "#7a4028"], [6.3, 8.6, "#e8b062"], [8.6, 10.2, "#ff9ad5"]] as const, at = (i: number, h: number): V3 => { const a = -A / 2 + (A * i) / 6; return [Math.cos(a) * R - R * 0.55, h, Math.sin(a) * R]; }, tip = (h: number): V3 => [-R * 0.55, h, 0];
  for (const [lo, hi, color] of layers) { const q: Paint = { color, glow: 0.1 }; for (let i = 0; i < 6; i++) k.quad(at(i + 1, lo), at(i, lo), at(i, hi), at(i + 1, hi), q); k.quad(tip(lo), at(0, lo), at(0, hi), tip(hi), q); k.quad(at(6, lo), tip(lo), tip(hi), at(6, hi), q); }
  for (let i = 0; i < 6; i++) k.tri(tip(10.2), at(i + 1, 10.2), at(i, 10.2), { color: "#ffb0dc", glow: 0.15 });
  for (let i = 0; i <= 6; i++) { const [a, h, b] = at(i, 10.2); deco.pillow(...k.world(a * 0.99, h, b * 0.99), 2.4, 2 + (i % 3), 2.4, "#ffb0dc", { e: 1, sides: 10, glow: 0.12 }); }
  deco.pillow(...k.world(R * 0.2, 11.4, -3), 3.4, 3.2, 3.4, "#e8233f", { e: 1, sides: 16, glow: 0.2 });
  k.round(-1, 10.2, 3, [[0.8, 0], [0.8, 5]], 12, (_, i) => ({ color: i % 2 ? "#ffffff" : BLUE, glow: 0.2 })); const w = k.world(-1, 15.4, 3); deco.flame(...w, 1.3); y.lamp(w[0], w[1] + 1.4, w[2], AMBER, { size: 4, power: 1.6, reach: 30, bright: 0.5, floor: FLOOR });
}

/** The TV on its cabinet, with a film on it of a race that somebody else is winning. */
function tv(y: Yard, b: Boards): void {
  const { kit: k } = y, [x0, x1, z0, z1] = CAB, wood: Paint = { color: "#6b3f5a" }, m = (z0 + z1) / 2, long = z1 - z0, wide = x1 - x0, mx = (x0 + x1) / 2, top = CABINET - 0.42, X = -314, W = 176, H = 92, y0 = 22, zc = -44;
  k.put(mx, FLOOR, m); k.box(0, top - FLOOR - 1.6, 0, wide, 1.6, long, { color: "#8a5470" }, { under: true }); for (let i = 0; i < 4; i++) { const l = long / 4, z = -long / 2 + l * (i + 0.5); k.box(-3, 1.4, z, wide - 8, top - FLOOR - 3, l - 1.2, wood); k.ball(wide / 2 - 6.4, 5, z, 1, { color: AMBER, glow: 0.5 }, 1, 1); k.box(wide / 2 - 6.9, 2, z, 0.3, top - FLOOR - 4.4, l - 4, { color: "#7d4a68" }); }
  k.put(X, 0, zc); k.box(-3, y0 - 2.6, 0, 6, H + 5.2, W + 5.2, { color: "#120e20", foot: 1 }, { under: true }); k.box(-3, top, 0, 5, y0 - top, 26, { color: "#1b1630" }); k.box(2, top, 0, 26, 1, 70, { color: "#1b1630" }); k.ball(0.4, y0 - 1.3, 0, 0.6, { color: "#ff3040", glow: 4 }, 1, 0);
  // A note that somebody put on it in 2019.
  k.put(X + 0.5, y0 + 3, zc + W / 2 - 16, -Math.PI / 2); k.quad([-13, 0, 0], [13, 0, 0], [12.4, 15, 1.4], [-13.4, 14.6, 1.4], { color: "#ffe14a", glow: 0.7 }); k.board(-0.3, 5, 0.9, 23, 5.8, b.more, 0.9);
  for (let i = 0; i < 9; i++) for (const h of [14, 40]) y.light.add(X + 26, h, zc - W / 2 + (i + 0.5) * (W / 9), BLUE, h < 20 ? 1.1 : 0.7, 58);
  const canvas = document.createElement("canvas"); canvas.width = 256; canvas.height = 134; const g = canvas.getContext("2d")!, map = new THREE.CanvasTexture(canvas); map.colorSpace = THREE.SRGBColorSpace;
  const geometry = new THREE.PlaneGeometry(W, H), material = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.25, 1.25, 1.35), fog: false }), screen = new THREE.Mesh(geometry, material); screen.position.set(X + 0.3, y0 + H / 2, zc); screen.rotation.y = Math.PI / 2; screen.userData.free = () => { geometry.dispose(); material.dispose(); map.dispose(); }; y.extra.push(screen);
  let next = 0; y.moving.push((t) => { if (t < next && t > 0) return; next = t + (software ? 0.5 : 0.12); film(g, t); map.needsUpdate = true; });
  // Two loudspeakers, which are the reason for the letter to the neighbours.
  for (const [x, z, turn] of [[-304, -186, 0.15], [-300, 104, -0.2]] as const) { k.put(x, FLOOR, z, turn); k.box(0, 0, 0, 30, 74, 34, { color: "#241a3a" }); k.box(15.1, 2, 0, 0.4, 70, 31, { color: "#32244e", foot: 1 }); for (const [h, r] of [[20, 13], [47, 10], [64, 5]] as const) { ring(k, 15.4, h, 0, r, PINK); }
    const q = new Kit(new Light(), true); q.put(0, 0, 0); for (const [h, r] of [[20, 11.4], [47, 8.6], [64, 3.8]] as const) cone(q, 0, h, 0, r); const o = q.whole(false), co = Math.cos(turn), si = Math.sin(turn); y.extra.push(o); y.moving.push((t) => { const d = 15.6 + Math.max(0, Math.sin(t * 13.4)) ** 3 * 1.3; o.position.set(x + co * d, FLOOR, z + si * d); o.rotation.y = -turn; }); }
  // What always lies in front of a TV: a controller, a remote and its batteries.
  const pad = software ? "#f4f6ff" : "#8c74d6"; k.put(-284, top, -104, 0.7); k.soft = 0.8; k.box(0, 1, 0, 11, 2.6, 18, { color: pad }, { tip: 0.86 }); k.soft = 0; for (const e of [-1, 1]) { k.ball(3, 1.8, e * 10, 4.4, { color: pad }, 0.6); k.pole(1.6, 3.4, e * 4, 1.3, 1.6, { color: DARK }, 9); k.ball(1.6, 5, e * 4, 1.7, { color: DARK }, 0.4); } for (let i = 0; i < 4; i++) k.ball(-2.6 + Math.cos(i * 1.571) * 1.7, 3.7, 6.6 + Math.sin(i * 1.571) * 1.7, 0.7, { color: BULBS[i], glow: 1.4 }, 0.6, 0);
  for (const [x, z, t] of [[-274, -134, 0.4], [-281, -128, 1.3]] as const) { k.put(x, top + 1.5, z, t); k.beam([-5, 0, 0], [3, 0, 0], 3, { color: "#2f8f4a" }); k.beam([3, 0, 0], [5, 0, 0], 3, { color: AMBER }); k.beam([5, 0, 0], [5.8, 0, 0], 1.2, { color: "#dfe6f2" }); }
}
/** A round plate that stands up and looks along x. */
function disc(k: Kit, x: number, y: number, z: number, r: number, thick: number, q: Paint): void { const n = 16, at = (i: number, d: number): V3 => { const a = (i / n) * 6.2832; return [x + d, y + Math.sin(a) * r, z + Math.cos(a) * r]; }; for (let i = 0; i < n; i++) { k.tri(at(i + 1, thick), at(i, thick), [x + thick, y, z], q); k.quad(at(i, 0), at(i, thick), at(i + 1, thick), at(i + 1, 0), { ...q, foot: 0.7 }); } }
/** A flat ring and a cone that look along x. */
function ring(k: Kit, x: number, y: number, z: number, r: number, color: string): void { const n = 18, at = (i: number, q: number): V3 => { const a = (i / n) * 6.2832; return [x, y + Math.sin(a) * q, z + Math.cos(a) * q]; }; for (let i = 0; i < n; i++) k.quad(at(i + 1, r * 0.9), at(i + 1, r), at(i, r), at(i, r * 0.9), { color, glow: 1.7 }); }
function cone(k: Kit, x: number, y: number, z: number, r: number): void { const n = 14, at = (i: number, q: number, d: number): V3 => { const a = (i / n) * 6.2832; return [x + d, y + Math.sin(a) * q, z + Math.cos(a) * q]; }; for (let i = 0; i < n; i++) { k.quad(at(i, r, 0), at(i + 1, r, 0), at(i + 1, r * 0.4, -r * 0.16), at(i, r * 0.4, -r * 0.16), { color: "#5a4a80" }); k.tri(at(i, r * 0.4, -r * 0.16), at(i + 1, r * 0.4, -r * 0.16), [x + r * 0.16, y, z], { color: "#8a78b8" }); } }
/** One picture of the film: a road at night with three cars that change places. */
function film(g: CanvasRenderingContext2D, t: number): void {
  const W = 256, H = 134, mid = 58, sway = Math.sin(t * 0.7) * 34; const sky = g.createLinearGradient(0, 0, 0, mid); sky.addColorStop(0, "#152a8a"); sky.addColorStop(1, "#4fc0ff"); g.fillStyle = sky; g.fillRect(0, 0, W, mid); dot(g, 196 - sway * 0.4, 30, 15, "#fff3b0");
  for (let i = 0; i < 12; i++) { g.fillStyle = i % 2 ? "#1f3fa8" : "#2a55c4"; const h = 12 + ((i * 37) % 23); g.fillRect(((i * 26 - sway * 0.6 + 300) % 312) - 28, mid - h, 22, h); }
  g.fillStyle = "#1c7a8a"; g.fillRect(0, mid, W, H - mid); const at = (d: number) => mid + (H - mid) * d, x = (d: number) => W / 2 + sway * (1 - d) * (1 - d) * 1.6;
  for (let i = 9; i >= 0; i--) { const a = ((i + 1 - ((t * 3) % 1)) / 10) ** 2.4, b = Math.max(0, (i - ((t * 3) % 1)) / 10) ** 2.4, w = 118; poly(g, (i + Math.floor(t * 3)) % 2 ? "#ffffff" : PINK, x(a) - w * a * 1.14 - 2, at(a), x(a) + w * a * 1.14 + 2, at(a), x(b) + w * b * 1.14 + 2, at(b), x(b) - w * b * 1.14 - 2, at(b)); poly(g, "#4a4a78", x(a) - w * a, at(a), x(a) + w * a, at(a), x(b) + w * b, at(b), x(b) - w * b, at(b)); }
  for (const [n, c] of [[0, "#ffd23d"], [1, "#ff5f5f"], [2, "#5cf0c0"]] as const) { const d = 0.2 + n * 0.24 + Math.sin(t * 0.9 + n * 2) * 0.07, q = 54 * d, px = x(d) + Math.sin(t * 1.3 + n * 2.3) * 60 * d, py = at(d); g.fillStyle = "#15122a"; g.fillRect(px - q, py - q * 0.42, q * 0.5, q * 0.5); g.fillRect(px + q * 0.5, py - q * 0.42, q * 0.5, q * 0.5); g.fillStyle = c; g.fillRect(px - q * 0.55, py - q * 0.5, q * 1.1, q * 0.42); g.fillRect(px - q * 0.8, py - q * 0.78, q * 1.6, q * 0.18); dot(g, px, py - q * 0.8, q * 0.3, c); }
  words(g, `LAP ${1 + (Math.floor(t / 14) % 3)}/3`, "#ffffff", { x: 38, y: 16, size: 17, wide: 62 }); words(g, ["1ST", "2ND", "3RD"][Math.floor(t / 5) % 3], "#ffe14a", { x: 232, y: 16, size: 20, wide: 40 });
}

/** The road goes down along a black cable that ends in a socket. */
function cable(y: Yard): void {
  const { kit: k } = y, black: Paint = { color: "#1d1730" }, pts: V3[] = []; for (let s = 150; s <= 330; s += 9) { const q = y.at(s, -(y.wall(s, -1) + 3.4)); pts.push([q.x, Math.max(1.6, q.y - 1.2), q.z]); } const [ex, , ez] = pts.at(-1)!; for (const [dx, dy, dz] of [[14, 0, -4], [24, 0, -18], [22, 0, -42], [16, 5, -66]]) pts.push([ex + dx, 1.6 + dy, ez + dz]); pts.push([ex + 14, 24, Z0 + 9]);
  k.put(pts[4][0], 0, pts[4][2]); const o = pts[4]; tube(k, pts.map(([a, b, c]): V3 => [a - o[0], b, c - o[2]]), () => 1.6, 8, (_, j) => (j === 4 ? { color: "#4a3f70" } : black)); const px = ex + 14; k.put(px, 0, Z0 + 1); k.box(0, 14, 0, 26, 26, 1.4, { color: "#f4f0ff", foot: 1 }, { under: true }); k.ball(0, 25, 2, 5, black, 1, 1); k.box(0, 21, 2, 8, 8, 5, black); for (const e of [-1, 1]) k.ball(e * 8, 31, 1, 1.1, { color: MINT, glow: 2.6 }, 1, 0);
  // A plant that has seen every party, and wears sunglasses because of the last one.
  const x = -168, z = -256; claim(y, x, z, 20); for (const p of pts) claim(y, p[0], p[2], 2.5); const pot: Paint = { color: "#e8743a" }; k.put(x, FLOOR, z, 0.9); k.round(0, 0, 0, [[13, 0], [17, 24], [19, 24], [19, 29], [16, 29], [15, 26], [0, 26]], 16, (j) => (j > 4 ? { color: "#4a2f28" } : pot)); const deco = decoOf(y); if (deco) for (let i = 0; i < 17; i++) { const a = i * 2.4, up = 30 + (i % 5) * 8, top: V3 = [x + Math.cos(a) * 6, up, z + Math.sin(a) * 6]; k.put(0, 0, 0); k.beam([x, 26, z], top, 1, { color: "#2c6b50" }); deco.leaf(top, a, 22 + (i % 4) * 5, 6 + (i % 3) * 3, 8, ["#1f8a4c", "#2fa45a", "#176f48", "#49b256"][i % 4]); }
  k.put(x, FLOOR, z, 0.9); if (!deco) for (let i = 0; i < 13; i++) { const a = i * 2.4, l = 20 + (i % 4) * 5, up = 34 + (i % 5) * 7, C = Math.cos(a), N = Math.sin(a), p = (t: number, w: number, lift = 0): V3 => [C * l * t - N * w, 26 + up * Math.sin(t * 1.9) + lift, N * l * t + C * w], leaf: Paint = { color: i % 2 ? "#3fa86a" : "#2f8f5a", glow: 0.06 }; k.beam([0, 26, 0], p(0.45, 0), 1, { color: "#2c6b50" }); for (const [t0, t1, w0, w1] of [[0.4, 0.7, 0.6, 6], [0.7, 1, 6, 0.4]]) { k.quad(p(t0, w0), p(t1, w1), p(t1, 0, 1), p(t0, 0, 1), leaf); k.quad(p(t0, 0, 1), p(t1, 0, 1), p(t1, -w1), p(t0, -w0), leaf); k.quad(p(t0, -w0), p(t1, -w1), p(t1, w1), p(t0, w0), { color: "#1f6b48" }); } }
  for (const e of [-1, 1]) { k.box(17.6, 14, e * 6.4, 2, 7, 10, { color: DARK, glow: 0.05 }); k.quad([18.7, 15, e * 6.4 + 4], [18.7, 15, e * 6.4 - 4], [18.7, 20, e * 6.4 - 4], [18.7, 20, e * 6.4 + 1], { color: "#5a4fd0", glow: 0.7 }); } k.box(18, 18.6, 0, 1.4, 1.6, 4, { color: DARK }); k.beam([18, 9, -4], [18.4, 8, 4], 1.1, { color: "#7a2f18" });
}

/** Three friends lean in on the sofa. You drive through below it. */
function sofa(y: Yard, b: Boards): void {
  const { kit: k } = y, [x0, x1, z0, z1] = SOFA, m = (z0 + z1) / 2, long = z1 - z0, green: Paint = { color: GREEN }, pale: Paint = { color: "#3fa880" }, W = x1 - x0, cx = (x0 + x1) / 2; k.put(cx, 0, m);
  k.soft = 1.4; k.box(0, FEET, 0, W, 11, long, { color: "#256f54" }); k.soft = 0; k.quad([-W / 2, FEET, -long / 2], [W / 2, FEET, -long / 2], [W / 2, FEET, long / 2], [-W / 2, FEET, long / 2], { color: "#4a3f86", glow: 0.3 }); for (const e of [-1, 1]) { k.soft = 2; k.box(0, FEET + 11, e * (long / 2 - 11), W, 28, 22, green); k.soft = 0; k.round(-W / 2 + 0.5, FEET + 39, e * (long / 2 - 11), [[0, 0], [0, 0.1]], 3, green); if (!decoOf(y)) k.box(0, FEET + 39, e * (long / 2 - 11), W, 4, 22, pale, { tip: 0.6, tipX: 0.95 }); }
  const deco = decoOf(y);
  for (let i = -1; i <= 1; i++) { const w = (long - 46) / 3; if (!deco) { k.box(-6, FEET + 11, i * w, W - 26, SEAT - FEET - 11, w - 1, pale); k.box(W / 2 - 17, SEAT, i * w, 20, 34, w - 1.4, pale, { tip: 0.94, tipX: 0.6 }); continue; }
    const h = SEAT - FEET - 11; deco.pillow(cx - 6, FEET + 11 + h / 2, m + i * w, W - 24, h, w - 0.6, "#3fa880", { piping: "#9fe8c4", e: 0.28 }); deco.pillow(cx + W / 2 - 20, SEAT + 17, m + i * w, 20, 36, w - 0.8, "#46b488", { e: 0.45, tip: 6, piping: "#9fe8c4" });
    for (const [u, v] of [[-9, 22], [9, 22], [-9, 10], [9, 10]]) deco.pillow(cx + W / 2 - 29 + (v / 34) * 6 - 0.6, SEAT + v, m + i * w + u, 2.4, 3, 3, "#1f6b50", { e: 1, sides: 10 });
  }
  if (deco) for (const e of [-1, 1]) deco.pillow(cx, FEET + 40, m + e * (long / 2 - 11), W + 2, 13, 25, "#35906e", { e: 0.5, piping: "#9fe8c4" });
  if (deco) k.soft = 1.4; k.box(W / 2 - 4, FEET + 11, 0, 8, 58, long, green); k.soft = 0;
  for (const e of [-1, 1]) for (const f of [-1, 1]) { k.put(cx + e * (W / 2 - 7), FLOOR, m + f * (long / 2 - 8)); if (y.free(cx + e * (W / 2 - 7), m + f * (long / 2 - 8)) > 4) k.round(0, 0, 0, [[3.2, 0], [5, FEET + 0.4]], 10, { color: "#8a5470" }); }
  // Above the way in and the way out it says where you are.
  for (const [z, turn, x, cell] of [[z1 + 0.4, 0, 230, b.change], [z0 - 0.4, Math.PI, 228, b.sockless]] as const) { k.put(x, FEET + 1.4, z, turn); k.box(0, -0.6, 0, 37.4, 9.8, 0.6, { color: CREAM, foot: 1 }, { under: true }); k.board(0, 0, 0.4, 36, 8.6, cell, 0.9); y.lamp(x, FEET - 0.5, z + (turn ? -3 : 3), AMBER, { size: 3, power: 1.5, reach: 26, bright: 0.4, floor: 0 }); }
  FRIENDS.slice(0, 3).forEach((f, i) => dance(y, x0 + 30, SEAT, -82 + i * 54, Math.PI, (q) => friend(q, f, true, 9.4), { high: 0.5, speed: 2.1 + i * 0.4, lean: 0.03, light: "#8fc8ff" }));
  // A cushion, and a blanket that nobody folds.
  for (const [x, z, turn, h, d, c, button] of [[x1 - 36, 48, 0.5, 24, 26, PINK, "#ffd0ea"], [x1 - 38, -108, -0.4, 22, 24, AMBER, "#fff0c8"]] as const) {
    if (!deco) { k.put(x, SEAT + 1, z, turn); k.box(0, 0, 0, 8, h, d, { color: c }, { tip: 0.8 }); continue; }
    deco.pillow(x, SEAT + h / 2, z, 9, h + 1, d + 1, c, { e: 0.55, turn, tip: 4, piping: button }); deco.pillow(x - Math.cos(turn) * 2.6, SEAT + h / 2, z - Math.sin(turn) * 2.6, 3, 3.4, 3.4, button, { e: 1, sides: 10, turn });
  }
  // A guitar that nobody can play, although everybody does.
  k.put(300, FLOOR, -172, Math.PI); { const red: Paint = { color: "#e8573a" }, pale2: Paint = { color: "#ffd9a0" }; for (const [h, r] of [[12, 12], [27, 9]] as const) disc(k, 0, h, 0, r, 5, red); disc(k, 5.1, 21, 0, 3.6, 0.2, { color: DARK }); k.box(3, 34, 0, 3, 36, 4, { color: "#6b3f2a" }); k.box(3, 70, 0, 3.4, 9, 6, { color: "#8a5434" }); k.box(5.4, 9, 0, 0.6, 1.6, 9, { color: "#6b3f2a" }); for (const w of [-1.2, 0, 1.2]) k.beam([5.8, 10, w], [5, 71, w], 0.2, pale2); }
  // A floor lamp behind it.
  k.put(306, FLOOR, -206); k.round(0, 0, 0, [[14, 0], [14, 1.4], [0, 2.4]], 16, { color: "#3a2a50" }); k.pole(0, 1, 0, 1, 78, { color: "#c9a24a" }, 8); k.round(0, 72, 0, [[24, 0], [15, 28]], 16, { color: "#ffd9a0", glow: 1.5, foot: 1 }); k.round(0, 72, 0, [[15, 28], [24, 0]], 16, { color: "#fff0d0", glow: 1.9 }); for (const [h, r, p] of [[70, 110, 1.4], [30, 70, 0.8]]) y.light.add(300, h, -206, AMBER, p, r); y.lamp(306, 80, -206, AMBER, { size: 22, power: 1, reach: 60, bright: 0.4, floor: 0 });
}

/** Everything that was ever lost: coins, socks, a crisp, a key, and the ones who live there. */
function below(y: Yard): void {
  const { kit: k, rnd, main } = y, put = (s: number, side: number, off: number) => { const q = y.at(s, side * (y.wall(s, side) + off)); return { ...q, ok: clear(y, q.x, q.z, 2.6) && !y.blocks(q.x, q.z, q.y, main, 1) && y.free(q.x, q.z) > off - 1.6 }; };
  // Springs in its belly, and a row of small lights that somebody hung up.
  if (software) for (let s = 826, i = 0; s < 1048; s += 11, i++) { const q = y.at(s, 0); k.put(q.x, FEET, q.z, q.turn); for (const e of [-1, 1]) for (let j = 0; j < 3; j++) k.round(0, -0.7 - j * 0.65, e * (6 + (i % 2) * 3), [[1.1 + j * 0.2, 0], [1.1 + j * 0.2, 0.26]], 9, { color: "#8f86b4" }); }
  for (const side of [-1, 1]) for (let s = 822, i = 0; s < 1052; s += 15, i++) { const q = y.at(s, side * (y.wall(s, side) + 0.9)); if (!software && i % 2) continue; k.put(q.x, 0, q.z, q.turn); k.box(0, FLOOR, 0, 0.5, 3.6, 0.5, { color: "#3a2a60" }); k.ball(0, 3.7, 0, 0.55, { color: BULBS[(i + (side > 0 ? 2 : 0)) % 4], glow: 3.2 }, 1, 1); y.lamp(q.x, 3.7, q.z, BULBS[(i + (side > 0 ? 2 : 0)) % 4], { size: 1.8, power: 1.9, reach: 17, bright: 0.6, floor: 0 }); }
  // Coins, in heaps and on their side.
  for (const [s, side, off, n, r] of [[842, 1, 6, 6, 3.4], [858, -1, 6, 9, 3], [880, -1, 7, 4, 4], [902, 1, 6, 8, 3.2], [926, 1, 8, 5, 3.6], [958, -1, 6, 7, 3.2], [984, 1, 6, 10, 3], [1010, -1, 7, 5, 3.6]] as const) { const q = put(s, side, off); if (!q.ok) continue; k.put(q.x, FLOOR, q.z, rnd() * 6); for (let i = 0; i < n; i++) k.round((rnd() - 0.5) * 0.8, i * 0.62, (rnd() - 0.5) * 0.8, [[r, 0], [r, 0.52], [r * 0.8, 0.54], [0, 0.5]], 14, { color: i % 3 === 1 ? "#d8dce8" : i % 3 ? "#e8a13a" : "#ffcf4a", glow: 0.12 }); }
  // The capital of left socks.
  for (const [s, side, off, size, a, c] of [[868, 1, 6.5, 2.6, "#8fe3c4", "#ff6f61"], [894, -1, 7, 2.3, "#ffd23d", "#5a4fd0"], [916, -1, 7, 2.5, "#ff9ad5", "#ffffff"], [946, 1, 8, 2.8, "#4cc9f0", "#ff9f1c"], [972, -1, 8, 2.4, "#ffffff", "#e8435a"], [1000, 1, 8, 2.6, "#6fe38c", "#2a3a8a"]] as const) { const q = put(s, side, off); if (q.ok) sock(k, q.x, FLOOR, q.z, q.turn + side * 0.5, size, a, c); }
  for (const [s, side, off, r] of [[850, 1, 13, 3.2], [874, -1, 13, 3.8], [890, 1, 15, 3], [908, 1, 12, 3.6], [934, -1, 13, 4], [952, 1, 14, 3], [968, 1, 13, 3.4], [992, -1, 13, 3.4], [1020, 1, 7, 2.6]] as const) { const q = put(s, side, off); if (q.ok) dance(y, q.x, FLOOR, q.z, q.turn + (side > 0 ? Math.PI : 0), (w) => dust(w, 0, 0, 0, r), { high: 0.8, speed: 3 + r * 0.3, lean: 0.05, light: "#8f7fff" }); }
  { const q = put(1036, -1, 9); if (q.ok) { crisp(k, q.x, 2.2, q.z, 6, 0.4, 0.3); } } // that one crisp
  { const q = put(900, -1, 16); k.put(q.x, 0.8, q.z, 0.8); ring(k, 0, 5, 0, 4.4, "#ffcf4a"); k.beam([0, 1, 0], [0, 1, 16], 1.3, { color: "#ffcf4a" }); for (const z of [11, 14.6]) k.box(0, -1.6, z, 1, 2.6, 1.6, { color: "#ffcf4a" }); }
  for (let i = 0; i < 26; i++) { const s = 1046 + i * 2.1, side = i % 2 ? 1 : -1, q = y.at(s, side * (y.wall(s, side) + 2.2 + rnd() * 2)); if (y.free(q.x, q.z) > 0.6) y.people.add(q.x, FLOOR, q.z, 1 + rnd() * 0.3, { close: true, flag: rnd() < 0.12 }); }
}

/** A rug of many small squares, turned a little, because nobody ever puts it straight. */
function rug(y: Yard): void {
  const { kit: k, rnd } = y, cx = 60, cz = 0, turn = 0.72, A = 10.5, N = 17, M = 10, colors = ["#ffb457", "#b03a7a", "#5a2f8a", "#e8606a", "#3a2a78", "#ffd9a0"]; k.put(cx, FLOOR + 0.12, cz, turn);
  if (software) for (let i = -N; i < N; i++) for (let j = -M; j < M; j++) { const e = Math.min(i + N, N - 1 - i, j + M, M - 1 - j), diamond = (Math.abs(i + 0.5) + Math.abs(j + 0.5)) % 6, [wx, , wz] = k.world((i + 0.5) * A, 0, (j + 0.5) * A); if (wx > X1 - 8 || wx < X0 + 8 || wz > Z1 - 8 || wz < Z0 + 8) continue; const c = e < 1 ? colors[0] : e < 2 ? colors[2] : diamond < 1.2 ? colors[5] : diamond < 3 ? colors[1] : colors[4]; k.quad([i * A, 0, (j + 1) * A], [(i + 1) * A, 0, (j + 1) * A], [(i + 1) * A, 0, j * A], [i * A, 0, j * A], { color: c }); }
  for (const e of [-1, 1]) for (let j = -M * 3; j < M * 3; j++) { const z = (j + 0.5) * (A / 3), [wx, , wz] = k.world(e * (N * A + 3), 0, z); if (wx < X1 - 4 && wz > Z0 + 4 && wz < Z1 - 4 && y.free(wx, wz) > 0) k.box(e * (N * A + 2.6), -0.1, z, 5.6, 0.3, 1.1 + rnd() * 0.5, { color: CREAM }); }
}

/** Everybody who is still on their feet, and what they dropped. */
function party(y: Yard, b: Boards): void {
  const { kit: k, rnd } = y, put = (x: number, z: number, turn: number, f: Friend, speed: number) => { if (y.free(x, z) > 14 && clear(y, x, z, 12)) dance(y, x, FLOOR, z, turn, (q) => friend(q, f, false, 9), { high: 3.4, speed, lean: 0.09, room: 15 }); };
  if (software) put(-128, -82, -0.6, FRIENDS[3], 4.2); put(-28, -186, 1.5, FRIENDS[4], 4.6); put(98, -104, 2.5, FRIENDS[5], 4.4); put(100, 158, -2.2, FRIENDS[1], 4);
  // The disco ball, and its light on the floor and the ceiling.
  const D = { ...BALL, r: 14 }; if (software) { const q = new Kit(new Light(), true); q.put(0, 0, 0); const rows = software ? 8 : 12, sides = software ? 12 : 20; for (let j = 0; j < rows; j++) { const a = (j / rows - 0.5) * Math.PI, c = ((j + 1) / rows - 0.5) * Math.PI; q.round(0, 0, 0, [[Math.cos(a) * D.r, Math.sin(a) * D.r], [Math.cos(c) * D.r, Math.sin(c) * D.r]], sides, (_, i) => ({ color: ["#e8ecff", "#b9c4f0", "#ffffff", "#ffc0e8", "#a8e8ff"][(i * 3 + j * 2) % 5], glow: (i * 7 + j * 5) % 6 ? 0.25 : 1.6, foot: 1 }), { smooth: false }); }
  const ball = q.whole(false); ball.position.set(D.x, D.y, D.z); y.extra.push(ball); y.moving.push((t) => { ball.rotation.y = t * 0.5; }); } k.put(D.x, D.y + D.r, D.z); k.pole(0, 0, 0, 0.5, HIGH - D.y - D.r, { color: "#c9d0e8" }); k.round(0, -1, 0, [[3, 0], [2, 3]], 8, { color: "#8a90b0" }); y.lamp(D.x, D.y, D.z, "#ffd0f0", { size: 46, power: 0.9, reach: 90, bright: 0.35, floor: 0 });
  if (!software) { k.put(GLOBE.x, GLOBE.y + GLOBE.r - 0.5, GLOBE.z); k.pole(0, 0, 0, 0.6, HIGH - GLOBE.y - GLOBE.r, { color: "#c9d0e8" }); k.round(0, -0.4, 0, [[4.6, 0], [3, 3]], 12, { color: "#8a90b0" }); y.lamp(GLOBE.x, GLOBE.y, GLOBE.z, "#ff9ae0", { size: 60, power: 1, reach: 90, bright: 0.3, floor: CABINET }); }
  const spots = (up: boolean): THREE.Mesh => { const w = new Kit(new Light(), true); w.put(0, 0, 0); for (let i = 0; i < 46; i++) { const a = i * 2.39996, r = 24 + ((i * 53) % 210), s = 2.4 + r * 0.018, c = BULBS[i % 4], X = Math.cos(a) * r, Z = Math.sin(a) * r, u: V3 = [Math.cos(a) * s * 1.5, 0, Math.sin(a) * s * 1.5], v: V3 = [-Math.sin(a) * s, 0, Math.cos(a) * s], p = (e: number, f: number): V3 => [X + u[0] * e + v[0] * f, 0, Z + u[2] * e + v[2] * f]; if (up) w.quad(p(-1, -1), p(1, -1), p(1, 1), p(-1, 1), { color: c, glow: 1 }); else w.quad(p(-1, 1), p(1, 1), p(1, -1), p(-1, -1), { color: c, glow: 0.8 }); } return w.whole(false); };
  if (software) for (const up of [false, true]) { const m = spots(up); m.position.set(D.x, up ? HIGH + FLOOR - 0.6 : FLOOR + 0.17, D.z); m.receiveShadow = false; y.extra.push(m); y.moving.push((t) => { m.rotation.y = t * (up ? -0.12 : 0.12); }); }
  for (const [x, z, c] of [[-150, -110, PINK], [-60, -190, BLUE], [90, -150, PINK], [110, -60, MINT], [150, 0, BLUE], [60, 110, PINK], [-20, 180, AMBER], [120, 200, MINT], [240, 200, PINK], [-60, -60, MINT], [80, 10, AMBER], [-110, 60, BLUE], [-110, 130, PINK]] as const) y.light.add(x, 13, z, c, 1.3, 58);
  // Balloons, some of them already on the floor.
  const colors = [PINK, AMBER, MINT, BLUE, "#ff7a4a", "#c77dff"]; for (const [x, z, h, n] of [[130, 236, 58, 13], [-320, 210, 62, 11], [296, 150, 56, 12], [-40, 262, 50, 10]] as const) { claim(y, x, z, 8); k.put(x, FLOOR, z); k.box(0, 0, 0, 7, 5, 5, { color: "#8a5470" }); for (let i = 0; i < n; i++) { const a = i * 2.4, r = 3 + Math.sqrt(i) * 5.4, u: V3 = [Math.cos(a) * r, h + ((i * 7) % 5) * 5 - r * 0.5, Math.sin(a) * r]; if (decoOf(y)) continue; k.beam([0, 5, 0], [u[0], u[1] - 7, u[2]], 0.18, { color: "#ffffff" }); k.ball(...u, 6.2, { color: colors[i % 6], glow: 0.3 }, 1.2, 1, 0.75); } decoOf(y)?.bunch(x, FLOOR, z, h, n, 6.2, x * 0.1); }
  for (let i = 0; i < 24; i++) { const x = -110 + rnd() * 330, z = -230 + rnd() * 480, r = 4.5 + rnd() * 2.5; if (y.free(x, z) < r + 2 || !clear(y, x, z, r + 1) || inTable(x, z) || (x > SOFA[0] - 34 && z < 100) || (x > 0 && z < -180)) continue; claim(y, x, z, r); const deco = decoOf(y); if (deco) deco.balloon(x, FLOOR + r * 1.2, z, r, colors[i % 6], 0.25, i); else { k.put(x, FLOOR, z); k.ball(0, r, 0, r, { color: colors[i % 6], glow: 0.28 }, 1.1, 1, 0.75); } }
  // Cups that fell over, a slipper, and a game that somebody left on the floor.
  for (const [x, z, t, c] of [[84, 118, 0.4, "#e8435a"], [138, 146, 2, BLUE], [-46, -120, 1, "#e8435a"], [130, 6, 2.6, MINT], [74, -36, 0.2, "#e8435a"]] as const) { if (y.free(x, z) < 6 || !clear(y, x, z, 7)) continue; claim(y, x, z, 9); k.put(x, FLOOR + 5.4, z, t); tube(k, [[-8, 0, 0], [-7.9, 0, 0], [6, 0, 0], [6.4, 0, 0]], (u) => (u < 0.2 ? 4 : u > 0.9 ? 6 : 5.5), 14, (i) => ({ color: i === 2 ? "#ffffff" : c })); }
  for (const [x, z, t] of [[60, 178, 0.6], [92, 206, 1]] as const) { if (y.free(x, z) < 14) continue; claim(y, x, z, 21); k.put(x, FLOOR, z, t); k.box(0, 0, 0, 40, 2.6, 15, { color: "#5a2f8a" }, { tip: 0.96 }); k.round(8, 2.4, 0, [[8.4, 0], [8, 5], [5, 9], [0, 10]], 14, { color: "#c77dff" }); for (const e of [-1, 1]) { k.ball(13, 9, e * 3.4, 1.6, { color: "#ffffff" }, 1.2, 1, 1); k.ball(14.3, 9.2, e * 3.4, 0.7, { color: DARK }, 1.2, 0, 1); k.beam([6, 10, e * 4], [2, 18, e * 6], 3, { color: "#ffb0dc" }); } }
  for (const [x, z, t, c] of [[-22, -140, 0.7, "#ffffff"], [118, -34, 0.2, PINK], [-120, -128, 1.1, "#ffffff"], [-104, 170, 0.5, "#3d7bff"], [160, 172, 0.9, "#ffffff"]] as const) if (y.free(x, z) > 7 && clear(y, x, z, 6)) { claim(y, x, z, 6); die(k, x, FLOOR, z, t, 8, c); }
  for (const [x, z, t, n] of [[-62, -142, 1.1, 5], [62, -78, -0.6, 5], [-100, 196, 0.2, 5], [140, 100, 2.6, 3]] as const) if (y.free(x, z) > 6 && clear(y, x, z, 9)) dance(y, x, FLOOR, z, t, (w) => { for (let i = 0; i < n; i++) pawn(w, (i - (n - 1) / 2) * 4.2, 0, (i % 2) * 3, [PINK, BLUE, AMBER, MINT, "#e8435a"][i], 1.35); }, { high: 1.6, speed: 4.4, room: 12 });
  for (let i = 0; i < 90; i++) { const s = 316 + i * 4.8 + rnd() * 2, side = i % 2 ? 1 : -1, w = y.at(s, side * (y.wall(s, side) + 1.6 + rnd() * 2.4)); if (s > 700 || y.free(w.x, w.z) < 0.5 || !clear(y, w.x, w.z, 0.5)) continue; y.people.add(w.x, FLOOR, w.z, 1 + rnd() * 0.3, { close: true, flag: rnd() < 0.08 }); }
  y.sign(520, 1, b.wifi, { w: 8, up: 2.4, glow: 0.9, off: 2.6 }); y.sign(300, -1, b.sorry, { w: 9, up: 2.4, glow: 0.8, off: 2.4 });
}

/** The back of a book in the case: round, with ribs of the binding, gold lines, and a title or a small star. */
function spine(k: Kit, w: number, t: number, color: string, title: Cell | null): void {
  const W = (w - 0.15) / 2, line: [number, number][] = [[-W, -1], [-W * 0.72, -0.35], [-W * 0.3, -0.05], [W * 0.3, -0.05], [W * 0.72, -0.35], [W, -1]], gold: Paint = { color: "#ffc861", glow: 0.35, foot: 1 };
  const ring = (y0: number, y1: number, out: number, q: Paint) => { for (let i = 0; i < 5; i++) { const [a, z0] = line[i], [b, z1] = line[i + 1]; k.quad([a, y0, z0 + out], [b, y0, z1 + out], [b, y1, z1 + out], [a, y1, z0 + out], i === 0 || i === 4 ? { ...q, foot: 0.62 } : q); } };
  ring(0, t, 0, { color, foot: 0.85 }); for (const h of [0.06, 0.9]) ring(t * h, t * h + 0.42, 0.1, gold); for (const h of [0.2, 0.76]) ring(t * h, t * h + 0.6, 0.22, { color });
  if (title) { const u = w * 0.27; k.quad([u, t * 0.24, 0.1], [u, t * 0.74, 0.1], [-u, t * 0.74, 0.1], [-u, t * 0.24, 0.1], { color: "#fff3dc", cell: title, glow: 0.2 }); }
  else { const r = w * 0.2, y = t * 0.5; k.quad([0, y - r * 1.6, 0.08], [r, y, 0.08], [0, y + r * 1.6, 0.08], [-r, y, 0.08], gold); }
}

/** The road climbs over everything that somebody meant to read, and ends on what they play instead. Behind it is the bookcase. */
function* books(y: Yard, b: Boards): Steps {
  const { kit: k, rnd, main } = y, pages: Paint = { color: "#f7ecd2" };
  for (let s = CLIMB.from; s < CLIMB.games; s += 12.2) { const q = y.at(s, 0), tilt = Math.abs(main.tilt[Math.round(s / main.step)]) * 10, i = Math.round(s / main.step), slope = (main.z[i + 3] - main.z[i - 3]) / (6 * main.step), top = q.y - 0.7 - tilt - Math.abs(slope) * 6, W = main.half[i] * 2 + 3.2; let h = FLOOR; k.put(q.x, 0, q.z, q.turn);
    while (h < top - 0.8) { const t = Math.min(top - h, 2.2 + rnd() * 1.9), d = W + 2 + rnd() * 5, off = (rnd() - 0.5) * 2.6, col = BOOKS[Math.floor(rnd() * BOOKS.length)], w = 12.6 + rnd() * 1.6; k.box(0, h, off, w, 0.45, d, { color: col }, { under: true }); k.box(0, h + 0.45, off, w - 0.8, Math.max(0.2, t - 0.9), d - 1.4, pages); k.box(0, h + t - 0.45, off, w, 0.45, d, { color: col }); const e = rnd() < 0.5 ? -1 : 1; k.box(0, h, off + (e * (d - 0.4)) / 2, w, t, 0.7, { color: col, foot: 0.9 }); h += t; } }
  yield; for (let s = CLIMB.games + 8, n = 0; s <= CLIMB.to - 4; s += 15.4, n++) { const q = y.at(s, 0), low = Math.min(y.at(s - 8, 0).y, y.at(s + 6, 0).y) - 0.6; let h = FLOOR, i = n; while (h < low - 1.2) { const t = Math.min(low - h, 4.6); crate(k, q.x, h, q.z, q.turn + Math.PI / 2, main.half[Math.round(s / main.step)] * 2 + 7 + (i % 2) * 3, t, 15, ["#e8435a", "#2ec4b6", "#ffb43d", "#8a5ad0"][i % 4], part(b.games, i % 4)); k.put(q.x, h, q.z, q.turn); for (const e of [-1, 1]) { const f = e * (main.half[Math.round(s / main.step)] + 3.55 + (i % 2) * 1.5); k.quad([-e * 7, 0.3, f], [e * 7, 0.3, f], [e * 7, t - 0.3, f], [-e * 7, t - 0.3, f], { color: "#ffffff", cell: part(b.games, i % 4), glow: 0.2 }); } h += t; i++; } }
  // The case: dark wood, four shelves, and books that lean on each other.
  const x0 = -18, x1 = 214, z = -274, D = 24, wood: Paint = { color: "#7a4a64" }, H = 108; yield; for (const x of [x0, (x0 + x1) / 2, x1]) { k.put(x, FLOOR, z); k.box(0, 0, -D / 2, 3, H, D, wood); } for (let i = 0; i < 2; i++) { const l = (x1 - x0) / 2; k.put(x0 + l * (i + 0.5), FLOOR, z); k.box(0, H, -D / 2, l + 6, 3, D + 2, wood, { under: true }); k.quad([-l / 2, 0, -D + 0.5], [l / 2, 0, -D + 0.5], [l / 2, H, -D + 0.5], [-l / 2, H, -D + 0.5], { color: "#3a2348" }); }
  for (let r = 0; r < 4; r++) { yield; const h = 1 + r * 27; for (let i = 0; i < 2; i++) { const l = (x1 - x0) / 2, a = x0 + l * i + 2, e = a + l - 4; k.put((a + e) / 2, FLOOR + h, z); k.box(0, -1.6, -D / 2, l, 1.6, D, wood, { under: true }); k.quad([-l / 2, 24.8, -3], [l / 2, 24.8, -3], [l / 2, 25.3, -3], [-l / 2, 25.3, -3], { color: BULBS[(r + i) % 4], glow: 2.4 }); y.light.add((a + e) / 2 - 20, FLOOR + h + 17, z + 6, BULBS[(r + i) % 4], 0.9, 40); y.light.add((a + e) / 2 + 24, FLOOR + h + 17, z + 6, BULBS[(r + i) % 4], 0.9, 40);
      for (let x = a + 1; x < e - 7; ) { if (rnd() < 0.1) { const g = 9 + rnd() * 5; if (rnd() < 0.5) { k.put(x + g / 2, FLOOR + h, z); pawn(k, 0, 0, -8, BULBS[Math.floor(rnd() * 4)], 3.4); } x += g; continue; } const w = 3 + rnd() * 3.4, t = 15 + rnd() * 8, d = 14 + rnd() * 4, col = BOOKS[Math.floor(rnd() * BOOKS.length)]; k.put(x + w / 2, FLOOR + h, z); k.box(0, 0, -d / 2 - 1, w - 0.15, t, d, { color: col, foot: 0.8 }); if (!software) { rnd(); spine(k, w, t, col, w > 5 ? part(b.titles, Math.floor(rnd() * 4)) : null); } else { k.quad([-w * 0.42, t * 0.72, -0.9], [w * 0.42, t * 0.72, -0.9], [w * 0.42, t * 0.86, -0.9], [-w * 0.42, t * 0.86, -0.9], { color: rnd() < 0.5 ? "#ffe9b0" : "#ffffff", glow: 0.15 }); if (w > 5) { const c = part(b.titles, Math.floor(rnd() * 4)), u = w * 0.36, T = t * 0.66; k.quad([u, 1, -0.88], [u, T, -0.88], [-u, T, -0.88], [-u, 1, -0.88], { color: "#fff3dc", cell: c, glow: 0.2 }); } } x += w; } } }
  for (let i = 0; i < 60; i++) { const s = 1230 + i * 3.1, side = i % 3 ? 1 : -1, q = y.at(s, side * (y.wall(s, side) + 1.5)); if (s > 1372 || y.blocks(q.x, q.z, q.y, main, 1)) continue; y.people.add(q.x, q.y - 0.2, q.z, 1 + rnd() * 0.2, { close: true, flag: rnd() < 0.1 }); }
}

/** The coffee table: a bowl of crisps as large as a stadium, drinks, a game that is not over, and no wall at the edge. */
function table(y: Yard, b: Boards): void {
  const { kit: k, rnd } = y, T = TABLE - 0.36, edge: [number, number][] = [], wood: Paint = { color: "#d98a4a" }, n = 28; for (let i = 0; i <= n; i++) { const a = (i / n) * Math.PI; edge.push([Math.cos(a) * RING.r, Math.sin(a) * RING.r]); } edge.push([-RING.r, BACK - RING.z + 8], [-RING.r + 8, BACK - RING.z], [RING.r - 8, BACK - RING.z], [RING.r, BACK - RING.z + 8]);
  // The top in strips, so that it gets the light of what stands on it.
  const half = (z: number) => (z <= 0 ? RING.r - Math.max(0, 8 - (z - (BACK - RING.z))) : Math.sqrt(Math.max(0, RING.r ** 2 - z * z))), from = BACK - RING.z, rows = 28, P = 8, deco = decoOf(y); k.put(RING.x, T, RING.z); for (let j = 0; j < rows; j++) { const z0 = from + ((RING.r - from) * j) / rows, z1 = from + ((RING.r - from) * (j + 1)) / rows, a = half(z0), c = half(z1); for (let i = 0; i < P; i++) { const u = (i / P) * 2 - 1, v = ((i + 1) / P) * 2 - 1; const top: [V3, V3, V3, V3] = [[u * c, 0, z1], [v * c, 0, z1], [v * a, 0, z0], [u * a, 0, z0]]; if (deco) deco.boards(k.world(...top[0]), k.world(...top[1]), k.world(...top[2]), k.world(...top[3]), "#c97b42"); else k.quad(...top, { color: (j + (i >> 2)) % 3 ? "#c97b42" : "#d98a4e" }); }
    if (deco) deco.boards(k.world(-a, -2.6, z0), k.world(a, -2.6, z0), k.world(c, -2.6, z1), k.world(-c, -2.6, z1), "#b0704a", P, 1); else k.quad([-a, -2.6, z0], [a, -2.6, z0], [c, -2.6, z1], [-c, -2.6, z1], { color: "#a8603e", glow: 0.22 }); }
  edge.forEach(([x, z], i) => { const [u, w] = edge[(i + 1) % edge.length]; k.quad([u, -2.6, w], [x, -2.6, z], [x, 0, z], [u, 0, w], wood); k.quad([u * 1.004, -1.6, w * 1.004], [x * 1.004, -1.6, z * 1.004], [x * 1.004, -1, z * 1.004], [u * 1.004, -1, w * 1.004], { color: PINK, glow: 2 }); });
  for (const [x, z] of [[-76, -84], [18, -92], [-62, 86], [2, 92]]) if (y.free(x, z) > -40) { k.put(x, FLOOR, z); k.round(0, 0, 0, [[2.6, 0], [3.8, T - FLOOR - 2.6]], 10, { color: "#8a4f34" }); }
  // Crisps. The first one is free, and after that you can not stop.
  const x = -29, z = 50; k.put(x, T, z); k.round(0, 0, 0, [[13, 0], [20, 5], [25, 13], [26.4, 13], [26.4, 14.4], [24, 14.4], [20, 9]], 22, (j, i) => ({ color: j > 1 && j < 5 ? "#ffffff" : (i >> 1) % 2 ? BLUE : "#7fc4ff" })); k.round(0, 9, 0, [[21, 0], [13, 5], [0, 8]], 14, { color: "#e8a93a" }); for (let i = 0; i < (software ? 30 : 64); i++) { const a = i * 2.4, r = Math.sqrt(i / 64) * 21; crisp(k, x + Math.cos(a) * r, T + 18.6 - r * 0.24 + rnd() * 1.6, z + Math.sin(a) * r, 4.6 + rnd() * 1.6, rnd() * 6, (rnd() - 0.5) * 1.3); } k.put(x, T, z);
  for (const [dx, dz, s, t] of [[28, -40, 4, 0.4], [-22, -36, 4.6, 1.8], [-30, -58, 4, 2.6]] as const) crisp(k, x + dx * 0.9, T + 1.2, z + dz, s, t, 0);
  can(k, -58, T, -26, -0.9, b.fizz); can(k, -72, T, -48, -1.2, b.fizz, 0.9); can(k, 0, T, -8, 2.6, b.fizz, 0.8); drink(k, -40, T, -14, 22, "#ff8a3d"); drink(k, -20, T, -6, 18, "#5cf0c0", BLUE); drink(k, -76, T, -20, 19, "#ff5fa8", AMBER); drink(k, 3, T, 34, 13, "#ffe14a", MINT); y.lamp(-40, T + 12, -14, "#ff8a3d", { size: 9, power: 1.2, reach: 32, bright: 0.3, floor: TABLE }); y.lamp(-20, T + 10, -6, MINT, { size: 8, power: 1.1, reach: 30, bright: 0.3, floor: TABLE }); y.light.add(-29, T + 26, 50, AMBER, 1, 46); y.light.add(10, T + 12, 90, PINK, 1.2, 40); y.light.add(-70, T + 12, 90, BLUE, 1.2, 40); y.light.add(14, T + 12, 20, AMBER, 1.1, 36);
  // A game that has been going on since Tuesday.
  { const gx = -46, gz = -78, N = 6, a = 6.4; k.put(gx, T, gz, 0.12); k.box(0, 0, 0, N * a + 4, 0.8, N * a + 4, { color: "#1f3a78" }); for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) { const rim = i === 0 || j === 0 || i === N - 1 || j === N - 1; k.quad([(i - N / 2) * a + 0.25, 0.86, (j + 1 - N / 2) * a - 0.25], [(i + 1 - N / 2) * a - 0.25, 0.86, (j + 1 - N / 2) * a - 0.25], [(i + 1 - N / 2) * a - 0.25, 0.86, (j - N / 2) * a + 0.25], [(i - N / 2) * a + 0.25, 0.86, (j - N / 2) * a + 0.25], { color: rim ? [PINK, AMBER, MINT, BLUE, "#ffffff"][(i * 2 + j * 3) % 5] : "#2a4a94", glow: 0.15 }); }
    for (const [dx, dz, c, t] of [[-14, 12, PINK, 0.4], [12, -9, BLUE, -0.6], [3, 14, AMBER, 1.2], [15, 13, MINT, 0]] as const) dance(y, gx + dx, T + 0.8, gz + dz, t, (w) => pawn(w, 0, 0, 0, c, 2), { high: 2.2, speed: 3.6 + dx * 0.02 }); die(k, gx - 4, T + 0.8, gz + 2, 0.5, 5.4); die(k, gx + 6, T + 0.8, gz + 4, 1.1, 5.4, PINK); }
  for (let s = 1452, i = 0; s < 1770; s += 3.4, i++) { const q = y.at(s, y.wall(s, 1) + 1.4 + (i % 2) * 1.5); if (y.taken.some((t) => Math.hypot(t.x - q.x, t.z - q.z) < t.r + 2) || y.free(q.x, q.z) < 0.4 || Math.hypot(q.x - x, q.z - z) < 28) continue; y.people.add(q.x, T, q.z, 1 + rnd() * 0.2, { close: true, flag: rnd() < 0.08 }); }
  string(k, [-84, T + 24, -100], [6, T + 24, -100], 4, BULBS, 4, 0.7); for (const e of [-84, 6]) { k.put(e, T, -100); k.pole(0, 0, 0, 0.7, 25, { color: CREAM }); }
}

/** How high the crust is where the shortcut runs over it, from 0 to 1. */
const pressed = (R: number) => (g: number, r: number) => (r > R - 3.4 && Math.cos(g) > 0 ? 0.2 + 0.8 * Math.min(1, Math.max(0, (Math.abs(Math.sin(g)) * R - 8) / 3)) : 1);
let crust: THREE.Material | null = null;
/** The pizza and its box, in one shape with a paint of their own: melted cheese with sauce and brown blisters, a crust from a hot oven that the shortcut has pressed flat, and cardboard with spots of grease. */
function baked(k: Kit, y: Yard, C: number, T: number, Z: number, R: number): void {
  const n = 72, line: [number, number][] = [[0, 1.2], [R * 0.5, 1.2], [R - 3.4, 1.25], [R - 2.8, 2.3], [R - 1.8, 2.75], [R - 0.8, 2.4], [R, 0.1]]; k.put(C, T, Z);
  for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, c = ((i + 1) / n) * 6.2832; if (Math.abs((a + c) / 2 - Math.PI) < 0.5) continue; const lump = (g: number, r: number) => (r > R - 3.4 ? 0.9 + 0.06 * Math.sin(g * 11) + 0.04 * Math.sin(g * 23 + 1) : 1), low = pressed(R), p = (g: number, [r, h]: [number, number]): V3 => [Math.cos(g) * r, h * lump(g, r) * low(g, r), Math.sin(g) * r]; for (let j = 0; j + 1 < line.length; j++) if (j) k.quad(p(a, line[j + 1]), p(a, line[j]), p(c, line[j]), p(c, line[j + 1]), { color: "#ffffff" }); else k.tri(p(a, line[0]), p(c, line[1]), p(a, line[1]), { color: "#ffffff" }); }
  crust ??= patch(lamplit(solid({ vertexColors: true, roughness: 0.62 })), { key: "pizza", uniforms: { noise: noiseUniform }, head: "varying vec3 vP; uniform sampler2D noise; vec4 nz(vec2 p) { return texture2D(noise, p); }", vertex: "vP = transformed;",
    color: `vec2 q = vP.xz - vec2(${C.toFixed(2)}, ${Z.toFixed(2)}); float r = length(q); vec3 c;
      if (r < ${(R + 0.1).toFixed(1)} && vP.y > ${(T + 0.09).toFixed(2)} && vP.y < ${(T + 3.6).toFixed(2)} && min(diffuseColor.r, diffuseColor.b) > .98) {
        vec4 n = nz(q * .021), m = nz(q * .055 + .3), g = nz(q * .19); float rim = smoothstep(${(R - 3.5).toFixed(1)}, ${(R - 2.9).toFixed(1)}, r + (m.r - .5) * .8);
        // Cheese that ran together, with sauce between it, and brown where it blistered.
        float melt = n.r * .5 + m.g * .5; c = mix(vec3(.84, .3, .025), vec3(1., .6, .1), smoothstep(.42, .62, melt)); c = mix(c, vec3(.62, .1, .035), smoothstep(.47, .4, melt + (g.r - .5) * .12) * .85); c = mix(c, vec3(.62, .1, .035), smoothstep(${(R - 5.2).toFixed(1)}, ${(R - 3.7).toFixed(1)}, r + (m.b - .5) * 2.5) * .8);
        c = mix(c, vec3(.5, .2, .05), smoothstep(.62, .74, g.g * .6 + m.r * .4) * .75); c *= .86 + .28 * g.b;
        vec3 bread = mix(vec3(.55, .25, .075), vec3(.9, .55, .22), smoothstep(.3, .7, m.r * .6 + g.r * .4)); bread = mix(bread, vec3(.17, .07, .03), smoothstep(.6, .72, g.g * .55 + n.b * .45) * .8); c = mix(c, bread, rim);
      } else {
        // Cardboard: fibres, and grease that soaked in.
        vec4 n = nz(vP.xz * .03 + vP.y * .021), f = nz(vec2(vP.x * .5 + vP.z * .5, vP.y * .9 + vP.z * .13)); c = diffuseColor.rgb * (.9 + .2 * f.g) * (.88 + .2 * n.g); c = mix(c, c * vec3(.72, .56, .4), smoothstep(.56, .6, n.r * .75 + f.r * .25) * .7);
      }
      diffuseColor.rgb = c;` });
  const m = k.whole(false); m.material = crust; y.extra.push(m);
}

/** The footstool with the last pizza on it. A slice is missing exactly where the road should be. */
function pizza(y: Yard, b: Boards): void {
  const { kit: k, rnd } = y, X = -200, Z = 155, W = 37, D = 33, T = STOOL - 0.1, card: Paint = { color: "#d9a868" }, inner: Paint = { color: "#f0cf98" }, cut = y.t.paths[1], hole = y.t.jumps.find((j) => j.path === 1)!, lip = y.at(hole.s, 0, 0, cut), gap = lip.x - hole.hole / 2;
  // The stool: a round cushion on short feet, with buttons.
  k.put(X, 0, 178); k.box(0, 2.4, 0, 134, T - 3.6, 128, { color: "#b0386e" }); k.box(0, T - 1.2, 0, 136, 1.2, 130, { color: "#d84f8a" }); for (const e of [-1, 1]) for (const f of [-1, 1]) k.round(e * 58, FLOOR, f * 55, [[2.6, 0], [4, 3]], 8, { color: "#c9a24a" }); for (let i = -4; i <= 4; i++) for (const e of [-1, 1]) { k.ball(i * 14, T * 0.6, e * 64.4, 1, { color: AMBER, glow: 0.7 }, 1, 0); k.ball(e * 67.4, T * 0.6, i * 13, 1, { color: AMBER, glow: 0.7 }, 1, 0); }
  // The box: a tray with a way in and a way out, and its lid behind it.
  const own = software ? k : new Kit(y.light, true); { const k = own;
  k.put(X, T, Z); k.quad([-W, 0.08, D], [W, 0.08, D], [W, 0.08, -D], [-W, 0.08, -D], inner); k.box(0, 0, -D, W * 2, 3.4, 0.7, card); k.box(0, 0, D, W * 2, 3.4, 0.7, card); for (const e of [-1, 1]) for (const f of [-1, 1]) { const l = D - 7.5; k.box(e * W, 0, f * (7.5 + l / 2), 0.7, 3.4, l, card); }
  }
  { const H = 30, back = 9, at = (u: number, v: number, o = 0): V3 => [u * W, 3.2 + v * H, D + 0.4 + v * back + o], lid = own; lid.quad(at(1, 0), at(-1, 0), at(-1, 1), at(1, 1), inner); lid.quad(at(-1, 0, 0.6), at(1, 0, 0.6), at(1, 1, 0.6), at(-1, 1, 0.6), card); for (const e of [-1, 1]) lid.quad(...((e > 0 ? [at(1, 0, 0.6), at(1, 0, -3), at(1, 1, -3), at(1, 1, 0.6)] : [at(-1, 0, -3), at(-1, 0, 0.6), at(-1, 1, 0.6), at(-1, 1, -3)]) as [V3, V3, V3, V3]), card); lid.quad(at(1, 1, -3), at(-1, 1, -3), at(-1, 1, 0.6), at(1, 1, 0.6), card);
    k.put(X, T, Z); k.quad(at(0.9, 0.3, -0.15), at(-0.9, 0.3, -0.15), at(-0.9, 0.86, -0.15), at(0.9, 0.86, -0.15), { color: "#ffffff", cell: b.pizza, glow: 0.8 }); k.quad(at(-0.9, 0.3, 0.75), at(0.9, 0.3, 0.75), at(0.9, 0.86, 0.75), at(-0.9, 0.86, 0.75), { color: "#ffffff", cell: b.pizza, glow: 0.8 }); }
  // The pizza, without the slice that somebody took.
  const R = 29.5, n = software ? 24 : 72, C = gap + 5.6; if (!software) baked(own, y, C, T, Z, R); k.put(C, T, Z); if (software) for (let i = 0; i < n; i++) { const a = (i / n) * 6.2832, c = ((i + 1) / n) * 6.2832, m = (a + c) / 2; if (Math.abs(m - Math.PI) < 0.5) continue; const low = pressed(R), p = (g: number, r: number, h: number): V3 => [Math.cos(g) * r, h * low(g, r), Math.sin(g) * r]; k.tri([0, 1.2, 0], p(c, R - 3, 1.2), p(a, R - 3, 1.2), { color: i % 2 ? "#ffd04a" : "#ffc43a", glow: 0.18 }); for (const [r0, h0, r1, h1, col] of [[R - 3, 1.2, R - 2.4, 2.8, "#e8a13a"], [R - 2.4, 2.8, R - 0.6, 2.8, "#f0b050"], [R - 0.6, 2.8, R, 0.1, "#c97f2e"]] as const) k.quad(p(a, r1, h1), p(a, r0, h0), p(c, r0, h0), p(c, r1, h1), { color: col }); }
  for (const e of [-1, 1]) { const a = Math.PI + e * 0.52, p = (r: number, h: number): V3 => [Math.cos(a) * r, h, Math.sin(a) * r], q: Paint = { color: "#ffe9a0", glow: 0.2 }; if (e > 0) k.quad(p(0, 0.1), p(R - 1, 0.1), p(R - 1, 1.2), p(0, 1.2), q); else k.quad(p(R - 1, 0.1), p(0, 0.1), p(0, 1.2), p(R - 1, 1.2), q); }
  for (let i = 0; i < 30; i++) { const a = i * 2.4 + 0.3, r = 7 + Math.sqrt(i / 30) * 18, px = Math.cos(a) * r, pz = Math.sin(a) * r; if (Math.abs(pz) < 6.4) continue; if (i % 3 === 0 && !software) k.round(px, 1.3, pz, [[2.9, 0], [3.05, 0.75], [2.6, 0.8], [2.2, 0.45], [0, 0.35]], 14, (j) => ({ color: j < 2 ? "#8f1f22" : j === 2 ? "#b52a28" : "#d8402f", glow: 0.06, foot: 1 })); else if (i % 3 === 0) k.round(px, 1.2, pz, [[2.9, 0], [2.7, 0.5], [0, 0.55]], 12, { color: "#d8323f", glow: 0.08 }); else if (i % 3 === 1) k.round(px, 1.2, pz, [[1.2, 0], [1.2, 0.5], [0.5, 0.5], [0.5, 0]], 9, { color: "#3a2a50" }); else k.quad([px - 1.8, 1.5, pz + 0.9], [px + 1.8, 1.9, pz + 0.9], [px + 1.8, 1.5, pz - 0.9], [px - 1.8, 1.9, pz - 0.9], { color: "#3fa85a" }); }
  // Cheese that goes with it, from the crust to where the slice went.
  for (let i = 0; i < 5; i++) { const e = i - 2; k.beam([-1.5 - Math.abs(e), 0.9, e * 0.9], [-9.5 + Math.abs(e) * 0.4, 0.5 - (i % 2) * 0.3, e * 1.7], 0.5, { color: "#ffe27a", glow: 0.4 }); }
  for (const [dx, dz] of [[-26, -24], [26, -24], [26, 24], [-26, 24]]) y.light.add(X + dx, T + 10, Z + dz, AMBER, 1.2, 34); y.light.add(-150, T + 12, 215, PINK, 1.2, 40); y.light.add(-250, T + 12, 215, BLUE, 1.2, 40); y.light.add(-200, T + 12, 240, AMBER, 1, 40);
  can(k, -200, T, 200, -1.57, b.fizz, 0.44);
  for (let i = 0; i < 46; i++) { const u = -30 + (i % 23) * 2.7 + rnd(), z0 = i < 23 ? Z - D - 2 - rnd() * 1.6 : Z + D + 14 + rnd() * 2; if (y.free(X + u, z0) > 0.4) y.people.add(X + u, T, z0, 1 + rnd() * 0.25, { close: true, flag: rnd() < 0.1 }); }
}

/** The walls: windows with the city far away, pictures, a door, lights on strings, and a letter to the neighbours. */
function* walls(y: Yard, b: Boards): Steps {
  const { kit: k } = y; for (const [x, z, c, r] of [[-200, -288, BLUE, 80], [-60, -288, PINK, 80], [318, -60, PINK, 90], [318, 60, AMBER, 90], [200, 280, BLUE, 90], [40, 280, PINK, 90], [-120, 280, AMBER, 90], [-270, 280, PINK, 80], [-330, 170, PINK, 70]] as const) y.light.add(x, 66, z, c, 0.9, r);
  y.extra.push(...room(y.light, { x0: X0, x1: X1, z0: Z0, z1: Z1, floor: FLOOR - 0.4, high: HIGH + 0.4, wall: "#6a4596", ceiling: "#2f1c52", skirting: "#f0dcff" })); yield;
  // Windows, and lights on the other side of the water.
  const pane = (x: number, z: number, turn: number, w: number) => { k.put(x, 34, z, turn); k.quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, 66, 0], [-w / 2, 66, 0], { color: "#16205a", glow: 0.7 }); k.quad([-w / 2, 0, 0.1], [w / 2, 0, 0.1], [w / 2, 16, 0.1], [-w / 2, 16, 0.1], { color: "#0d1440", glow: 0.7 }); for (let i = 0; i < w / 6; i++) { const u = -w / 2 + 3 + i * 6, h = 7 + ((i * 37) % 17); k.quad([u - 2.8, 14, 0.2], [u + 2.8, 14, 0.2], [u + 2.8, 14 + h, 0.2], [u - 2.8, 14 + h, 0.2], { color: "#26307a", glow: 0.6 }); for (let j = 0; j < 4; j++) if ((i * 5 + j * 3) % 4) k.quad([u - 1.6 + (j % 2) * 2, 16 + j * h * 0.2, 0.3], [u - 0.6 + (j % 2) * 2, 16 + j * h * 0.2, 0.3], [u - 0.6 + (j % 2) * 2, 17.3 + j * h * 0.2, 0.3], [u - 1.6 + (j % 2) * 2, 17.3 + j * h * 0.2, 0.3], { color: j % 2 ? "#ffd98a" : "#ff9ad5", glow: 2.2 }); } k.ball(w * 0.28, 52, 0, 5.5, { color: "#fff6d8", glow: 1.8 }, 1, 1); for (let i = 0; i < 12; i++) k.ball(-w / 2 + ((i * 29) % w), 40 + ((i * 17) % 24), 0.1, 0.45, { color: "#ffffff", glow: 2.6 }, 1, 0);
    for (const e of [-1, 0, 1]) k.box((e * w) / 2, -2, 0.6, 2.4, 70, 1.6, { color: "#f4ecff" }); for (const h of [-2, 32, 66]) k.box(0, h, 0.6, w + 2.4, 2.4, 1.6, { color: "#f4ecff" }); for (const e of [-1, 1]) for (let i = 0; i < 4; i++) k.box(e * (w / 2 + 3 + i * 4.4), -12, 1.4 + (i % 2), 4.6, 84, 2.4, { color: i % 2 ? "#c23a72" : "#d84f8a", foot: 0.8 }); };
  pane(-250, Z0 + 0.6, 0, 84); yield; pane(196, Z1 - 0.6, Math.PI, 110); yield; pane(X1 - 0.6, 180, Math.PI / 2, 90); yield;
  // Pictures, as large as a house.
  const frame = (x: number, h: number, z: number, turn: number, w: number, tall: number, cell: Cell, glow = 0.5) => { k.put(x, h, z, turn); k.box(0, -2, 0, w + 4, tall + 4, 1.4, { color: AMBER, foot: 1 }, { under: true }); k.board(0, 0, 0.9, w, tall, cell, glow); };
  [-104, -30, 44].forEach((z, i) => frame(X1 - 1, 74 + (i % 2) * 6, z, Math.PI / 2, 38, 38, part(b.art, i))); frame(X1 - 1, 44, -186, Math.PI / 2, 72, 18, b.wifi, 0.9); frame(-90, 62, Z0 + 1, 0, 36, 36, part(b.art, 3)); frame(60, 58, Z1 - 1, Math.PI, 88, 22, b.turn, 0.6); frame(-250, 66, Z1 - 1, Math.PI, 92, 23, b.sorry, 0.7); frame(X0 + 1, 70, 176, -Math.PI / 2, 80, 20, b.loud, 0.8); yield;
  // The door, with coats and with light below it.
  k.put(-110, FLOOR, Z1 - 1, Math.PI); k.box(0, 0, 0, 62, 98, 1.6, { color: "#f4ecff" }); k.box(0, 1.4, 0.8, 52, 91, 1.2, { color: "#8a5ad0" }); for (const [u, h, w, t] of [[-12, 10, 18, 32], [12, 10, 18, 32], [-12, 50, 18, 34], [12, 50, 18, 34]]) k.box(u, h, 1.5, w, t, 0.8, { color: "#9f70e0" }); k.ball(20, 46, 3.4, 2.6, { color: AMBER, glow: 0.6 }); k.box(0, 0, 1.4, 52, 1, 1, { color: "#ffe9a0", glow: 3 }); y.light.add(-110, 5, Z1 - 8, AMBER, 1.6, 44);
  for (const [i, c] of ["#3d7bff", "#e8435a", "#2ec4b6", "#ffb43d"].entries()) { const x = -36 + i * 17; k.put(x, FLOOR + 38, Z1 - 5, Math.PI); k.box(0, 0, 0, 15, 40, 7, { color: c }, { tip: 0.6 }); k.box(0, 41, -2, 2, 3, 6, { color: "#c9a24a" }); }
  // What the pizzas before this one came in, bottles, and presents that nobody has opened yet.
  for (const [x, z, n, t] of [[-306, 246, 9, 0.2], [-262, 268, 5, -0.15]] as const) for (let i = 0; i < n; i++) crate(k, x + ((i * 7) % 5) - 2, FLOOR + i * 5.4, z + ((i * 5) % 4) - 2, t + (((i * 3) % 5) - 2) * 0.07, 34, 5.2, 34, i % 2 ? "#e0b070" : "#d9a868", b.pizza);
  for (const [x, z, h, c, cap] of [[-228, 270, 44, "#2f8f5a", AMBER], [-212, 278, 52, "#3d7bff", "#ffffff"], [-198, 268, 38, "#8a5ad0", MINT], [-326, 212, 48, "#e8435a", AMBER], [-318, 150, 42, "#2ec4b6", PINK]] as const) { const r = h * 0.15; k.put(x, FLOOR, z, x); k.round(0, 0, 0, [[r * 0.9, 0], [r, h * 0.04], [r, h * 0.55], [r * 0.4, h * 0.74], [r * 0.36, h * 0.94]], 14, { color: c, glow: 0.2 }); k.round(0, h * 0.94, 0, [[r * 0.46, 0], [r * 0.46, h * 0.06], [0, h * 0.06]], 10, { color: cap, glow: 0.3 }); k.round(0, h * 0.14, 0, [[r * 1.03, 0], [r * 1.03, h * 0.28]], 14, (_, i) => ({ color: i % 2 ? CREAM : "#ffffff", glow: 0.1 })); }
  for (const [x, z, a, c, bow] of [[-172, 250, 20, "#4fa8ff", "#ffffff"], [-120, 246, 15, PINK, AMBER], [20, 268, 22, "#5cf0c0", PINK], [52, 256, 14, AMBER, "#5a2f9a"], [262, 262, 24, "#c77dff", AMBER]] as const) { if (y.free(x, z) < a * 0.7) continue; claim(y, x, z, a * 0.75); k.put(x, FLOOR, z, a); k.box(0, 0, 0, a, a * 0.8, a, { color: c }); for (const [w, d] of [[a * 0.16, a + 0.3], [a + 0.3, a * 0.16]]) k.box(0, 0, 0, w, a * 0.8 + 0.2, d, { color: bow, glow: 0.12 }); for (const e of [-1, 1]) { k.beam([0, a * 0.82, 0], [e * a * 0.3, a * 1.1, 0], a * 0.12, { color: bow, glow: 0.12 }); k.beam([e * a * 0.3, a * 1.1, 0], [e * a * 0.12, a * 0.84, a * 0.2], a * 0.1, { color: bow, glow: 0.12 }); } }
  // Shoes in a heap.
  for (let i = 0; i < 9; i++) { const x = -160 + (i % 5) * 9 + (i > 4 ? 4 : 0), z = 268 - (i > 4 ? 12 : 0); if (y.free(x, z) < 6) continue; k.put(x, FLOOR, z, -1.2 - (i % 3) * 0.4); k.box(0, 0, 0, 15, 1.2, 5.6, { color: "#ffffff" }); k.box(-3.6, 1.2, 0, 7.4, 6.4, 5, { color: BOOKS[i % 8] }, { tip: 0.86 }); k.box(3.4, 1.2, 0, 7.4, 3.6, 5, { color: BOOKS[i % 8] }, { tip: 0.8, tipX: 0.6 }); }
  yield; const H = 112, end = (x: number, z: number): V3 => [x, H, z]; for (const [a, c] of [[end(X0 + 3, Z0 + 3), end(-110, Z0 + 3)], [end(-110, Z0 + 3), end(X1 - 3, Z0 + 3)], [end(X1 - 3, Z0 + 3), end(X1 - 3, -20)], [end(X1 - 3, -20), end(X1 - 3, Z1 - 3)], [end(X1 - 3, Z1 - 3), end(80, Z1 - 3)], [end(80, Z1 - 3), end(-140, Z1 - 3)], [end(-140, Z1 - 3), end(X0 + 3, Z1 - 3)], [end(X0 + 3, Z1 - 3), end(X0 + 3, 70)]]) { string(k, a, c, 9, BULBS, 9, 1.3); } yield;
  string(k, [-160, 104, -280], [20, 104, -60], 14, BULBS, 7, 1); string(k, [20, 104, -60], [290, 104, 200], 16, BULBS, 7, 1); string(k, [20, 104, -60], [-180, 104, 270], 16, BULBS, 7, 1);
}

/** The floor, and what is as high as a road that lies on it. Only somebody up there stands on the furniture. */
function groundOf(t: Track): (x: number, z: number, y?: number) => number {
  const p = t.paths[0], on: [number, number, number, number][] = []; for (let i = Math.round(CLIMB.from / p.step); i * p.step < CLIMB.to; i++) on.push([p.x[i], p.y[i], p.half[i] + 3.4, p.z[i] - Math.abs(p.tilt[i]) * p.half[i] - 1]);
  return (x, z, y) => {
    if (y === undefined || y < 2) return FLOOR;
    if (y > CABINET && inTable(x, z)) return TABLE - 0.36; if (y > STOOL && inCabinet(x, z)) return CABINET - 0.42; if (inStool(x, z)) return STOOL - 0.1;
    let best = FLOOR, least = Infinity; for (const [a, b, wide, high] of on) { const d = (a - x) * (a - x) + (b - z) * (b - z); if (d < wide * wide && d < least) { least = d; best = high; } } return best;
  };
}

export const house: Site = {
  look: () => ({ mood: "party", grain: 0.22, light: { below: "none", look: { key: "#ffe0f0", power: 1.7, from: [-0.45, 1, 0.25], sky: "#c0a8ff", ground: "#7a4a78", fill: 1.05, shine: 0.55, edge: "#ff9fe0", edgePower: 1.1, top: "#2f1c52", mid: "#4a2c78", horizon: "#6a4596", low: "#4a2c70", stars: 0, aurora: 0, haze: "#5a3a8a", hazeFrom: 220, hazeTo: 1200 } }, air: 0.6, wet: 0.35, gate: { glow: 0.8, color: "#4a2f78", lamp: AMBER }, sea: { high: 0, splash: "#ffd98a" }, fence: "#a88ad8", tyres: [PINK, "#ffffff"],
    road: { style: 0, road: "#6a6288", kerb: [PINK, "#ffffff"], line: "#fff3dc", ground: { tarmac: "#8a76ae", grass: "#b0487e", sand: "#e0a868", snow: "#e8e0ff" }, wall: { tall: 1.05, color: "#4a3478", cap: PINK, strip: PINK, back: "#3a2760", boards: 0.4 }, deck: { color: "#6a4aa0", leg: "#8a5ad0", every: 22 }, sign: paper().cells.turn } }),
  // On the table and along the TV you look over the wall at the party.
  plan: (t) => ({ ground: groundOf(t), build, sides: { low: (path, s, side) => !path && side > 0 && (s < 190 || s > 1430 && s < 1760) } }),
};

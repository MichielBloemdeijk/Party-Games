import { CHROME, GLOSS, GLOW, Model, PLAIN, type Stuff } from "./shapes.ts";

// Everybody who comes along on a trailer. They all look at +x, y is up, and 0 is where they turn: the neck for a head, the hip for a leg.

const INK = "#17141f", WOOLLY: Stuff = [0.95, 0, 0, 0], EYE: Stuff = [0.12, 0, 0.35, 0], GOLD: Stuff = [0.2, 0.8, 0.14, 0];
export interface Coat { coat: string; spot: string; belly: string; stuff: Stuff }
export const TAN: Coat = { coat: "#f0b850", spot: "#9a5a2a", belly: "#ffe3ae", stuff: PLAIN }, GILT: Coat = { coat: "#ffc62e", spot: "#fff0a8", belly: "#ffe27a", stuff: GOLD };
const eyes = (m: Model, x: number, y: number, z: number, r: number, look = 0.55) => m.both(z, (z) => { m.of(EYE).ball("#ffffff", x, y, z, r, [0.8, 1, 1], 10).ball(INK, x + r * look, y, z * 0.94, r * 0.56, [0.6, 1, 1], 8); });

/** The body of a giraffe that lies down, tucked in. The shoulder is at the front. */
export function lying(m: Model, c: Coat): void {
  m.of(c.stuff).ball(c.coat, 0, 0.92, 0, 1, [1.62, 0.9, 0.98], 16).ball(c.coat, 1.1, 1.15, 0, 0.72, [0.9, 1, 0.9], 12).tube(c.coat, -1.75, 0.95, 0, 0.07, 0.7, "x", 5).ball(c.spot, -2.15, 0.93, 0, 0.17, [1.4, 1, 1], 7);
  for (const [x, y, z, r] of [[0.75, 1.68, 0.36, 0.32], [1.2, 1.5, -0.5, 0.28], [0.2, 1.78, -0.3, 0.34], [1.45, 1.1, 0.56, 0.26], [0.7, 1.15, 0.92, 0.3], [0.6, 1.2, -0.92, 0.32]] as const) m.ball(c.spot, x, y, z, r, [1, 0.55, 1], 7);
  // A blanket of patches, half off
  m.of(WOOLLY); const P = ["#e8584f", "#4f8fe0", "#fff0d8", "#5fb878", "#f2a33c", "#b07fe0"];
  for (let i = 0; i < 5; i++) for (let j = 0; j < 7; j++) { const u = -1.62 + i * 0.44, a = (j - 3) * 0.42, k = Math.sqrt(Math.max(0.03, 1 - ((u + 0.05) / 1.78) ** 2)); m.box(P[(i * 2 + j * 3) % 6], u + 0.2, 0.94 + Math.cos(a) * 0.95 * k, Math.sin(a) * 1.05 * k, 0.45, 0.07, 0.46 * k + 0.02, 0, [a, 0, (u + 0.2) * -0.3 * Math.cos(a)]); }
}
/** Stands on four legs, and is proud of it. */
export function standing(m: Model, c: Coat): void {
  m.of(c.stuff).ball(c.coat, 0, 2.5, 0, 1, [1.4, 0.82, 0.78], 16).ball(c.coat, 0.95, 2.8, 0, 0.62, [0.9, 1.05, 0.9], 12);
  for (const x of [0.85, -0.85]) for (const z of [0.42, -0.42]) m.tube(c.coat, x, 1.05, z, 0.17, 2.1, "y", 8, 0.22).ball(c.spot, x, 1.06, z, 0.23, [1, 0.8, 1], 7).tube(c.spot, x, 0.14, z, 0.24, 0.28, "y", 8, 0.19);
  for (const [x, y, z, r] of [[0.3, 3.2, 0.2, 0.3], [-0.4, 3.18, -0.2, 0.32], [-0.8, 2.8, 0.55, 0.3], [0, 2.6, 0.76, 0.3], [0.7, 2.6, 0.68, 0.26], [-0.7, 2.75, -0.6, 0.3], [0.1, 2.55, -0.76, 0.3]] as const) m.ball(c.spot, x, y, z, r, [1, 0.8, 0.6], 7);
  m.pipe(c.coat, [[-1.3, 2.7, 0], [-1.7, 2.6, 0.1], [-1.8, 2.1, 0]], 0.06, 5, 6).ball(c.spot, -1.8, 2, 0, 0.15, [1, 1.5, 1], 6);
}
export function leg(m: Model, c: Coat): void { m.of(c.stuff).tube(c.coat, 0.6, 0, 0, 0.21, 1.2, "x", 8, 0.17).ball(c.spot, 0.55, 0, 0, 0.23, [0.8, 1, 1], 7).tube(c.spot, 1.35, 0, 0, 0.19, 0.36, "x", 8, 0.24); }
/** One link of the neck. A row of them bends like a noodle. y goes on to the next. */
export function link(m: Model, c: Coat): void { m.of(c.stuff).tube(c.coat, 0, 0.26, 0, 0.36, 0.62, "y", 10, 0.33); m.ball(c.spot, 0.24, 0.3, 0.16, 0.17, [0.7, 1, 1], 6).ball(c.spot, 0.05, 0.24, -0.3, 0.16, [1, 1, 0.6], 6); m.of(WOOLLY).box(c.spot, -0.37, 0.28, 0, 0.17, 0.56, 0.1, 0); }
export function giraffeHead(m: Model, c: Coat): void {
  m.of(c.stuff).ball(c.coat, 0.12, 0.34, 0, 0.5, [1.05, 0.94, 0.94], 14).ball(c.belly, 0.66, 0.16, 0, 0.36, [1.25, 0.8, 1.05], 12).ball(c.spot, -0.18, 0.72, 0, 0.26, [1, 0.5, 1], 7);
  m.both(0.2, (z, s) => { m.of(c.stuff).tube(c.coat, -0.02, 0.92, z, 0.06, 0.4, "y", 6); m.of(GLOSS).ball(c.spot, -0.02, 1.16, z, 0.13, [1, 1, 1], 8); m.of(PLAIN).ball(c.coat, -0.22, 0.6, z * 3, 0.25, [0.45, 0.62, 1.3], 7).ball("#ff9d9d", -0.14, 0.6, z * 3, 0.17, [0.4, 0.6, 1.3], 6).ball("#7a4a35", 1.02, 0.26, z * 0.75, 0.055, [0.7, 1, 1], 5); void s; });
  eyes(m, 0.44, 0.52, 0.27, 0.21);
}
/** A mask for sleeping. It lies over the eyes, and slides up when it wakes. */
export function mask(m: Model): void {
  m.of([0.5, 0, 0, 0]).both(0.25, (z) => m.ball("#3d5bd1", 0.52, 0, z, 0.27, [0.55, 0.86, 1.06], 10)).hoop("#26337d", 0.06, 0.02, 0, 0.5, 0.045, [Math.PI / 2, 0, 0], 16);
  m.of(PLAIN).both(0.25, (z) => { for (let i = 0; i < 4; i++) m.box("#ffffff", 0.665 - Math.abs(i - 1.5) * 0.015, -0.06 - (i === 0 || i === 3 ? -0.05 : 0), z + (i - 1.5) * 0.075, 0.03, 0.05, 0.085, 0, [(i - 1.5) * -0.5, 0, 0]); });
}
export function nightcap(m: Model): void {
  m.of(WOOLLY).hoop("#ffffff", 0, 0, 0, 0.4, 0.11, [Math.PI / 2, 0, 0], 14); const C = ["#e84f5f", "#ffffff"];
  for (let i = 0; i < 5; i++) m.tube(C[i % 2], -0.04 - i * i * 0.026, 0.14 + i * 0.2, i * i * 0.022, 0.39 - i * 0.07, 0.24, "y", 11, 0.33 - i * 0.07);
}
export function pompom(m: Model): void { m.of(WOOLLY).tube("#e84f5f", 0, -0.16, 0, 0.055, 0.36, "y", 5).ball("#fffdf4", 0, -0.42, 0, 0.19, [1, 1, 1], 9); }
export function crown(m: Model): void {
  m.of(GOLD).tube("#ffd23e", 0, 0.08, 0, 0.32, 0.2, "y", 12, 0.36); for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; m.of(GOLD).tube("#ffd23e", Math.cos(a) * 0.33, 0.28, Math.sin(a) * 0.33, 0.1, 0.26, "y", 5, 0.01); m.of(GLOW).ball(["#ff4f7b", "#59c9ff"][i % 2], Math.cos(a) * 0.36, 0.1, Math.sin(a) * 0.36, 0.055, [1, 1, 1], 5); }
}
export function shades(m: Model): void { m.of([0.06, 0.5, 0, 0]).both(0.25, (z) => m.box("#17122a", 0.62, 0, z, 0.09, 0.32, 0.44, 0.06)).box("#17122a", 0.64, 0.1, 0, 0.06, 0.07, 0.3, 0).both(0.47, (z) => m.box("#17122a", 0.3, 0.08, z, 0.66, 0.06, 0.05, 0)); }

/** A sheep in evening dress. */
export function sheep(m: Model): void {
  m.of(WOOLLY); for (const [x, y, z, r] of [[0, 0.62, 0, 0.6], [-0.32, 0.5, 0.26, 0.36], [-0.32, 0.5, -0.26, 0.36], [0.2, 0.86, 0.26, 0.34], [0.2, 0.86, -0.26, 0.34], [-0.2, 0.95, 0, 0.38], [0.26, 0.42, 0, 0.42]] as const) m.ball("#fff8ea", x, y, z, r, [1, 0.95, 1], 9);
  m.of(GLOSS).box("#e0304a", 0.52, 0.98, 0.14, 0.09, 0.22, 0.26, 0.03, [0.3, 0, 0]).box("#e0304a", 0.52, 0.98, -0.14, 0.09, 0.22, 0.26, 0.03, [-0.3, 0, 0]); m.of(PLAIN).both(0.24, (z) => m.box("#1b1826", -0.54, 0.16, z, 0.07, 0.62, 0.3, 0, [0, 0, -0.25]));
}
export function sheepHead(m: Model): void {
  m.of(PLAIN).ball("#2b2633", 0.2, 0.2, 0, 0.34, [1.15, 0.96, 0.86], 12).both(0.34, (z) => m.ball("#2b2633", 0, 0.3, z, 0.17, [0.6, 0.55, 1.5], 7)); m.of(WOOLLY).ball("#fff8ea", 0.02, 0.5, 0, 0.27, [1.1, 0.75, 1.1], 9).ball("#fff8ea", 0.16, 0.58, 0.1, 0.16, [1, 1, 1], 7); eyes(m, 0.44, 0.28, 0.15, 0.14);
  m.of(GLOSS).tube("#16131e", 0, 0.74, 0, 0.32, 0.05, "y", 14).tube("#16131e", 0, 0.96, 0, 0.21, 0.42, "y", 12, 0.23).tube("#e0304a", 0, 0.82, 0, 0.222, 0.08, "y", 12);
}
export function hoof(m: Model): void { m.of(PLAIN).tube("#2b2633", 0.26, 0, 0, 0.075, 0.52, "x", 6); m.of(GLOSS).ball("#ffffff", 0.55, 0, 0, 0.115, [1, 1, 1], 7); }
export function stool(m: Model): void { m.of(GLOSS).tube("#b3322f", 0, 0.78, 0, 0.42, 0.16, "y", 14); m.of(CHROME).tube("#d7dce8", 0, 0.42, 0, 0.07, 0.6, "y", 7).box("#d7dce8", 0, 0.13, 0, 0.7, 0.07, 0.1, 0).box("#d7dce8", 0, 0.13, 0, 0.1, 0.07, 0.7, 0); }

/** A chicken that thinks this is a bath. */
export function chicken(m: Model): void {
  m.of(PLAIN).ball("#ffffff", 0, 0.22, 0, 0.42, [1.15, 0.86, 0.95], 12).ball("#ffffff", -0.46, 0.42, 0, 0.2, [0.8, 1.2, 0.7], 7).ball("#ffffff", 0.26, 0.68, 0, 0.25, [0.95, 1.1, 0.92], 10).ball("#f3ead8", 0, 0.26, 0.38, 0.24, [1.2, 0.7, 0.4], 7).ball("#f3ead8", 0, 0.26, -0.38, 0.24, [1.2, 0.7, 0.4], 7);
  m.of(GLOSS).tube("#ff9a24", 0.56, 0.66, 0, 0.1, 0.24, "x", 6, 0.01); for (let i = 0; i < 3; i++) m.ball("#e8303a", 0.36 - i * 0.13, 0.97 - i * 0.03, 0, 0.09, [1, 1.2, 0.7], 6); m.ball("#e8303a", 0.46, 0.5, 0, 0.07, [0.8, 1.3, 0.8], 5); eyes(m, 0.42, 0.75, 0.13, 0.075);
}
/** The ring that it floats in. */
export function floaty(m: Model): void { m.of(GLOSS); for (let i = 0; i < 6; i++) m.hoop(i % 2 ? "#ffffff" : "#ff4f6d", 0, 0, 0, 0.52, 0.19, [Math.PI / 2, 0, (i * Math.PI) / 3], 4, Math.PI / 3); }

export function hamster(m: Model): void {
  m.of(PLAIN).ball("#e9964a", 0, 0.42, 0, 0.42, [0.92, 1.05, 0.95], 13).ball("#fff0d8", 0.16, 0.36, 0, 0.32, [0.8, 1, 0.8], 10).ball("#e9964a", 0.1, 0.92, 0, 0.37, [1, 0.92, 1.05], 13).ball("#fff0d8", 0.33, 0.8, 0.13, 0.17, [0.9, 0.8, 1], 8).ball("#fff0d8", 0.33, 0.8, -0.13, 0.17, [0.9, 0.8, 1], 8).both(0.26, (z) => m.ball("#e9964a", 0, 1.22, z, 0.14, [0.5, 1, 1], 8).ball("#ff9d9d", 0.05, 1.22, z, 0.09, [0.4, 1, 1], 6));
  m.of(GLOSS).ball("#ff7d8a", 0.48, 0.88, 0, 0.06, [1, 1, 1], 6).box("#ffffff", 0.46, 0.72, 0, 0.05, 0.12, 0.12, 0); eyes(m, 0.36, 1.0, 0.16, 0.1);
  // A band for running
  m.of(GLOSS).hoop("#3f8cff", 0.08, 1.1, 0, 0.32, 0.05, [Math.PI / 2, 0, 0], 14);
}
export function paw(m: Model): void { m.of(PLAIN).ball("#d9803a", 0.03, -0.12, 0, 0.13, [1, 1.5, 0.9], 7).ball("#ffb9a0", 0.09, -0.27, 0, 0.12, [1.4, 0.6, 1], 7); }

/** Comes along because somebody has to. */
export function penguin(m: Model): void {
  m.of(PLAIN).ball("#2a3145", 0, 0.62, 0, 0.5, [0.86, 1.22, 0.94], 14).ball("#fffaf0", 0.14, 0.56, 0, 0.42, [0.8, 1.15, 0.86], 12).both(0.2, (z) => m.ball("#ff9a24", 0.16, 0.05, z, 0.16, [1.4, 0.5, 1], 7)); m.of(GLOSS).tube("#ff9a24", 0.5, 0.86, 0, 0.1, 0.24, "x", 6, 0.01); eyes(m, 0.36, 0.98, 0.14, 0.1);
  m.of([0.24, 0.05, 0, 0]).ball("#e8322b", -0.02, 1.2, 0, 0.38, [1.05, 0.72, 1.05], 13).hoop("#e8322b", -0.05, 1.14, 0, 0.4, 0.07, [Math.PI / 2, 0, 0.12], 16).ball("#ffd23e", 0.36, 1.27, 0, 0.12, [0.4, 1, 1], 7);
}
export function flipper(m: Model): void { m.of(PLAIN).ball("#2a3145", 0, -0.24, 0, 0.27, [0.55, 1.1, 0.3], 8); }
/** A goose. It is angry before you did anything. */
export function goose(m: Model): void {
  m.of(PLAIN).ball("#ffffff", 0, 0.5, 0, 0.36, [1.4, 0.9, 0.95], 12).ball("#f1ece0", -0.5, 0.62, 0, 0.17, [1.3, 0.8, 0.9], 7).pipe("#ffffff", [[0.3, 0.58, 0], [0.48, 0.82, 0], [0.42, 1.12, 0], [0.5, 1.34, 0]], 0.115, 7, 7).ball("#ffffff", 0.55, 1.4, 0, 0.17, [1.15, 0.95, 0.9], 10);
  m.of(GLOSS).tube("#ff8a1f", 0.8, 1.38, 0, 0.075, 0.3, "x", 7, 0.045).ball("#ff8a1f", 0.7, 1.47, 0, 0.07, [1, 1, 1], 6); m.both(0.12, (z, s) => m.of(EYE).ball("#17141f", 0.62, 1.46, z, 0.045, [1, 1, 0.7], 6).of(PLAIN).box("#5a4a45", 0.62, 1.52, z * 1.05, 0.14, 0.035, 0.05, 0, [0, 0, -0.5]).ball("#ff8a1f", 0.08, 0.03, z * 1.2, 0.1, [1.5, 0.35, 1], 6).tube("#ff8a1f", 0.02, 0.14, z * 1.2, 0.035, 0.24, "y", 5));
}
/** Turns at the shoulder, and reaches to the right. */
export function wing(m: Model): void { m.of(PLAIN).ball("#f6f2e8", -0.08, 0, 0.36, 0.4, [0.75, 0.14, 1], 9).ball("#d9d4cc", -0.24, -0.01, 0.42, 0.3, [0.7, 0.12, 1.1], 7); }
/** What the hitchhiker brought. */
export function board(m: Model): void { m.of(PLAIN).box("#b98a55", 0, 0.62, 0, 0.05, 1.25, 0.07, 0).box("#fff1d6", 0.05, 1.42, 0, 0.05, 0.66, 1.2, 0); m.of(GLOSS).box("#e8322b", 0.09, 1.42, -0.12, 0.02, 0.14, 0.62, 0).box("#e8322b", 0.09, 1.52, 0.24, 0.02, 0.14, 0.34, 0, [0.7, 0, 0]).box("#e8322b", 0.09, 1.32, 0.24, 0.02, 0.14, 0.34, 0, [-0.7, 0, 0]).box("#4a90e2", -0.35, 0.28, 0.75, 0.5, 0.56, 0.3, 0.05); }

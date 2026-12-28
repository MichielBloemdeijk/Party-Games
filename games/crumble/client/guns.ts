import * as THREE from "three";
import type { GunKind } from "../../../core/client/look.ts";
import { S, pipe, wire, type Add } from "./mold.ts";

const DARK = "#2a3050", MID = "#4c5684", LIGHT = "#8d99c9", RUBBER = "#1b1f36";
/** Where the shot comes out, in metres in front of the hand. */
export const MUZZLE: Record<GunKind, number> = { blaster: 0.92, minigun: 1.02, sniper: 1.46, shotgun: 0.78, launcher: 0.92 };

/** A toy of a gun, along +z with the grip at the origin: two kinds of metal, a part in the colour of its shots, and a barrel you can look into. */
export function gun(add: Add, kind: GunKind, color: string): void {
  const paint = new THREE.Color(color), deep = paint.clone().lerp(new THREE.Color("#1a1030"), 0.35), lit = { glow: 1.3 }, box = S.box, puck = S.puck, along: [number, number, number] = [Math.PI / 2, 0, 0];
  // The grip, the guard around the trigger and the trigger.
  add(box(0.12, 0.27, 0.15, 0.035), RUBBER, 0, -0.06, -0.02, { turn: [0.22, 0, 0] }); add(wire([[0, 0.02, 0.09], [0, -0.09, 0.12], [0, -0.1, 0.22], [0, 0.03, 0.26]], 0.018), MID, 0, 0, 0); add(box(0.03, 0.09, 0.03, 0.01), paint, 0, -0.02, 0.15);
  if (kind === "blaster") {
    add(box(0.21, 0.2, 0.52, 0.05), MID, 0, 0.13, 0.16); add(box(0.24, 0.1, 0.36, 0.04), paint, 0, 0.2, 0.13); add(box(0.12, 0.06, 0.3, 0.025), LIGHT, 0, 0.28, 0.12); for (let i = 0; i < 3; i++) add(box(0.225, 0.1, 0.035, 0.012), deep, 0, 0.09, 0.05 + i * 0.09);
    add(pipe(0.085, 0.05, 0.34, 0.26), DARK, 0, 0.14, 0.4); add(pipe(0.125, 0.072, 0.17, 0.17), LIGHT, 0, 0.14, 0.72); add(puck(0.066, 0.02, 0.005, 16), paint, 0, 0.14, 0.77, { turn: along, ...lit }); add(puck(0.105, 0.05, 0.01, 18), paint, 0, 0.14, 0.52, { turn: along, ...lit });
    add(S.ball, paint, 0, 0.17, -0.12, { s: [0.075, 0.075, 0.06], ...lit });
  } else if (kind === "minigun") {
    add(puck(0.23, 0.42, 0.05, 22), MID, 0, 0.13, 0.12, { turn: along }); add(puck(0.245, 0.12, 0.03, 22), paint, 0, 0.13, 0.1, { turn: along }); add(puck(0.2, 0.08, 0.03, 22), LIGHT, 0, 0.13, 0.36, { turn: along });
    for (let i = 0; i < 6; i++) { const x = Math.cos(i * 1.047) * 0.125, y = 0.13 + Math.sin(i * 1.047) * 0.125; add(pipe(0.052, 0.034, 0.62, 0.2, 10), i % 2 ? LIGHT : DARK, x, y, 0.4); add(puck(0.033, 0.02, 0.004, 10), paint, x, y, 0.92, { turn: along, ...lit }); }
    for (const z of [0.6, 0.86]) add(puck(0.2, 0.06, 0.018, 24), z > 0.7 ? paint : MID, 0, 0.13, z, { turn: along }); add(puck(0.05, 0.6, 0.01, 10), RUBBER, 0, 0.13, 0.7, { turn: along }); add(wire([[-0.1, 0.32, -0.02], [-0.1, 0.44, 0.06], [0.1, 0.44, 0.06], [0.1, 0.32, -0.02]], 0.03), RUBBER, 0, 0, 0.1);
    add(box(0.2, 0.2, 0.24, 0.04), deep, 0.27, 0.05, 0.12);
  } else if (kind === "sniper") {
    add(box(0.15, 0.17, 0.62, 0.045), paint, 0, 0.12, 0.12); add(box(0.11, 0.2, 0.34, 0.04), deep, 0, 0.06, -0.34, { turn: [0.12, 0, 0] }); add(box(0.13, 0.24, 0.05, 0.02), RUBBER, 0, 0.04, -0.52); add(box(0.165, 0.05, 0.4, 0.015), LIGHT, 0, 0.12, 0.16);
    add(pipe(0.055, 0.03, 0.86, 0.1, 14), DARK, 0, 0.14, 0.42); add(pipe(0.1, 0.055, 0.2, 0.2, 16), LIGHT, 0, 0.14, 1.26); add(puck(0.05, 0.02, 0.004, 14), paint, 0, 0.14, 1.32, { turn: along, ...lit }); for (const z of [0.72, 1.02]) add(puck(0.075, 0.05, 0.014, 16), paint, 0, 0.14, z, { turn: along, ...lit });
    add(pipe(0.082, 0.06, 0.4, 0.06, 18), DARK, 0, 0.32, 0); add(pipe(0.1, 0.075, 0.1, 0.1, 18), MID, 0, 0.32, 0.36); add(puck(0.074, 0.02, 0.004, 18), "#8ff6ff", 0, 0.32, 0.42, { turn: along, gloss: 1, glow: 0.8 }); for (const z of [0.08, 0.28]) add(box(0.06, 0.1, 0.05, 0.015), MID, 0, 0.23, z);
  } else if (kind === "shotgun") {
    add(box(0.25, 0.22, 0.36, 0.06), MID, 0, 0.12, 0.06); add(box(0.27, 0.09, 0.24, 0.035), paint, 0, 0.2, 0.04); for (const s of [-1, 1]) { add(pipe(0.095, 0.062, 0.56, 0.24, 16), DARK, s * 0.092, 0.15, 0.22); add(puck(0.058, 0.02, 0.004, 14), paint, s * 0.092, 0.15, 0.57, { turn: along, ...lit }); add(pipe(0.112, 0.07, 0.09, 0.09, 16), LIGHT, s * 0.092, 0.15, 0.7); }
    add(box(0.23, 0.13, 0.26, 0.05), deep, 0, 0.03, 0.46); for (let i = 0; i < 3; i++) add(box(0.24, 0.1, 0.03, 0.01), RUBBER, 0, 0.03, 0.38 + i * 0.08);
  } else {
    // A fat tube on the shoulder, with a wide mouth that glows inside.
    add(pipe(0.18, 0.13, 0.92, 0.2, 24), MID, 0, 0.19, -0.2); add(pipe(0.265, 0.185, 0.24, 0.24, 28), paint, 0, 0.19, 0.62); add(pipe(0.285, 0.2, 0.07, 0.07, 28), LIGHT, 0, 0.19, 0.82); add(puck(0.17, 0.02, 0.005, 24), "#5a1c30", 0, 0.19, 0.67, { turn: along }); add(puck(0.1, 0.03, 0.01, 20), "#ffb04a", 0, 0.19, 0.68, { turn: along, ...lit });
    add(pipe(0.24, 0.17, 0.2, 0.2, 24), DARK, 0, 0.19, -0.3, { turn: [0, Math.PI, 0] }); add(puck(0.15, 0.02, 0.005, 20), "#ff7a3a", 0, 0.19, -0.36, { turn: along, ...lit }); for (const z of [0.06, 0.4]) add(puck(0.2, 0.07, 0.02, 24), DARK, 0, 0.19, z, { turn: along }); add(box(0.07, 0.13, 0.24, 0.025), LIGHT, 0.12, 0.39, 0.2, { turn: [0, 0, -0.5] }); add(S.ball, paint, 0.14, 0.42, 0.33, { s: 0.045, ...lit });
  }
}
/** A boxing glove around the hand: a fat fist, a thumb, laces and a cuff. `s` is -1 for the left hand and 1 for the right. */
export function glove(add: Add, color: string, s: number, size = 1): void {
  const c = new THREE.Color(color), dark = c.clone().lerp(new THREE.Color("#30081c"), 0.4), white = "#fff6e6", k = (v: number) => v * size;
  add(S.ball, c, 0, k(0.17), k(0.02), { s: [k(0.3), k(0.31), k(0.33)], gloss: 0.65 }); add(S.ball, c, 0, k(0.33), k(0.03), { s: [k(0.27), k(0.17), k(0.27)], gloss: 0.65 }); add(S.pill, c, k(s * -0.25), k(0.14), k(0.15), { s: [k(0.21), k(0.19), k(0.21)], turn: [0.5, 0, s * 0.45], gloss: 0.65 });
  add(S.ring, dark, 0, k(0.29), k(0.03), { s: [k(0.285), k(0.285), k(0.06)], turn: [Math.PI / 2, 0, 0] });
  add(S.puck(0.215, 0.2, 0.04, 22, 0.24), white, 0, k(-0.15), 0, { s: size }); add(S.puck(0.235, 0.05, 0.015, 22), dark, 0, k(-0.08), 0, { s: size });
  for (let i = 0; i < 3; i++) add(S.pill, white, 0, k(-0.02 + i * 0.075), k(-0.27 - i * 0.022), { s: [k(0.045), k(0.12), k(0.045)], turn: [0, 0, i % 2 ? 1 : -1] });
}

import * as THREE from "three";
import { TRAILER } from "../country.ts";
import { BRAKE, CHROME, GLASS, GLOSS, GLOW, HEAD, LEFT, Model, PAINT, PLAIN, REVERSE, RIGHT, RUBBER, STEEL, TRIM } from "./shapes.ts";

// The shapes of the trucks. x is ahead, y is up, z is to the right, in metres. A truck hangs its trailer at 0, 0, and its nose is at 4.6.

export type BodyName = "snout" | "brick" | "bubble" | "tusk" | "loaf";
/** A cabin: what it looks like, how high the hatch in the roof is, where the driver stands in it, and where its lamps, pipes and horns are. */
export interface Body { build(m: Model): void; roof: number; seat: number; lamp: [x: number, y: number, z: number]; pipe: [x: number, y: number, z: number]; /** How much the cabin rocks. */ soft: number }
const W = "#ffffff", INK = "#1d1b28", DARK = "#2b2937", SILVER = "#e6ebf5", PANE = "#34527c", WARM = "#fff0c4", RED = "#ff2b20", AMBER = "#ffa12b";
/** Radius of a wheel, and where the front ones are. */
export const WHEEL = 0.58, FRONT = 3.12;

/** Under every cabin: the frame, the plate for the trailer, tanks, steps and the lamps at the back. */
export function chassis(m: Model): void {
  m.of(STEEL).box(DARK, 1.35, 0.84, 0, 4.9, 0.28, 0.92, 0.04);
  m.of(STEEL).tube("#565362", 0, 1.1, 0, 0.64, 0.12, "y", 14).box("#565362", -0.6, 1.06, 0, 0.62, 0.1, 0.84, 0.03);
  m.both(1.0, (z) => {
    // Mudguards over both back wheels, in your own colour
    m.of(PAINT).arch(W, 0.62, WHEEL, z, 0.7, 0.62, 0.07, Math.PI * 0.18, Math.PI * 0.9, 6).arch(W, -0.62, WHEEL, z, 0.7, 0.62, 0.07, Math.PI * 0.3, Math.PI * 1.02, 6);
    m.of(CHROME).tube(SILVER, 1.86, 0.7, z * 0.98, 0.33, 0.92, "x", 14); m.near((m) => { m.of(STEEL).tube("#8f97ab", 1.6, 0.7, z * 0.98, 0.345, 0.07, "x", 14).tube("#8f97ab", 2.12, 0.7, z * 0.98, 0.345, 0.07, "x", 14); });
    m.of(BRAKE).box(RED, -1.42, 1.04, z * 0.92, 0.08, 0.2, 0.3, 0.02); m.of(REVERSE).box("#ffffff", -1.42, 1.04, z * 0.58, 0.08, 0.16, 0.18, 0.02);
    m.of(z > 0 ? RIGHT : LEFT).box(AMBER, -1.42, 1.04, z * 1.2, 0.08, 0.2, 0.18, 0.02);
    m.of(RUBBER).box(INK, -1.36, 0.42, z, 0.05, 0.52, 0.56, 0.02);
  });
  m.of(STEEL).box(DARK, -1.36, 1.04, 0, 0.08, 0.14, 2.5, 0.02);
  // Air hoses that curl to the trailer
  m.near((m) => { m.of(GLOSS); for (const [z, c] of [[0.26, "#ff4a3d"], [-0.26, "#3f8cff"]] as const) m.pipe(c, [[1.05, 1.75, z], [0.75, 1.35, z * 1.5], [0.35, 1.62, z], [-0.05, 1.35, z * 1.4], [-0.4, 1.6, z]], 0.045, 5, 14); });
}

/** Two tall chrome pipes. */
const stacks = (m: Model, x: number, z: number, top: number, r = 0.13) => m.both(z, (z) => { m.of(CHROME).tube(SILVER, x, (0.9 + top) / 2, z, r, top - 0.9, "y", 10).tube(SILVER, x, (1.3 + top * 0.7) / 2, z, r * 1.5, top * 0.7 - 1.1, "y", 10); m.of(STEEL).add(new Model(true).of(STEEL).tube("#4d4957", 0, 0, 0, r * 1.12, 0.36, "y", 8).make(-9, -8), "#4d4957", [x - 0.06, top + 0.1, z], [0, 0, 0.42]); });
/** A round lamp in a chrome pot, with a lid in your own colour: that makes it an eye. `mood` turns the lids: above 0 looks angry, below 0 looks sleepy. */
const eye = (m: Model, x: number, y: number, z: number, r: number, mood: number, lid = 0.45) => {
  m.of(CHROME).tube(SILVER, x - r * 0.45, y, z, r * 1.18, r * 0.9, "x", 14, r * 0.9); m.of(HEAD).ball(WARM, x - r * 0.1, y, z, r, [0.62, 1, 1], 12);
  m.of(PAINT).tube(W, x + r * 0.16, y + r * (1.12 - lid * 0.5), z, r * 0.62, 0.001, "x", 4); m.box(W, x + r * 0.12, y + r * (1.25 - lid * 0.55), z, r * 1.15, r * 0.62, r * 2.5, 0.05, [mood * Math.sign(z) * 0.36, 0, -0.18]);
};
const mirror = (m: Model, x: number, y: number, z: number) => { m.of(CHROME).pipe(SILVER, [[x, y + 0.36, z], [x + 0.12, y + 0.2, z * 1.2], [x, y - 0.36, z]], 0.03, 5, 6); m.of(PAINT).box(W, x + 0.12, y, z * 1.24, 0.12, 0.66, 0.26, 0.05); m.of(GLASS).box("#9fc4ea", x + 0.05, y, z * 1.24, 0.02, 0.54, 0.2, 0); };
/** A dark hole in the roof with a rim, for the driver, and the post of the steering wheel. */
const hatch = (m: Model, x: number, y: number) => { m.of(CHROME).hoop(SILVER, x, y + 0.03, 0, 0.72, 0.075, [Math.PI / 2, 0, 0], 22); m.of(PLAIN).tube("#171522", x, y - 0.02, 0, 0.7, 0.09, "y", 18); };
const beacons = (m: Model, x: number, y: number, n: number, wide: number) => { m.of(GLOW); for (let i = 0; i < n; i++) m.ball(AMBER, x, y, (i / (n - 1) - 0.5) * wide, 0.085, [1, 0.9, 1.15], 7); };
const horns = (m: Model, x: number, y: number, z: number) => m.near((m) => { m.of(CHROME); for (const [dz, l] of [[0, 0.95], [0.2, 0.7]] as const) m.tube(SILVER, x, y, z + dz * Math.sign(z), 0.045, l, "x", 7, 0.05).tube(SILVER, x + l / 2 + 0.1, y, z + dz * Math.sign(z), 0.05, 0.22, "x", 9, 0.14); });

/** A long nose, a grin of chrome, and two pipes. */
const snout: Body = {
  roof: 3.05, seat: 2.02, lamp: [4.35, 1.36, 0.93], pipe: [1.12, 4.35, 1.02], soft: 1,
  build(m) {
    m.of(PAINT).loft(W, [{ x: 1.25, y: 2.03, w: 1.12, h: 0.94, n: 7 }, { x: 2.62, y: 2.03, w: 1.15, h: 0.96, n: 7 }, { x: 2.86, y: 1.96, w: 1.13, h: 0.86, n: 7 }], 24);
    m.loft(W, [{ x: 1.3, y: 2.96, w: 0.98, h: 0.1, n: 5 }, { x: 2.7, y: 2.98, w: 1.02, h: 0.1, n: 5 }, { x: 3.2, y: 2.9, w: 1.06, h: 0.05, n: 5 }], 18);
    m.loft(W, [{ x: 2.8, y: 1.52, w: 0.86, h: 0.66, n: 5 }, { x: 3.6, y: 1.5, w: 0.76, h: 0.62, n: 5 }, { x: 4.34, y: 1.44, w: 0.66, h: 0.56, n: 5 }], 20);
    m.of(TRIM).loft(W, [{ x: 2.84, y: 2.17, w: 0.2, h: 0.03, n: 6 }, { x: 4.3, y: 2.0, w: 0.16, h: 0.03, n: 6 }], 8).both(1.155, (z) => m.box(W, 1.98, 1.72, z, 1.36, 0.2, 0.03, 0));
    // The mouth: a chrome frame full of teeth
    m.of(CHROME).loft(SILVER, [{ x: 4.3, y: 1.42, w: 0.72, h: 0.64, n: 5 }, { x: 4.44, y: 1.42, w: 0.7, h: 0.62, n: 5 }], 20); m.of(PLAIN).box("#14121d", 4.44, 1.42, 0, 0.05, 0.98, 1.16, 0);
    m.of(CHROME); for (let i = 0; i < 6; i++) m.box(SILVER, 4.47, 1.42, -0.46 + i * 0.184, 0.05, 0.98, 0.09, 0);
    m.loft(SILVER, [{ x: 4.4, y: 0.62, w: 1.22, h: 0.2, n: 4 }, { x: 4.62, y: 0.62, w: 1.14, h: 0.17, n: 4 }], 14);
    m.both(0.98, (z, s) => {
      m.of(PAINT).arch(W, FRONT, WHEEL, z, 0.74, 0.66, 0.1, 0.02, Math.PI * 0.86, 9).box(W, 2.28, 0.98, z, 0.62, 0.1, 0.6, 0.04, [0, 0, 0.5]);
      eye(m, 4.28, 1.36, z * 0.98, 0.25, 0.7); m.of(s > 0 ? RIGHT : LEFT).ball(AMBER, 3.95, 1.46, z * 1.22, 0.1, [1.6, 0.8, 0.6], 7); mirror(m, 2.75, 2.3, z * 1.17);
      m.of(CHROME).box(SILVER, 2.05, 0.96, z * 1.12, 0.7, 0.06, 0.34, 0.02);
      m.of(GLASS).box(PANE, 2.06, 2.36, z * 1.17, 0.98, 0.62, 0.03, 0);
    });
    m.of(GLASS).box(PANE, 2.87, 2.38, 0.5, 0.05, 0.6, 0.92, 0, [0, -0.09, 0.1]).box(PANE, 2.87, 2.38, -0.5, 0.05, 0.6, 0.92, 0, [0, 0.09, 0.1]).box(PANE, 1.235, 2.4, 0, 0.04, 0.5, 1.1, 0);
    stacks(m, 1.12, 1.02, 4.15); beacons(m, 3.05, 3.06, 5, 1.7); horns(m, 2.3, 3.16, 0.92); hatch(m, 2.02, 3.05);
    // A snail on the nose
    m.near((m) => m.of([0.2, 0.8, 0, 0]).ball("#ffce3d", 4.12, 2.12, 0, 0.12, [1, 1, 0.7], 9).pipe("#ffce3d", [[4.0, 2.04, 0], [4.24, 2.04, 0], [4.34, 2.16, 0]], 0.045, 5, 6));
  },
};
/** Flat face, all window. */
const brick: Body = {
  roof: 3.46, seat: 2.5, lamp: [4.42, 1.02, 0.86], pipe: [1.42, 4.1, 0.95], soft: 1.5,
  build(m) {
    m.of(PAINT).loft(W, [{ x: 1.62, y: 2.08, w: 1.16, h: 1.32, n: 9 }, { x: 4.02, y: 2.08, w: 1.18, h: 1.34, n: 9 }, { x: 4.32, y: 1.98, w: 1.14, h: 1.2, n: 8 }], 26);
    m.of(TRIM).loft(W, [{ x: 1.6, y: 1.34, w: 1.185, h: 0.17, n: 12 }, { x: 4.03, y: 1.34, w: 1.2, h: 0.17, n: 12 }, { x: 4.345, y: 1.34, w: 1.17, h: 0.17, n: 12 }], 20).box(W, 4.3, 3.36, 0, 0.62, 0.09, 2.26, 0.03, [0, 0, -0.3]);
    m.of(GLASS).loft(PANE, [{ x: 4.0, y: 2.42, w: 1.205, h: 0.56, n: 9 }, { x: 4.37, y: 2.34, w: 1.1, h: 0.5, n: 8 }], 22);
    m.of(PAINT).box(W, 4.37, 2.35, 0, 0.06, 1.0, 0.07, 0);
    m.near((m) => { m.of(RUBBER); for (const z of [0.55, -0.45]) m.box(INK, 4.41, 2.1, z, 0.03, 0.05, 0.8, 0, [0.5, 0, 0]); });
    // A wide smile
    m.of(CHROME).pipe(SILVER, [[4.36, 1.02, 0.52], [4.43, 0.86, 0.3], [4.45, 0.81, 0], [4.43, 0.86, -0.3], [4.36, 1.02, -0.52]], 0.065, 7, 12);
    m.loft(SILVER, [{ x: 4.05, y: 0.5, w: 1.2, h: 0.16, n: 4 }, { x: 4.6, y: 0.5, w: 1.08, h: 0.13, n: 4 }], 14);
    m.both(0.86, (z, s) => {
      eye(m, 4.42, 1.0, z, 0.24, -0.35, 0.3); m.of(s > 0 ? RIGHT : LEFT).box(AMBER, 4.4, 0.7, z, 0.07, 0.1, 0.36, 0.02); mirror(m, 4.05, 2.5, z * 1.36);
      m.of(PAINT).arch(W, FRONT, WHEEL, z * 1.18, 0.74, 0.5, 0.08, Math.PI * 0.05, Math.PI * 0.95, 8);
      m.of(GLASS).box(PANE, 3.35, 2.42, z * 1.375, 0.95, 0.86, 0.03, 0).box(PANE, 2.28, 2.5, z * 1.36, 0.62, 0.6, 0.03, 0);
      m.of(CHROME).tube(SILVER, 1.42, 2.4, z * 1.1, 0.11, 3, "y", 9).tube(SILVER, 1.42, 1.9, z * 1.1, 0.17, 1.5, "y", 9);
    });
    m.of(GLASS).box(PANE, 1.6, 2.5, 0, 0.04, 0.6, 1.2, 0);
    m.of(CHROME).pipe(SILVER, [[4.05, 3.38, 1.02], [4.05, 3.62, 0.96], [4.05, 3.62, -0.96], [4.05, 3.38, -1.02]], 0.045, 6, 12); m.of(HEAD); for (const z of [-0.72, -0.26, 0.26, 0.72]) m.ball(WARM, 4.12, 3.64, z, 0.17, [0.55, 1, 1], 9);
    horns(m, 2.4, 3.56, 0.95); hatch(m, 2.5, 3.44);
  },
};
/** Everything is round, also the windows. */
const bubble: Body = {
  roof: 3.12, seat: 2.12, lamp: [4.2, 1.3, 0.86], pipe: [1.2, 3.5, 1.0], soft: 1.7,
  build(m) {
    m.of(PAINT).loft(W, [{ x: 1.05, y: 1.86, w: 0.7, h: 0.72, n: 2.6 }, { x: 1.28, y: 1.96, w: 1.0, h: 0.98, n: 2.8 }, { x: 1.9, y: 2.02, w: 1.14, h: 1.06, n: 3 }, { x: 2.6, y: 1.98, w: 1.14, h: 1.04, n: 3 }, { x: 3.1, y: 1.72, w: 1.04, h: 0.86, n: 2.8 }, { x: 3.7, y: 1.46, w: 0.86, h: 0.68, n: 2.5 }, { x: 4.2, y: 1.32, w: 0.66, h: 0.5, n: 2.3 }, { x: 4.42, y: 1.26, w: 0.36, h: 0.28, n: 2.1 }], 26);
    // A white hat
    m.of(TRIM).loft(W, [{ x: 1.16, y: 2.5, w: 0.62, h: 0.24, n: 2.4 }, { x: 1.36, y: 2.68, w: 0.92, h: 0.36, n: 2.4 }, { x: 2.0, y: 2.78, w: 1.06, h: 0.35, n: 2.4 }, { x: 2.7, y: 2.74, w: 1.04, h: 0.32, n: 2.4 }, { x: 3.14, y: 2.62, w: 0.9, h: 0.16, n: 2.4 }], 24);
    m.of(GLASS).add(new Model(m.far).of(GLASS).ball(PANE, 0, 0, 0, 1, [1, 1, 1], 14).make(-9, -8), PANE, [2.62, 2.1, 0.42], [0, -0.2, 0.55], [0.42, 0.52, 0.5]).add(new Model(m.far).of(GLASS).ball(PANE, 0, 0, 0, 1, [1, 1, 1], 14).make(-9, -8), PANE, [2.62, 2.1, -0.42], [0, 0.2, 0.55], [0.42, 0.52, 0.5]);
    m.both(1.0, (z, s) => {
      m.of(PAINT).ball(W, FRONT, 0.98, z * 0.94, 0.9, [1.1, 0.86, 0.4], 16); m.of(PLAIN).tube("#14121d", FRONT, WHEEL, z * 0.95, 0.72, 0.5, "z", 16);
      eye(m, 4.14, 1.5, z * 0.7, 0.33, -0.1, 0.12); m.of(s > 0 ? RIGHT : LEFT).ball(AMBER, 3.72, 1.62, z * 1.02, 0.12, [1.4, 1, 0.8], 7);
      m.of(CHROME).tube(SILVER, 1.95, 2.18, z * 1.1, 0.42, 0.06, "z", 18); m.of(GLASS).tube(PANE, 1.95, 2.18, z * 1.115, 0.35, 0.07, "z", 16); mirror(m, 2.75, 2.28, z * 1.1);
      m.of(CHROME).pipe(SILVER, [[2.2, 0.62, z * 1.1], [1.5, 0.66, z * 1.12], [1.2, 1.2, z * 1.06], [1.2, 3.3, z * 1.0]], 0.1, 8, 14);
    });
    // Happy
    m.of(CHROME).pipe(SILVER, [[4.2, 1.08, 0.5], [4.42, 0.93, 0.26], [4.47, 0.89, 0], [4.42, 0.93, -0.26], [4.2, 1.08, -0.5]], 0.06, 7, 12).pipe(SILVER, [[3.9, 0.6, 1.14], [4.44, 0.6, 0.84], [4.58, 0.6, 0], [4.44, 0.6, -0.84], [3.9, 0.6, -1.14]], 0.13, 8, 16);
    m.of([0.3, 0, 0, 0]).ball("#ff5d6c", 4.5, 1.32, 0, 0.13, [0.8, 1, 1], 10);
    beacons(m, 3.02, 2.86, 3, 0.9); hatch(m, 2.12, 3.12);
  },
};
/** Made for the mountain, with tusks in front. */
const tusk: Body = {
  roof: 3.08, seat: 2.1, lamp: [4.38, 1.62, 0.74], pipe: [1.3, 3.95, -1.06], soft: 0.7,
  build(m) {
    m.of(PAINT).loft(W, [{ x: 1.3, y: 2.02, w: 1.16, h: 1.0, n: 14 }, { x: 2.55, y: 2.02, w: 1.16, h: 1.02, n: 14 }, { x: 3.0, y: 1.76, w: 1.14, h: 0.76, n: 14 }], 20);
    m.loft(W, [{ x: 2.8, y: 1.62, w: 1.0, h: 0.66, n: 14 }, { x: 4.05, y: 1.56, w: 0.94, h: 0.56, n: 14 }, { x: 4.36, y: 1.46, w: 0.88, h: 0.44, n: 14 }], 20);
    m.of(TRIM).box(W, 3.5, 2.24, 0, 1.0, 0.1, 0.9, 0.03, [0, 0, -0.05]).box(W, 1.95, 3.06, 0, 1.36, 0.1, 2.2, 0.03);
    m.of(GLASS).box(PANE, 2.86, 2.42, 0, 0.05, 0.62, 1.96, 0, [0, 0, 0.62]).box(PANE, 1.28, 2.4, 0, 0.04, 0.5, 1.3, 0); m.of(PAINT).box(W, 2.89, 2.42, 0, 0.07, 0.72, 0.1, 0, [0, 0, 0.62]);
    m.of(PLAIN).box("#14121d", 4.36, 1.42, 0, 0.06, 0.5, 1.1, 0); m.of(STEEL); for (let i = 0; i < 3; i++) m.box("#8c90a0", 4.4, 1.26 + i * 0.17, 0, 0.05, 0.07, 1.14, 0);
    m.of(STEEL).box("#3b3947", 4.42, 0.74, 0, 0.36, 0.46, 2.36, 0.08); m.of(GLOSS); for (let i = 0; i < 5; i++) m.box(i % 2 ? "#23212e" : "#ffcf2e", 4.61, 0.74, -0.92 + i * 0.46, 0.03, 0.3, 0.46, 0, [0.35, 0, 0]);
    m.both(1.0, (z, s) => {
      m.of(PAINT).box(W, FRONT, 1.36, z, 1.72, 0.13, 0.62, 0.05).box(W, 2.18, 1.06, z, 0.13, 0.66, 0.62, 0.05, [0, 0, -0.35]).box(W, 4.02, 1.14, z, 0.13, 0.5, 0.62, 0.05, [0, 0, 0.35]);
      m.of(CHROME).box(SILVER, 4.36, 1.66, z * 0.74, 0.16, 0.34, 0.46, 0.04); m.of(HEAD).box(WARM, 4.42, 1.66, z * 0.74, 0.12, 0.25, 0.36, 0.03); m.of(PAINT).box(W, 4.34, 1.88, z * 0.72, 0.36, 0.1, 0.6, 0.03, [s * 0.3, 0, -0.1]);
      m.of(s > 0 ? RIGHT : LEFT).box(AMBER, 4.05, 1.36, z * 1.24, 0.24, 0.1, 0.08, 0); mirror(m, 2.7, 2.3, z * 1.18);
      m.of(GLASS).box(PANE, 2.0, 2.42, z * 1.17, 0.88, 0.58, 0.03, 0);
      // The tusks
      m.of([0.3, 0.02, 0, 0]).pipe("#fff3d6", [[4.5, 0.86, z * 0.8], [4.98, 0.92, z * 0.84], [5.22, 1.22, z * 0.8], [5.2, 1.62, z * 0.72]], 0.13, 8, 10).ball("#fff3d6", 5.2, 1.64, z * 0.72, 0.13, [1, 1.5, 1], 7);
      m.of(STEEL).tube("#5a5768", 4.58, 0.87, z * 0.8, 0.2, 0.16, "x", 9);
    });
    // A pipe for deep water on one side, and a spare wheel on its back
    m.of(STEEL).pipe("#4a4756", [[2.6, 1.7, -1.24], [1.3, 1.75, -1.26], [1.3, 2.4, -1.16], [1.3, 3.7, -1.06]], 0.12, 7, 12).tube("#4a4756", 1.32, 3.82, -1.06, 0.2, 0.34, "x", 9);
    m.of(RUBBER).tube("#211f2b", 1.12, 2.1, 0.3, 0.5, 0.26, "x", 14); m.of(STEEL).tube("#a9adbb", 1.02, 2.1, 0.3, 0.24, 0.26, "x", 9);
    m.of(HEAD); for (const z of [-0.6, 0, 0.6]) m.ball(WARM, 2.66, 3.24, z, 0.16, [0.6, 1, 1], 8); hatch(m, 2.0, 3.12);
  },
};
/** Somebody lives in this one. */
const loaf: Body = {
  roof: 3.62, seat: 2.3, lamp: [4.36, 1.24, 0.82], pipe: [1.62, 4.55, 0.72], soft: 2,
  build(m) {
    m.of(PAINT).loft(W, [{ x: 1.3, y: 1.78, w: 1.08, h: 0.96, n: 8 }, { x: 3.7, y: 1.78, w: 1.1, h: 0.98, n: 8 }, { x: 4.12, y: 1.62, w: 1.04, h: 0.82, n: 6 }, { x: 4.36, y: 1.46, w: 0.94, h: 0.62, n: 5 }], 26);
    // The top hangs over, like a loaf that rose too far
    m.of(TRIM).loft(W, [{ x: 1.2, y: 2.98, w: 1.02, h: 0.44, n: 2.8 }, { x: 1.36, y: 3.02, w: 1.24, h: 0.58, n: 2.9 }, { x: 2.3, y: 3.04, w: 1.26, h: 0.6, n: 2.9 }, { x: 3.7, y: 3.02, w: 1.25, h: 0.58, n: 2.9 }, { x: 4.06, y: 2.96, w: 1.06, h: 0.44, n: 2.8 }], 24);
    m.of(GLASS).box(PANE, 4.0, 2.28, 0, 0.12, 0.62, 1.78, 0, [0, 0, 0.32]); m.of(PAINT).box(W, 4.05, 2.28, 0, 0.14, 0.7, 0.08, 0, [0, 0, 0.32]);
    // A moustache
    m.of(CHROME).pipe(SILVER, [[4.32, 1.3, 0.66], [4.48, 1.08, 0.46], [4.5, 1.12, 0.2], [4.48, 1.2, 0]], 0.075, 7, 10).pipe(SILVER, [[4.32, 1.3, -0.66], [4.48, 1.08, -0.46], [4.5, 1.12, -0.2], [4.48, 1.2, 0]], 0.075, 7, 10).loft(SILVER, [{ x: 4.1, y: 0.62, w: 1.16, h: 0.15, n: 4 }, { x: 4.58, y: 0.62, w: 1.02, h: 0.13, n: 4 }], 14);
    m.of([0.3, 0, 0, 0]).ball("#ff7a5c", 4.46, 1.4, 0, 0.15, [0.8, 1, 1.1], 10);
    m.both(0.82, (z, s) => {
      eye(m, 4.3, 1.62, z * 0.86, 0.25, -0.6, 0.5); m.of(s > 0 ? RIGHT : LEFT).ball(AMBER, 4.18, 0.98, z * 1.1, 0.1, [1, 1, 1], 7); mirror(m, 3.85, 2.3, z * 1.34);
      m.of(PAINT).arch(W, FRONT, WHEEL, z * 1.22, 0.74, 0.46, 0.1, Math.PI * 0.04, Math.PI * 0.96, 8);
      // Windows with curtains, and flowers below one of them
      m.of(GLASS).box(PANE, 3.3, 2.16, z * 1.33, 0.72, 0.56, 0.05, 0).box("#ffd98a", 2.2, 2.16, z * 1.33, 0.8, 0.56, 0.05, 0); m.of(PLAIN).box("#ff8a7a", 1.94, 2.2, z * 1.37, 0.24, 0.5, 0.03, 0, [0, 0, 0.12]).box("#ff8a7a", 2.46, 2.2, z * 1.37, 0.24, 0.5, 0.03, 0, [0, 0, -0.12]);
      m.near((m) => { m.of(PLAIN).box("#9a5f38", 2.2, 1.78, z * 1.44, 0.92, 0.2, 0.22, 0); for (let i = 0; i < 5; i++) m.ball(["#ffe14d", "#ff6fa3", "#ffffff"][i % 3], 1.84 + i * 0.18, 1.96 + (i % 2) * 0.07, z * 1.45, 0.095, [1, 1, 1], 6); });
    });
    // The stove is on
    m.of(STEEL).tube("#55515f", 1.62, 3.95, 0.72, 0.13, 0.95, "y", 8).tube("#6b6776", 1.62, 4.5, 0.72, 0.27, 0.14, "y", 9, 0.06);
    hatch(m, 2.3, 3.62); m.of(GLASS).box(PANE, 1.29, 2.1, 0, 0.04, 0.5, 0.9, 0);
  },
};
export const BODIES: Record<BodyName, Body> = { snout, brick, bubble, tusk, loaf };
export const BODY_NAMES = Object.keys(BODIES) as BodyName[];
/** The truck of somebody: the one that was picked, or one that goes with the colour. */
export const bodyOf = (p: { cls: string; color: number }): BodyName => (p.cls in BODIES ? (p.cls as BodyName) : BODY_NAMES[p.color % BODY_NAMES.length]);

/** The steering wheel on the roof. It lies in its own middle, and turns around y. */
export function helm(m: Model): void {
  m.of(GLOSS).hoop("#2c2937", 0, 0, 0, 0.62, 0.075, [Math.PI / 2, 0, 0], 22); m.of(CHROME); for (let i = 0; i < 3; i++) m.box(SILVER, Math.cos((i * Math.PI * 2) / 3) * 0.3, -0.03, Math.sin((i * Math.PI * 2) / 3) * 0.3, 0.6, 0.05, 0.11, 0, [0, (-i * Math.PI * 2) / 3, 0]);
  m.of(PAINT).ball(W, 0, 0, 0, 0.17, [1, 0.6, 1], 10); m.of(TRIM).box(W, 0.6, 0.02, 0, 0.17, 0.17, 0.2, 0);
}

export function flatbed(m: Model): void {
  const len = TRAILER.back + TRAILER.nose, mid = (TRAILER.nose - TRAILER.back) / 2;
  m.of(STEEL).box(DARK, mid, 0.98, 0, len - 0.3, 0.24, 0.96, 0.04); m.of(PLAIN); for (let i = 0; i < 6; i++) m.box(i % 2 ? "#a9713f" : "#bb834e", mid, 1.24, -1.075 + i * 0.43, len, 0.12, 0.42, 0);
  // The rails have the colour of the yard where it goes
  m.both(1.31, (z) => { m.of(TRIM).box(W, mid, 1.21, z, len, 0.2, 0.09, 0); m.near((m) => { m.of(GLOW); for (let x = TRAILER.nose - 1.6; x > -TRAILER.back + 0.6; x -= 2.05) m.box(AMBER, x, 1.21, z * 1.035, 0.16, 0.08, 0.02, 0); }); });
  m.of(PAINT).box(W, TRAILER.nose - 0.08, 1.86, 0, 0.13, 1.14, 2.56, 0.05); m.of(TRIM).box(W, TRAILER.nose - 0.16, 1.86, 0, 0.03, 0.26, 2.2, 0); m.near((m) => m.of(STEEL).box("#777383", TRAILER.nose + 0.02, 1.86, 0.6, 0.08, 1.2, 0.1, 0).box("#777383", TRAILER.nose + 0.02, 1.86, -0.6, 0.08, 1.2, 0.1, 0));
  m.of(STEEL).box(DARK, -TRAILER.back + 0.06, 0.96, 0, 0.12, 0.36, 2.56, 0.03);
  m.both(1, (z, s) => {
    m.of(PAINT).arch(W, -6.2, WHEEL, z * 1.02, 0.7, 0.6, 0.06, Math.PI * 0.02, Math.PI * 0.7, 6).arch(W, -7.6, WHEEL, z * 1.02, 0.7, 0.6, 0.06, Math.PI * 0.3, Math.PI * 0.98, 6);
    m.of(BRAKE).box(RED, -TRAILER.back - 0.02, 0.98, z * 0.92, 0.06, 0.2, 0.36, 0); m.of(s > 0 ? RIGHT : LEFT).box(AMBER, -TRAILER.back - 0.02, 0.98, z * 1.17, 0.06, 0.2, 0.14, 0); m.of(REVERSE).box("#ffffff", -TRAILER.back - 0.02, 0.98, z * 0.64, 0.06, 0.14, 0.14, 0);
    m.of(RUBBER).box(INK, -8.62, 0.42, z, 0.05, 0.6, 0.6, 0); m.of(GLOSS).box("#ffffff", -8.655, 0.42, z, 0.02, 0.24, 0.34, 0);
  });
  // Stripes on the back, to aim with
  m.of([0.5, 0, 0.35, 0]); for (let i = 0; i < 8; i++) m.box(i % 2 ? "#ffffff" : "#ff4632", -TRAILER.back - 0.02, 1.24, -1.15 + i * 0.328, 0.05, 0.14, 0.328, 0);
}
/** For when nobody holds it up in front. */
export function legs(m: Model): void { m.both(0.72, (z) => m.of(STEEL).box("#8c8a99", -1.7, 0.56, z, 0.16, 1.1, 0.16, 0).box("#8c8a99", -1.7, 0.05, z, 0.54, 0.1, 0.42, 0)); }
export function tyre(m: Model): void {
  m.of(RUBBER).tube("#24222e", 0, 0, 0, WHEEL, 0.44, "z", 16); m.of([0.3, 0.55, 0, 0]).tube("#d5dae6", 0, 0, 0.02, 0.35, 0.45, "z", 12, 0.31);
  m.of(PAINT).tube(W, 0, 0, 0.05, 0.15, 0.5, "z", 8, 0.17); m.near((m) => { m.of(STEEL); for (let i = 0; i < 5; i++) m.box("#5b5f70", Math.cos(i * 1.257) * 0.235, Math.sin(i * 1.257) * 0.235, 0.24, 0.1, 0.1, 0.05, 0, [0, 0, i * 1.257]); });
}
export function littleCar(m: Model): void {
  m.of(PAINT).loft(W, [{ x: -1.55, y: 0.66, w: 0.62, h: 0.24, n: 3 }, { x: -1.2, y: 0.7, w: 0.76, h: 0.36, n: 3 }, { x: 0.7, y: 0.68, w: 0.78, h: 0.34, n: 3 }, { x: 1.35, y: 0.62, w: 0.7, h: 0.28, n: 3 }, { x: 1.58, y: 0.56, w: 0.5, h: 0.18, n: 3 }], 16);
  m.of(GLASS).loft("#4d7399", [{ x: -1.02, y: 1.02, w: 0.6, h: 0.22, n: 3 }, { x: -0.7, y: 1.12, w: 0.68, h: 0.36, n: 3 }, { x: 0.32, y: 1.12, w: 0.68, h: 0.36, n: 3 }, { x: 0.78, y: 0.98, w: 0.6, h: 0.16, n: 3 }], 16); m.of(PAINT).loft(W, [{ x: -0.72, y: 1.46, w: 0.6, h: 0.05, n: 4 }, { x: 0.3, y: 1.46, w: 0.6, h: 0.05, n: 4 }], 12);
  for (const x of [0.95, -0.95]) m.both(0.7, (z) => { m.of(RUBBER).tube("#23222d", x, 0.34, z, 0.34, 0.22, "z", 11); m.of(CHROME).tube("#d6dae4", x, 0.34, z, 0.16, 0.25, "z", 7); });
  // Off on a holiday, with far too much on the roof
  m.of(PLAIN).box("#b06a3c", -0.35, 1.66, -0.16, 0.9, 0.28, 0.62, 0.05).box("#4c7fb0", -0.2, 1.62, 0.38, 0.72, 0.22, 0.4, 0.05).box("#e2b23c", -0.3, 1.9, -0.05, 0.5, 0.2, 0.42, 0.04); m.near((m) => m.of(GLOSS).hoop("#ff6fa3", 0.3, 1.56, 0, 0.26, 0.09, [Math.PI / 2, 0, 0], 12));
  m.both(0.48, (z) => { m.of(HEAD).ball(WARM, 1.46, 0.68, z, 0.14, [0.7, 1, 1], 8); m.of(BRAKE).ball(RED, -1.5, 0.72, z, 0.1, [0.6, 1, 1], 6); });
}
/** What people get between two shifts, on their truck. */
export const GEAR: Record<string, (m: Model, b: Body) => void> = {
  ram: (m) => { m.of(STEEL); for (let i = -3; i <= 3; i++) m.box("#c23b2e", 4.98 - Math.abs(i) * 0.16, 0.56, i * 0.36, 0.7, 0.1, 0.12, 0, [0, 0, 0.7]); m.of(CHROME).pipe(SILVER, [[4.5, 0.86, 1.24], [4.86, 0.86, 0.6], [5.02, 0.86, 0], [4.86, 0.86, -0.6], [4.5, 0.86, -1.24]], 0.08, 7, 12).pipe(SILVER, [[4.6, 0.26, 1.24], [5.12, 0.26, 0.6], [5.34, 0.26, 0], [5.12, 0.26, -0.6], [4.6, 0.26, -1.24]], 0.08, 7, 12); },
  tank: (m) => { m.both(1.02, (z) => { m.of(GLOSS).tube("#ff5a2e", 1.0, 1.72, z, 0.27, 0.95, "y", 12).tube("#ffffff", 1.0, 1.72, z, 0.28, 0.2, "y", 12); m.of(CHROME).tube(SILVER, 1.0, 2.24, z, 0.27, 0.1, "y", 12, 0.18); }); },
  magnet: (m) => { m.of(STEEL).pipe("#ffb400", [[0.9, 1.4, 0], [0.5, 3.0, 0], [-0.6, 3.5, 0]], 0.12, 7, 10); m.of(GLOSS).hoop("#ff3b30", -0.85, 2.86, 0, 0.36, 0.13, [0, 0, Math.PI], 14, Math.PI); m.of(CHROME).tube(SILVER, -1.21, 2.76, 0, 0.14, 0.24, "y", 8).tube(SILVER, -0.49, 2.76, 0, 0.14, 0.24, "y", 8); },
  luck: (m, b) => { const x = b.seat + 0.1, y = b.roof + 0.1, z = -1.0; m.of(GLOSS).ball("#ffd21f", x, y + 0.22, z, 0.3, [1.3, 0.85, 1], 12).ball("#ffd21f", x + 0.28, y + 0.56, z, 0.21, [1, 1, 1], 10).ball("#ffd21f", x - 0.38, y + 0.34, z, 0.14, [1.2, 1, 1], 7).ball("#ff8a1f", x + 0.5, y + 0.53, z, 0.1, [1.5, 0.5, 1.1], 7); for (const s of [0.1, -0.1]) m.ball(INK, x + 0.44, y + 0.63, z + s, 0.04, [1, 1, 1], 5); },
  engine: (m, b) => { m.both(1.12, (z) => { for (const [x, h] of [[0.98, 1.2], [1.24, 1.5], [1.5, 1.8]] as const) m.of(CHROME).tube(SILVER, x, b.roof - 0.6 + h / 2, z, 0.13, h + 1.1, "y", 9).tube(SILVER, x, b.roof - 0.02 + h, z, 0.13, 0.3, "y", 9, 0.2); }); },
  // White walls on every wheel are in trucks.ts
  horn: (m, b) => { const x = b.seat - 0.2, y = b.roof + 0.42, z = -1.02; m.of([0.2, 0.75, 0.05, 0]).tube("#ffc53a", x - 0.5, y, z, 0.1, 0.9, "x", 9, 0.12).tube("#ffc53a", x + 0.35, y, z, 0.14, 0.8, "x", 12, 0.5).hoop("#ffe08a", x + 0.75, y, z, 0.5, 0.06, [0, Math.PI / 2, 0], 18); m.of(GLOSS).ball("#e8322b", x - 1.12, y, z, 0.27, [1.1, 1, 1], 10); m.of(PLAIN).tube("#1b1420", x + 0.7, y, z, 0.36, 0.06, "x", 12, 0.44); m.of(STEEL).box(DARK, x, y - 0.3, z, 0.12, 0.5, 0.12, 0); },
  leak: (m) => { m.of([0.25, 0.5, 0, 0]).tube("#cfd6e4", 0.8, 1.78, 0, 0.55, 0.9, "y", 16, 0.6); m.of([0.3, 0, 0, 0]).tube("#f08a3c", 0.8, 1.7, 0, 0.6, 0.34, "y", 16); m.of([0.14, 0, 0.12, 0]).tube("#f08a3c", 0.8, 2.22, 0, 0.55, 0.05, "y", 14); for (const [y, z, l] of [[1.75, 0.3, 0.7], [1.6, -0.2, 0.95], [1.9, 0.02, 0.5]] as const) m.box("#f08a3c", 0.24, y - l * 0.2, z, 0.08, l, 0.16, 0.03); m.of(CHROME).tube(SILVER, 0.12, 1.45, 0, 0.09, 0.4, "x", 8).tube(SILVER, -0.02, 1.35, 0, 0.09, 0.26, "y", 8); },
};
/** For people whose load is worth a pillow. It stands at the tail of the trailer. */
export function cushion(m: Model): void { m.of([0.9, 0, 0, 0]).loft("#ff9ec4", [{ x: -9.35, y: 1.95, w: 0.95, h: 0.42, n: 3 }, { x: -9.22, y: 1.95, w: 1.2, h: 0.62, n: 3.4 }, { x: -8.98, y: 1.95, w: 1.2, h: 0.62, n: 3.4 }, { x: -8.85, y: 1.95, w: 0.95, h: 0.42, n: 3 }], 18).both(1.16, (z) => m.ball("#fff1dc", -9.1, 2.52, z, 0.15, [1, 1, 1], 7).ball("#fff1dc", -9.1, 1.42, z, 0.15, [1, 1, 1], 7)); }
/** One for every time that it was stolen. It waves in the wind from the top of a pole. */
export function pennant(m: Model): void { m.of(STEEL).tube("#d7dce8", 0.02, -0.02, 0, 0.035, 0.5, "y", 5); m.of([0.8, 0, 0.1, 0]).add(new THREE.CylinderGeometry(0.24, 0.24, 0.02, 3, 1).rotateX(Math.PI / 2).rotateZ(Math.PI / 2).scale(2.6, 1, 1).translate(-0.33, 0, 0), "#17141f"); m.of([0.5, 0, 0.5, 0]).both(0.012, (z) => m.box("#ffffff", -0.2, 0.02, z, 0.13, 0.1, 0.01, 0).box("#ffffff", -0.4, 0.02, z, 0.13, 0.1, 0.01, 0)); }

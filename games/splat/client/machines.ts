import * as THREE from "three";
import { bevel, puck } from "./bits.ts";
import { Parts, shapesOf } from "./marker.ts";

/** What kill streaks put on the field, built from the same parts as the markers. Forward is +z, `paint` is the colour of whoever called it. */
const { ball: BALL } = shapesOf, FLAT = Math.PI / 2, DARK = "#2a2f45", BLACK = "#1b1e30", GREY = "#8d95ad", STEEL = "#c4cad8", GOLD = "#ffcf33", WHITE = "#ffffff";
const RING = (r: number, t: number) => new THREE.TorusGeometry(r, t, 8, 22);
const deeper = (c: string, by = -0.14): string => `#${new THREE.Color(c).offsetHSL(0, 0.02, by).getHexString()}`;

/** How high the gun of a sentry turns: where its paint leaves, see TURRET_EYE in streaks.ts. */
export const SENTRY_EYE = 0.85;
/** `legs` stand still, `fork` turns around, `head` also goes up and down in it, and `barrel` kicks back. The last two start at the hinge. */
export function buildSentry(paint: string): Record<"legs" | "fork" | "head" | "barrel", THREE.BufferGeometry> {
  const deep = deeper(paint), legs = new Parts(), fork = new Parts(), head = new Parts(), barrel = new Parts();
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 6, c = Math.cos(a), s = Math.sin(a);
    legs.tube([[c * 0.05, 0.5, s * 0.05], [c * 0.16, 0.36, s * 0.16], [c * 0.31, 0.05, s * 0.31]], 0.034, "metal", DARK, 10, 8);
    legs.tube([[c * 0.03, 0.27, s * 0.03], [c * 0.2, 0.27, s * 0.2]], 0.014, "metal", STEEL, 4, 6);
    legs.add(puck(0.075, 0.045, 0.014, 16), "rubber", BLACK, c * 0.32, 0.023, s * 0.32).add(BALL, "gloss", paint, c * 0.18, 0.33, s * 0.18, 0, 0, 0, 0.042, 0.042, 0.042);
  }
  legs.add(puck(0.045, 0.36, 0.012, 14), "metal", STEEL, 0, 0.36, 0).add(puck(0.11, 0.1, 0.025, 20), "plastic", DARK, 0, 0.5, 0).add(puck(0.13, 0.03, 0.01, 22), "gloss", paint, 0, 0.56, 0);
  // Two arms that hold the gun, with the hinge between them.
  fork.add(puck(0.12, 0.045, 0.014, 22), "metal", GREY, 0, 0.6, 0).add(bevel(0.4, 0.05, 0.13, 0.016), "plastic", DARK, 0, 0.64, 0);
  for (const s of [-1, 1]) fork.add(bevel(0.045, 0.28, 0.13, 0.016), "plastic", DARK, s * 0.195, 0.76, 0).add(puck(0.062, 0.03, 0.01, 18), "metal", STEEL, s * 0.225, SENTRY_EYE, 0, 0, 0, FLAT).add(puck(0.026, 0.04, 0.006, 6), "metal", GREY, s * 0.232, SENTRY_EYE, 0, 0, 0, FLAT);
  head.add(bevel(0.32, 0.22, 0.44, 0.06), "gloss", paint, 0, 0, -0.02).add(bevel(0.328, 0.05, 0.36, 0.014), "plastic", deep, 0, -0.045, -0.02).add(bevel(0.326, 0.02, 0.4, 0.006), "gloss", WHITE, 0, 0, -0.02);
  head.add(bevel(0.24, 0.17, 0.06, 0.02), "plastic", DARK, 0, 0, 0.21).add(bevel(0.2, 0.13, 0.05, 0.016), "rubber", BLACK, 0, 0, -0.245);
  for (let i = 0; i < 3; i++) head.add(bevel(0.15, 0.014, 0.02, 0.004), "metal", GREY, 0, -0.036 + i * 0.036, -0.27);
  // The jar with paint on top, and a hose to the gun.
  head.add(puck(0.075, 0.05, 0.012, 18), "plastic", BLACK, 0, 0.13, -0.05).add(BALL, "paint", paint, 0, 0.235, -0.05, 0, 0, 0, 0.125, 0.11, 0.125).add(RING(0.124, 0.011), "plastic", DARK, 0, 0.235, -0.05, FLAT).add(puck(0.05, 0.03, 0.01, 16), "plastic", WHITE, 0, 0.345, -0.05);
  head.tube([[-0.09, 0.16, -0.08], [-0.19, 0.12, 0], [-0.17, 0.06, 0.14], [-0.08, 0.02, 0.2]], 0.018, "rubber", BLACK, 14, 8);
  // The eye that looks for you, beside the barrel.
  head.add(puck(0.045, 0.07, 0.012, 18), "metal", DARK, 0.1, 0.13, 0.16, FLAT).add(BALL, "paint", GOLD, 0.1, 0.13, 0.195, 0, 0, 0, 0.034, 0.034, 0.018);
  barrel.add(puck(0.045, 0.38, 0.008, 18), "metal", DARK, 0, 0, 0.4, FLAT).add(puck(0.068, 0.1, 0.014, 20), "plastic", deep, 0, 0, 0.27, FLAT).add(puck(0.064, 0.08, 0.016, 20), "gloss", paint, 0, 0, 0.57, FLAT).add(puck(0.034, 0.012, 0.003, 14), "rubber", "#0c0e18", 0, 0, 0.612, FLAT);
  for (let z = 0.36; z < 0.52; z += 0.05) barrel.add(RING(0.047, 0.006), "metal", STEEL, 0, 0, z);
  return { legs: legs.geometry(), fork: fork.geometry(), head: head.geometry(), barrel: barrel.geometry() };
}

/** Nose first along +z, about 1.8 long. The flame is separate, see RewardView. */
export function buildMissile(paint: string): THREE.BufferGeometry {
  const p = new Parts(), deep = deeper(paint);
  p.add(puck(0.2, 1.05, 0.03, 26), "gloss", WHITE, 0, 0, 0, FLAT).add(BALL, "paint", paint, 0, 0, 0.52, 0, 0, 0, 0.198, 0.198, 0.42).add(puck(0.208, 0.09, 0.012, 26), "plastic", DARK, 0, 0, 0.49, FLAT);
  p.add(puck(0.206, 0.16, 0.01, 26), "gloss", paint, 0, 0, 0.1, FLAT).add(puck(0.206, 0.05, 0.01, 26), "gloss", paint, 0, 0, -0.08, FLAT).add(puck(0.14, 0.16, 0.02, 22, 0.19), "metal", DARK, 0, 0, -0.59, -FLAT).add(puck(0.12, 0.02, 0.004, 20), "rubber", "#0c0e18", 0, 0, -0.665, FLAT);
  for (let i = 0; i < 4; i++) { const a = i * FLAT + Math.PI / 4, c = Math.cos(a), s = Math.sin(a); p.add(bevel(0.3, 0.03, 0.3, 0.01), "gloss", deep, c * 0.3, s * 0.3, -0.42, 0, 0, a).add(bevel(0.12, 0.024, 0.16, 0.008), "gloss", paint, c * 0.25, s * 0.25, 0.3, 0, 0, a); }
  return p.geometry();
}

/** The helicopter stands on y = 0, about 4.6 long. `gun` is the one below its nose, and starts where it turns. */
export const HELI = { gun: new THREE.Vector3(0, 0.3, 0.95), rotor: new THREE.Vector3(0, 1.98, 0), tail: new THREE.Vector3(0.2, 1.5, -2.62), blade: 2.5 };
export function buildHeli(paint: string): Record<"hull" | "rotor" | "tail" | "gun", THREE.BufferGeometry> {
  const hull = new Parts(), rotor = new Parts(), tail = new Parts(), gun = new Parts(), deep = deeper(paint);
  hull.add(BALL, "gloss", paint, 0, 1.0, 0, 0, 0, 0, 0.72, 0.68, 1.3).add(bevel(1.1, 0.34, 1.7, 0.14), "plastic", deep, 0, 0.55, -0.05).add(BALL, "paint", "#7fd6ff", 0, 1.08, 0.78, -0.12, 0, 0, 0.58, 0.48, 0.68);
  hull.add(bevel(0.05, 0.05, 0.9, 0.016), "plastic", DARK, 0, 1.53, 0.78, 0.5).add(RING(0.64, 0.045), "plastic", DARK, 0, 1.06, 0.34);
  for (const s of [-1, 1]) {
    hull.add(bevel(0.05, 0.6, 0.62, 0.02), "plastic", DARK, s * 0.68, 1.0, -0.2).add(bevel(0.05, 0.26, 0.42, 0.02), "paint", "#7fd6ff", s * 0.7, 1.14, -0.2).add(puck(0.16, 0.6, 0.05, 20), "metal", GREY, s * 0.36, 1.6, -0.35, FLAT).add(puck(0.12, 0.03, 0.008, 18), "rubber", "#0c0e18", s * 0.36, 1.6, -0.05, FLAT);
    // What it stands on.
    hull.tube([[s * 0.62, 0.05, -1.05], [s * 0.62, 0.04, 0.8], [s * 0.62, 0.12, 1.08], [s * 0.62, 0.24, 1.2]], 0.045, "metal", DARK, 16, 8); for (const z of [-0.6, 0.5]) hull.tube([[s * 0.62, 0.06, z], [s * 0.5, 0.3, z], [s * 0.4, 0.46, z]], 0.03, "metal", STEEL, 6, 6);
  }
  hull.add(bevel(0.5, 0.3, 1.0, 0.1), "plastic", deep, 0, 1.64, -0.2).add(puck(0.07, 0.4, 0.015, 14), "metal", STEEL, 0, 1.85, 0);
  // The tail: a boom with stripes, and a fin.
  hull.add(puck(0.12, 1.9, 0.02, 20, 0.28), "gloss", paint, 0, 1.24, -1.85, FLAT).add(puck(0.19, 0.12, 0.01, 20), "gloss", WHITE, 0, 1.24, -2.1, FLAT).add(bevel(0.07, 0.75, 0.42, 0.025), "gloss", deep, 0, 1.55, -2.7, -0.35).add(bevel(1.0, 0.05, 0.3, 0.018), "gloss", paint, 0, 1.26, -2.45);
  for (const s of [-1, 1]) hull.add(bevel(0.05, 0.26, 0.32, 0.018), "plastic", WHITE, s * 0.5, 1.3, -2.45);
  rotor.add(puck(0.13, 0.12, 0.03, 18), "metal", DARK, 0, 0, 0).add(BALL, "gloss", paint, 0, 0.08, 0, 0, 0, 0, 0.09, 0.07, 0.09);
  for (let i = 0; i < 4; i++) { const a = i * FLAT, c = Math.cos(a), s = Math.sin(a), at = (r: number): [number, number, number] => [c * r, 0, -s * r]; rotor.add(bevel(HELI.blade - 0.1, 0.025, 0.17, 0.008), "plastic", DARK, ...at(HELI.blade / 2 + 0.05), 0, a, 0).add(bevel(0.3, 0.032, 0.176, 0.008), "gloss", WHITE, ...at(HELI.blade - 0.14), 0, a, 0); }
  tail.add(puck(0.06, 0.08, 0.02, 14), "metal", STEEL, 0, 0, 0, 0, 0, FLAT); for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; tail.add(bevel(0.02, 0.42, 0.08, 0.006), "plastic", DARK, 0, Math.cos(a) * 0.23, Math.sin(a) * 0.23, a); }
  gun.add(BALL, "metal", DARK, 0, 0, 0, 0, 0, 0, 0.2, 0.2, 0.2);
  for (const s of [-1, 1]) gun.add(bevel(0.12, 0.16, 0.4, 0.035), "plastic", deep, s * 0.15, 0, 0.16).add(puck(0.05, 0.8, 0.01, 16), "metal", DARK, s * 0.15, 0, 0.65, FLAT).add(puck(0.068, 0.1, 0.016, 18), "gloss", paint, s * 0.15, 0, 1.02, FLAT).add(puck(0.034, 0.012, 0.003, 14), "rubber", "#0c0e18", s * 0.15, 0, 1.075, FLAT);
  return { hull: hull.geometry(), rotor: rotor.geometry(), tail: tail.geometry(), gun: gun.geometry() };
}

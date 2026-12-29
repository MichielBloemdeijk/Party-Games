import { crowded, effect, prepareEffects } from "../../../core/client/audio.ts";
import type { Cue } from "../../../core/client/cue.ts";

const ROCKS = {
  chip: { length: 0.13, notes: [[0, 980, 780, 0.015, 0.24, "metal"], [0.018, 465, 270, 0.022, 0.26]], noise: [0.55, 0.009, 5400, 1700] },
  // A shield locks into place, then the same bright edge shatters when it breaks.
  wall: { length: 0.32, notes: [[0, 155, 94, 0.06, 0.75], [0.02, 250, 587, 0.055, 0.28], [0.076, 878, 880, 0.07, 0.24, "glass"]], noise: [0.26, 0.04, 850, 3100] },
  break: { length: 0.4, notes: [[0, 880, 714, 0.045, 0.33, "glass"], [0.011, 320, 100, 0.05, 0.54]], noise: [0.85, 0.046, 5200, 700], scatter: [9, 0.29, 1550, 0.21, "glass"] },
  wood: { length: 0.36, notes: [[0, 245, 165, 0.047, 0.68, "wood"], [0.035, 385, 295, 0.031, 0.37, "wood"]], noise: [0.82, 0.028, 4400, 600], scatter: [6, 0.24, 500, 0.26, "wood"] },
  stone: { length: 0.42, notes: [[0, 162, 69, 0.079, 0.95], [0.06, 210, 94, 0.035, 0.38, "wood"]], noise: [1, 0.063, 2300, 210], scatter: [7, 0.28, 245, 0.34, "wood"] },
  metal: { length: 0.41, notes: [[0, 270, 205, 0.085, 0.5, "metal"], [0.032, 650, 505, 0.09, 0.23, "metal"]], noise: [0.8, 0.038, 4400, 600] },
  leaves: { length: 0.3, notes: [[0.03, 360, 180, 0.02, 0.29, "wood"]], noise: [0.78, 0.09, 4400, 1200], scatter: [8, 0.21, 755, 0.1, "wood"] },
  stomp: { length: 0.5, notes: [[0, 172, 52, 0.09, 0.98, "reed"], [0.07, 121, 55, 0.11, 0.52]], noise: [1.24, 0.1, 1700, 170], scatter: [6, 0.32, 325, 0.24, "wood"] },
} satisfies Record<string, Cue>;
export const initTones = (): void => prepareEffects(ROCKS);

export function debris(name: keyof typeof ROCKS, near: number, speed = 1): void {
  effect(ROCKS[name], 0.83 * crowded(near), speed, 0.065);
}

export function smash(look: string | undefined, near: number): void {
  const name = look === "crate" || look === "desk" ? "wood" : look === "plant" || look === "hedge" ? "leaves" : look === "barrel" || look === "server" ? "metal" : "stone";
  debris(name, near);
}

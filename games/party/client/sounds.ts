import { effect, prepareEffects } from "../../../core/client/audio.ts";
import type { Cue } from "../../../core/client/cue.ts";

const WHEEL = {
  // The pin taps the rim, then springs back against it.
  pin: { length: 0.095, notes: [[0, 715, 530, 0.013, 0.31, "wood"], [0.021, 395, 285, 0.011, 0.15, "wood"]], noise: [0.32, 0.008, 3800, 800] },
  land: { length: 0.56, notes: [[0, 245, 126, 0.053, 0.6, "wood"], [0.03, 392, 392, 0.07, 0.29], [0.1, 523, 523, 0.12, 0.27, "glass"], [0.1, 784, 784, 0.14, 0.19]], noise: [0.33, 0.017] },
  points: { length: 0.44, notes: [[0, 174, 85, 0.061, 0.59], [0.037, 659, 659, 0.06, 0.24, "metal"], [0.11, 988, 988, 0.1, 0.25, "metal"]], noise: [0.47, 0.046, 450, 4800], scatter: [5, 0.18, 1150, 0.097, "glass"] },
} satisfies Record<string, Cue>;
export const initTones = (): void => prepareEffects(WHEEL);

export function wheel(name: keyof typeof WHEEL, progress = 0): void {
  if (name === "pin") effect(WHEEL.pin, 0.52 + progress * 0.3, 1.22 - progress * 0.44);
  else effect(WHEEL[name], 0.86, 1, 0);
}

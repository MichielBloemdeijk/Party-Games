import { crowded, effect, play, prepareEffects } from "../../../core/client/audio.ts";
import type { Cue } from "../../../core/client/cue.ts";

const BAND = {
  // A short twang after the shared impact, lower on a harder sweep.
  hit: { length: 0.23, notes: [[0.027, 410, 125, 0.056, 0.32, "rubber"]] },
  yank: { length: 0.38, notes: [[0, 175, 74, 0.047, 0.55], [0.01, 185, 540, 0.079, 0.42, "rubber"], [0.07, 520, 195, 0.079, 0.28, "rubber"]], noise: [0.68, 0.043, 600, 3100] },
  save: { length: 0.51, notes: [[0, 190, 590, 0.086, 0.44, "rubber"], [0.074, 582, 587, 0.062, 0.33, "wood"], [0.151, 880, 880, 0.096, 0.32, "glass"], [0.151, 440, 440, 0.11, 0.19]], noise: [0.46, 0.037, 750, 2500] },
} satisfies Record<string, Cue>;
export const initTones = (): void => prepareEffects(BAND);

export function band(name: keyof typeof BAND, near: number, power = 1): void {
  if (name === "hit") {
    play("hit", near, power);
    if (near === 1) effect(BAND.hit, 0.77, 1.15 - Math.min(3, power) * 0.1);
  } else effect(BAND[name], crowded(near), 1, name === "save" ? 0 : 0.055);
}

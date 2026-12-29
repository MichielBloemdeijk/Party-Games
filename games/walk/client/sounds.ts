import { effect, prepareEffects } from "../../../core/client/audio.ts";
import type { Cue as Tone } from "../../../core/client/cue.ts";

const TONES = {
  bell: { length: 1.01, notes: [[0, 244, 155, 0.037, 0.45, "wood"], [0.007, 1175, 1175, 0.161, 0.33, "glass"], [0.116, 880, 880, 0.24, 0.42, "glass"], [0.119, 1319, 1319, 0.152, 0.16]] },
  brake: { length: 1.12, notes: [[0, 170, 53, 0.14, 0.52], [0.022, 1280, 670, 0.26, 0.147], [0.034, 1960, 1020, 0.22, 0.08], [0.217, 180, 95, 0.064, 0.44, "wood"], [0.256, 364, 207, 0.039, 0.18, "metal"]], noise: [0.76, 0.198, 4800, 500] },
  lit: { length: 0.35, notes: [[0, 660, 660, 0.05, 0.3], [0.07, 988, 988, 0.12, 0.35]] },
  out: { length: 0.8, notes: [[0, 500, 1300, 0.2, 0.35], [0.12, 1200, 500, 0.3, 0.3]] },
  splat: { length: 0.36, notes: [[0, 190, 62, 0.06, 0.7], [0.044, 461, 183, 0.047, 0.21, "rubber"]], noise: [0.75, 0.052, 3100, 420] },
  grab: { length: 0.19, notes: [[0, 276, 121, 0.026, 0.42, "wood"], [0.009, 697, 640, 0.048, 0.24, "metal"]], noise: [0.26, 0.017, 2800, 750] },
  slip: { length: 0.4, notes: [[0, 600, 1500, 0.1, 0.35]] },
  whiff: { length: 0.2, notes: [[0, 300, 500, 0.05, 0.12]], noise: [0.45, 0.05] },
  shove: { length: 0.26, notes: [[0, 221, 80, 0.052, 0.67], [0.028, 307, 151, 0.025, 0.24, "rubber"]], noise: [0.7, 0.027, 2100, 430] },
  bowl: { length: 0.4, notes: [[0, 900, 700, 0.03, 0.4], [0.03, 1200, 900, 0.03, 0.35], [0.07, 800, 600, 0.03, 0.35], [0, 140, 60, 0.08, 0.7]], noise: [0.4, 0.05] },
  land: { length: 0.25, notes: [[0, 156, 74, 0.053, 0.56, "wood"], [0.05, 250, 155, 0.027, 0.26, "wood"]], noise: [0.44, 0.025, 1740, 590] },
  point: { length: 0.3, notes: [[0, 784, 784, 0.05, 0.28], [0.05, 1175, 1175, 0.1, 0.28]] },
  hat: { length: 0.7, notes: [[0, 523, 523, 0.1, 0.3], [0.09, 659, 659, 0.1, 0.3], [0.18, 1047, 1047, 0.22, 0.35]] },
  horn: { length: 0.74, notes: [[0, 304, 311, 0.22, 0.31, "reed"], [0.009, 386, 392, 0.22, 0.27, "reed"], [0, 150, 156, 0.26, 0.36]] },
  crack: { length: 0.9, notes: [[0, 160, 50, 0.12, 0.9], [0.12, 220, 60, 0.1, 0.7], [0.26, 130, 40, 0.14, 0.8]], noise: [1.2, 0.2] },
  motor: { length: 0.19, notes: [[0, 68, 51, 0.063, 0.49, "reed"], [0.084, 63, 47, 0.045, 0.33, "reed"]], noise: [0.13, 0.075, 400, 140] },
  sweat: { length: 0.12, notes: [[0, 1250, 1100, 0.025, 0.18]] },
  toot: { length: 0.42, notes: [[0, 349, 349, 0.16, 0.4], [0, 440, 440, 0.16, 0.35], [0, 174, 174, 0.16, 0.35]] },
  gust: { length: 0.8, notes: [[0, 520, 180, 0.16, 0.14]], noise: [0.7, 0.24] },
  sit: { length: 0.3, notes: [[0, 180, 90, 0.05, 0.7], [0.08, 660, 660, 0.05, 0.22], [0.14, 990, 990, 0.08, 0.22]], noise: [0.3, 0.03] },
  yank: { length: 0.56, notes: [[0, 238, 80, 0.046, 0.58], [0.036, 387, 774, 0.073, 0.24, "rubber"], [0.108, 784, 784, 0.064, 0.21], [0.184, 1175, 1175, 0.116, 0.21]], noise: [0.48, 0.034, 2400, 350] },
} satisfies Record<string, Tone>;
export type ToneName = keyof typeof TONES;

export const initTones = (): void => prepareEffects(TONES);
export function tone(name: ToneName, gain = 1): void {
  // The stop bell is a fixed warning. The passengers bump the floor at different speeds.
  effect(TONES[name], gain, 1, name === "bell" || name === "lit" || name === "point" || name === "hat" ? 0 : 0.048);
}

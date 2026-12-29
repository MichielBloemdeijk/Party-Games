import { effect, prepareEffects } from "../../../core/client/audio.ts";
import type { Cue as Tone } from "../../../core/client/cue.ts";
export { renderCue as renderTone, type Cue as Tone } from "../../../core/client/cue.ts";

export const TONES = {
  select: { length: 0.145, notes: [[0, 588, 655, 0.035, 0.32, "glass"], [0.026, 1175, 1319, 0.024, 0.17]], noise: [0.18, 0.012, 3600, 780] },
  move: { length: 0.45, notes: [[0, 196, 98, 0.052, 0.43], [0.014, 294, 588, 0.114, 0.26], [0.06, 440, 880, 0.101, 0.17]], noise: [0.52, 0.118, 450, 3350] },
  build: { length: 0.52, notes: [[0, 185, 91, 0.048, 0.51, "metal"], [0.035, 294, 294, 0.068, 0.25], [0.093, 440, 440, 0.082, 0.24, "glass"], [0.186, 587, 587, 0.124, 0.29, "glass"]], noise: [0.4, 0.023, 2800, 600] },
  take: { length: 0.35, notes: [[0, 392, 392, 0.07, 0.3], [0.06, 523, 523, 0.1, 0.3]] },
  boom: { length: 1, notes: [[0, 120, 34, 0.24, 1]], noise: [1.5, 0.2, 2600, 160] },
  salvage: { length: 0.4, notes: [[0, 880, 890, 0.06, 0.25], [0.07, 1175, 1180, 0.1, 0.25]] },
  turn: { length: 0.95, notes: [[0, 392, 392, 0.171, 0.34, "glass"], [0.095, 587, 587, 0.206, 0.36, "glass"], [0.097, 294, 294, 0.237, 0.26], [0.188, 1175, 1175, 0.076, 0.14]] },
  flare: { length: 2.2, notes: [[0, 60, 190, 0.7, 0.8], [0.3, 90, 40, 0.8, 0.7]], noise: [1.6, 0.75, 300, 3400] },
  fall: { length: 2, notes: [[0, 220, 50, 0.6, 0.9], [0.15, 165, 38, 0.7, 0.8]], noise: [1.4, 0.5, 1800, 90] },
  clash: { length: 0.61, notes: [[0, 230, 92, 0.09, 0.58], [0.012, 429, 183, 0.067, 0.29, "metal"]], noise: [0.89, 0.097, 4200, 380], scatter: [7, 0.31, 610, 0.15, "metal"] },
  reveal: { length: 1, notes: [[0, 196, 392, 0.3, 0.35], [0.1, 294, 588, 0.3, 0.3]], noise: [0.5, 0.3, 400, 3000] },
  jump: { length: 0.78, notes: [[0, 115, 680, 0.146, 0.35], [0.018, 176, 1020, 0.146, 0.22], [0.151, 988, 784, 0.063, 0.17, "glass"], [0.161, 197, 69, 0.084, 0.39]], noise: [0.71, 0.127, 3700, 330, 0.149] },
  laser: { length: 0.2, notes: [[0, 1340, 315, 0.041, 0.28], [0.004, 281, 147, 0.041, 0.42], [0.051, 950, 330, 0.034, 0.1]], noise: [0.29, 0.014, 3800, 640] },
  shield: { length: 0.59, notes: [[0, 174, 87, 0.05, 0.44], [0.012, 486, 660, 0.12, 0.31, "glass"], [0.042, 722, 990, 0.136, 0.21, "glass"], [0.092, 1350, 1319, 0.12, 0.15]] },
  charge: { length: 1.9, notes: [[0, 40, 260, 1.5, 0.35], [0.1, 60, 392, 1.4, 0.25]], noise: [0.5, 1.3, 200, 3000] },
  blast: { length: 3.2, notes: [[0, 150, 26, 0.5, 1.2], [0.02, 75, 20, 0.9, 1]], noise: [2.4, 0.62, 5200, 70] },
  card: { length: 0.4, notes: [[0, 523, 530, 0.06, 0.25], [0.05, 784, 790, 0.08, 0.25], [0.1, 1047, 1050, 0.12, 0.25]], noise: [0.3, 0.03, 4000, 1500] },
  bell: { length: 2.4, notes: [[0, 523, 520, 0.7, 0.5], [0, 1318, 1312, 0.5, 0.25], [0, 2093, 2080, 0.3, 0.12], [0.5, 523, 520, 0.8, 0.5], [0.5, 1318, 1312, 0.5, 0.25]] },
  law: { length: 0.8, notes: [[0, 90, 60, 0.12, 1], [0.22, 90, 60, 0.12, 1]], noise: [0.9, 0.03, 2500, 400] },
  deal: { length: 0.5, notes: [[0, 880, 890, 0.06, 0.25], [0.07, 1175, 1180, 0.1, 0.25]] },
  /** One system lost. It is played higher every time. */
  count: { length: 0.3, notes: [[0, 392, 370, 0.09, 0.5], [0.01, 784, 740, 0.06, 0.25]], noise: [0.3, 0.02, 3000, 800] },
  tick: { length: 0.08, notes: [[0, 990, 980, 0.02, 0.25]] },
  no: { length: 0.2, notes: [[0, 180, 140, 0.07, 0.4]] },
} satisfies Record<string, Tone>;
export type ToneName = keyof typeof TONES;

export const initTones = (): void => prepareEffects(TONES);
export function tone(name: ToneName, gain = 0.5, speed = 1): void {
  // Orders and the next turn share the score's pitch. Shots have more room to vary.
  effect(TONES[name], gain, speed, name === "laser" || name === "clash" || name === "boom" ? 0.06 : 0);
}

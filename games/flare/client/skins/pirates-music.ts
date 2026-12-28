import type { Line, Style } from "../music.ts";

/** The arm of an accordion, on the second and the fourth beat: two keys at once. */
const CHOPS: Line = [[1, 1, 0.45], [1, 2, 0.45], [3, 1, 0.45], [3, 2, 0.45]];

/** Sky pirates: a shanty for a rolling deck. The accordion has the tune, the boots have the beat, and every pair of notes swings. */
export const SHANTY: Style = {
  lead: 62, star: 62, pad: 50, bass: 38, swing: 0.66,
  roots: [[0, 3, 0, 4, 0, 3, 6, 4], [0, 6, 3, 0], [0, 6, 3, 0, 0, 4, 3, 4], [0, 6, 3, 4]],
  ways: {
    voyage: {
      bpm: 92, scale: "mixolydian", star: [...CHOPS, [3.5, 3, 0.45]],
      bass: [[0, 0, 0.9], [2, 1, 0.9]], pulse: [[0, 0, 0.45], [1, 1, 0.45], [1.5, 1, 0.45], [2, 0, 0.45], [3, 1, 0.45], [3.5, 0, 0.45]], drum: [0, 1.5, 2, 3],
    },
    // Rough weather: the same song in dorian, and the bass has to run.
    danger: {
      bpm: 104, scale: "dorian", star: [...CHOPS, [1.5, 3, 0.45], [2.5, 3, 0.45], [3.5, 3, 0.45]],
      bass: [[0, 0, 0.9], [1.5, 0, 0.45], [2, 1, 0.9], [3.5, 1, 0.45]], pulse: [0, 0.5, 1, 1.5, 2, 2.5, 3, 3.5].map((b): Line[number] => [b, b === 1 || b === 3 ? 1 : 0, 0.4]), drum: [0, 1, 1.5, 2, 3, 3.5],
    },
  },
  ending: "major",
  band: {
    lead: { tones: [1, 0.75, 0.6, 0.5, 0.3, 0.26, 0.14, 0.12], gain: 0.078, attack: 0.035, hold: true },
    star: { tones: [1, 0.6, 0.45, 0.3, 0.2, 0.1], gain: 0.036, attack: 0.012 },
    pad: { tones: [1, 0.15, 0.4, 0.08, 0.2], gain: 0.021, attack: 0.12, hold: true },
    bass: { tones: [1, 0.75, 0.4, 0.2, 0.08], gain: 0.115, attack: 0.008 },
    pulse: { tones: [1, 0.6, 0.6, 0.3, 0.25, 0.1], gain: 0.05, attack: 0.005 },
    drum: { tones: [1, 0.35, 0.15], gain: 0.13, attack: 0.003, drop: 4 },
  },
  // The echo of a room below deck: short and soft.
  echo: { time: 0.13, again: 0.22, loud: 0.22 },
};

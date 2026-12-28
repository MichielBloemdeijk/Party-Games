import type { Style } from "../music.ts";

/**
 * Tea in the garden: a whistle has the tune, a xylophone hops around it, and plucked strings go oom-pah underneath, with a swing.
 * When the pumpkins reach further it goes faster and into a minor key, like something that tiptoes.
 */
export const GARDEN: Style = {
  lead: 65, star: 65, pad: 53, bass: 41, swing: 0.66,
  roots: [[0, 3, 5, 4, 0, 3, 3, 4], [0, 5, 3, 4], [0, 4, 3, 0, 5, 4, 3, 4], [3, 0, 3, 4]],
  ways: {
    voyage: {
      bpm: 92, scale: "major", star: [[0, 1, 0.5], [0.5, 2, 0.5], [1.5, 3, 0.5], [2, 2, 0.5], [2.5, 1, 0.5], [3.5, 2, 0.5]],
      bass: [[0, 0, 0.9], [2, 1, 0.9]], pulse: [[1, 2, 0.5], [1.5, 1, 0.5], [3, 2, 0.5], [3.5, 3, 0.5]], drum: [0, 1.5, 2, 3.5],
    },
    danger: {
      bpm: 104, scale: "harmonic", star: [[0, 3, 0.5], [0.5, 2, 0.5], [1, 3, 0.5], [1.5, 1, 0.5], [2.5, 2, 0.5], [3, 1, 0.5], [3.5, 2, 0.5]],
      bass: [[0, 0, 0.7], [1.5, 0, 0.4], [2, 1, 0.7], [3.5, 1, 0.4]], pulse: [[0.5, 1, 0.3], [1, 2, 0.4], [1.5, 1, 0.3], [2.5, 1, 0.3], [3, 2, 0.4], [3.5, 3, 0.3]], drum: [0, 1, 1.5, 2, 3, 3.5],
    },
  },
  ending: "major",
  band: {
    // Almost a pure tone, with a little air in it.
    lead: { tones: [1, 0.1, 0.16, 0.02], gain: 0.066, attack: 0.045, hold: true },
    // Wood rings two octaves up.
    star: { tones: [1, 0, 0, 0.42, 0, 0, 0, 0, 0, 0.12], gain: 0.04, attack: 0.002 },
    pad: { tones: [1, 0.6, 0.35, 0.28, 0.12, 0.08], gain: 0.034, attack: 0.006 },
    bass: { tones: [1, 0.6, 0.3, 0.12, 0.05], gain: 0.1, attack: 0.008 },
    pulse: { tones: [1, 0.7, 0.55, 0.3, 0.25, 0.1], gain: 0.21, attack: 0.004 },
    drum: { tones: [1, 0.3, 0.1], gain: 0.105, attack: 0.003, drop: 2.2 },
  },
  echo: { time: 0.17, again: 0.22, loud: 0.2 },
};

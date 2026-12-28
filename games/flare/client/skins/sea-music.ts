import type { Style } from "../music.ts";

/** Deep sea: whales that sing low and round, a sonar that pings far above them, and an echo that takes a long time to come back. */
export const SEA: Style = {
  lead: 53, star: 77, pad: 53, bass: 41, swing: 0.6, ending: "lydian",
  // One step up and back again is what makes this scale float.
  roots: [[0, 2, 5, 4, 0, 2, 5, 4], [0, 1, 0, 1], [0, 4, 5, 0, 5, 4, 1, 4], [5, 5, 1, 4]],
  ways: {
    voyage: {
      bpm: 66, scale: "lydian", star: [[1, 1, 2], [3.5, 0, 0.5]],
      bass: [[0, 0, 3.9]], pulse: [[0, 0, 0.9], [1.5, 0, 0.5], [2, 1, 0.9], [3.5, 0, 0.5]], drum: [0, 2.5],
    },
    // The sonar has found something, and a heart beats in the dark.
    danger: {
      bpm: 84, scale: "minor", star: [[0, 1, 1], [1, 1, 1], [2, 1, 1], [3, 0, 1]],
      bass: [[0, 0, 0.5], [0.5, 0, 1.4], [2, 0, 0.5], [2.5, 0, 1.4]], pulse: [[0, 0, 0.5], [0.5, 0, 0.5], [1.5, 1, 0.5], [2, 0, 0.5], [2.5, 0, 0.5], [3.5, 1, 0.5]], drum: [0, 0.5, 2, 2.5],
    },
  },
  band: {
    lead: { tones: [1, 0.22, 0.1, 0.02], gain: 0.061, attack: 0.22, hold: true },
    star: { tones: [1, 0, 0, 0.06], gain: 0.019, attack: 0.003 },
    pad: { tones: [1, 0.12, 0.2, 0, 0.04], gain: 0.0142, attack: 0.9, hold: true },
    bass: { tones: [1, 0.55, 0.12], gain: 0.039, attack: 0.09, hold: true },
    pulse: { tones: [1, 0.5, 0.12], gain: 0.051, attack: 0.02 },
    drum: { tones: [1, 0.3], gain: 0.095, attack: 0.008, drop: 2 },
  },
  echo: { time: 0.68, again: 0.55, loud: 0.42 },
};

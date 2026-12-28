import type { Style } from "../music.ts";

/** A music box with a wobbly little march. In the last third it turns to harmonic minor, as if the box plays by itself at night. */
export const MUSIC: Style = {
  lead: 65, star: 65, pad: 53, bass: 41, swing: 0.62, ending: "major",
  // Plain march chords over a bass that walks down, like a nursery song. In harmonic minor the same ones turn eerie.
  roots: [[0, 6, 5, 0, 0, 6, 3, 4], [0, 3, 0, 4], [0, 4, 3, 0, 5, 4, 3, 4], [0, 5, 3, 4]],
  ways: {
    // A tuba on one and three, plucked chords on two and four.
    voyage: {
      bpm: 92, scale: "major", star: [[1, 1, 0.45], [1, 2, 0.45], [2.5, 3, 0.4], [3, 1, 0.45], [3, 2, 0.45]], bass: [[0, 0, 0.9], [2, 1, 0.9]],
      pulse: [[0, 0, 0.4], [1, 1, 0.4], [1.5, 1, 0.4], [2, 0, 0.4], [3, 1, 0.4], [3.5, 0, 0.4]], drum: [0, 1, 1.5, 2, 3, 3.5],
    },
    danger: {
      bpm: 104, scale: "harmonic", star: [[0.5, 1, 0.4], [1, 2, 0.45], [1.5, 3, 0.4], [2.5, 1, 0.4], [3, 2, 0.45], [3.5, 3, 0.4]], bass: [[0, 0, 0.9], [2, 1, 0.5], [3, 0, 0.5], [3.5, 1, 0.45]],
      pulse: [[0, 0, 0.4], [0.5, 0, 0.3], [1, 1, 0.4], [2, 0, 0.4], [2.5, 0, 0.3], [3, 1, 0.4]], drum: [0, 1, 2, 2.5, 3, 3.5],
    },
  },
  band: {
    lead: { tones: [1, 0.12, 0.05, 0.42, 0, 0.16, 0, 0.05], gain: 0.115, attack: 0.003 },
    star: { tones: [1, 0.5, 0.28, 0.12, 0.08], gain: 0.05, attack: 0.003 },
    pad: { tones: [1, 0, 0.22, 0, 0.06], gain: 0.012, attack: 0.25, hold: true },
    bass: { tones: [1, 0.75, 0.5, 0.25, 0.12], gain: 0.078, attack: 0.03, hold: true },
    pulse: { tones: [1, 0.1, 0.35, 0, 0.1], gain: 0.058, attack: 0.003 },
    drum: { tones: [1, 0.5, 0.35, 0.25], gain: 0.1, attack: 0.002, drop: 5 },
  },
  echo: { time: 0.21, again: 0.22, loud: 0.2 },
};

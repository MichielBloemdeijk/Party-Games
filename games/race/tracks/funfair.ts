import type { TrackDef } from "../track.ts";

/** A funfair at night on a pier: a figure of eight that leaps over itself, humps like a roller coaster, a big banked bowl, open edges, and many things that push you. */
export const funfair: TrackDef = {
  name: "Loop Island",
  corners: [
    [190, -150, 50], // 0 right, after the leap
    [340, -125, 44], // 1 right, into the bowl
    [345, 40, 30], // 2 right
    [245, 60, 30], // 3 left
    [215, 165, 34], // 4 right, onto the pier
    [-170, -130, 56], // 5 left
    [-320, -150, 40], // 6 left
    [-335, 5, 34], // 7 left
    [-250, 55, 30], // 8 right
    [-235, 185, 32], // 9 left, up to the leap
  ],
  start: 4.42,
  width: 15,
  widths: [[4.4, 17], [5, 16], [7, 14], [8, 14], [9.5, 15], [1, 16], [3, 14]],
  heights: [[4, 0], [4.8, 0], [5, 4], [6, 9], [7, 4], [8, 2], [9, 3], [9.35, 8], [9.62, 7.5], [0, 7], [1, 11], [2, 5], [3, 2]],
  banks: [[4, 4], [5, 10], [6, 12], [7, 4], [8, 0], [9, 8], [0, 8], [1, 18], [2, 8], [3, 0]],
  verge: { wide: 1.6, ground: "tarmac" },
  verges: [
    { from: 0.35, to: 1.75, side: -1, wide: 2, ground: "tarmac", open: true },
    { from: 5.35, to: 6.6, side: 1, wide: 2, ground: "tarmac", open: true },
    { from: 8.55, to: 9.2, side: 1, wide: 7, ground: "tarmac" },
    { from: 4.05, to: 4.4, side: -1, wide: 5, ground: "tarmac" },
  ],
  jumps: [{ at: 9.5, long: 24, high: 2.6, hole: 20 }],
  wings: [{ from: 4.15, to: 4.85 }, { from: 9.62, to: 9.92 }],
  pads: [{ at: 9.36, side: 0 }, { at: 4.62, side: 0.75 }, { at: 6.5, side: -0.75 }, { at: 1.5, side: 0.75 }],
  boxes: [{ at: 4.7, count: 5 }, { at: 6.45, count: 4 }, { at: 9.75, count: 5 }, { at: 2.5, count: 4 }],
  surges: [{ at: 8.92, side: 1.5, long: 26 }],
  cuts: [
    { from: 0.35, to: 2.6, name: "Plank", width: 5.5, verge: { wide: 0.6, ground: "tarmac", open: true }, corners: [[262, -100, 24], [262, 10, 26]], heights: [[0.4, 11], [0.75, 4]], jump: { part: 0.5, long: 16, high: 1.6, hole: 16 } },
  ],
};

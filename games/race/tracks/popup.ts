import type { TrackDef } from "../track.ts";

/** Metres above the page where the ribbon leaps over the road through the forest. */
const RIBBON = 8;

/**
 * A pop-up book that lies open on a desk. Everything here is folded: the waves of the sea, the forest that goes up and down in a zigzag, and the last page, which is
 * a Z. Every fold is a small ramp without a hole, so you hop five times on a lap and leap once, from the drawbridge of the castle.
 */
export const popup: TrackDef = {
  name: "Pop-Up",
  corners: [
    [165, -205, 70], // 0 right, a little, after the waves
    [322, -125, 38], // 1 right, to the edge of the page
    [322, 162, 31], // 2 right and back, into the forest
    [234, 64, 27], // 3 left
    [146, 162, 32], // 4 right
    [58, 64, 27], // 5 left
    [-30, 162, 50], // 6 right, and there is the castle
    [-395, 162, 46], // 7 right and back, the corner of the page that is bent up
    [-150, -70, 34], // 8 left and back
    [-385, -70, 58], // 9 right, the last page
    [-385, -205, 58], // 10 right
  ],
  start: 10.44,
  width: 16,
  widths: [[10.4, 18], [0, 17], [1, 17], [1.5, 16], [2, 17], [3, 15], [5, 15], [6, 16], [6.4, 17], [7, 18], [8, 16], [9, 18], [10, 18]],
  heights: [[10.3, 0], [10.9, 0], [0, 0.7], [1, 2], [1.6, 2], [2, 1.8], [3, 5], [3.3, 5.5], [3.62, 5.5], [4.35, 0], [4.6, 0], [5.4, 5.5], [5.84, 5.5], [6.2, 1.5], [6.32, 1.5], [6.7, 0], [7, 3.8], [7.5, 5], [8, 4], [8.7, 2.4], [10, 2.4]],
  banks: [[10.4, 0], [0, 4], [1, 7], [2, 6], [3, 4], [4, 6], [5, 4], [6, 5], [7, 15], [8, 8], [9, 9], [10, 9]],
  verge: { wide: 4, ground: "tarmac" },
  verges: [
    { from: 1.25, to: 1.8, side: -1, wide: 2.4, ground: "tarmac", open: true },
    { from: 2.3, to: 5.8, side: 0, wide: 2.6, ground: "tarmac" },
    { from: 6.27, to: 6.62, side: 0, wide: 2, ground: "tarmac" },
  ],
  jumps: [
    { at: 10.62, long: 16, high: 1.2 }, { at: 10.8, long: 16, high: 1.2 }, // the waves
    { at: 1.55, long: 16, high: 1.2 }, // the edge of the page
    { at: 4.37, long: 14, high: 1 }, // the forest, below the ribbon
    { at: 6.42, long: 24, high: 2.6, hole: 17 }, // the drawbridge
    { at: 7.48, long: 16, high: 1.3 }, // the fold in the last page
  ],
  wings: [{ from: 10.12, to: 10.42 }, { from: 1.12, to: 1.75 }],
  pads: [{ at: 6.24, side: 0 }, { at: 1.2, side: 0.7 }, { at: 8.45, side: -0.7 }],
  boxes: [{ at: 1.3, count: 5 }, { at: 6.12, count: 5 }, { at: 8.6, count: 5 }, { at: 10.72, count: 5 }],
  surges: [{ at: 10.32, side: -1.2, long: 28 }],
  cuts: [
    { from: 3.31, to: 5.82, name: "Spoiler", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "tarmac" }, corners: [[176, 128, 45], [15, 112, 45]], heights: [[0.2, 5.5], [0.4, RIBBON - 0.6], [0.6, RIBBON - 0.6], [0.8, 5.5]], jump: { part: 0.4, long: 18, high: 1.8, hole: 16 } },
  ],
};

import type { TrackDef } from "../track.ts";

/**
 * A mountain on a bright morning: two hairpins up from the village, through a cave of ice, off a ski jump into a stadium far below, and round a
 * frozen lake where the short way is a strip of thin ice with a gap in it.
 */
export const snow: TrackDef = {
  name: "Frostbite Pass",
  corners: [
    [250, 0, 45], // 0 left, out of the village
    [250, -92, 45], // 1 left, the wide hairpin
    [58, -100, 32], // 2 right
    [58, -166, 32], // 3 right, the tight one
    [200, -182, 90], // 4 right, a little, in the cave
    [362, -160, 45], // 5 right, and there is the jump
    [362, 206, 52], // 6 right, below the stands of the stadium
    [205, 212, 38], // 7 left, onto the ice
    [164, 372, 54], // 8 right
    [-38, 374, 58], // 9 right, half round the lake with 8
    [-215, 146, 52], // 10 right, a little
    [-215, 0, 40], // 11 right, back into the village
  ],
  start: 11.47,
  width: 16,
  widths: [[11.4, 17], [0, 17], [1, 17], [2, 16], [3, 16], [3.5, 15], [4.5, 15], [5, 16], [5.8, 17], [7, 17], [7.5, 17], [8, 18], [9, 18], [10, 16], [11, 17]],
  // On the lake it lies high enough for the low side of a banked corner to stay above the ice.
  heights: [[11.3, 3], [11.8, 3], [0, 6], [1, 9], [1.8, 17], [2, 18], [3, 21], [3.4, 24], [4, 29], [4.6, 32], [5, 32], [5.3, 29], [5.42, 27.5], [5.74, 11], [6, 6], [6.6, 2.2], [7, 1.3], [7.5, 1.6], [9.4, 1.6], [10, 2], [11, 3]],
  banks: [[0, 8], [1, 9], [2, 6], [3, 7], [4, 0], [5, 8], [6, 10], [7, 5], [8, 8], [9, 8], [10, 3], [11, 7]],
  verge: { wide: 5, ground: "snow" },
  verges: [
    { from: 11.2, to: 11.9, side: 0, wide: 2.4, ground: "snow" },
    { from: 3.5, to: 4.6, side: 0, wide: 1.6, ground: "snow" },
    { from: 5.25, to: 5.7, side: 0, wide: 3, ground: "snow" },
    { from: 7.2, to: 9.35, side: 0, wide: 6, ground: "tarmac" },
  ],
  jumps: [{ at: 5.41, long: 26, high: 4.2, hole: 24 }],
  wings: [{ from: 11.15, to: 11.95 }, { from: 3.25, to: 4.6 }],
  pads: [{ at: 5.27, side: 0 }, { at: 1.24, side: -0.75 }, { at: 9.3, side: 0.75 }],
  boxes: [{ at: 1.55, count: 5 }, { at: 4.42, count: 4 }, { at: 6.45, count: 5 }, { at: 9.55, count: 5 }],
  surges: [{ at: 9.75, side: -1.4, long: 28 }],
  cuts: [
    { from: 7.32, to: 9.5, name: "Thin ice", width: 7, ground: "tarmac", verge: { wide: 1.6, ground: "tarmac" }, corners: [[180, 306, 62], [-92, 280, 60]], heights: [[0.19, 1.6], [0.32, 0.45], [0.68, 0.45], [0.82, 1.6]], jump: { part: 0.52, long: 16, high: 1.6, hole: 11 }, pads: [{ part: 0.42, side: 0 }] },
  ],
};

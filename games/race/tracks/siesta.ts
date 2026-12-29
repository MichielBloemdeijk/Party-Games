import type { TrackDef } from "../track.ts";

/** Over the rooftops of a white village that is trying to have a nap: along the bay, up between the lemon trees, round the fountain on the church square, and down again over three roofs, each one lower, the last one through everybody's washing. */
export const siesta: TrackDef = {
  name: "Siesta",
  corners: [
    [0, -120, 170], // 0 a little left, along the bay
    [-95, -290, 58], // 1 left, up into the lemon trees
    [-290, -270, 48], // 2 right
    [-325, -425, 37], // 3 left, the tightest of the three
    [-545, -445, 52], // 4 left, round the fountain
    [-600, -312, 50], // 5 left, and off the square
    [-410, -235, 40], // 6 right, on the first roof
    [-420, -66, 42], // 7 left, on the second roof
    [-74, -38, 38], // 8 right, below the washing
    [-122, 62, 60], // 9 a little left, between the awnings
    [-92, 150, 60], // 10 a little right
    [-106, 262, 30], // 11 left, the fish steps
    [0, 256, 34], // 12 left, back to the water
  ],
  start: 12.62,
  width: 16,
  widths: [[12.3, 17], [12.8, 18], [0.5, 17], [1, 18], [3, 16], [4, 19], [5, 18], [5.4, 14], [7, 14], [7.7, 14], [8, 17], [9, 15], [10, 15], [11, 17], [12, 18]],
  heights: [[0.3, 0], [1, 4], [2, 11], [3, 19], [4, 25], [5, 26], [5.38, 26], [5.43, 22.5], [6, 22.5], [6.53, 22.5], [6.6, 18.5], [7, 18.5], [7.5, 18.5], [7.56, 12.5], [8, 11], [9, 7], [10, 3.5], [10.8, 0]],
  banks: [[12.6, 0], [0, 3], [1, 8], [2, 8], [3, 8], [4, 9], [5, 9], [5.3, 0], [6, 4], [7, 4], [7.4, 0], [8, 7], [9, 3], [10, 3], [11, 5], [12, 7]],
  verge: { wide: 5, ground: "tarmac" },
  verges: [
    { from: 0.6, to: 3.6, side: 0, wide: 6, ground: "grass" },
    { from: 5.25, to: 7.6, side: 0, wide: 1.8, ground: "tarmac" },
    { from: 7.33, to: 7.49, side: 1, wide: 2.2, ground: "tarmac", open: true },
    { from: 8.3, to: 10.6, side: 0, wide: 2.4, ground: "tarmac" },
  ],
  jumps: [{ at: 5.38, long: 14, high: 1, hole: 9 }, { at: 6.53, long: 14, high: 1, hole: 9 }, { at: 7.5, long: 22, high: 2, hole: 14 }],
  wings: [{ from: 12.2, to: 12.95 }, { from: 8.2, to: 10.6 }],
  pads: [{ at: 7.4, side: 0 }, { at: 3.4, side: 0.7 }, { at: 8.4, side: -0.7 }],
  boxes: [{ at: 0.45, count: 5 }, { at: 3.55, count: 5 }, { at: 8.62, count: 4 }, { at: 11.45, count: 5 }],
  surges: [{ at: 1.5, side: 1.4, long: 28 }],
  cuts: [
    // One long roof with a gap in it. The price is that it is narrow, and that the sheets on both sides hide the gap until you are close.
    { from: 5.7, to: 7.34, name: "The Washing Line", width: 7, ground: "tarmac", verge: { wide: 1, ground: "tarmac" }, corners: [[-405, -232, 60], [-338, -76, 58]], heights: [[0.42, 22.5], [0.46, 19.5]], jump: { part: 0.42, long: 12, high: 0.9, hole: 9 } },
  ],
};

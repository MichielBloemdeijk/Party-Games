import type { TrackDef } from "../track.ts";

/** How high the rim of the bath lies above the floor, and how far below it the water is. */
export const RIM = 14, FULL = 3.2;

/**
 * A bathroom in the evening, for somebody of ten centimetres: over the bath mat, behind the toilet and up a towel, and then all the way round the rim of
 * a full bath with nothing between you and the water. Down a slide, over a puddle, and back on the mat. Whoever dares goes straight across the water.
 */
export const bath: TrackDef = {
  name: "Bath Time",
  corners: [
    [240, 0, 34], // 0 left, off the mat
    [252, -88, 42], // 1 right, around the brush
    [340, -146, 34], // 2 left, behind the toilet, onto the towel
    [282, -290, 40], // 3 left, onto the rim
    [-110, -290, 50], // 4 left, the tap end
    [-110, -140, 50], // 5 left
    [28, -140, 60], // 6 a little right, between the bottles
    [66, -124, 60], // 7 a little left
    [108, -140, 60], // 8 a little right
    [200, -134, 33], // 9 right, down the slide
    [200, -62, 35], // 10 right, off the slide
    [-60, -76, 90], // 11 a little left
    [-222, -76, 40], // 12 left, on the flannel
    [-216, 0, 36], // 13 left, back on the mat
  ],
  start: 13.44,
  width: 15,
  widths: [[13.3, 17], [0, 16], [1, 15], [2, 15], [3, 14], [3.3, 13], [5.6, 13], [6, 11.6], [8, 11.6], [8.6, 14], [10.5, 16], [12, 17]],
  heights: [[13.55, 0], [13.9, 0], [0, 0.6], [1.3, 0.5], [2, 1.1], [3.1, RIM], [8.35, RIM], [10.05, 2.2], [10.4, 0.2], [11.5, 0.2], [12, 1.7], [13, 1.7]],
  banks: [[0, 3], [1, 0], [2, 7], [3, 6], [3.4, 0], [3.7, 0], [4, 5], [5, 5], [5.6, 0], [8.4, 0], [9, 13], [10, 12], [10.3, 0], [11.5, 0], [12, 8], [13, 8], [13.3, 0]],
  verge: { wide: 1.6, ground: "tarmac" },
  verges: [
    { from: 13.3, to: 0.1, side: 0, wide: 4.5, ground: "snow" }, // the bath mat
    { from: 0.8, to: 1.3, side: -1, wide: 5, ground: "tarmac" },
    { from: 2.2, to: 2.9, side: 0, wide: 3.4, ground: "grass" }, // the towel
    { from: 3.3, to: 3.68, side: -1, wide: 2.2, ground: "tarmac", open: true }, // the rim: water on the left
    { from: 3.68, to: 3.98, side: -1, wide: 2.2, ground: "tarmac" }, // a wall where the way over the water leaves, so that nobody falls who only just misses it
    { from: 3.98, to: 5.96, side: -1, wide: 2.2, ground: "tarmac", open: true },
    { from: 5.96, to: 8.3, side: -1, wide: 1.8, ground: "tarmac", open: true },
    { from: 11.05, to: 11.9, side: 1, wide: 7, ground: "tarmac" },
    { from: 11.9, to: 13.2, side: 1, wide: 6, ground: "sand" }, // the flannel
  ],
  jumps: [{ at: 10.62, long: 24, high: 2.6, hole: 18 }],
  wings: [{ from: 13.22, to: 13.9 }, { from: 3.25, to: 3.8 }],
  pads: [{ at: 2.24, side: 0.7 }, { at: 5.45, side: 0.6 }, { at: 11.75, side: -0.75 }],
  boxes: [{ at: 13.7, count: 5 }, { at: 2.42, count: 5 }, { at: 4.5, count: 4, side: 0.12 }, { at: 10.3, count: 5 }],
  surges: [{ at: 11.45, side: 1.55, long: 28 }],
  cuts: [
    // It begins to turn at once, because whoever stays above the big road for 45 metres is still on it.
    { from: 3.696, to: 5.925, name: "Soap Opera", width: 7.6, ground: "tarmac", verge: { wide: 2.2, ground: "tarmac", open: true }, corners: [[-22, -290, 28], [-50, -262, 28], [-50, -168, 28], [-22, -140, 28]], heights: [[0.27, RIM - 0.4], [0.73, RIM - 0.4]], jump: { part: 0.40, long: 14, high: 1.4, hole: 10 } },
  ],
};

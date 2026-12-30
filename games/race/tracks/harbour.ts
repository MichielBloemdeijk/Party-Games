import type { TrackDef } from "../track.ts";

/** City streets at night, between walls: right angles, a tunnel, a drawbridge that stands open, and an alley through the fish market. */
export const harbour: TrackDef = {
  name: "Harbour Lights",
  corners: [
    [330, 0, 30], // 0 right, off the quay
    [330, 118, 24], // 1 left
    [455, 118, 34], // 2 right
    [455, 300, 26], // 3 right
    [300, 300, 60], // 4 a little right
    [215, 236, 46], // 5 a little left
    [60, 236, 90], // 6
    [-90, 262, 90], // 7 the tunnel
    [-215, 262, 20], // 8 right, the slowest one
    [-215, 150, 24], // 9 right
    [-100, 150, 22], // 10 left
    [-100, 72, 24], // 11 left
    [-265, 72, 17], // 12 right
    [-265, 0, 19], // 13 right, onto the quay
  ],
  start: 13.5,
  width: 15,
  widths: [[0, 15], [1, 14], [5, 14], [8, 16], [10, 14], [12, 16], [13.4, 17]],
  banks: [[0, 0], [2, 5], [3, 0], [8, 6], [9, 0]],
  heights: [[13.9, 0], [2, 0], [3, 3], [4, 6], [6, 6], [6.7, 0], [7.4, 0], [8, 2], [12, 0]],
  verge: { wide: 1.6, ground: "tarmac" },
  verges: [
    { from: 1.42, to: 2.1, side: -1, wide: 8, ground: "tarmac" },
    { from: 7.8, to: 8.3, side: -1, wide: 6, ground: "tarmac" },
    { from: 13.4, to: 0.25, side: -1, wide: 4, ground: "tarmac" }, // the quay: the wall stands at the water
  ],
  jumps: [{ at: 5.6, long: 22, high: 3, hole: 14 }],
  wings: [{ from: 13.35, to: 13.9 }, { from: 6.2, to: 7.6 }],
  pads: [{ at: 5.35, side: 0 }, { at: 7.05, side: 0.85 }, { at: 11.6, side: -0.8 }],
  boxes: [{ at: 0.5, count: 4 }, { at: 3.5, count: 5 }, { at: 7.35, count: 5 }, { at: 10.5, count: 4 }],
  surges: [{ at: 1.72, side: -1.7, long: 26 }],
  cuts: [
    { from: 9.22, to: 11.6, name: "Fish market", often: 0.6, width: 7, ground: "tarmac", verge: { wide: 0.8, ground: "tarmac" }, corners: [[-152, 150, 24], [-152, 72, 28]] },
  ],
};

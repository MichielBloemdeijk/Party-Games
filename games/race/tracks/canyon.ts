import type { TrackDef } from "../track.ts";

/** Fast sweeps through a red desert at sundown, up over a ridge and down again: banked corners, sand next to the road, and a leap over the river. */
export const canyon: TrackDef = {
  name: "Red Canyon",
  corners: [
    [300, 0, 62], // 0 right
    [380, 150, 46], // 1 right
    [270, 235, 58], // 2 left
    [250, 380, 44], // 3 right
    [90, 420, 70], // 4 right
    [-20, 300, 64], // 5 left
    [-170, 330, 70], // 6 left, a little
    [-330, 250, 50], // 7 right
    [-300, 110, 58], // 8 left
    [-400, 20, 40], // 9 right, the big banked one
    [-330, -80, 44], // 10 right
    [-120, -20, 80], // 11 left
  ],
  start: 11.55,
  width: 17,
  widths: [[0, 18], [3, 15], [5, 17], [9, 20], [10, 18], [11.5, 17]],
  heights: [[11.6, 0], [0, 2], [1, 10], [2, 18], [3, 22], [4, 20], [5, 10], [6, 6], [7, 9], [8, 4], [9, 0], [10, 3], [11, 0]],
  banks: [[0, 6], [1, 10], [2, 4], [3, 8], [4, 6], [5, 5], [6, 0], [7, 8], [8, 4], [9, 16], [10, 12], [11, 3]],
  verge: { wide: 7, ground: "sand" },
  verges: [
    { from: 4.35, to: 4.75, side: 0, wide: 3, ground: "sand" },
    { from: 9.6, to: 10.4, side: -1, wide: 10, ground: "sand" },
  ],
  jumps: [{ at: 4.55, long: 26, high: 3.6, hole: 22 }],
  wings: [{ from: 11.3, to: 11.95 }, { from: 6.3, to: 6.8 }],
  pads: [{ at: 4.42, side: 0 }, { at: 8.5, side: 0.7 }],
  boxes: [{ at: 0.5, count: 5 }, { at: 3.5, count: 5 }, { at: 6.4, count: 5 }, { at: 9.5, count: 5 }],
  surges: [{ at: 7, side: -1.45, long: 28 }],
  cuts: [
    { from: 2.3, to: 4.2, name: "Old mine", width: 7, ground: "sand", verge: { wide: 1, ground: "sand" }, corners: [[205, 320, 26], [150, 372, 26]], heights: [[0.5, 14]] },
  ],
};

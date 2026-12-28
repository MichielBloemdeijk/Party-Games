import type { TrackDef } from "../track.ts";

/** Fast sweeps through a red desert at sundown, up over a ridge and down again: banked corners, sand next to the road, a leap over the river, and an old mine that dives under the road. */
export const canyon: TrackDef = {
  name: "Red Canyon",
  corners: [
    [310, 0, 34], // 0 right
    [385, 150, 26], // 1 right
    [240, 225, 46], // 2 left
    [255, 385, 27], // 3 right
    [90, 420, 70], // 4 right
    [-20, 300, 64], // 5 left
    [-170, 330, 70], // 6 left, a little
    [-335, 260, 28], // 7 right
    [-265, 130, 42], // 8 left
    [-420, 40, 26], // 9 right, the big banked one
    [-330, -90, 30], // 10 right
    [-120, -20, 80], // 11 left
  ],
  start: 11.55,
  width: 16,
  widths: [[0, 18], [1, 16], [3, 15], [5, 17], [7, 15], [9, 19], [10, 16], [11.5, 17]],
  heights: [[11.6, 0], [0, 2], [1, 10], [2, 18], [3, 22], [4, 20], [5, 10], [6, 7], [6.62, 7], [7, 11], [7.5, 11.5], [8, 7], [8.25, 4], [9, 0], [10, 3], [11, 0]],
  banks: [[0, 6], [1, 10], [2, 4], [3, 8], [4, 6], [5, 5], [6, 0], [7, 8], [8, 4], [9, 16], [10, 12], [11, 3]],
  verge: { wide: 7, ground: "sand" },
  verges: [
    { from: 4.35, to: 4.75, side: 0, wide: 3, ground: "sand" },
    { from: 6.5, to: 7.05, side: -1, wide: 8, ground: "tarmac" },
    { from: 9.6, to: 10.4, side: -1, wide: 10, ground: "sand" },
  ],
  jumps: [{ at: 4.55, long: 26, high: 3.6, hole: 22 }],
  wings: [{ from: 11.3, to: 11.95 }, { from: 6.3, to: 6.8 }],
  pads: [{ at: 4.42, side: 0 }, { at: 8.5, side: 0.7 }],
  boxes: [{ at: 0.5, count: 5 }, { at: 3.5, count: 5 }, { at: 6.4, count: 5 }, { at: 9.5, count: 5 }],
  surges: [{ at: 6.8, side: -1.55, long: 28 }],
  cuts: [
    { from: 6.3, to: 8.55, name: "Old mine", width: 7, ground: "tarmac", verge: { wide: 1, ground: "sand" }, corners: [[-264, 290, 54], [-322, 106, 54]], heights: [[0.21, 6.6], [0.42, 1.5], [0.58, 1.5], [0.78, 3.6]], pads: [{ part: 0.52, side: 0 }] },
  ],
};

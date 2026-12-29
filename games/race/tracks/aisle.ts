import type { TrackDef } from "../track.ts";

/**
 * A supermarket after closing time, and you are ten centimetres tall: a wide S between hills of oranges, up one aisle and back down the next one, a long
 * drift through an open freezer, a hop over a puddle, and then three tills. Everybody arrives in one bunch and has to pick a queue.
 */
export const aisle: TrackDef = {
  name: "Aisle Be Back",
  corners: [
    [262, 0, 36], // 0 left, into fruit and veg
    [362, -84, 34], // 1 left, round the oranges
    [258, -164, 34], // 2 right
    [288, -246, 34], // 3 left, into aisle 3
    [-82, -246, 24], // 4 left, round the tower of tins
    [-82, -200, 24], // 5 left, into aisle 4
    [196, -200, 48], // 6 right, through the freezer
    [196, -104, 48], // 7 right
    [-96, -106, 46], // 8 a little left, after the puddle
    [-190, -52, 40], // 9 right
    [-322, -106, 26], // 10 left
    [-322, 0, 42], // 11 left, towards the tills
    [-230, 0, 46], // 12 to 15: till 3, a little to the right and back
    [-188, 17, 46],
    [-142, 17, 46],
    [-100, 0, 46],
  ],
  start: 15.28,
  width: 16,
  widths: [[15, 17], [15.5, 18], [0, 18], [1, 17], [3, 16], [3.5, 17], [4, 17], [5, 16], [6, 17], [7, 17], [8, 15], [10, 16], [11, 18], [11.8, 17], [12.75, 8.6], [14.2, 8.6]],
  heights: [[0.6, 0], [2, 5.6], [2.6, 6], [6.1, 6], [7, 1], [7.2, 0], [7.36, 0.2], [7.56, 3.4], [7.72, 2], [7.86, 0], [8, 0]],
  banks: [[0, 3], [1, 6], [2, 3], [3, 2], [4, 0], [5.3, 0], [6, 6], [7, 6], [7.3, 0], [9, 2], [10, 0], [11, 3], [11.6, 0]],
  verge: { wide: 2.6, ground: "tarmac" },
  verges: [
    { from: 0.05, to: 2.9, side: 0, wide: 5, ground: "grass" }, // the mats of fruit and veg
    { from: 3.1, to: 3.5, side: 1, wide: 7, ground: "tarmac" },
    { from: 5.9, to: 7.15, side: -1, wide: 5, ground: "snow" },
    { from: 10.7, to: 11.4, side: 1, wide: 5, ground: "tarmac" },
    { from: 12.6, to: 14.4, side: 0, wide: 0.9, ground: "tarmac" }, // between the tills
  ],
  jumps: [{ at: 7.56, long: 24, high: 2.6, hole: 18 }],
  wings: [{ from: 15.05, to: 15.85 }, { from: 3.3, to: 3.85 }],
  pads: [{ at: 7.42, side: 0 }, { at: 5.5, side: -0.75 }, { at: 13.15, side: 0 }],
  boxes: [{ at: 15.72, count: 5 }, { at: 3.62, count: 5 }, { at: 5.75, count: 5 }, { at: 9.5, count: 4 }, { at: 13.7, count: 1 }],
  surges: [{ at: 3.28, side: 1.35, long: 28 }],
  cuts: [
    { from: 3.775, to: 5.28, name: "Behind the Cereal", width: 6.4, ground: "tarmac", verge: { wide: 1, ground: "tarmac" }, corners: [[-39, -246, 13], [-39, -200, 13]] },
    { from: 11.6, to: 15.12, name: "Till 1", often: 0.33, width: 7, verge: { wide: 0.8, ground: "tarmac" }, corners: [[-252, 0, 46], [-212, -11, 46], [-122, -11, 46], [-82, 0, 46]], boxes: [{ part: 0.5, count: 1 }] },
    { from: 11.9, to: 14.95, name: "Till 2", often: 0.33, width: 7, verge: { wide: 0.8, ground: "tarmac" }, corners: [[-212, 1, 40], [-186, 3, 40], [-144, 3, 40], [-118, 1, 40]], boxes: [{ part: 0.5, count: 1 }] },
  ],
};

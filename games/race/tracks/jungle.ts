import type { TrackDef } from "../track.ts";
import { spiral } from "./shape.ts";

/** The Great Tree, and how far the road stays from it. It stands here in the picture too, and the shortcut goes right through its trunk. */
export const TREE = { x: 326, y: -224, r: 50 };

/**
 * An old road through the jungle: a long drift around the biggest tree there is, a rope bridge, and then through the mouth of a stone giant into his
 * temple. It is dark in there, the road bends, and it ends in the air: a short hop back into the sun.
 */
export const jungle: TrackDef = {
  name: "Jungle Temple",
  corners: [
    [112, 0, 29], // 0 left, away from the river
    [92, -160, 30], // 1 right
    ...spiral(TREE.x, TREE.y, TREE.r, -6, -186, 3), // 2 to 4, left and left, around the tree
    [204, -236, 32], // 5 right, up to the bridge
    [146, -330, 52], // 6 left, and there is his face
    [-88, -330, 74], // 7 left, a little, in the dark
    [-276, -204, 32], // 8 right, after the hop
    [-392, -304, 25], // 9 left, the slowest one
    [-364, -150, 46], // 10 right
    [-458, 0, 38], // 11 left, a long one onto the straight
  ],
  start: 11.45,
  width: 16,
  widths: [[11.25, 18], [0, 17], [1, 16], [2, 17], [4, 17], [5, 16], [6.2, 14], [7, 14], [7.6, 16], [8, 17], [9, 17], [10, 16], [11, 18]],
  heights: [[11.2, 0], [0, 0.5], [1, 3], [2, 5], [4, 8], [4.5, 10], [4.86, 10], [5, 10.4], [6, 14], [7.9, 14], [8.2, 11], [9, 9], [10, 4], [11, 0]],
  banks: [[0, 5], [1, 5], [2, 13], [4, 13], [5, 6], [6, 5], [7, 0], [8, 6], [9, 4], [10, 7], [11, 9]],
  verge: { wide: 5, ground: "grass" },
  verges: [
    { from: 11.86, to: 0.3, side: 1, wide: 8, ground: "grass" }, // room for twelve cars that brake for the first time
    { from: 6.14, to: 6.7, side: 0, wide: 1.3, ground: "tarmac" }, // the rope bridge
    { from: 6.7, to: 7.6, side: 0, wide: 1.4, ground: "tarmac" }, // the temple
  ],
  jumps: [{ at: 7.45, long: 22, high: 2.4, hole: 16 }],
  wings: [{ from: 11.2, to: 11.85 }, { from: 6.08, to: 6.7 }],
  pads: [{ at: 7.24, side: 0 }, { at: 5.28, side: -0.75 }, { at: 9.3, side: -0.75 }],
  boxes: [{ at: 11.78, count: 5 }, { at: 1.36, count: 5 }, { at: 5.62, count: 4 }, { at: 9.55, count: 5 }],
  surges: [{ at: 8.55, side: 1.35, long: 28 }],
  cuts: [
    { from: 1.6, to: 4.74, name: "Tree gate", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "grass" }, corners: [[326, -178, 34], [312, -272, 34]], heights: [[0.17, 4.6], [0.28, 4.62], [0.32, 4.7], [0.6, 7.3], [0.67, 8.15], [0.7, 8.95], [0.74, 9.44], [0.78, 9.72], [0.83, 9.92]], pads: [{ part: 0.5, side: 0 }] },
  ],
};

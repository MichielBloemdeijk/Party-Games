import type { TrackDef } from "../track.ts";

/** The pan: its middle, how wide it is, and how high its rim and the soup are. The one in the picture stands here too. */
export const PAN = { x: -96, z: 148, r: 70, rim: 13.6, soup: 11.6 };

/**
 * A crooked old town in the steam of a soup pan as big as a stadium: a clover with three leaves, that crosses one square on three floors. The first leaf goes round
 * between the houses and gets tighter, the second one is a zigzag over the roofs, and the third one goes over the pan on a ladle, off a slice of bread, and down through the herbs.
 * The three floors do not cross in one point: they go round a clock tower in the middle of the square, which stands at 0, 0.
 */
export const soup: TrackDef = {
  name: "Pea Soup",
  corners: [
    [212, -22, 66], // 0 right, the first leaf, which gets tighter
    [236, 118, 48], // 1 right
    [58, 144, 33], // 2 right, and up to the first floor
    [-98, -126, 32], // 3 right, onto the roofs
    [-12, -178, 40], // 4 left
    [8, -262, 31], // 5 right
    [126, -174, 36], // 6 right, and there is the second floor
    [-13, 66, 90], // 7 a little right, onto the ladle
    [-212, 265, 46], // 8 right, into the herbs
    [-326, 238, 44], // 9 right
    [-282, 122, 52], // 10 left
    [-326, -22, 44], // 11 right, the last one
  ],
  start: 11.43,
  width: 16,
  widths: [[11.4, 18], [0, 17], [1, 16], [2, 16], [3, 15], [5, 15], [6, 16], [6.6, 16], [7.05, 14], [7.7, 14], [8, 17], [9, 16], [10, 16], [11, 18]],
  heights: [[11.32, 0], [11.88, 0], [0, 1.7], [0.6, 1.8], [2.05, 8], [2.85, 8], [3.5, 16], [4.4, 21], [5.2, 21], [6.05, 16], [7.1, 15.6], [7.63, 15.6], [7.86, 10.5], [8, 10.5], [10, 3], [11, 2]],
  banks: [[11.5, 0], [0, 8], [1, 9], [2, 8], [3, 6], [4, 6], [5, 8], [6, 9], [7, 4], [8, 10], [9, 10], [10, 6], [11, 10]],
  verge: { wide: 2.4, ground: "tarmac" },
  verges: [
    { from: 11.02, to: 11.42, side: -1, wide: 4.5, ground: "tarmac" },
    { from: 0.7, to: 1.35, side: -1, wide: 5, ground: "tarmac" },
    { from: 7.1, to: 7.56, side: 0, wide: 2.2, ground: "tarmac", open: true }, // the ladle
    { from: 7.85, to: 10.6, side: 0, wide: 5, ground: "grass" }, // the herbs
  ],
  jumps: [{ at: 7.63, long: 20, high: 2.4, hole: 22 }],
  wings: [{ from: 11.1, to: 11.88 }, { from: 6.2, to: 6.8 }],
  pads: [{ at: 7.5, side: 0 }, { at: 2.4, side: 0.75 }, { at: 10.4, side: -0.75 }],
  boxes: [{ at: 0.45, count: 5 }, { at: 2.7, count: 5 }, { at: 6.45, count: 5 }, { at: 9.5, count: 5 }],
  surges: [{ at: 11.24, side: -1.25, long: 28 }],
  cuts: [
    { from: 7.2, to: 9.62, name: "Taste Test", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "tarmac", open: true }, corners: [[-126, 168, 40], [-308, 183, 26]], heights: [[0.36, 15.6], [0.43, 14.8], [0.56, 10.6], [0.82, 6.5], [0.925, 4.5]], jump: { part: 0.43, long: 16, high: 1.8, hole: 16 } },
  ],
};

import type { TrackDef } from "../track.ts";

/** How high the bed and the bookcase are. */
export const BED = 20, SHELF = 27;

/**
 * The bedroom of somebody who is asleep, for somebody of ten centimetres. The road breathes: as wide as the rug, and then one gap for everybody under the
 * bed; as wide as the blanket, and then between the paws of the cat. Over the bookcase, off its end onto the cushions, and through the blocks to the widest
 * finish there is.
 */
export const nap: TrackDef = {
  name: "Nap Time",
  corners: [
    [200, 0, 40], // 0 right, off the rug
    [258, 108, 36], // 1 right, under the bed
    [140, 172, 80], // 2 a little right
    [36, 154, 80], // 3 a little left
    [-168, 168, 38], // 4 left, up the picture books
    [-168, 270, 40], // 5 left, onto the blanket
    [-20, 284, 70], // 6 a little left, round the knee
    [66, 254, 60], // 7 a little right
    [186, 272, 31], // 8 left, between the paws of the cat
    [186, 64, 36], // 9 left, onto the bookcase
    [-174, 64, 38], // 10 left, into the blocks
    [-206, 118, 34], // 11 right
    [-284, 112, 56], // 12 right, one long corner back to the rug
    [-284, 0, 56], // 13 right
  ],
  start: 13.5,
  width: 16,
  widths: [[13.2, 21], [13.6, 23], [0, 20], [1, 16], [1.6, 10.6], [3.3, 10.6], [3.8, 15], [5, 16], [5.6, 23], [7.1, 23], [7.82, 10], [8.2, 10], [8.7, 15], [9.2, 13], [9.9, 14], [10, 16], [11, 16], [12, 19]],
  heights: [[13, 1.8], [13.32, 0], [13.75, 0], [0, 1.3], [1, 1.1], [1.6, 0], [3.4, 0], [4, 5.5], [5, 13.5], [5.65, BED + 0.6], [6, BED + 2.6], [6.5, BED + 0.6], [7, BED + 2], [7.6, BED], [8.45, BED], [9, SHELF], [9.6, SHELF], [9.85, SHELF - 6], [10, SHELF - 8.5], [11, 12.5], [11.5, 8.5], [12, 4.5]],
  banks: [[13.3, 0], [0, 6], [1, 6], [1.6, 0], [3.6, 0], [4, 4], [5, 6], [5.6, 2], [6, 8], [7, 8], [7.6, 0], [8, 0], [8.6, 0], [9, 6], [9.3, 0], [9.9, 0], [10, 5], [11, 5], [12, 8], [13, 8]],
  verge: { wide: 1.8, ground: "tarmac" },
  verges: [
    { from: 13.1, to: 0.3, side: 0, wide: 6, ground: "grass" }, // the rug
    { from: 0.3, to: 1.2, side: -1, wide: 5, ground: "tarmac" },
    { from: 5.4, to: 7.5, side: 0, wide: 4.5, ground: "snow" }, // the blanket
    { from: 7.8, to: 8.3, side: 0, wide: 1.2, ground: "snow" },
    { from: 9.14, to: 9.68, side: 0, wide: 2, ground: "tarmac", open: true }, // the bookcase
    { from: 11.6, to: 13.1, side: -1, wide: 5, ground: "grass" },
  ],
  jumps: [{ at: 9.62, long: 24, high: 2.4, hole: 22 }],
  wings: [{ from: 13.12, to: 13.47 }, { from: 9.12, to: 9.56 }],
  pads: [{ at: 9.5, side: 0 }, { at: 3.3, side: -0.7 }, { at: 6.55, side: 0.75 }],
  boxes: [{ at: 0.5, count: 5 }, { at: 5.62, count: 5 }, { at: 8.6, count: 4 }, { at: 11.5, count: 5 }],
  surges: [{ at: 13.2, side: -1.28, long: 28 }],
  cuts: [
    { from: 3.45, to: 5.8, name: "The Pillow Fort", often: 0.35, width: 7, ground: "tarmac", verge: { wide: 1, ground: "tarmac" }, corners: [[-100, 164, 24], [-102, 220, 22], [-78, 276, 22]], heights: [[0.3, 5], [0.5, 10], [0.7, 15.5]] },
  ],
};

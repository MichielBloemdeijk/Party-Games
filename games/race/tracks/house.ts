import type { TrackDef } from "../track.ts";

/** How high the coffee table, the cabinet of the TV and the footstool with the pizza are. */
export const TABLE = 14, CABINET = 10, STOOL = 7.4;

/**
 * A living room full of friends, for somebody of ten centimetres: along the TV, down its cable, over the rug and below the coffee table, through a gap
 * below the sofa that is too small for the pack, up over a pile of books and with a leap onto that same table. Round its edge, and then the last corner
 * goes round a pizza box, or through it.
 */
export const house: TrackDef = {
  name: "House Party",
  corners: [
    [-250, -205, 44], // 0 right, down the cable
    [-95, -150, 56], // 1 right, between the dancers
    [15, 15, 56], // 2 left, below the table
    [225, 128, 34], // 3 left, towards the sofa
    [236, 38, 50], // 4 to 6: left, right and left below the sofa
    [196, -40, 42],
    [230, -114, 50],
    [228, -184, 28], // 7 left, onto the books
    [138, -184, 28], // 8 right
    [122, -246, 28], // 9 left
    [20, -246, 30], // 10 left, up to the leap
    [20, 105, 48], // 11 right, round the edge of the table
    [-78, 105, 48], // 12 right
    [-78, 8, 36], // 13 left, off the table
    [-150, 8, 36], // 14 left
    [-150, 225, 42], // 15 right, round the pizza
    [-250, 225, 42], // 16 right, onto the cabinet
  ],
  start: 16.43,
  width: 16,
  widths: [[16.2, 17], [16.43, 18], [0, 17], [1, 16], [3.2, 16], [4, 9.6], [5.1, 9.6], [6, 15], [7, 15], [10, 15], [11, 14], [13, 14], [14, 16], [15, 17], [16, 17]],
  heights: [[16.12, STOOL + 0.9], [16.4, CABINET], [0, CABINET], [0.85, 1.2], [1.1, 1], [1.5, 0.1], [1.85, 1], [2.1, 1], [2.45, 0.1], [2.8, 0.9], [3.2, 0.9], [3.7, 0], [6.7, 0], [10, 15], [10.2, TABLE + 0.6], [10.45, TABLE], [10.6, TABLE], [10.85, TABLE + 0.4], [12.2, TABLE + 0.4], [12.6, TABLE], [13.2, TABLE], [14.6, STOOL + 0.9], [15, STOOL + 0.9]], // a corner that leans lies higher, or its inside goes into the floor
  banks: [[16.4, 0], [0, 9], [1, 4], [2, 4], [3, 5], [3.6, 0], [6.6, 0], [7, 4], [10, 4], [10.2, 0], [10.7, 0], [11, 4], [12, 4], [13, 2], [14, 5], [14.4, 0], [15, 4], [16, 4], [16.2, 0]],
  verge: { wide: 1.6, ground: "tarmac" },
  verges: [
    { from: 0.75, to: 2.9, side: 0, wide: 5, ground: "grass" }, // the rug
    { from: 10.4, to: 12.5, side: -1, wide: 2.2, ground: "tarmac", open: true }, // the edge of the table
    { from: 14.06, to: 14.42, side: -1, wide: 5, ground: "tarmac" },
  ],
  jumps: [{ at: 10.32, long: 24, high: 2.6, hole: 18 }],
  wings: [{ from: 16.15, to: 16.85 }, { from: 2.15, to: 2.75 }],
  pads: [{ at: 10.2, side: 0 }, { at: 0.55, side: 0.75 }, { at: 12.55, side: -0.7 }],
  boxes: [{ at: 16.75, count: 5 }, { at: 2.5, count: 5 }, { at: 6.45, count: 4 }, { at: 14.62, count: 4 }],
  surges: [{ at: 14.22, side: -1.35, long: 28 }],
  cuts: [
    { from: 14.415, to: 16.28, name: "Extra Large", width: 7, ground: "tarmac", verge: { wide: 1, ground: "tarmac" }, corners: [[-150, 155, 22], [-250, 155, 22]], heights: [[0.35, STOOL + 1.6], [0.7, STOOL + 1.6]], jump: { part: 0.5, long: 14, high: 1.4, hole: 11 } },
  ],
};

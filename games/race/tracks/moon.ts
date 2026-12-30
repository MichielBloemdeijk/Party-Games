import type { TrackDef } from "../track.ts";

/** Where the Moon ends: a wall of painted stars along the whole set. North of it, with a smaller y, is the studio. The wall in the picture stands here too. */
export const SKY = 10;
/** The two craters that the road goes round: their middles, and how far the road stays from it. */
export const CRATERS = [{ x: 264, y: 246, r: 54 }, { x: 136, y: 137, r: 60 }];

/**
 * The greatest journey of mankind, recorded in a shed: past the lander, a long drift through one crater and the other way round through the next, flat out into the stars, which are paper,
 * a tight maze between plywood walls, a cardboard city, and over a camera ramp back onto the Moon.
 */
export const moon: TrackDef = {
  name: "Fake Moon",
  corners: [
    [318, 300, 54], // 0 left, into the first crater
    [318, 192, 54], // 1 left, along its wall
    [42, 200, 60], // 2 right, the second crater, and straight at the stars
    [160, -66, 24], // 3 right, between the plywood
    [220, -88, 24], // 4 left
    [180, -154, 24], // 5 right
    [198, -214, 26], // 6 left, and there is the street
    [-52, -214, 25], // 7 left, into the cardboard city
    [-52, -128, 25], // 8 right
    [-232, -128, 40], // 9 left, onto the camera ramp
    [-232, 300, 50], // 10 left, the last one
  ],
  start: 10.53,
  width: 16,
  widths: [[10.3, 20], [10.9, 19], [0, 18], [1, 17], [2, 17], [3, 15], [6, 15], [7, 15], [8, 15], [9, 17], [9.6, 18], [10, 20]],
  heights: [[10.2, 0], [10.9, 0], [0, -5], [1, -5], [1.5, 1], [2, -4.5], [2.4, 0], [9.08, 0], [9.24, 8], [9.32, 6], [9.5, 0]],
  banks: [[10.6, 0], [0, 13], [1, 14], [1.5, 0], [2, 14], [2.3, 0], [3, 0], [9, 3], [9.2, 0], [10, 9], [10.3, 0]],
  verge: { wide: 6, ground: "snow" },
  verges: [
    { from: 2.62, to: 9.24, side: 0, wide: 2, ground: "tarmac" }, // the studio is made of plywood
  ],
  jumps: [{ at: 9.24, long: 26, high: 3, hole: 22 }],
  wings: [{ from: 10.16, to: 10.86 }, { from: 2.24, to: 2.74 }],
  pads: [{ at: 9.17, side: 0 }, { at: 2.3, side: -0.75 }, { at: 10.2, side: 0.75 }],
  boxes: [{ at: 10.8, count: 5 }, { at: 1.5, count: 5 }, { at: 6.7, count: 5 }, { at: 9.7, count: 5 }],
  surges: [{ at: 9.8, side: -1.3, long: 28 }],
  cuts: [
    { from: 2.46, to: 6.52, name: "Catering", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "tarmac" }, corners: [[86, 16, 30], [86, -62, 18], [118, -86, 18], [118, -170, 26]] },
  ],
};

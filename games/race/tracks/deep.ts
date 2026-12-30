import type { TrackDef } from "../track.ts";

/** The drain of the sea: a round hole that the road leaps over. The whirlpool in the picture is here too. */
export const DRAIN = { x: 2, y: 576, r: 21 };

/**
 * The bottom of the sea on the day somebody pulled the plug: long drifts that change sides all the time, down between walls of water, under a ship that
 * stands on its nose, a hop over the drain, and back through a wood of kelp and below a serpent to the beach.
 */
export const deep: TrackDef = {
  name: "Deep End",
  corners: [
    [300, 0, 43], // 0 right, out of the harbour and down
    [151, 116, 47], // 1 left
    [253, 304, 41], // 2 right
    [97, 414, 53], // 3 left
    [195, 576, 44], // 4 right, at the bottom
    [-161, 576, 52], // 5 right, after the drain
    [-130, 459, 55], // 6 left, into the kelp
    [-222, 347, 60], // 7 right
    [-166, 239, 59], // 8 left, below the serpent
    [-331, 0, 46], // 9 right, off the beach and onto the straight
  ],
  start: 9.52,
  width: 16,
  widths: [[9.2, 18], [0, 18], [1, 16], [3, 16], [4, 17], [4.3, 14], [4.45, 14], [4.8, 16], [5, 17], [6, 16], [8, 16], [9, 18]],
  heights: [[9.45, 0], [0, 0], [1, -4], [2, -6.4], [2.52, -12], [3, -10.5], [4, -15], [5, -15], [6, -14], [7, -12], [8, -9], [8.5, -6], [9, 7]],
  banks: [[0, 9], [1, 7], [3, 7], [4, 10], [4.5, 0], [5, 10], [6, 8], [8, 9], [9, 10], [9.5, 0]],
  verge: { wide: 5, ground: "sand" },
  verges: [
    { from: 9.8, to: 0.25, side: -1, wide: 8, ground: "sand" }, // room for twelve cars that brake for the first time
    { from: 4.24, to: 4.72, side: 0, wide: 2, ground: "tarmac" }, // below the ship, and over the drain
  ],
  jumps: [{ at: 4.5, long: 24, high: 3, hole: 18 }],
  wings: [{ from: 9.16, to: 9.84 }, { from: 8.18, to: 8.76 }],
  pads: [{ at: 4.37, side: 0 }, { at: 2.28, side: -0.75 }, { at: 9.24, side: 0.75 }],
  boxes: [{ at: 0.6, count: 5 }, { at: 2.55, count: 5 }, { at: 6.5, count: 5 }, { at: 8.3, count: 5 }],
  surges: [{ at: 8.6, side: -1.35, long: 28 }],
  cuts: [
    { from: 1.4, to: 3.78, name: "The Hold", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "tarmac" }, corners: [[210, 224, 60], [140, 462, 60]], heights: [[0.12, -6], [0.32, -3.6], [0.55, -3.6], [0.7, -11.4], [0.84, -11.8], [0.9, -12.4], [0.95, -13.2]], jump: { part: 0.55, long: 12, high: 1.2 }, pads: [{ part: 0.27, side: 0 }, { part: 0.85, side: 0 }] },
  ],
};

import type { TrackDef } from "../track.ts";
import { spiral } from "./shape.ts";

/** The middle of the helter-skelter, and how far the road stays from it. The tower in the picture stands here too. */
export const TOWER = { x: -292, y: -152, r: 44 };

/**
 * A funfair at night on a pier: a figure of eight that leaps over itself, a climb like the first hill of a roller coaster, a helter-skelter that you drift
 * down for more than a full turn, a big banked bowl, open edges, and many things that push you.
 */
export const funfair: TrackDef = {
  name: "Loop Island",
  corners: [
    [190, -150, 50], // 0 right, after the leap
    [340, -125, 44], // 1 right, into the bowl
    [345, 40, 30], // 2 right
    [245, 60, 30], // 3 left
    [215, 165, 34], // 4 right, onto the pier
    ...spiral(TOWER.x, TOWER.y, TOWER.r, -142, -488, 6), // 5 to 10, left and left and left, down the tower
    [-338, -6, 30], // 11 left
    [-250, 48, 30], // 12 right
    [-235, 185, 32], // 13 left, up to the leap
  ],
  start: 4.36,
  width: 15,
  widths: [[4.3, 17], [4.9, 16], [6, 15], [9, 15], [11, 14], [12, 14], [13.5, 15], [1, 16], [3, 14]],
  heights: [[4, 0], [4.52, 0.4], [4.97, 17], [5.1, 17], [10.3, 4.6], [11, 3], [12, 2], [13, 3], [13.35, 8], [13.62, 7.5], [0, 7], [1, 11], [2, 5], [3, 2]],
  banks: [[4, 4], [4.8, 4], [5.3, 15], [10, 15], [10.8, 5], [12, 0], [13, 8], [0, 8], [1, 18], [2, 8], [3, 0]],
  verge: { wide: 1.6, ground: "tarmac" },
  verges: [
    { from: 0.35, to: 1.75, side: -1, wide: 2, ground: "tarmac", open: true },
    { from: 11.2, to: 11.9, side: -1, wide: 2, ground: "tarmac", open: true },
    { from: 12.35, to: 13.05, side: 1, wide: 8, ground: "tarmac" },
    { from: 4.05, to: 4.3, side: -1, wide: 5, ground: "tarmac" },
  ],
  jumps: [{ at: 13.5, long: 24, high: 2.6, hole: 20 }],
  wings: [{ from: 4.12, to: 4.8 }, { from: 13.62, to: 13.92 }],
  pads: [{ at: 13.36, side: 0 }, { at: 4.62, side: 0.75 }, { at: 10.75, side: -0.75 }, { at: 1.5, side: 0.75 }],
  boxes: [{ at: 4.68, count: 5 }, { at: 11.5, count: 4 }, { at: 13.75, count: 5 }, { at: 2.5, count: 4 }],
  surges: [{ at: 12.7, side: 1.65, long: 26 }],
  cuts: [
    { from: 0.3, to: 2.7, name: "Plank", width: 7, verge: { wide: 1.8, ground: "tarmac", open: true }, corners: [[256, -108, 36], [262, 0, 60]], heights: [[0.4, 11], [0.75, 4]], jump: { part: 0.42, long: 14, high: 1.4, hole: 10 }, pads: [{ part: 0.3, side: 0 }], boxes: [{ part: 0.72, count: 1 }] },
  ],
};

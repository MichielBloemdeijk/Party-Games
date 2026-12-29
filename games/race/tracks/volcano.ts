import type { TrackDef } from "../track.ts";
import { spiral } from "./shape.ts";

/** The middle of the crater, and how far the road that climbs its wall stays from it. The lake in the picture lies here too. */
export const CRATER = { x: 0, y: 0, r: 58 };
/** The horseshoe on the slope, where everybody turns round to jump back into the crater. */
export const BEND = { x: -130, y: -44, r: 50 };

/**
 * Into a volcano through a tube of old lava, up along the inside of the crater with the lake below you, round a horseshoe on the slope, and then
 * back over the edge: a long leap over the lake, above everybody who is still climbing. After that it only goes down, to the camp of the miners.
 */
export const volcano: TrackDef = {
  name: "Hot Lap",
  corners: [
    [-246, 306, 40], // 0 right, a long one
    [-58, 80, 60], // 1 a little left, in the tube
    ...spiral(CRATER.x, CRATER.y, CRATER.r, -90, 292, 5), // 2 to 6, right, up the wall of the crater
    ...spiral(BEND.x, BEND.y, BEND.r, 202, 198, 3), // 7 to 9, right, the horseshoe
    [200, 168, 44], // 10 left, at the bottom of the plunge
    [322, 94, 30], // 11 right
    [370, 136, 32], // 12 right, round the camp
    [308, 220, 34], // 13 left
    [334, 306, 36], // 14 right, onto the long straight
  ],
  start: 14.56,
  width: 16,
  widths: [[14.2, 17], [0, 18], [1, 15], [2, 16], [6, 16], [8, 18], [9.4, 16], [10, 17], [12, 15], [14, 18]],
  heights: [[14, 2.6], [14.3, 4.4], [14.5, 3], [0, 2.6], [0.4, 2], [1, 1], [2, 2], [6.3, 14], [7, 17], [9, 23], [9.4, 24], [9.52, 21.6], [9.96, 3.6], [10.4, 3], [12, 3], [13, 4]],
  banks: [[14.4, 0], [0, 7], [0.5, 0], [1.6, 4], [2.4, 13], [6, 13], [6.6, 4], [7, 9], [9, 10], [9.3, 0], [10, 8], [11, 6], [12, 6], [13, 4], [14, 8]],
  verge: { wide: 5, ground: "sand" },
  verges: [
    { from: 0.45, to: 1.4, side: 0, wide: 1.6, ground: "tarmac" },
    { from: 1.4, to: 6.8, side: 0, wide: 1.8, ground: "tarmac" },
    { from: 9.2, to: 9.62, side: 0, wide: 3, ground: "tarmac" },
    { from: 10.2, to: 10.72, side: -1, wide: 2.4, ground: "tarmac", open: true }, // here the lava comes up to the road
  ],
  jumps: [{ at: 9.35, long: 30, high: 5, hole: 26 }],
  wings: [{ from: 14.25, to: 14.95 }, { from: 9.55, to: 9.85 }],
  pads: [{ at: 9.16, side: 0 }, { at: 0.3, side: 0.8 }, { at: 10.45, side: 0.8 }],
  boxes: [{ at: 14.85, count: 5 }, { at: 1.62, count: 5 }, { at: 6.7, count: 5 }, { at: 12.5, count: 4 }],
  surges: [{ at: 9.7, side: 1.3, long: 28 }],
  cuts: [
    // Loose ash is slow, so this way only pays for whoever saved some battery.
    { from: 10.34, to: 12.72, name: "Slag heap", width: 8, ground: "sand", verge: { wide: 1.4, ground: "sand" }, corners: [[314, 166, 26]] },
  ],
};

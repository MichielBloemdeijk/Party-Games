import type { TrackDef } from "../track.ts";

/** Around the crater of a volcano, above the lava. Only a simple road for now, to keep the place in the list. */
export const volcano: TrackDef = {
  name: "Hot Lap",
  corners: [
    [-230, 0, 38],
    [-250, 126, 35],
    [-370, 158, 35],
    [-340, 315, 38],
    [-170, 284, 50],
    [-130, 158, 38],
    [0, 158, 38],
    [20, 347, 42],
    [180, 347, 38],
    [200, 210, 42],
    [330, 179, 38],
    [330, 0, 32],
  ],
  start: 11.55,
  width: 16,
  verge: { wide: 5, ground: "tarmac" },
  jumps: [{ at: 7.5, long: 24, high: 2.6, hole: 12 }],
  wings: [{ from: 11.2, to: 11.9 }],
  pads: [{ at: 7.3, side: 0 }, { at: 1.5, side: 0.75 }],
  boxes: [{ at: 0.5, count: 5 }, { at: 2.5, count: 5 }, { at: 5.5, count: 5 }, { at: 9.5, count: 5 }],
  surges: [{ at: 11.3, side: -1.35, long: 28 }],
  cuts: [{ from: 9.42, to: 11.16, name: "Shortcut", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "tarmac" }, corners: [[292, 172, 18], [288, 34, 20]] }],
};

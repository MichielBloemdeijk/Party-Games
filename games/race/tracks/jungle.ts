import type { TrackDef } from "../track.ts";

/** An old road through the jungle, to a temple. Only a simple road for now, to keep the place in the list. */
export const jungle: TrackDef = {
  name: "Jungle Temple",
  corners: [
    [237, 0, 36],
    [258, -116, 33],
    [381, -146, 33],
    [350, -291, 36],
    [175, -262, 48],
    [134, -146, 36],
    [0, -146, 36],
    [-21, -320, 40],
    [-185, -320, 36],
    [-206, -194, 40],
    [-340, -165, 36],
    [-340, 0, 30],
  ],
  start: 11.55,
  width: 16,
  verge: { wide: 5, ground: "grass" },
  jumps: [{ at: 7.5, long: 24, high: 2.6, hole: 12 }],
  wings: [{ from: 11.2, to: 11.9 }],
  pads: [{ at: 7.3, side: 0 }, { at: 1.5, side: -0.75 }],
  boxes: [{ at: 0.5, count: 5 }, { at: 2.5, count: 5 }, { at: 5.5, count: 5 }, { at: 9.5, count: 5 }],
  surges: [{ at: 11.3, side: 1.35, long: 28 }],
  cuts: [{ from: 9.42, to: 11.16, name: "Shortcut", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "grass" }, corners: [[-301, -159, 18], [-297, -31, 20]] }],
};

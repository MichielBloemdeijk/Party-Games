import type { TrackDef } from "../track.ts";

/** A pass in the mountains on a bright morning. Only a simple road for now, to keep the place in the list. */
export const snow: TrackDef = {
  name: "Frostbite Pass",
  corners: [
    [230, 0, 36],
    [250, 120, 33],
    [370, 150, 33],
    [340, 300, 36],
    [170, 270, 48],
    [130, 150, 36],
    [0, 150, 36],
    [-20, 330, 40],
    [-180, 330, 36],
    [-200, 200, 40],
    [-330, 170, 36],
    [-330, 0, 30],
  ],
  start: 11.55,
  width: 16,
  verge: { wide: 5, ground: "snow" },
  jumps: [{ at: 7.5, long: 24, high: 2.6, hole: 12 }],
  wings: [{ from: 11.2, to: 11.9 }],
  pads: [{ at: 7.3, side: 0 }, { at: 1.5, side: 0.75 }],
  boxes: [{ at: 0.5, count: 5 }, { at: 2.5, count: 5 }, { at: 5.5, count: 5 }, { at: 9.5, count: 5 }],
  surges: [{ at: 11.3, side: -1.35, long: 28 }],
  cuts: [{ from: 9.42, to: 11.16, name: "Shortcut", width: 7, ground: "tarmac", verge: { wide: 1.2, ground: "snow" }, corners: [[-292, 164, 18], [-288, 32, 20]] }],
};

import type { TrackDef } from "../track.ts";

/** An airport at sunrise with two runways that cross: the second one is a bridge with a piece missing, so whoever leads leaps over the heads of whoever is last. Then between the noses of parked planes, round the fire station, through a hangar, and up a boarding ramp. */
export const airport: TrackDef = {
  name: "Gate Crash",
  corners: [
    [245, 0, 62], // 0 right, off Runway One and round the jumbo
    [245, 165, 46], // 1 right
    [50, 169, 48], // 2 right, onto Runway Two. Practice is here: corner 1 is tighter, so that you come from the outside and there is something to steer
    [150, -256, 45], // 3 left, to the gates
    [28, -226, 45], // 4 right
    [-72, -276, 48], // 5 left
    [-230, -254, 52], // 6 left, round the fire station
    [-236, -148, 52], // 7 left
    [-36, -142, 24], // 8 right, out of the hangar: the only place to brake
    [-46, -82, 27], // 9 right, to the boarding ramp
    [-312, -80, 40], // 10 left
    [-312, 0, 40], // 11 left, back onto Runway One
  ],
  start: 11.4,
  width: 16,
  widths: [[11.3, 28], [11.95, 28], [0, 20], [1, 18], [2, 20], [2.4, 22], [2.75, 20], [3, 17], [5, 16], [6, 18], [7, 18], [7.6, 16], [9, 16], [9.6, 16], [10.5, 18]],
  heights: [[2, 0], [2.346, 8.6], [2.42, 8.6], [2.655, 0], [9, 0], [9.31, 2.8], [9.39, 2.8], [9.6, 0]],
  banks: [[11.6, 0], [0, 7], [1, 8], [2, 7], [2.5, 0], [3, 7], [4, 4], [5, 4], [6, 12], [7, 12], [7.6, 0], [9.5, 0], [10, 8], [11, 8]],
  verge: { wide: 5, ground: "tarmac" },
  verges: [
    { from: 11.2, to: 11.88, side: 0, wide: 8, ground: "tarmac" },
    { from: 11.97, to: 2.05, side: -1, wide: 8, ground: "grass" },
    { from: 2.2, to: 2.62, side: 0, wide: 2.4, ground: "tarmac" },
    { from: 5.6, to: 7.3, side: 1, wide: 7, ground: "grass" },
    { from: 7.8, to: 8.6, side: -1, wide: 8, ground: "tarmac" },
    { from: 9.7, to: 11.1, side: 1, wide: 8, ground: "grass" },
  ],
  jumps: [{ at: 2.366, long: 24, high: 2.6, hole: 18 }, { at: 9.36, long: 22, high: 1.8, hole: 10 }],
  wings: [{ from: 11.12, to: 11.82 }, { from: 2.1, to: 2.8 }],
  pads: [{ at: 2.3, side: 0 }, { at: 11.52, side: 0.72 }, { at: 7.35, side: 0.7 }, { at: 9.22, side: 0 }],
  boxes: [{ at: 11.67, count: 5 }, { at: 1.5, count: 5 }, { at: 3.5, count: 5 }, { at: 7.5, count: 5 }],
  surges: [{ at: 11.2, side: -1.3, long: 30 }],
  cuts: [
    { from: 2.665, to: 5.4, name: "Baggage Belt", width: 7, ground: "tarmac", verge: { wide: 1, ground: "tarmac" }, corners: [[127, -173, 26], [40, -170, 60]] },
  ],
};

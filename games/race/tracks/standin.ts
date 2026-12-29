import type { Ground, TrackDef } from "../track.ts";

// STAND-IN: one simple road for the tracks that are in a cup but have no road of their own yet. It can go when the last of them has one.

/** The same road for all of them, mirrored with -1. */
export function standIn(name: string, ground: Ground, flipX: 1 | -1 = 1, flipY: 1 | -1 = 1): TrackDef {
  const way = flipX * flipY, at = ([x, y, r]: readonly [number, number, number]): [number, number, number] => [x * flipX, y * flipY, r];
  return {
    name,
    corners: ([[230, 0, 36], [250, 120, 33], [370, 150, 33], [340, 300, 36], [170, 270, 48], [130, 150, 36], [0, 150, 36], [-20, 330, 40], [-180, 330, 36], [-200, 200, 40], [-330, 170, 36], [-330, 0, 30]] as const).map(at),
    start: 11.55,
    width: 16,
    verge: { wide: 5, ground },
    jumps: [{ at: 7.5, long: 24, high: 2.6, hole: 12 }],
    wings: [{ from: 11.2, to: 11.9 }],
    pads: [{ at: 7.3, side: 0 }, { at: 1.5, side: 0.75 * way }],
    boxes: [{ at: 0.5, count: 5 }, { at: 2.5, count: 5 }, { at: 5.5, count: 5 }, { at: 9.5, count: 5 }],
    surges: [{ at: 11.3, side: -1.35 * way, long: 28 }],
    cuts: [{ from: 9.42, to: 11.16, name: "Shortcut", width: 7, ground: "tarmac", verge: { wide: 1.2, ground }, corners: ([[-292, 164, 18], [-288, 32, 20]] as const).map(at) }],
  };
}

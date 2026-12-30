import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { cutFor } from "../bots.ts";
import { trackOf } from "../track.ts";
import { TRACKS } from "../tracks/index.ts";

describe("the shortcut of a bot", () => {
  /** In which part of 20000 laps each way is chosen: first none, and then every shortcut. */
  const laps = (cuts: { often?: number }[], precise = 0.5) => { const rng = rngFrom(5), n = Array(cuts.length + 1).fill(0); for (let i = 0; i < 20000; i++) n[cutFor(cuts, precise, rng)]++; return n.map((v) => v / 20000); };
  const near = (got: number[], want: number[]) => { expect(got).toHaveLength(want.length); want.forEach((v, i) => expect(Math.abs(got[i] - v), `way ${i}: ${got[i]}`).toBeLessThan(0.015)); };
  test("without a number the better ones take it more often, and two share", () => {
    near(laps([{}], 0), [0.88, 0.12]); near(laps([{}], 1), [0.58, 0.42]); near(laps([{}, {}], 1), [0.58, 0.21, 0.21]); expect(laps([])).toEqual([1]);
  });
  test("with a number it is that part of the laps, for every bot", () => {
    near(laps([{ often: 0.5 }], 0), [0.5, 0.5]); near(laps([{ often: 0.5 }], 1), [0.5, 0.5]); near(laps([{ often: 0.3 }, { often: 0.4 }]), [0.3, 0.3, 0.4]);
    expect(laps([{ often: 0 }])).toEqual([1, 0]); expect(laps([{ often: 1 }])).toEqual([0, 1]);
    near(laps([{ often: 0.5 }, {}], 1), [0.29, 0.5, 0.21]);
  });
  test("a track hands its number on", () => {
    const def = TRACKS.harbour; expect(trackOf(def).cuts[0].often).toBeUndefined();
    expect(trackOf({ ...def, cuts: def.cuts!.map((c) => ({ ...c, often: 0.5 })) }).cuts[0].often).toBe(0.5);
  });
});

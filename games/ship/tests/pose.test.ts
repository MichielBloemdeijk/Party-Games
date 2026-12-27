import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { UNIT, rotate, turnOf, type Vec } from "../pieces.ts";
import { about, both, pickUp, poseOf, snapped, straight, towards, undone, type Hand } from "../pose.ts";

const near = (a: number[], b: number[], by = 0.002) => a.forEach((v, i) => expect(Math.abs(v - b[i]), `${a} is not ${b}`).toBeLessThan(by));
const rng = rngFrom(7), way = (): Vec => { const v = [rng() - 0.5, rng() - 0.5, rng() - 0.5] as Vec, l = Math.hypot(...v); return v.map((a) => a / l) as Vec; };

describe("a piece in your hand", () => {
  it("stands on whatever it touches, also on a ceiling", () => {
    for (const n of [[0, 0, 1], [0, 0, -1], [1, 0, 0], [0, -1, 0], way(), way(), way()] as Vec[]) near(rotate(towards(n), [0, 0, 1]), n);
    near(both(towards([0, 1, 0]), undone(towards([0, 1, 0]))), [0, 0, 0, 1]);
  });
  it("stays exactly where it was when you pick it up and put it back", () => {
    for (let i = 0; i < 50; i++) {
      const h: Hand = { at: [rng() * 6, rng() * 6, rng() * 3], n: straight(way()), high: 0, rest: both(about(2, rng() * 6), about(0, rng() * 0.6)) }, p = poseOf(h), again = poseOf(pickUp(p));
      near([again.x, again.y, again.z], [p.x, p.y, p.z], 1.5);
      near(rotate(turnOf(again), [0.3, 0.5, 0.8]), rotate(turnOf(p), [0.3, 0.5, 0.8]), 0.001);
      expect(Math.hypot(p.qx, p.qy, p.qz, p.qw) / UNIT).toBeCloseTo(1, 3);
    }
  });
  it("snaps along a surface, never into it", () => {
    expect(snapped([1.13, 1.601, 0.9], [0, 1, 0])).toEqual([1.25, 1.601, 1]);
    for (let i = 0; i < 50; i++) { const at = way(), n = way(), to = snapped(at, n); expect(to.reduce((sum, v, k) => sum + (v - at[k]) * n[k], 0)).toBeCloseTo(0, 6); }
  });
});

import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import type { Fx } from "./schema.ts";
import type { BusSim } from "./sim.ts";

/** Is this exactly the n-th time? */
function nth(n: number, memo: Memo, id: string): boolean {
  memo.set(id, (memo.get(id) ?? 0) + 1);
  return memo.get(id) === n;
}

export default defineAchievements<BusSim, Fx>({
  brakes: { name: "This is my stop", about: "Throw 5 people out with one press on STOP", on: { stop: (f) => f.n >= 5 && f.id } },
  driver: {
    name: "Exact change only", about: "Stay at the wheel for 10 seconds without a break",
    on: { points: (f, sim) => f.why === "wheel" && (sim.meta.get(f.id)?.did.stint ?? 0) >= 10 && f.id },
  },
  licence: { name: "Learner driver", about: "Throw 3 people against the side with one swing", on: {
    swing: (f, _sim, memo) => { memo.set(f.id, 0); },
    splat: (f, _sim, memo) => f.by !== f.id && nth(3, memo, f.by) && f.by,
  } },
  pole: { name: "Part of the furniture", about: "Hold on through 8 stops in one match", on: { points: (f, _sim, memo) => f.why === "stay" && nth(8, memo, f.id) && f.id } },
  shove: { name: "After you", about: "Shove somebody off their pole just before the bus brakes", on: { out: (f) => f.took !== f.id && f.took } },
  regular: { name: "Frequent flyer", about: "Fly out of the bus 15 times in one match", on: { out: (f, _sim, memo) => nth(15, memo, f.id) && f.id } },
  landing: { name: "Mind your head", about: "Drop on somebody 5 times in one match", on: { shove: (f, _sim, memo) => f.how === "drop" && nth(5, memo, f.id) && f.id } },
  late: { name: "So close", about: "Let go of your pole 0.3 seconds or less before a STOP", on: { ding: (f) => f.late && f.ago <= 0.3 && f.late } },
  honk: { name: "Get off the road", about: "Honk 20 times in one match", on: { honk: (f, _sim, memo) => nth(20, memo, f.id) && f.id } },
});

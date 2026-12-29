import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import type { Fx } from "./schema.ts";
import { both } from "./oneball.ts";
import type { GolfSim } from "./sim.ts";

/** Is this exactly the n-th time? */
function nth(n: number, memo: Memo, id: string): boolean {
  memo.set(id, (memo.get(id) ?? 0) + 1);
  return memo.get(id) === n;
}

export default defineAchievements<GolfSim, Fx>({
  ace: { name: "Meant to do that", about: "Get a hole in one", on: { sunk: (f, sim) => f.shots === 1 && both(sim, f.id) } },
  gift: { name: "You're welcome", about: "Knock somebody else's ball into the cup", on: { sunk: (f) => f.by !== f.id && f.by, scored: (f) => f.by !== f.id && f.by } },
  shark: { name: "Lifeguard off duty", about: "Knock 3 people into the water in one match", on: { splash: (f, _sim, memo) => !!f.by && f.by !== f.id && nth(3, memo, f.by) && f.by } },
  swim: { name: "Water hazard", about: "Land in the water 5 times in one match", on: { splash: (f, _sim, memo) => nth(5, memo, f.id) && f.id } },
  long: { name: "Twenty is the new three", about: "Get in after 20 strokes or more on one hole", on: { sunk: (f, sim) => f.shots >= 20 && both(sim, f.id) } },
  squeak: { name: "Buzzer beater", about: "Get in with less than a second left", on: { sunk: (f, sim) => sim.state.left < 1 && f.place > 1 && both(sim, f.id) } },
  jackpot: { name: "Retirement plan", about: "Win a jackpot of 150 points or more", on: { scored: (f) => f.kind === 2 && f.points >= 150 && f.id } },
  pinball: { name: "Tilt", about: "Hit 10 bumpers in one match", on: { bumper: (f, _sim, memo) => nth(10, memo, f.id) && f.id } },
});

import { defineStats } from "../../core/shared/stats.ts";
import type { Fx } from "./schema.ts";
import type { RaceSim } from "./sim.ts";

/** What the leaderboards count. */
export default defineStats<RaceSim, Fx>({
  ko: { name: "Hits", out: "Times hit", on: { hit: (f) => f.by !== f.id && f } },
  list: {
    firsts: { name: "Races won", about: "A Grand Prix has three of them", on: { finish: (f) => f.n === 1 && f.id } },
    podiums: { name: "Podiums", about: "First, second or third", on: { finish: (f) => f.n <= 3 && f.id } },
    records: { name: "Fastest laps", about: "Races in which you had the fastest lap of all", on: { points: (_f, sim) => sim.state.recordBy } },
    passes: { name: "Overtakes", on: { pass: (f) => f.id } },
    pink: { name: "Pink sparks", about: "The longest drifts", on: { drift: (f) => f.n === 3 && f.id } },
    start: { name: "Perfect starts", about: "Boosts right after the lights go out", on: { start: (f) => f.t > 0 && f.t <= 0.22 && f.id } },
    own: { name: "Own cones hit", on: { hit: (f) => f.by === f.id && f.id } },
  },
});

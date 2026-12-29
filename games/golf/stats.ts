import { defineStats } from "../../core/shared/stats.ts";
import { STAGE, type Fx } from "./schema.ts";
import { both } from "./oneball.ts";
import type { GolfSim } from "./sim.ts";

/** What the leaderboards count. */
export default defineStats<GolfSim, Fx>({
  ko: { name: "Knocked into the water", out: "Times in the water", on: { splash: (f) => ({ id: f.id, by: f.by }) } },
  list: {
    aces: { name: "Holes in one", on: { sunk: (f, sim) => f.shots === 1 && both(sim, f.id) } },
    // In Sabotage it is the fewest strokes that win a hole, and that is only known once it is over.
    first: { name: "First one in", on: { sunk: (f, sim) => f.place === 1 && both(sim, f.id) } },
    cups: { name: "Balls in the cup", on: { sunk: (f, sim) => both(sim, f.id), scored: (f) => f.id } },
    strokes: { name: "Strokes", on: { hit: (f, sim) => sim.state.stage === STAGE.play && f.id } },
    knocks: { name: "Balls bumped", on: { knock: (f) => f.by } },
    helped: { name: "Helped somebody in", about: "Your knock put their ball in the cup", on: { sunk: (f) => f.by !== f.id && f.by, scored: (f) => f.by !== f.id && f.by } },
    pots: { name: "Jackpots won", on: { scored: (f) => f.kind === 2 && f.id } },
    pot: { name: "Biggest jackpot", unit: " points", highest: true, on: { scored: (f) => f.kind === 2 && { [f.id]: f.points } } },
    tricks: { name: "Power-ups used on others", on: { power: (f) => !!f.to && f.to !== f.id && f.id } },
  },
});

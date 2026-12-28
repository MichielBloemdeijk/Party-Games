import { defineStats } from "../../core/shared/stats.ts";
import type { Fx, Note } from "./schema.ts";
import type { FlareSim } from "./sim.ts";

/** The player behind an owner number. While somebody is away this is their stand-in, for whom nothing counts. */
const who = (sim: FlareSim, owner: number) => sim.state.seats[owner - 1];

/** What the leaderboards count. */
export default defineStats<FlareSim, Fx | Note>({
  ko: { name: "Capitals taken", out: "Capitals lost", on: { fall: (f) => f } },
  list: {
    systems: { name: "Systems taken", about: "From another empire", on: { take: (f, sim) => who(sim, f.by) } },
    share: { name: "Largest empire", about: "Percent of the galaxy at the end of a match", unit: "%", highest: true, result: (me) => me.score },
    gates: { name: "Taken by hypergate", on: { gate: (f, sim) => who(sim, f.by) } },
    bounced: { name: "Fleets sent back", on: { bounce: (f, sim) => who(sim, f.by) } },
    broke: { name: "Bankruptcies", on: { broke: (f) => f.id } },
  },
});

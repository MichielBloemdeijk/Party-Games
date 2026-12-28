import { defineStats } from "../../core/shared/stats.ts";
import { BLOCKS, CELL } from "./cave.ts";
import type { Fx, Note } from "./schema.ts";
import type { BreachSim } from "./sim.ts";

// These names are the same in every skin.
/** What the leaderboards count. */
export default defineStats<BreachSim, Fx | Note>({
  ko: { name: "Knockouts", out: "Times knocked out", on: { ko: (f) => f } },
  list: {
    cores: { name: "Cores broken", about: "Or eggs, or rockets", on: { broke: (f) => f.id } },
    // Breaking what others built is no digging.
    dug: { name: "Blocks dug", on: { gone: (f) => !!BLOCKS[f.was] && f.id } },
    chests: { name: "Treasure opened", on: { gone: (f) => f.was === CELL.CHEST && f.id } },
    built: { name: "Things built", on: { build: (f) => f.id } },
    pushed: {
      name: "Pushed into a hazard", about: "Somebody else, into lava, freezing water or plasma",
      on: { sank: (f, sim) => { const by = sim.state.players.get(f.by), p = sim.state.players.get(f.id); return by && p && !p.bot && !sim.sameTeam(by, p) && f.by; } },
    },
    sank: { name: "Walked into a hazard", about: "Lava, freezing water or plasma, all by yourself", on: { sank: (f) => !f.by && f.id } },
    own: { name: "Blown up by yourself", on: { ko: (f) => f.by === f.id && f.id } },
  },
});

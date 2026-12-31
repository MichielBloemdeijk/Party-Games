import { defineStats } from "../../core/shared/stats.ts";
import type { Fx } from "./schema.ts";
import type { PaintSim } from "./sim.ts";
import { HELPERS } from "./streaks.ts";

/** The player who hit an enemy that is not a bot. */
function foe(f: { id: string; by: string }, sim: PaintSim) {
  const by = sim.state.players.get(f.by), p = sim.state.players.get(f.id);
  return by && p && !p.bot && !sim.sameTeam(by, p) ? by : undefined;
}

/** What the leaderboards count. */
export default defineStats<PaintSim, Fx>({
  matchTable: true,
  ko: { name: "Splats", out: "Times splatted", on: { out: (f) => f } },
  list: {
    heads: { name: "Headshots", about: "Hits on the head of somebody, not of a bot", on: { hit: (f, sim) => f.head && foe(f, sim) && f.by } },
    far: {
      name: "Longest splat", unit: " m", highest: true,
      on: { out: (f, sim) => { const by = foe(f, sim); return by?.alive && f.w && !HELPERS.has(f.w) && { [f.by]: Math.hypot(by.x - f.x, by.y - f.y) }; } },
    },
    sentry: { name: "Splats by Sentry", on: { out: (f, sim) => f.w === "sentry" && foe(f, sim) && f.by } },
    called: { name: "Rewards called in", on: { called: (f) => f.id } },
    nukes: { name: "Nukes", on: { nuke: (f) => f.id } },
    own: { name: "Splatted yourself", on: { out: (f) => f.by === f.id && f.id } },
  },
});

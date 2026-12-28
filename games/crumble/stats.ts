import type { Memo } from "../../core/shared/achievements.ts";
import { defineStats } from "../../core/shared/stats.ts";
import type { Fx } from "./schema.ts";
import type { Sim } from "./sim.ts";

const person = (sim: Sim, id: string) => sim.state.players.get(id)?.bot === false;
/** Remembers what hit somebody last. */
const lastHit = (f: Extract<Fx, { k: "hit" }>, sim: Sim, memo: Memo) => { memo.set(f.id, { by: f.by, src: f.src, at: sim.time }); };
/** Rammed off the edge, or out of health, by an enemy. */
function rammed(f: { id: string; by: string }, sim: Sim, memo: Memo) {
  const hit = memo.get(f.id), from = sim.state.players.get(f.by), p = sim.state.players.get(f.id);
  return hit?.src === "dash" && hit.by === f.by && from && p && person(sim, f.id) && !sim.sameTeam(from, p) && f.by;
}

/** What the leaderboards count. */
export default defineStats<Sim, Fx>({
  ko: { name: "Knockouts", out: "Times knocked out", on: { fall: (f) => f, down: (f) => f } },
  list: {
    rams: { name: "Dash knockouts", about: "Rammed somebody out. Only people count", on: { hit: lastHit, fall: rammed, down: rammed } },
    own: {
      name: "Blown up by yourself",
      on: { hit: lastHit, down: (f) => f.by === f.id && f.id, fall: (f, sim, memo) => { const hit = memo.get(f.id); return !f.by && hit?.by === f.id && sim.time - hit.at < 2 && f.id; } },
    },
    // Without anybody else to blame.
    slips: { name: "Just fell off", about: "Nobody pushed you, not even your own bomb", on: { hit: lastHit, fall: (f, sim, memo) => !f.by && !(sim.time - (memo.get(f.id)?.at ?? -9) < 2) && f.id } },
    boos: { name: "People scared as a ghost", on: { boo: (f, sim) => ({ [f.id]: f.to.filter((id) => person(sim, id)).length }) } },
    dashes: { name: "Dashes", on: { dash: (f) => f.id } },
  },
});

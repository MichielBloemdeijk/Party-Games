import type { Memo } from "../../core/shared/achievements.ts";
import { defineStats } from "../../core/shared/stats.ts";
import achievements from "./achievements.ts";
import type { Fx, Note } from "./schema.ts";
import type { ElasticSim } from "./sim.ts";

const person = (sim: ElasticSim, id: string) => sim.state.players.get(id)?.bot === false;
const people = (sim: ElasticSim, id: string) => [id, ...sim.bands.mates(id).map(([other]) => other)].filter((p) => person(sim, p));

/**
 * Who gets the point for `id`, who falls. A band is held by everybody on it, so partners take turns: the one with the fewest points is next.
 * Then two pairs that knock each other off equally often all have as many points as falls.
 */
function turn(sim: ElasticSim, id: string, memo: Memo): string {
  const by = sim.bands.blame(id), had = (p: string): number => memo.get(p) ?? 0;
  const all = by ? people(sim, by) : [];
  if (!all.length) return by;
  const next = all.reduce((a, b) => (had(b) < had(a) ? b : a));
  // Falling bots are worth nothing, so they are no turn either.
  if (person(sim, id)) memo.set(next, had(next) + 1);
  return next;
}

/** What the leaderboards count. */
export default defineStats<ElasticSim, Fx | Note>({
  ko: { name: "People knocked off", out: "Times knocked off", on: { fall: (f, sim, memo) => ({ id: f.id, by: turn(sim, f.id, memo) }) } },
  list: {
    groups: {
      name: "Groups knocked off", about: "Together with your partners. A group of only bots does not count",
      on: { out: (f, sim) => !!f.by && people(sim, f.id).length > 0 && people(sim, f.by) },
    },
    saves: { name: "Partners saved", about: "Yanked back from over the edge", on: { save: (f) => ({ [f.id]: f.who.length }) } },
    bowled: { name: "People bowled over", about: "By a partner that you yanked", on: { bowl: (f, sim) => person(sim, f.to) && f.id } },
    // The same as what the achievements look for.
    oops: { name: "Partners yanked off", about: "They fell within a second", on: achievements.oops.on },
    alone: { name: "Fell all by yourselves", about: "Nobody touched you or your partners", on: achievements.ourselves.on },
    yanks: { name: "Yanks", on: { yank: (f) => f.id } },
  },
});

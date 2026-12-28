import { defineAchievements } from "../../core/shared/achievements.ts";
import type { Fx } from "./schema.ts";
import type { RaceSim } from "./sim.ts";

/** How many cars are in this race? */
const cars = (sim: RaceSim) => sim.ranks.list.length;
/** Cars you can win against without trying don't count, or a race alone would do. */
const real = (sim: RaceSim) => cars(sim) >= 4;

export default defineAchievements<RaceSim, Fx>({
  nose: {
    name: "By a nose", about: "Win a race by 5 hundredths of a second or less",
    on: { finish: (f, _sim, memo) => { if (f.n === 1) { memo.set("id", f.id); memo.set("t", f.t); } else if (f.n === 2) return f.t - memo.get("t") <= 0.05 && memo.get("id"); } },
  },
  jump: { name: "Caught red-handed", about: "Boost before the lights go out", on: { start: (f) => f.t < 0 && f.id } },
  cat: { name: "Too much coffee", about: "Boost within a tenth of a second after the lights go out", on: { start: (f) => f.t > 0 && f.t <= 0.1 && f.id } },
  sender: { name: "Return to sender", about: "Drive into your own cone", on: { hit: (f) => f.item === "cone" && f.by === f.id && f.id } },
  parked: { name: "No parking here", about: "Stop a Toy Car that is after you with a cone", on: { stopped: (f) => f.id } },
  soft: { name: "Marshmallow", about: "Let your Airbag take the hit 3 times in one match", on: { saved: (f, _sim, memo) => { memo.set(f.id, (memo.get(f.id) ?? 0) + 1); return memo.get(f.id) === 3 && f.id; } } },
  last: {
    name: "Saved the best for last", about: "Be last when the last lap begins, and still reach the podium, with 5 or more cars", spoiledBy: ["world.catchUp"],
    on: { last: (_f, sim, memo) => { memo.set("last", cars(sim) > 4 ? sim.ranks.list.at(-1) : ""); }, finish: (f, _sim, memo) => f.n <= 3 && memo.get("last") === f.id && f.id },
  },
  bottle: {
    name: "I had one job", about: "Begin the last lap first, and finish behind the podium",
    on: { last: (f, _sim, memo) => { memo.set("first", f.id); }, finish: (f, _sim, memo) => f.n > 3 && memo.get("first") === f.id && f.id },
  },
  clean: {
    name: "Careful, it's a rental", about: "Win a race without touching a wall or getting hit, against 3 or more",
    on: { go: (_f, _sim, memo) => { memo.clear(); }, wall: (f, _sim, memo) => { memo.set(f.id, 1); }, hit: (f, _sim, memo) => { memo.set(f.id, 1); }, finish: (f, sim, memo) => f.n === 1 && real(sim) && !memo.has(f.id) && f.id },
  },
  personal: {
    name: "Nothing personal", about: "Send the Safety Car, and win that race",
    on: { go: (_f, _sim, memo) => { memo.clear(); }, safety: (f, _sim, memo) => { memo.set(f.by, 1); }, finish: (f, _sim, memo) => f.n === 1 && memo.has(f.id) && f.id },
  },
  fumes: { name: "Range anxiety", about: "Reach the finish with an empty battery", on: { finish: (f, sim) => (sim.state.players.get(f.id)?.power ?? 99) < 2 && f.id } },
  sweep: {
    name: "Leave some for us", about: "Win every race of a Grand Prix, against 3 or more",
    on: { finish: (f, sim, memo) => { if (f.n > 1 || sim.state.races < 3 || !real(sim)) return; memo.set(f.id, (memo.get(f.id) ?? 0) + 1); return memo.get(f.id) === sim.state.races && f.id; } },
  },
  pink: { name: "Pink is my colour", about: "Get pink sparks 100 times", goal: 100, spoiledBy: ["drive.stage3"], on: { drift: (f) => f.n === 3 && f.id } },
});

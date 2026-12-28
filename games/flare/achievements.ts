import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import type { Fx, Note } from "./schema.ts";
import type { FlareSim } from "./sim.ts";

/** The player behind an owner number. While somebody is away this is their stand-in, who earns nothing for them. */
const who = (sim: FlareSim, owner: number) => sim.state.seats[owner - 1];
/** Stays the same when a stand-in takes over, so use it for what an empire did. */
const seat = (sim: FlareSim, id: string) => sim.state.seats.indexOf(id);
const count = (memo: Memo, key: string) => { const n = (memo.get(key) ?? 0) + 1; memo.set(key, n); return n; };

export default defineAchievements<FlareSim, Fx | Note>({
  broke: { name: "Creative accounting", about: "Go bankrupt and lose all your fleets", on: { broke: (f) => f.id } },
  bounce: {
    name: "Knock knock", about: "Have 25 of your fleets sent back in one match",
    on: { bounce: (f, sim, memo) => { const id = who(sim, f.by); return count(memo, id) >= 25 && id; } },
  },
  moving: {
    name: "Moving day", about: "Lose your Capital 4 times in one match, and still be there",
    on: { fall: (f, _sim, memo) => !f.out && count(memo, f.id) >= 4 && f.id },
  },
  lights: {
    name: "Last one out, lights off", about: "Win because the galaxy ends", spoiledBy: ["modes.finalRound"],
    on: { end: (_f, sim, memo) => { memo.set("end", sim.state.serial); } },
    // The next planning has just begun. If it was a draw, the match goes on in another galaxy.
    result: (me, _all, sim, memo) => me.place === 1 && memo.get("end") === sim.state.serial - 1,
  },
  double: {
    name: "Double booking", about: "Take 2 Capitals in the same round",
    on: { fall: (f, sim, memo) => count(memo, `${f.by} ${sim.state.serial}`) >= 2 && f.by },
  },
  tourist: { name: "Tourist", about: "Be out of the galaxy within 15 rounds", on: { fall: (f, sim) => f.out && sim.state.round <= 15 && f.id } },
  revenge: {
    name: "Return to sender", about: "Take the Capital of somebody who took yours",
    on: {
      fall: (f, sim, memo) => {
        const now = sim.state.serial, lost = `${f.id} to ${seat(sim, f.by)}`;
        if (!memo.has(lost)) memo.set(lost, now);
        // Two Capitals that fall together are no revenge.
        return memo.get(`${f.by} to ${seat(sim, f.id)}`) < now && f.by;
      },
    },
  },
  comeback: {
    name: "The comeback", about: "Win after losing your Capital, without a team",
    on: { fall: (f, _sim, memo) => { memo.set(f.id, true); } },
    result: (me, all, _sim, memo) => me.place === 1 && !all.teams && memo.has(me.id),
  },
  kind: {
    name: "Good neighbour", about: "Win without ever taking a Capital, without a team", spoiledBy: ["modes.finalRound", "modes.dominion", "modes.koTarget", "modes.timeLimit"],
    on: { fall: (f, sim, memo) => { memo.set(`${seat(sim, f.by)}`, true); } },
    result: (me, all, sim, memo) => me.place === 1 && !all.teams && !memo.has(`${seat(sim, me.id)}`),
  },
  gate: {
    name: "Back door", about: "Take somebody's system through a hypergate", spoiledBy: ["world.gateCost", "world.gateUpkeep"],
    on: { gate: (f, sim) => who(sim, f.by) },
  },
});

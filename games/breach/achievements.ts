import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import { BLOCKS, CELL } from "./cave.ts";
import type { Fx, Note } from "./schema.ts";
import type { BreachSim } from "./sim.ts";

/** How often somebody did this in this round, now included. */
function again(id: string, sim: BreachSim, memo: Memo): number {
  // Every round has a new cave.
  if (memo.get("cave") !== sim.cave) { memo.clear(); memo.set("cave", sim.cave); }
  const n = (memo.get(id) ?? 0) + 1;
  memo.set(id, n);
  return n;
}
/** Are these two in different clans? */
function foes(sim: BreachSim, a: string, b: string): boolean {
  const p = sim.state.players.get(a), o = sim.state.players.get(b);
  return !!p && !!o && !sim.sameTeam(p, o);
}
/** The last one of a clan that can't come back. */
function alone(sim: BreachSim, id: string): boolean {
  const p = sim.state.players.get(id);
  return !!p?.alive && !(sim.state.cores[p.team] > 0) && [...sim.state.players.values()].every((o) => o === p || o.team !== p.team || !o.inGame || !o.alive);
}

// These texts are the same in every skin, so they name what something is called in each of them.
export default defineAchievements<BreachSim, Fx | Note>({
  core: { name: "Housewarming", about: "Break the core, egg or rocket of another team", spoiledBy: ["world.coreHealth"], on: { broke: (f) => f.id } },
  alone: {
    name: "Outnumbered", about: "Take out 2 as the last of your team, with no way to come back",
    on: { ko: (f, sim, memo) => foes(sim, f.by, f.id) && alone(sim, f.by) && again(f.by, sim, memo) === 2 && f.by },
  },
  push: {
    name: "Not a swimmer", about: "Let lava, freezing water or plasma finish what you started", spoiledBy: ["world.hazardDamage", "world.swingKnock", "world.bombKnock"],
    on: { sank: (f, sim) => foes(sim, f.by, f.id) && f.by },
  },
  fuse: { name: "Short fuse", about: "Blow yourself up", on: { ko: (f) => f.by === f.id && f.id } },
  builder: {
    name: "Interior designer", about: "Build 15 things in one round", spoiledBy: ["goods.wood", "goods.stone"],
    on: { build: (f, sim, memo) => again(f.id, sim, memo) === 15 && f.id },
  },
  chest: { name: "Finders first", about: "Open treasure or supplies from outside the land of any team", on: { gone: (f) => f.was === CELL.CHEST && f.id } },
  lava: { name: "Testing the water", about: "Go down in lava, freezing water or plasma, all by yourself", on: { sank: (f) => !f.by && f.id } },
  // Breaking what others built is no digging.
  dig: { name: "Can you dig it?", about: "Dig through 2,000 blocks", goal: 2000, spoiledBy: ["blocks.health", "world.swingTime"], on: { gone: (f) => !!BLOCKS[f.was] && f.id } },
});

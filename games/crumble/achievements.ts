import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import type { Fx } from "./schema.ts";
import type { Sim } from "./sim.ts";

/** Somebody went down. Did they do the same to the other one, less than a second ago? */
function both(f: { id: string; by: string }, sim: Sim, memo: Memo) {
  if (!f.by || f.by === f.id) return;
  memo.set(`${f.id} by ${f.by}`, sim.time);
  return sim.time - (memo.get(`${f.by} by ${f.id}`) ?? -9) < 1 && [f.id, f.by];
}

export default defineAchievements<Sim, Fx>({
  leap: {
    name: "Look before you leap", about: "Dash off the edge, with nobody else to blame",
    on: {
      dash: (f, sim, memo) => { memo.set(f.id, sim.time); },
      fall: (f, sim, memo) => !f.by && sim.time - (memo.get(f.id) ?? -9) < 1.5 && f.id,
    },
  },
  together: { name: "If I go, you go", about: "Knock each other out within a second", on: { fall: both, down: both } },
  ghost: {
    name: "Ghost story", about: "As a ghost, scare somebody who then falls off without any help", spoiledBy: ["world.ghostPush", "world.ghostRange", "world.ghostCooldown", "world.ghostRest"],
    on: {
      boo: (f, sim, memo) => { for (const id of f.to) memo.set(id, { by: f.id, at: sim.time }); },
      fall: (f, sim, memo) => { const boo = memo.get(f.id); return !f.by && boo && sim.time - boo.at < 2 && boo.by; },
    },
  },
  gravity: { name: "Gravity checks out", about: "Fall off 100 times", goal: 100, on: { fall: (f) => f.id } },
});

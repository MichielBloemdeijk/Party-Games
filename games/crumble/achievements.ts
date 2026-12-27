import { defineAchievements, type Memo } from "../../core/shared/achievements.ts";
import type { PlayerResult } from "../../core/shared/result.ts";
import type { Fx } from "./schema.ts";
import type { Sim } from "./sim.ts";

/** Somebody went down. Did they do the same to the other one, less than a second ago? */
function both(f: { id: string; by: string }, sim: Sim, memo: Memo) {
  if (!f.by || f.by === f.id) return;
  memo.set(`${f.id} by ${f.by}`, sim.time);
  return sim.time - (memo.get(`${f.by} by ${f.id}`) ?? -9) < 1 && [f.id, f.by];
}
/** Somebody was knocked out by an enemy. Teammates can do it too when friendly fire is on, but that earns nothing. */
function byEnemy(f: { id: string; by: string }, sim: Sim): boolean {
  const from = sim.state.players.get(f.by), p = sim.state.players.get(f.id);
  return !!from && !!p && !sim.sameTeam(from, p);
}
/** The fourth knockout within 5 seconds. */
function strike(f: { id: string; by: string }, sim: Sim, memo: Memo) {
  if (!byEnemy(f, sim)) return;
  const last: number[] = [...(memo.get(f.by) ?? []), sim.time].slice(-4);
  memo.set(f.by, last);
  return last.length === 4 && sim.time - last[0] < 5 && f.by;
}
/** Knocked out by the same enemy for the fifth time. Getting them back starts the count again. */
function grudge(f: { id: string; by: string }, sim: Sim, memo: Memo) {
  if (!byEnemy(f, sim)) return;
  const key = `${f.id} by ${f.by}`, times = (memo.get(key) ?? 0) + 1;
  memo.set(key, times);
  memo.delete(`${f.by} by ${f.id}`);
  return times === 5 && f.id;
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
  // Not for running out of health: in the modes with health that happens to everybody all the time.
  ownBomb: {
    name: "That was mine", about: "Blow yourself off the edge",
    on: {
      hit: (f, sim, memo) => { if (f.by === f.id) memo.set(f.id, sim.time); },
      fall: (f, sim, memo) => !f.by && sim.time - (memo.get(f.id) ?? -9) < 2 && f.id,
    },
  },
  bumper: {
    name: "Bumper car", about: "Ram 3 people off the edge in one match", spoiledBy: ["classes.dashKnock"],
    on: {
      // Only the last hit counts.
      hit: (f, _sim, memo) => { memo.set(`hit ${f.id}`, f.src === "dash" ? f.by : ""); },
      fall: (f, sim, memo) => {
        if (memo.get(`hit ${f.id}`) !== f.by || !byEnemy(f, sim)) return;
        const times = (memo.get(f.by) ?? 0) + 1;
        memo.set(f.by, times);
        return times === 3 && f.by;
      },
    },
  },
  strike: { name: "Strike!", about: "Get 4 knockouts within 5 seconds", on: { fall: strike, down: strike } },
  personal: { name: "It's personal", about: "Get knocked out 5 times by somebody before you get them back", on: { fall: grudge, down: grudge } },
  therapy: {
    name: "Group therapy", about: "As a ghost, scare 2 people with one boo, or 3 in a mode with health", spoiledBy: ["world.ghostRange", "world.ghostCooldown"],
    // Between walls people stand much closer together.
    on: { boo: (f, sim) => f.to.length >= (sim.mode.health > 0 ? 3 : 2) && f.id },
  },
  // In a team you could do this by hiding while the others fight.
  teflon: {
    name: "Teflon", about: "Win a match without a team, and never go down", spoiledBy: ["modes.winsNeeded", "modes.koTarget", "modes.timeLimit"],
    result: (me, all) => !all.teams && me.place === 1 && me.falls === 0,
  },
  close: {
    name: "So close", about: "Lose by one point, in a mode where knockouts win", spoiledBy: ["modes.koTarget", "modes.timeLimit"],
    result: (me, all, sim) => {
      if (sim.mode.winBy !== "kos" || me.place === 1) return false;
      const score = (of: PlayerResult) => all.players.filter((p) => (all.teams ? p.team === of.team : p === of)).reduce((n, p) => n + p.score, 0);
      return score(all.players.find((p) => p.place === 1)!) - score(me) === 1;
    },
  },
});

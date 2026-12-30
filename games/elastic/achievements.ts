import { defineAchievements } from "../../core/shared/achievements.ts";
import { CREDIT } from "./bands.ts";
import type { Fx, Note } from "./schema.ts";
import type { ElasticSim } from "./sim.ts";

const groupOf = (sim: ElasticSim, id: string): string[] => [id, ...sim.bands.mates(id).map(([other]) => other)];

export default defineAchievements<ElasticSim, Fx | Note>({
  oops: {
    name: "Oops, sorry", about: "Yank your partner, who then falls within a second",
    on: {
      yank: (f, sim, memo) => { for (const id of f.to) memo.set(id, { by: f.id, at: sim.time }); },
      // Somebody who was over the edge already is not your fault.
      attempt: (f, _, memo) => { for (const id of f.who) memo.delete(id); },
      fall: (f, sim, memo) => { const yank = memo.get(f.id); return yank && sim.time - yank.at < 1 && yank.by; },
    },
  },
  dry: {
    name: "Dry feet", about: "Play a whole match without falling, and win", spoiledBy: ["modes.timeLimit", "modes.koTarget"],
    on: {
      fall: (f, _, memo) => { memo.set(f.id, true); },
      // Leaving while you dangle would be too easy.
      swap: (f, _, memo) => { memo.set(f.id, true); },
    },
    result: (me, _, __, memo) => me.place === 1 && !memo.has(me.id),
  },
  bowling: {
    name: "Bowling night", about: "Bowl over 5 people with one yank", spoiledBy: ["world.playerRadius", "modes.bandLength"],
    on: {
      yank: (f, _, memo) => { memo.set(f.id, new Set()); },
      bowl: (f, _, memo) => { const hit = memo.get(f.id)?.add(f.to); return hit?.size === 5 && f.id; },
    },
  },
  cleaning: {
    name: "Spring cleaning", about: "Knock off 6 pairs or trios in one match, together with your partners", spoiledBy: ["modes.timeLimit"],
    // A sweep is by the whole group, but `by` is only one of them.
    on: {
      out: (f, sim, memo) => {
        if (!f.by) return;
        const all = groupOf(sim, f.by);
        for (const id of all) memo.set(id, (memo.get(id) ?? 0) + 1);
        return all.filter((id) => memo.get(id) === 6);
      },
    },
  },
  ourselves: {
    name: "We did this ourselves", about: "Fall with your partners, while nobody touched you",
    // `by` is also empty when whoever hit you has left.
    on: {
      out: (f, sim) => {
        const all = groupOf(sim, f.id), alone = (id: string) => sim.time - sim.meta.get(id)!.lastHitAt >= sim.mode.hangTime + CREDIT;
        return !f.by && all.every(alone) && all;
      },
    },
  },
  lifeline: { name: "Lifeline", about: "Yank a partner back from over the edge 100 times", goal: 100, on: { save: (f) => f.id } },
});

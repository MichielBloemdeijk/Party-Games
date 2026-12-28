import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { cmdOf, newBrain, type Brain } from "./bots.ts";
import type { PartySim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. The arenas are round and made by the rules, so there is only their size. */
export const players = { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 }, dan: { name: "Dan", color: 3 } };
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, l]) => [id, { size: l.size }])),
  reference: { mode: "rocket", level: "normal", seconds: 40, seed: 5, players },
  autopilot(sim: PartySim, rng) {
    const brains = new Map<string, Brain>();
    return (id) => {
      const p = sim.state.players.get(id)!;
      let b = brains.get(id);
      if (!b) brains.set(id, (b = newBrain()));
      b.mx = b.my = 0; b.a = b.b = false;
      if (sim.state.phase === "playing" && p.alive) borrow(sim, rng, () => sim.mini.bot(id, p, b, 0.7));
      return cmdOf(b);
    };
  },
} satisfies PortDef<Content>;

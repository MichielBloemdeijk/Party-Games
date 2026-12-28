import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { newBrain, think, type Brain } from "./bots.ts";
import type { WalkSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. The road is made by the rules from the seed, see road.ts. */
export const players = { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 }, dan: { name: "Dan", color: 3 } };
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, l]) => [id, { moments: l.moments, plants: l.plants }])),
  reference: { mode: "dash", level: "heath", seconds: 80, seed: 5, players },
  autopilot(sim: WalkSim, rng) {
    const brains = new Map<string, Brain>();
    return (id) => {
      const p = sim.state.players.get(id)!;
      let b = brains.get(id);
      if (!b) brains.set(id, (b = newBrain(rng)));
      b.mx = b.my = 0; b.a = b.b = b.c = false;
      if (sim.state.phase === "playing") borrow(sim, rng, () => think(sim, id, p, b, 0.7));
      return { mx: b.mx, my: b.my, a: b.a, b: b.b, c: b.c };
    };
  },
} satisfies PortDef<Content>;

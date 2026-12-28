import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { newBrain, think, type Brain } from "./bots.ts";
import { sizeFor, type BusSim } from "./sim.ts";
import type { Content } from "./spec.ts";

const players = { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 }, dan: { name: "Dan", color: 3 } };
/** For other engines. See docs/porting.md. The road is only something to look at, see client/road.ts. */
export default {
  levels: (content) => Object.fromEntries(Object.keys(content.levels).map((id) => [id, { small: sizeFor(2, 9), normal: sizeFor(6, 9), long: sizeFor(12, 9) }])),
  // One ride, the pause, and the start of a ride with a twist.
  reference: { mode: "night", level: "heath", seconds: 95, seed: 5, players },
  autopilot(sim: BusSim, rng) {
    const brains = new Map<string, Brain>();
    return (id) => {
      const p = sim.state.players.get(id)!;
      let b = brains.get(id);
      if (!b) brains.set(id, (b = newBrain(rng)));
      if (sim.state.phase === "playing") borrow(sim, rng, () => think(sim, id, p, b, 0.75));
      return { mx: b.mx, my: b.my, a: b.a, b: b.b };
    };
  },
} satisfies PortDef<Content>;

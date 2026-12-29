import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { UNIT, fieldOf } from "./level.ts";
import type { PaintSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, level]) => {
    const { hx, hy, solids } = fieldOf(level);
    return [id, { unit: UNIT, hx, hy, solids }];
  })),
  reference: { mode: "splatrace", level: "killhouse", seconds: 25, seed: 12, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 } } },
  autopilot(sim: PaintSim, rng) {
    const brains = new Map<string, Brain>();
    return (id, dt) => {
      const p = sim.state.players.get(id)!;
      if (!brains.has(id) || !p.alive) brains.set(id, newBrain());
      const mode = sim.state.botMode;
      sim.state.botMode = "fight";
      const cmd = borrow(sim, rng, () => botThink(sim, id, p, brains.get(id)!, dt));
      sim.state.botMode = mode;
      return cmd;
    };
  },
} satisfies PortDef<Content>;

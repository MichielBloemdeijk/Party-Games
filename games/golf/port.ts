import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { Brain } from "./bots.ts";
import { holeFrom } from "./course.ts";
import { IDLE } from "./schema.ts";
import type { GolfSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, level]) => [id, level.holes.split(",").map((h) => { const { errors: _, far: _f, ...hole } = holeFrom(content.holes[h]?.map ?? ""); return hole; })])),
  reference: { mode: "rush", level: "garden", seconds: 40, seed: 7, players: { ann: { name: "Ann" }, bob: { name: "Bob" }, cat: { name: "Cat" }, dan: { name: "Dan" } } },
  autopilot: (sim: GolfSim, rng) => {
    const brains = new Map<string, Brain>(), hitting = new Set<string>();
    return (id, dt) => {
      const p = sim.state.players.get(id);
      if (!p) return null;
      if (!brains.has(id)) brains.set(id, new Brain(rng()));
      const c = sim.frozen ? IDLE : borrow(sim, rng, () => brains.get(id)!.think(sim, p, dt));
      if (c.hit || c.use) { hitting.add(id); return { ...c }; }
      // An input is held, so let go once.
      return hitting.delete(id) ? { ...IDLE } : null;
    };
  },
} satisfies PortDef<Content>;

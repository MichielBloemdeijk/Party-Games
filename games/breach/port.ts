import type { PortDef } from "../../core/shared/reference.ts";
import { borrow } from "../../core/shared/reference.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { buildCave } from "./cave.ts";
import type { BreachSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  // Every round digs a new mountain. This is the one that the seed 1 gives.
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, level]) => {
    const { w, h, cells, land } = buildCave(level, rngFrom(1));
    return [id, { w, h, cells: [...cells], land: [...land] }];
  })),
  reference: { mode: "quick", level: "mountain", seconds: 125, seed: 7, players: { ann: { name: "Ann", team: 1 }, bob: { name: "Bob", team: 2 }, cat: { name: "Cat", team: 1 } } },
  autopilot: (sim: BreachSim, rng) => {
    const brains = new Map<string, Brain>(), before = new Map<string, string>(), about = (v: number) => Math.round(v * 20) / 20;
    return (id, dt) => {
      const p = sim.state.players.get(id);
      if (!p) return null;
      if (!brains.has(id)) brains.set(id, newBrain(rng));
      // Rounded, and only when something changed, to keep the recording small.
      const c = borrow(sim, rng, () => botThink(sim, id, p, brains.get(id)!, dt)), input = { ...c, mx: about(c.mx), my: about(c.my), aim: about(c.aim), dist: about(c.dist) }, text = JSON.stringify(input);
      if (before.get(id) === text) return null;
      before.set(id, text);
      return input;
    };
  },
} satisfies PortDef<Content>;

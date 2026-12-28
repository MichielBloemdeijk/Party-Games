import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { botThink } from "./bots.ts";
import { buildPlace, packPlace } from "./place.ts";
import type { HeistSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. Buildings are made by the rules and sent along in the state, so here is one example of each. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, l]) => [id, JSON.parse(packPlace(buildPlace(l, rngFrom(1), 2, (kind) => content.loot[kind])))])),
  reference: { mode: "job", level: "villa", seconds: 172, seed: 4, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 }, dan: { name: "Dan", color: 3 } } },
  autopilot(sim: HeistSim, rng) {
    return (id, dt) => {
      if (!sim.running) return null;
      const c = borrow(sim, rng, () => botThink(sim, id, sim.state.players.get(id)!, sim.meta.get(id)!.brain, dt)), round = (v: number) => Math.round(v * 100) / 100;
      return { mx: round(c.mx), my: round(c.my), a: c.a, b: c.b, c: c.c };
    };
  },
} satisfies PortDef<Content>;

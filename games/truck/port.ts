import { borrow, type PortDef } from "../../core/shared/reference.ts";
import { botThink } from "./bots.ts";
import { Country } from "./country.ts";
import type { TruckSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** For other engines. See docs/porting.md. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, l]) => { const C = new Country(l.map); return [id, { w: C.w, d: C.d, nodes: C.nodes, roads: C.roads, depots: C.depots, boxes: C.boxes }]; })),
  reference: { mode: "evening", level: "pudding", seconds: 300, seed: 4, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 }, dan: { name: "Dan", color: 3 }, eve: { name: "Eve", color: 4 } } },
  autopilot(sim: TruckSim, rng) {
    return (id, dt) => {
      if (sim.state.phase !== "playing") return null;
      const c = borrow(sim, rng, () => botThink(sim, id, sim.state.players.get(id)!, sim.meta.get(id)!.brain, dt)), round = (v: number) => Math.round(v * 100) / 100;
      return { ...c, steer: round(c.steer), gas: round(c.gas) };
    };
  },
} satisfies PortDef<Content>;

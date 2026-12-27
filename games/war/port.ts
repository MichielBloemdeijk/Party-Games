import type { PortDef } from "../../core/shared/reference.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { buildMap } from "./map.ts";
import type { WarSim } from "./sim.ts";
import type { Order } from "./schema.ts";
import type { Content } from "./spec.ts";

/** What somebody does who taps quickly and without much thought. */
export function autoOrder(sim: WarSim, id: string, rng: () => number): Order | null {
  const war = sim.war, side = war?.sideOf(id) ?? -1;
  if (!war || side < 0) return null;
  const s = war.state, any = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  if (s.writer === id && s.cards.length) return { k: "law", law: any(s.cards), title: `The rule of ${id}` };
  if (sim.stage === "choose" && rng() < 0.2) return { k: "escort", planet: any(war.reach(side)) };
  if (sim.stage === "choose" && !(id in s.choices)) return { k: "choose", planet: any(war.reach(side)) };
  if (sim.stage === "choose") return !sim.go.has(id) && rng() < 0.1 ? { k: "go" } : null;
  if (sim.stage === "result" || sim.stage === "chapter") return rng() < 0.05 ? { k: "go" } : null;
  if (sim.stage === "twist" && s.chooser === side) return { k: "twist", twist: any(s.offer) };
  if (sim.stage === "finale" && rng() < 0.1) {
    const nodes = sim.front!.state.nodes, mine = nodes.flatMap((n, i) => (n.owner === side ? [i] : [])), from = any(mine);
    if (from !== undefined) return { k: "send", from, to: any(nodes[from].next), share: 0.5 };
  }
  return null;
}

/** For other engines. See docs/porting.md. In a recording no other games run, so luck decides who wins them. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, l]) => [id, { pairs: l.pairs, example: buildMap(6, rngFrom(1)) }])),
  reference: { mode: "evening", level: "alone", seconds: 240, seed: 7, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 }, dan: { name: "Dan", color: 3 } } },
  autopilot: (sim: WarSim, rng) => (id) => autoOrder(sim, id, rng),
} satisfies PortDef<Content>;

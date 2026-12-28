import type { PortDef } from "../../core/shared/reference.ts";
import type { Order } from "./schema.ts";
import type { PartySim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** Somebody who taps quickly and without much thought. */
export function autoOrder(sim: PartySim, id: string, rng: () => number): Order | null {
  if (sim.stage === "vote" && sim.writer === id && sim.cards.length && rng() < 0.3) return { k: "law", law: sim.cards[Math.floor(rng() * sim.cards.length)] };
  if (sim.stage === "vote" && !(id in sim.votes)) return rng() < 0.2 ? { k: "vote", n: Math.floor(rng() * sim.options.length) } : null;
  return sim.stage === "points" && rng() < 0.05 ? { k: "go" } : null;
}
/** For other engines. See docs/porting.md. In a recording no other games run, so luck decides who wins them. */
export default {
  levels: (content) => Object.fromEntries(Object.entries(content.levels).map(([id, l]) => [id, { long: l.long }])),
  reference: { mode: "evening", level: "every", seconds: 200, seed: 7, players: { ann: { name: "Ann", color: 0 }, bob: { name: "Bob", color: 1 }, cat: { name: "Cat", color: 2 }, dan: { name: "Dan", color: 3 } } },
  autopilot: (sim: PartySim, rng) => (id) => autoOrder(sim, id, rng),
} satisfies PortDef<Content>;

import { isBuilt, teamOf } from "./cave.ts";
import type { Player } from "./schema.ts";
import type { BreachSim } from "./sim.ts";
import type { Build } from "./spec.ts";

/**
 * How a clan of bots plays a round together:
 * - raid: only gear, and everybody goes for their core as soon as the wall falls.
 * - fort: turrets and barricades around the core, and dig on behind them. They only go out when most of the others are down. Before the last stand they build again in the middle.
 * - archers: bows first, shoot from a distance, and stay out of reach of swords.
 * - mixed: everybody has their own type, see bots.ts.
 */
export const TACTICS = ["raid", "fort", "archers", "mixed"] as const;
export type Tactic = (typeof TACTICS)[number];
export const pickTactic = (often: number, rng: () => number): Tactic => (rng() < often ? TACTICS[Math.floor(rng() * TACTICS.length)] : "mixed");

/** With people in the clan, its bots don't push through a plan of their own. */
export const tacticOf = (sim: BreachSim, team: number): Tactic => ([...sim.state.players.values()].some((p) => !p.bot && p.inGame && p.team === team) ? "mixed" : sim.tactics[team] ?? "mixed");

/** The fort, in the order in which they build it. Counted from the outer edges, like everything in cave.ts. The barricades close a ring around the core and stand in front of the turrets, which shoot over them. Spikes lie on the way in. */
export const fort = (mid: number): [Build, number, number][] => [
  ["turret", 5, mid - 2], ["turret", 5, mid + 1],
  ["barricade", 5, mid - 1], ["barricade", 5, mid], ["barricade", 6, mid - 2], ["barricade", 6, mid + 1], ["spikes", 6, mid - 1], ["spikes", 6, mid],
  ["barricade", 4, mid - 2], ["barricade", 4, mid + 1], ["barricade", 5, mid - 3], ["barricade", 5, mid + 2], ["barricade", 3, mid - 2], ["barricade", 3, mid + 1], ["barricade", 2, mid - 1], ["barricade", 2, mid],
  ["turret", 2, mid - 2], ["turret", 2, mid + 1],
];

/** Is this a moment to leave home? When we are with two more than they are, or they are all down. Everybody hears who is down, so this is fair to know. */
export function opening(sim: BreachSim, team: number): boolean {
  const all = [...sim.state.players.values()].filter((p) => p.inGame), up = (list: Player[]) => list.filter((p) => p.alive).length, ours = all.filter((p) => p.team === team);
  for (let t = 1; t <= sim.cave.teams; t++) {
    const theirs = all.filter((p) => p.team === t);
    if (t !== team && theirs.length && up(theirs) < theirs.length && up(ours) > up(theirs) && (!up(theirs) || up(ours) >= up(theirs) + 2)) return true;
  }
  return false;
}

/** How many of these a clan has around a place. */
export function countAround(sim: BreachSim, team: number, what: "turret" | "barricade", x: number, y: number, far: number): number {
  const { w } = sim.cave;
  let n = 0;
  sim.known[team].forEach((c, i) => { if (teamOf(c) === team && isBuilt(c, what) && Math.hypot(i % w + 0.5 - x, Math.floor(i / w) + 0.5 - y) <= far) n++; });
  return n;
}

/** What a bot cares about. Most numbers are amounts of energy, or how much more or less something counts. */
export interface Mind {
  /** Taking a system, per energy it earns. */ land: number;
  /** Having systems of your own next to it. */ snug: number;
  /** Unclaimed systems that an enemy could take too. */ claim: number;
  /** Connecting parts of your empire again. */ join: number;
  /** Extra when it belongs to an enemy, per energy. */ hurt: number;
  /** Destroying a fleet, as a share of its price. */ kill: number;
  /** Every other system the enemy loses contact with. */ cut: number;
  /** Taking a Capital. */ core: number;
  /** Taking improvements, per energy. */ loot: number;
  /** Sending more strength than needed. */ waste: number;
  /** Losing a fleet to a stronger one that can reach it, as a share of its price. */ risk: number;
  /** The same for an equal one. */ duel: number;
  /** Your own systems, per energy they earn. */ hold: number;
  /** Your own Capital. */ home: number;
  /** Leaving systems without protection. */ expose: number;
  /** Protecting them with a fleet. */ guard: number;
  /** Protecting them with a shield or fortress. */ wall: number;
  /** Protecting systems near an enemy before anybody attacks, like the towers of good Antiyoy players. 0 = never. */ grid: number;
  /** Per system that you would lose contact with when this one falls: choke points. */ choke: number;
  /** Waiting with that as long as there are unclaimed systems next to you. 1 = until the last one. */ settled: number;
  /** From how many lanes away an enemy counts for that. */ depth: number;
  /** Strength of the new fleet that every neighbour might buy. */ alarm: number;
  /** Joining fleets to beat something. */ merge: number;
  /** Getting one lane closer to the front. */ march: number;
  /** How many lanes further away an enemy may be than unclaimed space, and still be the front. */ settle: number;
  /** The price of a fleet. */ price: number;
  /** Upkeep, in rounds. */ keep: number;
  /** Having one more fleet. */ army: number;
  /** For how many rounds everything has to stay affordable. */ turns: number;
  /** Mining worlds, per energy they earn. */ mine: number;
  /** Building where an enemy can come. */ fear: number;
  /** Hypergates, per lane they save. */ gate: number;
  /** Getting closer to the Capital of an enemy, per system. */ hunt: number;
  // How a bot that plans ahead judges a position.
  /** Systems, per energy they earn. */ vLand: number;
  /** Fleets, as a share of their price. */ vFleet: number;
  /** Energy in stock. */ vEnergy: number;
  /** Energy per round. */ vNet: number;
  /** Systems near an enemy that a shield, fortress or Capital protects. */ vSafe: number;
  /** What the neighbours have. */ vRival: number;
}
/** `nerve` is the chance a bot wants before it fights out a tie of Dreadnoughts, where 0.5 is as good as the other one. */
export type Mood = Mind & { nerve?: number };

/** Found by `npm run bots tune`, not by hand. Tune again after changing the rules. */
export const MINDS = {
  /** Best without looking ahead. */
  quick: {
    grid: 1, choke: 4, settled: 0.5, depth: 2, vSafe: 0, hunt: 0.4, vLand: 7, vFleet: 0.8, vEnergy: 0.8, vNet: 2, vRival: 0.3, land: 13.6, snug: 0.92, claim: 8.24, join: 9.47, hurt: 7.21, kill: 1.26, cut: 2.96, core: 65.3, loot: 4.04, waste: 3.62, risk: 0.411,
    duel: 0.372, hold: 6.37, home: 29.9, expose: 1.19, guard: 0.916, wall: 0.236, alarm: 0.673, merge: 0.529, march: 2.6, settle: 1.45, price: 0.303, keep: 0.619, army: 5.46, turns: 6.94, mine: 12, fear: 8.82, gate: 1.65,
  },
  /** Best when comparing several plans. */
  planner: {
    grid: 0.8, choke: 5, settled: 0.6, depth: 2, vSafe: 0, hunt: 0.162, vLand: 10.7, vFleet: 1.1, vEnergy: 0.492, vNet: 2.65, vRival: 0.234, land: 10.3, snug: 0.508, claim: 7.05, join: 3.6, hurt: 6.79, kill: 2.14, cut: 2.49, core: 137, loot: 2.62, waste: 3.12, risk: 0.0134,
    duel: 0.217, hold: 6.36, home: 3.26, expose: 1.21, guard: 0.931, wall: 0.197, alarm: 0.852, merge: 0.491, march: 1.38, settle: 1.81, price: 0.221, keep: 0.522, army: 1.71, turns: 9.18, mine: 6.55, fear: 6.52, gate: 4.89,
  },
} satisfies Record<string, Mind>;
/** What a bot that plans ahead does differently against a single enemy: attack early, and spend. With more enemies that only helps the others. */
export const BOLD: Partial<Mind> = { hunt: 2, risk: 0, expose: 0.3, hurt: 13.6, turns: 3, price: 0.05, mine: 3.28 };
export type MindId = keyof typeof MINDS;

import type { Brain } from "./bots.ts";
import { CELL, isBuilt, isSafe, teamOf } from "./cave.ts";
import type { Player } from "./schema.ts";
import type { BreachSim } from "./sim.ts";

/**
 * What a good player does besides digging, forging and fighting:
 * - treasure: fetch what lies where the wall was, and stand ready for it.
 * - wait: with several other clans left in the last stand, let those fight first.
 * - cover: put up a barricade where they stand, to break a core from or when they are losing. Archers do it in every fight.
 * - save: keep enough in the pile for the last stand, and build with it there. It is worth nothing after the round.
 * - finish: hit whoever is almost down, and not somebody who can't be hurt yet.
 * - retreat: step back and heal when they are almost down and others of their clan are close.
 * - sneak: with a fort, send one of them to a core that nobody guards.
 */
export const TRICKS = ["treasure", "wait", "cover", "save", "finish", "retreat", "sneak"] as const;
export type Trick = (typeof TRICKS)[number];
/** Does this bot know this trick? Every bot knows other ones, and how many is up to the difficulty. */
export const can = (sim: BreachSim, b: Brain, trick: Trick): boolean => (b.nature * 97 + TRICKS.indexOf(trick) * 0.618) % 1 < sim.bot.tricks;

interface Way { cost: Float64Array }
/** The best place to stay out of a fight between others: far from everybody and from their turrets, and where the cave still stands. */
export function outOfTheWay(sim: BreachSim, p: Player, known: Uint8Array, { cost }: Way, closest: (x: number, y: number) => number): number {
  const { w, h } = sim.cave, guns: [number, number][] = [];
  known.forEach((c, i) => { if (isBuilt(c, "turret") && teamOf(c) !== p.team) guns.push([i % w + 0.5, Math.floor(i / w) + 0.5]); });
  let top = -Infinity, at = -1;
  for (let i = 0; i < known.length; i++) {
    const x = i % w + 0.5, y = Math.floor(i / w) + 0.5;
    if (!(cost[i] < 22) || !isSafe(x, y, w, h, sim.state.safe - 0.1)) continue;
    const like = Math.min(9, closest(x, y)) - (guns.some(([a, c]) => Math.hypot(a - x, c - y) < sim.rules.turretRange + 0.5) ? 5 : 0) - cost[i] * 0.15;
    if (like > top) { top = like; at = i; }
  }
  return at;
}

/** Is there a turret of somebody else close enough to hit them here? */
export function underFire(sim: BreachSim, p: Player, known: Uint8Array): boolean {
  const { w } = sim.cave, far = Math.ceil(sim.rules.turretRange), px = Math.floor(p.x), py = Math.floor(p.y);
  for (let y = -far; y <= far; y++) for (let x = -far; x <= far; x++) {
    const c = known[(py + y) * w + px + x] ?? 0;
    if (isBuilt(c, "turret") && teamOf(c) !== p.team && Math.hypot(x, y) < sim.rules.turretRange) return true;
  }
  return false;
}
/** Do they stand in a barricade of their own? */
export const inCover = (sim: BreachSim, p: Player, known: Uint8Array): boolean => { const c = known[Math.floor(p.y) * sim.cave.w + Math.floor(p.x)]; return isBuilt(c, "barricade") && teamOf(c) === p.team; };
export const onFloor = (sim: BreachSim, p: Player, known: Uint8Array): boolean => known[Math.floor(p.y) * sim.cave.w + Math.floor(p.x)] === CELL.FLOOR;

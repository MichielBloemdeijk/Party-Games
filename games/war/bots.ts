import type { Campaign } from "./campaign.ts";
import type { Building } from "./map.ts";
import { GOALS, IDEAS, type Goal, type Idea } from "./spec.ts";

/** What somebody likes to do. All of them choose with some luck, like people. */
export interface Style { defend: number; leader: number; empty: number; together: number; luck: number; loyal: number; fleets: number; likes: Exclude<Building, ""> }
export const LIKES = ["mine", "fort", "yard", "monument"] as const;
export const STYLES: Record<string, Style> = {
  mixed: { defend: 0, leader: 0.4, empty: 0.4, together: -0.5, luck: 1, loyal: 2, fleets: 0.4, likes: "mine" },
  raider: { defend: -9, leader: 0.4, empty: 0.4, together: -9, luck: 0.5, loyal: 2, fleets: 0.4, likes: "mine" },
  turtle: { defend: 9, leader: 0, empty: 0, together: -9, luck: 0.5, loyal: 2, fleets: 0.4, likes: "mine" },
  hunter: { defend: -0.5, leader: 3, empty: 0, together: 0, luck: 0.5, loyal: 2, fleets: 0.4, likes: "mine" },
  traitor: { defend: 0, leader: 0.4, empty: 0.4, together: -0.5, luck: 1, loyal: -3, fleets: 0.4, likes: "mine" },
};

/** Everything a side decides before the bell. With somebody else in the side, `only` says for whom to choose, and the rest is up to them. */
export function decide(c: Campaign, side: number, style: Style, rng: () => number, only?: (id: string) => boolean): void {
  const s = c.state, x = s.sides[side], lead = c.leader();
  if (x.away || s.phase !== "choose") return;
  const alone = !only || x.people.every(only);
  if (s.rules.economy && alone) spend(c, side, style, rng);
  if (c.has("goals") && s.turn === 1 && alone) { const g = Object.keys(GOALS) as Goal[]; c.setGoal(side, g[Math.floor(rng() * g.length)]); }
  const taken = new Set<number>();
  for (const id of x.people) {
    if (only && !only(id)) continue;
    let best = -1, high = -Infinity;
    for (const i of c.reach(side)) {
      const p = s.planets[i], own = p.owner === side;
      const v = (own ? style.defend : p.owner < 0 ? style.empty : p.owner === lead ? style.leader : 0) + (p.building === "fort" && !own ? -0.5 : 0) + (i === s.gold ? 0.7 : 0)
        + (taken.has(i) ? style.together : 0) - (p.owner >= 0 && c.allied(side, p.owner) ? style.loyal : 0) - Math.log(-Math.log(rng() * 0.999 + 0.0005)) * style.luck;
      if (v > high) { high = v; best = i; }
    }
    if (best >= 0) { taken.add(best); c.choose(id, best); if (rng() < style.fleets) c.escort(side, best); }
  }
  // The other fleets take what is free, or guard a planet next to somebody else.
  if (alone) x.fleets.forEach((at, k) => {
    if (x.orders[k] !== at) return;
    const free = c.reach(side).filter((i) => s.planets[i].owner < 0 && !taken.has(i)), near = c.owned(side).filter((i) => !x.orders.includes(i) && s.planets[i].next.some((j) => s.planets[j].owner >= 0 && s.planets[j].owner !== side)), all = free.length && rng() < 0.8 ? free : near;
    if (!all.length || (all === near && at >= 0)) return;
    const to = all[Math.floor(rng() * all.length)];
    taken.add(to); c.fly(side, k, to);
  });
}
/** Ideas first, then a building or a fleet. */
function spend(c: Campaign, side: number, style: Style, rng: () => number): void {
  const s = c.state, left = (Object.keys(IDEAS) as Idea[]).filter((k) => !s.sides[side].ideas.includes(k));
  if (left.length) c.learn(side, left[Math.floor(rng() * left.length)]);
  const g = s.sides[side].goods;
  for (const k of ["energy", "science"] as const) if (g[k] > 24) c.trade(side, k, "minerals", 2);
  const mine = c.owned(side), started = mine.find((i) => s.planets[i].wonder % s.rules.maxWonder > 0) ?? mine[0], open = mine.filter((i) => s.planets[i].building !== style.likes || s.planets[i].level < s.rules.maxLevel);
  if (started !== undefined) c.raise(side, started);
  if (open.length && rng() < 0.6) c.build(side, open[Math.floor(rng() * open.length)], s.planets[open[0]].building || style.likes);
  if (rng() < style.fleets && c.yields(side).energy > c.upkeep(side) + 1) c.buyFleet(side);
}

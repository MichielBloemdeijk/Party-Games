import { LAND, SIZE, distance, isOpen, wedgeOf } from "./map.ts";
import { BUILD, MAX_SHIP, beats, budget, costOf, defence, friends, linked, powerCache, reach, shipDef, sites, type Buildable, type Order, type World } from "./rules.ts";
import type { Entry } from "./spec.ts";

const sure = (what: Buildable, at: number): Order => ({ k: "build", what, at });

/** The next thing a bot does, or null when it is done. `danger` is the direction of a flare that comes this round, or -1. */
export function botOrder(w: World, me: number, energy: number, skill: Entry<"bots">, rng: () => number, danger: number): Order | null {
  if (rng() < skill.laziness) return null;
  const b = w.board, power = powerCache(w), mine = power(me), money = budget(w, me, mine);
  const cores: number[] = [], home: number[] = [], edge: number[] = [], ships: number[] = [];
  let threat = 0;
  for (let i = 0; i < SIZE; i++) {
    const o = b.owner[i];
    if (b.build[i] & BUILD.CORE) (o === me ? home : friends(w, me, o) ? [] : cores).push(i);
    if (o !== me) continue;
    if (b.ship[i] && !b.done[i]) ships.push(i);
    if (linked(b, i).some((j) => !friends(w, me, b.owner[j]))) edge.push(i);
  }
  const near = (i: number, list: number[]) => list.reduce((d, j) => Math.min(d, distance(i, j)), 99);
  for (let i = 0; i < SIZE; i++) if (b.ship[i] && !friends(w, me, b.owner[i]) && near(i, home) <= 5) threat = Math.max(threat, b.ship[i]);

  /** What a sector is worth to take. */
  const prize = (i: number): number => {
    const o = b.owner[i];
    let v = 4 + (b.land[i] === LAND.GIANT ? 6 : b.land[i] === LAND.NEBULA ? -2 : 0) + linked(b, i).length * 0.4 + (b.wreck[i] ? 5 : 0);
    if (o) v += 3 + b.ship[i] * 6 + (b.build[i] & BUILD.CORE ? 200 : b.build[i] ? 9 : 0);
    // Keep the empire in one piece, and move towards the enemy.
    v += linked(b, i).filter((j) => b.owner[j] === me).length * 0.5 - near(i, cores) * 0.35;
    return v;
  };

  // ---- ships first
  let best: Order | null = null, top = -Infinity;
  for (const from of ships) {
    const s = b.ship[from], all = reach(w, from, power), hot = danger >= 0;
    const guard = near(from, home) <= 1 && threat >= 2 && s >= threat ? 14 : 0;
    for (const to of all.keys()) {
      let v: number;
      if (!friends(w, me, b.owner[to])) v = prize(to) - (b.owner[to] ? 0 : (s - 1) * 1.2) - guard;
      else {
        // Go to the border, or join up when the enemy there is too strong.
        v = near(from, edge) - near(to, edge) - (edge.includes(from) ? 3 : 0) - guard - 0.5;
        if (b.wreck[to]) v += 6;
        if (b.ship[to]) {
          const wall = linked(b, to).some((j) => b.owner[j] > 0 && !friends(w, me, b.owner[j]) && !beats(b.ship[to], defence(w, j, power(b.owner[j]))));
          const both = b.ship[to] + s, extra = shipDef(w.content, both).upkeep - shipDef(w.content, s).upkeep - shipDef(w.content, b.ship[to]).upkeep;
          v = wall && money.net - extra >= -energy / 4 ? 5 : -20;
        }
      }
      if (hot && s <= 2) v += (wedgeOf(from) === danger ? 3 : 0) - (wedgeOf(to) === danger ? 3 : 0);
      v += rng() * (skill.blunder > rng() ? 12 : 0.5);
      if (v > top) { top = v; best = { k: "move", from, to }; }
    }
  }
  if (best && top > 0) return best;

  // ---- then spend
  const reserve = money.net < 0 ? -money.net * skill.saving : 0, spare = energy - reserve;
  const core = home[0];
  if (core !== undefined && threat >= 2 && spare >= costOf(w, me, "shield")) {
    const spots = [...sites(w, me, "shield", power).keys()].filter((i) => near(i, home) === 1);
    if (spots.length && ![core, ...linked(b, core)].some((i) => b.build[i] & BUILD.SHIELD)) return sure("shield", spots[Math.floor(rng() * spots.length)]);
  }
  // The strongest ship that pays for itself and has something to take.
  const free: number[] = [];
  for (let i = 0; i < SIZE; i++) if (isOpen(b.land[i]) && !b.owner[i]) free.push(i);
  for (let s = MAX_SHIP; s >= 1; s--) {
    const what = `ship${s}` as Buildable, def = shipDef(w.content, s);
    if (spare < costOf(w, me, what) || money.net - def.upkeep < (s === 1 ? 0 : -energy / 8)) continue;
    let at = -1, most = 0;
    for (const i of sites(w, me, what, power).keys()) {
      if (friends(w, me, b.owner[i])) continue;
      // Do not send a big ship where a small one will do.
      if (s > 1 && beats(s - 1, defence(w, i, power(b.owner[i]))) && !(b.build[i] & BUILD.CORE)) continue;
      const v = prize(i) + rng();
      if (v > most) { most = v; at = i; }
    }
    if (at >= 0) return sure(what, at);
  }
  if (free.length < 25 || money.income < 45 || rng() < 0.5) {
    // Whatever pays itself back fastest, preferably behind the border.
    let pick: Order | null = null, most = 0;
    for (const what of ["mine", "trade"] as const) {
      const price = costOf(w, me, what);
      if (spare < price) continue;
      for (const i of sites(w, me, what, power).keys()) {
        const earns = what === "mine" ? w.content.world.main.mineYield : linked(b, i).filter((j) => mine.has(j)).length * w.content.world.main.tradeYield;
        const v = (earns / price) * (edge.includes(i) ? 0.7 : 1) + rng() * 0.02;
        if (v > most && earns * 14 > price) { most = v; pick = sure(what, i); }
      }
    }
    if (pick) return pick;
  }
  return null;
}

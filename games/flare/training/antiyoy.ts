import { AROUND, SIZE } from "../map.ts";
import { BUILD, MAX_SHIP, beats, budget, costOf, defence, friends, isStorm, linked, powerCache, reach, shipDef, sites, type Buildable, type Order, type World } from "../rules.ts";

/**
 * Plays by the same ideas as the better bots of Antiyoy, written for Flare: attack where you already have the most neighbours,
 * do not leave gaps, protect the border with shields, buy what stays affordable, and send idle fleets to the border.
 */
export function antiyoy(w: World, me: number, energy: number, rng: () => number): Order | null {
  const b = w.board, power = powerCache(w), mine = power(me), money = budget(w, me, mine), own: number[] = [];
  for (let i = 0; i < SIZE; i++) if (b.owner[i] === me) own.push(i);
  const enemy = (i: number) => b.owner[i] > 0 && !friends(w, me, b.owner[i]), edge = (i: number) => linked(b, i).some((j) => !friends(w, me, b.owner[j]));
  const lure = (i: number) => { let v = rng() * 0.5; for (const j of linked(b, i)) if (b.owner[j] === me) v += b.build[j] & BUILD.CORE ? 6 : 1; if (enemy(i)) v = v * (b.build[i] & BUILD.MINE ? 2 : 1) + 1; return v; };
  const pick = (list: number[], s: number): number => {
    const strong = s >= 3 ? list.filter((i) => enemy(i) && b.build[i] & (BUILD.SHIELD | BUILD.FORT)) : [], from = strong.length ? strong : list;
    let best = from[0], top = -1;
    for (const i of from) { const v = lure(i); if (v > top) { top = v; best = i; } }
    return best;
  };
  const afford = (s: number) => energy + (money.net - shipDef(w.content, s).upkeep) * (s + 1) >= 0;
  for (const from of own) {
    const s = b.ship[from];
    if (!s || b.done[from]) continue;
    const all = [...reach(w, from, power).keys()].filter((i) => i !== from), storm = all.find((i) => b.owner[i] === me && isStorm(b.wreck[i]));
    if (storm !== undefined && s <= 2) return { k: "move", from, to: storm };
    const hit = all.filter((i) => b.owner[i] !== me);
    if (hit.length) {
      b.ship[from] = 0;
      const gaps = linked(b, from).filter((i) => b.owner[i] === me && edge(i) && !defence(w, i, mine)).length;
      b.ship[from] = s;
      if (gaps <= 3) return { k: "move", from, to: pick(hit, s) };
      continue;
    }
    const partner = all.find((i) => b.ship[i] && !b.done[i] && afford(b.ship[i] + s));
    if (partner !== undefined) return { k: "move", from, to: partner };
    if (!edge(from)) { const go = all.filter((i) => !b.ship[i] && edge(i)); if (go.length) return { k: "move", from, to: go[Math.floor(rng() * go.length)] }; }
  }
  const gain = (i: number) => { let n = 0; for (const j of [i, ...linked(b, i)]) if (b.owner[j] === me && defence(w, j, mine) < 2) n++; for (const j of linked(b, i)) if (b.build[j] & (BUILD.SHIELD | BUILD.FORT)) n--; return n; };
  const front = (i: number) => AROUND[i].some((j) => j >= 0 && (enemy(j) || AROUND[j].some((k) => k >= 0 && enemy(k))));
  const needs = (what: Buildable) => [...sites(w, me, what, power).keys()].find((i) => front(i) && gain(i) >= 3);
  if (energy >= costOf(w, me, "shield")) { const at = needs("shield"); if (at !== undefined) return { k: "build", what: "shield", at }; }
  const price = costOf(w, me, "mine");
  if (energy >= price && (energy > 2 * price || needs("shield") === undefined)) { const all = [...sites(w, me, "mine", power).keys()]; if (all.length) return { k: "build", what: "mine", at: all[Math.floor(rng() * all.length)] }; }
  for (let s = 1; s <= MAX_SHIP; s++) {
    const what = `ship${s}` as Buildable;
    if (!afford(s)) break;
    if (energy < costOf(w, me, what)) break;
    const all = [...sites(w, me, what, power).keys()].filter((i) => b.owner[i] !== me && (s === 1 || !beats(s - 1, defence(w, i, power(b.owner[i])))));
    if (all.length) return { k: "build", what, at: pick(all, s) };
  }
  return null;
}

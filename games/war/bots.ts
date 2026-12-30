import { EVENTS, LEADERS, PLANS, TECHS, WONDER_IDS, type Branch, type Choice, type Leader, type Plan } from "./deck.ts";
import type { Campaign } from "./campaign.ts";
import { KINDS, type Building } from "./map.ts";
import { GOALS, type Goal } from "./spec.ts";

/** What somebody likes to do. All of them choose with some luck, like people. */
export interface Style { defend: number; leader: number; empty: number; together: number; luck: number; loyal: number; fleets: number; likes: Exclude<Building, "">;
  /** The branch they learn first, how much they like every plan, and how eager they are for wonders and for friends. */
  branch?: Branch; plans?: Partial<Record<Plan, number>>; wonders?: number; friends?: number; /** How much they build for stars instead of for goods. */ show?: number; /** How much they want to be a good neighbour. */ calm?: number }
export const LIKES = ["mine", "fort", "yard", "monument"] as const;
export const STYLES: Record<string, Style> = {
  mixed: { defend: 0, leader: 0.4, empty: 0.4, together: -0.5, luck: 1, loyal: 2, fleets: 0.4, likes: "mine" },
  raider: { defend: -9, leader: 0.4, empty: 0.4, together: -9, luck: 0.5, loyal: 2, fleets: 0.4, likes: "mine" },
  turtle: { defend: 9, leader: 0, empty: 0, together: -9, luck: 0.5, loyal: 2, fleets: 0.4, likes: "mine" },
  hunter: { defend: -0.5, leader: 3, empty: 0, together: 0, luck: 0.5, loyal: 2, fleets: 0.4, likes: "mine" },
  traitor: { defend: 0, leader: 0.4, empty: 0.4, together: -0.5, luck: 1, loyal: -3, fleets: 0.4, likes: "mine" },
  // Four ways to win a war.
  fighter: { defend: -1, leader: 1, empty: 0.6, together: -1, luck: 0.6, loyal: 1, fleets: 0.7, likes: "yard", branch: "fight", plans: { allin: 3, feud: 2, boast: 1 }, wonders: 0.2, friends: 0.2 },
  builder: { defend: 0.2, leader: 0, empty: 0.8, together: -1, luck: 0.7, loyal: 3, fleets: 0.6, likes: "mine", branch: "make", plans: { study: 2, allin: 1, dayoff: 0.5, boast: 1 }, wonders: 0.7, friends: 0.5, show: 0.6, calm: 1 },
  scholar: { defend: 0.4, leader: 0.2, empty: 0.6, together: -1, luck: 0.7, loyal: 3, fleets: 0.6, likes: "mine", branch: "make", plans: { study: 3, boast: 1 }, wonders: 0.4, friends: 0.6, calm: 1.5 },
  friend: { defend: 0.2, leader: 0, empty: 1.2, together: -1, luck: 0.7, loyal: 4, fleets: 0.6, likes: "mine", branch: "folk", plans: { study: 1, dayoff: 0.7, boast: 1, allin: 1 }, wonders: 0.4, friends: 1, calm: 4 },
};

/** Neighbouring seats play differently. The seats are shuffled once and saved with the map. */
export function botStyle(c: Campaign, side: number): Style {
  const s = c.state, x = s.sides[side];
  if (!s.rules.economy || !x.people.every((id) => s.bots.includes(id))) return STYLES.mixed;
  const paths = [STYLES.fighter, STYLES.friend, STYLES.builder, STYLES.scholar];
  return paths[x.seat % paths.length];
}

/** Everything a side decides before the bell. With somebody else in the side, `only` says for whom to choose, and the rest is up to them. */
export function decide(c: Campaign, side: number, style: Style, rng: () => number, only?: (id: string) => boolean): void {
  const s = c.state, x = s.sides[side], lead = c.leader(), any = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  if (x.away || s.phase !== "choose") return;
  const alone = !only || x.people.every(only);
  if (s.rules.economy && alone) {
    if (!x.leader && x.leaders.length) { const known = x.leaders.filter((l) => Object.hasOwn(LEADERS, l)), free = known.filter((l) => !s.sides.some((o) => o.leader === l)); c.pickLeader(side, any(free.length ? free : known) as Leader); }
    if (x.event) react(c, side, rng);
    if (s.motion && x.vote < 0) c.vote(side, opinion(c, side, rng));
    spend(c, side, style, rng);
    socialize(c, side, style, rng, only);
  }
  if (c.has("goals") && s.turn === 1 && alone) c.setGoal(side, any(Object.keys(GOALS) as Goal[]));
  const taken = new Set<number>(), few = x.people.length > 1 ? 0 : 1, reach = c.reach(side), charm = x.charm;
  // Use only what is visible on the map: where fleets of others stand, not where they go. An unexplored planet can still be worth a gamble.
  const map = c.view(side), danger = threats(map, side), idle = () => x.fleets.flatMap((at, k) => (x.orders[k] === at ? [k] : [])), spare = alone && s.rules.economy ? idle().length : 0;
  const odds = new Map(reach.map((i) => [i, s.planets[i].owner === side ? 1 : chance(map, side, i, spare)])), possible = reach.filter((i) => odds.get(i)! > 0);
  for (const id of x.people) {
    if (only && !only(id)) continue;
    let best = -1, high = -Infinity;
    for (const i of possible.length ? possible : reach) {
      const p = s.planets[i], own = p.owner === side;
      const v = (own ? style.defend : p.owner < 0 ? style.empty : p.owner === lead ? style.leader + (s.rules.economy && s.chapter > 1 ? 0.8 : 0) : 0) + (p.building === "fort" && !own ? -0.5 : 0) + (i === s.gold ? 0.7 : 0)
        + (own && p.wonder ? 1.2 : 0) - (p.owner >= 0 && !own && !x.raids ? style.calm ?? 0 : 0) + (!own && p.owner >= 0 && c.done(i) ? 1.2 : 0) + (i === s.comet ? 1.2 : 0) + (own ? (danger.get(i) ?? 0) * DEFEND : (odds.get(i)! - 0.5) * ODDS) + (p.owner < 0 && p.guest && !p.hidden ? 0.4 : 0) - (i === charm ? 3 * few : 0)
        + (taken.has(i) ? style.together : 0) - (p.owner >= 0 && (c.allied(side, p.owner) || c.partners(side).includes(p.owner)) ? style.loyal : 0) - Math.log(-Math.log(rng() * 0.999 + 0.0005)) * style.luck;
      if (v > high) { high = v; best = i; }
    }
    if (best < 0) continue;
    taken.add(best); c.choose(id, best);
    // Take along what helps, first the fleets that are at home, then guards of planets that nobody can reach. Not where even that is hopeless, and not when it is won already.
    if (alone && possible.length) for (const k of idle().filter((q) => x.fleets[q] !== best).sort((a, b) => (danger.get(x.fleets[a]) ?? -1) - (danger.get(x.fleets[b]) ?? -1))) {
      if (!map.room(side, best) || (s.planets[best].owner !== side && chance(map, side, best, 0) > SURE) || rng() > style.fleets * (danger.has(x.fleets[k]) ? 0.5 : 1)) break;
      c.fly(side, k, best);
    }
  }
  // Whatever is still at home guards a planet that somebody can reach, the weakest first.
  if (alone) for (const k of idle()) {
    const weak = [...danger.keys()].filter((i) => map.room(side, i) > 0).sort((a, b) => map.defence(a).n - map.defence(b).n || danger.get(b)! - danger.get(a)!);
    if (x.fleets[k] < 0 && weak.length && rng() < GUARD) c.fly(side, k, weak[0]);
  }
  if (alone && !x.plan) plan(c, side, style, [...taken][0] ?? -1, danger, rng);
}
/** How much a bot looks at the chance to win a planet, how much at the danger for its own, from which chance it sends no more fleets, and how often a fleet at home goes to guard something. */
const ODDS = 2, DEFEND = 0.8, SURE = 0.9, GUARD = 0.8;
/** How likely a side is to take a planet, from how it usually does in the games, what everybody can see there, and up to so many fleets more. */
function chance(map: Campaign, side: number, i: number, more: number): number {
  const p = map.state.planets[i], n = map.crowd(), [sum, games] = map.state.sides[side].form ?? [0, 0];
  // Nobody knows what waits on an unexplored planet.
  if (p.hidden) return 0.5;
  if (p.owner < 0 && !p.guest) return 0.9;
  const need = Math.min(n, n - 1 - map.defence(i).n + map.power(side, i).n + Math.min(more, map.room(side, i)));
  return need < 1 ? 0 : 1 / (1 + Math.exp((1 + (sum + 1) / (games + 2) * (n - 1) - need - 0.5) / (0.16 * n)));
}
/** The planets of a side that somebody can reach, and how likely the best of those would take them when nobody is home. */
function threats(map: Campaign, side: number): Map<number, number> {
  const out = new Map<number, number>();
  map.state.sides.forEach((x, o) => {
    if (o === side || x.away) return;
    for (const i of map.reach(o)) if (map.state.planets[i].owner === side && !map.cradled(i) && !map.allied(o, side)) out.set(i, Math.max(out.get(i) ?? 0, chance(map, o, i, 1)));
  });
  return out;
}
/** What the game of this turn is good for. */
function plan(c: Campaign, side: number, style: Style, target: number, danger: Map<number, number>, rng: () => number): void {
  const s = c.state, x = s.sides[side], p = s.planets[target], own = c.owned(side), like = (k: Plan) => (style.plans ? style.plans[k] ?? 0.15 : 1), v: [Plan | "", number][] = [["", 0.5]];
  for (const k of Object.keys(PLANS) as Plan[]) {
    const fits = k === "allin" ? !!p && p.owner >= 0 && (p.owner !== side || danger.has(target)) && (!s.rules.economy || x.goods.energy >= s.rules.plans.allin) : k === "dayoff" ? own.length >= 1 && (own.includes(target) || own.length >= 3) : k === "study" ? !s.rules.economy || x.ideas.length < s.rules.maxIdeas && x.goods.science < c.ideaCost(side) : true;
    if (fits) v.push([k, like(k)]);
  }
  let r = rng() * v.reduce((a, [, w]) => a + w, 0);
  const pick = v.find(([, w]) => (r -= w) < 0)?.[0] ?? "", others = s.sides.map((_, i) => i).filter((i) => i !== side && !s.sides[i].away), lead = c.leader();
  if (pick) c.setPlan(side, pick, pick === "feud" ? (lead !== side && rng() < 0.5 && others.includes(lead) ? lead : others[Math.floor(rng() * others.length)] ?? -1) : -1);
}
/** Answers an event. Mostly the first choice, because that is where the fun is. */
function react(c: Campaign, side: number, rng: () => number): void {
  const x = c.state.sides[side], all = EVENTS[x.event as keyof typeof EVENTS].choices as readonly Choice[];
  if (rng() < 0.65 && c.answer(side, 0)) return;
  c.answer(side, all.length - 1);
}
function opinion(c: Campaign, side: number, rng: () => number): boolean {
  const s = c.state, last = c.behind() === side, lead = c.leader() === side;
  if (s.motion === "medal") return last || (!lead && rng() < 0.3);
  if (s.motion === "tax") return last || (!lead && rng() < 0.4);
  if (s.motion === "holiday") return lead || rng() < 0.4;
  if (s.motion === "parade") return s.sides[side].fleets.length > 2 || rng() < 0.3;
  return rng() < 0.5;
}
/** Natives and trade routes. */
function socialize(c: Campaign, side: number, style: Style, rng: () => number, only?: (id: string) => boolean): void {
  const s = c.state, x = s.sides[side], like = style.friends ?? 0.5;
  if (x.charm < 0 && rng() < like) { const at = c.reach(side).filter((i) => s.planets[i].guest === "natives" && !s.planets[i].hidden && s.planets[i].owner < 0); if (at.length) c.befriend(side, at[Math.floor(rng() * at.length)]); }
  if (rng() < like * 0.5) { const o = Math.floor(rng() * s.sides.length); if (o !== side && !s.sides[o].away && (!only || s.sides[o].people.every(only)) && o !== c.leader()) c.makeRoute(side, o); }
}
/** Technologies first, then wonders, buildings and fleets. */
function spend(c: Campaign, side: number, style: Style, rng: () => number): void {
  const s = c.state, x = s.sides[side], g = x.goods, any = <T>(list: readonly T[]) => list[Math.floor(rng() * list.length)];
  if (x.cards.length) c.learn(side, x.cards.find((i) => TECHS[i].branch === style.branch && rng() < 0.8) ?? any(x.cards));
  // Too much of one and too little of another: that is what the market is for.
  for (const k of KINDS) if (g[k] > c.store(side) - 6) { const low = [...KINDS].sort((a, b) => g[a] - g[b])[0]; if (low !== k) c.trade(side, k, low, 2); }
  const mine = c.owned(side), site = c.site(side), keen = style.wonders ?? 0.5, left = WONDER_IDS.filter((w) => c.standsAt(w) < 0);
  if (left.length && mine.length && (site >= 0 || rng() < keen)) {
    // The safest planet has the fewest strangers next to it.
    const at = site >= 0 ? site : [...mine].filter((i) => !c.done(i)).sort((a, b) => risk(c, side, a) - risk(c, side, b))[0], what = site >= 0 && s.planets[site].great ? s.planets[site].great! : any(left);
    if (at !== undefined) c.raise(side, at, what as (typeof left)[number]);
  }
  // Nobody can take a palace, so it is for whoever would rather build than fight.
  if (site < 0 && rng() < (left.length ? 0.12 + (style.calm ?? 0) * 0.08 + (style.show ?? 0) * 0.35 : 0.8)) c.palace(side);
  const saving = keen > 0.7 && c.site(side) >= 0 && rng() < 0.6, last = s.turn >= s.rules.turns - 1;
  // Mines pay back when there is time left. Just before the end of a chapter it is about stars.
  if (!saving) for (let n = 0; n < 3; n++) {
    const wish = mine.map((i) => { const p = s.planets[i], what: Exclude<Building, ""> = p.building || (style.defend > 0 && risk(c, side, i) > 1 && rng() < 0.4 ? "fort" : last || rng() < (style.show ?? 0.3) ? "monument" : style.likes); return { i, what, cost: c.buildCost(i, what), can: p.level < s.rules.maxLevel || !p.building }; }).filter((w) => w.can && w.what !== "fort" || (w.what === "fort" && !s.planets[w.i].building)).filter((w) => w.cost <= g.minerals);
    if (!wish.length || rng() > 0.7) break;
    const w = any(wish); if (!c.build(side, w.i, w.what)) break;
  }
  if (rng() < style.fleets && c.yields(side).energy > c.upkeep(side) + 1) c.buyFleet(side);
}
const risk = (c: Campaign, side: number, i: number): number => c.state.planets[i].next.filter((j) => { const o = c.state.planets[j].owner; return o >= 0 && o !== side; }).length;

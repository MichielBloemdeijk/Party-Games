import type { Campaign, Side, WarState } from "./campaign.ts";
import { EVENTS, TECHS, type Choice, type Idea, type Leader } from "./deck.ts";
import type { Kind } from "./map.ts";

/** Preferences for the leaders and ideas on offer. Costs and combat limits come from the campaign. */
const leaders: Leader[] = ["oops", "glitter", "handshake", "soup", "sunny", "waffle", "nap", "fang", "thunder", "crumb"];
const projects: Idea[] = ["cannons", "fame", "night", "copy", "culture", "domino"];
const remaining = (s: WarState) => (s.rules.chapters - s.chapter) * s.rules.turns + s.rules.turns - s.turn;
const studying = (x: Side) => x.cards.length > 0 && projects.some((idea) => !x.ideas.includes(idea));
const best = <T>(list: readonly T[], score: (item: T) => number): T | undefined => {
  let choice: T | undefined, high = -Infinity;
  for (const item of list) {
    const value = score(item);
    if (value > high) { high = value; choice = item; }
  }
  return choice;
};

function council(c: Campaign, side: number): void {
  const s = c.state, x = s.sides[side];
  if (!x.leader && x.leaders.length) c.pickLeader(side, leaders.find((l) => x.leaders.includes(l)) ?? x.leaders[0]);
  if (x.event) {
    const options: readonly Choice[] = EVENTS[x.event].choices;
    // Compare the price plus the salvage we give up with a regular purchase. Keep energy for orders.
    const fleet = () => {
      const r = s.rules, n = x.fleets.length;
      const wanted = x.people.length * r.help.raid + Number(c.knows(side, "cannons")) + 1;
      if (n >= Math.min(wanted, r.maxFleets) || (c.knows(side, "copy") && n + 1 < r.maxFleets)) return false;
      const cost = (options[0].pay?.minerals ?? 0) + (options[1].get?.minerals ?? 0);
      return c.fleetCost(side) > cost && x.goods.energy >= (options[0].pay?.energy ?? 0) + c.upkeep(side) + r.cost.gate;
    };
    const train = x.fleets.length >= 3 && x.crew.some((crew) => !c.rank(crew));
    const first = {
      sheep: train, wreck: x.event === "wreck" && fleet(), show: true, egg: x.fleets.length < 2, casino: false, strike: true, machine: true,
      birthday: !remaining(s), wormhole: !remaining(s), teacher: studying(x) && c.ideaCost(side) > 2 * s.rules.cost.fleet,
      gnome: false, duckling: x.event === "duckling" && fleet(), toilet: train, crab: true,
    };
    c.answer(side, first[x.event] && c.canPay(side, options[0].pay) ? 0 : options.length - 1);
  }
  if (s.motion && x.vote < 0) {
    const last = c.behind() === side;
    c.vote(side, { tax: last, medal: last, holiday: c.owned(side).length >= 2, parade: x.fleets.length >= 3, borders: false, fair: s.sides.length > 3 }[s.motion]);
  }
}

/** Sell only the surplus above what we need for other plans. */
function exchange(c: Campaign, side: number, from: Kind, to: Kind, keep: number, limit = c.store(side)): void {
  const goods = c.state.sides[side].goods;
  const amount = Math.min(limit - goods[to], Math.floor((goods[from] - keep) / c.marketCost(side)));
  if (amount > 0) c.trade(side, from, to, amount);
}

function research(c: Campaign, side: number): void {
  const s = c.state, x = s.sides[side], { cost, maxIdeas } = s.rules, g = x.goods;
  const preference: Idea[] = ["guards", "drill", "ambush", "raiders", "settlers", "robots", "rebels", "charm"];
  let redraws = 0;
  while (x.cards.length && x.ideas.length < maxIdeas) {
    // Two ideas in the same branch unlock its last step. Finish that branch before starting another.
    const count = (idea: Idea) => x.ideas.filter((k) => TECHS[k].branch === TECHS[idea].branch).length;
    const open = projects.some((idea) => !x.ideas.includes(idea) && count(idea) >= 2);
    const top = projects.find((idea) => x.cards.includes(idea));
    const redraw = open && !top && redraws < 4;
    const price = c.ideaCost(side), need = price + (redraw ? cost.shuffle : 0);
    const reserve = remaining(s) ? (open ? cost.gate : cost.fleet) : 0;
    const spare = (n: number) => Math.max(0, Math.floor((n - reserve) / c.marketCost(side)));
    if (g.science < need && need <= c.store(side) && g.science + spare(g.energy) + spare(g.minerals) >= need) {
      exchange(c, side, "energy", "science", reserve, need);
      exchange(c, side, "minerals", "science", reserve, need);
    }
    if (redraw && g.science >= need && c.shuffle(side)) { redraws++; continue; }
    if (g.science < price) break;
    const idea = top ?? best(x.cards, (k) => {
      const branch = TECHS[k].branch, rank = preference.indexOf(k);
      const more = projects.some((i) => TECHS[i].branch === branch && !x.ideas.includes(i));
      return Number(more) * 2 + Number(count(k) === 1) + (rank < 0 ? 0 : 1 - rank / preference.length);
    });
    if (!idea || !c.learn(side, idea)) break;
  }
}

/** A wonder changes hands with its planet. Only finish one with the whole cost in hand and a sheltered site. */
function wonder(c: Campaign, side: number): void {
  const s = c.state, g = s.sides[side].goods, site = c.site(side);
  const at = (site < 0 ? c.owned(side) : [site]).find((i) => {
    const p = s.planets[i];
    return !c.done(i) && (p.dark || p.shield || c.cradled(i) || s.mood === "peace");
  });
  if (at === undefined) return;
  const parts = s.rules.maxWonder - s.planets[at].wonder;
  if (Math.min(g.energy, g.science, g.minerals) < parts * c.wonderCost(side)) return;
  const free = c.wonders().filter((w) => c.standsAt(w) < 0);
  const which = free.includes("statue") ? "statue" : free[0];
  if (which) for (let n = 0; n < parts; n++) if (!c.raise(side, at, which)) break;
}

function spend(c: Campaign, side: number): void {
  const s = c.state, x = s.sides[side], { rules: r } = s, g = x.goods, later = remaining(s);
  const mine = c.owned(side), finalTurn = !later, scoring = s.turn === r.turns, yieldNow = c.yields(side), cap = c.store(side);
  if (finalTurn || (scoring && !studying(x))) wonder(c, side);
  // A palace pays every chapter even if the last planet falls.
  while ((x.palace ?? 0) < r.maxPalace && Math.min(g.energy - (finalTurn ? r.plans.allin : 0), g.minerals, g.science) >= c.palaceCost(side)) {
    if (!c.palace(side)) break;
  }
  exchange(c, side, "energy", "minerals", finalTurn ? r.plans.allin + c.gateCost(side) : Math.max(r.cost.gate, Math.min(cap - yieldNow.energy, cap / 2)));
  exchange(c, side, "science", "minerals", finalTurn ? 0 : studying(x) ? Math.max(c.ideaCost(side), cap - yieldNow.science) : c.palaceCost(side));

  // Replace missing escorts first. Guards come next when the income can keep them flying.
  const escorts = Math.min(r.maxFleets, x.people.length * r.help.raid + Number(c.knows(side, "cannons")));
  const target = Math.min(r.maxFleets, escorts + mine.length + Number(s.sides.length >= 6));
  while (x.fleets.length < target && g.minerals >= c.fleetCost(side)) {
    if (x.fleets.length >= escorts && (finalTurn || c.upkeep(side) + r.cost.upkeep > yieldNow.energy)) break;
    if (!c.buyFleet(side)) break;
  }
  if (later >= 3) {
    const sites = mine.filter((i) => !s.planets[i].building || s.planets[i].building === "mine");
    const worth = (i: number) => Number(c.cradled(i)) + Number(s.planets[i].kind === "minerals" || (studying(x) && s.planets[i].kind === "science"));
    for (const i of sites.sort((a, b) => worth(b) - worth(a))) {
      const price = c.buildCost(i, "mine"), p = s.planets[i];
      if (p.level < r.maxLevel && price <= g.minerals && price < later * r.pace * r.gives.mine && (worth(i) || !p.level)) c.build(side, i, "mine");
    }
  }
  if (!scoring) return;
  // Spread the first level around before paying extra to upgrade one monument.
  for (let level = 0; level < r.maxLevel; level++) for (const i of mine) {
    const p = s.planets[i];
    const fits = p.building === "monument" ? p.level === level : !level && (!p.building || (finalTurn && p.building === "mine"));
    if (fits && g.minerals >= c.buildCost(i, "monument")) c.build(side, i, "monument");
  }
}

function stars(c: Campaign, i: number): number {
  const s = c.state, p = s.planets[i], { star, finds } = s.rules;
  return star.planet + (p.owner >= 0 && p.since === p.owner ? star.kept : 0)
    + (p.building === "monument" ? p.level * star.monument : 0) + (p.friend ? star.friend : 0)
    + (i === s.gold ? star.gold : 0) + (!p.hidden && p.find === "relic" ? finds.relic : 0)
    + (c.done(i) ? star.wonder + (p.great === "statue" ? 2 : 0) : 0);
}

interface Target { planet: number; score: number; escorts: number }

/** Pick from a view with the other sides' fleets where they stood last turn. Never use their orders. */
function orders(c: Campaign, side: number, rng: () => number): boolean {
  const map = c.view(side), s = map.state, x = c.state.sides[side], r = s.rules, mine = map.owned(side), count = map.crowd();
  // Estimate every destination with no guards committed. The player's real orders only change through fly().
  s.sides[side] = { ...x, orders: x.fleets.map(() => -1) };
  const opponents = s.sides.flatMap((y, b) => b !== side && !y.away ? [b] : []);
  const near = s.planets.map(() => 0);
  for (const b of opponents) for (const i of map.reach(b)) near[i]++;
  const leader = map.leader(), reach = new Set(map.reach(side)), scoring = s.turn === r.turns, sees = map.sees(side);
  // On the smaller maps a string of peaceful chapters can be worth several planets.
  const peace = s.sides.length >= 6 ? map.sources(side).find(([kind]) => kind === "peace")?.[1] ?? 0 : 0;
  const canGate = r.economy && x.gate < 0 && x.goods.energy >= c.gateCost(side);
  const slots: { planet: number; priority: number }[] = [], targets: Target[] = [];
  for (const [i, p] of s.planets.entries()) {
    const own = p.owner === side, enemy = !own && p.owner >= 0;
    if ((!reach.has(i) && !canGate) || p.dark || i === x.charm) continue;
    if (!own && (x.plan === "dayoff" || p.shield || map.cradled(i) || s.sides[p.owner]?.safe)) continue;
    const space = map.room(side, i), value = stars(map, i);
    if (own) {
      const danger = near[i] && !map.cradled(i) && s.mood !== "peace" ? Math.min(1, near[i] / 4 + Number(map.done(i)) / 4) : 0;
      const loss = danger * (value + (mine.length === 1 ? peace : 0));
      for (let k = 0; k < space && loss; k++) slots.push({ planet: i, priority: loss / (2 + k) });
      const work = r.economy && remaining(s) ? (p.kind === "science" && studying(x) ? 1 : 0.5) : 0;
      targets.push({ planet: i, score: loss * (scoring ? 0.6 : 0.35) + danger * r.hold + work * (1 - danger), escorts: 0 });
      continue;
    }
    if (enemy && (s.mood === "peace" || map.allied(side, p.owner))) continue;
    const unknown = p.hidden && !sees, free = !unknown && !enemy && !p.guest, contested = !free || near[i] > 0;
    const escorts = contested ? Math.min(space, x.fleets.length) : 0;
    // One more Power improves the needed finish by one place. A hidden guest is a gamble.
    const need = count - 1 - map.defence(i).n + map.power(side, i).n + escorts;
    if (!unknown && !free && need < 1) continue;
    const odds = free ? 1 : unknown ? 0.65 : Math.min(1, need / count);
    let reward = r.star.planet + (i === s.comet ? r.star.comet : 0) + (i === s.gold ? r.star.gold : 0);
    if (enemy) {
      reward += value * (p.owner === leader ? 1 : 1 / opponents.length);
      if (map.done(i)) reward += r.star.wonder;
      if (p.owner === leader && s.chapter > 1 && r.economy) reward += r.star.bounty;
      if (map.partners(side).includes(p.owner)) reward -= r.star.route;
      if (x.goods.energy >= r.plans.allin && r.economy) reward += r.star.allin;
    } else {
      reward += 0.5 + p.next.filter((j) => s.planets[j].hidden).length / 2;
      if (p.guest === "monster") reward += r.star.monster + 1;
      if (p.guest === "pirates") reward++;
    }
    if (!p.hidden && p.find === "relic") reward += r.finds.relic;
    if (s.planets.every((q) => q === p || q.region !== p.region || q.owner === side)) reward += map.has("regions") ? r.star.region : 0.75;
    const score = odds * reward * Math.max(0.5, 1 - near[i] / 12) - (enemy ? peace : 0) - (reach.has(i) ? 0 : 0.5);
    targets.push({ planet: i, score, escorts });
  }
  const picked = new Set<number>();
  let fight = false;
  for (const id of x.people) {
    const candidates = targets.filter((q) => !picked.has(q.planet) && (reach.has(q.planet) || x.gate < 0));
    const pick = best(candidates, (q) => q.score + rng() * 0.05);
    if (!pick || (!reach.has(pick.planet) && !c.openGate(side, pick.planet))) {
      // Even if no attack would work, everyone has to take part in the game.
      const here = c.reach(side);
      c.choose(id, here.find((i) => !picked.has(i)) ?? here[0]);
      continue;
    }
    const i = pick.planet, owner = s.planets[i].owner;
    if (!c.choose(id, i)) continue;
    picked.add(i);
    if (owner >= 0 && (owner !== side || (near[i] && !map.cradled(i) && s.mood !== "peace"))) fight = true;
    for (let n = 0; n < pick.escorts; n++) slots.push({ planet: i, priority: 2 + pick.score / count - n / count });
  }
  slots.sort((a, b) => b.priority - a.priority);
  const fleets = x.fleets.map((_, k) => k).sort((a, b) => x.crew[b].xp - x.crew[a].xp);
  fleets.forEach((fleet, k) => {
    const to = slots[k]?.planet ?? -1;
    if (x.orders[fleet] !== to) c.fly(side, fleet, to);
  });
  return fight;
}

/** One decision for a fully computer-controlled empire, using the same purchases and orders as a player. */
export function decideExpert(c: Campaign, side: number, rng: () => number): void {
  const s = c.state, x = s.sides[side];
  if (s.phase !== "choose" || !x || x.away || !x.people.every((id) => s.bots.includes(id))) return;
  if (x.people.some((id) => id in s.choices)) {
    // A resumed turn may already include purchases or a teammate's choice.
    for (const id of x.people) if (!(id in s.choices)) c.choose(id, c.reach(side)[0]);
    return;
  }
  const r = s.rules;
  if (r.economy) {
    council(c, side);
    const sees = c.sees(side);
    if (x.charm < 0 && x.leader !== "fang" && x.goods.energy >= c.nativesCost(side)) {
      const at = c.reach(side).find((i) => {
        const p = s.planets[i];
        return p.owner < 0 && (!p.hidden || sees) && p.guest === "natives";
      });
      if (at !== undefined) c.befriend(side, at);
    }
    if (r.tech) research(c, side);
    spend(c, side);
  }
  if (c.has("goals") && s.turn === 1 && !x.goal) c.setGoal(side, c.owned(side).length < 2 ? "grow" : "hold");
  const fight = orders(c, side, rng);
  if (x.plan) return;
  const notes = r.tech && studying(x) && remaining(s) && x.goods.science + c.yields(side).science + r.plans.scribble <= c.store(side);
  if (!r.economy || notes) c.setPlan(side, "study");
  else if (fight && x.goods.energy >= r.plans.allin) c.setPlan(side, "allin");
  else if (remaining(s)) c.setPlan(side, studying(x) ? "study" : "boast");
}

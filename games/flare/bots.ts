import { LAND, SIZE, distance, isOpen, wedgeOf } from "./map.ts";
import { MINDS, type Mood } from "./minds.ts";
import { BUILD, MAX_SHIP, against, beats, budget, costOf, covered, defence, fleetCost, fleetUpkeep, friends, isShip, isStorm, linked, powerCache, powered, reach, shipDef, shopFor, sites, standing, systemYield, type Order, type World } from "./rules.ts";
import type { Entry } from "./spec.ts";

/** What a bot finds out once per round about everybody else. That does not change while it plans. */
interface Scouted {
  /** The strongest fleet of an enemy that can get to a system this round. */
  threat: Uint8Array;
  /** Systems where an enemy can put a new fleet. */
  border: Uint8Array;
  /** How many lanes away the nearest system of an enemy is, 99 for far. */
  near: Uint8Array;
  /** The strongest fleet that the enemies near a system have, or could keep. */
  might: Uint8Array;
  /** Capitals of enemies. */
  cores: number[];
  /** How many systems an enemy loses contact with when this one is taken. */
  cut: Map<number, number>;
}
const seen = new WeakMap<object, Map<number, Scouted>>();

export function scout(w: World, me: number): Scouted {
  let all = seen.get(w.start);
  if (!all) seen.set(w.start, (all = new Map()));
  const old = all.get(me);
  if (old) return old;
  const b = w.board, threat = new Uint8Array(SIZE), border = new Uint8Array(SIZE), cores: number[] = [];
  for (let i = 0; i < SIZE; i++) {
    const o = b.owner[i], s = b.ship[i];
    if (!o || friends(w, me, o)) continue;
    if (b.build[i] & BUILD.CORE) cores.push(i);
    for (const j of linked(b, i)) if (b.owner[j] !== o) border[j] = 1;
    if (!s) continue;
    const range = shipDef(w.content, s).range, steps = new Map([[i, 0]]);
    for (const [at, n] of steps) if (n < range) for (const j of linked(b, at)) {
      if (steps.has(j)) continue;
      if (b.owner[j] === o) steps.set(j, n + 1); else threat[j] = Math.max(threat[j], s);
    }
  }
  // Who is close, and how strong could they get? Their income decides that, just as in Antiyoy.
  const near = new Uint8Array(SIZE).fill(99), might = new Uint8Array(SIZE), powers = new Map<number, number>(), queue: number[] = [];
  for (let i = 0; i < SIZE; i++) {
    const o = b.owner[i];
    if (!o || friends(w, me, o)) continue;
    if (!powers.has(o)) {
      const { net } = budget(w, o, powered(w, o));
      let top = 1;
      for (let s = 2; s <= MAX_SHIP; s++) if (net >= shipDef(w.content, s).upkeep) top = s;
      powers.set(o, top);
    }
    powers.set(o, Math.max(powers.get(o)!, b.ship[i]));
    near[i] = 0; queue.push(i);
  }
  for (const i of queue) if (!near[i]) might[i] = powers.get(b.owner[i])!;
  for (const i of queue) if (near[i] < 5) for (const j of linked(b, i)) {
    if (near[j] > near[i] + 1) { near[j] = near[i] + 1; queue.push(j); }
    if (near[j] === near[i] + 1) might[j] = Math.max(might[j], might[i]);
  }
  const out = { threat, border, near, might, cores, cut: new Map() };
  all.set(me, out);
  return out;
}

/** How many supplied systems the owner of this system would lose along with it. */
function cutOff(w: World, i: number, power: ReadonlySet<number>, know: Scouted): number {
  const old = know.cut.get(i);
  if (old !== undefined) return old;
  const b = w.board;
  let core = -1;
  for (const j of power) if (b.build[j] & BUILD.CORE) core = j;
  const left = new Set<number>();
  if (power.has(i) && core >= 0 && core !== i) { left.add(core); for (const j of left) for (const k of linked(b, j)) if (k !== i && power.has(k)) left.add(k); }
  const n = left.size ? power.size - left.size - 1 : 0;
  know.cut.set(i, n);
  return n;
}

/** Distance to the enemy, with a penalty for heading towards unclaimed space instead. */
function frontDistances(w: World, me: number, settle: number): Int16Array {
  const b = w.board, front = new Int16Array(SIZE).fill(99), queue: number[] = [];
  // Check teams and campaign pacts once per owner, only for this decision.
  const allies: boolean[] = [];
  for (let i = 0; i < SIZE; i++) {
    const owner = b.owner[i];
    if (!isOpen(b.land[i]) || (allies[owner] ??= friends(w, me, owner))) continue;
    front[i] = owner ? 0 : Math.round(settle);
    if (owner) queue.push(i);
  }
  for (let i = 0; i < SIZE; i++) if (front[i] && front[i] < 99) queue.push(i);
  for (const i of queue) for (const j of linked(b, i)) if (front[j] > front[i] + 1) { front[j] = front[i] + 1; queue.push(j); }
  return front;
}

/** The next thing a bot does, or null when it is done. `danger` is the direction of a flare that comes this round, or -1. */
export function botOrder(w: World, me: number, energy: number, skill: Pick<Entry<"bots">, "blunder" | "laziness" | "mind">, rng: () => number, danger: number): Order | null {
  if (skill.laziness && rng() < skill.laziness) return null;
  return think(w, me, energy, MINDS[skill.mind], rng, danger, skill.blunder);
}

/**
 * Everything is worth an amount of energy. The bot does the best thing first, until nothing is worth it.
 * The numbers in a mind decide how much it cares about each part. They were found by training, see minds.ts.
 */
export function think(world: World, me: number, energy: number, m: Mood, rng: () => number, danger: number, blunder = 0, loose = 0.3): Order | null {
  // Who is who does not change while a bot thinks, and it asks that thousands of times.
  const names: string[] = [], teams: number[] = [], w: World = { ...world, cls: (o) => (names[o] ??= world.cls(o)), team: (o) => (teams[o] ??= world.team(o)) };
  const b = w.board, rules = w.content.world.main, power = powerCache(w), mine = power(me), money = budget(w, me, mine), know = scout(w, me), { threat } = know;
  const owned: number[] = [], fleets: number[] = [];
  for (let i = 0; i < SIZE; i++) {
    if (b.owner[i] !== me || !isOpen(b.land[i])) continue;
    owned.push(i);
    if (b.ship[i] && !b.done[i]) fleets.push(i);
  }

  const luck = () => rng() * (blunder && rng() < blunder ? 25 : loose);
  /** 1 = burns at the end of this round. Shields save a system, but no bot counts on that. */
  const burns = (i: number) => { const left = w.fire?.get(i); return !left || b.build[i] & BUILD.CORE ? 0 : left <= 1 ? 1 : left === 2 ? 0.25 : 0.1; };
  const danger4 = (i: number) => Math.max(threat[i], know.border[i] ? Math.round(m.alarm) : 0);
  // In a campaign other systems count by what they give, and more when there is little of that in stock.
  const x = w.extra, need = x ? (x.minerals < 15 ? 1.3 : x.minerals < 40 ? 0.9 : 0.4) : 0;
  const land = (i: number) => x && b.land[i] === LAND.DWARF ? need * x.dwarf * (x.boom === "minerals" ? 2 : 1) : x && b.land[i] === LAND.NEBULA ? 0.3 + (x.science ? x.nebula * (x.boom === "science" ? 2 : 1) : 0) : (b.land[i] === LAND.GIANT ? rules.giantYield : b.land[i] === LAND.NEBULA ? 0.4 : rules.systemYield);
  const worth = (i: number) => m.hold * (land(i) + (b.build[i] & BUILD.MINE ? (rules.mineYield - rules.mineUpkeep) : 0) + (b.build[i] & (BUILD.SHIELD | BUILD.FORT | BUILD.GATE) ? 2 : 0)) + (b.build[i] & BUILD.CORE ? m.home : 0);
  /** What a protection of `s` in system `at` saves. `now` is the protection without it. */
  const guards = (at: number, s: number, now: (i: number) => number, area: readonly number[] = [at, ...linked(b, at)]): number => {
    let v = 0;
    for (const i of area) if (b.owner[i] === me) { const t = danger4(i); if (t && t < MAX_SHIP && t <= s && t > now(i)) v += worth(i); }
    return v;
  };
  /**
   * What a shield or fortress saves in the long run, by what is known from Antiyoy: put them near the enemy before the attack comes,
   * not where another one already protects, on choke points and what is worth most, and only as strong as the neighbours can get.
   * Fleets do not count as protection here, because one that has to stay costs far more upkeep than a shield.
   */
  let open = 0, edge = 0;
  if (m.grid) for (const i of owned) for (const j of linked(b, i)) if (b.owner[j] !== me) { edge++; if (!b.owner[j]) open++; }
  const calm = 1 - (m.settled * open) / Math.max(1, edge);
  const stands = new Map<number, number>(), standsAt = (i: number) => { let d = stands.get(i); if (d === undefined) stands.set(i, (d = standing(w, i, mine))); return d; };
  const areas = new Map<number, readonly number[]>(), areaOf = (at: number) => { let a = areas.get(at); if (!a) areas.set(at, (a = covered(w, at))); return a; };
  const screens = (at: number, s: number): number => {
    let v = 0;
    for (const i of areaOf(at)) {
      if (know.near[i] > m.depth) continue;
      const have = standsAt(i), t = know.might[i];
      if (have >= s || have >= t) continue;
      v += ((worth(i) + m.choke * Math.min(8, cutOff(w, i, mine, know))) / Math.max(1, know.near[i])) * (t <= s ? 1 : 0.3);
    }
    return v * calm;
  };
  const prizes = new Map<number, number>();
  /** What it is worth to take a system. */
  const prize = (i: number): number => {
    const old = prizes.get(i);
    if (old !== undefined) return old;
    const o = b.owner[i];
    let v = m.land * land(i) + (isStorm(b.wreck[i]) ? rules.stormReward : 0) + (know.border[i] && !o ? m.claim : 0), cutHome = false;
    for (const j of linked(b, i)) if (b.owner[j] === me) { v += m.snug; if (!mine.has(j)) cutHome = true; }
    if (cutHome) v += m.join;
    let far = 9;
    for (const j of know.cores) far = Math.min(far, distance(i, j));
    v += m.hunt * (9 - far);
    if (o) {
      const p = power(o);
      v += m.hurt * land(i) + m.kill * b.ship[i] * 10 + m.cut * cutOff(w, i, p, know);
      if (b.build[i] & BUILD.CORE) v += m.core;
      if (b.build[i] & BUILD.MINE) v += m.loot * (rules.mineYield - rules.mineUpkeep);
      if (b.build[i] & (BUILD.SHIELD | BUILD.FORT | BUILD.GATE)) v += m.loot * 3;
    }
    v *= 1 - burns(i);
    prizes.set(i, v);
    return v;
  };
  const guarded = (i: number) => against(w, i, power);
  /** What it costs that a fleet may not live long in this place. */
  const risk = (i: number, s: number) => { const t = danger4(i); return t > s ? m.risk * s * 10 : t === s ? m.risk * m.duel * 10 : 0; };
  const flare = (i: number, s: number) => (danger >= 0 && wedgeOf(i) === danger ? 8 / s : 0) + burns(i) * 12 * s;

  const afford = (price: number, upkeep: number, turns: number) => energy >= price && energy - price + (money.net - upkeep) * turns >= 0;
  // Keep the front line connected. A ship further back cannot win a head-on tie on the marked lane.
  const nerve = (m.nerve ?? 0.5) * (1 - rules.tieDraw) - 1e-6;
  for (const mark of w.breakthroughs ?? []) {
    if (mark.by !== me || mark.chance < nerve || friends(w, me, b.owner[mark.to]) || burns(mark.to) === 1) continue;
    const ready = mark.from < 0 ? fleets : fleets.filter((i) => i === mark.from);
    for (const from of ready) if (b.ship[from] === MAX_SHIP && reach(w, from, power).has(mark.to)) return { k: "move", from, to: mark.to };
    const extra = shipDef(w.content, MAX_SHIP).upkeep - shipDef(w.content, MAX_SHIP - 1).upkeep;
    if (!afford(costOf(w, me, "ship1"), extra, m.turns)) continue;
    for (const at of ready) if (b.ship[at] === MAX_SHIP - 1 && mine.has(at) && linked(b, at).includes(mark.to)) return { k: "build", at, what: "ship1" };
  }

  // ---- fleets
  let front: Int16Array | undefined;
  let best: Order | null = null, top = 0;
  const offer = (o: Order, v: number) => { v += luck(); if (v > top) { top = v; best = o; } };
  // In Burning Suns launch from a friendly star. Price the whole merge before buying the first fleet.
  const prices = [0];
  const reinforce = (at: number) => {
    if (w.start[at] !== me || !mine.has(at) || b.done[at] || isStorm(b.wreck[at])) return;
    const have = b.ship[at];
    for (const to of linked(b, at)) {
      if (!b.owner[to] || friends(w, me, b.owner[to]) || burns(to) === 1) continue;
      const need = Math.min(MAX_SHIP, Math.floor(guarded(to)) + 1) - Number(w.strong === me);
      if (need <= Math.max(1, have)) continue;
      const count = need - have, upkeep = fleetUpkeep(w, me, need) - fleetUpkeep(w, me, have);
      while (prices.length <= count) prices.push(prices.at(-1)! + fleetCost(w, me, 1, prices.length - 1));
      if (afford(prices[count], upkeep, m.turns)) offer({ k: "build", what: "ship1", at }, prize(to) - risk(to, need) - prices[count] * m.price - upkeep * m.keep);
    }
  };
  for (const from of fleets) {
    if (w.suns) reinforce(from);
    const s = b.ship[from], all = reach(w, from, power), memo = new Map<number, number>();
    b.ship[from] = 0;
    const without = (i: number) => { let d = memo.get(i); if (d === undefined) memo.set(i, (d = defence(w, i, mine))); return d; };
    const leaves = m.expose * guards(from, s, without);
    for (const to of all.keys()) {
      if (to === from) continue;
      // Probably a lost tie, so this fleet can do something better.
      if (s === MAX_SHIP && w.breakthroughs?.some((x) => x.by === me && x.to === to && (x.from < 0 || x.from === from) && x.chance < nerve)) continue;
      if (b.owner[to] !== me) {
        const d = guarded(to);
        offer({ k: "move", from, to }, prize(to) - m.waste * Math.max(0, s - 1 - d) - risk(to, s) - leaves - flare(to, s) + flare(from, s));
      } else if (b.ship[to]) {
        // Joining is only useful against something that neither can beat.
        const both = b.ship[to] + s, extra = shipDef(w.content, both).upkeep - shipDef(w.content, s).upkeep - shipDef(w.content, b.ship[to]).upkeep;
        if (energy + (money.net - extra) * m.turns < 0) continue;
        let v = 0;
        for (const j of linked(b, to)) if (b.owner[j] !== me && !friends(w, me, b.owner[j])) { const d = guarded(j); if (!beats(Math.max(s, b.ship[to]), d) && beats(both, d)) v = Math.max(v, prize(j)); }
        if (v) offer({ k: "move", from, to }, m.merge * v * (b.done[to] ? 0.4 : 1) - extra * m.keep - leaves);
      } else {
        front ??= frontDistances(w, me, m.settle);
        const storm = isStorm(b.wreck[to]) ? rules.stormReward + m.land * land(to) : 0;
        offer({ k: "move", from, to }, storm + m.guard * guards(to, s, without) - leaves + m.march * (front[from] - front[to]) - 0.6 - flare(to, s) + flare(from, s));
      }
    }
    b.ship[from] = s;
  }
  if (best) return best;

  // ---- energy
  const now = new Map<number, number>(), current = (i: number) => { let d = now.get(i); if (d === undefined) now.set(i, (d = defence(w, i, mine))); return d; };
  for (const what of shopFor(w)) {
    if (!isShip(what)) continue;
    const s = Number(what[4]), price = costOf(w, me, what), upkeep = shipDef(w.content, s).upkeep;
    if (!afford(price, upkeep, m.turns)) continue;
    const bill = price * m.price + upkeep * m.keep;
    for (const at of sites(w, me, what, power).keys()) {
      if (b.owner[at] !== me) {
        const d = guarded(at);
        if (s > 1 && beats(s - 1, d)) continue;
        offer({ k: "build", what, at }, prize(at) - risk(at, s) - bill + m.army);
      } else {
        if (w.suns && !b.ship[at]) reinforce(at);
        const have = b.ship[at], more = have ? shipDef(w.content, have + s).upkeep - shipDef(w.content, have).upkeep : upkeep;
        if (have && !afford(price, more, m.turns)) continue;
        const storm = isStorm(b.wreck[at]) ? rules.stormReward + m.land * land(at) : 0, saves = m.guard * guards(at, have + s, current);
        if (storm || saves) offer({ k: "build", what, at }, storm + saves - price * m.price - more * m.keep + (have ? 0 : m.army));
      }
    }
  }
  // Minerals are only for improvements, so they are cheaper than energy.
  const mines = costOf(w, me, "mine"), purse = x ? x.minerals : energy, rate = x ? 0.5 : 1, room = (price: number, upkeep: number, turns: number) => (x ? purse >= price && energy + (money.net - upkeep) * turns >= 0 : afford(price, upkeep, turns));
  const digs = (at: number) => (!x || b.land[at] === LAND.SUN || b.land[at] === LAND.GIANT ? (rules.mineYield - rules.mineUpkeep) : b.land[at] === LAND.DWARF ? x.mineMinerals * need : x.science ? x.mineScience : 0);
  if (purse >= mines) for (const at of sites(w, me, "mine", power).keys()) offer({ k: "build", what: "mine", at }, m.mine * digs(at) - mines * rate - (danger4(at) > current(at) ? m.fear : 0) - burns(at) * 200);
  for (const [what, d, upkeep] of [["shield", rules.shieldDefence, rules.shieldUpkeep], ["fort", rules.fortDefence, rules.fortUpkeep]] as const) {
    const price = costOf(w, me, what);
    if (room(price, upkeep, m.turns)) for (const at of sites(w, me, what, power).keys()) if (!w.fire?.has(at)) offer({ k: "build", what, at }, m.wall * guards(at, d, current, areaOf(at)) + (m.grid ? m.grid * screens(at, d) : 0) - price * rate - upkeep * m.keep);
  }
  const gate = costOf(w, me, "gate");
  if (m.gate > 0 && room(gate, rules.gateUpkeep, 8)) {
    // Gates belong far apart: one at home, and one behind each front.
    const far = new Int16Array(SIZE).fill(99), start = owned.filter((i) => b.build[i] & BUILD.GATE), from = start.length ? start : owned.filter((i) => b.build[i] & BUILD.CORE);
    for (const i of from) far[i] = 0;
    for (const i of from) for (const j of linked(b, i)) if (b.owner[j] === me && far[j] > far[i] + 1) { far[j] = far[i] + 1; from.push(j); }
    for (const at of sites(w, me, "gate", power).keys()) if (far[at] < 99) offer({ k: "build", what: "gate", at }, m.gate * (far[at] - 4) - gate * rate - rules.gateUpkeep * m.keep - (danger4(at) > current(at) ? m.fear : 0));
  }
  return best;
}

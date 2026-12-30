import { armyOf, FINALE, shielded, sizeOf, UNIT_IDS, UNITS, type Army, type Finale, type Node, type Unit } from "./finale.ts";
import { EXPERT_ORDER_SECONDS } from "./spec.ts";

type Order = { from: number; to: number } | { from: number; unit: Unit };
interface Traffic { mine: Army; rivals: Army; nearby: Army; arrivals: { ours: boolean; army: Army; seconds: number }[] }

const tenth = (n: number) => Math.round(n * 10) / 10;
const visible = (a: Army) => armyOf(tenth(a.dart), tenth(a.tank), tenth(a.bomber));
const full = (a?: Army) => Math.round(sizeOf(a)) >= FINALE.full;
const output = (n: Node) => n.building === "yard" ? 1 + (FINALE.yard - 1) * n.level : 1;
const fort = (n: Node) => n.building === "fort" ? FINALE.fort : 1;
function flight(from: Node, to: Node, army: Army): number {
  const speed = Math.min(...UNIT_IDS.filter((u) => army[u] > 0).map((u) => UNITS[u].speed));
  return Math.max(0.5, Math.hypot(from.x - to.x, from.y - to.y)) / speed;
}
function add(to: Army, army: Army, weight = 1): Army {
  for (const u of UNIT_IDS) to[u] += weight * army[u];
  return to;
}

/** Relative numbers needed in a duel, allowing for armour and the ships each type beats. */
function damage(a: Unit, b: Unit): number {
  return (UNITS[a].beats === b ? FINALE.beats : 1) / UNITS[b].life;
}
function advantage(a: Army, b: Army, attack: number, defence: number): number {
  if (!sizeOf(b)) return Infinity;
  if (!sizeOf(a)) return 0;
  let given = 0, taken = 0;
  for (const u of UNIT_IDS) for (const v of UNIT_IDS) {
    const pairs = a[u] * b[v];
    given += pairs * damage(u, v);
    taken += pairs * damage(v, u);
  }
  return sizeOf(a) / sizeOf(b) * Math.sqrt(attack * given / (defence * taken));
}

/** The best reply to the local fleet mix. Keep the line running when the difference is small. */
function counter(foes: Army, current: Unit): Unit {
  const value = armyOf();
  for (const u of UNIT_IDS) for (const v of UNIT_IDS) value[u] += foes[v] * Math.sqrt(damage(u, v) / damage(v, u));
  value[current] += Math.max(1, sizeOf(foes) * 0.07);
  return UNIT_IDS.reduce((best, u) => value[u] > value[best] ? u : best, current);
}

/** Use the public map precision. Nobody can see how far along a base is in building its next ship. */
function observe(f: Finale, side: number) {
  const { nodes, moves } = f.state, mix = armyOf();
  const traffic = nodes.map((n): Traffic => {
    const mine = armyOf(), rivals = armyOf();
    for (const [id, army] of Object.entries(n.armies)) add(+id === side ? mine : rivals, visible(army));
    add(mix, rivals, 0.5);
    if (!n.gone && n.owner >= 0 && n.owner !== side) mix[n.make] += 3 * output(n);
    return { mine, rivals, nearby: { ...rivals }, arrivals: [] };
  });
  for (const m of moves) {
    const army = visible(m.army), target = traffic[m.to], ours = m.side === side;
    const seconds = (1 - Math.round(m.at * 1000) / 1000) * flight(nodes[m.from], nodes[m.to], army);
    target.arrivals.push({ ours, army, seconds });
    if (!ours) { add(mix, army, 0.5); add(target.nearby, army); }
  }
  return { traffic, mix };
}

/** A launch may already be won by a fleet on its way. Count arrivals shortly after us too. */
function expected(t: Traffic, seconds: number) {
  const mine = { ...t.mine }, rivals = { ...t.rivals };
  for (const m of t.arrivals) if (m.seconds <= seconds + 4) add(m.ours ? mine : rivals, m.army, m.seconds > seconds + 1 ? 0.75 : 1);
  return { mine, rivals };
}

function decide(f: Finale, side: number): Order | undefined {
  const s = f.state, { nodes } = s, last = s.act === s.acts, left = tenth(s.left);
  const crowns = s.crowns.map(tenth), lead = Math.max(1, ...crowns), homeless = !f.held(side);
  const { traffic, mix } = observe(f, side), all = nodes.map((_, i) => i);
  const border = (n: Node) => n.next.some((i) => !nodes[i].gone && !nodes[i].home && nodes[i].owner !== side);
  let best: Order | undefined, high = 0;
  let landing: Order | undefined, lightest = Infinity;
  function offer(value: number, order: Order) {
    if (value > high) { high = value; best = order; }
  }

  for (const from of all) {
    const base = nodes[from], here = traffic[from], count = sizeOf(here.mine);
    if (base.gone) continue;
    if (base.owner === side && count < FINALE.full && (!(last || base.doomed) || left > 10)) {
      const foes = add({ ...mix }, here.nearby, 1.2);
      for (const i of base.next) add(foes, traffic[i].nearby, 0.8);
      const unit = counter(foes, base.make);
      if (unit !== base.make) offer(9 + output(base) * 4 + (base.home ? 3 : 0), { from, unit });
    }
    // The map preserves whether a fleet can launch and its slowest ship, even for a damaged fleet.
    const fleet = base.armies[side];
    if (sizeOf(fleet) < 1) continue;
    const danger = sizeOf(expected(here, 5).rivals) > 1;
    const escape = base.doomed && left <= Math.min(FINALE.warning, 8 + Math.min(14, count / 2));
    const stranded = base.home && homeless && full(fleet);
    for (const to of base.home && homeless ? all : base.next) {
      const target = nodes[to];
      if (target.gone || (target.home && target.owner !== side) || to === from || shielded(s, target, side)) continue;
      const seconds = flight(base, target, fleet);
      if ((last || target.doomed) && seconds >= left) continue;
      const { mine, rivals } = expected(traffic[to], seconds), friends = sizeOf(mine), enemy = sizeOf(rivals);
      const yard = target.building === "yard" ? target.level : 0;
      const send = { from, to };
      // Without land, even a distant planet is legal. A full home must try the weakest timely defence.
      if (stranded) {
        const weight = enemy * fort(target) + seconds / 100;
        if (weight < lightest) { lightest = weight; landing = send; }
        continue;
      }
      if (target.owner === side) {
        if (escape && !target.doomed) {
          offer(30 + Math.min(count, 40) * 0.3 - seconds * 0.22 + (target.home ? 0 : 1.6) + yard * 0.5 - Math.min(enemy, 12) * 0.15, send);
        } else if (enemy > 0) {
          if (friends >= enemy * 1.25 || advantage(add(mine, here.mine), rivals, fort(target), 1) < 0.95) continue;
          offer(9 + yard - seconds * 0.3 - (danger ? 5 : 0), send);
        } else if (count >= 5 && !danger && !(target.doomed && left < FINALE.warning)) {
          // Move reserves towards a border, never back and forth between safe planets.
          if (base.home && ((count >= 7 && friends < FINALE.full) || s.shield)) {
            offer(2 + Math.min(count, 24) * 0.16 + yard * 0.7 + (border(target) ? 1.6 : 0) - Math.min(friends, 15) * 0.08 - seconds * 0.08, send);
          } else if (!base.home && !target.home && !border(base) && border(target)) offer(1 + Math.min(count, 30) * 0.12 - 0.06 * seconds, send);
        }
        continue;
      }
      if (target.doomed && left < Math.max(13, seconds + 7)) continue;
      if (target.owner >= 0 && !friends) {
        const builds = seconds * output(target) / UNITS[target.make].every;
        rivals[target.make] += Math.min(Math.max(0, FINALE.full - enemy), builds);
      }
      const boost = homeless ? FINALE.brave : 1;
      if (friends && advantage(mine, rivals, boost, fort(target)) > 1.16) continue;
      const odds = advantage(add(mine, here.mine), rivals, boost, fort(target));
      const urgent = (last && left < seconds + 14 && crowns[side] < lead) || (s.grip && s.grip.side !== side);
      if (!escape && !urgent && odds < (count < FINALE.full ? 1.65 : 0.8)) continue;
      const prize = target.owner < 0 ? 8 : 5 * crowns[target.owner] / lead;
      const cost = seconds * 0.43 + Math.min(24, sizeOf(rivals)) * 0.24 + (odds < 1 ? 9 : 0);
      const value = 9 + prize + yard * 3.5 + Math.min(3, odds) * 1.3 + Math.min(35, count) * 0.06;
      const risk = !base.home && base.owner === side ? (danger ? 3 : 0) + output(base) * 0.4 : 0;
      offer(value - cost + (escape ? 16 + Math.min(count, 40) * 0.3 : -risk) + (urgent ? 4 : 0) + (homeless ? 2 : 0), send);
    }
  }
  return landing ?? best;
}

/** Only the thinking delay belongs to the bot. A restored battle gets a fresh first look. */
const waits = new WeakMap<Finale, number[]>();
export function commandExpert(f: Finale, side: number, rng: () => number, dt: number): void {
  if (f.state.phase !== "map" || dt <= 0) return;
  let times = waits.get(f);
  if (!times) { times = []; waits.set(f, times); }
  if (times[side] === undefined) {
    const home = f.state.nodes.find((n) => n.home && n.owner === side);
    const stuck = !f.held(side) && full(home?.armies[side]);
    times[side] = stuck ? 0 : rng() * EXPERT_ORDER_SECONDS;
  }
  times[side] -= dt;
  if (times[side] > 1e-8) return;
  times[side] = EXPERT_ORDER_SECONDS;
  const order = decide(f, side);
  if (!order) return;
  if ("unit" in order) f.setMake(side, order.from, order.unit);
  else f.send(side, order.from, order.to);
}

import { scout, think } from "./bots.ts";
import { addOrder, copyDraft, merge, type Draft, type Layers } from "./drafts.ts";
import { SIZE } from "./map.ts";
import type { Mind, Mood } from "./minds.ts";
import { relocate, resolve } from "./resolve.ts";
import { BUILD, budget, friends, isStorm, linked, powered, shipDef, standing, systemYield, type Order, type World } from "./rules.ts";

/** What a bot knows when it makes a plan. All of this is known to everybody. */
export interface Outlook {
  /** The galaxy as it looks in a plan. */
  world(d: Layers): World;
  /** What everybody else has when the round starts. */
  start: Draft; energyOf(owner: number): number;
  danger: number; rng: () => number;
}

/** The same mind in another mood, so that the plans to choose from really differ. */
const MOODS: ((m: Mind) => Partial<Mind>)[] = [
  () => ({}),
  (m) => ({ risk: m.risk * 0.3, expose: m.expose * 0.3, hurt: m.hurt * 1.6, cut: m.cut * 2, core: m.core * 1.5 }),
  (m) => ({ guard: m.guard * 2 + 0.3, wall: m.wall * 2 + 0.6, risk: m.risk * 2, expose: m.expose * 1.5 }),
  (m) => ({ mine: m.mine * 1.5, price: m.price * 2 + 0.2, keep: m.keep * 2 }),
  (m) => ({ price: m.price * 0.3, turns: Math.max(1, m.turns * 0.5), army: m.army + 6 }),
  // Dig in: only useful for a mind that knows about it.
  (m) => ({ grid: m.grid * 3, wall: m.wall * 1.5 }),
];
/** Only when there is a tie to fight out: always go for it, or never. */
const DARES: Partial<Mood>[] = [{}, { nerve: 0 }, { nerve: 2 }];
/** Makes one whole plan. `loose` makes it choose less strictly, so that plans differ. */
function draw(o: Outlook, from: Draft, me: number, energy: number, m: Mood, loose: number): { d: Draft; orders: Order[] } {
  const d = copyDraft(from), w = o.world(d), orders: Order[] = [];
  d.energy = energy;
  while (orders.length < 70) {
    const next = think(w, me, d.energy, m, o.rng, o.danger, 0, loose);
    if (!next || !addOrder(w, d, me, next)) break;
    orders.push(next);
  }
  return { d, orders };
}

/** What a position is worth to an owner, in energy. */
function value(w: World, owner: number, energy: number, m: Mind, near?: Uint8Array): number {
  const b = w.board, power = powered(w, owner), money = budget(w, owner, power), broke = energy + money.net < 0;
  if (!power.size) return -m.home;
  let v = m.vEnergy * (broke ? 0 : energy) + m.vNet * Math.max(-10, money.net);
  for (let i = 0; i < SIZE; i++) {
    if (b.owner[i] !== owner) continue;
    const on = power.has(i) ? 1 : 0.4;
    v += on * (m.vLand * (isStorm(b.wreck[i]) ? 0.5 : systemYield(w, i) || 0.5) + (b.build[i] & (BUILD.SHIELD | BUILD.FORT | BUILD.GATE) ? 5 : 0));
    if (m.vSafe && near && near[i] <= m.depth && on === 1) v += (m.vSafe * standing(w, i, power)) / Math.max(1, near[i]);
    if (b.ship[i] && !broke) v += on * m.vFleet * shipDef(w.content, b.ship[i]).cost;
  }
  return v;
}

/**
 * Makes several plans, guesses what the neighbours are up to, and carries out every combination with the real rules.
 * Returns the plan that holds up best on average.
 */
export function planAhead(o: Outlook, mine: Draft, me: number, m: Mind, plans: number, guesses = 3): Order[] {
  const tense = !!o.world(o.start).breakthroughs?.some((x) => x.by === me), dare = (n: number) => (tense ? DARES[(n + Math.floor(n / MOODS.length)) % DARES.length] : {});
  const own = Array.from({ length: plans }, (_, n) => draw(o, mine, me, mine.energy, { ...m, ...MOODS[n % MOODS.length](m), ...dare(n) }, n < MOODS.length ? 0.3 : 1 + n));
  if (plans < 2) return own[0].orders;
  const w0 = o.world(o.start), close = scout(w0, me).near, b = w0.board, near = new Set<number>(), rivals: number[] = [];
  for (let i = 0; i < SIZE; i++) {
    if (b.owner[i] !== me) continue;
    for (const j of linked(b, i)) { near.add(b.owner[j]); for (const k of linked(b, j)) near.add(b.owner[k]); }
  }
  for (const x of near) if (x && x !== me) rivals.push(x);
  const minds = Array.from({ length: guesses }, (_, g) => rivals.map((x) => ({ x, d: draw(o, o.start, x, o.energyOf(x), m, g * 2).d })));
  const total = own.map(() => 0);
  // The same luck for every plan, and spread evenly over the guesses.
  const shift = w0.breakthroughs ? o.rng() : 0;
  minds.forEach((guess, g) => own.forEach(({ d }, n) => {
    const now: Layers = { owners: o.start.owners.slice(), ships: o.start.ships.slice(), builds: o.start.builds.slice(), wrecks: o.start.wrecks.slice(), done: o.start.done };
    const w = o.world(now), claims = merge(o.start.owners, now, d, me), energy = new Map([[me, d.energy]]);
    for (const { x, d: theirs } of guess) { claims.push(...merge(o.start.owners, now, theirs, x)); energy.set(x, theirs.energy); }
    const { gains, fallen } = resolve(w, claims, undefined, () => (g + shift) / guesses);
    for (const [x, e] of gains) energy.set(x, (energy.get(x) ?? o.energyOf(x)) + e);
    for (const x of fallen.keys()) { energy.set(x, 0); relocate(w, x, () => 0.5); }
    let v = value(w, me, energy.get(me)!, m, close);
    for (const x of rivals) v -= (friends(w, me, x) ? -0.3 : m.vRival) * value(w, x, energy.get(x)!, m);
    total[n] += v;
  }));
  let best = 0;
  // A small preference for the plan that the bot liked best itself.
  total.forEach((v, n) => { if (v / guesses > total[best] / guesses + (best === 0 ? 1 : 0)) best = n; });
  return own[best].orders;
}

import { AROUND, SIZE } from "./map.ts";
import { BUILD, MAX_SHIP, beats, budget, defence, friends, linked, powerCache, reach, reasons, shielded, shipDef, systemYield, total, type Why, type World } from "./rules.ts";
import type { Hop } from "./drafts.ts";
import { DOUBT } from "./suns.ts";

/** What your plan will do, as far as you can know it while everybody else still plans in secret. */

/** go = nobody can stop it. risk = somebody else can get there too, or can defend it better. burn = it works, and then the sun swallows it. */
export type Luck = "go" | "risk" | "burn";
export interface Claimed { at: number; from: number; strength: number; attack: boolean; luck: Luck; /** Why your fleet is this strong, and what it has to beat as far as you can see. */ mine: Why; wall: Why }
export interface Forecast {
  claims: Claimed[];
  /** Your own systems that somebody can take this round. */
  danger: number[];
  /** Your own systems that burn at the end of this round. */
  burning: number[];
  /** Systems at risk later or under a flickering sun, and the ones that a shield or Capital saves. */
  later: number[]; safe: number[];
  /** Systems now, and after this round when nobody gets in your way. */
  now: number; then: number;
  /** Energy that comes in at the start of the next round. */
  income: number;
}
/** Who can fly where this round, with the fleets that everybody has now. Kept for a whole round, because it takes a while. */
export function threats(start: World): Map<number, number>[] {
  const b = start.board, power = powerCache(start), out: Map<number, number>[] = [];
  for (let i = 0; i < SIZE; i++) {
    const o = b.owner[i];
    if (!o || !b.ship[i]) continue;
    const best = (out[o] ??= new Map());
    for (const to of reach(start, i, power).keys()) if (b.owner[to] !== o) best.set(to, Math.max(best.get(to) ?? 0, b.ship[i]));
  }
  // New fleets can go straight into the next system, so everybody can claim what is next to them.
  for (let i = 0; i < SIZE; i++) if (b.owner[i]) for (const j of linked(b, i)) if (b.owner[j] !== b.owner[i] && beats(1, defence(start, j, power(b.owner[j])))) { const best = (out[b.owner[i]] ??= new Map()); best.set(j, Math.max(best.get(j) ?? 0, 1)); }
  return out;
}

type Threats = readonly (Map<number, number> | undefined)[];
/** Can a rival get here with at least this strength? */
const rival = (w: World, against: Threats, me: number, i: number, strength: number) =>
  against.some((m, o) => m && !friends(w, me, o) && (m.get(i) ?? 0) >= strength);

export interface Option { at: number; kind: "join" | "earn" | "race" | "blaze" | "strike"; n?: number }
/** A shield saves neighbors, never the bursting star. Its own countdown can outlast an overlapping blast. */
const burnsIn = (w: World, i: number, protectedHere: boolean) => (protectedHere ? w.suns?.[i] : w.fire?.get(i)) ?? 0;
/** The choice before you move. Project only the open lanes, never another player's secret orders. */
export function options(w: World, from: number, against: Threats): Option[] {
  const b = w.board, me = b.owner[from], power = powerCache(w), out: Option[] = [];
  for (const at of reach(w, from, power).keys()) {
    if (w.suns?.[at] === 1) { out.push({ at, kind: "blaze" }); continue; }
    if (b.owner[at] === me) {
      if (b.ship[at]) out.push({ at, kind: "join", n: b.ship[from] + b.ship[at] });
      continue;
    }
    if (w.fire?.get(at) === 1) {
      // Its neighbours only protect it once the destination belongs to us.
      const owner = Array.from({ length: SIZE }, (_, i) => i === at ? me : b.owner[i]);
      if (!shielded({ ...w, board: { ...b, owner } }, at, power(me))) { out.push({ at, kind: "blaze" }); continue; }
    }
    if (b.owner[at]) out.push({ at, kind: "strike", n: defence(w, at, power(b.owner[at])) });
    else if (rival(w, against, me, at, b.ship[from] + Number(w.strong === me))) out.push({ at, kind: "race" });
    else if (!b.wreck[at] && !w.lit) out.push({ at, kind: "earn", n: systemYield(w, at) });
  }
  return out;
}

/** `start` is the galaxy as everybody knows it, and `plan` the same one after your orders. */
export function forecast(start: World, plan: World, me: number, moves: readonly Hop[], against: Threats): Forecast {
  const a = start.board, b = plan.board, power = powerCache(plan), before = powerCache(start), claims: Claimed[] = [], danger: number[] = [], burning: number[] = [], later: number[] = [], safe: number[] = [], strong = plan.strong === me ? 1 : 0;
  let now = 0, then = 0;
  for (let i = 0; i < SIZE; i++) {
    if (a.owner[i] === me) now++;
    if (b.owner[i] !== me) continue;
    const fire = plan.fire?.has(i), left = fire ? burnsIn(plan, i, !!(b.build[i] & BUILD.CORE) || shielded(plan, i, power(me))) : 0;
    if (left === 1) burning.push(i);
    else { then++; if (fire) (left ? later : safe).push(i); }
    if (a.owner[i] === me) { if (against.some((m, o) => m && o !== me && !friends(start, me, o) && m.has(i) && beats(m.get(i)!, defence(plan, i, power(me))))) danger.push(i); continue; }
    const from = moves.findLast((m) => m.to === i)?.from ?? AROUND[i].find((j) => j >= 0 && b.owner[j] === me) ?? i, holder = a.owner[i], s = b.ship[i] + strong;
    // Whoever lives here can still bring a fleet of their own.
    const help = holder ? linked(a, i).some((j) => a.owner[j] === holder && a.ship[j] + 1 >= s) || !beats(s, defence(start, i, before(holder)) + 1) : false;
    const wall = holder ? reasons(start, i, before(holder)) : [], mine: Why = [["fleet", b.ship[i]], ...(strong ? [["card", 1]] : [])] as Why; if (holder && b.ship[i] >= MAX_SHIP && total(mine) <= total(wall)) mine.push(["max", total(wall) + 1 - total(mine)]);
    claims.push({ at: i, from, mine, wall, strength: b.ship[i], attack: holder > 0, luck: left === 1 ? "burn" : left === DOUBT || rival(start, against, me, i, s) || help ? "risk" : "go" });
  }
  return { claims, danger, burning, later, safe, now, then, income: budget(plan, me, power(me)).net };
}
/** Systems of others that this fleet could fly to if it were stronger, and how strong it has to be. */
export function walls(w: World, from: number): Map<number, number> {
  const b = w.board, me = b.owner[from], out = new Map<number, number>(), power = powerCache(w), can = reach(w, from, power), range = shipDef(w.content, b.ship[from]).range, steps = new Map([[from, 0]]), queue = [from];
  for (const i of queue) {
    const n = steps.get(i)! + 1;
    if (n > range) continue;
    for (const j of linked(b, i)) {
      if (steps.has(j)) continue;
      steps.set(j, n);
      if (b.owner[j] === me && w.start[j] === me) queue.push(j);
      else if (b.owner[j] && !can.has(j) && !friends(w, me, b.owner[j])) out.set(j, defence(w, j, power(b.owner[j])) + 1);
    }
  }
  return out;
}

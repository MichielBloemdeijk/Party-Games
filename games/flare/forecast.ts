import { AROUND, SIZE } from "./map.ts";
import { BUILD, MAX_SHIP, beats, budget, defence, friends, linked, powerCache, reach, reasons, shielded, shipDef, total, type Why, type World } from "./rules.ts";
import type { Hop } from "./drafts.ts";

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
  /** Your own systems that burn in a later round, and the ones that a shield or your Capital saves from any fire. */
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

/** `start` is the galaxy as everybody knows it, and `plan` the same one after your orders. */
export function forecast(start: World, plan: World, me: number, moves: readonly Hop[], against: readonly (Map<number, number> | undefined)[]): Forecast {
  const a = start.board, b = plan.board, power = powerCache(plan), before = powerCache(start), claims: Claimed[] = [], danger: number[] = [], burning: number[] = [], later: number[] = [], safe: number[] = [], strong = plan.strong === me ? 1 : 0;
  let now = 0, then = 0;
  /** Can somebody who is not a friend get here with at least this strength? */
  const rival = (i: number, most: number) => against.some((m, o) => m && o !== me && !friends(start, me, o) && (m.get(i) ?? 0) >= most);
  for (let i = 0; i < SIZE; i++) {
    if (a.owner[i] === me) now++;
    if (b.owner[i] !== me) continue;
    const burns = plan.fire?.get(i) === 1 && !(b.build[i] & BUILD.CORE) && !shielded(plan, i, power(me));
    if (!burns) then++; else burning.push(i);
    if (!burns && plan.fire?.has(i)) (b.build[i] & BUILD.CORE || shielded(plan, i, power(me)) ? safe : later).push(i);
    if (a.owner[i] === me) { if (against.some((m, o) => m && o !== me && !friends(start, me, o) && m.has(i) && beats(m.get(i)!, defence(plan, i, power(me))))) danger.push(i); continue; }
    const from = moves.findLast((m) => m.to === i)?.from ?? AROUND[i].find((j) => j >= 0 && b.owner[j] === me) ?? i, holder = a.owner[i], s = b.ship[i] + strong;
    // Whoever lives here can still bring a fleet of their own.
    const help = holder ? linked(a, i).some((j) => a.owner[j] === holder && a.ship[j] + 1 >= s) || !beats(s, defence(start, i, before(holder)) + 1) : false;
    const wall = holder ? reasons(start, i, before(holder)) : [], mine: Why = [["fleet", b.ship[i]], ...(strong ? [["card", 1]] : [])] as Why; if (holder && b.ship[i] >= MAX_SHIP && total(mine) <= total(wall)) mine.push(["max", total(wall) + 1 - total(mine)]);
    claims.push({ at: i, from, mine, wall, strength: b.ship[i], attack: holder > 0, luck: burns ? "burn" : rival(i, s) || help ? "risk" : "go" });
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

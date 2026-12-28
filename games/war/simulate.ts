import { rngFrom } from "../../core/shared/random.ts";
import { STYLES, decide } from "./bots.ts";
import { Campaign } from "./campaign.ts";
import { Finale, command } from "./finale.ts";
import type { WarRules } from "./spec.ts";

export interface Setup { sides: number; size: number; seed: number; rules?: Partial<WarRules>; styles?: string[]; skill?: number; /** How much better or worse than the others each side is at the games. */ gift?: number[]; sitter?: number; each?: (c: Campaign, rng: () => number) => void }
export interface Outcome { c: Campaign; f: Finale;
  /** Of the finale: how long the map part took, and the share of it that the average side had only their ship. */
  seconds: number; gone: number; strongest: number; ahead: number[]; empty: number; quiet: number; turns: number }
const normal = (rng: () => number) => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());

/** Plays a whole war with simulated people. In a game the best player usually does well, but luck counts as much as `skill` leaves room for. */
export function playWar(o: Setup): Outcome {
  const rng = rngFrom(o.seed), people = Array.from({ length: o.sides }, (_, i) => Array.from({ length: o.size }, (_, k) => `p${i}.${k}`));
  const c = Campaign.start(rng, people, o.rules), s = c.state, skill = new Map(people.flat().map((id) => [id, normal(rng) * (o.skill ?? 0.6) + (o.gift?.[+id.slice(1).split(".")[0]] ?? 0)]));
  const play = (ids: string[]) => { const v = new Map(ids.map((id) => [id, skill.get(id)! + normal(rng)])); return Object.fromEntries([...ids].sort((a, b) => v.get(b)! - v.get(a)!).map((id, i) => [id, i + 1])); };
  const power = people.map((t) => t.reduce((a, id) => a + skill.get(id)!, 0)), ahead: number[] = [];
  let empty = 0, quiet = 0, turns = 0;
  while (s.phase !== "finale") {
    if (s.phase === "twist") { ahead.push(c.leader()); c.pickTwist(s.chooser, s.offer[Math.floor(rng() * s.offer.length)]); }
    o.each?.(c, rng);
    if (c.has("pacts") && s.turn === 1) for (let i = 0; i < o.sides; i++) if (rng() < 0.5) c.makePact(i, Math.floor(rng() * o.sides));
    for (let i = 0; i < o.sides; i++) decide(c, i, STYLES[o.styles?.[i] ?? "mixed"], rng);
    c.bell();
    if (!c.settle(play(Object.keys(s.choices))).length) quiet++;
    turns++; empty += s.sides.filter((_, i) => !c.owned(i).length).length / o.sides;
  }
  const f = Finale.from(rng, c), sharp = people.map(() => 0.5), gone = people.map(() => 0);
  let seconds = 0;
  while (f.state.phase !== "over") {
    if (f.state.phase === "game") { const order = play(people.flat()); f.played([...new Set(Object.keys(order).sort((a, b) => order[a] - order[b]).map((id) => c.sideOf(id)))]); continue; }
    f.tick(0.25); seconds += 0.25;
    for (let i = 0; i < o.sides; i++) { if (i !== o.sitter || (f.state.act === f.state.acts && f.state.left < 40)) command(f, i, rng, 0.25, i === o.sitter ? 3 : sharp[i]); if (!f.held(i)) gone[i] += 0.25; }
  }
  c.finish(f.state.winner);
  return { c, f, seconds, gone: gone.reduce((a, b) => a + b, 0) / o.sides / seconds, strongest: power.indexOf(Math.max(...power)), ahead, empty: empty / turns, quiet: quiet / turns, turns };
}

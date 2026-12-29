import { nowAndThen } from "../../../core/arena/progress.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import type { Fx } from "../schema.ts";
import { FlareSim } from "../sim.ts";

/**
 * Is a match with burning suns still open near the end? Run with `npx tsx games/flare/training/suns.ts [matches] [bots]`.
 * Says how often whoever leads at some moment also wins, and how often the lead changes.
 */
export function measure(matches: number, players: number, tweak: (n: Record<string, number>) => void = () => {}, skill = "medium", mode = "suns", show?: (text: string, result: object) => void) {
  const at = new Map<number, number>(), who = { rounds: 0, leads: 0, last: 0, margin: 0, burnt: 0, fights: 0, falls: 0, top: 0, low: 0, cards: {} as Record<string, number>, bursts: 0, size: 0, ships: 0, energy: 0 };
  const due = nowAndThen(), result = (done: number) => {
    const n = (v: number) => +(v / done).toFixed(2);
    return { players, "leader wins at 1/3": n(at.get(1 / 3) ?? 0), "1/2": n(at.get(1 / 2) ?? 0), "2/3": n(at.get(2 / 3) ?? 0), "5/6": n(at.get(5 / 6) ?? 0), "start of the last": n(at.get(1) ?? 0), leads: n(who.leads), rounds: n(who.rounds), margin: n(who.margin), top: n(who.top), low: n(who.low), ships: n(who.ships), energy: n(who.energy), fights: n(who.fights), falls: n(who.falls), bursts: n(who.bursts), burnt: n(who.burnt), cards: who.cards };
  };
  for (let m = 0; m < matches; m++) {
    if (show && m && due()) show(`${m} of ${matches} matches, so far:`, result(m));
    const content = defaultContent(), fx: Fx[] = [];
    tweak(content.nova.main as unknown as Record<string, number>);
    Object.assign(content.modes[mode], { countdown: 0 });
    const sim = new FlareSim({ content, rng: rngFrom(m * 31 + 5), emit: (f) => fx.push(f) }), s = sim.state, levels = Object.keys(content.levels);
    sim.setBots(players); sim.setBotLevel(skill); sim.setMode(mode); sim.setLevel(levels[m % levels.length]); sim.startMatch(); sim.tick(0.001);
    const size = () => { const n = [...s.seats].map(() => 0); for (const o of s.owners) if (o) n[o - 1]++; return n; }, leaders: number[] = [];
    let round = 0, last = size();
    for (let k = 0; k < 40000 && s.phase === "playing"; k++) {
      if (s.round !== round) { round = s.round; last = size(); leaders.push(last.indexOf(Math.max(...last))); }
      sim.tick(0.05);
    }
    const end = size(), won = [...s.seats].findIndex((id) => s.players.get(id)?.wins), sorted = [...end].sort((x, y) => y - x);
    who.rounds += leaders.length; who.margin += (sorted[0] - sorted[1]) / Math.max(1, sorted[0]); who.top += sorted[0]; who.low += sorted.at(-1)!;
    who.ships += [...s.ships].reduce((n, v) => n + v, 0) / players; who.energy += [...s.players.values()].reduce((n, p) => n + p.energy, 0) / players;
    who.leads += leaders.filter((x, i) => i && x !== leaders[i - 1]).length; who.last += leaders.at(-1) === won ? 0 : 1;
    for (const part of [1 / 3, 1 / 2, 2 / 3, 5 / 6]) if (leaders[Math.floor(leaders.length * part)] === won) at.set(part, (at.get(part) ?? 0) + 1);
    const final = Math.round(content.modes[mode].finalRound); if (leaders[final - 1] === won) at.set(1, (at.get(1) ?? 0) + 1);
    for (const f of fx) if (f.k === "film") { who.fights += f.fights.length; who.falls += f.falls.length; who.bursts += f.bursts.length; for (const x of f.bursts) who.burnt += x.burnt.length; for (const c of f.cards) who.cards[c.id] = (who.cards[c.id] ?? 0) + 1; }
  }
  return result(matches);
}
if (process.argv[1]?.endsWith("suns.ts")) {
  const [, , matches = "40", bots = ""] = process.argv;
  for (const n of bots ? [Number(bots)] : [2, 4, 8]) console.log(measure(Number(matches), n, undefined, undefined, undefined, console.log));
}

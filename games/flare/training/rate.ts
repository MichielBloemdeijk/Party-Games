import { longRun } from "../../../core/arena/progress.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import type { Fighter, Job, Result } from "./match.ts";
import type { Pool } from "./pool.ts";
import { LEVELS } from "./tune.ts";

export interface Rating { name: string; elo: number; wins: number; matches: number; share: number; broke: number; built: Record<string, number> }

/** Lets everybody play against everybody in mixed groups, and works out their Elo ratings. Losing 200 points means winning a duel 1 time in 4. */
export async function rate(pool: Pool, all: Fighter[], matches: number, seed = 1, players = Math.min(4, all.length)): Promise<Rating[]> {
  const rng = rngFrom(seed), groups: number[][] = [];
  for (let n = 0; n < matches; n++) { const ids = all.map((_, i) => i); for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } groups.push(ids.slice(0, players)); }
  const jobs: Job[] = groups.map((g, n) => ({ fighters: g.map((i) => all[i]), level: LEVELS[n % LEVELS.length], seed: seed * 1e6 + n }));
  const ratings = (l: Job[], results: Result[]) => ratingsOf(all, l.map((j) => j.fighters.map((f) => all.indexOf(f))), results);
  return ratings(jobs, await longRun<Job, Result>("flare", jobs, { play: (l, each) => pool.run(l, each), show: (l, r) => table(ratings(l, r)) }));
}

/** The Elo ratings after these matches. `groups` says who played in each. */
function ratingsOf(all: Fighter[], groups: number[][], results: Result[]): Rating[] {
  // The chance to win a match is your strength divided by that of everybody in it. This finds the strengths that fit best.
  let power = all.map(() => 1);
  const won = all.map(() => 0.5), played = all.map(() => 0);
  results.forEach((r, n) => { groups[n].forEach((i) => played[i]++); if (r.winner >= 0) won[groups[n][r.winner]]++; });
  for (let step = 0; step < 300; step++) {
    const sum = all.map(() => 0);
    results.forEach((r, n) => { if (r.winner < 0) return; const t = groups[n].reduce((v, i) => v + power[i], 0); for (const i of groups[n]) sum[i] += 1 / t; });
    power = power.map((_, i) => won[i] / Math.max(1e-9, sum[i]));
    const mid = Math.exp(power.reduce((v, p) => v + Math.log(p), 0) / power.length);
    power = power.map((p) => p / mid);
  }
  const average = (i: number, f: (n: number, k: number) => number) => groups.reduce((v, g, n) => { const k = g.indexOf(i); return k < 0 ? v : v + f(n, k); }, 0) / Math.max(1, played[i]);
  return all.map((f, i) => {
    const built: Record<string, number> = {};
    for (const what of ["ship1", "ship2", "ship3", "ship4", "mine", "shield", "fort", "gate"]) built[what] = Number(average(i, (n, k) => results[n].built[k][what] ?? 0).toFixed(1));
    return { name: f.name, elo: Math.round(1000 + 400 * Math.log10(power[i])), wins: Math.floor(won[i]), matches: played[i], share: average(i, (n, k) => results[n].share[k]), broke: average(i, (n, k) => results[n].broke[k]), built };
  }).sort((a, b) => b.elo - a.elo);
}
export const table = (list: Rating[]) => list.map((r) => `${String(r.elo).padStart(5)}  ${r.name.padEnd(14)} ${(100 * r.wins / Math.max(1, r.matches)).toFixed(0).padStart(3)}% won, ${(100 * r.share).toFixed(0).padStart(2)}% of the galaxy, broke ${r.broke.toFixed(1)}  ${Object.entries(r.built).map(([k, v]) => `${k} ${v}`).join(", ")}`).join("\n");

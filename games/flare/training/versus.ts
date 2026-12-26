import { defaultContent } from "../library.ts";
import type { Content } from "../spec.ts";
import type { Fighter, Job } from "./match.ts";
import type { Pool } from "./pool.ts";
import { LEVELS } from "./tune.ts";

/** Other numbers for the rules, such as { shieldCost: 10 }. */
export type Change = Partial<Content["world"]["main"]>;
export const changed = (change: Change): Content => { const c = defaultContent(); Object.assign(c.world.main, change); return c; };

export interface Verdict { /** Share of the decided matches that A won. 0.5 = equal. */ won: number; /** The real share is within this distance 19 times out of 20. */ margin: number; built: Record<string, number>[] }
/** Two of A against two of B, on the same galaxies with all places swapped. */
export async function versus(pool: Pool, a: Fighter, b: Fighter, matches: number, seed = 1, change?: Change): Promise<Verdict> {
  const content = change && changed(change), sides = [[0, 1, 0, 1], [1, 0, 1, 0]], jobs: Job[] = [];
  for (let n = 0; n < matches; n++) jobs.push({ fighters: sides[n % 2].map((x) => (x ? b : a)), level: LEVELS[(n >> 1) % LEVELS.length], seed: seed * 1e6 + (n >> 1), content });
  const results = await pool.run(jobs), wins = [0, 0], built: Record<string, number>[] = [{}, {}];
  results.forEach((r, n) => {
    if (r.winner >= 0) wins[sides[n % 2][r.winner]]++;
    r.built.forEach((made, k) => { for (const [what, x] of Object.entries(made)) built[sides[n % 2][k]][what] = (built[sides[n % 2][k]][what] ?? 0) + x / (matches * 2); });
  });
  const n = wins[0] + wins[1], won = wins[0] / n;
  return { won, margin: 1.96 * Math.sqrt((won * (1 - won)) / n), built };
}
export const line = (name: string, v: Verdict) => `${name.padEnd(34)} ${(100 * v.won).toFixed(1).padStart(5)}% ±${(100 * v.margin).toFixed(1)}  ${v.built.map((x) => `shield ${(x.shield ?? 0).toFixed(1)} fort ${(x.fort ?? 0).toFixed(1)} mine ${(x.mine ?? 0).toFixed(1)} ship4 ${(x.ship4 ?? 0).toFixed(1)}`).join("  |  ")}`;

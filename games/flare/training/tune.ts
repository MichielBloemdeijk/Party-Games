import { rngFrom } from "../../../core/shared/random.ts";
import { LIBRARY } from "../library.ts";
import type { Mind } from "../minds.ts";
import type { Change } from "./versus.ts";
import { changed } from "./versus.ts";
import type { Fighter, Job, Result } from "./match.ts";
import type { Pool } from "./pool.ts";

export const LEVELS = Object.keys(LIBRARY.levels);
/** The highest useful value, and a scale for numbers that may start at 0. */
const LIMIT: Partial<Record<keyof Mind, number>> = { depth: 4, settled: 1, grid: 5, alarm: 3, settle: 4, turns: 10 }, SCALE: Partial<Record<keyof Mind, number>> = { gate: 6, grid: 0.3, vSafe: 1, choke: 1, settled: 0.5, depth: 1, alarm: 1.5, settle: 1.5, expose: 0.5, risk: 0.4, duel: 0.4, fear: 5 };
const KEYS = (m: Mind) => Object.keys(m) as (keyof Mind)[];
const size = (k: keyof Mind, v: number) => Math.max(Math.abs(v), SCALE[k] ?? 0.3);

/** How well somebody did in a match: winning counts most, and winning by conquest a little more than on size. */
export const points = (r: Result, n: number, players: number): number => ((r.winner === n ? (r.capped ? 0.8 : 1) : 0) + 0.5 * r.share[n]) * (players / 4);

/** Improves a mind by playing varied copies of it against rivals and earlier versions, all on the same galaxies. */
export async function tune(pool: Pool, start: Mind, rivals: Fighter[], opts: { generations: number; copies?: number; matches?: number; seed?: number; plans?: number; /** Numbers that stay as they are. */ fixed?: (keyof Mind)[]; /** Changes the settings of the game. */ change?: Change; log?: (s: string) => void }): Promise<Mind> {
  const { generations, copies = 24, matches = 60, seed = 1, plans = 1, fixed = [], change, log = () => {} } = opts, rng = rngFrom(seed * 7919), hall: Mind[] = [start];
  const bell = () => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(Math.PI * 2 * rng()), keys = KEYS(start), spread = Object.fromEntries(keys.map((k) => [k, 0.35])) as Record<keyof Mind, number>;
  const content = change && changed(change), round = (m: Mind) => Object.fromEntries(keys.map((k) => [k, Number(m[k].toPrecision(3))])) as unknown as Mind;
  let mean = { ...start };
  for (let g = 0; g < generations; g++) {
    const minds = Array.from({ length: copies }, (_, n) => {
      if (!n) return mean;
      const m = { ...mean };
      for (const k of keys) if (!fixed.includes(k)) m[k] = Math.max(0, Math.min(LIMIT[k] ?? 400, m[k] + bell() * spread[k] * size(k, m[k])));
      return m;
    });
    // The same opponents, galaxies and places for every copy.
    const plan = Array.from({ length: matches }, (_, n) => {
      const players = [4, 4, 3, 6, 2][n % 5], others = Array.from({ length: players - 1 }, (): Fighter => (rng() < 0.3 ? rivals[Math.floor(rng() * rivals.length)] : { name: "earlier", plans: rng() < 0.5 ? plans : 1, mind: hall[Math.floor(rng() ** 0.5 * hall.length)] }));
      return { others, level: LEVELS[(n + g) % LEVELS.length], seed: Math.floor(rng() * 1e9), players };
    });
    const jobs: Job[] = minds.flatMap((mind) => plan.map(({ others, level, seed }) => ({ fighters: [{ name: "copy", mind, plans }, ...others], level, seed, content })));
    const results = await pool.run(jobs), score = minds.map((_, n) => plan.reduce((v, p, k) => v + points(results[n * matches + k], 0, p.players), 0) / matches);
    const order = score.map((_, n) => n).sort((a, b) => score[b] - score[a]).slice(0, Math.ceil(copies / 4)), weight = order.map((_, n) => Math.log(order.length + 1) - Math.log(n + 1)), sum = weight.reduce((a, b) => a + b);
    const next = { ...mean };
    for (const k of keys) {
      next[k] = order.reduce((v, n, r) => v + minds[n][k] * weight[r], 0) / sum;
      const wide = Math.sqrt(order.reduce((v, n, r) => v + weight[r] * ((minds[n][k] - mean[k]) / size(k, mean[k])) ** 2, 0) / sum);
      spread[k] = Math.max(0.08, Math.min(0.5, 0.75 * spread[k] + 0.25 * wide));
    }
    log(`${g + 1}: center ${score[0].toFixed(3)}, best ${score[order[0]].toFixed(3)}, average ${(score.reduce((a, b) => a + b) / copies).toFixed(3)}`);
    mean = next;
    // Whoever stops halfway still has these.
    log(`   so far: ${JSON.stringify(round(mean))}`);
    if (g % 3 === 2) hall.push({ ...mean });
  }
  return round(mean);
}

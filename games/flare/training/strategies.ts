// node games/flare/training/strategies.ts [matches] [threads]    plays simple strategies against Experts in Last Empire, in duels and as one of four
import { longRun } from "../../../core/arena/progress.ts";
import { MINDS } from "../minds.ts";
import type { Fighter, Job, Result } from "./match.ts";
import { Pool } from "./pool.ts";
import { LEVELS } from "./tune.ts";

const P = MINDS.planner, RUSH = { ...P, hunt: 2, risk: 0, expose: 0.3, hurt: P.hurt * 2, turns: 3, price: 0.05, mine: P.mine * 0.5 };
const STYLES: Record<string, Fighter["mind"]> = {
  "Rush": RUSH,
  "All in": { ...P, hunt: 4, risk: 0, expose: 0, hurt: P.hurt * 3, turns: 1, price: 0, mine: 0, army: P.army + 8 },
  "Rush, more mines": { ...RUSH, mine: P.mine },
  "Rush, more shields": { ...RUSH, grid: P.grid * 2, wall: 0.6, expose: P.expose },
  "Many mines": { ...P, mine: P.mine * 2.5, fear: 0 },
  "No mines": { ...P, mine: 0 },
  "Many shields": { ...P, grid: P.grid * 3, wall: 0.8, expose: P.expose * 2, guard: P.guard * 2 },
  "No shields": { ...P, grid: 0, wall: 0 },
  "Always fights a tie": { ...P, nerve: 0 },
  "Never fights a tie": { ...P, nerve: 2 },
};
const expert: Fighter = { name: "Expert", mind: P, plans: 12, bold: true }, matches = Number(process.argv[2] ?? 200), jobs: Job[] = [];
// Every strategy gets a turn before the next match, so that the results on the way are fair.
for (let n = 0; n < matches; n++) for (const players of [2, 4]) for (const [name, mind] of Object.entries(STYLES)) {
  const fighters: Fighter[] = Array.from({ length: players }, () => expert); fighters[n % players] = { name, mind, plans: 12 };
  jobs.push({ fighters, level: LEVELS[Math.floor(n / players) % LEVELS.length], seed: 70000 + Math.floor(n / players) });
}

function show(list: Job[], results: Result[]): string {
  const all = list.map((job, n) => ({ job, r: results[n], me: job.fighters.findIndex((f) => f.name !== "Expert") })), lines = [["", "duel (50% is even)", "one of four (25% is even)"]];
  for (const name of Object.keys(STYLES)) lines.push([name, ...[2, 4].map((players) => {
    const own = all.filter((x) => x.job.fighters.length === players && x.job.fighters[x.me].name === name), p = own.filter((x) => x.r.winner === x.me).length / (own.length || 1);
    return `${Math.round(100 * p)}% ±${Math.round(196 * Math.sqrt((p * (1 - p)) / (own.length || 1)))} of ${own.length}`;
  })]);
  const ends = [2, 4].map((players) => { const l = all.filter((x) => x.job.fighters.length === players), n = l.length || 1; return `${players} empires: ${(l.reduce((v, x) => v + x.r.rounds, 0) / n).toFixed(1)} rounds, ${Math.round((100 * l.filter((x) => x.r.capped).length) / n)}% until the last round`; });
  return [...lines.map((l) => l.map((x, n) => x.padEnd(n ? 26 : 22)).join("").trimEnd()), "", ...ends].join("\n");
}
const pool = new Pool(Number(process.argv[3]) || undefined), results = await longRun("flare", jobs, { play: (l, each) => pool.run(l, each), show });
pool.close();
console.log(`\n${show(jobs, results)}`);

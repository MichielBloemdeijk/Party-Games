import { rngFrom } from "../shared/random.ts";
import type { Fighter, Job, Outcome } from "./arena.ts";

export interface Played { job: Job; outcome: Outcome }
export interface Share {
  /** How often they appeared. */ n: number;
  /** The part of the matches that they won. A shared win counts for a part. */ share: number;
  /** The real share is within this distance 19 times out of 20. */ margin: number;
  stats: Record<string, number>;
}
export type Verdict = "too strong" | "too weak" | "fine" | "unsure";

/** Matches in which every bot gets random traits. Because these are independent, a trait's average is not coloured by the others. */
export function mixed(traits: Record<string, string[]>, o: { matches: number; players: number; levels: string[]; mode: string; seed: number }): Job[] {
  const rng = rngFrom(o.seed);
  return Array.from({ length: o.matches }, (_, n) => ({
    fighters: Array.from({ length: o.players }, () => draw(traits, rng)),
    level: o.levels[n % o.levels.length], mode: o.mode, seed: o.seed * 1e6 + n,
  }));
}
const draw = (traits: Record<string, string[]>, rng: () => number): Fighter => Object.fromEntries(Object.entries(traits).map(([k, list]) => [k, list[Math.floor(rng() * list.length)]]));

/** One against one for every pair of values of a trait. Both sides are the same in everything else. */
export function duels(traits: Record<string, string[]>, trait: string, o: { each: number; levels: string[]; mode: string; seed: number }): Job[] {
  const rng = rngFrom(o.seed + 1), jobs: Job[] = [], list = traits[trait];
  list.forEach((a, i) => list.slice(i + 1).forEach((b) => {
    for (let n = 0; n < o.each; n++) {
      const rest = draw(traits, rng), pair = [{ ...rest, [trait]: a }, { ...rest, [trait]: b }];
      jobs.push({ fighters: n % 2 ? pair.reverse() : pair, level: o.levels[Math.floor(n / 2) % o.levels.length], mode: o.mode, seed: o.seed * 1e6 + jobs.length });
    }
  }));
  return jobs;
}

/** Results of all bots that fit. */
export function shareOf(played: Played[], fits: (f: Fighter, j: Job) => boolean): Share {
  let n = 0, sum = 0, squares = 0;
  const stats: Record<string, number> = {};
  for (const { job, outcome } of played) {
    const winners = outcome.place.filter((p) => p === 1).length;
    job.fighters.forEach((f, i) => {
      if (!fits(f, job)) return;
      const won = outcome.place[i] === 1 ? 1 / winners : 0;
      n++; sum += won; squares += won * won;
      for (const [k, v] of Object.entries(outcome.stats[i])) stats[k] = (stats[k] ?? 0) + v;
    });
  }
  if (!n) return { n, share: 0, margin: 1, stats };
  const share = sum / n;
  for (const k of Object.keys(stats)) stats[k] /= n;
  // One extra win and loss keep the margin honest when somebody won nothing or everything.
  const p = (sum + 1) / (n + 2);
  return { n, share, margin: 1.96 * Math.sqrt(Math.max(squares / n - share * share, (p * (1 - p)) / n) / n), stats };
}

export interface Change { /** How much more or less they won. */ by: number; /** The real change is within this distance 19 times out of 20. */ margin: number }
/**
 * What a change of settings did for the bots that fit. Both lists hold the same matches, one by one. The luck that is the same in
 * both does not count, so this sees a change with far fewer matches than comparing two averages.
 */
export function changeOf(before: Played[], after: Played[], fits: (f: Fighter, j: Job) => boolean): Change {
  if (before.length !== after.length || before.some((p, i) => p.job !== after[i].job)) throw Error("changeOf needs the same matches before and after");
  const per: { n: number; d: number }[] = [];
  let n = 0, sum = 0;
  before.forEach(({ job, outcome }, i) => {
    const [a, b] = [outcome, after[i].outcome].map((o) => { const winners = o.place.filter((p) => p === 1).length; return o.place.map((p) => (p === 1 ? 1 / winners : 0)); });
    let count = 0, d = 0;
    job.fighters.forEach((f, k) => { if (fits(f, job)) { count++; d += b[k] - a[k]; } });
    if (count) { per.push({ n: count, d }); n += count; sum += d; }
  });
  if (!n) return { by: 0, margin: 1 };
  const by = sum / n;
  // One extra match won and one lost, as in shareOf, so that a few matches that went another way prove nothing.
  return { by, margin: (1.96 * Math.sqrt(per.reduce((v, m) => v + (m.d - by * m.n) ** 2, 0) + 2)) / n };
}

/** `slack` 0.15 accepts everything between 15% below and 15% above a fair share. It only judges when the margin allows it. */
export function judge(s: Share, fair: number, slack: number): Verdict {
  const low = fair * (1 - slack), high = fair * (1 + slack);
  if (s.share - s.margin > high) return "too strong";
  if (s.share + s.margin < low) return "too weak";
  return s.share - s.margin >= low && s.share + s.margin <= high ? "fine" : "unsure";
}

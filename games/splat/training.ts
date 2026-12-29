// npx tsx games/splat/training.ts <class> [matches] [mode=..] [threads=..] far=8 dash=0.5 ...
// Is a class played better with other numbers from tactics.ts? Half of the bots play that class, once the usual way and once changed.
// Without numbers it tries everything a little higher and lower, and keeps what helps. It says what every try did, and goes on where it was stopped.
import type { Job, Outcome } from "../../core/arena/arena.ts";
import { Pool } from "../../core/arena/pool.ts";
import { longRun } from "../../core/arena/progress.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { defaultContent } from "./library.ts";
import { styleOf, type Style } from "./tactics.ts";

const [cls, ...words] = process.argv.slice(2), content = defaultContent(), C = content.classes[cls];
if (!C) { console.log(`Pick a class: ${Object.keys(content.classes).join(", ")}`); process.exit(1); }
const mode = words.find((w) => w.startsWith("mode="))?.slice(5) ?? "splatrace", matches = Number(words.find((w) => /^\d+$/.test(w)) ?? 360);
const base = styleOf(content, C), given = Object.fromEntries(words.filter((w) => /^\w+=[\d.]+$/.test(w) && !w.startsWith("threads=")).map((w) => w.split("=")).map(([k, v]) => [k, Number(v)]));
for (const k of Object.keys(given)) if (!(k in base)) { console.log(`There is no ${k}. Pick from ${Object.keys(base).join(", ")}`); process.exit(1); }
// Many short matches say more than a few long ones.
Object.assign(content.modes[mode], { timeLimit: 90, koTarget: 99 });
const threads = Number(words.find((w) => /^threads=\d+$/.test(w))?.slice(8)) || undefined, pool = new Pool("splat", threads), classes = Object.keys(content.classes), levels = Object.keys(content.levels), PLAYERS = 8;

/** Splats per minute, minus half of the times that they were out. One number per match. */
async function rate(style: Partial<Style>, seed: number, count: number, show?: (rates: number[], places: number[]) => string): Promise<number[]> {
  const rng = rngFrom(seed), jobs: Job[] = Array.from({ length: count }, (_, n) => ({
    fighters: Array.from({ length: PLAYERS }, (_, i) => (i % 4 === 0 || i % 4 === 3 ? { class: cls, skill: "hard", style: JSON.stringify(style) } : { class: classes[Math.floor(rng() * classes.length)], skill: "hard" }) as Record<string, string>),
    level: levels[n % levels.length], mode, seed: seed * 1e5 + n,
  }));
  const value = (o: Outcome) => o.stats.reduce((v, s, i) => v + (i % 4 === 0 || i % 4 === 3 ? s.splats - s.out / 2 : 0), 0) / (PLAYERS / 2);
  return (await longRun<Job, Outcome>("splat", jobs, { settings: content, play: (l, each) => pool.run(content, l, each), show: show && ((l, all) => show(all.map(value), l.map((j) => jobs.indexOf(j)))) })).map(value);
}
const mean = (l: number[]) => l.reduce((a, b) => a + b, 0) / l.length;
/** The difference and its margin, over the same matches. */
function compare(a: number[], b: number[]): [number, number] {
  const d = b.map((v, i) => v - a[i]), m = mean(d);
  return [m, 1.96 * Math.sqrt(mean(d.map((v) => (v - m) ** 2)) / d.length)];
}

if (Object.keys(given).length) {
  const line = (a: number[], b: number[]) => { const [d, margin] = compare(a, b); return `${cls}: ${mean(a).toFixed(2)} -> ${mean(b).toFixed(2)}, change ${d.toFixed(2)} ±${margin.toFixed(2)}`; };
  const a = await rate({}, 1, matches, (l) => `${cls}: ${mean(l).toFixed(2)} without the change`), b = await rate(given, 1, matches, (l, at) => line(at.map((n) => a[n]), l));
  console.log(line(a, b));
} else {
  const best: Partial<Style> = {}, now = { ...base };
  let seed = 10;
  for (const factor of [1.6, 1.3]) for (const k of Object.keys(base) as (keyof Style)[]) {
    const v = now[k], share = !["near", "far", "hold", "sights", "move", "suppress"].includes(k), tries = [v ? v * factor : factor / 4, v / factor].map((x) => (share ? Math.min(1, x) : x)).filter((x) => Math.abs(x - v) > 0.01 && !(k === "sights" && v > 50) && !(k === "nest"));
    if (!tries.length) continue;
    seed++;
    const old = await rate(best, seed, matches);
    for (const x of tries) {
      const [d, margin] = compare(old, await rate({ ...best, [k]: x }, seed, matches));
      console.log(`tried ${k} ${v.toFixed(2)} -> ${x.toFixed(2)}: ${d.toFixed(2)} ±${margin.toFixed(2)}`);
      if (d <= 0 || d < margin * 0.8) continue;
      // Once more with other matches, because with many tries something always looks better by luck.
      const [d2, m2] = compare(await rate(best, seed + 1000, matches * 2), await rate({ ...best, [k]: x }, seed + 1000, matches * 2));
      console.log(`${cls} ${k} ${v.toFixed(2)} -> ${x.toFixed(2)}: ${d.toFixed(2)} ±${margin.toFixed(2)}, again ${d2.toFixed(2)} ±${m2.toFixed(2)}`);
      if (d2 > m2 * 0.6) { best[k] = now[k] = x; console.log(`${cls} best so far: ${JSON.stringify(best)}`); break; }
    }
  }
  console.log(`${cls} best: ${JSON.stringify(best)}`);
}
pool.close();

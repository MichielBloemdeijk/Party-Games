// npm run bots                    plays all bots against each other, and prints their ratings
// npm run bots tune [mind] [n]    improves a mind for n generations, and prints the numbers for minds.ts
import { LIBRARY } from "../library.ts";
import { MINDS, type Mind, type MindId } from "../minds.ts";
import type { Fighter } from "./match.ts";
import { Pool } from "./pool.ts";
import { rate, table } from "./rate.ts";
import { tune } from "./tune.ts";

const [what = "rate", ...rest] = process.argv.slice(2), pool = new Pool(), rivals: Fighter[] = [{ name: "first" }, { name: "antiyoy" }];
if (what === "tune") {
  const id = (rest[0] ?? "quick") as MindId, start = MINDS[id] as Mind, plans = id === "planner" ? 6 : 1;
  const best = await tune(pool, start, [...rivals, ...Object.entries(MINDS).filter(([k]) => k !== id).map(([name, mind]) => ({ name, mind }))], { generations: Number(rest[1] ?? 20), seed: Number(rest[2] ?? 1), plans, log: console.log });
  console.log(JSON.stringify(best));
  console.log(table(await rate(pool, [{ name: "before", mind: start, plans }, { name: "after", mind: best, plans }, ...rivals], 400, 9)));
} else {
  const bots = Object.values(LIBRARY.bots).map((b): Fighter => ({ name: b.name!, mind: MINDS[(b.mind ?? "quick") as MindId], blunder: b.blunder ?? 0, laziness: b.laziness ?? 0, plans: b.plans ?? 1, bold: true }));
  console.log(table(await rate(pool, [...bots, ...rivals], Number(rest[0] ?? 1000))));
}
pool.close();

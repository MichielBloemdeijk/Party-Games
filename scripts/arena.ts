// npm run arena <game> [matches]: plays simulated matches between bots and reports what is too strong or too weak.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Job, Outcome } from "../core/arena/arena.ts";
import { Pool, loadArena } from "../core/arena/pool.ts";
import { longRun } from "../core/arena/progress.ts";
import { compare, duelTable, report } from "../core/arena/report.ts";
import { duels, mixed, type Played } from "../core/arena/stats.ts";
import { ROOT, allGames } from "../core/server/games.ts";
import type { GameDef } from "../core/shared/game.ts";

const HELP = `npm run arena <game> [matches] [anything below, in any order]

  4000                       how many matches to play. This is also the number if you leave it out
  weapons.blaster.knock=1.2  compare the settings with and without this change (group.entry.setting). Can be used more than once
  built-in                   start from the built-in settings, not from what was saved in the console
  duels                      also play every pair one against one
  mode=.. level=.. players=..  play only this
  slack=15                   how many percent from a fair share is still fine
  seed=1                     another number gives other matches
  threads=4                  use only so many processor cores. Normally it takes three quarters of them

It says how far it is, and shows the results so far after half a minute, then up to every two minutes, and when you stop it.
Stop it whenever you like: the same command goes on from there.

Games: ${allGames.filter((id) => existsSync(join(ROOT, "games", id, "arena.ts"))).join(", ")}`;

const stop = (why: string): never => { console.error(why); process.exit(1); };
const [game, ...words] = process.argv.slice(2).filter((w) => w !== "--"), opt: Record<string, string> = {}, changes: string[] = [];
if (!game || /help$/.test(game)) { console.log(HELP); process.exit(0); }
for (const w of words) {
  const [, name, value] = /^(mode|level|players|slack|seed|threads)=(.+)$/.exec(w) ?? [];
  if (/^\d+$/.test(w)) opt.matches = w;
  else if (w === "duels" || w === "built-in") opt[w] = "yes";
  else if (name) opt[name] = value;
  else if (/^[^.=]+\.[^.=]+\.[^.=]+=/.test(w)) changes.push(w);
  else stop(`I don't know ${w}\n\n${HELP}`);
}
const number = (name: string, def: number, low: number, high: number) => { const v = Number(opt[name] ?? def); return v >= low && v <= high ? v : stop(`${name} must be a number from ${low} to ${high}`); };
if (!existsSync(join(ROOT, "games", game, "arena.ts"))) stop(`${game} has no arena.ts\n\n${HELP}`);

const arena = await loadArena(game), { store } = (await import(`../games/${game}/game.ts`)).default as GameDef<any, any>;
const file = join(process.env.SAVE_DIR ?? join(ROOT, "saves"), `${game}.json`), saved = !opt["built-in"] && existsSync(file);
const content = store.loadContent(saved ? JSON.parse(readFileSync(file, "utf8")) : {});
const mode = opt.mode ?? arena.mode, levels = opt.level ? [opt.level] : arena.levels?.(content, mode) ?? Object.keys(content.levels);
if (!content.modes[mode]) stop(`There is no mode ${mode}. Pick from ${Object.keys(content.modes).join(", ")}`);
if (!content.levels[levels[0]]) stop(`There is no level ${opt.level}. Pick from ${Object.keys(content.levels).join(", ")}`);

if (content.modes[mode].winBy === "none") stop(`Nobody can win in the mode ${mode}`);

const changed = structuredClone(content);
for (const text of changes) {
  const [, group, id, key, raw] = /^([^.=]+)\.([^.=]+)\.([^.=]+)=(.*)$/.exec(text)!;
  let value: any = raw;
  try { value = JSON.parse(raw); } catch { /* It is text. */ }
  const old = changed[group]?.[id]?.[key], wrong = store.applyOp(changed, { op: "set", group, id, key, value });
  if (wrong) stop(`${text}: ${wrong}`);
  console.log(`Change: ${group}.${id}.${key} from ${old} to ${changed[group][id][key]}`);
}

const traits = arena.traits(content), players = Math.floor(number("players", arena.players, 2, 12)), seed = Math.floor(number("seed", 1, 1, 1e6));
const matches = number("matches", 4000, 1, 1e6), view = { traits, balanced: arena.balanced, levels, players, slack: number("slack", 15, 1, 90) / 100 };
const pool = new Pool(game, opt.threads ? Math.floor(number("threads", 1, 1, 64)) : undefined), jobs = mixed(traits, { matches, players, levels, mode, seed });
const play = async (settings: unknown, list: Job[], show: (played: Played[]) => string = (p) => report(p, view)): Promise<Played[]> => {
  const start = performance.now(), outcomes = await longRun<Job, Outcome>(game, list, { settings, play: (l, each) => pool.run(settings, l, each), show: (l, all) => show(l.map((job, n) => ({ job, outcome: all[n] }))) }), played = outcomes.map((outcome, n) => ({ job: list[n], outcome }));
  console.log(`${list.length} matches, ${(played.reduce((v, p) => v + p.outcome.seconds, 0) / 3600).toFixed(1)} hours of play, in ${((performance.now() - start) / 1000).toFixed(0)} seconds`);
  return played;
};

console.log(`${game}, ${mode}, ${players} players, ${saved ? "with the settings saved in the console" : "with the built-in settings"}`);
if (changes.length) console.log("\nFirst without the change");
const before = await play(content, jobs);
if (changes.length) {
  console.log("\nNow the same matches with the change");
  const old = new Map(before.map((p) => [p.job, p])), both = (after: Played[]) => `${compare(after.map((p) => old.get(p.job)!), after, view)}\n\nAFTER THE CHANGE\n\n${report(after, view)}`;
  console.log(`\n${both(await play(changed, jobs, both))}`);
} else console.log(`\n${report(before, view)}`);
if (opt.duels) for (const t of arena.balanced) {
  const pairs = (traits[t].length * (traits[t].length - 1)) / 2, each = Math.max(20, Math.ceil(matches / pairs)), list = duels(traits, t, { each, levels, mode, seed }), table = (p: Played[]) => duelTable(p, t, traits[t]);
  // Every pair gets a turn before the next match, so that the results on the way cover all of them.
  console.log(`\n${table(await play(changed, list.map((_, n) => list[(n % pairs) * each + Math.floor(n / pairs)]), table))}`);
}
pool.close();

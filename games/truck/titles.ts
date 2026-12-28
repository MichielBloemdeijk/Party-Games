import type { Player } from "./schema.ts";

type Who = Pick<Player, "kos" | "loads" | "perfects" | "stolen" | "lost" | "shaves" | "dents" | "falls" | "best"> & { tale?: { hoots: number; woke: number; woken: number; dumps: number; dips: number } };
/** A silly title, what it is for, and how much somebody deserves it: 1 is normal, 2 is a lot. 0 is not at all. */
type Title = [name: string, why: (p: Who) => string, much: (p: Who) => number];
const some = (n: number, one: string, more = `${one}s`) => `${n} ${n === 1 ? one : more}`, from = (n: number, least: number, much: number) => (n < least ? 0 : 0.6 + n / much), tale = (p: Who) => p.tale ?? { hoots: 0, woke: 0, woken: 0, dumps: 0, dips: 0 };
const TITLES: Title[] = [
  ["Alarm clock", (p) => `Woke ${some(tale(p).woke, "giraffe")} of others`, (p) => from(tale(p).woke, 1, 2)],
  ["Highway robber", (p) => `Stole ${some(p.stolen, "load")}`, (p) => from(p.stolen, 1, 2)],
  ["Submarine driver", (p) => `${some(tale(p).dips, "swim")} in the river`, (p) => from(tale(p).dips, 1, 2)],
  ["Free delivery", (p) => `Robbed ${some(p.lost, "time")}`, (p) => from(p.lost, 1, 2)],
  ["Laser eyes", (p) => `${some(p.perfects, "perfect parking")}`, (p) => (p.loads ? from(p.perfects, 2, 5) * (p.perfects / p.loads) : 0)],
  ["Hoot hoot", (p) => `${some(tale(p).hoots, "hoot")}`, (p) => from(tale(p).hoots, 12, 30)],
  ["Just leave it there", (p) => `Dumped ${some(tale(p).dumps, "load")}`, (p) => from(tale(p).dumps, 2, 3)],
  ["Bad dreams", (p) => `Own giraffe woke ${some(tale(p).woken, "time")}`, (p) => from(tale(p).woken, 1, 3)],
  ["Bumper car", (p) => `${some(p.dents, "bump")}`, (p) => from(p.dents, 10, 40)],
  ["Paint inspector", (p) => `${some(p.shaves, "close shave")}`, (p) => from(p.shaves, 4, 9)],
  ["Lost again", (p) => `Put back ${some(p.falls, "time")}`, (p) => from(p.falls, 2, 4)],
  ["Never sleeps", (p) => `Brought ${some(p.loads, "load")}`, (p) => from(p.loads, 5, 14)],
  ["Big fish", (p) => `$${p.best} for one load`, (p) => from(p.best, 500, 1400)],
];
/** For whoever has nothing special, one after the other. */
const REST: [string, string][] = [["Sunday driver", "Nice and calm"], ["Scenic route", "Saw everything"], ["Good company", "Was there too"], ["Mind of its own", "The truck did it"], ["Radio critic", "Turned it up"], ["Window shopper", "Looked at every load"], ["Tour guide", "And on your left"], ["Horse power", "All of it unused"], ["Friend of cows", "Waved at all of them"], ["Lunch break", "It was a long one"], ["Wrong exit", "And the next one too"], ["Cruise control", "Hands off, mostly"], ["Almost famous", "Next time for sure"]];
/** Parked on time, with nothing to show for it. */
const NONE: [string, string] = ["Still looking", "Brought nothing at all"];

/** Everybody gets a title of their own: whoever deserves one the most gets it first. The same on every screen. */
export function titlesOf(players: readonly (readonly [string, Who])[]): Map<string, { title: string; why: string }> {
  const out = new Map<string, { title: string; why: string }>(), used = new Set<string>();
  const all = players.flatMap(([id, p]) => TITLES.map((t) => ({ id, p, t, n: t[2](p) }))).filter((o) => o.n > 0).sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
  for (const { id, p, t } of all) if (!out.has(id) && !used.has(t[0])) { out.set(id, { title: t[0], why: t[1](p) }); used.add(t[0]); }
  let n = 0;
  for (const [id, p] of players) if (!out.has(id)) { const [title, why] = p.loads || p.kos > 60 || used.has(NONE[0]) ? REST[n++ % REST.length] : NONE; used.add(title); out.set(id, { title, why }); }
  return out;
}

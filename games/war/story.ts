import type { BrokenPact } from "../../core/shared/result.ts";
import type { FinaleState } from "./finale.ts";
import { STEP, gameAwards, handOut, some, times, type Prize, type Story as AnyStory } from "../../core/shared/story.ts";

export { STEP, count, sumsOf, type Prize } from "../../core/shared/story.ts";

/** What somebody did in a war, counted. */
export interface Counts { laws: number; taken: number; lost: number; broken: number; gave: number; traded: number; sent: number; falls: number; /** Seconds. */ away: number; slow: number; picks: number; learned: number; wonders: number; beaten: number }
/** What a war looked like, for the graphs at the end. */
export interface Story extends AnyStory<keyof Counts> {
  /** Planets of every side: at the start, and after every turn. */
  planets: number[][];
  /** Absent in older saves and while every promise has been kept. */
  betrayals?: BrokenPact[];
}
const none = (): Counts => ({ laws: 0, taken: 0, lost: 0, broken: 0, gave: 0, traded: 0, sent: 0, falls: 0, away: 0, slow: 0, picks: 0, learned: 0, wonders: 0, beaten: 0 });
export const newStory = (ids: string[]): Story => ({ ids: [...ids], counts: ids.map(none), games: [], planets: [], stars: [], crowns: [], acts: [], hoard: [] });

/** Saved before some things were counted: those begin at zero. */
export const withCounts = (s: Story): Story => ({ ...s, counts: s.counts.map((c) => ({ ...none(), ...c })) });

/** Prizes for everybody after a war. */
export function prizes(s: Story, who: string[], hoardOf: (id: string) => number, nameOf: (game: string) => string): Prize[] {
  const c = (id: string) => s.counts[s.ids.indexOf(id)], usual = gameAwards(s);
  return handOut(s, who, [
    ["🐍", "Snake", (id) => c(id).broken, 1, (v) => `Broke ${some(v, "promise")}. Remember this next time.`],
    usual.loser,
    usual.second,
    ["🥷", "Burglar", (id) => c(id).taken, 2, (v) => `Took ${some(v, "planet")} that belonged to somebody else.`],
    ["🚪", "Open house", (id) => c(id).lost, 2, (v) => `Lost ${some(v, "planet")}. The door was open.`],
    ["⚖️", "The lawmaker", (id) => c(id).laws, 2, (v) => `Wrote ${some(v, "law")}. Everybody else had to live with them.`],
    ["🕳️", "Gravity always wins", (id) => c(id).falls, 5, (v) => `Fell ${times(v)}.`],
    usual.winner,
    usual.wild,
    ["🚽", "Where were you?", (id) => c(id).away, 120, (v) => `Was gone for ${some(Math.round(v / 60), "minute")}.`],
    ["🐌", "Everybody waited", (id) => (c(id).picks ? c(id).slow / c(id).picks : 0), 12, (v) => `Needed ${Math.round(v)} seconds to choose a planet, on average.`],
    ["🗿", "Wonder of the world", (id) => c(id).wonders, 1, (v) => `Built ${some(v, "wonder")}. Somebody will dust ${v === 1 ? "it" : "them"}, right?`],
    ["👾", "Monster hunter", (id) => c(id).beaten, 1, (v) => `Beat ${some(v, "monster")}. It only wanted a hug.`],
    ["🤓", "The nerd", (id) => c(id).learned, 4, (v) => `Invented ${some(v, "thing")}. Two of them are useful.`],
    ["🎅", "Santa", (id) => c(id).gave, 2, (v) => `Gave away ${some(v, "resource")} for nothing.`],
    ["🐉", "The dragon", hoardOf, 15, (v) => `Was still sitting on ${some(v, "resource")} at the end.`],
    ["🛒", "Market stall", (id) => c(id).traded, 3, (v) => `Went to the market ${times(v)}.`],
    ["🪰", "Never sits still", (id) => c(id).sent, 15, (v) => `Sent ships ${times(v)} in the last battle.`],
    ["🕊️", "Pacifist", (id) => (c(id).taken ? 0 : 1), 1, () => "Never took a planet from anybody."],
    usual.average,
  ], nameOf);
}

/** Prizes after a battle without a war. `sideOf` says for which side somebody fought. */
export function battlePrizes(s: Story, who: string[], f: Pick<FinaleState, "winner" | "swept">, sideOf: (id: string) => number, nameOf: (game: string) => string): Prize[] {
  const usual = gameAwards(s), sent = (id: string) => s.counts[s.ids.indexOf(id)]?.sent ?? 0, end = s.crowns.at(-1) ?? [];
  // Whoever held every planet is first, also with fewer crowns.
  const final = f.swept ? end.map((v, i) => (i === f.winner ? Infinity : v)) : end, turn = s.acts[1] === undefined ? final : s.crowns[Math.floor(s.acts[1] / STEP)] ?? final;
  // How many sides were ahead: 0 is the best place.
  const rank = (at: number[], id: string) => at.filter((v) => v > (at[sideOf(id)] ?? 0)).length, last = end.length - 1;
  const all = handOut(s, who, [
    ["👑", "The last one laughing", (id) => (sideOf(id) === f.winner ? 1 : 0), 1, (_v, id) => f.swept ? "Held every planet at the end." : `Won the battle with ${some(Math.round(end[sideOf(id)] ?? 0), "crown")}.`],
    ["🚀", "From the back", (id) => rank(turn, id) - rank(final, id), 2, (v) => `Overtook ${some(v, "other")} after the first act.`],
    ["🎈", "Peaked too early", (id) => rank(final, id) - rank(turn, id), 2, (v) => `Lost ${some(v, "place")} after the first act.`],
    ["🥈", "Always almost", (id) => (rank(final, id) === 1 ? 1 : 0), 1, (_v, id) => f.swept ? `Had ${some(Math.round(end[sideOf(id)] ?? 0), "crown")}, but not one planet.` : `Only ${some(Math.max(1, Math.round((end[f.winner] ?? 0) - (end[sideOf(id)] ?? 0))), "crown")} short.`],
    ["🪰", "Never sits still", sent, 15, (v) => `Sent ships ${times(v)}.`],
    ["🛋️", "Trusted the process", (id) => (sent(id) < 4 ? 4 - sent(id) : 0), 1, (_v, id) => (sent(id) ? `Sent ships only ${times(sent(id))}.` : "Sent no ships at all, and just watched.")],
    ["🕳️", "Black hole snack", (id) => (last > 1 && rank(final, id) === last ? 1 : 0), 1, () => "Finished last. The black hole says thanks."],
    usual.winner, usual.loser, usual.average,
  ], nameOf);
  // Whoever has nothing yet gets something that is true about their own battle, and never the same as somebody else.
  const order = [...who].sort((a, b) => rank(final, a) - rank(final, b)), crowns = (id: string) => Math.round(end[sideOf(id)] ?? 0), best = (id: string) => Math.round(s.crowns.reduce((m, at, i) => Math.max(m, i ? (at[sideOf(id)] ?? 0) - (s.crowns[i - 1][sideOf(id)] ?? 0) : 0), 0)), left = [...PLACES];
  for (const p of all.filter((p) => p.title === "Was also there")) {
    const next = left.shift(); if (!next) break;
    const place = rank(final, p.id) + 1;
    [p.icon, p.title] = next;
    p.text = best(p.id) > 4 ? `Won ${best(p.id)} crowns in ten seconds.` : `Number ${place} of ${end.length}, with ${some(crowns(p.id), "crown")}.`;
  }
  // The best first.
  return all.sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id));
}
/** For whoever won nothing else in a battle. */
const PLACES: [icon: string, title: string][] = [["🛡️", "Held the line"], ["🧭", "Took the scenic route"], ["☄️", "Loud but short"], ["🌱", "Next time for sure"], ["🔭", "Saw it coming"], ["🧲", "Trouble finds them"], ["🪐", "Nice planet, though"], ["🍿", "Best seat in space"]];

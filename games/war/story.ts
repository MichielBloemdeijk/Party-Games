import { gameAwards, handOut, some, times, type Prize, type Story as AnyStory } from "../../core/shared/story.ts";

export { STEP, count, sumsOf, type Prize } from "../../core/shared/story.ts";

/** What somebody did in a war, counted. */
export interface Counts { laws: number; taken: number; lost: number; broken: number; gave: number; traded: number; sent: number; falls: number; /** Seconds. */ away: number; slow: number; picks: number }
/** What a war looked like, for the graphs at the end. */
export interface Story extends AnyStory<keyof Counts> {
  /** Planets of every side: at the start, and after every turn. */
  planets: number[][];
}
const none = (): Counts => ({ laws: 0, taken: 0, lost: 0, broken: 0, gave: 0, traded: 0, sent: 0, falls: 0, away: 0, slow: 0, picks: 0 });
export const newStory = (ids: string[]): Story => ({ ids: [...ids], counts: ids.map(none), games: [], planets: [], stars: [], crowns: [], acts: [], hoard: [] });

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
    ["🎅", "Santa", (id) => c(id).gave, 2, (v) => `Gave away ${some(v, "resource")} for nothing.`],
    ["🐉", "The dragon", hoardOf, 15, (v) => `Was still sitting on ${some(v, "resource")} at the end.`],
    ["🛒", "Market stall", (id) => c(id).traded, 3, (v) => `Went to the market ${times(v)}.`],
    ["🪰", "Never sits still", (id) => c(id).sent, 15, (v) => `Sent ships ${times(v)} in the last battle.`],
    ["🕊️", "Pacifist", (id) => (c(id).taken ? 0 : 1), 1, () => "Never took a planet from anybody."],
    usual.average,
  ], nameOf);
}

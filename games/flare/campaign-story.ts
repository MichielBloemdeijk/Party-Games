import { count, gameAwards, handOut, some, times, type Award, type Prize, type Story } from "../../core/shared/story.ts";

/** What somebody did in a campaign, counted. */
export interface Counts { laws: number; taken: number; lost: number; broken: number; gave: number; traded: number; sent: number; falls: number; /** Seconds. */ away: number; slow: number; picks: number; ideas: number; wonders: number }
/** What a campaign looked like, for the prizes and graphs at the end. Everything is by seat. */
export interface CampaignStory extends Story<keyof Counts> {
  /** Which chapter and round every point of the graphs is, after the first one. */
  rounds: [chapter: number, round: number][];
  /** Systems of every empire: at the start, and after every round. */
  systems: number[][];
}
/** With more points than this, older chapters only keep their last one, so that a campaign of days stays small. */
const MOST = 120;
const none = (): Counts => ({ laws: 0, taken: 0, lost: 0, broken: 0, gave: 0, traded: 0, sent: 0, falls: 0, away: 0, slow: 0, picks: 0, ideas: 0, wonders: 0 });
export const newStory = (ids: string[]): CampaignStory => ({ ids: [...ids], counts: ids.map(none), games: [], rounds: [], systems: [], stars: [], crowns: [], acts: [], hoard: [] });

/** Another point for the graphs. The first one is the start. */
export function note(s: CampaignStory, chapter: number, round: number, systems: number[], stars: number[]): void {
  if (s.systems.length) s.rounds.push([chapter, round]);
  s.systems.push(systems); s.stars.push(stars);
  if (s.rounds.length <= MOST) return;
  const i = s.rounds.findIndex(([c], k) => c === s.rounds[k + 1]?.[0]);
  if (i < 0 || s.rounds[i][0] === chapter) return;
  s.rounds.splice(i, 1); s.systems.splice(i + 1, 1); s.stars.splice(i + 1, 1);
}
/** Which systems changed hands in the battles of a round. `before` and `after` have the owner of every system, by seat + 1. */
export function noteBattles(s: CampaignStory, before: ArrayLike<number>, after: { readonly [i: number]: number }): void {
  for (let i = 0; i < before.length; i++) if (before[i] && before[i] !== after[i]) { count(s, s.ids[before[i] - 1], "lost"); if (after[i]) count(s, s.ids[after[i] - 1], "taken"); }
}

/** Prizes for everybody after a campaign. */
export function prizes(s: CampaignStory, who: string[], nameOf: (game: string) => string): Prize[] {
  const c = (id: string) => s.counts[s.ids.indexOf(id)], usual = gameAwards(s);
  return handOut(s, who, [
    ["🐍", "Snake", (id) => c(id).broken, 1, (v) => `Broke ${some(v, "pact")}. Remember this next time.`],
    usual.loser,
    usual.second,
    ["🏗️", "Big plans", (id) => c(id).wonders, 2, (v) => `Built ${some(v, "part")} of a wonder. Somebody had to look at it.`],
    ["🥷", "Burglar", (id) => c(id).taken, 5, (v) => `Took ${some(v, "system")} that belonged to somebody else.`],
    ["🚪", "Open house", (id) => c(id).lost, 5, (v) => `Lost ${some(v, "system")}. The door was open.`],
    ["⚖️", "The lawmaker", (id) => c(id).laws, 2, (v) => `Wrote ${some(v, "law")}. Everybody else had to live with them.`],
    ["🕳️", "Gravity always wins", (id) => c(id).falls, 5, (v) => `Fell ${times(v)}.`],
    usual.winner,
    usual.wild,
    ["🚽", "Where were you?", (id) => c(id).away, 180, (v) => `Was gone for ${some(Math.round(v / 60), "minute")}.`],
    ["🐌", "Everybody waited", (id) => (c(id).picks ? c(id).slow / c(id).picks : 0), 40, (v) => `Needed ${Math.round(v)} seconds to plan a round, on average.`],
    ["🎅", "Santa", (id) => c(id).gave, 5, (v) => `Gave away ${some(v, "resource")} for nothing.`],
    ["🤓", "Know-it-all", (id) => c(id).ideas, 3, (v) => `Had ${some(v, "idea")}. Good ones, too.`],
    ["🐉", "The dragon", (id) => s.hoard[s.ids.indexOf(id)] ?? 0, 60, (v) => `Was still sitting on ${v} minerals and science at the end.`],
    ["🛒", "Market stall", (id) => c(id).traded, 3, (v) => `Went to the market ${times(v)}.`],
    ["🪰", "Never sits still", (id) => c(id).sent, 15, (v) => `Sent ships ${times(v)} in the finale.`],
    ["🕊️", "Pacifist", (id) => (c(id).taken ? 0 : 1), 1, () => "Never took a system from anybody."],
    usual.average,
  ] satisfies Award[], nameOf);
}

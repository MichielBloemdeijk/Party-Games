import { MODE_FIELDS, SKIN_FIELDS, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, fair, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

export const SPEC = {
  world: {
    vote: fair(anyway, num(14, 3, 120, "Seconds to vote for the next game. It goes on earlier when everybody has voted")),
    browse: fair(anyway, num(30, 5, 180, "Seconds to vote in a tournament where everybody can choose from all games")),
    adjust: fair(anyway, num(8, 0, 60, "Seconds in which the host can start changing the game that won a tournament vote")),
    adjusting: fair(anyway, num(45, 5, 300, "Seconds the host has at most to change it")),
    hurry: fair(anyway, num(4, 0, 30, "Seconds that the others still have once most people have voted or want to go on")),
    draw: fair(anyway, num(4.5, 3, 30, "Seconds in which the wheel turns. The game loads behind it")),
    round: num(150, 10, 900, "Seconds of a short game"),
    points: fair(anyway, num(11, 3, 120, "Seconds to look at the points. Everybody can agree to go on earlier")),
    prizes: text("10,8,6,5,4,3,2,1", "Points for the first place, the second, and so on. Everybody below gets the last number"),
    final: num(2, 1, 5, "The last round counts this many times"),
    behind: num(1, 0, 3, "Whoever is last gets this many extra points for every point in the next round. Half of it with 6 or 7 people and nothing with fewer, because then coming back is easy enough"),
    skip: text("ship/scrap", "Games to leave out of the draw, separated by commas", true),
    choices: num(3, 1, 3, "How many games to choose from"),
    every: num(3, 1, 10, "With both kinds of games: how often there is a long one to choose, in rounds"),
  },
  view: { bloom: num(0.24, 0, 2, "How strongly bright things glow"), volume: num(0.5, 0, 1) },
  classes: { name: text("Guest") },
  skins: SKIN_FIELDS,
  levels: { name: text("New collection"), long: pick("some", ["none", "some", "only"], "Games that take minutes") },
  modes: {
    ...(({ friendlyFire: _f, koTarget: _k, timeLimit: _t, teams: _n, maxTeams: _m, ...rest }) => rest)(MODE_FIELDS),
    respawn: bool(true),
    // A party ends after its last round, see PartySim.forced().
    koTarget: num(100, 1, 100), timeLimit: num(0, 0, 0), teams: num(0, 0, 0), winsNeeded: num(1, 1, 1), countdown: num(0, 0, 0),
    resultsTime: fair(anyway, num(300, 1, 3600, "Seconds that the winners stay on stage, if the host does not start something new")),
    about: text("", "Shown in the menu", true),
    rounds: num(8, 1, 40, "How many games"),
    laws: bool(true, "After the first round, whoever is last chooses a law for the next one"),
  },
} as const satisfies Record<string, Record<string, Field>>;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export const SINGLES: readonly Group[] = ["world", "view"];

/** What a place is worth. */
export function worth(prizes: string, place: number): number {
  const all = prizes.split(",").map(Number).filter(Number.isFinite);
  return all[Math.min(place, all.length) - 1] ?? 0;
}

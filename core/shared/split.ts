import { TEAM_NAMES } from "./config.ts";

/**
 * How people are divided, as the host chose it in the lobby: `split` in the state of every game.
 * From 2 it is a number of teams. It stays when everybody goes to another game that can be played like that.
 */
export const SPLIT = { /** Whatever the mode is made for. */ any: 0, /** Everybody for themselves. */ solo: 1 } as const;
export const MOST_TEAMS = TEAM_NAMES.length - 1;

/** What a mode says about teams. */
export interface Sided {
  /** How many there are when nobody chose. Below 2 everybody plays for themselves. */ teams: number;
  /** The host can choose 2 up to this many. Without it there is only the number above. */ maxTeams?: number;
  /** The game divides people itself during the match, so for the lobby there are no teams. */ ownSides?: boolean;
}

const usual = (m: Sided): number => { const n = Math.min(MOST_TEAMS, Math.floor(m.teams)); return n >= 2 ? n : 0; };

/** Every way to divide people that this mode can be played with. A mode never has both teams and everybody for themselves. */
export function splitsOf(m: Sided): number[] {
  const n = usual(m), most = Math.min(MOST_TEAMS, Math.floor(m.maxTeams ?? 0));
  if (!n || m.ownSides) return [SPLIT.solo];
  return most < 2 ? [n] : Array.from({ length: Math.max(n, most) - 1 }, (_, i) => i + 2);
}
export const allows = (m: Sided, split: number): boolean => split === SPLIT.any || splitsOf(m).includes(split);
/** How many teams play. 0 = everybody for themselves. A choice that this mode can't be played with does nothing. */
export const teamsIn = (m: Sided, split = 0): number => (split > SPLIT.solo && allows(m, split) ? split : usual(m));
/** The same for whoever looks at it. In the lobby people already stand in the teams that were chosen, also while the mode still has to change. */
export function teamsSeen(m: Sided | undefined, s: { split?: number; phase: string }): number {
  if (s.phase !== "lobby") return m ? teamsIn(m, s.split) : 0;
  return s.split ? (s.split > SPLIT.solo ? s.split : 0) : m && !m.ownSides ? usual(m) : 0;
}
/** "no teams", "3 teams" */
export const splitName = (split: number): string => (split > SPLIT.solo ? `${split} teams` : "no teams");
/** Of what somebody could choose instead, the one that is most like what they have now. */
export const nearest = (can: number[], split: number): number => [...can].sort((a, b) => Math.abs(a - split) - Math.abs(b - split))[0];

/** Can a game be played like this at all, with some mode on some level? `homes` is how many teams have a place to start on a level. */
export const offers = (modes: Record<string, Sided>, levels: Record<string, unknown>, homes: (level: string) => number, split: number): boolean =>
  Number.isInteger(split) && split >= 0 && split <= MOST_TEAMS && Object.values(modes).some((m) => allows(m, split)) && (split <= SPLIT.solo || Object.keys(levels).some((l) => homes(l) >= split));
/** Who can play a mode, for on its card: "No teams", "2 teams" or "2 to 4 teams". */
export function splitsText(m: Sided): string { const all = splitsOf(m), last = all.at(-1)!; return last === SPLIT.solo ? "No teams" : all.length > 1 ? `${all[0]} to ${last} teams` : `${last} teams`; }

/** What one bot is like in a match: a value for every trait, such as { class: "sniper", skill: "hard", style: "rush" }. */
export type Fighter = Record<string, string>;
export interface Job { fighters: Fighter[]; level: string; mode: string; seed: number }
export interface Outcome {
  /** Per fighter: 1 is the winner, and 0 means that the match never ended. */
  place: number[];
  seconds: number;
  /** Anything else worth knowing, per fighter, such as knockouts. Averages end up in the report. */
  stats: Record<string, number>[];
}

/** What a game has to provide to be tested with simulated matches, in `games/<id>/arena.ts`. */
export interface ArenaDef<C> {
  /** Everything that can differ between bots, with the possible values. */
  traits(content: C): Record<string, string[]>;
  /** The traits that should be equally strong, such as class. The others only have to be averaged out. */
  balanced: string[];
  mode: string;
  /** How many bots play in a normal match. */
  players: number;
  /** The levels that fit a mode. Without this, all of them. */
  levels?(content: C, mode: string): string[];
  /** Plays one match with the real rules, as fast as possible. The same job must always end the same way. Must not change `content`. */
  play(content: C, job: Job): Outcome;
}
export const defineArena = <C>(def: ArenaDef<C>): ArenaDef<C> => def;

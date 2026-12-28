import type { MatchResult, PlayerResult } from "./result.ts";

/** What an achievement remembers, for example when somebody dashed last. Every achievement has its own, and it is empty again in every match. */
export type Memo = Map<string, any>;
/** Who earned it: player ids. Bots may be in there too, they are left out later. */
type Who = string | readonly string[] | false | undefined | void;

/** The names of all settings of a game, as "group.key". */
type Setting<S> = S extends { content: infer C } ? { [G in keyof C & string]: `${G}.${keyof C[G][keyof C[G]] & string}` }[keyof C & string] : string;

/** `S` is the simulation of the game, `F` are the things that happen in it. */
export interface Achievement<S = any, F extends { k: string } = any> {
  name: string;
  /** What you have to do. */
  about: string;
  /** How often, over all matches together. Normally once is enough. This also counts in Practice and in a round that is stopped. */
  goal?: number;
  /** Settings that would make it far too easy. If one of these is not the built-in value at any moment in a match, this achievement can't be earned in that match. */
  spoiledBy?: readonly Setting<S>[];
  /** The popup during the round would tell somebody what they can't know yet, so this one waits until the round is over. */
  late?: boolean;
  /** Things that happen while a round is played: return who did it. */
  on?: { [K in F["k"]]?: (f: Extract<F, { k: K }>, sim: S, memo: Memo) => Who };
  /** Somebody won the match: did `me` earn it? Only asked about people who were there from the start. */
  result?: (me: PlayerResult, all: MatchResult, sim: S, memo: Memo) => boolean;
}
export type Achievements = Record<string, Achievement>;

/** Checks the types of the achievements of a game. The keys are what is saved for every player, so never change those. */
export const defineAchievements = <S, F extends { k: string }>(list: Record<string, Achievement<S, F>>): Record<string, Achievement<S, F>> => list;

/** Somebody did something for an achievement. With `goal` times or more, all matches together, they have it. */
export interface Progress { player: string; name: string; color: number; id: string; title: string; about: string; times: number; goal: number }
/** How far somebody is with each achievement, in all matches so far. */
export type Standing = Record<string, { times: number; earned: boolean }>;
/** What everybody sees after the round, and you already during it. */
export type Earned = Pick<Progress, "player" | "name" | "color" | "title" | "about">;
/** One line of the list in the menu. `times` and `earned` are about you, `who` are the names of everybody who has it. */
export interface Listed { title: string; about: string; goal: number; times: number; earned: boolean; who: string[] }
/** Everything that can be earned, per game. Across all games is under "". */
export type Listing = Record<string, Listed[]>;

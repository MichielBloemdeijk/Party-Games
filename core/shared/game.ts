import type { Match, MatchMeta, MatchPlayer } from "./match.ts";
import type { Store } from "./store.ts";

/** What makes one game different from another. Joining, permissions, saving and hosting work the same for all of them. */
export interface GameDef<C, F> {
  store: Store<C>;
  input: unknown;
  /** Limits for the numbers in an input. */
  sanitize: Record<string, [number, number]>;
  /** What a player does when their browser sends nothing. */
  idle: object;
  /** How many bots the lobby starts with. */
  bots: number;
  /** For games with a secret: nothing about achievements is shown, sent or stored before the round is over, because people look at each other's screens. */
  quiet?: boolean;
  /** Level settings that can change without restarting the round. */
  cosmetic: RegExp;
  /**
   * `emit` shows something to everybody, `tell` sends something to one player.
   * `note` is only for the achievements and stats: something that happened, which nobody may see or needs to see.
   */
  create(opts: { content: C; rng?: () => number; emit: (f: F) => void; tell: (id: string, type: string, data: unknown) => void; note?: (f: { k: string }) => void }): Game<C>;
}
/** What people outside a game can see of it. */
export interface GameInfo { people: number; phase: string; mode: string }

/** The part of a simulation that the room uses. */
export type Game<C> = Match<MatchPlayer & { aim: number }, any, MatchMeta> & {
  content: C;
  state: { joinUrl: string; botMode: string; openAdmin: boolean };
  apply(id: string, cmd: any, dt: number): void;
  tick(dt: number): void;
  /** Only for games with bot difficulties. */
  setBotLevel?(id: string): void;
  /** Only for turn-based games, which get orders instead of inputs. */
  order?(id: string, order: any): boolean;
  /** Only for games where something of yours stays behind when you leave. */
  seatOf?(id: string): number | undefined;
  keepSeat?(id: string, seat: number): void;
};

/** Checks the types of a game. */
export const defineGame = <C, F>(def: GameDef<C, F>): GameDef<C, F> => def;
/** What the address /games answers: all games on this server. */
export interface Overview { joinUrl: string; games: Record<string, GameInfo> }

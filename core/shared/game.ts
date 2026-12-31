import type { LawHooks } from "./lawbook.ts";
import type { Match, MatchMeta, MatchPlayer } from "./match.ts";
import type { Badge } from "./result.ts";
import type { RoundModes, RoundOrder, RoundReport } from "./round.ts";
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
  /** A match is a whole evening by itself, so nobody plans several of them. */
  evening?: boolean;
  /** The levels say something else than where it is played, so the game never chooses one by itself. */
  levelsAreRules?: boolean;
  /** For games with a secret: nothing about achievements is shown, sent or stored before the round is over, because people look at each other's screens. */
  quiet?: boolean;
  /** Public effect kinds that make this channel worth a look for a few seconds. */
  tvEvents?: readonly string[];
  /** Level settings that can change without restarting the round. */
  cosmetic: RegExp;
  /** More rooms of this game that are always open next to the normal one, with rules of their own. `tables` in game.json has their names, and `?table=` in the address opens one. */
  tables?: Record<string, GameDef<any, any>>;
  /** Lets people try the game in a small window before they play it for the first time. See "Practice" in CONTRIBUTING.md. */
  practice?: {
    /** What kind of game a mode is: whoever knows the kind does not have to practise again. Empty for a mode without practice. */
    kind(mode: any, id: string): string;
    /** How long practice may take, in seconds. */
    seconds(content: C): number;
  };
  /** What another game can change about a round here, on the settings of only that round. game.json says which mode has which, also the ones that the page itself takes care of. */
  laws?: Record<string, (content: C) => void>;
  /**
   * `emit` shows something to everybody, `tell` sends something to one player.
   * `note` is only for the achievements and stats: something that happened, which nobody may see or needs to see.
   */
  create(opts: { content: C; rng?: () => number; emit: (f: F) => void; tell: (id: string, type: string, data: unknown) => void; note?: (f: { k: string }) => void;

    /** Starts one round of another game. The answers come in with onRound(). */
    ask?: (order: RoundOrder) => void;
    /** Says something to another game. It always gets an answer in onHeard() with the same id, unless one of the two stops just then. */
    say?: (to: string, id: string, what: unknown) => void;
    /** What you can ask from which game. */
    rounds?: Record<string, RoundModes> }): Game<C>;
}
/** A public broadcast cue. Never include a player's identity, location or private orders. */
export type TVCue = "quiet" | "action" | "finish" | "round" | "break";
/** What people outside a game can see of it. */
export interface GameInfo { people: number; phase: string; mode: string; tv?: TVCue; /** The player id of the host. */ host?: string; /** Everybody may change things. */ openAdmin?: boolean; call?: Call }
/** A game that needs some people back who are now somewhere else. They see it in every other game. */
export interface Call { text: string; who: string[] }

/** The part of a simulation that the room uses. */
export type Game<C> = Match<MatchPlayer & { aim: number }, any, MatchMeta> & {
  content: C;
  state: { joinUrl: string; botMode: string; openAdmin: boolean };
  apply(id: string, cmd: any, dt: number): void;
  tick(dt: number): void;
  /** What the laws of core/shared/lawbook.ts have to know about this game. Without it, only the ones that touch nobody work. */
  law?: LawHooks;
  /** Extra public information for a big screen, like the map after it opens. Returns a way to stop listening. */
  publicView?(show: (data: unknown) => void): () => void;
  /** Only for games with bot difficulties. */
  setBotLevel?(id: string): void;
  /** Only for turn-based games, which get orders instead of inputs. */
  order?(id: string, order: any): boolean;
  /** Only for games where something of yours stays behind when you leave. */
  seatOf?(id: string): number | undefined;
  keepSeat?(id: string, seat: number): void;
  /** Only for games that go on for days. Asked after every step: everything needed to go on after a restart, or undefined when nothing has changed since. It is kept in SAVE_DIR/<game>/match.json. */
  unsaved?(): object | undefined;
  /** What unsaved() gave before the restart. Return false for an unknown format so the server keeps a recovery copy. */
  restore?(saved: unknown): void | false;
  /** Whether this match goes on while nobody is here. Only for games with restore() that also have short matches. Without this it always does. */
  stays?(): boolean;
  /** Only for games that people leave for a while. Whom it needs now, if anybody. */
  call?(): Call | undefined;
  /** All completed achievements, when a player joins and when they earn another in any game. Only in a permanent room. */
  onAchievements?(player: string, badges: Badge[]): void;
  /** Only for games that ask for rounds of other games. */
  onRound?(r: RoundReport): void;
  /** True while a round in another room is the active game. */
  playingRound?(): boolean;
  /** Public stages such as a final lap, a hidden field or an upcoming round. */
  tvCue?(): TVCue | undefined;
  /** Another game says something. What you return goes back as the answer. Don't trust it to look the way you expect. */
  onSay?(from: string, id: string, what: unknown): unknown;
  /** The answer to something you said: null when that game is not running, or does not listen. */
  onHeard?(from: string, id: string, answer: unknown): void;
};

/** Checks the types of a game. */
export const defineGame = <C, F>(def: GameDef<C, F>): GameDef<C, F> => def;
/** What the address /games answers: all games on this server. */
export interface Overview { joinUrl: string; games: Record<string, GameInfo> }

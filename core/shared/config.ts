/** Structural constants. Anything that affects feel or balance lives in the spec.ts of a game instead. */
export const TICK_RATE = 60;
/** People in one game. Bots fill up what is left. */
export const MAX_PLAYERS = 12;
/** Players pick from this many colours. The palettes are in core/client/character.ts. */
export const NUM_COLORS = 12;
/** By team number, and 0 is no team. The mode of a game says how many of them it uses. */
export const TEAM_NAMES = ["", "Red", "Blue", "Green", "Yellow", "White", "Purple"];
/** The connection was closed because the same person joined again somewhere else. */
export const REPLACED = 4100;
/** Seconds to recover a broken socket, including a stalled rendering thread. */
export const RESUME_SECONDS = 8;

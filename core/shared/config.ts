/** Structural constants. Anything that affects feel or balance lives in the spec.ts of a game instead. */
export const TICK_RATE = 60;
/** People in one game. Bots fill up what is left. */
export const MAX_PLAYERS = 12;
/** Players pick from this many colours. The palettes are in core/client/character.ts. */
export const NUM_COLORS = 12;
export const TEAM_NAMES = ["", "Red", "Blue", "Green", "Yellow"];
/** The connection was closed because the same person joined again somewhere else. */
export const REPLACED = 4100;

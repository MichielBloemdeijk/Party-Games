import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

// All minigames share these. What `tag`, `meter`, `hold` and the things mean differs per game, and is said in its file in rules/.
// x and y are the ground, z is height.
export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  z: t.float64().default(0),
  vx: t.float64().default(0), // pushes, which fade out
  vy: t.float64().default(0),
  vz: t.float64().default(0),
  mx: t.float64().default(0), // walking
  my: t.float64().default(0),
  stun: t.float64().default(0), // seconds without steering
  pace: t.float64().default(1), // walking speed of this player
  tag: t.uint8().default(0),
  meter: t.float64().default(0),
  ghost: t.boolean().default(false), // out, but still floating around
  // Set by the server
  shield: t.float32().default(0), // seconds in which nothing can happen to you
  lives: t.uint8().default(1),
  score: t.float32().default(0),
  hold: t.string().default(""), // what or who you are holding on to
  place: t.uint8().default(0), // after the finish: 1 is the winner
  tray: t.uint8().default(0), // completed mugs in Cheers
}, "MiniPlayer");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "z", "vx", "vy", "vz", "mx", "my", "aim", "stun", "pace", "tag", "meter", "tray", "dashCd", "alive", "ghost"] as const;

/** Anything in the arena that is not a player. */
export const Thing = schema({
  kind: t.string(),
  x: t.float32().default(0), y: t.float32().default(0), z: t.float32().default(0),
  a: t.float32().default(0), // direction
  r: t.float32().default(0.5), // size
  v: t.float32().default(0), // a number that matters: seconds left, value
  n: t.uint8().default(0), // a state
  owner: t.string().default(""),
  target: t.string().default(""),
}, "MiniThing");
export type Thing = SchemaType<typeof Thing>;

export const PartyState = schema({
  ...matchFields({ mode: "rocket", level: "normal", bots: 5 }),
  players: t.map(Player),
  things: t.map(Thing),
  r: t.float32().default(8), // how big the arena is right now
  beat: t.uint8().default(0), // the part of the round, different per game
  clock: t.float32().default(0), // seconds, different per game
  botLevel: t.string().default("normal"),
}, "MiniState");
export type PartyState = SchemaType<typeof PartyState>;

export const Input = schema({
  mx: t.float32().default(0), my: t.float32().default(0),
  a: t.boolean().default(false), b: t.boolean().default(false),
}, "MiniInput");
export interface Command { mx: number; my: number; a: boolean; b: boolean }
export const IDLE: Command = { mx: 0, my: 0, a: false, b: false };
/** Left and right swapped. Field by field, because what comes over the network has getters, and `...` skips those. */
export const mirrored = ({ mx, my, a, b }: Command): Command => ({ mx: -mx, my, a, b });

/** One-shot effects. */
export type Fx =
  /** Somebody lost a life. `how` decides how they leave the picture. */
  | { k: "out"; id: string; by: string; x: number; y: number; how: "up" | "down" | "poof" | "away"; a: number; left: number }
  | { k: "hit"; id: string; x: number; y: number; a: number; power: number }
  | { k: "boom"; x: number; y: number; r: number }
  | { k: "boo"; id: string; x: number; y: number; targets: string[] }
  | { k: "dash" | "back"; id: string; x: number; y: number }
  /** A short text that floats up from a spot. */
  | { k: "say"; x: number; y: number; text: string; good: boolean; id: string }
  /** A high five or a fake. The first player pulled back in a fake. */
  | ({ k: "greet"; id: string; other: string; points: number; otherPoints: number; x: number; y: number } & ({ kind: "five" } | { kind: "trick"; a: number }))
  /** Anything special of one minigame. */
  | { k: "do"; what: string; id: string; x: number; y: number; a: number; n: number };

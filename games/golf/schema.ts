import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

export const Player = schema({
  ...playerFields(), // `kos` are points, and `falls` how often they were in the water
  // Predicted by the client (see ball.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  vx: t.float64().default(0),
  vy: t.float64().default(0),
  t: t.float64().default(0), // the clock of the hole, for this player
  shots: t.uint16().default(0), // on this hole
  wet: t.float64().default(0), // > 0 in the water: seconds until they are back
  sunk: t.boolean().default(false),
  bx: t.float64().default(0), // where they were hit from
  by: t.float64().default(0),
  // Only from the server
  ghost: t.boolean().default(false), // nobody can bump them yet: their first shot is not over
  came: t.uint8().default(0), // in which place they got in on this hole. 0 = not yet
  got: t.uint8().default(0), // points for this hole
  firsts: t.uint8().default(0), // how many holes they won
  place: t.uint8().default(0), // of the match, once it is over
}, "GolfPlayer");
export type Player = SchemaType<typeof Player>;

/** The fields the shared step reads or writes. */
export const PREDICTED = ["x", "y", "vx", "vy", "t", "shots", "wet", "sunk", "bx", "by"] as const;

/** What a hole is doing, in `state.stage`. */
export const STAGE = { look: 0, play: 1, over: 2 } as const;

export const GolfState = schema({
  ...matchFields({ mode: "rush", level: "garden", bots: 8 }),
  players: t.map(Player),
  course: t.string().default(""), // the ids of the holes of this match, with commas
  hole: t.uint8().default(0), // which of those
  stage: t.uint8().default(0),
  left: t.float32().default(0), // seconds left of this stage
  clock: t.float64().default(0), // for everything that moves by itself
}, "GolfState");
export type GolfState = SchemaType<typeof GolfState>;

export const Input = schema({
  aim: t.float32().default(0),
  power: t.float32().default(0),
  hit: t.boolean().default(false),
}, "GolfInput");
export interface Command { aim: number; power: number; hit: boolean }
export const IDLE: Command = { aim: 0, power: 0, hit: false };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "hit"; id: string; x: number; y: number; a: number; power: number }
  /** The ball of `id` ran into something. */
  | { k: "wall" | "bumper" | "pipe" | "boost"; id: string; x: number; y: number; power: number }
  /** Two balls. `by` was the faster one. */
  | { k: "knock"; id: string; by: string; x: number; y: number; power: number }
  /** `by` knocked them in, or is "". */
  | { k: "splash"; id: string; by: string; x: number; y: number }
  | { k: "sunk"; id: string; by: string; place: number; shots: number; points: number }
  | { k: "hole"; n: number };

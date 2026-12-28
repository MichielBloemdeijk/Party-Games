import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

/** How somebody who is on the bus still joins in. */
export const FORMS = ["", "crow", "car", "fan"] as const;
export const CROW = 1, CAR = 2, FAN = 3;

// x goes along the road, y is to the right of its middle, z is height above the road.
export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  z: t.float64().default(0),
  vx: t.float64().default(0), // pushes, which fade out
  vy: t.float64().default(0),
  vz: t.float64().default(0),
  v: t.float64().default(0), // walking speed
  s: t.float64().default(0), // walking sideways
  tilt: t.float64().default(0), // -1 falls to the left, 1 falls to the right
  legs: t.float64().default(100),
  stride: t.float64().default(0), // metres walked, for the beat
  groove: t.uint8().default(0), // good steps in a row
  missed: t.float64().default(0), // metres since the last good step
  tapped: t.boolean().default(false), // the button is still down
  down: t.float64().default(0), // seconds left on the ground
  // Set by the server
  form: t.uint8().default(0), // see FORMS. 0 = walking
  near: t.uint8().default(0), // how many people walk with you
  lead: t.float32().default(0), // metres in front of the others
  load: t.float32().default(0), // how heavy whatever you carry is
  slow: t.float32().default(1), // by a dog
  cards: t.uint8().default(0),
  hearts: t.uint8().default(0),
  bag: t.string().default(""), // w = water, f = food
  eat: t.float32().default(0), // seconds of kebab that are left. Somebody else can grab it
  snake: t.float32().default(0),
  safe: t.float32().default(0), // seconds in which the bus does nothing
  arm: t.string().default(""), // who you walk arm in arm with
  hold: t.string().default(""), // the person or thing you carry
  by: t.string().default(""), // who carries you
  cd2: t.float32().default(0),
  tickets: t.uint8().default(0), // what you did for and against the walkers from the bus
  good: t.uint8().default(0), // how often you helped the walkers from the bus
  place: t.uint8().default(0), // after the finish: 1 is the winner
}, "Walker");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "z", "vx", "vy", "vz", "v", "s", "tilt", "legs", "stride", "groove", "missed", "tapped", "down", "aim", "alive"] as const;

export const THINGS = ["water", "food", "peel", "lamp", "piano", "cow", "dog", "gate", "train", "coffee", "van", "umbrella", "bike"] as const;
export type ThingKind = (typeof THINGS)[number];
/** Anything on the road that is not a player. */
export const Thing = schema({
  kind: t.string(),
  x: t.float32().default(0), y: t.float32().default(0), z: t.float32().default(0),
  a: t.float32().default(0), // direction
  n: t.uint8().default(0), // tickets or portions left, pushers, how often the dog must be shaken, train: 1 = bells, 2 = shut
  owner: t.string().default(""), // who carries it, or whom it bites
}, "WalkThing");
export type Thing = SchemaType<typeof Thing>;

export const WalkState = schema({
  ...matchFields({ mode: "evening", level: "heath", bots: 6 }),
  players: t.map(Player),
  things: t.map(Thing),
  /** The moments of the road, by part. "?" is still to be chosen. */
  route: t.string().default("road"),
  seed: t.uint32().default(1),
  bus: t.float64().default(-20), // its front
  busV: t.float32().default(0),
  angry: t.float32().default(0), // seconds that the driver is furious
  hunt: t.float32().default(0), // the driver has honked: seconds since then, 0 when nothing is going on
  prey: t.string().default(""), // who is last while it does
  side: t.int8().default(0), // where the road is split: the side that the bus is on, -1 or 1
  wind: t.float32().default(0), // the gust that blows now
  gust: t.float32().default(0), // the next one: seconds until it comes, negative from the right
  botLevel: t.string().default("normal"),
}, "WalkState");
export type WalkState = SchemaType<typeof WalkState>;

export const Input = schema({
  mx: t.float32().default(0), my: t.float32().default(0),
  a: t.boolean().default(false), b: t.boolean().default(false), c: t.boolean().default(false),
}, "WalkInput");
export interface Command { mx: number; my: number; a: boolean; b: boolean; c: boolean }
export const IDLE: Command = { mx: 0, my: 0, a: false, b: false, c: false };
/** Left and right swapped. Field by field, because what comes over the network has getters, and `...` skips those. */
export const mirrored = ({ mx, my, a, b, c }: Command): Command => ({ mx: -mx, my, a, b, c });

export type Sound = "push" | "fall" | "up" | "arm" | "loose" | "trip" | "throw" | "lift" | "take" | "drink" | "share" | "splash" | "slip" | "hole" | "bump" | "bark" | "shoo" | "bite" | "caw" | "drop" | "peel" | "horn" | "crash" | "five" | "hose" | "form" | "fly" | "blind" | "lamp" | "gate" | "together" | "moo" | "stumble" | "bells" | "train" | "open" | "coffee" | "kebab" | "grab" | "umbrella" | "bike" | "ring" | "wet";
/** One-shot effects. */
export type Fx =
  | { k: "do"; what: Sound; id: string; to: string; x: number; y: number; n: number }
  /** `n` is how many hearts are left. */
  | { k: "card"; id: string; n: number; x: number; y: number }
  /** The driver looked away. */
  | { k: "spared"; id: string; x: number; y: number }
  | { k: "heart"; id: string; n: number; x: number; y: number }
  | { k: "betray"; id: string; to: string; x: number; y: number }
  | { k: "out" | "back"; id: string; x: number; y: number }
  /** A big text for everybody. */
  | { k: "news"; text: string; sub: string; good: boolean }
  | { k: "say"; id: string; text: string };

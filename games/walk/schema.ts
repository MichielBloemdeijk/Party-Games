import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

/** `held` counts the poles from 1. The handles next to the buttons come after this. */
export const HANDLE = 100;
/** What the button does: dark for a while, lit until somebody presses it, and then the bell and the brakes. */
export const REST = 0, LIT = 1, STOP = 2;

export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see move.ts). x and y are inside the bus.
  t: t.float64().default(0), // their own clock, which says when the bus throws them
  x: t.float64().default(0),
  y: t.float64().default(0),
  vx: t.float64().default(0),
  vy: t.float64().default(0),
  grip: t.float64().default(1), // 1 is a dry hand, 0 slips
  stun: t.float64().default(0), // seconds without control
  tough: t.float64().default(0), // seconds that nobody can knock them over
  dash: t.float64().default(0), // seconds left of a shove
  wall: t.int8().default(0), // stuck to this side
  slide: t.boolean().default(false), // thrown by the brakes
  held: t.uint8().default(0), // a pole, or see HANDLE. 0 is nothing
  air: t.float64().default(0), // pulled out of the seat: seconds until they come down
  // Set by the server
  seat: t.uint8().default(0), // at this wheel, from 1
  up: t.float32().default(0), // out: seconds until they are back on the floor
  bag: t.uint8().default(0), // carries this suitcase, from 1
  way: t.uint8().default(0), // how they went out: 0 front, 1 left, 2 right
  pull: t.float32().default(0), // how far they are with pulling the driver out
  place: t.uint8().default(0),
  title: t.string().default(""), // what they were, once it is over
}, "Rider");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["t", "x", "y", "vx", "vy", "grip", "stun", "tough", "dash", "wall", "slide", "held", "air", "aim", "dashCd"] as const;

/** A place to drive from. A long bus has two. */
export const Wheel = schema({
  driver: t.string().default(""),
  sat: t.float64().default(0), // since when
  charge: t.float32().default(0),
  /** The last swing: when, to which side (1 is right), and how hard. */
  at: t.float64().default(-9), way: t.int8().default(0), power: t.float32().default(0), by: t.string().default(""),
}, "Wheel");
export type Wheel = SchemaType<typeof Wheel>;

/** A suitcase. It slides through the bus, somebody carries it, or it flies. */
export const Case = schema({
  x: t.float32().default(0), y: t.float32().default(0), vx: t.float32().default(0), vy: t.float32().default(0),
  /** Who carries it, and who threw it. */
  who: t.string().default(""), by: t.string().default(""),
  /** Seconds that it still flies, and seconds until it falls into the bus. */
  fly: t.float32().default(0), up: t.float32().default(0),
  /** From the crow, for whoever is behind. There is one at most, and it is always the last of the list. */
  gold: t.boolean().default(false),
}, "Case");
export type Case = SchemaType<typeof Case>;

export const BusState = schema({
  ...matchFields({ mode: "night", level: "heath", bots: 5 }),
  players: t.map(Player),
  seed: t.uint32().default(1),
  /** Seconds that this ride lasts already. Everything that happens has a time on this clock. */
  time: t.float64().default(0),
  /** Which ride it is, and what is different this time. "next" is known during the pause. */
  ride: t.uint8().default(0), twist: t.string().default(""), next: t.string().default(""),
  /** Between two rides: seconds until the next one begins. */
  pause: t.float32().default(0),
  /** How big the bus is, and where the poles are: "x y,x y". */
  long: t.float32().default(12.5), wide: t.float32().default(5.2), poles: t.string().default(""),
  wheels: t.array(Wheel),
  cases: t.array(Case),
  /** The buttons that are lit. -1 is none. See buttonAt. */
  lit: t.int8().default(-1), lit2: t.int8().default(-1),
  what: t.uint8().default(REST), since: t.float64().default(0),
  /** How often the price of the button went up already. */
  grown: t.float32().default(0),
  /** Who pressed, which button, and how many people flew out. */
  by: t.string().default(""), pressed: t.int8().default(-1), hits: t.uint8().default(0),
  /** The last stop of the ride. Nobody pressed it. */
  last: t.boolean().default(false),
  /** 1 = the sides are gone. */
  stage: t.uint8().default(0),
  /** Who leads and wears the crown. */
  hat: t.string().default(""),
  botLevel: t.string().default("normal"),
}, "BusState");
export type BusState = SchemaType<typeof BusState>;

export const Input = schema({ mx: t.float32().default(0), my: t.float32().default(0), a: t.boolean().default(false), b: t.boolean().default(false) }, "BusInput");
export interface Command { mx: number; my: number; a: boolean; b: boolean }
export const IDLE: Command = { mx: 0, my: 0, a: false, b: false };
export const mirrored = ({ mx, my, a, b }: Command): Command => ({ mx: -mx, my: -my, a, b });

/** One-shot effects. */
export type Fx =
  | { k: "seat"; id: string; from: string; wheel: number }
  | { k: "swing"; id: string; way: number; power: number; wheel: number }
  | { k: "honk"; id: string }
  | { k: "lit" }
  /** A hand on the red button. It rings as soon as they let go. */
  | { k: "cover"; id: string; button: number }
  /** Off the button again, because of `by`. */
  | { k: "off"; id: string; by: string; x: number; y: number }
  /** `late` let go just before, `ago` seconds before the bell. */
  | { k: "ding"; id: string; button: number; late: string; ago: number }
  | { k: "brake"; last: boolean }
  /** Somebody flew out. `by` gets the points, `took` tore them off, `n` is the how manieth of this stop. */
  | { k: "out"; id: string; by: string; n: number; points: number; took: string; way: number; x: number; y: number; drove: boolean; /** They wore the crown. */ crown: boolean }
  | { k: "stop"; id: string; n: number; points: number; /** Nobody else is left in the bus. */ sweep: boolean }
  | { k: "shove"; id: string; to: string; x: number; y: number; a: number; /** Off a pole. */ off: boolean; how: "shove" | "drop" }
  | { k: "whiff" | "grab" | "slip" | "land"; id: string; x: number; y: number }
  | { k: "splat"; id: string; by: string; x: number; y: number; way: number }
  | { k: "points"; id: string; n: number; to: string; why: "wheel" | "stay" | "shove" | "swing" | "case" | "gold"; x: number; y: number }
  | { k: "lift" | "throw"; id: string; x: number; y: number; n: number }
  /** A suitcase hit somebody. `seat` is out of the seat, and "" as `id` means that the bus did it. */
  | { k: "bump"; id: string; to: string; x: number; y: number; a: number; off: boolean; seat: boolean; /** Somebody threw it. */ thrown: boolean; gold: boolean }
  /** The crow brings something for whoever is last. */
  | { k: "gold"; id: string }
  | { k: "stage"; n: number }
  | { k: "ride"; n: number; twist: string }
  | { k: "over"; n: number }
  | { k: "hat"; id: string };

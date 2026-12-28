import { schema, t, type SchemaType } from "@colyseus/schema";
import type { Reward } from "./streaks.ts";
import { matchFields, playerFields } from "../../core/shared/schema.ts";

// As in Crumble, x and y are the ground. z is height.
export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  z: t.float64().default(0),
  vx: t.float64().default(0), // pushes from hits
  vy: t.float64().default(0),
  vz: t.float64().default(0), // jumping and falling
  mx: t.float64().default(0), // walking
  my: t.float64().default(0),
  pitch: t.float64().default(0),
  duck: t.float64().default(0), // 0 standing .. 1 crouched
  zoom: t.float64().default(0), // 0 .. 1 looking down the gun
  lean: t.float64().default(0), // how far the head is to the right, in units
  air: t.float64().default(0), // time since standing on something
  slide: t.float64().default(0), // seconds left of a slide. Below 0: how long until the next one
  dashT: t.float64().default(0),
  dashX: t.float64().default(0),
  dashY: t.float64().default(0),
  hp: t.float32().default(100),
  maxHp: t.float32().default(100),
  shield: t.float32().default(0),
  born: t.uint8().default(0), // goes up with every life
  face: t.float32().default(0), // the way to look at the start of that life. `aim` can be overtaken by what a player sent just before
  // Kill streaks, see streaks.ts
  streak: t.uint16().default(0),
  held: t.uint8().default(0), // rewards to use, one bit each
  uav: t.float32().default(0),
  boost: t.boolean().default(false), // picked up a Paint Drop
  extra: t.uint8().default(0), // grenades that need no waiting
  gold: t.boolean().default(false),
  // For the end of the match
  painted: t.uint16().default(0), // marks on the place
  far: t.uint16().default(0), // the longest splat, in units
  own: t.uint16().default(0), // paint from your own grenades
}, "PaintPlayer");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "z", "vx", "vy", "vz", "mx", "my", "aim", "pitch", "duck", "zoom", "lean", "air", "slide", "dashT", "dashX", "dashY", "dashCd", "alive"] as const;

/** Only the start is synced; both sides compute the same curve from it. */
export const Ball = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), vx: t.float32(), vy: t.float32(), vz: t.float32(), weapon: t.string(), owner: t.string(),
}, "Ball");
export type Ball = SchemaType<typeof Ball>;

export const Grenade = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), fuse: t.float32(), weapon: t.string(), owner: t.string(),
}, "Grenade");
export type Grenade = SchemaType<typeof Grenade>;

export const Bunker = schema({
  x: t.float64(), y: t.float64(), z: t.float64(), a: t.float64(), len: t.float64(), tall: t.float64(), hp: t.float32(), maxHp: t.float32(), life: t.float32(), owner: t.string(),
}, "Bunker");
export type Bunker = SchemaType<typeof Bunker>;

/** Lies still after `fall` seconds, for `life` seconds. */
export const Crate = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), fall: t.float32(), life: t.float32(), owner: t.string(), // nobody owns the golden marker
}, "Crate");
export type Crate = SchemaType<typeof Crate>;
export const Turret = schema({
  x: t.float64(), y: t.float64(), z: t.float64(), aim: t.float32(), pitch: t.float32(), hp: t.float32(), maxHp: t.float32(), life: t.float32(), owner: t.string(),
}, "Turret");
export type Turret = SchemaType<typeof Turret>;
/** `t` counts down to the first balloon, and goes on below 0 while they fall. */
export const Strike = schema({
  x: t.float32(), y: t.float32(), a: t.float32(), len: t.float32(), wide: t.float32(), t: t.float32(), owner: t.string(),
}, "Strike");
export type Strike = SchemaType<typeof Strike>;

export const PaintState = schema({
  ...matchFields({ mode: "splatrace", level: "towers", bots: 5 }),
  players: t.map(Player),
  bullets: t.map(Ball),
  bombs: t.map(Grenade),
  barriers: t.map(Bunker),
  crates: t.map(Crate),
  turrets: t.map(Turret),
  strikes: t.map(Strike),
  leader: t.string().default(""), // who wears the crown
  nukeBy: t.string().default(""), // who called it
  nukeT: t.float32().default(0), // seconds since then
  botLevel: t.string().default("medium"), // an entry of the bots settings
  skip: t.string().default(""), // can: only bots are left, so people may skip the rest of the round | on: that is happening now
}, "PaintState");
export type PaintState = SchemaType<typeof PaintState>;

export const Input = schema({
  mx: t.float32().default(0),
  my: t.float32().default(0),
  aim: t.float32().default(0),
  pitch: t.float32().default(0),
  a: t.boolean().default(false),
  b: t.boolean().default(false),
  barrier: t.boolean().default(false),
  dash: t.boolean().default(false),
  jump: t.boolean().default(false),
  duck: t.boolean().default(false),
  zoom: t.boolean().default(false),
  lean: t.float32().default(0), // -1 left .. 1 right
  reload: t.boolean().default(false),
  use: t.uint8().default(0), // a kept reward: its place in HELD plus one
  skip: t.boolean().default(false), // to the end of the round. Only counts while state.skip says that you can
}, "PaintInput");
export interface Command { mx: number; my: number; aim: number; pitch: number; a: boolean; b: boolean; barrier: boolean; dash: boolean; jump: boolean; duck: boolean; zoom: boolean; lean: number; reload: boolean; use: number; skip: boolean }
export const IDLE: Command = { mx: 0, my: 0, aim: 0, pitch: 0, a: false, b: false, barrier: false, dash: false, jump: false, duck: false, zoom: false, lean: 0, reload: false, use: 0, skip: false };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "shot"; id: string; w: string }
  | { k: "splat"; x: number; y: number; z: number; nx: number; ny: number; nz: number; by: string; s: number }
  | { k: "blocked"; id: string; by: string }
  | { k: "hit"; x: number; y: number; z: number; a: number; id: string; by: string; damage: number; head: boolean }
  | { k: "out"; x: number; y: number; z: number; id: string; by: string; w: string }
  | { k: "boom"; x: number; y: number; z: number; r: number; by: string }
  | { k: "bounce"; x: number; y: number; z: number }
  | { k: "wall"; x: number; y: number; z: number }
  | { k: "break"; x: number; y: number; z: number }
  | { k: "dash"; id: string }
  | { k: "throw"; id: string }
  | { k: "turret"; x: number; y: number; z: number }
  | { k: "streak"; id: string; n: number; left: number }
  | { k: "shutdown"; id: string; n: number; bonus: number }
  | { k: "earned" | "called"; id: string; r: Reward }
  | { k: "prize"; x: number; y: number; z: number } // a golden marker is on its way
  | { k: "crown"; id: string; from: string } // the crown was splatted
  | { k: "denied"; id: string }
  | { k: "pickup"; id: string; x: number; y: number; z: number; by: string }
  | { k: "nuke"; id: string };

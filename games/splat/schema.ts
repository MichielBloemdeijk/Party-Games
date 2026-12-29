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
  ride: t.uint8().default(0), // RIDE in move.ts
  // For the end of the match
  painted: t.uint16().default(0), // marks on the place
  far: t.uint16().default(0), // the longest splat, in units
  own: t.uint16().default(0), // paint from your own grenades
  // Modes with another goal, see goals.ts
  kit: t.string().default(""), // an entry of the kits, instead of the class
  lives: t.uint8().default(0), // only counts where you have a few
  // Abilities from the field, see abilities.ts. The numbers are seconds that are left.
  ability: t.uint8().default(0), // what you hold: its place in ABILITIES plus one
  spring: t.float64().default(0), // predicted
  hookT: t.float64().default(0), // predicted, like where the hook is
  hookX: t.float64().default(0),
  hookY: t.float64().default(0),
  hookZ: t.float64().default(0),
  mirror: t.float32().default(0),
  barrel: t.float32().default(0),
  blow: t.float32().default(0),
  blind: t.float32().default(0),
}, "PaintPlayer");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "z", "vx", "vy", "vz", "mx", "my", "aim", "pitch", "duck", "zoom", "lean", "air", "slide", "dashT", "dashX", "dashY", "dashCd", "alive", "ride", "spring", "hookT", "hookX", "hookY", "hookZ"] as const;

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

/** Lies still after `fall` seconds, for `life` seconds. The first `hold` of those it is only for its owner. */
export const Crate = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), fall: t.float32(), life: t.float32(), hold: t.float32().default(0), owner: t.string(), // nobody owns the golden marker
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

/** Somebody steers it down. The key is who, so everybody has at most one. */
export const Missile = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), aim: t.float32(), pitch: t.float32(), fast: t.boolean(),
}, "Missile");
export type Missile = SchemaType<typeof Missile>;

/** Flies around the field by itself while somebody shoots from it. The key is who. `turn` is how far around it is, `aim` and `pitch` are its gun. */
export const Heli = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), mx: t.float32().default(0), my: t.float32().default(0), turn: t.float32(), aim: t.float32(), pitch: t.float32(), hp: t.float32(), maxHp: t.float32(), left: t.float32(),
}, "Heli");
export type Heli = SchemaType<typeof Heli>;

/** A checkpoint or hot spot. `take` goes from 0 to 1 while the team `by` paints it. */
export const Zone = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), r: t.float32(), team: t.uint8().default(0), by: t.uint8().default(0), take: t.float32().default(0), on: t.boolean().default(true), fight: t.boolean().default(false),
}, "Zone");
export type Zone = SchemaType<typeof Zone>;
/** The flag of a team, by team number. While somebody carries it, it is where they are. */
export const Flag = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), home: t.boolean().default(true), by: t.string().default(""), left: t.float32().default(0),
}, "Flag");
export type Flag = SchemaType<typeof Flag>;
/** What somebody leaves behind in Splat Confirmed. */
export const Tag = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), team: t.uint8(), owner: t.string(), left: t.float32(),
}, "Tag");
export type Tag = SchemaType<typeof Tag>;

/** An ability on the field. `what` is its place in ABILITIES plus one. */
export const Loot = schema({
  x: t.float32(), y: t.float32(), z: t.float32(), what: t.uint8(), left: t.float32().default(0), // 0 = stays until somebody takes it
}, "Loot");
export type Loot = SchemaType<typeof Loot>;
/** What an ability put into the world: duck, boulder, bubble, soap or potato. `on` is who has the potato. */
export const Thing = schema({
  kind: t.string(), x: t.float32(), y: t.float32(), z: t.float32(), r: t.float32(), aim: t.float32().default(0), left: t.float32(), owner: t.string(), on: t.string().default(""),
}, "Thing");
export type Thing = SchemaType<typeof Thing>;

/** One broken pane or crate brace. Side points along +x, +y, -x or -y. u runs along the opening, z is height. */
export const Breakage = schema({
  cell: t.uint16(), side: t.uint8(), u: t.float32(), z: t.float32(),
}, "Breakage");
export type Breakage = SchemaType<typeof Breakage>;

export const PaintState = schema({
  ...matchFields({ mode: "splatrace", level: "street", bots: 5 }),
  players: t.map(Player),
  bullets: t.map(Ball),
  bombs: t.map(Grenade),
  barriers: t.map(Bunker),
  crates: t.map(Crate),
  turrets: t.map(Turret),
  strikes: t.map(Strike),
  missiles: t.map(Missile),
  helis: t.map(Heli),
  leader: t.string().default(""), // who wears the crown
  nukeBy: t.string().default(""), // who called it
  nukeT: t.float32().default(0), // seconds since then
  botLevel: t.string().default("medium"), // an entry of the bots settings
  skip: t.string().default(""), // can: only bots are left, so people may skip the rest of the round | on: that is happening now
  scores: t.array("uint16"), // by team number, in modes where splats are not what counts. In a big battle: tickets left
  zones: t.map(Zone),
  flags: t.map(Flag),
  tags: t.map(Tag),
  broken: t.array(Breakage),
  loot: t.map(Loot),
  things: t.map(Thing),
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
  ability: t.boolean().default(false), // use what you picked up
  skip: t.boolean().default(false), // to the end of the round. Only counts while state.skip says that you can
}, "PaintInput");
export interface Command { mx: number; my: number; aim: number; pitch: number; a: boolean; b: boolean; barrier: boolean; dash: boolean; jump: boolean; duck: boolean; zoom: boolean; lean: number; reload: boolean; use: number; ability: boolean; skip: boolean }
export const IDLE: Command = { mx: 0, my: 0, aim: 0, pitch: 0, a: false, b: false, barrier: false, dash: false, jump: false, duck: false, zoom: false, lean: 0, reload: false, use: 0, ability: false, skip: false };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "shot"; id: string; w: string }
  | { k: "splat"; x: number; y: number; z: number; nx: number; ny: number; nz: number; by: string; s: number }
  | { k: "blocked"; id: string; by: string }
  | { k: "hit"; x: number; y: number; z: number; a: number; id: string; by: string; damage: number; head: boolean; air?: boolean } // `air`: not them but their helicopter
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
  | { k: "denied"; id: string; why: "" | "flag" | "sky" }
  | { k: "crash"; id: string; by: string; x: number; y: number; z: number } // a helicopter was shot down
  | { k: "pickup"; id: string; x: number; y: number; z: number; by: string }
  | { k: "nuke"; id: string }
  | { k: "gun"; id: string; up: boolean } // another gun in Gun Game
  | { k: "broke"; id: string; by: string; n: number } // lost all points to a paint can
  | { k: "infected"; id: string; by: string } // nobody: one of the first
  | { k: "zone"; n: string; team: number; from: number; x: number; y: number; z: number } // painted, or lost when `team` is 0
  | { k: "hill"; x: number; y: number; z: number } // the hot spot moved
  | { k: "flag"; what: "taken" | "dropped" | "back" | "scored"; id: string; team: number; x: number; y: number; z: number } // `team` is whose flag
  | { k: "took"; id: string; what: number; x: number; y: number; z: number } // picked up an ability
  | { k: "trick"; id: string; what: number; to: string; x: number; y: number; z: number } // used it. `to` is who it was aimed at
  | { k: "nope"; id: string; what: number } // it does nothing here, so you keep it
  | { k: "passed"; id: string; by: string; x: number; y: number; z: number } // the hot potato
  | { k: "mirrored"; id: string; x: number; y: number; z: number }
  | { k: "plop"; by: string; x: number; y: number; z: number } // paint on a bubble or a duck
  | { k: "tag"; id: string; own: boolean; x: number; y: number; z: number };

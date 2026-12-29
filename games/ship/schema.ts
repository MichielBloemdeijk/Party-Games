import { Encoder, schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";
import { Loose, Pilot, type DerbyFx } from "./derbySchema.ts";

/** Twelve full ships are far more than the 64 KB that is standard. */
Encoder.BUFFER_SIZE = 512 * 1024;

// As in Splat, x and y are the ground and z is height. On a small planet x, y, z is measured from its middle.
/** A sticker on somebody. The place is in millimetres from their feet, with x to the front. */
export const Worn = schema({ art: t.uint16(), size: t.uint8(), turn: t.uint8(), x: t.int16(), y: t.int16(), z: t.int16(), nx: t.int8(), ny: t.int8(), nz: t.int8(), on: t.uint8().default(0), by: t.string().default("") }, "Worn");
export type Worn = SchemaType<typeof Worn>;

export const Player = schema({
  ...playerFields(),
  ship: t.string().default(""), // the owner of the ship you are on, or that waits for you
  on: t.uint8().default(0), // 0 = on a ship, otherwise the place you walk on, plus one. From 100 on it is a home, see home.ts
  seat: t.uint16().default(0), // the piece you sit in
  // Predicted by the client (see move.ts)
  x: t.float32().default(0), y: t.float32().default(0), z: t.float32().default(0),
  vx: t.float32().default(0), vy: t.float32().default(0), vz: t.float32().default(0),
  pitch: t.float32().default(0),
  ground: t.boolean().default(true),
  fx: t.float32().default(1), fy: t.float32().default(0), fz: t.float32().default(0), // where aim 0 points to on a planet
  perks: t.uint8().default(0), // see PERKS
  dance: t.boolean().default(false),
  holds: t.string().default(""), // a loose thing
  crates: t.uint8().default(0), // how many they ever opened
  paint: t.uint8().default(0), // walks around in the colour of somebody else: their colour plus one
  call: t.string().default(""), // who calls you on the phone
  glove: t.boolean().default(false), // what they have, they have in the giant glove
  grip: t.string().default(""), held: t.string().default(""), // who they have in it, and in whose glove they are
  tumble: t.boolean().default(false), // was thrown, and is still flying
  calm: t.boolean().default(false), // is building or wants to be left alone, so nobody can grab them
  worn: t.array(Worn), // stickers on them
}, "ShipPlayer");
export type Player = SchemaType<typeof Player>;
export const PREDICTED = ["x", "y", "z", "vx", "vy", "vz", "aim", "pitch", "ground", "fx", "fy", "fz", "on", "seat", "ship", "tumble"] as const;
export const PERKS = { bell: 1, springs: 2 } as const;

/** One room of the floor plan. */
export const Room = schema({
  part: t.string(), x: t.int8(), y: t.int8(),
  color: t.uint8().default(0), look: t.uint8().default(0), // of the walls, by the lists in pieces.ts
  theme: t.uint8().default(0), // by THEMES in parts.ts
  loan: t.uint16().default(0), owner: t.string().default(""), // stolen: which one (see thief.ts), and whose it is
}, "ShipRoom");
export type Room = SchemaType<typeof Room>;

/** Something that somebody put down, inside or outside. x, y and z are in millimetres from the first square, qx to qw say how it is turned. */
export const Piece = schema({
  what: t.string(), out: t.boolean().default(false),
  x: t.int16(), y: t.int16(), z: t.int16(), qx: t.int16().default(0), qy: t.int16().default(0), qz: t.int16().default(0), qw: t.int16().default(32767),
  size: t.uint8().default(100), flip: t.boolean().default(false), color: t.uint8().default(0), look: t.uint8().default(0),
  auto: t.uint8().default(0), // which piece of the set of its room it is, plus one, until somebody moves it
  on: t.boolean().default(true),
  text: t.string().default(""), // written on it
  air: t.uint8().default(100), // what is still in something that goes flat, see toys.ts
}, "ShipPiece");
export type Piece = SchemaType<typeof Piece>;

/** Stuck to a room or a piece. Positions are in millimetres from its middle, and turn and grow with it. The direction of the wall is in 1/127. */
export const Sticker = schema({
  to: t.uint16(), art: t.uint16(), by: t.uint8(), size: t.uint16(), turn: t.uint8(),
  x: t.int16(), y: t.int16(), z: t.int16(), nx: t.int8(), ny: t.int8(), nz: t.int8(),
}, "Sticker");
export type Sticker = SchemaType<typeof Sticker>;

export const Thing = schema({ kind: t.string(), x: t.float32(), y: t.float32(), z: t.float32(), by: t.string().default("") }, "Thing");
export type Thing = SchemaType<typeof Thing>;

/** A small thing that happens aboard, see moments.ts. `k` is empty when there is none, `left` are seconds and `n` how many people are at it. */
export const Moment = schema({ k: t.string().default(""), x: t.float32().default(0), y: t.float32().default(0), z: t.float32().default(0), a: t.float32().default(0), left: t.uint8().default(0), n: t.uint8().default(0) }, "Moment");

/** What everybody aboard any ship works on together, see evening.ts: `n` of `of` stars, and `left` are the seconds of the party. */
export const Eve = schema({ n: t.uint8().default(0), of: t.uint8().default(0), left: t.uint8().default(0) }, "Eve");

/** The ship of one person. Its rooms lie `slot` times GAP away in x, so everybody has their own place on the ground. */
export const Ship = schema({
  slot: t.uint8().default(0), color: t.uint8().default(0),
  rooms: t.map(Room), pieces: t.map(Piece), stickers: t.map(Sticker), things: t.map(Thing),
  authors: t.array("string"), // who stuck something, by the number in a sticker
  gold: t.array("string"), // parts that shine
  hull: t.array("uint16"), // the two large stickers on the outside, 0 = none
  // Where it is in space. It points to (sin a, cos a).
  x: t.float32().default(0), y: t.float32().default(0), a: t.float32().default(0),
  burn: t.boolean().default(false), // the engines are on
  goes: t.uint8().default(0), // flies there by itself, plus one
  at: t.uint8().default(0), // has landed there, plus one
  lift: t.uint16().default(0), liftX: t.int8().default(0), liftY: t.int8().default(0), liftS: t.uint8().default(0), // the room that hangs in the glove, where it goes, and how long that takes in tenths of a second
  foam: t.uint8().default(0), // seconds, after the car wash
  fun: t.ref(Moment),
  hook: t.string().default(""), // only for a loose room: the ship that pulls it in
}, "Ship");
export type Ship = SchemaType<typeof Ship>;

/** Left in a mailbox. */
export const Note = schema({ by: t.string(), text: t.string().default(""), art: t.uint16().default(0) }, "HomeNote");
export type Note = SchemaType<typeof Note>;
/** The planet of one person, see home.ts. The places of its pieces and stickers are in millimetres from its middle. */
export const Home = schema({
  slot: t.uint8().default(0), color: t.uint8().default(0), seed: t.uint16().default(0), name: t.string().default(""),
  rev: t.uint16().default(0), // another number whenever a piece changes
  pieces: t.map(Piece), stickers: t.map(Sticker), authors: t.array("string"),
  display: t.map("string"), // just the chosen keepsakes, by kind. Progress stays with the owner.
  words: t.map("string"), // what is written on a piece from a war, in lines
  flagBy: t.string().default(""), flagName: t.string().default(""), flagColor: t.uint8().default(0), flagArt: t.uint16().default(0), // whoever raised theirs last, "" = the owner
  notes: t.array(Note), unread: t.boolean().default(false),
}, "ShipHome");
export type Home = SchemaType<typeof Home>;

/** What everybody gets to see when bags and crates open. */
export const Prize = schema({ id: t.string().default(""), kind: t.string().default(""), what: t.string().default(""), gold: t.boolean().default(false) }, "Prize");
export type Prize = SchemaType<typeof Prize>;
export const Show = schema({
  step: t.string().default(""), // "", bags, crate or rest
  left: t.float32().default(0),
  n: t.uint8().default(0), // which crate
  who: t.string().default(""),
  options: t.array("string"), // the winner picks one of these
  prizes: t.array(Prize),
}, "Show");
export type Show = SchemaType<typeof Show>;

/** Somebody who wrote a law, in the museum. */
export const Statue = schema({ id: t.string().default(""), name: t.string().default(""), color: t.uint8().default(0), law: t.string().default(""), laws: t.uint8().default(1), hat: t.string().default("") }, "Statue");
export type Statue = SchemaType<typeof Statue>;
/** A room at lost property. */
export const Lost = schema({ part: t.string().default(""), name: t.string().default("") }, "Lost");
export type Lost = SchemaType<typeof Lost>;
/** What is going on in the places of outposts.ts. */
export const Out = schema({
  vanX: t.float32().default(0), vanY: t.float32().default(0), vanBack: t.boolean().default(false),
  shut: t.boolean().default(false), up: t.boolean().default(false), keeper: t.string().default(""), around: t.uint16().default(0), paid: t.uint16().default(0), // the toll gate
  statues: t.array(Statue), lost: t.array(Lost),
}, "Out");
export type Out = SchemaType<typeof Out>;

export const ShipState = schema({
  ...matchFields({ mode: "hangout", level: "violet", bots: 2 }),
  players: t.map(Player),
  ships: t.map(Ship),
  homes: t.map(Home), // also of people who are not here
  wrecks: t.map(Ship), // rooms that were knocked off and float in space
  names: t.map("string"), // of everybody who ever stuck something, or whose room is stolen
  session: t.uint16().default(0),
  shared: t.array("string"), // rare parts that everybody may use
  found: t.map("string"), // rare part -> who found it
  show: t.ref(Show),
  last: t.string().default(""), // who came last in the newest chapter
  out: t.ref(Out),
  eve: t.ref(Eve),
  // The race and the scrapyard, see derby.ts.
  derby: t.string().default(""), // which one, or ""
  course: t.uint8().default(0), // which course of the race
  yard: t.float32().default(0), // the size of the scrapyard now
  pilots: t.map(Pilot),
  loose: t.map(Loose),
  loaners: t.map(Ship), // ships for people who never built one, only for this match
}, "ShipState");
export type ShipState = SchemaType<typeof ShipState>;

export const Input = schema({
  mx: t.float32().default(0), my: t.float32().default(0), aim: t.float32().default(0), pitch: t.float32().default(0), jump: t.boolean().default(false),
}, "ShipInput");
/** In the pilot's seat `my` is the engines and `mx` leans to the right. */
export interface Command { mx: number; my: number; aim: number; pitch: number; jump: boolean }
export const IDLE: Command = { mx: 0, my: 0, aim: 0, pitch: 0, jump: false };

/** What somebody can choose about a piece. */
export type Placing = Pick<Piece, "what" | "out" | "x" | "y" | "z" | "qx" | "qy" | "qz" | "qw" | "size" | "flip" | "color" | "look" | "text">;
/** Everything that is not walking. */
export type Order =
  | { k: "stick"; to: number; art: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; turn: number; size: number }
  | { k: "board"; home?: string; prizes?: boolean } // straight in, without the menu, and maybe to the planet of somebody
  | { k: "planet"; id: string } // to the home of somebody
  | { k: "note"; text: string; art: number } | { k: "tear"; n: number } | { k: "readMail" } // the mailbox where you are
  | { k: "hull"; side: number; art: number }
  | { k: "undo" | "clean" | "shake" | "home" | "stand" | "land" | "out" | "in" | "throw" | "award" }
  | { k: "answer" } // the phone
  | { k: "display"; award: string; on: boolean }
  | { k: "mine" } // tell me what I have: a screen asks this once it is ready
  | { k: "add"; part: string; x: number; y: number }
  | { k: "remove"; x: number; y: number }
  | { k: "move"; x: number; y: number; toX: number; toY: number } // a whole room
  | ({ k: "put"; text?: string } & Omit<Placing, "text">)
  | ({ k: "set"; id: number } & Partial<Placing>)
  | { k: "drop"; id: number }
  | { k: "paint"; id: number; color: number; look: number; theme?: number } // a room
  | { k: "peel"; id: string } // takes one sticker off
  | { k: "wear"; id: string; art: number; on: number; x: number; y: number; z: number; nx: number; ny: number; nz: number; turn: number; size: number } // sticks something on somebody
  | { k: "wipe" } // takes all stickers off yourself
  | { k: "bridge" } // to your own bridge
  | { k: "pilot" } // from anywhere aboard to the seat that flies
  | { k: "back" } // undo building
  | { k: "keep" | "load"; n: number } // a design
  | { k: "visit"; id: string }
  | { k: "use"; id: number; n: number }
  | { k: "touch"; n: number } // something on a planet
  | { k: "grab"; id: string }
  | { k: "glove"; id: string } // grabs this, or throws what you have
  | { k: "claim" } // the stolen room you stand in goes home
  | { k: "calm"; on: boolean } // leave me alone
  | { k: "go"; to: number }
  | { k: "again" | "ships" } // after a race: another one, or back to walking around
  | { k: "pick"; n: number };

/** One-shot effects sent alongside the state. */
export type Fx =
  | { k: "use"; ship: string; piece: number; n: number; id: string; v: number; /** In place of what the thing always says. */ say?: string }
  | { k: "touch"; on: number; n: number; id: string; v: number; say?: string }
  | { k: "home"; on: number; piece: number; n: number; id: string; v: number; does: string }
  | { k: "stick"; ship: string; id: string; s: string }
  | { k: "undo" | "clean"; ship: string; id: string }
  | { k: "peel"; ship: string; id: string; s: string; art: number; size: number }
  | { k: "wear"; id: string; by: string }
  | { k: "built" | "folded"; ship: string; x: number; y: number }
  | { k: "put"; ship: string; id: number }
  | { k: "shaken"; ship: string }
  | { k: "party"; does: "star" | "start" | "gift"; n: number; what: string }
  | { k: "moment"; ship: string; what: string; does: "done" | "gone"; x: number; y: number; who: string }
  | { k: "came"; id: string; ship: string }
  | { k: "throw"; id: string }
  | { k: "glove"; id: string; to: string }
  | { k: "hurled"; id: string; by: string }
  | { k: "loose" | "bonk"; id: string }
  | { k: "thump"; ship: string; x: number; y: number } // a room is down again
  | { k: "knock"; ship: string; by: string; id: string } // id of the wreck
  | { k: "hook"; id: string; ship: string }
  | { k: "snap"; id: string }
  | { k: "egg"; ship: string; x: number; y: number; z: number; nx: number; ny: number; cake?: boolean }
  | { k: "bump" | "landed" | "left"; ship: string }
  | DerbyFx
  | { k: "show"; step: string };

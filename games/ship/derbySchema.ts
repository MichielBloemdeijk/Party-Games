import { schema, t, type SchemaType } from "@colyseus/schema";

/** What is going on with somebody, as bits of `on`. */
export const ON = { paper: 1, sheep: 2, spin: 4, duck: 8, boost: 16 } as const;

/** Somebody who flies along in a race or in the scrapyard. The ship itself is the one in `ships`, and nothing here ever changes it. */
export const Pilot = schema({
  // It points to (sin a, cos a), like every ship. This is the middle of its rooms.
  x: t.float32().default(0), y: t.float32().default(0), a: t.float32().default(0), vx: t.float32().default(0), vy: t.float32().default(0),
  burn: t.boolean().default(false),
  on: t.uint8().default(0), // see ON
  place: t.uint8().default(1),
  far: t.float32().default(0), // race: metres along the course
  has: t.string().default(""), // race: what they picked up. scrap: the piece in their glove
  rest: t.uint8().default(0), // scrap: how long until the button works again, in tenths of a second
  done: t.float32().default(0), // seconds, once they are there. scrap: when only the seat was left
  lost: t.array("uint16"), // scrap: rooms that broke off
  worn: t.uint8().default(0), // scrap: how close the next room is to breaking off, in percent
  hits: t.uint8().default(0), // scrap: rooms of others that they broke off
  points: t.uint8().default(0), // scrap: at the end, with what they get for lasting long
  pest: t.boolean().default(false), // scrap: only has a seat left
  hook: t.string().default(""), // race: whom their plunger is stuck to
  talent: t.string().default(""), // what their ship is good at
  prize: t.string().default(""), // a title at the end
  again: t.boolean().default(false), // wants another one
}, "DerbyPilot");
export type Pilot = SchemaType<typeof Pilot>;

/** Something that lies or flies around. */
export const Loose = schema({
  kind: t.string().default(""), // box, paper, scrap
  x: t.float32().default(0), y: t.float32().default(0),
  ship: t.string().default(""), room: t.uint16().default(0), // scrap: which room of whose ship it was
  by: t.string().default(""), // who threw it, or has it in their glove
  off: t.boolean().default(false), // a box that was just taken
}, "DerbyLoose");
export type Loose = SchemaType<typeof Loose>;

/** What happened, for the eyes and ears. */
export type DerbyFx =
  | { k: "crash"; x: number; y: number; hard: number; a: string; b: string }
  | { k: "ring"; id: string }
  | { k: "got"; id: string; what: string }
  | { k: "item"; id: string; what: string; to: string[] }
  | { k: "saved"; id: string } // the duck took it
  | { k: "tow"; id: string }
  | { k: "pipe"; id: string }
  | { k: "flushed"; id: string; place: number }
  | { k: "wrap"; id: string }
  | { k: "off"; id: string; room: number; by: string; x: number; y: number }
  | { k: "ram"; id: string }
  | { k: "bare"; id: string; by: string }
  | { k: "clamp" | "sling"; id: string };

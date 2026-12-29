import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";
import { MATERIALS } from "./spec.ts";

export const Player = schema({
  ...playerFields(),
  // Predicted by the client (see move.ts)
  x: t.float64().default(0),
  y: t.float64().default(0),
  vx: t.float64().default(0), // knockback velocity
  vy: t.float64().default(0),
  mx: t.float64().default(0), // walking velocity
  my: t.float64().default(0),
  dashT: t.float64().default(0),
  dashX: t.float64().default(0),
  dashY: t.float64().default(0),
  drawT: t.float64().default(0), // still walks slowly because of a shot
  // In the cart of their clan: how far along the rails, in cells, and how fast. Below 0 is towards home.
  riding: t.boolean().default(false),
  rail: t.float64().default(0),
  railV: t.float64().default(0),
  hp: t.float32().default(100),
  back: t.float32().default(0), // seconds until they are back
  guard: t.float32().default(0), // seconds that nobody can hurt them, because they only just came back
  lives: t.uint8().default(0), // how often they still come back in the last stand
  swings: t.uint8().default(0), // goes up with every swing
  // Levels, 0 = none
  pick: t.uint8().default(1),
  sword: t.uint8().default(1),
  bow: t.uint8().default(0),
  armour: t.uint8().default(0),
  bombs: t.uint8().default(0),
  // Their own materials, when those are not shared
  wood: t.uint16().default(0),
  stone: t.uint16().default(0),
  iron: t.uint16().default(0),
  gem: t.uint16().default(0),
  // What is in their bag, on its way home
  gotWood: t.uint16().default(0),
  gotStone: t.uint16().default(0),
  gotIron: t.uint16().default(0),
  gotGem: t.uint16().default(0),
}, "BreachPlayer");
export type Player = SchemaType<typeof Player>;

/** The fields the shared movement step reads or writes. */
export const PREDICTED = ["x", "y", "vx", "vy", "mx", "my", "aim", "dashT", "dashX", "dashY", "dashCd", "drawT", "alive", "riding", "rail", "railV"] as const;

/** Only the start is synced; both sides fly arrows in a straight line. */
export const Arrow = schema({ x: t.float32(), y: t.float32(), vx: t.float32(), vy: t.float32(), team: t.uint8(), owner: t.string() }, "BreachArrow");
export type Arrow = SchemaType<typeof Arrow>;
/** Flies from x, y to tx, ty in `fly` seconds, and goes off `fuse` seconds after that. */
export const Bomb = schema({ x: t.float32(), y: t.float32(), tx: t.float32(), ty: t.float32(), fly: t.float32(), fuse: t.float32(), team: t.uint8(), owner: t.string() }, "BreachBomb");
export type Bomb = SchemaType<typeof Bomb>;

/** What fell out of a bag, or did not fit in one. For whoever comes first. */
export const Sack = schema({ x: t.float32(), y: t.float32(), wood: t.uint16(), stone: t.uint16(), iron: t.uint16(), gem: t.uint16() }, "BreachSack");
export type Sack = SchemaType<typeof Sack>;
/** The mine cart of a clan, `s` cells from the start of its railway. Everybody works out the rest from the rails. */
export const Cart = schema({ s: t.float32(), home: t.boolean().default(false), wood: t.uint16().default(0), stone: t.uint16().default(0), iron: t.uint16().default(0), gem: t.uint16().default(0) }, "BreachCart");
export type Cart = SchemaType<typeof Cart>;
export const loadOf = (c: Cart): number => c.wood + c.stone + c.iron + c.gem;
/** What is in somebody's bag, in the order of MATERIALS. */
export const BAG = ["gotWood", "gotStone", "gotIron", "gotGem"] as const;
export const bagOf = (p: Player): number => p.gotWood + p.gotStone + p.gotIron + p.gotGem;

/** The map is not in here: everybody only gets the part their clan can see, as the message "cells". */
export const BreachState = schema({
  ...matchFields({ mode: "clans", level: "mountain", bots: 5 }),
  players: t.map(Player),
  arrows: t.map(Arrow),
  bombs: t.map(Bomb),
  sacks: t.map(Sack),
  carts: t.map(Cart), // by team
  botLevel: t.string().default("medium"), // an entry of the bots settings
  open: t.boolean().default(false), // the wall has fallen
  safe: t.float32().default(1), // the part of the cave that still stands, from the middle
  piles: t.array("uint16"), // shared materials by team, see pileAt
  cores: t.array("float32"), // health by team
}, "BreachState");
export type BreachState = SchemaType<typeof BreachState>;
export const pileAt = (team: number, material: number) => team * MATERIALS.length + material;

export const Input = schema({
  mx: t.float32().default(0), my: t.float32().default(0), aim: t.float32().default(0), dist: t.float32().default(1),
  use: t.boolean().default(false), shoot: t.boolean().default(false), bomb: t.boolean().default(false), dash: t.boolean().default(false),
  act: t.uint8().default(0), // place in KINDS + 1, SPIRIT + colour, or SYNC. Counts once, until it was 0 again
}, "BreachInput");
export interface Command { mx: number; my: number; aim: number; dist: number; use: boolean; shoot: boolean; bomb: boolean; dash: boolean; act: number }
export const IDLE: Command = { mx: 0, my: 0, aim: 0, dist: 1, use: false, shoot: false, bomb: false, dash: false, act: 0 };
/** Asks for the whole map. */
export const SYNC = 255;
/** A ghost picks the unique colour of a living player, outside the range of forge actions. */
export const SPIRIT = 32;

/** The message "cells": the whole map of a clan, or only what changed. */
export type CellsMessage = { w: number; h: number; all: number[]; /** The cells of every railway, by team. */ rails: number[][] } | { at: number[]; to: number[] };

/** The TV gets only the wall until it falls. After that all clans see the same map. */
export type PublicMap = { w: number; h: number; wall: number[] } | CellsMessage;

/** Why you can't have something right now. */
export type No = "best" | "full" | "open" | "looking" | "pay" | "forge" | "far" | "room" | "taken" | "track";
/** Before the wall falls, these only go to the clans that can see the place. */
export type Fx =
  | { k: "chip"; i: number; left: number }
  | { k: "gone"; i: number; was: number; id: string; got: number[] }
  | { k: "fuse"; i: number }
  | { k: "sack"; id: string; x: number; y: number; got: number[] }
  | { k: "bank"; id: string; got: number[] }
  | { k: "full"; id: string }
  /** Somebody puts their bag in the cart, sends it home, or takes out what is in there. And it arrives. */
  | { k: "load"; id: string; x: number; y: number; got: number[] }
  | { k: "roll"; team: number; x: number; y: number }
  | { k: "rob"; id: string; team: number; x: number; y: number; got: number[] }
  | { k: "unload"; team: number; x: number; y: number; got: number[] }
  | { k: "built"; i: number }
  | { k: "bought"; id: string; what: number; level: number }
  /** The forge says no: what for, why, and which material is missing. Only to whoever asked. */
  | { k: "no"; id: string; what: number; why: No; m?: number }
  /** `much` is the damage, after what the armour stopped. */
  | { k: "hit"; id: string; x: number; y: number; by: string; much: number }
  /** A blow on somebody who can't be hurt yet. `a` is the way it went, when it came from a side. */
  | { k: "block"; id: string; x: number; y: number; by: string; a?: number }
  | { k: "clink"; x: number; y: number }
  | { k: "twang"; x: number; y: number }
  | { k: "boom"; x: number; y: number; r: number; keg?: boolean }
  | { k: "burn"; id: string; x: number; y: number }
  | { k: "quake"; at: number[] }
  | { k: "vein"; i: number }
  | { k: "ko"; id: string; by: string; x: number; y: number }
  | { k: "spirit"; id: string; to: string; cheer: boolean; until: number }
  | { k: "core"; team: number; by: number }
  | { k: "crack"; team: number; left: number; by: number }
  | { k: "alarm"; team: number }
  | { k: "knock"; x: number; y: number }
  | { k: "peek"; team: number }
  | { k: "open" }
  | { k: "cave" };

/** Only for the achievements, so these never go to a player. */
export type Note =
  | { k: "broke"; id: string; team: number }
  | { k: "build"; id: string }
  /** Went down in a hazard. `by` is who pushed them, or "". */
  | { k: "sank"; id: string; by: string };

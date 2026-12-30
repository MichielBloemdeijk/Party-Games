import type { Stake } from "../../core/shared/round.ts";
import { schema, t, type SchemaType } from "@colyseus/schema";
import { matchFields, playerFields } from "../../core/shared/schema.ts";
import type { Flight, WarState } from "./campaign.ts";
import type { FinaleState, Unit } from "./finale.ts";
import type { Building, Kind } from "./map.ts";
import type { Harbour } from "../../core/shared/ship.ts";
import type { Guest, Leader, Plan, Wonder } from "./deck.ts";
import type { Goal, Idea, Law, Twist } from "./spec.ts";
import type { Story } from "./story.ts";

export const Player = schema({
  ...playerFields(),
  /** In the lobby, for a war in pairs: with whom somebody would like to play. */
  partner: t.string().default(""),
}, "WarPlayer");
export type Player = SchemaType<typeof Player>;

export const WarRoomState = schema({
  ...matchFields({ mode: "short", level: "alone", bots: 3 }),
  players: t.map(Player),
  /** The whole war as everybody may see it, as JSON. See Seen. */
  war: t.string().default(""),
  /** The finale as JSON, a few times per second. */
  front: t.string().default(""),
  /** A war that somebody ended before it was over, and that the host can bring back: how far it was. */
  old: t.string().default(""),
  /** Seconds left, or -1 when no clock is running. */
  clock: t.int16().default(-1),
}, "WarRoomState");
export type WarRoomState = SchemaType<typeof WarRoomState>;

/** Orders are sent as messages. This only exists because every room has an input. */
export const Input = schema({ aim: t.float32().default(0) }, "WarInput");

/**
 * What everybody is looking at.
 * choose: tap a planet. bell: everybody sees who goes where. play: a game. result: what it changed. chapter: stars, and a good moment for a break.
 * twist: the last side picks a rule. finale: the map comes alive. wait: too few people are here.
 */
export type Stage = "choose" | "bell" | "play" | "result" | "chapter" | "twist" | "finale" | "over" | "wait";
export interface Person { name: string; color: number; skin: string; bot: boolean; /** A bot plays for them until they are back, because the host said so. */ stand?: true }
/** A proposal from one side to another, until the bell. `pact`: not to attack each other. `route`: a trade route. */
export interface Offer { id: number; from: number; to: number; give: [Kind, number] | null; want: [Kind, number] | null; pact: boolean; route?: boolean }
export interface Round { id: string; room: string; game: string; laws: Law[]; seconds: number; finale: boolean; invited?: string[]; stake?: Stake;
  /** A bot can finish this round for a new owner of the same seat. */ seats?: Record<string, string>;
}
/** What the last game changed. */
export interface Last { game: string; dice: boolean; places: { id: string; place: number }[]; host: number; choices: Record<string, number>; flights: Flight[]; falls: { planet: number; from: number; to: number }[]; held: number[]; /** Planets where two sides came just as far, so that a rule decided. */ level?: number[]; gains: number[] | null }
export interface Seen {
  stage: Stage; war: Omit<WarState, "choices">;
  people: Record<string, Person>; here: string[]; chosen: string[]; go: string[];
  /** Only once the bell has rung. */
  choices: Record<string, number>; flights: Flight[];
  offers: Offer[]; round: Round | null; last: Last | null;
  /** How many people the war needs, how many there are, and how long it has been waiting, in minutes. */
  need: number; are: number; waited: number;
  /** Only when the game with the ships is running: what they brought after the last chapter. */
  ship?: Harbour;
  /** The ship knows everybody here, so their planets can be visited. */
  homes?: true;
  /** Only when it is over. */
  story?: Story;
}
/** What only you get to see. */
export interface Mine { planet: number; /** Where each fleet of your side goes. */ orders: number[]; goal: Goal | "";
  /** What the next game means for your side, against whom, and the planet whose natives you paid. */
  plan: Plan | ""; foe: number; charm: number;
  /** Both players see whether their shared tactic can work, without publishing any destinations. */
  allInBlocked?: boolean;
  /** Who lives on planets where nobody has been, if your side can see that. */
  secrets?: Record<number, Guest | ""> }
/** The finale in short, to send it often: per planet the owner, building, what it makes, if it is gone or doomed, and per side the units. */
export type Front = Pick<FinaleState, "act" | "acts" | "left" | "phase" | "winner" | "crowns" | "moves" | "nodes" | "swept" | "grip"> & { pause: number; /** Seconds that nobody can attack a planet of somebody else. */ shield?: number; tiebreak?: "ships" | "draw" | "fraction" };

export type Order =
  | { k: "sync" } | { k: "choose"; planet: number } | { k: "fly"; fleet: number; to: number } | { k: "escort"; planet: number } | { k: "gate"; planet: number }
  | { k: "fleet" } | { k: "palace" } | { k: "build"; planet: number; what: Exclude<Building, ""> } | { k: "raise"; planet: number; what: Wonder } | { k: "learn"; idea: Idea } | { k: "trade"; from: Kind; to: Kind; n: number }
  | { k: "offer"; to: number; give?: [Kind, number] | null; want?: [Kind, number] | null; pact?: boolean; route?: boolean } | { k: "answer"; id: number; yes: boolean }
  | { k: "leader"; leader: Leader } | { k: "plan"; plan: Plan | ""; foe?: number } | { k: "event"; n: number } | { k: "vote"; yes: boolean } | { k: "befriend"; planet: number } | { k: "shuffle" }
  | { k: "goal"; goal: Goal } | { k: "length"; chapters: number } | { k: "twist"; twist: Twist } | { k: "law"; law: Law; title: string } | { k: "go" }
  | { k: "send"; from: number; to: number; share: number } | { k: "make"; planet: number; unit: Unit }
  /** You opened your menu, or closed it. It stops the war for somebody who is the only person here. */
  | { k: "hold"; on: boolean }
  /** From the host: a bot plays for somebody who is away, until they are back. */
  | { k: "stand"; id: string }
  | { k: "partner"; id: string } | { k: "revive" }
  /** Where your own small ship is, see helm.ts. Null when you stop flying. */
  | { k: "helm"; at: number[] | null };

export type Fx =
  | { k: "stage"; stage: Stage } | { k: "ready"; id: string } | { k: "law"; planet: number } | { k: "built"; planet: number; side: number }
  | { k: "fall"; planet: number; from: number; to: number } | { k: "send"; side: number; from: number; to: number } | { k: "deal"; from: number; to: number } | { k: "wonder"; planet: number; side: number; what: Wonder } | { k: "length"; chapters: number }
  /** Everybody who flies, see helm.ts. The number of a person is their place in `people`. */
  | { k: "helm"; all: number[] };

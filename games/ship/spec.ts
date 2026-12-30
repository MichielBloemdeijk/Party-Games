import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { bool, color, fine, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";
import { DERBIES, RACE_FIELDS, SCRAP_FIELDS } from "./derbySpec.ts";

// Distances are in metres. A room is 3 by 3. Times are in seconds.
export const SPEC = {
  world: {
    speed: num(3.3, 0.5, 12, "Walking speed"),
    accel: num(12, 1, 60, "How fast you reach it"),
    airAccel: fine(3, 0, 60, "The same while you are in the air"),
    gravity: num(13, 1, 60),
    jump: num(4.9, 1, 20),
    bounce: num(8.6, 1, 20, "Jumping on a trampoline"),
    springs: num(1.4, 1, 3, "How much higher spring shoes jump"),
    balloonGravity: num(0.28, 0.05, 1, "Part of the gravity in a room with a balloon"),
    waterGravity: num(0.35, 0.05, 1, "Part of the gravity in the fish tank"),
    waterSpeed: num(1.7, 0.2, 12),
    wind: num(5.9, 0, 40, "How hard a desk fan blows"),
    moonSpeed: num(5, 0.5, 20, "Walking speed on a small planet"),
    moonGravity: num(5, 0.5, 40),
    moonJump: num(4.6, 1, 20),
    ouch: num(9, 0, 15, "How hard a fire throws you back"),
    throwSpeed: num(9, 1, 40),
    crowd: num(6, 1, 12, "Whoever comes in goes to the fullest ship, until this many people are there"),
    engines: num(3, 1, 25, "Engines on the outside of a ship"),
    rooms: num(10, 2, 25, "Rooms per ship"),
    pieces: num(70, 10, 200, "Pieces per ship, inside and outside"),
    weight: num(2400, 200, 9000, "Kilos per ship, rooms and pieces together"),
    roomStickers: num(20, 1, 100, "Stickers per room or piece"),
    shipStickers: num(100, 1, 500, "Stickers per ship"),
    guestStickers: num(30, 0, 500, "How many of those can come from guests"),
    ring: num(12, 3, 60, "Seconds that a phone rings"),
    moments: num(60, 0, 3600, "Seconds between the small things that happen in a ship: a parcel, a loose sheep, tea, a photo. 0 is never"),
    party: num(5, 0, 12, "So many of those that people catch together make a party. 0 is never"),
    partyLasts: num(42, 10, 200, "Seconds that a party lasts"),
    washed: num(120, 5, 3600, "Seconds in the colour of somebody else, after the washing machine"),
    start: pick("common", ["common", "first"], "Which parts everybody has: all but the rare ones, or only the first eight, so the rest comes out of loot boxes"),
    practice: practiceField(60),
    shareNow: bool(false, "Everybody may use a found part at once, for the last day"),
  },
  glove: {
    reach: num(5.5, 1, 15, "How far the giant glove gets"),
    people: num(8.5, 1, 30, "How hard it throws people"),
    things: num(11, 1, 40, "How hard it throws things"),
    hold: num(4, 0.5, 20, "Seconds that it can hold somebody"),
    rest: num(8, 0, 120, "Seconds after a throw in which nobody can grab that person again"),
    wait: num(0.6, 0, 10, "Seconds before it can grab again"),
  },
  steal: {
    on: bool(true, "Rooms can be stolen"),
    speed: num(13, 5, 30, "How fast you have to fly into a ship to knock a room off. Full speed is about 22, and 13 takes a run of some 5 metres"),
    rest: num(4, 2, 20, "Rooms that a ship always keeps"),
    perShip: num(1, 0, 20, "Rooms that one ship can lose per session"),
    perThief: num(2, 0, 20, "Rooms that one ship can take per session"),
    again: num(7200, 60, 86400, "A session also ends after this many seconds, when nobody finishes a match"),
    keep: num(1800, 10, 86400, "Seconds until a stolen room goes home by itself"),
    loose: num(25, 3, 300, "Seconds that a loose room floats around before it goes home"),
    hook: num(15, 5, 60, "How close you have to be to hook it"),
    free: fine(2, 0, 20, "Seconds before anybody can hook it, also after a rope snapped"),
    pull: num(2.5, 0.5, 20, "How fast the rope pulls it in, in metres per second"),
  },
  flight: {
    thrust: num(39, 1, 200, "How hard one engine pushes"),
    more: num(8, 0, 100, "What every other engine adds"),
    drag: num(1.76, 0.1, 10),
    turn: num(4, 0.1, 20),
    turnDrag: num(3.84, 0.1, 20),
    balance: num(0.3, 0, 1, "How much a ship that is heavy on one side pulls to that side"),
    boost: num(1.6, 0, 10, "Seconds of a boost"),
    near: num(26, 5, 80, "How close to a planet you can land"),
    edge: num(225, 60, 600, "Where space ends"),
  },
  race: RACE_FIELDS,
  scrap: SCRAP_FIELDS,
  view: { volume: num(0.5, 0, 1), fov: num(70, 50, 100, "How wide you see") },
  classes: { name: text("Crew"), about: text("") },
  skins: SKIN_FIELDS,
  levels: { name: text("New sky"), skyColor: color("#150b30"), dustColor: color("#7a3fb0"), glowColor: color("#e0906a") },
  modes: {
    ...MODE_FIELDS,
    about: text("", "Shown in the menu"),
    winBy: pick("none", ["none", "kos", "last"], "none = endless, kos = whoever first sees enough rooms of others, last = by the rules of the race or the scrapyard"),
    derby: pick("", DERBIES, "race = everybody flies to the toilet, scrap = everybody rams everybody"),
    respawn: bool(true),
    countdown: num(0, 0, 10),
  },
} as const satisfies Record<string, Record<string, Field>>;

/** The small piece of a race or a scrapyard where people practise before a match, see practice.ts. Metres and seconds. */
export const PRACTICE = {
  /** You wait so far before the first ring, so far beside the middle of the road, with the others so far behind you. When you missed it by so much, you try again. */
  race: { before: 52, side: 13, behind: 24, missed: 26 },
  /** So far from you to the first rival, and closer than `near` it is time for a run-up. Pushed away further than `stray`, they fly back. Hits count from the speed `from`, and the button works when you are as close as `touch`. A room of theirs can take `weak`, and yours take `tough` times as much as in a match. */
  scrap: { apart: 34, near: 30, stray: 5, from: 3, touch: 0.8, weak: 8, tough: 3 },
  /** How well the others fly, from 0 to 1. */
  skill: 0.15,
  /** Until everything begins again, when somebody won or lost. */
  again: 1.6,
} as const;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type Rules = Entry<"world">;
export type LevelDef = Entry<"levels">;
export const SINGLES: readonly Group[] = ["world", "glove", "steal", "flight", "race", "scrap", "view"];

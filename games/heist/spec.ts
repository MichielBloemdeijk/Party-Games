import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { bool, color, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

/** What makes a piece of loot special. See loot.ts for what each of these does. */
export const TRICKS = ["none", "goose", "tank", "sleeper", "wheels", "piano"] as const;
export type Trick = (typeof TRICKS)[number];
/** How it looks. See client/things.ts. */
export const SHAPES = ["bag", "vase", "painting", "crown", "duck", "goose", "tank", "piano", "chandelier", "statue", "bones", "sofa", "cart", "safe", "clock", "rex", "grand", "cake", "gold"] as const;
export type Shape = (typeof SHAPES)[number];

// Distances are in units (one square of the floor). Times are in seconds.
export const SPEC = {
  world: {
    crews: pick("mix", ["mix", "stay"], "Mix: every robbery has new crews. Stay: you keep the crew of the first one"),
    practice: practiceField(60),
    crewSize: num(3, 2, 4, "Preferred crew size. Pairs get two seats. Larger crews are one seat short."),
    speed: num(4.7, 1, 12, "Walking speed with empty hands"),
    accel: num(42, 5, 200),
    dashSpeed: num(12, 1, 40), dashTime: num(0.18, 0.02, 1), dashCooldown: num(2.2, 0, 20),
    reach: num(1.15, 0.3, 4, "How far away you can grab something"),
    keyReach: num(1.15, 0.4, 2, "How close to walk to collect your crew’s master key"),
    loadReach: num(1.3, 0.6, 2, "How close to bring loot to your car to load it automatically"),
    alone: num(0.36, 0.05, 1, "Speed of something heavy for every person that is missing. 1 = they are not needed"),
    turn: num(2.4, 0.2, 10, "How fast something big can turn, in radians per second"),
    bump: num(1.5, 0, 10, "How hard something has to hit a wall before it breaks a bit"),
    heave: num(5.5, 0, 20, "How hard a heave throws something big forward"),
    throwSpeed: num(9, 1, 30), throwTime: num(0.55, 0.1, 3),
    lockTime: num(3.2, 0.1, 30, "Seconds for one person to open a lock. With more people it goes faster"),
    vaultTime: num(7, 0.1, 60, "The same for the vault"),
    vaultSwing: num(1.8, 0, 6, "How long the door of the vault needs to swing open, in seconds"),
    ram: num(3, 1, 20, "How many dashes a lock takes. That is quick and loud"),
    stealTime: num(1.8, 0.1, 10, "Seconds to take something from the car of another crew"),
    stealNoise: num(12, 0, 30, "How far guards hear a car alarm after a theft"),
    beep: num(9, 0, 60, "Seconds that a car beeps after that. Nobody can take anything from it then"),
    phoneTime: num(1.2, 0.1, 10), phoneWait: num(22, 0, 120, "Seconds before anybody can phone again"),
    fuseTime: num(2, 0.1, 10), darkTime: num(16, 0, 120, "Seconds without power: no cameras, and guards see less"),
    whistleWait: num(3.5, 0, 60), whistleRange: num(9, 1, 40, "How far away guards hear a whistle"),
    guardSpeed: num(2, 0.2, 10, "Walking around"), chaseSpeed: num(4.15, 0.2, 12, "Running after somebody"),
    guardSight: num(6.2, 1, 20), guardWide: num(0.62, 0.1, 3, "Half of the angle that a guard sees, in radians"),
    notice: num(0.6, 0, 5, "Seconds in sight before a guard is sure"),
    dizzy: num(4.5, 0, 30, "Seconds that a guard sees stars after a push"),
    cuffs: num(5, 0.5, 20, "Seconds in handcuffs. Then you are back at your car. Whoever wriggles gets out sooner, on the spot"),
    wriggle: num(0.55, 0, 5, "Seconds off for every tap"),
    cameraSight: num(6, 1, 20), cameraTime: num(1.1, 0.1, 10, "Seconds in sight before a camera beeps"),
    noise: num(1, 0, 5, "How loud everything is"),
    alarmAt: num(150, 10, 1000, "How much noise the building takes before the alarm goes off by itself, with two crews"),
    calm: num(0.9, 0, 20, "How much of that it forgets every second"),
    belt: num(0.9, 0.1, 10, "Seconds to pull somebody out whose belt is loose, because he has been in the seat for a while"),
    freshBelt: num(2.2, 0.1, 10, "The same for somebody who just sat down"),
    beltTime: num(9, 0.5, 60, "Seconds in which a belt gets loose"),
    beltGift: num(0.6, 0, 3, "How much tighter the belt is of whoever still brings something during the alarm. 1 = twice as tight"),
    mate: num(0.5, 0, 3, "How much every extra person who pulls along helps"),
    brace: num(0.5, 0, 0.9, "How much holding tight slows down a pull"),
    guardTime: num(1.25, 0.2, 4, "Seconds to block one hit on the cargo or the bumper"),
    guardWait: num(3.2, 1, 10, "Seconds between blocks"),
    boarded: num(3, 1, 10, "Seconds before leaving if everyone is safely seated"),
    kickWait: num(3.8, 0, 20, "Seconds between two kicks from a seat"),
    carryShare: num(0.5, 0, 2, "Extra for whoever carried something, as a part of its value. It counts when the car gets away"),
    bumpers: num(2, 0, 6, "How many people fit on a bumper"),
    bumperShare: num(0.6, 0, 1, "Part of the loot for whoever holds on to the bumper until the end"),
    leftCarry: num(0.4, 0, 1, "Part of that extra which is left when you are left behind"),
    leftShare: num(0.3, 0, 1, "Part of the loot of your own car when you are left behind"),
    tip: num(0.3, 0, 1, "Part of the value for whoever carries something to the car of another crew. Nobody can take it away"),
    shortcut: num(10, 0, 20, "Once on foot, cut this many metres ahead of a car. Zero turns it off"),
    coneScore: num(4, 0, 50, "For hitting somebody on a bumper with a cone. A car gives a quarter of that"),
    coneWait: num(0.9, 0.1, 10),
    police: num(1.05, 0, 5, "How fast the police gets closer to a car that leaves, in units per second"),
    policeGap: num(7, 2, 20, "How far behind they start"),
    tossGap: num(1.7, 0, 10, "How far one thing thrown from a car sets them back"), tossWait: num(1.3, 0.1, 10),
    finders: num(0.5, 0, 2, "Part of the value for whoever picks up what falls out of a car"),
    slowAt: num(1.5, 0, 6, "So many seconds before the cars leave, everything goes in slow motion"),
    slow: num(0.4, 0.1, 1, "How slow. 1 = not"),
    rush: num(13, 2, 60, "Seconds that are left once every seat is taken"),
    wreck: num(1.7, 0.2, 10, "How hard something heavy has to hit a desk to break it. A dash always does"),
    wreckNoise: num(5, 0, 20), wreckCash: num(0.3, 0, 1, "How often there is a bag of cash in it"),
    laserNoise: num(10, 0, 20, "How far away guards hear a laser"), laserOn: num(2.3, 0, 20, "Seconds that a laser is on"), laserOff: num(1.7, 0, 20, "And off"),
  },
  view: { shake: num(1, 0, 4, "Screen shake"), volume: num(0.5, 0, 1), zoom: num(14, 6, 40, "How many squares you see from top to bottom") },
  loot: {
    name: text("New loot"),
    shape: pick("bag", SHAPES), trick: pick("none", TRICKS),
    people: num(1, 1, 4, "How many it takes to carry this at full speed"),
    value: num(10, 1, 200, "In thousands"),
    long: num(0.6, 0.3, 4), wide: num(0.6, 0.3, 2),
    pace: num(1, 0.1, 2, "Speed while carrying, as a part of the walking speed"),
    fragile: num(0.2, 0, 1, "Part of its value that one good bump costs"),
    loud: num(4, 0, 20, "How far away a bump is heard"),
    lootColor: color("#d9b45a"),
  },
  bots: {
    name: text("New difficulty"),
    reaction: num(0.4, 0.05, 3, "Seconds between decisions"),
    skill: num(0.6, 0, 1, "How well they dodge guards, steer and time things"),
  },
  classes: { name: text("Thief"), about: text("") },
  skins: SKIN_FIELDS,
  levels: {
    name: text("New building"),
    about: text(""),
    width: num(26, 16, 44, "Inside, with one or two crews"), height: num(18, 12, 32),
    grow: num(1.28, 1, 2, "How much bigger with more crews"),
    rooms: num(9, 3, 24, "About how many rooms, with one or two crews"),
    locks: num(0.35, 0, 1, "Part of the doors that is locked"),
    guards: num(2, 0, 8, "With two crews. More crews bring more guards"),
    cameras: num(3, 0, 12),
    lasers: num(1, 0, 8, "Beams across a room, which go on and off"),
    loot: text("bag 3, painting 2, vase 2, piano 1", "Names from the loot settings, with how often each may appear", true),
    vault: text("crown", "What is in the vault"),
    prize: text("", "The one big thing that every crew wants. It stands in the largest room"),
    guarded: bool(false, "The prize is in the vault"),
    wallColor: color("#e9dfcf"), floorColor: color("#b98a5e"), rugColor: color("#8f3b46"), outColor: color("#33405f"),
  },
  modes: {
    ...(({ respawn: _r, friendlyFire: _f, winBy: _w, koTarget: _k, timeLimit: _t, teams: _n, maxTeams: _m, ...rest }) => rest)(MODE_FIELDS),
    about: text("", "Shown in the menu"),
    // The crews change with every robbery, so for the core everybody plays for themselves.
    teams: num(0, 0, 0), respawn: bool(true), winBy: pick("last", ["last"]), koTarget: num(100, 1, 100), timeLimit: num(0, 0, 0),
    heists: num(3, 1, 9, "Robberies, with the scores added up"),
    plan: num(5, 1, 30, "Seconds to look at the building before the second and later robberies"),
    quiet: num(60, 10, 600, "Seconds until the alarm"),
    getaway: num(28, 10, 300, "Seconds from the alarm until the cars leave"),
    door: num(4.2, 0, 12, "Seconds that everybody looks at who has no seat"),
    chase: num(13, 4, 30, "Seconds that a car takes to get away"),
    tally: num(8, 1, 30, "Seconds to look at who got what"),
    winsNeeded: num(1, 1, 1),
    countdown: num(5, 0, 10),
    resultsTime: num(6, 0.5, 30),
  },
} as const satisfies Record<string, Record<string, Field>>;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type LevelDef = Entry<"levels">;
export type LootDef = Entry<"loot">;
export type Rules = Entry<"world">;
export const SINGLES: readonly Group[] = ["world", "view"];

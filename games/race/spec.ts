import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, fair, fine, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";
import { TRACKS } from "./tracks/index.ts";

/** Phone steering in degrees, and how long to wait for the first reading in milliseconds. */
export const TILT = { dead: 3, full: 26, wait: 4000 };

/** Most races of a Grand Prix. */
export const MAX_RACES = 5;
/** Points by place. Everybody gets something, so the last race still matters. */
export const POINTS = [15, 12, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1];
export const FASTEST_LAP = 1;
/** Within this many metres a chasing Toy Car triggers the warning and a defensive cone drop. */
export const TOY_WARNING = 90;
/** What a place in a race pays. The point for the fastest lap is only for the first ten. */
export const pointsFor = (place: number, fastest: boolean): number => (POINTS[place - 1] ?? 1) + (fastest && place <= 10 ? FASTEST_LAP : 0);

const TRACK_IDS = Object.keys(TRACKS) as (keyof typeof TRACKS)[];

// Distances are in metres and a car is about 4 long. Times are in seconds. The battery goes from 0 to 100.
export const SPEC = {
  world: {
    lights: num(5, 2, 8, "Start lights. One more every half a second"),
    lightsHold: num(0.7, 0.2, 5, "At least this long all lights are on, before they go out"),
    lightsMore: num(1.5, 0, 5, "And at most this much longer. Nobody knows"),
    finishTime: num(22, 3, 60, "Seconds that the others have left when the first one is there. It stops as soon as all people are in"),
    lastLook: num(2.6, 0, 10, "Seconds that you see the last one come in, before the points"),
    tableTime: num(6, 2, 20, "Seconds to look at the points between two races"),
    introTime: fine(4, 0, 12, "Seconds to look at the next track before the lights"),
    catchUp: num(0.07, 0, 0.3, "How much faster the last one may be than the first one. 0 = no help"),
    catchGap: num(120, 20, 1000, "How many metres behind the first one you get all of that help"),
    fewDraft: num(1.9, 1, 4, "With two or three cars the slipstream reaches this many times as far"),
    bumpPush: num(0.5, 0, 2, "How hard cars push each other away"),
    fewHelp: num(2.2, 0, 4, "With at most four cars, whoever is behind gets this many times as much of that help"),
    fewGap: num(60, 20, 1000, "And gets all of it from this many metres behind"),
    shoveFrom: num(3, 0.5, 20, "Boost into the side of somebody at least this fast, in metres per second, and you shove them aside"),
    shoveSpeed: num(17, 0, 40, "How fast they slide away then"),
    shoveSteal: num(15, 0, 100, "Battery that you take from them"),
    shoveSafe: num(2.5, 0, 20, "Seconds that nobody can shove them again"),
    cell: num(5, 0, 50, "Battery in a small battery on the road"),
    cellBack: num(1.2, 0.5, 60, "Seconds until it is there again"),
    lastUse: num(0.55, 0, 2, "What a boost costs in the last lap, times the normal cost"),
    lastBack: num(0.5, 0.1, 2, "How long item boxes stay away in the last lap, times the normal time"),
    lastHelp: num(1.5, 0, 6, "In the last lap whoever is behind gets this many times as much help"),
    lastDraft: num(1.4, 1, 4, "How far a slipstream reaches in the last lap, times the normal distance"),
    loneFrom: num(55, 10, 500, "Whoever is this many metres behind the next car is alone"),
    loneTime: fine(4, 1, 60, "After so many seconds alone, three golden batteries drop on the road in front of you"),
    loneBack: num(8, 1, 60, "And again after this many seconds, when you are still alone"),
    gold: num(12, 0, 100, "Battery in a golden one"), goldKick: num(0.4, 0, 4, "And seconds of a push"),
    loneHelp: num(0.4, 0, 3, "Help for whoever is alone, on top of the help by place: this much at twice that distance"),
    practice: practiceField(60),
  },
  drive: {
    top: num(50, 10, 90, "Top speed on the road"),
    accel: num(21, 3, 60, "How fast you get going"),
    pull: num(1.9, 0.3, 6, "How strongly you get the last bit of speed"),
    fade: num(0.85, 0.1, 5, "How soon extra speed is gone after a boost"),
    brake: num(40, 5, 90),
    grip: num(34, 10, 90, "How hard you can go round a corner without drifting. Higher = tighter"),
    hold: num(9.5, 1, 30, "How soon the car goes where its nose points. Lower = heavier"),
    keep: num(0.84, 0, 1, "How much speed you keep while the tyres pull you round"),
    turnMost: num(2.5, 0.5, 6, "Fastest turn at low speed, in radians per second"),
    steerIn: num(5.2, 1, 30, "How fast the wheel turns when you press a key"),
    steerOut: num(8.5, 1, 30, "How fast it goes back"),
    help: fine(1, 0, 2, "How much the steering help does, for whoever has it on"),
    calm: num(16, 4, 60, "With the help on and nobody steering: how hard the car goes round a corner by itself. Lower = slower"),
    calmHands: num(38, 4, 90, "The same for whoever does steer, but does not drift or boost"),
    calmBrake: num(34, 0, 90, "And how quickly it slows down for that"),
    helpFrom: num(0.14, 0.02, 1.5, "With the help on: from this angle to the road, in radians, a key that turns you further away does less"),
    helpMost: num(0.34, 0.05, 2, "And from this angle on it brings you back a little"),
    slope: fine(5, 0, 30, "How much faster you go down and slower you go up a hill"),
    gravity: num(27, 5, 60),
    airSteer: num(0.45, 0, 1, "Steering in the air"),

    driftGrip: num(56, 10, 120, "The tightest that a drift goes, like grip"),
    driftFar: num(0.95, 0.2, 3, "With the help on: a drift never turns you further away from the road than this, in radians"),
    driftWide: num(0.3, 0, 1, "The widest that a drift goes, as a part of that"),
    driftHold: num(3.7, 0.5, 20, "Lower = the tail comes out further"),
    driftKeep: num(0.93, 0, 1, "How much speed you keep in a drift"),
    driftTop: num(0.965, 0.5, 1.2, "Top speed in a drift, times the normal one"),
    driftFrom: num(15, 0, 40, "You need this speed to drift"),
    stage1: num(0.55, 0.1, 5, "Seconds of a tight drift for blue sparks"),
    stage2: num(1.1, 0.1, 8, "For orange sparks"),
    exitTime: num(0.5, 0.05, 3, "Seconds after a drift in which the car comes straight, and in which a boost gives a push for free"),
    exitGrip: num(2.2, 1, 6, "How many times as well the tyres hold at the beginning of that"),
    exitTurn: fine(5, 0, 20, "With the help on: how fast the nose turns to where the road goes then"),
    snap1: num(0.3, 0, 3, "Seconds of a push for whoever boosts right after blue sparks"), snap2: num(0.55, 0, 3), snap3: num(0.9, 0, 3),
    stage3: num(1.45, 0.1, 10, "For pink sparks"),

    boost: num(15, 0, 60, "Extra speed while boosting"),
    boostFull: num(60, 1, 100, "With at least this much battery a boost is as strong as it gets"),
    boostWeak: num(0.15, 0, 1, "And this is left of it when the battery is nearly empty"),
    boostUse: num(22, 0, 100, "Battery that boosting costs per second"),
    boostFrom: num(6, 0, 50, "You need this much battery to begin"),
    kick: num(14, 0, 40, "Extra speed after a drift, a pad or a perfect start"),
    kick1: num(0.35, 0, 4, "Seconds of that after blue sparks"),
    kick2: num(0.8, 0, 4), kick3: num(1.35, 0, 4),
    both: num(0.5, 0, 1, "Boost and that push at the same time: this much of the smaller one comes on top"),
    padKick: num(0.9, 0, 4, "Seconds of that from a strip on the road"),
    surgeTime: num(12, 1, 60, "Seconds that Surge lasts"),
    surgeBoost: fine(6, 0, 40, "Extra speed of a boost during Surge"),
    surgeCharge: num(15, 0, 100, "Battery you get with it"),
    surgeUse: num(0.6, 0, 2, "What a boost costs during Surge, times the normal cost"),

    charge1: num(7, 0, 100, "Battery you get for blue sparks"),
    charge2: num(14, 0, 100), charge3: num(22, 0, 100),
    chargeBrake: num(0.6, 0, 10, "Battery for braking, per 100 of speed squared"),
    chargeDraft: fine(4, 0, 100, "Battery per second right behind somebody"),
    spill: num(0.025, 0, 0.1, "Battery that does not fit becomes push: seconds for each percent"),
    drain: fine(1, 0, 10, "Battery that driving costs per second"),
    emptyTop: num(0.94, 0.3, 1, "Top speed with an empty battery"),
    startCharge: num(45, 0, 100, "Battery at the start"),

    draft: num(4.5, 0, 40, "Extra speed right behind somebody"),
    draftUse: num(0.5, 0, 2, "What a boost costs right behind somebody, times the normal cost"),
    draftLong: num(24, 3, 80, "How far behind a car that still works"),
    draftWide: num(2.6, 0.5, 8, "And how far to the side"),
    wing: fine(4, 0, 40, "Extra speed with the wing open"),
    wingGap: num(1, 0.1, 5, "The wing opens when you are at most this many seconds behind somebody"),

    towSpeed: num(85, 20, 150, "How fast a Tow Drone flies"),

    grass: num(0.62, 0.1, 1, "Speed on grass and snow, times the normal one"),
    sand: num(0.58, 0.1, 1),
    tarmac: num(0.93, 0.1, 1, "Next to the road in the city"),
    offBoost: num(0.55, 0, 1, "How much of that you do not feel while you boost"),
    wallSee: num(0.55, 0, 2, "With the help on: so many seconds before you hit a wall, the car begins to turn away from it"),
    wallSoft: num(4, 0.5, 20, "How gently that begins: metres too far for all of it"),
    wallAway: num(1.3, 0, 6, "How fast it turns then, in radians per second"),
    wallCost: num(22, 0, 100, "And how much speed that costs per second"),
    wallOff: num(1.6, 0, 10, "After a wall you go away from it this fast, so that you do not stick to it"),
    wallSlow: num(0.75, 0, 1, "How much a wall slows you down when you hit it straight on"),
    wallKeep: num(0.4, 0, 1, "The part of your speed that is always left after a wall"),
    wallRub: num(16, 0, 100, "Speed that you lose per second while you touch a wall"),
    wallLeast: num(27, 0, 60, "A wall never makes you slower than this, also when you keep leaning on it"),
    wallSkim: num(0.42, 0, 1, "Up to this much into the wall counts as skimming it: 1 is straight on, and 0.42 is about 25 degrees"),
    wallSlip: num(0.88, 0, 1, "The part of your speed that you keep then"),
    wallTurn: num(0.55, 0, 1, "How much a wall turns you along"),
    spinTime: num(0.8, 0.1, 5, "How long you spin when something hits you"),
    spinSlow: num(0.42, 0, 1, "What is left of your speed then"),
    safeTime: num(2.2, 0, 10, "Seconds that nothing can hit you after that"),
    backTime: num(0.6, 0, 5, "Seconds until you are back after a fall"),
    fallMore: num(30, 0, 100, "How much more it is pulled down then"),
    fallDrag: fine(5, 0, 20, "How fast a car that falls stops flying on, per second"),
    backSpeed: num(24, 0, 60, "Speed you get back with"),
    ghostTime: num(1.6, 0, 10, "Seconds that others drive through you then"),
  },
  items: {
    on: fair(anyway, bool(true, "Item boxes on the road")),
    back: num(4, 0.5, 60, "Seconds until a box is there again"),
    roll: num(0.9, 0, 5, "Seconds before you know what you got"),
    juice: num(45, 0, 100, "Battery from a Juice Can"),
    juiceKick: num(1.1, 0, 5, "And seconds of a push"),
    coneLife: num(18, 1, 200, "Seconds that a cone stays"),
    toySpeed: num(74, 10, 150, "How fast a Toy Car drives"),
    toyNear: num(58, 10, 150, "How fast it is right behind you. A boost is faster than that"),
    toyGain: num(9, 0, 40, "How much faster than you it is when it is close"), toyBoost: num(-3, -20, 40, "And how much while you boost"),
    toyLife: num(7, 1, 30),
    towTime: num(3.2, 0.5, 10, "At most this many seconds that a Tow Drone pulls you"),
    bagTime: num(9, 1, 60, "Seconds that the Airbag stays"),
    safetyTime: num(4, 0.5, 20, "Seconds that the Safety Car stays in front of the leader"),
    safetyTop: num(0.68, 0.1, 1, "How fast the leader may go then, times the normal speed"),
    safetyCharge: num(26, 0, 200, "Battery per second for whoever waits, more for the leader"),
    safetyLong: num(45, 5, 300, "Whoever is this close behind the leader has to wait too"),
  },
  view: {
    fov: num(66, 40, 110, "Field of view when standing still"),
    fovMore: num(17, 0, 50, "How much wider it gets when you go fast"),
    fovBoost: num(7, 0, 30, "And how much more with a boost"),
    distance: num(6.3, 3, 16, "How far the camera is behind the car"),
    height: num(3.15, 1, 10, "How high the camera hangs. Higher shows more of whoever is in front of you"),
    chaseUp: num(0.4, 0, 3, "How much higher it goes right behind somebody"),
    chaseSide: num(0.5, 0, 3, "And how far to the side, to look past your own car"),
    bendUp: num(0.4, 0, 3, "How much higher it goes before a tight corner"),
    tallBack: num(1.32, 1, 3, "On a phone held upright: how much further away"),
    tallUp: num(1.32, 1, 3, "How much higher"),
    tallFov: num(12, 0, 40, "And how much wider"),
    driftMore: num(0.7, 0, 2, "How much further than in the rules a car seems to stand across the road in a drift"),
    driftMost: num(0.35, 0, 1, "And at most this much, in radians"),
    driftHop: num(0.24, 0, 1, "How high it hops when a drift begins, in metres"),
    drift: num(0.3, 0, 1, "How much it follows the nose of the car in a drift. 0 shows the most of its side"),
    corner: num(0.3, 0, 1, "How much it looks into the next corner"),
    shake: fine(1, 0, 4, "How much it shakes. 0 is not at all"),
    particles: fine(1, 0, 3),
    volume: num(0.5, 0, 1),
  },
  bots: {
    name: text("New difficulty"),
    pace: num(1, 0.5, 1.2, "How much of the possible speed in a corner they dare"),
    straight: num(1, 0.5, 1, "How much of their top speed they use. This also costs time on a straight"),
    late: num(1, 0, 1, "How late they brake"),
    drift: num(1, 0, 1, "How often they drift where they should"),
    snake: num(1, 0, 1, "On how many straights they snake: small drifts from side to side, for the push after each"),
    precise: num(1, 0, 1, "How well they hold their line"),
    boost: num(1, 0, 1, "How well they choose the moment to boost"),
    items: num(1, 0, 1, "How well they use items"),
    react: num(0.2, 0.05, 2, "Seconds to react to the lights and to others"),
    slips: num(0, 0, 10, "Mistakes per minute"),
    spread: num(0.6, 0, 1.5, "How much they differ from each other. 0 = all the same"),
  },
  // The cars. Small differences, so that everybody can pick the one they like.
  classes: {
    name: text("New car"),
    team: text("New team"),
    about: text("", "One short sentence"),
    top: num(1, 0.5, 1.5, "Top speed, times the normal one"),
    accel: num(1, 0.5, 2),
    grip: num(1, 0.5, 2),
    charge: num(1, 0.3, 3, "How fast sparks and battery charge"),
    weight: num(1, 0.3, 3, "Heavy cars push light ones away"),
  },
  skins: SKIN_FIELDS,
  levels: {
    name: text("New track"),
    track: pick("harbour", TRACK_IDS, "The road"),
    laps: num(3, 1, 20),
    bots: num(1, 0.9, 1.1, "How fast bots are here, so that they are equally hard on every track. They never go faster than a car can"),
  },
  modes: {
    ...MODE_FIELDS,
    winBy: pick("kos", ["none", "last", "kos"], "none = endless"),
    winsNeeded: fair(anyway, num(1, 1, 20)),
    countdown: fair(anyway, num(9, 0, 10)),
    resultsTime: fair(anyway, num(7, 0.5, 15)),
    respawn: bool(true, "Come back after falling"),
    about: text(""),
    races: num(4, 1, MAX_RACES, "Races in a match. More than one starts at the first track of the cup"),
    lapsScale: num(1, 0.2, 4, "Multiplies the laps of every track"),
    items: bool(true, "Item boxes on the road"),
    double: bool(false, "Stronger items and faster box refills"),
    reverse: bool(true, "After the first race, whoever has the most points starts at the back"),
  },
} as const satisfies Record<string, Record<string, Field>>;

type Spec = typeof SPEC;
export type Group = keyof Spec;
export type Entry<G extends Group> = EntryOf<Spec[G]>;
export type Content = { [G in Group]: Record<string, Entry<G>> };
export type Drive = Entry<"drive">;
export type CarDef = Entry<"classes">;
export type LevelDef = Entry<"levels">;
export type ModeDef = Entry<"modes">;
export type BotDef = Entry<"bots">;
export type ItemRules = Entry<"items">;
export type { SkinDef };
export const SINGLES: readonly string[] = ["world", "drive", "items", "view"];

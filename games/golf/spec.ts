import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, color, fair, fine, halfOrMore, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

// Distances are in units: a cell of a map is 2 wide. Times are in seconds.
export const SPEC = {
  world: {
    practice: practiceField(60),
    radius: num(0.4, 0.2, 0.7, "Size of a ball"),
    minShot: num(2.5, 0.5, 10, "Speed of the softest shot"),
    maxShot: num(27, 8, 45, "Speed of the hardest shot"),
    friction: num(3.4, 0.5, 20, "How fast a ball slows down"),
    drag: num(0.75, 0, 4, "How much more a fast ball slows down"),
    sand: num(5, 1, 15, "How many times more in sand"),
    ice: num(0.16, 0, 1, "And on ice"),
    slope: num(9, 0, 40, "How hard a slope pulls. More than the friction, or balls stay on it"),
    bounce: num(0.72, 0, 1, "How much speed is left after a wall"),
    knock: num(0.95, 0, 1.5, "The same when two balls hit each other"),
    bumper: num(14, 2, 40, "How fast a bumper kicks a ball away"),
    boost: num(21, 5, 45, "Speed after a boost"),
    wind: num(13, 0, 40, "How hard a fan blows. More than the friction, or balls stay lying"),
    pipeOut: num(8, 1, 30, "The least speed when a ball comes out of a pipe"),
    restSpeed: num(1.2, 0.1, 4, "Below this speed you can hit again"),
    cupSpeed: num(9, 2, 45, "Faster than this a ball goes over the cup"),
    lip: num(45, 0, 200, "How hard the edge of the cup pulls at a ball that is too fast"),
    wetTime: num(1.1, 0.2, 5, "How long you are gone after the water"),
    powerTime: num(8, 1, 30, "Seconds that a power-up works"),
    presentBack: num(5, 1, 60, "Seconds until a present is back"),
    weight: num(5, 1, 20, "How many times heavier a heavy ball is"),
    sticks: num(15, 2, 45, "Faster than this even a sticky ball goes over the cup"),
    magnet: num(10, 0, 40, "How hard the hole pulls with a magnet"),
    reach: fine(5, 1, 20, "From how far away"),
    crooked: num(0.75, 0, 4, "How crooked an egg rolls, in radians a second"),
    frost: num(0.4, 0.05, 1, "How fast a frozen ball slows down, where 1 is as always"),
    afterBounce: num(2.5, 0, 20, "How far the dotted line goes on after the first bounce"),
  },
  view: {
    height: num(19, 8, 50, "Camera height"),
    tilt: num(9, 0, 40, "How far the camera sits behind you"),
    lead: fine(3, 0, 10, "How far the camera looks ahead to the cup"),
    follow: fine(5, 1, 30, "Camera follow speed"),
    pull: num(0.34, 0.1, 0.8, "How far you pull for a full shot, as a part of the short side of the screen"),
    shake: fine(1, 0, 4, "Screen shake"),
    particles: fine(1, 0, 3),
    volume: num(0.5, 0, 1),
  },
  bots: {
    name: text("New difficulty"),
    think: num(2.6, 0.1, 8, "Seconds that they look and aim once their ball lies still"),
    least: num(1.2, 0, 5, "Even the best one takes this long"),
    first: num(1, 0, 5, "Extra seconds for the first shot on a hole"),
    timing: num(0.6, 0, 5, "Extra seconds when something moves in front of them"),
    late: num(0.3, 0, 2, "How far off their timing is then, in seconds"),
    tries: num(14, 1, 60, "How many shots they imagine first"),
    wobble: num(0.1, 0, 0.6, "How far off they aim, in radians"),
    sloppy: num(0.16, 0, 0.6, "How far off their power is"),
    spread: num(0.5, 0, 1, "How much better one bot is than another"),
  },
  classes: { name: text("Player"), about: text("") },
  skins: SKIN_FIELDS,
  holes: {
    name: text("New hole"),
    map: text("..O..\n.....\n.....\n.TTT.", "See the README of golf", true),
  },
  levels: {
    name: text("New course"),
    holes: text("", "The holes, with a comma between them. A match draws some of them, and plays them in this order", true),
    field: text("", "The hole for Jackpot: one with 1, 2 and 3 for its cups. Empty for any of them"),
    mixed: bool(false, "The holes are of other courses: each one keeps its own look, and a match takes them from as many courses as it can"),
    mood: pick("day", ["day", "dusk", "night", "indoor", "party", "plain"], "Light and sky"),
    place: pick("garden", ["garden", "fair", "snow", "castle", "pirates", "jungle", "factory"], "What stands around it, and what everything is made of"),
    grass: color("#4c8f47", "What you play on"),
    trim: color("#f4e2c8", "The walls, on the map"),
  },
  modes: {
    ...(({ friendlyFire: _, teams: _t, maxTeams: _m, ...rest }) => rest)(MODE_FIELDS),
    teams: fair(anyway, num(0, 0, 6, "At most this many pairs, with one ball for two people. 0 = everybody has their own ball")),
    maxTeams: fair(anyway, num(0, 0, 6, "In the lobby the host can choose up to this many pairs. 0 = only the number above")),
    about: text("", "Explains the mode in the menu", true),
    winBy: pick("kos", ["kos"]),
    koTarget: num(100, 1, 1000, "Not used: the last hole decides"),
    holes: fair(halfOrMore, num(3, 1, 18, "How many holes a match has")),
    holeTime: fair(halfOrMore, num(60, 10, 300, "At most this long for one hole")),
    ghostShots: fair(anyway, num(1, 0, 5, "On every hole you roll through the others for this many shots")),
    lastCall: fair(halfOrMore, num(25, 3, 120, "Seconds that are left once the first one is in")),
    botCall: fair(anyway, num(5, 0, 60, "Seconds that bots still get when all people are in")),
    look: fair(anyway, num(2.6, 0, 10, "Seconds to look at a new hole")),
    pause: fair(anyway, num(2.8, 0.5, 15, "Seconds between two holes")),
    count: pick("first", ["first", "strokes", "cups"], "What wins a hole: being in first, or the fewest strokes. Or the points of many cups on one field"),
    placeTime: fair(anyway, num(0, 0, 90, "Seconds in which everybody puts something on the hole. 0 for never")),
    showTime: fair(anyway, num(3.5, 0, 15, "Seconds to see what everybody put there")),
    turnTime: fair(anyway, num(8, 2, 60, "Pairs: seconds to aim and pull. Then the ball goes by itself")),
    turnHurry: fair(anyway, num(4, 1, 60, "Pairs: seconds that are left once your partner let go")),
    lastWorth: num(2, 1, 5, "How many times the last hole counts"),
    powerUps: fair(anyway, bool(false, "Presents on the grass with a power-up in them")),
    // Only when many cups count.
    easyPays: num(15, 0, 250, "What an easy cup pays"),
    hardPays: num(30, 0, 250, "What a hard cup pays"),
    potPays: num(50, 0, 250, "What the jackpot starts with"),
    potGrows: num(5, 0, 50, "How much every other cup adds to the jackpot"),
    potMost: num(250, 0, 250, "The jackpot stops growing here"),
    popTime: fair(anyway, num(1.3, 0.2, 99, "Seconds in the cup before you play on")),
  },
} as const satisfies Record<string, Record<string, Field>>;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type Rules = Entry<"world">;
export type LevelDef = Entry<"levels">;
export type ModeDef = Entry<"modes">;

/** Groups with exactly one entry, called "main". */
export const SINGLES: readonly Group[] = ["world", "view"];

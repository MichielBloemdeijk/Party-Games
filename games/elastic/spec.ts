import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, color, every, fair, fine, halfOrMore, longEnough, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

// Distances are in units (1 = the width of a player). Times are in seconds.
// "Knock" is how many units a hit pushes somebody.
export const SPEC = {
  world: {
    practice: practiceField(60),
    knockDecay: fine(4, 1, 15, "Higher = knockback is snappier over the same distance"),
    knockControlLoss: num(0.7, 0, 1, "How much steering you lose during strong knockback"),
    moveAccel: num(60, 5, 300, "Lower = more slippery"),
    playerRadius: num(0.5, 0.2, 1.5),
    coyoteTime: num(0.07, 0, 0.5, "Grace time over a hole before you go over the edge"),
    fallTime: num(0.9, 0.2, 3),
    respawnDelay: num(2.1, 0, 20, "Seconds after the fall before a group comes back"),
    spawnShield: num(1.5, 0, 10, "Seconds of protection after coming back"),
    tileWarning: num(0.5, 0, 3, "How long a tile shakes before it drops"),
  },
  view: {
    height: num(19, 6, 50, "Camera height"),
    tilt: num(11, 0, 40, "How far the camera sits behind you"),
    lookAhead: num(0.18, 0, 0.6, "How far the camera shifts to where you walk, while you have no partner"),
    partner: num(0.4, 0, 0.5, "How far the camera shifts to your partner. 0.5 = the middle of the band"),
    follow: num(10, 1, 40, "Camera follow speed"),
    shake: fine(1, 0, 4, "Screen shake"),
    particles: fine(1, 0, 3),
    volume: num(0.5, 0, 1),
  },
  bots: {
    reaction: num(0.22, 0.05, 1, "Seconds between decisions"),
    yanks: num(0.5, 0, 3, "How eagerly they yank their partner into others"),
    tactics: num(0.7, 0, 1, "How much they care about the edge, and about others who are busy saving somebody"),
  },
  classes: { name: text("Player"), about: text("") },
  skins: SKIN_FIELDS,
  levels: {
    name: text("New level"),
    shape: pick("disc", ["disc", "petals", "star"]),
    rings: num(8, 2, 12, "Level size"),
    centerHole: num(0, 0, 10, "Rings missing from the middle"),
    randomHoles: num(0, 0, 0.6, "Share of tiles missing"),
    randomCracks: num(0, 0, 1, "Share of tiles already cracked. Only for the looks"),
    seed: every(1, num(1, 1, 999, "Changes the random layout")),
    floorColor: color("#8fa8c8"),
    skyColor: color("#141824"),
  },
  modes: {
    ...(({ friendlyFire: _, ...rest }) => rest)(MODE_FIELDS),
    about: text("", "Explains the mode in the menu", true),
    respawn: bool(true, "Groups come back after falling"),
    groupSize: num(2, 2, 3, "How many people one band ties together"),
    teams: fair(anyway, num(6, 2, 6, "The most groups there can be, when the host doesn't choose")),
    maxTeams: fair(anyway, num(6, 0, 6, "In the lobby the host can choose up to this many groups. 0 = only the number above")),
    botGroups: fair(anyway, num(4, 2, 6, "Bots fill up to this many groups. With more people there are more groups")),
    winBy: pick("kos", ["kos"]),
    koTarget: num(100, 1, 100, "Points that win at once"),
    timeLimit: fair(longEnough, every(60, num(75, 0, 900, "0 = no limit. Most points wins"))),
    winsNeeded: fair(halfOrMore, num(1, 1, 20, "Round wins to take the match")),
    crumbleAfter: num(4, 0, 600, "The edge starts to crumble. 0 = never"),
    crumbleEvery: num(7, 0.3, 60, "Seconds per ring"),
    floorLeft: num(19, 4, 200, "This many tiles never break, for up to 8 players. With more players it is more. Rounded up to whole rings, and a level with gaps or a hole keeps enough to show them"),
    moveSpeed: num(6.5, 2, 15, "Walking speed"),
    bandLength: fine(4, 1, 12, "How far apart you can be before the band gets tight"),
    bandStretch: num(3, 0.5, 12, "How far it stretches beyond that before it pulls really hard"),
    bandPull: num(13, 1, 80, "How strong the band pulls"),
    sweepKnock: fine(6, 0, 20, "How far a tight band knocks others away"),
    yankSpeed: num(22, 6, 60, "How fast a yank pulls your partner"),
    yankKnock: num(6.5, 0, 20, "How far a yanked partner knocks others away"),
    yankCooldown: fine(2, 0, 15, "Seconds between yanks"),
    hangTime: num(2.5, 0.5, 15, "How long somebody can dangle before the whole group falls"),
  },
} as const satisfies Record<string, Record<string, Field>>;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type Rules = Entry<"world">;
export type LevelDef = Entry<"levels">;
export type ModeDef = Entry<"modes">;

/** Groups with exactly one entry, called "main". */
export const SINGLES: readonly Group[] = ["world", "view", "bots"];

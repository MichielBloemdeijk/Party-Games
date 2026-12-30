import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { anyway, color, fair, fine, halfOrMore, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

/** Everything the forge sells, in the order of the keys 1 to 9. Things to wear come first, things to build last. */
export const KINDS = ["pick", "sword", "bow", "armour", "bomb", "peek", "barricade", "spikes", "turret"] as const;
export type Kind = (typeof KINDS)[number];
/** Gear that has levels. */
export const GEAR = ["pick", "sword", "bow", "armour"] as const;
export type Gear = (typeof GEAR)[number];
export const isGear = (k: Kind): k is Gear => (GEAR as readonly string[]).includes(k);
export const BUILDS = ["barricade", "spikes", "turret"] as const;
export type Build = (typeof BUILDS)[number];
export const isBuild = (k: Kind): k is Build => (BUILDS as readonly string[]).includes(k);
export const MATERIALS = ["wood", "stone", "iron", "gem"] as const;
export type Material = (typeof MATERIALS)[number];

/** What a match looks and sounds like, and what everything is called. See client/skins.ts. */
export const SKIN_IDS = ["dwarves", "penguins", "astronauts"] as const;
export type SkinId = (typeof SKIN_IDS)[number];

/** Seconds between ghost visits. Bots send just one per knockout. */
export const SPIRIT_PAUSE = 3, BOT_SPIRIT_DELAY = 1.5;

const cost = () => ({ wood: num(0, 0, 200), stone: num(0, 0, 200), iron: num(0, 0, 200), gem: num(0, 0, 200) });

// Distances are in units (one block). Times are in seconds.
export const SPEC = {
  world: {
    skin: fair(anyway, pick("dwarves", SKIN_IDS, "Who you are and where. Only changes looks, sounds and words")),
    materials: fair(anyway, pick("shared", ["shared", "personal"], "Who can use what you dig up: your whole clan, or only you")),
    gear: fair(anyway, pick("personal", ["personal", "shared"], "Whether a better pickaxe, sword, bow or armour is for you, or for your whole clan")),
    sharedPrice: num(0.5, 0, 2, "How much more shared gear costs for every other member of the clan"),
    speed: num(4.4, 1, 12, "Walking speed"),
    accel: num(45, 5, 200),
    dashSpeed: num(12, 1, 40), dashTime: num(0.18, 0.02, 1), dashCooldown: num(1.8, 0, 20),
    health: num(120, 1, 1000),
    healAfter: num(5, 0, 60, "Seconds without damage before you heal"),
    healing: num(8, 0, 200, "Health per second"),
    bag: num(24, 1, 999, "How much you can carry before you have to bring it home"),
    bagMore: num(12, 0, 999, "How much more you can carry with every better pickaxe"),
    cartLoad: num(60, 0, 9999, "How much the mine cart of a clan holds. 0 = no carts"),
    cartSpeed: num(7, 0.5, 30, "How fast a cart rolls, with or without somebody in it"), cartPull: num(16, 1, 200, "How fast it gets there when you ride it"),
    cartRam: num(25, 0, 500, "Damage to an enemy that you ride into"), cartKnock: num(9, 0, 60),
    cartThrow: fine(4, 0, 100, "How hard a blow has to push you to throw you out of the cart. A sword does, an arrow does not"),
    cartReach: num(1.6, 0.5, 10, "How close you have to be to put something in the cart, or for an enemy to take it out"),
    bankReach: num(3.4, 1, 50, "How close to your core or forge you put it down"),
    fury: fine(2, 1, 5, "How much harder a clan hits people and buildings when its core is gone and that of the others still stands. Arrows only do that to buildings"),
    lastLives: num(3, 0, 9, "How often they still come back after their core broke"),
    respawn: fine(4, 0, 60, "Seconds until you are back, as long as your core stands"),
    guard: num(1.5, 0, 20, "Seconds that nobody can hurt you when you are back. It ends as soon as you strike"),
    coreHealth: num(60, 1, 2000),
    crackHeal: num(35, 0, 1000, "Health for the whole clan that breaks off a third of a core"),
    crackLoot: num(3, 0, 200, "How much of everything falls out of the core with every third"),
    koLoot: num(5, 0, 200, "How much wood, stone and iron somebody drops who is knocked out by another clan after the wall fell. So a raid that fails pays for the repairs"),
    wallBefore: num(1.3, 0, 5, "Seconds before the wall falls that everybody stands still and looks"),
    wallAfter: num(1.5, 0, 5, "And after that"),
    wallCalm: num(2.9, 0, 20, "Seconds after the fall in which nobody can be hurt"),
    wallNear: num(2.4, 0, 20, "How close to the wall you are thrown back"), wallThrow: num(10, 0, 40),
    bodyWidth: num(0.84, 0, 2, "How close to an enemy you can get"), pushFoe: num(7, 0, 40, "How hard you are pushed apart then. More than the walking speed means that you can't walk through"), pushFriend: num(1.7, 0, 40, "The same for your own clan. You can always walk past them"),
    swingTime: num(0.36, 0.05, 3, "Time between swings of the pickaxe or sword"),
    swingReach: num(1.25, 0.5, 5),
    swingKnock: num(6.5, 0, 40),
    bowTime: num(0.9, 0.05, 10), arrowSpeed: num(14, 1, 50), arrowRange: num(9, 1, 50), arrowKnock: num(0.7, 0, 40), arrowDig: num(0.06, 0, 5, "Part of the damage of an arrow that a building takes. Arrows fly further than those of a turret, so with patience you can shoot a fort to pieces. Never a core"),
    bowSpeed: num(0.5, 0.1, 1, "How fast you walk while you shoot, as a part of your walking speed. So nobody can run away and shoot forever"), bowSlowTime: num(0.5, 0, 3, "Seconds that a shot slows you down"),
    bombThrow: fine(6, 1, 30, "How far you can throw"), bombFuse: num(0.5, 0, 10, "After landing. With the throw itself that leaves about a second to get away"),
    bombRadius: num(2.6, 0.5, 10), bombDig: num(12, 0, 200, "Damage to rock and buildings"), bombCore: num(4, 0, 200, "Damage to a core. Bombs fly over every wall, so with much of this no fort can stop them"), bombKnock: num(11, 0, 60),
    startBombs: num(1, 0, 9),
    kegFuse: num(0.9, 0.05, 10, "Seconds between hitting a keg of powder and the bang"), kegRadius: num(2.7, 0.5, 10), kegDig: num(14, 0, 200, "Damage to rock and buildings"), kegPower: num(55, 0, 500, "Damage to whoever stands next to it, of any clan"),
    swap: num(3, 0, 50, "How many of what you have most of the forge takes for one that you miss. Gems can't be swapped for. 0 turns it off"),
    forgeReach: fine(3, 1, 50, "How close to the forge you have to be"),
    buildReach: num(3.5, 1, 50),
    turretTime: num(0.9, 0.1, 10), turretRange: num(7, 1, 30),
    turretHealth: num(28, 1, 500, "Damage to rock that a turret takes. A swing does as much as the pickaxe is worth"), spikeHealth: num(8, 1, 500, "Every sting takes one"),
    openOwn: num(12, 0, 200, "How much harder a pickaxe hits a barricade of your own clan. Nobody walks through one, so this is how you get out. 0 = your own never break"),
    spikeTime: num(0.5, 0.05, 5, "Time between stings"),
    hear: fine(6, 0, 40, "How close to the wall the others hear you dig"),
    hazardDamage: num(40, 0, 500, "Per second, for whoever stands in lava. A dash takes you over it"),
    hazardSpeed: num(0.5, 0.05, 1, "How fast you wade through lava, as a part of your walking speed"),
    events: fair(anyway, pick("both", ["both", "quake", "vein", "off"], "What happens while everybody prepares: earthquakes that open tunnels, and gem veins that appear")),
    caveDamage: num(20, 0, 200, "Per second, for whoever is outside when the cave comes down"),
    caveRush: num(0.5, 0, 0.95, "The part of the cave that comes down fast"), caveRushTime: num(0.24, 0.02, 0.9, "In this part of the time. The rest goes slowly"),
    coreLives: num(1, 0, 9, "Extra lives in the last stand for everybody in the clan that breaks a core, for each core"),
    standLives: num(1, 0, 9, "How often you come back in the last stand for every third of your core that still stood"), standBack: fine(3, 0, 60, "Seconds until then"),
    standFury: num(1.6, 1, 5, "How much harder a clan hits in the last stand when its core was gone"),
    practice: practiceField(60),
  },
  view: { shake: fine(1, 0, 4, "Screen shake"), volume: num(0.5, 0, 1), zoom: num(9.6, 6, 40, "How many blocks you see from top to bottom") },
  blocks: {
    name: text("Block"),
    health: num(2, 0.1, 200, "Swings with the first pickaxe"),
    wood: num(0, 0, 50), stone: num(0, 0, 50), iron: num(0, 0, 50), gem: num(0, 0, 50),
    blockColor: color("#6b5a4a"),
  },
  goods: {
    name: text("New thing"),
    kind: pick("pick", KINDS),
    level: num(1, 1, 3, "Only for gear"),
    power: num(1, 0, 500, "Damage, health of a barricade, part of the damage that armour stops, or seconds of a peek"),
    ...cost(),
  },
  bots: {
    name: text("New difficulty"),
    reaction: num(0.35, 0.02, 3, "Seconds between decisions in a fight"),
    miss: num(0.25, 0, 2, "How badly they aim"),
    idle: num(0.15, 0, 1, "How often they take a break from digging"),
    lead: num(0.5, 0, 1, "How well they shoot at where somebody is going to be, and not at where they are"),
    shop: num(1.6, 0, 20, "Seconds they need to choose something at the forge. The next thing on the same visit and a building go faster"),
    tactics: num(0.6, 0, 1, "How often a clan of bots picks one way to play together: raid at once, build a fort, or shoot from far"),
    tricks: num(0.6, 0, 1, "How much they know of what good players do: fetch the treasure, take cover, save for the last stand and let others fight first"),
    raiders: num(0.7, 0, 1, "Part of the bots that attacks. The rest guards the core"),
  },
  classes: { name: text("Dwarf"), about: text("") },
  skins: SKIN_FIELDS,
  levels: {
    name: text("New mountain"),
    half: num(24, 12, 40, "Width of the land of one clan, with two clans"),
    height: num(26, 14, 40),
    cornerWidth: num(21, 12, 30, "Width of the land of one clan, with three or four clans"),
    cornerHeight: num(17, 12, 30),
    stones: num(18, 0, 60, "Stone veins on the land of each of two clans. Smaller land gets less of everything"),
    timbers: num(11, 0, 60, "Old mine timber"),
    irons: num(12, 0, 60),
    gems: num(7, 0, 60),
    kegs: num(5, 0, 40, "Kegs of powder in the rock"),
    caves: num(3, 0, 20, "Open caves to stumble upon"),
    chests: num(3, 0, 8, "Treasure that appears where the wall was"),
    honeycomb: num(0, 0, 10, "Distance between the many small caves, 0 = none"),
    cavern: num(0, 0, 0.8, "Size of the large cave in the middle, as a part of the land"),
    pillars: num(8, 0, 40, "Rocks in that large cave"),
    streams: num(0, 0, 3, "Streams of lava around every home"),
    pools: num(0, 0, 20, "Pools of lava"),
    floorColor: color("#453c3a"),
    rockColor: color("#77696a"),
  },
  modes: {
    ...(({ respawn: _r, winBy: _w, koTarget: _k, timeLimit: _t, ...rest }) => rest)(MODE_FIELDS),
    about: text("", "Shown in the menu"),
    teams: fair(anyway, num(2, 2, 4, "How many clans, when the host doesn't choose")),
    maxTeams: fair(anyway, num(4, 0, 4, "In the lobby the host can choose up to this many clans. 0 = only the number above")),
    winBy: pick("last", ["last"]),
    koTarget: num(100, 1, 100), timeLimit: num(0, 0, 0),
    prepare: num(120, 5, 1800, "Seconds before the wall falls"),
    fight: num(75, 5, 1800, "Seconds of fighting before the cave starts to come down"),
    collapse: num(90, 5, 1800, "Seconds until nothing is left of it"),
    winsNeeded: fair(halfOrMore, num(2, 1, 20, "Round wins to take the match")),
    resultsTime: fair(anyway, num(9, 0.5, 30)),
  },
} as const satisfies Record<string, Record<string, Field>>;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type LevelDef = Entry<"levels">;
export type Good = Entry<"goods">;
export type Rules = Entry<"world">;
/** How much somebody with this pickaxe can carry. */
export const bagSize = (R: Rules, pick: number): number => R.bag + R.bagMore * Math.max(0, pick - 1);
export const SINGLES: readonly Group[] = ["world", "view"];

/** What the forge has of this kind at this level. */
export const goodOf = (c: Content, kind: Kind, level = 1): Good | undefined => Object.values(c.goods).find((g) => g.kind === kind && (!isGear(kind) || g.level === level));

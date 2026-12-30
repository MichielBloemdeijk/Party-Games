import { MINDS, type MindId } from "./minds.ts";
import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, color, every, fair, fine, halfOrMore, noneOrHalf, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

/** What the galaxy looks and sounds like. See client/skins/. */
export const SKIN_IDS = ["space", "pirates", "sea", "garden", "toys"] as const;
export type SkinId = (typeof SKIN_IDS)[number];

export const SPEC = {
  world: {
    skin: fair(anyway, pick("space", SKIN_IDS, "Where you are. Only changes looks, sounds and words")),
    practice: practiceField(60),
    factions: bool(false, "Everybody picks a faction with an advantage of its own. Off = all empires are equal"),
    startEnergy: num(14, 0, 200, "Energy everybody starts with"),
    systemYield: num(1, 0, 10, "Energy per round from a normal system"),
    giantYield: num(3, 0, 20, "Energy per round from a blue giant"),
    coreYield: num(0, 0, 50, "Extra energy per round from your Capital"),
    coreDefence: num(1, 0, 4, "Protects the Capital and the systems linked to it"),
    coreLoot: num(0, 0, 1, "Share of the energy you take when you capture a Capital. The rest is lost"),
    nebulaDefence: num(1, 0, 3, "Extra protection inside a nebula"),
    stormGrow: num(0.07, 0, 1, "Chance per round that a storm spreads to an empty system next to it that touches 2 storms"),
    stormRim: num(0.1, 0, 1, "Chance per round that a storm at the edge of space spreads along that edge"),
    stormLimit: num(0.12, 0, 1, "Storms stop spreading at this share of the map. Wrecks can still become storms"),
    stormReward: num(3, 0, 50, "Energy for clearing a storm with a fleet"),
    mineCost: num(12, 1, 100, "Only next to your Capital or another mining world, along a lane"),
    mineRise: num(2, 0, 50, "Each mining world you own makes the next one this much more expensive"),
    mineYield: num(5, 0, 30, "Gross income from an energy mine"),
    mineUpkeep: num(1, 0, 20, "Energy each mine uses every round"),
    shieldCost: num(10, 1, 100),
    shieldDefence: num(2, 0, 4, "Protects its own system and the ones around it. Also stops flares"),
    shieldReach: num(2, 1, 3, "How many lanes away shields and fortresses protect your systems"),
    shieldUpkeep: num(1, 0, 20),
    fortCost: num(20, 1, 200, "The strong shield. It can replace a normal one"),
    fortDefence: num(3, 0, 4),
    fortUpkeep: num(2, 0, 50),
    shieldsFall: bool(true, "Shields and fortresses are destroyed when their system is captured, like the towers in Antiyoy. Off = they work for the new owner"),
    gateCost: num(35, 1, 200, "Fleets can fly from your gates to other gates"),
    gateRise: num(10, 0, 100, "Each gate you own makes the next one this much more expensive"),
    gateUpkeep: num(6, 0, 50),
    tieDraw: num(0.2, 0, 1, "When the same Dreadnoughts tie again, one of them wins. This is the chance that nobody does"),
    tieOnce: num(3, 1, 1000, "Whoever lost the last tie counts for this much in the next one, where somebody who did not lose counts for 1"),
    tieTwice: num(1000, 1, 1000, "The same after two losses in a row or more. 1000 is as good as certain"),
    fleetRise: num(0, 0, 20, "Every strength you have makes the next fleet this much more expensive"),
    wither: bool(true, "Fleets without a connection to their Capital lose strength every round"),
    stormShare: fine(1, 0, 3, "How many of the storms of a galaxy there really are"),
    gatesShared: bool(true, "Gates also lead to those of enemies, so whoever captures one can use the whole network"),
  },
  /** Everything in the mode Campaign that the other modes don't have. The numbers come from `npx tsx games/flare/training/campaign.ts`. */
  campaign: {
    rounds: num(6, 2, 20, "Rounds in a chapter"),
    every: num(2, 1, 20, "A game before the battles of every so many rounds"),
    bigEvery: num(2, 0, 20, "At the end of every so many chapters a game that takes minutes. 0 = never"),
    best: num(0.33, 0.1, 1, "Share of the empires that fight 1 stronger after a game"),
    safeHomes: bool(true, "Not only Capitals, but also the systems next to them can't be taken"),
    growth: num(0.5, 0, 3, "How much more stars every chapter is worth than the one before, compared to the first"),
    maxTwists: num(3, 1, 6, "How many extra rules count at once"),
    scienceFrom: num(2, 1, 40, "From this chapter nebulas give science, for ideas"),
    dealsFrom: num(2, 1, 40, "From this chapter there are deals and a market"),
    wondersFrom: num(3, 1, 40, "From this chapter wonders can be built"),
    starSystems: num(8, 1, 50, "Systems for one star"),
    starSector: num(3, 0, 20, "Stars for more than half of a sector"),
    starWhole: num(3, 0, 20, "Extra stars for a whole sector"),
    starGold: num(2, 0, 20, "Extra stars for the gold sector, with that rule"),
    starWonder: num(2, 0, 20, "Stars for every part of a wonder"),
    starGoal: num(5, 0, 20, "Stars for a secret goal"),
    traitor: num(2, 0, 20, "Stars that you lose to the victim when you break a pact"),
    goalGrow: num(4, 1, 50), goalHold: num(2, 0, 50), goalHunt: num(2, 1, 50), goalWin: num(2, 1, 10),
    startMinerals: num(12, 0, 200),
    dwarfMinerals: num(1, 0, 10, "Minerals per round from a red dwarf"),
    nebulaScience: num(1, 0, 10, "Science per round from a nebula"),
    coreGives: num(1, 0, 10, "What a Capital gives per round of everything"),
    mineMinerals: num(3, 0, 20, "Extra minerals from a mining world at a red dwarf"),
    mineScience: num(2, 0, 20, "Extra science from a mining world at a nebula"),
    aid: num(10, 0, 50, "Extra minerals per round for the half of the empires with the fewest stars, and half as much science. From the second chapter"),
    store: num(80, 10, 500, "How much minerals and science an empire can keep"),
    market: num(3, 1, 10, "What you pay at the market for one of something else"),
    ideaCost: num(12, 1, 200), ideaMore: num(8, 0, 100, "Every idea makes the next one this much more expensive"),
    ideaFree: num(12, 0, 100, "Every system above this many makes ideas more expensive"), ideaSystem: num(0.5, 0, 10),
    maxIdeas: num(5, 1, 7),
    guild: num(0.25, 0, 0.9), raid: num(3, 0, 20), quarters: num(0.25, 0, 0.9), settlers: num(2, 0, 10),
    wonderEnergy: num(15, 0, 200), wonderMinerals: num(15, 0, 200), wonderScience: num(8, 0, 200), wonderParts: num(5, 1, 10), wonderMore: num(0.5, 0, 3, "Every part of a wonder you have makes the next one this much more expensive"),
    bell: num(7, 2, 30, "Seconds to see where the game is, before it starts"),
    round: num(180, 10, 900, "Seconds of a game between two rounds"), shortRound: num(120, 10, 900, "Seconds of a game in the finale"),
    result: num(8, 1, 60, "Seconds to see who fights stronger, before the battles"),
    chapter: num(150, 2, 600, "Seconds after a chapter, long enough to open the crates in your ship. Everybody can agree to go on earlier"), twist: num(40, 5, 300, "Seconds for the last empire to pick the new rule"),
    act: num(150, 20, 600, "Seconds of an act of the finale"),
    lastPlaces: num(2, 2, 20, "Places that an empire has at most when the finale starts. Everybody has at least 2"),
    lastFleets: num(3, 0, 5, "Fleets that everybody has at least when the finale starts. The most is 5"),
    shipGift: num(2, 0, 20, "The most that a ship brings in a chapter"),
    end: num(1800, 1, 7200, "Seconds that the prizes and graphs stay at the end, if the host does not start something new"),
  },
  /** The modes with burning suns: a short game with few buttons, cards, and suns that swallow systems. Check with `npx tsx games/flare/training/suns.ts`. */
  nova: {
    startEnergy: num(20, 0, 200), systemYield: num(1, 0, 10), giantYield: num(3, 0, 20, "Energy per round from a blue giant"),
    upkeepScale: num(0.5, 0.1, 1, "Share of normal fleet upkeep in short matches, rounded up"),
    fleetCost: num(9, 1, 100, "For every strength"), fleetRise: num(1, 0, 20, "Every strength you have makes the next fleet this much more expensive"),
    mineCost: num(12, 1, 100), mineRise: num(5, 0, 50), mineYield: num(5, 0, 30, "Gross income from an energy mine"), shieldCost: num(14, 1, 100),
    coreLoot: num(0.5, 0, 1, "Share of the energy that goes to whoever takes a Capital"), ember: num(3, 0, 30, "Energy for a burnt system that you take"),
    rings: num(-1, -4, 4, "How much larger the galaxy is than in the other modes"), voids: num(0.35, 0, 2, "How much of the empty space of a galaxy there is"),
    fleets: num(2, 1, 6, "Fleets that everybody starts with"),
    firstSun: num(2, 1, 50, "The round in which the first sun starts to swell"), sunEvery: num(2, 1, 20, "Rounds between suns"), fuse: num(3, 1, 9, "Rounds that a sun swells before it bursts"),
    perSun: num(5, 1, 20, "Empires for every sun that swells at the same time"), lastSuns: num(1, 0, 10, "This many more at once in the last third"),
    burn: num(1, 0, 4, "How many systems far a burst reaches"), lastBurn: num(2, 0, 4, "The same in the last third"),
    greed: num(1.6, 0, 6, "How much suns prefer the largest empires. The very first ones swell between the empires, so that everybody sees how it works"),
    doubts: num(4, 0, 12, "In the final round this many suns start to flicker. Nobody knows which of them will burst"), doubtful: num(2, 0, 12, "How many of those really do"), doubtGreed: num(0, 0, 6, "How much the flickering ones prefer the largest empires"),
    firstTurn: num(75, 0, 600, "Seconds to plan the first round, when somebody may have to learn how it works"),
    firstCard: num(3, 1, 50, "The round of the first card"), cardEvery: num(2, 1, 20), cards: num(3, 2, 4, "Cards to choose from"),
    mercy: num(1, 0, 3, "How much better the cards of smaller empires are"),
    chest: num(16, 1, 200), pirates: num(12, 1, 200), volunteers: num(2, 1, 4), wormhole: num(2, 1, 4), settlers: num(3, 1, 12),
    rebirth: num(2, 1, 4, "Strength of the fleet of an empire that starts again"),
  },
  /** Seconds of the film between two rounds. */
  film: { reveal: num(0.9, 0.2, 5, "Everybody's plans"), fly: num(1.5, 0.3, 6), fight: num(5, 0.5, 10, "Your own battle, or one for a Capital. Others are shorter"), battles: num(8.2, 0, 40, "All battles of a round together"), card: num(1.1, 0, 4, "A sun that somebody lights or cools"), burst: num(4.3, 1, 12, "A sun that bursts"), end: num(0.9, 0, 5), story: num(6, 0, 20, "The whole match once more, before the results") },
  view: { bloom: num(0.36, 0, 2, "How strongly bright things glow"), shake: fine(1, 0, 4, "Screen shake"), volume: num(0.5, 0, 1) },
  ships: {
    name: text("Fleet"),
    cost: num(10, 1, 200),
    upkeep: num(2, 0, 100, "Energy per round"),
    range: num(4, 1, 15, "Lanes per round"),
  },
  classes: {
    name: text("New faction"),
    about: text("", "Shown in the menu"),
    rangeBonus: num(0, -2, 5),
    industryDiscount: num(0, 0, 0.9, "For mining worlds. 0.25 = a quarter cheaper"),
    shieldBonus: num(0, 0, 2, "Extra shield protection"),
    raidEnergy: num(0, 0, 20, "Energy for every enemy system you take"),
    flareEnergy: num(0, 0, 5, "Extra energy per system lit by a flare"),
  },
  skins: SKIN_FIELDS,
  bots: {
    name: text("New difficulty"),
    blunder: num(0.1, 0, 1, "Chance to do something random instead of the best move"),
    laziness: num(0, 0, 1, "Chance to end the turn after each move"),
    plans: num(1, 1, 40, "How many plans they compare each round, by guessing what their neighbours do. 1 = no looking ahead"),
    mind: pick<MindId>("quick", Object.keys(MINDS) as MindId[], "What they care about, see minds.ts"),
  },
  levels: {
    name: text("New galaxy"),
    shape: pick("disc", ["disc", "spiral", "rings", "clusters"]),
    rings: num(6, 4, 12, "Size for up to 3 empires. It grows when there are more"),
    holeSize: num(1, 0, 2, "Size of the black hole in the middle. It shrinks when a small galaxy has no room for it"),
    nebulas: num(0.1, 0, 0.5, "Share of nebulas: no energy, easy to defend"),
    giants: num(0.13, 0, 0.5, "Share of blue giants: 3 planets"),
    dwarfs: num(0.25, 0, 0.8, "Share of red dwarfs: 1 planet"),
    storms: num(0.06, 0, 0.5, "Share of systems that start with a storm. They earn nothing, and storms spread"),
    voids: num(0.08, 0, 0.4, "Share of empty space"),
    detours: bool(false, "Keep every system reachable even if a single system blocks the route"),
    lanes: num(0.55, 0, 1, "Share of neighbours with a hyperspace lane. Fewer lanes make more bottlenecks"),
    holeColor: color("#ffb347"),
    armColor: color("#5b3fd6", "Colour of the galaxy"),
  },
  modes: {
    ...(({ respawn: _r, friendlyFire: _f, ...rest }) => rest)(MODE_FIELDS),
    koTarget: fair(halfOrMore, num(45, 5, 100, "Percent of all systems needed when winning by kos")),
    timeLimit: fair((v) => v === 0 || v >= 300, every(600, num(0, 0, 7200, "0 = no limit. The largest empire wins"))),
    winsNeeded: fair(halfOrMore, num(1, 1, 20, "Round wins to take the match")),
    countdown: fair(anyway, num(0, 0, 10)),
    resultsTime: fair(anyway, num(6, 0.5, 30)),
    together: bool(true, "Everybody plans at the same time, and then all plans happen at once. Off = one by one"),
    turnTime: fair(noneOrHalf, num(75, 0, 600, "Seconds to plan. 0 = no limit")),
    flareEvery: num(0, 0, 30, "Rounds between flares. 0 = never"),
    suns: bool(false, "Suns swell and burst, everybody gets cards, and nobody is ever out. The numbers are under Nova"),
    finalRound: fair(noneOrHalf, num(60, 0, 200, "After this round only the largest empire survives. 0 = never")),
    dominion: fair(noneOrHalf, num(0, 0, 100, "Percent of all systems with which an empire or a team wins at once. 0 = never")),
    undo: fair(anyway, bool(true, "Moves can be taken back while you are planning")),
    about: text("", "Shown in the menu", true),
    chapters: num(0, 0, 40, "0 = a normal match. Otherwise a campaign with so many chapters. The players can change it on the way"),
    acts: num(4, 1, 8, "Acts of the finale of a campaign"),
  },
} as const satisfies Record<string, Record<string, Field>>;

/** The tiny galaxy where people practise before a match, see practice.ts. */
export const PRACTICE = {
  /** Strength of your fleet, of the one next to it that you beat, and of the other one of your rival. */ fleet: 3, guard: 1, other: 1,
  energy: 6,
  /** A shorter film, because everybody wants to see what they did and go on. */ film: { reveal: 0.35, fly: 0.9, fight: 2.6, end: 0.5 },
} as const;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type LevelDef = Entry<"levels">;
export const SINGLES: readonly Group[] = ["world", "campaign", "nova", "film", "view"];

/** What the cards of the modes with burning suns do. `at` says what you point at, if anything. */
export const CARDS = {
  chest: { name: "Treasure", text: "+{chest} energy" },
  volunteers: { name: "Volunteers", text: "A free fleet of {volunteers}", at: "own" },
  overcharge: { name: "Overcharge", text: "Your fleets fight 1 stronger" },
  bulwark: { name: "Shields up", text: "All your stars are 1 stronger" },
  stoke: { name: "Light a sun", text: "Any sun bursts in {fuse} rounds", at: "sun" },
  cool: { name: "Cool a sun", text: "This sun never bursts", at: "hot" },
  settlers: { name: "Settlers", text: "{settlers} free stars join you" },
  wormhole: { name: "Wormhole", text: "A fleet of {wormhole} anywhere", at: "free" },
  pirates: { name: "Pirates", text: "Steal {pirates} from the biggest" },
} as const satisfies Record<string, { name: string; text: string; at?: "own" | "sun" | "hot" | "free" }>;
export type CardId = keyof typeof CARDS;

// ---------------------------------------------------------------- only in a campaign

export type CampaignSettings = Entry<"campaign">;
export const KINDS = ["energy", "minerals", "science"] as const;
export type Kind = (typeof KINDS)[number];
/** New rules, one for every chapter after the first. */
export const TWISTS = {
  pacts: ["Pacts", "Two empires can promise not to attack each other. Breaking it costs stars, which the victim gets."],
  goals: ["Secret goals", "Everybody picks a secret goal for this chapter, for extra stars."],
  boom: ["Boom", "One resource comes in double."],
  coalition: ["Coalition", "The systems of the leader have 1 less protection."],
  gold: ["Gold rush", "One sector is worth extra stars."],
  flares: ["Black hole flares", "The black hole flares every three rounds. Fleets there lose 1 strength without a shield."],
} as const;
export type Twist = keyof typeof TWISTS;
export const IDEAS = {
  warp: ["Warp Drive", "Your fleets fly one lane further."],
  guild: ["Miners' Guild", "Your mining worlds are a quarter cheaper."],
  wardens: ["Hard Shell", "Your shields and fortresses protect one stronger."],
  raiders: ["Space Pirates", "Three energy for every system you take from somebody."],
  quarters: ["Bunk Beds", "Your fleets need a quarter less upkeep."],
  settlers: ["Big City", "Your Capital gives two more of everything."],
  champions: ["Training Camp", "After a game you also fight stronger in the best half, not only in the best third."],
} as const;
export type Idea = keyof typeof IDEAS;
export const GOALS = {
  grow: ["Grow", "Have at least {goalGrow} systems more than at the start of the chapter."],
  hold: ["Hold on", "Lose at most {goalHold} systems in this chapter."],
  hunter: ["Hunter", "Take {goalHunt} systems from the leader. If you lead: from the second."],
  champion: ["Champion", "Fight stronger after {goalWin} games in this chapter."],
} as const;
export type Goal = keyof typeof GOALS;
/** So that people can say where they are going. */
export const SECTOR_NAMES = ["The Wobble", "Noodle Belt", "Grumble Reach", "The Fizz", "Bonk Cluster", "Crumpet Fields", "The Zonk", "Tumble Drift", "Peanut Gap", "Gloop Nebula", "Waffle Shoals", "Snooze Corner", "The Bramble", "Hiccup Sound", "Doodle Spiral", "Pickle Rift", "Muffin Heights", "Twang Straits", "The Plop", "Jelly Deep"] as const;

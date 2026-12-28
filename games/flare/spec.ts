import { MINDS, type MindId } from "./minds.ts";
import { MODE_FIELDS, SKIN_FIELDS, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, color, fair, halfOrMore, noneOrHalf, num, pick, text, type EntryOf, type Field } from "../../core/shared/fields.ts";

export const SPEC = {
  world: {
    factions: bool(false, "Everybody picks a faction with an advantage of its own. Off = all empires are equal"),
    startEnergy: num(10, 0, 200, "Energy everybody starts with"),
    systemYield: num(1, 0, 10, "Energy per round from a normal system"),
    giantYield: num(2, 0, 20, "Energy per round from a blue giant"),
    coreYield: num(0, 0, 50, "Extra energy per round from your Capital"),
    coreDefence: num(1, 0, 4, "Protects the Capital and the systems linked to it"),
    coreLoot: num(0, 0, 1, "Share of the energy you take when you capture a Capital. The rest is lost"),
    nebulaDefence: num(1, 0, 3, "Extra protection inside a nebula"),
    stormGrow: num(0.2, 0, 1, "Chance per round that a storm spreads to an empty system next to it that touches 2 storms"),
    stormRim: num(0.3, 0, 1, "Chance per round that a storm at the edge of space spreads along that edge"),
    stormReward: num(3, 0, 50, "Energy for clearing a storm with a fleet"),
    mineCost: num(12, 1, 100, "Only next to your Capital or another mining world, along a lane"),
    mineRise: num(2, 0, 50, "Each mining world you own makes the next one this much more expensive"),
    mineYield: num(4, 0, 30),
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
    gatesShared: bool(true, "Gates also lead to those of enemies, so whoever captures one can use the whole network"),
  },
  view: { bloom: num(0.36, 0, 2, "How strongly bright things glow"), shake: num(1, 0, 4, "Screen shake"), volume: num(0.5, 0, 1) },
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
    storms: num(0.1, 0, 0.5, "Share of systems that start with a storm. They earn nothing, and storms spread"),
    voids: num(0.08, 0, 0.4, "Share of empty space"),
    lanes: num(0.55, 0, 1, "Share of neighbours with a hyperspace lane. Fewer lanes make more bottlenecks"),
    holeColor: color("#ffb347"),
    armColor: color("#5b3fd6", "Colour of the galaxy"),
  },
  modes: {
    ...(({ respawn: _r, friendlyFire: _f, ...rest }) => rest)(MODE_FIELDS),
    koTarget: fair(halfOrMore, num(45, 5, 100, "Percent of all systems needed when winning by kos")),
    timeLimit: fair((v) => v === 0 || v >= 300, num(0, 0, 7200, "0 = no limit. The largest empire wins")),
    winsNeeded: fair(halfOrMore, num(1, 1, 20, "Round wins to take the match")),
    countdown: fair(anyway, num(0, 0, 10)),
    resultsTime: fair(anyway, num(6, 0.5, 30)),
    together: bool(true, "Everybody plans at the same time, and then all plans happen at once. Off = one by one"),
    turnTime: fair(noneOrHalf, num(75, 0, 600, "Seconds to plan. 0 = no limit")),
    flareEvery: num(0, 0, 30, "Rounds between flares. 0 = never"),
    finalRound: fair(noneOrHalf, num(60, 0, 200, "After this round only the largest empire survives. 0 = never")),
    undo: fair(anyway, bool(true, "Moves can be taken back while you are planning")),
  },
} as const satisfies Record<string, Record<string, Field>>;

export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type LevelDef = Entry<"levels">;
export const SINGLES: readonly Group[] = ["world", "view"];

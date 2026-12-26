import { SPEC as BASE, bool, color, num, pick, text, type Field, type SkinDef } from "../shared/content/spec.ts";

export const SPEC = {
  world: {
    startEnergy: num(22, 0, 200, "Energy everybody starts with"),
    systemYield: num(1, 0, 10, "Energy per round from a normal system"),
    giantYield: num(2, 0, 20, "Energy per round from a blue giant"),
    coreYield: num(6, 0, 50, "Extra energy per round from your Capital"),
    coreDefence: num(2, 0, 4, "Protects the Capital and the systems linked to it"),
    coreLoot: num(0.5, 0, 1, "Share of the energy you take when you capture a Capital"),
    nebulaDefence: num(1, 0, 3, "Extra protection inside a nebula"),
    salvage: num(6, 0, 50, "Energy for flying to a wreck"),
    mineCost: num(13, 1, 100),
    mineRise: num(3, 0, 50, "Each mining world you own makes the next one this much more expensive"),
    mineYield: num(4, 0, 30),
    tradeCost: num(10, 1, 100),
    tradeRise: num(3, 0, 50, "Each trade world you own makes the next one this much more expensive"),
    tradeYield: num(1, 0, 10, "Energy per lane to another system of yours"),
    shieldCost: num(16, 1, 100),
    shieldDefence: num(2, 0, 4, "Protects its own system and the ones linked to it. Also stops flares"),
    shieldUpkeep: num(1, 0, 20),
    gateCost: num(18, 1, 100, "Fleets can fly from any of your gates to any other"),
    gateUpkeep: num(1, 0, 20),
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
    industryDiscount: num(0, 0, 0.9, "For mining and trade worlds. 0.25 = a quarter cheaper"),
    shieldBonus: num(0, 0, 2, "Extra shield protection"),
    raidEnergy: num(0, 0, 20, "Energy for every enemy system you take"),
    flareEnergy: num(0, 0, 5, "Extra energy per system lit by a flare"),
  },
  skins: BASE.skins,
  bots: {
    name: text("New difficulty"),
    blunder: num(0.1, 0, 1, "Chance to do something random instead of the best move"),
    laziness: num(0, 0, 1, "Chance to end the turn after each move"),
    saving: num(1, 0, 5, "Turns of upkeep they keep in reserve"),
  },
  levels: {
    name: text("New galaxy"),
    shape: pick("disc", ["disc", "spiral", "rings", "clusters"]),
    rings: num(6, 4, 12, "Size for up to 3 empires. It grows when there are more"),
    holeSize: num(1, 0, 2, "Size of the black hole in the middle"),
    nebulas: num(0.1, 0, 0.5, "Share of nebulas: no energy, easy to defend"),
    giants: num(0.13, 0, 0.5, "Share of blue giants: 3 planets"),
    dwarfs: num(0.25, 0, 0.8, "Share of red dwarfs: 1 planet"),
    voids: num(0.08, 0, 0.4, "Share of empty space"),
    lanes: num(0.55, 0, 1, "Share of neighbours with a hyperspace lane. Fewer lanes make more bottlenecks"),
    holeColor: color("#ffb347"),
    armColor: color("#5b3fd6", "Colour of the galaxy"),
  },
  modes: {
    ...(({ tileRegrow: _a, obstacleRegrow: _b, crumbleAfter: _c, crumbleEvery: _d, respawn: _e, friendlyFire: _f, ...rest }) => rest)(BASE.modes),
    koTarget: num(45, 5, 100, "Percent of all systems needed when winning by kos"),
    timeLimit: num(0, 0, 7200, "0 = no limit. The largest empire wins"),
    winsNeeded: num(1, 1, 20, "Round wins to take the match"),
    countdown: num(0, 0, 10),
    resultsTime: num(6, 0.5, 30),
    together: bool(true, "Everybody plans at the same time, and then all plans happen at once. Off = one by one"),
    turnTime: num(75, 0, 600, "Seconds to plan. 0 = no limit"),
    flareEvery: num(4, 0, 30, "Rounds between flares. 0 = never"),
    finalRound: num(30, 0, 200, "After this round only the largest empire survives. 0 = never"),
    undo: bool(true, "Moves can be taken back while you are planning"),
  },
} as const satisfies Record<string, Record<string, Field>>;

type ValueOf<F> = F extends { type: "num" } ? number : F extends { type: "bool" } ? boolean : F extends { type: "pick"; options: readonly (infer O)[] } ? O : string;
export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = { -readonly [K in keyof (typeof SPEC)[G]]: ValueOf<(typeof SPEC)[G][K]> };
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type LevelDef = Entry<"levels">;
export const SINGLES: readonly Group[] = ["world", "view"];

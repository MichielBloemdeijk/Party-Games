import { SPEC as BASE, bool, color, num, pick, text, type Field, type SkinDef } from "../shared/content/spec.ts";

export const SPEC = {
  world: {
    startEnergy: num(22, 0, 200, "Energy everybody starts with"),
    sectorYield: num(1, 0, 10, "Energy per turn from a normal sector"),
    nebulaYield: num(3, 0, 20, "Energy per turn from a nebula"),
    coreYield: num(5, 0, 50, "Extra energy per turn from your Core"),
    coreDefence: num(2, 0, 4, "Protects the Core and the sectors around it"),
    coreLoot: num(0.5, 0, 1, "Share of the energy you take when you capture a Core"),
    asteroidDefence: num(1, 0, 3, "Extra protection inside an asteroid field"),
    salvage: num(6, 0, 50, "Energy for flying onto a wreck"),
    extractorCost: num(13, 1, 100),
    extractorRise: num(3, 0, 50, "Each extractor you own makes the next one this much more expensive"),
    extractorYield: num(4, 0, 30),
    shieldCost: num(16, 1, 100),
    shieldDefence: num(2, 0, 4, "Protects its own sector and the ones around it. Also stops flares"),
    shieldUpkeep: num(1, 0, 20),
    gateCost: num(18, 1, 100, "Ships can fly from any of your gates to any other"),
    gateUpkeep: num(1, 0, 20),
  },
  view: { bloom: num(0.55, 0, 2, "How strongly bright things glow"), shake: num(1, 0, 4, "Screen shake"), volume: num(0.5, 0, 1) },
  ships: {
    name: text("Ship"),
    cost: num(10, 1, 200),
    upkeep: num(2, 0, 100, "Energy per turn"),
    range: num(4, 1, 15, "Sectors per turn"),
  },
  classes: {
    name: text("New faction"),
    about: text("", "Shown in the menu"),
    rangeBonus: num(0, -2, 5),
    extractorDiscount: num(0, 0, 0.9, "0.25 = a quarter cheaper"),
    shieldBonus: num(0, 0, 2, "Extra shield protection"),
    raidEnergy: num(0, 0, 20, "Energy for every enemy sector you take"),
    flareEnergy: num(0, 0, 5, "Extra energy per sector lit by a flare"),
  },
  skins: BASE.skins,
  bots: {
    name: text("New difficulty"),
    blunder: num(0.1, 0, 1, "Chance to do something random instead of the best move"),
    laziness: num(0, 0, 1, "Chance to end the turn after each move"),
    saving: num(1, 0, 5, "Turns of upkeep they keep in reserve"),
    delay: num(0.35, 0.02, 3, "Seconds between moves"),
  },
  levels: {
    name: text("New system"),
    shape: pick("disc", ["disc", "spiral", "belts", "islands"]),
    rings: num(6, 4, 12, "Size for up to 3 empires. It grows when there are more"),
    star: num(1, 0, 2, "Size of the star in the middle"),
    asteroids: num(0.1, 0, 0.5, "Share of asteroid fields"),
    nebulas: num(0.12, 0, 0.5, "Share of nebulas"),
    voids: num(0.08, 0, 0.4, "Share of empty holes"),
    starColor: color("#ffb347"),
    skyColor: color("#5b3fd6", "Colour of the dust in the background"),
  },
  modes: {
    ...(({ tileRegrow: _a, obstacleRegrow: _b, crumbleAfter: _c, crumbleEvery: _d, respawn: _e, friendlyFire: _f, ...rest }) => rest)(BASE.modes),
    koTarget: num(45, 5, 100, "Percent of all sectors needed when winning by kos"),
    timeLimit: num(0, 0, 7200, "0 = no limit. The largest empire wins"),
    winsNeeded: num(1, 1, 20, "Round wins to take the match"),
    countdown: num(0, 0, 10),
    resultsTime: num(6, 0.5, 30),
    turnTime: num(60, 0, 600, "Seconds per turn. 0 = no limit"),
    flareEvery: num(4, 0, 30, "Rounds between flares. 0 = never"),
    undo: bool(true, "Moves can be taken back during your own turn"),
  },
} as const satisfies Record<string, Record<string, Field>>;

type ValueOf<F> = F extends { type: "num" } ? number : F extends { type: "bool" } ? boolean : F extends { type: "pick"; options: readonly (infer O)[] } ? O : string;
export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = { -readonly [K in keyof (typeof SPEC)[G]]: ValueOf<(typeof SPEC)[G][K]> };
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type LevelDef = Entry<"levels">;
export const SINGLES: readonly Group[] = ["world", "view"];

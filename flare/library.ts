import { LIBRARY as CRUMBLE } from "../shared/content/library.ts";
import { createStore } from "../shared/content/make.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  // The order is the strength: the first is 1, the last is 4.
  ships: {
    scout: { name: "Scout", cost: 9, upkeep: 2, range: 5 },
    corvette: { name: "Corvette", cost: 19, upkeep: 5, range: 4 },
    cruiser: { name: "Cruiser", cost: 31, upkeep: 11, range: 4 },
    dreadnought: { name: "Dreadnought", cost: 46, upkeep: 21, range: 3 },
  },
  classes: {
    nomads: { name: "Nomads", about: "Fleets fly 1 lane further", rangeBonus: 1 },
    miners: { name: "Guild", about: "Mining and trade worlds cost 30% less", industryDiscount: 0.3 },
    wardens: { name: "Wardens", about: "Shields protect 1 stronger", shieldBonus: 1 },
    raiders: { name: "Raiders", about: "3 energy for every enemy system taken", raidEnergy: 3 },
    sunborn: { name: "Voidborn", about: "2 extra energy from systems lit by a flare", flareEnergy: 2 },
  },
  skins: CRUMBLE.skins,
  bots: {
    easy: { name: "Easy", blunder: 0.35, laziness: 0.18, saving: 3 },
    medium: { name: "Medium", blunder: 0.12, laziness: 0.04, saving: 2 },
    hard: { name: "Hard", blunder: 0, laziness: 0, saving: 1 },
  },
  levels: {
    ember: { name: "Ember Disc" },
    maelstrom: { name: "Maelstrom", shape: "spiral", rings: 7, giants: 0.18, voids: 0.04, lanes: 0.6, holeColor: "#7fd4ff", armColor: "#1f7fd0" },
    beltway: { name: "Twin Rings", shape: "rings", rings: 7, voids: 0.05, holeColor: "#ff6b4a", armColor: "#c23a5c" },
    shoals: { name: "The Shoals", shape: "clusters", rings: 7, nebulas: 0.14, giants: 0.16, lanes: 0.65, holeColor: "#c6a2ff", armColor: "#17a08a" },
    skirmish: { name: "Narrow Lanes", rings: 5, voids: 0.05, nebulas: 0.14, lanes: 0.35, holeSize: 0, holeColor: "#fff0c2", armColor: "#a052d8" },
  },
  modes: {
    conquest: { name: "Last Empire" },
    expansion: { name: "Expansion", winBy: "kos" },
    alliance: { name: "Alliances", teams: 2 },
    blitz: { name: "Blitz", winBy: "kos", koTarget: 40, turnTime: 25, timeLimit: 900, flareEvery: 3 },
    calm: { name: "Quiet Core", flareEvery: 0 },
    classic: { name: "One by One", together: false, turnTime: 60 },
  },
};
export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

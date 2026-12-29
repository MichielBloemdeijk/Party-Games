import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  campaign: { main: {} },
  nova: { main: {} },
  film: { main: {} },
  view: { main: {} },
  // The order is the strength: the first is 1, the last is 4.
  ships: {
    scout: { name: "Scout", cost: 10, upkeep: 2 },
    corvette: { name: "Corvette", cost: 20, upkeep: 6 },
    cruiser: { name: "Cruiser", cost: 30, upkeep: 14 },
    dreadnought: { name: "Dreadnought", cost: 40, upkeep: 24 },
  },
  classes: {
    nomads: { name: "Nomads", about: "Fleets fly 1 lane further", rangeBonus: 1 },
    miners: { name: "Guild", about: "Mining worlds cost 15% less", industryDiscount: 0.15 },
    wardens: { name: "Wardens", about: "Shields protect 1 stronger", shieldBonus: 1 },
    raiders: { name: "Raiders", about: "3 energy for every enemy system taken", raidEnergy: 3 },
    sunborn: { name: "Voidborn", about: "2 extra energy from systems lit by a flare", flareEnergy: 2 },
  },
  skins: SKINS,
  // Every step wins clearly more often than the one before: check with `npm run bots`.
  bots: {
    easy: { name: "Easy", blunder: 0.3, laziness: 0.1 },
    medium: { name: "Medium", blunder: 0.1, laziness: 0.03 },
    hard: { name: "Hard", blunder: 0.03, laziness: 0 },
    expert: { name: "Expert", blunder: 0, laziness: 0, plans: 12, mind: "planner" },
  },
  levels: {
    ember: { name: "Ember Disc" },
    maelstrom: { name: "Maelstrom", shape: "spiral", rings: 7, giants: 0.18, voids: 0.04, lanes: 0.6, holeColor: "#7fd4ff", armColor: "#1f7fd0" },
    beltway: { name: "Twin Rings", shape: "rings", rings: 7, voids: 0.05, holeColor: "#ff6b4a", armColor: "#c23a5c" },
    shoals: { name: "The Shoals", shape: "clusters", rings: 7, nebulas: 0.14, giants: 0.16, lanes: 0.65, holeColor: "#c6a2ff", armColor: "#17a08a" },
    skirmish: { name: "Narrow Lanes", rings: 5, voids: 0.05, nebulas: 0.14, lanes: 0.45, detours: true, holeSize: 0, holeColor: "#fff0c2", armColor: "#a052d8" },
  },
  modes: {
    suns: { name: "Burning Suns", about: "Twelve rounds. The largest empire wins. Suns swell and burst, and they like big empires best.", suns: true, finalRound: 12, turnTime: 40, countdown: 5, resultsTime: 12 },
    sides: { name: "Burning Sides", about: "Burning Suns in teams.", suns: true, teams: 2, maxTeams: 4, finalRound: 12, turnTime: 40, countdown: 5, resultsTime: 12 },
    conquest: { name: "Last Empire", about: "Be the last empire, or hold 60% of the galaxy.", countdown: 5, dominion: 60 },
    alliance: { name: "Alliances", about: "Play in teams. Be the last team, or hold 60% of the galaxy together.", countdown: 5, teams: 2, maxTeams: 4, dominion: 60 },
    blitz: { name: "Blitz", about: "25 seconds for every plan. Hold 40% of the galaxy, or be the largest after 15 minutes.", countdown: 5, winBy: "kos", koTarget: 40, turnTime: 25, timeLimit: 900 },
    flares: { name: "Black Hole Flares", about: "Last Empire, but every few rounds the black hole flares and hurts fleets without a shield.", countdown: 5, flareEvery: 4, dominion: 60 },
    evening: { name: "Campaign: One Evening", about: "Flare with all the other games in it: whoever plays well fights stronger. You move every fleet yourself, so it takes more thinking than War. Four chapters, about two and a half hours.", chapters: 4, finalRound: 0, turnTime: 90, winBy: "last", resultsTime: 15 },
    campaign: { name: "Campaign", about: "The same with twelve chapters, for a few days. It is saved after every step, so stop whenever you like.", chapters: 12, acts: 6, finalRound: 0, turnTime: 90, winBy: "last", resultsTime: 15 },
    classic: { name: "One by One", about: "Last Empire, but you move after each other.", countdown: 5, together: false, turnTime: 60, dominion: 60 },
  },
};
export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

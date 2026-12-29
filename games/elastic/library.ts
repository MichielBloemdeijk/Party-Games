import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  bots: { main: {} },
  // Everybody is equal here, but the lobby wants at least one class.
  classes: { player: { name: "Player" } },
  skins: SKINS,
  levels: {
    disc: { name: "The Disc" },
    donut: { name: "Donut", centerHole: 3, floorColor: "#c79fd1" },
    petals: { name: "Petals", shape: "petals", rings: 9, floorColor: "#8fc8a1" },
    ruins: { name: "Ruins", rings: 9, randomHoles: 0.12, randomCracks: 0.3, seed: 7, floorColor: "#c8b38f" },
  },
  modes: {
    pairs: { name: "Pairs", about: "One point for every pair you knock off. The floor breaks away meanwhile, and most points after 75 seconds wins." },
    // Two partners can save you instead of one, so everything hits harder and a yank takes longer to recharge. Then a trio falls about as often as a pair.
    trios: {
      name: "Trios", about: "Three on one band, with a knot in the middle. One point for every trio you knock off, and most points after 75 seconds wins.",
      groupSize: 3, teams: 4, maxTeams: 4, botGroups: 3, bandLength: 5, sweepKnock: 9, yankKnock: 9, yankCooldown: 4,
    },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

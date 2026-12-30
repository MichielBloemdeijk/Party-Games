import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  glove: { main: {} },
  steal: { main: {} },
  flight: { main: {} },
  race: { main: {} },
  scrap: { main: {} },
  view: { main: {} },
  classes: { crew: { name: "Crew", about: "Builds, sticks stickers and flies." } },
  skins: SKINS,
  levels: {
    violet: { name: "Violet Sky" },
    deep: { name: "Deep Blue", skyColor: "#071a33", dustColor: "#2f6fb0", glowColor: "#5fd0c0" },
  },
  modes: {
    hangout: { name: "Hang Out", about: "Build, stick, visit each other and fly to small planets. It goes on until the host stops it." },
    tour: { name: "Grand Tour", about: "Choose Visit, then walk into new rooms on other ships. First to the shared goal wins.", winBy: "kos", koTarget: 10, winsNeeded: 1, resultsTime: 6 },
    race: { name: "Toilet Race", about: "Everybody has to go, and there is one toilet. Fly there in your own ship, two minutes past planets and through rings. Boxes have nasty things in them for the others.", derby: "race", winBy: "last", timeLimit: 180, winsNeeded: 1, countdown: 6, resultsTime: 15 },
    scrap: { name: "Scrapyard", about: "Ram the others to pieces. Every room you break is a point, and the last three ships get more. Without rooms you are a pest, and throw scrap at the rest. Your real ship stays whole.", derby: "scrap", winBy: "last", timeLimit: 175, winsNeeded: 1, countdown: 6, resultsTime: 15 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

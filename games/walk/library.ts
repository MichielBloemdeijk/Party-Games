import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

const walk = { winBy: "last", winsNeeded: 1, countdown: 5, resultsTime: 10 } as const;

/** Built-in content. Anything left out uses the default from spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  bus: { main: {} },
  view: { main: {} },
  bots: {
    easy: { name: "Easy", skill: 0.4, reaction: 0.34 },
    normal: { name: "Normal", skill: 0.7, reaction: 0.2 },
    hard: { name: "Hard", skill: 1, reaction: 0.1 },
  },
  classes: { walker: { name: "Walker" } },
  levels: {
    heath: { name: "Purple Heath", skyColor: "#3f4478", glowColor: "#ff9d62", sunColor: "#ffd08a", grassColor: "#7d6a7c", roadColor: "#5f5a68", treeColor: "#4a5a48" },
    forest: { name: "Owl Forest", plants: "forest", moments: "hill,tunnel,dog,storm,fork,gap,piano,cows,mud,mud,dog,rain,crossing,station,kebab,bike", skyColor: "#2c3f5e", glowColor: "#f2a45c", sunColor: "#ffd79a", grassColor: "#5c6b41", roadColor: "#575a5c", treeColor: "#2f4a3c" },
    coast: { name: "Seagull Road", plants: "coast", moments: "hill,bridge,bridge,tunnel,storm,storm,fork,gap,piano,cows,rain,crossing,station,kebab,bike", skyColor: "#4a4a86", glowColor: "#ff8a78", sunColor: "#ffc6a0", grassColor: "#8b8a5c", roadColor: "#66606c", treeColor: "#54684f" },
  },
  modes: {
    evening: { ...walk, name: "The Whole Way Home", about: "The bus drives behind you. Three warnings and you have to get on. A quarter of an hour, and at a bus stop somebody gets off again.", left: 4 },
    short: { ...walk, name: "Around the Block", about: "Five minutes. Three warnings and you are on the bus. Whoever still walks at the end races to the snack bar.", parts: 7, stops: 4, back: false, stretch: 168, faster: 0.24 },
    dash: { ...walk, name: "One More Street", about: "Under four minutes, two warnings. The round for a war.", parts: 4, stops: 0, back: false, warnings: 2, stretch: 138, faster: 0.2 },
  },
  skins: SKINS,
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

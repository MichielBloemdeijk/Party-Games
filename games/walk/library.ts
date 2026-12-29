import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** Built-in content. Anything left out uses the default from spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  wheel: { main: {} },
  bell: { main: {} },
  view: { main: {} },
  bots: {
    easy: { name: "Easy", skill: 0.35, reaction: 0.42 },
    normal: { name: "Normal", skill: 0.65, reaction: 0.28 },
    hard: { name: "Hard", skill: 0.95, reaction: 0.17 },
  },
  classes: { rider: { name: "Passenger" } },
  levels: {
    heath: { name: "Purple Heath", moments: "hill,road,bridge,road,crossing", skyColor: "#3f4478", glowColor: "#ff9d62", sunColor: "#ffd08a", grassColor: "#7d6a7c", roadColor: "#5f5a68", treeColor: "#4a5a48" },
    forest: { name: "Pine Forest", moments: "road,hill,crossing,road,bridge", plants: "forest", skyColor: "#2c3f5e", glowColor: "#f2a45c", sunColor: "#ffd79a", grassColor: "#5c6b41", roadColor: "#575a5c", treeColor: "#2f4a3c" },
    coast: { name: "Sea Road", moments: "road,bridge,farm,road,hill", plants: "coast", skyColor: "#4a4a86", glowColor: "#ff8a78", sunColor: "#ffc6a0", grassColor: "#8b8a5c", roadColor: "#66606c", treeColor: "#54684f" },
  },
  modes: {
    night: { name: "Three Rides", about: "Three rides, and the last two have a twist. All points count. About four minutes.", respawn: true, winBy: "kos", koTarget: 100, timeLimit: 200, rides: 3, pause: 7.5, twists: "ice,wheels,poles,open", winsNeeded: 1, countdown: 5, resultsTime: 7 },
    ride: { name: "One Ride", about: "A single ride of 70 seconds.", respawn: true, winBy: "kos", koTarget: 100, timeLimit: 70, rides: 1, twists: "ice,wheels,poles,open", winsNeeded: 1, countdown: 5, resultsTime: 7 },
  },
  skins: SKINS,
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

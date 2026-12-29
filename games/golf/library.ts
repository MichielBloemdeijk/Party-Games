import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { COURSES } from "./courses/index.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  bots: { main: {} },
  // Everybody is equal here, but the lobby wants at least one class.
  classes: { player: { name: "Player" } },
  skins: SKINS,
  holes: Object.assign({}, ...Object.values(COURSES).map((c) => c.holes)),
  levels: Object.fromEntries(Object.entries(COURSES).map(([id, { holes, ...look }]) => [id, { ...look, holes: Object.keys(holes).join(",") }])),
  modes: {
    rush: { name: "Rush", about: "Everybody plays the same hole at once, and the first one in gets the most points. The last hole counts double.", respawn: true, winsNeeded: 1, countdown: 9, resultsTime: 6 },
    sabotage: { name: "Sabotage", about: "First everybody secretly puts something on the hole, like a fan or a windmill. Then all play it at once, and the fewest strokes wins. The last hole counts double.", respawn: true, winsNeeded: 1, countdown: 9, resultsTime: 6, count: "strokes", placeTime: 15, holeTime: 75, lastCall: 20, botCall: 10, look: 0, pause: 3.6 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

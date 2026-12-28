import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** Built-in content. Anything left out uses the default from spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  classes: { guest: { name: "Guest" } },
  skins: SKINS,
  levels: { every: { name: "All games" }, short: { name: "Only short games", long: "none" }, long: { name: "Only long games", long: "only" } },
  modes: {
    short: { name: "Quick party", about: "For in between. Every round matters.", rounds: 4 },
    evening: { name: "Full party", about: "Time enough to fall behind and come back.", rounds: 8 },
    night: { name: "All-night party", about: "Nearly every game gets a turn. Bring snacks.", rounds: 20 },
  },
};
export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

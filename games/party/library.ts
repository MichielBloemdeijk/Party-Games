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
    evening: { name: "Party", about: "Eight rounds. About half an hour.", rounds: 8 },
    short: { name: "Quick", about: "Four rounds. About a quarter of an hour.", rounds: 4 },
    night: { name: "All night", about: "Twenty rounds. About an hour and a half.", rounds: 20 },
  },
};
export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { LENGTHS, SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

const length = (id: keyof typeof LENGTHS, about: string): Partial<Entry<"modes">> => ({ name: LENGTHS[id].name, about, ...LENGTHS[id].rules } as Partial<Entry<"modes">>);
/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  classes: { commander: { name: "Commander" } },
  skins: SKINS,
  levels: { alone: { name: "Everybody alone" }, pairs: { name: "In pairs", pairs: true } },
  modes: {
    short: length("short", "Planets, laws and a finale. Nothing to build. About three quarters of an hour."),
    every: length("every", "All small games and three big ones, with resources, laws and a finale. An hour to an hour and a half."),
    evening: length("evening", "With resources, buildings, fleets and deals. About an hour and a half."),
    campaign: length("campaign", "Twelve chapters, about four hours in all. It is saved after every step, so spread it over a few days. Want to move every fleet yourself? Then play the Campaign in Flare."),
  },
};
export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

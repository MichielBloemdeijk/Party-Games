import { SKINS } from "../../core/shared/common.ts";
import { createStore, type Store } from "../../core/shared/store.ts";
import { BATTLE_SPEC, LENGTHS, SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

const length = (id: keyof typeof LENGTHS, about: string): Partial<Entry<"modes">> => ({ name: LENGTHS[id].name, about, ...LENGTHS[id].rules } as Partial<Entry<"modes">>);
/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  classes: { commander: { name: "Commander" } },
  skins: SKINS,
  levels: { alone: { name: "Solo" }, pairs: { name: "In pairs", pairs: true } },
  modes: {
    short: length("short", "Planets, laws and a finale. Nothing to build. About three quarters of an hour."),
    every: length("every", "All small games and three big ones, with resources, laws and a finale. An hour to an hour and a half."),
    evening: length("evening", "With resources, buildings, fleets and deals. About an hour and a half."),
    campaign: length("campaign", "Twelve chapters, about four hours in all. It is saved after every step, so spread it over a few days. Want to move every fleet yourself? Then play the Campaign in Flare."),
    own: length("own", "You choose: how many chapters and turns, with or without resources and technology, and which games. Everything at its best in less than an hour? Then keep it like this."),
  },
};
export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

/** The last battle by itself, without a war before it. */
export const battleStore = createStore(BATTLE_SPEC, { ...LIBRARY, modes: {
  quick: { name: "Quick battle", about: "Up to three short acts and no minigames. About five minutes." },
  real: { name: "The real thing", about: "Up to four acts with minigames between them, just like the end of a war. About fifteen minutes.", acts: 4, act: 150, minigames: true },
  grand: { name: "Old empires", about: "Up to five acts. Everybody starts with a big fleet, and there are forts and shipyards everywhere. About ten minutes.", acts: 5, act: 110, fleets: 6, buildings: 2 },
} }, SINGLES) as unknown as Store<Content>;

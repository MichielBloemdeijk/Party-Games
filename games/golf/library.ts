import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { COURSES } from "./courses/index.ts";
import { FIELDS } from "./courses/fields.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  // How they play next to people: npx tsx games/golf/balance.ts ask=6 bots=hard. Even the hard ones look and aim about as long as somebody who is good at it.
  bots: {
    easy: { name: "Easy" },
    medium: { name: "Medium", think: 2.1, least: 1.1, first: 0.8, timing: 0.5, late: 0.14, tries: 22, wobble: 0.045, sloppy: 0.075, spread: 0.45 },
    hard: { name: "Hard", think: 1.6, least: 1, first: 0.6, timing: 0.3, late: 0.06, tries: 36, wobble: 0.02, sloppy: 0.035, spread: 0.35 },
  },
  // Everybody is equal here, but the lobby wants at least one class.
  classes: { player: { name: "Player" } },
  skins: SKINS,
  holes: Object.assign({}, ...Object.values(COURSES).map((c) => c.holes), ...Object.values(FIELDS)),
  levels: {
    ...Object.fromEntries(Object.entries(COURSES).map(([id, { holes, ...look }]) => [id, { ...look, holes: Object.keys(holes).join(","), field: Object.keys(FIELDS[id] ?? {})[0] ?? "" }])),
    everywhere: { name: "All Over the Place", mixed: true, holes: Object.values(COURSES).flatMap((c) => Object.keys(c.holes)).join(",") },
  },
  modes: {
    rush: { name: "Rush", about: "Everybody plays the same hole at once, and the first one in gets the most points. The last hole counts double.", respawn: true, winsNeeded: 1, countdown: 9, resultsTime: 6, powerUps: true },
    tour: { name: "Grand Tour", about: "A long Rush: every hole of the course, or nine holes from everywhere in All Over the Place. The last hole counts triple.", respawn: true, winsNeeded: 1, countdown: 9, resultsTime: 6, powerUps: true, holes: 9, lastWorth: 3 },
    sabotage: { name: "Sabotage", about: "First everybody secretly puts something on the hole, like a fan or a windmill. Then all play it at once, and the fewest strokes wins. The last hole counts double.", respawn: true, winsNeeded: 1, countdown: 9, resultsTime: 6, count: "strokes", placeTime: 15, holeTime: 75, lastCall: 20, botCall: 10, look: 0, pause: 3.6 },
    oneball: { name: "One Ball", about: "Two of you on one ball: one aims, the other sets the power. When you have both let go it rolls, and then you swap. First in gets the most points.", respawn: true, winsNeeded: 1, countdown: 9, resultsTime: 6, teams: 6, maxTeams: 6, holeTime: 75 },
    jackpot: { name: "Jackpot", about: "One big field full of holes. Hard ones pay more, and a hole closes once a ball is in. Every score makes the jackpot bigger. Most points wins.", respawn: true, winsNeeded: 1, countdown: 9, resultsTime: 6, count: "cups", holes: 1, holeTime: 100, lastWorth: 1, pause: 3 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

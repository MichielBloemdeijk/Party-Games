import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  drive: { main: {} },
  items: { main: {} },
  view: { main: {} },
  bots: {
    easy: { name: "Easy", pace: 0.78, straight: 0.885, late: 0.2, drift: 0.9, snake: 0, precise: 0.35, boost: 0.15, items: 0.3, react: 0.6, slips: 6, spread: 1.2 },
    medium: { name: "Medium", pace: 0.92, straight: 0.96, late: 0.5, drift: 1, snake: 0.35, precise: 0.65, boost: 0.45, items: 0.6, react: 0.4, slips: 3, spread: 1.2 },
    hard: { name: "Hard", pace: 0.95, straight: 0.975, snake: 0.8, slips: 0.5 },
  },
  classes: {
    comet: { name: "Comet", team: "Nightshift Works", about: "Good at everything", charge: 1.03 },
    badger: { name: "Badger", team: "Mudlark & Sons", about: "Heavy, and the fastest on a straight", top: 1.028, accel: 0.935, grip: 0.977, weight: 1.35 },
    wasp: { name: "Wasp", team: "Honeycomb Racing", about: "Light, and it turns on a coin", top: 0.986, accel: 1.08, grip: 1.041, weight: 0.8 },
    otter: { name: "Otter", team: "Low Tide Club", about: "Fills its battery fastest", top: 0.995, charge: 1.12, grip: 1, accel: 1 },
  },
  skins: SKINS,
  // `bots` comes from measuring: tests/bots.test.ts says when a track is out of line.
  levels: {
    airport: { name: "Gate Crash", track: "airport", bots: 1.036 },
    siesta: { name: "Siesta", track: "siesta", bots: 1.036 },
    canyon: { name: "Red Canyon", track: "canyon", bots: 0.998 },
    harbour: { name: "Harbour Lights", track: "harbour", bots: 1.045 },
    snow: { name: "Frostbite Pass", track: "snow", bots: 1.04 },
    jungle: { name: "Jungle Temple", track: "jungle", bots: 1.038 },
    deep: { name: "Deep End", track: "deep", bots: 1.02 },
    volcano: { name: "Hot Lap", track: "volcano", bots: 1.014 },
    aisle: { name: "Aisle Be Back", track: "aisle", bots: 1.009 },
    house: { name: "House Party", track: "house", bots: 1.03 },
    bath: { name: "Bath Time", track: "bath", bots: 1.032 },
    nap: { name: "Nap Time", track: "nap", bots: 1.028 },
    funfair: { name: "Loop Island", track: "funfair", bots: 1.013 },
    popup: { name: "Pop-Up", track: "popup", bots: 1.004 },
    soup: { name: "Pea Soup", track: "soup", bots: 1.027 },
    moon: { name: "Fake Moon", track: "moon", bots: 1.031 },
  },
  modes: {
    grandprix: { name: "Grand Prix", about: "Four races on the four tracks of a cup. Most points wins it.", races: 4 },
    quick: { name: "Quick Race", about: "One race. First over the line wins.", races: 1 },
    double: { name: "Double Trouble", about: "One race. Carry one stronger item at a time. Boxes refill faster.", races: 1, double: true },
    pure: { name: "No Items", about: "Drift, boost and collect batteries. There are no item boxes.", races: 4, items: false },
    free: { name: "Free Driving", about: "No finish. Learn the tracks and hunt for the fastest lap.", winBy: "none", races: 1, items: true, countdown: 0 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

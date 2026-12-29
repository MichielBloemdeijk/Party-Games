import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  loot: {
    // For one person
    bag: { name: "Bag of cash", shape: "bag", value: 7, pace: 0.95, fragile: 0, loud: 0, lootColor: "#e2c691" },
    vase: { name: "Old vase", shape: "vase", value: 11, pace: 0.9, fragile: 0.5, loud: 6, lootColor: "#4f7fc4" },
    painting: { name: "Painting", shape: "painting", value: 12, long: 1.1, wide: 0.3, pace: 0.84, fragile: 0.25, loud: 3, lootColor: "#c99a3b" },
    clock: { name: "Alarm clocks", shape: "clock", value: 9, pace: 0.92, fragile: 0.2, loud: 7, lootColor: "#d8705a" },
    duck: { name: "Golden duck", shape: "duck", value: 17, pace: 0.7, fragile: 0, loud: 5, lootColor: "#ffc93c" },
    crown: { name: "Crown", shape: "crown", value: 24, pace: 0.92, fragile: 0.1, loud: 3, lootColor: "#ffd24a" },
    goose: { name: "Angry goose", shape: "goose", trick: "goose", value: 18, pace: 0.86, fragile: 0, loud: 5, lootColor: "#f4f1e8" },
    // For two or more
    piano: { name: "Piano", shape: "piano", trick: "piano", people: 2, value: 42, long: 1.9, wide: 1.4, pace: 0.66, fragile: 0.1, loud: 9, lootColor: "#9a4a35" },
    tank: { name: "Fish tank", shape: "tank", trick: "tank", people: 2, value: 40, long: 1.8, wide: 0.9, pace: 0.72, fragile: 0.18, loud: 6, lootColor: "#58c4e8" },
    chandelier: { name: "Chandelier", shape: "chandelier", people: 2, value: 38, long: 1.4, wide: 1.4, pace: 0.76, fragile: 0.26, loud: 7, lootColor: "#ffe9a8" },
    sofa: { name: "Sofa, with a guard asleep on it", shape: "sofa", trick: "sleeper", people: 2, value: 36, long: 2.1, wide: 1, pace: 0.74, fragile: 0.03, loud: 4, lootColor: "#b0475a" },
    cart: { name: "Tea trolley", shape: "cart", trick: "wheels", people: 2, value: 30, long: 1.5, wide: 0.9, pace: 0.95, fragile: 0.14, loud: 7, lootColor: "#c8ccd8" },
    safe: { name: "Safe", shape: "safe", people: 3, value: 66, long: 1.2, wide: 1.2, pace: 0.6, fragile: 0, loud: 8, lootColor: "#59647a" },
    statue: { name: "Statue of somebody important", shape: "statue", people: 3, value: 64, long: 1.3, wide: 1.1, pace: 0.62, fragile: 0.08, loud: 9, lootColor: "#dfe3ea" },
    bones: { name: "Old bones", shape: "bones", people: 3, value: 72, long: 3.1, wide: 0.9, pace: 0.72, fragile: 0.12, loud: 6, lootColor: "#efe4c6" },
    // One of these is in every building, and everybody wants it
    rex: { name: "The Big Dinosaur", shape: "rex", people: 2, value: 120, long: 2.3, wide: 1.2, pace: 0.62, fragile: 0.06, loud: 8, lootColor: "#f3e3bd" },
    grand: { name: "The Golden Piano", shape: "grand", trick: "piano", people: 2, value: 115, long: 1.9, wide: 1.4, pace: 0.6, fragile: 0.06, loud: 9, lootColor: "#ffc53a" },
    cake: { name: "The Wedding Cake", shape: "cake", people: 2, value: 110, long: 1.4, wide: 1.4, pace: 0.66, fragile: 0.12, loud: 4, lootColor: "#fff1ee" },
    gold: { name: "The Mountain of Gold", shape: "gold", people: 2, value: 130, long: 1.8, wide: 1.2, pace: 0.56, fragile: 0, loud: 8, lootColor: "#ffc62e" },
  },
  bots: {
    easy: { name: "Easy", reaction: 0.75, skill: 0.25 },
    medium: { name: "Medium" },
    hard: { name: "Hard", reaction: 0.22, skill: 0.95 },
  },
  classes: { thief: { name: "Thief", about: "Carries loot, opens locks and distracts guards." } },
  skins: SKINS,
  levels: {
    museum: { name: "The Museum", loot: "painting 4, vase 3, bag 2, crown 1, statue 2, bones 2, chandelier 1, cart 1", vault: "crown, duck", prize: "rex", cameras: 3, lasers: 3, wallColor: "#e6e0d2", floorColor: "#a98a63", rugColor: "#8a3a44" },
    villa: { name: "The Villa", loot: "painting 2, vase 3, bag 2, goose 2, piano 2, tank 2, sofa 1, chandelier 1", vault: "duck, bag, crown", prize: "grand", cameras: 2, locks: 0.3, wallColor: "#f0dcc0", floorColor: "#b97f4e", rugColor: "#2f6f6a", outColor: "#2f4a4a" },
    hotel: { name: "Grand Hotel", loot: "bag 3, vase 2, clock 2, cart 3, sofa 2, piano 1, chandelier 2, tank 1, goose 1", vault: "bag, bag, crown", prize: "cake", rooms: 11, locks: 0.45, cameras: 2, lasers: 1, wallColor: "#e8c9b0", floorColor: "#9c5a44", rugColor: "#b8873a", outColor: "#3a3558" },
    bank: { name: "The Bank", loot: "bag 5, duck 2, clock 1, painting 1, safe 3, cart 1, statue 1", vault: "duck, bag", prize: "gold", guarded: true, rooms: 8, locks: 0.5, guards: 2.5, cameras: 4, lasers: 3, wallColor: "#d2dae2", floorColor: "#8894a4", rugColor: "#3a5f8f", outColor: "#2e3a52" },
  },
  modes: {
    evening: { name: "Three Robberies", about: "Three buildings, and new crews every time. The scores add up. About 6 minutes." },
    job: { name: "One Robbery", about: "Two minutes to load up. Escape as a pair or fight for a seat in a larger crew.", heists: 1 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

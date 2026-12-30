import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  // The names are those of CELL in cave.ts.
  blocks: {
    dirt: { name: "Dirt", health: 2, blockColor: "#77696a" },
    stone: { name: "Stone", health: 3.5, stone: 3, blockColor: "#aeb6c6" },
    wood: { name: "Timber", health: 3, wood: 4, blockColor: "#c99a55" },
    iron: { name: "Iron", health: 5, iron: 3, blockColor: "#ff8648" },
    gem: { name: "Gems", health: 7, gem: 2, blockColor: "#4fe0d0" },
    chest: { name: "Treasure", health: 4, wood: 6, stone: 6, iron: 6, gem: 4, blockColor: "#ffd166" },
  },
  goods: {
    pick1: { name: "Pickaxe", kind: "pick", level: 1, power: 1 },
    pick2: { name: "Iron pickaxe", kind: "pick", level: 2, power: 1.6, wood: 6, stone: 8 },
    pick3: { name: "Gem pickaxe", kind: "pick", level: 3, power: 2.6, wood: 8, iron: 8, gem: 2 },
    sword1: { name: "Old sword", kind: "sword", level: 1, power: 15 },
    sword2: { name: "Iron sword", kind: "sword", level: 2, power: 18, wood: 4, iron: 8 },
    sword3: { name: "Gem sword", kind: "sword", level: 3, power: 22, iron: 10, gem: 4 },
    bow1: { name: "Short bow", kind: "bow", level: 1, power: 9, wood: 10 },
    bow2: { name: "Long bow", kind: "bow", level: 2, power: 15, wood: 14, iron: 6 },
    bow3: { name: "Gem bow", kind: "bow", level: 3, power: 20, wood: 16, gem: 4 },
    armour1: { name: "Stone armour", kind: "armour", level: 1, power: 0.1, stone: 16 },
    armour2: { name: "Iron armour", kind: "armour", level: 2, power: 0.18, stone: 8, iron: 12 },
    armour3: { name: "Gem armour", kind: "armour", level: 3, power: 0.26, iron: 12, gem: 5 },
    bomb: { name: "Bomb", kind: "bomb", power: 60, stone: 3, iron: 1 },
    peek: { name: "Peek over the wall", kind: "peek", power: 6, gem: 2 },
    barricade: { name: "Barricade", kind: "barricade", power: 36, wood: 1, stone: 1 },
    spikes: { name: "Spikes", kind: "spikes", power: 18, stone: 3 },
    turret: { name: "Turret", kind: "turret", power: 18, wood: 4, stone: 4, iron: 4 },
  },
  bots: {
    easy: { name: "Easy", reaction: 0.6, miss: 0.5, idle: 0.35, lead: 0, shop: 2.6, tactics: 0.3, tricks: 0.2 },
    medium: { name: "Medium" },
    hard: { name: "Hard", reaction: 0.15, miss: 0.1, idle: 0, lead: 0.9, shop: 0.9, tactics: 1, tricks: 1 },
  },
  classes: { dwarf: { name: "Dwarf", about: "Digs, forges, builds and fights." } },
  skins: SKINS,
  levels: {
    mountain: { name: "The Old Mountain" },
    lava: { name: "Lava Mountain", streams: 1, pools: 4, irons: 14, gems: 9, floorColor: "#3a3034", rockColor: "#6a5a60" },
    cavern: { name: "The Great Cavern", cavern: 0.6, irons: 14, gems: 9, caves: 0, floorColor: "#3a4148", rockColor: "#6b7a84" },
    honeycomb: { name: "The Honeycomb", honeycomb: 5, gems: 9, caves: 0, floorColor: "#4d3f2a", rockColor: "#93784c" },
  },
  modes: {
    clans: { name: "Clan War", about: "2 minutes to dig, forge and build. Then the wall falls. Destroy the other cores, and then the clans. First to 2 wins." },
    quick: { name: "Quick Raid", about: "One round, with 90 seconds to prepare.", prepare: 90, fight: 60, collapse: 60, winsNeeded: 1 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

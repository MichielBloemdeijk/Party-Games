import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

/**
 * The built-in content. Each entry lists only what differs from the defaults in spec.ts.
 * Adding a weapon, class, level or mode is one new entry here (or "Duplicate" in the admin console).
 */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  bots: { main: {} },

  weapons: {
    blaster: { name: "Blaster", knock: 2 },
    bomb: {
      name: "Bomb", kind: "lob", color: "#ff5d5d", damage: 20, knock: 4, fireRate: 0.25, magazine: 0, spread: 0,
      speed: 14, range: 10, blastRadius: 2.6, wallDamage: 200, tileHits: 2, tileSplash: 1,
    },
    minigun: { name: "Minigun", color: "#ffb703", damage: 1.5, knock: 0.45, fireRate: 14, magazine: 60, reload: 2.2, spread: 0.13, recoil: 0.08, range: 17 },
    sniper: { name: "Sniper", color: "#7dffea", damage: 18, knock: 3.8, recoil: 1.6, fireRate: 0.8, magazine: 4, reload: 2, spread: 0, speed: 60, range: 40, passWalls: true, wallDamage: 5 },
    shotgun: { name: "Shotgun", color: "#ff9f5a", damage: 3, knock: 0.7, recoil: 0.8, fireRate: 1.2, magazine: 4, reload: 1.6, pellets: 7, spread: 0.45, range: 8, speed: 30 },
    rocket: { name: "Rocket", color: "#ff7ad9", damage: 14, knock: 5, recoil: 0.8, fireRate: 1.2, magazine: 5, reload: 2.4, spread: 0, speed: 20, size: 1.8, blastRadius: 1.9, wallDamage: 8, tileHits: 2, tileSplash: 1 },
  },

  // Balanced with `npm run arena crumble`. Every class has its own strength: the gunner is hard to push, the sniper hits
  // hardest, the brawler rams, the demolisher breaks the floor, and the all-rounder has no weakness.
  classes: {
    allrounder: { name: "All-rounder" },
    gunner: { name: "Gunner", primary: "minigun", moveSpeed: 5.2, weight: 1.7 },
    sniper: { name: "Sniper", primary: "sniper", secondary: "", weight: 0.85, dashCooldown: 2.5 },
    brawler: { name: "Brawler", primary: "shotgun", secondary: "", moveSpeed: 6.6, dashKnock: 5, dashDamage: 15, dashCooldown: 1.4, dashTime: 0.24 },
    demolisher: { name: "Demolisher", primary: "rocket", moveSpeed: 5.5, weight: 1.2, barrierMax: 1 },
  },

  obstacles: {
    crate: { name: "Crate", symbol: "C" },
    barrel: { name: "Explosive barrel", symbol: "B", look: "barrel", color: "#e5484d", size: 0.62, height: 1.1, shotsToBreak: 4, dashesToBreak: 1, blocksBlasts: false, blastRadius: 2.4 },
    rock: { name: "Rock", symbol: "R", look: "rock", color: "#8b93a7", size: 0.95, height: 1.1, bombsToBreak: 2 },
    pillar: { name: "Pillar", symbol: "P", look: "pillar", color: "#d8d2c4", size: 0.9, height: 2, bombsToBreak: 0 },
    hedge: { name: "Hedge", symbol: "H", look: "hedge", color: "#4f9d5d", size: 0.92, height: 0.7, blocksShots: false, blocksBlasts: false },
  },

  skins: SKINS,
  levels: {
    disc: { name: "The Disc" },
    donut: { name: "Donut", centerHole: 3, floorColor: "#c79fd1" },
    petals: { name: "Petals", shape: "petals", rings: 9, floorColor: "#8fc8a1" },
    ruins: { name: "Ruins", rings: 9, randomHoles: 0.12, randomCracks: 0.3, seed: 7, floorColor: "#c8b38f" },
    duel: {
      name: "Two Islands", floorColor: "#c88f8f",
      map: [
        ". # # # . . . # # # .",
        "# # # # . . # # # # .",
        "# # # # # x # # # # #",
        "# # # # . . # # # # .",
        "# # # # # x # # # # #",
        "# # # # . . # # # # .",
        ". # # # . . . # # # .",
      ].join("\n"),
    },
    // # floor, C crate, B explosive barrel, R rock, P pillar, H hedge
    warehouse: {
      name: "Warehouse", floorColor: "#b9a98c", skyColor: "#1d1a22",
      map: [
        ". . . . . # # # # # # # # # . . . .",
        " . . . . # # # # # # # # # # . . . .",
        ". . . . # # # # # # # # # # # . . .",
        " . . . # # # C C # B C C # # # . . .",
        ". . . # # # # # # # # # # # # # . .",
        " . . # # # # # # # # # # # # # # . .",
        ". . # C # # C C # B # C C # # C # .",
        " . # # # # # # # # # # # # # # # # .",
        ". # # # # # # # # # # # # # # # # #",
        " . # # # # # # # # # # # # # # # # .",
        ". . # C # # C C # B # C C # # C # .",
        " . . # # # # # # # # # # # # # # . .",
        ". . . # # # # # # # # # # # # # . .",
        " . . . # # # C C # B C C # # # . . .",
        ". . . . # # # # # # # # # # # . . .",
        " . . . . # # # # # # # # # # . . . .",
        ". . . . . # # # # # # # # # . . . .",
      ].join("\n"),
    },
    stones: {
      name: "Stone Circle", floorColor: "#9db58a", skyColor: "#16201f",
      map: [
        ". . . . . # # # # # # # # # . . . .",
        " . . . . # # # # # # # # # # . . . .",
        ". . . . # # # # # R # # # # # . . .",
        " . . . # # # # # # # # # # # # . . .",
        ". . . # # # # P # # # P # # # # . .",
        " . . # # R # # # # # # # # R # # . .",
        ". . # # # # # # # C # # # # # # # .",
        " . # # # # # # C # # C # # # # # # .",
        ". # # # # P # # # R # # # P # # # #",
        " . # # # # # # C # # C # # # # # # .",
        ". . # # # # # # # C # # # # # # # .",
        " . . # # R # # # # # # # # R # # . .",
        ". . . # # # # P # # # P # # # # . .",
        " . . . # # # # # # # # # # # # . . .",
        ". . . . # # # # # R # # # # # . . .",
        " . . . . # # # # # # # # # # . . . .",
        ". . . . . # # # # # # # # # . . . .",
      ].join("\n"),
    },
    rooms: {
      name: "Six Rooms", floorColor: "#a9a2c9", skyColor: "#171628",
      map: [
        " . . . . . # # # # # # # # # # . . . . .",
        ". . . . . # P # # # # # # # P # . . . .",
        " . . . . # # C # # # # # # C # # . . . .",
        ". . . . # # # # # # # # # # # # # . . .",
        " . . . # # # # C # # # # C # # # # . . .",
        ". . . # # # # # C # # # C # # # # # . .",
        " . . # # # # # # P # # P # # # # # # . .",
        ". . # # # # # # # # # # # # # # # # # .",
        " . # # # # # # # # # # # # # # # # # # .",
        ". # P C # C C P # # # # # P C C # C P #",
        " . # # # # # # # # # # # # # # # # # # .",
        ". . # # # # # # # # # # # # # # # # # .",
        " . . # # # # # # P # # P # # # # # # . .",
        ". . . # # # # # C # # # C # # # # # . .",
        " . . . # # # # C # # # # C # # # # . . .",
        ". . . . # # # # # # # # # # # # # . . .",
        " . . . . # # C # # # # # # C # # . . . .",
        ". . . . . # P # # # # # # # P # . . . .",
        " . . . . . # # # # # # # # # # . . . . .",
      ].join("\n"),
    },
    barrels: {
      name: "Barrel Yard", floorColor: "#c79a7a", skyColor: "#211619",
      map: [
        ". . . . . # # # # # # # # # . . . .",
        " . . . . # # # # # # # # # # . . . .",
        ". . . . # # B # # B # # B # # . . .",
        " . . . # # # C # # # # C # # # . . .",
        ". . . # # # # # # # # # # # # # . .",
        " . . # # B # # C # # C # # B # # . .",
        ". . # # # # # # # # # # # # # # # .",
        " . # # # # # # # # # # # # # # # # .",
        ". # # B C # C # # B # # C # C B # #",
        " . # # # # # # # # # # # # # # # # .",
        ". . # # # # # # # # # # # # # # # .",
        " . . # # B # # C # # C # # B # # . .",
        ". . . # # # # # # # # # # # # # . .",
        " . . . # # # C # # # # C # # # . . .",
        ". . . . # # B # # B # # B # # . . .",
        " . . . . # # # # # # # # # # . . . .",
        ". . . . . # # # # # # # # # . . . .",
      ].join("\n"),
    },
    garden: {
      name: "Garden", floorColor: "#a8cf8e", skyColor: "#132026",
      map: [
        " . . . . . # # # # # # # # # # . . . . .",
        ". . . . . # # # # # # # # # # # . . . .",
        " . . . . # # # # # # # # # # # # . . . .",
        ". . . . # # # R # H H H # R # # # . . .",
        " . . . # # # # # # # # # # # # # # . . .",
        ". . . # # # H # # # # # # # H # # # . .",
        " . . # # # H # # # H H # # # H # # # . .",
        ". . # # # H # # H # # # H # # H # # # .",
        " . # # # # # # H # # # # H # # # # # # .",
        ". # # # R # # # # # # # # # # # R # # #",
        " . # # # # # # H # # # # H # # # # # # .",
        ". . # # # H # # H # # # H # # H # # # .",
        " . . # # # H # # # H H # # # H # # # . .",
        ". . . # # # H # # # # # # # H # # # . .",
        " . . . # # # # # # # # # # # # # # . . .",
        ". . . . # # # R # H H H # R # # # . . .",
        " . . . . # # # # # # # # # # # # . . . .",
        ". . . . . # # # # # # # # # # # . . . .",
        " . . . . . # # # # # # # # # # . . . . .",
      ].join("\n"),
    },
  },

  modes: {
    practice: { name: "Practice", respawn: true, winBy: "none", tileRegrow: 6, obstacleRegrow: 10, crumbleAfter: 0, countdown: 0 },
    laststanding: { name: "Last One Standing" },
    korace: { name: "KO Race", respawn: true, winBy: "kos", timeLimit: 180, tileRegrow: 10, obstacleRegrow: 20, crumbleAfter: 0, winsNeeded: 1 },
    teamstanding: { name: "Team Last Standing", teams: 2 },
    teamkorace: { name: "Team KO Race", teams: 2, respawn: true, winBy: "kos", koTarget: 20, timeLimit: 240, tileRegrow: 10, obstacleRegrow: 20, crumbleAfter: 0, winsNeeded: 1 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

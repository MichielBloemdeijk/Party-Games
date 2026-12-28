import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

const map = (...rows: string[]) => rows.join("\n");

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  streaks: { main: {} },
  bots: {
    easy: { name: "Easy", aimError: 0.055, reaction: 0.8, tracking: 0.32, turnSpeed: 4, lead: 0.3, awareness: 0.3, memory: 4, careful: 0.2, dodge: 0.3, abilityRate: 0.25, grenades: 0.15 },
    medium: { name: "Medium", aimError: 0.027, reaction: 0.42, tracking: 0.23, turnSpeed: 7, lead: 0.75, awareness: 0.7, memory: 6, careful: 0.6, dodge: 0.7, abilityRate: 0.6, grenades: 0.5 },
    hard: { name: "Hard" },
  },

  weapons: {
    marker: { name: "Marker", damage: 13, fireRate: 5.5, oneHitRate: 0.7, speed: 50 },
    grenade: { name: "Grenade", kind: "lob", color: "#ff5d5d", damage: 56, knock: 1.5, fireRate: 0.2, magazine: 0, spread: 0, speed: 16, drop: 20, blastRadius: 4.1, fuse: 1.2, wallDamage: 200 },
    sprayer: { name: "Sprayer", color: "#ffb703", damage: 8.4, knock: 0.06, fireRate: 12, oneHitRate: 0.7, magazine: 60, reload: 2.3, spread: 0.034, speed: 40, range: 45, zoom: 1.3 },
    longshot: { name: "Longshot", color: "#7dffea", damage: 50, knock: 0.6, fireRate: 1.1, oneHitRate: 2.2, magazine: 5, reload: 2.6, spread: 0, speed: 125, range: 120, drop: 3, zoom: 3 },
    scatter: { name: "Scatter", color: "#ff9f5a", damage: 4.6, knock: 0.2, fireRate: 1.2, magazine: 6, reload: 1.8, pellets: 9, spread: 0.065, speed: 40, range: 18, zoom: 1.2 },
    launcher: { name: "Balloon launcher", color: "#ff7ad9", damage: 44.5, knock: 1.4, fireRate: 1.35, magazine: 4, reload: 1.8, spread: 0, speed: 36, drop: 10, size: 2.2, blastRadius: 3.3, wallDamage: 20 },
    // For kill streaks. They stop working without these names.
    sentry: { name: "Sentry gun", color: "#9ad1ff", damage: 8.8, knock: 0.05, fireRate: 5, magazine: 0, spread: 0.035, speed: 44, range: 40 },
    strike: { name: "Airstrike balloon", color: "#ff5d5d", damage: 170, knock: 1.5, magazine: 0, spread: 0, speed: 22, range: 40, drop: 14, size: 3.5, blastRadius: 3, wallDamage: 100 },
    rain: { name: "Paint rain", color: "#7dffea", damage: 45, knock: 0.3, magazine: 0, spread: 0, speed: 22, range: 40, drop: 10, size: 2, blastRadius: 1.5, wallDamage: 10 },
  },

  classes: {
    allrounder: { name: "All-rounder" },
    gunner: { name: "Gunner", primary: "sprayer", moveSpeed: 5.6, health: 1.3 },
    sniper: { name: "Sniper", primary: "longshot", secondary: "", health: 0.85, dashCooldown: 2.5 },
    runner: { name: "Runner", primary: "scatter", secondary: "", moveSpeed: 7.3, jumpSpeed: 9.6, dashCooldown: 1.3, dashDamage: 31 },
    demolisher: { name: "Demolisher", primary: "launcher", moveSpeed: 6.2, barrierMax: 1 },
  },

  skins: SKINS,

  levels: {
    towers: {
      name: "Twin Towers", place: "harbour", floorColor: "#7f8099", blockColor: "#b8503c", accentColor: "#f2b632", skyColor: "#f0b48e",
      map: map(
        "........................",
        ".AAAA....x....o..O.>>22.",
        ".AAAA..#.......1...>>22.",
        ".......W.W....11.....==.",
        "..o......1..O.....#..==.",
        "......................==",
        "..11..>>22====2....o..==",
        "..11....22....2.....1.22",
      ),
    },
    castle: {
      name: "The Keep", place: "factory", floorColor: "#d2b898", blockColor: "#ecdfc8", accentColor: "#c4664c", skyColor: "#f5c58e",
      map: map(
        "........................",
        ".AA...o...#..x...O.1....",
        ".AA...#..11.....W...#...",
        ".AA..x......vvv.....o.O.",
        ".AA......2==222==2......",
        "...11....2..222..2..11..",
        ".......>>2..333..2......",
        "..o......=..333..=...x..",
      ),
    },
    speedball: {
      name: "Speedball", place: "skatepark", floorColor: "#d8d2ce", blockColor: "#5a97dc", accentColor: "#ff9a5a",
      map: map(
        "....................",
        ".A...O...x...#...o..",
        ".A......#..O.#....1.",
        ".A..#...#..1.....O..",
        ".A..#..x.....O..x...",
        ".A..O.....##....o.#.",
      ),
    },
    heights: {
      name: "High Ground", place: "roofs", floorColor: "#7c72a6", blockColor: "#d8c6ea", accentColor: "#40c9a2", skyColor: "#b9a5ff",
      map: map(
        "......................",
        ".AAA..>1111>>33....x..",
        ".AAA..>1111>>33..O....",
        ".....#.1..1..==..O....",
        "..x.......O..==.......",
        "..O..1.......33<<11<..",
        "..o......W.W.33<<11<..",
      ),
    },
    // Bigger fields for slower games. One side is close and full of cover, the other is open with long lines of sight.
    town: {
      name: "Old Town", place: "village", floorColor: "#94b35a", blockColor: "#e3cdb0", accentColor: "#a8503c", skyColor: "#9cc3e6",
      map: map(
        ".....................H..............",
        "....##W#...##WW##...................",
        "....#..W...#....#....H..........T...",
        ".H..W..#...W........................",
        ".H..#......#.11.#....H....x.........",
        ".H..#W##....#W###...................",
        ".................o..H.......T.......",
        "..x....o...HHH..........o......HH...",
        ".......1.........2==2<<.............",
        ".AA...11....x....W==..............T.",
        ".AA..............2==2...1....x......",
        ".AA..H....##W............11.........",
        ".AA..H....#..#..o...............HH..",
        ".AA.......W............O............",
      ),
    },
    woods: {
      name: "Pine Hill", place: "forest", floorColor: "#86ab52", blockColor: "#a9aeb3", accentColor: "#8a6b48", skyColor: "#a9c9d8",
      map: map(
        "....T..T....T....T......................",
        "..T....T..T....T...T....................",
        ".....T....T.T......T..........HH........",
        ".AA..T..T......T..T.....................",
        ".AA....T...T.....x.T.........o......T...",
        ".AA..T..T....T..T.......................",
        ".AA...x....T....T...T.....11..........x.",
        "....T..T..T...T..T....................T.",
        "..T....T.....T....T.........HH..........",
        ".....T.....HH.....1111..................",
        "....1..T...H....>>2222<<.........1......",
        "..T....T..T.......2332..................",
        ".....x....T..T....2332..T.....x.....T...",
      ),
    },
  },

  modes: {
    splatrace: { name: "Splat Race", respawn: true, streaks: true, winBy: "kos", koTarget: 20, timeLimit: 300, resultsTime: 5, winsNeeded: 1 },
    practice: { name: "Practice", respawn: true, streaks: true, winBy: "none", countdown: 0 },
    teamsplat: { name: "Team Splat Race", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 40, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    elimination: { name: "Last One Standing", timeLimit: 150 },
    teamelimination: { name: "Team Elimination", teams: 2, timeLimit: 150 },
    onehit: { name: "One Hit, You're Out", teams: 2, timeLimit: 120, oneHit: true },
    realistic: { name: "Realistic", respawn: true, streaks: true, respawnDelay: 5, oneHit: true, winBy: "kos", koTarget: 20, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    teamrealistic: { name: "Team Realistic", teams: 2, respawn: true, streaks: true, respawnDelay: 5, oneHit: true, winBy: "kos", koTarget: 40, timeLimit: 480, resultsTime: 5, winsNeeded: 1 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

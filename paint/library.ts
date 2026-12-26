import { LIBRARY as CRUMBLE } from "../shared/content/library.ts";
import { createStore } from "../shared/content/make.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

const map = (...rows: string[]) => rows.join("\n");

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  bots: {
    easy: { name: "Easy", aimError: 0.15, reaction: 0.5, turnSpeed: 3, aggression: 0.25, abilityRate: 0.12, noticeTime: 0.9, lead: 0.2, dodge: 0.3 },
    medium: { name: "Medium", aimError: 0.09, reaction: 0.35, turnSpeed: 5, aggression: 0.45, abilityRate: 0.3, noticeTime: 0.4, lead: 0.6, dodge: 0.7 },
    hard: { name: "Hard" },
  },

  weapons: {
    marker: { name: "Marker" },
    grenade: { name: "Grenade", kind: "lob", color: "#ff5d5d", damage: 90, knock: 1.5, fireRate: 0.2, magazine: 0, spread: 0, speed: 16, drop: 20, blastRadius: 3.6, wallDamage: 200 },
    sprayer: { name: "Sprayer", color: "#ffb703", damage: 11, knock: 0.06, fireRate: 14, magazine: 60, reload: 2.3, spread: 0.055, speed: 40, range: 45 },
    longshot: { name: "Longshot", color: "#7dffea", damage: 75, knock: 0.6, fireRate: 0.9, magazine: 5, reload: 2, spread: 0, speed: 110, range: 120, drop: 3, zoom: 3 },
    scatter: { name: "Scatter", color: "#ff9f5a", damage: 13, knock: 0.2, fireRate: 1.3, magazine: 6, reload: 1.8, pellets: 9, spread: 0.13, speed: 40, range: 16 },
    launcher: { name: "Balloon launcher", color: "#ff7ad9", damage: 70, knock: 1.4, fireRate: 0.9, magazine: 4, reload: 2.4, spread: 0, speed: 24, drop: 10, size: 2.2, blastRadius: 2.6, wallDamage: 20 },
  },

  classes: {
    allrounder: { name: "All-rounder" },
    gunner: { name: "Gunner", primary: "sprayer", moveSpeed: 5.6, health: 1.25 },
    sniper: { name: "Sniper", primary: "longshot", secondary: "", health: 0.85, dashCooldown: 2.5 },
    runner: { name: "Runner", primary: "scatter", secondary: "", moveSpeed: 7.6, jumpSpeed: 9.6, dashCooldown: 1.6, dashDamage: 35 },
    demolisher: { name: "Demolisher", primary: "launcher", moveSpeed: 6, barrierMax: 1 },
  },

  skins: CRUMBLE.skins,

  levels: {
    towers: {
      name: "Twin Towers",
      map: map(
        "........................",
        ".AAAA....x....o....>>22.",
        ".AAAA..........1...>>22.",
        ".......W.W....11.....==.",
        "..o......1...........==.",
        "......................==",
        "..11..>>22====2....o..==",
        "..11....22....2.....1.22",
      ),
    },
    castle: {
      name: "The Keep", floorColor: "#c9a86a", blockColor: "#d8c7a8", accentColor: "#c8553d", skyColor: "#f5c58e",
      map: map(
        "........................",
        ".AA...o......x.....1....",
        ".AA......11.....W.......",
        ".AA..x......vvv.....o...",
        ".AA......2==222==2......",
        "...11....2..222..2..11..",
        ".......>>2..333..2......",
        "..o......=..333..=...x..",
      ),
    },
    speedball: {
      name: "Speedball", floorColor: "#5fa55a", blockColor: "#3f7de0", accentColor: "#ffd23f",
      map: map(
        "....................",
        ".A...o...x...1...o..",
        ".A......O..o......1.",
        ".A..1......1..O.....",
        ".A.....x........x...",
        ".A..O.....11.o......",
      ),
    },
    heights: {
      name: "High Ground", floorColor: "#8c7bb5", blockColor: "#f3e9ff", accentColor: "#40c9a2", skyColor: "#b9a5ff",
      map: map(
        "......................",
        ".AAA..>1111>>33....x..",
        ".AAA..>1111>>33.......",
        ".......1..1..==..o....",
        "..x.......o..==.......",
        ".....1.......33<<11<..",
        "..o......W.W.33<<11<..",
      ),
    },
  },

  modes: {
    practice: { name: "Practice", respawn: true, winBy: "none", countdown: 0 },
    splatrace: { name: "Splat Race", respawn: true, winBy: "kos", timeLimit: 300, winsNeeded: 1 },
    teamsplat: { name: "Team Splat Race", teams: 2, respawn: true, winBy: "kos", koTarget: 30, timeLimit: 360, winsNeeded: 1 },
    elimination: { name: "Last One Standing", timeLimit: 150 },
    teamelimination: { name: "Team Elimination", teams: 2, timeLimit: 150 },
    onehit: { name: "One Hit, You're Out", teams: 2, timeLimit: 120, oneHit: true },
    realistic: { name: "Realistic", respawn: true, respawnDelay: 5, oneHit: true, winBy: "kos", koTarget: 15, timeLimit: 480, winsNeeded: 1 },
    teamrealistic: { name: "Team Realistic", teams: 2, respawn: true, respawnDelay: 5, oneHit: true, winBy: "kos", koTarget: 30, timeLimit: 480, winsNeeded: 1 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

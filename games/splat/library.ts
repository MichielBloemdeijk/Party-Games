import { SKINS } from "../../core/shared/common.ts";
import { createStore } from "../../core/shared/store.ts";
import { SINGLES, SPEC, type Content, type Entry, type Group } from "./spec.ts";

const map = (...rows: string[]) => rows.join("\n");

/** In Gun Game the gun is all you have, besides a dash that sets somebody back. */
const LADDER = { secondary: "", barrierMax: 0, dashDamage: 100, dashCooldown: 4 };

/** The built-in content. Each entry lists only what differs from the defaults in spec.ts. */
export const LIBRARY: { [G in Group]: Record<string, Partial<Entry<G>>> } = {
  world: { main: {} },
  view: { main: {} },
  streaks: { main: {} },
  goals: { main: {} },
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
    // For the modes in which everybody has the same.
    pistol: { name: "Squirt pistol", color: "#8ecdf5", damage: 21, fireRate: 4.2, magazine: 10, reload: 1.1, spread: 0.01, speed: 46, range: 45, zoom: 1.3 },
    needler: { name: "Needler", color: "#c9a7ff", damage: 7.4, knock: 0.05, fireRate: 14, oneHitRate: 0.6, magazine: 32, reload: 1.5, spread: 0.02, speed: 62, range: 55, size: 0.7, zoom: 1.4 },
    hose: { name: "Fire hose", color: "#ff5d5d", damage: 5.4, knock: 0.12, fireRate: 20, oneHitRate: 0.5, magazine: 120, reload: 3, spread: 0.05, speed: 32, range: 26, drop: 12, size: 1.2, zoom: 1.2 },
    blunderbuss: { name: "Blunderbuss", color: "#d9a441", damage: 7, knock: 0.35, fireRate: 1.6, magazine: 2, reload: 1.5, pellets: 14, spread: 0.1, speed: 36, range: 14, zoom: 1.1 },
    bow: { name: "Brush bow", color: "#8bc34a", look: "bow", damage: 150, knock: 0.6, fireRate: 0.95, magazine: 0, spread: 0, speed: 58, range: 90, drop: 11, size: 1.2, zoom: 1.7 },
    paintcan: { name: "Paint can", color: "#40c9a2", look: "can", damage: 150, knock: 1.5, fireRate: 0.8, magazine: 0, spread: 0, speed: 24, range: 40, drop: 15, size: 3.4, wallDamage: 30, zoom: 1.2 },
    canthrow: { name: "Paint can", color: "#40c9a2", look: "can", damage: 150, knock: 1.5, fireRate: 0.2, magazine: 0, spread: 0, speed: 24, range: 40, drop: 15, size: 3.4, wallDamage: 30 },
    brush: { name: "Big brush", color: "#ff7ad9", look: "brush", damage: 150, knock: 1, fireRate: 1.8, magazine: 0, spread: 0, speed: 30, range: 2.6, drop: 0, size: 3, wallDamage: 60, zoom: 1.1 },
    lastball: { name: "One-shot marker", color: "#ffd166", damage: 400, knock: 0.6, fireRate: 2.5, magazine: 1, reload: 1, spread: 0, speed: 80, range: 100, drop: 4, zoom: 1.6 },
    roller: { name: "Paint roller", color: "#8bc34a", look: "roller", damage: 400, knock: 1, fireRate: 1.6, magazine: 0, spread: 0, speed: 30, range: 2.3, drop: 0, size: 3.4, wallDamage: 200, zoom: 1.1 },
    // For kill streaks. They stop working without these names.
    sentry: { name: "Sentry gun", color: "#9ad1ff", damage: 8.8, knock: 0.05, fireRate: 5, magazine: 0, spread: 0.035, speed: 44, range: 40 },
    strike: { name: "Airstrike balloon", color: "#ff5d5d", damage: 170, knock: 1.5, magazine: 0, spread: 0, speed: 22, range: 40, drop: 14, size: 3.5, blastRadius: 3, wallDamage: 100 },
    missile: { name: "Missile", color: "#ffb03a", damage: 210, knock: 3, magazine: 0, spread: 0, drop: 0, size: 3, blastRadius: 5.5, wallDamage: 200 },
    heli: { name: "Heli gun", color: "#9ad1ff", damage: 26, knock: 0.05, fireRate: 10, magazine: 0, spread: 0.03, speed: 110, range: 70, drop: 2, zoom: 1.6, wallDamage: 4 },
    rain: { name: "Paint rain", color: "#7dffea", damage: 45, knock: 0.3, magazine: 0, spread: 0, speed: 22, range: 40, drop: 10, size: 2, blastRadius: 1.5, wallDamage: 10 },
  },

  classes: {
    allrounder: { name: "All-rounder" },
    gunner: { name: "Gunner", primary: "sprayer", moveSpeed: 5.6, health: 1.3 },
    sniper: { name: "Sniper", primary: "longshot", secondary: "", health: 0.85, dashCooldown: 2.5 },
    runner: { name: "Runner", primary: "scatter", secondary: "", moveSpeed: 7.3, jumpSpeed: 9.6, dashCooldown: 1.3, dashDamage: 31 },
    demolisher: { name: "Demolisher", primary: "launcher", moveSpeed: 6.2, barrierMax: 1 },
  },

  // What everybody gets in some modes, instead of a class. Those with a step are the guns of Gun Game, in that order.
  kits: {
    pistol: { name: "Squirt pistol", primary: "pistol", step: 1, ...LADDER },
    marker: { name: "Marker", primary: "marker", step: 2, ...LADDER },
    needler: { name: "Needler", primary: "needler", step: 3, ...LADDER },
    sprayer: { name: "Sprayer", primary: "sprayer", step: 4, ...LADDER },
    scatter: { name: "Scatter", primary: "scatter", step: 5, ...LADDER },
    hose: { name: "Fire hose", primary: "hose", step: 6, ...LADDER },
    blunderbuss: { name: "Blunderbuss", primary: "blunderbuss", step: 7, ...LADDER },
    launcher: { name: "Balloon launcher", primary: "launcher", step: 8, ...LADDER },
    longshot: { name: "Longshot", primary: "longshot", step: 9, ...LADDER },
    bow: { name: "Brush bow", primary: "bow", step: 10, ...LADDER },
    paintcan: { name: "Paint can", primary: "paintcan", step: 11, ...LADDER },
    brush: { name: "Big brush", primary: "brush", step: 12, ...LADDER, moveSpeed: 7.4 },
    sticks: { name: "Sticks and Cans", primary: "bow", secondary: "canthrow", barrierMax: 0, dashDamage: 100, dashCooldown: 4 },
    lastball: { name: "One Ball Left", primary: "lastball", secondary: "", barrierMax: 0, dashDamage: 200, dashCooldown: 4, refill: false },
    // Whoever is infected gets this one, by this name.
    infected: { name: "Infected", primary: "roller", secondary: "", health: 0.5, moveSpeed: 7, jumpSpeed: 9.6, barrierMax: 0, dashDamage: 200, dashCooldown: 5 },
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
    // Small and full of corners, for the modes with one gun for everybody.
    dock: {
      name: "Little Dock", place: "harbour", floorColor: "#8a8f9c", blockColor: "#3f7fa8", accentColor: "#f2b632", skyColor: "#a9d3e8",
      map: map(
        "..................",
        ".A...##......##.o.",
        ".A...##..x...##...",
        ".A...........##.1.",
        "....o..##.........",
        "..##...##...o..##.",
        "..##..........O##.",
        ".......x.##.......",
      ),
    },
    // Three lanes with a room in two of them, for flags and checkpoints.
    works: {
      name: "Paint Works", place: "factory", floorColor: "#b9b3a6", blockColor: "#6f8f9e", accentColor: "#ff9a5a", skyColor: "#e8c9a0",
      map: map(
        "............................",
        ".AA...x...##W####......o....",
        ".AA..F....#....P.#...1......",
        ".AA.......W......W...11..x..",
        ".AA..##...#......#..........",
        "..o..##...##..####...>>22...",
        ".......................22...",
        ".x......o......H.......==...",
        ".>>22....##......#.....==..o",
      ),
    },
    // For fifty.
    paintburg: {
      name: "Paintburg", place: "village", floorColor: "#8fb05c", blockColor: "#e9d3ae", accentColor: "#4f7ca8", skyColor: "#a3cfee",
      map: map(
        "........................................................",
        "...T................####W###...T....................T...",
        "........###W#W##....#......#.......##WW###...T..........",
        "........#......#....W......#.....11#.....#..............",
        "........W......W....#..#####.....11W..P..W.......HH.....",
        "........#......#.........................#..............",
        "...T....##..####.....HH..####......#.....#..............",
        "....................o....#..W......###.W##....T.........",
        "..................................................##W#..",
        "..HH....T.......P........#..#.......HHH...........#..#..",
        ".........................##W#.T..o........x.......#.....",
        ".............x....................................####..",
        ".....H............###W##...T.................11.........",
        ".AAA.H............#....#.....>>22.....#W###..11....T....",
        ".AAA.H.................W.....>>22.....#...#.............",
        ".AAA......##W#....#....#.......22.........W.............",
        ".AAA......#..#....##.###.......==.....#...#.....HHH.....",
        ".AAA.o..x.W....................==.....###.#.............",
        ".AAA......#..#..........x......22.............x.........",
        ".AAA.H....#.##.......o.........22<<..HH...........##....",
        ".AAA.H..........HHH.......O.......O........T......W.....",
        ".AAA....................11...............o..............",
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
    gungame: { name: "Gun Game", about: "Every splat gives you the next gun. Whoever has been through all of them wins.", goal: "ladder", kit: "pistol", respawn: true, winBy: "kos", koTarget: 12, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    sticks: { name: "Sticks and Cans", about: "A bow, and a can to throw. The can takes all points from whoever it hits.", goal: "sticks", kit: "sticks", respawn: true, winBy: "kos", koTarget: 15, timeLimit: 300, resultsTime: 5, winsNeeded: 1 },
    lastball: { name: "One Ball Left", about: "One ball and three lives. Every splat gives you one more ball.", goal: "lastball", kit: "lastball", respawn: true, winBy: "last", timeLimit: 240, resultsTime: 5, winsNeeded: 1 },
    infected: { name: "Infected", about: "Somebody turns, and whoever they catch joins them. Stay clean until the end.", goal: "infected", teams: 2, respawn: true, respawnDelay: 4, winBy: "kos", koTarget: 1000, timeLimit: 100, resultsTime: 6, winsNeeded: 1 },
    checkpoints: { name: "Checkpoints", about: "Two teams. Stand on a checkpoint to paint it, and it gives your team points.", goal: "zones", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 100, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    hotspot: { name: "Hot Spot", about: "Two teams and one place that counts. It moves all the time.", goal: "hill", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 90, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    flags: { name: "Capture the Flag", about: "Two teams. Get their flag and bring it to yours.", goal: "flags", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 3, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    tags: { name: "Splat Confirmed", about: "Two teams. A splat only counts when you pick up the blot they leave.", goal: "tags", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 40, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    battle: { name: "Big Battle", about: "Two teams of 25 on a big field, with bots for whoever is missing. Take the checkpoints and don't run out of tickets.", goal: "battle", teams: 2, zones: 5, fill: 50, level: "paintburg", respawn: true, respawnDelay: 4, streaks: true, winBy: "kos", koTarget: 400, timeLimit: 900, resultsTime: 8, winsNeeded: 1 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

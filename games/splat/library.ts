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
  abilities: { main: {} },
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
    heli: { name: "Heli gun", color: "#9ad1ff", damage: 22, knock: 0.05, fireRate: 10, magazine: 0, spread: 0.03, speed: 110, range: 70, drop: 2, zoom: 1.6, wallDamage: 4 },
    duck: { name: "Rubber Duck", color: "#ffd23f", damage: 95, knock: 2.5, magazine: 0, spread: 0, blastRadius: 3, wallDamage: 100 },
    boulder: { name: "Giant Paintball", color: "#ff9a5a", damage: 90, knock: 2, magazine: 0, spread: 0, blastRadius: 2.6, wallDamage: 200 },
    potato: { name: "Hot Potato", color: "#ff7b3a", damage: 70, knock: 2, magazine: 0, spread: 0, blastRadius: 3, wallDamage: 100 },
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
    // A fort: four gates into the yard, and a wall that you can walk on all around.
    castle: {
      name: "The Keep", place: "forest", floorColor: "#8fae5c", blockColor: "#b3ada2", accentColor: "#8a6b48", skyColor: "#b4cfe0",
      map: map(
        "T........5444......T.......T",
        ".AA..T...444o....T....SSS...",
        ".AA...F..44......x....SSS...",
        ".AA..H.............11......T",
        ".AA..H..T....vv...T..1..H...",
        ".AA..........vv.........H...",
        "...T....22==22232222.....o..",
        "..o.....3........^.2.......4",
        "...#....2...x....^.2....4444",
        "44.#....=......H...2.....444",
        "444.....=..##......3........",
        "44......3..1.......2...T....",
      ),
    },
    // One of the two basic ones: small, flat and open to everybody.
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
    // No walls at all: trunks, a hill, and a lot of green.
    woods: {
      name: "Pine Hill", place: "forest", floorColor: "#86ab52", blockColor: "#a9aeb3", accentColor: "#8a6b48", skyColor: "#a9c9d8",
      map: map(
        "...T..T....T....T..T.....T..T...T.T...",
        "..T...T..T....T...T..........T....SSS.",
        "....T....T.T......T....T.....HH...SSS.",
        ".AA.T..T......T..T.........T......T...",
        ".AA...T...T.....x.T....T....o......T..",
        ".AAFT..T....T..T.....T........T.......",
        ".AA..x....T....T...T.....11...T.......",
        "...T..T..T...T..T........T........T...",
        "..T...T.....T....T.....T...HH....T....",
        "....T.....HH..T..1111.....T.......HHH.",
        "...1..T...H....>>2322<<.T.......1..T..",
        "..T...T..T....TT.2332..TT..T..T.......",
        "....x....T..T..T.2332.T......x.....T..",
      ),
    },
    // The other basic one: small and full of corners, for the modes with one gun for everybody.
    dock: {
      name: "Little Dock", place: "harbour", floorColor: "#8a8f9c", blockColor: "#3f7fa8", accentColor: "#f2b632", skyColor: "#a9d3e8",
      map: map(
        "..................",
        ".A...##......##.o.",
        ".A...##..x...##...",
        ".A...........##.1.",
        ".A..o..##.........",
        "..##...##...o..##.",
        "..##..........O##.",
        ".......x.##.......",
      ),
    },
    // Rows of containers that lie like bricks, so no line of sight is long. Some can be climbed.
    yard: {
      name: "Container Yard", place: "harbour", floorColor: "#8d8d9a", blockColor: "#2f8f8a", accentColor: "#ff9a5a", skyColor: "#f2c39a",
      map: map(
        "......####........####..........",
        ".AA...####....x...####......SSS.",
        ".AA.x.####..P.....####..o...SSS.",
        ".AA...F...123==22<<.....221.....",
        ".AA..o.....22==23..##..122..####",
        ".AA..##..1.........##.......####",
        ".....##..22.....o..##.P.##..x...",
        "..x......22==32.........##......",
        ".........32==221..1##...##..1...",
        "####..........x....##.......##..",
        "####.....o......>>2322==2...##..",
        ".........x..##....2232==21..o...",
      ),
    },
    // A house with rooms, doors on all sides, an open yard inside and a roof to walk on.
    lodge: {
      name: "The Lodge", place: "forest", floorColor: "#86ab52", blockColor: "#b3ada2", accentColor: "#8a6b48", skyColor: "#a9c9d8",
      map: map(
        "..........T.........v........",
        ".AA...o...H....x....v.....SSS",
        ".AA.................v.....SSS",
        ".AAF.wwWwdwwwWWwwdwwWwwww..x.",
        ".AA..w,,,3,w3,,,,,w,,,3,w....",
        ".....W,x,,,d,,,,3,w,,P,,d..T.",
        "...>>w,,,o,w,,oo,,d,,,x,w....",
        "..x..wwdwwwwwwdwwwwwwdwww....",
        "THH..w,,3,,d....^.W,,,,3w.H..",
        ".....d,,,,,w..x.^.w,x,,,W.H.P",
        "..HH.wwdwwww......d,,,,ow....",
      ),
    },
    // Close quarters: thin walls, doors and corners, and nowhere a long view.
    killhouse: {
      name: "The Killhouse", place: "factory", floorColor: "#c2b39c", blockColor: "#b8705a", accentColor: "#f2b632", skyColor: "#f0cfa4",
      map: map(
        ".....w......w.........",
        ".A.w.d..x...d....o....",
        ".A.w.w......w....wwdww",
        ".A.w.wwWwdwww....w....",
        ".A...w...w.......d..x.",
        ".A...W...d..o....w....",
        "wwdwww...w.....wwwdwwW",
        ".o.......w.......d....",
      ),
    },
    // Three lanes: a long one, a gatehouse in the middle that leads to both others, and rooms. Reflected, so a lane is the same for both.
    crossing: {
      name: "Dry Crossing", flip: true, place: "village", floorColor: "#d9bd84", blockColor: "#e0b681", accentColor: "#8a6b48", skyColor: "#9cc3e6",
      map: map(
        "4444444444......44444...",
        "4444444444......44444...",
        "44..x.....44........1..P",
        "4....x....4.............",
        ".......F...O....x.O.....",
        ".x...44...........21....",
        "....4444d44.x4444.......",
        "....4444.44..44444......",
        "....4444.44.x444444wdwww",
        ".AA...............4w,,,,",
        ".AA..x......o......d,,4,",
        ".AA..x............xw,x,,",
        ".AA......x........xw,,,,",
        ".AA............o...d,,4,",
        ".AA...............4w,,,,",
        "....44d4444444444wwwwdww",
        "HHH.4,,,4444444444......",
        "....4,,,w,,,,,d...4..x..",
        ".HH.d,,,w,,x,,w444......",
        "....4,,,d,,,,,w..1......",
        "SSS.4wwww,,,,,d..1.....P",
        "SSS.d,,,d,,,,,w.....x...",
        "SSS.4,,,4444444..44.....",
        "4444444444444444444.....",
      ),
    },
    // One street between two rows of houses. Through the rooms, over the roofs or around the back.
    street: {
      name: "Main Street", place: "village", floorColor: "#a9a59c", blockColor: "#d98f7a", accentColor: "#4f7ca8", skyColor: "#f0c9a0",
      map: map(
        "44..w,,,,w44w,,,w,,w44w,,,,w......",
        ".AA.w,,3,d..d,,,d,,w..w3,,,d..SSS.",
        ".AA.d,,,,w..w,3,w,,d==d,,x,w..SSS.",
        ".AAFwwdwww==w,,,w,,w..wwwdww<<SSS.",
        ".AA.w,,,,d.^w,,,d,3w..d,,,,w......",
        ".AA.W,x,,w.^w3x,w,Pw..w,,,,d..x...",
        "....wWWdww..wWWdwdWw..wdwWww...T..",
        "..................................",
        ".HH.x.....333333.......1.....x....",
        ".......o..333333.......1.....P....",
      ),
    },
    // Long and narrow. Halls and platforms one after the other, so the fight moves along a line.
    terminal: {
      name: "Ferry Terminal", place: "harbour", floorColor: "#8d8d9a", blockColor: "#2f8f8a", accentColor: "#f2b632", skyColor: "#a9b8c8",
      map: map(
        "........w,,,,,w..............w,,,,,4........",
        ".AAA..x.d,,x,,d.222222.......w,,,,,d...o.SSS",
        ".AAA....4,,,,,w.2222221......d,,,,,4.....SSS",
        ".AAA.x..4,,w,,w.......x.o....w,,w,,4.x...SSS",
        ".AAAF...d,,w,,d....1222222222w,,P,,d........",
        ".AAA....4,,d,,w..............d,,w,,4..T.....",
        ".HHH.o..wwdwwww..2222..O..x..w,,,,,w..x.HH.H",
      ),
    },
    // For fifty.
    paintburg: {
      name: "Paintburg", place: "village", floorColor: "#8fb05c", blockColor: "#e9d3ae", accentColor: "#4f7ca8", skyColor: "#a3cfee",
      map: map(
        "........44444444....44444444.......4444444..............",
        "...T....44444444....####W###...T...4444444..........T...",
        "........###W#W##....#......#.......##WW###...T..........",
        "........#......#....W......#.....11#.....#..............",
        "........W......W....#..#####.....11W..P..W.......HH.....",
        "........#......#.........................#..............",
        "...T....##..####.....HH..####......#.....#..............",
        "....................o....#..W......###.W##....T.........",
        "..................................................##W#44",
        "44HH....T.......P........#..#.......HHH...........#..#44",
        "444......................##W#.T..o........x.......#...44",
        "44...........x....................................#.##44",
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
    teamsplat: { name: "Team Splat Race", teams: 2, maxTeams: 4, respawn: true, streaks: true, winBy: "kos", koTarget: 40, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    elimination: { name: "Last One Standing", timeLimit: 150 },
    teamelimination: { name: "Team Elimination", teams: 2, maxTeams: 4, timeLimit: 150 },
    onehit: { name: "One Hit, You're Out", teams: 2, maxTeams: 4, timeLimit: 120, oneHit: true },
    realistic: { name: "Realistic", respawn: true, streaks: true, respawnDelay: 5, oneHit: true, winBy: "kos", koTarget: 20, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    teamrealistic: { name: "Team Realistic", teams: 2, maxTeams: 4, respawn: true, streaks: true, respawnDelay: 5, oneHit: true, winBy: "kos", koTarget: 40, timeLimit: 480, resultsTime: 5, winsNeeded: 1 },
    gungame: { name: "Gun Game", about: "Every splat gives you the next gun. Whoever has been through all of them wins.", goal: "ladder", kit: "pistol", respawn: true, winBy: "kos", koTarget: 12, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    sticks: { name: "Sticks and Cans", about: "A bow, and a can to throw. The can takes all points from whoever it hits.", goal: "sticks", kit: "sticks", respawn: true, winBy: "kos", koTarget: 15, timeLimit: 300, resultsTime: 5, winsNeeded: 1 },
    lastball: { name: "One Ball Left", about: "One ball and three lives. Every splat gives you one more ball.", goal: "lastball", kit: "lastball", respawn: true, winBy: "last", timeLimit: 240, resultsTime: 5, winsNeeded: 1 },
    infected: { name: "Infected", about: "Somebody turns, and whoever they catch joins them. Stay clean until the end.", goal: "infected", teams: 2, ownSides: true, respawn: true, respawnDelay: 4, winBy: "kos", koTarget: 1000, timeLimit: 100, resultsTime: 6, winsNeeded: 1 },
    checkpoints: { name: "Checkpoints", about: "Two teams. Stand on a checkpoint to paint it, and it gives your team points.", goal: "zones", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 100, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    hotspot: { name: "Hot Spot", about: "Two teams and one place that counts. It moves all the time.", goal: "hill", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 90, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    flags: { name: "Capture the Flag", about: "Two teams. Get their flag and bring it to yours.", goal: "flags", teams: 2, respawn: true, streaks: true, winBy: "kos", koTarget: 3, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    tags: { name: "Splat Confirmed", about: "Teams. A splat only counts when you pick up the blot they leave.", goal: "tags", teams: 2, maxTeams: 4, respawn: true, streaks: true, winBy: "kos", koTarget: 40, timeLimit: 420, resultsTime: 5, winsNeeded: 1 },
    battle: { name: "Big Battle", about: "Two teams of 25 on a big field, with bots for whoever is missing. Take the checkpoints and don't run out of tickets.", goal: "battle", teams: 2, zones: 5, fill: 50, level: "paintburg", respawn: true, respawnDelay: 4, streaks: true, winBy: "kos", koTarget: 400, timeLimit: 900, resultsTime: 8, winsNeeded: 1 },
  },
};

export const store = createStore<Content>(SPEC, LIBRARY, SINGLES);
export const { defaultContent } = store;

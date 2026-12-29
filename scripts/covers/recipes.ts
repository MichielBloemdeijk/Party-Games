import type { Art } from "./art.ts";

/** How to get a good picture out of a game, and who stands in front of it. */
export interface Recipe extends Art { /** Its page, when that is not its name. */ page?: string; /** Where the picture goes. */ file: string; mode?: string; level?: string; bots?: number; /** Seconds of the match before the first picture. */ wait?: number }
const C = { blue: "#4cc9f0", red: "#ff5f5f", yellow: "#ffd166", green: "#6fe38c", purple: "#c77dff", orange: "#ff9f1c", pink: "#ff7ab4", teal: "#2ec4b6", white: "#f2f4ff", royal: "#5c7cfa" };
const boom = { blastRadius: 2 }, spray = { fireRate: 12 };

export const RECIPES: Record<string, Recipe> = {
  party: { file: "games/party/cover.jpg", wait: 6, glow: "#ff4fa0", dark: "#2a0b5c", confetti: ["#ffd23f", "#4cc9f0", "#ff5fa8", "#6fe38c", "#ffffff"], cast: [
    { toy: ["prizes", "rocketcup", ["#ffc93d"]], at: [0, 0.62, -1.2], size: 1.75 }, { skin: "party", color: C.pink, doing: "cheer", when: 0.5, at: [-1.44, 0.15, 0], size: 1.35, turn: [0, 0.3, 0] }, { skin: "royal", color: C.blue, doing: "cheer", when: 0.7, at: [1.44, 0.1, 0], size: 1.35, turn: [0, -0.35, 0] },
    { skin: "bunny", color: C.green, doing: "wave", when: 0.7, at: [-2.89, -0.1, -0.6], size: 1.2, turn: [0, 0.5, 0] }, { skin: "wizard", color: C.orange, doing: "dance", when: 1.3, at: [2.89, -0.1, -0.6], size: 1.2, turn: [0, -0.5, 0] } ] },
  war: { file: "games/war/cover.jpg", wait: 8, glow: "#ff7a2f", dark: "#1a0b3c", cast: [
    { toy: ["war", "dart", ["#ff5f57"]], at: [-2.58, 2.84, -1], size: 2.4, turn: [0.2, 2.0, 0.5] }, { toy: ["war", "dart", ["#57b6ff"]], at: [2.58, 3.06, -1.5], size: 2.1, turn: [0.1, -2.1, -0.5] }, { toy: ["war", "tank", ["#ff5f57"]], at: [-2.51, -0.3, 0], size: 3.6, turn: [0, 0.7, 0] },
    { skin: "captain", color: C.red, gun: boom, at: [0, 0.05, 1], size: 1.55, turn: [0, 0.35, 0] }, { skin: "viking", color: C.blue, doing: "cheer", when: 0.6, at: [1.9, -0.1, 0], size: 1.35, turn: [0, -0.4, 0] }, { toy: ["war", "flag", ["#ff5f57"]], at: [3.0, -0.2, -1.6], size: 2.3, turn: [0, -0.3, 0] } ] },
  "war-battle": { file: "games/war/battle.jpg", page: "/war?table=battle", wait: 25, glow: "#7a5cff", dark: "#0d0630", rays: 0.1, cast: [
    { toy: ["war", "dart", ["#ff5f57"]], at: [-2.2, 2.34, 0.5], size: 3.1, turn: [0.15, 2.2, 0.6] }, { toy: ["war", "bomber", ["#57b6ff"]], at: [2.13, 2.48, 0], size: 3.4, turn: [0.15, -2.3, -0.5] }, { toy: ["war", "dart", ["#ffd23f"]], at: [-0.23, 3.34, -2], size: 1.7, turn: [0.3, 2.8, 0.2] }, { toy: ["war", "tank", ["#6fe38c"]], at: [1.9, -0.2, 0.3], size: 3.5, turn: [0, -0.7, 0] }, { skin: "royal", color: C.yellow, doing: "cheer", when: 0.5, at: [-1.06, 0, 1], size: 1.55, turn: [0, 0.3, 0] } ] },
  breach: { file: "games/breach/cover.jpg", wait: 14, crop: [0.5, 0.5, 1.15], glow: "#ff8a2a", dark: "#210b2e", cast: [
    { skin: "wizard", color: C.purple, gun: boom, at: [-0.99, 0, 1], size: 1.6, turn: [0, 0.55, 0] }, { skin: "knight", color: C.orange, run: 6, gun: { pellets: 5 }, when: 0.1, at: [1.37, -0.05, 0.4], size: 1.5, turn: [0, -0.6, 0] }, { skin: "viking", color: C.teal, doing: "jump", when: 0.4, at: [2.96, 0.4, -1], size: 1.2, turn: [0, -0.5, 0] } ] },
  crumble: { file: "games/crumble/cover.jpg", mode: "KO race", level: "The Disc", bots: 6, wait: 14, crop: [0.5, 0.45, 1.25], glow: "#45c8ff", dark: "#0b1a4c", cast: [
    { skin: "punk", color: C.pink, gun: boom, doing: "jump", when: 0.3, at: [-1.22, 0.15, 1], size: 1.5, turn: [0, 0.6, -0.12] }, { skin: "robot", color: C.green, gun: spray, run: 7, when: 0.15, at: [1.44, 0, 0.6], size: 1.5, turn: [0, -0.7, 0] }, { skin: "gent", color: C.yellow, doing: "bump", when: 0.2, at: [3.12, 1.54, -1.5], size: 1.15, turn: [0.4, -0.4, 0.7] } ] },
  elastic: { file: "games/elastic/cover.jpg", wait: 12, glow: "#82dcff", dark: "#31164e", cast: [
    { skin: "robot", color: C.blue, doing: "jump", when: 0.3, at: [-1.6, 0.35, 0.2], size: 1.4, turn: [0, 0.45, 0.32] }, { skin: "rookie", color: C.blue, run: 6, when: 0.15, at: [1.32, 0.05, 0.5], size: 1.35, turn: [0, -0.5, 0] } ] },
  flare: { file: "games/flare/cover.jpg", wait: 10, glow: "#ff6a3c", dark: "#0a0626", rays: 0.1, cast: [
    { toy: ["war", "dart", ["#ff9a3d"]], at: [-2.51, 2.55, -0.5], size: 2.7, turn: [0.2, 2.1, 0.5] }, { toy: ["war", "bomber", ["#7a8cff"]], at: [2.43, 2.7, -0.5], size: 2.9, turn: [0.2, -2.2, -0.4] }, { skin: "robot", color: C.orange, at: [-1.22, 0, 1], size: 1.55, turn: [0, 0.45, 0], doing: "look", when: 0.1 }, { skin: "angel", color: C.royal, doing: "cheer", when: 0.5, at: [1.29, 0, 1], size: 1.55, turn: [0, -0.4, 0] } ] },
  heist: { file: "games/heist/cover.jpg", wait: 16, crop: [0.5, 0.5, 1.2], glow: "#ffc93d", dark: "#10243f", cast: [
    { toy: ["ship", "piano", ["#8a4f2e"]], at: [0, 0.75, 0], size: 2.0, turn: [0, 0.25, 0.1] }, { skin: "gent", color: C.teal, run: 6, when: 0.12, at: [-1.9, 0, 0.8], size: 1.5, turn: [0, 0.9, 0] }, { skin: "rookie", color: C.red, run: 6, when: 0.3, at: [1.98, 0, 0.8], size: 1.5, turn: [0, 0.8, 0] }, { toy: ["ship", "t_trophy", []], at: [0.15, 2.62, 0], size: 2.6, turn: [0, 0.2, 0.3] } ] },
  minigames: { file: "games/minigames/cover.jpg", wait: 9, glow: "#a76bff", dark: "#1e0f4d", confetti: ["#ffd23f", "#4cc9f0", "#ff5fa8", "#ffffff"], cast: [
    { toy: ["ship", "sheep", []], at: [1.98, -0.1, 0.6], size: 2.0, turn: [0, -0.6, 0] }, { toy: ["minigames", "duck", []], at: [-2.81, 0, 0.2], size: 2.4, turn: [0, 0.6, 0] }, { toy: ["minigames", "firework", ["#ff5fa8"]], at: [2.5, 2.25, -1], size: 1.7, turn: [0, 0, -0.5] }, { skin: "party", color: C.blue, doing: "cheer", when: 0.5, at: [-0.84, -0.1, 1.2], size: 1.6, turn: [0, 0.3, 0] }, { skin: "bear", color: C.orange, doing: "cheer", when: 0.6, at: [0.76, -0.05, 0.2], size: 1.4, turn: [0, -0.2, 0] } ] },
  ship: { file: "games/ship/cover.jpg", wait: 8, glow: "#7f8cff", dark: "#170b3f", cast: [
    { toy: ["ship", "toilet", []], at: [1.44, 0, 0.4], size: 1.7, turn: [0, -0.5, 0] }, { toy: ["ship", "rocket", ["#ff5f57"]], at: [-2.74, 0.5, -0.5], size: 1.7, turn: [0, 0.4, 0.35] }, { toy: ["ship", "t_wrench", []], at: [2.74, 2.7, 0], size: 3.2, turn: [0.3, 0.5, -0.6] }, { skin: "captain", color: C.blue, doing: "wave", when: 0.7, at: [-0.76, 0, 1.2], size: 1.6, turn: [0, 0.2, 0] }, { skin: "bunny", color: C.yellow, doing: "jump", when: 0.4, at: [2.96, 0.4, -0.6], size: 1.25, turn: [0, -0.5, 0] } ] },
  splat: { file: "games/splat/cover.jpg", wait: 12, bots: 7, glow: "#ff5fd0", dark: "#0c2a3a", cast: [
    { skin: "punk", color: C.orange, gun: spray, doing: "jump", when: 0.3, at: [-1.29, 0.5, 1.2], size: 1.65, turn: [0, 0.6, -0.1] }, { skin: "bear", color: C.royal, gun: { pellets: 6 }, run: 6, when: 0.15, at: [1.29, 0, 0.8], size: 1.55, turn: [0, -0.6, 0] }, { skin: "viking", color: C.green, gun: { range: 40 }, at: [3.04, 0.4, -1.2], size: 1.2, turn: [0, -0.7, 0] } ] },
  truck: { file: "games/truck/cover.jpg", wait: 12, bots: 7, glow: "#ffb45a", dark: "#2a1040", rays: 0.12, cast: [
    { own: ["/games/truck/client/cover.ts", "hauler", "snout", "#ff5f5f"], at: [0.1, -0.12, 0], size: 0.52, turn: [0, -0.95, 0] },
    { skin: "rookie", color: C.red, doing: "cheer", when: 0.5, at: [0.72, 1.12, 0.86], size: 0.95, turn: [0, 0.35, 0] }, { skin: "bunny", color: C.blue, run: 6, when: 0.15, at: [2.5, -0.15, 1], size: 1.15, turn: [0, -0.6, 0] } ] },
  walk: { file: "games/walk/cover.jpg", mode: "One Ride", bots: 6, wait: 13, crop: [0.5, 0.5, 1.15], glow: "#ff8a4d", dark: "#3a1440", cast: [
    { toy: ["ship", "button", []], at: [-1.75, -0.9, 1.4], size: 2.5, turn: [0.68, 0.2, 0] }, { toy: ["ship", "cap", []], at: [-1.75, -0.9, 1.4], size: 2.5, turn: [0.68, 0.2, 0] },
    { skin: "party", color: C.pink, doing: "cheer", when: 0.5, at: [-0.15, 0.1, 0.4], size: 1.5, turn: [0, -0.45, 0.08] }, { skin: "captain", color: C.blue, doing: "bump", when: 0.2, at: [1.35, 0.75, 0.9], size: 1.35, turn: [0.2, -0.3, -0.6] }, { skin: "bear", color: C.green, doing: "bump", when: 0.3, at: [2.95, 2.35, -1.2], size: 1.1, turn: [0.4, -0.5, 0.8] } ] },
};

/** How to get a good still out of the rounds and places of a game: seconds after the start, and for a round that needs longer its own. `false`: this game has none. */
export const STILLS: Record<string, false | { bots?: number; wait?: number; after?: Record<string, number> }> = { party: false, war: false };

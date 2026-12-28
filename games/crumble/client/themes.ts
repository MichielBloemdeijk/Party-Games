import type { Grade, Mood } from "../../../core/client/film.ts";
import type { Look } from "../../../core/client/light.ts";
import type { Below } from "../../../core/client/sky.ts";
import type { LevelDef } from "../spec.ts";

export type ThemeId = "meadow" | "blossom" | "ice" | "lava" | "ruins" | "city";
/** What drifts through the air. */
export type Air = "pollen" | "petals" | "snow" | "embers" | "sand" | "none";

/** Everything that makes a place look like itself: its light, its floor, what hangs below it, and what is far away. */
export interface Theme {
  id: ThemeId;
  mood: Mood; look: Partial<Look>; grade?: Partial<Grade>; below: Below; depth: number;
  /** The top of a tile: the second colour, the stone or wood on it, and the inlay of the big ring in the middle. The first colour is the floor colour of the level. */
  second: string; slab: string; inlay: string;
  /** Layers of rock from top to bottom. The first one is the trim that hangs over the edge. */
  rock: [string, string, string, string];
  /** What shines out of a crack, and how much without any danger. */
  crack: string; glow: string; hot: number;
  /** A tile that is about to go. */
  warn: string;
  dust: string; air: Air; airColor: string;
  /** The sea of cloud or lava that everything ends up in. */
  sea: number; puff: string;
  wall: "bricks" | "metal" | "snow" | "plaster"; cap: string;
}

const RED = "#ff3a1e";
export const THEMES: Record<ThemeId, Theme> = {
  // A green island in the morning sun, with old stepping stones in the grass.
  meadow: {
    id: "meadow", mood: "day", below: "clouds", depth: 34,
    look: { from: [-0.6, 0.8, 0.28], low: "#8ccbee", mid: "#6fbcf5", horizon: "#dcf3fb", haze: "#bfe6f8", hazeFrom: 34, hazeTo: 120, fill: 1.05 },
    second: "#5c9152", slab: "#b5ad93", inlay: "#f2c14e", rock: ["#6da352", "#8a5a38", "#a58a70", "#6f6680"], crack: "#33241c", glow: "#ff8a3a", hot: 0, warn: RED,
    dust: "#e9d9b8", air: "pollen", airColor: "#fff6c0", sea: -13, puff: "#ffffff", wall: "bricks", cap: "#e9dfc4",
  },
  // A wooden temple floor between pink trees.
  blossom: {
    id: "blossom", mood: "day", below: "clouds", depth: 34,
    look: { key: "#ffe2c4", power: 3.7, from: [-0.55, 0.72, 0.35], sky: "#e6c8f4", ground: "#a87478", fill: 1.15, edge: "#ffd7e6", edgePower: 1, top: "#8d86dc", mid: "#eba6cf", horizon: "#ffe0d8", low: "#e79cc0", haze: "#f6bdd2", hazeFrom: 32, hazeTo: 110 },
    second: "#9c5f38", slab: "#7a3b30", inlay: "#ffd36b", rock: ["#7e3c40", "#7d4a3a", "#8f7c88", "#6a5a80"], crack: "#2c1512", glow: "#ff9a4a", hot: 0, warn: RED,
    dust: "#f0d9c8", air: "petals", airColor: "#ffb3d4", sea: -13, puff: "#fff0f6", wall: "plaster", cap: "#86303c",
  },
  // Thick ice under the northern lights.
  ice: {
    id: "ice", mood: "night", below: "mist", depth: 36,
    look: { key: "#dbe4ff", power: 2.3, from: [-0.5, 0.85, 0.3], sky: "#6f97e6", ground: "#4b4a8c", fill: 1.05, shine: 0.95, edge: "#9fe8ff", edgePower: 1.5, top: "#0b1440", mid: "#1f4a86", horizon: "#58b6c8", low: "#123a6e", aurora: 1, stars: 1, moon: 0, haze: "#2c6796", hazeFrom: 34, hazeTo: 120 },
    second: "#1f5fae", slab: "#c6d9ee", inlay: "#6ff5e6", rock: ["#cfe3f6", "#8fc4ec", "#5b93d6", "#3a58b0"], crack: "#17457c", glow: "#59f0ff", hot: 0.55, warn: "#ff3f5e",
    dust: "#e9f6ff", air: "snow", airColor: "#ffffff", sea: -13, puff: "#bfe4ff", wall: "snow", cap: "#f4fbff",
  },
  // Black stone on a sea of fire.
  lava: {
    id: "lava", mood: "dusk", below: "none", depth: 30,
    look: { key: "#ffd0ac", power: 3.4, from: [-0.6, 0.75, 0.3], sky: "#9a90c8", ground: "#e0592a", fill: 1.25, shine: 0.6, edge: "#ffb14a", edgePower: 1.6, top: "#2a1030", mid: "#7a2438", horizon: "#ff7a3a", low: "#5a1420", clouds: 0.5, stars: 0, haze: "#a8351f", hazeFrom: 34, hazeTo: 105 },
    grade: { bloom: 0.55, glowFrom: 1.15 },
    second: "#3b3a52", slab: "#77768e", inlay: "#ffb03a", rock: ["#4c4a62", "#4a3f52", "#3e3246", "#6e2a20"], crack: "#d9480a", glow: "#ff6a12", hot: 1, warn: "#ff2a10",
    dust: "#b9907c", air: "embers", airColor: "#ff9a3a", sea: -15, puff: "#ff9a3a", wall: "bricks", cap: "#a08a86",
  },
  // A temple in the desert at sunset, half eaten by the sand.
  ruins: {
    id: "ruins", mood: "dusk", below: "clouds", depth: 34,
    look: { key: "#ffd29a", power: 4.2, from: [-0.68, 0.62, 0.3], sky: "#b9b4f2", ground: "#a5745e", fill: 1.25, edge: "#ffd9a0", edgePower: 1.1, top: "#3f5fb4", mid: "#9a86c4", horizon: "#ffcfa8", low: "#6f6cb8", haze: "#b79ac6", hazeFrom: 34, hazeTo: 115, stars: 0 },
    second: "#b98552", slab: "#e0c592", inlay: "#2fa8a0", rock: ["#e2bd7e", "#c98a58", "#b06a4a", "#7e4a56"], crack: "#4a2a20", glow: "#ffb04a", hot: 0, warn: RED,
    dust: "#f2d6a4", air: "sand", airColor: "#ffe6b8", sea: -13, puff: "#f1d9ea", wall: "bricks", cap: "#efd9a6",
  },
  // The roof of a tower at night, high above the traffic.
  city: {
    id: "city", mood: "night", below: "city", depth: 60,
    look: { key: "#c9d2ff", power: 2.5, from: [-0.5, 0.9, 0.3], sky: "#8a8cf0", ground: "#7a3a86", fill: 1.45, shine: 0.85, edge: "#ff9ad8", edgePower: 1.2, top: "#0a0c2a", mid: "#2a1c58", horizon: "#b0508c", low: "#1a1440", stars: 0.7, moon: 0, haze: "#3a2468", hazeFrom: 40, hazeTo: 130 },
    second: "#3b4470", slab: "#6b76a8", inlay: "#3df0e0", rock: ["#3b456e", "#2c3358", "#262c4e", "#1c2140"], crack: "#0b0d1c", glow: "#ff4fb0", hot: 0.2, warn: RED,
    dust: "#aab0d8", air: "none", airColor: "#ffffff", sea: -26, puff: "#8a86d0", wall: "metal", cap: "#8b95cc",
  },
};

export function themeOf(l: LevelDef | undefined): Theme {
  return THEMES[(l?.theme as ThemeId) in THEMES ? (l!.theme as ThemeId) : l?.grid === "square" ? "city" : "meadow"];
}

import * as THREE from "three";
import type { Grade } from "../../../core/client/film.ts";
import type { Look as Mountainlight } from "../../../core/client/light.ts";
import { store } from "../library.ts";
import { SKIN_IDS, type Content, type LevelDef, type SkinId } from "../spec.ts";

/**
 * What everything is called and coloured in each skin. The shapes are in looks.ts, and the sounds in sounds.ts.
 * The rules know nothing about any of this.
 */
export interface Skin {
  /** On the button in the menu. */
  name: string;
  /** Names and colours instead of those in library.ts. Something that the host changed in the console wins from these. */
  content: { [group: string]: Record<string, Record<string, string>> };
  /** Other words in every other text, longest first. Capitals follow the text. */
  words: Record<string, string>;
  /** The rock and floor of a level without colours of its own. Other levels shift these, see `dress`. */
  ground?: { rock: string; floor: string };
  colors: {
    background: string;
    /** Behind the character in the menu. */
    stage: string;
    unknown: string; bedrock: string; wall: [string, string];
    /** How bright rock is that nobody can reach yet: plain rock, and rock with something in it. */
    deep: [number, number];
    /** On the small map. Without a colour for rock it takes that of the floor of the level. */
    map: { floor: string; rock?: string; stone?: string; iron?: string; wall: string };
    dust: string; rubble: string; knock: string; falling: string; boom: [string, string]; spark: string;
  };
  /** The dim light of the mountain itself, on top of which the lamps shine, how the picture is coloured, and how much light hangs in the air. */
  light: { look: Partial<Mountainlight>; grade: Partial<Grade>; dust: number };
  /** Ground that hurts: what flows, its brightest veins, what drifts on it, its edge, its colour on a small map, and how often something jumps out. And the planks across it. */
  hazard: { name: string; flow: string; hot: string; crust: string; edge: string; map: string; sparks: number };
  bridge: { name: string; planks: [string, string] };
}

export const SKINS: Record<SkinId, Skin> = {
  // Everything as it is in library.ts and in the texts themselves.
  dwarves: {
    name: "Dwarves in the mountain",
    content: {}, words: {},
    colors: {
      background: "#0b0806", stage: "#33261c", unknown: "#0d0a09", bedrock: "#1d1816", wall: ["#59606f", "#69707f"], deep: [0.5, 0.75],
      map: { floor: "#a08468", stone: "#6d717c", iron: "#ffa66e", wall: "#c9cfda" },
      dust: "#b99a72", rubble: "#69707f", knock: "#c9cfda", falling: "#6e5846", boom: ["#ffb347", "#ff9a3c"], spark: "#ffe9a8",
    },
    light: { look: { key: "#a9bcff", power: 0.95, from: [-0.5, 1, -0.28], sky: "#8794d8", ground: "#5b4238", fill: 0.62, shine: 0.35, edge: "#9db8ff", edgePower: 1.1, top: "#07060a", mid: "#0a080c", horizon: "#0c090c", low: "#050406" }, grade: { exposure: 1.12, lift: new THREE.Color("#0c0a14"), saturation: 1.08, contrast: 1.08, bloom: 0.62, glowFrom: 1.05, vignette: 0.42, tilt: 0.3 }, dust: 0.075 },
    hazard: { name: "Lava", flow: "#ff5a0a", hot: "#ffd34a", crust: "#5a1408", edge: "#1c0f0c", map: "#f0400a", sparks: 1 },
    bridge: { name: "Bridge", planks: ["#a8763f", "#8a5c33"] },
  },
  penguins: {
    name: "Penguins in the ice",
    content: {
      blocks: {
        dirt: { name: "Packed snow", blockColor: "#dce9f3" },
        stone: { name: "Ice", blockColor: "#5fcdf7" },
        wood: { name: "Driftwood", blockColor: "#a97c50" },
        iron: { name: "Salmon", blockColor: "#ff7a4d" },
        gem: { name: "Pearls", blockColor: "#ff8fd0" },
        chest: { name: "Treasure" },
      },
      goods: {
        pick1: { name: "Ice pick" }, pick2: { name: "Frozen pick" }, pick3: { name: "Pearl pick" },
        sword1: { name: "Old herring" }, sword2: { name: "Big salmon" }, sword3: { name: "Swordfish" },
        bow1: { name: "Snowball sling" }, bow2: { name: "Strong sling" }, bow3: { name: "Pearl sling" },
        armour1: { name: "Ice armour" }, armour2: { name: "Scale armour" }, armour3: { name: "Pearl armour" },
        bomb: { name: "Puffer fish" }, peek: { name: "Peek over the ice" },
        barricade: { name: "Driftwood fence" }, spikes: { name: "Icicles" }, turret: { name: "Snowman" },
      },
      classes: { dwarf: { name: "Penguin" } },
      levels: { mountain: { name: "The Old Iceberg" }, lava: { name: "The Melting Iceberg" }, cavern: { name: "The Great Ice Hall" }, honeycomb: { name: "The Snow Burrows" } },
    },
    words: {
      clan: "colony", clans: "colonies", dwarf: "penguin", dwarves: "penguins",
      core: "egg", cores: "eggs", "a core": "an egg", "cores go out": "eggs crack", "cores are out": "eggs are gone",
      forge: "igloo", "forge and build": "craft and build", "</kbd> forge": "</kbd> craft", "<b>Forge</b> close": "<b>Craft</b> close", "what you forge": "what you make", "forge something": "make something", forges: "crafts",
      wall: "ice wall", walls: "ice walls", "a wall": "an ice wall", "walls and turrets": "fences and snowmen", turret: "snowman", turrets: "snowmen", barricade: "fence", barricades: "fences", spikes: "icicles",
      mountain: "iceberg", mountains: "icebergs", cave: "iceberg", "cave comes down": "iceberg breaks up", "cave is coming down": "iceberg is breaking up", "come down": "break up",
      pickaxe: "ice pick", sword: "fish", bow: "sling", bomb: "puffer fish", bombs: "puffer fish", arrow: "snowball", arrows: "snowballs",
      wood: "driftwood", timber: "driftwood", stone: "ice", iron: "salmon", gem: "pearl", gems: "pearls", rock: "snow",
      lava: "freezing water", "lava burns": "the water is freezing", "an earthquake": "an icequake", earthquake: "icequake", earthquakes: "icequakes", "gem vein": "bed of pearls", "gem veins": "beds of pearls", "new vein": "new bed of pearls",
    },
    ground: { rock: "#dce9f3", floor: "#38586c" },
    colors: {
      background: "#0f3247", stage: "#2b6483", unknown: "#142a38", bedrock: "#5b7d94", wall: ["#7fb4d6", "#92c4e2"], deep: [0.74, 0.8],
      map: { floor: "#3d5d70", rock: "#c3d5e2", wall: "#5b9cc8" },
      dust: "#ffffff", rubble: "#bfe3f5", knock: "#ffffff", falling: "#cfe6f3", boom: ["#fff0b8", "#ffc94d"], spark: "#e2f7ff",
    },
    light: { look: { key: "#c3e2ff", power: 1.25, from: [-0.5, 1, -0.28], sky: "#a9d2f4", ground: "#4d7c9a", fill: 0.78, shine: 0.55, edge: "#d6f1ff", edgePower: 1.1, top: "#0a2434", mid: "#0c2a3d", horizon: "#0f3247", low: "#0a2434" }, grade: { exposure: 1.02, lift: new THREE.Color("#081826"), saturation: 1.08, contrast: 1.08, bloom: 0.5, glowFrom: 1.2, vignette: 0.36, tilt: 0.3 }, dust: 0.06 },
    hazard: { name: "Freezing water", flow: "#0a4fa8", hot: "#8fe6ff", crust: "#073a86", edge: "#d8f3ff", map: "#1557c0", sparks: 0.3 },
    bridge: { name: "Bridge of driftwood", planks: ["#b98d62", "#a97c50"] },
  },
  astronauts: {
    name: "Astronauts on an asteroid",
    content: {
      blocks: {
        dirt: { name: "Moon rock", blockColor: "#8d88a3" },
        stone: { name: "Space ice", blockColor: "#a6ecff" },
        wood: { name: "Scrap", blockColor: "#f0883e" },
        iron: { name: "Uranium", blockColor: "#b4ff3a" },
        gem: { name: "Star crystals", blockColor: "#c56bff" },
        chest: { name: "Supplies", blockColor: "#f4f1e8" },
      },
      goods: {
        pick1: { name: "Drill" }, pick2: { name: "Cooled drill" }, pick3: { name: "Crystal drill" },
        sword1: { name: "Old wrench" }, sword2: { name: "Uranium blade" }, sword3: { name: "Crystal blade" },
        bow1: { name: "Blaster" }, bow2: { name: "Atom blaster" }, bow3: { name: "Crystal blaster" },
        armour1: { name: "Ice suit" }, armour2: { name: "Uranium suit" }, armour3: { name: "Crystal suit" },
        bomb: { name: "Gravity bomb" }, peek: { name: "Satellite scan" },
        barricade: { name: "Barrier" }, spikes: { name: "Shock plate" }, turret: { name: "Laser turret" },
      },
      classes: { dwarf: { name: "Astronaut" } },
      levels: { mountain: { name: "The Old Asteroid" }, lava: { name: "Plasma Asteroid" }, cavern: { name: "The Great Crater" }, honeycomb: { name: "The Moon Cheese" } },
    },
    words: {
      clan: "crew", clans: "crews", dwarf: "astronaut", dwarves: "astronauts",
      core: "rocket", cores: "rockets", "cores go out": "rockets break down", "cores are out": "rockets are gone",
      forge: "printer", "forge and build": "print and build", "</kbd> forge": "</kbd> print", "<b>Forge</b> close": "<b>Print</b> close", "what you forge": "what you print", "forge something": "print something", forges: "prints",
      wall: "shield", walls: "shields", "wall falls": "shield drops", "wall is about to fall": "shield is about to drop", "walls and turrets": "barriers and turrets", barricade: "barrier", barricades: "barriers", spikes: "shock plates",
      mountain: "asteroid", mountains: "asteroids", "one mountain": "one asteroid", "a corner of the mountain": "a corner of the asteroid", cave: "asteroid", "cave comes down": "asteroid breaks up", "cave is coming down": "asteroid is breaking up", "come down": "break up",
      peek: "scan", pickaxe: "drill", sword: "blade", bow: "blaster", armour: "suit", bomb: "gravity bomb", bombs: "gravity bombs", arrow: "laser", arrows: "lasers",
      wood: "scrap", timber: "scrap", stone: "ice", iron: "uranium", gem: "crystal", gems: "crystals", lava: "plasma", "an earthquake": "a moonquake", earthquake: "moonquake", earthquakes: "moonquakes", "there is treasure": "there are supplies", treasure: "supplies",
    },
    ground: { rock: "#8d88a3", floor: "#403c54" },
    colors: {
      background: "#05050d", stage: "#221c44", unknown: "#0a0914", bedrock: "#3a3650", wall: ["#2fd6ff", "#5ae4ff"], deep: [0.55, 0.75],
      map: { floor: "#2d2a3b", rock: "#77728c", wall: "#5ae4ff" },
      dust: "#c9c4dc", rubble: "#7feaff", knock: "#8ff0ff", falling: "#8d88a3", boom: ["#c9a0ff", "#8f5cff"], spark: "#ffffff",
    },
    light: { look: { key: "#c2bcff", power: 1.05, from: [-0.5, 1, -0.28], sky: "#8f86e0", ground: "#3f3560", fill: 0.62, shine: 0.45, edge: "#a8c4ff", edgePower: 1.2, top: "#04040b", mid: "#070713", horizon: "#0a0918", low: "#04040b", stars: 0 }, grade: { exposure: 1.1, lift: new THREE.Color("#0a081c"), saturation: 1.1, contrast: 1.08, bloom: 0.62, glowFrom: 1.05, vignette: 0.42, tilt: 0.3 }, dust: 0.06 },
    hazard: { name: "Plasma", flow: "#ff2f9e", hot: "#ffd0f0", crust: "#7a1370", edge: "#24061f", map: "#ff2f9e", sparks: 1 },
    bridge: { name: "Steel walkway", planks: ["#aeb8c8", "#8e98aa"] },
  },
};
export const skinOf = (c: Content): SkinId => c.world.main.skin;

// ---------------------------------------------------------------- words

const finders = new Map<SkinId, { find: RegExp; words: Record<string, string> }>();
/** The same text in the words of this skin. The names of players don't belong in here. */
export function say(skin: SkinId, text: string): string {
  let f = finders.get(skin);
  if (!f) {
    const words = Object.fromEntries(Object.entries(SKINS[skin].words).map(([k, v]) => [k.toLowerCase(), v])), longest = Object.keys(words).sort((a, b) => b.length - a.length);
    finders.set(skin, (f = { words, find: new RegExp(`(?<![A-Za-z])(?:${longest.join("|") || "(?!)"})(?![A-Za-z])`, "gi") }));
  }
  const { find, words } = f;
  return text.replace(find, (was) => { const now = words[was.toLowerCase()]; return /^[A-Z]/.test(was) ? now[0].toUpperCase() + now.slice(1) : now; });
}

// ---------------------------------------------------------------- names and colours

const part = (color: string, n: number) => parseInt(color.slice(1 + n * 2, 3 + n * 2), 16);
/** As much lighter, darker or redder than `base` as `level` is compared to `from`, times `much`. */
export const shift = (base: string, level: string, from: string, much = 0.6): string =>
  "#" + [0, 1, 2].map((n) => Math.round(Math.max(0, Math.min(255, part(base, n) + (part(level, n) - part(from, n)) * much))).toString(16).padStart(2, "0")).join("");

const BUILT_IN = store.defaultContent();
/** The settings as this skin shows them: other names and colours, but the same numbers. What the host changed stays as it is. */
export function dress(content: Content): Content {
  const id = skinOf(content), skin = SKINS[id], out = structuredClone(content);
  if (id === "dwarves") return out;
  const loose = out as unknown as Record<string, Record<string, Record<string, unknown>>>, before = BUILT_IN as unknown as typeof loose;
  for (const group of ["blocks", "goods", "classes", "levels", "modes"]) for (const [key, entry] of Object.entries(loose[group])) for (const field of ["name", "about", "blockColor"]) {
    const now = entry[field];
    if (typeof now === "string" && now === before[group][key]?.[field]) entry[field] = skin.content[group]?.[key]?.[field] ?? (field === "blockColor" ? now : say(id, now));
  }
  // A level that is redder than the first one is so in every skin.
  const plain = BUILT_IN.levels.mountain;
  if (skin.ground) for (const l of Object.values(out.levels) as LevelDef[]) {
    l.rockColor = shift(skin.ground.rock, l.rockColor, plain.rockColor);
    l.floorColor = shift(skin.ground.floor, l.floorColor, plain.floorColor);
  }
  return out;
}
export const SKIN_CHOICES = SKIN_IDS.map((id): [string, SkinId] => [SKINS[id].name, id]);

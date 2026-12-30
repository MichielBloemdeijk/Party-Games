import { anyway, bool, color, every, fair, halfOrMore, longEnough, num, pick, text, type EntryOf, type Field } from "./fields.ts";

/** Settings and content that all games have. Characters look the same everywhere, so players keep their skin. */
export const SKIN_FIELDS = {
  name: text("New skin"),
  shape: pick("capsule", ["capsule", "box", "cone", "ball"]),
  face: pick("visor", ["visor", "eyes", "cyclops", "angry"]),
  hat: pick("none", ["none", "cap", "tophat", "crown", "horns", "antenna", "mohawk", "party", "halo", "bunny", "wizard", "bear", "helmet"]),
  accent: color("#ffffff", "Hat and cape colour"),
  suit: pick("rogue", ["rogue", "knight", "barbarian", "mage"], "Body armour"),
  cape: bool(false),
  metal: bool(false, "Shiny body"),
} as const satisfies Record<string, Field>;
export type SkinDef = EntryOf<typeof SKIN_FIELDS>;

export const SKINS: Record<string, Partial<SkinDef>> = {
  rookie: { name: "Rookie" },
  captain: { name: "Captain", face: "eyes", hat: "cap", accent: "#ef476f", suit: "knight" },
  viking: { name: "Viking", face: "angry", hat: "horns", accent: "#f1e3c4", suit: "barbarian" },
  robot: { name: "Robot", shape: "box", face: "cyclops", hat: "antenna", accent: "#9ad1ff", suit: "knight", metal: true },
  royal: { name: "Royal", face: "eyes", hat: "crown", accent: "#ffcf33", suit: "knight", cape: true },
  gent: { name: "Gent", face: "cyclops", hat: "tophat", accent: "#20222e", suit: "mage" },
  punk: { name: "Punk", face: "angry", hat: "mohawk", accent: "#ff3df2" },
  party: { name: "Party", shape: "ball", face: "eyes", hat: "party", accent: "#7cffcb", suit: "barbarian" },
  angel: { name: "Angel", shape: "cone", face: "eyes", hat: "halo", accent: "#fff0a8", suit: "mage" },
  bunny: { name: "Bunny", face: "eyes", hat: "bunny", accent: "#ffffff" },
  wizard: { name: "Wizard", hat: "wizard", accent: "#6a4cff", suit: "mage", cape: true },
  bear: { name: "Bear", face: "angry", hat: "bear", accent: "#a8703f", suit: "barbarian", cape: true },
  knight: { name: "Knight", hat: "helmet", accent: "#c9d3e6", suit: "knight", cape: true },
};

/** How long practice may take, for a game where people practise first. */
export const practiceField = (seconds: number) => fair(anyway, num(seconds, 10, 120, "At most this many seconds of practice before a match that is new for somebody"));

/** What core/shared/match.ts needs to know about a mode. Games add their own fields, or leave out what they don't use. */
export const MODE_FIELDS = {
  name: text("New mode"),
  respawn: bool(false, "Come back after falling"),
  teams: fair(anyway, num(0, 0, 4, "When the host doesn't choose. 0 = everyone for themselves")),
  maxTeams: fair(anyway, num(0, 0, 6, "In the lobby the host can choose up to this many teams. 0 = only the number above")),
  friendlyFire: fair(anyway, bool(false, "Teammates can hurt and push each other")),
  winBy: pick("last", ["none", "last", "kos"], "none = endless"),
  koTarget: fair(halfOrMore, num(10, 1, 100, "Knockouts needed when winning by kos")),
  timeLimit: fair(longEnough, every(60, num(0, 0, 900, "0 = no limit. Most knockouts wins"))),
  winsNeeded: fair(halfOrMore, num(3, 1, 20, "Round wins to take the match")),
  countdown: fair(anyway, num(3, 0, 10)),
  resultsTime: fair(anyway, num(3, 0.5, 15)),
} as const satisfies Record<string, Field>;

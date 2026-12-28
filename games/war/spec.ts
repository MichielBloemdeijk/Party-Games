import { MODE_FIELDS, SKIN_FIELDS, type SkinDef } from "../../core/shared/common.ts";
import { bool, num, text, type EntryOf, type Field } from "../../core/shared/fields.ts";
import type { Building, Kind, Find } from "./map.ts";
export { LAWS, TITLES, type Law } from "../../core/shared/laws.ts";

/** What can be tuned in the console. The rules themselves are further down. */
export const SPEC = {
  world: {
    choose: num(60, 5, 600, "Seconds to choose a planet. Nobody sees this clock, only the bell at the end"),
    think: num(60, 0, 600, "Seconds more when there are resources to spend"),
    bell: num(10, 3, 30, "Seconds of bell. It also rings as soon as everybody has chosen"),
    reveal: num(7, 2, 30, "Seconds to see who goes where, before the game"),
    round: num(180, 10, 900, "Seconds of a game between two turns"),
    shortRound: num(120, 10, 900, "Seconds of a game in the finale"),
    prize: num(0.5, 0, 5, "Stars for whoever wins a game between two turns"),
    result: num(14, 2, 60, "Seconds to see what the game changed on the map"),
    chapter: num(150, 2, 600, "Seconds after a chapter, long enough to open the crates in your ship and look around. Everybody can agree to go on earlier"),
    twist: num(40, 5, 300, "Seconds for the last side to pick the new rule"),
    act: num(150, 20, 600, "Seconds of an act of the finale"),
    absent: num(20, 3, 300, "Seconds after losing the connection before you count as away"),
  },
  view: { bloom: num(0.36, 0, 2, "How strongly bright things glow"), volume: num(0.5, 0, 1) },
  classes: { name: text("Commander") },
  skins: SKIN_FIELDS,
  levels: { name: text("New sides"), pairs: bool(false, "Two people win and lose together") },
  modes: {
    ...(({ friendlyFire: _f, koTarget: _k, timeLimit: _t, teams: _n, ...rest }) => rest)(MODE_FIELDS),
    respawn: bool(true),
    // A war has one winner by itself, see WarSim.forced().
    koTarget: num(100, 1, 100), timeLimit: num(0, 0, 0), teams: num(0, 0, 0),
    winsNeeded: num(1, 1, 1), countdown: num(0, 0, 0), resultsTime: num(1800, 1, 7200, "Seconds that the prizes and graphs stay at the end, if the host does not start something new"),
    about: text("", "Shown in the menu", true),
    chapters: num(4, 1, 40, "Chapters. The players can change it during the war"),
    turns: num(6, 2, 8, "Turns in a chapter"),
    economy: bool(true, "Resources, buildings, fleets and ideas"),
    acts: num(4, 1, 8, "Acts of the finale"),
  },
} as const satisfies Record<string, Record<string, Field>>;
/** Seconds left for the two reminders and the final ticks, if a fleet still needs to leave. */
export const HOLE_ALERT = { repeat: 10, urgent: 5, ticks: 3 };

/** What you can set for a battle without a war around it. */
const BATTLE = {
  acts: num(3, 1, 8, "Acts of the battle. The black hole eats a part of the map after every act but the last"),
  act: num(90, 20, 600, "Seconds of an act"),
  minigames: bool(false, "Everybody plays a game between two acts, for crowns and ships"),
  fleets: num(2, 0, 12, "Fleets that everybody starts with, of four ships each"),
  buildings: num(1, 0, 3, "Level of the forts and shipyards. With 1 they are only in the middle, where nobody lives yet"),
};
export const BATTLE_SPEC = { ...SPEC, modes: { ...(({ chapters: _c, turns: _t, economy: _e, acts: _a, ...rest }) => rest)(SPEC.modes), ...BATTLE } };
export type Battle = EntryOf<typeof BATTLE>;
export type Group = keyof typeof SPEC;
export type Entry<G extends Group> = EntryOf<(typeof SPEC)[G]>;
export type Content = { [G in Exclude<Group, "skins">]: Record<string, Entry<G>> } & { skins: Record<string, SkinDef> };
export type LevelDef = Entry<"levels">;
export const SINGLES: readonly Group[] = ["world", "view"];

export type Goods = Record<Kind, number>;
/** The numbers that decide how a war feels. */
export interface WarRules {
  /** How many chapters the war has. The players can change this during the war, see Campaign.voteLength. */
  chapters: number;
  /** Turns in a chapter. After the last one everybody gets stars and there are crates, and it is a good moment for a break. */
  turns: number;
  /** Resources, buildings, fleets and ideas. Without, only the planets themselves count. */
  economy: boolean;
  /** Whether every new chapter brings a new rule. */
  twists: boolean;
  /** How many of those rules count at once. With more, the oldest one makes room. */
  maxTwists: number;
  /** How much more every chapter is worth than the one before. */
  growth: number;
  star: { planet: number; region: number; gold: number; goal: number; monument: number; wonder: number; traitor: number; rebels: number };
  /** What a home, a planet and a mine give every turn, and how much of each a side can keep. */
  gives: { home: number; planet: number; mine: number; store: number };
  /** Minerals for a fleet and for each level of a building, energy for a gate, all three for a part of a wonder. Every fleet after the second costs `upkeep` energy per turn. A monument costs more than other buildings, and at the market you pay `market` for one of something else. Also science for the first idea and what each next one adds. */
  cost: { fleet: number; building: number; gate: number; upkeep: number; idea: number; ideaMore: number; ideaPlanet: number; wonder: number; monument: number; market: number };
  maxIdeas: number; maxLevel: number; maxWonder: number; maxFleets: number;
  /** How many places better one fleet makes you, and every one after that. */
  escort: { first: number; more: number };
  /** What the things you can find on planets do. */
  finds: { fuel: number; coral: number; spice: number; relic: number };
  /** How many acts the finale has, of two and a half minutes each with a game in between. */
  acts: number;
  /** The most that a ship may bring in every chapter. */
  shipGift: number;
}
export const defaultRules = (): WarRules => ({
  chapters: 4, turns: 6, economy: true, twists: true, maxTwists: 3, growth: 0.5,
  star: { planet: 1, region: 2, gold: 2, goal: 2, monument: 1, wonder: 2, traitor: 2, rebels: 2 },
  gives: { home: 1, planet: 2, mine: 2, store: 30 },
  cost: { fleet: 4, building: 6, gate: 4, upkeep: 1, idea: 10, ideaMore: 8, ideaPlanet: 2, wonder: 18, monument: 11, market: 3 },
  maxIdeas: 5, maxLevel: 3, maxWonder: 5, maxFleets: 8, escort: { first: 1.5, more: 0.5 }, finds: { fuel: 2, coral: 3, spice: 1, relic: 1 }, acts: 4, shipGift: 2,
});
/** What you can pick when you start a war. */
export const LENGTHS: Record<string, { name: string; rules: Partial<WarRules> }> = {
  short: { name: "Quick war", rules: { chapters: 2, economy: false, acts: 3 } },
  every: { name: "Every game once", rules: { chapters: 3, turns: 8, acts: 3 } },
  evening: { name: "One evening", rules: { chapters: 4 } },
  campaign: { name: "Long war", rules: { chapters: 12, acts: 6 } },
};
export const LIMITS = { chapters: [1, 40], turns: [2, 8] } as const;
/** Roughly how long one turn takes, with choosing, one game and the results. */
export const MINUTES_PER_TURN = 3;

export const TWISTS = {
  regions: "Whoever holds a whole region gets extra stars.",
  pacts: "Two sides can promise not to attack each other. Breaking it costs stars, which the victim gets.",
  goals: "Every side picks a secret goal for this chapter.",
  boom: "One kind of planet gives twice as much.",
  coalition: "Everybody can reach the planets of the leader, and they are easier to take.",
  gold: "One planet is worth extra stars this chapter.",
} as const;
export type Twist = keyof typeof TWISTS;

export const BUILDINGS: Record<Exclude<Building, "">, string> = {
  mine: "The planet gives two more every turn, for every level.",
  fort: "When nobody defends it, only somebody in the top half can take it. It also shoots down one fleet that comes alone, and is strong in the finale.",
  yard: "Your fleets cost one mineral less for every yard. In the finale this planet builds faster, for every level.",
  monument: "One more star every chapter, for every level.",
};
export const FOUND: Record<Find, [name: string, about: string]> = {
  fuel: ["Dark fuel", "Your gates cost two energy less."],
  steel: ["Star steel", "One more of your fleets needs no energy."],
  spice: ["Moon spice", "The market asks one less from you."],
  coral: ["Thinking coral", "Your ideas cost three science less."],
  relic: ["Old relics", "One more star every chapter."],
};
export const IDEAS = {
  scouts: "You can go one planet further.",
  guards: "When you defend, your place counts as one better.",
  raiders: "Your attacks never need a place in the top half.",
  rebels: "With fewer than two planets you still earn stars as if you had two.",
  admirals: "One more of your fleets needs no energy.",
  settlers: "Your home gives one more of everything.",
} as const;
export type Idea = keyof typeof IDEAS;

export const GOALS = {
  grow: "Have at least two planets more than at the start of the chapter.",
  hold: "Lose no planet in this chapter, and have at least two.",
  hunter: "Take a planet from the leader.",
  brave: "Win a planet that somebody was defending.",
} as const;
export type Goal = keyof typeof GOALS;

/** So that people can say where they go. */
export const PLANETS = ["Wobble", "Blob", "Grumble", "Noodle", "Kazoo", "Bonk", "Mopsy", "Crumpet", "Zonk", "Tumble", "Peanut", "Gloop", "Waffle", "Snooze", "Bramble", "Hiccup", "Doodle", "Pickle", "Muffin", "Twang", "Plop", "Jelly", "Nutmeg", "Bobbin", "Squeak", "Turnip"] as const;
export const planetName = (i: number): string => PLANETS[i % PLANETS.length];

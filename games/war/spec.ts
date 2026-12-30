import { MODE_FIELDS, SKIN_FIELDS, practiceField, type SkinDef } from "../../core/shared/common.ts";
import { anyway, bool, fair, num, text, type EntryOf, type Field } from "../../core/shared/fields.ts";
import type { Building, Kind, Find } from "./map.ts";
export { LAWS, TITLES, type Law } from "../../core/shared/laws.ts";
export type { Idea } from "./deck.ts";

/** What can be tuned in the console. The rules themselves are further down. */
export const SPEC = {
  world: {
    expert: fair(anyway, bool(false, "Expert bots plan their purchases and fleet orders in War and the Last Battle. Minigames keep their own difficulty")),
    turnTimer: fair(anyway, bool(true, "Limit planning time. Turn it off to wait for everyone to pick a planet and, in games with resources, end their turn.")),
    without: fair(anyway, text("", "Games that the war leaves out, with commas between them, like minigames/chairs. Everything new takes part by itself", true)),
    bigGames: fair(anyway, num(1, 0, 8, "Big games in a chapter, spread over its turns. The last turn is one of them. 0 = only small games")),
    choose: num(60, 5, 600, "Seconds to choose a planet. Somebody who plays with bots only has no clock at all"),
    think: num(60, 0, 600, "Seconds more when there are resources to spend"),
    warn: num(20, 5, 60, "At this many seconds before the end of a turn the clock gets clearer"),
    bell: num(10, 3, 30, "And here everybody who did not choose yet has to be on the map"),
    ready: num(3, 1, 30, "Seconds to the bell when everybody has ended their turn"),
    reveal: num(7, 2, 30, "Seconds to see who goes where, before the game"),
    round: num(180, 10, 900, "Seconds of a game between two turns"),
    shortRound: num(120, 10, 900, "Seconds of a game in the finale"),
    prize: num(0.5, 0, 5, "Stars for whoever wins a game between two turns"),
    result: num(26, 2, 60, "Seconds to see what the game changed on the map, and to read it. Everybody can agree to go on earlier"),
    chapter: num(150, 2, 600, "Seconds after a chapter, long enough to open your bags and loot boxes and look around. Everybody can agree to go on earlier"),
    twist: num(40, 5, 300, "Seconds for the last side to pick the new rule"),
    act: num(150, 20, 600, "Seconds of an act of the finale"),
    absent: num(20, 3, 300, "Seconds after losing the connection before you count as away"),
    practice: practiceField(60),
  },
  view: { bloom: num(0.36, 0, 2, "How strongly bright things glow"), volume: num(0.5, 0, 1) },
  classes: { name: text("Commander") },
  skins: SKIN_FIELDS,
  levels: { name: text("New sides"), pairs: bool(false, "Two people win and lose together") },
  modes: {
    ...(({ friendlyFire: _f, koTarget: _k, timeLimit: _t, teams: _n, maxTeams: _m, ...rest }) => rest)(MODE_FIELDS),
    respawn: bool(true),
    // A war has one winner by itself, see WarSim.forced().
    koTarget: num(100, 1, 100), timeLimit: num(0, 0, 0), teams: num(0, 0, 0),
    winsNeeded: num(1, 1, 1), countdown: num(0, 0, 0), resultsTime: num(1800, 1, 7200, "Seconds that the prizes and graphs stay at the end, if the host does not start something new"),
    about: text("", "Shown in the menu", true),
    chapters: num(4, 1, 40, "Chapters. The players can change it during the war"),
    turns: num(6, 2, 8, "Turns in a chapter"),
    economy: fair(anyway, bool(true, "Resources, buildings, fleets and ideas")),
    pace: fair(anyway, num(1, 1, 3, "How fast everybody grows: what a home and every planet give in a turn, and what everybody starts with, is this many times as much")),
    tech: fair(anyway, bool(true, "Technologies to learn. Only with resources")),
    leaders: fair(anyway, bool(true, "Everybody picks a leader. Only with resources")),
    events: fair(anyway, bool(true, "Events, votes and comets. Only with resources")),
    twists: fair(anyway, bool(true, "Every new chapter brings a new rule")),
    hold: num(0, 0, 10, "Stars for staying at a planet of your own and keeping it when somebody attacks"),
    acts: num(4, 1, 8, "Maximum acts of the finale"),
  },
} as const satisfies Record<string, Record<string, Field>>;
/** Seconds left for the two reminders and the final ticks, if a fleet still needs to leave. */
export const HOLE_ALERT = { repeat: 10, urgent: 5, ticks: 3 };
/** How the black hole eats. `first` is how long the first planet takes in seconds, and every next one comes `next` later. The camera leans in this much, and shakes this much of its distance. */
export const HOLE_MEAL = { tremble: 0.45, first: 1.7, next: 0.32, lean: 0.24, shake: 0.0042 };

/** Seconds at the start of the last battle in which nobody can attack a planet that belongs to somebody. Long enough to look around and take a free one. */
export const SHIELD = 22;
/** Time between two orders by an Expert opponent in the Last Battle. */
export const EXPERT_ORDER_SECONDS = 3;

/** What you can set for a battle without a war around it. */
const BATTLE = {
  countdown: num(12, 1, 30, "Seconds to look at the map before it begins. Everybody can agree to begin earlier"),
  acts: num(3, 1, 8, "Maximum acts of the battle. The black hole eats a part of the map after every act but the last"),
  act: num(90, 20, 600, "Seconds of an act"),
  minigames: bool(false, "Everybody plays a game between two acts, for crowns and ships"),
  fleets: num(2, 0, 12, "Fleets that everybody starts with, of four ships each"),
  buildings: num(1, 0, 3, "Level of the forts and shipyards. With 1 they are only in the middle, where nobody lives yet"),
};
export const BATTLE_SPEC = { ...SPEC, modes: { ...(({ chapters: _c, turns: _t, economy: _e, hold: _h, acts: _a, ...rest }) => rest)(SPEC.modes), ...BATTLE } };
export type Battle = EntryOf<typeof BATTLE>;
/** What the last battle is about, in a few words. */
export const BATTLE_GOAL = "Take planets for crowns";
/**
 * Practice of the last battle: a small map for two. `near`: how far the planets in front of the ships are from the black hole. `middle`, `aside`: where the four in the middle are.
 * `ships`: how many everybody has. `guard`: how few are on the planet next to you, and `others`: on the one next to the bot. `keen`: how often the bot looks for something to do,
 * per second, once you took your first planet. `act`: seconds until it begins again.
 */
export const PRACTICE_MAP = { near: 2.15, middle: 0.95, aside: 1.2, ships: 10, guard: 2, others: 3, keen: 0.12, act: 600 };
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
  /** Turns in a chapter. After the last one everybody gets stars and there are loot boxes, and it is a good moment for a break. */
  turns: number;
  /** Resources, buildings, fleets and ideas. Without, only the planets themselves count. */
  economy: boolean;
  /** How many times as much everybody gets in a turn, and has at the start. */
  pace: number;
  /** Whether there are technologies, and leaders. */
  tech: boolean; leaders: boolean;
  /** Whether every new chapter brings a new rule. */
  twists: boolean;
  /** How many of those rules count at once. With more, the oldest one makes room. */
  maxTwists: number;
  /** How much more every chapter is worth than the one before. */
  growth: number;
  star: { planet: number; region: number; gold: number; goal: number; monument: number; wonder: number; traitor: number; rebels: number;
    /** For every title you hold at the end of a chapter. */
    title: number;
    /** Every chapter: for a trade route, for a planet whose natives joined by themselves, and for a technology of the third step. */
    route: number; friend: number; /** For a planet that was theirs since the chapter began. */ kept: number; /** For a side that attacked nobody the whole chapter, and what every such chapter in a row before it adds. */ peace: number; peaceMore: number; /** For every part of a palace. */ palace: number; masterpiece: number;
    /** At once: for taking a planet from the leader, for the comet, for a monster, and for a plan that needs a win. */
    bounty: number; comet: number; monster: number; allin: number };
  /** What a home, a planet and a mine give every turn, and how much of each a side can keep. Also per planet of a sector that is all yours, of everything for natives that joined you, for a trade route and for whoever is last. */
  gives: { home: number; planet: number; mine: number; store: number; sector: number; natives: number; route: number; aid: number };
  /** Minerals for a fleet and for each level of a building, energy for a gate, all three for a part of a wonder. Every fleet after the second costs `upkeep` energy per turn. A monument costs more than other buildings, and at the market you pay `market` for one of something else. Also science for the first idea and what each next one adds. */
  cost: { fleet: number; building: number; gate: number; upkeep: number; idea: number; ideaMore: number; ideaPlanet: number; wonder: number; monument: number; market: number;
    /** Energy for natives and for a trade route, and science for three other cards. */
    natives: number; route: number; shuffle: number; /** Of all three, for the first part of a palace and what every next one adds. */ palace: number; palaceMore: number };
  maxIdeas: number; maxLevel: number; maxPalace: number; maxWonder: number; maxFleets: number;
  /** What helps at one planet: that many fleets, and as much again from forts and cards. It is half of the people minus one, but never less than `least` or more than `most`. Whoever comes to take a planet may always bring `raid` fleets. Together it is never more than the fleets alone, or `more` on top of `least` or `raid`. */
  help: { least: number; raid: number; more: number; most: number };
  /** An empire with more planets than `free` has less Defence everywhere: `each` for every one above it. */
  spread: { free: number; each: number };
  /** How much more Defence a monster has than others who live somewhere, and what the wall of cheese adds. */
  tough: { monster: number; cheese: number };
  /** What a fleet must have done for each rank. */
  escort: { learn: number[] };
  /** The tactics in a war without resources, in stars. `stake` is what All In costs when it fails. For the others see `plans`. */
  bets: { boast: number; shame: number; feud: number; feudLeader: number; notes: number; rest: number; tan: number; allin: number; stake: number };
  /** Winning or losing a bet on yourself, a grudge, what notes give when you beat your usual place and when you don't, a day off and what the top half gets on top, and what all in costs. */
  plans: { boast: number; shame: number; feud: number; feudLeader: number; notes: number; scribble: number; rest: number; tan: number; allin: number };
  /** What a failed attack teaches: this much science. */
  lesson: number;
  /** For staying at a planet of your own that nobody attacks: this much of what it makes, and one more for everybody who ends below you. */
  work: { least: number; most: number };
  /** Of what a planet makes for whoever gets there first, and of everything for beating a monster or pirates. */
  loot: { look: number; monster: number; pirates: number };
  /** Which turns of a chapter bring an event for everybody, a vote and a comet. A vote and the bounty on the leader start in chapter two. */
  turnsOf: { event: number[]; vote: number[]; comet: number[] };
  /** What the things you can find on planets do. */
  finds: { fuel: number; coral: number; spice: number; relic: number };
  /** Stars for a planet of your own where you stayed, somebody attacked, and it is still yours. */
  hold: number;
  /** How many acts the finale has, of two and a half minutes each with a game in between. */
  acts: number;
  /** The most that a ship may bring in every chapter. */
  shipGift: number;
}
export const defaultRules = (): WarRules => ({
  chapters: 4, turns: 6, economy: true, pace: 1, tech: true, leaders: true, twists: true, maxTwists: 3, growth: 0.3,
  star: { planet: 1, region: 2, gold: 2, goal: 2, monument: 1, wonder: 3, traitor: 2, rebels: 3, title: 2, route: 1, friend: 2, kept: 1, peace: 5, peaceMore: 2, palace: 1, masterpiece: 2, bounty: 1, comet: 1, monster: 1, allin: 1 },
  gives: { home: 2, planet: 2, mine: 2, store: 30, sector: 1, natives: 1, route: 1, aid: 2 },
  cost: { fleet: 5, building: 6, gate: 4, upkeep: 1, idea: 4, ideaMore: 4, ideaPlanet: 1, wonder: 5, monument: 8, market: 3, natives: 5, route: 3, shuffle: 2, palace: 3, palaceMore: 2 },
  maxIdeas: 18, maxLevel: 3, maxWonder: 3, maxPalace: 5, maxFleets: 8, help: { least: 1, raid: 2, more: 1, most: 3 }, spread: { free: 3, each: 1 }, tough: { monster: 1, cheese: 2 }, escort: { learn: [1, 3, 6] },
  plans: { boast: 4, shame: 2, feud: 4, feudLeader: 7, notes: 8, scribble: 2, rest: 2, tan: 2, allin: 4 }, bets: { boast: 1, shame: 0.5, feud: 0.5, feudLeader: 1, notes: 1, rest: 0.5, tan: 0.5, allin: 1, stake: 0.5 }, lesson: 2, work: { least: 3, most: 8 }, loot: { look: 2, monster: 4, pirates: 3 }, turnsOf: { event: [2, 5], vote: [3], comet: [4, 7] }, finds: { fuel: 2, coral: 3, spice: 1, relic: 1 }, hold: 0, acts: 4, shipGift: 2,
});
/** What you can pick when you start a war. */
export const LENGTHS: Record<string, { name: string; rules: Partial<WarRules> }> = {
  short: { name: "Quick war", rules: { chapters: 2, economy: false, hold: 2, acts: 3 } },
  every: { name: "Every game once", rules: { chapters: 3, turns: 8, acts: 4 } },
  evening: { name: "One evening", rules: { chapters: 4 } },
  campaign: { name: "Long war", rules: { chapters: 12, acts: 6 } },
  // The host changes this one in the lobby.
  own: { name: "Your own war", rules: { chapters: 2, pace: 2, acts: 3 } },
};
/** What an event gives in place of a fleet if there is no room for one. */
export const FULL_FLEET_ENERGY = 4;
export const LIMITS = { chapters: [1, 40], turns: [2, 8] } as const;
/** Roughly how long one turn takes, with choosing, one game and the results. */
export const MINUTES_PER_TURN = 3;
/** Roughly how long a war takes in minutes. A big game takes a few minutes more than a small one, and every act of the last battle has a game too. */
export const minutesOf = (w: { chapters: number; turns: number; acts: number }, bigs: number): number => w.chapters * (w.turns * MINUTES_PER_TURN + Math.max(0, Math.min(w.turns, bigs) - 1) * 4) + w.acts * 3;

export const TWISTS = {
  regions: "Whoever holds a whole sector gets extra stars.",
  pacts: "Two sides can promise not to attack each other. Breaking it costs stars, which the victim gets.",
  goals: "Every side picks a secret goal for this chapter.",
  boom: "One kind of planet gives twice as much.",
  coalition: "Everybody can reach the planets of the leader, and they have 1 less Defence.",
  gold: "One planet is worth extra stars this chapter.",
} as const;
export type Twist = keyof typeof TWISTS;

export const BUILDINGS: Record<Exclude<Building, "">, string> = {
  mine: "The planet gives two more every turn, for every level.",
  fort: "The planet has 1 more Defence for every level, up to the limit for help. It is also strong in the finale.",
  yard: "Your fleets cost one mineral less for every yard. In the finale this planet builds faster, for every level.",
  monument: "One more star every chapter, for every level.",
};
export const FOUND: Record<Find, [name: string, about: string]> = {
  fuel: ["Dark fuel", "Your gates cost two energy less."],
  steel: ["Star steel", "One more of your fleets needs no energy."],
  spice: ["Moon spice", "The market asks one less from you."],
  coral: ["Thinking coral", "Technologies cost three science less."],
  relic: ["Old relics", "One more star every chapter."],
};
export const GOALS = {
  grow: "Have at least two planets more than at the start of the chapter.",
  hold: "Lose no planet in this chapter, and have at least two.",
  hunter: "Take a planet from the leader.",
  brave: "Win a planet that somebody was defending.",
} as const;
export type Goal = keyof typeof GOALS;

/** So that people can say where they go. */
export const PLANETS = ["Wobble", "Blob", "Grumble", "Noodle", "Fudge", "Bonk", "Mopsy", "Crumpet", "Zonk", "Tumble", "Peanut", "Gloop", "Waffle", "Snooze", "Bramble", "Hiccup", "Doodle", "Pickle", "Muffin", "Twang", "Plop", "Jelly", "Nutmeg", "Bobbin", "Squeak", "Turnip"] as const;
export const planetName = (i: number): string => PLANETS[i % PLANETS.length];

/** Which turns of a chapter have a big game. They are spread out, and the last turn always is one, unless there are none. */
export function bigTurn(turn: number, turns: number, often: number): boolean {
  const n = Math.min(turns, Math.max(0, often)), upTo = (t: number) => Math.floor((t * n) / turns);
  return turn >= turns ? n > 0 : upTo(turn) > upTo(turn - 1);
}

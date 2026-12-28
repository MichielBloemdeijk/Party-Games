import type { Boost, Plus } from "./campaign.ts";
import type { Kind } from "./map.ts";

/** Everything you can pick, meet or build in a war: only names, texts and amounts. What they do is in campaign.ts. Every picture has the same name as what is here. */

export type Part = Partial<Record<Kind, number>>;

// ---------------------------------------------------------------- technologies

/** Three branches of three steps. A step opens once you know as many technologies of that branch as its number minus one. */
export const BRANCHES = { fight: "Fists", make: "Machines", folk: "Friends" } as const;
export type Branch = keyof typeof BRANCHES;
interface Tech { name: string; branch: Branch; tier: 1 | 2 | 3; about: string }
export const TECHS = {
  raiders: { name: "Daredevils", branch: "fight", tier: 1, about: "To take a planet that nobody defends, your place counts as one better." },
  guards: { name: "Big Dogs", branch: "fight", tier: 1, about: "When you defend, your place counts as one better." },
  ambush: { name: "Sneaky Socks", branch: "fight", tier: 2, about: "When you attack, your place counts as one better." },
  drill: { name: "Boot Camp", branch: "fight", tier: 2, about: "Your fleets learn twice as fast, and new ones start as veterans." },
  domino: { name: "Domino", branch: "fight", tier: 3, about: "Take a planet from the top third, and a free one next to it is yours too." },
  cannons: { name: "Silly Big Guns", branch: "fight", tier: 3, about: "Every extra fleet you bring counts as a whole place." },
  settlers: { name: "Cozy Home", branch: "make", tier: 1, about: "Your home gives one more of everything." },
  drills: { name: "Bigger Drills", branch: "make", tier: 1, about: "Every planet with a mine gives two more." },
  admirals: { name: "Frying Oil", branch: "make", tier: 2, about: "Two more of your fleets need no energy." },
  robots: { name: "Robot Builders", branch: "make", tier: 2, about: "Buildings, wonders and your palace cost a third less." },
  night: { name: "Night Shift", branch: "make", tier: 3, about: "Finish in the top half, and every planet gives one more." },
  copy: { name: "Copy Machine", branch: "make", tier: 3, about: "Buy a fleet and get a second one for free." },
  scouts: { name: "Long Legs", branch: "folk", tier: 1, about: "You can go one planet further." },
  charm: { name: "Good Manners", branch: "folk", tier: 1, about: "Natives join you for half the price, and a trade route brings you more." },
  rebels: { name: "Rebel Songs", branch: "folk", tier: 2, about: "With fewer than three planets you still earn stars as if you had three." },
  postcards: { name: "Postcards", branch: "folk", tier: 2, about: "A sector that is all yours gives a star every chapter." },
  fame: { name: "World Famous", branch: "folk", tier: 3, about: "Every title gives you one more star." },
  culture: { name: "Better Music", branch: "folk", tier: 3, about: "After every chapter one planet next to you, without a fort or fleet, joins you." },
} as const satisfies Record<string, Tech>;
export type Idea = keyof typeof TECHS;
export const IDEA_IDS = Object.keys(TECHS) as Idea[];

// ---------------------------------------------------------------- leaders

/** Who leads your empire: one thing better, one thing worse. */
export const LEADERS = {
  waffle: { name: "Admiral Waffle", good: "Starts with two more fleets.", bad: "Buildings cost two more." },
  soup: { name: "Professor Soup", good: "Two more science every turn.", bad: "When you defend, your place counts as one worse." },
  thunder: { name: "Granny Thunder", good: "When you attack, your place counts as one better.", bad: "Technologies cost three more." },
  nap: { name: "Captain Nap", good: "Planets you leave alone are always guarded.", bad: "Technologies cost two more." },
  glitter: { name: "Queen Glitter", good: "Wonders and your palace cost a third less.", bad: "Fleets cost one more." },
  handshake: { name: "Mayor Handshake", good: "Natives join you for half the price, and you can have two trade routes.", bad: "You need a place in the top third to take a planet from somebody." },
  oops: { name: "Doctor Oops", good: "Picks from five technologies, and they cost two less.", bad: "Starts with one fleet less." },
  crumb: { name: "Baron Crumb", good: "Taking a planet from somebody also gives four of what it makes.", bad: "Your home gives one energy less." },
  fang: { name: "Uncle Fang", good: "Monsters are easy: the top half is enough, and you get double.", bad: "Natives never join you." },
  sunny: { name: "Sister Sunny", good: "A day off gives you twice as much.", bad: "You can hold only 20 of everything." },
} as const;
export type Leader = keyof typeof LEADERS;

// ---------------------------------------------------------------- what the game of this turn means for you

export const PLANS = {
  boast: { name: "Big Mouth", about: "Say you end in the top third. Right: 4 of everything. Wrong: you lose 2 of everything." },
  feud: { name: "Grudge", about: "Pick somebody. End above them and take 4 from them, end below and they take it from you. From the leader you take 7." },
  study: { name: "Take Notes", about: "Beat your own usual place and get 8 science. If you don't, you still get 2." },
  allin: { name: "All In", about: "Costs 4 energy. Win your fight and get a star at once. With nobody to fight you have to end in the top third." },
  dayoff: { name: "Day Off", about: "You get 2 of everything, and 4 if you still end in the top half. You stay home: you win and defend no planet yourself." },
} as const;
export type Plan = keyof typeof PLANS;

// ---------------------------------------------------------------- titles

/** There is one of each. You have to do better than whoever has it, and at the end of a chapter it gives stars. */
export const HONOURS = {
  champion: { name: "The Champion", about: "Best in the games of this chapter", unit: "points" },
  brain: { name: "The Brain", about: "Most technologies", unit: "technologies" },
  builder: { name: "The Builder", about: "Most levels of buildings and parts of wonders", unit: "levels" },
  admiral: { name: "The Admiral", about: "Strongest fleets", unit: "strength" },
  explorer: { name: "The Explorer", about: "Most places discovered, natives won and monsters beaten", unit: "finds" },
  diplomat: { name: "The Diplomat", about: "Most trade routes, promises and native friends", unit: "friends" },
} as const;
export type Title = keyof typeof HONOURS;
export const TITLE_IDS = Object.keys(HONOURS) as Title[];

// ---------------------------------------------------------------- wonders

/** Only one side can have each. Whoever takes the planet takes the wonder. */
export const WONDERS = {
  disco: { name: "The Giant Disco Ball", about: "Finish first in a game and get 3 of everything." },
  kettle: { name: "The Cosmic Kettle", about: "Every planet of yours gives one more." },
  telescope: { name: "The Nosy Telescope", about: "You can go to any planet, and you see all secrets." },
  duck: { name: "The Golden Duck", about: "Your fleets are never lost. They just fly home." },
  library: { name: "The Endless Library", about: "Technologies cost a third less, and you pick from four." },
  cheese: { name: "The Great Wall of Cheese", about: "All your planets are always guarded." },
  elevator: { name: "The Moon Elevator", about: "Fleets cost half, and gates are free." },
  statue: { name: "The Statue of You", about: "Two more stars every chapter." },
} as const;
export type Wonder = keyof typeof WONDERS;
export const WONDER_IDS = Object.keys(WONDERS) as Wonder[];

// ---------------------------------------------------------------- who lives on a planet that nobody owns

export const GUESTS = {
  natives: { name: "Natives", about: "Pay them to join you, or win here from the top half. As friends they give one more of everything, and two stars every chapter." },
  monster: { name: "Space monster", about: "Only somebody in the top third beats it. That gives a star and a lot of loot." },
  pirates: { name: "Pirates", about: "Every turn they steal from whoever lives next to them. Win from the top half and their loot is yours." },
} as const;
export type Guest = keyof typeof GUESTS;

// ---------------------------------------------------------------- events with a choice

/** `also`: something that is not a number. `luck`: how often it works out, and otherwise you get nothing or lose `oops`. */
export interface Choice { say: string; pay?: Part; get?: Part; also?: Also; luck?: number; oops?: Part }
export type Also = "fleet" | "train" | "star" | "mine" | "gate" | "sale" | "look" | "dare" | "lose";
export const ALSO: Record<Also, string> = { fleet: "a fleet", train: "your fleets learn", star: "a star", mine: "a free mine", gate: "go anywhere this turn", sale: "next technology half price", look: "see all secrets", dare: "a star if you end in the top half now", lose: "lose a fleet" };
export interface Event { name: string; text: string; choices: Choice[] }
/** The last choice is what happens when somebody does not answer. */
export const EVENTS = {
  sheep: { name: "A sheep on the radar", text: "It floats past your window and it looks hungry. Your crew wants to keep it.", choices: [{ say: "Welcome aboard", pay: { energy: 3 }, also: "train" }, { say: "Sell the wool", get: { minerals: 3 } }] },
  wreck: { name: "The old wreck", text: "A ship without a crew. The coffee is still warm.", choices: [{ say: "Fix it up", pay: { energy: 5 }, also: "fleet" }, { say: "Take it apart", get: { minerals: 5 } }] },
  show: { name: "You are on TV", text: "A camera crew follows you today. They want a hero. Or a good disaster.", choices: [{ say: "Watch me win", also: "dare" }, { say: "Sell the rights", get: { energy: 4 } }] },
  egg: { name: "A very big egg", text: "It is warm, and something knocks from the inside.", choices: [{ say: "Hatch it", luck: 0.5, also: "fleet", oops: { minerals: 3 } }, { say: "Omelette", get: { energy: 4 } }] },
  casino: { name: "Casino Moon", text: "The lights blink, the drinks are free, and the crocodile deals the cards.", choices: [{ say: "Play", pay: { energy: 4 }, luck: 0.5, get: { energy: 12 } }, { say: "Only the buffet", get: { energy: 1, minerals: 1, science: 1 } }] },
  strike: { name: "Strike!", text: "Your miners sit on the floor. They want longer breaks and shorter hours.", choices: [{ say: "Give them a sofa", pay: { energy: 4 }, also: "mine" }, { say: "Wait it out", pay: { minerals: 2 } }] },
  machine: { name: "The vending machine", text: "It hums in the middle of nowhere. It ate somebody's coin.", choices: [{ say: "Kick it", luck: 0.6, get: { minerals: 8 }, oops: { energy: 2 } }, { say: "Read the manual", get: { science: 3 } }] },
  birthday: { name: "Somebody's birthday", text: "Nobody knows whose, but there are balloons everywhere.", choices: [{ say: "The biggest party ever", pay: { energy: 5, minerals: 5, science: 5 }, also: "star" }, { say: "Just cake", get: { energy: 2, minerals: 2 } }] },
  wormhole: { name: "A hole in space", text: "It leads anywhere. The last person who tried came back with a different hat.", choices: [{ say: "Jump in", also: "gate" }, { say: "Measure it", get: { science: 5 } }] },
  teacher: { name: "The substitute teacher", text: "She knows everything, and she wants it quiet.", choices: [{ say: "Do the homework", pay: { minerals: 4 }, also: "sale" }, { say: "Copy the answers", get: { science: 3 } }] },
  gnome: { name: "The gnome", text: "It was not there yesterday. It points at the stars, and it winks.", choices: [{ say: "Follow the finger", pay: { science: 2 }, also: "look" }, { say: "Do not look back", get: { minerals: 3 } }] },
  duckling: { name: "A thousand ducks", text: "Your harbour is full of rubber ducks. All of them are staring at you.", choices: [{ say: "Teach them to fly", pay: { minerals: 6 }, also: "fleet" }, { say: "Sell them", get: { energy: 2, minerals: 2 } }] },
  toilet: { name: "Out of order", text: "The only toilet on your best ship is broken. Morale is low.", choices: [{ say: "A golden one", pay: { minerals: 5 }, also: "train" }, { say: "Hold it in", pay: { energy: 2 } }] },
  crab: { name: "The crab lawyer", text: "He found a mistake in your contract. Sideways, of course.", choices: [{ say: "See you in court", luck: 0.55, get: { energy: 5, minerals: 5 }, oops: { energy: 3, minerals: 3 } }, { say: "Pay the crab", pay: { energy: 1, minerals: 1 } }] },
} as const satisfies Record<string, Event>;
export type EventId = keyof typeof EVENTS;
export const EVENT_IDS = Object.keys(EVENTS) as EventId[];

// ---------------------------------------------------------------- the council

/** Everybody votes. Whoever is last counts double. It counts from the next turn on. */
export const MOTIONS = {
  tax: { name: "Tax the rich?", yes: "The leader gives 3 of everything to whoever is last", no: "Everybody gets 2 of everything" },
  parade: { name: "What about the fleets?", yes: "Every fleet learns a lot", no: "Everybody gets a free fleet" },
  borders: { name: "Open the borders?", yes: "Next turn everybody can go one planet further", no: "Everybody gets 5 energy" },
  fair: { name: "A science fair?", yes: "Everybody gets 5 science", no: "Whoever wins this game gets 15 science" },
  medal: { name: "One star to give away", yes: "For whoever is last", no: "For whoever wins this game" },
  holiday: { name: "A holiday?", yes: "Next turn nobody can take a planet from somebody", no: "Next turn every attack can win, from any place" },
} as const;
export type Motion = keyof typeof MOTIONS;
export type Mood = "" | "far" | "peace" | "wild";

// ---------------------------------------------------------------- names

export const SECTORS = ["Sofa Sector", "Pancake Reach", "Left Sock Belt", "Gravy Cluster", "Tuesday Nebula", "Lost Keys", "Soggy Corner", "Elbow of Orion", "Snack Belt", "Quiet Bit", "Wobbly Arm", "Back Garden"] as const;
export const sectorName = (region: number): string => SECTORS[region % SECTORS.length];
export const FLEET_NAMES = ["Soggy Biscuits", "Team Pyjama", "Flying Forks", "Angry Ducks", "Loose Screws", "Bad Parkers", "Night Snacks", "Left Shoes", "Big Spoons", "Tiny Terrors", "Mild Sauce", "Hot Potatoes", "Nap Squad", "Wet Towels", "Lost Luggage", "Second Lunch", "Loud Chewers", "Broken Umbrellas", "Free Samples", "Odd Socks", "Cold Pizza", "Late Again", "No Refunds", "Garden Gnomes"] as const;
export const fleetName = (n: number): string => FLEET_NAMES[n % FLEET_NAMES.length];
export const RANKS = ["Rookies", "Veterans", "Heroes", "Legends"] as const;

/** What makes somebody count better or worse at a planet than their place in the game. */
export const BOOSTS: Record<Boost, string> = { fleet: "fleet", claim: "claim", tech: "technology", leader: "leader", size: "big empire" };
/** "+2 places: fleet and leader", so that a result never contradicts the game without saying why. */
export const plusText = ({ n, from }: Plus): string => `${n > 0 ? "+" : "−"}${Math.abs(n)} ${Math.abs(n) === 1 ? "place" : "places"}${from.length ? `: ${from.map((b) => BOOSTS[b]).join(from.length > 2 ? ", " : " and ")}` : ""}`;

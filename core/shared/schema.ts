import { schema, t, type SchemaType } from "@colyseus/schema";

/** Live state of one weapon slot. */
export const Slot = schema({
  weapon: t.string().default(""),
  ammo: t.uint8().default(0),
  reload: t.float32().default(0),
  cd: t.float32().default(0),
}, "Slot");
export type Slot = SchemaType<typeof Slot>;

/** What the core needs to know about a player in any game. Spread it into the Player schema of a game, and add the rest there. */
export const playerFields = () => ({
  name: t.string().default(""),
  cls: t.string().default(""),
  color: t.uint8().default(0), // unique per player
  skin: t.string().default("rookie"),
  team: t.uint8().default(0), // from 1, only used when the mode has teams
  host: t.boolean().default(false),
  owner: t.boolean().default(false), // plays on the PC that runs the server
  ready: t.boolean().default(false),
  inGame: t.boolean().default(true), // false = still in the menu while a match runs
  bot: t.boolean().default(false),
  alive: t.boolean().default(true),
  aim: t.float64().default(0),
  a: t.ref(Slot),
  b: t.ref(Slot),
  dashCd: t.float64().default(0),
  barrierCd: t.float32().default(0),
  wins: t.uint8().default(0),
  kos: t.uint16().default(0), // or whatever else the game counts as points
  falls: t.uint16().default(0),
});

/** What the core needs to know about the state of any game. Spread it into the state schema, next to `players: t.map(Player)`. */
export const matchFields = (start: { mode: string; level: string; bots: number }) => ({
  mode: t.string().default(start.mode), // id in content.modes
  level: t.string().default(start.level), // id in content.levels
  split: t.uint8().default(0), // how the host divides people, see split.ts
  phase: t.string().default("lobby"), // lobby | countdown | playing | results
  timer: t.float32().default(0),
  practice: t.uint8().default(0), // PRACTICE in match.ts
  rehearse: t.string().default(""), // when to practise: first | always | never, or empty where nobody can choose that
  random: t.string().default(""), // does the game choose another place every time: on | off, or empty where there is nothing to choose
  plan: t.string().default(""), // several matches after each other as JSON, see plan.ts
  planIndex: t.uint8().default(0), // which of those this is
  roundRanks: t.string().optional(), // public places in a borrowed game, see RoundRanks
  winner: t.string().default(""),
  teamWins: t.array("uint8"), // by team number
  joinUrl: t.string().default(""),
  botMode: t.string().default("wander"), // still | wander | fight
  botCount: t.uint8().default(start.bots),
  openAdmin: t.boolean().default(false), // everyone may use the console, not just the host
  content: t.string().default("{}"), // the whole live content library as JSON
});

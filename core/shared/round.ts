import type { SignedLaw } from "./laws.ts";
import type { PlayerResult } from "./result.ts";

/** Somebody who has to be in a round, the way they look in the game that asked for it. */
export interface RoundPlayer {
  id: string; name: string; color: number; skin: string;
  /** Partners in the game that asked for the round. */ mates?: string[];
  /** When the round uses the same sides, stay with those partners. */ team?: number;
}
/**
 * Puts partners on the same side, for a game with teams. By id, and empty when nobody has a partner here or when all of them are partners.
 * Everybody's own side when there are no more of those than `most`. Otherwise sides share, as evenly as partners allow.
 */
export function partnerTeams(people: readonly RoundPlayer[], most: number): Record<string, number> {
  const here = new Map(people.map((p) => [p.id, p])), seen = new Set<string>(), crews: string[][] = [];
  for (const { id } of people) {
    if (seen.has(id)) continue;
    const crew = [id]; seen.add(id);
    for (const one of crew) for (const m of here.get(one)!.mates ?? []) if (here.has(m) && !seen.has(m)) { seen.add(m); crew.push(m); }
    crews.push(crew);
  }
  if (most < 2 || crews.length < 2 || crews.length === people.length) return {};
  let best: string[][] = crews, uneven = Infinity;
  if (crews.length > most) for (let n = Math.floor(most); n >= 2; n--) {
    const teams = Array.from({ length: n }, (): string[] => []);
    for (const crew of [...crews].sort((a, b) => b.length - a.length)) teams.reduce((a, b) => (b.length < a.length ? b : a)).push(...crew);
    const sizes = teams.map((t) => t.length), ratio = Math.max(...sizes) / Math.min(...sizes);
    if (ratio < uneven) { uneven = ratio; best = teams; }
  }
  return Object.fromEntries(best.flatMap((team, i) => team.map((id) => [id, i + 1])));
}
/**
 * What a round is about, for everybody who plays it. Whoever asks for the round fills it in, and the game that is played only shows it:
 * before the start, small during the round, and big at the end.
 */
export interface Stake {
  /** Two to four big words, like "Battle for Grumble". */
  title: string;
  /** What follows the name of whoever wins it, like "takes Grumble": a verb with an s, because the winner reads "You take Grumble". Empty when only the game that asked can tell who that is. */
  prize: string;
  /** A short line below the title. */
  about?: string;
  /** By id: what it is about for one person, instead of `about`. */
  own?: Record<string, string>;
  /** The colour of what it is about, and the two colours of a planet to draw next to its name. */
  color?: string; planet?: [string, string];
  /** The ids of those who can win it. Left out: everybody. */
  wants?: string[];
  /** Who has it already, and keeps it when nobody who wants it comes before them: `keeps` follows their name, like "keeps Grumble". */
  holder?: string; keeps?: string;
  /** Only the first so many can take it. */
  top?: number;
  /** By id: how many places better somebody counts, for example because of a fleet. */
  ahead?: Record<string, number>;
  /** By id: what somebody plays for themselves. This is what they see biggest, because everybody cares most about their own. */
  goals?: Record<string, Goal>;
  /** Show the caller's individual places, including each member of a team. */
  individual?: string;
  /** What whoever wins the round always gets, like "+10 points". With `pays` (what every place is worth) people who share the win read what is left of it. */
  spoils?: string; pays?: number[]; multipliers?: Record<string, number>;
}
/** What one person plays for in a round, against whom, and what it takes. */
export interface Goal {
  /** Two to four big words, like "Take Mopsy!". */
  title: string;
  /** One short line: what it takes. */
  about?: string;
  /** Two colours of a planet to draw next to it. Left out: a star. */
  planet?: [string, string];
  /** The ids of those who want the same thing, or who have it. */
  foes?: string[];
  /** The ids of those on the same side. The best of them counts. */
  mates?: string[];
  /** The ids of foes who lose when they come just as far. Against all others that is a loss, or a win when it is theirs already. */
  even?: string[];
  /** It is theirs already, so others have to come before them. */
  holds?: boolean;
  /** Whoever wants to take it has to be among the first so many. */
  top?: number;
  /** By id of a foe: how far down they can still take it, when that is not the same for everybody. */
  tops?: Record<string, number>;
  /** By id: how many places better somebody counts. */
  ahead?: Record<string, number>;
  /** For points, by id of a foe: how many somebody is behind them, below 0 when they are in front, and what every place is worth. The foe who ends highest counts. */
  behind?: Record<string, number>; pays?: number[]; multipliers?: Record<string, number>;
  /** What it says when it worked, like "Mopsy is yours!", and when it did not. Left out when only the game that asked can tell. `tied` is for points: nobody passed anybody. {foe} is the name of whoever came closest. {strength} is the final total for a goal based on places. */
  won?: string; lost?: string; tied?: string;
  /** By id of a foe: which rule decides when they come just as far, like "Tie: the smaller side gets it". */
  ties?: Record<string, string>;
}
/** Where somebody came. `none`: they did not score at all, in a game about points. */
export interface Came { id: string; place: number; none?: boolean }
/** The public standings for the caller. Only ranks, never private game state. */
export interface RoundRanks {
  order: Came[]; teams?: Record<string, number>; final: boolean;
  /** A draw alone separates the players. Wait for a real difference before showing a prediction. */
  drawOnly?: true;
}
export type Rank = Pick<PlayerResult, "id" | "place" | "score" | "falls" | "team" | "none">;
/** A missing seat beat nobody. Count it last for its goal, never as a finisher on the scoreboard. */
export function goalOrder(stake: Stake | undefined | null, order: Came[]): Came[] {
  if (!stake?.individual || !stake.goals) return order;
  const ids = Object.keys(stake.goals);
  if (ids.length <= order.length) return order;
  const here = new Set(order.map((p) => p.id));
  return order.concat(ids.filter((id) => !here.has(id)).map((id) => ({ id, place: ids.length })));
}
/** A goal based on places gives one point for each player beaten, plus the head start.
 * The last place that beats the target is one point above its standing defence. */
export function strengthOf(g: Goal, me: string, order: Came[], size = order.length): { mine: number; theirs: number } {
  const base = g.top === undefined ? 0 : size - 1 - g.top;
  const power = (id: string) => Math.max(0, size - (order.find((p) => p.id === id)?.place ?? size)) + (g.ahead?.[id] ?? 0);
  const mine = Math.max(g.holds ? base : 0, power(me), ...(g.mates ?? []).map(power));
  const theirs = Math.max(g.holds ? 0 : base, ...(g.foes ?? []).map(power));
  return { mine, theirs };
}
/** Fill in values that are only known at the finish. */
export function goalWords(text: string, g: Goal, me: string, order: Came[], foe = "them"): string {
  return text.replace("{strength}", () => String(strengthOf(g, me, order).mine)).replace("{foe}", () => foe);
}
/** What a place is worth. People who share one also share what those places are worth together, and nothing done is nothing earned. */
export function payOf(pays: number[], me: Came | undefined, all: readonly Came[], multipliers?: Record<string, number>): number {
  if (!me || me.place < 1 || me.none || !pays.length) return 0;
  const n = Math.max(1, all.filter((o) => o.place === me.place).length); let sum = 0;
  for (let i = 0; i < n; i++) sum += pays[Math.min(me.place - 1 + i, pays.length - 1)];
  // Split a shared place first, then apply any personal bonus to that share.
  return Math.round(Math.round(sum / n) * (multipliers?.[me.id] ?? 1));
}
/** How somebody's own goal ended: whether they made it, and who of the others came closest. `level`: just as far, so a rule decided. `tied`: nothing changed between them, so nobody won. */
export function duelOf(g: Goal, me: string, order: Came[]): { won: boolean; tied: boolean; level: boolean; foe: string } {
  const place = (id: string) => order.find((o) => o.id === id)?.place || order.length + 1, at = (id: string) => place(id) - (g.ahead?.[id] ?? 0), pay = (id: string) => payOf(g.pays ?? [], order.find((o) => o.id === id), order, g.multipliers);
  if (g.behind) {
    const b = g.behind, far = (id: string) => (b[id] ?? 0) + pay(id), foe = [...(g.foes ?? [])].sort((a, b) => far(b) - far(a) || place(a) - place(b))[0] ?? "", more = foe ? pay(me) - far(foe) : 1;
    return { won: more > 0, tied: more === 0, level: more === 0, foe };
  }
  const mine = Math.min(at(me), ...(g.mates ?? []).map(at)), tied = (id: string) => !!g.even?.includes(id), foes = [...(g.foes ?? [])].sort((a, b) => at(a) - at(b) || Number(tied(a)) - Number(tied(b))), foe = foes[0] ?? "", top = g.top ?? Infinity;
  const level = !!foe && mine === at(foe);
  if (g.holds) return { won: !foe || mine <= at(foe) || at(foe) > (g.tops?.[foe] ?? top), tied: false, level, foe };
  return { won: mine <= top && (!foe || mine < at(foe) || (level && tied(foe))), tied: false, level: level && mine <= top, foe };
}
/** Who gets what a round was about, once the order is known: the first of those who can win it. Null when nobody does, or when two of them came equally far. */
export function takerOf(s: Stake, order: Came[]): { id: string; kept: boolean } | null {
  const at = (o: { id: string; place: number }) => o.place - (s.ahead?.[o.id] ?? 0), held = order.find((o) => o.id === s.holder);
  const [best, next] = order.filter((o) => o.place > 0 && o.id !== s.holder && (!s.wants || s.wants.includes(o.id)) && at(o) <= (s.top ?? Infinity)).sort((a, b) => at(a) - at(b));
  if (best && (!held || at(best) < at(held))) return next && at(next) === at(best) && s.wants ? null : { id: best.id, kept: false };
  return s.holder ? { id: s.holder, kept: true } : null;
}
/** One round of another game. It runs in a room of its own, so whoever plays that game already does not notice. */
export interface RoundOrder {
  id: string;
  /** The folder of the game, and one of its modes. */
  game: string; mode: string;
  /** For a mode chosen from another round's menu, the round that offered it. */
  variantOf?: string;
  /** Left out, the mode picks one. */
  level?: string;
  seconds: number;
  people: RoundPlayer[]; bots: RoundPlayer[];
  /** What is different this time. See `laws` in GameDef. */
  laws: string[];
  /** Who wrote those, and what they called them. Shown before the start. */
  written?: SignedLaw[];
  /** What it is about. A round without one is just a round. */
  stake?: Stake;
}
/** What the game that asked hears back: first where to go, and in the end always an order. `failed`: the game is not running. */
export type RoundReport = { id: string; room: string } | { id: string; players: PlayerResult[] } | { id: string; failed: true };
/** How that travels between the games, which all run in their own process. */
export type RoundMessage = { k: "ask"; from: string; order: RoundOrder } | { k: "answer"; to: string; report: RoundReport };
/** What a page inside another page tells it when its round is over. */
export const ROUND_OVER = "party-round-over";

/** Options for a single scheduled round. These do not add games to a random draw. */
export interface RoundMenu {
  modes?: Record<string, {
    name: string; about: string;
    /** Fixed teams, if any. Infection and similar games make up their own sides. */
    teams?: number;
    /** A mode can require a particular map, e.g. a large battlefield. */
    level?: string;
    /** Replaces the usual short-round adjustments when a mode needs its own. */
    set?: Record<string, number>;
  }>;
  maps?: Record<string, string>;
  seconds?: number[];
  /** Which of those suits the game best, when nobody picked one. Left out: as long as the other rounds. */
  usual?: number;
}

/** In game.json: the modes that another game can ask for, with the laws that do something there. */
export type RoundModes = Record<string, { name: string; /** What you do in it, in a few words. For whoever has to choose. */ about?: string; laws: string[]; levels?: string[]; /** One colour, as the inside of an SVG of 24 by 24. */ icon?: string;
  tournament?: RoundMenu;
  /** For a game with teams: how many it can have at most, when partners bring their own sides. Left out: always as many as the mode says. */
  sides?: number;
  /** For a long game: how many seconds it takes at most. Whoever asks can keep it for special moments. */
  big?: number;
  /** Numbers of the mode that are different in a round, so that a long game fits in one. */
  set?: Record<string, number> }>;

import type { SkinDef } from "../shared/common.ts";
import { el } from "./dom.ts";
import type { Demo } from "./game-demos.ts";
import type { Sign } from "./game-signs.ts";
import { teamsIn, type Sided } from "../shared/split.ts";
import { face } from "./portraits.ts";
import type { Theme } from "./round-score.ts";

// What the parts of the screen on top of a game share. Games use game-hud.ts.

/** Somebody in the match, with what the board says about them. */
export interface Someone {
  id: string; name: string; color: string; skin: SkinDef;
  /** Lives, drawn as hearts. Leave it out in a game about points. */
  hearts?: number;
  /** Points to compare people by. With hearts, they only count between people with just as many. `text` is what the board says instead of the number. */
  points?: number; text?: string;
  /** Can't win any more. */
  out?: boolean;
  /** Once it is over: 1 is the winner. A team shares a place. */
  place?: number;
  /** Once it is over: what decided when the numbers are the same, in two or three words. "Got there first". */
  why?: string;
  /** Once it is over: they did not get a single point, in a game about points. */
  none?: boolean;
}
export interface Action {
  /** One word: "Push". "" hides it. */
  label: string;
  key: string;
  /** What it does, for the card before the start. The label when left out. */
  how?: string;
  /** 0..1, for the sweep while it cools down. */
  ready?: number;
  /** Left out, the word decides. */
  sign?: Sign;
  /** It is pressed right now. The key hint goes away once somebody knows it. */
  down?: boolean;
}
/** What the card before the start says. */
export interface Card {
  /** The game shows something of its own before the start, so there is no card. */
  interactive?: boolean;
  name: string;
  /** The inside of an SVG of 24 by 24, like the icons in game.json. */
  icon: string;
  /** Two to four words: what to do. */
  goal: string;
  /** One or two short sentences. The card only shows the first one when there is no `tip`. */
  about: string;
  /** The one thing you have to know, in at most eight words. */
  tip?: string;
  /** You never walk here, so nothing says how. */
  still?: boolean;
  /** Which little film shows it. Left out, the first button decides. */
  demo?: Demo;
  /** Background, a darker one, and one that jumps out. */
  colors: [string, string, string];
}
export interface Frame {
  phase: string;
  /** Seconds left before the start, while phase is "countdown". */
  timer: number;
  me: string; touch: boolean;
  card: Card;
  people: Someone[];
  actions: Action[];
  /** Seconds left, or null when nobody knows. */
  clock?: number | null;
  /** A different tune or a different deadline. With no override the score follows the clock. */
  music?: { theme: Theme; left?: number | null; from?: number } | false;
  /** What is going on. */
  line?: string;
  /** The game has a panel of its own (class gh-own), so there is no clock and no line. */
  own?: boolean;
  /** Where the top of every head is on the screen. */
  heads: ReadonlyMap<string, { x: number; y: number }>;
  /** A word above somebody's head. */
  badge?: (id: string) => string;
  /** The end has to wait for the picture: a replay, slow motion. */
  hold?: boolean;
  /** Who won, when that is not a person. "Draw" when nobody did. */
  winner?: string;
  /** Another round of the same match follows, so this is not the real ending: no paper and no fanfare. */
  more?: boolean;
  /** What comes behind the name of who won. "wins!" when left out. */
  verb?: string;
  /** One line under who won: how many rounds everybody has, or why there is one more. */
  note?: string;
  /** With hearts: what the points stand for that decide between people with just as many. Left out: how many they knocked out. */
  tie?: Sign;
}
/** A part of the screen, 0..1 from the top left. */
export interface Free { x: number; y: number; w: number; h: number }

/** For the end of a round: is this the end of the match, what is the score in rounds, and why is there another one? `clan` is what a team is called. */
export function series(state: { phase: string; winner: string; split?: number; teamWins: { [team: number]: number } }, mode: Sided & { winsNeeded: number }, teams: readonly string[]): Pick<Frame, "more" | "verb" | "note"> {
  // A round of another game is always the only one.
  if (state.phase !== "results" || document.body.classList.contains("round")) return {};
  const n = teamsIn(mode, state.split), score = mode.winsNeeded > 1 && n ? Array.from({ length: n }, (_, i) => `${teams[i + 1]} ${state.teamWins[i + 1] ?? 0}`).join(", ") : "";
  if (state.winner === "Draw") return { more: true, note: `Nobody was ahead, so there is one more round${score ? `. ${score}` : ""}` };
  if (mode.winsNeeded <= 1) return {};
  if (state.winner.endsWith("round")) return { more: true, verb: "the round", note: `${score ? `${score}. ` : ""}First to ${mode.winsNeeded} wins the match` };
  return { verb: "the match", ...(score && { note: `Rounds: ${score}` }) };
}
export const nth = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? "st" : n % 10 === 2 && n % 100 !== 12 ? "nd" : n % 10 === 3 && n % 100 !== 13 ? "rd" : "th"}`;
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** The size of everything: 1 on a laptop of 720 high. The same as --u in the stylesheet. */
export const unit = () => clamp(Math.min(innerWidth, innerHeight) / 720, 0.8, 2);
/** Restarts an animation. */
export const again = (e: HTMLElement, name: string) => { e.classList.remove(name); void e.offsetWidth; e.classList.add(name); };
export const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21.500C5.500 16.500 2 12.800 2 8.200A5.200 5.200 0 0 1 12 5.800 5.200 5.200 0 0 1 22 8.200C22 12.800 18.500 16.500 12 21.500z"/></svg>';
/** Somebody's head, looking out of a window in their colour. */
export const head = (p: Pick<Someone, "color" | "skin">): HTMLElement => { const i = el("i", { className: "gh-head" }, face(p.color, p.skin)); i.style.setProperty("--c", p.color); return i; };
/** A planet, or a star when it is about something else. */
export function prizePicture(colors?: [string, string]): HTMLElement {
  const e = el("i", { className: `gh-planet${colors ? "" : " star"}` });
  if (colors) { e.style.setProperty("--p", colors[0]); e.style.setProperty("--q", colors[1]); }
  return e;
}
/** The best first: whoever is still in, then lives, then points. Above 0 when `b` is better. */
export const better = (a: Someone, b: Someone, outAt: (id: string) => number): number =>
  Number(!!a.out) - Number(!!b.out) || (a.out ? outAt(b.id) - outAt(a.id) : 0) || (b.hearts ?? 0) - (a.hearts ?? 0) || (b.points ?? 0) - (a.points ?? 0);

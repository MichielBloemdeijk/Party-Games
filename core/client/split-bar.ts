import "./split-bar.css";
import { MOST_TEAMS, SPLIT, allows, nearest, offers, splitName, splitsOf, splitsText, type Sided } from "../shared/split.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { menuSounds } from "./menu-sounds.ts";

type Named<T = object> = Record<string, T & { name: string }>;
/** What does not go with the chosen teams, and what the host can press to change that. */
export interface Clash { /** On the card: who can play it. */ who: string; /** The whole story. */ why: string; /** Teams that it can be played with. */ fix: number }

let made = 0;
/** The teams of one lobby: what is chosen, what this game can do, and which modes and maps don't go with it. */
export class Sides {
  constructor(private game: string, private modes: Named<Sided>, private levels: Named, readonly split: number, private homes: (level: string) => number, private live: string | null) {}
  /** Another one for every change. */
  readonly id = ++made;
  /** Is this still about the same settings? Those are a new object after every edit. */
  same(modes: object, split: number, live: string | null): boolean { return modes === this.modes && split === this.split && live === this.live; }
  can(split: number): boolean { return offers(this.modes, this.levels, this.homes, split); }
  /** Everything there is to press. More than four teams only where a game has them. */
  get choices(): number[] { return Array.from({ length: MOST_TEAMS + 1 }, (_, i) => i).filter((n) => n <= 4 || this.can(n)); }
  /** Why somebody can't press this now, or nothing when they can. */
  no(split: number): string {
    const name = GAMES[this.game].name;
    if (!this.can(split)) return split === SPLIT.solo ? `${name} is always played in teams` : `${name} can't be played with ${splitName(split)}`;
    return this.live !== null && !allows(this.modes[this.live], split) ? `${this.modes[this.live].name} can't be played like that. Choose another mode first` : "";
  }
  mode(id: string): Clash | undefined {
    const m = this.modes[id]; if (!m || allows(m, this.split)) return undefined;
    const who = splitsText(m), all = splitsOf(m).filter((n) => this.can(n));
    return { who, why: `${who === "No teams" ? "This is played without teams" : `This needs ${who}`}. You chose ${splitName(this.split)}.`, fix: all.length ? nearest(all, this.split) : SPLIT.any };
  }
  level(id: string, mode: string): Clash | undefined {
    const n = this.homes(id); if (!this.levels[id] || this.split <= n) return undefined;
    const all = splitsOf(this.modes[mode]).filter((k) => k <= n);
    return { who: `Up to ${n} teams`, why: `This has room for ${n} teams. You chose ${splitName(this.split)}.`, fix: all.length ? nearest(all, this.split) : SPLIT.any };
  }
}

const SHORT = ["Any", "None"], ABOUT = ["The mode decides", "Everybody for themselves"];
/** What a button says that changes the teams, so that something can be played. */
export const fixName = (split: number): string => (split > SPLIT.solo ? `Play with ${split} teams` : split === SPLIT.solo ? "Play without teams" : "Let the mode decide");
export const shortName = (split: number): string => SHORT[split] ?? String(split);
/** One row of buttons, the same in every game. Whoever may not choose only sees what it is. */
export function splitBar(sides: Sides, may: boolean, choose: (split: number) => void): HTMLElement {
  return el("div", { className: "split-bar" + (sides.choices.length > 5 ? " many" : ""), role: "group", ariaLabel: "Teams" }, el("b", {}, "Teams"), el("div", {}, ...sides.choices.map((n) => {
    const on = n === sides.split, no = sides.no(n), about = ABOUT[n] ?? splitName(n);
    return el("button", { className: "candy small" + (on ? " on" : "") + (no ? " off" : ""), disabled: !may || (!!no && !on), ariaPressed: String(on), ariaLabel: about, tip: no || about, onclick: () => { menuSounds.press(); if (!on) choose(n); } }, shortName(n));
  })));
}

// ---------------------------------------------------------------- on the way to another game

interface Kept { split: number; team: number }
const KEY = "teams", FRESH = 60_000;
/** The teams from before that this game can't be played with. The next game may. */
let kept: Kept | null = null;
/** You go to another game with everybody. */
export function leaveWith(game: string, now: Kept, sides?: Sides): void {
  const old = kept && now.split === SPLIT.any && sides && !sides.can(kept.split) ? kept : null;
  try { sessionStorage.setItem(KEY, JSON.stringify({ game, at: Date.now(), split: old?.split ?? now.split, team: old?.team ?? now.team })); } catch { /* private browsing */ }
}
/** What you were in the game that you came from. Only once, so reloading the page changes nothing. */
export function cameWith(game: string): Kept | null {
  try {
    const was = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as (Kept & { game: string; at: number }) | null;
    sessionStorage.removeItem(KEY);
    if (was?.game === game && Date.now() - was.at < FRESH) kept = { split: was.split, team: was.team };
  } catch { /* private browsing */ }
  return kept;
}

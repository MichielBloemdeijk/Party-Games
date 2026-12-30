import { goesWith, type Planned, type Random } from "../shared/plan.ts";
import { MOST_TEAMS, SPLIT, allows, nearest, splitsOf, teamsIn, type Sided } from "../shared/split.ts";
import { GAMES } from "./games.ts";

type Named<T = object> = Record<string, T & { name: string }>;
/** Modes that are the same game to people: with and without teams, or short and long. On the screen they are one card. game.json says which. */
export interface Family { /** The first one, which also gives the picture. */ id: string; ids: string[]; name: string; /** What to call the short one and the long one. */ long?: Record<string, string> }
/** What goes to the server, see MatchSettings. */
export interface Chosen { mode?: string; level?: string; split?: number; random?: boolean }
export interface Now { mode: string; level: string; split: number; random: Random }

/** What there is to choose in one game. Nothing is ever forbidden: what you choose last counts, and the rest moves along. */
export class Choices {
  readonly families: Family[];
  constructor(game: string, private modes: Named<Sided & { level?: string }>, private levels: Named, private o: { /** How many teams have a place to start on a level. */ homes?(level: string): number; suits?(mode: string, level: string): boolean } = {}) {
    const all = Object.keys(modes), info = GAMES[game]?.families ?? [];
    this.families = all.flatMap((id): Family[] => {
      const f = info.find((g) => (g.teams ?? Object.keys(g.long!)).includes(id)), ids = (f?.teams ?? Object.keys(f?.long ?? { [id]: 1 })).filter((m) => modes[m]);
      // The whole family stands where its first one is.
      if (!f || ids.length < 2) return [{ id, ids: [id], name: modes[id].name }];
      return all.find((m) => ids.includes(m)) === id ? [{ id: ids[0], ids, name: f.name ?? modes[ids[0]].name, long: f.long }] : [];
    });
  }
  same(modes: object, levels: object): boolean { return modes === this.modes && levels === this.levels; }
  of(mode: string): Family { return this.families.find((f) => f.ids.includes(mode)) ?? this.families[0]; }
  /** Every way to divide people in this family, see split.ts. Only with as many teams as some place has room for. */
  splits(f: Family): number[] { return [...new Set(f.ids.flatMap((id) => { const most = Math.max(SPLIT.solo, ...this.places(id).map((l) => this.homes(l))); return splitsOf(this.modes[id]).filter((n, i) => !i || n <= most); }))].sort((a, b) => a - b); }
  /** How people are divided now, also when nobody chose anything. */
  split(mode: string, split: number): number { const m = this.modes[mode]; return m ? teamsIn(m, split) || SPLIT.solo : SPLIT.solo; }
  ownSides(mode: string): boolean { return !!this.modes[mode]?.ownSides; }
  private homes(level: string): number { return this.o.homes?.(level) ?? MOST_TEAMS; }
  private goes(mode: string, level: string): boolean { return goesWith(this.modes, mode, level) && (this.o.suits?.(mode, level) ?? true); }
  /** The places where a mode can be played. */
  places(mode: string): string[] { return Object.keys(this.levels).filter((l) => this.goes(mode, l)); }
  /** Do these go together as they are? */
  right(n: Now): boolean { return !this.modes[n.mode] || (allows(this.modes[n.mode], n.split) && (n.random === "on" || (this.goes(n.mode, n.level) && this.homes(n.level) >= n.split))); }

  /** A place that goes with the rest. One that somebody chose stays when it can. */
  private place(n: Now, mode: string, split: number): Chosen {
    if (n.random === "on" || (this.goes(mode, n.level) && this.homes(n.level) >= split)) return {};
    const all = this.places(mode).filter((l) => this.homes(l) >= split);
    return n.random && all.length > 1 ? { random: true } : all[0] ? { level: all[0] } : {};
  }
  /** Another card. The teams that somebody wished for stay when it can be played like that. */
  family(id: string, n: Now, wish: number): Chosen {
    const f = this.families.find((x) => x.id === id)!, able = f.ids.filter((m) => wish && allows(this.modes[m], wish)), mode = able[0] ?? f.ids[0], split = able.length ? wish : SPLIT.any;
    return { mode, split, ...this.place(n, mode, split) };
  }
  length(mode: string, n: Now): Chosen { const split = allows(this.modes[mode], n.split) ? n.split : SPLIT.any; return { mode, split, ...this.place(n, mode, split) }; }
  teams(split: number, n: Now): Chosen {
    const f = this.of(n.mode), mode = allows(this.modes[n.mode], split) ? n.mode : f.ids.find((m) => allows(this.modes[m], split)) ?? n.mode;
    return { split, ...(mode !== n.mode ? { mode } : {}), ...this.place(n, mode, split) };
  }
  /** Fewer teams when there is no room for all of them. */
  level(level: string, n: Now): Chosen {
    const now = this.split(n.mode, n.split), room = this.homes(level); if (now <= room) return { level };
    const all = this.splits(this.of(n.mode)).filter((k) => k <= room); return all.length ? { ...this.teams(nearest(all, now), { ...n, level, random: "off" }), level } : { level };
  }
  room(level: string): number { return this.homes(level); }
  /** Puts right what came from somewhere else, like the teams of the game before this one. */
  mend(n: Now): Chosen { const f = this.of(n.mode); if (n.split && f.ids.some((m) => allows(this.modes[m], n.split))) return this.teams(n.split, n); return { split: SPLIT.any, ...this.place(n, n.mode, SPLIT.any) }; }
}
/** The match of a plan that somebody looks at, as if it was chosen now. */
export const seenAs = (r: Planned, now: Now): Now => ({ mode: r.mode, level: r.level || now.level, split: r.split, random: now.random && (r.level ? "off" : "on") });

// ---------------------------------------------------------------- on the way to another game

interface Kept { split: number; team: number }
const KEY = "teams", FRESH = 60_000;
/** The teams that somebody chose, also when this game can't be played with those. The next one may. */
let kept: Kept | null = null;
export const wish = (): number => kept?.split ?? 0;
export const wishFor = (split: number): void => { kept = { split, team: kept?.team ?? 0 }; };
/** You go to another game with everybody. */
export function leaveWith(game: string, now: Kept): void {
  try { sessionStorage.setItem(KEY, JSON.stringify({ game, at: Date.now(), split: wish() || now.split, team: now.team || (kept?.team ?? 0) })); } catch { /* private browsing */ }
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

import { MAX_PLAYERS, TEAM_NAMES } from "../../core/shared/config.ts";
import type { RoundModes } from "../../core/shared/round.ts";
import type { Guest } from "./schema.ts";
import { entry, fits, gameOf, savedEntry, type Entry, type Settings } from "./playlist.ts";
import { SPEC } from "./spec.ts";

export const MAX_ROUNDS = SPEC.modes.rounds.max, MAX_TEAMS = TEAM_NAMES.length - 1, MAX_PRESETS = 12, NAME_LIMIT = 24;
/** Who picks the games: the host in advance, or everybody before each round, out of three or out of all of them. */
export type Pick = "host" | "three" | "all";
export const PICKS: readonly Pick[] = ["host", "three", "all"];
export interface Voting { pick: Pick; rounds: number; /** Games that take minutes, as in the settings of a level. */ long: "none" | "some" | "only" }
export interface Playlist { games: Entry[]; teams: number; sides: Record<string, number> }
interface Preset extends Playlist { name: string }
export interface Setup extends Playlist {
  voting: Voting;
  available: string[];
  excluded: string[];
  /** Rows from a saved playlist whose settings are no longer available. */
  unavailable: number[];
  /** A veto belongs to a player, covers every copy of a game and is never part of a preset. */
  vetoes: Record<string, string>;
  presets: { name: string; rounds: number; teams: number }[];
}
export type Edit =
  | { op: "open" | "close" | "start" | "balance" }
  | { op: "add"; game: string; settings?: Settings }
  | { op: "configure"; game: string; index: number; settings: Settings; previous?: Entry }
  | { op: "veto"; game: string }
  | { op: "move"; index: number; by: -1 | 1 }
  | { op: "remove"; index: number }
  | ({ op: "voting" } & Partial<Voting>)
  | { op: "teams"; count: number }
  | { op: "assign"; player: string; team: number }
  | { op: "save" | "replace" | "load" | "delete"; name: string };

export function playable(d: Setup): Entry[] {
  const vetoed = new Set(Object.values(d.vetoes));
  return d.games.filter((item, i) => !d.unavailable.includes(i) && !vetoed.has(gameOf(item)));
}
export function problem(d: Setup): string {
  if (!d.available.length) return "No games are available on this server.";
  if (d.voting.pick === "host") {
    if (!d.games.length) return "Add a game to begin.";
    if (!playable(d).length) return "Every game is out. Add a game or undo a veto.";
  }
  if (new Set(Object.values(d.sides)).size < d.teams) return "Give every team a player or choose fewer teams.";
  return "";
}

const validTeams = (n: number) => n === 0 || (Number.isInteger(n) && n >= 2 && n <= MAX_TEAMS);
const validName = (s: string) => typeof s === "string" && s.length > 0 && s.length <= NAME_LIMIT && s === s.trim() && !/[\x00-\x1f]/.test(s);
const copy = (p: Playlist): Playlist => ({ games: [...p.games], teams: p.teams, sides: { ...p.sides } });
/** Keep assigned seats. New people and bots fill the smallest teams first. */
export function seatTeams(ids: string[], n: number, keep: Record<string, number> = {}): Record<string, number> {
  const out: Record<string, number> = {};
  if (!n) return out;
  const sizes = Array<number>(n).fill(0);
  for (const id of ids) if (keep[id] > 0 && keep[id] <= n) {
    out[id] = keep[id];
    sizes[keep[id] - 1]++;
  }
  for (const id of ids) if (!out[id]) {
    const i = sizes.indexOf(Math.min(...sizes));
    sizes[i]++; out[id] = i + 1;
  }
  return out;
}

/** One shared table in the lobby. Only the host edits it, except for each person's own veto. */
export class Tournaments {
  draft?: Setup;
  private last: Playlist = { games: [], teams: 0, sides: {} };
  private voting: Voting = { pick: "host", rounds: 8, long: "some" };
  /** Keep absent players off the public roster and out of the team count. */
  private reserved: Record<string, number> = {};
  private presets: Preset[] = [];
  private changed = false;
  private readonly games: string[];
  private readonly modes: Record<string, RoundModes>;
  constructor(modes: Record<string, RoundModes> = {}) {
    this.modes = modes;
    this.games = Object.entries(modes).flatMap(([id, modes]) => Object.keys(modes).map((mode) => `${id}/${mode}`));
  }
  allowed(item: Entry, excluded: string[]): boolean {
    const game = gameOf(item);
    if (!this.games.includes(game) || excluded.includes(game)) return false;
    const [id, mode] = game.split("/");
    return fits(item, this.modes[id][mode], excluded);
  }
  sync(ids: string[], skip: string): void {
    const d = this.draft;
    if (!d) return;
    d.excluded = skip.split(",").map((g) => g.trim()).filter(Boolean);
    d.available = this.games.filter((game) => !d.excluded.includes(game));
    d.unavailable = d.games.flatMap((item, i) => this.allowed(item, d.excluded) ? [] : [i]);
    const keep = { ...this.reserved, ...d.sides };
    d.sides = seatTeams(ids, d.teams, keep);
    // Temporary bots in the new lobby must not displace a saved group.
    this.reserved = Object.fromEntries(Object.entries(keep).filter(([id]) => !ids.includes(id)).slice(0, MAX_PLAYERS));
    for (const id of Object.keys(d.vetoes)) if (!ids.includes(id)) delete d.vetoes[id];
    d.presets = this.presets.map(({ name, games, teams }) => ({ name, rounds: games.length, teams }));
  }
  private snapshot(d: Setup): Playlist {
    const saved = copy(d);
    const free = MAX_PLAYERS - Object.keys(d.sides).length;
    for (const [id, team] of Object.entries(this.reserved).slice(0, free)) saved.sides[id] = team;
    return saved;
  }
  close(): void {
    if (this.draft) { this.last = copy(this.draft); this.voting = { ...this.draft.voting }; }
    this.draft = undefined;
  }
  edit(id: string, host: boolean, e: Edit): boolean {
    if (!host && e.op !== "veto") return false;
    const d = this.draft;
    if (!d) {
      if (e.op !== "open") return false;
      this.draft = { ...copy(this.last), voting: { ...this.voting }, vetoes: {}, available: [], excluded: [], unavailable: [], presets: [] };
      return true;
    }
    switch (e.op) {
      case "add":
      case "configure": {
        if (!d.available.includes(e.game) || (e.op === "configure" && e.settings === undefined)) return false;
        const item = entry(e.game, e.settings);
        if (!item || !this.allowed(item, d.excluded)) return false;
        if (e.op === "add") {
          if (d.games.length >= MAX_ROUNDS) return false;
          d.games.push(item);
        } else {
          if (!Number.isInteger(e.index) || !d.games[e.index] || gameOf(d.games[e.index]) !== e.game) return false;
          // A move may still be on its way to the host when they edit a second copy of this game.
          if (e.previous !== undefined && JSON.stringify(e.previous) !== JSON.stringify(d.games[e.index])) return false;
          d.games[e.index] = item;
        }
        break;
      }
      case "move":
      case "remove": {
        const i = e.index;
        if (!Number.isInteger(i) || !d.games[i]) return false;
        if (e.op === "remove") d.games.splice(i, 1);
        else {
          if ((e.by !== -1 && e.by !== 1) || !d.games[i + e.by]) return false;
          [d.games[i], d.games[i + e.by]] = [d.games[i + e.by], d.games[i]];
        }
        break;
      }
      case "veto":
        if (e.game === "") delete d.vetoes[id];
        else if (d.available.includes(e.game) && d.games.some((item) => gameOf(item) === e.game)) d.vetoes[id] = e.game;
        else return false;
        break;
      case "voting": {
        const { pick = d.voting.pick, rounds = d.voting.rounds, long = d.voting.long } = e;
        if (!PICKS.includes(pick) || !["none", "some", "only"].includes(long) || !Number.isInteger(rounds) || rounds < 1 || rounds > MAX_ROUNDS) return false;
        d.voting = { pick, rounds, long };
        break;
      }
      case "teams":
        if (!validTeams(e.count) || d.teams === e.count) return false;
        d.teams = e.count; d.sides = {}; this.reserved = {};
        break;
      case "balance": d.sides = {}; this.reserved = {}; break;
      case "assign":
        if (typeof e.player !== "string" || !Object.hasOwn(d.sides, e.player) || !Number.isInteger(e.team) || e.team < 1 || e.team > d.teams) return false;
        d.sides[e.player] = e.team;
        break;
      case "save":
      case "replace":
      case "load":
      case "delete": {
        if (!validName(e.name)) return false;
        const i = this.presets.findIndex((p) => p.name.toLowerCase() === e.name.toLowerCase());
        if (e.op === "save" ? i >= 0 || this.presets.length >= MAX_PRESETS : i < 0) return false;
        if (e.op === "load") { this.reserved = {}; Object.assign(d, copy(this.presets[i])); break; }
        if (e.op === "delete") this.presets.splice(i, 1);
        else {
          if (!d.games.length) return false;
          this.presets[i < 0 ? this.presets.length : i] = { name: e.name, ...this.snapshot(d) };
        }
        this.changed = true;
        break;
      }
      default: return false;
    }
    return true;
  }

  /** Only the named playlists survive a restart. Missing games can come back on another evening. */
  unsaved(): object | undefined {
    if (!this.changed) return;
    this.changed = false;
    return { version: 2, presets: this.presets.map((p) => ({ name: p.name, ...copy(p) })) };
  }
  restore(saved: unknown): void | false {
    const s = saved as { version: number; presets: Preset[] };
    if (![1, 2].includes(s?.version) || !Array.isArray(s.presets) || s.presets.length > MAX_PRESETS) return false;
    const list: Preset[] = [];
    for (const p of s.presets) {
      if (!validName(p?.name) || list.some((q) => q.name.toLowerCase() === p.name.toLowerCase()) || !validTeams(p.teams)) return false;
      if (!Array.isArray(p.games) || !p.games.length || p.games.length > MAX_ROUNDS || !p.games.every((item) => savedEntry(item, s.version))) return false;
      if (!p.sides || typeof p.sides !== "object" || Array.isArray(p.sides) || Object.keys(p.sides).length > MAX_PLAYERS || !Object.values(p.sides).every((n) => Number.isInteger(n) && n >= 1 && n <= p.teams)) return false;
      list.push({ name: p.name, ...copy(p) });
    }
    this.presets = list;
  }
}

export interface Team { team: number; points: number; gain: number; won: number }
/** With `voting` the games come in one by one, as they win a vote. */
export interface Tournament extends Playlist { scores: Team[]; voting?: Voting }
/** A single draw of lots at the start gives exact ties a stable order. */
export function kickoff(p: Playlist & { voting?: Voting }, rng: () => number): Tournament {
  const scores = Array.from({ length: p.teams }, (_, i) => ({ team: i + 1, points: 0, gain: 0, won: 0, lot: rng() }));
  return { ...copy(p), ...(p.voting && { voting: p.voting }), scores: scores.sort((a, b) => a.lot - b.lot).map(({ lot: _, ...s }) => s) };
}
/** A bigger team has no advantage. People joining after the invitations go out count from the next game. */
export function scoreTeams(t: Tournament, guests: Record<string, Guest>, invited: string[]): void {
  for (const s of t.scores) {
    const ids = invited.filter((id) => t.sides[id] === s.team);
    s.gain = ids.length ? Math.round(ids.reduce((sum, id) => sum + (guests[id]?.gain ?? 0), 0) / ids.length) : 0;
    s.points += s.gain;
  }
  const best = Math.max(...t.scores.map((s) => s.gain));
  if (best > 0) for (const s of t.scores) if (s.gain === best) s.won++;
}
export function standings(t: Tournament): Team[] {
  return [...t.scores].sort((a, b) => b.points - a.points || b.won - a.won || b.gain - a.gain);
}

import type { RoundMenu, RoundModes } from "../../core/shared/round.ts";

/** Unchanged rounds keep their original key, also in older saved playlists. */
export interface Settings { mode?: string; level?: string; seconds?: number; noLaw?: boolean }
export type Entry = string | { game: string; settings: Settings };
export const gameOf = (entry: Entry) => typeof entry === "string" ? entry : entry.game;
export const settingsOf = (entry: Entry) => typeof entry === "string" ? undefined : entry.settings;
export const modeOf = (entry: Entry) => settingsOf(entry)?.mode ?? gameOf(entry).split("/")[1];

/** Large fixed fields are reserved for the modes that require them. */
export function mapsFor(menu: RoundMenu, mode: string): string[] {
  const fixed = menu.modes?.[mode]?.level;
  if (fixed) return [fixed];
  const reserved = new Set(Object.values(menu.modes ?? {}).map((v) => v.level));
  return Object.keys(menu.maps ?? {}).filter((key) => !reserved.has(key));
}

/** What a voted game starts with: the time that suits it, and a mode with as many sides as the tournament has teams. */
export function standard(game: string, round: RoundModes[string] | undefined, teams: number, excluded: string[]): Entry {
  const menu = round?.tournament, [id, base] = game.split("/"), s: Settings = {};
  if (menu?.usual) s.seconds = menu.usual;
  if (teams && menu?.modes?.[base]?.teams !== teams) {
    const mode = Object.entries(menu?.modes ?? {}).find(([m, v]) => v.teams === teams && !v.level && !excluded.includes(id + "/" + m))?.[0];
    if (mode) s.mode = mode;
  }
  return entry(game, s)!;
}

const key = (s: unknown) => typeof s === "string" && /^[a-z0-9-]{1,48}$/.test(s);
function validSettings(s: Settings): boolean {
  return !!s && typeof s === "object" && !Array.isArray(s)
    && Object.keys(s).every((k) => ["mode", "level", "seconds", "noLaw"].includes(k))
    && (s.mode === undefined || key(s.mode)) && (s.level === undefined || key(s.level))
    && (s.seconds === undefined || (Number.isSafeInteger(s.seconds) && s.seconds > 0))
    && (s.noLaw === undefined || typeof s.noLaw === "boolean");
}

/** Saved games can outlive a map, a mode, or even a game. Validate their shape separately. */
export function savedEntry(item: Entry, version: number): boolean {
  if (typeof item !== "string" && (version !== 2 || !item || typeof item !== "object"
    || Object.keys(item).length !== 2 || !validSettings(item.settings))) return false;
  const game = gameOf(item);
  return typeof game === "string" && /^[a-z0-9-]{1,48}\/[a-z0-9-]{1,48}$/.test(game);
}

/** When the host repairs an old preset, keep the choices the game still supports. */
export function supported(item: Entry, round: RoundModes[string], excluded: string[]): Settings {
  const s = { ...settingsOf(item) }, menu = round.tournament, [id, base] = gameOf(item).split("/");
  if (s.mode && (!Object.hasOwn(menu?.modes ?? {}, s.mode) || excluded.includes(id + "/" + s.mode))) delete s.mode;
  if (s.level && (!menu || !mapsFor(menu, s.mode ?? base).includes(s.level))) delete s.level;
  if (s.seconds && !menu?.seconds?.includes(s.seconds)) delete s.seconds;
  if (s.noLaw && !round.laws.length) delete s.noLaw;
  return s;
}

export function fits(item: Entry, round: RoundModes[string], excluded: string[]): boolean {
  const s = settingsOf(item);
  return !s || Object.keys(supported(item, round, excluded)).length === Object.keys(s).length;
}

export function entry(game: string, s?: Settings): Entry | null {
  if (s === undefined) return game;
  if (!validSettings(s)) return null;
  return Object.keys(s).length ? { game, settings: { ...s } } : game;
}

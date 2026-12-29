import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { RoundModes } from "../shared/round.ts";

export const ROOT = join(import.meta.dirname, "../..");
/** Every folder in games/ with a game.ts is a game. */
export const allGames = readdirSync(join(ROOT, "games")).filter((id) => existsSync(join(ROOT, "games", id, "game.ts"))).sort();

const info: Record<string, { hidden?: boolean; collection?: boolean; rounds?: RoundModes; tables?: object }> =
  Object.fromEntries(allGames.map((id) => [id, JSON.parse(readFileSync(join(ROOT, "games", id, "game.json"), "utf8"))]));

/** The same game key as in the menu. A saved collection round can outlive its entry in game.json. */
export function gameKey(id: string, mode: string): string {
  return info[id]?.collection && Object.hasOwn(info[id].rounds ?? {}, mode) ? `${id}/${mode}` : id;
}

/** The games that people can find. With `hidden` in its game.json a game stays out of the menu and out of Party and War, but its page still works, so somebody can rebuild it in peace. */
export const openGames = allGames.filter((id) => !info[id].hidden);

const hosted = process.env.HOSTED_GAMES?.split(",") ?? allGames;
/** What every game on this server lets another game ask for. It is in game.json, so nobody has to load a game to know it. */
export const rounds: Record<string, RoundModes> = Object.fromEntries(allGames.filter((id) => hosted.includes(id)).map((id) => [id, (openGames.includes(id) && info[id].rounds) || {}]));

/** The rooms that a game has besides its normal one, as "war-battle", with the game they belong to. */
export const tables: Record<string, string> = Object.fromEntries(allGames.flatMap((id) => Object.keys(info[id].tables ?? {}).map((t) => [`${id}-${t}`, id])));

/** Checks names of games. No names means all games. */
export function pick(ids: string[]): string[] {
  const unknown = ids.filter((id) => !allGames.includes(id));
  if (unknown.length) throw new Error(`There is no game called ${unknown.join(", ")}. Pick from ${allGames.join(", ")}.`);
  return ids.length ? ids : allGames;
}

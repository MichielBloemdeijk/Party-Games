import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { RoundModes } from "../shared/round.ts";

export const ROOT = join(import.meta.dirname, "../..");
/** Every folder in games/ with a game.ts is a game. */
export const allGames = readdirSync(join(ROOT, "games")).filter((id) => existsSync(join(ROOT, "games", id, "game.ts"))).sort();

const hosted = process.env.HOSTED_GAMES?.split(",") ?? allGames;
/** What every game on this server lets another game ask for. It is in game.json, so nobody has to load a game to know it. */
export const rounds: Record<string, RoundModes> = Object.fromEntries(allGames.filter((id) => hosted.includes(id)).map((id) => [id, (JSON.parse(readFileSync(join(ROOT, "games", id, "game.json"), "utf8")) as { rounds?: RoundModes }).rounds ?? {}]));

/** The rooms that a game has besides its normal one, as "war-battle", with the game they belong to. */
export const tables: Record<string, string> = Object.fromEntries(allGames.flatMap((id) => Object.keys((JSON.parse(readFileSync(join(ROOT, "games", id, "game.json"), "utf8")) as { tables?: object }).tables ?? {}).map((t) => [`${id}-${t}`, id])));

/** Checks names of games. No names means all games. */
export function pick(ids: string[]): string[] {
  const unknown = ids.filter((id) => !allGames.includes(id));
  if (unknown.length) throw new Error(`There is no game called ${unknown.join(", ")}. Pick from ${allGames.join(", ")}.`);
  return ids.length ? ids : allGames;
}

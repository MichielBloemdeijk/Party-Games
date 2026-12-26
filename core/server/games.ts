import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";

export const ROOT = join(import.meta.dirname, "../..");
/** Every folder in games/ with a game.ts is a game. */
export const allGames = readdirSync(join(ROOT, "games")).filter((id) => existsSync(join(ROOT, "games", id, "game.ts"))).sort();

/** Checks names of games. No names means all games. */
export function pick(ids: string[]): string[] {
  const unknown = ids.filter((id) => !allGames.includes(id));
  if (unknown.length) throw new Error(`There is no game called ${unknown.join(", ")}. Pick from ${allGames.join(", ")}.`);
  return ids.length ? ids : allGames;
}

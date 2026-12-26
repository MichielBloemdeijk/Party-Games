import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import type { GameDef } from "../shared/game.ts";
import { createRoom } from "./room.ts";

const ROOT = join(import.meta.dirname, "../../games");
/** Every folder in games/ with a game.ts is a game. */
export const allGames = readdirSync(ROOT).filter((id) => existsSync(join(ROOT, id, "game.ts"))).sort();

/** The games that this server runs. GAMES=flare,splat picks some of them. */
export const gameIds = process.env.GAMES ? process.env.GAMES.split(",").map((s) => s.trim()).filter(Boolean) : allGames;
const unknown = gameIds.filter((id) => !allGames.includes(id));
if (unknown.length) throw new Error(`There is no game called ${unknown.join(", ")}. Pick from ${allGames.join(", ")}.`);

const saves = process.env.SAVE_DIR ?? join(import.meta.dirname, "../../saves");
export const rooms = Object.fromEntries(await Promise.all(gameIds.map(async (id) => {
  const def = (await import(`../../games/${id}/game.ts`)).default as GameDef<any, any>;
  return [id, createRoom(id, def, join(saves, `${id}.json`))] as const;
})));

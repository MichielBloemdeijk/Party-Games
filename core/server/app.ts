import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineRoom, defineServer } from "@colyseus/core";
import { Encoder } from "@colyseus/schema";
import type { Achievements } from "../shared/achievements.ts";
import type { GameDef } from "../shared/game.ts";
import type { GameStats, StatInfo } from "../shared/stats.ts";
import { ROOT, pick } from "./games.ts";
import { createRoom, live, modesOf } from "./room.ts";

// Everybody gets the whole content library when they join.
Encoder.BUFFER_SIZE = 64 * 1024;

/** The games in this process. In real use that is one, tests run them all together. */
export const gameIds = pick(process.env.GAMES?.split(",") ?? []);
const saves = process.env.SAVE_DIR ?? join(ROOT, "saves");
/** Not every game has every file. A mistake in one must not stop the game. */
async function optional<T>(id: string, file: string): Promise<T | undefined> {
  if (!existsSync(join(ROOT, "games", id, `${file}.ts`))) return;
  try { return (await import(`../../games/${id}/${file}.ts`)).default as T; }
  catch (e) { console.warn(`  The ${file} of ${id} do not work`, e); }
}
const each = async <T>(get: (id: string) => Promise<T>) => Object.fromEntries(await Promise.all(gameIds.map(async (id) => [id, await get(id)] as const)));
const achievements = await each(async (id) => await optional<Achievements>(id, "achievements") ?? {});
const stats = await each((id) => optional<GameStats>(id, "stats"));
const rooms = Object.fromEntries(await Promise.all(gameIds.map(async (id) => {
  const def = (await import(`../../games/${id}/game.ts`)).default as GameDef<any, any>;
  return [id, defineRoom(createRoom(id, def, join(saves, `${id}.json`), achievements[id], stats[id]))] as const;
})));

export default defineServer({
  rooms,
  greet: false,
  express: (app) => {
    // Otherwise error pages show where the files are.
    app.set("env", "production");
    // Who is where, for the page where you pick a game.
    // What can be earned here. The front door asks, because only a game itself knows that after a restart.
    app.get("/achievements", (_req, res) => { res.json(Object.fromEntries(gameIds.map((id) => [id, Object.entries(achievements[id]).map(([key, { name, about, goal }]) => ({ id: key, title: name, about, goal: goal ?? 1 }))]))); });
    app.get("/stats", (_req, res) => {
      res.json(Object.fromEntries(gameIds.map((id) => [id, {
        ko: stats[id]?.ko.name, out: stats[id]?.ko.out, modes: modesOf.get(id)?.() ?? {},
        list: Object.entries(stats[id]?.list ?? {}).map(([key, { name, about, unit, highest }]) => ({ id: key, name, about, unit, highest })),
      } satisfies StatInfo])));
    });
    app.get("/info", (_req, res) => { res.json(Object.fromEntries([...live].map(([id, info]) => [id, info()]))); });
  },
});

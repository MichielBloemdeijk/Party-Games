import { join } from "node:path";
import { defineRoom, defineServer } from "@colyseus/core";
import { Encoder } from "@colyseus/schema";
import type { GameDef } from "../shared/game.ts";
import { ROOT, pick } from "./games.ts";
import { createRoom, live } from "./room.ts";

// Everybody gets the whole content library when they join.
Encoder.BUFFER_SIZE = 64 * 1024;

/** The games in this process. In real use that is one, tests run them all together. */
export const gameIds = pick(process.env.GAMES?.split(",") ?? []);
const saves = process.env.SAVE_DIR ?? join(ROOT, "saves");
const rooms = Object.fromEntries(await Promise.all(gameIds.map(async (id) => {
  const def = (await import(`../../games/${id}/game.ts`)).default as GameDef<any, any>;
  return [id, defineRoom(createRoom(id, def, join(saves, `${id}.json`)))] as const;
})));

export default defineServer({
  rooms,
  greet: false,
  express: (app) => {
    // Otherwise error pages show where the files are.
    app.set("env", "production");
    // Who is where, for the page where you pick a game.
    app.get("/info", (_req, res) => { res.json(Object.fromEntries([...live].map(([id, info]) => [id, info()]))); });
  },
});

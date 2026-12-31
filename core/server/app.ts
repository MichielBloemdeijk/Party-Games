import { existsSync } from "node:fs";
import { join } from "node:path";
import { defineRoom, defineServer } from "@colyseus/core";
import { WebSocketTransport } from "@colyseus/ws-transport";
import { Encoder } from "@colyseus/schema";
import type { Achievements } from "../shared/achievements.ts";
import type { GameDef } from "../shared/game.ts";
import type { GameStats, StatInfo } from "../shared/stats.ts";
import { ROOT, pick, tables } from "./games.ts";
import { PING, ask, createRoom, live, modesOf, mouth } from "./room.ts";
import { createRoundRoom, wire } from "./rounds.ts";

// Everybody gets the whole content library when they join.
Encoder.BUFFER_SIZE = 64 * 1024;

/** The games in this process. In real use that is one, tests run them all together. */
export const gameIds = pick(process.env.GAMES?.split(",") ?? []);
const saves = process.env.SAVE_DIR ?? join(ROOT, "saves");
/** All rooms that are always open. */
export const open: string[] = [];
/** Not every game has every file. A mistake in one must not stop the game. */
async function optional<T>(id: string, file: string): Promise<T | undefined> {
  if (!existsSync(join(ROOT, "games", id, `${file}.ts`))) return;
  try { return (await import(`../../games/${id}/${file}.ts`)).default as T; }
  catch (e) { console.warn(`  The ${file} of ${id} do not work`, e); }
}
const each = async <T>(get: (id: string) => Promise<T>) => Object.fromEntries(await Promise.all(gameIds.map(async (id) => [id, await get(id)] as const)));
const achievements = await each(async (id) => await optional<Achievements>(id, "achievements") ?? {});
const stats = await each((id) => optional<GameStats>(id, "stats"));
/** What kind of game a mode is, for every game with practice. */
const lessons: Record<string, (mode: string) => string> = {};
const rooms = Object.fromEntries((await Promise.all(gameIds.map(async (id) => {
  const def = (await import(`../../games/${id}/game.ts`)).default as GameDef<any, any>;
  const file = join(saves, `${id}.json`);
  const extra = Object.entries(def.tables ?? {}).map(([t, d]) => [`${id}-${t}`, defineRoom(createRoom(`${id}-${t}`, d, join(saves, `${id}-${t}.json`)))] as const);
  open.push(id, ...extra.map(([name]) => name));
  for (const [name, d] of [[id, def], ...Object.entries(def.tables ?? {}).map(([t, d]) => [`${id}-${t}`, d] as const)] as [string, GameDef<any, any>][]) {
    if (d.practice) { const { modes } = d.store.defaultContent(); lessons[name] = (m) => modes[m] ? d.practice!.kind(modes[m], m) : ""; }
  }
  return [[id, defineRoom(createRoom(id, def, file, achievements[id], stats[id]))], [`${id}-round`, defineRoom(createRoundRoom(id, def, file, stats[id]))], ...extra] as const;
}))).flat());
ask.send = (from, order) => wire.send({ k: "ask", from, order });
mouth.say = (from, to, id, what) => wire.send({ k: "say", from, to, id, what });

/** Who is where, for the page where you pick a game. */
export const gameInfo = () => Object.fromEntries([...live].map(([id, info]) => [id, info()]));

export default defineServer({
  rooms,
  greet: false,
  // Give slow devices room to catch up. Four unanswered pings allow 12 to 15 seconds of silence.
  transport: new WebSocketTransport({
    pingInterval: PING.every, pingMaxRetries: PING.missed,
    // Only the TV negotiates this through the front door. Reuse earlier updates to compress small changes.
    perMessageDeflate: { zlibDeflateOptions: { level: 1 }, clientNoContextTakeover: true },
  }),
  express: (app) => {
    // Otherwise error pages show where the files are.
    app.set("env", "production");
    // What can be earned here. The front door asks, because only a game itself knows that after a restart.
    app.get("/achievements", (_req, res) => { res.json(Object.fromEntries(gameIds.map((id) => [id, Object.entries(achievements[id]).map(([key, { name, about, goal }]) => ({ id: key, title: name, about, goal: goal ?? 1 }))]))); });
    app.get("/stats", (_req, res) => {
      res.json(Object.fromEntries(open.map((id) => [id, {
        ko: stats[id]?.ko.name, out: stats[id]?.ko.out, modes: modesOf.get(id)?.() ?? {},
        list: Object.entries(stats[id]?.list ?? {}).map(([key, { name, about, unit, highest }]) => ({ id: key, name, about, unit, highest })),
      } satisfies StatInfo])));
    });
    // What can be practised here: every kind of game once, with the name of the first mode that plays like it.
    app.get("/lessons", (_req, res) => {
      res.json(Object.fromEntries(gameIds.map((game) => {
        const kinds = new Map<string, string>();
        // What you learn at a table of a game counts for the game itself too.
        for (const [id, kindOf] of Object.entries(lessons)) {
          if ((tables[id] ?? id) !== game) continue;
          for (const [mode, name] of Object.entries(modesOf.get(id)?.() ?? {})) { const k = kindOf(mode); if (k && !kinds.has(k)) kinds.set(k, name); }
        }
        return [game, [...kinds].map(([k, name]) => ({ id: k, name }))];
      })));
    });
    app.get("/info", (_req, res) => { res.json(gameInfo()); });
  },
});

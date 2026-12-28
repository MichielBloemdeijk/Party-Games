// Runs one game. The front door (index.ts) starts one of these for every game and passes players on to it.
import { matchMaker } from "@colyseus/core";
import type { News } from "../shared/result.ts";
import app, { gameIds } from "./app.ts";
import { hear, outbox } from "./room.ts";

// Never stay behind when the front door is gone.
process.on("disconnect", () => process.exit());
outbox.send = (r) => { process.send?.(r); };
// tsx sends messages of its own too.
process.on("message", (m) => { if (["earned", "standing", "ranked"].includes((m as Partial<News> | null)?.k ?? "")) hear(m as News); });
// Only this PC can reach the game directly. Everybody else comes through the front door.
await app.listen(Number(process.env.WORKER_PORT), "127.0.0.1");
// One permanent room per game, so everybody who opens its page ends up together. Nobody can make another one.
matchMaker.controller.exposedMethods = ["join"];
for (const id of gameIds) await matchMaker.createRoom(id, {});
process.send?.("ready");

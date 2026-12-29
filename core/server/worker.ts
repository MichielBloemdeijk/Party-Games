// Runs one game. The front door (index.ts) starts one of these for every game and passes players on to it.
import { matchMaker } from "@colyseus/core";
import type { InfoReply } from "./worker-host.ts";
import type { News } from "../shared/result.ts";
import app, { gameInfo, open } from "./app.ts";
import { hear, outbox } from "./room.ts";
import { receive, wire } from "./rounds.ts";
import { isMessage } from "../shared/talk.ts";

// Never stay behind when the front door is gone.
process.on("disconnect", () => process.exit());
outbox.send = (r) => { process.send?.(r); };
// The front door knows where the other games are.
wire.send = (m) => { process.send?.(m); };
// tsx sends messages of its own too.
process.on("message", (m) => {
  const poll = m as { k?: string; id?: number } | null;
  if (poll?.k === "info" && typeof poll.id === "number") {
    const { id } = poll;
    const reply = (games: InfoReply["games"]) => process.send?.({ k: "info", id, games } satisfies InfoReply, () => {});
    // A broken call from one game should only leave it out of this overview.
    try { reply(gameInfo()); }
    catch (e) {
      console.warn("Could not read the room list", e);
      reply({});
    }
  } else if (isMessage(m)) void receive(m);
  else if (poll?.k === "rival") hear(m as News);
  else if (["earned", "standing", "ranked", "knows", "when"].includes((m as Partial<News> | null)?.k ?? "")) hear(m as News);
});
// Only this PC can reach the game directly. Everybody else comes through the front door.
await app.listen(Number(process.env.WORKER_PORT), "127.0.0.1");
// One permanent room per game, and one for each of its tables, so everybody who opens its page ends up together. Nobody can make another one. A round for the war has a room of its own, which people join by its id.
matchMaker.controller.exposedMethods = ["join", "joinById"];
for (const id of open) await matchMaker.createRoom(id, {});
process.send?.("ready");

import { Client, type Room } from "@colyseus/sdk";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, utimesSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test } from "vitest";

const PORT = 5900 + (process.pid % 90), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-games-"));
let server: ChildProcess;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const running = async () => { try { return Object.keys((await (await fetch(`${url}/games`)).json()).games).sort(); } catch { return []; } };
async function until(ok: () => Promise<boolean> | boolean): Promise<void> {
  for (let i = 0; i < 150; i++) { if (await ok()) return; await wait(200); }
  throw new Error("This took too long");
}
async function join_(game: string): Promise<{ room: Room; closed: () => boolean }> {
  const room = await new Client(`ws://localhost:${PORT}/play/${game}`).join(game, { name: "Ann" });
  let closed = false;
  for (const m of ["fx", "toast", "plan"]) room.onMessage(m, () => {});
  room.reconnection.enabled = false;
  room.onLeave(() => { closed = true; });
  return { room, closed: () => closed };
}

beforeAll(async () => {
  server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts", "crumble", "flare"], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "inherit" });
  await until(async () => (await running()).length === 2);
}, 40000);
afterAll(async () => { const gone = new Promise((r) => server.once("exit", r)); server.kill(); await gone; await wait(500); rmSync(saves, { recursive: true, force: true }); });

test("one game restarts while people play on in another", async () => {
  const crumble = await join_("crumble"), flare = await join_("flare");
  await until(() => !!(crumble.room.state as any).players?.get(crumble.room.sessionId));
  // The player sits on this PC, which the game must still see through the front door.
  expect((crumble.room.state as any).players.get(crumble.room.sessionId).owner).toBe(true);

  expect((await fetch(`${url}/restart/flare`, { method: "POST" })).status).toBe(403);
  expect((await fetch(`${url}/restart/flare`, { method: "POST", headers: { "x-party-games": "1" } })).status).toBe(204);
  await until(flare.closed);
  expect(await running()).toEqual(["crumble", "flare"]);
  expect(crumble.closed()).toBe(false);

  crumble.room.send("match", { start: true });
  await until(() => (crumble.room.state as any).phase === "playing");
  const again = await join_("flare");
  expect(again.closed()).toBe(false);
}, 40000);

test("changing the rules of a game restarts only that game", async () => {
  const crumble = await join_("crumble"), flare = await join_("flare"), file = "games/flare/rules.ts";
  await wait(300);
  utimesSync(file, new Date(), new Date());
  await until(flare.closed);
  await until(async () => (await running()).length === 2);
  expect(crumble.closed()).toBe(false);
}, 40000);

test("serves the page of every running game and nothing of others", async () => {
  expect(await (await fetch(`${url}/flare`)).text()).toContain("<title>Flare</title>");
  expect((await fetch(`${url}/play/splat/info`)).status).toBe(404);
});

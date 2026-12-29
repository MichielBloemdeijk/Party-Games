import { Client, type Room } from "@colyseus/sdk";
import { afterAll, afterEach, beforeAll, expect, test } from "vitest";
import { playerId } from "../core/server/player.ts";
import { tileAt } from "../core/shared/hex.ts";
import type { Boards } from "../core/shared/stats.ts";
import { TILE } from "../games/crumble/schema.ts";
import { openSite } from "../scripts/site.ts";

// What people earn in a real match goes from the process of the game to the front door, into the file, and back to everybody.
let site: Awaited<ReturnType<typeof openSite>>, url = "", PORT = 0;
beforeAll(async () => { ({ url, port: PORT } = site = await openSite(["crumble"], { practice: false })); });
afterAll(() => site?.close());
const open: Room[] = [];
afterEach(() => { for (const room of open.splice(0)) void room.leave().catch(() => {}); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function until(ok: () => Promise<boolean> | boolean): Promise<void> {
  for (let i = 0; i < 150; i++) { if (await ok()) return; await wait(200); }
  throw new Error("This took too long");
}
async function join_(game: string, uid = ""): Promise<{ room: Room; closed: () => boolean }> {
  const room = await new Client(`ws://localhost:${PORT}/play/${game}`).join(game, { name: uid || "Ann", uid });
  let closed = false;
  for (const m of ["fx", "toast", "plan"]) room.onMessage(m, () => {});
  room.reconnection.enabled = false;
  room.onLeave(() => { closed = true; });
  open.push(room);
  return { room, closed: () => closed };
}


test("an achievement goes from the match to the file and back to everybody, once", async () => {
  const boss = await join_("crumble", "Dash1"), other = await join_("crumble", "Dash2"), s = boss.room.state as any, told: any[][] = [[], []], popups: string[][] = [[], []];
  [boss, other].forEach((c, i) => { c.room.onMessage("earned", (list) => told[i].push(list)); c.room.onMessage("popup", (title) => popups[i].push(title)); });
  const id = playerId("Dash1"), me = () => s.players?.get(id);
  await until(() => !!me() && !!s.players.get(playerId("Dash2")));
  const host = [boss, other].find((c) => s.players.get(playerId(c === boss ? "Dash1" : "Dash2")).host)!.room;
  host.send("content", { op: "reset", group: "modes", id: "laststanding" });
  host.send("content", { op: "set", group: "modes", id: "laststanding", key: "countdown", value: 0 });
  host.send("match", { lobby: true, botCount: 0, mode: "laststanding", level: "disc" });
  const input = (boss.room as any).input();
  /** Walks to the edge and dashes off it. */
  const leap = async () => {
    // Every round starts with the button up, because only pressing it makes you dash.
    input.data.dash = false; input.send();
    await until(() => s.phase === "playing" && me().alive);
    await wait(100);
    for (let i = 0; i < 1800 && s.phase === "playing"; i++) {
      const d = Math.hypot(me().x, me().y) || 1;
      // The dash itself has to go over the edge. Walking the last part can take too long on a busy computer, and then the fall does not count.
      const ahead = tileAt(me().x * (1 + 2.5 / d), me().y * (1 + 2.5 / d));
      Object.assign(input.data, { mx: me().x / d || 1, my: me().y / d, dash: i % 10 < 5 && (ahead < 0 || s.tiles[ahead] === TILE.GONE) });
      input.send();
      await wait(16);
    }
    await until(() => s.phase === "results");
  };
  await until(() => s.phase === "lobby" && s.players.size === 2);
  host.send("match", { start: true });
  await leap();
  await until(() => told.every((l) => l.length > 0));
  const card = [{ player: id, name: "Dash1", color: me().color, title: "Look before you leap", about: expect.any(String) }];
  expect(told).toEqual([[card], [card]]);
  // The next round, and the same thing again.
  await leap();
  await wait(200);
  expect([told, popups]).toEqual([[[card], [card]], [["Look before you leap"], []]]);

  // The list shows everybody who has it, but only your own code shows how far you are.
  const list = async (code?: string) => (await (await fetch(`${url}/achievements`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) })).json()).crumble as { title: string; times: number; earned: boolean; who: string[] }[];
  const find = async (title: string, code?: string) => { const { times, earned, who } = (await list(code)).find((a) => a.title === title)!; return [times, earned, who]; };
  await expect.poll(() => find("Look before you leap", "Dash1"), { timeout: 5000 }).toEqual([2, true, ["Dash1"]]);
  expect(await find("Look before you leap", "Dash2")).toEqual([0, false, ["Dash1"]]);
  expect([await find("Gravity checks out", "Dash1"), await find("Gravity checks out")]).toEqual([[2, false, []], [0, false, []]]);
}, 120_000);

test("a match ends up on the leaderboard", async () => {
  const ask = async (body: object) => await (await fetch(`${url}/boards`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ game: "crumble", ...body }) })).json() as Boards;
  const boss = await join_("crumble", "Board1"), other = await join_("crumble", "Board2"), s = boss.room.state as any, id = playerId("Board1"), me = () => s.players?.get(id);
  await until(() => !!me() && !!s.players.get(playerId("Board2")));
  const host = [boss, other].find((c) => s.players.get(playerId(c === boss ? "Board1" : "Board2")).host)!.room;
  host.send("content", { op: "reset", group: "modes", id: "laststanding" });
  // Two rounds instead of three is still a fair match.
  for (const [key, value] of [["winsNeeded", 2], ["countdown", 0]]) host.send("content", { op: "set", group: "modes", id: "laststanding", key, value });
  host.send("match", { lobby: true, botCount: 0, mode: "laststanding", level: "disc" });
  await until(() => s.phase === "lobby" && s.players.size === 2);
  host.send("match", { start: true });
  const input = (boss.room as any).input(), won = () => s.players.get(playerId("Board2")).wins;
  // Walks off the edge every round.
  for (let i = 0; i < 1500 && won() < 2; i++) { const d = Math.hypot(me().x, me().y) || 1; Object.assign(input.data, { mx: me().x / d || 1, my: me().y / d }); input.send(); await wait(16); }
  await until(async () => (await ask({})).ranking.some((p) => p.name === "Board1"));
  const b = await ask({ code: "Board1" }), mine = (stat: string) => b.stats.find((x) => x.id === stat)!.rows.find((r) => r.me)!.values;
  expect(b.modes).toContainEqual({ id: "laststanding", name: "Last One Standing" });
  expect(b.ranking.find((p) => p.me)).toMatchObject({ name: "Board1", place: 0, matches: 1, need: "1 of 5 matches" });
  // The settings were changed a little, so this is no record.
  expect([mine("slips"), mine("wins"), mine("matches")]).toEqual([[2, 2, 0], [0, 0], [1]]);
  // Nonsense gives an empty board.
  expect((await ask({ game: 5, mode: ["x"], period: "never" })).ranking.every((p) => !p.me)).toBe(true);
  expect((await ask({ mode: "nothing" })).ranking).toEqual([]);
}, 60000);

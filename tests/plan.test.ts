import { ColyseusTestServer } from "@colyseus/testing";
import { rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, expect, test, vi } from "vitest";
import { cleanPlan, goesWith, nextOf, readPlan } from "../core/shared/plan.ts";
import { freePort } from "../scripts/site.ts";

process.env.SAVE_DIR = join(tmpdir(), `party-games-plan-${process.pid}`); process.env.SAME_PLACE = "";
let server: ColyseusTestServer;
beforeAll(async () => { const { default: app } = await import("../core/server/app.ts"); await app.listen(await freePort()); server = new ColyseusTestServer(app as any); });
afterAll(async () => { await server.shutdown(); rmSync(process.env.SAVE_DIR!, { recursive: true, force: true }); });
const until = (what: () => unknown) => vi.waitFor(() => { if (!what()) throw new Error(`Never came true: ${what}`); }, 5000);
async function open(game: string) {
  const room = await server.createRoom(game, {}) as any, ann = await server.connectTo(room, { name: "Ann", uid: "ann" }), bob = await server.connectTo(room, { name: "Bob", uid: "bob" });
  for (const c of [ann, bob]) c.onMessage("*", () => {});
  return { room, ann, bob, s: room.state };
}
/** Ends the match like the game does it: somebody won, and after the results everybody is back. */
async function win(room: any, who: string) { room.state.winner = who; room.sim.onResult(room.sim.result()); room.sim.toLobby(); }

test("a plan has only what the game has", () => {
  const things = { modes: { a: { teams: 0 }, b: { teams: 2, level: "own" } }, levels: { own: {}, x: {} } };
  expect(cleanPlan([{ mode: "a", level: "x", split: 1 }, { mode: "a", level: "nowhere", split: "2" }, { mode: "constructor" }, null], things)).toEqual([{ mode: "a", level: "x", split: 1 }, { mode: "a", level: "", split: 0 }]);
  // One match is no plan.
  expect([cleanPlan([{ mode: "a" }], things), cleanPlan("a", things), cleanPlan(Array(30).fill({ mode: "a" }), things).length, readPlan("{"), readPlan("")]).toEqual([[], [], 9, [], []]);
  expect([nextOf([]), nextOf([{ mode: "a", level: "", split: 0, won: "Ann" }, { mode: "a", level: "", split: 0 }])]).toEqual([0, 1]);
  expect([goesWith(things.modes, "a", "x"), goesWith(things.modes, "a", "own"), goesWith(things.modes, "b", "own"), goesWith(things.modes, "b", "x")]).toEqual([true, false, true, false]);
});

test("matches of a plan follow each other, and the last one ends in the lobby", async () => {
  const { room, ann, bob, s } = await open("crumble"), plan = [{ mode: "laststanding", level: "donut", split: 0 }, { mode: "shootout", level: "", split: 0 }];
  expect([s.random, s.plan]).toEqual(["on", "[]"]);
  bob.send("match", { plan }); ann.send("match", { plan, turn: 1 }); await until(() => s.planIndex === 1);
  // The place of the second one is a surprise, and everybody sees which match they look at.
  expect([s.mode, s.random]).toEqual(["shootout", "on"]);
  ann.send("match", { mode: "korace" }); await until(() => readPlan(s.plan)[1].mode === "korace"); expect(readPlan(s.plan)[0].mode).toBe("laststanding");
  ann.send("match", { start: true }); await until(() => s.phase !== "lobby");
  expect([s.planIndex, s.mode, s.level]).toEqual([0, "laststanding", "donut"]);
  await win(room, "Ann"); await until(() => s.planIndex === 1 && s.phase !== "lobby"); expect([s.mode, readPlan(s.plan).map((r) => r.won)]).toEqual(["korace", ["Ann", undefined]]);
  // Whoever stops a match plays the same one again.
  ann.send("match", { lobby: true }); await until(() => s.phase === "lobby"); await new Promise((r) => setTimeout(r, 200)); expect([s.phase, s.planIndex]).toEqual(["lobby", 1]);
  ann.send("match", { start: true }); await until(() => s.phase !== "lobby"); expect(s.planIndex).toBe(1);
  await win(room, "Bob"); await until(() => s.planIndex === 0 && s.phase === "lobby"); expect(readPlan(s.plan).map((r) => r.won)).toEqual(["Ann", "Bob"]);
  // Once more from the beginning.
  ann.send("match", { start: true }); await until(() => s.phase !== "lobby"); expect([s.planIndex, readPlan(s.plan).map((r) => r.won)]).toEqual([0, [undefined, undefined]]);
  ann.send("match", { lobby: true }); await until(() => s.phase === "lobby"); ann.send("match", { plan: [] }); await until(() => s.plan === "[]");
});

test("Flare keeps each win with its match when planning returns to the first player", async () => {
  const { room, s, ann } = await open("flare"), round = { mode: "suns", level: "ember", split: 0 };
  ann.send("match", { plan: [round, round], start: true });
  await until(() => s.phase !== "lobby");
  await win(room, "Ann");
  await until(() => readPlan(s.plan)[0]?.won === "Ann" && s.phase !== "lobby");
  // Each new match starts with the first player, even for the second match in the list.
  expect([s.planIndex, s.turn]).toEqual([1, 0]);
  await win(room, "Bob");
  expect(readPlan(s.plan).map((r) => r.won)).toEqual(["Ann", "Bob"]);
  await room.disconnect();
});

test("the game chooses another place that goes with the mode, until the host picks one", async () => {
  const { room, ann, s } = await open("crumble"), seen: string[] = [];
  ann.send("match", { mode: "shootout" }); await until(() => s.mode === "shootout");
  for (let i = 0; i < 6; i++) { ann.send("match", { start: true }); await until(() => s.phase !== "lobby"); expect(room.sim.content.levels[s.level].grid).toBe("square"); expect(s.level).not.toBe(seen.at(-1)); seen.push(s.level); ann.send("match", { lobby: true }); await until(() => s.phase === "lobby"); }
  ann.send("match", { level: "office" }); await until(() => s.random === "off");
  ann.send("match", { start: true }); await until(() => s.phase !== "lobby"); expect(s.level).toBe("office");
});

test("a whole evening has no plan, and rules that look like places stay what they are", async () => {
  for (const [game, random, plan] of [["party", "", ""], ["war", "", ""], ["minigames", "", "[]"], ["splat", "on", "[]"]]) { const { s, room } = await open(game); expect([game, s.random, s.plan]).toEqual([game, random, plan]); await room.disconnect(); }
});

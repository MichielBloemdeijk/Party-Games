import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync, rmSync } from "node:fs";
import { History } from "../core/server/history.ts";
import { forget, writeWhen } from "../core/server/knowing.ts";
import { playerId } from "../core/server/player.ts";
import { COUNT, GROW, KNOWN, PRACTICE, type Rehearsal } from "../core/shared/match.ts";
import { rngFrom } from "../core/shared/random.ts";
import type { Report } from "../core/shared/result.ts";
import type { RoundOrder, RoundReport } from "../core/shared/round.ts";
import minigames from "../games/minigames/game.ts";
import { freePort } from "../scripts/site.ts";

// Before a game that is new for somebody, everybody practises until they are ready.
const LIMIT = 40, dt = 1 / 60;

describe("the rules of the start", () => {
  function table(knows: Record<string, boolean>, when: ReturnType<Rehearsal["when"]> = "first", countdown = 9) {
    const content = minigames.store.defaultContent();
    for (const m of Object.values(content.modes)) m.countdown = countdown;
    const sim = minigames.create({ content, rng: rngFrom(3), emit: () => {}, tell: () => {} }), learned: string[] = [], gone = new Set<string>();
    sim.setBots(2); sim.toLobby();
    const know: Record<string, boolean> = { ...knows };
    for (const id of Object.keys(knows)) sim.addPlayer(id, id);
    sim.rehearsal = { when: () => when, kind: () => "rocket", seconds: () => LIMIT, knows: (id) => !!know[id], learned: (id) => { learned.push(id); know[id] = true; }, here: (id) => !gone.has(id) };
    sim.startMatch();
    const s = sim.state as unknown as { phase: string; timer: number; practice: number; players: Map<string, { ready: boolean; bot: boolean; inGame: boolean }> };
    return { sim, s, know, learned, gone, ready: (id: string) => s.players.get(id)!.ready, say: (id: string, ready = true) => sim.setProfile(id, { ready }), run: (seconds: number) => { for (let t = 0; t < seconds; t += dt) sim.tick(dt); } };
  }

  test("two people of whom one is new: it waits for the new one, and the other is ready already", () => {
    const t = table({ ann: true, bob: false });
    expect([t.s.phase, t.s.practice, t.ready("ann"), t.ready("bob")]).toEqual(["countdown", PRACTICE.on, true, false]);
    expect(t.s.timer).toBeCloseTo(LIMIT + COUNT, 1);
    t.run(20);
    expect(t.s.practice).toBe(PRACTICE.on);
    // Ready can be taken back, also by somebody who knows it.
    t.say("ann", false); t.say("bob"); t.run(1);
    expect(t.s.practice).toBe(PRACTICE.on);
    t.say("bob", false); t.say("ann"); t.run(1);
    expect(t.s.practice).toBe(PRACTICE.on);
    t.say("bob"); t.run(dt);
    expect([t.s.phase, t.s.practice]).toEqual(["countdown", PRACTICE.over]);
    expect(t.s.timer).toBeCloseTo(COUNT + GROW, 1);
    expect(t.learned).toContain("bob");
    // Too late to change your mind.
    t.say("bob", false);
    expect(t.ready("bob")).toBe(true);
    t.run(COUNT + GROW);
    expect([t.s.phase, t.s.practice]).toEqual(["playing", PRACTICE.none]);
  });

  test("nobody is new: the same window, only shorter, and it waits for everybody", () => {
    const t = table({ ann: true, bob: true });
    expect([t.s.phase, t.s.practice, t.ready("ann"), t.ready("bob")]).toEqual(["countdown", PRACTICE.on, false, false]);
    expect(t.s.timer).toBeCloseTo(KNOWN + COUNT, 1);
    t.say("ann"); t.run(5);
    expect([t.s.practice, t.ready("ann"), t.ready("bob")]).toEqual([PRACTICE.on, true, false]);
    // Also when the host picks another arena meanwhile.
    t.sim.setLevel("small");
    expect([t.s.practice, t.ready("ann")]).toEqual([PRACTICE.on, true]);
    t.say("bob"); t.run(dt);
    expect(t.s.practice).toBe(PRACTICE.over);
    expect(t.s.timer).toBeCloseTo(COUNT + GROW, 1);
    // One of them went away, and it does not wait for that.
    const alone = table({ ann: true, bob: true });
    alone.gone.add("bob"); alone.say("ann"); alone.run(dt);
    expect(alone.s.practice).toBe(PRACTICE.over);
    // Nobody says anything.
    const still = table({ ann: true });
    still.run(KNOWN - 0.5);
    expect(still.s.practice).toBe(PRACTICE.on);
    still.run(0.6);
    expect(still.s.practice).toBe(PRACTICE.over);
  });

  test("also a game with a short countdown has the window", () => {
    const t = table({ ann: true }, "first", 3);
    expect(t.s.practice).toBe(PRACTICE.on);
    expect(t.s.timer).toBeCloseTo(KNOWN + COUNT, 1);
  });

  test("in a round of another game that everybody knows, most of them ready is enough, but not when it is new for somebody", () => {
    for (const eve of [true, false]) {
      const t = table({ ann: true, bob: true, eve });
      t.sim.single = true;
      t.say("ann"); t.say("bob"); t.run(1);
      expect(t.s.practice).toBe(PRACTICE.on);
      expect(t.s.timer < COUNT + 4).toBe(eve);
    }
  });

  test("somebody who does nothing keeps the others waiting until the limit, and not longer", () => {
    const t = table({ ann: false, bob: false });
    t.say("ann"); t.run(LIMIT - 0.5);
    expect(t.s.practice).toBe(PRACTICE.on);
    t.run(0.6);
    expect(t.s.practice).toBe(PRACTICE.over);
    // The time was up, but they were there for all of it.
    expect([...new Set(t.learned)].sort()).toEqual(["ann", "bob"]);
  });

  test("who joins late, leaves, loses the connection or watches never keeps the others waiting", () => {
    const t = table({ ann: false, bob: false });
    t.sim.addPlayer("eve", "eve");
    t.say("ann"); t.run(1);
    // In the menu, and then in the game.
    t.sim.enter("eve"); t.run(1);
    expect([t.s.practice, t.ready("eve")]).toEqual([PRACTICE.on, false]);
    t.gone.add("bob"); t.run(dt);
    expect(t.s.practice).toBe(PRACTICE.over);
    for (const leave of ["removePlayer", "leaveMatch"] as const) {
      const o = table({ ann: false, bob: false });
      o.say("ann"); o.sim[leave]("bob"); o.run(dt);
      expect(o.s.practice).toBe(PRACTICE.over);
    }
    // Whoever knows it and comes in late is ready too.
    const o = table({ ann: false, bob: false }); o.know.eve = true;
    o.sim.addPlayer("eve", "eve"); o.sim.enter("eve");
    expect(o.ready("eve")).toBe(true);
  });

  test("bots have no vote, and without people there is nobody to wait for", () => {
    const t = table({ ann: false });
    expect([...t.s.players.values()].filter((p) => p.bot && p.ready)).toEqual([]);
    t.say("ann"); t.run(dt);
    expect(t.s.practice).toBe(PRACTICE.over);
    expect(table({}).s.practice).toBe(PRACTICE.none);
  });

  test("the setting: always asks everybody, never asks nobody", () => {
    const always = table({ ann: true }, "always");
    expect([always.s.practice, always.ready("ann")]).toEqual([PRACTICE.on, false]);
    const never = table({ ann: false }, "never", 3);
    expect(never.s.practice).toBe(PRACTICE.none);
    // There is still a card to read.
    expect(never.s.timer).toBeGreaterThan(COUNT + 4);
  });

  test("laws and a stake give more time in the same window, and nothing comes after it", () => {
    for (const ann of [false, true]) {
      const t = table({ ann });
      t.sim.reading = 4; t.sim.startMatch();
      expect([t.s.practice, t.ready("ann")]).toEqual([PRACTICE.on, false]);
      expect(t.s.timer).toBeCloseTo((ann ? KNOWN : LIMIT) + 4 + COUNT, 1);
      t.say("ann"); t.run(dt);
      expect(t.s.practice).toBe(PRACTICE.over);
      expect(t.s.timer).toBeCloseTo(COUNT + GROW, 1);
    }
  });

  test("a second round and another arena in the same match have no practice, and every new match has", () => {
    const t = table({ ann: false });
    t.sim.mode.winsNeeded = 3;
    t.sim.setLevel("small");
    expect(t.s.practice).toBe(PRACTICE.on);
    t.say("ann"); t.run(COUNT + GROW + 1);
    t.s.phase = "results"; t.s.timer = 0; t.run(dt);
    expect([t.s.phase, t.s.practice, t.ready("ann")]).toEqual(["countdown", PRACTICE.none, false]);
    t.sim.setLevel("big");
    expect(t.s.practice).toBe(PRACTICE.none);
    t.sim.startMatch();
    expect(t.s.practice).toBe(PRACTICE.on);
    expect(t.s.timer).toBeCloseTo(KNOWN + COUNT, 1);
    t.sim.addPlayer("bob", "bob"); t.sim.enter("bob"); t.sim.startMatch();
    expect([t.s.practice, t.ready("ann"), t.ready("bob")]).toEqual([PRACTICE.on, true, false]);
    expect(t.s.timer).toBeCloseTo(LIMIT + COUNT, 1);
  });

  test("the front door says a moment later that somebody knows it", () => {
    const t = table({ ann: false, bob: false });
    t.know.ann = true; t.sim.knew("ann");
    expect([t.s.practice, t.ready("ann")]).toEqual([PRACTICE.on, true]);
    t.know.bob = true; t.sim.knew("bob");
    expect([t.s.practice, t.ready("ann"), t.ready("bob")]).toEqual([PRACTICE.on, false, false]);
    expect(t.s.timer).toBeCloseTo(KNOWN + COUNT, 1);
  });
});

test("the front door remembers it per person and per game, also under the same name on another device", () => {
  const h = new History(":memory:"), id = (c: string) => `p-${c.repeat(16)}`, player = (c: string, name: string, game = "minigames"): Report => ({ k: "player", id: id(c), game, name, skin: "viking", cls: "", color: 4 });
  const knows = (r: Report) => { const n = h.report(r).find((n) => n.k === "knows"); return n?.k === "knows" ? [n.player, n.kinds.sort()] : null; };
  expect(knows(player("a", "Ann"))).toEqual([id("a"), []]);
  for (let i = 0; i < 2; i++) h.report({ k: "learned", game: "minigames", player: id("a"), name: "Ann", kind: "rocket" });
  h.report({ k: "match", game: "minigames", tuned: false, result: { mode: "sheep", level: "normal", seconds: 60, teams: false, players: [{ id: id("a"), name: "Ann", bot: false, team: 0, place: 1, score: 3, wins: 1, falls: 0 }, { id: "bot1", name: "Pip", bot: true, team: 0, place: 2, score: 3, wins: 1, falls: 0 }] } });
  expect(knows(player("a", "Ann"))).toEqual([id("a"), ["rocket"]]);
  expect(knows(player("b", "ann"))).toEqual([id("b"), ["rocket"]]);
  expect(knows(player("b", "ann", "splat"))).toEqual([id("b"), []]);
  // Playing a match is no practice, and the name of somebody who never chose one proves nothing.
  h.report({ k: "learned", game: "minigames", player: id("d"), name: "Player", kind: "rocket" });
  expect(knows(player("e", "Player"))).toEqual([id("e"), []]);
  // Somebody wants to do it again, also under that name on the other device, and nothing changes for another game.
  h.report({ k: "learned", game: "splat", player: id("a"), name: "Ann", kind: "splat" });
  expect([h.practised(id("a"), "minigames"), h.practised(id("b"), "splat")]).toEqual([["rocket"], ["splat"]]);
  // The last battle has a table of its own, and it is the same battle as in the war.
  h.report({ k: "learned", game: "war", player: id("a"), name: "Ann", kind: "battle" });
  expect(h.report(player("a", "Ann", "war-battle")).find((n) => n.k === "knows")).toMatchObject({ game: "war", kinds: ["battle"] });
  expect(h.again(id("a"), "minigames")).toEqual({ k: "knows", game: "minigames", player: id("a"), kinds: [], all: true });
  expect([h.practised(id("a"), "minigames"), h.practised(id("b"), "minigames"), h.practised(id("a"), "splat")]).toEqual([[], [], ["splat"]]);
  h.close();
});

describe("on the server", async () => {
  process.env.SAVE_DIR = join(tmpdir(), `party-games-practice-${process.pid}`);
  const file = join(process.env.SAVE_DIR, "practice.json");
  const { askers, ask, hear, outbox } = await import("../core/server/room.ts");
  let server: ColyseusTestServer, heard: RoundReport[] = [], sent: Report[] = [];
  beforeAll(async () => { const { default: app } = await import("../core/server/app.ts"); await app.listen(await freePort()); server = new ColyseusTestServer(app as any); askers.set("test", (r) => heard.push(r)); outbox.send = (r) => { sent.push(r); }; });
  beforeEach(() => { heard = []; sent = []; forget(); rmSync(file, { force: true }); });
  afterAll(async () => { await server.shutdown(); rmSync(process.env.SAVE_DIR!, { recursive: true, force: true }); });
  const until = async (ok: () => unknown) => { for (let i = 0; i < 200 && !ok(); i++) await new Promise((r) => setTimeout(r, 25)); expect(!!ok()).toBe(true); };
  const person = (uid: string, color: number) => ({ id: playerId(uid), name: uid, color, skin: "viking" });
  const order = (o: Partial<RoundOrder> = {}): RoundOrder => ({ id: "r1", game: "minigames", mode: "rocket", seconds: 60, people: [person("ann", 3), person("bob", 5)], bots: [{ id: "bot-x", name: "Moss", color: 7, skin: "bear" }], laws: [], ...o });
  const join_ = async (room: any, uid: string) => { const c = await server.connectTo(room, { uid, name: uid } as any); for (const m of ["fx", "toast", "over", "law", "earned", "popup"]) c.onMessage(m, () => {}); return c; };
  async function round(o: Partial<RoundOrder> = {}) {
    heard = []; ask.send("test", order(o));
    await until(() => heard.length);
    const room = server.getRoomById((heard[0] as { room: string }).room) as any;
    onTestFinished(() => void room.disconnect().catch(() => {}));
    return { room, s: room.state };
  }

  test("a round of Party or the war: practise while others load, wait for everybody, and remember it for the next one", async () => {
    const { room, s } = await round(), ann = await join_(room, "ann");
    await until(() => s.practice === PRACTICE.on);
    ann.send("profile", { ready: true });
    await until(() => s.players.get(playerId("ann")).ready);
    for (let i = 0; i < 30; i++) room.step(dt);
    // Bob is still loading.
    expect([room.started, s.practice]).toEqual([false, PRACTICE.on]);
    const bob = await join_(room, "bob");
    await until(() => room.started);
    expect([s.practice, s.players.get(playerId("ann")).ready, s.players.get(playerId("bob")).ready]).toEqual([PRACTICE.on, true, false]);
    bob.send("profile", { ready: true });
    await until(() => s.practice === PRACTICE.over);
    expect(sent.filter((r) => r.k === "learned").map((r) => r.k === "learned" && [r.game, r.player, r.name, r.kind])).toEqual([["minigames", playerId("ann"), "ann", "rocket"], ["minigames", playerId("bob"), "bob", "rocket"]]);

    const next = await round({ id: "r2" });
    await join_(next.room, "ann"); await join_(next.room, "bob");
    await until(() => next.room.started);
    expect([next.s.practice, next.s.players.get(playerId("ann")).ready]).toEqual([PRACTICE.on, false]);
    expect(next.s.timer).toBeLessThanOrEqual(KNOWN + COUNT);
    const other = await round({ id: "r3", mode: "sheep" });
    await join_(other.room, "ann"); await join_(other.room, "bob");
    await until(() => other.room.started);
    expect(other.s.practice).toBe(PRACTICE.on);
    expect(other.s.timer).toBeGreaterThan(KNOWN + COUNT + 5);
  }, 30_000);

  test("somebody who stays away does not stop a round, and a law gives more time", async () => {
    const { room, s } = await round({ laws: ["tiny"] }), ann = await join_(room, "ann");
    room.waited = 14;
    await until(() => room.started);
    expect(s.practice).toBe(PRACTICE.on);
    expect(s.timer).toBeGreaterThan(LIMIT + COUNT);
    ann.send("profile", { ready: true });
    await until(() => s.practice === PRACTICE.over);
    expect(s.timer).toBeLessThanOrEqual(COUNT + GROW);
  }, 20_000);

  test("after a restart the front door says it again, only practice counts, and somebody can ask to do it all again", async () => {
    const room = await server.createRoom("minigames", {}) as any, s = room.state, id = playerId("ann"), ann = await join_(room, "ann");
    hear({ k: "knows", game: "minigames", player: id, kinds: ["sheep", "rocket"] });
    ann.send("match", { mode: "sheep", start: true }); await until(() => s.phase === "countdown");
    const short = () => s.practice === PRACTICE.on && s.timer <= KNOWN + COUNT;
    expect(short()).toBe(true);
    ann.send("match", { mode: "rocket" }); await until(() => s.mode === "rocket");
    expect(short()).toBe(true);
    ann.send("match", { mode: "magnets" }); await until(() => s.mode === "magnets");
    expect([s.practice, s.players.get(id).ready, short()]).toEqual([PRACTICE.on, false, false]);
    // Nobody presses anything until the time is up. They were there, so they know it.
    room.setFixedTimestep(() => {}, 1);
    for (let i = 0; i < 60 * 60 && s.practice === PRACTICE.on; i++) room.step(dt);
    room.sim.startMatch();
    expect(short()).toBe(true);
    hear({ k: "knows", game: "minigames", player: id, kinds: [], all: true });
    room.sim.startMatch();
    expect([s.practice, short()]).toEqual([PRACTICE.on, false]);
    // The choice can also be made outside of the game.
    hear({ k: "when", when: "never" });
    expect(s.rehearse).toBe("never");
  }, 40_000);

  test("the host chooses when to practise, for every game on this server and also after a restart", async () => {
    const room = await server.createRoom("minigames", {}) as any, party = await server.createRoom("party", {}) as any, ann = await join_(room, "ann"), bob = await join_(room, "bob");
    expect([room.state.rehearse, party.state.rehearse, (await server.createRoom("crumble", {}) as any).sim.onRound]).toEqual(["first", "first", undefined]);
    bob.send("match", { practice: "never" }); ann.send("match", { practice: "nonsense" }); ann.send("match", { practice: "always" });
    await until(() => room.state.rehearse === "always");
    expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ when: "always" });
    // Another game reads it when a match starts.
    writeWhen(file, "never");
    ann.send("match", { mode: "rocket", start: true }); await until(() => room.state.phase === "countdown");
    expect([room.state.practice, room.state.rehearse]).toEqual([PRACTICE.none, "never"]);
    await join_(party, "ann");
    expect(party.state.rehearse).toBe("never");
  }, 20_000);
});

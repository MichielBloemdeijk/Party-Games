import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, beforeEach, describe, expect, onTestFinished, test } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { readFileSync, rmSync } from "node:fs";
import { History } from "../core/server/history.ts";
import { forget, writeWhen } from "../core/server/knowing.ts";
import { playerId } from "../core/server/player.ts";
import { CARD, COUNT, GROW, PRACTICE, type Rehearsal } from "../core/shared/match.ts";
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

  test("nobody is new: only the card, until everybody is ready, and anybody can still ask for practice", () => {
    const t = table({ ann: true, bob: true });
    expect([t.s.phase, t.s.practice, t.ready("ann")]).toEqual(["countdown", PRACTICE.offer, false]);
    expect(t.s.timer).toBe(CARD);
    t.sim.askPractice("ann");
    expect([t.s.practice, t.ready("ann"), t.ready("bob")]).toEqual([PRACTICE.on, false, true]);
    t.say("ann"); t.run(dt);
    expect(t.s.practice).toBe(PRACTICE.over);
    // Once is enough.
    t.sim.askPractice("bob");
    expect(t.s.practice).toBe(PRACTICE.over);
    // One of them went away, and the card does not wait for that.
    const alone = table({ ann: true, bob: true });
    alone.gone.add("bob"); alone.say("ann"); alone.run(dt);
    expect(alone.s.timer).toBeLessThanOrEqual(COUNT);
    const quick = table({ ann: true });
    quick.say("ann"); quick.run(dt);
    expect(quick.s.timer).toBeLessThanOrEqual(COUNT);
    quick.sim.askPractice("ann");
    expect(quick.s.practice).toBe(PRACTICE.offer);
  });

  test("whoever is ready and then asks for practice stays ready, and it lasts until the others are too", () => {
    const t = table({ ann: true, bob: true });
    t.say("ann"); t.sim.askPractice("ann"); t.run(5);
    expect([t.s.practice, t.ready("ann"), t.ready("bob")]).toEqual([PRACTICE.on, true, false]);
    // Also when the host picks another arena meanwhile.
    t.sim.setLevel("small");
    expect(t.ready("ann")).toBe(true);
    t.say("bob"); t.run(dt);
    expect(t.s.timer).toBeLessThanOrEqual(COUNT + GROW);
    // When everybody is ready the match starts, so there is nothing left to practise for.
    const all = table({ ann: true });
    all.say("ann"); all.sim.askPractice("ann");
    expect(all.s.practice).toBe(PRACTICE.offer);
  });

  test("also a game with a short countdown shows the card long enough to ask for practice", () => {
    const t = table({ ann: true }, "first", 3);
    expect(t.s.practice).toBe(PRACTICE.offer);
    expect(t.s.timer).toBe(CARD);
    t.sim.askPractice("ann");
    expect(t.s.practice).toBe(PRACTICE.on);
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
    never.sim.askPractice("ann");
    expect(never.s.practice).toBe(PRACTICE.none);
  });

  test("with laws or a stake there is time to read after practice", () => {
    const t = table({ ann: false });
    t.sim.reading = 4; t.sim.startMatch();
    t.say("ann"); t.run(dt);
    expect([t.s.practice, t.ready("ann")]).toEqual([PRACTICE.none, false]);
    expect(t.s.timer).toBeGreaterThan(COUNT + 4);
    t.sim.askPractice("ann");
    expect(t.s.practice).toBe(PRACTICE.none);
    t.say("ann"); t.run(dt);
    expect(t.s.timer).toBeLessThanOrEqual(COUNT);
  });

  test("a second round and another arena in the same match have no practice, a new match only when somebody is new", () => {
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
    expect(t.s.practice).toBe(PRACTICE.offer);
    t.sim.addPlayer("bob", "bob"); t.sim.enter("bob"); t.sim.startMatch();
    expect(t.s.practice).toBe(PRACTICE.on);
  });

  test("the front door says a moment later that somebody knows it", () => {
    const t = table({ ann: false, bob: false });
    t.know.ann = true; t.sim.knew("ann");
    expect([t.s.practice, t.ready("ann")]).toEqual([PRACTICE.on, true]);
    t.know.bob = true; t.sim.knew("bob");
    expect(t.s.practice).toBe(PRACTICE.offer);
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
    expect(next.s.practice).toBe(PRACTICE.offer);
    const other = await round({ id: "r3", mode: "sheep" });
    await join_(other.room, "ann"); await join_(other.room, "bob");
    await until(() => other.room.started);
    expect(other.s.practice).toBe(PRACTICE.on);
  }, 30_000);

  test("somebody who stays away does not stop a round, and a law leaves time to read", async () => {
    const { room, s } = await round({ laws: ["tiny"] }), ann = await join_(room, "ann");
    room.waited = 14;
    await until(() => room.started);
    ann.send("profile", { ready: true });
    await until(() => s.practice === PRACTICE.none);
    expect([s.phase, s.players.get(playerId("ann")).ready]).toEqual(["countdown", false]);
    expect(s.timer).toBeGreaterThan(COUNT + 2);
  }, 20_000);

  test("after a restart the front door says it again, only practice counts, and somebody can ask to do it all again", async () => {
    const room = await server.createRoom("minigames", {}) as any, s = room.state, id = playerId("ann"), ann = await join_(room, "ann");
    hear({ k: "knows", game: "minigames", player: id, kinds: ["sheep", "rocket"] });
    ann.send("match", { mode: "sheep", start: true }); await until(() => s.phase === "countdown");
    expect(s.practice).toBe(PRACTICE.offer);
    ann.send("match", { mode: "rocket" }); await until(() => s.mode === "rocket");
    expect(s.practice).toBe(PRACTICE.offer);
    ann.send("practise"); await until(() => s.practice === PRACTICE.on);
    ann.send("match", { mode: "magnets" }); await until(() => s.mode === "magnets");
    expect([s.practice, s.players.get(id).ready]).toEqual([PRACTICE.on, false]);
    // Nobody presses anything until the time is up. They were there, so they know it.
    room.setFixedTimestep(() => {}, 1);
    for (let i = 0; i < 60 * 60 && s.practice === PRACTICE.on; i++) room.step(dt);
    room.sim.startMatch();
    expect(s.practice).toBe(PRACTICE.offer);
    hear({ k: "knows", game: "minigames", player: id, kinds: [], all: true });
    room.sim.startMatch();
    expect(s.practice).toBe(PRACTICE.on);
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

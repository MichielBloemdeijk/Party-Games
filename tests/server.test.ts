import { ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, expect, onTestFinished, test, vi } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { DOZED, REPLACED } from "../core/shared/config.ts";
import { History } from "../core/server/history.ts";
import { playerId } from "../core/server/player.ts";
import { hear, live, outbox } from "../core/server/room.ts";
import type { Report } from "../core/shared/result.ts";
import crumble from "../games/crumble/game.ts";
import { freePort } from "../scripts/site.ts";

process.env.SAVE_DIR = join(tmpdir(), `party-games-test-${process.pid}`);
let server: ColyseusTestServer;
beforeAll(async () => { const { default: app } = await import("../core/server/app.ts"); await app.listen(await freePort()); server = new ColyseusTestServer(app as any); });
afterAll(async () => { await server.shutdown(); rmSync(process.env.SAVE_DIR!, { recursive: true, force: true }); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("two clients join, move, and see live edits", async () => {
  const room = await server.createRoom("crumble", {});
  const a = await server.connectTo(room, { name: "Ann" });
  const b = await server.connectTo(room, { name: "<b>Bob" });
  for (const c of [a, b]) for (const m of ["fx", "toast"]) c.onMessage(m, () => {});
  await wait(300);
  const seen = b.state as any;
  expect(seen.players.size).toBe(5);
  expect(seen.players.get(b.sessionId).name).toBe("bBob");

  // Both clients run on this PC, so the first one is the host.
  expect([seen.phase, seen.players.get(a.sessionId).host, seen.players.get(b.sessionId).host]).toEqual(["lobby", true, false]);
  b.send("match", { start: true }); b.send("content", { op: "set", group: "weapons", id: "blaster", key: "damage", value: 99 });
  b.send("profile", { skin: "viking", color: 9, name: "Bob" });
  await wait(150);
  expect([seen.phase, JSON.parse(seen.content).weapons.blaster.damage]).toEqual(["lobby", crumble.store.defaultContent().weapons.blaster.damage]);
  expect([seen.players.get(b.sessionId).skin, seen.players.get(b.sessionId).color, seen.players.get(b.sessionId).name]).toEqual(["viking", 9, "Bob"]);
  a.send("match", { mode: "practice", start: true }); await wait(150);
  expect(seen.phase).toBe("playing");

  const before = seen.players.get(a.sessionId).x, y0 = seen.players.get(a.sessionId).y;
  const input = (a as any).input();
  for (let i = 0; i < 20; i++) { input.data.mx = 1; input.send(); await wait(16); }
  await wait(100);
  expect(Math.hypot(seen.players.get(a.sessionId).x - before, seen.players.get(a.sessionId).y - y0)).toBeGreaterThan(0.5);

  a.send("content", { op: "set", group: "weapons", id: "blaster", key: "damage", value: 42 });
  a.send("match", { mode: "laststanding", level: "donut", botCount: 1 });
  await wait(200);
  expect(JSON.parse(seen.content).weapons.blaster.damage).toBe(42);
  expect(seen.mode).toBe("laststanding"); expect(seen.level).toBe("donut"); expect(seen.players.size).toBe(3);

  // A reload keeps your score, and the host role moves on when the host leaves.
  const c = await server.connectTo(room, { name: "Cat", uid: "cat-1" }); for (const m of ["fx", "toast"]) c.onMessage(m, () => {});
  await wait(100); (room.state as any).players.get(playerId("cat-1")).kos = 4;
  await c.leave(); const c2 = await server.connectTo(room, { name: "Cat", uid: "cat-1" }); for (const m of ["fx", "toast"]) c2.onMessage(m, () => {});
  await wait(100); expect(seen.players.get(playerId("cat-1")).kos).toBe(4);
  await a.leave(); await wait(150); expect(seen.players.get(b.sessionId).host).toBe(true);
});

test("a message that the game does not know only ends the connection of who sent it", async () => {
  const room = await server.createRoom("crumble", {}), codes: number[] = [];
  const friend = await server.connectTo(room, { name: "Ann" });
  for (const m of ["fx", "toast"]) friend.onMessage(m, () => {});
  for (const type of ["nonsense", "x".repeat(200), "constructor", 7]) {
    const odd = await server.connectTo(room, { name: "Odd" });
    odd.reconnection.enabled = false;
    for (const m of ["fx", "toast"]) odd.onMessage(m, () => {});
    odd.onLeave((code) => { codes.push(code); });
    odd.send(type);
    await wait(150);
  }
  expect([codes.length, room.clients.length, (room.state as any).players.has(friend.sessionId)]).toEqual([4, 1, true]);
});

test("a new tab keeps the seat even if the old socket comes back", async () => {
  const room = await server.createRoom("crumble", {});
  const join = async () => {
    const client = await server.connectTo(room, { name: "Ann", uid: "ann" });
    client.onMessage("*", () => {});
    return client;
  };
  const old = await join();
  Object.assign(old.reconnection, { minUptime: 0, minDelay: 600 });
  const gone = new Promise<number>((resolve) => old.onLeave(resolve));
  const dropped = new Promise<void>((resolve) => old.onDrop(() => resolve()));
  (room.clients[0].ref as any).terminate();
  await dropped;
  const fresh = await join();
  expect(await gone).toBe(REPLACED);
  fresh.send("profile", { name: "Still here" });
  await expect.poll(() => (room.state as any).players.get(playerId("ann"))?.name).toBe("Still here");
  expect(room.clients).toHaveLength(1);
  expect(room.clients[0].sessionId).toBe(fresh.sessionId);
  await fresh.leave();
});

test.each(["before", "after"])("the first guest takes over if the host leaves %s that guest reconnects", async (when) => {
  const room = await server.createRoom("crumble", {});
  const join = async (uid: string) => {
    const c = await server.connectTo(room, { uid });
    c.onMessage("*", () => {});
    return c;
  };
  const host = await join("host"), guest = await join("guest");
  const later = when === "after" ? await join("later") : null;
  expect((guest.state as any).players.get(playerId("guest")).host).toBe(false);

  // Resume by hand to put the host's departure on either side of the reconnect.
  guest.reconnection.enabled = false;
  const dropped = new Promise<void>((done) => guest.onDrop(() => done()));
  (room.clients.get(guest.sessionId)!.ref as any).terminate();
  await dropped;
  if (when === "before") await host.leave();
  const back = await server.sdk.reconnect(guest.reconnectionToken);
  back.onMessage("*", () => {});
  await back.waitForInitialState();
  if (when === "after") {
    expect((back.state as any).players.get(playerId("host")).host).toBe(true);
    await host.leave();
  }
  expect((room.state as any).players.get(playerId("guest")).host).toBe(true);
  back.send("match", { start: true });
  await expect.poll(() => (room.state as any).phase).not.toBe("lobby");
  await back.leave();
  await later?.leave();
});

test("the window of the server says why a connection ended", async () => {
  const lines: string[] = [], spy = vi.spyOn(console, "log").mockImplementation((l) => { lines.push(String(l)); });
  onTestFinished(() => spy.mockRestore());
  const room = await server.createRoom("crumble", {});
  const join = async (name: string, back = false) => {
    const c = await server.connectTo(room, { name, uid: name });
    Object.assign(c.reconnection, { enabled: back, minUptime: 0 });
    c.onMessage("*", () => {});
    return { c, ref: (room.clients as any[]).find((x) => x.sessionId === c.sessionId).ref };
  };
  const ann = await join("Ann"), bob = await join("Bob", true), cat = await join("Cat"), dan = await join("Dan", true);
  await join("Eve"); await join("Eve");
  await ann.c.leave();
  bob.ref.terminate();
  cat.c.send("nonsense");
  // As if the last questions got no answer.
  dan.ref.pingCount = 4; dan.ref.terminate();
  const said = (name: string) => lines.filter((l) => l.includes(`crumble: ${name} `)).map((l) => l.split(`${name} `)[1].replace(/[\d.]+ seconds$/, "# seconds"));
  await expect.poll(() => ["Ann", "Bob", "Cat", "Dan", "Eve"].map(said), { timeout: 5000 }).toEqual([
    ["left or reloaded the page"],
    ["lost the connection: it broke", "is back after # seconds"],
    ["was sent away: an error, or too many messages"],
    ["lost the connection: no answer for # seconds", "is back after # seconds"],
    ["opened the game again, so the older connection ends"],
  ]);
});

test("a phone that catches up after a bad moment stays, somebody who sends far too much does not", async () => {
  const room = await server.createRoom("crumble", {});
  const join = async () => { const c = await server.connectTo(room, { name: "Ann" }); c.reconnection.enabled = false; for (const m of ["fx", "toast", "you"]) c.onMessage(m, () => {}); return c; };
  const phone = await join(), flood = await join(), gone: string[] = [];
  phone.onLeave(() => { gone.push("phone"); }); flood.onLeave(() => { gone.push("flood"); });
  // 15 seconds of playing.
  const input = (phone as any).input();
  for (let i = 0; i < 900; i++) { input.data.mx = i % 2; input.send(); }
  for (let i = 0; i < 2500; i++) flood.send("hello");
  await wait(500);
  expect([gone, room.clients.length]).toEqual([["flood"], 1]);
});

/** Two people in a round of Crumble, with a front door behind it. `leap` makes somebody dash off the edge by themselves. */
async function round() {
  const room = await server.createRoom("crumble", {}) as any, history = new History(":memory:"), said: Report["k"][] = [], send = outbox.send;
  onTestFinished(() => { outbox.send = send; });
  outbox.send = (r) => { said.push(r.k); const n = history.add(r); if (n) queueMicrotask(() => hear(n)); };
  const got: Record<string, unknown[]> = { ann: [], bob: [] };
  for (const uid of ["ann", "bob"]) {
    const c = await server.connectTo(room, { name: uid, uid });
    for (const m of ["fx", "toast"]) c.onMessage(m, () => {});
    c.onMessage("popup", (title) => got[uid].push(title));
    c.onMessage("earned", (list) => got[uid].push(list.map((e: any) => `${e.name}: ${e.title}`)));
  }
  await wait(100);
  room.sim.setBots(0); room.sim.setMode("laststanding"); room.sim.content.modes.laststanding.countdown = 0; room.sim.startMatch();
  await wait(100);
  const emit = (f: object) => room.sim.emit(f), id = playerId("ann");
  return { room, got, said, leap: async () => { emit({ k: "dash", id, a: 0 }); emit({ k: "fall", id, by: "" }); await wait(100); }, end: async () => { room.state.players.get(id).alive = false; await wait(150); }, count: (what = "leap") => history.listing(id, { crumble: [{ id: what, title: "", about: "", goal: 1 }] }).crumble[0].times };
}

test("only you see at once what you earned, everybody sees it after the round", async () => {
  const { got, leap, end, count } = await round(), title = "Look before you leap";
  await leap(); await leap();
  await vi.waitFor(() => expect([got, count()]).toEqual([{ ann: [title], bob: [] }, 1]), 5000);
  await end();
  await vi.waitFor(() => expect([got, count()]).toEqual([{ ann: [title, [`ann: ${title}`]], bob: [[`ann: ${title}`]] }, 2]), 5000);
});

test("what you saw stays yours when the host stops the round", async () => {
  const { room, got, leap, count } = await round();
  await leap(); await leap();
  room.sim.toLobby(); await wait(100);
  expect([got.bob, count()]).toEqual([[], 1]);
});

test("every fall counts, also when the round is stopped or everybody leaves", async () => {
  const { room, leap, end, count } = await round();
  await leap(); room.sim.startMatch(); await wait(100);
  expect(count("gravity")).toBe(1);
  await leap(); room.sim.toLobby(); await wait(100);
  expect(count("gravity")).toBe(2);
  room.sim.startMatch(); await leap(); await end();
  expect(count("gravity")).toBe(3);
  // Practice never ends, so falls are saved on the way, also when nobody is left.
  room.sim.setMode("practice"); await leap();
  for (const c of [...room.clients]) c.leave();
  await vi.waitFor(() => expect([room.clients.length, room.state.phase, count("gravity")]).toEqual([0, "playing", 4]), { timeout: 12_000, interval: 100 });
  // And when the game itself stops.
  await leap(); expect(count("gravity")).toBe(4);
  await room.disconnect(); await wait(100);
  expect(count("gravity")).toBe(5);
}, 20_000);

test("a game with a secret shows, sends and stores nothing before the round is over", async () => {
  crumble.quiet = true;
  onTestFinished(() => { delete crumble.quiet; });
  const { got, said, leap, end, count } = await round(), before = said.length;
  await leap();
  expect([got, count(), said.length]).toEqual([{ ann: [], bob: [] }, 0, before]);
  await end();
  expect([got.ann, got.bob, count()]).toEqual([[["ann: Look before you leap"]], [["ann: Look before you leap"]], 1]);
});

test("in a game with a secret, falls wait until the round is over or stopped, also when somebody leaves", async () => {
  crumble.quiet = true;
  onTestFinished(() => { delete crumble.quiet; });
  const { room, said, leap, count } = await round();
  // Here somebody who leaves does not end the round.
  room.sim.setMode("practice"); await leap();
  room.drop(playerId("ann")); await wait(5500);
  expect([said.includes("progress"), count("gravity")]).toEqual([false, 0]);
  room.sim.toLobby(); await wait(100);
  expect(count("gravity")).toBe(1);
}, 20_000);

test("the public TV cue ignores private notes and borrowed rounds, and expires on restart", async () => {
  const room = await server.createRoom("splat", {}), inside = room as any;
  const host = await server.connectTo(room, { name: "Player" });
  host.onMessage("*", () => {});
  const info = live.get("splat")!;
  try {
    expect(info().tv).toBeUndefined();
    inside.sim.setMode("splatrace"); inside.sim.startMatch();
    const state = inside.sim.state;
    state.phase = "playing"; state.practice = 0; state.timer = 1;
    const event = { k: "crown", id: host.sessionId };
    const plain = info();
    inside.watch(event, false);
    expect(info()).toEqual(plain);
    inside.sim.single = true; inside.watch(event);
    expect(info()).toEqual(plain);
    inside.sim.single = false; inside.watch(event);
    expect(info()).toEqual({ ...plain, tv: "action" });
    state.timer = inside.sim.mode.timeLimit - 4;
    expect(info().tv).toBe("finish");
    inside.sim.toLobby();
    expect(info().tv).toBeUndefined();
    inside.sim.startMatch(); state.phase = "playing"; state.practice = 0; state.timer = 1;
    expect(info().tv).toBeUndefined();
  } finally { await room.disconnect(); }
});

test("the active room publishes after each simulation turn, a covered room less often", async () => {
  const room = await server.createRoom("party", {}), sim = (room as any).sim;
  let covered = false, steps = 0;
  const step = (room as any).step.bind(room);
  (room as any).step = (dt: number) => { step(dt); steps++; };
  sim.playingRound = () => covered;
  const sent: number[] = [];
  room.onBeforePatch = () => { sent.push(steps); };
  try {
    const next = async () => {
      await room.waitForNextTimestep();
      expect(sent.at(-1)).toBe(steps);
    };
    await next();
    covered = true;
    await next();
    const first = sent.length, start = steps;
    while (steps - start < 30) await room.waitForNextTimestep();
    expect(sent.length - first).toBeGreaterThan(0);
    expect(sent.length - first).toBeLessThanOrEqual(6);
    covered = false;
    await next();
    await next();
  } finally { await room.disconnect(); }
});

test("a big screen can watch a full party without taking a seat or becoming host", async () => {
  const room = await server.createRoom("party", {});
  const info = async () => (await server.http.get("/info")).data.party;
  const join = async (options: object) => {
    const client = await server.connectTo(room, options);
    client.onMessage("*", () => {});
    return client;
  };
  const host = await join({ uid: "first" });
  const guest = await join({ uid: "guest1" });
  for (let n = 2; n < 12; n++) await join({ uid: `guest${n}` });
  const tv = await join({ watch: true });
  const moves = { guest: 0, tv: 0 };
  guest.onMessage("lobby", () => { moves.guest++; });
  tv.onMessage("lobby", () => { moves.tv++; });
  host.send("lobby", { x: 2, z: 3 });
  await expect.poll(info).toMatchObject({ people: 12, host: playerId("first") });
  await expect(join({ uid: "extra" })).rejects.toThrow("full");
  // Even with shared settings a display is never a participant.
  host.send("match", { openAdmin: true });
  await expect.poll(info).toMatchObject({ openAdmin: true });
  tv.send("claim"); tv.send("match", { start: true }); tv.send("enter");
  await wait(120);
  expect(await info()).toMatchObject({ people: 12, host: playerId("first"), phase: "lobby" });
  expect((room.state as any).players.has(tv.sessionId)).toBe(false);
  host.send("match", { start: true });
  await expect.poll(() => (tv.state as any).phase).toBe("playing");
  expect(moves).toEqual({ guest: 1, tv: 0 });
  for (const c of [...room.clients]) if (c.sessionId !== tv.sessionId) c.leave();
  await expect.poll(info).toMatchObject({ people: 0, host: "" });
  (room as any).empty = 21;
  await expect.poll(info).toMatchObject({ phase: "lobby" });
  await tv.leave();
}, 30_000);

test("whoever is away gives up the host role, and later leaves the lobby, but never a match", async () => {
  const room = await server.createRoom("crumble", {}), state = room.state as any, inside = room as any;
  const join = async (uid: string, says = true) => { const c = await server.connectTo(room, { uid, name: uid }); const heard: string[] = [], codes: number[] = []; c.onMessage("*", () => {}); c.onMessage("toast", (t: string) => heard.push(t)); c.onLeave((code: number) => codes.push(code)); if (says) c.send("awake", true); return { c, heard, codes, id: playerId(uid) }; };
  const host = await join("host"), old = await join("old", false), guest = await join("guest");
  const isHost = (p: { id: string }) => !!state.players.get(p.id)?.host;
  /** As if this happened so many seconds ago. */
  const ago = (p: typeof host, seen: number, hidden = 0) => inside.awake.set(p.c.sessionId, { seen: Date.now() - seen * 1000, hidden: hidden && Date.now() - hidden * 1000 });
  await expect.poll(() => inside.awake.size).toBe(2);
  await wait(1200); expect(isHost(host)).toBe(true);
  ago(host, 50); await wait(1200); expect(isHost(host)).toBe(true);
  // Nobody else is there either, so nothing changes.
  ago(host, 70); ago(guest, 70); await wait(1200); expect(isHost(host)).toBe(true);
  // A page that never says anything about this gets no role, and does not have to leave.
  guest.c.send("awake", true); await expect.poll(() => isHost(guest)).toBe(true);
  await expect.poll(() => [guest.heard, host.heard]).toEqual([["host is away, so you are the host now"], ["You were away, so guest is the host now"]]);
  host.c.send("awake", true); await wait(1200); expect(isHost(guest)).toBe(true);
  // During a match everybody stays, and after it everybody gets time again.
  guest.c.send("match", { mode: "practice", start: true }); await expect.poll(() => state.phase).toBe("playing");
  await wait(1200); ago(guest, 999, 999); ago(host, 999); await wait(1200);
  expect([isHost(guest), state.players.has(host.id)]).toEqual([true, true]);
  guest.c.send("match", { lobby: true }); await wait(1200);
  expect([isHost(guest), state.players.has(host.id)]).toEqual([true, true]);
  // Out of sight counts sooner.
  ago(guest, 40, 40); await expect.poll(() => isHost(host)).toBe(true); expect(state.players.has(guest.id)).toBe(true);
  ago(guest, 70, 70); await expect.poll(() => guest.codes).toEqual([DOZED]);
  // The client can hear the close code before the server has removed the seat.
  await expect.poll(() => [state.players.has(guest.id), state.players.has(old.id)]).toEqual([false, true]);
  // Also when nobody else is waiting. Coming back at once does not bring the role back.
  ago(host, 190); await expect.poll(() => host.codes).toEqual([DOZED]);
  await expect.poll(() => isHost(old)).toBe(true);
  const back = await join("host"); await wait(200); expect([isHost(back), state.players.has(back.id)]).toEqual([false, true]);
}, 30_000);

test("both games run side by side, each with its own lobby and host", async () => {
  const crumble = await server.createRoom("crumble", {}), splat = await server.createRoom("splat", {});
  const join = async (room: typeof crumble, uid: string) => {
    const c = await server.connectTo(room, { name: uid, uid });
    for (const m of ["fx", "toast"]) c.onMessage(m, () => {});
    await wait(120);
    return c;
  };
  const host = (room: typeof crumble) => [...(room.state as any).players.values()].filter((p: any) => p.host).map((p: any) => p.name);
  const guest = (room: typeof crumble, id: string) => { room.clients.find((c: any) => c.sessionId === id)!.auth = { local: false }; };

  const owner = await join(crumble, "owner"), friend = await join(crumble, "friend"), other = await join(splat, "other");
  guest(crumble, friend.sessionId);
  expect([host(crumble), host(splat)]).toEqual([["owner"], ["other"]]);
  owner.send("match", { start: true }); await wait(150);
  expect([(crumble.state as any).phase, (splat.state as any).phase]).not.toEqual(["lobby", "lobby"]);
  expect((splat.state as any).phase).toBe("lobby");

  // The owner moves to the other game: the friend takes over there, and nobody loses the role here.
  await owner.leave(); await wait(100);
  expect(host(crumble)).toEqual(["friend"]);
  const moved = await join(splat, "owner");
  expect(host(splat)).toEqual(["other"]);
  moved.send("claim"); await wait(100);
  expect(host(splat)).toEqual(["owner"]);

  // Coming back does not take the role away from the friend until the owner asks for it.
  (crumble as any).lastHost.at -= 60_000;
  const back = await join(crumble, "owner");
  expect(host(crumble)).toEqual(["friend"]);
  back.send("claim"); await wait(100);
  expect(host(crumble)).toEqual(["owner"]);
  friend.send("claim"); await wait(100);
  expect(host(crumble)).toEqual(["owner"]);

  // A quick reload keeps the role.
  await back.leave(); await join(crumble, "owner");
  expect(host(crumble)).toEqual(["owner"]);

  const games = (await server.http.get("/info")).data as any;
  expect([games.crumble.people, games.splat.people, games.splat.phase]).toEqual([2, 2, "lobby"]);

  // An abandoned match goes back to the lobby.
  expect((crumble.state as any).phase).not.toBe("lobby");
  for (const c of [...crumble.clients]) c.leave();
  await wait(100); (crumble as any).empty = 21; await wait(100);
  expect((crumble.state as any).phase).toBe("lobby");
}, 15_000);

test("Flare keeps plans secret, carries them out together, and a reload gives your empire back", async () => {
  const room = await server.createRoom("flare", {}), plans: Record<string, any[]> = { ann: [], bob: [], back: [] };
  const listen = (c: any, who: string) => { for (const m of ["fx", "toast"]) c.onMessage(m, () => {}); c.onMessage("plan", (p: any) => plans[who].push(p)); return c; };
  const ann = listen(await server.connectTo(room, { name: "Ann", uid: "ann-1" }), "ann"), bob = listen(await server.connectTo(room, { name: "Bob", uid: "bob-1" }), "bob");
  ann.send("match", { mode: "conquest", botCount: 0 }); ann.send("match", { start: true });
  const s = room.state as any, seat = () => [...s.seats].indexOf(playerId("bob-1"));
  // Both are new: ready ends the practice, and then the card.
  for (let i = 0; i < 40 && s.phase !== "playing"; i++) { for (const c of [ann, bob]) c.send("profile", { ready: true }); await wait(100); }
  await expect.poll(() => [s.phase, s.seats.length, plans.ann.length > 0, plans.bob.length > 0], { timeout: 5000 }).toEqual(["playing", 2, true, true]);
  const count = plans.ann.length, at = [...s.builds].findIndex((b: number, i: number) => b === 1 && s.owners[i] === seat() + 1);
  bob.send("order", { k: "move", from: -1, to: "x" }); bob.send("order", null); bob.send("order", { k: "build", what: "ship1", at });
  await expect.poll(() => plans.bob.at(-1)?.ships[at], { timeout: 5000 }).toBe(1);
  expect([s.ships[at], plans.ann.length]).toEqual([0, count]);

  const mine = seat();
  await bob.leave(); await wait(100);
  const back = listen(await server.connectTo(room, { name: "Bob", uid: "bob-1" }), "back"); back.send("order", { k: "sync" });
  await expect.poll(() => [s.seats[mine], plans.back.at(-1)?.ships[at]], { timeout: 5000 }).toEqual([playerId("bob-1"), 1]);
  ann.send("order", { k: "end" }); back.send("order", { k: "end" });
  await expect.poll(() => [s.round, s.ships[at]], { timeout: 5000 }).toEqual([2, 1]);
}, 15_000);

test("you hear it when you go up on the leaderboard, and a match that the host stops is remembered", async () => {
  const room = await server.createRoom("crumble", {}) as any, history = new History(":memory:"), stopped: Report[] = [], send = outbox.send, told: Record<string, string[]> = { ann: [], bob: [] };
  onTestFinished(() => { outbox.send = send; });
  outbox.send = (r) => { if (r.k === "stopped") stopped.push(r); for (const n of history.report(r)) queueMicrotask(() => hear(n)); };
  const people = await Promise.all(["ann", "bob"].map(async (uid) => { const c = await server.connectTo(room, { name: uid, uid }); for (const m of ["fx", "popup", "earned"]) c.onMessage(m, () => {}); c.onMessage("toast", (t: string) => told[uid].push(t)); return c; }));
  await wait(100);
  const { sim, state } = room, host = people[["ann", "bob"].findIndex((n) => state.players.get(playerId(n)).host)];
  sim.setBots(0); sim.setMode("korace"); sim.content.modes.korace.countdown = 0;
  // Another test made this gun far too strong, so nothing would count.
  host.send("content", { op: "reset", group: "weapons", id: "blaster" }); await wait(60);
  const win = async (who: string) => { sim.toLobby(); sim.startMatch(); await wait(60); state.players.get(playerId(who)).kos = sim.mode.koTarget; await wait(60); expect(state.phase).toBe("results"); };
  for (let i = 0; i < 4; i++) await win("bob");
  expect(told).toEqual({ ann: [], bob: [] });
  // Stopping after somebody won is no problem, and neither is stopping right after the start.
  sim.played = 99; host.send("match", { lobby: true }); await wait(60);
  sim.startMatch(); host.send("match", { lobby: true }); await wait(60);
  expect(stopped).toEqual([]);
  await win("bob"); await wait(60);
  expect(told).toEqual({ ann: ["You are 2nd on the leaderboard now"], bob: ["You are 1st on the leaderboard now"] });
  sim.toLobby(); sim.startMatch(); await wait(60);
  sim.played = 99; host.send("match", { bots: 1 }); await wait(60);
  expect(stopped).toEqual([]);
  host.send("match", { mode: "laststanding" }); await wait(60);
  expect(stopped).toEqual([{ k: "stopped", game: "crumble", mode: "korace", player: playerId(host === people[0] ? "ann" : "bob") }]);
});

test.each([["war", "{broken"], ["flare", '{"now":{"v":2}}']])("a failed %s restore preserves the original before any new save", async (game, raw) => {
  const dir = join(process.env.SAVE_DIR!, game), file = join(dir, "match.json");
  mkdirSync(dir, { recursive: true });
  writeFileSync(file, raw);
  const room = await server.createRoom(game, {}) as any;
  room.writeMatch({ now: null });
  const copies = readdirSync(dir).filter((name) => name.startsWith("match.json.unreadable-"));
  expect(copies).toHaveLength(1);
  expect(readFileSync(join(dir, copies[0]), "utf8")).toBe(raw);
  expect(JSON.parse(readFileSync(file, "utf8"))).toEqual({ now: null });
  await room.disconnect();
});

import { boot, type ColyseusTestServer } from "@colyseus/testing";
import { afterAll, beforeAll, expect, test } from "vitest";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rmSync } from "node:fs";

process.env.CONTENT_FILE = join(tmpdir(), `crumble-test-${process.pid}.json`);
process.env.PAINT_CONTENT_FILE = join(tmpdir(), `splat-test-${process.pid}.json`);
process.env.FLARE_CONTENT_FILE = join(tmpdir(), `flare-test-${process.pid}.json`);
let server: ColyseusTestServer;
beforeAll(async () => { server = await boot((await import("../core/server/app.ts")).default as any); });
afterAll(async () => { await server.shutdown(); rmSync(process.env.CONTENT_FILE!, { force: true }); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

test("two clients join, move, and see live edits", async () => {
  const room = await server.createRoom("game", {});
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
  expect([seen.phase, JSON.parse(seen.content).weapons.blaster.damage]).toEqual(["lobby", 3]);
  expect([seen.players.get(b.sessionId).skin, seen.players.get(b.sessionId).color, seen.players.get(b.sessionId).name]).toEqual(["viking", 9, "Bob"]);
  a.send("match", { start: true }); await wait(150);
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
  await wait(100); (room.state as any).players.get(c.sessionId).kos = 4;
  await c.leave(); const c2 = await server.connectTo(room, { name: "Cat", uid: "cat-1" }); for (const m of ["fx", "toast"]) c2.onMessage(m, () => {});
  await wait(100); expect(seen.players.get(c2.sessionId).kos).toBe(4);
  await a.leave(); await wait(150); expect(seen.players.get(b.sessionId).host).toBe(true);
});

test("both games run side by side, each with its own lobby and host", async () => {
  const crumble = await server.createRoom("game", {}), splat = await server.createRoom("paintball", {});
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

  const { games } = await (await server.http.get("/games")).data as any;
  expect([games.game.people, games.paintball.people, games.paintball.phase]).toEqual([2, 2, "lobby"]);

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
  ann.send("match", { botCount: 0 }); ann.send("match", { start: true });
  await wait(250);
  const s = room.state as any, seat = () => [...s.seats].indexOf(bob.sessionId);
  expect([s.phase, s.seats.length, plans.ann.length > 0]).toEqual(["playing", 2, true]);
  const count = plans.ann.length, at = [...s.builds].findIndex((b: number, i: number) => b === 1 && s.owners[i] === seat() + 1);
  bob.send("order", { k: "move", from: -1, to: "x" }); bob.send("order", null); bob.send("order", { k: "build", what: "mine", at });
  await wait(120);
  expect([plans.bob.at(-1).builds[at], s.builds[at], plans.ann.length]).toEqual([3, 1, count]);

  const mine = seat();
  await bob.leave(); await wait(100);
  const back = listen(await server.connectTo(room, { name: "Bob", uid: "bob-1" }), "back"); back.send("order", { k: "sync" }); await wait(150);
  expect([s.seats[mine], plans.back.at(-1).builds[at]]).toEqual([back.sessionId, 3]);
  ann.send("order", { k: "end" }); back.send("order", { k: "end" }); await wait(1900);
  expect([s.round, s.builds[at]]).toEqual([2, 3]);
}, 15_000);

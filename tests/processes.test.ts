import { Client, type Room } from "@colyseus/sdk";
import { spawn, type ChildProcess } from "node:child_process";
import { mkdtempSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { createServer, get } from "node:http";
import { get as getSafely } from "node:https";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { TLSSocket } from "node:tls";
import { playerId } from "../core/server/player.ts";
import { WorkerHost } from "../core/server/worker-host.ts";
import { freePort } from "../scripts/site.ts";
import { afterAll, afterEach, beforeAll, expect, onTestFinished, test, vi } from "vitest";

const PORT = await freePort(), url = `http://localhost:${PORT}`, saves = mkdtempSync(join(tmpdir(), "party-games-"));
let server: ChildProcess;
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const running = async () => { try { return Object.keys((await (await fetch(`${url}/games`)).json()).games).sort(); } catch { return []; } };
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

const games = ["crumble", "flare", "party"];
const open: Room[] = [];
afterEach(() => { for (const room of open.splice(0)) void room.leave().catch(() => {}); });
beforeAll(async () => {
  // These people are new here, and a match should not wait for them to practise.
  writeFileSync(join(saves, "practice.json"), '{"when":"never"}');
  server = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts", ...games], { env: { ...process.env, GAME_PORT: String(PORT), NO_OPEN: "1", SAVE_DIR: saves }, stdio: "inherit" });
  await until(async () => (await running()).length === games.length);
}, 40000);
afterAll(async () => { const gone = new Promise((r) => server.once("exit", r)); server.kill(); await gone; await wait(500); for (const dir of [saves, `node_modules/.vite/${PORT}`]) rmSync(dir, { recursive: true, force: true }); });

test("the vote only offers rounds from games started at the front door", async () => {
  const { room } = await join_("party"), s = room.state as any;
  await until(() => s.players?.get(room.sessionId)?.host);
  const deal = async (level: string) => {
    room.send("match", { lobby: true, level });
    await until(() => s.phase === "lobby" && s.level === level && !s.party);
    room.send("match", { start: true });
    await until(() => s.party && JSON.parse(s.party).stage === "vote");
    return JSON.parse(s.party).options.sort();
  };
  expect(await deal("short")).toEqual(["crumble/korace", "crumble/shootout"]);
  expect(await deal("long")).toEqual(["flare/conquest"]);
  room.send("match", { lobby: true });
}, 40000);

test("one game restarts while people play on in another", async () => {
  const crumble = await join_("crumble"), flare = await join_("flare");
  await until(() => !!(crumble.room.state as any).players?.get(crumble.room.sessionId));
  // The player sits on this PC, which the game must still see through the front door.
  expect((crumble.room.state as any).players.get(crumble.room.sessionId).owner).toBe(true);

  expect((await fetch(`${url}/restart/flare`, { method: "POST" })).status).toBe(403);
  expect((await fetch(`${url}/restart/flare`, { method: "POST", headers: { "x-party-games": "1" } })).status).toBe(204);
  await until(flare.closed);
  expect(await running()).toEqual(games);
  expect(crumble.closed()).toBe(false);

  crumble.room.send("match", { start: true });
  await until(() => (crumble.room.state as any).phase !== "lobby");
  const again = await join_("flare");
  expect(again.closed()).toBe(false);
}, 40000);

// Windows always ends a process by force.
test.skipIf(process.platform === "win32")("a game that hangs is ended when it has to restart or stop", async () => {
  const host = new WorkerHost("crumble", () => {}, () => {}), pid = () => (host as any).child.pid as number;
  const gone = (id: number) => { try { process.kill(id, 0); return false; } catch { return true; } };
  onTestFinished(() => host.kill());
  await host.start();
  const first = pid();
  process.kill(first, "SIGSTOP");
  await host.restart();
  expect([gone(first), Object.keys(await host.info())]).toEqual([true, ["crumble"]]);
  const second = pid();
  process.kill(second, "SIGSTOP");
  await host.stop();
  expect(gone(second)).toBe(true);
}, 30_000);

test("everybody ends up in the one room of a game", async () => {
  const { room } = await join_("crumble"), client = new Client(`ws://localhost:${PORT}/play/crumble`), options = { name: "Eve" };
  await expect(client.create("crumble", options)).rejects.toThrow(/invalid method/);
  await expect(client.joinOrCreate("crumble", options)).rejects.toThrow(/invalid method/);
  const again = await join_("crumble");
  expect(again.room.roomId).toBe(room.roomId);
}, 40000);

test("refuses a request that is far too large", async () => {
  const send = (body: BodyInit) => fetch(`${url}/play/crumble/matchmake/join/crumble`, { method: "POST", headers: { "Content-Type": "application/json" }, body, duplex: "half" } as RequestInit);
  const large = JSON.stringify({ name: "x".repeat(100_000) });
  expect((await send(large)).status).toBe(413);
  // Without saying beforehand how large it is.
  await expect(send(new Blob([large]).stream()).then((r) => r.ok ? r.text() : Promise.reject(new Error(String(r.status))))).rejects.toThrow();
  expect((await send("{}")).status).toBe(200);
}, 40000);

test("a broken request does not show where the files are", async () => {
  const res = await fetch(`${url}/player`, { method: "POST", headers: { "Content-Type": "application/json" }, body: "{broken" });
  expect([res.status, /node_modules|\.js/.test(await res.text())]).toEqual([400, false]);
}, 40000);

test("LAN players and TVs can negotiate compression, and local players skip it", async () => {
  // A second front door gives the test connection the address of a different device.
  const worker = new WorkerHost("crumble", () => {}, () => {}), peer = createServer();
  vi.stubEnv("SAVE_DIR", join(saves, "peer"));
  onTestFinished(async () => { vi.unstubAllEnvs(); peer.close(); await worker.stop(); });
  await worker.start();
  peer.on("upgrade", (req, socket, head) => {
    Object.defineProperty(req.socket, "remoteAddress", { value: "192.0.2.17" });
    worker.upgrade(req, socket, head, "/");
  });
  await new Promise<void>((ready, fail) => peer.once("error", fail).listen(0, "127.0.0.1", ready));
  const { port } = peer.address() as { port: number };
  const remote = `http://127.0.0.1:${port}/`;
  const extension = (address: string, offer: boolean) => new Promise<string | undefined>((resolve, reject) => {
    const headers = { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13",
      "Sec-WebSocket-Key": "AAAAAAAAAAAAAAAAAAAAAA==", ...(offer && { "Sec-WebSocket-Extensions": "permessage-deflate" }) };
    get(address, { headers }).on("upgrade", (res, socket) => {
      socket.destroy();
      resolve(res.headers["sec-websocket-extensions"]);
    }).on("error", reject);
  });
  expect(await extension(remote, true)).toContain("permessage-deflate");
  expect(await extension(remote, false)).toBeUndefined();
  const local = url + "/play/crumble/";
  expect(await extension(local, true)).toBeUndefined();
  expect(await extension(local + "?tv=1", false)).toBeUndefined();
  expect(await extension(local + "?tv=1", true)).toContain("permessage-deflate");
});

test("other websites can not join or restart a game", async () => {
  const join = (origin: string) => fetch(`${url}/play/crumble/matchmake/join/crumble`, { method: "POST", headers: { "Content-Type": "application/json", Origin: origin }, body: "{}" });
  expect([(await join("https://example.com")).status, (await join("null")).status, (await join(url)).status]).toEqual([403, 403, 200]);
  expect((await fetch(`${url}/restart/flare`, { method: "POST", headers: { "x-party-games": "1", Origin: "https://example.com" } })).status).toBe(403);
  /** What the server says when a page of this website opens a WebSocket. */
  const socket = (origin: string) => new Promise((done) => {
    const headers = { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "AAAAAAAAAAAAAAAAAAAAAA==", Origin: origin };
    get(`${url}/play/crumble/`, { headers }).on("upgrade", (res, s) => { s.destroy(); done(res.statusCode); }).on("error", () => done("closed"));
  });
  expect([await socket("https://example.com"), await socket(url)]).toEqual(["closed", 101]);
}, 40000);

test("behind a tunnel nobody counts as the PC that runs the server", async () => {
  const port = await freePort(), there = `http://localhost:${port}`, address = "https://games.example";
  const own = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts", "crumble", "--serve"], { env: { ...process.env, GAME_PORT: String(port), NO_OPEN: "1", SAVE_DIR: join(saves, "tunnel"), TUNNEL: address }, stdio: "ignore" });
  onTestFinished(async () => { const gone = new Promise((r) => own.once("exit", r)); own.kill(); await gone; });
  await until(async () => { try { return !!(await (await fetch(`${there}/games`)).json()).games.crumble; } catch { return false; } });
  expect((await (await fetch(`${there}/games`)).json()).joinUrl).toBe(address);
  expect((await fetch(`${there}/restart/crumble`, { method: "POST", headers: { "x-party-games": "1" } })).status).toBe(403);
  const ask = (Origin: string) => fetch(`${there}/play/crumble/matchmake/join/crumble`, { method: "POST", headers: { "Content-Type": "application/json", Origin }, body: "{}" });
  expect([(await ask(address)).status, (await ask("https://example.com")).status]).toEqual([200, 403]);

  const enter = async (uid: string) => {
    const room = await new Client(`ws://localhost:${port}/play/crumble`).join("crumble", { name: uid, uid });
    room.reconnection.enabled = false;
    for (const m of ["fx", "toast"]) room.onMessage(m, () => {});
    open.push(room);
    await until(() => !!(room.state as any).players?.get(playerId(uid)));
    return room;
  };
  const ann = await enter("ann"), bob = await enter("bob"), roles = () => ["ann", "bob"].map((n) => { const p = (bob.state as any).players.get(playerId(n)); return p && [p.host, p.owner]; });
  expect(roles()).toEqual([[true, false], [false, false]]);
  bob.send("claim"); await wait(300);
  expect(roles()).toEqual([[true, false], [false, false]]);
  // The host role goes to whoever has been here longest.
  await ann.leave();
  await until(() => !!roles()[1]?.[0]);
}, 40000);

test("changing the rules of a game restarts only that game", async () => {
  const crumble = await join_("crumble"), flare = await join_("flare"), file = "games/flare/rules.ts";
  await wait(300);
  utimesSync(file, new Date(), new Date());
  await until(flare.closed);
  await until(async () => (await running()).length === games.length);
  expect(crumble.closed()).toBe(false);
}, 40000);

test("ten people play a match, drop out, come back as themselves, and the result is kept", async () => {
  const names = Array.from({ length: 10 }, (_, i) => `P${i}`), all = await Promise.all(names.map((n) => join_("crumble", n)));
  const s = all[0].room.state as any, at = (n: string) => s.players?.get(playerId(n));
  await until(() => names.every((n) => at(n)) && names.some((n) => at(n).host));
  const boss = all[names.findIndex((n) => at(n).host)];
  // Bots make room for people.
  boss.room.send("match", { lobby: true, botCount: 8, mode: "laststanding", level: "disc" });
  for (const [key, value] of [["winsNeeded", 1], ["countdown", 0]]) boss.room.send("content", { op: "set", group: "modes", id: "laststanding", key, value });
  await until(() => s.phase === "lobby" && s.players.size === 12);
  boss.room.send("match", { botCount: 0 });
  await until(() => s.players.size === 10);
  expect(new Set([...s.players.values()].map((p: any) => p.color)).size).toBe(10);
  boss.room.send("match", { start: true });
  await until(() => s.phase === "playing");

  // P9 loses the connection, stays in the match, and carries on in the same place.
  const place = [at("P9").x, at("P9").y];
  await all[9].room.leave(false);
  await wait(500);
  expect([at("P9").alive, at("P9").inGame]).toEqual([true, true]);
  all[9] = await join_("crumble", "P9");
  await wait(200);
  expect([s.players.size, at("P9").alive, at("P9").x, at("P9").y]).toEqual([10, true, ...place]);
  // P8 opens the game somewhere else, so the first connection ends and the player goes on.
  const first = all[8];
  all[8] = await join_("crumble", "P8");
  await until(first.closed);
  expect([s.players.size, at("P8").alive]).toEqual([10, true]);

  // Everybody but P9 walks off the edge.
  const inputs = all.slice(0, 9).map((c) => (c.room as any).input());
  for (let round = 0; round === 0 || (s.winner === "Draw" && round < 5); round++) {
    // When the last ones fall at the same moment it is a draw, which keeps no result, and another round begins.
    await until(() => s.phase === "playing");
    for (let i = 0; i < 1200 && s.phase === "playing"; i++) {
      inputs.forEach((input, n) => { const p = at(`P${n}`), d = Math.hypot(p.x, p.y) || 1; input.data.mx = p.x / d; input.data.my = p.x || p.y ? p.y / d : 1; input.send(); });
      await wait(16);
    }
    await until(() => s.phase === "results");
  }
  expect(s.winner).toContain("wins the match");
  let match: any;
  await until(async () => !!([match] = await (await fetch(`${url}/results`)).json())[0]);
  expect([match.game, match.mode, match.tuned, match.players.length]).toEqual(["crumble", "laststanding", true, 10]);
  // Usually P9, but somebody can be pushed off on the way.
  const winner = [...s.players].find(([, p]: any) => p.wins === 1)![0];
  expect([match.players[0].id, match.players[0].place, match.players[1].place]).toEqual([winner, 1, 2]);
  expect(match.players.every((p: any) => /^p-/.test(p.id) && !p.bot)).toBe(true);

  // The code brings your choices along to another device. A wrong one says nothing.
  const find = (code: string) => fetch(`${url}/player`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code }) });
  expect((await (await find("p3")).json()).name).toBe("P3");
  expect((await find(playerId("P3"))).status).toBe(404);

  // Twelve is the limit, except for somebody who belongs here.
  const more = [await join_("crumble", "P10"), await join_("crumble", "P11")];
  await expect(join_("crumble", "P12")).rejects.toThrow(/full/i);
  await join_("crumble", "P11");
  await until(more[1].closed);
}, 120_000);

test("serves the page of every running game and nothing of others", async () => {
  expect(await (await fetch(`${url}/flare`)).text()).toContain("<title>Flare</title>");
  expect((await fetch(`${url}/play/splat/info`)).status).toBe(404);
});

test("with HTTPS there is a second door, with a certificate that stays the same", async () => {
  const port = await freePort(), safe = await freePort(), dir = join(saves, "https");
  const ask = (path: string, headers = {}) => new Promise<{ status?: number; print: string }>((done, fail) => {
    const req = getSafely({ host: "127.0.0.1", port: safe, path, headers, rejectUnauthorized: false, agent: false }, (res) => { const print = (res.socket as TLSSocket).getPeerCertificate().fingerprint256; res.resume(); done({ status: res.statusCode, print }); });
    req.on("upgrade", (res, s) => { s.destroy(); done({ status: res.statusCode, print: "" }); }).on("error", fail);
  });
  const start = async () => {
    const own = spawn(process.execPath, ["--import", "tsx", "core/server/index.ts", "crumble", "--serve"], { env: { ...process.env, GAME_PORT: String(port), HTTPS: String(safe), NO_OPEN: "1", SAVE_DIR: dir }, stdio: "ignore" });
    const stop = async () => { if (own.exitCode !== null || own.signalCode !== null) return; const gone = new Promise((r) => own.once("exit", r)); own.kill(); await gone; };
    onTestFinished(stop);
    await until(async () => { try { return (await ask("/games")).status === 200; } catch { return false; } });
    return stop;
  };
  const stop = await start(), first = await ask("/games");
  const socket = (origin: string) => ask("/play/crumble/", { Connection: "Upgrade", Upgrade: "websocket", "Sec-WebSocket-Version": "13", "Sec-WebSocket-Key": "AAAAAAAAAAAAAAAAAAAAAA==", Origin: origin }).then((r) => r.status, () => "closed");
  expect([await socket("https://example.com"), await socket(`https://127.0.0.1:${safe}`)]).toEqual(["closed", 101]);
  expect((await fetch(`http://localhost:${port}/games`)).status).toBe(200);
  await stop(); await start();
  expect((await ask("/games")).print).toBe(first.print);
}, 40000);

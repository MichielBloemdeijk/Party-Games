// The game itself, in a worker of the page of whoever hosts. Runs the same rooms as the server does.
import "./stand-ins/globals.ts";
import { EventEmitter } from "events";
import { LocalDriver, LocalPresence, connectClientToRoom, matchMaker } from "@colyseus/core";
// @ts-expect-error: this file has no types of its own.
import { WebSocketClient } from "../node_modules/@colyseus/ws-transport/build/WebSocketClient.mjs";
import { Encoder } from "@colyseus/schema";
import type { GameDef } from "../core/shared/game.ts";
import type { News, Report } from "../core/shared/result.ts";
import { ask as asker, createRoom, hear, live, mouth, outbox } from "../core/server/room.ts";
import { createRoundRoom, receive, wire } from "../core/server/rounds.ts";
import { tables } from "../core/server/games.ts";
import { isWhen, readWhen, writeWhen } from "../core/server/knowing.ts";
import { isPlayerId, playerId } from "../core/server/player.ts";
import { ANSWER, ASK, CLOSE, DATA, OPEN, OPENED, json, pack, parse, unpacker, type Packet } from "./frames.ts";
import { load as loadFiles, existsSync, readFileSync, writeFileSync } from "./stand-ins/fs.ts";
import { LOAD } from "phone:games";

Encoder.BUFFER_SIZE = 64 * 1024;
const WHEN = "/saves/practice.json", KNOWN = "/saves/known.json";
const post = (m: object, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move);

/** What the front door of the server remembers in its database. Here only who practised what. */
let known: Record<string, string[]> = {};
const answer = (r: Report): News[] => {
  if (r.k === "player") return [{ k: "standing", game: r.game, player: r.id, list: {} }, { k: "knows", game: r.game, player: r.id, kinds: known[`${r.game}/${r.id}`] ?? [] }];
  if (r.k === "learned") { (known[`${r.game}/${r.player}`] ??= []).push(r.kind); writeFileSync(KNOWN, JSON.stringify(known)); }
  return [];
};
outbox.send = (r) => { const news = answer(r); if (news.length) queueMicrotask(() => { for (const n of news) hear(n); }); };

/** What a game needs before a round of it can start. */
const defined = new Map<string, Promise<string[]>>();
const define = (id: string): Promise<string[]> => {
  if (!LOAD[id]) return Promise.reject(new Error(`There is no game called ${id}`));
  if (!defined.has(id)) defined.set(id, (async () => {
    const { def: d, achievements, stats } = await LOAD[id](), def = d as GameDef<any, any>, file = (name: string) => `/saves/${name}.json`;
    matchMaker.defineRoomType(id, createRoom(id, def, file(id), achievements, stats));
    matchMaker.defineRoomType(`${id}-round`, createRoundRoom(id, def, file(id), stats));
    const extra = Object.entries(def.tables ?? {}).map(([t, own]) => { matchMaker.defineRoomType(`${id}-${t}`, createRoom(`${id}-${t}`, own, file(`${id}-${t}`))); return `${id}-${t}`; });
    return [id, ...extra];
  })());
  return defined.get(id)!;
};
/** A game starts when somebody first opens it, so that the phone does not run twelve of them. */
const started = new Map<string, Promise<void>>();
const start = (id: string): Promise<void> | null => {
  if (!LOAD[id]) return null;
  if (!started.has(id)) started.set(id, define(id).then(async (rooms) => { for (const r of rooms) await matchMaker.createRoom(r, {}); }));
  return started.get(id)!;
};
// Games ask each other for rounds. They are all in this worker, but the other one may not have been loaded yet.
wire.send = (m) => { void (async () => {
  try { if (m.k === "ask") await define(m.order.game); else if (m.k === "say") await start(tables[m.to] ?? m.to); } catch (e) { console.warn("Could not load a game", e); }
  await receive(m);
})(); };
asker.send = (from, order) => wire.send({ k: "ask", from, order });
mouth.say = (from, to, id, what) => wire.send({ k: "say", from, to, id, what });

class Pipe extends EventEmitter {
  readyState = 1; pingCount = 0;
  private out: (what: number, body: Uint8Array) => void;
  constructor(out: Pipe["out"]) { super(); this.out = out; }
  send(d: Uint8Array | string, _o?: unknown, done?: () => void) { if (this.readyState === 1) this.out(DATA, typeof d === "string" ? new TextEncoder().encode(d) : d); done?.(); }
  close(code = 1005, reason = "") { if (this.readyState !== 1) return; this.out(CLOSE, json({ code, reason })); this.end(code, reason); }
  terminate() { this.close(1006); }
  end(code: number, reason = "") { if (this.readyState === 3) return; this.readyState = 3; this.emit("close", code, reason); }
}

const links = new Map<number, { take(raw: ArrayBuffer): void; end(): void }>();
function connect(from: number) {
  const pipes = new Map<number, Pipe>(), ip = from ? `guest-${from}` : "127.0.0.1", context = () => ({ headers: new Headers(), ip } as any);
  const send = (what: number, id: number, body: Uint8Array) => { for (const b of pack(what, id, body)) post({ to: from, data: b.buffer }, [b.buffer]); };
  async function ask({ url, method, body }: { url: string; method: string; body: string }): Promise<[number, unknown]> {
    const { pathname } = new URL(url, "http://x"), what = body ? JSON.parse(body) : {}, me = typeof what.code === "string" ? playerId(what.code) : "";
    const [, id, how, name] = /^\/play\/([^/]+)\/matchmake\/([^/]+)\/([^/]+)$/.exec(pathname) ?? [];
    if (id) {
      if (!start(id)) return [404, { code: 404, error: "This game does not run on a phone yet" }];
      await start(id);
      try { return [200, await matchMaker.controller.invokeMethod(how, name, what, context())]; }
      catch (e: any) { return [e.code >= 400 && e.code < 600 ? e.code : 500, { code: e.code, error: e.message }]; }
    }
    if (pathname === "/games") return [200, { joinUrl: process.env.JOIN_URL, games: Object.fromEntries([...Object.keys(LOAD), ...Object.keys(tables)].map((g) => [g, live.get(g)?.() ?? { people: 0, phase: "lobby", mode: "", host: "", openAdmin: false }])) }];
    if (pathname === "/practised" && method === "POST") {
      if (!from && isWhen(what.when)) { writeWhen(WHEN, what.when); hear({ k: "when", when: what.when }); }
      for (const g of Object.keys(LOAD)) if (isPlayerId(me) && (what.again === g || what.again === "*")) { delete known[`${g}/${me}`]; writeFileSync(KNOWN, JSON.stringify(known)); hear({ k: "knows", game: g, player: me, kinds: [], all: true }); }
      return [200, { when: readWhen(WHEN), yours: !from, games: {} }];
    }
    if (pathname === "/achievements") return [200, {}];
    if (pathname === "/results") return [200, []];
    return [404, {}];
  }
  async function open(id: number, url: string) {
    const { pathname, searchParams: s } = new URL(url, "http://x"), room = /\/([\w-]+)$/.exec(pathname.replace(/^\/play\/[^/]+/, ""))?.[1], session = s.get("sessionId");
    const pipe = new Pipe((what, body) => send(what, id, body));
    pipes.set(id, pipe);
    pipe.on("close", () => pipes.delete(id));
    send(OPENED, id, new Uint8Array());
    // Without a session it only wants to know how fast an answer comes.
    if (!session || !room) { pipe.on("message", () => pipe.send(new Uint8Array([18]))); return; }
    const client = new WebSocketClient(session, pipe as any), again = s.get("reconnectionToken") ?? undefined;
    try { await connectClientToRoom(matchMaker.getLocalRoomById(room), client, context(), { reconnectionToken: again, skipHandshake: s.has("skipHandshake") }); }
    catch (e: any) { client.error(e.code, e.message, () => pipe.close(again ? 4003 : 4002)); }
  }
  const got = (p: Packet) => {
    if (p.what === ASK) void ask(parse(p.body)).catch((e) => [500, { error: String(e) }] as [number, unknown]).then(([status, value]) => send(ANSWER, p.id, json({ status, value })));
    else if (p.what === OPEN) void open(p.id, parse<{ url: string }>(p.body).url);
    else if (p.what === DATA) pipes.get(p.id)?.emit("message", Buffer.from(p.body.buffer, p.body.byteOffset, p.body.byteLength));
    else if (p.what === CLOSE) pipes.get(p.id)?.end(parse<{ code: number }>(p.body).code);
  };
  return { take: unpacker(got), end: () => { for (const p of [...pipes.values()]) p.end(1006); } };
}

let ready = false;
self.onmessage = async ({ data: m }: MessageEvent) => {
  if (m.start) {
    process.env.JOIN_URL = `${m.start.address}/j/${m.start.code}`;
    await loadFiles();
    try { if (existsSync(KNOWN)) known = JSON.parse(readFileSync(KNOWN)); } catch { /* Start again. */ }
    await matchMaker.setup(new LocalPresence(), new LocalDriver(), "");
    await matchMaker.accept();
    matchMaker.controller.exposedMethods = ["join", "joinById", "reconnect"];
    ready = true;
    post({ ready: true });
    return;
  }
  if (!ready) return;
  if (m.gone) { links.get(m.from)?.end(); links.delete(m.from); return; }
  if (!links.has(m.from)) links.set(m.from, connect(m.from));
  try { links.get(m.from)!.take(m.data); } catch (e) { console.warn("Strange packet", e); }
};
// How evenly this worker runs, for tests: the longest wait of a 16 ms timer in the last second.
let at = performance.now(), worst = 0;
setInterval(() => { const now = performance.now(); worst = Math.max(worst, now - at); at = now; }, 16);
setInterval(() => { post({ pace: { worst: Math.round(worst), at: Date.now() } }); worst = 0; }, 1000);

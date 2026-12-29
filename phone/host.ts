// The game itself, in a worker of the page of whoever hosts. Runs the same rooms as the server does.
import "./stand-ins/globals.ts";
import { hold, outside, waits } from "./stand-ins/clock.ts";
import { EventEmitter } from "events";
import { LocalDriver, LocalPresence, connectClientToRoom, matchMaker } from "@colyseus/core";
// @ts-expect-error: this file has no types of its own.
import { WebSocketClient } from "../node_modules/@colyseus/ws-transport/build/WebSocketClient.mjs";
import { Encoder } from "@colyseus/schema";
import type { GameDef } from "../core/shared/game.ts";
import type { News } from "../core/shared/result.ts";
import { ask as asker, createRoom, hear, live, mouth, outbox } from "../core/server/room.ts";
import { createRoundRoom, receive, wire } from "../core/server/rounds.ts";
import { tables } from "../core/server/games.ts";
import { isWhen, readWhen, writeWhen } from "../core/server/knowing.ts";
import { isPlayerId, playerId } from "../core/server/player.ts";
import { backOf, begin, everybody, keepAll, keeps, missing, stored } from "./again.ts";
import { ANSWER, ASK, CLOSE, DATA, KEEP, MINE, OPEN, OPENED, json, pack, parse, unpacker, type Packet } from "./frames.ts";
import { load as loadFiles } from "./stand-ins/fs.ts";
import { Books } from "./books.ts";
import { PERIODS, type StatInfo } from "../core/shared/stats.ts";
import type { Achievements } from "../core/shared/achievements.ts";
import type { GameStats } from "../core/shared/stats.ts";
import { LOAD } from "phone:games";

Encoder.BUFFER_SIZE = 64 * 1024;
const WHEN = "/saves/practice.json";
const post = (m: object, move: Transferable[] = []) => (self as unknown as Worker).postMessage(m, move);

/** Everybody has their own achievements and matches on their own phone. */
const books = new Books((link, code, news) => { for (const b of pack(KEEP, 0, json({ code, news }))) post({ to: link, data: b.buffer }, [b.buffer]); });
outbox.send = (r) => { let news: News[] = []; try { news = books.report(r); } catch (e) { console.warn("Could not write down a result", e); } if (news.length) queueMicrotask(() => { for (const n of news) hear(n); }); };

/** What a game needs before a round of it can start. */
const defined = new Map<string, Promise<string[]>>();
const define = (id: string): Promise<string[]> => {
  if (!LOAD[id]) return Promise.reject(new Error(`There is no game called ${id}`));
  if (!defined.has(id)) defined.set(id, (async () => {
    const { def: d, achievements, stats } = await LOAD[id](), def = d as GameDef<any, any>, file = (name: string) => `/saves/${name}.json`;
    matchMaker.defineRoomType(id, keeps(id, def, createRoom(id, def, file(id), achievements, stats)));
    matchMaker.defineRoomType(`${id}-round`, keeps(id, def, createRoundRoom(id, def, file(id), stats)));
    const extra = Object.entries(def.tables ?? {}).map(([t, own]) => { matchMaker.defineRoomType(`${id}-${t}`, keeps(id, own, createRoom(`${id}-${t}`, own, file(`${id}-${t}`)))); return `${id}-${t}`; });
    return [id, ...extra];
  })());
  return defined.get(id)!;
};
/** A game starts when somebody first opens it, so that the phone does not run twelve of them. */
const started = new Map<string, Promise<void>>();
const start = (id: string): Promise<void> | null => {
  if (!LOAD[id]) return null;
  if (!started.has(id)) started.set(id, define(id).then(async (rooms) => { for (const r of rooms) await backOf(r); }));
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

/** What can be earned and counted in all games, for the lists in the menu. */
const everything = () => Promise.all(Object.entries(LOAD).map(async ([id, load]) => ({ id, ...await (load as () => Promise<{ def: GameDef<any, any>; achievements?: Achievements; stats?: GameStats }>)() })));

const links = new Map<number, { take(raw: ArrayBuffer): void; end(): void }>();
function connect(from: number) {
  /** While the games wait, nobody is sent away for saying too much in one second. */
  const seats = new Map<number, { _messageCountResetsAt?: number }>();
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
      for (const g of Object.keys(LOAD)) if (isPlayerId(me) && (what.again === g || what.again === "*")) hear(books.again(me, g));
      return [200, { when: readWhen(WHEN), yours: !from, games: {} }];
    }
    if (pathname === "/player") { const p = me && books.find(me); return p ? [200, p] : [404, {}]; }
    // Bags and loot boxes are on the ship, which is not here yet.
    if (pathname === "/loot") return [200, null];
    if (pathname === "/results") return [200, books.results(20)];
    if (pathname === "/achievements" || pathname === "/boards") {
      const all = await everything();
      if (pathname === "/achievements") return [200, books.listing(me, Object.fromEntries(all.map(({ id, achievements }) => [id, Object.entries(achievements ?? {}).map(([key, { name, about, goal }]) => ({ id: key, title: name, about, goal: goal ?? 1 }))])))];
      const word = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : "");
      return [200, books.boards({ game: word(what.game), mode: word(what.mode), period: PERIODS.find((p) => p === what.period) ?? "all" }, me, Object.fromEntries(all.map(({ id, def, stats }) => [id, {
        ko: stats?.ko.name, out: stats?.ko.out, modes: Object.fromEntries(Object.entries((def.store.defaultContent() as { modes: Record<string, { name?: string }> }).modes).map(([m, { name }]) => [m, name ?? m])),
        list: Object.entries(stats?.list ?? {}).map(([key, { name, about, unit, highest }]) => ({ id: key, name, about, unit, highest })),
      } satisfies StatInfo])))];
    }
    return [404, {}];
  }
  async function open(id: number, url: string) {
    const { pathname, searchParams: s } = new URL(url, "http://x"), room = /\/([\w-]+)$/.exec(pathname.replace(/^\/play\/[^/]+/, ""))?.[1], session = s.get("sessionId");
    const pipe = new Pipe((what, body) => send(what, id, body));
    pipes.set(id, pipe);
    pipe.on("close", () => { pipes.delete(id); seats.delete(id); });
    send(OPENED, id, new Uint8Array());
    // Without a session it only wants to know how fast an answer comes.
    if (!session || !room) { pipe.on("message", () => pipe.send(new Uint8Array([18]))); return; }
    const client = new WebSocketClient(session, pipe as any), again = s.get("reconnectionToken") ?? undefined;
    seats.set(id, client as any);
    try { await connectClientToRoom(matchMaker.getLocalRoomById(room), client, context(), { reconnectionToken: again, skipHandshake: s.has("skipHandshake") }); }
    catch (e: any) { client.error(e.code, e.message, () => pipe.close(again ? 4003 : 4002)); }
  }
  const got = (p: Packet) => {
    if (p.what === MINE) { const { code, book } = parse<{ code: unknown; book: unknown }>(p.body); books.meet(from, code, book); }
    else if (p.what === ASK) void ask(parse(p.body)).catch((e) => [500, { error: String(e) }] as [number, unknown]).then(([status, value]) => send(ANSWER, p.id, json({ status, value })));
    else if (p.what === OPEN) void open(p.id, parse<{ url: string }>(p.body).url);
    else if (p.what === DATA) { const c = seats.get(p.id); if (c && waits()) c._messageCountResetsAt = 0; pipes.get(p.id)?.emit("message", Buffer.from(p.body.buffer, p.body.byteOffset, p.body.byteLength)); }
    else if (p.what === CLOSE) pipes.get(p.id)?.end(parse<{ code: number }>(p.body).code);
  };
  return { take: unpacker(got), end: () => { for (const p of [...pipes.values()]) p.end(1006); } };
}

/** Why the games wait: the host looks at something else, or not everybody is back yet. */
let away = false, back: { since: number; least: number; most: number; host: number } | null = null, told = 0;
const settle = (): void => {
  const now = away ? 1 : back ? 2 : 0;
  hold(now > 0);
  if (now !== told) post({ wait: told = now });
};
/** Waits until everybody is here again, but not forever. After loading the page again nobody has a connection, so then it takes longer. */
const gather = (loaded: boolean): void => { back = { since: outside.now(), least: loaded ? 500 : 1000, most: loaded ? 20_000 : 8000, host: loaded ? 60_000 : 0 }; settle(); };
outside.every(() => {
  if (!back || away) return;
  const now = outside.now(), { here, all } = missing(), gone = now - back.since;
  // The most counts from when the host is here again.
  if (back.host && here) { back.host = 0; back.since = now; return; }
  if (back.host ? gone < back.host : gone < back.least || (!all && gone < back.most)) return;
  back = null; settle();
}, 100);

let ready = false, code = "";
/** Keeping a big game takes a moment on a phone, so the longer it takes, the less often it happens. */
let nextTime = 0;
const keepNow = (): void => { if (!ready) return; const took = keepAll(code); post({ took: Math.round(took) }); nextTime = outside.now() + Math.min(30_000, Math.max(3000, took * 250)); };
outside.every(() => { if (!waits() && everybody() && outside.now() > nextTime) keepNow(); }, 500);

self.onmessage = async ({ data: m }: MessageEvent) => {
  if (m.start) {
    code = m.start.code;
    process.env.JOIN_URL = `${m.start.address}/j/${code}`;
    await loadFiles();
    await matchMaker.setup(new LocalPresence(), new LocalDriver(), "");
    await matchMaker.accept();
    matchMaker.controller.exposedMethods = ["join", "joinById", "reconnect"];
    const games = stored(code);
    if (games.length) {
      hold(true);
      for (const g of games) try { await start(g); } catch (e) { console.warn(`Could not go on with ${g}`, e); }
      await begin();
      if (everybody()) gather(true); else hold(false);
    }
    ready = true;
    post({ ready: true, again: games.length > 0 });
    return;
  }
  if (m.keep) return keepNow();
  if (m.away !== undefined) { if (away === m.away) return; away = m.away; if (away) { keepNow(); settle(); } else gather(false); return; }
  if (!ready) return;
  if (m.gone) { links.get(m.from)?.end(); links.delete(m.from); books.gone(m.from); return; }
  if (!links.has(m.from)) links.set(m.from, connect(m.from));
  try { links.get(m.from)!.take(m.data); } catch (e) { console.warn("Strange packet", e); }
};
// How evenly this worker runs, for tests: the longest wait of a 16 ms timer in the last second.
let at = outside.now(), worst = 0;
outside.every(() => { const now = outside.now(); worst = Math.max(worst, now - at); at = now; }, 16);
outside.every(() => { post({ pace: { worst: Math.round(worst), at: outside.date() } }); worst = 0; }, 1000);

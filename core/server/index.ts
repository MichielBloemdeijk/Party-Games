// The front door: one address for everything. Every game runs behind it in its own process.
//   npm start                 all games, for playing
//   npm run dev               all games, for development. Pages and games update when the code changes.
//   npm run dev flare         only Flare
import { exec } from "node:child_process";
import { statSync, watch } from "node:fs";
import { createServer as createHttp } from "node:http";
import { createServer as createHttps } from "node:https";
import { createServer, type Socket } from "node:net";
import { join } from "node:path";
import { parseArgs } from "node:util";
import express from "express";
import type { Overview } from "../shared/game.ts";
import { cleanName } from "../shared/login.ts";
import type { LootAsk } from "../shared/loot.ts";
import type { Practised } from "../shared/result.ts";
import { SHIP } from "../shared/ship.ts";
import { PERIODS } from "../shared/stats.ts";
import { isOwnPage, isThisPc, lanAddress, publicUrl, tunnel } from "./address.ts";
import { certificate } from "./certificate.ts";
import { compressed, forever } from "./files.ts";
import { ROOT, pick, tables } from "./games.ts";
import { History } from "./history.ts";
import { isWhen, readWhen, writeWhen } from "./knowing.ts";
import { LootDoor } from "./loot.ts";
import { playerId } from "./player.ts";
import { WorkerHost, passOn } from "./worker-host.ts";

const { values: options, positionals } = parseArgs({ allowPositionals: true, options: { serve: { type: "boolean" }, open: { type: "string" } } });
const serving = !!options.serve, games = pick(positionals);

if (tunnel && !serving) throw new Error("Use npm start behind a tunnel: npm run dev lets everybody read the files of this project");

const isFree = (port: number) => new Promise<boolean>((done) => {
  const probe = createServer();
  probe.once("error", () => done(false));
  probe.listen(port, () => probe.close(() => done(true)));
});

/** Shows a page of the games in the browser of this PC. */
function openPage(port: number): void {
  const page = options.open ? pick([options.open])[0] : "";
  if (process.platform === "win32" && !process.env.NO_OPEN) exec(`start "" "http://localhost${port === 80 ? "" : `:${port}`}/${page}"`);
}
/** Are the games already running there, for example because the other start file is open? */
async function runsOn(port: number): Promise<boolean> {
  try { return !!(await (await fetch(`http://localhost:${port}/games`, { signal: AbortSignal.timeout(1000) })).json()).games; }
  catch { return false; }
}

/** Port 80 keeps the address short: friends can leave the port out. */
async function choosePort(): Promise<number> {
  if (process.env.GAME_PORT) return Number(process.env.GAME_PORT);
  // In development, everybody who works on something can have their own copy running.
  if (!serving) for (let port = 5173; ; port++) if (await isFree(port)) return port;
  for (const port of [80, 8080, 8090, 3000]) {
    if (await isFree(port)) return port;
    if (await runsOn(port)) {
      console.log("\n  The games are already running in another window, so this one is not needed.\n");
      openPage(port);
      process.exit(0);
    }
  }
  throw new Error("Ports 80, 8080, 8090 and 3000 are all in use");
}

const port = await choosePort();
process.env.JOIN_URL = publicUrl(port);
const saves = process.env.SAVE_DIR ?? join(ROOT, "saves");
/** HTTPS=1 also opens a door with https, or another number for that port. Only there does a browser let a page wake a controller on a cable. */
const safePort = !process.env.HTTPS || process.env.HTTPS === "0" ? 0 : process.env.HTTPS !== "1" ? Number(process.env.HTTPS) : await isFree(443) ? 443 : 8443;
if (safePort && !serving) throw new Error("HTTPS only works with npm start");
// Workers need the whole list for voting. GAMES names only the worker's own game.
process.env.HOSTED_GAMES = games.join(",");
// Matches from development must not end up between the real ones.
const history = new History(join(saves, serving ? "history.db" : "history-dev.db"));
// The games check passes themselves, so they need the key before they start.
process.env.LOGIN_KEY = history.accounts.key();
const whenFile = join(saves, "practice.json");
const hosts: Map<string, WorkerHost> = new Map(games.map((id) => [id, new WorkerHost(id, (r) => { loot.report(r); return history.report(r); }, (m) => { if (!loot.heard(m)) pass(m); })]));
const loot = new LootDoor((m) => hosts.get(SHIP)?.tell(m) ?? false);
history.onCollection = (n) => hosts.get(tables[n.game] ?? n.game)?.hear(n);
// A table runs in the process of its game.
const pass = passOn({ get: (id) => hosts.get(tables[id] ?? id) });

/** /play/flare/matchmake/… belongs to Flare, which knows it as /matchmake/… */
function route(url = ""): { host: WorkerHost; path: string } | null {
  const [, id, path] = /^\/play\/([^/?]+)(\/.*)$/.exec(url) ?? [], host = hosts.get(id);
  return host ? { host, path } : null;
}

const app = express(), server = createHttp(app), safe = safePort ? createHttps(certificate(saves), app) : null;
// Otherwise error pages show where the files are.
app.set("env", "production");
// Another website that is open in somebody's browser must not join or restart anything.
app.use((req, res, next) => { if (["GET", "HEAD"].includes(req.method) || isOwnPage(req)) next(); else res.sendStatus(403); });
app.use((req, res, next) => { const to = route(req.url); if (to) to.host.forward(req, res, to.path); else next(); });
app.get("/games", async (_req, res) => {
  const infos = await Promise.all([...hosts.values()].map((h) => h.info()));
  res.set("Cache-Control", "no-store").json({ joinUrl: process.env.JOIN_URL!, games: Object.assign({}, ...infos) } satisfies Overview);
});
app.use("/play", (_req, res) => { res.sendStatus(404); });
app.get("/results", (req, res) => { res.set("Cache-Control", "no-store").json(history.matches(Math.min(100, Math.max(1, Number(req.query.limit) || 20)))); });
// A name and a PIN open a player on any device. They are sent like this and not in the address, because addresses end up in histories.
app.post("/login", express.json({ limit: "1kb" }), (req, res) => {
  const answer = history.accounts.login(req.body ?? {}, (id) => history.find(id));
  if (answer) res.set("Cache-Control", "no-store").json(answer); else res.sendStatus(400);
});
app.post("/pin", express.json({ limit: "1kb" }), (req, res) => {
  const { code, pin } = req.body ?? {};
  res.sendStatus(typeof code === "string" && history.accounts.setPin(playerId(code), pin) ? 204 : 400);
});
// Who a device is, and under which name from now on.
app.post("/player", express.json({ limit: "1kb" }), (req, res) => {
  const id = typeof req.body?.code === "string" ? playerId(req.body.code) : "", name = cleanName(req.body?.name);
  if (id && name) history.rename(id, name);
  const p = id ? history.find(id) : null;
  if (p) res.json(p); else res.sendStatus(404);
});
// The code tells who asks, because only you may see how far you are.
app.post("/achievements", express.json({ limit: "1kb" }), async (req, res) => {
  const games = await Promise.all([...hosts.values()].map((h) => h.achievements()));
  res.json(history.listing(typeof req.body?.code === "string" ? playerId(req.body.code) : "", Object.assign({}, ...games)));
});
// A personal record across all games, including the round in progress.
app.post("/rivals", express.json({ limit: "1kb" }), (req, res) => {
  const code = req.body?.code;
  if (typeof code !== "string" || !code.trim()) return void res.sendStatus(400);
  res.set("Cache-Control", "no-store").json(history.rivals(playerId(code)));
});
// Everybody may see all of this. The code only tells which one is you.
app.post("/boards", express.json({ limit: "1kb" }), async (req, res) => {
  const { code, game, mode, period } = req.body ?? {}, text = (v: unknown) => (typeof v === "string" ? v.slice(0, 40) : "");
  const stats = await Promise.all([...hosts.values()].map((h) => h.stats()));
  res.json(history.boards({ game: text(game), mode: text(mode), period: PERIODS.find((p) => p === period) ?? "all" }, typeof code === "string" ? playerId(code) : "", Object.assign({}, ...stats)));
});
app.post("/night", async (_req, res) => {
  const stats = await Promise.all([...hosts.values()].map((h) => h.stats()));
  res.set("Cache-Control", "no-store").json(history.night(Object.assign({}, ...stats)));
});
// The bags and loot boxes that somebody can open, on whatever page they are.
app.post("/loot", express.json({ limit: "1kb" }), async (req, res) => {
  const { code, open, pick } = req.body ?? {} as { code?: unknown } & LootAsk;
  if (typeof code !== "string" || !code.trim()) return void res.sendStatus(400);
  const answer = await loot.ask(playerId(code), { open: open === true, pick: Number.isInteger(pick) ? pick : undefined });
  // No ship on this computer, or not yet: then there is nothing to open, and that is no mistake.
  res.set("Cache-Control", "no-store").json(answer);
});
// What you practised, and whoever wants to practise something again. On this PC you also choose when that happens.
app.post("/practised", express.json({ limit: "1kb" }), async (req, res) => {
  const { code, again, when } = req.body ?? {}, me = typeof code === "string" ? playerId(code) : "", yours = isThisPc(req.socket.remoteAddress);
  const lessons = Object.assign({}, ...await Promise.all([...hosts.values()].map((h) => h.lessons()))) as Record<string, { id: string; name: string }[]>;
  if (yours && isWhen(when)) { writeWhen(whenFile, when); for (const h of hosts.values()) h.hear({ k: "when", when }); }
  if (me) for (const id of Object.keys(lessons)) if (again === id || again === "*") hosts.get(id)?.hear(history.again(me, id));
  const games = Object.fromEntries(Object.entries(lessons).map(([id, list]) => { const done = me ? history.practised(me, id) : []; return [id, list.map((l) => ({ ...l, done: done.includes(l.id) }))]; }));
  res.json({ when: readWhen(whenFile), yours, games } satisfies Practised);
});
// For `npm run restart flare`. Other websites can't send this header.
app.post("/restart/:id", async (req, res) => {
  const host = hosts.get(req.params.id);
  if (!isThisPc(req.socket.remoteAddress) || !req.get("x-party-games")) { res.sendStatus(403); return; }
  if (!host) { res.sendStatus(404); return; }
  await host.restart();
  console.log(`  ${host.id} restarted`);
  res.sendStatus(204);
});
for (const door of safe ? [server, safe] : [server]) door.on("upgrade", (req, socket, head) => {
  (socket as Socket).setNoDelay(true);
  const to = route(req.url);
  if (to && !isOwnPage(req)) socket.destroy();
  else if (to) to.host.upgrade(req, socket, head, to.path);
  else if (serving) socket.destroy(); // in development it belongs to Vite
});

if (serving) {
  const dist = join(ROOT, "dist");
  app.use(compressed(dist, (path) => (games.includes(path.slice(1)) ? `games${path}/index.html` : null)));
  for (const id of games) app.get(`/${id}`, (_req, res) => res.sendFile(join(ROOT, "dist/games", id, "index.html")));
  app.use(express.static(dist, { setHeaders: (res, file) => { const long = forever(file.slice(dist.length)); if (long) res.setHeader("Cache-Control", long); } }));
} else {
  // Every copy has its own cache, because two that start together would break each other's.
  const vite = await (await import("vite")).createServer({ root: ROOT, cacheDir: `node_modules/.vite/${port}`, appType: "mpa", server: { middlewareMode: true, hmr: { server } } });
  app.use(vite.middlewares);
  // The rules of one game changed: only that game restarts. The core changed: all of them do.
  const timers = new Map<string, NodeJS.Timeout>();
  const restart = (id: string) => {
    clearTimeout(timers.get(id));
    timers.set(id, setTimeout(async () => { await hosts.get(id)?.restart(); console.log(`  ${id} restarted`); }, 200));
  };
  // Windows also reports files that were only read, so look at when they changed.
  const seen = new Map<string, number>(), since = Date.now();
  const onChange = (dir: string, recursive: boolean, act: () => void) => watch(dir, { recursive }, (_e, file) => {
    if (!file || !/\.ts$/.test(file) || /^(client|tests)[\\/]/.test(file)) return;
    const path = join(dir, file), at = statSync(path, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    if (at <= (seen.get(path) ?? since)) return;
    seen.set(path, at);
    act();
  });
  for (const id of games) onChange(join(ROOT, "games", id), true, () => restart(id));
  for (const dir of ["core/shared", "core/server"]) onChange(join(ROOT, dir), false, () => games.forEach(restart));
}

// Ctrl+C, or closing the window. The second time does not wait for games that are still busy.
let stopping = false;
for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) process.on(signal, async () => {
  if (!stopping) { stopping = true; await Promise.all([...hosts.values()].map((h) => h.stop())); }
  process.exit();
});
process.on("exit", () => { for (const h of hosts.values()) h.kill(); });

await Promise.all([...hosts.values()].map((h) => h.start()));
await new Promise<void>((done, fail) => { server.once("error", fail); server.listen(port, done); });
if (safe) await new Promise<void>((done, fail) => { safe.once("error", fail); safe.listen(safePort, done); });
if (serving) {
  console.log(`\n  The games are running: ${games.join(", ")}. Keep this window open.\n\n  ${tunnel ? `Friends open  ${process.env.JOIN_URL || "the address of your tunnel"}\n\n  Open each game yourself first: whoever comes in first is the host` : `Friends on this network open  ${process.env.JOIN_URL}`}\n`);
  if (safe) console.log(`  For a Switch 2 Pro Controller on a cable, open  https://${lanAddress() ?? "localhost"}${safePort === 443 ? "" : `:${safePort}`}\n  The browser warns about the certificate, because this server made it itself. Choose Advanced and go on.\n`);
  openPage(port);
} else console.log(`\n  ${games.join(", ")}: ${games.length === 1 ? `http://localhost:${port}/${games[0]}` : `http://localhost:${port}`}\n`);

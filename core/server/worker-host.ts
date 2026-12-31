import { fork, type ChildProcess } from "node:child_process";
import { request, type IncomingMessage, type ServerResponse } from "node:http";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import type { Duplex } from "node:stream";
import type { Earnable } from "./history.ts";
import type { GameInfo } from "../shared/game.ts";
import type { News, Report } from "../shared/result.ts";
import type { StatInfo } from "../shared/stats.ts";
import { isMessage, type GameMessage } from "../shared/talk.ts";
import { isThisPc, tunnel } from "./address.ts";
import { ROOT } from "./games.ts";

const freePort = () => new Promise<number>((done) => {
  const probe = createServer();
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address() as { port: number }; probe.close(() => done(port)); });
});

/** Joining takes less than 1 kB. */
const MAX_BODY = 16 * 1024;
/** A game that hangs does not hear that it has to stop, so after this many ms it is ended by force. */
const PATIENCE = 3000;
/** How long the front door waits for a game to answer, in ms. */
const REPLY_TIMEOUT = 1500;

/** Send two ticks together over Wi-Fi while keeping every incremental update in order.
 * Only hold writes to the TV. The pipe still handles backpressure. */
function groupTVWrites(game: Duplex, tv: Duplex): void {
  let timer: NodeJS.Timeout | undefined;
  const flush = () => {
    if (!timer) return;
    clearTimeout(timer);
    timer = undefined;
    tv.uncork();
  };
  game.on("data", () => {
    if (timer) return;
    tv.cork();
    timer = setTimeout(flush, 20);
  });
  game.once("end", flush);
  tv.once("close", flush);
}

/** Brings a message to the game it is for. When that one is not running, the game that sent it hears so right away. */
export const passOn = (hosts: { get(id: string): { tell(m: GameMessage): boolean } | undefined }) => (m: GameMessage): void => {
  const tell = (id: string, what: GameMessage) => hosts.get(id)?.tell(what) ?? false;
  if (m.k === "answer" || m.k === "heard") tell(m.to, m);
  else if (m.k === "ask") { if (!tell(m.order.game, m)) tell(m.from, { k: "answer", to: m.from, report: { id: m.order.id, failed: true } }); }
  else if (!tell(m.to, m)) tell(m.from, { k: "heard", from: m.to, to: m.from, id: m.id, answer: null });
};

export type InfoReply = { k: "info"; id: number; games: Record<string, GameInfo> };
type Polls = Map<number, (games: Record<string, GameInfo>) => void>;

/** One game in its own process: it can crash or restart while the other games go on. */
export class WorkerHost {
  readonly id: string;
  private child: ChildProcess | null = null;
  /** The newest process, also while it is being stopped. */
  private running: ChildProcess | null = null;
  private port = 0;
  private nextPoll = 0;
  private polls?: Polls;
  private ready = false;
  private stopped = false;
  private starting: Promise<void> | null = null;
  private onReport: (r: Report) => News[] | void;
  private onMessage: (m: GameMessage) => void;
  /** The game hears what `onReport` answers. */
  constructor(id: string, onReport: (r: Report) => News[] | void, onMessage: (m: GameMessage) => void) { this.id = id; this.onReport = onReport; this.onMessage = onMessage; }

  /** Tells the game something that it did not ask for. */
  hear(n: News): void { if (this.ready && this.child?.connected) this.child.send(n, () => {}); }
  /** Passes on what another game asks or answers. Returns false when this game is not running now. */
  tell(m: GameMessage): boolean {
    if (!this.ready || !this.child?.connected) return false;
    this.child.send(m);
    return true;
  }

  /** Resolves once the game can be joined, or once it is clear that it does not start. */
  start(): Promise<void> {
    return this.starting ??= this.run().finally(() => { this.starting = null; });
  }
  private async run(): Promise<void> {
    this.port = await freePort();
    const child = this.child = this.running = fork(join(import.meta.dirname, "worker.ts"), [], {
      cwd: ROOT, execArgv: ["--import", "tsx"], env: { ...process.env, GAMES: this.id, WORKER_PORT: String(this.port) },
    });
    // Keep outstanding requests with the process that received them, even during a restart.
    const polls: Polls = new Map();
    this.polls = polls;
    await new Promise<void>((done) => {
      // tsx sends messages of its own too.
      child.on("message", (m) => {
        if (m === "ready") { this.ready = true; done(); }
        else if ((m as Partial<InfoReply> | null)?.k === "info") {
          const { id, games } = m as InfoReply;
          polls.get(id)?.(games);
        }
        else if (["player", "match", "progress", "stopped", "learned", "rival"].includes((m as Partial<Report> | null)?.k ?? "")) {
          const news = this.onReport(m as Report) ?? [];
          // The game may have stopped in the meantime.
          for (const n of news) if (child.connected) child.send(n, () => {});
        }
        else if (isMessage(m)) this.onMessage(m);
      });
      child.once("exit", (code) => {
        for (const finish of polls.values()) finish({});
        done();
        if (this.child !== child) return;
        this.ready = false;
        this.child = null;
        console.log(`  ${this.id} stopped unexpectedly (${code}). Starting it again…`);
        setTimeout(() => { if (!this.child && !this.stopped) void this.start(); }, 2000);
      });
    });
  }
  async restart(): Promise<void> {
    await this.starting;
    const old = this.child;
    this.child = null;
    this.ready = false;
    if (old) await this.end(old);
    await this.start();
  }
  private async end(child: ChildProcess): Promise<void> {
    if (child.exitCode !== null || child.signalCode !== null) return;
    const force = setTimeout(() => child.kill("SIGKILL"), PATIENCE);
    await new Promise((done) => { child.once("exit", done); child.kill(); });
    clearTimeout(force);
  }
  /** Ends the game at once, for when this process itself is about to end. */
  kill(): void { this.running?.kill("SIGKILL"); }
  /** Stops the game for good. */
  async stop(): Promise<void> {
    const old = this.child;
    this.stopped = true;
    this.child = null;
    this.ready = false;
    if (old) await this.end(old);
  }

  private async ask<T>(what: string): Promise<Record<string, T>> {
    if (!this.ready) return {};
    try { return await (await fetch(`http://127.0.0.1:${this.port}/${what}`, { signal: AbortSignal.timeout(REPLY_TIMEOUT) })).json() as Record<string, T>; }
    catch { return {}; }
  }
  /** Every open page polls every game. Ask over the existing channel, once per poll. */
  info(): Promise<Record<string, GameInfo>> {
    if (!this.ready || !this.child?.connected || !this.polls) return Promise.resolve({});
    const child = this.child, polls = this.polls, id = ++this.nextPoll;
    return new Promise((resolve) => {
      const finish = (games: Record<string, GameInfo>) => {
        clearTimeout(timer);
        polls.delete(id);
        resolve(games);
      };
      const timer = setTimeout(() => finish({}), REPLY_TIMEOUT);
      polls.set(id, finish);
      child.send({ k: "info", id }, (error) => { if (error) finish({}); });
    });
  }
  /** What people can earn in this game. */
  achievements(): Promise<Record<string, Earnable[]>> { return this.ask("achievements"); }
  /** What can be practised in this game. */
  lessons(): Promise<Record<string, { id: string; name: string }[]>> { return this.ask("lessons"); }
  /** What is counted in this game. */
  stats(): Promise<Record<string, StatInfo>> { return this.ask("stats"); }

  /** The game sees this process instead of the player, so tell it who is really there. What the player claims about that is dropped. */
  private headers(req: IncomingMessage) {
    const { "x-forwarded-for": _a, "x-client-ip": _b, ...rest } = req.headers;
    return { ...rest, "x-real-ip": req.socket.remoteAddress ?? "" };
  }
  forward(req: IncomingMessage, res: ServerResponse, path: string): void {
    const fail = () => { if (res.headersSent) res.destroy(); else res.writeHead(503).end("This game is starting"); };
    if (!this.ready) return fail();
    if (Number(req.headers["content-length"] ?? 0) > MAX_BODY) { res.writeHead(413, { Connection: "close" }).end("Too large"); return; }
    const out = request({ host: "127.0.0.1", port: this.port, method: req.method, path, headers: this.headers(req) }, (r) => {
      res.writeHead(r.statusCode!, r.headers);
      r.on("error", fail).pipe(res);
    });
    out.on("error", fail);
    // Not everybody says beforehand how much is coming.
    let size = 0;
    req.on("data", (part: Buffer) => { if ((size += part.length) > MAX_BODY) { out.destroy(); req.destroy(); } });
    req.pipe(out);
  }
  /** Passes a WebSocket on. */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer, path: string): void {
    if (!this.ready) { socket.destroy(); return; }
    const out = connect(this.port, "127.0.0.1", () => {
      // This hint only changes delivery. The room still checks who can watch or play.
      const tv = new URLSearchParams(path.split("?")[1]).get("tv") === "1";
      const headers = this.headers(req);
      if (tv) groupTVWrites(out, socket);
      // Compression saves shared Wi-Fi bandwidth. Local players have no network hop to save.
      else if (tunnel || isThisPc(req.socket.remoteAddress)) delete headers["sec-websocket-extensions"];
      else {
        // Request interactive priority (DSCP CS4) on networks that honour it.
        try { req.socket.setTypeOfService?.(0x80); } catch { /* Optional on some platforms. */ }
      }
      const lines = Object.entries(headers).flatMap(([k, v]) => [v ?? []].flat().map((x) => `${k}: ${x}\r\n`));
      out.write(`GET ${path} HTTP/1.1\r\n${lines.join("")}\r\n`);
      out.write(head);
      socket.pipe(out).pipe(socket);
    });
    out.setNoDelay(true);
    for (const [a, b] of [[socket, out], [out, socket]]) { a.on("error", () => b.destroy()); a.on("close", () => b.destroy()); }
  }
}

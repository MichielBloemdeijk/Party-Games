import { fork, type ChildProcess } from "node:child_process";
import { request, type IncomingMessage, type ServerResponse } from "node:http";
import { connect, createServer } from "node:net";
import { join } from "node:path";
import type { Duplex } from "node:stream";
import type { GameInfo } from "../shared/game.ts";
import type { Report } from "../shared/result.ts";
import { ROOT } from "./games.ts";

const freePort = () => new Promise<number>((done) => {
  const probe = createServer();
  probe.listen(0, "127.0.0.1", () => { const { port } = probe.address() as { port: number }; probe.close(() => done(port)); });
});

/** One game in its own process: it can crash or restart while the other games go on. */
export class WorkerHost {
  readonly id: string;
  private child: ChildProcess | null = null;
  private port = 0;
  private ready = false;
  private starting: Promise<void> | null = null;
  private onReport: (r: Report) => void;
  constructor(id: string, onReport: (r: Report) => void) { this.id = id; this.onReport = onReport; }

  /** Resolves once the game can be joined, or once it is clear that it does not start. */
  start(): Promise<void> {
    return this.starting ??= this.run().finally(() => { this.starting = null; });
  }
  private async run(): Promise<void> {
    this.port = await freePort();
    const child = this.child = fork(join(import.meta.dirname, "worker.ts"), [], {
      cwd: ROOT, execArgv: ["--import", "tsx"], env: { ...process.env, GAMES: this.id, WORKER_PORT: String(this.port) },
    });
    await new Promise<void>((done) => {
      // tsx sends messages of its own too.
      child.on("message", (m) => {
        if (m === "ready") { this.ready = true; done(); }
        else if (["player", "match"].includes((m as Partial<Report> | null)?.k ?? "")) this.onReport(m as Report);
      });
      child.once("exit", (code) => {
        done();
        if (this.child !== child) return;
        this.ready = false;
        this.child = null;
        console.log(`  ${this.id} stopped unexpectedly (${code}). Starting it again…`);
        setTimeout(() => { if (!this.child) void this.start(); }, 2000);
      });
    });
  }
  async restart(): Promise<void> {
    await this.starting;
    const old = this.child;
    this.child = null;
    this.ready = false;
    if (old && old.exitCode === null) await new Promise((done) => { old.once("exit", done); old.kill(); });
    await this.start();
  }

  async info(): Promise<Record<string, GameInfo>> {
    if (!this.ready) return {};
    try { return await (await fetch(`http://127.0.0.1:${this.port}/info`, { signal: AbortSignal.timeout(1500) })).json() as Record<string, GameInfo>; }
    catch { return {}; }
  }

  /** The game sees this process instead of the player, so tell it who is really there. What the player claims about that is dropped. */
  private headers(req: IncomingMessage) {
    const { "x-forwarded-for": _a, "x-client-ip": _b, ...rest } = req.headers;
    return { ...rest, "x-real-ip": req.socket.remoteAddress ?? "" };
  }
  forward(req: IncomingMessage, res: ServerResponse, path: string): void {
    const fail = () => { if (res.headersSent) res.destroy(); else res.writeHead(503).end("This game is starting"); };
    if (!this.ready) return fail();
    const out = request({ host: "127.0.0.1", port: this.port, method: req.method, path, headers: this.headers(req) }, (r) => {
      res.writeHead(r.statusCode!, r.headers);
      r.on("error", fail).pipe(res);
    });
    out.on("error", fail);
    req.pipe(out);
  }
  /** Passes a WebSocket on. */
  upgrade(req: IncomingMessage, socket: Duplex, head: Buffer, path: string): void {
    if (!this.ready) { socket.destroy(); return; }
    const out = connect(this.port, "127.0.0.1", () => {
      const lines = Object.entries(this.headers(req)).flatMap(([k, v]) => [v ?? []].flat().map((x) => `${k}: ${x}\r\n`));
      out.write(`GET ${path} HTTP/1.1\r\n${lines.join("")}\r\n`);
      out.write(head);
      socket.pipe(out).pipe(socket);
    });
    out.setNoDelay(true);
    for (const [a, b] of [[socket, out], [out, socket]]) { a.on("error", () => b.destroy()); a.on("close", () => b.destroy()); }
  }
}

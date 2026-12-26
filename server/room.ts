import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { Room, type AuthContext, type Client } from "@colyseus/core";
import { MAX_PLAYERS, TICK_RATE } from "../shared/config.ts";
import type { ContentOp, Store } from "../shared/content/make.ts";
import type { Match, MatchMeta, MatchPlayer, Profile } from "../shared/match.ts";
import { isThisPc } from "./address.ts";

/** What makes one game different from another. Joining, permissions, saving and hosting work the same for all of them. */
export interface GameDef<C, F> {
  /** Edits made in the console are saved here, as differences from the built-in library. */
  saveFile: string;
  /** The name of its room. */
  id: string;
  store: Store<C>;
  input: unknown;
  /** Limits for the numbers in an input. */
  sanitize: Record<string, [number, number]>;
  /** What a player does when their browser sends nothing. */
  idle: object;
  /** How many bots the lobby starts with. */
  bots: number;
  /** Level settings that can change without restarting the round. */
  cosmetic: RegExp;
  /** `emit` shows something to everybody, `tell` sends something to one player. */
  create(opts: { content: C; emit: (f: F) => void; tell: (id: string, type: string, data: unknown) => void }): Game<C>;
}
/** What people outside a game can see of it. */
export interface GameInfo { people: number; phase: string; mode: string }
/** One entry per running game. */
export const live = new Map<string, () => GameInfo>();

/** After losing the connection or reloading, the host has this many ms to come back and still be the host. */
const HOST_GRACE = 8000;

/** The part of a simulation that the room uses. */
type Game<C> = Match<MatchPlayer & { aim: number }, any, MatchMeta> & {
  content: C;
  state: { joinUrl: string; botMode: string; openAdmin: boolean };
  apply(id: string, cmd: any, dt: number): void;
  tick(dt: number): void;
  /** Only for games with bot difficulties. */
  setBotLevel?(id: string): void;
  /** Only for turn-based games, which get orders instead of inputs. */
  order?(id: string, order: any): boolean;
  /** Only for games where something of yours stays behind when you leave. */
  seatOf?(id: string): number | undefined;
  keepSeat?(id: string, seat: number): void;
};

function readSaved<C>(store: Store<C>, file: string): C {
  try {
    if (existsSync(file)) return store.loadContent(JSON.parse(readFileSync(file, "utf8")));
  } catch (e) {
    console.warn(`Could not read ${file}, using the built-in content.`, e);
  }
  return store.defaultContent();
}

const cleanName = (n: unknown) => (typeof n === "string" ? n.replace(/[^\p{L}\p{N} _.-]/gu, "").trim().slice(0, 14) : "") || "Player";

export interface MatchSettings { mode?: string; level?: string; botCount?: number; botMode?: string; botLevel?: string; openAdmin?: boolean; restart?: boolean; start?: boolean; lobby?: boolean }
interface JoinOptions extends Profile { uid?: string }
/** What a player gets back after a reload or a dropped connection. */
interface Remembered { match: number; wins: number; kos: number; falls: number; team: number; inGame: boolean; seat?: number }

export function createRoom<C, F>(def: GameDef<C, F>) {
  return class GameRoom extends Room {
    maxClients = MAX_PLAYERS;
    autoDispose = false;
    patchRate = 1000 / TICK_RATE;
    fx: F[] = [];
    sim = def.create({ content: readSaved(def.store, def.saveFile), emit: (f) => this.fx.push(f), tell: (id, type, data) => this.clients?.find((c) => c.sessionId === id)?.send(type, data) });
    state = this.sim.state as any;
    hostId = "";
    /** The host who just left. */
    lastHost = { uid: "", at: 0 };
    /** Seconds without anybody here. */
    empty = 0;
    uids = new Map<string, string>();
    remembered = new Map<string, Remembered>();
    silent = new Map<string, number>();
    saveTimer?: NodeJS.Timeout;

    inputs = this.defineInput(def.input as any, {
      bufferMaxSize: 16,
      sanitize: def.sanitize as any,
    });

    onCreate() {
      this.state.joinUrl = process.env.JOIN_URL ?? "";
      live.set(def.id, () => ({ people: this.clients.length, phase: this.state.phase, mode: (this.sim.mode as { name?: string }).name ?? "" }));
      this.sim.setBots(def.bots);
      this.sim.toLobby();
      this.setFixedTimestep((ctx: { dt: number }) => this.step(ctx.dt), TICK_RATE);

      this.onMessage("profile", (c, p: Profile) => {
        if (p && typeof p === "object") this.sim.setProfile(c.sessionId, { ...p, name: p.name === undefined ? undefined : cleanName(p.name) });
      });
      this.onMessage("enter", (c) => { if (!this.state.players.get(c.sessionId)?.inGame) this.sim.enter(c.sessionId); });
      this.onMessage("claim", (c) => {
        if (!this.owns(c) || c.sessionId === this.hostId) return;
        const old = this.clients.find((o) => o.sessionId === this.hostId);
        this.setHost(c.sessionId);
        old?.send("toast", `${this.state.players.get(c.sessionId)?.name} is the host again`);
      });
      this.onMessage("order", (c, o) => { this.sim.order?.(c.sessionId, o); });
      this.onMessage("leave", (c) => this.sim.leaveMatch(c.sessionId));
      this.onMessage("content", (c, op: ContentOp) => {
        if (!this.mayAdmin(c)) return;
        const error = def.store.applyOp(this.sim.content, op);
        if (error) return c.send("toast", error);
        this.sim.contentChanged();
        const cosmetic = op.op === "set" && def.cosmetic.test(op.key);
        if (op.group === "levels" && op.id === this.state.level && !cosmetic) this.sim.setLevel(op.id);
        this.save();
      });
      this.onMessage("match", (c, m: MatchSettings) => {
        if (!this.mayAdmin(c) || !m || typeof m !== "object") return;
        if (typeof m.openAdmin === "boolean" && c.sessionId === this.hostId) this.state.openAdmin = m.openAdmin;
        if (["still", "wander", "fight"].includes(m.botMode!)) this.state.botMode = m.botMode!;
        if (typeof m.botLevel === "string") this.sim.setBotLevel?.(m.botLevel);
        if (Number.isInteger(m.botCount)) this.sim.setBots(Math.max(0, Math.min(8, m.botCount!)));
        if (typeof m.level === "string") this.sim.setLevel(m.level);
        if (typeof m.mode === "string") this.sim.setMode(m.mode);
        if (m.lobby === true) this.sim.toLobby();
        else if (m.restart === true || (m.start === true && this.state.phase === "lobby")) this.sim.startMatch();
      });
    }

    onAuth(_c: Client, _o: unknown, context: AuthContext) {
      return { local: isThisPc(Array.isArray(context.ip) ? context.ip[0] : context.ip) };
    }

    onJoin(client: Client, options: JoinOptions = {}) {
      const id = client.sessionId, p = this.sim.addPlayer(id, cleanName(options.name));
      this.sim.setProfile(id, { color: options.color, skin: options.skin, cls: options.cls });
      if (typeof options.uid === "string" && options.uid) {
        const uid = options.uid.slice(0, 40), old = this.remembered.get(uid);
        this.uids.set(id, uid);
        if (old?.match === this.sim.matchId) {
          Object.assign(p, { wins: old.wins, kos: old.kos, falls: old.falls, team: old.team });
          this.sim.balanceTeams();
          if (old.seat !== undefined) this.sim.keepSeat?.(id, old.seat);
          if (old.inGame && !p.inGame) this.sim.enter(id);
        }
      }
      p.owner = this.owns(client);
      const uid = this.uids.get(id);
      if (uid && uid === this.lastHost.uid && Date.now() - this.lastHost.at < HOST_GRACE) this.setHost(id);
      else this.pickHost();
    }

    onLeave(client: Client) {
      const id = client.sessionId, p = this.state.players.get(id), uid = this.uids.get(id);
      if (p && uid) {
        if (this.remembered.size > 200) this.remembered.clear();
        this.remembered.set(uid, { match: this.sim.matchId, wins: p.wins, kos: p.kos, falls: p.falls, team: p.team, inGame: p.inGame, seat: this.sim.seatOf?.(id) });
      }
      if (id === this.hostId) this.lastHost = { uid: uid ?? "", at: Date.now() };
      this.uids.delete(id);
      this.silent.delete(id);
      this.sim.removePlayer(id);
      this.pickHost(id);
    }

    /** Somebody on the PC that runs the server. They can always take the host role back. */
    owns(c: Client): boolean { return !!(c.auth as { local?: boolean } | undefined)?.local; }

    /** The host keeps the role until they leave. Then it goes to somebody on the server's PC, or else to whoever has been here longest. */
    pickHost(leaving = "") {
      const here = this.clients.filter((c) => c.sessionId !== leaving && this.state.players.has(c.sessionId));
      if (here.some((c) => c.sessionId === this.hostId)) return;
      const host = here.find((c) => this.owns(c)) ?? here[0];
      this.applyHost(host?.sessionId ?? "");
      if (leaving) host?.send("toast", "You are the host now");
    }
    /** Gives the role to somebody on purpose, so the previous host does not get it back by reconnecting. */
    setHost(id: string) {
      this.lastHost = { uid: "", at: 0 };
      this.applyHost(id);
    }
    applyHost(id: string) {
      this.hostId = id;
      for (const [id, p] of this.sim.state.players) p.host = id === this.hostId;
    }

    onDispose() {
      if (this.saveTimer) { clearTimeout(this.saveTimer); this.writeSave(); }
    }

    mayAdmin(c: Client) {
      const ok = c.sessionId === this.hostId || this.state.openAdmin;
      if (!ok) c.send("toast", "Only the host can change this");
      return ok;
    }

    step(dt: number) {
      for (const { sessionId } of this.clients) {
        const frames = this.inputs.get(sessionId).drain();
        for (const f of frames) this.sim.apply(sessionId, f, dt);
        // A player in a hidden tab sends nothing, but must still be pushable.
        const quiet = frames.length ? 0 : (this.silent.get(sessionId) ?? 0) + 1;
        this.silent.set(sessionId, quiet);
        if (quiet > TICK_RATE / 4) this.sim.apply(sessionId, { ...def.idle, aim: this.state.players.get(sessionId)?.aim ?? 0 }, dt);
      }
      // Bots do not keep a match going on their own, so the next person starts in the lobby.
      this.empty = this.clients.length ? 0 : this.empty + dt;
      if (this.empty > 20 && this.state.phase !== "lobby") this.sim.toLobby();
      this.sim.tick(dt);
      if (this.fx.length) {
        this.broadcast("fx", this.fx);
        this.fx = [];
      }
    }

    save() {
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => { this.saveTimer = undefined; this.writeSave(); }, 500);
    }
    writeSave() {
      try { writeFileSync(def.saveFile, JSON.stringify(def.store.diffContent(this.sim.content), null, 2)); }
      catch (e) { console.warn(`Could not save ${def.saveFile}`, e); }
    }
  };
}

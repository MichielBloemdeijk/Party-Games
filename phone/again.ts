// Keeps the running games in the browser, so that they go on after the page of the host was loaded again.
import { matchMaker } from "@colyseus/core";
import type { createRoom } from "../core/server/room.ts";
import { fill, keep, type Kept } from "./keep.ts";
import { outside } from "./stand-ins/clock.ts";
import { existsSync, readFileSync, writeFileSync } from "./stand-ins/fs.ts";

const FILE = "/saves/running.json", OLD = 2 * 3600_000;
/** What a room itself has to know besides the game. The last ones are only in a round for another game. */
const OWN = ["hostId", "decided", "remembered", "shown", "waited", "started", "result", "order", "from"] as const;
interface KeptRoom { type: string; game: string; id: string; round?: { order: unknown; from: string }; kept: Kept }
interface Saved { code: string; at: number; rooms: KeptRoom[] }

type GameRoom = InstanceType<ReturnType<typeof createRoom<any, any>>> & Record<string, any>;
const rooms = new Map<GameRoom, { game: string; stepped: number }>();
let waiting = new Map<string, KeptRoom>();

/** The same room, and it can be kept. */
export function keeps<T extends new (...a: any[]) => any>(game: string, Base: T): T {
  return class extends Base {
    onCreate(options: any) {
      const old = waiting.get(options?.again);
      if (old) (this as unknown as GameRoom).roomId = old.id;
      super.onCreate(options);
      if (old) bring(this as unknown as GameRoom, old);
      rooms.set(this as unknown as GameRoom, { game, stepped: Date.now() });
    }
    step(dt: number) { super.step(dt); const r = rooms.get(this as unknown as GameRoom); if (r) r.stepped = Date.now(); }
    onDispose() { rooms.delete(this as unknown as GameRoom); super.onDispose(); }
  };
}
const inside = (r: GameRoom): { sim: any; book?: any; more?: Record<string, unknown> } => ({ sim: r.sim, book: r.book, more: undefined });

function bring(r: GameRoom, old: KeptRoom): void {
  const all = inside(r), state = r.sim.state, wrong = fill(all, old.kept).filter((w) => /no class|cannot be set/.test(w));
  if (wrong.length || r.sim.state !== state) throw new Error(`Could not bring back ${old.type}: ${wrong.slice(0, 5).join(", ")}`);
  Object.assign(r, all.more);
  // Everybody was there a moment ago, and has not come back yet.
  r.lastHost = { id: r.hostId, at: Date.now() + 60_000 };
  for (const [id, p] of r.sim.state.players as Map<string, { bot: boolean }>) if (!p.bot) r.away.set(id, 30);
  if (r.sim.state.phase !== "lobby") { r.tally.start(r.sim); r.watcher.start(r.sim); }
}

/** Is anybody in a game? Without people there is nothing to keep. */
export const everybody = (): boolean => [...rooms.keys()].some((r) => r.ids.size + r.away.size > 0);
/** Is the host in a game again, and is everybody? */
export function missing(): { here: boolean; all: boolean } {
  const with_ = [...rooms.keys()].filter((r) => r.ids.size + r.away.size > 0);
  return { here: with_.some((r) => r.clients.some((c) => r.ids.has(c.sessionId) && !r.resuming.has(c.sessionId) && r.owns(c))), all: with_.every((r) => !r.away.size && !r.resuming.size) };
}

/** Writes down all games as they are now. Says how many ms it took. */
export function keepAll(code: string): number {
  const t = outside.now(), list: KeptRoom[] = [];
  for (const [r, { game, stepped }] of rooms) {
    // A round that is over still exists for a moment.
    if (r.order && Date.now() - stepped > 500) continue;
    if (!r.order && !(r.ids.size + r.away.size) && r.sim.state.phase === "lobby") continue;
    const all = inside(r); all.more = Object.fromEntries(OWN.filter((k) => k in r).map((k) => [k, r[k]]));
    list.push({ type: r.roomName, game, id: r.roomId, round: r.order && { order: r.order, from: r.from }, kept: keep(all, (_path, o) => o === r.sim.content) });
  }
  try { writeFileSync(FILE, JSON.stringify({ code, at: outside.date(), rooms: list } satisfies Saved)); } catch (e) { console.warn("Could not keep the games", e); }
  return outside.now() - t;
}

/** Reads what was running under this code. Returns the games that have to start for it. */
export function stored(code: string): string[] {
  waiting = new Map();
  try {
    if (!existsSync(FILE)) return [];
    const s = JSON.parse(readFileSync(FILE)) as Saved;
    if (s.code !== code || outside.date() - s.at > OLD) return [];
    waiting = new Map(s.rooms.map((r) => [r.id, r]));
    return [...new Set(s.rooms.map((r) => r.game))];
  } catch (e) { console.warn("Could not read the games", e); return []; }
}
/** Makes a normal room: as it was, or a new one. */
export async function backOf(type: string): Promise<void> {
  const old = [...waiting.values()].find((r) => r.type === type && !r.round);
  if (old) try { await matchMaker.createRoom(type, { again: old.id }); return; } catch (e) { console.warn(`${type} starts again`, e); } finally { waiting.delete(old.id); }
  await matchMaker.createRoom(type, {});
}
/** The rounds, which are only made when somebody asks. The normal rooms are there already. */
export async function begin(): Promise<void> {
  for (const old of [...waiting.values()]) if (old.round) try { await matchMaker.createRoom(old.type, { ...old.round, again: old.id }); } catch (e) { console.warn(`The round of ${old.game} is gone`, e); }
  waiting.clear();
}

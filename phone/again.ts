// Keeps the running games in the browser, so that they go on after the page of the host was loaded again.
import { matchMaker } from "@colyseus/core";
import type { createRoom } from "../core/server/room.ts";
import type { GameDef } from "../core/shared/game.ts";
import { fill, keep, landOf, share, type Kept, type Land } from "./keep.ts";
import { outside } from "./stand-ins/clock.ts";
import { existsSync, readFileSync, writeFileSync } from "./stand-ins/fs.ts";

const FILE = "/saves/running.json", OLD = 2 * 3600_000;
/** What a room itself has to know besides the game. The last ones are only in a round for another game. */
const OWN = ["hostId", "decided", "remembered", "shown", "waited", "started", "result", "order", "from"] as const;
interface KeptRoom { type: string; game: string; id: string; round?: { order: unknown; from: string }; mode: string; level: string; kept: Kept }
interface Saved { code: string; at: number; rooms: KeptRoom[] }

type GameRoom = InstanceType<ReturnType<typeof createRoom<any, any>>> & Record<string, any>;
const rooms = new Map<GameRoom, { game: string; stepped: number; def: GameDef<any, any>; land?: { of: string; twin: Record<string, object>; own: Land } }>();
let waiting = new Map<string, KeptRoom>();

/** The same room, and it can be kept. */
export function keeps<T extends new (...a: any[]) => any>(game: string, def: GameDef<any, any>, Base: T): T {
  return class extends Base {
    onCreate(options: any) {
      const old = waiting.get(options?.again);
      if (old) (this as unknown as GameRoom).roomId = old.id;
      super.onCreate(options);
      if (old) bring(this as unknown as GameRoom, old, def);
      rooms.set(this as unknown as GameRoom, { game, def, stepped: Date.now() });
    }
    step(dt: number) { super.step(dt); const r = rooms.get(this as unknown as GameRoom); if (r) r.stepped = Date.now(); }
    onDispose() { rooms.delete(this as unknown as GameRoom); super.onDispose(); }
  };
}
const inside = (r: GameRoom): { sim: any; book?: any; tally: unknown; watcher: unknown; more?: Record<string, unknown> } => ({ sim: r.sim, book: r.book, tally: r.tally, watcher: r.watcher, more: undefined });
/** What the parts that count things get from the game itself, and what is in the console. */
const given = (r: GameRoom): Set<unknown> => new Set([r.sim.content, ...["store", "normal", "list", "game"].flatMap((k) => [(r.tally as any)[k], (r.watcher as any)[k]])]);

function bring(r: GameRoom, old: KeptRoom, def: GameDef<any, any>): void {
  const all = inside(r), state = r.sim.state, land = share(landOf(def, r.sim.content, old.mode, old.level), null, old.kept.land ?? {}), wrong = fill(all, old.kept, land).filter((w) => /no class|cannot be set/.test(w));
  if (wrong.length || r.sim.state !== state) throw new Error(`Could not bring back ${old.type}: ${wrong.slice(0, 5).join(", ")}`);
  Object.assign(r, all.more);
  // Everybody was there a moment ago, and has not come back yet.
  r.lastHost = { id: r.hostId, at: Date.now() + 60_000 };
  for (const [id, p] of r.sim.state.players as Map<string, { bot: boolean }>) if (!p.bot) r.away.set(id, 30);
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
  for (const [r, about] of rooms) {
    const { game, stepped, def } = about, { mode, level } = r.sim.state, of = `${mode} ${level}`;
    // A round that is over still exists for a moment.
    if (r.order && Date.now() - stepped > 500) continue;
    if (!r.order && !(r.ids.size + r.away.size) && r.sim.state.phase === "lobby") continue;
    if (about.land?.of !== of) { const twin = landOf(def, r.sim.content, mode, level); about.land = { of, twin, own: share(twin, r.sim) }; }
    // Somebody can change a level while it is played.
    else if (Object.keys(about.land.own.sizes).some((k) => (r.sim as any)[k] !== about.land!.twin[k])) about.land.own = share(about.land.twin, r.sim);
    const all = inside(r), skip = given(r); all.more = Object.fromEntries(OWN.filter((k) => k in r).map((k) => [k, r[k]]));
    list.push({ type: r.roomName, game, id: r.roomId, round: r.order && { order: r.order, from: r.from }, mode, level, kept: keep(all, (_path, o) => skip.has(o), about.land.own) });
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

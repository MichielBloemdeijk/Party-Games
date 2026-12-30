import { TICK_RATE } from "./config.ts";
import type { Game, GameDef } from "./game.ts";
import type { Profile } from "./match.ts";
import { rngFrom } from "./random.ts";

/** What another engine needs from a game besides its settings. Each game has one in port.ts. */
export interface PortDef<C> {
  /** The world of every level as plain numbers, so a port does not have to read level maps. */
  levels(content: C): Record<string, unknown>;
  /** The match that shows whether a port plays the same. */
  reference: { mode: string; level: string; seconds: number; seed: number; players: Record<string, Profile> };
  /** Plays for somebody in the reference match. Asked ten times a second, and an input is held until the next one. */
  autopilot(sim: any, rng: () => number): (id: string, dt: number) => object | null;
}

/** The bots of a game can play for people, but the match itself must not notice that they draw random numbers. */
export function borrow<T>(sim: { readonly rng: () => number }, rng: () => number, f: () => T): T {
  const own = sim.rng, open = sim as { rng: () => number };
  try { open.rng = rng; return f(); } finally { open.rng = own; }
}

/** A whole match: what everybody did, and what must come out. */
export interface Reference {
  tickRate: number; seed: number; mode: string; level: string;
  players: Record<string, Profile>;
  /** The settings at the time of recording, so that tuning a game does not break its recording. */
  content: unknown;
  /** From this tick on, this player holds this input. For games with orders: gives this order once. */
  inputs: [tick: number, id: string, input: object][];
  effects: [tick: number, effect: unknown][];
  states: [tick: number, state: unknown][];
}

const EVERY = 6;
const round = (v: any): any => JSON.parse(JSON.stringify(v, (_k, x) => (typeof x === "number" ? Math.round(x * 1e4) / 1e4 : x)));

type Setup = Pick<Reference, "seed" | "mode" | "level" | "players" | "content">;
/** Plays a match from the start. `act` is called for every player before each tick. */
function run(def: GameDef<any, any>, set: Setup, ticks: number, act: (sim: Game<any>, tick: number, id: string) => object | null) {
  const effects: Reference["effects"] = [], states: Reference["states"] = [], held = new Map<string, object>();
  let tick = 0;
  const sim = def.create({ content: def.store.loadContent(set.content), rng: rngFrom(set.seed), emit: (f) => { if (tick) effects.push([tick, round(f)]); }, tell: () => {} });
  sim.setBots(0);
  for (const [id, p] of Object.entries(set.players)) { sim.addPlayer(id, p.name ?? id); sim.setProfile(id, p); }
  sim.setMode(set.mode);
  sim.setLevel(set.level);
  sim.toLobby();
  sim.startMatch();
  for (tick = 1; tick <= ticks; tick++) {
    for (const id of Object.keys(set.players)) {
      const input = act(sim, tick, id);
      if (sim.order) { if (input) sim.order(id, input); continue; }
      if (input) held.set(id, input);
      sim.apply(id, { ...def.idle, ...held.get(id) }, 1 / TICK_RATE);
    }
    sim.tick(1 / TICK_RATE);
    if (tick % TICK_RATE === 0) { const { content: _, joinUrl: _j, practice: _p, rehearse: _r, random: _a, plan: _l, planIndex: _t, ...state } = (sim.state as any).toJSON(); states.push([tick, round(state)]); }
  }
  return { effects, states };
}

export function record<C>(def: GameDef<C, any>, port: PortDef<C>): Reference {
  const { seconds, ...rest } = port.reference, set = { ...rest, content: def.store.defaultContent() }, inputs: Reference["inputs"] = [];
  let pilot: ReturnType<PortDef<C>["autopilot"]> | null = null;
  const result = run(def, set, seconds * TICK_RATE, (sim, tick, id) => {
    pilot ??= port.autopilot(sim, rngFrom(set.seed + 1));
    const input = tick % EVERY === 1 ? round(pilot(id, EVERY / TICK_RATE)) : null;
    if (input) inputs.push([tick, id, input]);
    return input;
  });
  return { tickRate: TICK_RATE, ...set, inputs, ...result };
}

/** Plays the inputs of a recording again. The effects and states should come out the same. */
export function replay(def: GameDef<any, any>, ref: Reference): Pick<Reference, "effects" | "states"> {
  const inputs = new Map(ref.inputs.map(([tick, id, input]) => [`${tick} ${id}`, input]));
  return run(def, ref, ref.states.at(-1)![0], (_sim, tick, id) => inputs.get(`${tick} ${id}`) ?? null);
}

/** Where two results first differ, or null when they agree. */
export function difference(want: any, got: any, path = ""): string | null {
  if (typeof want === "number" && typeof got === "number") return Math.abs(want - got) < 1e-3 ? null : `${path}: expected ${want}, got ${got}`;
  if (!want || !got || typeof want !== "object" || typeof got !== "object") return want === got ? null : `${path}: expected ${JSON.stringify(want)}, got ${JSON.stringify(got)}`;
  for (const k of new Set([...Object.keys(want), ...Object.keys(got)])) { const d = difference(want[k], got[k], `${path}/${k}`); if (d) return d; }
  return null;
}

import { defineArena } from "../../core/arena/arena.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { newBrain, think } from "./bots.ts";
import { offBeat } from "./move.ts";
import { IDLE, type Command, type Player } from "./schema.ts";
import { WalkSim } from "./sim.ts";
import type { Content } from "./spec.ts";

/** How kind each sort of person is, from 0 to 1. */
export const HEARTS = { selfish: 0.02, careful: 0.35, normal: 0.55, kind: 0.75, saint: 1 } as const;
/** Ways to play without thinking. None of these should win from somebody who does think. */
export const TRICKS: Record<string, (s: WalkSim, p: Player) => Command> = {
  still: () => IDLE,
  /** As fast as possible, all the way. */
  sprint: (s, p) => ({ ...IDLE, mx: Math.max(-1, Math.min(1, p.tilt * 1.6 - p.y * 0.3)), my: -1 }),
  /** Pushes whenever it can. */
  masher: (s, p) => ({ ...IDLE, mx: Math.max(-1, Math.min(1, p.tilt * 1.6 - p.y * 0.3)), my: p.x - s.state.bus < 12 ? -0.7 : -0.1, b: Math.floor(s.time * 6) % 2 === 0 }),
  /** Only thinks about the beat. */
  metronome: (s, p) => ({ ...IDLE, mx: Math.max(-1, Math.min(1, p.tilt * 1.6 - p.y * 0.3)), my: p.x - s.state.bus < 12 ? -0.7 : -0.1, a: Math.abs(offBeat(p.stride, s.W)) < 0.05 }),
};
export type Plays = keyof typeof HEARTS | string;

/** Plays one match. `how` says for everybody what kind of person it is, or which trick it uses. */
export function playMatch(content: Content, mode: string, level: string, seed: number, how: { plays: Plays; skill: string }[], DT = 1 / 60) {
  const sim = new WalkSim({ content, rng: rngFrom(seed) }), s = sim.state, rng = rngFrom(seed + 1), outs: number[] = [], warned: number[] = [], seen: Record<string, number> = {};
  (sim as { emit: unknown }).emit = (f: { k: string; what?: string }) => { const k = f.what ?? f.k; seen[k] = (seen[k] ?? 0) + 1; if (f.k === "out") outs.push(Math.round(sim.clock)); else if (f.k === "card" || f.k === "spared") warned.push(sim.clock); };
  sim.setBots(0); sim.toLobby(); sim.setMode(mode); sim.setLevel(level);
  const ids = how.map((_, i) => { sim.addPlayer(`f${i}`, `F${i}`); return `f${i}`; });
  const brains = how.map((h) => { const b = newBrain(rng); b.kind = (HEARTS as Record<string, number>)[h.plays] ?? 0.5; return b; });
  let result: MatchResult | undefined;
  sim.onResult = (r) => { result = r; };
  sim.startMatch();
  /** How many people still walk when the last stretch begins. */
  let left = -1;
  let seconds = 0;
  for (; !result && seconds < 2400; seconds += DT) {
    ids.forEach((id, i) => {
      const p = s.players.get(id)!, trick = TRICKS[how[i].plays], b = brains[i];
      if (s.phase !== "playing") return sim.apply(id, IDLE, DT);
      if (trick && p.alive) return sim.apply(id, trick(sim, p), DT);
      const B = content.bots[how[i].skill] ?? Object.values(content.bots)[0];
      if ((b.wait -= DT) <= 0) { b.wait = B.reaction * (0.7 + rng() * 0.6); think(sim, id, p, b, B.skill); }
      sim.apply(id, { mx: b.mx, my: b.my, a: b.a, b: b.b, c: b.c }, DT);
      b.a = b.hold && b.a; b.b = b.c = false;
    });
    sim.tick(DT);
    if (left < 0 && sim.last) left = sim.up().length;
  }
  return { sim, warned, left, result, ids, seconds: result?.seconds ?? seconds, outs, seen, places: ids.map((id) => result?.players.find((p) => p.id === id)?.place ?? 0) };
}

/** Simulated matches for `npm run arena walk <mode>`. */
export default defineArena<Content>({
  traits: (content) => ({ plays: [...Object.keys(HEARTS), ...Object.keys(TRICKS)], skill: Object.keys(content.bots) }),
  balanced: [],
  mode: "dash", players: 8,
  levels: (content) => Object.keys(content.levels),
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings);
    content.modes[mode].countdown = 0;
    const r = playMatch(content, mode, level, seed, fighters.map((f) => ({ plays: f.plays, skill: f.skill })));
    return { place: r.places, seconds: r.seconds, stats: r.ids.map((id) => ({ metres: r.sim.state.players.get(id)!.kos, falls: r.sim.state.players.get(id)!.falls })) };
  },
});

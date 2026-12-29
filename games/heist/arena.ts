import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { botThink } from "./bots.ts";
import type { Spot } from "./place.ts";
import { IDLE, type Command, type Player } from "./schema.ts";
import { HeistSim } from "./sim.ts";
import type { Content } from "./spec.ts";

const DT = 1 / 60;
interface Memory { t: number; mx: number; my: number; on: boolean }
const walk = (s: HeistSim, p: Player, to: Spot, m: Memory): Command => { const d = s.ground.head(s.ground.way(to, true), p); m.on = !m.on; return { ...IDLE, mx: d.x, my: d.y }; };
const home = (s: HeistSim, p: Player) => s.ground.dock(p.team - 1);
/** Holding Pull takes a seat. Tapping alternately cancels it every other tick. */
const pulling = (p: Player): boolean => !p.seat && p.can === "pull";
/** Ways to play without thinking, or with one idea only. None of these should beat a crew that does everything. */
export const TRICKS: Record<string, (s: HeistSim, p: Player, m: Memory, rng: () => number, id: string) => Command> = {
  /** Never touches the controls. */
  still: () => IDLE,
  /** Walks anywhere and presses anything. */
  random: (_s, _p, m, rng) => { if ((m.t -= DT) <= 0) { m.t = 0.4; const a = rng() * 7; m.mx = Math.cos(a); m.my = Math.sin(a); } return { mx: m.mx, my: m.my, a: rng() < 0.1, b: rng() < 0.05, c: rng() < 0.02 }; },
  /** Waits next to the car for the alarm, takes a seat at once, and kicks everybody who comes close. */
  camper: (s, p, m) => {
    if (pulling(p)) return { ...IDLE, a: true };
    const to = home(s, p), c = walk(s, p, to, m);
    if (Math.hypot(to.x - p.x, to.y - p.y) < 0.7) c.mx = c.my = 0;
    return { ...c, a: p.seat ? s.stage === "alarm" : m.on && p.can === "sit", b: m.on && p.seat > 0 };
  },
  /** Only takes from the cars of others, and then takes a seat. */
  thief: (s, p, m) => {
    if (pulling(p)) return { ...IDLE, a: true };
    const cars = [...s.state.cars].map((c, i) => ({ c, i })).filter(({ c, i }) => i !== p.team - 1 && c.things > 0 && c.beep < 2), to = p.hold || s.stage !== "quiet" || !cars.length ? home(s, p) : s.ground.dock(cars[0].i), c = walk(s, p, to, m);
    if (Math.hypot(to.x - p.x, to.y - p.y) < 0.7) c.mx = c.my = 0;
    return { ...c, a: m.on && !p.busy && !p.seat && ["steal", "sit"].includes(p.can), b: m.on && p.seat > 0 };
  },
  /** Only carries small things, alone, until the end, and hopes for the bumper. */
  small: (s, p, m) => {
    if (p.hold) return { ...walk(s, p, home(s, p), m), a: m.on && (p.can === "unlock" || (p.can === "drop" && s.isBig(s.state.loot.get(p.hold)!))) };
    const far = s.ground.way(p, true), l = [...s.state.loot.values()].filter((x) => x.state === 0 && !s.isBig(x)).sort((a, b) => s.ground.steps(far, a) - s.ground.steps(far, b))[0], c = walk(s, p, l ?? home(s, p), m);
    return { ...c, a: m.on && !p.busy && ["grab", "open", "unlock", "wriggle"].includes(p.can) };
  },
  /** Runs into everybody. */
  bully: (s, p, m) => {
    if (pulling(p)) return { ...IDLE, a: true };
    const q = s.people().map(([, x]) => x).filter((x) => x.team !== p.team).sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0], c = walk(s, p, s.state.clock < 12 && s.stage === "alarm" ? home(s, p) : q ?? p, m);
    return { ...c, a: m.on && !p.busy && ["sit", "wriggle"].includes(p.can), b: m.on };
  },
};

/** One whole match. `plays` says for everybody how: "clever" is a normal bot. With `crew`, everybody in the crew of the first one plays like that one. */
export function playMatch(content: Content, mode: string, level: string, seed: number, plays: string[], each?: (sim: HeistSim) => void, crew = false) {
  let result: MatchResult | null = null;
  const rng = rngFrom(seed + 77), sim = new HeistSim({ content, rng: rngFrom(seed) }), memory = plays.map((): Memory => ({ t: 0, mx: 0, my: 0, on: false }));
  sim.setMode(mode); sim.setLevel(level); sim.toLobby();
  const ids = plays.map((_, i) => `p${i}`);
  // They count as people, so the sim leaves the thinking to this file.
  ids.forEach((id, i) => { sim.addPlayer(id, `P${i}`); });
  sim.onResult = (r) => { result = r; };
  sim.startMatch();
  let t = 0;
  for (; !result && t < 60 * 60 * 15; t++) {
    ids.forEach((id, i) => {
      const p = sim.state.players.get(id)!, how = crew && p.team === sim.state.players.get(ids[0])!.team ? plays[0] : plays[i];
      sim.apply(id, !sim.running ? IDLE : how === "clever" ? botThink(sim, id, p, sim.meta.get(id)!.brain, DT) : TRICKS[how](sim, p, memory[i], rng, id), DT);
    });
    sim.tick(DT);
    each?.(sim);
  }
  const r = result as MatchResult | null;
  return { sim, result: r, seconds: t / 60, places: ids.map((id) => r?.players.find((p) => p.id === id)?.place ?? 0), scores: ids.map((id) => r?.players.find((p) => p.id === id)?.score ?? 0) };
}

/** Simulated matches for `npm run arena heist job`. */
export default defineArena<Content>({
  traits: () => ({ plays: ["clever", ...Object.keys(TRICKS)] }),
  balanced: [],
  mode: "job", players: 6,
  play(settings, { fighters, level, mode, seed }) {
    const content = structuredClone(settings);
    content.modes[mode].countdown = 0;
    const r = playMatch(content, mode, level, seed, fighters.map((f) => f.plays));
    return { place: r.places, seconds: r.seconds, stats: r.scores.map((money) => ({ money })) };
  },
});

import { defineArena } from "../../core/arena/arena.ts";
import { rngFrom } from "../../core/shared/random.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { botThink } from "./bots.ts";
import { IDLE, type Command, type Player } from "./schema.ts";
import { TruckSim } from "./sim.ts";
import type { Content } from "./spec.ts";

const DT = 1 / 60;
/** Changes what a bot has in mind, or what its hands do. */
interface Trick { mind?(s: TruckSim, id: string, p: Player): void; hands?(s: TruckSim, id: string, p: Player, c: Command): Command }
const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
const fetch = (s: TruckSim, id: string, p: Player, score: (k: string) => number) => {
  if (p.trailer) return;
  const b = s.meta.get(id)!.brain, best = [...s.state.trailers].filter(([, t]) => !t.by).map(([k]) => k).sort((x, y) => score(x) - score(y))[0];
  if (best) { b.goal = "fetch"; b.want = best; b.next = 1; }
};
/** Ways to play with one idea only. None of these should beat somebody who thinks. */
export const TRICKS: Record<string, Trick> = {
  /** Never touches the controls. */
  still: { hands: () => IDLE },
  /** Always the load that is closest. */
  nearest: { mind: (s, id, p) => fetch(s, id, p, (k) => far(s.state.trailers.get(k)!, p)) },
  /** Always what goes the shortest way. */
  shortest: { mind: (s, id, p) => fetch(s, id, p, (k) => { const t = s.state.trailers.get(k)!; return s.country.between(t.home, t.to) + far(t, p) * 0.3; }) },
  /** Always what pays most. */
  richest: { mind: (s, id, p) => fetch(s, id, p, (k) => -s.state.trailers.get(k)!.pay) },
  /** Only takes from others: whoever is close and still has a good part of the way in front of them. */
  thief: { mind: (s, id, p) => {
    if (p.trailer) return;
    const b = s.meta.get(id)!.brain, left = (o: Player) => { const d = s.country.depots[s.trailerOf(o)!.to]; return Math.hypot(d.x - o.x, d.y - o.y); };
    const q = s.people().filter(([k, o]) => k !== id && o.trailer).sort((x, y) => far(x[1], p) + (left(x[1]) < 130 ? 500 : 0) - far(y[1], p) - (left(y[1]) < 130 ? 500 : 0))[0];
    if (q) { b.goal = "chase"; b.want = q[0]; b.next = 1; }
  } },
  /** Takes what comes by, and fetches a load of its own when nobody does. */
  robber: { mind: (s, id, p) => {
    if (p.trailer) return;
    const b = s.meta.get(id)!.brain, q = s.people().filter(([k, o]) => { const t = s.trailerOf(o); return k !== id && t && o.safe < 3 && far(o, p) < 120 && far(s.country.depots[t.to], o) > 100; }).sort((x, y) => far(x[1], p) - far(y[1], p))[0];
    if (q) { b.goal = "chase"; b.want = q[0]; b.next = 1; } else if (b.goal === "chase") b.next = 0;
  } },
  /** Never takes anything from anybody. */
  honest: { mind: (s, id, p) => { if (!p.trailer && s.meta.get(id)!.brain.goal === "chase") fetch(s, id, p, (k) => { const t = s.state.trailers.get(k)!; return -t.pay / (12 + far(t, p) / 8 + s.country.between(t.home, t.to) / 19); }); } },
  /** Full speed, always. */
  nobrake: { hands: (_s, _id, p, c) => (p.v > 0.3 && c.gas <= 0 ? { ...c, gas: p.tow && p.dock >= 0 ? c.gas : 1 } : c) },
  /** Leaves everything in the yard, and never parks. */
  dumper: { hands: (_s, _id, p, c) => ({ ...c, hook: p.can === "dump" || c.hook }) },
  /** Hoots all the time. */
  hooter: { hands: (s, _id, _p, c) => ({ ...c, honk: s.now % 0.2 < 0.1 }) },
};

/** One whole match. `plays` says for everybody how: the name of a bot level, or of a trick, which plays with the hands of a normal bot. */
export function playMatch(content: Content, mode: string, seed: number, plays: string[], each?: (sim: TruckSim) => void) {
  let result: MatchResult | null = null;
  const sim = new TruckSim({ content, rng: rngFrom(seed) });
  sim.setMode(mode); sim.toLobby();
  const ids = plays.map((_, i) => `p${i}`);
  // They count as people, so the sim leaves the thinking to this file.
  ids.forEach((id, i) => { sim.addPlayer(id, `P${i}`); });
  sim.onResult = (r) => { result = r; };
  sim.startMatch();
  let t = 0;
  for (; !result && t < 60 * 60 * 15; t++) {
    ids.forEach((id, i) => {
      const p = sim.state.players.get(id)!, how = TRICKS[plays[i]];
      if (!sim.frozen) how?.mind?.(sim, id, p);
      sim.setBotLevel(how ? "medium" : plays[i]);
      const c = botThink(sim, id, p, sim.meta.get(id)!.brain, DT);
      sim.apply(id, how?.hands && !sim.frozen ? how.hands(sim, id, p, c) : c, DT);
    });
    sim.tick(DT);
    each?.(sim);
  }
  const r = result as MatchResult | null, of = (id: string) => sim.state.players.get(id)!;
  return { sim, result: r, seconds: t / 60, places: ids.map((id) => r?.players.find((p) => p.id === id)?.place ?? 0), money: ids.map((id) => of(id).kos), stats: ids.map((id) => ({ money: of(id).kos, loads: of(id).loads, perfect: of(id).perfects, stolen: of(id).stolen })) };
}

/** Simulated matches for `npm run arena truck mode=evening`. */
export default defineArena<Content>({
  traits: () => ({ plays: ["medium", "easy", "hard", ...Object.keys(TRICKS)] }),
  balanced: [],
  mode: "evening", players: 6,
  play(settings, { fighters, mode, seed }) {
    const content = structuredClone(settings);
    content.modes[mode].countdown = 0;
    const r = playMatch(content, mode, seed, fighters.map((f) => f.plays));
    return { place: r.places, seconds: r.seconds, stats: r.stats };
  },
});

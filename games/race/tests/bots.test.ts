import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { Brain } from "../bots.ts";
import { defaultContent } from "../library.ts";
import { RaceSim } from "../sim.ts";
import type { BotDef } from "../spec.ts";

/** How much longer than a perfect driver the best of five takes for a race, and how far from that a track may be. */
const BEHIND: Record<string, [much: number, slack: number]> = { easy: [0.184, 0.03], medium: [0.041, 0.012], hard: [0.025, 0.014] };
const PERFECT: Partial<BotDef> = { pace: 1, straight: 1, late: 1, drift: 1, precise: 1, boost: 1, react: 0.2, slips: 0, spread: 0, snake: 1 };
const DT = 1 / 60;

/** Which way a driver always goes: past the arrows of a surge, or a shortcut by its number. */
interface Way { cut: number; surge: boolean }
/** One race. The time of the winner, how often the first car fell, and in how many laps it took a shortcut. */
function race(level: string, skill: Partial<BotDef>, seed: number, way?: Way): { time: number; falls: number; cuts: number; laps: number } {
  const content = defaultContent(), alone = !!way; Object.assign(content.modes.quick, { countdown: 0, races: 1, items: !alone }); Object.assign(content.bots.hard, skill); if (alone) content.levels[level].bots = 1;
  const sim = new RaceSim({ content, rng: rngFrom(seed), emit: () => {} }), s = sim.state;
  sim.toLobby(); sim.setMode("quick"); sim.setLevel(level); sim.setBots(alone ? 1 : 5); sim.setBotLevel("hard");
  const [id, p] = [...s.players][0]; if (alone) sim.setClass(id, "comet"); sim.startMatch();
  const brains = (sim as unknown as { meta: Map<string, { brain: Brain | null }> }).meta; let cuts = 0, was = 0, time = 0;
  for (let t = 0; t < 400 && !time; t += DT) {
    const b = brains.get(id)?.brain; if (way && b && b.cutLap >= 0 && !p.path) { b.cut = way.cut; b.surge = way.surge; }
    sim.tick(DT); if (p.path && !was) cuts++; was = p.path;
    for (const q of s.players.values()) if (q.time && (!time || q.time < time)) time = q.time;
  }
  expect(time, `${level}: nobody ever came in`).toBeGreaterThan(0);
  return { time, falls: p.falls, cuts, laps: s.laps };
}
const over = (n: number, f: (seed: number) => number): number => { let sum = 0; for (let i = 0; i < n; i++) sum += f(100 + i); return sum / n; };

test("snaking pays off: a perfect driver who does it is faster on a track with long straights", () => {
  const way = { cut: 0, surge: false }, time = (snake: number) => over(5, (seed) => race("bath", { ...PERFECT, snake }, seed, way).time);
  expect(time(1)).toBeLessThan(time(0) * 0.99);
}, 60000);

describe("every level of the computer players is equally hard on every track", () => {
  // A new track joins by itself. Is it out of line? Then change its `bots` in library.ts: one percent more is about one percent faster.
  test.each(Object.keys(defaultContent().levels))("%s", (level) => {
    const bots = defaultContent().bots, ways: Way[] = [{ cut: 0, surge: false }, { cut: 0, surge: true }], sim = new RaceSim({ content: defaultContent(), rng: rngFrom(1), emit: () => {} });
    sim.toLobby(); sim.setMode("quick"); sim.setLevel(level); sim.startMatch(); sim.track.cuts.forEach((_, i) => ways.push({ cut: i + 1, surge: false }));
    let best = Infinity;
    // Snaking is faster on most tracks, but not on all of them.
    for (const snake of [0, 1]) for (const way of ways) {
      const runs = Array.from({ length: 4 }, (_, i) => race(level, { ...PERFECT, snake }, 100 + i, way)); best = Math.min(best, runs.reduce((a, r) => a + r.time, 0) / runs.length);
      if (!way.cut) continue;
      const laps = runs.reduce((a, r) => a + r.laps, 0), took = runs.reduce((a, r) => a + r.cuts, 0), falls = runs.reduce((a, r) => a + r.falls, 0);
      expect(took / laps, `shortcut ${way.cut} of ${level}: a bot that wants to take it gets into it`).toBeGreaterThan(0.5);
      expect(falls / Math.max(1, took), `shortcut ${way.cut} of ${level}: a bot does not fall off it`).toBeLessThan(0.25);
    }
    expect(Object.keys(bots).sort(), "every level needs a target").toEqual(Object.keys(BEHIND).sort());
    for (const [id, [much, slack]] of Object.entries(BEHIND)) {
      const behind = over(12, (seed) => race(level, bots[id], seed).time) / best - 1;
      expect(Math.abs(behind - much), `the best ${id} bot is ${(behind * 100).toFixed(1)}% behind a perfect driver on ${level}, and should be ${(much * 100).toFixed(1)}%`).toBeLessThan(slack);
    }
  }, 180000);
});

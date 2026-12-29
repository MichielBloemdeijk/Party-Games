import { describe, expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { RaceSim } from "../sim.ts";
import type { BotDef } from "../spec.ts";

/** How much longer than a perfect driver every level takes for a lap, and how far from that a track may be. */
const BEHIND: Record<string, [much: number, slack: number]> = { easy: [0.2, 0.03], medium: [0.05, 0.015], hard: [0.02, 0.015] };
const PERFECT: Partial<BotDef> = { pace: 1, straight: 1, late: 1, drift: 1, precise: 1, boost: 1, react: 0.2, slips: 0, spread: 0 };
const DT = 1 / 60, RACES = 8;

/** The average best lap of one bot alone on the road, without items. */
function lap(level: string, skill: Partial<BotDef>): number {
  let sum = 0;
  for (let seed = 0; seed < RACES; seed++) {
    const content = defaultContent(); Object.assign(content.modes.quick, { countdown: 0, races: 1, items: false }); Object.assign(content.bots.hard, skill);
    const sim = new RaceSim({ content, rng: rngFrom(100 + seed), emit: () => {} }), s = sim.state;
    sim.toLobby(); sim.setMode("quick"); sim.setLevel(level); sim.setBots(1); sim.setBotLevel("hard");
    const [id, p] = [...s.players][0]; sim.setClass(id, "comet"); sim.startMatch();
    for (let t = 0; t < 400 && !p.time; t += DT) sim.tick(DT);
    expect(p.time, `${level}: the bot never came in`).toBeGreaterThan(0);
    sum += p.best;
  }
  return sum / RACES;
}

describe("every level of the computer players is equally hard on every track", () => {
  // A new track joins by itself. Is it out of line? Then `pace` and `drift` cost time in corners, and `straight` everywhere.
  test.each(Object.keys(defaultContent().levels))("%s", (level) => {
    const best = lap(level, PERFECT), bots = defaultContent().bots;
    expect(Object.keys(bots).sort(), "every level needs a target").toEqual(Object.keys(BEHIND).sort());
    for (const [id, [much, slack]] of Object.entries(BEHIND)) {
      const behind = lap(level, bots[id]) / best - 1;
      expect(Math.abs(behind - much), `${id} is ${(behind * 100).toFixed(1)}% behind a perfect driver on ${level}, and should be ${Math.round(much * 100)}%`).toBeLessThan(slack);
    }
  }, 180000);
});

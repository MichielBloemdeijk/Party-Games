import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { COURSES } from "../courses/index.ts";
import { defaultContent } from "../library.ts";
import { STAGE } from "../schema.ts";
import { GolfSim } from "../sim.ts";
import { holesIn, levelNow } from "../tour.ts";

const courseOf = (id: string) => Object.keys(COURSES).find((c) => id in COURSES[c].holes)!;
const play = (mode: string, level: string, seed: number, bots = 4) => {
  const content = defaultContent(); for (const m of Object.values(content.modes)) m.countdown = 0;
  const sim = new GolfSim({ content, rng: rngFrom(seed) }); sim.setBots(bots); sim.toLobby(); sim.setMode(mode); sim.setLevel(level); return sim;
};
describe("a long match", () => {
  it.each(Object.keys(COURSES))("plays every hole of %s once, in order", (level) => {
    const sim = play("tour", level, 1), all = Object.keys(COURSES[level].holes); sim.startMatch();
    expect(sim.state.course.split(",")).toEqual(all); expect(holesIn(sim.content, sim.state)).toBe(all.length); expect(all.length).toBeGreaterThan(3);
  });
  it("goes everywhere, never twice to the same hole, and keeps the look of each course", () => {
    for (let seed = 1; seed < 9; seed++) {
      const sim = play("tour", "everywhere", seed); sim.startMatch(); const holes = sim.state.course.split(","), from = holes.map(courseOf);
      expect(new Set(holes).size).toBe(9); expect(new Set(from.slice(0, 7)).size).toBe(7);
      holes.forEach((_, n) => expect(levelNow(sim.content, sim.state, n)).toBe(sim.content.levels[from[n]]));
    }
  });
  it("also mixes three holes for Rush, and the next match has other ones", () => {
    const sim = play("rush", "everywhere", 3); sim.startMatch(); const one = sim.state.course.split(",");
    expect(new Set(one.map(courseOf)).size).toBe(3);
    while (sim.state.phase !== "results") sim.tick(1 / 60);
    sim.toLobby(); sim.startMatch(); expect(sim.state.course.split(",").filter((id) => one.includes(id))).toEqual([]);
  }, 30_000);
  it("ends after the last hole, which counts triple", () => {
    const sim = play("tour", "everywhere", 5); let most = 0, holes = 0, stage = -1, seconds = 0; sim.startMatch();
    for (; sim.state.phase !== "results" && seconds < 900; seconds += 1 / 60) {
      sim.tick(1 / 60); if (sim.state.stage === STAGE.over && stage !== STAGE.over) { holes++; most = Math.max(...[...sim.state.players.values()].map((p) => p.got)); if (holes < 9) expect(most).toBeLessThanOrEqual(12); } stage = sim.state.stage;
    }
    expect(holes).toBe(9); expect(most).toBe(36); expect(seconds).toBeLessThan(600);
  }, 30_000);
});

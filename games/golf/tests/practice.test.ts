import { describe, expect, it } from "vitest";
import { defaultContent } from "../library.ts";
import { lessonOf } from "../practice.ts";
import { IDLE } from "../schema.ts";
import { GolfSim } from "../sim.ts";

const content = defaultContent(), DT = 1 / 60;
const live = (level: string) => { const sim = new GolfSim({ content, rng: () => 0.5 }); sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.setLevel(level); sim.startMatch(); return sim; };

describe("practice of golf", () => {
  it.each(Object.keys(content.levels))("%s: the cup is in sight, and one putt straight at it is enough", (level) => {
    const match = live(level), before = JSON.stringify(match.state.toJSON()), lesson = lessonOf(match.state, content, "ann", () => {}), p = lesson.sim.state.players.get("ann")!, { cup } = lesson.sim.hole;
    expect(p.alive && p.inGame).toBe(true); const d = Math.hypot(cup.x - p.x, cup.y - p.y); expect(d).toBeGreaterThan(3); expect(d).toBeLessThan(11);
    for (let i = 0; i < 30; i++) lesson.step(IDLE, DT);
    lesson.step({ aim: Math.atan2(cup.y - p.y, cup.x - p.x), power: 0.25 + d / 45, hit: true }, DT);
    for (let i = 0; i < 180 && !lesson.got; i++) lesson.step(IDLE, DT);
    expect(lesson.got).toBe(true);
    // Then it begins again, and the others play too.
    for (let i = 0; i < 60 * 12; i++) lesson.step(IDLE, DT);
    expect(lesson.tries).toBeGreaterThan(0); expect([...lesson.sim.state.players.values()].some((q) => q.bot && q.shots > 0)).toBe(true);
    expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it.each(Object.keys(content.levels))("%s: whoever does nothing never gets it", (level) => {
    const lesson = lessonOf(live(level).state, content, "ann", () => {}); for (let i = 0; i < 60 * 40; i++) lesson.step(IDLE, DT); expect(lesson.got).toBe(false);
  });
});

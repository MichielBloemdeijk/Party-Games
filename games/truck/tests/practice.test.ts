import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { defaultContent } from "../library.ts";
import { lessonOf, stepOf } from "../practice.ts";
import { IDLE } from "../schema.ts";
import { TruckSim } from "../sim.ts";
import { driver } from "./driver.ts";

const content = defaultContent(), DT = 1 / 60;
function live(mode = "evening", seed = 0.5) {
  const sim = new TruckSim({ content, rng: () => seed });
  sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setMode(mode); sim.startMatch();
  return sim;
}

describe("practice of Mind the Giraffe", () => {
  it("a giraffe waits right behind you, and a yard is close", () => {
    const { sim } = lessonOf(live().state, content, "ann", () => {}), p = sim.state.players.get("ann")!;
    for (let i = 0; i < 3; i++) sim.tick(DT);
    expect(p.can).toBe("hitch"); expect(stepOf(sim, "ann", false)).toBe("hitch");
    expect(content.loads[sim.state.trailers.get(p.what)!.kind].trick).toBe("sleeps");
    expect(sim.country.guide(p.x, p.y, p.dir, sim.yard, 1).left).toBeLessThan(75);
  });
  it("nobody moves until you parked, and whoever does nothing never gets it", () => {
    const lesson = lessonOf(live().state, content, "ann", () => {}), at = () => [...lesson.sim.state.players].map(([, p]) => [p.x, p.y].map(Math.round)), was = at();
    for (let t = 0; t < 40; t += DT) lesson.step(IDLE, DT);
    expect(at()).toEqual(was); expect(lesson.got).toBe(false);
  });
  it("whoever steps on it too soon stays with the giraffe, and can still take it", () => {
    const lesson = lessonOf(live().state, content, "ann", () => {}), p = lesson.sim.state.players.get("ann")!, was = { x: p.x, y: p.y };
    for (let i = 0; i < 60 * 8; i++) lesson.step({ ...IDLE, gas: i % 200 < 150 ? 1 : -1, steer: 1, boost: true }, DT);
    expect(Math.hypot(p.x - was.x, p.y - was.y)).toBeLessThan(0.5); expect(stepOf(lesson.sim, "ann", false)).toBe("first");
    lesson.step({ ...IDLE, hook: true }, DT); expect(p.trailer).not.toBe("");
    for (let i = 0; i < 60; i++) lesson.step({ ...IDLE, gas: 1 }, DT);
    expect(Math.hypot(p.x - was.x, p.y - was.y)).toBeGreaterThan(2);
  });
  it.each(Object.keys(content.modes).filter((m) => content.modes[m].winBy !== "none"))("%s: somebody who follows the arrows gets it soon, then the others drive too, and the match notices nothing", (mode) => {
    const match = live(mode), before = JSON.stringify(match.state.toJSON()), lesson = lessonOf(match.state, content, "ann", () => {}), { sim } = lesson, go = driver(sim.country, sim.yard), p = sim.state.players.get("ann")!;
    let t = 0;
    for (; t < 50 && !lesson.got; t += DT) lesson.step(t < LOOK ? IDLE : p.trailer ? go(p) : { ...IDLE, hook: Math.floor(t * 4) % 2 === 0 }, DT);
    expect(lesson.got).toBe(true); expect(t).toBeLessThan(38);
    // Somebody with a load comes past at once, and lets you take it.
    const prey = [...sim.state.players].find(([, q]) => q.trailer === "prey")!; expect(prey).toBeTruthy(); expect(prey[1].safe).toBe(0); expect(Math.hypot(prey[1].x - p.x, prey[1].y - p.y)).toBeLessThan(120);
    const bot = prey[1], was = { x: bot.x, y: bot.y };
    for (let i = 0; i < 60 * 12; i++) lesson.step(IDLE, DT);
    expect(Math.hypot(bot.x - was.x, bot.y - was.y)).toBeGreaterThan(10);
    expect(sim.state.phase).toBe("playing"); expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it("a load that is only dumped does not count, and you get another one", () => {
    const lesson = lessonOf(live().state, content, "ann", () => {}), p = () => lesson.sim.state.players.get("ann")!;
    lesson.step(IDLE, DT); lesson.step(IDLE, DT); lesson.step({ ...IDLE, hook: true }, DT); expect(p().trailer).not.toBe("");
    lesson.sim.jobs.deliver("ann", p(), null); expect(p().trailer).toBe("");
    for (let i = 0; i < 100; i++) lesson.step(IDLE, DT);
    expect(lesson.got).toBe(false); expect(lesson.tries).toBe(1); expect(p().can).toBe("hitch");
  });
});

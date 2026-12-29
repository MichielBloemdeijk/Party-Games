import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import def from "../game.ts";
import { defaultContent } from "../library.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type Command } from "../schema.ts";
import { RaceSim } from "../sim.ts";
import { ahead, spot, turn } from "../track.ts";

const content = defaultContent(), DT = 1 / 60;
function live(level = "harbour", mode = "grandprix", cls = "comet") {
  const sim = new RaceSim({ content, rng: () => 0.5 });
  sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setProfile("ann", { cls }); sim.setMode(mode); sim.setLevel(level); sim.startMatch();
  return sim;
}
const me = (s: PracticeSim) => s.state.players.get("ann")!;
const others = (s: PracticeSim) => [...s.state.players].filter(([id]) => id !== "ann").map(([, p]) => p);
/** Nobody touches anything: the page still says gas, and has the steering help. */
const NOBODY: Command = { ...IDLE, gas: true, help: true };
/** Somebody who does what the line on the screen says: looks at the road a little ahead, steers there, and holds drift in the corner. */
function pupil(s: PracticeSim): Command {
  const p = me(s), v = Math.hypot(p.vx, p.vy), w = spot(s.track.paths[0], p.s + 8 + v * 0.3), off = turn(Math.atan2(w.y - p.y, w.x - p.x) - Math.atan2(p.vy, p.vx)), steer = Math.abs(off) < 0.03 ? 0 : Math.max(-1, Math.min(1, off * 3.5));
  if (s.step === 1) { const near = ahead(s.track, p.s, s.corner.s) < 10 && s.beyond < -2; return { ...NOBODY, drift: near, steer: near ? steer : 0 }; }
  return { ...NOBODY, boost: true };
}

describe("practice of Whoosh", () => {
  it.each(Object.keys(content.levels))("%s: a corner right in front of you, and you can look first", (level) => {
    const lesson = lessonOf(live(level).state, content, "ann", () => {}), { sim } = lesson, p = me(sim), to = ahead(sim.track, p.s, sim.corner.s), at = [p.x, p.y], them = others(sim).map((q) => [q.x, q.y]);
    expect(sim.state.track).toBe(level);
    expect(to).toBeGreaterThan(40); expect(to).toBeLessThan(110);
    for (let t = 0; t < LOOK - 0.1; t += DT) lesson.step(NOBODY, DT);
    expect([p.x, p.y]).toEqual(at); expect(others(sim).map((q) => [q.x, q.y])).toEqual(them);
  });
  it.each(Object.keys(content.levels))("%s: whoever does nothing never gets it, and comes past the corner again and again", (level) => {
    const lesson = lessonOf(live(level).state, content, "ann", () => {});
    for (let t = 0; t < 60; t += DT) lesson.step(NOBODY, DT);
    expect(lesson.got).toBe(false); expect(lesson.tries).toBeGreaterThan(3); expect(lesson.sim.step).toBe(1);
  });
  it.each(Object.keys(content.levels).flatMap((level) => Object.keys(content.classes).map((cls) => [level, cls])))("%s in a %s: whoever drifts, boosts and overtakes gets it soon, and then the others race too", (level, cls) => {
    const match = live(level, "grandprix", cls), before = JSON.stringify(match.state.toJSON()), lesson = lessonOf(match.state, content, "ann", () => {});
    let t = 0;
    for (; t < 40 && !lesson.got; t += DT) lesson.step(pupil(lesson.sim), DT);
    expect(lesson.got).toBe(true); expect(t).toBeLessThan(20);
    for (let i = 0; i < 60 * 6; i++) lesson.step(NOBODY, DT);
    expect(Math.max(...others(lesson.sim).map((q) => Math.hypot(q.vx, q.vy)))).toBeGreaterThan(30);
    // The match itself noticed nothing.
    expect(JSON.stringify(match.state.toJSON())).toBe(before);
  });
  it("is not there for free driving, and is the same for all other modes", () => {
    const kinds = Object.entries(content.modes).map(([id, m]) => [id, def.practice!.kind(m as never, id)]);
    expect(kinds.filter(([, k]) => !k)).toEqual([["free", ""]]);
    expect(new Set(kinds.map(([, k]) => k)).size).toBe(2);
  });
});

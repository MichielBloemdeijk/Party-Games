import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { HeistSim } from "../sim.ts";

const DT = 1 / 60, LEVELS = Object.keys(defaultContent().levels);
function live({ level = LEVELS[0], people = 6, mode = "evening", seed = 3, change = (_: ReturnType<typeof defaultContent>) => {} } = {}) {
  const content = defaultContent(); change(content);
  const sim = new HeistSim({ content, rng: rngFrom(seed) });
  sim.toLobby(); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.setMode(mode); sim.setLevel(level); sim.setBots(people - 2); sim.startMatch();
  return { content, sim };
}
const begin = (m: ReturnType<typeof live>, show: (f: Fx) => void = () => {}) => lessonOf(m.sim.state, m.content, "ann", show);
/** Somebody who does what the balloon says. */
function follow(s: PracticeSim, n: number): Command {
  const p = s.you, to = s.todo;
  if (!to) return IDLE;
  if (to.near) return { ...IDLE, a: n % 2 === 0 };
  const x = to.x - p.x, y = to.y - p.y, d = Math.hypot(x, y) || 1;
  return { ...IDLE, mx: x / d, my: y / d };
}
const seats = (s: PracticeSim) => [...s.state.players.values()].filter((p) => p.seat).length;

describe("practice of Two Seats", () => {
  it.each(LEVELS.flatMap((level) => [2, 4, 6, 9, 12].map((people): [string, number] => [level, people])))("%s with %i people: the loot in reach and your own car close by, whoever does it gets it soon", (level, people) => {
    for (const seed of [1, 2, 3]) {
      const m = live({ level, people, seed }), before = JSON.stringify(m.sim.state.toJSON()), lesson = begin(m), { sim } = lesson, p = sim.you, real = m.sim.state.players.get("ann")!, car = m.sim.ground.place.cars[real.team - 1], seen: string[] = [];
      expect(p.team).toBe(real.team); expect(sim.state.place).toBe(m.sim.state.place);
      expect([...sim.state.players.values()].every((q) => q.team === real.team)).toBe(true);
      // One seat too few, as in the match.
      expect(sim.state.players.size).toBe(sim.state.cars[real.team - 1].seats + 1);
      expect([...sim.state.cars].map((c) => c.seats)).toEqual([...m.sim.state.cars].map((c) => c.seats));
      expect(sim.todo).toMatchObject({ what: "grab", near: true });
      expect(Math.hypot(car.x - p.x, car.y - p.y)).toBeLessThan(10.5);
      let t = 0;
      for (let n = 0; t < 20 && !lesson.got; t += DT, n++) { const w = sim.todo?.what; if (w && w !== seen.at(-1)) seen.push(w); lesson.step(t < LOOK ? IDLE : follow(sim, n), DT); }
      expect(seen).toEqual(["grab", "carry", "seat"]);
      expect(lesson.got).toBe(true); expect(t - LOOK).toBeLessThan(8);
      // The car leaves with you in it and somebody behind, and then it begins again.
      let gone = false, left = 0;
      for (let n = 0; n < 60 * 8 && !lesson.tries; n++) { lesson.step(IDLE, DT); if (sim.stage === "chase") { gone = true; left = [...sim.state.players.values()].filter((q) => q.left).length; } }
      expect(gone).toBe(true); expect(left).toBe(1); expect(p.seat).toBe(0);
      expect(lesson.tries).toBe(1); expect(sim.todo?.what).toBe("grab");
      expect(JSON.stringify(m.sim.state.toJSON())).toBe(before);
    }
  });
  it("lets you look first, and never does it for you", () => {
    const lesson = begin(live()), { sim } = lesson, now = () => [...sim.state.players.values()].map((p) => [p.x, p.y, p.aim, p.hold, p.seat]), at = now();
    for (let t = 0; t < 90; t += DT) lesson.step(IDLE, DT);
    expect(now()).toEqual(at);
    expect([lesson.got, lesson.tries, sim.stage]).toEqual([false, 0, "quiet"]);
  });
  it("only counts when you brought it, and a seat stays free until you take it", () => {
    const lesson = begin(live()), { sim } = lesson;
    // Somebody else did all of the work.
    sim.stow(sim.you.team - 1, [...sim.state.loot.keys()][0]);
    for (let t = 0; t < 30; t += DT) lesson.step(IDLE, DT);
    expect(sim.stage).toBe("alarm"); expect(seats(sim)).toBe(sim.state.cars[sim.you.team - 1].seats - 1);
    for (let n = 0; n < 600 && !sim.you.seat; n++) lesson.step(follow(sim, n), DT);
    expect(sim.you.seat).toBe(sim.you.team); lesson.step(IDLE, DT); expect(lesson.got).toBe(false);
  });
  it("is a race for the last seat when you know how it works", () => {
    const lesson = begin(live()), { sim } = lesson;
    for (let n = 0, t = 0; t < 40 && !(lesson.tries && sim.stage === "alarm"); t += DT, n++) lesson.step(follow(sim, n), DT);
    expect([lesson.got, lesson.tries]).toEqual([true, 1]);
    for (let t = 0; t < 7; t += DT) lesson.step(IDLE, DT);
    expect(sim.you.seat).toBe(0); expect(sim.todo?.what).toBe("pull");
    for (let n = 0; n < 60 * 5 && !sim.you.seat; n++) lesson.step(follow(sim, n), DT);
    expect(sim.you.seat).toBe(sim.you.team);
  });
});

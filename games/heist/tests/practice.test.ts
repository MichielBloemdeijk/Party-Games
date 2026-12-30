import { describe, expect, it } from "vitest";
import { LOOK } from "../../../core/shared/practice.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { canOpen } from "../gates.ts";
import { lessonOf, type PracticeSim } from "../practice.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { HeistSim } from "../sim.ts";

const DT = 1 / 60, LEVELS = Object.keys(defaultContent().levels);
function live({ level = LEVELS[0], people = 6, bots = 0, mode = "evening", seed = 3, change = (_: ReturnType<typeof defaultContent>) => {} } = {}) {
  const content = defaultContent(); change(content);
  const sim = new HeistSim({ content, rng: rngFrom(seed) });
  sim.toLobby(); sim.addPlayer("ann", "Ann");
  for (let i = 1; i < people - bots; i++) sim.addPlayer(`guest${i}`, `Guest ${i}`);
  sim.setMode(mode); sim.setLevel(level); sim.setBots(bots); sim.startMatch();
  return { content, sim };
}
const begin = (m: ReturnType<typeof live>, show: (f: Fx) => void = () => {}) => lessonOf(m.sim.state, m.content, "ann", show);
/** Somebody who does what the balloon says. */
function follow(s: PracticeSim, n: number): Command {
  const p = s.you, to = s.todo;
  if (!to) return IDLE;
  if (to.what === "pull" && to.near) return { ...IDLE, a: true };
  if (to.what === "defend") return { ...IDLE, a: true, b: s.state.cars[p.team - 1].tug > 0.1 };
  if (to.what === "drive") {
    const car = s.state.cars[p.seat - 1];
    return { ...IDLE, a: car.side * car.lane < 0 && n % 45 === 0 };
  }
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
      const crew = [...m.sim.state.players.values()].filter((p) => p.team === real.team).length;
      expect(sim.state.players.size).toBe(crew);
      expect(sim.state.cars[real.team - 1].duo).toBe(crew === 2);
      expect([...sim.state.cars].map((c) => [c.seats, c.duo, c.keyX, c.keyY])).toEqual([...m.sim.state.cars].map((c) => [c.seats, c.duo, c.keyX, c.keyY]));
      expect(sim.todo).toMatchObject({ what: "grab", near: true });
      expect(Math.hypot(car.x - p.x, car.y - p.y)).toBeLessThan(10.5);
      let t = 0;
      for (let n = 0; t < 20 && !lesson.got; t += DT, n++) { const w = sim.todo?.what; if (w && w !== seen.at(-1)) seen.push(w); lesson.step(t < LOOK ? IDLE : follow(sim, n), DT); }
      expect(seen).toEqual(crew === 2 ? ["grab", "carry", "seat", "drive"] : ["grab", "carry", "seat"]);
      expect(lesson.got).toBe(true); expect(t - LOOK).toBeLessThan(crew === 2 ? 14 : 8);
      // The first attempt always leaves room for you. In a pair you both escape.
      let gone = false, left = 0;
      for (let n = 0; n < 60 * 11 && !lesson.tries; n++) { lesson.step(IDLE, DT); if (sim.stage === "chase") { gone = true; left = [...sim.state.players.values()].filter((q) => q.left).length; } }
      expect(gone).toBe(true); expect(left).toBe(crew === 2 ? 0 : 1); expect(p.seat).toBe(0);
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
  it("lets you find the real key spot without unlocking the live building", () => {
    const match = live({ people: 2 }), lesson = begin(match), { sim } = lesson;
    const car = match.sim.state.cars[sim.you.team - 1];
    Object.assign(sim.you, { x: car.keyX, y: car.keyY });
    lesson.step(IDLE, DT);
    expect(sim.state.cars[sim.you.team - 1].hasKey).toBe(true);
    expect(car.hasKey).toBe(false);
    expect(lesson.got).toBe(false);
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
  it.each([2, 3, 4, 7])("lets both members escape and swaps jobs on the next try with %i players", (people) => {
    const actions: string[] = [];
    const lesson = begin(live({ people, bots: people - 2 }), (fx) => { if (fx.id === "ann") actions.push(fx.k); }), { sim } = lesson;
    for (const role of ["drive", "lookout"] as const) {
      for (let n = 0; n < 60 * 18 && sim.stage !== "chase"; n++) lesson.step(follow(sim, n), DT);
      expect(sim.todo).toMatchObject({ what: role, duo: true, seats: 2 });
      if (role === "drive") expect(lesson.got).toBe(false);
      expect(seats(sim)).toBe(2);
      expect(sim.state.cars[sim.you.team - 1].driver === "ann").toBe(role === "drive");
      if (role === "lookout") {
        lesson.step({ ...IDLE, a: true }, DT); lesson.step({ ...IDLE, b: true }, DT);
        expect(actions).toEqual(expect.arrayContaining(["junk", "guard"]));
      }
      const car = sim.state.cars[sim.you.team - 1];
      let switched = false;
      for (let n = 0; n < 60 * 10 && sim.stage === "chase"; n++) {
        const a: boolean = role === "drive" && !!car.lane && !switched;
        if (a) switched = true;
        lesson.step({ ...IDLE, a, c: role === "lookout" && canOpen(car, sim.rules) }, DT);
      }
      expect(car.cleared).toBeGreaterThan(0);
      expect(sim.stage).toBe("quiet");
    }
  });
  it("lets a larger crew take and defend the last seat on the next try", () => {
    const lesson = begin(live()), { sim } = lesson;
    for (let n = 0, t = 0; t < 40 && !(lesson.tries && sim.stage === "alarm"); t += DT, n++) lesson.step(follow(sim, n), DT);
    expect([lesson.got, lesson.tries]).toEqual([true, 1]);
    for (let t = 0; t < 7; t += DT) lesson.step(IDLE, DT);
    expect(sim.you.seat).toBe(0); expect(sim.todo?.what).toBe("pull");
    for (let n = 0; n < 60 * 5 && !sim.you.seat; n++) lesson.step(follow(sim, n), DT);
    expect(sim.you.seat).toBe(sim.you.team);
    expect(sim.todo?.what).toBe("defend");
    for (let n = 0; n < 60 * 6 && sim.stage === "alarm"; n++) lesson.step(follow(sim, n), DT);
    expect(sim.todo?.what).toBe("drive");
  });
  it("can practise the chase even if you boarded a rival car", () => {
    const lesson = begin(live()), { sim } = lesson;
    for (let n = 0; n < 60 * 15 && sim.stage !== "alarm"; n++) lesson.step(follow(sim, n), DT);
    const other = sim.you.team === 1 ? 2 : 1;
    Object.assign(sim.you, sim.ground.dock(other - 1, 0));
    lesson.step(IDLE, DT); lesson.step({ ...IDLE, a: true }, DT);
    expect(sim.you.seat).toBe(other);
    for (let t = 0; t < 7 && sim.stage === "alarm"; t += DT) lesson.step(IDLE, DT);
    expect(sim.todo?.what).toBe("drive");
  });
});

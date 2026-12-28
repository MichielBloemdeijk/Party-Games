import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { FALLING } from "../rules/swapshot.ts";
import { photoCrown, TALL } from "../rules/photo.ts";
import { CALL, DOWN, UP, WAITING } from "../rules/lift.ts";
import { HAND } from "../rules/tooslow.ts";
import { IDLE, type Command, type Fx, type Player } from "../schema.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60;
/** A round that has just started, with people who only do what the test says. */
function round(mode: string, n: number, change?: (c: ReturnType<typeof defaultContent>) => void) {
  const content = defaultContent();
  for (const m of Object.values(content.modes)) m.countdown = 0;
  change?.(content);
  const events: Fx[] = [];
  const sim = new PartySim({ content, rng: rngFrom(5), emit: (e) => events.push(e) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(`f${i}`, `F${i}`);
  sim.startMatch();
  const people = [...sim.state.players.values()] as Player[];
  const run = (seconds: number, cmds: Partial<Command>[] = []) => { for (let t = 0; t < seconds; t += DT) { people.forEach((_, i) => sim.apply(`f${i}`, { ...IDLE, ...cmds[i] }, DT)); sim.tick(DT); } };
  run(0.1);
  return { sim, s: sim.state, people, run, events };
}
const put = (p: Player, x: number, y: number, aim = 0) => Object.assign(p, { x, y, vx: 0, vy: 0, mx: 0, my: 0, aim });

describe("Swap Shot", () => {
  it("whoever falls and hits somebody stands where they stood, and they fall", () => {
    const { people: [a, b, c], run } = round("swapshot", 3);
    put(b, 0, 0); put(c, 0, -5); put(a, 12, 0, Math.PI);
    run(0.05);
    expect(a.tag).toBe(FALLING);
    a.aim = Math.PI; a.dashCd = 0;
    run(DT, [{ a: true }]);
    expect([a.tag, b.tag]).toEqual([0, FALLING]);
    expect(a.x).toBeCloseTo(0, 0); expect(b.x).toBeCloseTo(12, 0);
    run(2);
    expect(b.lives).toBeLessThan(c.lives);
    expect(a.score).toBe(1);
  });
  it("passing a fall on gives less time every time, so that it ends", () => {
    const { people: [a, b], run } = round("swapshot", 2);
    put(a, 12, 0, Math.PI); put(b, 0, 0);
    run(0.05);
    let swaps = 0;
    while (a.alive && b.alive && swaps < 99) {
      const up = a.tag === FALLING ? 0 : 1, p = [a, b][up], q = [a, b][1 - up];
      p.aim = Math.atan2(q.y - p.y, q.x - p.x); p.dashCd = 0;
      run(DT, up ? [{}, { a: true }] : [{ a: true }]); run(DT * 4); swaps++;
    }
    expect(swaps).toBeGreaterThan(3); expect(swaps).toBeLessThan(30);
  });
});

describe("Cheers", () => {
  function bar() {
    const g = round("cheers", 3);
    const [a, b, c] = g.people, tap = [...g.s.things.values()].find((t) => t.kind === "tap")!;
    tap.x = 0; tap.y = 0;
    put(a, 1.1, 0); put(b, 1.1, 1); put(c, 1.1, 2.2);
    a.meter = 0.8; b.meter = 0.1; c.meter = 0.5;
    g.s.clock = 2;
    return { ...g, a, b, c, tap };
  }
  it("passes the barrel and the next clink to open glasses, then pays the covered glass once", () => {
    const { run, a, b, c, tap, sim } = bar();
    a.barrierCd = 1;
    run(DT, [{ b: true }]);
    expect(tap.owner).toBe("f1");
    run(DT, [{ a: true }, { a: true }]);
    expect(b.meter).toBeCloseTo(0.3);
    expect(c.meter).toBeCloseTo(0.3);
    sim.shove(a, 1, 0, 12);
    run(1, [{ mx: 1 }]);
    expect([a.meter, a.score]).toEqual([0.8, 0]);
    run(1.1);
    expect([a.score, a.hold]).toEqual([68, ""]);
    expect(a.meter).toBeCloseTo(0.44, 1);
  });
  it("needs a fresh press after Push changes to Cover", () => {
    const { run, a, s, sim } = bar();
    s.clock = sim.content.cheers.main.coverTime + 0.1;
    run(0.3, [{ b: true }]);
    expect(a.hold).toBe("");
    run(DT); run(DT, [{ b: true }]);
    expect(a.hold).toBe("covered");
  });
  it("passes the tap to the next player only when you actually clink", () => {
    const { run, a, b, tap, s } = bar();
    s.clock = 6;
    put(b, 4, 0);
    run(DT, [{ a: true }]);
    expect(tap.owner).toBe("f0");
    put(b, 1.1, 1);
    run(DT); run(DT, [{ a: true }]);
    expect(tap.owner).toBe("f1");
    expect(b.meter).toBeGreaterThan(a.meter);
    run(a.dashCd + 0.1);
    expect(tap.owner).toBe("f0");
  });
  it("shares with the nearest open glass even when a fuller one is within reach", () => {
    const { run, a, b, c, tap } = bar();
    tap.x = 5;
    put(a, -1.6, 0); put(b, 0, 0); put(c, 1, 0);
    run(DT, [{}, { a: true }]);
    expect([a.meter, b.meter, c.meter]).toEqual([0.8, 0.3, 0.3]);
  });
  it("lets a late ghost bump a covered player without spilling the secured glass", () => {
    const { sim, s, run, a } = bar();
    run(DT, [{ b: true }]);
    sim.addPlayer("late", "Late"); sim.enter("late");
    const ghost = s.players.get("late")!;
    expect(ghost.ghost).toBe(true);
    sim.apply("late", { ...IDLE, a: true }, DT);
    expect(a.vx).toBeGreaterThan(0);
    run(2.1);
    expect([a.score, ghost.score]).toEqual([68, 0]);
  });
  it("doubles both offers on the last toast and stops taking orders", () => {
    const { run, a, b, c, s, sim } = bar();
    s.beat = sim.content.cheers.main.toasts - 1;
    s.clock = 0.05;
    run(0.1, [{ b: true }]);
    expect([a.score, c.score]).toEqual([136, 100]);
    const after = [a.meter, b.meter, c.meter];
    run(0.4, [{ a: true }, { b: true }]);
    expect([a.meter, b.meter, c.meter]).toEqual(after);
    expect(a.score).toBe(136);
  });
});

describe("Group Photo", () => {
  function studio() {
    const g = round("photo", 2);
    const [frame, box] = [...g.s.things.values()];
    frame.x = 0; box.x = -3; g.s.clock = 1.8;
    put(g.people[0], 0, 0); put(g.people[1], 2, 0);
    g.run(0.1);
    return { ...g, frame, box };
  }
  it("trades the chance to climb for a safe pose that somebody else can climb on", () => {
    const { sim, s, people: [a, b], run } = studio();
    const P = sim.content.photo.main;
    run(0.05, [{ b: true }]);
    put(b, 0, 0); b.z = 2;
    run(s.clock + 0.1, [{ mx: 1, a: true }]);
    expect(a.x).toBeCloseTo(0);
    expect(a.score).toBe(P.pose);
    expect(b.score).toBe(P.low + P.head + P.top);
    run(P.look + 0.1);
    run(0.3, [{ mx: 1 }]);
    expect(a.x).toBeGreaterThan(0.2);
  });
  it("takes a fresh press to pose and doubles it only on the last photo", () => {
    const { sim, s, people: [a], frame, run } = studio();
    s.clock = 2.2;
    run(0.4, [{ b: true }]);
    run(0.3, [{ mx: 1, b: true }]);
    expect(a.x).toBeGreaterThan(0.5);
    run(0.1);
    frame.n = 1;
    run(s.clock + 0.05, [{ b: true }]);
    expect(a.score).toBe(2 * sim.content.photo.main.pose);
  });
  it("cannot pose outside the frame or while jumping", () => {
    const { s, people: [a, b], frame, run } = studio();
    b.x = frame.r + 0.5;
    s.clock = 0.3;
    run(0.1, [{ a: true }]);
    run(0.3, [{ b: true }, { b: true }]);
    expect([a.score, b.score]).toEqual([0, 0]);
  });
  it("shows no crown and pays no bonus for a tie at the top", () => {
    const { sim, s, people: [a, b], frame, box, run } = studio();
    box.x = 0;
    a.x = -0.5; b.x = 0.5;
    a.z = b.z = box.z;
    run(0.1);
    expect(photoCrown(s.players, frame)).toBe("");
    run(s.clock + 0.1);
    expect(frame.owner).toBe("");
    const P = sim.content.photo.main;
    const points = Math.round(P.low + box.z / TALL * P.head);
    expect([a.score, b.score]).toEqual([points, points]);
  });
  it("a late ghost can push a neighbour without spoiling a pose", () => {
    const { sim, s, people: [a, b], run } = studio();
    run(0.1, [{ b: true }]);
    sim.addPlayer("late", "Late"); sim.enter("late");
    const ghost = s.players.get("late")!;
    ghost.x = 1;
    sim.apply("late", { ...IDLE, a: true, my: 1 }, DT);
    expect(ghost.y).toBe(0);
    expect(b.vx).toBeGreaterThan(0);
    expect(a.vx).toBe(0);
    run(s.clock + 0.1);
    expect([a.score, ghost.score]).toEqual([sim.content.photo.main.pose, 0]);
  });
  it("you can stand on somebody, ride along, and the highest head gets most", () => {
    const { s, people: [a, b], run } = round("photo", 2), frame = [...s.things.values()].find((t) => t.kind === "frame")!;
    [...s.things.values()].find((t) => t.kind === "box")!.x = 50;
    put(a, frame.x - 1, 0); put(b, frame.x - 1, 0); b.z = 2;
    run(0.6);
    expect(b.z).toBeCloseTo(TALL, 2);
    expect(b.hold).toBe("f0");
    run(0.5, [{ mx: 1 }]);
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.15);
    expect(a.x).toBeGreaterThan(frame.x - 0.7);
    s.clock = 0.05; frame.x = a.x;
    run(0.2);
    expect(b.score).toBeGreaterThan(a.score);
    expect(a.score).toBeGreaterThan(0);
  });
  it("in the air you are blurry, and outside the picture you are nobody", () => {
    const { s, people: [a, b], run } = round("photo", 2), frame = [...s.things.values()].find((t) => t.kind === "frame")!;
    put(a, frame.x, 0); a.z = 3; put(b, frame.x > 0 ? -s.r + 1 : s.r - 1, 0);
    s.clock = 0.02;
    run(0.1);
    expect([a.score, b.score]).toEqual([0, 0]);
  });
});

describe("One Too Many", () => {
  const ride = (on: number) => {
    const g = round("lift", 5), lift = [...g.s.things.values()].find((t) => t.kind === "lift")!;
    lift.n = 2;
    g.people.forEach((p, i) => { p.score = 5; put(p, i < on ? (i - 1) * 1.1 : g.s.r * 0.9 * Math.cos(i), i < on ? 0 : g.s.r * 0.9 * Math.sin(i)); });
    g.s.clock = 0.05; g.run(0.2);
    return g;
  };
  const lastCall = (riders = 2, held = false) => {
    const g = round("lift", 4), t = [...g.s.things.values()][0];
    t.n = 1;
    g.people.forEach((p, i) => { p.score = 5; put(p, i < riders ? i * 1.4 - 0.7 : (i === 2 ? 1 : -1) * (t.r + 0.9), 0); });
    g.s.clock = g.sim.content.lift.main.call + 0.2;
    g.run(0.3, [{ b: held }]);
    return { ...g, t };
  };
  it("locks boarding at the bell but lets one rider save another by jumping", () => {
    const { sim, s, people: [a, b, c], t, run } = lastCall();
    expect(s.beat).toBe(CALL);
    run(0.18, [{ b: true }, { mx: 1 }, { mx: -1 }]);
    expect(a.z).toBeGreaterThan(0);
    run(0.65, [{ mx: 1 }, { mx: 1 }, { mx: -1 }]);
    expect(a.z).toBe(0);
    expect(Math.hypot(a.x, a.y)).toBeGreaterThan(t.r);
    run(s.clock + 0.1, [{ b: true, mx: 1 }, { mx: 1 }, { mx: -1 }]);
    expect(s.beat).toBe(UP);
    expect(t.owner).toBe("f0");
    expect([a.score, b.score, c.score]).toEqual([5 + sim.content.lift.main.exit + sim.content.lift.main.rescue, 5 + t.v, 5]);
    run(s.clock + 0.1);
    expect(s.beat).toBe(WAITING);
    expect(a.tag).toBe(0);
    expect(t.owner).toBe("");
  });
  it("only pays one rescue when two people jump together", () => {
    const { sim, people: [a, b], t, run } = lastCall(3);
    run(0.1, [{ b: true }, { b: true }]);
    const { exit, rescue } = sim.content.lift.main;
    expect(a.score + b.score).toBe(10 + 2 * exit + rescue);
    expect(t.owner).toBe("f1");
  });
  it("keeps the next ride sized for the riders when ghosts join", () => {
    const { sim, s, run } = round("lift", 2), t = [...s.things.values()][0];
    for (let i = 0; i < 6; i++) {
      const id = `late${i}`;
      sim.addPlayer(id, id);
      sim.enter(id);
      expect(s.players.get(id)?.ghost).toBe(true);
    }
    s.clock = 0.1;
    run(sim.content.lift.main.ride + 0.3);
    expect(t.a).toBe(2);
    expect(t.n).toBe(1);
  });
  it("never pays twice, even if the lift still crashes", () => {
    const { sim, s, people: [a, b], run } = lastCall(3);
    run(0.1, [{ b: true }]);
    run(0.2);
    run(s.clock + 0.1, [{ b: true }]);
    expect(s.beat).toBe(DOWN);
    expect(a.score).toBe(5 + sim.content.lift.main.exit);
    expect(b.score).toBe(5 - sim.content.lift.main.fine);
    expect(a.falls).toBe(0);
  });
  it("does not jump for a button held since before the bell", () => {
    const { s, people: [a], run } = lastCall(2, true);
    run(s.clock + 0.1, [{ b: true }]);
    expect(s.beat).toBe(DOWN);
    run(0.1, [{ b: true }]);
    expect(a.tag).toBe(1);
  });
  it("goes up with just enough people, and gives them points", () => {
    const { s, people } = ride(2);
    expect(s.beat).toBe(UP);
    expect(people[0].score).toBeGreaterThan(5); expect(people[4].score).toBe(5);
  });
  it("falls with one too many", () => {
    const { s, people, run } = ride(3);
    expect(s.beat).toBe(DOWN);
    expect(people[0].score).toBeLessThan(5); expect(people[4].score).toBeGreaterThanOrEqual(5);
    run(2.5);
    for (const p of people) expect(p.z).toBe(0);
    expect(Math.hypot(people[0].x, people[0].y)).toBeGreaterThan(3);
  });
});

describe("Too Slow", () => {
  it("finds a hand ahead of you, then skips a partner you just met", () => {
    const { people: [a, b, behind, side], run } = round("tooslow", 4);
    put(a, 0, 0); put(b, 3, 0, Math.PI); put(behind, -2, 0); put(side, 1, 2, -Math.PI / 2);
    const up = [a, b, behind, side].map(() => ({ a: true }));
    run(0.1, up);
    expect(a.hold).toBe("f1");
    put(b, 1.2, 0, Math.PI);
    run(0.05, up);
    expect(a.hold).toBe("f3");
    expect(b.hold).not.toBe("f0");
  });
  it("only credits the two hands that met, even with a third player beside them", () => {
    const { people: [a, b, c], run, events } = round("tooslow", 3);
    put(a, -1.6, 0); put(b, 0.6, 0, Math.PI); put(c, 0, 1.3);
    run(0.3, [{ a: true, mx: 1 }, { a: true }]);
    expect(events.filter((e) => e.k === "greet")).toEqual([expect.objectContaining({ kind: "five", id: "f0", other: "f1", points: 2, otherPoints: 1 })]);
    expect(events.some((e) => e.k === "say")).toBe(false);
    expect(c.score).toBe(0);
  });
  it("names the player who pulled back and reports only the points the victim could lose", () => {
    const { people: [a, b], run, events } = round("tooslow", 2);
    put(a, 0, 0); put(b, 3.4, 0, Math.PI);
    a.score = 1;
    run(0.4, [{ a: true }, { a: true }]);
    b.x = 1.8;
    run(0.5, [{ a: true, mx: 1 }, {}]);
    expect(events.filter((e) => e.k === "greet")).toEqual([expect.objectContaining({ kind: "trick", id: "f1", other: "f0", points: 3, otherPoints: -1 })]);
    expect(events.some((e) => e.k === "do" && e.what === "miss")).toBe(false);
  });
  it("reports a missed fake once, even when the player has no points left", () => {
    const { people: [a, b], run, events } = round("tooslow", 2);
    put(a, 0, 0); put(b, 2, 0, Math.PI);
    run(0.4, [{ a: true }]);
    run(0.6);
    expect(events.filter((e) => e.k === "do" && e.what === "miss")).toEqual([expect.objectContaining({ id: "f0", n: 0 })]);
  });
  it("two hands are a high five, and only once in a while", () => {
    const { people: [a, b], run } = round("tooslow", 2);
    put(a, -1.4, 0, 0); put(b, 1.4, 0, Math.PI);
    run(0.4, [{ a: true, mx: 1 }, { a: true, mx: -1 }]);
    expect([a.score, b.score]).toEqual([2, 2]);
    run(0.4, [{ a: true, mx: 1 }, { a: true, mx: -1 }]);
    expect(a.score).toBe(2);
  });
  it("pulling back just in time makes the other one fall", () => {
    const { people: [a, b], run } = round("tooslow", 2);
    a.score = b.score = 5;
    put(a, 0, 0, 0); put(b, 3.4, 0, Math.PI);
    run(0.4, [{ a: true }, { a: true }]);
    expect(b.tag).toBe(HAND);
    b.x = 1.8;
    run(0.2, [{ a: false }, { a: true, mx: -1 }]);
    expect(a.score).toBeGreaterThan(5); expect(b.score).toBeLessThan(5);
    expect(b.stun).toBeGreaterThan(0.5); expect(a.meter).toBeGreaterThan(0);
  });
});

it("ghosts have something to do in the games where people wait", () => {
  for (const [mode, kind] of [["walkies", "sausage"], ["shade", "cloud"]] as const) {
    const { s, people, run } = round(mode, 4);
    Object.assign(people[0], { alive: false, lives: 0, ghost: true, barrierCd: 0 });
    run(DT * 2, [{ a: true }]);
    expect([...s.things.values()].filter((t) => t.kind === kind && t.owner === "f0").length, mode).toBe(1);
  }
  const { s, people, run } = round("midnight", 4), rocket = [...s.things.values()].find((t) => t.kind === "rocket")!, was = rocket.a;
  Object.assign(people[0], { alive: false, lives: 0, ghost: true, barrierCd: 0, x: rocket.x, y: rocket.y });
  run(DT, [{ a: true }]);
  expect(rocket.a).not.toBe(was);
});

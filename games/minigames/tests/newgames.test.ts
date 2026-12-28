import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { FALLING } from "../rules/swapshot.ts";
import { ALBUM, ALONE, CLIMB, HIDE, JUMP, judge, MIDDLE, TALL } from "../rules/photo.ts";
import { CALL, DOWN, UP, WAITING } from "../rules/lift.ts";
import { ACROSS, aimed, fakes, gateOf, middle, rowAt, safeRow, sizeOf, wild } from "../rules/tiles.ts";
import { HAND, rival } from "../rules/tooslow.ts";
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
  function studio(wish: number, n = 2) {
    const g = round("photo", n), [frame, box] = [...g.s.things.values()], P = g.sim.content.photo.main;
    frame.x = 0; frame.v = wish; box.x = -20; g.s.clock = 1;
    g.people.forEach((p, i) => put(p, i * 2 - 1, 0));
    return { ...g, frame, box, P };
  }
  it("you can stand on somebody, ride along, and the highest head gets most", () => {
    const { s, people: [a, b], run, frame, P } = studio(CLIMB);
    s.clock = 3; put(a, -1, 0); put(b, -1, 0); b.z = 2;
    run(0.6);
    expect(b.z).toBeCloseTo(TALL, 2);
    expect(b.hold).toBe("f0");
    run(0.5, [{ mx: 1 }]);
    expect(Math.abs(a.x - b.x)).toBeLessThan(0.15);
    expect(a.x).toBeGreaterThan(-0.7);
    s.clock = 0.05; frame.x = a.x;
    run(0.2);
    expect(b.score).toBe(P.low + P.head + P.top);
    // Whoever carries gets something for that as well.
    expect(a.score).toBe(P.low + P.carry);
  });
  it("when you have to climb, the air is blurry, and outside the picture you are nobody", () => {
    const { s, people: [a, b], run } = studio(CLIMB);
    a.z = 3; b.x = s.r - 1; s.clock = 0.02;
    run(0.1);
    expect([a.score, b.score]).toEqual([0, 0]);
  });
  it("gives no crown for a tie at the top", () => {
    const { sim, s, people: [a, b], frame, box, run, P } = studio(CLIMB);
    box.x = 0; a.x = -0.5; b.x = 0.5; a.z = b.z = box.z;
    run(0.1);
    expect(judge(s.players, frame, P, sim.W.size).top).toBe("");
    run(s.clock + 0.1);
    expect(frame.owner).toBe("");
    const points = Math.round(P.low + (box.z / TALL) * P.head);
    expect([a.score, b.score]).toEqual([points, points]);
  });
  it("only counts who is in the air when everybody has to jump", () => {
    const { s, people: [a, b], run, P } = studio(JUMP);
    s.clock = 0.3;
    run(0.4, [{ a: true }]);
    expect([a.score, b.score]).toEqual([P.air + P.top, 0]);
  });
  it("shares the points with everybody inside when you should be alone, and all of it when you are", () => {
    const g = studio(ALONE, 3); g.people[2].x = g.s.r - 1; g.s.clock = 0.05;
    g.run(0.1);
    expect(g.people.map((p) => p.score)).toEqual([Math.round(g.P.pot / 2), Math.round(g.P.pot / 2), 0]);
    expect(g.frame.owner).toBe("");
    const h = studio(ALONE); h.people[1].x = h.s.r - 1; h.s.clock = 0.05; h.frame.n = 1;
    h.run(0.1);
    expect(h.people.map((p) => p.score)).toEqual([h.P.pot * 2, 0]);
    expect(h.frame.owner).toBe("f0");
  });
  it("gives the most to whoever is closest to the middle", () => {
    const { s, people: [a, b, c], run, frame, P } = studio(MIDDLE, 3);
    put(a, 1.2, 0); put(b, 0.1, 0); put(c, -2, 0); s.clock = 0.05;
    run(0.1);
    expect([a.score, b.score, c.score]).toEqual([P.middle - 2, P.middle, P.middle - 4]);
    expect(frame.owner).toBe("f1");
  });
  it("gives points to who is not there when everybody has to hide", () => {
    const { s, people: [a, b], run, P } = studio(HIDE);
    a.x = 0; b.x = s.r - 0.6; s.clock = 0.05;
    run(0.1);
    expect([a.score, b.score]).toEqual([0, P.hide]);
  });
  it("ends with the album, and only then with the results", () => {
    const { s, run, P, people } = studio(CLIMB); people[0].score = 1; s.beat = P.photos - 1; s.clock = 0.05;
    run(P.look + 0.2);
    expect(s.clock).toBeLessThanOrEqual(ALBUM); expect(s.phase).toBe("playing");
    run(P.album + 0.2);
    expect(s.phase).toBe("results");
  });
  it("a push throws somebody out of the picture", () => {
    const { s, people: [a, b], run, frame } = studio(ALONE);
    put(a, frame.r - 1.5, 0); put(b, frame.r - 0.4, 0); s.clock = 0.7;
    run(0.8, [{ b: true }]);
    expect(b.score).toBe(0);
    expect(a.score).toBeGreaterThan(0);
  });
  it("gives tied players one more photo without replaying the album", () => {
    const { s, run, P, events } = studio(CLIMB); s.beat = P.photos - 1; s.clock = 0.05;
    run(P.look + P.album + 0.3);
    expect(s.phase).toBe("playing"); expect(s.clock).toBeGreaterThan(0);
    run(P.every + P.look + 0.3);
    expect(s.phase).toBe("results");
    expect(events.filter((e) => e.k === "do" && e.what === "album")).toHaveLength(1);
    expect(s.beat).toBe(P.photos + 1);
  });
  it("a late ghost can push a neighbour, but is never in the picture", () => {
    const { sim, s, people: [a, b], run } = studio(CLIMB);
    sim.addPlayer("late", "Late"); sim.enter("late");
    const ghost = s.players.get("late")!;
    ghost.x = 0.6; b.x = 1;
    sim.apply("late", { ...IDLE, a: true, my: 1 }, DT);
    expect(ghost.y).toBe(0);
    expect(b.vx).toBeGreaterThan(0);
    run(s.clock + 0.1);
    expect(a.score).toBeGreaterThan(0);
    expect(ghost.score).toBe(0);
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
  it.each([3, 9, 11])("gives all %i players a turn, never in two circles at once", (n) => {
    const { s, people, run, sim } = round("tooslow", n), T = sim.content.tooslow.main, seen = new Set<string>();
    s.timer = T.time - 3 * (T.hop + T.turn);
    for (let i = 0; i < 3; i++) {
      run(i ? T.hop + T.turn : 0.25);
      const ids = [...s.things.values()].filter((t) => t.kind === "spot").flatMap((t) => [t.owner, t.target]);
      expect(ids.length).toBeGreaterThan(0);
      expect(new Set(ids).size).toBe(ids.length);
      ids.forEach((id) => seen.add(id));
    }
    expect(seen.size).toBe(people.length);
  });
  it("makes a pair of two hands that face each other, and shows a free hand to whoever has none", () => {
    const { s, people: [a, b, side, far], run } = round("tooslow", 4);
    put(a, 0, 0); put(b, 3, 0, Math.PI); put(side, 1, 2.6, Math.PI / 2); put(far, -4, 0, 0);
    run(DT * 2, [{ a: true }, { a: true }, { a: true }]);
    expect([rival(s, "f0"), rival(s, "f1"), rival(s, "f2")]).toEqual(["f1", "f0", ""]);
    // f2 is the only hand that is still free, but it looks the other way.
    expect(far.hold).toBe("");
    put(side, -2, 0, Math.PI); run(DT * 2, [{ a: true }, { a: true }, { a: true }]);
    expect(far.hold).toBe("f2");
  });
  it("nobody comes between a pair, and everybody else gets out of their way", () => {
    const { s, people: [a, b, c], run } = round("tooslow", 3);
    put(a, -1.6, 0); put(b, 1.6, 0, Math.PI); put(c, 0, 1.4, -Math.PI / 2);
    run(DT * 2, [{ a: true }, { a: true }]); expect(rival(s, "f0")).toBe("f1");
    const was = Math.hypot(c.x - a.x, c.y - a.y); run(0.5, [{ a: true }, { a: true }, { a: true }]);
    expect(rival(s, "f2")).toBe(""); expect(c.score).toBe(0);
    expect(Math.hypot(c.x - a.x, c.y - a.y)).toBeGreaterThan(was);
    expect(Math.abs(a.x + 1.6) + Math.abs(b.x - 1.6)).toBeLessThan(0.1);
  });
  it("only credits the two hands that met, even with a third player beside them", () => {
    const { people: [a, b, c], run, events } = round("tooslow", 3);
    put(a, -1.6, 0); put(b, 0.6, 0, Math.PI); put(c, 0, 1.3);
    run(0.3, [{ a: true, mx: 1 }, { a: true }]);
    expect(events.filter((e) => e.k === "greet")).toEqual([expect.objectContaining({ kind: "five", id: "f0", other: "f1", otherPoints: 1 })]);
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
  it("reports a missed fake once, even when the player has no points left, and only when there was somebody to fool", () => {
    const { people: [a, b], run, events } = round("tooslow", 2), missed = () => events.filter((e) => e.k === "do" && e.what === "miss");
    put(a, 0, 0); put(b, 4, 0, Math.PI);
    run(0.4, [{ a: true }]); run(2.4); expect(missed()).toEqual([]);
    run(0.4, [{ a: true }, { a: true }]); run(0.8, [{}, { a: true }]);
    expect(missed()).toEqual([expect.objectContaining({ id: "f0", n: 0 })]);
  });
  it("two hands are a high five, and only once in a while", () => {
    const { people: [a, b], run } = round("tooslow", 2);
    put(a, -1.4, 0, 0); put(b, 1.4, 0, Math.PI);
    run(0.4, [{ a: true, mx: 1 }, { a: true, mx: -1 }]);
    expect([a.score, b.score]).toEqual([1, 1]);
    run(0.4, [{ a: true, mx: 1 }, { a: true, mx: -1 }]);
    expect(a.score).toBe(1);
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
  it("a hand that is up for longer grows, and two big hands are worth more", () => {
    const { sim, people: [a, b], run } = round("tooslow", 2), T = sim.content.tooslow.main;
    put(a, -5, 0, 0); put(b, 5, 0, Math.PI);
    run(T.grow + 0.1, [{ a: true }, { a: true }]);
    expect(a.barrierCd).toBe(1);
    put(a, -1.3, 0, 0); put(b, 1.3, 0, Math.PI);
    run(0.4, [{ a: true, mx: 1 }, { a: true, mx: -1 }]);
    expect([a.score, b.score]).toEqual([T.five + T.big, T.five + T.big]);
  });
  it("everybody may slap a red nose, but not one behind a hand", () => {
    const { sim, people: [a, b], run, events } = round("tooslow", 2), T = sim.content.tooslow.main;
    put(a, 0, 0, 0); put(b, 1.4, 0, Math.PI); b.meter = T.red; b.score = 5;
    run(0.2, [{ a: true }]);
    expect([a.score, b.score]).toEqual([T.slap, 5 - T.ouch]);
    expect(b.meter).toBe(0);
    expect(b.stun).toBeGreaterThan(0.5);
    expect(events.filter((e) => e.k === "do" && (e.what === "slap" || e.what === "slapped")).map((e) => "id" in e && e.id)).toEqual(["f1", "f0"]);
  });
  it("the ropes throw you back", () => {
    const { s, people: [a], run } = round("tooslow", 2);
    put(a, s.r - 1, 0); a.vx = 14; a.stun = 1;
    let most = 0; for (let i = 0; i < 20; i++) { run(DT); most = Math.max(most, a.x); }
    expect(most).toBeLessThan(s.r);
    expect(a.vx).toBeLessThan(0);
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

describe("Your Floor, My Screen", () => {
  const trap = (g: ReturnType<typeof round>, p: Player, row: number) => { const z = sizeOf(g.s)!; for (let c = 0; c < ACROSS; c++) if (fakes(g.s.beat, row, c, z.a, z.v, wild(row, z.n)).includes(p.tag)) return c; return -1; };
  it("everybody can reach the other side, also where counting does not help", () => {
    for (const n of [2, 3, 5, 8, 12]) {
      const g = round("tiles", n), z = sizeOf(g.s)!;
      for (const p of g.people) {
        // Which tiles can this one stand on, going on from the start?
        let on = new Set([0, 1, 2, 3, 4]);
        for (let r = 0; r < z.n; r++) {
          const fine = (c: number) => safeRow(r, z.n) || !fakes(g.s.beat, r, c, z.a, z.v, wild(r, z.n)).includes(p.tag), next = new Set([...on].filter(fine));
          for (let k = 0; k < ACROSS; k++) for (const c of [...next]) for (const d of [c - 1, c + 1]) if (d >= 0 && d < ACROSS && fine(d)) next.add(d);
          on = safeRow(r, z.n) ? new Set([0, 1, 2, 3, 4]) : next;
          expect(on.size, `${n} people, row ${r}`).toBeGreaterThan(0);
        }
      }
    }
  });
  it("your own trap breaks, stays open for everybody, and closes again", () => {
    const g = round("tiles", 3), [a, b] = g.people, T = g.sim.content.tiles.main, c = trap(g, a, 0), m = middle(0, c);
    expect(trap(g, b, 0)).not.toBe(c);
    put(a, m.x, m.y); g.run(0.1);
    expect(a.z).toBeLessThan(0);
    expect(g.events.some((e) => e.k === "do" && e.what === "fall" && e.id === "f0")).toBe(true);
    put(b, m.x, m.y); g.run(0.1);
    expect(b.z).toBeLessThan(0);
    g.run(T.fall + T.land + 0.2);
    expect([a.z, b.z]).toEqual([0, 0]);
    g.run(T.open);
    put(b, m.x, m.y); g.run(0.1);
    expect(b.z).toBe(0);
  });
  it("a shout stays on the tile for everybody to see, true or not", () => {
    const g = round("tiles", 2), [a] = g.people, T = g.sim.content.tiles.main;
    // Not in the first run, where everybody still learns to count.
    put(a, 0, 0.5, -Math.PI / 2); g.run(DT * 1.5, [{ b: true }]); g.run(DT); expect([...g.s.things.values()].some((t) => t.kind === "no")).toBe(false);
    a.meter = 4; g.run(DT * 1.5, [{ b: true }]);
    const no = [...g.s.things.values()].filter((t) => t.kind === "no");
    expect(no).toHaveLength(1);
    expect(no[0].owner).toBe("f0");
    expect(a.barrierCd).toBeGreaterThan(0);
    g.run(T.warn + 0.1);
    expect([...g.s.things.values()].some((t) => t.kind === "no")).toBe(false);
  });
  it("a gate waits for the others, pays who was there first, and the bridge behind it falls down", () => {
    const g = round("tiles", 4), [a, b, c, late] = g.people, T = g.sim.content.tiles.main, m = middle(4, 2), gate = gateOf(g.s)!;
    g.run(1); expect(gate.v).toBe(T.gate);
    put(a, m.x - 2, m.y); g.run(0.1); put(b, m.x, m.y); g.run(0.1);
    expect([a.score, b.score]).toEqual([0, 0]);
    expect(gate.v).toBeLessThan(T.gate); expect(gate.v).toBeGreaterThan(T.study);
    // Nobody walks through it.
    g.run(1.5, [{ my: -1 }]); expect(rowAt(a.y)).toBe(4);
    put(c, m.x + 2, m.y); g.run(0.1);
    expect(gate.v).toBeLessThanOrEqual(T.study);
    g.run(T.study); expect(gate.a).toBe(1); expect([a.score, b.score, c.score]).toEqual([T.first, T.first - 1, T.first - 2]);
    // Whoever is still on the first roof is carried over the gap. Nobody plays on alone there.
    put(late, 0, 0.5); g.run(T.breakAfter + 0.3); expect(late.hold).toBe("lift"); expect(late.z).toBeGreaterThan(0);
    g.run(T.lift); expect([late.hold, late.z, rowAt(late.y)]).toEqual(["", 0, 4]);
    expect(sizeOf(g.s)!.r).toBe(4);
    put(late, middle(3, 2).x, middle(3, 2).y); g.run(0.1); expect(late.z).toBeLessThan(0);
    g.run(T.fall + T.land + 0.1); expect(rowAt(late.y)).toBe(4); expect(late.z).toBe(0); expect(late.score).toBe(0);
  });
  it("a true NO that keeps somebody up pays, and so does a lie that drops them", () => {
    const g = round("tiles", 2), [a, b] = g.people, T = g.sim.content.tiles.main, bad = trap(g, b, 0), good = [bad - 1, bad + 1].find((c) => c >= 0 && c < ACROSS)!; a.meter = b.meter = 4;
    const shout = (col: number) => { put(b, middle(-1, col).x, middle(-1, col).y); put(a, b.x, b.y + 1.6, -Math.PI / 2); a.barrierCd = 0; g.run(DT); g.run(DT * 2, [{ b: true }]); g.run(DT * 2); };
    shout(bad); expect(aimed(g.s, "f0")).toEqual({ row: 0, col: bad, who: "f1" });
    put(b, middle(0, good).x, middle(0, good).y); g.run(0.1);
    expect([a.score, b.score]).toEqual([T.saved, 0]);
    for (const [id, t] of [...g.s.things]) if (t.kind === "no") g.s.things.delete(id);
    shout(good); put(b, middle(0, bad).x, middle(0, bad).y); g.run(0.1);
    expect(b.z).toBeLessThan(0); expect(a.score).toBe(T.saved + T.lied);
    g.run(T.fall + T.land + 0.1); shout(bad); put(b, middle(0, bad).x, middle(0, bad).y); g.run(0.1); expect(a.score).toBe(T.saved + T.lied);
  });
  it("ends for everybody at once when the whole bridge comes down, and nobody stays in the air", () => {
    const g = round("tiles", 4, (c) => { c.tiles.main.rows = 5; c.tiles.main.last = 3; }), [a, b] = g.people, m = middle(5, 2), T = g.sim.content.tiles.main;
    put(a, m.x, m.y); g.run(0.1); expect(a.hold).toBe("done"); expect(a.score).toBe(g.sim.content.tiles.main.finish);
    put(b, 0, middle(4, 2).y); g.run(3); expect(b.z).toBe(0); g.run(T.show - 1); expect(b.z).toBeLessThan(0); expect(g.s.phase).toBe("playing");
    g.run(1.2); expect(g.s.phase).toBe("results"); expect(g.people.every((p) => p.z === 0 && p.hold !== "")).toBe(true);
  });
});

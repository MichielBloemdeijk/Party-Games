import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { brakeTime, buttonAt, seatAt } from "../move.ts";
import { HANDLE, IDLE, LIT, REST, STOP, type Command, type Fx } from "../schema.ts";
import { BusSim, TWISTS, rideLength, ridesIn } from "../sim.ts";

const DT = 1 / 60, IDS = ["ann", "bob", "cat", "dan"];
/** A ride with people who only do what the test says. */
function ride(n = 3, change?: (c: ReturnType<typeof defaultContent>) => void, mode = "ride") {
  const content = defaultContent(), fx: Fx[] = []; for (const m of Object.values(content.modes)) m.countdown = 0; change?.(content);
  const sim = new BusSim({ content, rng: rngFrom(3), emit: (f) => fx.push(f) }), s = sim.state, ids = IDS.slice(0, n);
  sim.setBots(0); sim.toLobby(); sim.setMode(mode); ids.forEach((id) => sim.addPlayer(id, id)); sim.startMatch(); sim.tick(DT); fx.length = 0;
  const p = (id: string) => s.players.get(id)!;
  const run = (seconds: number, does: Record<string, Partial<Command>> = {}) => { for (let t = 0; t < seconds; t += DT) { for (const id of ids) sim.apply(id, { ...IDLE, ...does[id] }, DT); sim.tick(DT); } };
  const put = (id: string, x: number, y: number) => { const q = p(id); q.x = x; q.y = y; q.vx = q.vy = 0; };
  const seat = (id: string) => { const [x, y] = seatAt(0, s.long); put(id, x - 1, y); run(0.1, { [id]: { mx: 1 } }); };
  /** Lights this button, and puts somebody next to it. */
  const light = (id: string, b = 0) => { s.what = LIT; s.lit = b; s.since = s.time; const [x, y] = buttonAt(b, s.long, s.wide, 1); put(id, x + 0.3, y); };
  const pole = (id: string, i = 0) => { const [x, y] = s.poles.split(",")[i].split(" ").map(Number); put(id, x + 0.4, y); };
  const of = <K extends Fx["k"]>(k: K) => fx.filter((f): f is Extract<Fx, { k: K }> => f.k === k);
  return { sim, s, fx, p, run, put, seat, light, pole, of, content };
}

describe("the wheel", () => {
  it("belongs to whoever walks into it, and pays every second", () => {
    const g = ride(4); g.seat("ann");
    expect(g.p("ann").seat).toBe(1);
    g.run(3.4); expect(g.p("ann").kos).toBe(2);
  });
  it("throws everybody who holds nothing against the side, and pays when they fall out", () => {
    const g = ride(4); g.seat("ann"); g.put("bob", 0, 0); g.pole("cat"); g.run(1, { cat: { a: true } });
    g.run(0.9, { ann: { my: 1 }, cat: { a: true } });
    expect(g.of("swing")).toHaveLength(1);
    expect(g.of("splat").map((f) => [f.id, f.by])).toContainEqual(["bob", "ann"]);
    expect(g.p("cat").held).toBe(1);
  });
  it("can be taken by pulling long enough, and the driver lands in the bus", () => {
    const g = ride(4); g.seat("ann"); g.run(g.content.wheel.main.belt);
    const [x, y] = seatAt(0, g.s.long); g.put("bob", x - 1, y); g.run(1.7, { bob: { mx: 1 } });
    expect([g.p("bob").seat, g.p("ann").seat]).toEqual([1, 0]);
    g.run(1); expect(g.p("ann").x).toBeLessThan(2); expect(g.p("ann").up).toBe(0);
  });
});

describe("when the sides come off", () => {
  it("keeps an unanswered button lit and adds another one", () => {
    const g = ride(3); g.run(5);
    const first = g.s.lit;
    expect(first).toBeGreaterThanOrEqual(0);
    expect(g.s.lit2).toBe(-1);
    g.run(44);
    expect(g.s.stage).toBe(1);
    expect(g.s.lit).toBe(first);
    expect(g.s.lit2).toBeGreaterThanOrEqual(0);
    expect(g.s.lit2).not.toBe(first);
    const [x, y] = buttonAt(g.s.lit2, g.s.long, g.s.wide, 1);
    g.put("ann", x, y); g.run(DT, { ann: { a: true } });
    expect(g.s.by).toBe("ann");
  });
  it("lets a passenger run up to an open side without falling out", () => {
    const g = ride(3, (c) => { c.bell.main.open = 0; });
    g.run(0.8, { cat: { my: 1 } });
    expect(g.p("cat").falls).toBe(0);
    expect(g.p("cat").y).toBeLessThan(g.s.wide / 2);
    expect(g.p("cat").wall).toBe(0);
  });
  it("lets a stop finish before dropping the sides", () => {
    const g = ride(3, (c) => { c.bell.main.open = 0.01; });
    g.light("bob"); g.run(1, { bob: { a: true } });
    expect(g.s.what).toBe(STOP);
    expect(g.s.stage).toBe(0);
    g.run(1.5);
    expect(g.s.stage).toBe(1);
    expect(g.of("stage")).toHaveLength(1);
  });
  it("finishes a swing even if the driver leaves while it is on the way", () => {
    const g = ride(3, (c) => { c.bell.main.open = 0; });
    g.seat("ann"); g.put("bob", 0, 0); g.run(1);
    g.run(0.1, { ann: { my: 1 } });
    expect(g.of("swing")).toHaveLength(1);
    g.sim.leaveMatch("ann");
    g.sim.removePlayer("ann");
    g.run(0.8);
    expect(g.of("out")).toContainEqual(expect.objectContaining({ id: "bob", by: "" }));
    expect(g.s.wheels[0].driver).toBe("");
  });
});

describe("the STOP button", () => {
  it("throws out everybody without a pole, the driver too, and pays whoever pressed", () => {
    const g = ride(4); g.seat("ann"); g.pole("cat"); g.put("dan", 0, 0); g.light("bob");
    g.run(0.05, { bob: { a: true }, cat: { a: true } });
    expect([g.s.what, g.s.by, g.p("bob").held]).toEqual([STOP, "bob", HANDLE + 1]);
    g.run(0.9 + brakeTime(g.s.long, g.content.bell.main), { cat: { a: true } });
    expect(g.of("out").map((f) => f.id).sort()).toEqual(["ann", "dan"]);
    expect(g.p("bob").kos).toBe(3); // two for the driver
    g.run(0.3, { cat: { a: true } }); expect(g.p("cat").kos).toBe(1);
  });
  it("comes before a pole when both are in reach", () => {
    const g = ride(3), [x, y] = buttonAt(1, g.s.long, g.s.wide, 1); g.s.poles = `${x + 0.4} ${y + 0.4}`; g.light("bob", 1); g.put("bob", x + 0.4, y + 0.3); g.run(0.05, { bob: { a: true } });
    expect(g.s.by).toBe("bob");
  });
  it("gives everybody nearly a second to grab a pole", () => {
    const g = ride(3); g.light("bob"); g.pole("cat"); g.p("cat").x -= 2.4; g.run(0.05, { bob: { a: true } });
    // Half a second to notice, and then a run to the pole with the button already down.
    g.run(0.45); g.run(2, { cat: { mx: 1, a: true } });
    expect(g.of("out").map((f) => f.id)).toEqual(["ann"]);
  });
  it("lights up again after a while, and never the same one twice", () => {
    const g = ride(3), seen: number[] = [];
    for (let i = 0; i < 5; i++) { while (g.s.lit < 0) g.run(DT); const b = g.s.lit; seen.push(b); const [x, y] = buttonAt(b, g.s.long, g.s.wide, 1); g.p("bob").up = g.p("bob").stun = 0; g.put("bob", x, y); g.run(0.1, { bob: { a: true } }); while ((g.s.what as number) === STOP) g.run(DT); }
    seen.forEach((b, i) => expect(b).not.toBe(seen[i - 1]));
  });
  it("is also pressed when nobody does, at the end of the ride", () => {
    const g = ride(3); g.run(69); expect(g.of("brake")).toHaveLength(1); expect(g.of("brake")[0].last).toBe(true);
    expect(g.of("out").every((f) => !f.by && !f.points)).toBe(true);
    g.run(1.2);
    expect(g.s.winner).toBe("Draw");
    expect(g.of("ding")).toHaveLength(1);
  });
});

describe("outside the bus", () => {
  it("everybody is back within three seconds, on top of somebody", () => {
    const g = ride(3); g.light("bob"); g.put("ann", 1, 0); g.pole("cat"); g.run(1.9, { bob: { a: true }, cat: { a: true } });
    expect(g.p("ann").up).toBeGreaterThan(0);
    let t = 0; for (; g.p("ann").up > 0 && t < 5; t += DT) { g.put("cat", g.p("ann").x, g.p("ann").y); g.run(DT); }
    expect(t).toBeLessThan(3);
    expect(g.of("shove").at(-1)).toMatchObject({ id: "ann", to: "cat", how: "drop" });
  });
  it("can be shortened by dropping early", () => {
    const g = ride(3), p = g.p("ann"); p.alive = false; p.up = 1.35; g.run(0.3); g.run(0.4, { ann: { a: true } });
    expect(p.up).toBe(0);
  });
});

describe("a shove", () => {
  it("takes somebody off their pole", () => {
    const g = ride(3); g.pole("cat"); g.run(0.2, { cat: { a: true } }); expect(g.p("cat").held).toBe(1);
    g.put("bob", g.p("cat").x - 1.2, g.p("cat").y); g.run(0.02, { bob: { mx: 1, b: true }, cat: { a: true } }); g.run(0.2, { bob: { mx: 1 } });
    expect(g.of("shove")).toHaveLength(1); expect(g.p("cat").held).toBe(0);
  });
  it("makes you stumble when you hit nobody", () => {
    const g = ride(3); g.put("ann", -4, 1.4); g.put("cat", 4, -1.4); g.put("bob", -1, 0);
    g.run(0.02, { bob: { mx: 1, b: true } }); g.run(0.3, { bob: { mx: 1 } });
    expect(g.of("whiff")).toHaveLength(1); expect(g.p("bob").stun).toBeGreaterThan(0);
  });
});

describe("a hand", () => {
  it("slips off after a while, but never while the bus brakes", () => {
    const g = ride(3); g.pole("cat"); g.run(2, { cat: { a: true } }); expect(g.p("cat").held).toBe(1);
    g.light("bob"); g.run(1.6, { bob: { a: true }, cat: { a: true } }); expect(g.p("cat").held).toBe(1);
    const h = ride(3); h.pole("cat"); h.run(2.6, { cat: { a: true } }); expect(h.of("slip")).toHaveLength(1);
  });
});

describe("three rides", () => {
  it("have a twist each, keep the points, and last under five minutes with everything around them", () => {
    const g = ride(4, undefined, "night"), twists: string[] = []; let over = 0; let went = 0; g.sim.onResult = () => { over = went; };
    g.p("ann").kos = 7;
    for (let t = 0; t < 260 && !over; t++) { went = t; g.run(1); if (g.s.pause <= 0 && g.s.twist && !twists.includes(g.s.twist)) twists.push(g.s.twist); }
    expect(twists).toHaveLength(2); expect(twists.every((w) => (TWISTS as readonly string[]).includes(w))).toBe(true);
    expect(g.p("ann").kos).toBeGreaterThanOrEqual(7);
    expect(over).toBeGreaterThan(180); expect(over).toBeLessThan(215);
  });
  it("have a longer bus with two wheels for a crowd", () => {
    const sim = new BusSim({ rng: rngFrom(1) }); sim.setBots(0); sim.toLobby(); for (let i = 0; i < 12; i++) sim.addPlayer(`p${i}`, `P${i}`); sim.startMatch();
    expect(sim.state.wheels).toHaveLength(2); expect(sim.state.long).toBeGreaterThan(15); expect(sim.state.what).toBe(REST);
  });
});
it("gives everybody their own title at the end", () => {
  const sim = new BusSim({ rng: rngFrom(4) }); sim.setBots(12); sim.toLobby(); sim.setMode("ride"); sim.startMatch();
  let over = false; sim.onResult = () => { over = true; }; for (let t = 0; t < 100 && !over; t += DT) sim.tick(DT);
  const all = [...sim.state.players.values()].map((p) => p.title);
  expect(all).toHaveLength(12); expect(all.every(Boolean)).toBe(true); expect(new Set(all).size).toBe(12);
});

it("a round with more time than one ride should take has more rides", () => {
  const { ride, night } = defaultContent().modes, of = (m: typeof ride) => [ridesIn(m), Math.round(rideLength(m))];
  expect([of(ride), of({ ...ride, timeLimit: 180 }), of(night)]).toEqual([[1, 70], [2, 87], [3, 62]]);
});

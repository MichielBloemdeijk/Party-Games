import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { suitcaseToGrab } from "../client/cues.ts";
import { defaultContent } from "../library.ts";
import { brakeTime, buttonAt, seatAt } from "../move.ts";
import { HANDLE, IDLE, LIT, REST, STOP, type Command, type Fx } from "../schema.ts";
import { BusSim, TWISTS, mostNow, rideLength, ridesIn, worthOf } from "../sim.ts";

const DT = 1 / 60, IDS = ["ann", "bob", "cat", "dan"];
/** A ride with people who only do what the test says. */
function ride(n = 3, change?: (c: ReturnType<typeof defaultContent>) => void, mode = "ride") {
  const content = defaultContent(), fx: Fx[] = []; for (const m of Object.values(content.modes)) m.countdown = 0; content.world.main.cases = 0; change?.(content);
  const sim = new BusSim({ content, rng: rngFrom(3), emit: (f) => fx.push(f) }), s = sim.state, ids = IDS.slice(0, n);
  sim.setBots(0); sim.toLobby(); sim.setMode(mode); ids.forEach((id) => sim.addPlayer(id, id)); sim.startMatch(); sim.tick(DT); fx.length = 0;
  const p = (id: string) => s.players.get(id)!;
  const run = (seconds: number, does: Record<string, Partial<Command>> = {}) => { for (let t = 0; t < seconds; t += DT) { for (const id of ids) sim.apply(id, { ...IDLE, ...does[id] }, DT); sim.tick(DT); } };
  const put = (id: string, x: number, y: number) => { const q = p(id); q.x = x; q.y = y; q.vx = q.vy = 0; };
  const seat = (id: string) => { const [x, y] = seatAt(0, s.long); put(id, x - 1, y); run(0.1, { [id]: { mx: 1 } }); };
  /** Lights this button, and puts somebody next to it. */
  const light = (id: string, b = 0) => { s.what = LIT; s.lit = b; s.since = s.time; const [x, y] = buttonAt(b, s.long, s.wide, 1); put(id, x + 0.3, y); };
  /** A tap on the red button, while the others do this. */
  const tap = (id: string, does: Record<string, Partial<Command>> = {}) => { run(0.05, { ...does, [id]: { a: true } }); run(DT * 0.5, does); };
  const pole = (id: string, i = 0) => { const [x, y] = s.poles.split(",")[i].split(" ").map(Number); put(id, x + 0.4, y); };
  const of = <K extends Fx["k"]>(k: K) => fx.filter((f): f is Extract<Fx, { k: K }> => f.k === k);
  return { sim, s, fx, p, run, put, seat, light, tap, pole, of, content };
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
    const g = ride(3); while (g.s.lit < 0) g.run(DT);
    const first = g.s.lit;
    expect(first).toBeGreaterThanOrEqual(0);
    expect(g.s.lit2).toBe(-1);
    g.run(50 - g.s.time);
    expect(g.s.stage).toBe(1);
    expect(g.s.lit).toBe(first);
    expect(g.s.lit2).toBeGreaterThanOrEqual(0);
    expect(g.s.lit2).not.toBe(first);
    const [x, y] = buttonAt(g.s.lit2, g.s.long, g.s.wide, 1);
    g.put("ann", x, y); g.tap("ann");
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
    g.light("bob"); g.tap("bob"); g.run(1);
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
    const g = ride(4); g.seat("ann"); g.pole("cat"); g.put("dan", 0, 0); g.light("bob"); g.s.grown = 5;
    g.tap("bob", { cat: { a: true } });
    expect([g.s.what, g.s.by, g.p("bob").held]).toEqual([STOP, "bob", HANDLE + 1]);
    g.run(0.9 + brakeTime(g.s.long, g.content.bell.main), { cat: { a: true } });
    expect(g.of("out").map((f) => f.id).sort()).toEqual(["ann", "dan"]);
    expect(g.p("bob").kos).toBe(3); // two for the driver
    g.run(0.3, { cat: { a: true } }); expect(g.p("cat").kos).toBe(1);
  });
  it("gives more every moment that nobody presses it, but never more than there are people to throw out", () => {
    const g = ride(4, (c) => { c.bell.main.crown = 0; }), B = g.content.bell.main; g.seat("ann"); g.put("cat", 0, 1); g.put("dan", 0, -1); g.light("bob");
    expect(worthOf(g.s, B, "bob", 1)).toEqual({ now: B.first, later: 4 });
    g.run(B.grow * 1.1); expect(mostNow(g.s, B)).toBe(B.first + 1);
    g.run(B.grow * 9); expect(worthOf(g.s, B, "bob", 1).now).toBe(4); expect(mostNow(g.s, B)).toBe(B.most);
    const h = ride(4); h.seat("ann"); h.put("cat", 0, 1); h.put("dan", 0, -1); h.light("bob"); h.tap("bob"); h.run(2.4);
    expect(h.of("out").filter((f) => f.by === "bob")).toHaveLength(3); expect(h.p("bob").kos).toBe(B.first + B.sweep);
  });
  it("gives more for the crown, and counts double once a single ride is nearly over", () => {
    const g = ride(3), B = g.content.bell.main; g.p("ann").kos = 9; g.put("ann", 0, 0); g.pole("cat"); g.light("bob"); g.tap("bob", { cat: { a: true } }); g.run(2.4, { cat: { a: true } });
    expect(g.of("out")[0]).toMatchObject({ id: "ann", crown: true, points: B.each + B.crown });
    const h = ride(3, (c) => { c.bell.main.open = 0; }); h.put("ann", 0, 0); h.pole("cat"); h.run(0.1, { cat: { a: true } }); h.light("bob"); h.tap("bob", { cat: { a: true } }); h.run(2.4, { cat: { a: true } });
    expect(h.of("out")[0].points).toBe(B.each * B.final);
  });
  it("waits under a hand, grows faster there, and rings when they let go, or by itself when it can't give more", () => {
    const g = ride(4), B = g.content.bell.main; g.light("bob"); g.pole("cat"); g.run(B.grow * 0.9, { bob: { a: true } });
    expect([g.s.what, g.p("bob").held]).toEqual([LIT, HANDLE + 1]); expect(g.of("cover")).toHaveLength(1); expect(mostNow(g.s, B)).toBe(B.first + 1);
    g.put("dan", g.p("bob").x, g.p("bob").y + 0.5); g.run(0.1, { bob: { a: true }, dan: { a: true } }); expect(g.p("dan").held).toBe(0);
    g.run(DT); expect([g.s.what, g.s.by]).toEqual([STOP, "bob"]);
    const h = ride(4); h.light("bob"); h.run((B.most * B.grow) / B.cover, { bob: { a: true } }); expect(h.s.by).toBe("bob");
  });
  it("is lost by a shove or a hard swing, and the next one gets the same price", () => {
    const g = ride(4), B = g.content.bell.main; g.light("bob", 1); g.run(B.grow, { bob: { a: true } }); const price = mostNow(g.s, B);
    g.put("dan", g.p("bob").x - 1.1, g.p("bob").y); g.p("dan").aim = 0; g.run(0.02, { bob: { a: true }, dan: { mx: 1, b: true } }); g.run(0.15, { bob: { a: true }, dan: { mx: 1 } });
    expect(g.of("shove")[0]).toMatchObject({ id: "dan", to: "bob", off: true }); expect(g.s.what).toBe(LIT); expect(mostNow(g.s, B)).toBeGreaterThanOrEqual(price);
    const h = ride(4); h.seat("ann"); h.run(1); h.light("bob", 1); h.run(0.1, { bob: { a: true } }); h.run(0.5, { ann: { my: 1 }, bob: { a: true } }); expect(h.of("off")).toMatchObject([{ id: "bob", by: "ann" }]); expect(h.s.what).toBe(LIT);
  });
  it("gives more in a full bus, and something extra when nobody is left", () => {
    const many = new BusSim({ rng: rngFrom(1) }); many.setBots(0); many.toLobby(); for (let i = 0; i < 12; i++) many.addPlayer(`p${i}`, `P${i}`); many.startMatch(); const B = many.B; expect(mostNow(many.state, B)).toBe((B.first * 12) / B.fair); many.state.grown = 2.2; expect(mostNow(many.state, B)).toBe(((B.first + 2) * 12) / B.fair);
    const g = ride(4); g.put("ann", 0, 1); g.put("cat", 0, 0); g.put("dan", 0, -1); g.light("bob"); g.s.grown = 5; g.tap("bob"); g.run(2.4);
    expect(g.of("stop")).toMatchObject([{ id: "bob", n: 3, sweep: true }]); expect(g.p("bob").kos).toBe(3 * B.each + B.sweep);
    const h = ride(4); h.put("ann", 0, 1); h.pole("cat"); h.put("dan", 0, -1); h.light("bob"); h.s.grown = 5; h.tap("bob", { cat: { a: true } }); h.run(2.4, { cat: { a: true } }); expect(h.of("stop")[0].sweep).toBe(false);
  });
  it("lights up at a moment that nobody can count on", () => {
    const waits = Array.from({ length: 12 }, (_, i) => { const sim = new BusSim({ rng: rngFrom(i) }); sim.setBots(0); sim.toLobby(); sim.setMode("ride"); sim.addPlayer("ann", "Ann"); sim.addPlayer("bob", "Bob"); sim.startMatch(); while (sim.state.what === REST && sim.state.time < 30) sim.tick(DT); return sim.state.time; }), B = defaultContent().bell.main;
    expect(Math.min(...waits)).toBeGreaterThan(B.rest * 0.8); expect(Math.max(...waits)).toBeLessThan(B.late + 0.1); expect(Math.max(...waits) - Math.min(...waits)).toBeGreaterThan(2);
  });
  it("comes before a pole when both are in reach", () => {
    const g = ride(3), [x, y] = buttonAt(1, g.s.long, g.s.wide, 1); g.s.poles = `${x + 0.4} ${y + 0.4}`; g.light("bob", 1); g.put("bob", x + 0.4, y + 0.3); g.tap("bob");
    expect(g.s.by).toBe("bob");
  });
  it("gives everybody nearly a second to grab a pole", () => {
    const g = ride(3); g.light("bob"); g.pole("cat"); g.p("cat").x -= 2.4; g.tap("bob");
    // Half a second to notice, and then a run to the pole with the button already down.
    g.run(0.45); g.run(2, { cat: { mx: 1, a: true } });
    expect(g.of("out").map((f) => f.id)).toEqual(["ann"]);
  });
  it("lights up again after a while, and never the same one twice", () => {
    const g = ride(3), seen: number[] = [];
    for (let i = 0; i < 5; i++) { while (g.s.lit < 0) g.run(DT); const b = g.s.lit; seen.push(b); const [x, y] = buttonAt(b, g.s.long, g.s.wide, 1); g.p("bob").up = g.p("bob").stun = 0; g.put("bob", x, y); g.tap("bob"); while ((g.s.what as number) === STOP) g.run(DT); }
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
    const g = ride(3); g.light("bob"); g.put("ann", 1, 0); g.pole("cat"); g.tap("bob", { cat: { a: true } }); g.run(1.9, { cat: { a: true } });
    expect(g.p("ann").up).toBeGreaterThan(0);
    let t = 0; for (; g.p("ann").up > 0 && t < 5; t += DT) { g.put("cat", g.p("ann").x, g.p("ann").y); g.run(DT); }
    expect(t).toBeLessThan(3);
    expect(g.of("shove").at(-1)).toMatchObject({ id: "ann", to: "cat", how: "drop" });
  });
  it("can be shortened by dropping early", () => {
    const g = ride(3), p = g.p("ann"); p.alive = false; p.up = g.content.world.main.hang; g.run(0.3); g.run(0.4, { ann: { a: true } });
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

describe("a suitcase", () => {
  const LUGGAGE = (c: ReturnType<typeof defaultContent>) => { c.world.main.cases = 0.4; };
  it("offers Grab for the suitcase the next press picks up, then clears its ring", () => {
    const g = ride(4, LUGGAGE), p = g.p("bob"), hint = () => suitcaseToGrab(g.s, p, p, g.sim.ground("bob"));
    g.put("bob", -2, 0);
    Object.assign(g.s.cases[0], { x: -1.6, y: 0 });
    Object.assign(g.s.cases[1], { x: -2.9, y: 0 });
    expect(hint()).toBe(0);
    g.run(DT, { bob: { a: true } });
    expect(g.s.cases[0].who).toBe("bob");
    expect(hint()).toBe(-1);
  });
  it("keeps the suitcase ring off when the same button holds a pole or presses STOP", () => {
    const g = ride(4, LUGGAGE), p = g.p("bob"), hint = () => suitcaseToGrab(g.s, p, p, g.sim.ground("bob"));
    g.pole("bob"); Object.assign(g.s.cases[0], { x: p.x, y: p.y });
    expect(hint()).toBe(-1);
    g.run(DT, { bob: { a: true } });
    expect(p.held).toBe(1);
    g.run(DT);
    g.light("bob"); Object.assign(g.s.cases[0], { x: p.x, y: p.y });
    expect(hint()).toBe(-1);
    g.tap("bob");
    expect(g.s.by).toBe("bob");
    expect(g.of("lift")).toHaveLength(0);
  });
  /** Next to somebody, with the others out of the way. */
  const bag = (g: ReturnType<typeof ride>, id: string, x = -1, y = 0) => { const c = g.s.cases[0]; for (const o of g.s.cases) { o.x = -5; o.y = 2; o.vx = o.vy = o.up = 0; } c.x = x; c.y = y; g.s.poles = "-4 -1"; g.put(id, x - 0.5, y); g.run(0.05, { [id]: { a: true } }); return c; };
  it("is picked up and thrown with the same button, and knocks over whoever it hits", () => {
    const g = ride(3, LUGGAGE); g.put("cat", 3, 0); g.put("ann", -5, -2); const c = bag(g, "bob");
    expect([c.who, g.p("bob").bag]).toEqual(["bob", 1]);
    g.run(0.05); g.run(0.5, { bob: { a: true } });
    expect(g.p("bob").bag).toBe(0); expect(g.of("bump")).toHaveLength(1); expect(g.of("bump")[0]).toMatchObject({ id: "bob", to: "cat", seat: false });
  });
  it("throws a driver out of the seat, but not a new one, and pays for it", () => {
    for (const [wait, out] of [[0, false], [2.2, true]] as const) {
      const g = ride(4, LUGGAGE); g.put("cat", -5, -2); g.put("dan", -5, 0); g.seat("ann"); g.run(wait); bag(g, "bob"); g.run(0.05); g.run(0.6, { bob: { a: true } });
      expect(g.of("bump")[0]).toMatchObject({ to: "ann", seat: out }); expect(g.p("ann").seat).toBe(out ? 0 : 1); expect(g.p("bob").kos).toBe(out ? g.content.bell.main.luggage : 0);
    }
  });
  it("slides with every swing and knocks people over, and is on the floor again when you fall", () => {
    const g = ride(3, LUGGAGE); g.seat("ann"); const c = bag(g, "bob"); g.s.players.get("bob")!.stun = 0.3; g.run(0.05);
    expect([c.who, g.p("bob").bag]).toEqual(["", 0]);
    g.put("bob", -5, -2); g.put("cat", 0, 2); c.x = 0; c.y = -1; c.vx = c.vy = 0; g.pole("cat"); g.s.poles = "0 1.6"; g.run(0.6, { cat: { a: true } }); g.put("cat", 0, 1.2); g.run(0.02, { cat: { a: true } });
    g.run(1, { ann: { my: 1 }, cat: { a: true } });
    expect(g.of("bump").at(-1)).toMatchObject({ id: "ann", to: "cat" });
  });
  it("flies out with the brakes, and another one falls in", () => {
    const g = ride(3, LUGGAGE), c = bag(g, "bob"); g.light("ann"); g.tap("ann"); g.run(2.4);
    expect(c.up).toBeGreaterThan(0); g.run(g.content.world.main.lost * 1.4); expect(c.up).toBe(0); expect(Math.abs(c.x)).toBeLessThan(g.s.long / 2);
  });
});

describe("whoever is last", () => {
  const LAST = (c: ReturnType<typeof defaultContent>) => { c.world.main.cases = 0.4; };
  it("begins the next ride at the wheel, with a full swing", () => {
    const g = ride(4, undefined, "night"); g.p("ann").kos = 5; g.p("bob").kos = 3; g.p("dan").kos = 9; g.p("cat").kos = 1;
    while (g.s.ride < 1) g.run(0.5, { cat: {} }); const w = g.s.wheels[0], low = [...g.s.players].sort((a, b) => a[1].kos - b[1].kos)[0][0]; expect(w.driver).toBe(low); expect(w.charge).toBe(1);
    const all = [...g.s.players.values()].filter((p) => !p.seat); for (const p of all) for (const q of all) if (p !== q) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(0.9);
  });
  it("gets a golden suitcase when a stop counts double, which pays for whoever is ahead", () => {
    const g = ride(4, (c) => { LAST(c); c.bell.main.open = 0; }), B = g.content.bell.main; g.p("ann").kos = 9; g.p("bob").kos = 5; g.p("dan").kos = 4; g.s.poles = "5 2";
    for (let t = 0; t < 6 && !g.of("gold").length; t += DT) g.run(DT); expect(g.of("gold")).toMatchObject([{ id: "cat" }]);
    const c = g.s.cases.at(-1)!; expect(c.gold).toBe(true); g.run(1);
    // Whoever leads can't take it away.
    g.put("ann", c.x + 0.3, c.y); g.run(DT, { ann: { a: true } }); expect(c.who).toBe(""); g.put("ann", -5, 2);
    g.put("cat", c.x - 0.3, c.y); g.put("bob", c.x + 3, c.y); g.put("dan", -5, -2); g.p("cat").aim = 0; const had = g.p("cat").kos; g.run(DT, { cat: { a: true } }); expect(c.who).toBe("cat"); g.run(0.05); g.run(0.4, { cat: { a: true } });
    expect(g.of("points").filter((f) => f.why === "gold")).toMatchObject([{ id: "cat", to: "bob", n: B.gold }]); expect(g.p("cat").kos).toBe(had + B.gold); expect(g.s.cases.some((o) => o.gold)).toBe(false);
  });
});
it("a tie on points and on seconds at the wheel is still won by somebody", () => {
  const g = ride(3, undefined, "ride"); let won = ""; g.sim.onResult = (r) => { won = r.players.find((p) => p.place === 1)!.id; };
  g.run(66); for (const id of ["ann", "bob"]) { g.p(id).kos = 20; } g.sim.meta.get("bob")!.did.thrown = 3; g.run(5); expect(won).toBe("bob");
});

describe("a hand", () => {
  it("slips off after a while, but never while the bus brakes", () => {
    const g = ride(3); g.pole("cat"); g.run(2, { cat: { a: true } }); expect(g.p("cat").held).toBe(1);
    g.light("bob"); g.tap("bob", { cat: { a: true } }); g.run(1.6, { cat: { a: true } }); expect(g.p("cat").held).toBe(1);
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
  expect([of(ride), of({ ...ride, timeLimit: 180 }), of(night)]).toEqual([[1, 70], [2, 86], [3, 61]]);
});

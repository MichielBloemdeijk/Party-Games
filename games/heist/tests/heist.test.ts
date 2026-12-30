import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { TRICKS, playMatch } from "../arena.ts";
import { gripSpot, stepBody, type Body } from "../body.ts";
import { doorAt } from "../ground.ts";
import { guardSight, laserOn } from "../guards.ts";
import { defaultContent } from "../library.ts";
import { CELL } from "../place.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { HeistSim } from "../sim.ts";

const DT = 1 / 60;
function game(people = 6, change?: (c: ReturnType<typeof defaultContent>) => void, seed = 1) {
  const content = defaultContent(), fx: Fx[] = [];
  for (const m of Object.values(content.modes)) m.countdown = 0;
  for (const l of Object.values(content.levels)) l.guards = 0;
  change?.(content);
  const sim = new HeistSim({ content, rng: rngFrom(seed), emit: (f) => fx.push(f) });
  sim.toLobby();
  for (let i = 0; i < people; i++) sim.addPlayer(`p${i}`, `P${i}`);
  sim.startMatch();
  const s = sim.state, p = (i: number) => s.players.get(`p${i}`)!;
  const run = (seconds: number, input: (id: string) => Partial<Command> = () => ({})) => { for (let t = 0; t < seconds - 1e-9; t += DT) { for (const id of s.players.keys()) sim.apply(id, { ...IDLE, ...input(id) }, DT); sim.tick(DT); } };
  const press = (id: string, what: Partial<Command>) => { sim.apply(id, { ...IDLE, ...what }, DT); sim.tick(DT); sim.apply(id, IDLE, DT); sim.tick(DT); };
  const crew = (team: number) => [...s.players].filter(([, q]) => q.team === team);
  /** Some free floor in a room with enough space around it. */
  const floor = () => { const g = sim.ground, P = g.place; let at = { x: 0, y: 0 }, most = 0; for (let y = 9; y < P.h - 9; y++) for (let x = 9; x < P.w - 9; x++) { if (!g.inside(x, y)) continue; let r = 0; while (r < 3 && g.clear(x, y, r + 0.1)) r += 0.1; if (r > most) { most = r; at = { x, y }; } } return at; };
  const put = (id: string, at: { x: number; y: number }) => { Object.assign(s.players.get(id)!, { x: at.x, y: at.y, vx: 0, vy: 0, mx: 0, my: 0 }); };
  const clear = () => { for (const id of [...s.loot.keys()]) { s.loot.delete(id); sim.things.delete(id); } };
  return { sim, s, p, run, press, crew, floor, put, fx, clear, saw: (k: Fx["k"]) => fx.filter((f) => f.k === k).length };
}

test("duos have two reserved seats and larger crews are one seat short", () => {
  for (const [people, crews] of [[2, 1], [3, 1], [4, 2], [5, 2], [6, 2], [7, 3], [8, 3], [9, 3], [10, 4], [11, 4], [12, 4]]) {
    const g = game(people);
    expect(g.s.cars.length).toBe(crews);
    g.sim.alarm();
    for (let t = 1; t <= crews; t++) {
      const size = g.crew(t).length, car = g.s.cars[t - 1];
      expect(size).toBeGreaterThan(1);
      expect(car.duo).toBe(size === 2);
      expect(car.seats).toBe(size === 2 ? 2 : size - 1);
    }
  }
});

test("something big is slow for one person and quick for two, and pulling against each other goes nowhere", () => {
  const speed = (hands: number, dirs: number[]) => {
    const g = game(6), at = g.floor(); g.clear();
    const id = g.sim.addLoot("chandelier", at.x, at.y, 0, 38), who = g.crew(1).slice(0, hands);
    who.forEach(([k], i) => { g.put(k, { x: at.x + (i ? 1.1 : -1.1), y: at.y }); g.sim.grab(k, g.s.players.get(k)!, id); });
    g.run(0.5, (k) => ({ mx: dirs[who.findIndex(([w]) => w === k)] ?? 0 }));
    return Math.abs(g.sim.things.get(id)!.body.vx);
  };
  const one = speed(1, [1]), two = speed(2, [1, 1]);
  expect(two).toBeGreaterThan(one * 2);
  expect(one).toBeGreaterThan(0.6);
  expect(speed(2, [1, -1])).toBeLessThan(0.2);
  // Somebody who only holds on is not in the way.
  expect(speed(2, [1, 0])).toBeCloseTo(one, 1);
});

test("a box never ends up in a wall, whatever pushes it", () => {
  const g = game(4), rng = rngFrom(5), inWall = (b: Body) => { const { solid } = g.sim.ground, c = Math.cos(b.a), s = Math.sin(b.a); for (let u = -1; u <= 1; u += 0.1) for (let v = -1; v <= 1; v += 0.1) { const x = b.x + u * (b.long - 0.03) * c - v * (b.wide - 0.03) * s, y = b.y + u * (b.long - 0.03) * s + v * (b.wide - 0.03) * c; if (solid(x, y)) return true; } return false; };
  for (const [long, wide] of [[1.9, 1.4], [3.1, 0.9], [1.2, 1.2], [2.1, 1]]) {
    const b: Body = { ...g.floor(), a: 0, vx: 0, vy: 0, w: 0, long: long / 2, wide: wide / 2 };
    for (let i = 0; i < 60 * 40; i++) {
      if (i % 40 === 0) { const a = rng() * 7; b.vx = Math.cos(a) * 7; b.vy = Math.sin(a) * 7; b.w = (rng() - 0.5) * 6; }
      stepBody(b, g.sim.ground.solid, DT);
      if (i % 5 === 0) expect(inWall(b)).toBe(false);
    }
  }
});

test("hitting a wall costs money and makes noise, and sliding along it does not", () => {
  const g = game(6), at = g.floor(); g.clear();
  const id = g.sim.addLoot("piano", at.x, at.y, 0, 42), [a, b] = g.crew(1);
  for (const [k, p] of [a, b]) { g.put(k, { x: at.x, y: at.y + 1.1 }); g.sim.grab(k, p, id); }
  g.run(4, (k) => (g.s.players.get(k)!.hold ? { my: -1 } : {}));
  expect(g.s.loot.get(id)!.value).toBeLessThan(42);
  expect(g.saw("bump")).toBe(1);
  expect(g.s.heat).toBeGreaterThan(0);
  // Both hang on to it, next to it and not in a wall.
  const body = g.sim.things.get(id)!.body;
  for (const [, p] of [a, b]) { const q = gripSpot(body, body.long, body.wide, p.grip); expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(0.01); expect(g.sim.ground.clear(p.x, p.y, 0.25)).toBe(true); }
});

test("small things can be thrown to somebody of your crew, and they break on the floor", () => {
  const g = game(6), at = g.floor(); g.clear();
  const [[a, pa], [b, pb]] = g.crew(1);
  for (const [k] of g.s.players) g.put(k, { x: 6 + Number(k.slice(1)), y: 6 });
  const vase = g.sim.addLoot("vase", at.x - 1.4, at.y, 0, 11);
  g.put(a, { x: at.x - 1.4, y: at.y }); g.put(b, { x: at.x + 1.6, y: at.y }); pa.aim = 0;
  g.sim.grab(a, pa, vase); g.run(DT);
  g.press(a, { b: true }); g.run(0.6);
  expect([pb.hold, g.s.loot.get(vase)!.value]).toEqual([vase, 11]);
  g.put(a, { x: 6, y: 6 }); pb.aim = Math.PI;
  g.run(1); g.press(b, { b: true }); g.run(1.2);
  expect(g.s.loot.get(vase)!.value).toBeLessThan(11);
});

test("loot goes into your own car by itself, and another crew can take it out again", () => {
  const g = game(6), [a, pa] = g.crew(1)[0], [b, pb] = g.crew(2)[0]; g.clear();
  for (const [k] of [...g.crew(1), ...g.crew(2)]) g.put(k, g.sim.ground.dock(g.s.players.get(k)!.team - 1, 3.5));
  const bag = g.sim.addLoot("bag", pa.x, pa.y, 0, 7);
  g.sim.grab(a, pa, bag); g.put(a, g.sim.ground.dock(0)); pa.aim = Math.atan2(g.sim.ground.place.cars[0].y - pa.y, g.sim.ground.place.cars[0].x - pa.x);
  g.run(0.1);
  expect([pa.hold, g.s.cars[0].total, g.s.cars[0].things, g.s.loot.size]).toEqual(["", 7, 1, 0]);
  g.put(b, g.sim.ground.dock(0)); pb.aim = pa.aim;
  g.run(DT * 3);
  expect(pb.can).toBe("steal");
  g.press(b, { a: true }); g.run(2);
  expect([g.s.cars[0].total, g.s.loot.get(pb.hold)?.kind]).toEqual([0, "bag"]);
});

test("when two crews pull at the same thing, it goes into the car of whoever has the most hands", () => {
  for (const [red, blue, goes] of [[2, 1, true], [1, 1, true], [1, 2, false]] as const) {
    const g = game(6), at = g.sim.ground.dock(0); g.clear();
    const id = g.sim.addLoot("chandelier", at.x, at.y, 0, 38);
    // The other crew was first.
    for (const [k, q] of [...g.crew(2).slice(0, blue), ...g.crew(1).slice(0, red)]) { g.put(k, at); g.sim.grab(k, q, id); }
    g.run(DT * 2);
    expect(g.s.cars[0].things, `${red} against ${blue}`).toBe(goes ? 1 : 0);
  }
});

test("a lock opens faster together, and a dash opens it with a lot of noise", () => {
  const time = (n: number, dash = false) => {
    const g = game(6, (c) => { c.levels.museum.locks = 1; }), i = g.sim.ground.place.doors.findIndex((d, k) => d.kind === 1 && d.flat && d.rooms[1] >= 0 && g.s.locks[k] > 0), at = doorAt(g.sim.ground.place.doors[i]); g.clear();
    const who = g.crew(1).slice(0, n).map(([k]) => k);
    who.forEach((k, j) => g.put(k, { x: at.x - 0.4 + j * 0.8, y: at.y - 0.9 }));
    let t = 0;
    for (; g.s.locks[i] > 0 && t < 20; t += DT * 2) for (const k of who) { const p = g.s.players.get(k)!; if (dash) { p.aim = Math.PI / 2; g.press(k, { b: p.dashCd <= 0 }); } else g.press(k, { a: !p.busy }); }
    return { t, heat: g.s.heat };
  };
  expect(time(1).t).toBeGreaterThan(2.5);
  expect(time(2).t).toBeLessThan(time(1).t * 0.7);
  expect(time(1).heat).toBeLessThan(0.02);
  expect(time(1, true).heat).toBeGreaterThan(0.05);
});

test("a guard catches somebody, and that is over within seconds", () => {
  const catchIt = (help: "wait" | "wriggle" | "friend") => {
    const g = game(6, (c) => { for (const l of Object.values(c.levels)) l.guards = 1; }), at = g.floor(), [a, pa] = g.crew(1)[0], [b] = g.crew(1)[1];
    g.put(a, at); const q = g.s.guards[0]; q.x = at.x - 1.2; q.y = at.y; q.a = 0;
    let t = 0;
    for (; !pa.cuffs && t < 3; t += DT) g.run(DT);
    expect(pa.falls).toBe(1);
    const x = pa.x;
    for (t = 0; pa.cuffs && t < 9; t += DT * 2) { if (help === "wriggle") g.press(a, { a: true }); else if (help === "friend") { g.put(b, { x: at.x, y: at.y + 0.8 }); g.press(b, { a: true }); } else g.run(DT * 2); }
    return { t, moved: Math.hypot(pa.x - x, pa.y - at.y) > 2, safe: pa.safe > 0 };
  };
  const wait = catchIt("wait"), wriggle = catchIt("wriggle"), friend = catchIt("friend");
  expect(wait.t).toBeLessThan(5.2); expect(wait.moved).toBe(true);
  expect(wriggle.t).toBeLessThan(2); expect(wriggle.moved).toBe(false); expect(wriggle.safe).toBe(true);
  expect(friend.t).toBeLessThan(0.3);
});

test("a whistle lures a guard away, a push makes him dizzy, and nobody is seen in the street", () => {
  const g = game(6, (c) => { for (const l of Object.values(c.levels)) l.guards = 1; }), at = g.floor(), [a, pa] = g.crew(1)[0], [b, pb] = g.crew(1)[1], q = g.s.guards[0];
  q.x = at.x; q.y = at.y; q.a = 0;
  g.put(a, { x: at.x - 1.5, y: at.y }); g.put(b, g.sim.ground.near(at.x - 1.5, at.y + 1.5));
  pb.safe = 99; pa.safe = 99;
  g.press(b, { c: true });
  expect(q.mood).toBe(1);
  q.x = at.x; q.y = at.y; pa.aim = 0; g.put(a, { x: at.x - 1.5, y: at.y });
  g.press(a, { b: true }); g.run(0.2);
  expect(q.mood).toBe(3);
  const out = g.sim.ground.dock(0); pa.safe = 0; g.put(a, out);
  expect(g.sim.guards.sees(Object.assign(q, { x: out.x + 1, y: out.y, a: Math.PI }), pa)).toBe(false);
});

function contestedCar() {
  const g = game(3); g.clear(); g.sim.alarm();
  for (const id of g.s.players.keys()) g.put(id, g.sim.ground.dock(0));
  g.press("p0", { a: true });
  g.press("p1", { a: true });
  g.run(DT * 3);
  return g;
}

const holdPull = (id: string) => ({ a: id === "p2" });

test.each(["camper", "thief", "bully"])("the %s arena strategy can take an undefended seat with a held pull", how => {
  const g = contestedCar(), p = g.p(2), memory = { t: 0, mx: 0, my: 0, on: false };
  const rng = rngFrom(12);
  g.run(4, id => id === "p2" ? TRICKS[how](g.sim, p, memory, rng, id) : {});
  expect(p.seat).toBe(1);
});

test("releasing Pull stops the attempt and the belt recovers", () => {
  const g = contestedCar(), car = g.s.cars[0], outside = g.p(2);
  expect(outside.can).toBe("pull");
  g.run(0.5, holdPull);
  const progress = car.tug;
  expect(progress).toBeGreaterThan(0.2);
  expect(outside.pulls).toBe(1);
  g.run(DT);
  expect([outside.pulls, outside.busy]).toEqual([0, 0]);
  expect(car.tug).toBeLessThan(progress);
  g.run(3);
  expect([car.who, car.tug]).toEqual(["", 0]);
  expect([g.p(0).seat, g.p(1).seat, outside.seat]).toEqual([1, 1, 0]);
});

test("a kick breaks a pull and holding Pull catches on again when back in reach", () => {
  const g = contestedCar(), car = g.s.cars[0], outside = g.p(2);
  g.run(0.4, holdPull);
  expect(car.who).toBe("p0");
  expect(car.tug).toBeGreaterThan(0.1);
  g.run(DT, (id) => ({ a: id === "p2", b: id === "p0" }));
  expect(outside.stun).toBeGreaterThan(0);
  expect([car.who, car.tug, outside.pulls]).toEqual(["", 0, 0]);
  g.run(1, holdPull);
  expect(outside.can).not.toBe("pull");
  const dock = g.sim.ground.dock(0);
  g.run(1, (id) => id === "p2" && !outside.pulls
    ? { a: true, mx: Math.sign(dock.x - outside.x), my: Math.sign(dock.y - outside.y) }
    : holdPull(id));
  g.run(0.4, holdPull);
  expect(outside.pulls).toBe(1);
  expect(car.tug).toBeGreaterThan(0.1);
  g.run(3, holdPull);
  expect([g.p(0).seat, g.p(1).seat, outside.seat]).toEqual([0, 1, 1]);
});

test("from a seat Space braces, a kick defends, and only Q gets out voluntarily", () => {
  const g = contestedCar(), driver = g.p(0);
  expect(driver.can).toBe("hold");
  g.press("p0", { a: true });
  expect(driver.seat).toBe(1);
  g.press("p0", { b: true });
  expect(g.saw("kick")).toBe(1);
  expect(driver.seat).toBe(1);
  g.press("p0", { c: true });
  expect(driver.seat).toBe(0);
  expect(g.p(1).seat).toBe(1);
});

test("a belt loosens with time, two pull faster than one, and holding Space inside resists", () => {
  const pull = (o: { sat?: number; hands?: 1 | 2; brace?: boolean; gift?: boolean }) => {
    const g = game(6); g.clear(); g.sim.alarm(); g.s.clock = 60;
    const [[driver, pa], [passenger, pb], [mate]] = g.crew(1), [[rival]] = g.crew(2), d = g.sim.ground.dock(0);
    const others = o.hands === 2 ? [rival, mate] : [rival];
    if (o.gift) {
      // Both occupants earned fresh belts by bringing in one last item together.
      const safe = g.sim.addLoot("safe", d.x, d.y, 0, 60);
      for (const id of [driver, passenger]) g.sim.things.get(safe)!.trail.set(id, 1);
      g.sim.stow(0, safe);
    }
    g.put(driver, d); g.press(driver, { a: true });
    g.run(o.sat ?? 0);
    g.put(passenger, d); g.press(passenger, { a: true });
    expect([pa.seat, pb.seat]).toEqual([1, 1]);
    others.forEach((k) => g.put(k, d)); g.run(DT * 3);
    let t = 0;
    for (; pa.seat && t < 9; t += DT) g.run(DT, (k) => ({ a: others.includes(k) || (k === driver && !!o.brace) }));
    expect([pa.seat, pb.seat]).toEqual([0, 1]);
    expect(others.filter((id) => g.s.players.get(id)!.seat === 1)).toHaveLength(1);
    return t;
  };
  const fresh = pull({}), loose = pull({ sat: 10 });
  expect(loose).toBeLessThan(fresh * 0.6);
  expect(pull({ gift: true })).toBeGreaterThan(fresh * 1.15);
  expect(pull({ hands: 2 })).toBeLessThan(fresh * 0.8);
  expect(pull({ brace: true })).toBeGreaterThan(fresh * 1.5);
});

test("sitting out frees the seat for the other players and clears the pull", () => {
  const g = contestedCar();
  g.run(0.4, holdPull);
  expect([g.p(0).seat, g.p(1).seat, g.p(2).pulls]).toEqual([1, 1, 1]);
  expect(g.s.cars[0].who).toBe("p0");
  g.sim.leaveMatch("p0");
  g.run(0.1, holdPull);
  expect(g.s.cars[0].tug).toBe(0);
  expect([...g.s.players.values()].map((p) => p.seat)).toEqual([0, 1, 1]);
  expect(g.p(2).pulls).toBe(0);
});

test("a pull starts over when the seat changes hands in one step", () => {
  const g = game(6);
  g.clear(); g.sim.alarm();
  for (const id of ["p0", "p1", "p2", "p3"]) g.put(id, g.sim.ground.dock(0));
  g.press("p0", { a: true });
  g.run(0.5);
  g.press("p1", { a: true });
  g.run(1, holdPull);
  const c = g.s.cars[0];
  expect(c.who).toBe("p0");
  expect(c.tug).toBeGreaterThan(0.4);
  g.sim.leaveMatch("p0");
  g.run(DT, (id) => ({ a: id === "p2" || id === "p3" }));
  expect(g.p(3).seat).toBe(1);
  expect(c.who).toBe("p1");
  expect(c.tug).toBeLessThan(0.02);
});

test("resisting pulls and throwing junk work from the start of each robbery", () => {
  const g = game(3), driver = "p0", passenger = "p1", rival = "p2";
  for (const round of [1, 2]) {
    expect(g.s.heist).toBe(round);
    g.clear();
    // In the second building the alarm rings earlier.
    if (round === 1) g.run(5);
    g.sim.alarm();
    for (const id of [driver, passenger, rival]) g.put(id, g.sim.ground.dock(0));
    g.press(driver, { a: true });
    g.press(passenger, { a: true });
    g.run(0.3, holdPull);
    const tug = g.s.cars[0].tug;
    expect(tug).toBeGreaterThan(0);
    g.run(0.3, (id) => ({ a: id === driver || id === rival }));
    const resisted = g.s.cars[0].tug - tug;
    expect(resisted).toBeGreaterThan(0);
    expect(resisted, "round " + round).toBeLessThan(tug * 0.7);
    g.put(rival, g.floor());
    g.s.clock = 0.01;
    g.run(g.sim.mode.door + DT * 3);
    expect(g.s.stage).toBe("chase");
    g.press(driver, { c: true });
    expect(g.p(0).seat).toBe(1);
    g.press(driver, { a: true });
    expect(g.saw("junk")).toBe(round);
    if (round === 1) g.run(g.s.clock + g.sim.mode.tally + g.sim.mode.plan + DT * 4);
  }
});

test("the last fifteen seconds are a fight for contested cars only", () => {
  let cars = 0, fights = 0, late = 0;
  for (const people of [4, 6, 8, 12]) for (let seed = 1; seed <= 4; seed++) {
    let on = false;
    const r = playMatch(defaultContent(), "job", ["museum", "villa", "hotel", "bank"][seed % 4], seed, Array(people).fill("clever"), (sim) => {
      if (on) return;
      on = true; Object.assign(sim, { emit: (f: Fx) => {
        if (sim.stage === "alarm" && (f.k === "pull" || f.k === "kick")) {
          expect(sim.state.cars[f.n - 1].duo).toBe(false);
          if (sim.state.clock < 15) fights++;
        }
        // Nobody stands at a car with a free seat and something in his hands that does not go in.
        if (f.k === "shut") sim.state.cars.forEach((c, i) => { if ([...sim.state.players.values()].filter((p) => p.seat === i + 1).length < c.seats && sim.people().some(([, p]) => !p.seat && p.hold && p.team === i + 1 && sim.ground.gap(i, p.x, p.y) < 1.1)) late++; });
      } });
    });
    cars += [...r.sim.state.cars].filter((c) => !c.duo).length;
  }
  expect(fights / cars).toBeGreaterThan(3.2);
  expect(late).toBe(0);
}, 60_000);

test("a car drives out of town, loses something at every bin, and throws things at the police", () => {
  const drive = (input: Partial<Command>, bins = true) => {
    const g = game(4); g.clear(); g.sim.alarm();
    const [[a, p]] = g.crew(1), d = g.sim.ground.dock(0), far = { x: g.sim.ground.place.w / 2, y: g.sim.ground.place.h / 2 };
    for (const [k] of g.s.players) if (k !== a) g.put(k, g.sim.ground.near(far.x, far.y));
    for (let i = 0; i < 8; i++) { const l = g.sim.addLoot("bag", d.x, d.y, 0, 7); g.sim.things.get(l)!.trail.set(a, 1); g.sim.stow(0, l); }
    g.put(a, d); g.press(a, { a: true });
    if (!bins) g.s.bins.forEach((_, i) => { g.s.bins[i] = 1; });
    g.s.clock = 0.01; g.run(0.05 + g.sim.mode.door);
    for (let t = 0; g.s.stage === "chase" && t < g.sim.mode.chase + 1; t += DT * 2) { g.run(DT, (k) => (k === a ? input : {})); g.run(DT); }
    return { left: g.s.cars[0].things, x: p.x, y: p.y, w: g.sim.ground.place.w, h: g.sim.ground.place.h, blocks: g.saw("block"), police: g.fx.filter((f) => f.k === "hit" && f.n === 4).length };
  };
  const idle = drive({}), busy = drive({ a: true }), clear = drive({ a: true }, false);
  expect(idle.x < 0 || idle.y < 0 || idle.x > idle.w || idle.y > idle.h).toBe(true);
  expect(idle.blocks).toBe(1);
  expect(idle.police).toBeGreaterThan(0); expect(busy.police).toBeLessThan(idle.police);
  expect(idle.left).toBeGreaterThanOrEqual(4);
  expect(clear.left).toBe(8);
});

test("every building has one prize, and everybody hears who has it", () => {
  for (const level of ["museum", "villa", "hotel", "bank"]) {
    const g = game(6); g.sim.setLevel(level);
    const all = [...g.s.loot].filter(([, l]) => l.prize);
    expect(all.length, level).toBe(1);
    const [[a, p]] = g.crew(1), [b, q] = g.crew(2)[0], [id] = all[0];
    g.sim.grab(a, p, id); g.sim.letGo(a); g.sim.grab(a, p, id); g.sim.grab(b, q, id);
    expect(g.fx.filter((f) => f.k === "prize").map((f) => (f as { a: number }).a)).toEqual([1, 2]);
    g.sim.things.get(id)!.trail.set(a, 1); g.sim.stow(0, id);
    expect(g.s.got).toBe(1);
  }
});

test("the ones without a seat hold on to the bumper or throw cones, and the money is shared like that", () => {
  const g = game(6); g.clear(); g.sim.alarm();
  // Isolate how the original $60k is split from the damage taken during the chase.
  g.sim.rules.gateLoss = g.sim.rules.impactLoss = 0;
  const [[a, pa], [b, pb], [c, pc]] = g.crew(1), d = g.sim.ground.dock(0), car = g.sim.ground.place.cars[0];
  for (const [k] of g.crew(2)) g.put(k, { x: car.x < 10 ? g.sim.ground.place.w - 9 : 9, y: g.sim.ground.place.h / 2 });
  const loot = g.sim.addLoot("safe", d.x, d.y, 0, 60); g.sim.things.get(loot)!.trail.set(c, 1); g.sim.stow(0, loot);
  g.put(a, d); g.press(a, { a: true });
  g.put(b, { x: car.x - Math.cos(car.a) * 3.2, y: car.y - Math.sin(car.a) * 3.2 });
  g.put(c, g.floor());
  // First everybody looks at who has no seat.
  g.s.clock = 0.01; g.run(DT * 2);
  expect([g.s.stage, pa.end, pb.end, pc.end]).toEqual(["door", "seat", "left", "left"]);
  g.run(g.sim.mode.door + DT * 2);
  expect(g.s.stage).toBe("chase");
  expect([pa.seat, pb.bumper, pc.left]).toEqual([1, 1, true]);
  // The bumper swings, so lean back to the middle.
  g.s.bins.forEach((_, i) => { g.s.bins[i] = 1; });
  while (g.s.stage === "chase") g.run(DT);
  expect(g.s.stage).toBe("tally");
  expect([pa.take, pb.take, pc.take].map(Math.round)).toEqual([20, 12, 18]);
  expect(g.crew(2).every(([, p]) => p.take === 0)).toBe(true);
});

test("a car without anybody in it stays, with everything in it", () => {
  const g = game(4); g.clear();
  const d = g.sim.ground.dock(0), loot = g.sim.addLoot("bag", d.x, d.y, 0, 50); g.sim.things.get(loot)!.trail.set(g.crew(1)[0][0], 1); g.sim.stow(0, loot);
  g.sim.alarm(); g.s.clock = 0.01; g.run(1.5 + g.sim.mode.door);
  expect(g.s.stage).toBe("tally");
  expect([...g.s.players.values()].every((p) => p.take === 0)).toBe(true);
});

test("once every seat is taken there is one last chance, and it is in slow motion", () => {
  const g = game(6); g.clear(); g.sim.alarm();
  for (const t of [1, 2]) for (const [a] of g.crew(t).slice(0, 2)) {
    expect(g.saw("full")).toBe(0);
    g.put(a, g.sim.ground.dock(t - 1)); g.press(a, { a: true });
  }
  expect(g.saw("full")).toBe(1);
  expect(g.s.clock).toBeLessThanOrEqual(g.sim.rules.rush);
  g.s.clock = g.sim.rules.slowAt + 0.01; g.run(DT * 3);
  expect(g.s.slow).toBeCloseTo(g.sim.rules.slow);
  const before = g.s.clock; g.run(0.5);
  expect(before - g.s.clock).toBeCloseTo(0.5 * g.sim.rules.slow, 1);
  g.run(3.5);
  expect([g.s.stage, g.s.slow]).toEqual(["door", 1]);
});

test("whoever dashes into a desk goes through it, and everybody hears that", () => {
  const g = game(4), P = g.sim.ground.place; g.clear();
  let cell = -1, from = { x: 0, y: 0 }, way = 0;
  for (let i = 0; i < P.cells.length && cell < 0; i++) if (P.cells[i] === CELL.LOW) for (const d of [-1, 1]) { const x = i % P.w + 0.5, y = Math.floor(i / P.w) + 0.5; if (g.sim.ground.clear(x + d * 1.1, y, 0.34)) { cell = i; from = { x: x + d * 1.1, y }; way = -d; } }
  g.put("p0", from); g.p(0).aim = way > 0 ? 0 : Math.PI;
  const heat = g.s.heat;
  g.press("p0", { mx: way, b: true }); g.run(0.2, (id) => (id === "p0" ? { mx: way } : {}));
  expect([...g.s.broken]).toEqual([cell]);
  expect(g.sim.ground.solid(cell % P.w + 0.5, Math.floor(cell / P.w) + 0.5)).toBe(false);
  expect(g.s.heat).toBeGreaterThan(heat);
});

test("a guard sees to the edge of the light, including during an alarm or a blackout", () => {
  const g = game(2, (c) => { c.levels.museum.guards = 1; c.world.main.guardSight = 4; });
  const guard = g.s.guards[0], at = g.floor();
  Object.assign(guard, { x: at.x - 2, y: at.y, a: 0 });
  for (const alarm of [false, true]) {
    if (alarm) g.sim.alarm();
    for (const dark of [0, 1]) {
      g.s.dark = dark;
      const far = guardSight(g.sim.rules, g.s);
      expect(far).toBeCloseTo((alarm ? 4.6 : 4) * (dark ? 0.42 : 1));
      for (const offset of [-0.05, 0.05]) {
        g.put("p0", { x: guard.x + far + offset, y: guard.y });
        expect(g.sim.guards.sees(guard, g.p(0))).toBe(offset < 0);
      }
    }
  }
});

test("a laser beeps for whoever walks through it, but only while it is on", () => {
  for (const on of [true, false]) {
    const g = game(4); g.clear();
    const l = g.sim.ground.place.lasers[0], R = g.sim.rules;
    expect(l).toBeDefined();
    while (laserOn(l, g.sim.now, R) !== on || laserOn(l, g.sim.now + 0.1, R) !== on) g.run(DT);
    g.put("p0", { x: (l.x + l.x2) / 2, y: (l.y + l.y2) / 2 }); g.run(DT * 2);
    expect(g.saw("laser")).toBe(on ? 1 : 0);
  }
});

test("loud crews get the alarm early", () => {
  const g = game(4), at = g.floor();
  for (let i = 0; i < 40 && g.s.stage === "quiet"; i++) { g.sim.noise(at.x, at.y, 9); g.run(DT); }
  expect(g.s.stage).toBe("alarm");
  expect(g.sim.now).toBeLessThan(5);
});

test("a cone from somebody who was left behind knocks people off, and pays", () => {
  const g = game(6); g.clear(); g.sim.alarm();
  const [[a], [b, pb], [c, pc]] = g.crew(1), car = g.sim.ground.place.cars[0];
  g.put(a, g.sim.ground.dock(0)); g.press(a, { a: true });
  g.put(b, { x: car.x - Math.cos(car.a) * 3.2, y: car.y - Math.sin(car.a) * 3.2 });
  g.s.clock = 0.01; g.run(0.3 + g.sim.mode.door);
  expect(pb.bumper).toBe(1);
  g.put(c, g.sim.ground.near(pb.x - Math.cos(car.a) * 2.5, pb.y - Math.sin(car.a) * 2.5)); pc.aim = Math.atan2(pb.y - pc.y, pb.x - pc.x);
  pc.left = true; pc.bumper = 0; pc.fixed = false;
  g.sim.getaway.throwCone(c, pc); g.run(0.6);
  expect([pb.bumper, pb.left, pc.take]).toEqual([0, true, g.sim.rules.coneScore]);
});

test("a law can blow somebody off a piano, and trading places leaves the piano but not the bag", () => {
  const g = game(6), at = g.floor(); g.clear();
  const big = g.sim.addLoot("chandelier", at.x, at.y, 0, 38), bag = g.sim.addLoot("bag", at.x, at.y, 0, 7), [[a, p], [b, q]] = g.crew(1);
  const hold = () => { g.put(a, { x: at.x + 1.1, y: at.y }); g.sim.grab(a, p, big); g.run(DT * 2); };
  hold();
  p.vx = g.sim.law.push() * 2; const x = p.x; g.run(0.6);
  expect(p.hold).toBe(""); expect(p.x).toBeGreaterThan(x + 0.5);
  hold(); g.put(b, at); g.sim.grab(b, q, bag);
  g.sim.law.moved!(a, 0, 0); g.sim.law.moved!(b, 0, 0);
  expect([p.hold, q.hold]).toEqual(["", bag]);
  // Nobody is taken out of a car.
  expect(g.sim.law.free!(a)).toBe(true); p.seat = 1; expect(g.sim.law.free!(a)).toBe(false);
});

test("people may join, leave and start again at any moment", () => {
  for (let seed = 1; seed <= 6; seed++) {
    const g = game(5, (c) => { for (const l of Object.values(c.levels)) l.guards = 2; for (const m of Object.values(c.modes)) { m.quiet = 20; m.getaway = 12; } }, seed), rng = rngFrom(seed);
    let n = 5;
    g.sim.setBots(3);
    for (let t = 0; t < 120; t++) {
      g.run(1, () => ({ mx: rng() * 2 - 1, my: rng() * 2 - 1, a: rng() < 0.3, b: rng() < 0.2, c: rng() < 0.1 }));
      const people = [...g.s.players].filter(([, p]) => !p.bot).map(([k]) => k);
      if (rng() < 0.12 && people.length > 1) g.sim.removePlayer(people[Math.floor(rng() * people.length)]);
      if (rng() < 0.12 && people.length < 8) { const id = `p${n++}`; g.sim.addPlayer(id, id); g.sim.enter(id); }
      if (rng() < 0.03) g.sim.leaveMatch(people[0]);
      if (rng() < 0.02) g.sim.setLevel("bank");
      if (rng() < 0.02) { g.sim.toLobby(); g.run(0.5); g.sim.startMatch(); }
      for (const [k, p] of g.s.players) {
        expect(Number.isFinite(p.x + p.y + p.take + p.lean), k).toBe(true);
        if (p.inGame && g.s.phase === "playing") { expect(p.team).toBeGreaterThan(0); expect(p.team).toBeLessThanOrEqual(g.s.cars.length); }
        if (p.hold) expect(g.s.loot.has(p.hold)).toBe(true);
      }
      for (const [k, l] of g.s.loot) if (l.state === 1) expect(g.sim.carriers(k).length).toBeGreaterThan(0);
    }
  }
}, 30_000);

test("robberies end in time, with everybody on a place of their own", () => {
  for (const [mode, most] of [["job", 180], ["evening", 600]] as const) for (const people of [2, 6, 12]) for (let seed = 1; seed <= (mode === "job" ? 2 : 1); seed++) {
    const r = playMatch(defaultContent(), mode, ["museum", "villa", "hotel", "bank"][seed % 4], seed, Array(people).fill("clever"));
    expect(r.seconds).toBeLessThan(most);
    // A place is only shared by people who all got nothing.
    const list = (r.result as MatchResult).players.map((p) => ({ place: p.place, money: r.sim.state.players.get(p.id)!.kos })), first = Math.max(...list.map((p) => p.place));
    expect(list.map((p) => 1 + list.filter((q) => q.place < p.place).length)).toEqual(list.map((p) => p.place));
    for (const p of list) if (list.filter((q) => q.place === p.place).length > 1) expect([p.money, p.place]).toEqual([0, first]);
    expect(Math.max(...r.scores)).toBeGreaterThan(20);
  }
}, 60_000);

test("no simple trick beats a crew that does everything", () => {
  const levels = ["museum", "villa", "hotel", "bank"], N = 4;
  for (const how of Object.keys(TRICKS)) {
    // Somebody alone, and a whole crew with only this idea.
    let place = 0, wins = 0;
    for (let i = 0; i < N; i++) {
      const whole = i % 2 === 1, r = playMatch(defaultContent(), "job", levels[i % 4], 50 + i, [how, ...Array(5).fill("clever")], undefined, whole), team = r.sim.state.players.get("p0")!.team;
      const mine = whole ? r.places.filter((_, k) => r.sim.state.players.get(`p${k}`)!.team === team) : [r.places[0]];
      place += mine.reduce((a, b) => a + b) / mine.length / N; wins += Number(mine.includes(1));
    }
    expect(place, how).toBeGreaterThan(3.5);
    expect(wins, how).toBeLessThanOrEqual(1);
  }
}, 60_000);

test("the advertised theft takes the best portable item once, sounds the alarm and cannot earn another tip", () => {
  const g = game(), [[a, p], [b, q]] = g.crew(2), d = g.sim.ground.dock(0), c = g.s.cars[0];
  g.clear();
  for (const [k] of g.s.players) g.put(k, g.sim.ground.dock(0, 3.5));
  for (const [kind, value] of [["safe", 60], ["bag", 7], ["crown", 20]] as const) {
    const id = g.sim.addLoot(kind, d.x, d.y, 0, value);
    g.s.loot.get(id)!.prize = kind === "crown";
    g.sim.stow(0, id);
  }
  expect(c.haul).toBe(20);
  g.put(a, d); g.put(b, d);
  g.run(DT, () => ({ a: true }));
  g.run(g.sim.rules.stealTime);
  expect([c.total, c.haul, g.s.got]).toEqual([67, 7, 0]);
  expect(g.s.heat).toBeGreaterThan(0);
  expect(g.s.loot.get(p.hold)?.prize).toBe(true);
  expect(q.hold).toBe("");
  expect(g.sim.offer(a, p).what).toBe("drop");
  g.press(a, { a: true });
  expect(p.take).toBe(0);
});

test("a guard can cut in front of a distant getaway car only once", () => {
  const g = game(4), [[a, p]] = g.crew(1), [[b, q]] = g.crew(2);
  g.clear(); g.sim.alarm();
  g.put(a, g.sim.ground.dock(0)); g.press(a, { a: true });
  const from = g.sim.ground.dock(1);
  g.put(b, from); g.s.clock = 0.01; g.run(g.sim.mode.door + 0.2);
  expect([p.seat, q.left, q.shortcut]).toEqual([1, true, true]);
  const ahead = g.sim.getaway.spot(0, -g.sim.rules.shortcut, -2.6);
  g.press(b, { c: true });
  expect(Math.hypot(q.x - ahead.x, q.y - ahead.y)).toBeLessThan(1);
  expect(g.sim.ground.clear(q.x, q.y, 0.3)).toBe(true);
  g.put(b, from); g.run(0.2); g.press(b, { c: true });
  expect(q.shortcut).toBe(false);
  expect(g.saw("shortcut")).toBe(1);
});

test("a bumper beats staying behind even after more arrests, but a seat beats both", () => {
  const g = game(3);
  g.p(0).end = "left"; g.p(1).end = "bumper"; g.p(2).end = "seat";
  g.p(1).falls = 2; g.p(2).falls = 3;
  expect(g.sim.ranking().map(([, p]) => p.end)).toEqual(["seat", "bumper", "left"]);
});

test("timing a bumper brace saves one kick, and an expired brace cannot stop it", () => {
  for (const timely of [true, false]) {
    const g = contestedCar(), rider = g.p(2), car = g.s.cars[0];
    g.put("p2", g.sim.getaway.spot(0, 2.5));
    g.s.bins.forEach((_, i) => { g.s.bins[i] = 1; });
    g.s.clock = 0.01; g.run(g.sim.mode.door + 0.1);
    expect(rider.bumper).toBe(1);
    expect(rider.can).toBe("brace");
    g.press("p2", { a: true });
    expect(rider.guard).toBeGreaterThan(0);
    g.run(timely ? 0.2 : g.sim.rules.guardTime + 0.1);
    expect(rider.guard > 0).toBe(timely);
    expect(rider.bumper).toBe(1);
    rider.lean = car.side + 1;
    g.press("p0", { b: true });
    expect(rider.guard).toBe(0);
    expect(g.saw("saved")).toBe(timely ? 1 : 0);
    expect(rider.bumper).toBe(timely ? 1 : 0);
    if (timely) {
      rider.lean = car.side + 1;
      g.press("p1", { b: true });
      expect(rider.bumper).toBe(0);
    }
    expect(g.saw("fall")).toBe(1);
  }
});

test("an idle passenger leaves the wheel to the driver, and the bumper is safe after the jump", () => {
  const g = game(6), [[a], [b], [c, rider]] = g.crew(1);
  g.clear(); g.sim.alarm();
  for (const id of [a, b]) { g.put(id, g.sim.ground.dock(0)); g.press(id, { a: true }); }
  g.put(c, g.sim.getaway.spot(0, 2.5));
  g.s.bins.forEach((_, i) => { g.s.bins[i] = 1; });
  g.s.clock = 0.01; g.run(g.sim.mode.door + 0.1);
  const car = g.s.cars[0], road = g.sim.getaway.spot(0).a;
  expect(rider.bumper).toBe(1);
  g.run(0.3, (id) => id === a ? { mx: -Math.sin(road), my: Math.cos(road) } : {});
  expect(car.side).toBeLessThan(-0.9);
  while (g.s.stage === "chase" && !car.escaped) g.run(DT);
  expect(car.escaped).toBe(true);
  rider.lean = car.side + 1;
  g.press(a, { b: true });
  expect(rider.bumper).toBe(1);
  expect(g.saw("kick")).toBe(0);
});

import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { TICK_RATE } from "../../../core/shared/config.ts";
import { defaultContent } from "../library.ts";
import { IDLE, type Command, type Fx } from "../schema.ts";
import { HeistSim } from "../sim.ts";

const dt = 1 / TICK_RATE;

function job(opponents = 0) {
  const content = defaultContent(), effects: Fx[] = [];
  content.modes.job.countdown = 0;
  content.levels.museum.guards = 0;
  const sim = new HeistSim({ content, rng: rngFrom(41), emit: f => effects.push(f) });
  sim.toLobby();
  sim.setMode("job"); sim.setLevel("museum");
  const a = sim.addPlayer("a", "Ada"), b = sim.addPlayer("b", "Bert");
  sim.setBots(opponents);
  sim.startMatch();
  const s = sim.state;
  s.botMode = "still";
  const car = s.cars[a.team - 1];
  function step(first: Partial<Command> = {}, second: Partial<Command> = {}) {
    sim.apply("a", { ...IDLE, ...first }, dt);
    sim.apply("b", { ...IDLE, ...second }, dt);
    sim.tick(dt);
  }
  step();
  function load(...values: number[]) {
    for (const value of values) sim.stock[a.team - 1].push({ kind: "vase", value, prize: false, by: new Map([["b", 1]]) });
    sim.count(a.team - 1);
  }
  function board() {
    sim.alarm();
    step({ a: true }, { a: true });
    step();
    expect([a.seat, b.seat, car.driver]).toEqual([a.team, a.team, "a"]);
  }
  function leave() {
    s.clock = dt / 2; step();
    expect(s.stage).toBe("door");
    s.clock = dt / 2; step();
    expect(s.stage).toBe("chase");
  }
  return { sim, s, a, b, car, effects, load, step, board, leave };
}

test.each([0, 1, 5, 10])("two friends keep both seats with %i bot opponents", count => {
  const { sim, a, b, car, board } = job(count);
  expect(sim.people()).toHaveLength(2 + count);
  expect(a.team).toBe(b.team);
  expect(car.duo).toBe(true);
  expect(car.seats).toBe(2);
  const opponent = sim.people().find(([, p]) => p.bot);
  if (opponent) {
    const [id, rival] = opponent;
    expect(rival.team).not.toBe(a.team);
    sim.alarm();
    sim.getaway.sit(id, rival, a.team);
    sim.getaway.sit("b", b, rival.team);
    expect([rival.seat, b.seat]).toEqual([0, 0]);
  }
  board();
  if (opponent) {
    const [id, rival] = opponent;
    Object.assign(rival, sim.ground.dock(a.team - 1));
    expect(sim.offer(id, rival).what).not.toBe("pull");
  }
});

test("swapping jobs restores the remaining alarm time, never an extra full alarm", () => {
  const { sim, s, a, b, car, step, board } = job();
  board();
  step({ a: true });
  expect(a.seat).toBe(a.team);
  expect(s.clock).toBeLessThanOrEqual(sim.rules.boarded);
  step({ c: true });
  expect(a.seat).toBe(0);
  expect(car.driver).toBe("b");
  expect(s.clock).toBeGreaterThan(sim.rules.boarded);
  expect(s.clock).toBeCloseTo(sim.mode.getaway - 4 * dt);
  step({ a: true });
  expect([a.seat, b.seat, car.driver]).toEqual([a.team, a.team, "b"]);
  for (let n = 0; n < Math.ceil(sim.rules.boarded / dt) + 1; n++) step();
  expect(s.stage).toBe("chase");
  expect(car.gone).toBe(true);
});

test("after a bag auto-loads you can board without inching forward again", () => {
  const { sim, a, car, step } = job();
  const home = sim.ground.place.cars[a.team - 1], dock = sim.ground.dock(a.team - 1);
  const angle = Math.atan2(home.y - dock.y, home.x - dock.x);
  Object.assign(a, { x: dock.x - 0.6 * Math.cos(angle), y: dock.y - 0.6 * Math.sin(angle), aim: angle });
  const bag = sim.addLoot("bag", a.x, a.y, 0, 7);
  sim.grab("a", a, bag);
  step();
  expect(car.things).toBe(1);
  sim.alarm();
  expect(sim.offer("a", a).what).toBe("sit");
  step({ a: true });
  expect(a.seat).toBe(a.team);
});

test("only the driver steers and only the lookout throws when both are aboard", () => {
  const { sim, a, s, car, board, leave, step, effects } = job();
  board(); leave();
  const angle = sim.getaway.spot(a.team - 1).a;
  const mx = -Math.sin(angle), my = Math.cos(angle);
  for (let i = 0; i < 6; i++) step({ mx, my }, { mx: -mx, my: -my });
  expect(car.side).toBeLessThan(0);
  car.gap = 1;
  step({ a: true, b: true });
  expect(car.gap).toBeCloseTo(1);
  step({}, { a: true });
  expect(car.gap).toBeGreaterThan(1);
  expect(effects.filter(f => f.k === "junk").map(f => f.id)).toEqual(["b"]);
  expect(s.stage).toBe("chase");
});

test("guard prevents one real spill, goes on cooldown and keeps the trunk and payout in sync", () => {
  const { sim, a, b, s, car, board, load, leave, step, effects } = job();
  load(4, 10, 20, 30); board(); leave();
  car.gap = 0.1; step({}, { b: true });
  expect(car.total).toBe(64);
  expect(b.guard).toBe(0);
  expect(b.dashCd).toBeGreaterThan(0);
  step();
  car.gap = 0.1; step({}, { b: true });
  expect([car.total, car.things]).toEqual([60, 3]);
  expect(JSON.parse(car.cargo)).toEqual([["vase", 3, 60]]);
  expect(effects.filter(f => f.k === "saved")).toHaveLength(1);
  expect(effects.filter(f => f.k === "spill")).toHaveLength(1);
  s.clock = dt / 2; step();
  expect(s.stage).toBe("tally");
  expect(a.cut).toBe(30); expect(b.cut).toBe(30);
  expect(a.take).toBe(a.cut);
  expect(b.bonus).toBe(60 * sim.rules.carryShare);
  expect(b.take).toBe(b.cut + b.bonus);
});

test("a full pair drives before rival crews finish boarding, with no second launch or camera stop", () => {
  const { sim, a, b, car, s, step, board, load, effects } = job(5);
  load(12); board();
  const start = car.s;
  for (let i = 0; i < TICK_RATE; i++) step();
  expect(s.stage).toBe("alarm");
  expect(car.gone).toBe(true);
  expect(car.s).toBeGreaterThan(start + 1);
  expect([a.seat, b.seat]).toEqual([a.team, a.team]);
  const where = car.s;
  step({ c: true }, { b: true });
  expect(a.seat).toBe(a.team);
  expect(b.guard).toBeGreaterThan(0);
  s.clock = dt / 2; step();
  expect(s.stage).toBe("chase");
  expect(car.s).toBeGreaterThan(where);
  expect(b.guard).toBeGreaterThan(0);
  expect(effects.filter(f => f.k === "go")).toHaveLength(1);
  expect(sim.mode.chase).toBeGreaterThanOrEqual(30);
});

test("the first driver can rescue a partner, start moving, then pick up both partner and loot at the bay", () => {
  const { sim, a, b, car, s, step, effects } = job();
  sim.alarm();
  step({ a: true });
  step();
  b.cuffs = 5; b.fixed = true;
  step({ a: true });
  expect(b.cuffs).toBe(0);
  expect(b.safe).toBeGreaterThan(1);
  const at = sim.ground.dock(a.team - 1);
  Object.assign(b, { x: at.x + 5, y: at.y + 5 });
  for (let i = 0; i < 4 * TICK_RATE; i++) step();
  expect(s.stage).toBe("alarm");
  expect(car.gone).toBe(true);
  expect(car.s).toBeGreaterThan(sim.ground.place.cars[a.team - 1].s + 1);
  expect(sim.offer("b", b).what).not.toBe("zip");
  Object.assign(b, at);
  const id = sim.addLoot("bag", b.x, b.y, 0, 7);
  sim.grab("b", b, id);
  step();
  expect(car.things).toBe(1);
  expect(sim.offer("b", b).what).toBe("zip");
  step({}, { a: true });
  expect(b.seat).toBe(a.seat);
  expect(car.driver).toBe("a");
  expect(sim.offer("a", a).what).toBe("switch");
  expect(sim.offer("b", b).what).toBe("junk");
  car.gap = 0.1; step();
  expect(car.things).toBe(1);
  expect(car.total).toBeLessThan(7);
  for (let i = 0; i < TICK_RATE; i++) step();
  expect(s.stage).toBe("chase");
  expect(effects.filter(f => f.k === "go")).toHaveLength(1);
});

test("a lookout can open a gate only in the marked lane, and the driver must stay there to cash in", () => {
  for (const miss of ["none", "wrong lane", "no lookout", "leave lane"]) {
    const { sim, car, step, board, load, leave, effects } = job();
    load(10); board(); leave();
    car.gate = car.s + 6; car.lane = 1;
    car.side = miss === "wrong lane" ? -0.95 : 0.95;
    step({ c: true });
    expect(car.open).toBe(false);
    step({}, { c: miss !== "no lookout" });
    expect(car.open).toBe(miss === "none" || miss === "leave lane");
    if (miss === "leave lane") car.side = -0.95;
    for (let i = 0; i < TICK_RATE && !car.passed; i++) step();
    expect(car.passed).toBe(1);
    expect(car.cleared).toBe(miss === "none" ? 1 : 0);
    expect(effects.some(f => f.k === (miss === "none" ? "clear" : miss === "no lookout" ? "closed" : "crash"))).toBe(true);
    expect(car.gateCash).toBeCloseTo(miss === "none" ? sim.rules.gateCash + 10 * sim.rules.cleanGate : 0);
    expect(car.total - car.gateCash).toBeCloseTo(10 * (miss === "none" ? 1 : 1 - sim.rules.gateLoss));
    expect(JSON.parse(car.cargo)[0][2]).toBeCloseTo(car.total - car.gateCash, 1);
    expect(car.open).toBe(false);
  }
});

test("even the shortest configured route gives both partners a gate before leaving town", () => {
  const { sim, car, step, board, leave } = job();
  sim.mode.chase = 4;
  sim.rules.roadSpeed = 16;
  board(); leave();
  expect(car.gate).toBeGreaterThan(car.s);
  expect(car.gate).toBeLessThan(car.out);
  for (let i = 0; i < TICK_RATE * 4 && !car.passed; i++) {
    step({ a: car.side * car.lane < 0 && i % 20 === 0 }, { c: car.side * car.lane > 0.4 && i % 10 === 0 });
  }
  expect(car.cleared).toBe(1);
});

test("a delayed second tap keeps the car in gold, then Switch works normally after the gate", () => {
  const { car, step, board, leave } = job();
  board(); leave();
  car.gate = car.s + 13; car.lane = -1; car.side = 0.95;
  step({ a: true });
  for (let i = 0; i < TICK_RATE / 2; i++) step();
  expect(car.side).toBeLessThan(-0.4);
  step({ a: true }, { c: true });
  expect(car.open).toBe(true);
  for (let i = 0; i < 2 * TICK_RATE && !car.passed; i++) step();
  expect(car.cleared).toBe(1);
  expect(car.lane).toBe(0);
  step({ a: true });
  for (let i = 0; i < TICK_RATE / 2; i++) step();
  expect(car.side).toBeGreaterThan(0.4);
});

test("an empty car can still earn a shared payout, and the next gate cannot erase or multiply it", () => {
  const { sim, a, b, car, s, step, board, leave } = job();
  board(); leave();
  for (const open of [true, false, true]) {
    step();
    car.gate = car.s + 1.81; car.lane = 1; car.side = 0.95;
    step({}, { c: open });
  }
  expect(car.cleared).toBe(2);
  expect(car.total).toBeCloseTo(2 * sim.rules.gateCash);
  expect(car.things).toBe(0);
  s.clock = dt / 2; step();
  expect(a.take).toBeCloseTo(sim.rules.gateCash);
  expect(b.take).toBeCloseTo(sim.rules.gateCash);
});

test("if the lookout leaves the match the driver can work the gate", () => {
  const { sim, car, step, board, leave } = job();
  board(); leave();
  sim.removePlayer("b");
  car.gate = car.s + 3; car.lane = 1; car.side = 0.95;
  sim.apply("a", { ...IDLE, c: true }, dt);
  expect(car.open).toBe(true);
});

test("a single item stays aboard, but it takes damage unless guarded", () => {
  const { b, car, board, load, leave, step, effects } = job();
  load(7); board(); leave();
  car.gap = 0.1; step({}, { b: true });
  expect(b.guard).toBe(0);
  expect(car.total).toBe(7);
  expect(effects.some(f => f.k === "saved")).toBe(true);
  car.gap = 0.1; step();
  expect(car.total).toBeLessThan(7);
  expect(car.things).toBe(1);
});

test("a late partner climbs into the free seat even with bumpers disabled", () => {
  const { sim, a, b, car, leave, step } = job();
  sim.rules.bumpers = 0;
  sim.alarm(); step({ a: true });
  const door = sim.ground.dock(a.team - 1);
  Object.assign(b, { x: door.x + 5, y: door.y + 5 });
  leave();
  expect(b.left).toBe(true);
  expect(sim.offer("a", a).what).toBe("junk");
  Object.assign(b, sim.getaway.spot(a.team - 1, 2.45));
  expect(sim.offer("b", b).what).toBe("climb");
  step({}, { a: true });
  expect([b.seat, b.left, b.bumper, car.driver]).toEqual([a.team, false, 0, "a"]);
  expect(sim.offer("a", a).what).toBe("switch");
});

test("Shortcut plus a held Climb in recovers a partner without firing a cone at the driver", () => {
  const { sim, a, b, car, leave, step, effects } = job();
  sim.alarm(); step({ a: true });
  const door = sim.ground.dock(a.team - 1);
  Object.assign(b, { x: door.x + 5, y: door.y + 5 });
  leave();
  for (let i = 0; i < 6 * TICK_RATE && !b.shortcut; i++) step();
  expect(b.shortcut).toBe(true);
  step({}, { a: true, c: true });
  for (let i = 0; i < 5 * TICK_RATE && !b.seat; i++) step({}, { a: true });
  expect(effects.filter(f => f.k === "shortcut")).toHaveLength(1);
  expect(effects.some(f => f.k === "cone")).toBe(false);
  expect([b.seat, b.left, b.bumper, car.driver]).toEqual([a.team, false, 0, "a"]);
});

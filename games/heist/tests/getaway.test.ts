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
  expect(s.stage).toBe("door");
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

test("a protected final item never consumes guard or triggers a false save", () => {
  const { b, car, board, load, leave, step, effects } = job();
  load(7); board(); leave();
  car.gap = 0.1; step({}, { b: true });
  expect(b.guard).toBeGreaterThan(0);
  expect(car.total).toBe(7);
  expect(effects.some(f => f.k === "saved")).toBe(false);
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
  expect(sim.offer("a", a).what).toBe("");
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

import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { grabTarget, HOT, READY } from "../rules/bitterbal.ts";
import { distance, goalTable, nearTap, orderSize, points, spout, yard } from "../cheers.ts";
import { edgeRider, pushTarget } from "../rules/lift.ts";
import { IDLE, type Fx } from "../schema.ts";
import { PartySim } from "../sim.ts";

function round(mode: string, n = 3, level = "normal") {
  const content = defaultContent(), events: Fx[] = [], dt = 1 / 60;
  content.modes[mode].countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(5), emit: (e) => events.push(e) }), s = sim.state;
  sim.toLobby(); sim.setMode(mode); sim.setLevel(level); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(`f${i}`, `F${i}`);
  sim.startMatch();
  const run = (frames: number) => {
    for (let i = 0; i < frames; i++) {
      for (const id of s.players.keys()) sim.apply(id, IDLE, dt);
      sim.tick(dt);
    }
  };
  run(4);
  return { sim, s, events, run, people: [...s.players.values()], things: () => [...s.things.values()] };
}

describe("Cheers pub", () => {
  it.each([1, 2, 3, 6, 12])("sets up the bar, moving patrons and six numbered tables for %i players", (n) => {
    const { sim, s, things, run, people } = round("cheers", n);
    const taps = things().filter((t) => t.kind === "tap"), tables = things().filter((t) => t.kind === "table");
    const patrons = things().filter((t) => t.kind === "patron"), before = patrons.map(({ x, y }) => ({ x, y }));
    const { hx, hy } = yard(s.r);
    expect(taps.length).toBeGreaterThanOrEqual(3);
    expect(taps.every((t) => t.y < 0 && Math.abs(spout(t).y) <= hy)).toBe(true);
    expect(tables.map((t) => t.n).sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(patrons.length).toBeGreaterThan(0);
    expect(people).toHaveLength(n);
    for (const p of people) {
      expect(nearTap(s, p, sim.content.cheers.main)).toBeDefined();
      for (const size of [1, 2, 3]) expect(goalTable(s, p, size)?.v).toBe(size);
      expect(tables.every((t) => distance(p, t) >= t.r + sim.radius - 0.001)).toBe(true);
      expect(Math.abs(p.x) + sim.radius).toBeLessThanOrEqual(hx + 0.001);
      expect(Math.abs(p.y) + sim.radius).toBeLessThanOrEqual(hy + 0.001);
    }
    run(60);
    expect(patrons.some((p, i) => distance(p, before[i]) > 0.5)).toBe(true);
    expect(patrons.every((p) => Math.abs(p.x) < hx && Math.abs(p.y) < hy)).toBe(true);
    expect(people.every((p) => p.meter === 0 && p.score === 0)).toBe(true);
  });

  it.each(["small", "normal", "big"])("can walk an entire circuit of the %s pub and serve all six tables", (level) => {
    const { sim, s, people: [p], things } = round("cheers", 1, level), C = sim.content.cheers.main;
    // Isolate the walkable layout. The full shifts below include collisions.
    for (const t of things()) if (t.kind === "patron") sim.remove(t);
    const taps = things().filter((t) => t.kind === "tap"), served: number[] = [];
    const dt = 1 / 60;
    const walk = (to: { x: number; y: number }, arrived = () => distance(p, to) < 0.3) => {
      for (let i = 0; i < 4 * 60 && !arrived(); i++) {
        const d = Math.max(0.5, distance(p, to));
        sim.apply("f0", { ...IDLE, mx: (to.x - p.x) / d, my: (to.y - p.y) / d }, dt);
        sim.tick(dt);
      }
      expect(arrived(), "unreachable " + JSON.stringify(to)).toBe(true);
    };
    let score = 0;
    for (const size of [1, 2, 3, 1, 2, 3]) {
      const tap = taps[served.length % taps.length], table = goalTable(s, p, size)!;
      walk(spout(tap));
      expect(nearTap(s, p, C)).toBe(tap);
      for (let frame = 0; frame < 5 * 60 && p.tray < size; frame++) {
        sim.apply("f0", { ...IDLE, a: true }, dt);
        sim.tick(dt);
      }
      expect(p.tray).toBe(size);
      score += points(size, C);
      walk(table, () => p.score === score);
      expect(distance(p, table)).toBeLessThanOrEqual(table.r + C.serveRange);
      expect(distance(p, table)).toBeGreaterThanOrEqual(table.r + sim.radius - 0.001);
      served.push(table.n);
    }
    expect(served.sort()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(p.score).toBe(2 * (C.single + C.double + C.triple));
    expect(s.phase).toBe("playing");
  });

  it.each([2, 3, 6, 12])("%i bots finish a shift through traffic with repeat orders", (n) => {
    const content = defaultContent(), events: Fx[] = [];
    content.modes.cheers.countdown = 0;
    const sim = new PartySim({ content, rng: rngFrom(8301), emit: (e) => events.push(e) }), s = sim.state;
    sim.toLobby(); sim.setMode("cheers"); sim.setBots(n); sim.startMatch();
    for (let i = 0; i < (content.cheers.main.time + 1) * 60 && s.phase === "playing"; i++) sim.tick(1 / 60);
    expect(s.phase).not.toBe("playing");
    expect(s.players.size).toBe(n);
    expect(events.some((e) => e.k === "do" && e.what === "spill")).toBe(true);
    const tables = [...s.things.values()].filter((t) => t.kind === "table");
    for (const [id, p] of s.players) {
      const orders = events.flatMap((e) => e.k === "do" && e.what === "serve" && e.id === id ? [e.n] : []);
      expect(orders.length, id).toBeGreaterThan(1);
      const sizes = orders.map((number) => orderSize(tables.find((t) => t.n === number)!));
      expect(p.score).toBe(sizes.reduce((sum, size) => sum + points(size, content.cheers.main), 0));
      expect(p.place).toBeGreaterThan(0);
    }
  });
});

it("Bitterbal shows when a hot serving can be grabbed", () => {
  const { sim, s, run, things, people: [p] } = round("bitterbal");
  run(90);
  const ball = things().find((t) => t.kind === "ball" && t.n === HOT)!;
  Object.assign(p, { x: ball.x + 1.2, y: ball.y });
  const id = grabTarget(s, p, sim.radius, sim.content.bitterbal.main.reach);
  expect(s.things.get(id)).toBe(ball);
  run(Math.floor((ball.a - s.timer) * 60) - 1);
  expect(ball.n).toBe(HOT);
  run(3);
  expect(ball.n).toBe(READY);
});

it("Lift marks the nearer suitcase or player and warns the rider nearest the edge", () => {
  const { s, things, people: [p, q, r] } = round("lift");
  const bag = things().find((t) => t.kind === "case")!, t = things().find((t) => t.kind === "lift")!;
  Object.assign(p, { x: 0, y: t.y, aim: 0, tag: 1 });
  Object.assign(q, { x: 1.4, y: t.y, tag: 1 });
  Object.assign(r, { x: -1.6, y: t.y, tag: 1 });
  Object.assign(bag, { x: 1, y: t.y });
  expect(pushTarget(s, p, 2)?.q).toBe(bag);
  bag.x = 1.5;
  expect(pushTarget(s, p, 2)?.q).toBe(q);
  expect(edgeRider(s, t)?.[1]).toBe(r);
});

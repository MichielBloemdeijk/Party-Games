import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { grabTarget, HOT, READY } from "../rules/bitterbal.ts";
import { spout, toastZone, yard } from "../rules/cheers.ts";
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
  const run = (frames: number, mash = false) => {
    for (let i = 0; i < frames; i++) {
      for (const id of s.players.keys()) sim.apply(id, mash && id === "f0" && i % 2 === 0 ? { ...IDLE, a: true } : IDLE, dt);
      sim.tick(dt);
    }
  };
  run(4);
  return { sim, s, events, run, people: [...s.players.values()], things: () => [...s.things.values()] };
}

describe("Cheers at the tap", () => {
  it("lets a full group make repeat deliveries, steal and block in the same game", () => {
    const content = defaultContent(), events: Fx[] = [];
    content.modes.cheers.countdown = 0;
    const sim = new PartySim({ content, rng: rngFrom(8301), emit: (e) => events.push(e) });
    sim.toLobby(); sim.setMode("cheers"); sim.setBots(6); sim.startMatch();
    for (let i = 0; i < 75 * 60 && sim.state.phase === "playing"; i++) sim.tick(1 / 60);
    const plays = (what: string, id?: string) => events.filter((e) => e.k === "do" && e.what === what && (!id || e.id === id));
    expect(plays("cheers").length).toBeGreaterThan(0);
    expect(plays("blocked").length).toBeGreaterThan(0);
    expect(plays("toast")).toHaveLength(1);
    for (const id of sim.state.players.keys()) expect(plays("bank", id).length).toBeGreaterThan(1);
  });

  it.each([2, 3, 6, 9, 11, 12])("rotates the taps for %i people, adding a giant tap for the double finale", (n) => {
    const { sim, s, run, people, things } = round("cheers", n), C = sim.content.cheers.main;
    let previous: ReturnType<typeof things> = [];
    for (let i = 1; i <= C.toasts; i++) {
      const taps = things().filter((t) => t.kind === "tap" && t.n);
      expect(taps).toHaveLength(Math.min(4, Math.ceil(n / C.perTap)) + Number(i === C.toasts));
      expect(taps.some((t) => t.target === "last")).toBe(i === C.toasts);
      expect(taps.some((t) => !previous.includes(t))).toBe(true);
      previous = taps;
      for (const t of taps) {
        const a = spout(t);
        for (const p of people) expect(Math.hypot(p.x - a.x, p.y - a.y)).toBeGreaterThan(a.r * C.tapRange);
      }
      s.clock = 0.02; run(6);
      expect(new Set(people.map((p) => p.tag)).size).toBe(1);
      if (i < C.toasts) expect(s.clock).toBeGreaterThan(0);
    }
  });

  it.each(["small", "normal", "big"])("cannot both fill and score by standing still on the %s map", (level) => {
    const { sim, s, run, people, things } = round("cheers", 3, level), C = sim.content.cheers.main;
    s.beat = C.toasts - 2; s.clock = 0.02;
    run(120);
    const zone = toastZone(s, C);
    for (const t of things().filter((t) => t.kind === "tap")) {
      const a = spout(t);
      expect(Math.hypot(a.x, a.y)).toBeGreaterThan(zone.r + C.tapRange);
    }
    expect(people.every((p) => p.meter === 0 && p.score === 0)).toBe(true);
  });

  it("can head straight home from the front fence without getting wedged behind a table", () => {
    const { sim, s, people: [p], things } = round("cheers", 1, "small");
    const { hx, hy } = yard(s.r), y = hy - sim.radius;
    for (let x = sim.radius - hx; x <= hx - sim.radius; x += sim.radius / 2) {
      if (things().some((t) => Math.hypot(x - t.x, y - t.y) < t.r + sim.radius)) continue;
      s.clock = 3;
      Object.assign(p, { x, y, mx: 0, my: 0, vx: 0, vy: 0, meter: 1 });
      const before = p.score;
      for (let i = 0; i < 120 && p.score === before; i++) {
        const d = Math.hypot(p.x, p.y);
        sim.apply("f0", { ...IDLE, b: true, mx: -p.x / d, my: -p.y / d }, 1 / 60);
        sim.tick(1 / 60);
      }
      expect(p.score, "starting at " + x).toBeGreaterThan(before);
    }
  });

  function contest(runner: number, last = false) {
    const g = round("cheers", 2), C = g.sim.content.cheers.main;
    if (last) {
      g.s.beat = C.toasts - 2; g.s.clock = 0.01;
      g.run(5);
    }
    const tap = g.things().find((t) => t.kind === "tap" && t.n && (!last || t.target === "last"))!, at = spout(tap);
    const x = Math.cos(tap.a), y = Math.sin(tap.a), p = g.people[runner], q = g.people[1 - runner];
    Object.assign(q, { x: at.x, y: at.y, meter: 0.3 });
    Object.assign(p, { x: at.x + x * 1.05, y: at.y + y * 1.05, meter: 0 });
    g.run(1);
    expect(tap.owner).toBe(`f${1 - runner}`);
    return { ...g, C, tap, at, p, q, x, y };
  }

  it.each([0, 1])("lets empty-handed runner %i shove the first arrival sideways and take either kind of tap", (runner) => {
    for (const last of [false, true]) {
      const { sim, s, events, run, C, tap, at, p, q, x, y } = contest(runner, last);
      for (let frame = 0; frame < 12; frame++) {
        for (const id of s.players.keys()) sim.apply(id, id === `f${runner}` ? { ...IDLE, mx: -x, my: -y } : IDLE, 1 / 60);
        sim.tick(1 / 60);
      }
      run(20);
      expect(events.filter((e) => e.k === "do" && e.what === "shoulder")).toHaveLength(1);
      expect(Math.hypot(q.x - at.x, q.y - at.y)).toBeGreaterThan(C.tapRange);
      expect(tap.owner).toBe(`f${runner}`);
      expect(p.meter).toBeGreaterThan(0);
      expect(q.stun).toBe(0);
    }
  });

  it("keeps a contested tap flowing and passes it on automatically when the first glass is full", () => {
    const { run, C, p, q, tap } = contest(0);
    const before = q.meter;
    run(60);
    expect(tap.v).toBe(2);
    expect(q.meter - before).toBeCloseTo(C.fill);
    expect(p.meter).toBe(0);
    run(45);
    expect(q.meter).toBe(1);
    expect(tap.owner).toBe("f0");
    expect(p.meter).toBeGreaterThan(0);
    expect(p.score + q.score).toBe(0);
  });

  it("pours faster at the giant barrel", () => {
    const { run, C, q } = contest(0, true), before = q.meter;
    run(15);
    expect(q.meter - before).toBeCloseTo(C.fill * C.giant / 4);
  });

  it("can fill after a missed clink and must release Cover to pour", () => {
    const { sim, run, people: [p], things } = round("cheers");
    const a = spout(things().find((t) => t.kind === "tap" && t.n)!);
    Object.assign(p, { x: a.x, y: a.y, meter: 0 });
    for (let i = 0; i < 30; i++) {
      sim.apply("f0", { ...IDLE, b: true }, 1 / 60);
      sim.tick(1 / 60);
    }
    expect(p.meter).toBe(0);
    run(60, true);
    expect(p.meter).toBeCloseTo(sim.content.cheers.main.fill);
    expect(p.dashCd).toBeGreaterThan(0);
    run(120);
    expect(p.meter).toBe(1);
    expect(p.score).toBe(0);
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

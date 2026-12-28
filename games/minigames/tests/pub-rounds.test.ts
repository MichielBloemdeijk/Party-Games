import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { grabTarget, HOT, READY } from "../rules/bitterbal.ts";
import { spout } from "../rules/cheers.ts";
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
  it.each([6, 9, 11, 12])("opens enough taps every round for %i people and keeps them clear of starting spots", (n) => {
    const { sim, s, run, people, things } = round("cheers", n), C = sim.content.cheers.main;
    for (let i = 1; i <= C.toasts; i++) {
      const taps = things().filter((t) => t.kind === "tap" && t.n);
      expect(taps).toHaveLength(i === C.toasts ? 1 : Math.round(n / C.perTap));
      for (const t of taps) {
        const a = spout(t);
        for (const p of people) expect(Math.hypot(p.x - a.x, p.y - a.y)).toBeGreaterThan(a.r * C.tapRange);
      }
      s.clock = 0.02; run(6);
      expect(new Set(people.map((p) => p.tag)).size).toBe(1);
      if (i < C.toasts) run(Math.ceil(C.party * 60));
    }
  });

  it("keeps the final tap out of reach from the middle seat in a small garden", () => {
    const { sim, s, run, people } = round("cheers", 3, "small");
    const C = sim.content.cheers.main;
    s.beat = C.toasts - 2; s.clock = 0.02;
    run(Math.ceil((C.party + 2) * 60));
    expect(people.map((p) => p.meter)).toEqual(people.map(() => C.start * (1 - C.drink)));
  });

  function contest(runner: number, last = false) {
    const g = round("cheers", 2), C = g.sim.content.cheers.main;
    if (last) {
      g.s.beat = C.toasts - 2; g.s.clock = 0.01;
      g.run(Math.ceil(C.party * 60) + 5);
    }
    const tap = g.things().find((t) => t.kind === "tap" && t.n)!, at = spout(tap);
    const x = Math.cos(tap.a), y = Math.sin(tap.a), p = g.people[runner], q = g.people[1 - runner];
    Object.assign(q, { x: at.x, y: at.y, meter: 0.3 });
    Object.assign(p, { x: at.x + x * 1.1, y: at.y + y * 1.1, meter: 0 });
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
    }
  });

  it("slows a crowded pour until the other glass leaves", () => {
    const { run, C, p, q, tap } = contest(0);
    const before = q.meter;
    run(240);
    expect(tap.v).toBe(2);
    expect(q.meter - before).toBeCloseTo(4 * C.fill * C.crowded);
    p.x = p.y = 0;
    const alone = q.meter;
    run(60);
    expect(q.meter - alone).toBeCloseTo(C.fill);
  });

  it("also clears the tap on a head-on clink instead of pinning the drinker against the barrel", () => {
    const { run, C, p, q, at } = contest(0);
    p.meter = C.least;
    run(30, true);
    expect(Math.hypot(q.x - at.x, q.y - at.y)).toBeGreaterThan(C.tapRange);
  });

  it("only fills a glass once its owner stops trying to clink", () => {
    const { sim, run, people: [p], things } = round("cheers");
    const a = spout(things().find((t) => t.kind === "tap" && t.n)!);
    Object.assign(p, { x: a.x, y: a.y, meter: 0 });
    run(240, true);
    expect(p.meter).toBeLessThan(0.05);
    run(Math.ceil(p.dashCd * 60));
    const settled = p.meter;
    run(60);
    expect(p.meter - settled).toBeCloseTo(sim.content.cheers.main.fill, 6);
    run(60);
    expect(p.meter).toBeGreaterThan(0.3);
  });

  it("shows each person's actual change after spillage and awards equal glasses the same bonus", () => {
    const { sim, s, events, run, people: [a, b, c] } = round("cheers");
    const C = sim.content.cheers.main;
    Object.assign(a, { x: 0, y: 0, meter: 0.4 });
    Object.assign(b, { x: 0, y: 1.2, meter: 0.8 });
    Object.assign(c, { x: 0, y: -2, meter: 0.2 });
    sim.apply("f0", { ...IDLE, a: true }, 1 / 60);
    const shared = 0.6 * (1 - C.slosh);
    for (const [what, before] of [["cheers", 0.4], ["shared", 0.8]] as const) {
      expect(events).toContainEqual(expect.objectContaining({ what, n: 100 + Math.round(100 * (shared - before)) }));
    }
    a.vx = b.vx = a.vy = b.vy = 0; s.clock = 0.01; run(2);
    expect(a.tag).toBe(Math.round(C.full * shared) + C.best);
    expect(b.tag).toBe(a.tag);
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

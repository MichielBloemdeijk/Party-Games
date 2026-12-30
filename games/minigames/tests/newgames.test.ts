import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { FALLING } from "../rules/swapshot.ts";
import { goalTable, points, readyToServe, serveReach, spout } from "../cheers.ts";
import { ALBUM, ALONE, CLIMB, HIDE, JUMP, judge, MIDDLE, TALL } from "../rules/photo.ts";
import { BURNT, HOLDING, LOOSE, READY, TAKEN } from "../rules/bitterbal.ts";
import { CALL, DOWN, FIGHT, UP, WAITING, outside } from "../rules/lift.ts";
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
    expect(swaps).toBeGreaterThan(3); expect(swaps).toBeLessThan(40);
  });
});

describe("The Last Bitterbal", () => {
  /** One ball on the first mat, worth 8, and somebody next to it. */
  function table(n = 3) {
    const g = round("bitterbal", n, (c) => { Object.assign(c.bitterbal.main, { guest: 100, patience: 30 }); }), B = g.sim.content.bitterbal.main;
    g.run(B.fly + B.hot * 1.6 + 0.4);
    const t = [...g.s.things.values()].find((o) => o.kind === "ball" && o.n === READY)!;
    g.people.forEach((p, i) => put(p, -4 + i * 4, -6.4));
    return { ...g, B, t };
  }
  it("takes a moment to grab, and then you eat it bite by bite while you hold", () => {
    const { people: [a], run, t, B } = table();
    run(B.toGolden + B.toRipe);
    put(a, t.x + 1, t.y);
    run(B.grab + 0.1, [{ a: true }]);
    expect(a.tag).toBe(HOLDING);
    const before = a.score;
    run(1);
    expect(a.score).toBe(before);
    run(B.most * B.chew * 2 + 1, [{ a: true }]);
    expect(a.score).toBe(B.most);
    expect(a.tag).toBe(0);
  });
  it("ripens in three steps", () => {
    const { run, t, B } = table(), seen = new Set<number>();
    for (let i = 0; i < 40; i++) { seen.add(t.v); run((B.toGolden + B.toRipe) / 40); } seen.add(t.v);
    expect([...seen]).toEqual([B.young, B.golden, B.most]);
  });
  it("makes the leader drop something when you dash into them, and nobody else", () => {
    const { people: [a, b], run, s, B } = table();
    const hit = () => { put(a, 3, 3); put(b, 5.2, 3, Math.PI); a.stun = b.stun = b.dashCd = 0; run(0.4, [{}, { b: true, mx: -1 }]); };
    b.score = 9; a.score = 5; hit(); expect(a.score).toBe(5);
    a.score = 12; run(0.6); hit(); expect(a.score).toBe(12 - B.crumb);
    expect([...s.things.values()].some((o) => o.kind === "ball" && o.n === LOOSE && o.a === B.crumb)).toBe(true);
  });
  it("gives whoever is last something from the cook", () => {
    const { people: [a, b, c], run, events, B } = table();
    a.score = 9; b.score = 8; c.score = 1; run(B.treat * 1.3);
    expect(events.find((e) => e.k === "do" && e.what === "treat")).toMatchObject({ id: "f2" });
  });
  it("puts whoever the guest catches back on the table", () => {
    const { people: [a], run, s, B } = table(), h = [...s.things.values()].find((o) => o.kind === "hand")!;
    put(a, 3, 3); Object.assign(h, { n: 1, x: 3, y: 3, v: 0.05 }); run(0.1);
    expect(a.tag).toBe(TAKEN);
    run(B.air + 0.2); expect(a.tag).toBe(0); expect(a.z).toBe(0); expect(Math.hypot(a.x, a.y)).toBeLessThan(s.r);
  });
  it("burns both when two people grab the same one", () => {
    const { people: [a, b], run, t } = table();
    put(a, t.x + 1, t.y); put(b, t.x - 1, t.y);
    run(0.1, [{ a: true }, { a: true }]);
    expect([a.tag, b.tag]).toEqual([BURNT, BURNT]);
    expect(t.n).toBe(LOOSE);
  });
  it("rolls out of your hands when somebody dashes into you", () => {
    const { people: [a, b], run, t, B } = table();
    put(a, t.x + 1, t.y);
    run(B.grab + 0.1, [{ a: true }]);
    put(b, a.x + 2.2, a.y, Math.PI);
    run(0.4, [{}, { b: true, mx: -1 }]);
    expect(a.tag).not.toBe(HOLDING);
    expect(t.owner).toBe("");
  });
  it("is over as soon as the last one is eaten", () => {
    const { s, people: [a], run, sim } = round("bitterbal", 3, (c) => { c.bitterbal.main.time = 35; }), B = sim.content.bitterbal.main;
    run(B.time - B.last + B.fly + B.hot * 1.8 + 0.3);
    const last = [...s.things.values()].find((o) => o.target === "last")!;
    put(a, last.x + 1, last.y); a.shield = 99;
    run(B.grab + 0.1, [{ a: true }]);
    expect(a.hold).not.toBe("");
    last.v = 1;
    run(3, [{ a: true }]);
    expect(sim.state.phase).not.toBe("playing");
  });
  it("a tie goes on while the last bitterbal is still there", () => {
    const { s, people: [a, b], run, sim } = round("bitterbal", 3, (c) => { c.bitterbal.main.time = 35; c.bitterbal.main.guest = 99; }), B = sim.content.bitterbal.main;
    run(B.time - s.timer - 0.3); a.score = b.score = 30; run(0.5);
    expect(s.phase).toBe("playing");
    const last = [...s.things.values()].find((o) => o.target === "last")!;
    put(a, last.x + 1, last.y); a.shield = 99; last.v = 1; run(3, [{ a: true }]);
    expect(s.phase).not.toBe("playing"); expect(a.place).toBe(1); expect(b.place).toBe(2);
  });
});

describe("Cheers", () => {
  const aisle = -1.75, pour = [{ a: true }];
  function bar(n = 1) {
    const g = round("cheers", n, (c) => { c.cheers.main.patrons = 0; });
    const things = [...g.s.things.values()], tap = things.find((t) => t.kind === "tap")!;
    const atBar = (p: Player, dx = 0) => put(p, spout(tap).x + dx, spout(tap).y);
    const atTable = (p: Player, t = goalTable(g.s, p)!) => {
      const k = 1 - (t.r + g.sim.radius + 0.05) / Math.hypot(t.x, t.y);
      put(p, t.x * k, t.y * k);
    };
    const orders = (p: Player) => [1, 2, 3].map((size) => goalTable(g.s, p, size)!.n);
    const fill = (size: number) => {
      const [p] = g.people;
      atBar(p);
      for (let frame = 0; frame < 6 * 60 && p.tray < size; frame++) g.run(DT, pour);
      expect(p.tray).toBe(size);
    };
    return { ...g, C: g.sim.content.cheers.main, things, tap, atBar, atTable, orders, fill };
  }

  it("requires a complete pour at a tap before you can serve", () => {
    const { people: [p], run, C, atBar, atTable } = bar();
    put(p, 0, aisle); run(0.5, pour);
    atBar(p); run(0.5); run(0.5, [{ b: true }]);
    expect(p.meter).toBe(0);
    run(0.7 / C.fill, pour);
    expect(p.meter).toBeGreaterThan(C.minimum);
    atTable(p); run(0.2);
    expect([p.score, p.tray]).toEqual([0, 0]);
  });

  it("Steady only slows a player once the first mug is ready to serve", () => {
    const { people: [p], C, atBar, fill, run } = bar();
    atBar(p); run(0.7 / C.fill, pour);
    expect(p.meter).toBeGreaterThan(C.minimum);
    expect(p.tray).toBe(0);
    run(0.1, [{ my: 1, b: true }]);
    expect([p.pace, p.hold]).toEqual([1, ""]);
    fill(1);
    run(0.1, [{ my: 1, b: true }]);
    expect([p.pace, p.hold]).toEqual([C.steadyPace, "steady"]);
  });

  it.each([1, 2, 3])("holding Pour for %i mugs only serves that order and rotates that table", (size) => {
    const { people: [p], s, run, C, fill, atTable, orders, things, events } = bar();
    const before = orders(p), order = before[size - 1];
    fill(size);
    run(C.grace / 2, pour);
    expect(p.meter).toBe(size);
    run(0.1);
    expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "full", id: "f0", n: size }));
    // A table with a different order and the other table of this size should both ignore the tray.
    atTable(p, goalTable(s, p, size % 3 + 1)!); run(0.1);
    atTable(p, things.find((t) => t.kind === "table" && t.n !== order && t.v === size)!); run(0.1);
    expect([p.score, p.tray, p.meter]).toEqual([0, size, size]);
    atTable(p); run(1);
    const payout = [C.single, C.double, C.triple][size - 1];
    expect([p.score, p.tray, p.meter, p.vz]).toEqual([payout, 0, 0, 100 * size]);
    expect(orders(p)).toEqual(before.map((n) => n === order ? (n % 2 ? n + 1 : n - 1) : n));
    expect(events.filter((e) => e.k === "do" && e.what === "serve")).toEqual([expect.objectContaining({ id: "f0", n: order })]);
  });

  it("leaving mid-pour keeps just the finished drinks and their payout", () => {
    const { people: [p], C, fill, run, atTable } = bar();
    C.double = 7;
    fill(2); run(C.grace + 0.25 / C.fill, pour);
    expect(p.meter).toBeGreaterThan(2);
    expect(p.meter).toBeLessThan(3);
    put(p, 0, aisle); run(0.1, pour);
    expect([p.tray, p.meter]).toEqual([2, 2]);
    atTable(p); run(0.1);
    expect([p.score, p.vz]).toEqual([7, 200]);
  });

  it("two friends can serve the same table in the same tick without taking each other's points", () => {
    const { people: [a, b], s, C, run, orders } = bar(2);
    a.tag = b.tag = 0;
    const table = goalTable(s, a, 1)!;
    for (const p of [a, b]) {
      p.tray = p.meter = 1;
      put(p, table.x + (p === a ? -1 : 1) * (table.r + C.serveRange * 0.8), table.y);
    }
    run(DT);
    expect([a.score, b.score]).toEqual([C.single, C.single]);
    expect(orders(a)[0]).not.toBe(table.n);
    expect(orders(a)).toEqual(orders(b));
  });

  it("lets two friends pour at the same tap without blocking each other", () => {
    const { people: [a, b], run, C, atBar, tap } = bar(2);
    atBar(a, -0.2); atBar(b, 0.2);
    const both = [{ a: true }, { a: true }];
    run(0.4 / C.fill, both);
    expect(tap.n).toBe(2);
    run(0.7 / C.fill, both);
    expect([a.meter, b.meter]).toEqual([1, 1]);
    run(0.2);
    expect(tap.n).toBe(0);
  });

  it.each([0, 1])("a head-on crash spills both drinks, less for player %i who steadies theirs", (steady) => {
    const { people, run, C, events } = bar(2), [a, b] = people;
    put(a, -1.7, aisle); put(b, 1.7, aisle);
    a.tray = b.tray = a.meter = b.meter = 1;
    const commands = [{ mx: 1, b: steady === 0 }, { mx: -1, b: steady === 1 }];
    run(0.2, commands);
    expect(Math.abs(people[steady].mx)).toBeLessThan(Math.abs(people[1 - steady].mx));
    run(0.3, commands);
    expect(people[steady].meter).toBeCloseTo(1 - C.steadySpill);
    expect(people[1 - steady].meter).toBeCloseTo(1 - C.spill);
    expect(events.filter((e) => e.k === "do" && e.what === "spill")).toHaveLength(2);
    expect(a.score + b.score).toBe(0);
  });

  it("a collision with two players and a passing customer spills only once", () => {
    const { people: [p, q, r], sim, C, run, events } = bar(3);
    put(p, 0, aisle); put(q, -1.2, aisle); put(r, 1.2, aisle);
    p.tray = p.meter = 3;
    sim.add("patron", { x: -1.25, y: aisle, a: 0, v: 2, r: 0.4 });
    run(0.45, [{}, { mx: 1 }, { mx: -1 }]);
    expect(events.filter((e) => e.k === "do" && e.what === "spill" && e.id === "f0")).toHaveLength(1);
    expect(p.meter).toBeCloseTo(3 - C.spill);
    expect(p.tray).toBe(3);
  });

  it("a severe spill cannot create a full mug when a custom double drops to a single", () => {
    const { people: [p, q], C, run, atTable } = bar(2);
    C.minimum = 0.1; C.spill = 0.8;
    put(p, -1.2, aisle); put(q, 1.2, aisle);
    p.tray = 2; p.meter = 1.1;
    run(0.3, [{ mx: 1 }, { mx: -1 }]);
    expect(p.tray).toBe(1);
    expect(p.meter).toBeCloseTo(0.3);
    atTable(p); run(0.1);
    expect([p.score, p.vz]).toEqual([C.single, 30]);
  });

  it.each([0.45, 1])("giants with radius setting %f can reach the shortest pour and serving ranges", (radius) => {
    const { people: [p], s, sim, run } = round("cheers", 1, (c) => {
      Object.assign(c.world.main, { size: 2, radius });
      Object.assign(c.cheers.main, { tapRange: 0.8, serveRange: 0.6, patrons: 0 });
    });
    const C = sim.content.cheers.main, table = goalTable(s, p, 1)!;
    expect(serveReach(table, C)).toBeGreaterThanOrEqual(table.r + sim.radius);
    run(1.1 / C.fill, pour);
    expect(p.tray).toBe(1);
    run(3, [{ my: 1 }]);
    expect(p.score).toBe(C.single);
  });

  it("even the widest pour and service circles leave a walk between them", () => {
    const { sim, s } = round("cheers", 1, (c) => {
      Object.assign(c.cheers.main, { arena: 5, tapRange: 2, serveRange: 1.6 });
    });
    const C = sim.content.cheers.main, floor = [...s.things.values()];
    for (const tap of floor.filter((t) => t.kind === "tap")) for (const table of floor.filter((t) => t.kind === "table")) {
      const start = spout(tap);
      expect(Math.hypot(start.x - table.x, start.y - table.y)).toBeGreaterThan(C.tapRange + serveReach(table, C));
    }
  });

  it("keeps a custom price in whole points on both the ticket and the scoreboard", () => {
    const { people: [p], C, atTable, fill, run } = bar();
    C.single = 5.75;
    fill(1); atTable(p); run(0.1);
    expect(points(1, C)).toBe(6);
    expect(p.score).toBe(6);
  });

  it.each([0.2, 0.45, 0.675, 1, 2])("twelve players with radius %f can all stand clear at the counter", (radius) => {
    const { people, sim, run } = round("cheers", 12, (c) => {
      Object.assign(c.world.main, { size: radius > 1 ? 2 : 1, radius: Math.min(radius, 1) });
      Object.assign(c.cheers.main, { arena: 5, tapRange: 0.8, patrons: 0 });
    });
    for (const [i, p] of people.entries()) for (const q of people.slice(i + 1)) {
      expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(2 * sim.radius);
    }
    run(1.1, people.map(() => ({ a: true })));
    expect(people.every((p) => p.tray === 1)).toBe(true);
  });

  it("a full room can start pouring together even with the shortest tap range", () => {
    const { people, run } = round("cheers", 12, (c) => {
      c.cheers.main.tapRange = 0.8; c.cheers.main.patrons = 0;
    });
    run(1.1, people.map(() => ({ a: true })));
    expect(people.every((p) => p.tray === 1)).toBe(true);
  });

  it("one contact with a friend cannot drain a mug, even if they stay together", () => {
    const { people: [a, b], sim, run, C, events } = bar(2);
    put(a, -1.2, aisle); put(b, 1.2, aisle); a.tray = a.meter = 1;
    run(0.3, [{ mx: 1 }, { mx: -1 }]);
    put(a, -sim.radius, aisle); put(b, sim.radius, aisle);
    run(3 * C.recover);
    expect(a.meter).toBeCloseTo(1 - C.spill);
    expect(b.meter).toBe(0);
    expect(events.filter((e) => e.k === "do" && e.what === "spill")).toHaveLength(1);
  });

  it("a passing customer spills a drink, and you can top it up without losing the order", () => {
    const { people: [p], sim, run, C, atBar, atTable, events } = bar();
    const order = p.tag;
    put(p, 0, aisle); p.tray = p.meter = 1;
    sim.add("patron", { x: -1.25, y: aisle, a: 0, v: 2, r: 0.4 });
    run(0.5);
    expect(p.meter).toBeCloseTo(1 - C.spill);
    expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "spill", id: "f0", n: Math.round(C.spill * 100) }));
    expect(readyToServe(p, C)).toBe(true);
    atBar(p); run(0.1, [{ a: true }]);
    expect(readyToServe(p, C)).toBe(true);
    run(0.5, [{ a: true }]);
    expect([p.meter, p.tag]).toEqual([1, order]);
    atTable(p); run(0.1);
    expect([p.score, p.vz]).toEqual([C.single, 100]);
  });

  it.each([1, 2, 3])("two crashes carrying %i mugs leave a smaller order or require a refill", (size) => {
    const { people: [p, q], run, C, atBar, atTable, orders, events } = bar(2);
    const before = orders(p);
    p.tray = p.meter = size;
    for (let i = 0; i < 2; i++) {
      put(p, -1.2, aisle); put(q, 1.2, aisle);
      run(0.3, [{ mx: 1 }, { mx: -1 }]);
      put(q, 3, aisle); run(C.recover);
      if (!i) expect(p.tray).toBe(size);
    }
    expect(orders(p)).toEqual(before);
    expect(p.tray).toBe(size - 1);
    const reroutes = events.filter((e) => e.k === "do" && e.what === "reroute" && e.id === "f0");
    expect(reroutes).toEqual([expect.objectContaining({ a: size - 1, n: size === 1 ? 0 : before[size - 2] })]);
    if (size === 1) {
      expect(p.meter).toBeCloseTo(1 - 2 * C.spill);
      atTable(p); run(0.1);
      expect(p.score).toBe(0);
      atBar(p); run(0.3 / C.fill, pour);
      expect(p.meter).toBeGreaterThan(C.minimum);
      atTable(p); run(0.1);
      expect(p.score).toBe(0);
      atBar(p); run(0.5 / C.fill, pour);
    } else {
      expect(p.meter).toBe(size - 1);
    }
    atTable(p); run(0.1);
    expect(p.score).toBe(points(Math.max(1, size - 1), C));
  });

  it("ranks points first, then beer served, sharing exact ties regardless of arrival time", () => {
    const { s, people, run, atTable, C } = bar(4);
    const serve = (who: number, beer: number) => {
      const p = people[who];
      p.tray = Math.ceil(beer); p.meter = beer; p.hold = "ready";
      atTable(p); run(0.1);
      put(p, 2 * who - 3, aisle);
    };
    serve(0, 3); serve(1, 0.5); serve(2, 3); serve(3, 2.7);
    serve(1, 0.5); serve(1, 0.5);
    s.timer = C.time - 0.05; run(0.2);
    expect(s.phase).not.toBe("playing");
    expect(people.map((p) => p.score)).toEqual([C.triple, 3 * C.single, C.triple, C.triple]);
    expect(people.map((p) => p.vz)).toEqual([300, 150, 300, 270]);
    expect(people.map((p) => p.place)).toEqual([2, 1, 2, 4]);
  });

  it("two equal shifts share the win without overtime", () => {
    const { s, people, run, atTable, events, C } = bar(2);
    for (const p of people) {
      p.tray = p.meter = 1; atTable(p); run(0.1); put(p, 0, aisle);
    }
    s.timer = C.time - 0.05; run(0.2);
    expect(s.phase).not.toBe("playing");
    expect(people.map((p) => p.score)).toEqual([C.single, C.single]);
    expect(people.map((p) => p.place)).toEqual([1, 1]);
    expect(people.map((p) => p.wins)).toEqual([1, 1]);
    expect(events.some((e) => e.k === "do" && e.what === "sudden")).toBe(false);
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
  it("shares a place in the middle even if the other player joined first", () => {
    const { sim, s, people: [a, b, c], frame, P } = studio(MIDDLE, 3);
    frame.x = 0.1; a.x = 0.3; b.x = -0.1; c.x = 1;
    const { points, top } = judge(s.players, frame, P, sim.W.size);
    expect([...points.values()]).toEqual([P.middle, P.middle, P.middle - 4]);
    expect(top).toBe("");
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
  /** A lift for so many, with the first few in it and the others at the front of the landing. */
  const hotel = (n: number, on: number, room: number, clock: number) => {
    const g = round("lift", n), all = [...g.s.things.values()], t = all.find((o) => o.kind === "lift")!, bags = all.filter((o) => o.kind === "case");
    t.n = room;
    g.people.forEach((p, i) => { p.score = 5; if (i < on) put(p, t.x + (i - (on - 1) / 2) * 1.4, t.y); else put(p, (i - n / 2) * 1.6, t.y + t.r * 0.8 + 3.4); });
    g.s.clock = clock;
    return { ...g, t, bags, L: g.sim.content.lift.main };
  };
  it("goes up with just enough people, and gives them points", () => {
    const { s, people, run, t } = hotel(5, 2, 2, 0.05);
    run(0.2);
    expect(s.beat).toBe(UP);
    expect([people[0].score, people[4].score]).toEqual([5 + t.v, 5]);
  });
  it("falls with one too many, and says who it was", () => {
    const { s, people, run, t, L } = hotel(5, 2, 2, 3);
    run(0.1);
    put(people[2], t.x, t.y + 1);
    run(0.1); s.clock = 0.01; run(0.1);
    expect(s.beat).toBe(DOWN);
    expect(t.owner).toBe("f2");
    expect([people[0].score, people[4].score]).toEqual([5 - L.fine, 5 + L.safe]);
  });
  it("counts a suitcase as somebody, and pays whoever kicked it in", () => {
    const { s, people, run, t, bags, L } = hotel(5, 2, 2, 3);
    const bag = bags[0], p = people[4];
    Object.assign(bag, { x: t.x, y: t.y + t.r * 0.8 + 0.7 }); put(p, bag.x, bag.y + 1.2, -Math.PI / 2);
    run(DT, [{}, {}, {}, {}, { a: true }]); run(0.6);
    expect([bag.n, bag.owner]).toEqual([1, "f4"]);
    s.clock = 0.01; run(0.1);
    expect(s.beat).toBe(DOWN);
    expect(p.score).toBe(5 + L.safe + L.sabotage);
  });
  it("locks the gates at the bell, but lets one rider save the others by jumping", () => {
    const { s, people: [a, b, c], run, t, L } = hotel(4, 2, 1, 2.2);
    run(0.3);
    expect(s.beat).toBe(CALL);
    run(0.1, [{ b: true }, { mx: 1 }, { my: -1 }]);
    expect(a.z).toBeGreaterThan(0);
    run(0.7, [{}, { mx: 1 }, { my: -1 }]);
    expect(outside(t, a.x, a.y)).toBeGreaterThan(0);
    expect(outside(t, c.x, c.y)).toBeGreaterThan(0);
    run(s.clock + 0.1);
    expect([s.beat, t.owner]).toEqual([UP, "f0"]);
    expect([a.score, b.score]).toEqual([5 + L.exit + L.rescue, 5 + t.v]);
    run(s.clock + 0.1);
    expect([s.beat, a.tag, t.owner]).toEqual([WAITING, 0, ""]);
  });
  it("only pays one rescue when two people jump together", () => {
    const { people: [a, b], run, L } = hotel(4, 3, 1, 2.2);
    run(0.3); run(0.1, [{ b: true }, { b: true }]);
    expect(a.score + b.score).toBe(10); run(3);
    // Three were in it, with one place: the first jump was not enough, the second one was.
    expect(a.score + b.score).toBe(10 + 2 * L.exit + L.rescue);
  });
  it("pays nothing for jumping out of a lift that was fine", () => {
    const { people: [a, b], s, run, t } = hotel(4, 2, 2, 2.2);
    run(0.3); run(0.1, [{ b: true }]); run(3);
    expect([a.score, b.score]).toEqual([5, 5 + t.v]);
    expect(t.a).toBe(s.beat === WAITING ? 2 : 1);
  });
  it("throws people out of the last lift until one is left, and that one goes up", () => {
    const { people, s, run, t, L, events } = hotel(5, 0, 1, 0.05);
    t.a = L.rides; t.target = "last"; t.v = L.last;
    for (let i = 0; i < 4; i++) put(people[i], t.x + (i - 1.5) * 0.9, t.y - 0.5);
    run(0.1);
    expect(s.beat).toBe(FIGHT);
    // Nobody else can come in now.
    put(people[4], t.x, t.y + t.r * 0.8 + 1.2); run(1, [{}, {}, {}, {}, { my: -1 }]);
    expect(outside(t, people[4].x, people[4].y)).toBeGreaterThan(0);
    run(L.buck * 4);
    expect(events.filter((e) => e.k === "do" && e.what === "buck")).toHaveLength(3);
    expect(people.map((p) => p.score - 5).sort()).toEqual([0, 0, 0, 0, L.last]);
  });
  it("finds somebody for the last ride when nobody gets in", () => {
    const { people, s, run, t, L } = hotel(3, 0, 1, 0.05);
    t.a = L.rides; t.target = "last"; t.v = L.last;
    run(L.buck * 2 + 0.3);
    expect(s.beat).toBe(UP);
    expect(people.filter((p) => p.score > 5)).toHaveLength(1);
  });
  it("does not jump for a button held since before the bell", () => {
    const { s, people: [a], run } = hotel(4, 2, 1, 2.2);
    run(0.3, [{ b: true }]); run(s.clock + 0.1, [{ b: true }]);
    expect([s.beat, a.tag]).toEqual([DOWN, 1]);
  });
  it("keeps the next ride sized for the riders when ghosts join", () => {
    const { sim, s, run, t, L } = hotel(2, 0, 1, 0.1);
    for (let i = 0; i < 6; i++) { sim.addPlayer(`late${i}`, `late${i}`); sim.enter(`late${i}`); expect(s.players.get(`late${i}`)?.ghost).toBe(true); }
    run(L.ride + 0.3);
    expect([t.a, t.n]).toEqual([2, 1]);
  });
});

describe("Too Slow", () => {
  it("plays one extra set of duels when everyone stays tied", () => {
    const { run, people, s, events, sim } = round("tooslow", 8), T = sim.content.tooslow.main;
    for (const p of people) p.score = 3;
    s.timer = T.time - 4 * (T.hop + T.turn) - 0.3;
    run(8 * (T.hop + T.turn) + 1);
    expect(events.filter((e) => e.k === "do" && e.what === "turn")).toHaveLength(8);
    expect(events.filter((e) => e.k === "do" && e.what === "sudden")).toHaveLength(1);
    expect(s.phase).toBe("results");
    expect(people.map((p) => p.place)).toEqual(Array(8).fill(1));
  });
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
  it("gives each of four players one double duel, including the bottom two", () => {
    const { s, run, sim, events } = round("tooslow", 4), T = sim.content.tooslow.main;
    s.timer = T.time - 3 * (T.hop + T.turn);
    run(3 * (T.hop + T.turn) - 0.4);
    expect(events.filter((e) => e.k === "do" && e.what === "turn")).toHaveLength(2);
  });
  it("splits the bonus when only one person takes two turns", () => {
    const { s, run, sim, people } = round("tooslow", 5), T = sim.content.tooslow.main;
    s.timer = T.time - 3 * (T.hop + T.turn);
    run(T.hop + 0.2);
    for (const opponent of [4, 2]) {
      put(people[3], -0.65, 0); put(people[opponent], 0.65, 0, Math.PI);
      run(DT, people.map((_, i) => ({ a: i === 3 || i === opponent })));
      run(T.after + T.hop + 0.2);
    }
    expect(people.map((p) => p.score)).toEqual([0, 0, T.five * 2, T.five * 2, T.five * 2]);
  });
  it("does not score two tricks on the same pullback", () => {
    const { people: [a, b, c], run, events } = round("tooslow", 3);
    put(a, 0, 0); put(b, 3, 0, Math.PI); put(c, -3, 0);
    run(0.42, [{ a: true }, { a: true }, { a: true }]);
    put(b, 1.25, 0, Math.PI); put(c, -1.25, 0);
    run(DT, [{}, { a: true }, { a: true }]);
    expect(events.filter((e) => e.k === "greet")).toEqual([expect.objectContaining({ kind: "trick", id: "f0", other: "f1" })]);
    expect(c.stun).toBe(0);
  });
  it("only charges a slapped player the points they have left", () => {
    const { people: [a, b], run, events } = round("tooslow", 2);
    put(a, 0, 0); put(b, 1.4, 0, Math.PI); b.meter = 1; b.score = 1;
    run(0.2, [{ a: true }]);
    expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "slapped", id: "f1", n: 1 }));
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
  for (const [mode, kind] of [["walkies", "sausage"], ["shade", "lens"]] as const) {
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
  it("allows clipping a corner but not running the length of a trap along its edge", () => {
    const g = round("tiles", 3), [a] = g.people, c = trap(g, a, 0), m = middle(0, c);
    put(a, m.x + (c === 0 ? 1 : -1), m.y + 1);
    g.run(DT);
    expect(a.z).toBe(0);
    g.run(0.4, [{ my: -1 }]);
    expect(a.z).toBeLessThan(0);
  });
  it("pays equal finishes on the same tick, both at a gate and at the finish", () => {
    const g = round("tiles", 4), [a, b] = g.people, T = g.sim.content.tiles.main;
    const cross = (row: number) => { const y = middle(row, 2).y; put(a, -2, y); put(b, 2, y); g.run(DT); };
    cross(4); g.run(T.gate + 0.2);
    expect([a.score, b.score]).toEqual([T.first, T.first]);
    cross(T.rows);
    expect([a.score, b.score]).toEqual([T.first + T.finish, T.first + T.finish]);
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

import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { BAR, CLOSED, DUCK, OPEN, RISING, SHUT, SOMEBODY } from "../rules/airlock.ts";
import { magnetTarget, MINUS, PLUS, ringAt } from "../rules/magnets.ts";
import { CRACKED, FALLING, GONE, TRADE } from "../rules/swapshot.ts";
import { IDLE, type Command, type Fx, type Player, type Thing } from "../schema.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60;
/** A round that has just started, with people who only do what the test says. */
function round(mode: string, n: number) {
  const content = defaultContent(), events: Fx[] = [];
  for (const m of Object.values(content.modes)) m.countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(5), emit: (e) => events.push(e) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(`f${i}`, `F${i}`);
  sim.startMatch();
  const people = [...sim.state.players.values()] as Player[];
  const run = (seconds: number, cmds: Partial<Command>[] = []) => { for (let t = 0; t < seconds; t += DT) { people.forEach((_, i) => sim.apply(`f${i}`, { ...IDLE, ...cmds[i] }, DT)); sim.tick(DT); } };
  run(0.1);
  for (const p of people) p.shield = 0;
  return { sim, content, s: sim.state, people, run, events, kind: (k: string) => [...sim.state.things.values()].filter((t) => t.kind === k) as Thing[] };
}
const put = (p: Player, x: number, y: number, more: Partial<Player> = {}) => Object.assign(p, { x, y, vx: 0, vy: 0, mx: 0, my: 0, ...more });
const speed = (p: Player) => Math.hypot(p.vx, p.vy);

describe("Magnets", () => {
  it("starts everyone clear of the bumpers", () => {
    for (let n = 2; n <= 12; n++) {
      const { people, sim, kind, events } = round("magnets", n);
      for (const p of people) for (const b of kind("bumper")) expect(Math.hypot(p.x - b.x, p.y - b.y)).toBeGreaterThan(b.r + sim.radius);
      expect(events.some((e) => e.k === "do" && e.what === "bump")).toBe(false);
    }
  });
  it("gives a crowded room time to move before the first charged throw", () => {
    const { people, run, content } = round("magnets", 8);
    expect(people.every((p) => p.barrierCd > 0 && p.barrierCd < 1)).toBe(true);
    run(content.magnets.main.charge);
    expect(people.every((p) => p.barrierCd >= 1)).toBe(true);
  });
  it("only throws the highlighted rival, even while the centre is changing colour", () => {
    const { s, content, people: [a, b, c], run, kind, events } = round("magnets", 3);
    kind("core")[0].v = 0.8;
    put(a, 2, 0, { tag: PLUS }); put(b, 3.2, 0, { tag: MINUS }); put(c, 2, -2, { tag: MINUS });
    expect(magnetTarget(s, "f0", content.magnets.main.kickRange)).toBe("f1");
    run(DT, [{ a: true }]);
    expect(a.tag).toBe(MINUS);
    expect(speed(b)).toBeGreaterThan(15); expect(speed(c)).toBeLessThan(1);
    expect(events.filter((e) => e.k === "do" && e.what === "sling")).toEqual([expect.objectContaining({ id: "f1" })]);
  });
  it("a quick second flip changes colour but cannot throw or claim a fall", () => {
    const { s, people: [a, b], run, events, content } = round("magnets", 2);
    put(a, 2, 0, { tag: PLUS }); put(b, -2, 0, { tag: PLUS });
    run(DT, [{ a: true }]); run(content.magnets.main.flipPause + DT);
    expect(a.tag).toBe(MINUS); expect(a.meter).toBe(0);
    put(a, s.r - 2, 0); put(b, s.r - 0.2, 0, { vx: 10 });
    run(0.1, [{ a: true }]);
    expect(a.tag).toBe(PLUS); expect(a.score).toBe(0);
    expect(events.some((e) => e.k === "do" && e.what === "sling")).toBe(false);
    expect(events).toContainEqual(expect.objectContaining({ k: "out", id: "f1", by: "" }));
  });
  it("the middle nudges the same colour out and the other in without stunning either", () => {
    const { people: [a, b], run, kind } = round("magnets", 2), core = kind("core")[0], next = 3 - core.n;
    put(a, 3, 0, { tag: next }); put(b, -3, 0, { tag: core.n }); core.v = DT / 2; run(DT);
    expect(core.n).toBe(next); expect(a.vx).toBeGreaterThan(0); expect(b.vx).toBeGreaterThan(0);
    expect([a.stun, b.stun]).toEqual([0, 0]);
  });
  it("the floor falls away ring by ring", () => {
    const { s, content, run, kind, events, people } = round("magnets", 2), M = content.magnets.main, full = kind("field")[0].r;
    people.forEach((p) => put(p, 2.2, 0)); s.clock = DT / 2; run(DT);
    expect(s.beat).toBe(1); expect(s.r).toBeCloseTo(ringAt(full, 1, M)); expect(s.r).toBeLessThan(full);
    expect(events.some((e) => e.k === "do" && e.what === "ring")).toBe(true);
  });
  it("warns before repeated contact makes the core bounce harder, and lets you back away", () => {
    const { sim, people: [a, b], run, content, events, kind } = round("magnets", 2);
    const M = content.magnets.main, core = kind("core")[0];
    core.v = 99; put(b, -3, 0, { shield: 99 });
    const touch = () => {
      put(a, core.r + sim.radius, 0); run(DT);
      const event = events.findLast((e) => e.k === "do" && e.what === "rebound");
      return event?.k === "do" ? event.n : undefined;
    };
    const away = (seconds: number) => { put(a, 2.8, 0); run(seconds); };
    expect(touch()).toBe(0);
    for (let i = 1; i < M.springLimit - 1; i++) { away(0.4); expect(touch()).toBe(0); }
    expect(a.hold).toBe("hot");
    away(M.springCool + DT);
    expect(a.hold).toBe(""); expect(touch()).toBe(0);
    for (let i = 1; i < M.springLimit - 1; i++) { away(0.4); expect(touch()).toBe(0); }
    expect(a.hold).toBe("hot");
    away(0.4); expect(touch()).toBe(1); expect(a.hold).toBe("");
  });
  it("bounces a charged throw off the core instead of absorbing it", () => {
    const { sim, people: [a, b], run, content, events } = round("magnets", 2);
    put(a, 3.4, 0, { tag: PLUS }); put(b, content.magnets.main.coreSize + sim.radius + 0.3, 0, { tag: MINUS });
    run(DT, [{ a: true }]);
    expect(b.vx).toBeLessThan(0);
    run(DT);
    expect(b.vx).toBeGreaterThan(10);
    expect(events).toContainEqual(expect.objectContaining({ k: "do", what: "rebound", id: "f1", n: 1 }));
  });
  it("a last-heart throw can settle a duel before the last floor", () => {
    const { s, people: [a, b], run, events } = round("magnets", 2);
    put(a, 2.3, 0, { tag: PLUS }); put(b, 4.1, 0, { tag: MINUS, lives: 1 });
    run(DT, [{ a: true }]); run(0.5);
    expect(a.score).toBe(1); expect(b.lives).toBe(0);
    expect(events).toContainEqual(expect.objectContaining({ k: "out", id: "f1", by: "f0", left: 0 }));
    expect(s.phase).toBe("results"); expect(a.place).toBe(1);
  });
  it("two opposite players pressing together can both throw, in either input order", () => {
    for (const first of ["f0", "f1"]) {
      const { sim, people: [a, b], events } = round("magnets", 2);
      put(a, 2.4, -0.75, { tag: PLUS }); put(b, 2.4, 0.75, { tag: MINUS });
      for (const id of [first, first === "f0" ? "f1" : "f0"]) sim.apply(id, { ...IDLE, a: true }, DT);
      sim.tick(DT);
      expect(events.filter((e) => e.k === "do" && e.what === "sling")).toHaveLength(2);
      expect(a.vy).toBeLessThan(-15); expect(b.vy).toBeGreaterThan(15);
    }
  });
  it("shares first when both last hearts fall together with equal scores", () => {
    const { s, people: [a, b], run } = round("magnets", 2);
    put(a, s.r + 0.1, 0, { lives: 1 }); put(b, -s.r - 0.1, 0, { lives: 1 });
    run(DT);
    expect([a.lives, b.lives]).toEqual([0, 0]); expect([a.place, b.place]).toEqual([1, 1]);
  });
  it("gathers safely, keeps earned hearts, then closes the floor around the same throws", () => {
    const { s, people: [a, b], run, kind, content, events } = round("magnets", 2), M = content.magnets.main;
    s.beat = M.rings - 1; s.r = ringAt(kind("field")[0].r, s.beat, M); s.clock = M.gather;
    put(a, s.r - 0.1, 0, { lives: 3 }); put(b, -s.r + 0.1, 0, { lives: 1 });
    run(M.gather + 0.1);
    expect(events.some((e) => e.k === "do" && e.what === "last")).toBe(true);
    expect([a.lives, b.lives]).toEqual([3, 1]); expect(kind("beam")).toHaveLength(0);
    expect(Math.hypot(b.x, b.y)).toBeLessThan(M.smallest);
    const at = s.r; run(0.5); expect(s.r).toBeLessThan(at);
    put(a, 1.8, 0, { tag: PLUS }); put(b, 3, 0, { tag: MINUS });
    run(DT, [{ a: true }]); run(0.2);
    expect(b.lives).toBe(0); expect(a.score).toBe(1);
  });
});

describe("Airlock", () => {
  const open = (n: number) => { const g = round("airlock", n); g.s.beat = CLOSED; g.s.clock = 9; return g; };
  const go = (s: { beat: number; clock: number }) => { s.beat = OPEN; s.clock = 2.5; };
  it("reaches past loose feet for someone safely anchored", () => {
    const { people: [a, b, c], run, kind } = open(3);
    kind("bar").forEach((t, i) => { t.x = i ? 5 : 0; t.y = 0; });
    put(a, 0, 0.7); put(b, 0, 2.9); put(c, 1, 2.9);
    run(DT, [{ a: true }, { a: true }]);
    expect(a.tag).toBe(BAR); expect([b.tag, b.hold]).toEqual([SOMEBODY, "f0"]);
  });
  it("catches a passing bar without releasing a loose chain first", () => {
    const { people: [a, b], run, kind } = open(2);
    for (const t of kind("bar")) { t.x = 5; t.y = 0; }
    put(a, 0, 0); put(b, 0, 1);
    run(DT, [{ a: true }]); expect(a.tag).toBe(SOMEBODY);
    const bar = kind("bar")[0]; bar.x = 1;
    run(DT, [{ a: true }]); expect(a.tag).toBe(BAR); expect(bar.owner).toBe("f0");
  });
  it("whoever holds a bar stays, and whoever holds nothing is out of the door", () => {
    const { s, people: [a, b], run, kind } = open(2), bar = kind("bar")[0], was = b.lives;
    put(a, bar.x, bar.y + 0.7); put(b, 0, 2); run(0.2, [{ a: true }]);
    expect(a.tag).toBe(BAR); go(s); run(2, [{ a: true }]);
    expect(a.tag).toBe(BAR); expect(b.lives).toBe(was - 1);
  });
  it("you can hold somebody who holds a bar, and climb over them to take their place", () => {
    const { s, people: [a, b], run, kind } = open(2), bar = kind("bar")[0];
    put(a, bar.x, bar.y + 0.7); run(0.2, [{ a: true }]);
    put(b, a.x, a.y + 0.8); run(0.2, [{ a: true }, { a: true }]);
    expect([a.tag, b.tag]).toEqual([BAR, SOMEBODY]);
    go(s); run(0.5, [{ a: true }, { a: true }]); b.dashCd = 0; run(DT, [{ a: true }, { a: true, b: true }]);
    expect([a.tag, b.tag]).toEqual([SOMEBODY, BAR]);
  });
});

describe("Airlock, what flies by", () => {
  /** Somebody hangs in the wind, and something comes straight at them. */
  const hit = (n: number) => {
    const g = round("airlock", 2), { s, people: [a], run, kind } = g, bar = kind("bar")[0]; s.beat = CLOSED; s.clock = 9; put(a, bar.x, bar.y + 0.7); put(g.people[1], 0, 3, { shield: 99 }); run(0.2, [{ a: true }]); s.beat = OPEN; s.clock = 5; run(0.4, [{ a: true }]);
    const t = g.sim.add("junk", { x: a.x + 0.2, y: a.y + 1.2, r: n === DUCK ? 1.25 : 0.5, n, v: 0 }), grip = a.meter; for (const b of kind("bar")) if (b !== bar) b.x = 99; t.y = Math.min(a.y + t.r + 0.5, bar.y - 0.05); const x = t.x; run(0.2, [{ a: true }]); return { ...g, a, t, grip, x };
  };
  it("bounces off to a side, and costs grip", () => { const { a, t, grip, x } = hit(1); expect(a.tag).toBe(BAR); expect(a.meter).toBeLessThan(grip - 0.15); expect(Math.abs(t.x - x)).toBeGreaterThan(0.2); });
  it("the big one takes you along, until you steer off", () => {
    const { a, t, run, events } = hit(DUCK); expect(a.tag).toBe(0); expect(Math.hypot(a.x - t.x, a.y - t.y)).toBeLessThan(t.r + 0.8); run(0.6, [{ mx: 1 }]); expect(events.some((e) => e.k === "do" && e.what === "offduck")).toBe(true);
  });
  it("is harmless once the door is shut", () => { const { s, a, t, run } = hit(1); s.clock = DT / 2; run(DT); expect(t.owner).toBe(SHUT); put(a, t.x, t.y, { meter: 1 }); run(0.3); expect(a.meter).toBe(1); });
  it("the last bar comes up out of the floor, and nobody can hold it before that", () => {
    const { s, people: [a], run, kind, content } = round("airlock", 2), M = content.airlock.main; s.timer = M.finaleAt + 1; s.beat = OPEN; s.clock = DT / 2; run(DT);
    const bar = kind("bar").find((t) => t.n === RISING)!; put(a, bar.x, bar.y + 0.6); run(0.5, [{ a: true }]); expect(a.tag).toBe(0);
    put(a, bar.x, bar.y + 0.6); run(M.lastRise, [{ a: true }]); put(a, bar.x, bar.y + 0.6); run(0.1, [{ a: true }]); expect(kind("bar").length).toBe(1); expect(a.tag).toBe(BAR);
  });
});

describe("Airlock, between two waves", () => {
  it("hanging on makes you tired, and letting go gives your grip back", () => {
    const { s, people: [a, b], run, kind } = round("airlock", 2), bar = kind("bar")[0];
    s.beat = CLOSED; s.clock = 9; put(a, bar.x, bar.y + 0.7, { meter: 0.9 }); put(b, 0, 2, { meter: 0.5 });
    run(2, [{ a: true }]);
    expect(a.meter).toBeLessThan(0.6); expect(b.meter).toBeGreaterThan(0.9);
  });
});

describe("Swap Shot", () => {
  it("can hold Swap through a reload and turn to safety, without firing again on land", () => {
    const { people: [a, b], run, events } = round("swapshot", 2);
    put(a, 10, 0, { dashCd: 2 }); put(b, 0, 0); run(DT);
    expect(a.tag).toBe(FALLING);
    run(0.25, [{ a: true, mx: 1 }]); expect(a.tag).toBe(FALLING);
    run(DT, [{ a: true, mx: -1 }]); expect([a.tag, b.tag]).toEqual([0, FALLING]);
    run(0.8, [{ a: true }]);
    expect(events.filter((e) => e.k === "do" && e.what === "shot")).toHaveLength(1);
  });
  it("shows how much time is left on a stone cracked by a swap", () => {
    const { people: [a, b], run, kind, content } = round("swapshot", 2);
    put(a, -2, 0, { aim: 0 }); put(b, 2, 0);
    run(DT, [{ a: true }]);
    const t = kind("tile")[0], time = content.swapshot.main.crackShot;
    expect(t.a).toBe(CRACKED); expect(t.r).toBeCloseTo(time);
    run(time / 2); expect(t.z).toBeCloseTo(0.5, 1);
    run(time / 2); expect([t.a, t.z]).toEqual([GONE, 0]);
  });
  it("after the warning everybody stands where somebody else stood", () => {
    const { s, people, run } = round("swapshot", 4), at: [number, number][] = [[-3, 0], [3, 0], [0, -3], [0, 3]];
    s.beat = 0; s.clock = DT / 2; run(DT * 2); expect(s.beat).toBe(TRADE);
    people.forEach((p, i) => put(p, ...at[i])); s.clock = DT / 2; run(DT);
    expect(s.beat).toBe(0);
    people.forEach((p, i) => { expect(Math.hypot(p.x - at[i][0], p.y - at[i][1])).toBeGreaterThan(2); expect(at.some(([x, y]) => Math.hypot(p.x - x, p.y - y) < 0.6)).toBe(true); });
  });
});

describe("The end of a round", () => {
  /** A whole round of bots. When the finale began, when the last one was out, and who won. */
  const play = (mode: string, n: number, seed: number) => {
    const content = defaultContent(), out: number[] = []; let last = -1, done = false; content.modes[mode].countdown = 0;
    const sim: PartySim = new PartySim({ content, rng: rngFrom(seed), emit: (f) => { if (f.k === "do" && f.what === "last") last = sim.state.timer; if (f.k === "out" && !f.left) out.push(sim.state.timer); } });
    sim.toLobby(); sim.setMode(mode); sim.setBots(n); sim.onResult = () => { done = true; }; sim.startMatch();
    for (let t = 0; !done && t < 120; t += DT) sim.tick(DT);
    const end = sim.state.timer; for (let t = 0; t < 2; t += DT) sim.tick(DT);
    const winners = [...sim.state.players.values()].filter((p) => p.place === 1);
    return { last, end, out: out.at(-1) ?? -1, winners };
  };
  for (const mode of ["magnets", "airlock", "swapshot"]) it(`${mode} ends with a winner who still stands`, () => {
    for (const [n, seed] of [[2, 4], [5, 11], [9, 23], [12, 31]]) {
      const { last, end, out, winners } = play(mode, n, seed);
      if (mode !== "magnets" || last >= 0) expect(last).toBeGreaterThan(20);
      expect(out).toBeGreaterThan(Math.max(0, last)); expect(end - out).toBeLessThan(1);
      expect(winners.length).toBe(1); expect(winners[0].alive).toBe(true);
    }
  });
});

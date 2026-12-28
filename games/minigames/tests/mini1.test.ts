import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { BAR, CLOSED, DUCK, OPEN, RISING, SHUT, SOMEBODY } from "../rules/airlock.ts";
import { MINUS, PLUS, ringAt } from "../rules/magnets.ts";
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
  /** The direction between a bumper and a pad. */
  const C = Math.cos(0.4), Z = Math.sin(0.4);
  /** Two people close to each other, and one of them turns into the same colour. */
  const flip = (core: number, waited: number) => {
    const { people: [a, b], run, kind } = round("magnets", 2);
    kind("core")[0].v = 99; put(a, 4, 0, { tag: MINUS }); put(b, -4, 0, { tag: MINUS }); run(waited);
    kind("core")[0].v = core; put(a, 2.4 * C, 2.4 * Z, { tag: PLUS, alive: true, meter: 0, shield: 0, vx: 0, vy: 0 }); put(b, 3.6 * C, 3.6 * Z, { tag: MINUS, shield: 0, vx: 0, vy: 0 });
    run(DT, [{ a: true }]);
    return speed(b);
  };
  it("a flip after a long wait slings much further than a quick one", () => {
    const { people: [a, b], run, kind } = round("magnets", 2);
    kind("core")[0].v = 99; put(a, 4, 0, { tag: MINUS }); put(b, -4, 0, { tag: MINUS }); run(3.6); a.tag = PLUS; run(DT, [{ a: true }]); run(0.5);
    kind("core")[0].v = 99; put(a, 2.4 * C, 2.4 * Z, { tag: PLUS, alive: true, meter: 0, shield: 0, vx: 0, vy: 0 }); put(b, 3.6 * C, 3.6 * Z, { tag: MINUS, shield: 0, vx: 0, vy: 0 }); run(DT, [{ a: true }]);
    expect(flip(99, 3.6)).toBeGreaterThan(speed(b) * 2);
  });
  it("nobody slings far while the big magnet gets ready", () => { expect(flip(0.8, 3.6)).toBeLessThan(flip(99, 3.6) * 0.5); });
  it("the big magnet blows away who is the same, and pulls in who is not", () => {
    const { people: [a, b], run, kind } = round("magnets", 2), core = kind("core")[0], next = 3 - core.n;
    put(a, 4, 0, { tag: next }); put(b, -4, 0, { tag: core.n }); core.v = DT / 2; run(DT);
    expect(core.n).toBe(next); expect(a.vx).toBeGreaterThan(5); expect(b.vx).toBeGreaterThan(2);
  });
  it("the floor falls away ring by ring", () => {
    const { s, content, run, kind, events, people } = round("magnets", 2), M = content.magnets.main, full = kind("field")[0].r;
    people.forEach((p) => put(p, 2.2, 0)); s.clock = DT / 2; run(DT);
    expect(s.beat).toBe(1); expect(s.r).toBeCloseTo(ringAt(full, 1, M)); expect(s.r).toBeLessThan(full);
    expect(events.some((e) => e.k === "do" && e.what === "ring")).toBe(true);
  });
  it("whoever stays at the big magnet is shaken off, and a pad fills a jolt at once", () => {
    const { people: [a, b], run, kind, events, content } = round("magnets", 2), M = content.magnets.main, core = kind("core")[0], pad = kind("pad")[0];
    core.v = 99; put(b, -6, 0, { tag: MINUS, shield: 9 });
    for (let t = 0; t < M.bite + 0.2; t += DT) { put(a, core.r + 0.6, 0, { tag: MINUS, shield: 0 }); run(DT); }
    expect(events.some((e) => e.k === "do" && e.what === "bite" && e.id === "f0")).toBe(true); expect(events.some((e) => e.k === "do" && e.what === "bite" && e.id === "f1")).toBe(false);
    put(a, pad.x, pad.y, { shield: 0 }); run(DT); expect(events.some((e) => e.k === "do" && e.what === "pad" && e.id === "f0")).toBe(true); expect(pad.v).toBeGreaterThan(1);
  });
  it("nobody is out for good while two are left, before the last floor is there", () => {
    const { s, people: [a, b], run, events } = round("magnets", 2); b.lives = 1; put(a, 0, 3, { shield: 9 }); put(b, 30, 0); run(DT);
    expect(b.alive).toBe(false); expect(b.lives).toBe(1); expect(s.phase).toBe("playing");
    for (let t = 0; t < 60 && !events.some((e) => e.k === "do" && e.what === "last"); t += DT) { put(a, 0, 3, { shield: 9 }); if (b.alive) put(b, 0, -3, { shield: 9 }); run(DT); }
    expect(a.lives).toBe(2); expect(b.lives).toBe(2);
  });
  it("the big one is not fooled by somebody who keeps flipping next to it, and shakes harder every time", () => {
    const { people: [a, b], run, kind, events, content } = round("magnets", 2), M = content.magnets.main, core = kind("core")[0], hard: number[] = []; core.v = 99; put(b, 0, -5);
    for (let t = 0; t < M.bite * 20 && hard.length < 4; t += DT) {
      const n = events.length, away = Math.floor(t / 0.3) % 2; put(a, core.r + (away ? 1.6 : 0.6), 0, { shield: 0, stun: 0 }); put(b, 0, -5, { shield: 9 }); core.v = 99; run(DT);
      if (events.slice(n).some((e) => e.k === "do" && e.what === "bite" && e.id === "f0")) hard.push(speed(a));
    }
    expect(hard.length).toBe(4); expect(hard[3]).toBeGreaterThan(hard[0] * 1.3);
  });
  it("everybody is pulled to the middle before the last ring falls, and then the light blows away who is the same", () => {
    const { s, people: [a, b], run, kind, content, events } = round("magnets", 2), M = content.magnets.main; s.beat = M.rings - 1; s.r = ringAt(kind("field")[0].r, s.beat, M); s.clock = M.gather; const lives = a.lives;
    put(a, 3, s.r * 0 + 2, {}); put(b, -s.r + 0.6, 0, {}); run(M.gather + 0.05); expect(events.some((e) => e.k === "do" && e.what === "last")).toBe(true); expect(Math.hypot(b.x, b.y)).toBeLessThan(M.smallest); expect(a.lives).toBe(Math.min(lives, M.lastLives));
    run(M.lastCalm); const beam = kind("beam")[0], at = (p: Player, tag: number, d: number) => put(p, Math.cos(beam.a + d) * 2.4, Math.sin(beam.a + d) * 2.4, { tag, shield: 0, stun: 0 });
    a.vx = a.vy = b.vx = b.vy = 0; at(a, beam.n, 0); at(b, 3 - beam.n, 0.02); run(DT); expect(speed(a)).toBeGreaterThan(speed(b) + 1);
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
  for (const mode of ["magnets", "airlock", "swapshot"]) it(`${mode} ends in its finale, with a winner who still stands`, () => {
    for (const [n, seed] of [[2, 4], [5, 11], [9, 23], [12, 31]]) {
      const { last, end, out, winners } = play(mode, n, seed);
      expect(last).toBeGreaterThan(20); expect(out).toBeGreaterThan(last); expect(end - out).toBeLessThan(1);
      expect(winners.length).toBe(1); expect(winners[0].alive).toBe(true);
    }
  });
});

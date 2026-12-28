import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { TAPED } from "../rules/rocket.ts";
import { behind, CALM as STILL, EAST, HEAD, JUMP, mad, shadowLength, shadowOf, WARN, WEST } from "../rules/shade.ts";
import { CALM, SCARED } from "../rules/sheep.ts";
import { IDLE, type Fx, type Player, type Thing } from "../schema.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60;
/** A round that has just started, in which nobody does anything. */
function round(mode: string, n: number, change?: (c: ReturnType<typeof defaultContent>) => void) {
  const content = defaultContent();
  for (const m of Object.values(content.modes)) m.countdown = 0;
  change?.(content);
  const events: Fx[] = [], sim = new PartySim({ content, rng: rngFrom(5), emit: (e) => events.push(e) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(`f${i}`, `F${i}`);
  sim.startMatch();
  const people = [...sim.state.players.values()] as Player[];
  const run = (seconds: number, each?: () => void) => { for (let t = 0; t < seconds - 1e-6; t += DT) { each?.(); people.forEach((_, i) => sim.apply(`f${i}`, IDLE, DT)); sim.tick(DT); } };
  run(0.1);
  const things = (kind: string): Thing[] => [...sim.state.things.values()].filter((t) => t.kind === kind);
  const did = (what: string) => events.filter((e) => e.k === "do" && e.what === what).length;
  return { sim, s: sim.state, people, run, things, did, content };
}
const put = (p: Player, x: number, y: number, aim = 0) => Object.assign(p, { x, y, vx: 0, vy: 0, mx: 0, my: 0, aim, shield: 0 });

describe("Shade", () => {
  it("a shadow is a body with a round head, and nothing in front of the feet", () => {
    const wide = 0.3, long = 2.4;
    expect(behind(1, 0, 0, long, wide)).toBe(true);
    expect(behind(-1, 0, 0, long, wide)).toBe(false);
    expect(behind(1, wide * 1.1, 0, long, wide)).toBe(false);
    // The head is wider than the body, and it is where the shadow ends.
    expect(behind(long - wide * HEAD, wide * 1.1, 0, long, wide)).toBe(true);
    expect(behind(long + 0.05, 0, 0, long, wide)).toBe(false);
  });
  it("cools whoever stands in the shadow of a parasol, and not whoever stands under it", () => {
    const { s, people: [a, b], run, things, content } = round("shade", 2), t = things("parasol")[0];
    a.meter = b.meter = 0.5;
    run(0.5, () => { const at = shadowOf(t, s.clock, shadowLength(s, content.shade.main)); put(a, at.x, at.y); put(b, t.x - Math.cos(s.clock) * 0.6, t.y - Math.sin(s.clock) * 0.6); });
    expect(a.meter).toBeLessThan(0.5); expect(b.meter).toBeGreaterThan(0.5);
  });
  it("the sun warns, and then jumps to the other side, but always stays over the sea", () => {
    const { s, people, run, did } = round("shade", 4), seen = new Set<number>(), side = s.clock > Math.PI / 2;
    let there = false;
    run(14, () => { for (const p of people) p.meter = 0; if (!seen.has(JUMP) || seen.has(WARN)) seen.add(s.beat); there ||= (s.clock > Math.PI / 2) !== side; expect(s.clock).toBeGreaterThanOrEqual(EAST - 0.01); expect(s.clock).toBeLessThanOrEqual(WEST + 0.01); });
    expect([...seen]).toEqual([STILL, WARN, JUMP]);
    expect(did("warn")).toBeGreaterThan(0); expect(there).toBe(true);
  });
  it("goes mad at the end, and when two of many are left", () => {
    const { s, people, content } = round("shade", 4), S = content.shade.main;
    expect(mad(s, S)).toBe(false);
    people[0].alive = people[1].alive = false; expect(mad(s, S)).toBe(true);
    people[0].alive = people[1].alive = true; s.timer = S.time - S.noon + 1; expect(mad(s, S)).toBe(true);
  });
  it("an ice cream cools one person, once", () => {
    const { sim, people: [a, b], run, things, did } = round("shade", 2);
    put(a, 0, 0); put(b, 5, 0); a.meter = 0.9;
    sim.add("ice", { x: 0, y: 0, n: 1, v: 5, r: 0.5 });
    run(DT * 2);
    expect(a.meter).toBeLessThan(0.7); expect(did("lick")).toBe(1); expect(things("ice")).toHaveLength(0);
  });
});

describe("Rocket Night", () => {
  it("the last two with one life both get a rocket", () => {
    const { people, run, things, did } = round("rocket", 4);
    people.forEach((p, i) => { p.lives = i < 2 ? 1 : 0; if (i > 1) { p.alive = false; p.ghost = true; } });
    for (const t of things("rocket")) t.v = 99;
    // The rocket of the round before is gone first.
    people.forEach((p) => { p.tag = 0; }); for (const t of things("rocket")) t.owner = "nobody";
    run(2);
    expect(did("joust")).toBe(1);
    expect(people.slice(0, 2).map((p) => p.tag)).toEqual([TAPED, TAPED]);
    // Touching does not swap anything now: only a launch helps.
    expect(new Set(things("rocket").map((t) => t.owner)).size).toBe(2);
  });
});

describe("Armed Sheep", () => {
  /** One sheep that looks at the first player, and one that stands wherever the test wants. */
  function field(x: number, y: number) {
    const all = round("sheep", 3, (c) => { c.sheep.main.walk = 0; c.sheep.main.panicFrom = 200; }), flock = all.things("sheep");
    flock.forEach((t, i) => Object.assign(t, { x: i ? -6 + i * 1.6 : 0, y: i ? -6 : 0, a: i ? -Math.PI / 2 : 0, n: CALM, target: "" }));
    Object.assign(flock[1], { x, y });
    for (const t of all.things("bale")) Object.assign(t, { x: -6, y: 6 });
    return { ...all, flock };
  }
  it("wool stops a shot, and that sheep shoots next", () => {
    const { people: [a, b, c], run, flock } = field(3, 0);
    put(a, 5.5, 0); put(b, -5, 2); put(c, -5, 0);
    const lives = a.lives;
    Object.assign(flock[0], { n: SCARED, v: DT, target: "f0", owner: "f2" });
    run(DT * 2);
    expect(a.lives).toBe(lives);
    expect([flock[1].n, flock[1].owner]).toEqual([SCARED, "f2"]);
  });
  it("whoever is behind takes the heart of whom they hit", () => {
    const { people: [a, b, c], run, flock } = field(-2, -5);
    put(a, 4, 0); put(b, -5, 2); put(c, -5, 0);
    a.lives = 3; c.lives = 1;
    Object.assign(flock[0], { n: SCARED, v: DT, target: "f0", owner: "f2" });
    run(DT * 2);
    expect([a.lives, c.lives]).toEqual([2, 2]);
  });
});

import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { TAPED } from "../rules/rocket.ts";
import { behind, CALM as STILL, EAST, FLIES, HEAD, IN, JUMP, mad, shadowLength, shadowOf, STANDS, WALKS, WARN, WEST, pushAt } from "../rules/shade.ts";
import { CALM, EATS, EMPTY, SCARED } from "../rules/sheep.ts";
import { IDLE, type Command, type Fx, type Player, type Thing } from "../schema.ts";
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
  const run = (seconds: number, each?: () => void, cmds: Partial<Command>[] = []) => { for (let t = 0; t < seconds - 1e-6; t += DT) { each?.(); people.forEach((_, i) => sim.apply(`f${i}`, { ...IDLE, ...cmds[i] }, DT)); sim.tick(DT); } };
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
  it("there is never shade in the middle, wherever the sun is, also after the wind", () => {
    const { s, people, run, things, content } = round("shade", 8), S = content.shade.main;
    run(30, () => { for (const p of people) { p.meter = 0; put(p, 0, -5); } for (const t of things("parasol")) if (t.n !== FLIES) for (const c of [EAST + 0.3, WEST - 0.3]) { const at = shadowOf(t, c, shadowLength(s, S)); expect(Math.hypot(at.x, at.y)).toBeGreaterThan(t.r * 0.8); } });
  });
  it("a push out of the shade burns, cools whoever pushed, and earns their heart", () => {
    const { s, people: [a, b], run, things, did, content } = round("shade", 2, (c) => { c.shade.main.jumpFirst = 99; c.shade.main.gustFirst = 99; }), t = things("parasol")[0], at = shadowOf(t, s.clock, shadowLength(s, content.shade.main));
    put(b, at.x, at.y); put(a, at.x + Math.sign(at.x), at.y, at.x > 0 ? Math.PI : 0); a.meter = 0.5; b.meter = 0.9; a.lives = 1; b.lives = 3;
    run(DT, undefined, [{ a: true }]); run(3, () => { b.shield = 0; if (a.shield <= 0) a.meter = 0.3; });
    expect(did("push")).toBe(1); expect(did("scorch")).toBe(1); expect([a.lives, b.lives]).toEqual([2, 2]);
  });
  it("the wind moves a parasol, and in the end there are none", () => {
    const { people, run, things } = round("shade", 6), t = things("parasol")[0], was = { x: t.x, y: t.y };
    t.n = 1; t.v = 0.1;
    const alive = () => { for (const p of people) { p.meter = 0; p.lives = 3; } };
    run(1, alive); expect(t.n).toBe(FLIES); expect(Math.hypot(t.x - was.x, t.y - was.y)).toBeGreaterThan(1);
    run(3, alive); expect(t.n).toBe(STANDS);
    run(48, alive); expect(things("parasol").filter((o) => o.n !== WALKS)).toHaveLength(0);
  });
  it("in the last seconds the beach gets smaller, and a crab carries the only shade", () => {
    const { s, people, run, things, did, content } = round("shade", 6), S = content.shade.main, full = s.r; let far = 0, was = { x: 0, y: 0 };
    const alive = () => { for (const p of people) { p.meter = 0; p.lives = 3; } };
    run(S.time - S.tide - 0.5, alive); expect(s.r).toBe(full);
    run(S.tide - 1, () => { alive(); const t = things("parasol").find((o) => o.n === WALKS); if (t) { far += was.x || was.y ? Math.hypot(t.x - was.x, t.y - was.y) : 0; was = { x: t.x, y: t.y }; } });
    expect(did("tide")).toBe(1); expect(did("crab")).toBe(1); expect(s.r).toBeCloseTo(full * S.small, 3); expect(far).toBeGreaterThan(5);
    for (const p of people) expect(Math.hypot(p.x, p.y)).toBeLessThan(s.r);
  });
  it("only offers a counter in reach, in front and while off balance", () => {
    const { people: [a, b], content } = round("shade", 2), S = content.shade.main;
    put(a, 0, 0); put(b, S.reach, 0); b.dashCd = S.pause;
    expect(pushAt(a, b, S)).toBe("counter");
    b.shield = 1; expect(pushAt(a, b, S)).toBe("miss");
    put(b, -1, 0); expect(pushAt(a, b, S)).toBe("miss");
    put(b, S.reach + 0.1, 0); expect(pushAt(a, b, S)).toBe("miss");
    put(b, 1, 0); b.dashCd = S.pause - S.open;
    expect(pushAt(a, b, S)).toBe("push");
  });
  it("either player can burn first when both are equally hot", () => {
    const { sim, people: [a, b], run } = round("shade", 2), first = new Set<number>();
    sim.state.things.clear();
    for (let i = 0; i < 16; i++) {
      put(a, -3, 0); put(b, 3, 0);
      a.alive = b.alive = true; a.lives = b.lives = 2; a.meter = b.meter = 1;
      run(DT); first.add(a.lives);
      expect(a.lives + b.lives).toBe(3);
    }
    expect(first.size).toBe(2);
  });
  it("whoever just pushed and missed flies much further", () => {
    const far = (cd: number) => { const { people: [a, b], run } = round("shade", 2, (c) => { c.shade.main.jumpFirst = 99; }); put(b, 1, 0); put(a, 0, 0); b.dashCd = cd; run(DT, undefined, [{ a: true }]); run(0.6); return b.x; };
    expect(far(1.7) - 1).toBeGreaterThan((far(0) - 1) * 1.4);
  });
  it("two people who are left at the end never both make it", () => {
    for (let n = 2; n < 5; n++) { const { s, people, run, content } = round("shade", n); let first = 0; run(content.shade.main.time + 9, () => { if (s.phase === "results") first ||= people.filter((p) => p.place === 1).length; if (s.timer < content.shade.main.time - 1) people.forEach((p, i) => { p.meter = 0.2 + i * 1e-4; p.lives = 2; }); }); expect(first).toBe(1); }
  });
  it("the wave cools whom it reaches, and throws them up the beach", () => {
    const { people: [a, b], run, things } = round("shade", 2, (c) => { c.shade.main.waveAt = 0; c.shade.main.waveWarn = 0.2; });
    put(a, 0, -4); put(b, 0, 5); a.meter = b.meter = 0.6;
    let top = -9; run(1.4, () => { top = Math.max(top, a.y); });
    expect(things("wave")).toHaveLength(1);
    expect(a.meter).toBeLessThan(0.5); expect(b.meter).toBeGreaterThan(0.6); expect(top).toBeGreaterThan(-3.5);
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
    people[0].lives = people[1].lives = 0; expect(mad(s, S)).toBe(true);
    people[0].lives = people[1].lives = 2; s.timer = S.time - S.noon + 1; expect(mad(s, S)).toBe(true);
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
  it("a bang is the work of whoever just passed it on, and in time it always earns a heart", () => {
    const { people: [a, b, c], run, things } = round("rocket", 3); run(3);
    for (const p of [a, b, c]) { p.tag = 0; p.lives = 2; } const t = things("rocket")[0]; for (const o of things("rocket").slice(1)) o.owner = "nobody";
    Object.assign(t, { owner: "f0", v: 1, r: 0 }); a.tag = TAPED; a.lives = 2; b.lives = 1;
    put(c, 6, 0); run(0.2, () => { put(a, 0, -4); put(b, 0.9, -4); });
    expect(t.owner).toBe("f1"); run(1.2);
    expect([a.lives, b.lives]).toEqual([3, 0]);
  });
  it("a dash makes it a slam, and a dash at the last moment gets you out of it", () => {
    const touch = (mine: number, theirs: number) => {
      const { people: [a, b, c], run, things, did, content } = round("rocket", 3), full = content.world.main.dashCooldown; run(3);
      for (const p of [a, b, c]) { p.tag = 0; p.lives = 2; p.shield = 0; } const t = things("rocket")[0]; for (const o of things("rocket").slice(1)) o.owner = "nobody";
      Object.assign(t, { owner: "f0", v: 5, r: 0, target: "" }); a.tag = TAPED; put(c, 6, 0); put(a, 0, -4); put(b, 0.9, -4); a.dashCd = mine && full - mine; b.dashCd = theirs && full - theirs;
      run(DT * 2); return [t.owner, t.v < 4, did("slam"), did("slip")];
    };
    expect(touch(0, 0)).toEqual(["f1", false, 0, 0]);
    expect(touch(0.1, 0)).toEqual(["f1", true, 1, 0]);
    expect(touch(0, 0.1)).toEqual(["f0", false, 0, 1]);
  });
  it("a searchlight finds whoever stands still", () => {
    const { people, run, things } = round("rocket", 4), start = people[0].tag; run(1);
    const n = things("lamp").length; expect(start).toBe(0);
    run(1.4, () => { people.forEach((p, i) => { if (i) { p.mx = 1; } }); });
    expect(n).toBeGreaterThan(0); expect(things("lamp")).toHaveLength(0); expect(things("rocket").length).toBeGreaterThan(0);
  });
});

describe("Armed Sheep", () => {
  /** One sheep that looks at the first player, and one that stands wherever the test wants. */
  function field(x: number, y: number) {
    const all = round("sheep", 3, (c) => { c.sheep.main.walk = 0; c.sheep.main.calm = 0; c.sheep.main.quiet = 99; c.sheep.main.panicFrom = 200; }), flock = all.things("sheep");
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
  it("shoots whoever shouts in its face, and somebody else when the shout comes from behind", () => {
    for (const [x, who] of [[1.6, "f1"], [-1.6, "f0"]] as const) {
      const { people: [a, b, c], run, flock } = field(-4, -5);
      put(a, 5, 1.2); put(b, x, 0); put(c, -6, 0); Object.assign(flock[0], { target: "f0" });
      run(DT, undefined, [{}, { a: true }]);
      expect([flock[0].n, flock[0].target, flock[0].owner]).toEqual([SCARED, who, "f1"]);
    }
  });
  it("a shout in the last blink turns it right around, and that always earns a heart", () => {
    const { people: [a, b, c], run, flock, did } = field(-4, -5);
    put(a, 1.8, 0); put(b, -5, 0.3); put(c, -6, 5); a.lives = 3; b.lives = 1;
    Object.assign(flock[0], { n: SCARED, v: 0.2, target: "f0", owner: "f2" });
    run(DT, undefined, [{ a: true }]); expect(did("flip")).toBe(1);
    run(0.4); expect([a.lives, b.lives]).toEqual([4, 0]);
  });
  it("a shout that nobody hears costs you your breath, and the nearest sheep looks at you", () => {
    const { people: [a, b, c], run, flock, did } = field(-6.5, -5);
    put(a, 0, 5); put(b, 3, 0); put(c, 6, 0); for (const t of flock.slice(1)) t.n = EMPTY, t.v = 9;
    Object.assign(flock[0], { target: "f1" });
    run(DT, undefined, [{ a: true }]);
    expect(did("nobody")).toBe(1); expect(a.stun).toBeGreaterThan(0.5); expect(flock[0].target).toBe("f0");
    run(0.6); expect(Math.abs(flock[0].a)).toBeGreaterThan(0.8);
  });
  it.each([
    { sheep: "eating", state: EATS, heard: true },
    { sheep: "watching", state: CALM, heard: true },
    { sheep: "about to shoot", state: SCARED, heard: true },
    { sheep: "reloading", state: EMPTY, heard: false },
    { sheep: "out of earshot", state: CALM, heard: false, distance: 4 },
  ])("only restarts the quiet timer for a heard shout when the sheep is $sheep", ({ state, heard, distance = 1.7 }) => {
    const { s, content, people: [a, b, c], run, flock, did } = field(4, distance);
    put(a, 4, 0); put(b, -4, 2); put(c, -4, -2);
    // A distant sheep is watching as you shout just before the quiet timer runs out.
    content.sheep.main.quiet = 2; s.timer = content.sheep.main.quiet - DT / 2;
    flock[0].target = "f0";
    for (const t of flock.slice(1)) Object.assign(t, { n: EMPTY, v: 9 });
    Object.assign(flock[1], { n: state, v: 0.2 });
    run(DT * 2, undefined, [{ a: true }]);
    expect(did("shout")).toBe(heard ? 1 : 0);
    expect(did("nobody")).toBe(heard ? 0 : 1);
    expect(flock[0].n).toBe(heard ? CALM : SCARED);
  });
  it("sheep never stand inside each other or inside the hay for long", () => {
    const { run, flock, things } = field(0.2, 0.1); Object.assign(things("bale")[0], { x: 0, y: 0.9 }); run(1.5);
    for (const t of flock.slice(0, 2)) for (const b of things("bale")) expect(Math.hypot(t.x - b.x, t.y - b.y)).toBeGreaterThan(1.4);
    expect(Math.hypot(flock[0].x - flock[1].x, flock[0].y - flock[1].y)).toBeGreaterThan(1.3);
  });
  it("whoever is behind takes the heart of whom they hit", () => {
    const { people: [a, b, c], run, flock } = field(-2, -5);
    put(a, 4, 0); put(b, -5, 2); put(c, -5, 0);
    a.lives = 3; c.lives = 1;
    Object.assign(flock[0], { n: SCARED, v: DT, target: "f0", owner: "f2" });
    run(DT * 2);
    expect([a.lives, c.lives]).toEqual([2, 2]);
  });
  it("eats in the first seconds, and then does not trust whoever is quiet", () => {
    const { people: [a, b], run, things, did } = round("sheep", 2);
    for (const t of things("bale")) Object.assign(t, { x: -7, y: 7 });
    run(2, () => { put(a, 3, 0); put(b, -3, 0); }, [{ a: true }]);
    expect(things("sheep").every((t) => t.n === EATS)).toBe(true); expect(did("scared")).toBe(0);
    run(16, () => { put(a, 3, 0); a.lives = b.lives = 3; });
    expect(did("shot")).toBeGreaterThan(0); expect(things("sheep").some((t) => t.n === CALM || t.n === EMPTY)).toBe(true);
  });
  it("a ghost bot ignores a sheep whose target has just left", () => {
    const { sim, flock } = field(-2, -5);
    const ghost = sim.addPlayer("bot", "Bot", true);
    put(ghost, 0, 0); flock[0].target = "f0";
    sim.removePlayer("f0");
    sim.content.bots.normal.slip = 0;
    sim.tick(DT);
    expect(ghost.ghost).toBe(true);
    expect(flock[0].target).not.toBe("f0");
  });
  it("a late ghost that earns a heart can win", () => {
    const { sim, people: [a, b, c], run, flock } = field(-2, -5);
    const ghost = sim.addPlayer("late", "Late"); sim.enter("late");
    put(a, 4, 0); put(b, -5, 2); put(c, -5, 0);
    Object.assign(flock[0], { n: SCARED, v: DT, target: "f0", owner: "late" });
    run(0.2);
    expect(ghost.alive).toBe(true);
    expect(sim.outAt("late")).toBe(Infinity);
    sim.removePlayer("f0"); sim.removePlayer("f1"); sim.removePlayer("f2");
    run(DT);
    expect(ghost.place).toBe(1);
  });
  it("a ghost that gets somebody hit comes back, once", () => {
    const { people: [a, b, c], run, flock, did } = field(-2, -5);
    put(a, 4, 0); put(b, -5, 2); put(c, -5, 0);
    Object.assign(c, { alive: false, lives: 0, ghost: true });
    Object.assign(flock[0], { n: SCARED, v: DT, target: "f0", owner: "f2" });
    run(0.2);
    expect(did("revenge")).toBe(1); expect([c.lives, c.ghost]).toEqual([1, false]);
  });
});

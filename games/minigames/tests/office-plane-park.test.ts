import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { cutOpen } from "../rules/chairs.ts";
import { course, cutAt, DOORS, nearest, spotOn } from "../rules/course.ts";
import { CART, CRASHED, FALLING, FAST, HOLDING, LANDED, OPEN, SMALL, openingHeight } from "../rules/chute.ts";
import { ALERT, DUG, GOOD, SHAPES } from "../rules/walkies.ts";
import { IDLE, type Command, type Fx, type Player, type Thing } from "../schema.ts";
import { PartySim } from "../sim.ts";

const DT = 1 / 60;
/** A round that has just started, with people who only do what the test says. */
function round(mode: string, n: number, seed = 5) {
  const content = defaultContent();
  for (const m of Object.values(content.modes)) m.countdown = 0;
  const events: Fx[] = [], sim = new PartySim({ content, rng: rngFrom(seed), emit: (e) => events.push(e) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(`f${i}`, `F${i}`);
  sim.startMatch();
  const people = [...sim.state.players.values()] as Player[];
  const run = (seconds: number, cmds: Partial<Command>[] = []) => { for (let t = 0; t < seconds - 1e-6; t += DT) { people.forEach((_, i) => sim.apply(`f${i}`, { ...IDLE, ...cmds[i] }, DT)); sim.tick(DT); } };
  const did = (what: string) => events.filter((e) => e.k === "do" && e.what === what), things = (kind: string) => [...sim.state.things.values()].filter((t) => t.kind === kind) as Thing[];
  run(0.1);
  return { sim, s: sim.state, content, people, run, did, things };
}

describe("Fire Extinguisher Grand Prix", () => {
  it("has a course that closes, and is narrow at the doors", () => {
    const c = course(24);
    for (const d of DOORS) expect(spotOn(c, d.u).w).toBeLessThan(2.4);
    for (let u = 0; u < 1; u += 0.05) { const p = spotOn(c, u), n = nearest(c, p.x, p.y); expect(Math.abs(((n.u - u + 1.5) % 1) - 0.5)).toBeLessThan(0.02); expect(Math.abs(n.off)).toBeLessThan(0.1); }
  });
  it("whoever is slower spins when two people crash", () => {
    const { s, people: [a, b], run, did } = round("chairs", 2), p = spotOn(course(s.r), 0.01);
    const at = (q: Player, by: number, v: number) => Object.assign(q, { x: p.x + p.dx * by, y: p.y + p.dy * by, vx: p.dx * v, vy: p.dy * v });
    at(a, -1, 11); at(b, 1, -5);
    run(0.3);
    expect(did("crash").length).toBe(1);
    expect(b.stun).toBeGreaterThan(0); expect(a.stun).toBe(0);
  });
  it("does not always give the same people the same start", () => {
    const seen = Array.from({ length: 6 }, () => ({ ways: new Set<number>(), lanes: new Set<number>() })), plants = new Set<number>();
    for (let seed = 1; seed <= 30; seed++) {
      const { s, people, things } = round("chairs", 6, seed), c = course(s.r);
      // Three on each side, and everybody looks the way they have to go.
      expect(people.filter((p) => p.tag === 1)).toHaveLength(3);
      people.forEach((p, i) => { const at = nearest(c, p.x, p.y), way = p.tag === 1 ? 1 : -1; seen[i].ways.add(way); seen[i].lanes.add(Math.sign(Math.round(at.off * 10))); expect(Math.cos(p.aim - Math.atan2(spotOn(c, at.u).dy * way, spotOn(c, at.u).dx * way))).toBeGreaterThan(0.9); });
      const t = things("plant")[0]; plants.add(Math.sign(nearest(c, t.x, t.y).off));
    }
    for (const q of seen) { expect(q.ways.size).toBe(2); expect(q.lanes.size).toBe(3); }
    expect(plants.size).toBe(2);
  });
  it("a full tank on the floor fills you up and gives a push", () => {
    const { people: [a], run, things } = round("chairs", 2), t = things("tank")[0];
    Object.assign(a, { x: t.x, y: t.y, vx: 0, vy: 0, meter: 0 });
    run(0.05);
    expect(a.meter).toBeGreaterThan(0.9); expect(a.dashCd).toBeGreaterThan(0.5); expect(t.n).toBe(0);
  });
  it("lets both chairs recover together after an even head-on collision", () => {
    const { s, people: [a, b], run, did } = round("chairs", 2), line = spotOn(course(s.r), 0);
    for (const [i, p] of [a, b].entries()) {
      const side = i ? -1 : 1;
      Object.assign(p, { x: line.x - line.dx * side, y: line.y - line.dy * side, vx: line.dx * 9 * side, vy: line.dy * 9 * side });
    }
    run(0.25);
    expect(did("crash")).toHaveLength(1); expect(a.stun).toBeGreaterThan(0); expect(a.stun).toBeCloseTo(b.stun);
  });
  it("steering without spraying cuts sideways drift", () => {
    const drift = (steer: boolean) => {
      const { people: [a], run } = round("chairs", 2);
      Object.assign(a, { vx: 8, vy: 0 }); run(0.25, [{ my: steer ? 1 : 0 }]);
      return a.vx;
    };
    expect(drift(true)).toBeLessThan(drift(false) * 0.75);
  });
  it("can turn off puddles without turning off the spray", () => {
    const { people: [a], run, content, things } = round("chairs", 2);
    content.chairs.main.foamMost = 0; run(0.5, [{ a: true }]);
    expect(things("foam")).toHaveLength(0); expect(a.meter).toBeLessThan(1);
  });
  it("foam stays on the floor and holds you back", () => {
    const { sim, s, people: [a, b], run } = round("chairs", 2), p = spotOn(course(s.r), 0.98, 1), q = spotOn(course(s.r), 0.98, -1);
    Object.assign(a, { x: p.x, y: p.y, vx: p.dx * 6, vy: p.dy * 6 }); Object.assign(b, { x: q.x, y: q.y, vx: q.dx * 6, vy: q.dy * 6 });
    for (const k of [0, 1, 2, 3]) sim.add("foam", { x: p.x + p.dx * k, y: p.y + p.dy * k, r: 0.9, v: 9 });
    run(0.4);
    expect(Math.hypot(a.vx, a.vy)).toBeLessThan(Math.hypot(b.vx, b.vy) * 0.85);
  });
});

describe("The short cut of the Grand Prix", () => {
  /** Rolls at the first doors from just in front of them. How far past the doors do you get? */
  function through(open: boolean) {
    const { s, content, people: [p, q], run } = round("chairs", 2), W = content.chairs.main, c = course(s.r), at = cutAt(c, c.cut.a - 1.6), door = cutAt(c, c.cut.a);
    // Early in the time that they are open or shut, so that they stay that way.
    for (let was = !open, t = 0; t < 60; t += DT) { const now = cutOpen(s.timer, s.beat, W.cutOpen, W.cutEvery); if (now === open && was !== open) break; was = now; run(DT); }
    Object.assign(q, { x: 0, y: 0, vx: 0, vy: 0 }); Object.assign(p, { x: at.x, y: at.y, vx: at.dx * 8, vy: at.dy * 8 }); let far = -9;
    for (let t = 0; t < 1; t += DT) { run(DT); far = Math.max(far, (p.x - door.x) * door.dx + (p.y - door.y) * door.dy); }
    expect(cutOpen(s.timer, s.beat, W.cutOpen, W.cutEvery)).toBe(open); return far;
  }
  it("lets you in when its doors are open, and only then", () => { expect(through(true)).toBeGreaterThan(0.8); expect(through(false)).toBeLessThan(0.1); });
  it("is always open in the last lap", () => { for (let t = 0; t < 60; t += 0.5) expect(cutOpen(t, 2, 4, 9)).toBe(true); });
});

describe("The finish of the Grand Prix", () => {
  function race(n: number) {
    const g = round("chairs", n), c = course(g.s.r);
    /** Puts somebody just before the end of a lap, and lets them roll over the line until they are in. */
    const bring = (i: number) => { const p = g.people[i]; for (let k = 0; k < 40 && !p.hold; k++) for (const d of [0.3, 0.6, 0.9, 0.01]) { if (p.hold) break; const q = spotOn(c, d * (p.tag === 2 ? -1 : 1)); Object.assign(p, { x: q.x, y: q.y, vx: 0, vy: 0, stun: 0 }); g.run(DT); } };
    return { ...g, c, bring };
  }
  it("uses the painted line and the fraction of a tick for a photo finish", () => {
    const { s, people, run, c } = race(2), [a, b] = [...people].sort((p, q) => p.tag - q.tag);
    function roll(first: number, second: number) {
      for (const [i, p] of [a, b].entries()) {
        const q = spotOn(c, i ? -second : first, i ? -1 : 1);
        Object.assign(p, { x: q.x, y: q.y, vx: 0, vy: 0, stun: 0 });
      }
      run(DT);
    }
    for (let lap = 0; lap < s.clock; lap++) for (const d of [0.3, 0.6, 0.9, 0.999]) roll(d, d);
    expect(a.hold).toBe(""); expect(b.hold).toBe("");
    roll(0.0002, 0.0008);
    expect(b.vz).toBeLessThan(a.vz); expect(b.place).toBe(1); expect(a.place).toBe(2);
  });
  it("the others get a while to come in as well, and it ends when everybody is there", () => {
    const { s, bring, people, things, content, run } = race(3);
    bring(0); expect(people[0].hold).toBe("done"); expect(things("flag").length).toBe(1);
    const left = things("flag")[0].v - s.timer; expect(left).toBeGreaterThan(content.chairs.main.after - 1); expect(s.phase).toBe("playing");
    bring(1); expect(s.phase).toBe("playing"); bring(2); run(0.1); expect(s.phase).toBe("results");
    expect(people.map((p) => p.place)).toEqual([1, 2, 3]);
  });
  it("does not end early when a finisher leaves", () => {
    const { sim, s, bring } = race(3);
    bring(0); sim.removePlayer("f0"); bring(1);
    expect(s.phase).toBe("playing");
    bring(2); expect(s.phase).toBe("results");
  });
  it("does not wait for a late ghost at the finish", () => {
    const { sim, s, bring } = race(2);
    sim.addPlayer("late", "Late"); sim.enter("late");
    bring(0); bring(1);
    expect(s.phase).toBe("results");
  });
  it("whoever is in sits next to the line, and can spray at the others", () => {
    const { bring, people: [a, b], run, c, things } = race(2), line = spotOn(c, 0);
    bring(0); run(2.5); expect(Math.abs(nearest(c, a.x, a.y).off)).toBeGreaterThan(line.w + 0.5);
    Object.assign(b, { x: line.x, y: line.y, vx: 0, vy: 0 }); run(0.5, [{ a: true }]);
    expect(b.y).toBeLessThan(line.y - 0.2); expect(things("foam").length).toBeGreaterThan(0);
  });
  it("an empty extinguisher coughs when you keep pressing, and whoever is behind blows harder", () => {
    const { people: [a, b], run } = race(2); let puffs = 0, was = 0;
    for (let t = 0; t < 12; t += DT) { run(DT, [{ a: true }]); if (a.meter > 0 && was <= 0 && t > 1) puffs++; was = a.meter; }
    expect(puffs).toBeGreaterThan(1); expect(b.vz).toBeGreaterThan(0.1);
  });
});

describe("Let Go of Me", () => {
  function fall(n: number, seed = 5) {
    const g = round("chute", n, seed);
    g.run(g.content.chute.main.wait + g.content.chute.main.clear + 0.2);
    expect(g.people[0].tag).toBe(FALLING);
    for (const t of [...g.s.things.values()]) if (t.kind !== "target") Object.assign(t, { x: 90, y: 90 });
    g.people.forEach((p, i) => Object.assign(p, { x: i * 5 - 5, y: 5, z: 60 }));
    return g;
  }
  it("nobody can open close to the plane", () => {
    const { people: [a], run, content } = round("chute", 1), C = content.chute.main;
    run(C.wait + C.clear * 0.6); expect(a.tag).toBe(FALLING);
    run(DT, [{ a: true }]); expect(a.tag).toBe(FALLING);
    run(C.clear * 0.5); run(DT, [{ a: true }]); expect(a.tag).toBe(OPEN);
  });
  it("whoever opened too early can cut loose and open again, but not when it is too low for that", () => {
    const { people: [a], run, content } = fall(1), C = content.chute.main;
    run(DT, [{ a: true }]); run(DT); run(DT, [{ a: true }]); expect(a.tag).toBe(OPEN);
    run(C.loose); a.z = 60; run(DT, [{ a: true }]); expect(a.tag).toBe(FALLING);
    run(DT); a.z = 25; run(DT, [{ a: true }]); expect(a.tag).toBe(OPEN);
    run(C.loose); a.z = openingHeight(C, 0) + C.spare - 1; run(DT, [{ a: true }]); expect(a.tag).toBe(OPEN);
  });
  it("opening in time lands you, and doing nothing does not", () => {
    const { people: [a, b], run } = fall(2);
    a.z = 14; b.z = 14;
    run(DT, [{ a: true }]);
    expect(a.tag).toBe(OPEN);
    while (a.tag === OPEN) run(DT);
    expect([a.tag, b.tag]).toEqual([LANDED, CRASHED]);
    expect(a.score).toBeGreaterThan(10); expect(b.score).toBe(0);
  });
  it("the middle of the target is worth more than the grass next to it", () => {
    const { people: [a, b, c], run, things } = fall(3), t = things("target")[0];
    a.z = b.z = 12; c.z = 60; Object.assign(a, { x: t.x, y: t.y }); Object.assign(b, { x: t.x + t.r + 2, y: t.y });
    run(DT, [{ a: true }, { a: true }]); while (a.tag === OPEN || b.tag === OPEN) run(DT);
    expect(a.score - b.score).toBeGreaterThan(40);
  });
  it("you cannot open while somebody holds you, and they are glad when you crash", () => {
    const { people: [a, b, c], run, did } = fall(3);
    Object.assign(b, { x: a.x + 1, y: a.y, z: 24 }); a.z = 24; c.z = 90; b.dashCd = 0;
    run(DT, [{}, { b: true }]);
    expect(b.tag).toBe(HOLDING);
    run(DT, [{ a: true }, { b: true }]);
    expect(a.tag).toBe(FALLING); expect(did("stuck").length).toBe(1);
    run(0.55, [{}, { b: true }]); run(DT); run(DT, [{}, { a: true }]);
    expect(b.tag).toBe(OPEN);
    run(1.6);
    expect(a.tag).toBe(CRASHED); expect(b.score).toBeGreaterThan(0);
  });
  it("lets you shake off somebody even after opening, without reopening for more points", () => {
    const { people: [a, b], run, did } = fall(2);
    Object.assign(b, { x: a.x + 1, y: a.y, z: a.z, dashCd: 0 });
    run(DT, [{ a: true }, { b: true }]);
    expect(a.tag).toBe(OPEN); expect(b.tag).toBe(HOLDING);
    for (let i = 0; i < 8; i++) { run(DT, [{}, { b: true }]); run(DT, [{ a: true }, { b: true }]); }
    expect(b.tag).toBe(FALLING); expect(a.tag).toBe(OPEN); expect(a.pace).toBe(1); expect(did("open")).toHaveLength(1);
  });
  it("leaves enough room to slow down on the fast jump", () => {
    const { content, s, people: [a, b], run } = fall(2), C = content.chute.main;
    s.beat = FAST;
    const height = openingHeight(C, FAST);
    expect(height).toBeGreaterThan(openingHeight(C, 0));
    // The command is applied after moving once. Start one step above the chosen opening height.
    run(DT);
    a.vz = b.vz = C.fast * C.fall; a.z = height + a.vz * DT; b.z = a.z - 1;
    run(DT, [{ a: true }, { a: true }]); expect(a.z).toBeCloseTo(height); run(1.2);
    expect(a.tag).toBe(LANDED); expect(b.tag).toBe(CRASHED);
  });
  it("only the first one through a ring gets the points", () => {
    const { people: [a, b], run, things } = fall(2), r = things("ring")[0];
    Object.assign(r, { x: 0, y: 0, z: 50 }); Object.assign(a, { x: 0, y: 0, z: 52 }); Object.assign(b, { x: 0.5, y: 0, z: 60 });
    run(0.6);
    expect(a.score).toBeGreaterThan(0); expect(b.score).toBe(0);
  });
  it("gives a contested ring to the closest jumper at its height", () => {
    const { people: [a, b, c], run, things, content, did } = fall(3), r = things("ring")[0];
    Object.assign(r, { x: 0, y: 0, z: 60 });
    Object.assign(a, { x: -1.5, y: 0 }); Object.assign(b, { x: 0.5, y: 0 });
    Object.assign(c, { x: 0, y: 0, z: 64 });
    run(0.5);
    expect([a.score, b.score, c.score]).toEqual([0, content.chute.main.ringWorth, 0]);
    expect(did("ring")).toHaveLength(1);
  });
  it("gives every equally close jumper a chance at the ring", () => {
    const winners = new Set<number>();
    for (let seed = 1; seed <= 18; seed++) {
      const { people, run, things } = fall(3, seed);
      Object.assign(things("ring")[0], { x: 0, y: 0, z: 60 });
      people.forEach((p, i) => Object.assign(p, { x: (i - 1) * 1.5, y: i === 1 ? 1.5 : 0 }));
      run(DT);
      expect(people.filter((p) => p.score)).toHaveLength(1);
      winners.add(people.findIndex((p) => p.score > 0));
    }
    expect(winners.size).toBe(3);
  });
  it("nobody ends up inside somebody else, and nobody sticks in the bullseye", () => {
    const { people, run, things } = fall(6), t = things("target").find((o) => o.n !== SMALL)!;
    people.forEach((p, i) => Object.assign(p, { x: t.x, y: t.y, z: i < 3 ? 12 : 3 })); for (const p of people.slice(0, 3)) Object.assign(p, { tag: OPEN, vz: 3 });
    while (people.some((p) => p.tag < LANDED)) run(DT); run(0.6);
    for (const [i, a] of people.entries()) for (const b of people.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(1.3);
    for (const p of people.filter((q) => q.tag === CRASHED)) expect(Math.hypot(p.x - t.x, p.y - t.y)).toBeGreaterThan(t.r * 0.36);
  });
  it("from the second jump on there is a small target that is worth more", () => {
    const { s, content, people, run, things } = fall(2), C = content.chute.main; expect(things("target").length).toBe(1);
    for (const p of people) p.z = 5; for (let t = 0; t < 12 && s.beat < 1; t += 0.1) run(0.1); expect(s.beat).toBe(1); run(C.wait + C.clear + 0.1);
    const small = things("target").find((t) => t.n === SMALL)!, [a, b] = people, was = a.score; for (const t of things("ring")) t.n = 0;
    Object.assign(a, { x: small.x, y: small.y, z: 12, tag: FALLING }); Object.assign(b, { x: small.x + 12, y: small.y, z: 60 }); run(DT, [{ a: true }]); expect(a.tag).toBe(OPEN);
    for (let t = 0; t < 9 && a.tag === OPEN; t += DT) { Object.assign(a, { x: small.x, y: small.y }); run(DT); }
    expect(a.tag).toBe(LANDED); expect(a.score - was).toBeGreaterThan(C.tinyWorth); expect(C.tinyWorth).toBeGreaterThan(C.bull);
  });
  it("whoever lands on the wagon rides along", () => {
    const { people: [a], run, things } = fall(2), t = things("target")[0];
    t.n = CART; run(DT); Object.assign(a, { x: t.x, y: t.y, z: 8 });
    run(DT, [{ a: true }]);
    while (a.tag === OPEN) { a.x = t.x + 1; a.y = t.y; run(DT); }
    const far = Math.hypot(a.x - t.x, a.y - t.y), x = a.x; run(0.8);
    expect(Math.hypot(a.x - t.x, a.y - t.y)).toBeCloseTo(far, 1); expect(Math.abs(a.x - x)).toBeGreaterThan(0.1);
  });
});

describe("Walkies", () => {
  it("lures the nearest dog to where the sausage is headed, even when it joined later", () => {
    const { people: [a, b, c], run, things, s, content } = round("walkies", 3);
    for (const h of things("hole")) Object.assign(h, { x: 60, y: 60 });
    Object.assign(a, { x: 0, y: 0, aim: 0 }); a.shield = b.shield = c.shield = 0;
    const [, early, late] = things("dog");
    Object.assign(early, { x: 1, y: 0 }); Object.assign(late, { x: 5, y: 1 });
    const bark = s.timer; run(DT, [{ a: true }]);
    expect(early.target).toBe(""); expect(late.n).toBe(ALERT); expect(late.r).toBeCloseTo(bark + content.walkies.main.warn);
  });
  it("only rewards survivors when two players fall together in the final", () => {
    const { s, content, people: [a, b, c], run, things } = round("walkies", 3);
    s.timer = content.walkies.main.final + 1;
    for (const h of things("hole")) Object.assign(h, { x: 60, y: 60 });
    a.shield = b.shield = c.shield = 0; a.x = 40; b.x = -40; c.x = c.y = 0;
    run(DT);
    expect([a.score, b.score, c.score]).toEqual([0, 0, 2]);
  });
  it("digging in your heels stops the dog from pulling you away, but not forever", () => {
    const pull = (b: boolean) => { const { sim, people: [p], run, things } = round("walkies", 2), dog = things("dog")[0]; p.shield = 0; for (const h of things("hole")) Object.assign(h, { x: 60, y: 60 }); Object.assign(p, { x: 0, y: 0, mx: 0, my: 0, vx: 0, vy: 0 }); Object.assign(dog, { x: 1, y: 0 }); sim.add("sausage", { owner: "f1", x: 4.5, y: 0, z: 0, v: 2, r: 0.3 }); run(1.2, [{ b }]); const was = { x: p.x, tag: p.tag }; run(1.2, [{ b }]); return { ...was, later: p.tag }; };
    const free = pull(false), dug = pull(true);
    expect(dug.tag).toBe(DUG); expect(dug.later).not.toBe(DUG);
    expect(free.x).toBeGreaterThan(1); expect(dug.x).toBeLessThan(free.x * 0.5);
  });
  it("digging in right when it starts to pull makes it listen", () => {
    const { sim, content, people: [p], run, things, did } = round("walkies", 2), dog = things("dog")[0], W = content.walkies.main;
    p.shield = 0; for (const h of things("hole")) Object.assign(h, { x: 60, y: 60 }); Object.assign(p, { x: 0, y: 0 }); Object.assign(dog, { x: 1, y: 0 }); sim.add("sausage", { owner: "f1", x: 4.5, y: 0, z: 0, v: 3, r: 0.3 });
    run(W.warn - 0.05); expect(dog.n).toBe(ALERT);
    run(0.1, [{ b: true }]); run(0.4);
    expect(did("good").length).toBe(1); expect(dog.n).toBe(GOOD); expect(Math.hypot(p.x, p.y)).toBeLessThan(0.6);
  });
  it("a dog jumps over a hole and never stands above one", () => {
    const { sim, people: [p], run, things, did } = round("walkies", 2), dog = things("dog")[0], h = things("hole")[0];
    p.shield = 0; for (const o of things("hole")) Object.assign(o, { x: 60, y: 60 }); Object.assign(h, { x: 2.6, y: 0, r: 1.2, n: 1 }); Object.assign(p, { x: 0, y: 0 }); Object.assign(dog, { x: 1, y: 0 }); sim.add("sausage", { owner: "f1", x: 5, y: 0, z: 0, v: 3, r: 0.3 });
    for (let i = 0; i < 90; i++) { run(DT); if (dog.z <= 0.01) expect(Math.hypot(dog.x - h.x, dog.y - h.y)).toBeGreaterThan(h.r); }
    expect(did("leap").length).toBeGreaterThan(0); expect(did("fell").length).toBe(1);
  });
  it("dogs do not stand in each other, also around the giant sausage", () => {
    const { s, people, run, things } = round("walkies", 8); let close = 0, looked = 0;
    for (let t = 0; t < 20; t += 0.1) {
      for (const h of things("hole")) Object.assign(h, { x: 60, y: 60 }); for (const [i, p] of people.entries()) { p.shield = 0; if (t < 1) Object.assign(p, { x: Math.cos(i) * 3, y: Math.sin(i) * 3 }); } run(0.1);
      const parts = things("dog").filter((d) => d.z <= 0).map((d) => [-SHAPES[d.v].hips, 0, SHAPES[d.v].chest].map((k) => ({ x: d.x + Math.cos(d.a) * k, y: d.y + Math.sin(d.a) * k })));
      parts.forEach((a, i) => parts.slice(i + 1).forEach((b) => { looked++; if (a.some((q) => b.some((o) => Math.hypot(q.x - o.x, q.y - o.y) < 0.4))) close++; }));
    }
    expect(s.phase).toBe("playing"); expect(close / looked).toBeLessThan(0.01);
  });
  it("a sausage that no dog looks at makes you wait longer for the next", () => {
    const wait = (dog: boolean) => { const { content, people: [a, b], run, things } = round("walkies", 2), W = content.walkies.main; for (const h of things("hole")) Object.assign(h, { x: 60, y: 60 }); Object.assign(a, { x: 0, y: -3, aim: 0 }); Object.assign(b, { x: dog ? 3 : -6, y: dog ? 0 : 5 }); things("dog")[1].x = b.x; things("dog")[1].y = b.y; a.shield = b.shield = 0; run(DT, [{ a: true }]); run(W.flight + W.lasts + 0.1); return a.dashCd; };
    expect(wait(false)).toBeGreaterThan(wait(true) + 1);
  });
  it("the giant sausage is worth points for whoever's dog eats it", () => {
    const { content, run, did, s } = round("walkies", 4), W = content.walkies.main;
    for (let t = 0; t < W.feastFirst + W.feastFall + W.feastLasts && !did("feasteaten").length; t += 0.1) { for (const t2 of s.things.values()) if (t2.kind === "hole") Object.assign(t2, { x: 60, y: 60 }); run(0.1); }
    expect(did("feasteaten").length).toBe(1); expect(Math.max(...[...s.players.values()].map((p) => p.score))).toBe(W.feastWorth);
  });
  it("you come back from a hole, but not in the final, and then others get a point", () => {
    const { s, content, people: [a, b, c], run, things } = round("walkies", 3), W = content.walkies.main, fall = () => { a.shield = 0; Object.assign(a, { x: 40, y: 0 }); run(DT * 2); };
    fall(); expect(a.alive).toBe(false); run(content.world.main.respawn + 0.2); expect(a.alive).toBe(true);
    for (let t = s.timer; t < W.final + 0.2; t += 0.5) { for (const h of things("hole")) Object.assign(h, { x: 60, y: 60 }); for (const p of [a, b, c]) Object.assign(p, { x: 0, y: 0, shield: 1 }); run(0.5); }
    const was = b.score; fall(); expect(a.lives).toBe(0); expect(b.score).toBe(was + 1); run(3); expect(a.alive).toBe(false);
  });
});

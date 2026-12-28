import { describe, expect, it } from "vitest";
import { playMatch } from "../arena.ts";
import game from "../game.ts";
import info from "../game.json" with { type: "json" };
import { defaultContent } from "../library.ts";
import { heartsOf, offer } from "../acts.ts";
import { bumpsIn, choices, finish, height, makeRoute } from "../road.ts";
import { CROW, IDLE, Input, mirrored, type Fx } from "../schema.ts";
import { WalkSim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";

const content = defaultContent(), DT = 1 / 60;
for (const m of Object.values(content.modes)) m.countdown = 0;
const mix = ["selfish", "careful", "normal", "kind", "saint"];
const people = (n: number, plays = mix) => Array.from({ length: n }, (_, i) => ({ plays: plays[i % plays.length], skill: "normal" }));
/** Two people on an empty road. */
function pair() {
  const sim = new WalkSim({ content: structuredClone(content), rng: rngFrom(3) });
  sim.setBots(0); sim.content.levels.heath.moments = ""; sim.content.bus.main.grace = 0; sim.setMode("short"); sim.setLevel("heath");
  for (const id of ["ann", "bob"]) { sim.addPlayer(id, id); }
  sim.toLobby(); sim.startMatch();
  const ann = sim.state.players.get("ann")!, bob = sim.state.players.get("bob")!;
  return { sim, ann, bob, run(seconds: number, cmd: Record<string, object> = {}) { for (let t = 0; t < seconds; t += DT) { for (const id of ["ann", "bob"]) sim.apply(id, { ...IDLE, ...cmd[id] }, DT); sim.tick(DT); } } };
}

it("mirrors a command from the network without losing the rest", () => {
  expect(mirrored(Object.assign(new Input(), { mx: 0.5, my: 0.25, a: true, c: true }) as never)).toEqual({ mx: -0.5, my: 0.25, a: true, b: false, c: true });
});

describe("the road", () => {
  it("has every moment it can have, never twice in a row, and something to choose after every fork", () => {
    const seen = new Set<string>();
    for (let seed = 0; seed < 40; seed++) for (const level of Object.values(content.levels)) for (const mode of Object.values(content.modes)) {
      const r = makeRoute(level, mode, rngFrom(seed));
      expect(r.at(-1)).toBe("last");
      expect(r.filter((k) => k !== "last").length).toBeGreaterThanOrEqual(mode.parts);
      r.forEach((k, i) => { seen.add(k); expect(k === r[i - 1]).toBe(false); expect(k === "?").toBe(r[i - 1] === "fork"); });
      const [a, b] = choices(level, seed, 3);
      expect(a).not.toBe(b);
    }
    expect(seen.size).toBe(19);
  });
  it("is one line without steps", () => {
    const W = content.world.main, route = "road,hill,road,hill,last";
    for (let x = 0; x < finish(route, W, content.modes.short); x += 0.5) expect(Math.abs(height(route, W, x + 0.5) - height(route, W, x))).toBeLessThan(0.25);
  });
});

describe("walking", () => {
  it("nobody has to get on in the first 45 seconds, and the first time it reaches you is free", () => {
    const { sim, ann, run } = pair(), W = sim.content.bus.main; W.grace = 45; const seen: number[] = [];
    for (let t = 0; t < 44; t += 1) { run(1, { bob: { my: -0.6 } }); seen.push(ann.cards); expect(ann.alive).toBe(true); }
    expect(sim.state.bus).toBeGreaterThan(20); expect(Math.max(...seen)).toBeLessThan(sim.content.modes.short.warnings);
  });
  it("a crow carries a friend, blinds the driver, and after three good deeds it walks again, once", () => {
    const { sim, ann, bob, run } = pair(); sim.addPlayer("cat", "cat"); sim.toLobby(); sim.startMatch(); const cat = sim.state.players.get("cat")!; run(1);
    sim.takeOut("cat"); expect(cat.form).toBe(CROW);
    for (const [k, what] of [[0, "fly"], [1, "fly"], [2, "blind"]] as const) {
      expect(cat.alive).toBe(false); cat.dashCd = cat.barrierCd = 0; ann.legs = bob.legs = 90;
      if (what === "fly") { cat.x = ann.x; cat.y = ann.y; ann.safe = 9; const x = ann.x; expect(offer(sim.state, "cat", cat, sim.W).b).toBe("fly"); sim.apply("cat", { ...IDLE }, DT); sim.apply("cat", { ...IDLE, b: true }, DT); run(1.2); expect(ann.x - x).toBeGreaterThan(3); expect(cat.good).toBe(k + 1); }
      else { sim.state.hunt = 2; sim.state.prey = "ann"; cat.x = sim.state.bus; sim.apply("cat", { ...IDLE }, DT); sim.apply("cat", { ...IDLE, a: true }, DT); expect(sim.state.hunt).toBe(0); }
    }
    expect(cat.alive).toBe(true); sim.takeOut("cat"); for (let i = 0; i < 6; i++) sim.helped("cat"); expect(cat.alive).toBe(false);
  });
  it("a crow flying back to the bus stays in front of the windscreen", () => {
    const { sim, ann, run } = pair();
    run(1); sim.takeOut("ann"); expect(ann.form).toBe(CROW);
    ann.x = sim.state.bus;
    sim.apply("ann", { ...IDLE, my: 1 }, DT);
    expect(ann.x).toBeGreaterThan(sim.state.bus);
  });
  it("without touching anything the bus gets you, with a warning first", () => {
    const { sim, ann, run } = pair();
    run(60);
    expect(ann.cards).toBeGreaterThan(0);
    run(120);
    expect(sim.state.phase).not.toBe("playing");
  });
  it("steps on the beat make walking cheaper, and tapping like mad does not", () => {
    const play = (tap: (stride: number, t: number) => boolean) => { const { sim, ann } = pair(); for (let t = 0; t < 20; t += DT) { sim.apply("ann", { ...IDLE, my: -0.4, mx: ann.tilt, a: tap(ann.stride, t) }, DT); sim.tick(DT); } return ann.legs; };
    const beat = content.world.main.beat, good = play((s) => Math.abs(s / beat - Math.round(s / beat)) < 0.06), none = play(() => false), mad = play((_s, t) => Math.floor(t * 12) % 2 === 0);
    expect(good).toBeGreaterThan(none + 3);
    expect(good).toBeGreaterThan(mad + 3);
  });
  it("arm in arm the strong one pulls the tired one along, and gets a heart for it when the bus is close", () => {
    const { sim, ann, bob, run } = pair();
    bob.x = ann.x; bob.y = ann.y + 1; bob.legs = 15; bob.hearts = ann.hearts = 0;
    run(DT * 2, { ann: { c: true } });
    expect([ann.arm, bob.arm]).toEqual(["bob", "ann"]);
    for (let t = 0; t < 12; t += DT) { sim.calm = 9; sim.state.bus = Math.min(ann.x, bob.x) - 6; run(DT / 2, { ann: { my: -0.3 }, bob: { my: -0.3 } }); }
    expect(ann.arm).toBe("bob");
    expect(bob.legs).toBeGreaterThan(15);
    expect(ann.hearts).toBe(1);
  });
  it("a trip makes somebody fall, everybody sees who did it, and nobody takes that arm for a while", () => {
    const { sim, ann, bob, run } = pair();
    bob.x = ann.x; bob.y = ann.y + 1; bob.bag = "w";
    run(DT * 2, { ann: { c: true } });
    run(DT * 2);
    run(DT * 2, { ann: { b: true } });
    expect(bob.down).toBeGreaterThan(0);
    expect(ann.snake).toBeGreaterThan(10);
    expect([...sim.state.things.values()].some((t) => t.kind === "water" && Math.abs(t.x - bob.x) < 3)).toBe(true);
    expect(offer(sim.state, "bob", bob, sim.W).c).toBe("");
  });
  it("helping somebody up right in front of the bus is a heart, and with a heart the driver looks away", () => {
    const { sim, ann, bob, run } = pair();
    bob.x = ann.x + 0.5; bob.y = ann.y + 1;
    sim.fall("bob", 1);
    run(0.6);
    bob.x = ann.x + 1; bob.y = ann.y + 1; ann.legs = 50;
    run(DT * 2, { ann: { a: true } });
    expect(bob.down).toBe(0);
    // Far away from the bus it only gives you new legs.
    expect(ann.hearts).toBe(0); expect(ann.legs).toBeGreaterThan(54);
    sim.loose("ann"); sim.meta.get("ann")!.thanks.clear(); sim.fall("bob", 1); run(0.6);
    bob.x = ann.x + 1; bob.y = ann.y + 1; sim.state.bus = ann.x - 6;
    run(DT * 2, { ann: { a: true } });
    expect(ann.hearts).toBe(1);
    sim.state.bus = ann.x;
    run(DT * 2);
    expect([ann.hearts, ann.cards]).toEqual([0, 0]);
  });
  it("carries somebody, who can jump off again", () => {
    const { ann, bob, run } = pair();
    bob.x = ann.x; bob.y = ann.y + 1; bob.legs = 10;
    run(DT * 2, { ann: { c: true } });
    run(DT * 2, { ann: { a: true } });
    expect([ann.hold, bob.by]).toEqual(["bob", "ann"]);
    run(2);
    expect(Math.abs(bob.x - ann.x)).toBeLessThan(0.5);
    run(DT * 2, { bob: { a: true } });
    expect([ann.hold, bob.by]).toEqual(["", ""]);
  });
});

describe("people who come and go", () => {
  it("somebody who joins halfway starts on the bus, and somebody who leaves lets go of everything", () => {
    const { sim, ann, bob, run } = pair();
    sim.addPlayer("cat", "cat"); sim.enter("cat");
    const cat = sim.state.players.get("cat")!;
    expect([cat.alive, cat.form]).toEqual([false, CROW]);
    bob.x = ann.x; bob.y = ann.y + 1; bob.legs = 10;
    run(DT * 2, { ann: { c: true } }); run(DT * 2, { ann: { a: true } });
    sim.removePlayer("ann");
    run(1);
    expect(bob.by).toBe("");
    expect(sim.state.players.size).toBe(2);
    sim.leaveMatch("cat");
    expect(cat.form).toBe(0);
  });
  it("starts again in the middle with everybody fresh", () => {
    const { sim, ann, run } = pair();
    run(50);
    sim.startMatch();
    expect([ann.alive, ann.cards, ann.legs, ann.place]).toEqual([true, 0, 100, 0]);
    expect(sim.state.bus).toBeLessThan(0);
    sim.toLobby();
    expect([...sim.state.players.values()].every((p) => p.alive && !p.form)).toBe(true);
  });
  it("whoever is on the bus can drop something, drive by and stand next to the road", () => {
    const { sim, ann, bob, run } = pair();
    sim.addPlayer("cat", "cat"); sim.enter("cat");
    const cat = sim.state.players.get("cat")!, forms = new Set<number>(), go = { ann: { my: -0.35 }, bob: { my: -0.35 } };
    for (let t = 0; t < 40; t += DT) {
      ann.legs = bob.legs = 90; ann.safe = bob.safe = 1;
      sim.apply("cat", { ...IDLE, a: t % 1 < 0.1, b: t % 1.3 < 0.1, c: t > 8 && t % 2 < 0.05 }, DT);
      run(DT, go);
      forms.add(cat.form);
    }
    expect(forms).toEqual(new Set([1, 2, 3]));
  });
});

const orders = (n: number) => Array.from({ length: n }, (_, i) => i + 1);
describe.each([["dash", 60, 235], ["short", 100, 390]] as const)("%s", (mode, from, to) => {
  it.each([2, 3, 5, 8, 12])("with %i people ends in time, with everybody in order", (n) => {
    for (let i = 0; i < 3; i++) {
      const r = playMatch(content, mode, Object.keys(content.levels)[i % 3], 10 * n + i, people(n), 1 / 30);
      expect(r.result, "never ends").toBeDefined();
      // Nobody shares a place, because a war gives something for every one of them.
      expect([...r.places].sort((a, b) => a - b)).toEqual(orders(n));
      if (n > 2) expect(r.seconds).toBeGreaterThan(from);
      expect(r.seconds).toBeLessThan(to);
      for (const p of r.sim.state.players.values()) expect(Number.isFinite(p.x + p.y + p.z + p.vx + p.vy + p.legs + p.tilt)).toBe(true);
    }
  }, 40_000);
  it("ends when nobody does anything, and under all laws at once", () => {
    const still = playMatch(content, mode, "heath", 3, people(6, ["still"]), 1 / 30);
    expect([...still.places].sort((a, b) => a - b)).toEqual(orders(6));
    expect(still.seconds).toBeLessThan(to);
    const c = structuredClone(content);
    for (const l of info.rounds.dash.laws) game.laws![l]?.(c);
    expect(playMatch(c, mode, "coast", 4, people(8), 1 / 30).seconds).toBeLessThan(to);
  }, 40_000);
});

describe("the driver hunts", () => {
  it("honks before he comes, and gets close behind the last one", () => {
    const { sim, ann, bob, run } = pair(); let honk = -1, close = 99, at = 0;
    for (let t = 0; t < 24 && close > 3.5; t += DT) { ann.legs = bob.legs = 100; run(DT, { ann: { my: -0.5 }, bob: { my: -0.5 } }); at = t; if (sim.state.hunt > 0 && honk < 0) { honk = t; expect(["ann", "bob"]).toContain(sim.state.prey); } close = Math.min(close, Math.min(ann.x, bob.x) - sim.state.bus); }
    expect(honk).toBeGreaterThan(5); expect(close).toBeLessThan(3.5); expect(at - honk).toBeGreaterThan(content.bus.main.honk);
  });
  it("whoever has legs left gets away from him", () => {
    const { sim, ann, bob, run } = pair(); let chased = false;
    for (let t = 0; t < 20; t += DT) { const go = sim.state.hunt > 0 ? -1 : -0.35; chased ||= sim.state.hunt > 2; run(DT, { ann: { my: go, mx: ann.tilt }, bob: { my: go, mx: bob.tilt } }); }
    expect(chased).toBe(true); expect([ann.cards, bob.cards]).toEqual([0, 0]);
  });
  it("in the last stretch your hearts still count, and he does not stop any more", () => {
    const { sim, ann, bob, run } = pair(), W = content.world.main, start = sim.finish - sim.mode.stretch;
    ann.x = start + 12; bob.x = start + 30; ann.cards = 1; ann.legs = bob.legs = 100; sim.state.bus = start + 2; run(DT * 3);
    expect(sim.last).toBe(true); sim.state.bus = ann.x; run(DT);
    expect([ann.alive, ann.cards]).toEqual([true, 2]);
    run(0.6); expect(sim.state.busV).toBeGreaterThan(W.pace * 0.5);
    run(0.6, { ann: { my: -1 } });
    expect(ann.safe).toBeGreaterThan(0);
    expect(ann.down).toBe(0);
    expect(ann.v).toBeGreaterThan(0);
  });
  it("only linked forward steps in the last street give a burst, even with a full groove", () => {
    const kick = (last: boolean, gap: number, groove: number, my = -1) => {
      const { sim, ann } = pair();
      ann.x = sim.finish - sim.mode.stretch + (last ? 1 : -1);
      ann.stride = sim.W.beat; ann.missed = gap * sim.W.beat; ann.groove = groove;
      sim.apply("ann", { ...IDLE, a: true, my }, DT);
      return ann.vx;
    };
    expect(kick(true, 1, 1)).toBeCloseTo(content.world.main.surge);
    expect(kick(true, 1, 5)).toBeCloseTo(content.world.main.surge);
    expect(kick(false, 1, 1)).toBe(0);
    expect(kick(true, 1, 0)).toBe(0);
    expect(kick(true, 0.1, 1)).toBe(0);
    expect(kick(true, 2, 1)).toBe(0);
    expect(kick(true, 1, 1, 0)).toBe(0);
    expect(kick(true, 1, 1, -0.5)).toBe(0);
  });
});

describe("on the way", () => {
  /** The same two people, just before one moment, with the bus at a distance. */
  function near(kind: string, thing: string, before: number) {
    const all = pair(), { sim, ann, bob } = all, W = content.world.main;
    sim.content.levels.heath.moments = kind; sim.toLobby(); sim.startMatch();
    const part = sim.state.route.split(",").indexOf(kind), y0 = ann.y;
    const put = (x: number) => { ann.x = x; bob.x = x - 1; sim.state.bus = x - 14; };
    put(part * W.part - 4); all.run(0.5);
    const t = [...sim.state.things.values()].find((q) => q.kind === thing && q.x >= part * W.part)!;
    if (t) put(t.x - before);
    ann.legs = bob.legs = 50; ann.y = y0; ann.down = bob.down = 0;
    /** Walks on with the bus kept at a distance. */
    const go = (seconds: number, cmd: Record<string, object> = {}) => { for (let q = 0; q < seconds; q += DT) { sim.state.bus = Math.min(ann.x, bob.x) - 14; all.run(DT / 2, cmd); } };
    return { ...all, t, part, go, W };
  }
  it("the barriers stop people and the bus, until the train is gone", () => {
    const { sim, ann, bob, t, go, W } = near("crossing", "train", 12);
    go(0.2); expect(t.n).toBe(1);
    ann.x = t.x - 8; go(W.bells + 0.1); expect(t.n).toBe(2);
    ann.x = t.x - 6; ann.v = 0; go(2, { ann: { my: -1 } });
    expect(ann.x).toBeLessThan(t.x - 3); expect(ann.x).toBeGreaterThan(t.x - 4);
    // He rolls on, up to whoever stands in front of them.
    bob.x = ann.x; bob.y = -1.5; sim.state.bus = t.x - 11; for (let q = 0; q < 1; q += DT) sim.tick(DT);
    expect(sim.state.bus).toBeLessThan(t.x - 3);
    go(W.train); expect(t.n).toBe(0);
    go(1.5, { ann: { my: -1 } }); expect(ann.x).toBeGreaterThan(t.x - 3);
  });
  it("coffee and a kebab give new legs, but a kebab only to whoever stops for it", () => {
    const a = near("station", "coffee", 0.3); a.ann.y = a.t.y; const before = a.ann.legs; a.go(0.2); expect(a.ann.legs).toBeGreaterThan(before + 8);
    const k = near("kebab", "van", 0); k.ann.y = k.W.half - 0.5; k.bob.x -= 6; const had = k.t.n;
    k.ann.v = k.W.pace; k.go(0.3, { ann: { my: -1 } }); expect(k.t.n).toBe(had);
    k.ann.x = k.t.x; k.ann.v = 0; for (let q = 0; q < 2.2; q += DT) { k.ann.x = k.t.x; k.ann.v = 0; k.sim.tick(DT); }
    expect(k.t.n).toBe(had - 1); expect(k.ann.eat).toBeGreaterThan(5); k.ann.eat = k.W.eating; const legs = k.ann.legs;
    // It works while you eat it, and until it is gone somebody else can grab it.
    k.go(2); expect(k.ann.legs).toBeGreaterThan(legs + 5);
    k.bob.x = k.ann.x - 0.4; k.bob.y = k.ann.y - 0.7; k.bob.eat = 0; k.bob.safe = k.ann.safe = 9; k.sim.apply("bob", { ...IDLE, b: true }, DT); k.sim.tick(DT);
    expect(k.ann.eat).toBe(0); expect(k.bob.eat).toBeGreaterThan(3);
  });
  it("a fork is two roads: nobody crosses the ditch, and the bus is only on one of them", () => {
    const { sim, ann, bob, W, part } = near("fork", "", 0), mid = (part + 0.6) * W.part, push = { ...IDLE, my: -0.3 };
    ann.x = bob.x = mid; ann.y = -1.5; bob.y = 1.5; ann.arm = "bob"; bob.arm = "ann"; sim.state.bus = mid - 48;
    for (let q = 0; q < 1; q += DT) { sim.apply("ann", { ...push, mx: 1 }, DT); sim.apply("bob", { ...push, mx: -1 }, DT); sim.tick(DT); }
    expect(ann.y).toBeLessThanOrEqual(-0.7); expect(bob.y).toBeGreaterThanOrEqual(0.7); expect(ann.arm).toBe(""); expect(ann.near).toBe(0);
    ann.x = mid - 8; bob.x = mid; sim.state.bus = mid - 13; sim.tick(DT); expect(sim.state.side).toBe(-1);
    const hearts = bob.cards; bob.x = sim.state.bus - 0.2; bob.safe = 0; ann.x = sim.state.bus + 9; for (let q = 0; q < 0.3; q += DT) sim.tick(DT); expect(bob.cards).toBe(hearts);
    ann.safe = 0; ann.x = sim.state.bus; const cards = ann.cards; sim.tick(DT); expect(ann.cards).toBe(cards + 1);
  });
  it("the text about your hearts says the same as the score", () => {
    const { sim, ann } = near("road", "", 0), told: number[] = [], emit = sim.emit; (sim as { emit: unknown }).emit = (f: Fx) => { if (f.k === "card" && f.id === "ann") told.push(f.n - heartsOf(ann, sim.mode.warnings)); emit.call(sim, f); };
    for (let i = 0; i < 2; i++) { ann.safe = 0; ann.x = sim.state.bus; sim.tick(DT); } expect(told).toEqual([0, 0]);
  });
  it("it is dry under an umbrella, for two", () => {
    const { ann, bob, t, go, W, part } = near("rain", "umbrella", 0.2);
    ann.y = bob.y = t.y; go(DT, { ann: { a: true } }); expect(t.owner).toBe("ann");
    const lost = (y: number) => { ann.x = (part + 0.5) * W.part; ann.y = 0; bob.x = ann.x - 0.6; bob.y = y; bob.legs = 80; go(2); return 80 - bob.legs; };
    const under = lost(0.8), out = lost(-3.2); expect(out).toBeGreaterThan(under + 0.5);
  });
  it("a friend on a bicycle takes one of you along for a while", () => {
    const { ann, t, go, W } = near("bike", "bike", 0.4), from = ann.x;
    ann.y = t.y + 0.5; go(DT, { ann: { a: true } }); expect(ann.by).not.toBe(""); expect(t.owner).toBe("ann");
    const legs = ann.legs; go(3); expect(ann.x - from).toBeGreaterThan(W.pace * 3 * 1.1); expect(ann.legs).toBeGreaterThanOrEqual(legs);
    go(W.ride + 1); expect(ann.by).toBe(""); expect(ann.z).toBeLessThan(0.1);
  });
  it("whoever does not look where they walk stumbles", () => {
    const { sim, ann, go, W } = near("road", "", 0), b = [1, 2, 3].flatMap((q) => bumpsIn(sim.state.seed, q, W, "road"))[0];
    ann.x = b.x - 0.8; ann.y = b.y; ann.tilt = 0;
    let most = 0; for (let q = 0; q < 0.6; q += DT) { go(DT, { ann: { my: -1 } }); most = Math.max(most, Math.abs(ann.tilt)); }
    expect(most).toBeGreaterThan(0.2);
  });
});

it("the whole way home takes an evening walk of 10 to 20 minutes, and people come back from the bus", () => {
  for (const [n, seed] of [[7, 1], [10, 2], [12, 3]]) {
    const r = playMatch(content, "evening", Object.keys(content.levels)[seed % 3], seed, people(n), 1 / 30);
    expect(r.result).toBeDefined();
    expect(r.seconds).toBeGreaterThan(600);
    expect(r.seconds).toBeLessThan(1200);
    expect(r.seen.back).toBeGreaterThan(0);
    // Something new at least every minute, and usually twice.
    expect(r.seen.news).toBeGreaterThan(r.seconds / 60);
  }
}, 60_000);

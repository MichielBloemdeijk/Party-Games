import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { DARK, LEFT, REST, SLIP, YELP } from "../rules/blanket.ts";
import { TURN, bagOf, chest, hall, rope } from "../rules/behind.ts";
import { COUNTING, FLYING, SHOW, SLIM, path, plan } from "../rules/midnight.ts";
import { IDLE, type Command, type Fx, type Player, type Thing } from "../schema.ts";
import { PartySim } from "../sim.ts";

// One Blanket, Behind You and Midnight: what is special about each of them.
const DT = 1 / 60;
function round(mode: string, n: number) {
  const content = defaultContent(), events: Fx[] = [];
  for (const m of Object.values(content.modes)) m.countdown = 0;
  const sim = new PartySim({ content, rng: rngFrom(5), emit: (e) => events.push(e) });
  sim.toLobby(); sim.setMode(mode); sim.setBots(0);
  for (let i = 0; i < n; i++) sim.addPlayer(`f${i}`, `F${i}`);
  sim.startMatch();
  const s = sim.state, people = [...s.players.values()] as Player[];
  const run = (seconds: number, cmds: Partial<Command>[] = []) => { for (let t = 0; t < seconds; t += DT) { people.forEach((_, i) => sim.apply(`f${i}`, { ...IDLE, ...cmds[i] }, DT)); sim.tick(DT); } };
  run(0.1);
  const things = (kind: string): Thing[] => [...s.things.values()].filter((t) => t.kind === kind), of = (p: Player) => `f${people.indexOf(p)}`;
  return { sim, s, people, run, events, things, of };
}
const put = (p: Player, x: number, y: number, aim = 0) => Object.assign(p, { x, y, vx: 0, vy: 0, mx: 0, my: 0, aim });

describe("One Blanket", () => {
  /** The people from left to right. */
  const bed = (n: number) => { const r = round("blanket", n), order = [...r.people].sort((a, b) => a.x - b.x), press = (p: Player, cmd: Partial<Command>) => r.people.map((q) => (q === p ? cmd : {})); return { ...r, order, press, cover: (p: Player) => r.things("cover").find((t) => t.owner === r.of(p))! }; };
  it("both ends of the bed pull inwards even with the stick pointing out", () => {
    const { order: [a, b, c], run, cover, people } = bed(3), start = cover(b).v;
    run(0.2, people.map((p) => p === b ? {} : { a: true, mx: p === a ? -1 : 1 }));
    expect(cover(a).v).toBeGreaterThan(start); expect(cover(c).v).toBeGreaterThan(start);
    expect(cover(b).v).toBeLessThan(start - 0.1);
  });
  it("cold feet make your neighbour sit up, and take warmth and blanket", () => {
    const { s, order: [a, b, c], run, press, cover, events } = bed(3);
    s.beat = DARK; s.clock = 9; a.meter = 0.4; a.dashCd = 0; a.aim = 0; b.meter = 0.9;
    const mine = cover(a).v, his = cover(b).v;
    run(DT, press(a, { b: true }));
    expect(b.tag).toBe(YELP); expect(c.tag).toBe(REST);
    expect(b.meter).toBeLessThan(0.85); expect(a.meter).toBeGreaterThan(0.45);
    expect(cover(a).v).toBeGreaterThan(mine); expect(cover(b).v).toBeLessThan(his);
    expect(events.some((e) => e.k === "do" && e.what === "feet")).toBe(true);
    // And then your feet are warm for a while.
    const left = b.meter; run(1, press(a, { b: true })); expect(b.meter).toBeGreaterThan(left - 0.1);
  });
  it("whoever sits up cannot pull", () => {
    const { s, order: [a, b], run, press } = bed(2);
    s.beat = DARK; s.clock = 9; a.dashCd = 0; run(DT, press(a, { b: true })); run(0.1, press(b, { a: true }));
    expect(b.tag).toBe(YELP);
    run(2.5, press(b, { a: true, mx: 1 })); expect(b.tag).toBe(LEFT);
  });
  it("when two pull at each other, tapping in the rhythm beats hammering", () => {
    const { s, order: [a, b], run, press, cover } = bed(2); s.beat = DARK; s.clock = 99; a.dashCd = b.dashCd = 99; const every = (t: number, n: number) => t % n < DT * 2;
    for (let t = 0; t < 3; t += DT) { const x = every(t, 0.36), y = every(t, 0.1); const left = press(a, { a: x, mx: 1 }), right = press(b, { a: y, mx: -1 }); run(DT, left.map((c, i) => ({ ...c, ...right[i] }))); s.clock = 99; }
    expect(cover(a).v).toBeGreaterThan(cover(b).v + 0.1);
  });
  it("good taps in a row are worth more and more", () => {
    const pull = (every: number) => { const { s, order: [a], run, press, cover } = bed(2); s.beat = DARK; s.clock = 99; const had = (cover(a).v = 0.1); let row = 0; for (let t = 0; t < 1.25; t += DT) { run(DT, press(a, { a: t % every < DT * 1.5, mx: 1 })); row = Math.max(row, cover(a).n); } return { got: cover(a).v - had, row }; };
    const good = pull(0.38), wild = pull(0.12); expect(good.row).toBe(3); expect(wild.row).toBe(0); expect(good.got).toBeGreaterThan(wild.got);
  });
  it("a blanket that nobody holds slides to the neighbours", () => {
    const { sim, s, people, order: [a, b, c], run, press, cover } = bed(3), B = sim.content.blanket.main; B.cold = B.heave = B.pull = 0; s.beat = DARK; s.clock = 99; const had = cover(b).v, left = cover(a).v, right = cover(c).v;
    // The other two touch theirs once in a while, so only the middle one lets go.
    const wait = (sec: number) => { for (let t = 0; t < sec; t += 0.5) { run(DT, r3([a, c])); run(0.5 - DT); } }, r3 = (who: Player[]) => people.map((p) => (who.includes(p) ? { a: true } : {}));
    wait(B.slack - 1); expect(cover(b).n).not.toBe(SLIP); const before = cover(b).v; wait(2.5); expect(cover(b).n).toBe(SLIP); expect(cover(b).v).toBeLessThan(before); expect(cover(a).v + cover(b).v + cover(c).v).toBeCloseTo(left + had + right, 1);
    run(0.3, press(b, { a: true, mx: 1 })); expect(cover(b).n).not.toBe(SLIP);
  });
  it("the cat goes to the coldest one, but not to somebody who does nothing", () => {
    const { sim, s, order: [a, b, c], run, press, things, of } = bed(3), B = sim.content.blanket.main;
    B.cold = B.warm = 0; a.meter = 0.7; b.meter = 0.4; c.meter = 0.2; s.beat = DARK; s.clock = 99; s.timer = B.catFrom - 4; run(B.slack + 0.3, press(b, { a: true })); s.timer = B.catFrom;
    run(4, press(b, { a: true })); const cat = things("cat")[0]; expect(cat).toBeTruthy(); expect(cat.target).toBe(of(b));
  });
  it("who does nothing is among the first three to go, and nobody lasts zero seconds", () => {
    for (const n of [4, 6, 8]) for (let seed = 1; seed <= 4; seed++) {
      const { sim, s, me, left } = alone("blanket", n, seed); for (let i = 0; i < 90 * 60 && s.phase === "playing"; i++) { sim.apply("me", IDLE, DT); sim.tick(DT); }
      expect(left()).toBeGreaterThanOrEqual(n - 3); expect(me.place).toBeGreaterThan(n - 3); for (const p of s.players.values()) expect(p.score).toBeGreaterThan(5);
      expect([...s.players.values()].find((p) => p.place === 1)!.score).toBeGreaterThanOrEqual(Math.max(...[...s.players.values()].map((p) => p.score)));
    }
  }, 30000);
});
/** One person between computer players, and how many of those were still in when they went out. */
function alone(mode: string, n: number, seed: number) {
  const content = defaultContent(); for (const m of Object.values(content.modes)) m.countdown = 0; let still = 0;
  const sim = new PartySim({ content, rng: rngFrom(seed), emit: (e) => { if (e.k === "out" && e.id === "me") still = [...sim.state.players.values()].filter((p) => p.alive).length; } });
  sim.toLobby(); sim.setMode(mode); sim.setBots(n - 1); sim.addPlayer("me", "Me"); sim.startMatch(); return { sim, s: sim.state, me: sim.state.players.get("me")! as Player, left: () => still };
}

describe("Behind You", () => {
  it("a blind look cannot farm a sleeping ghost trapped against a wall", () => {
    const { s, people: [a], run, things } = round("behind", 2), g = things("ghost").find((t) => t.owner === "f0")!;
    const { hx } = hall(s.r); put(a, hx - 0.45, 0); a.shield = 0; g.x = hx; g.y = 0;
    run(DT, [{ a: true }]); expect(g.n).toBe(0);
    run(1.3); g.v = 1; g.x = hx; g.y = 0;
    run(DT, [{ a: true }]); expect(g.n).toBe(1);
    run(1); expect(g.n).toBe(0); expect(Math.hypot(g.x - a.x, g.y - a.y)).toBeGreaterThan(3);
  });
  it("a ghost right beside you must warn you before it can take your bag", () => {
    const { sim, people: [a], run, things } = round("behind", 2), g = things("ghost").find((t) => t.owner === "f0")!;
    put(a, -2, 2.6); a.shield = 0;
    for (let i = 0; i < 1200 && !g.v; i++) { g.x = a.x; g.y = a.y; run(DT); }
    expect(a.meter).toBeCloseTo(1); run(sim.content.behind.main.warning * 0.8);
    expect(a.alive).toBe(true); run(DT, [{ a: true }]); expect(g.n).toBe(1);
    run(1.6); expect(g.n).toBe(0);
  });
  it("a warning is worth something for both, when the ghost is there", () => {
    const { sim, s, people: [a, b], run, things } = round("behind", 2), B = sim.content.behind.main;
    a.shield = b.shield = a.barrierCd = 0; put(a, -2, 2.6); put(b, 1.5, 2.6, 0); const g = things("ghost").find((t) => t.owner === "f1")!; g.x = 3; g.y = 2.6;
    run(DT, [{ b: true }]); expect(things("call").map((c) => c.target)).toEqual(["f1"]);
    g.x = b.x + 1.5; g.y = b.y; g.n = 0;
    run(DT, [{}, { a: true }]);
    expect(g.n).toBe(1); expect(b.tag).toBe(0); expect(things("gold").some((t) => Math.hypot(t.x - g.x, t.y - g.y) < 0.6 && t.v === B.catchGold)).toBe(true); expect(a.tag).toBe(B.thanks); expect(s.players.get("f1")!.alive).toBe(true);
  });
  /** Gives somebody a full bag, with the coins that somebody really finds. */
  const fill = (r: ReturnType<typeof round>, p: Player, n: number) => { for (let i = 0; i < n; i++) r.sim.add("gold", { x: p.x, y: p.y, v: 1, r: 0.3 }); r.run(2 * DT); };
  it("whoever believes a lie pays for it", () => {
    const all = round("behind", 2), { people: [a, b], run, things } = all;
    a.shield = b.shield = a.barrierCd = 0; put(a, -2, 2.6); put(b, 1.5, 2.6); for (const t of things("gold")) t.x = 99; fill(all, b, 10); const had = b.tag, was = a.tag; const g = things("ghost").find((t) => t.owner === "f1")!; g.x = -6; g.y = -4;
    run(DT, [{ b: true }]); run(DT, [{}, { a: true }]); run(DT);
    expect(had).toBeGreaterThanOrEqual(10); expect(b.tag).toBeLessThan(had); expect(a.tag - was).toBe(had - b.tag);
    // The first time costs no time, the second time does.
    expect(b.stun).toBe(0); run(1.5); run(DT, [{}, { a: true }]); expect(b.stun).toBeGreaterThan(0.5);
  });
  it("a ghost that has you shakes gold out of your bag, but never out of the chest", () => {
    const all = round("behind", 2), { people: [a], run, things, events } = all;
    fill(all, a, 10); a.score = 7; for (const t of things("gold")) t.v = 0;
    const g = things("ghost").find((t) => t.owner === "f0")!; g.x = a.x + 0.2; g.y = a.y;
    // It waits first, and then it comes.
    for (let i = 0; i < 1500 && a.alive; i++) run(DT);
    const hit = events.find((e) => e.k === "do" && e.what === "caught" && e.id === "f0");
    expect(hit).toBeTruthy(); expect(a.score).toBe(7); expect(things("gold").reduce((n, t) => n + t.v, 0)).toBeGreaterThan(0);
  });
  it("only one at a time gets past the rope, and only with gold", () => {
    const all = round("behind", 3), { s, people: [a, b, c], run, things } = all, [box] = things("chest"), R = rope(s.r); for (const t of things("ghost")) t.x = 99;
    put(a, -3, 0); fill(all, a, 6); put(b, 3, 0); fill(all, b, 6); put(a, box.x - R * 0.65, box.y + R * 0.9); run(DT); put(b, box.x + R * 0.65, box.y + R * 0.9); put(c, box.x, box.y + R + 0.8); const to = (p: Player) => { const d = Math.hypot(box.x - p.x, box.y + 0.8 - p.y); return { mx: (box.x - p.x) / d, my: (box.y + 0.8 - p.y) / d }; };
    for (let i = 0; i < 28; i++) { run(DT, [to(a), to(b), to(c)]); for (const p of [b, c]) expect(Math.hypot(p.x - box.x, p.y - box.y)).toBeGreaterThan(R); }
    expect(box.target).toBe("f0"); expect(a.tag).toBeGreaterThanOrEqual(TURN); expect(a.score).toBeGreaterThan(0); expect(b.score).toBe(0);
    for (let i = 0; i < 150; i++) run(DT, [{ mx: -1, my: 1 }, to(b), to(c)]); expect(a.score).toBe(6); expect(bagOf(a)).toBe(0); expect(b.score).toBeGreaterThan(0); expect(c.score).toBe(0);
  });
  it("who stays at the chest and only looks back ends in the lower half", () => {
    for (const n of [4, 8]) { let sum = 0; for (let seed = 1; seed <= 6; seed++) {
      const { sim, s, me } = alone("behind", n, seed), box = chest(s.r), R = rope(s.r) + 0.5;
      for (let i = 0; i < 100 * 60 && s.phase === "playing"; i++) { const mine = me.tag >= TURN, x = box.x + (mine ? 0 : R * 0.8) - me.x, y = box.y + (mine ? 0.9 : R * 0.6) - me.y, d = Math.hypot(x, y), go = d > 0.15 ? 1 / d : 0; sim.apply("me", { ...IDLE, mx: x * go, my: y * go, a: me.meter > 0.5, b: i % 30 < 2 }, DT); sim.tick(DT); }
      sum += me.place;
    } expect(sum / 6).toBeGreaterThan(n / 2 + 0.5); }
  }, 60000);
  it("you only feel your own ghost, and nothing comes at the start", () => {
    const { sim, people: [a, b], run, things } = round("behind", 2), B = sim.content.behind.main, his = things("ghost").find((t) => t.owner === "f1")!;
    put(a, -2, 2.6); put(b, 3, 2.6); his.x = a.x + 0.5; his.y = a.y; run(DT); expect(a.meter).toBe(0);
    run(B.quiet - 0.5); expect(a.falls + b.falls).toBe(0);
  });
  it("ghosts stay in the hall, where others can see them", () => {
    const { s, run, things } = round("behind", 5), { hx, hy } = hall(s.r);
    for (let i = 0; i < 40; i++) { run(0.4); for (const g of things("ghost")) { expect(Math.abs(g.x)).toBeLessThanOrEqual(hx + 1); expect(Math.abs(g.y)).toBeLessThanOrEqual(hy + 1); } }
  });
});

describe("Midnight", () => {
  it("the final dodge window stops turning by hand and by snowball", () => {
    const { sim, s, people: [a, b], run, things } = round("midnight", 2), [r] = things("rocket");
    for (const [id, t] of [...s.things]) if (t.kind === "rocket" && t !== r) s.things.delete(id);
    put(a, -1.6, 0); put(b, 0, 6);
    Object.assign(r, { x: 0, y: 0, a: Math.PI / 2 });
    s.clock = sim.content.midnight.main.lock;
    run(0.35, [{ a: true, b: true }]); expect(r.a).toBeCloseTo(Math.PI / 2); expect(a.hold).toBe("");
  });
  it("a snowball pushes somebody", () => {
    const { s, people: [a, b], run, things } = round("midnight", 2);
    for (const [id, t] of [...s.things]) if (t.kind === "rocket") s.things.delete(id);
    a.shield = b.shield = 0; put(a, -2, 0); put(b, 1.5, 0); run(DT, [{ b: true }]); expect(things("ball")).toHaveLength(1);
    run(0.6); expect(b.x).toBeGreaterThan(2); expect(things("ball")).toHaveLength(0);
  });
  it("a snowball turns a rocket", () => {
    const { s, people: [a, b], run, things } = round("midnight", 2);
    const [r] = things("rocket"); for (const [id, t] of [...s.things]) if (t.kind === "rocket" && t !== r) s.things.delete(id);
    put(a, -3, 0.2); put(b, 0, 7); Object.assign(r, { x: 0, y: 0, a: Math.PI / 2 }); run(DT, [{ b: true }]); run(0.6);
    expect(Math.abs(r.a - Math.PI / 2)).toBeGreaterThan(0.3);
  });
  it("every so often there is a giant rocket in the middle, that nobody owns", () => {
    const { sim, s, run, things } = round("midnight", 6), M = sim.content.midnight.main; let giant: Thing | undefined;
    for (let i = 0; i < 400 && !giant; i++) { for (const p of s.players.values()) p.shield = 9; run(0.2); giant = things("rocket").find((t) => t.r > SLIM * 1.5); }
    expect(giant).toMatchObject({ x: 0, y: 0, owner: "" }); expect(giant!.r).toBeCloseTo(SLIM * M.giant); expect(s.beat).toBe(COUNTING);
  });
  it("two rockets that meet are gone, and the giant goes on", () => {
    const at = (x: number, a: number, r = SLIM) => ({ x, y: 0, a, v: 0, r });
    const [a, b] = plan([at(-4, 0), at(4, Math.PI)], 8); expect(a.boom).toBeTruthy(); expect(a.boom).toBe(b.boom); expect(a.boom!.x).toBeCloseTo(0); expect(a.end).toBeLessThan(4);
    const [big, small] = plan([at(-4, 0, SLIM * 2.2), at(4, Math.PI)], 8); expect(big.boom).toBeUndefined(); expect(big.end).toBeCloseTo(12); expect(small.boom!.giant).toBe(true);
    const [, , late] = plan([at(-4, 0), at(4, Math.PI), { x: 0, y: -6, a: Math.PI / 2, v: 0, r: SLIM }], 8); expect(late.boom).toBeUndefined();
  });
  it("the whole rocket counts: a nose that goes through a tail is a hit", () => {
    // They cross at the same place, but the second one is a metre later there.
    const [a, b] = plan([{ x: -4, y: 0, a: 0, v: 0, r: SLIM }, { x: 0, y: -5, a: Math.PI / 2, v: 0, r: SLIM }], 8); expect(a.boom).toBeTruthy(); expect(a.boom).toBe(b.boom);
  });
  it("nobody stands in a rocket, and no rocket stands in another", () => {
    const { s, people: [a], run, things } = round("midnight", 6); for (let i = 0; i < 5; i++) {
      const all = things("rocket"); for (const t of all) { put(a, t.x + Math.cos(t.a) * 0.9, t.y + Math.sin(t.a) * 0.9); a.stun = 0; s.beat = COUNTING; s.clock = 5; run(0.3); expect(Math.hypot(a.x - t.x - Math.cos(t.a) * 0.6, a.y - t.y - Math.sin(t.a) * 0.6)).toBeGreaterThan(0.5); }
      for (const p of s.players.values()) p.shield = 9; s.clock = DT; run(4);
    }
  });
  it("two hits are worth a heart", () => {
    const { sim, s, people: [a, b, c, d], run, things } = round("midnight", 4); for (const [id, t] of [...s.things]) if (t.kind === "rocket" && t.owner !== "f0") s.things.delete(id);
    const [t] = things("rocket"); Object.assign(t, { x: -4, y: 0, a: 0, v: 0 }); a.lives = 1; for (const p of [a, b, c, d]) p.shield = 0; put(a, 0, 4); put(b, 0, 0); put(c, 3, 0); put(d, 0, -5); s.clock = DT; run(1);
    expect(a.score).toBe(sim.content.midnight.main.heart); expect(a.lives).toBe(2); expect(b.alive || c.alive).toBe(false);
  });
  it("the last stroke is twelve: then there are fireworks, and nothing hurts any more", () => {
    const { s, run, things, sim } = round("midnight", 3), M = sim.content.midnight.main, seen = new Set<number>(), [clock] = things("clock"); const r = s.r;
    for (let i = 0; i < 120 * 20 && s.beat !== SHOW && s.phase === "playing"; i++) { [...s.players.values()].forEach((p, k) => { p.shield = 9; p.lives = 3 - k; }); run(0.05); seen.add(clock.n); }
    expect(s.beat).toBe(SHOW); expect(seen.size).toBe(M.strokes); expect(clock.v).toBe(1); expect(s.r).toBeLessThan(r); expect(s.phase).toBe("playing"); run(M.show + 0.2); expect(s.phase).toBe("results"); expect(FLYING).not.toBe(SHOW);
  });
  it("the line on the ground is where a rocket flies", () => {
    const { s, run, things } = round("midnight", 2), [r] = things("rocket"); for (const [id, t] of [...s.things]) if (t.kind === "rocket" && t !== r) s.things.delete(id); const line = path(r, s.r);
    for (const p of s.players.values()) { p.shield = 99; put(p, 0, 0); } s.clock = DT; run(2 * DT);
    for (let i = 0; i < 60 && [...s.things.values()].includes(r); i++) {
      run(DT); let d = 99; for (let k = 0; k + 3 < line.length; k += 2) { const dx = line[k + 2] - line[k], dy = line[k + 3] - line[k + 1], q = Math.max(0, Math.min(1, ((r.x - line[k]) * dx + (r.y - line[k + 1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(r.x - line[k] - dx * q, r.y - line[k + 1] - dy * q)); }
      expect(d).toBeLessThan(0.7);
    }
  });
});

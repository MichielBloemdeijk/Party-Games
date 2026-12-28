import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { DARK, REST, RIGHT, YELP } from "../rules/blanket.ts";
import { hall } from "../rules/behind.ts";
import { COUNTING, SLIM, path, plan } from "../rules/midnight.ts";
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
    run(2.5, press(b, { a: true, mx: 1 })); expect(b.tag).toBe(RIGHT);
  });
  it("when two pull at each other, tapping in the rhythm beats hammering", () => {
    const { s, order: [a, b], run, press, cover } = bed(2); s.beat = DARK; s.clock = 99; a.dashCd = b.dashCd = 99; const every = (t: number, n: number) => t % n < DT * 2;
    for (let t = 0; t < 3; t += DT) { const x = every(t, 0.36), y = every(t, 0.1); const left = press(a, { a: x, mx: 1 }), right = press(b, { a: y, mx: -1 }); run(DT, left.map((c, i) => ({ ...c, ...right[i] }))); s.clock = 99; }
    expect(cover(a).v).toBeGreaterThan(cover(b).v + 0.1);
  });
  it("the cat goes to somebody who lies still, and keeps them warm", () => {
    const { sim, s, run, things } = bed(4), B = sim.content.blanket.main;
    B.cold = 0; s.timer = B.catFrom; run(6);
    const cat = things("cat")[0]; expect(cat).toBeTruthy();
    const host = s.players.get(cat.target)!; expect(host).toBeTruthy();
  });
});

describe("Behind You", () => {
  it("a warning is worth something for both, when the ghost is there", () => {
    const { sim, s, people: [a, b], run, things } = round("behind", 2), B = sim.content.behind.main;
    a.shield = b.shield = a.barrierCd = 0; put(a, -2, 2.6); put(b, 1.5, 2.6, 0); const g = things("ghost").find((t) => t.owner === "f1")!; g.x = 3; g.y = 2.6;
    run(DT, [{ b: true }]); expect(things("call").map((c) => c.target)).toEqual(["f1"]);
    g.x = b.x + 1.5; g.y = b.y; g.n = 0;
    run(DT, [{}, { a: true }]);
    expect(g.n).toBe(1); expect(b.tag).toBe(B.catchGold); expect(a.tag).toBe(B.thanks); expect(s.players.get("f1")!.alive).toBe(true);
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
  it("only one at a time puts gold in the chest", () => {
    const all = round("behind", 2), { sim, people: [a, b], run, things } = all, [box] = things("chest"); for (const t of things("ghost")) t.x = 99;
    put(a, -3, 0); fill(all, a, 6); put(b, 3, 0); fill(all, b, 6); put(a, box.x - 0.4, box.y + 0.7); run(DT); put(b, box.x + 0.4, box.y + 0.7); run(0.5);
    expect(box.target).toBe("f0"); expect(a.score).toBeGreaterThan(0); expect(b.score).toBe(0);
    run(8 / sim.content.behind.main.pour); expect(a.score).toBeGreaterThanOrEqual(6); expect(b.score).toBeGreaterThan(0);
  });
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
  it("the line on the ground is where a rocket flies", () => {
    const { s, run, things } = round("midnight", 2), [r] = things("rocket"); for (const [id, t] of [...s.things]) if (t.kind === "rocket" && t !== r) s.things.delete(id); const line = path(r, s.r);
    for (const p of s.players.values()) { p.shield = 99; put(p, 0, 0); } s.clock = DT; run(2 * DT);
    for (let i = 0; i < 60 && [...s.things.values()].includes(r); i++) {
      run(DT); let d = 99; for (let k = 0; k + 3 < line.length; k += 2) { const dx = line[k + 2] - line[k], dy = line[k + 3] - line[k + 1], q = Math.max(0, Math.min(1, ((r.x - line[k]) * dx + (r.y - line[k + 1]) * dy) / (dx * dx + dy * dy || 1))); d = Math.min(d, Math.hypot(r.x - line[k] - dx * q, r.y - line[k + 1] - dy * q)); }
      expect(d).toBeLessThan(0.7);
    }
  });
});

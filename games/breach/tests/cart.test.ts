import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { CELL, buildCave, built, whyNotHere } from "../cave.ts";
import { defaultContent } from "../library.ts";
import { seatFor } from "../move.ts";
import { along } from "../rails.ts";
import { IDLE, bagOf, loadOf, pileAt, type Command, type Fx, type Player } from "../schema.ts";
import { BreachSim } from "../sim.ts";
import { MATERIALS, bagSize } from "../spec.ts";

const DT = 1 / 60;
/** Ann and Cat against Bob. The railway of ann is free for its first `dug` cells, and nobody stands on it. */
function match(dug = 12, change: (c: ReturnType<typeof defaultContent>) => void = () => {}) {
  const content = defaultContent(), fx: Fx[] = [];
  content.modes.clans.countdown = 0; content.world.main.events = "off";
  change(content);
  const sim = new BreachSim({ content, rng: rngFrom(4), emit: (f) => fx.push(f), tell: (_, type, list) => { if (type === "fx") fx.push(...list as Fx[]); } });
  sim.toLobby();
  for (const [id, team] of [["ann", 1], ["bob", 2], ["cat", 1]] as const) { sim.addPlayer(id, id); sim.setProfile(id, { team }); }
  sim.startMatch(); sim.state.phase = "playing";
  const [ann, bob, cat] = ["ann", "bob", "cat"].map((id) => sim.state.players.get(id)!), rails = sim.rails[1], cart = sim.state.carts.get("1")!;
  rails.slice(0, dug).forEach((r) => (sim as any).set(r.i, CELL.FLOOR));
  if (dug < rails.length) (sim as any).set(rails[dug].i, CELL.DIRT);
  const core = sim.cave.cores[1]; Object.assign(cat, { x: core.x + 0.3, y: core.y - 1.6 }); Object.assign(ann, { x: core.x - 0.3, y: core.y - 1.6 });
  const run = (s: number, cmds: Partial<Record<"ann" | "bob" | "cat", Partial<Command>>> = {}) => { for (let t = 0; t < s - 1e-9; t += DT) { for (const id of ["ann", "bob", "cat"] as const) sim.apply(id, { ...IDLE, ...cmds[id] }, DT); sim.tick(DT); } };
  const put = (p: Player, s: number) => { const at = { x: 0, y: 0, a: 0 }; along(rails, s, at); p.x = at.x; p.y = at.y; return at; };
  /** The controls that go along the rails from here, 1 is outwards. */
  const way = (p: Player, dir: number) => { const at = { x: 0, y: 0, a: 0 }; along(rails, p.riding ? p.rail : cart.s, at); return { mx: Math.cos(at.a) * dir, my: Math.sin(at.a) * dir }; };
  const open = () => { sim.state.timer = sim.mode.prepare; run(DT * 2); sim.state.timer = sim.mode.prepare + sim.rules.wallCalm; run(DT); };
  const pile = () => MATERIALS.reduce((n, _, m) => n + sim.state.piles[pileAt(1, m)], 0);
  const board = (p: Player, id: "ann" | "cat", dir: number) => { put(p, cart.s); run(DT, { [id]: { ...way(p, dir), dash: true } }); };
  return { sim, fx, ann, bob, cat, rails, cart, run, put, way, open, pile, board };
}

test("every clan has the same railway from its hall to a wall, in every mountain", () => {
  const { levels } = defaultContent();
  for (const [id, level] of Object.entries(levels)) for (const teams of [2, 3, 4]) for (let seed = 1; seed <= 12; seed++) {
    const { rails, cells, w, land, wall } = buildCave(level, rngFrom(seed), teams);
    for (let t = 1; t <= teams; t++) {
      const r = rails[t];
      expect(r.length, `${id} ${teams} ${seed}`).toBeGreaterThan(6); expect(r.length).toBe(rails[1].length);
      r.forEach((i, n) => { expect(land[i]).toBe(t); expect(cells[i]).not.toBe(CELL.HAZARD); if (n) expect([1, w]).toContain(Math.abs(i - r[n - 1])); });
      expect([1, -1, w, -w].some((d) => wall.includes(r.at(-1)! + d))).toBe(true);
    }
  }
});

test("a better pickaxe comes with a bigger bag, and a whole treasure fits when there is any room", () => {
  const { sim, ann } = match(), R = sim.rules;
  expect([1, 2, 3].map((n) => bagSize(R, n))).toEqual([24, 36, 48]);
  const at = sim.cave.spot(1, 15.5, 5.5), i = Math.floor(at.y) * sim.cave.w + Math.floor(at.x);
  (sim as any).set(i, CELL.CHEST); (sim as any).set(i - 1, CELL.FLOOR); Object.assign(ann, { x: at.x - 1, y: at.y, gotWood: 23 });
  (sim as any).hitCell(i, 99, "ann");
  expect(bagOf(ann)).toBe(23 + MATERIALS.reduce((n, m) => n + sim.content.blocks.chest[m], 0)); expect(sim.state.sacks.size).toBe(0);
});

test("the cart rolls along with the digging, takes a bag, and brings it home after a push", () => {
  const { sim, ann, cart, run, put, way, pile, fx } = match();
  run(3);
  expect(cart.s).toBeCloseTo(11.5, 1);
  (sim as any).set(sim.rails[1][12].i, CELL.FLOOR); run(1);
  expect(cart.s).toBeGreaterThan(12.4);
  put(ann, cart.s); ann.gotIron = 20; run(DT);
  expect([bagOf(ann), cart.iron, pile()]).toEqual([0, 20, 0]);
  run(0.3, { ann: way(ann, -1) });
  expect(cart.home).toBe(true);
  run(4);
  expect([pile(), loadOf(cart), cart.home]).toEqual([20, 0, false]);
  expect(fx.some((f) => f.k === "unload" && f.got[2] === 20)).toBe(true);
  // And back to where the work is.
  expect(cart.s).toBeGreaterThan(5);
});

test("a full cart goes home by itself, and everybody gets their own when things are personal", () => {
  const { ann, cat, cart, run, put } = match(12, (c) => { c.world.main.materials = "personal"; });
  run(3);
  put(ann, cart.s); ann.gotWood = 40; run(DT); ann.x = 5; put(cat, cart.s); cat.gotStone = 30; run(DT);
  expect([loadOf(cart), bagOf(cat), cart.home]).toEqual([60, 10, true]);
  run(4);
  expect([ann.wood, ann.stone, cat.wood, cat.stone]).toEqual([40, 0, 0, 20]);
});

test("an enemy takes what is in the cart, but not while somebody rides it", () => {
  const { sim, ann, bob, cart, run, put, open, board } = match();
  run(3); open();
  put(ann, cart.s); ann.gotGem = 10; run(DT);
  board(ann, "ann", -1); expect(ann.riding).toBe(true);
  put(bob, cart.s); run(DT);
  expect([loadOf(cart), bagOf(bob)]).toEqual([10, 0]);
  ann.riding = false; Object.assign(ann, sim.cave.cores[1], { y: sim.cave.cores[1].y - 1.6 }); run(DT * 2);
  expect([loadOf(cart), bagOf(bob)]).toEqual([0, 10]);
});

test("a dash takes you in, you steer along the rails faster than anybody runs, and a dash takes you out", () => {
  const { sim, ann, cat, cart, run, way, board, put } = match();
  run(3);
  board(ann, "ann", -1);
  const from = ann.rail;
  expect(ann.riding).toBe(true);
  for (let t = 0; t < 0.7; t += DT) run(DT, { ann: way(ann, -1) });
  expect(from - ann.rail).toBeGreaterThan(0.7 * sim.rules.speed * 1.3); expect(cart.s).toBeCloseTo(ann.rail, 1);
  // There is one seat.
  put(cat, cart.s); run(DT, { cat: { ...way(ann, 1), dash: true } }); expect(cat.riding).toBe(false);
  run(DT, { ann: { mx: 0, my: 1, dash: true } });
  expect(ann.riding).toBe(false); run(0.2); expect(ann.riding).toBe(false);
});

test.each([11, 12])("riding home from %i open cells unloads the cart before it rolls back out", (dug) => {
  const { ann, cart, run, way, board, pile } = match(dug);
  run(3); ann.gotWood = 12; board(ann, "ann", -1);
  for (let t = 0; t < 3 && ann.riding; t += DT) run(DT, { ann: way(ann, -1) });
  run(DT * 3);
  expect([ann.riding, pile(), loadOf(cart)]).toEqual([false, 12, 0]);
  expect(cart.s).toBe(0.5);
  run(2);
  expect(cart.s).toBeGreaterThan(1);
  expect(pile()).toBe(12);
});

test("a ridden cart runs over an enemy, a barricade stops it, and a sword throws you out", () => {
  const { sim, ann, bob, cart, run, way, put, open, board } = match();
  run(3); open();
  bob.guard = ann.guard = 0;
  put(bob, 6.5); board(ann, "ann", -1);
  for (let t = 0; t < 1 && bob.hp === sim.rules.health; t += DT) run(DT, { ann: way(ann, -1) });
  expect(bob.hp).toBe(sim.rules.health - sim.rules.cartRam); expect(ann.riding).toBe(true);
  // An arrow only hurts.
  sim.hurt("ann", 5, "bob", sim.rules.arrowSpeed * 0.2, 0); expect(ann.riding).toBe(true);
  sim.hurt("ann", 5, "bob", sim.rules.swingKnock, 0); expect(ann.riding).toBe(false);
  Object.assign(bob, sim.cave.cores[2]); Object.assign(ann, { vx: 0, vy: 0 });
  run(3); (sim as any).set(sim.rails[1][5].i, built(2, "barricade"));
  put(ann, cart.s); run(2, {}); board(ann, "ann", -1);
  for (let t = 0; t < 3 && ann.riding; t += DT) run(DT, { ann: way(ann, -1) });
  expect(ann.riding).toBe(false); expect(cart.s).toBeGreaterThan(5.9);
});

test("an empty cart rolls through a barricade of its own clan, and one with somebody in it stops there", () => {
  const { sim, ann, cart, run, way, put, open, board } = match();
  run(3); open(); (sim as any).set(sim.rails[1][5].i, built(1, "barricade"));
  put(ann, cart.s); board(ann, "ann", -1);
  for (let t = 0; t < 3 && ann.riding; t += DT) run(DT, { ann: way(ann, -1) });
  expect(ann.riding).toBe(false); expect(cart.s).toBeGreaterThan(5.9);
  run(1); cart.iron = 5; cart.home = true; run(3);
  expect(cart.iron).toBe(0);
});

test("the preview and the forge keep turrets off your own rails but allow them on enemy rails", () => {
  const { sim, ann, bob, open, put, rails } = match(12, (c) => { c.goods.turret.wood = c.goods.turret.stone = c.goods.turret.iron = 0; });
  open();
  put(ann, 4.5); put(bob, 8.5);
  const { i, x, y } = rails[6];
  for (const p of [ann, bob]) {
    const preview = whyNotHere("turret", sim.known[p.team][i], i, sim.cave.rails[p.team]);
    expect(preview).toBe(p === ann ? "track" : "");
    expect(sim.whyNot(p, "turret", x, y)).toBe(preview);
  }
  expect(whyNotHere("barricade", CELL.FLOOR, i, sim.cave.rails[ann.team])).toBe("");
});

test("a hard blow in a crowd never ends inside a barricade", () => {
  const { sim, ann, run, cat } = match(), at = sim.cave.spot(1, 7.5, 13.5), i = Math.floor(at.y) * sim.cave.w + Math.floor(at.x);
  Object.assign(cat, { x: 5 }); (sim as any).set(i + sim.cave.w, built(2, "barricade"));
  for (const vy of [14, 25, 40]) { Object.assign(ann, { x: at.x, y: at.y + 0.17, vx: 0, vy }); run(DT * 6); expect(Math.floor(ann.y)).toBe(Math.floor(at.y)); }
});

test("the last stand takes everybody out and drops the load, and 0 turns carts off", () => {
  const { sim, ann, cart, run, board } = match();
  run(3); ann.gotIron = 9; board(ann, "ann", 1);
  sim.state.timer = sim.mode.prepare + sim.mode.fight - DT; run(DT * 4);
  expect([ann.riding, loadOf(cart)]).toEqual([false, 0]);
  expect([...sim.state.sacks.values()].reduce((n, q) => n + q.iron, 0) + bagOf(ann)).toBe(9);
  expect(match(12, (c) => { c.world.main.cartLoad = 0; }).sim.state.carts.size).toBe(0);
});

test("when the screen says that you can ride, a dash takes you in", () => {
  const { sim, ann, cart, run, rails } = match(), world = (sim as any).worldFor(ann), start = { ...ann }, rng = rngFrom(9);
  run(3);
  let yes = 0, no = 0;
  for (let n = 0; n < 400; n++) {
    const at = { x: 0, y: 0, a: 0 }; along(rails, cart.s, at);
    Object.assign(ann, { riding: false, rail: 0, railV: 0, dashT: 0, dashCd: 0, vx: 0, vy: 0, mx: 0, my: 0, x: at.x + (rng() - 0.5) * 6, y: at.y + (rng() - 0.5) * 6 });
    if (world.solid(Math.floor(ann.x), Math.floor(ann.y))) continue;
    const a = rng() * 7, walk = n % 2 ? { mx: Math.cos(a), my: Math.sin(a) } : { mx: 0, my: 0 }, seat = seatFor(ann, walk.mx, walk.my, world);
    if (!seat) { no++; continue; }
    yes++;
    sim.apply("ann", { ...IDLE, ...walk, ...(seat.dx || seat.dy ? { mx: seat.dx, my: seat.dy } : {}), dash: true }, DT);
    for (let t = 0; t < sim.rules.dashTime && !ann.riding; t += DT) sim.apply("ann", { ...IDLE }, DT);
    expect(ann.riding, `from ${ann.x - at.x}, ${ann.y - at.y}`).toBe(true);
    expect(seatFor(ann, 0, 0, world)).toBe(null);
  }
  expect(yes).toBeGreaterThan(20); expect(no).toBeGreaterThan(20);
  Object.assign(ann, start);
});

test("whoever still walks on when they jump in stays in, also where the rails end", () => {
  const { ann, cart, run, way, board } = match();
  run(3); expect(cart.s).toBeCloseTo(11.5, 1);
  board(ann, "ann", 1); expect(ann.riding).toBe(true);
  run(0.3, { ann: way(ann, 1) }); expect(ann.riding).toBe(true);
  // But whoever keeps pushing walks on.
  run(0.4, { ann: way(ann, 1) }); expect(ann.riding).toBe(false);
});

import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { botThink, newBrain, typeOf } from "../bots.ts";
import { BLOCKS, CELL, buildCave, built, freeWay, passable, teamOf } from "../cave.ts";
import { rulesOf } from "../client/rules.ts";
import { defaultContent } from "../library.ts";
import { Bomb, IDLE, SPIRIT, SYNC, pileAt, type CellsMessage, type Command, type Fx, type PublicMap } from "../schema.ts";
import { offer, pay } from "../forge.ts";
import { swingBlock } from "../move.ts";
import { BreachSim } from "../sim.ts";
import { TACTICS, pickTactic, tacticOf } from "../tactics.ts";
import { bombSpot } from "../tricks.ts";
import { GEAR, KINDS, MATERIALS, goodOf, type Kind } from "../spec.ts";

const DT = 1 / 60;
/** Two people, one in each clan, in an empty hall of a match that has just started. */
function match(change: (c: ReturnType<typeof defaultContent>) => void = () => {}) {
  const content = defaultContent(), fx: Fx[] = [], told: [string, string, any][] = [];
  content.modes.clans.countdown = 0;
  // Bots that choose at once and all have their own type, unless a test is about that.
  for (const b of Object.values(content.bots)) Object.assign(b, { shop: 0, tactics: 0 });
  change(content);
  const sim = new BreachSim({ content, rng: rngFrom(4), emit: (f) => fx.push(f), tell: (...m) => told.push(m) });
  sim.toLobby();
  for (const [i, id] of ["ann", "bob"].entries()) { sim.addPlayer(id, id); sim.setProfile(id, { team: i + 1 }); }
  sim.startMatch();
  sim.state.phase = "playing";
  const ann = sim.state.players.get("ann")!, bob = sim.state.players.get("bob")!;
  const run = (s: number, a: Partial<Command> = {}, b: Partial<Command> = {}) => { for (let t = 0; t < s - 1e-9; t += DT) { sim.apply("ann", { ...IDLE, ...a }, DT); sim.apply("bob", { ...IDLE, ...b }, DT); sim.tick(DT); } };
  const rich = (team = 1) => MATERIALS.forEach((_, m) => { sim.state.piles[pileAt(team, m)] = 500; });
  const toForge = () => { const f = sim.cave.forges[1]; ann.x = f.x; ann.y = f.y + 1.2; };
  const order = (kind: Kind, o: Partial<Command> = {}) => { run(DT, { ...o, act: KINDS.indexOf(kind) + 1 }); run(DT); };
  /** The wall is down, and everybody can walk and be hurt again. */
  const open = () => { sim.state.timer = sim.mode.prepare; run(DT * 2); sim.state.timer = sim.mode.prepare + sim.rules.wallCalm; run(DT); };
  return { sim, fx, told, ann, bob, run, rich, toForge, order, open };
}
const cell = (sim: BreachSim, x: number, y: number) => Math.floor(y) * sim.cave.w + Math.floor(x);

test("the pick opens your own barricade only straight ahead, aims through bridges, and widens a narrow tunnel", () => {
  const cells = new Uint8Array(24), p = { x: 1.5, y: 1.85, aim: 0 };
  cells[8] = built(1, "spikes"); cells[9] = built(2, "bridge");
  cells[14] = CELL.WOOD; cells[10] = CELL.IRON;
  expect(swingBlock(p, 1, 3, cells, 6)).toBe(10);
  expect(swingBlock(p, 1, 1, cells, 6)).toBe(14);
  expect(swingBlock(p, 1, 0.4, cells, 6)).toBe(-1);
  for (const team of [1, 2]) { cells[8] = built(team, "barricade"); expect(swingBlock(p, 1, 3, cells, 6)).toBe(8); }
  // Next to where you swing, only that of somebody else counts.
  cells[8] = cells[9] = cells[10] = CELL.FLOOR;
  cells[14] = built(1, "barricade"); expect(swingBlock(p, 1, 3, cells, 6)).toBe(-1);
  cells[14] = built(2, "barricade"); expect(swingBlock(p, 1, 3, cells, 6)).toBe(14);
});

test("both clans get the same mountain, with a wall in between", () => {
  const level = defaultContent().levels.mountain;
  for (let seed = 1; seed < 20; seed++) {
    const { w, h, cells, land, wall, chests } = buildCave(level, rngFrom(seed));
    for (let y = 0; y < h; y++) for (let x = 0; x < w / 2; x++) {
      const a = cells[y * w + x], b = cells[y * w + w - 1 - x];
      expect(teamOf(a) ? a - 16 : a).toBe(teamOf(b) ? b - 32 : b);
    }
    expect(wall.length).toBe(2 * (h - 2));
    expect(chests.every((i) => wall.includes(i))).toBe(true);
    for (const k of [CELL.STONE, CELL.WOOD, CELL.IRON, CELL.GEM]) expect(cells.filter((c, i) => c === k && land[i] === 1).length, `${BLOCKS[k]} ${seed}`).toBeGreaterThan(2);
  }
});

test("three or four clans each get the same corner", () => {
  const level = defaultContent().levels.mountain;
  for (const teams of [3, 4]) for (let seed = 1; seed < 20; seed++) {
    const { w, h, cells, land, cores, forges, chests, wall } = buildCave(level, rngFrom(seed), teams), home = (t: number) => (t ? "home" : "");
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
      const i = y * w + x, a = cells[i];
      for (const j of [y * w + w - 1 - x, (h - 1 - y) * w + x]) if (land[i] < 5 && land[j] < 5 && !chests.includes(i)) expect(teamOf(a) ? home(1) + (a & 15) : a).toBe(teamOf(cells[j]) ? home(1) + (cells[j] & 15) : cells[j]);
    }
    for (let t = 1; t <= teams; t++) {
      expect(teamOf(cells[Math.floor(cores[t].y) * w + Math.floor(cores[t].x)])).toBe(t);
      expect(cells[Math.floor(forges[t].y) * w + Math.floor(forges[t].x)]).toBe(built(t, "forge"));
      expect(land.filter((c) => c === t).length).toBe(land.filter((c) => c === 1).length);
    }
    expect(land.includes(5)).toBe(teams === 3);
    expect(chests.every((i) => wall.includes(i))).toBe(true);
  }
});

test("materials and gear are for the clan or for yourself, whatever the host picks", () => {
  for (const materials of ["shared", "personal"] as const) for (const gear of ["shared", "personal"] as const) {
    const { sim, ann, run, toForge, order } = match((c) => Object.assign(c.world.main, { materials, gear })), at = (sim.addPlayer("cat", "cat"), sim.setProfile("cat", { team: 1 }), sim.state.players.get("cat")!);
    sim.toLobby(); sim.startMatch(); sim.state.phase = "playing";
    ann.x = 8.5; ann.y = 12.5;
    (sim as any).set(cell(sim, 9, 12), CELL.IRON);
    run(4, { use: true, aim: 0 });
    const got = sim.content.blocks.iron.iron;
    expect([sim.state.piles[pileAt(1, 2)], ann.iron, at.iron]).toEqual(materials === "shared" ? [got, 0, 0] : [0, got, 0]);
    MATERIALS.forEach((m, n) => { sim.state.piles[pileAt(1, n)] = ann[m] = 500; });
    const price = goodOf(sim.content, "pick", 2)!.stone, cost = offer(sim.content, sim.state, ann, "pick")!.cost[1];
    expect(cost).toBe(gear === "shared" ? Math.round(price * (1 + sim.rules.sharedPrice)) : price);
    toForge(); order("pick");
    expect([ann.pick, at.pick, sim.state.players.get("bob")!.pick]).toEqual([2, gear === "shared" ? 2 : 1, 1]);
    expect(materials === "shared" ? sim.state.piles[pileAt(1, 1)] : ann.stone).toBe(500 - cost);
  }
});

test("you dig a tunnel you fit in, and the clan gets what is in it", () => {
  const { sim, ann, run } = match();
  // Exactly between two rows, where the body needs both of them gone.
  ann.x = 8.6; ann.y = 12;
  for (let x = 9; x < 14; x++) for (const y of [11, 12]) (sim as any).set(cell(sim, x, y), x === 10 ? CELL.IRON : CELL.DIRT);
  run(12, { use: true, mx: 1, aim: 0 });
  expect(ann.x).toBeGreaterThan(11);
  // Far from home it is in the bag, and at home it goes to the pile by itself.
  expect(ann.gotIron).toBeGreaterThanOrEqual(4);
  expect(sim.state.piles[pileAt(1, 2)]).toBe(0);
  const had = ann.gotIron; ann.x = 5.5; run(DT * 2);
  expect([ann.gotIron, sim.state.piles[pileAt(1, 2)], sim.state.piles[pileAt(2, 2)]]).toEqual([0, had, 0]);
});

test("a full bag leaves the rest on the floor, and a knockout empties it for whoever comes first", () => {
  const { sim, ann, bob, run, open } = match((c) => { c.world.main.koLoot = 0; });
  ann.x = 14.5; ann.y = 12.5; for (let x = 13; x < 17; x++) (sim as any).set(cell(sim, x, 12), CELL.FLOOR);
  (sim as any).set(cell(sim, 15, 12), CELL.CHEST);
  ann.gotStone = sim.rules.bag; run(3, { use: true, aim: 0 });
  expect(ann.gotWood + ann.gotStone + ann.gotIron + ann.gotGem).toBe(sim.rules.bag);
  expect([...sim.state.sacks.values()].reduce((n, q) => n + q.wood + q.stone + q.iron + q.gem, 0)).toBe(MATERIALS.reduce((n, m) => n + sim.content.blocks.chest[m], 0));
  sim.state.sacks.clear(); ann.gotStone = sim.rules.bag - 5; open(); ann.x = 14.5; ann.y = 12.5; sim.hurt("ann", 999, "bob");
  expect(sim.state.sacks.size).toBe(1);
  bob.x = 14.5; bob.y = 12.5; run(DT * 2);
  expect([bob.gotStone, sim.state.sacks.size]).toEqual([sim.rules.bag - 5, 0]);
});

test("a keg of powder looks like dirt, goes off after a hit, breaks the rock around it and lights the next one", () => {
  const { sim, ann, bob, run } = match();
  ann.x = 12.5; ann.y = 12.5; bob.x = 40.5;
  for (let y = 9; y < 17; y++) for (let x = 10; x < 21; x++) (sim as any).set(cell(sim, x, y), CELL.DIRT);
  (sim as any).set(cell(sim, 12, 12), CELL.FLOOR); (sim as any).set(cell(sim, 13, 12), CELL.KEG); (sim as any).set(cell(sim, 15, 12), CELL.KEG); (sim as any).set(cell(sim, 14, 13), CELL.IRON);
  run(DT); expect(sim.known[1][cell(sim, 13, 12)]).toBe(CELL.KEG);
  run(DT * 2, { use: true, aim: 0 }); expect(sim.cells[cell(sim, 13, 12)]).toBe(CELL.KEG);
  ann.x = 5.5; run(sim.rules.kegFuse + 0.5);
  expect([13, 14, 15, 16].map((x) => sim.cells[cell(sim, x, 12)])).toEqual([0, 0, 0, 0]);
  expect([...sim.state.sacks.values()].some((q) => q.iron > 0)).toBe(true);
  expect(ann.hp).toBe(sim.rules.health);
});

test("a clan without a core hits harder as long as another core stands", () => {
  const { sim, bob, open } = match();
  open();
  expect(sim.furious(1)).toBe(false);
  sim.state.cores[1] = 0; expect([sim.furious(1), sim.furious(2)]).toEqual([true, false]);
  const hp = bob.hp; sim.hurt("bob", 10, "ann"); expect(hp - bob.hp).toBeCloseTo(10 * sim.rules.fury, 3);
});

test("nobody can see or hear more of the other side than they should", () => {
  const { sim, told, fx, ann, bob, run, rich, toForge, order, open } = match();
  run(DT);
  const { land } = sim.cave, all = (id: string) => told.filter(([to, type, m]) => to === id && type === "cells" && "all" in m).at(-1)![2].all as number[];
  expect(all("ann").every((c, i) => (land[i] === 2) === (c === CELL.UNKNOWN))).toBe(true);
  // Ore that nobody has dug close to looks like dirt.
  const hidden = sim.cells.findIndex((c, i) => c >= CELL.STONE && c <= CELL.GEM && all("ann")[i] === CELL.DIRT);
  expect(hidden).toBeGreaterThan(0);
  // Bob digs. Ann must not get any of it, except a knock when it is right behind the wall.
  told.length = fx.length = 0;
  const w = sim.cave.w, dig = (x: number) => { bob.x = x + 1.5; bob.y = 4.5; (sim as any).set(cell(sim, x + 1, 4), CELL.FLOOR); (sim as any).set(cell(sim, x, 4), CELL.DIRT); run(1.5, {}, { use: true, aim: Math.PI }); };
  dig(w - 8);
  expect(sim.cells[cell(sim, w - 8, 4)]).toBe(CELL.FLOOR);
  expect(told.filter(([to]) => to === "ann")).toEqual([]);
  expect(told.some(([to, type]) => to === "bob" && type === "fx")).toBe(true);
  expect(fx).toEqual([]);
  dig(w / 2 + 3);
  expect(told.filter(([to]) => to === "ann").flatMap(([, , m]) => m.map((f: Fx) => f.k))).toContain("knock");
  // A peek shows everything for a moment.
  rich(); toForge(); order("peek");
  expect(sim.known[1].includes(CELL.UNKNOWN)).toBe(false);
  run(goodOf(sim.content, "peek")!.power + 0.1);
  expect(sim.known[1].includes(CELL.UNKNOWN)).toBe(true);
  open();
  expect(sim.known[1].includes(CELL.UNKNOWN)).toBe(false);
  expect(ann.alive).toBe(true);
});

test("the TV cue ignores a private peek and follows the wall and last stand clocks", () => {
  const { sim, rich, toForge, order, open } = match();
  rich(); toForge(); order("peek");
  expect(sim.tvCue()).toBe("quiet");
  sim.state.timer = sim.mode.prepare - 4;
  expect(sim.tvCue()).toBe("action");
  open();
  expect(sim.tvCue()).toBeUndefined();
  sim.state.timer = sim.mode.prepare + sim.mode.fight + sim.mode.collapse - 5;
  expect(sim.tvCue()).toBe("finish");
});

test("the TV gets just the wall even during a peek, then the common map and its changes", () => {
  const { sim, ann, rich, toForge, order, open } = match();
  const screen: PublicMap[] = [], late: PublicMap[] = [], off = sim.publicView((m) => screen.push(m));
  const { w, h, wall, rails } = sim.cave;
  rich(); toForge(); order("peek");
  expect(sim.known[1].includes(CELL.UNKNOWN)).toBe(false);
  expect(screen).toEqual([{ w, h, wall }]);
  open();
  const all = [...sim.known[2]];
  expect(all.some((c, i) => c === CELL.DIRT && sim.cells[i] === CELL.IRON)).toBe(true);
  expect(screen.slice(1)).toEqual([{ w, h, all, rails }]);
  const leave = sim.publicView((m) => late.push(m));
  expect(late).toEqual([screen[1]]);
  off();
  ann.x = 5.5; ann.y = 12.5; order("barricade", { aim: 0, dist: 2 });
  const patch = late[1];
  expect(patch).toHaveProperty("at");
  if ("at" in patch) patch.at.forEach((i, n) => { all[i] = patch.to[n]; });
  expect(all).toEqual([...sim.known[2]]);
  sim.loadLevel();
  expect(late.at(-1)).toEqual({ w, h, wall });
  expect(screen).toHaveLength(2);
  leave();
});

test("what the clans are sent adds up to what they know, also after asking again", () => {
  const { sim, told, run } = match();
  sim.setBots(6);
  const map: Record<string, number[]> = {};
  const read = () => { for (const [id, type, m] of told.splice(0)) if (type === "cells") { const c = m as CellsMessage; if ("all" in c) map[id] = [...c.all]; else c.at.forEach((i, n) => { map[id][i] = c.to[n]; }); } };
  sim.state.timer = sim.mode.prepare - 20;
  for (let n = 0; n < 50; n++) { run(1); read(); if (sim.state.phase === "playing") for (const [id, t] of [["ann", 1], ["bob", 2]] as const) expect(map[id]).toEqual([...sim.known[t]]); }
  run(DT, { act: SYNC });
  expect(told.some(([id, type, m]) => id === "ann" && type === "cells" && "all" in m)).toBe(true);
});

test("the forge sells what you can pay, one level at a time, and only from close by", () => {
  const { sim, told, ann, rich, toForge, order } = match();
  toForge(); order("pick");
  expect(ann.pick).toBe(1);
  expect(told).toContainEqual(["ann", "fx", [{ k: "no", id: "ann", what: 0, why: "pay", m: 1 }]]);
  rich(); order("pick");
  expect(ann.pick).toBe(2);
  expect(sim.state.piles[pileAt(1, 1)]).toBe(500 - goodOf(sim.content, "pick", 2)!.stone);
  ann.x = 4.5; ann.y = 14.5; order("sword");
  expect(ann.sword).toBe(1);
  toForge();
  for (const g of GEAR) for (let n = 0; n < 4; n++) order(g);
  expect(GEAR.map((g) => ann[g])).toEqual([3, 3, 3, 3]);
  // Holding the key does not buy twice.
  const before = ann.bombs;
  for (let n = 0; n < 9; n++) sim.apply("ann", { ...IDLE, act: KINDS.indexOf("bomb") + 1 }, DT);
  expect(ann.bombs).toBe(before + 1);
});

test("you walk through your own buildings, others don't", () => {
  const { sim, ann, rich, order } = match();
  rich(); ann.x = 5.5; ann.y = 12.5;
  order("barricade", { aim: 0, dist: 2 });
  expect(sim.cells[cell(sim, 7.5, 12.5)]).toBe(built(1, "barricade"));
  expect((["barricade", "turret", "spikes", "bridge", "core"] as const).map((b) => passable(built(1, b)))).toEqual([false, false, true, true, false]);
  order("turret", { aim: 0, dist: 2 });
  expect(sim.state.piles[pileAt(1, 2)]).toBe(500);
});

test("swords, arrows, bombs, turrets and spikes hurt the others, and armour helps", () => {
  const { sim, ann, bob, run, rich, order, open } = match();
  open();
  const face = (d: number) => { ann.x = 5.5; ann.y = 12.5; bob.x = 5.5 + d; bob.y = 12.5; bob.hp = 100; bob.vx = bob.vy = 0; for (let x = 5; x < 9; x++) (sim as any).set(cell(sim, x, 12), CELL.FLOOR); };
  face(1); run(DT, { use: true });
  expect(bob.hp).toBe(100 - goodOf(sim.content, "sword", 1)!.power);
  ann.bow = 1; face(3); run(0.4, { shoot: true });
  expect(bob.hp).toBe(100 - goodOf(sim.content, "bow", 1)!.power);
  bob.armour = 3; face(1); run(0.4); run(DT, { use: true });
  expect(bob.hp).toBeCloseTo(100 - goodOf(sim.content, "sword", 1)!.power * (1 - goodOf(sim.content, "armour", 3)!.power));
  bob.armour = 0; ann.bombs = 1; face(3); run(DT, { bomb: true, dist: 3 }); run(2);
  expect([bob.hp < 60, ann.hp, ann.bombs]).toEqual([true, sim.rules.health, 0]);
  rich(); face(3); order("turret", { aim: -Math.PI / 2, dist: 1 }); run(0.6);
  expect(bob.hp).toBeLessThan(100);
  sim.cells.forEach((c, i) => { if (c === built(1, "turret")) (sim as any).hitCell(i, 99, "bob"); });
  bob.x = 12.5; bob.y = 3.5; run(0.8); order("spikes", { aim: 0, dist: 2 }); face(3); bob.x = 7.5; (sim as any).set(cell(sim, 7, 12), built(1, "spikes")); run(0.1);
  expect(bob.hp).toBe(100 - goodOf(sim.content, "spikes")!.power);
});

test("you come back while the core stands, and the last clan wins", () => {
  const { sim, fx, bob, run, open } = match();
  open();
  sim.hurt("bob", 999, "ann");
  expect([bob.alive, sim.state.players.get("ann")!.kos]).toEqual([false, 1]);
  run(sim.rules.respawn + 0.1);
  expect([bob.alive, sim.state.phase]).toEqual([true, "playing"]);
  (sim as any).hitCore(2, 999, 0, 0);
  expect(fx.some((f) => f.k === "core" && f.team === 2)).toBe(true);
  expect(sim.cells.includes(built(2, "core"))).toBe(false);
  bob.lives = 0; bob.guard = 0; sim.hurt("bob", 999, "ann");
  run(DT * 2);
  expect([sim.state.phase, sim.state.winner]).toEqual(["results", "Red team wins the round"]);
});

test("the last stand puts out all cores, and every third that was left is one more life", () => {
  const { sim, bob, run, open } = match((c) => { c.world.main.respawn = 30; });
  open();
  sim.hurt("bob", 999, "ann");
  (sim as any).hitCore(2, sim.rules.coreHealth * 0.4, 0, 0, "ann");
  sim.state.timer = sim.mode.prepare + sim.mode.fight;
  run(DT * 2);
  expect([bob.alive, sim.state.cores[1], sim.state.cores[2], sim.state.phase]).toEqual([true, 0, 0, "playing"]);
  expect([sim.state.players.get("ann")!.lives, bob.lives]).toEqual([3, 2]);
  bob.guard = 0;
  for (let n = 2; n > 0; n--) { sim.hurt("bob", 999, "ann"); run(sim.rules.standBack + 0.1); bob.guard = 0; expect([bob.alive, bob.lives, sim.state.phase]).toEqual([true, n - 1, "playing"]); }
  sim.hurt("bob", 999, "ann");
  run(DT * 2);
  expect(sim.state.winner).toBe("Red team wins the round");
});

test.each([false, true])("a knockout just before the last stand keeps only the pending return and earned bonuses (broke a core: %s)", (broke) => {
  for (const gap of [3.8, 4.2]) {
    const { sim, bob, run, open } = match();
    open();
    (sim as any).hitCore(2, 999, 0, 0, "ann");
    if (broke) (sim as any).hitCore(1, 999, 0, 0, "bob");
    sim.state.timer = sim.mode.prepare + sim.mode.fight - gap;
    sim.hurt("bob", 999, "ann");
    run(gap + 0.1);
    expect(sim.state.safe).toBeLessThan(1);
    expect(bob.alive).toBe(gap > sim.rules.respawn);
    run(0.5);
    expect([bob.alive, bob.lives]).toEqual([true, broke ? sim.rules.coreLives : 0]);
  }
});

test("another number of clans digs another mountain right away", () => {
  const { sim } = match();
  sim.toLobby();
  sim.content.modes.clans.teams = 4;
  sim.contentChanged();
  expect([sim.cave.teams, sim.known.filter(Boolean).length, [...sim.state.cores].filter((c) => c > 0).length]).toEqual([4, 4, 4]);
  sim.setBots(6); sim.startMatch();
  expect(new Set([...sim.state.players.values()].map((p) => p.team)).size).toBe(4);
});

test("the cave ends every round, also when nobody fights", () => {
  const { sim, run } = match((c) => Object.assign(c.modes.clans, { prepare: 5, fight: 5, collapse: 20 }));
  run(12);
  expect(sim.state.safe).toBeLessThan(1);
  for (let t = 0; t < 40 && sim.state.phase === "playing"; t += DT) run(DT);
  expect(sim.state.cores[1] + sim.state.cores[2]).toBe(0);
  expect(sim.state.winner).not.toBe("");
});

test("a bot buys what the pile can pay for, and keeps what better gear needs from cheap walls", () => {
  const { sim, toForge } = match();
  const bot = sim.addPlayer("bo", "bo", true);
  sim.setProfile("bo", { team: 1 });
  bot.inGame = true;
  sim.spawn("bo");
  const stock = (wood: number, stone: number) => [wood, stone, 0, 0].forEach((much, m) => { sim.state.piles[pileAt(1, m)] = much; });
  /** What it orders from the forge or the builder, over a few plans. */
  const orders = () => {
    const b = newBrain(rngFrom(1)), seen = new Set<string>(), { x, y } = bot;
    for (let i = 0; i < 40; i++) { b.plan = 0; const { act } = botThink(sim, "bo", bot, b, DT); if (act) seen.add(KINDS[act - 1]); Object.assign(bot, { x, y }); }
    return [...seen];
  };
  // Only timber: not enough for what it wants first, but enough for a bow.
  toForge();
  const f = sim.cave.forges[1];
  Object.assign(bot, { x: f.x, y: f.y + 1.2 });
  stock(10, 0);
  expect(orders()).toEqual(["bow"]);
  // Near the end: a barricade would eat the stone that the next pickaxe or armour needs.
  Object.assign(bot, sim.cave.spot(1, 8, sim.cave.mid));
  sim.state.timer = sim.mode.prepare - 30;
  stock(8, 9);
  expect(orders()).toEqual([]);
  // With nothing left to wish for, the same stone goes into a barricade.
  Object.assign(bot, { pick: 3, sword: 3, bow: 3, armour: 3, bombs: 1 });
  expect(orders()).toContain("barricade");
});

/** A clan of bots at its forge, and what one of them orders over a few plans. */
function crew(size: number, change: Parameters<typeof match>[0] = () => {}) {
  const m = match(change), { sim } = m;
  const ids = Array.from({ length: size }, (_, i) => `bo${i}`);
  for (const id of ids) { sim.addPlayer(id, id, true).team = 1; sim.spawn(id); }
  const f = sim.cave.forges[1];
  const orders = (id: string) => {
    const bot = sim.state.players.get(id)!, b = newBrain(rngFrom(1)), seen = new Set<string>();
    for (let i = 0; i < 40; i++) { Object.assign(bot, { x: f.x, y: f.y + 1.2 }); b.plan = 0; const { act } = botThink(sim, id, bot, b, DT); if (act) seen.add(KINDS[act - 1]); }
    return [...seen];
  };
  return { ...m, orders };
}

test("the bots of a clan have different types: the rusher shops, and the builder pays for turrets when the wall is about to fall", () => {
  const { sim, ann, rich, orders } = crew(3);
  ann.team = 2; sim.spawn("ann");
  expect(["bo0", "bo1", "bo2"].map((id) => typeOf(sim, sim.state.players.get(id)!, 0))).toEqual(["rusher", "mixed", "builder"]);
  expect(typeOf(sim, ann, 0)).toBe("mixed");
  rich();
  for (const id of ["bo0", "bo1", "bo2"]) Object.assign(sim.state.players.get(id)!, { pick: 2 });
  expect(orders("bo0")).toEqual(["sword"]);
  expect(orders("bo2")).not.toContain("turret");
  sim.state.timer = sim.mode.prepare - 60;
  expect(orders("bo2")).toContain("turret");
  expect(orders("bo2")).not.toContain("sword");
});

test("with shared gear the bots of a clan all save for the same thing", () => {
  const { sim, ann, orders } = crew(2, (c) => { c.world.main.gear = "shared"; });
  ann.team = 2; sim.spawn("ann");
  // Enough timber for a bow, but the pickaxe comes first.
  sim.state.piles[pileAt(1, 0)] = 30;
  expect([...orders("bo0"), ...orders("bo1")]).toEqual([]);
  sim.state.piles[pileAt(1, 1)] = 30;
  expect(orders("bo0")).toEqual(["pick"]);
});

test("bots leave a shared pile to people until there is plenty for both", () => {
  const { sim, ann, orders } = crew(1, (c) => { c.world.main.gear = "shared"; });
  const cost = offer(sim.content, sim.state, ann, "pick")!.cost;
  const stock = (times: number) => cost.forEach((much, m) => { sim.state.piles[pileAt(1, m)] = much * times; });
  stock(1);
  expect(orders("bo0")).not.toContain("pick");
  stock(2);
  expect(orders("bo0")).toContain("pick");
});

test("a bot takes a moment to choose at the forge", () => {
  const { sim, ann } = crew(1, (c) => { for (const b of Object.values(c.bots)) b.shop = 2; }), bot = sim.state.players.get("bo0")!, f = sim.cave.forges[1], b = newBrain(rngFrom(1));
  ann.team = 2; sim.spawn("ann");
  MATERIALS.forEach((_, m) => { sim.state.piles[pileAt(1, m)] = 500; });
  let t = 0;
  for (; t < 10; t += DT) { Object.assign(bot, { x: f.x, y: f.y + 1.2 }); if (botThink(sim, "bo0", bot, b, DT).act) break; }
  expect(t).toBeGreaterThan(1.3);
  expect(t).toBeLessThan(4);
});

test("a clan of bots picks a way to play together, but not with people in it", () => {
  const { sim, ann } = crew(3);
  ann.team = 2; sim.spawn("ann");
  sim.tactics[1] = "archers"; sim.tactics[2] = "fort";
  expect([tacticOf(sim, 1), tacticOf(sim, 2)]).toEqual(["archers", "mixed"]);
  const rng = rngFrom(3), often = Array.from({ length: 200 }, () => pickTactic(1, rng));
  for (const t of TACTICS) expect(often.filter((o) => o === t).length, t).toBeGreaterThan(25);
  expect(pickTactic(0, rng)).toBe("mixed");
});

test("shooting slows you down, on foot and only with a bow", () => {
  const walked = (bow: number, shoot: boolean) => {
    const { sim, ann, run, open } = match();
    open(); for (let x = 3; x < 14; x++) for (const y of [11, 12, 13]) (sim as any).set(cell(sim, x, y), CELL.FLOOR);
    Object.assign(ann, { x: 5.5, y: 12.5, bow }); run(1, { mx: 1, shoot, aim: Math.PI / 2 });
    return ann.x - 5.5;
  };
  const free = walked(1, false);
  expect(walked(1, true)).toBeLessThan(free * 0.75);
  expect(walked(0, true)).toBeCloseTo(free);
});

test("arrows wear down a wall, but never a core", () => {
  const { sim, ann, run, open } = match();
  open(); const core = sim.cave.cores[2], y = Math.floor(core.y), x = Math.floor(core.x) - 3;
  for (let q = x - 6; q < x + 2; q++) (sim as any).set(cell(sim, q, y), CELL.FLOOR);
  const shoot = (s: number) => { for (let t = 0; t < s; t += 0.1) { Object.assign(ann, { x: x - 3.5, y: y + 0.5, bow: 3, hp: 100 }); run(0.1, { shoot: true, aim: 0 }); } };
  const whole = sim.state.cores[2]; shoot(4);
  expect(sim.state.cores[2]).toBe(whole);
  (sim as any).set(cell(sim, x, y), built(2, "barricade"));
  shoot(4); expect(teamOf(sim.cells[cell(sim, x, y)])).toBe(2);
  shoot(60); expect(sim.cells[cell(sim, x, y)]).toBe(CELL.FLOOR);
});

test("a barricade and a turret stop everybody the same way, whoever built them", () => {
  const { sim, ann, bob, run, open } = match(), at = (x: number, y: number) => cell(sim, x, y);
  open(); run(1);
  const put = (x: number, y: number, c: number) => (sim as any).set(at(x, y), c), clean = () => { for (let y = 8; y < 17; y++) for (let x = 5; x < 14; x++) put(x, y, CELL.FLOOR); sim.state.arrows.clear(); };
  for (const what of ["barricade", "turret"] as const) for (const team of [1, 2]) {
    // On both sides of it, both swing and shoot, and nobody gets hurt.
    const stand = () => { Object.assign(ann, { x: 8.6, y: 12.5, bow: 1, hp: 100, guard: 0, vx: 0 }); Object.assign(bob, { x: 10.4, y: 12.5, bow: 1, hp: 100, guard: 0, vx: 0 }); };
    clean(); put(9, 12, built(team, what)); (sim as any).turrets.clear(); stand();
    run(0.05, { use: true, shoot: true, aim: 0 }, { use: true, shoot: true, aim: Math.PI }); run(0.3);
    expect(Math.min(ann.hp, bob.hp), `${what} of ${team}`).toBeGreaterThanOrEqual(100);
    // And nobody walks through.
    stand(); run(1, { mx: 1 }, { mx: -1 });
    expect(ann.x, `${what} of ${team}`).toBeLessThan(9); expect(bob.x, `${what} of ${team}`).toBeGreaterThan(10);
  }
  // Next to it both can hit, also when its corner only just comes between them.
  for (const team of [1, 2]) {
    clean(); put(9, 12, built(team, "barricade")); run(0.5);
    Object.assign(ann, { x: 8.67, y: 12.8, hp: 100, guard: 0, vx: 0, vy: 0 }); Object.assign(bob, { x: 9.6, y: 13.4, hp: 100, guard: 0, vx: 0, vy: 0 });
    const a = Math.atan2(bob.y - ann.y, bob.x - ann.x);
    run(DT, { use: true, aim: a }, { use: true, aim: a + Math.PI });
    expect([ann.hp < 100, bob.hp < 100], `${team}`).toEqual([true, true]);
  }
});

test("a turret shoots over what its own clan built, and not over that of others", () => {
  for (const team of [1, 2]) {
    const { sim, bob, run, open } = match();
    open(); run(1);
    for (let y = 8; y < 17; y++) for (let x = 5; x < 14; x++) (sim as any).set(cell(sim, x, y), CELL.FLOOR);
    (sim as any).set(cell(sim, 7, 12), built(1, "turret")); (sim as any).turrets.set(cell(sim, 7, 12), 0); (sim as any).set(cell(sim, 8, 12), built(team, "barricade"));
    for (let t = 0; t < 0.6; t += DT) { Object.assign(bob, { x: 11.5, y: 12.5, guard: 0 }); run(DT); }
    expect(bob.hp < sim.rules.health, `${team}`).toBe(team === 1);
  }
});

test("nobody builds where somebody stands, and your own barricade opens quickly", () => {
  const { sim, ann, bob, run, rich, open } = match(), put = (x: number, y: number, c: number) => (sim as any).set(cell(sim, x, y), c);
  open(); rich(); bob.x = 20;
  for (let y = 8; y < 17; y++) for (let x = 5; x < 14; x++) put(x, y, CELL.FLOOR);
  Object.assign(ann, { x: 8.5, y: 12.5 });
  expect((["barricade", "turret", "spikes"] as const).map((k) => sim.whyNot(ann, k, 8.5, 12.5))).toEqual(["taken", "taken", ""]);
  // Whoever only touches it steps aside, wherever they stand.
  for (const x of [8.67, 8.9, 9]) {
    Object.assign(ann, { x, y: 12.5 }); put(9, 12, CELL.FLOOR);
    if (sim.buy("ann", ann, "barricade", 9.5, 12.5)) { run(DT); expect(ann.x).toBeLessThan(8.68); } else expect(x).toBe(9);
  }
  // An enemy who touches it is in the way.
  put(9, 12, CELL.FLOOR); Object.assign(ann, { x: 7.5 }); Object.assign(bob, { x: 10.2, y: 12.5 }); expect(sim.whyNot(ann, "barricade", 9.5, 12.5)).toBe("taken"); bob.x = 20;
  const opens = (c: number) => { put(9, 12, c); Object.assign(ann, { x: 8.6, y: 12.5, pick: 1 }); let t = 0; for (; t < 30 && sim.cells[cell(sim, 9, 12)]; t += DT) run(DT, { use: true, aim: 0 }); return t; };
  expect(opens(built(1, "barricade"))).toBeLessThan(1.2);
  expect(opens(built(2, "barricade"))).toBeGreaterThan(10);
});

test("a blow on somebody who can't be hurt yet is shown as one that bounces off", () => {
  const { sim, fx, ann, bob, run, open } = match();
  const strike = (cmd: Partial<Command>, seconds: number, guard: number) => {
    Object.assign(ann, { x: 5.5, y: 12.5, bow: 1, guard: 0 }); Object.assign(bob, { x: 6.5, y: 12.5, hp: 100, guard, vx: 0, vy: 0 });
    for (let x = 5; x < 9; x++) (sim as any).set(cell(sim, x, 12), CELL.FLOOR);
    fx.length = 0; run(seconds, cmd); run(0.3);
    return [Math.round(bob.hp) < 100, bob.vx !== 0, ...fx.filter((f) => f.k === "hit" || f.k === "block").map((f) => f.k)];
  };
  open(); run(1);
  for (const cmd of [{ shoot: true }, { use: true }]) {
    expect(strike(cmd, DT, 1)).toEqual([false, false, "block"]);
    expect(fx.find((f) => f.k === "block")).toMatchObject({ id: "bob", by: "ann", a: 0 });
    run(1); expect(strike(cmd, DT, 0)).toEqual([true, true, "hit"]); run(1);
  }
  // A hit says how much it did, after the armour.
  expect(fx.find((f) => f.k === "hit")).toMatchObject({ much: goodOf(sim.content, "sword", 1)!.power });
  bob.armour = 3; strike({ shoot: true }, DT, 0); bob.armour = 0;
  expect((fx.find((f) => f.k === "hit") as any).much).toBeCloseTo(goodOf(sim.content, "bow", 1)!.power * (1 - goodOf(sim.content, "armour", 3)!.power)); run(1);
  // The same right after the wall fell, when everybody can walk again.
  sim.state.timer = sim.mode.prepare + sim.rules.wallAfter + 0.1;
  expect(strike({ shoot: true }, DT, 0)).toEqual([false, false, "block"]);
  sim.state.timer = sim.mode.prepare + sim.rules.wallCalm; (sim as any).meta.get("ann").bow = 0; run(DT);
  expect(strike({ shoot: true }, DT, 0)).toEqual([true, true, "hit"]);
});

test("rage hits people harder with a sword, but not with an arrow", () => {
  const { sim, ann, bob, open } = match();
  open(); (sim as any).hitCore(1, 9999, ann.x, ann.y); expect(sim.furious(1)).toBe(true);
  const hit = (arrow: boolean) => { Object.assign(bob, { hp: 100, guard: 0 }); sim.hurt("bob", 10, "ann", 0, 0, arrow); return 100 - bob.hp; };
  expect([hit(false), hit(true)]).toEqual([10 * sim.rules.fury, 10]);
});

test("whoever is knocked out by another clan drops loot, but only after the wall fell", () => {
  const { sim, open } = match();
  const loot = sim.rules.koLoot;
  open(); expect(sim.state.sacks.size).toBe(0);
  sim.hurt("bob", 999, "ann");
  expect([...sim.state.sacks.values()].map((q) => [q.wood, q.stone, q.iron, q.gem])).toEqual([[loot, loot, loot, 0]]);
});

test("whoever breaks a core gives the whole clan an extra life in the last stand, also who was out", () => {
  const { sim, fx, ann, bob, run, open } = match((c) => { c.modes.clans.teams = 3; });
  const cy = sim.addPlayer("cy", "cy"), al = sim.addPlayer("al", "al");
  Object.assign(cy, { inGame: true, team: 3 }); sim.spawn("cy");
  Object.assign(al, { inGame: true, team: 1 }); open();
  (sim as any).hitCore(2, 999, ann.x, ann.y, "ann");
  expect(fx.filter((f) => f.k === "core")).toEqual([{ k: "core", team: 2, by: 1 }]);
  (sim as any).hitCore(1, 999, bob.x, bob.y, "cy");
  Object.assign(al, { alive: false, lives: 0 });
  sim.state.timer = sim.mode.prepare + sim.mode.fight; run(DT * 2);
  // Clan 2 broke nothing, clan 1 lost its core but broke one, and clan 3 kept its core and broke one.
  expect([bob.lives, ann.lives, al.lives, cy.lives]).toEqual([0, 1, 1, 4]);
  run(sim.rules.standBack + 0.1);
  expect([al.alive, al.lives]).toEqual([true, 0]);
});

test("nobody comes back inside something that an enemy built at their core", () => {
  const { sim, ann } = match(), at = { x: ann.x, y: ann.y };
  (sim as any).set(cell(sim, at.x, at.y), built(2, "barricade")); sim.spawn("ann");
  expect(passable(sim.at(ann.x, ann.y))).toBe(true);
  expect(Math.hypot(ann.x - at.x, ann.y - at.y)).toBeLessThan(2);
});

test("a bomb thrown into the rock opens a cave, and leaves what was in there on the floor", () => {
  for (const down of [false, true]) {
    const { sim, ann, run, open } = match(), { w } = sim.cave;
    if (down) open();
    Object.assign(ann, { x: 8.5, y: 5.5, bombs: 1 });
    for (let y = 2; y < 9; y++) for (let x = 7; x < 18; x++) (sim as any).set(y * w + x, x < 10 ? CELL.FLOOR : CELL.DIRT);
    (sim as any).set(cell(sim, 13.5, 5.5), CELL.STONE);
    run(DT, { bomb: true, aim: 0, dist: 5 }); run(2);
    const gone = [10, 11, 12, 13, 14, 15, 16].filter((x) => sim.cells[5 * w + x] === CELL.FLOOR);
    expect([gone, sim.state.sacks.size]).toEqual([[11, 12, 13, 14, 15], 1]);
  }
});

test("a good bot throws as many bombs at a turret as it takes and keeps the rest, and only bombs people with what is left over", () => {
  const { sim, bob, open } = match((c) => { for (const b of Object.values(c.bots)) b.tricks = 1; }), { w } = sim.cave;
  const bot = sim.addPlayer("bo", "bo", true);
  open(); Object.assign(bot, { inGame: true, team: 1, x: 14.5, y: 8.5, bombs: 5 }); Object.assign(bob, { x: 1.5, y: 1.5 });
  for (let y = 3; y < 14; y++) for (let x = 9; x < 21; x++) (sim as any).set(y * w + x, CELL.FLOOR);
  (sim as any).set(8 * w + 19, built(2, "turret")); sim.known[1].set(sim.cells);
  const aims = () => { const spot = bombSpot(sim, bot, sim.known[1]); if (spot) { const id = String(sim.state.bombs.size); sim.state.bombs.set(id, new Bomb().assign({ x: bot.x, y: bot.y, tx: spot.x, ty: spot.y, team: 1, owner: "bo" })); } return !!spot; };
  const enough = Math.ceil(sim.rules.turretHealth / sim.rules.bombDig);
  expect(Array.from({ length: enough + 1 }, aims)).toEqual([...Array(enough).fill(true), false]);
  sim.state.bombs.clear(); (sim as any).set(8 * w + 19, CELL.FLOOR); sim.known[1].set(sim.cells);
  Object.assign(bob, { x: 18.5, y: 8.5, hp: 40, guard: 0 });
  const left = (bombs: number) => { sim.state.bombs.clear(); bot.bombs = bombs; return aims(); };
  expect([left(3), left(2)]).toEqual([true, false]);
});

test("a bot stays where it is when a teammate throws a bomb", () => {
  const { sim } = match(), bot = sim.addPlayer("bo", "bo", true), b = newBrain(rngFrom(1));
  sim.setProfile("bo", { team: 1 }); bot.inGame = true; sim.spawn("bo");
  for (const [team, owner, runs] of [[1, "ann", false], [2, "bob", true], [1, "bo", true]] as const) {
    sim.state.bombs.set("b1", new Bomb().assign({ x: bot.x, y: bot.y, tx: bot.x - 1, ty: bot.y, team, owner })); b.look = 0;
    botThink(sim, "bo", bot, b, DT);
    expect(b.flee !== undefined, owner).toBe(runs);
  }
});

test("a bot walks out of the blast of a bomb", () => {
  const { sim } = match();
  const bot = sim.addPlayer("bo", "bo", true);
  sim.setProfile("bo", { team: 1 });
  bot.inGame = true;
  sim.spawn("bo");
  const { x, y } = bot;
  sim.state.bombs.set("b1", new Bomb().assign({ x, y, tx: x - 1, ty: y, team: 2, owner: "bob" }));
  const move = botThink(sim, "bo", bot, newBrain(rngFrom(1)), DT);
  expect(move.mx).toBeCloseTo(1);
  expect(move.my).toBeCloseTo(0);
});

test("good bots fetch the treasure, put a barricade between themselves and a bow while they dig at a core, and let the others fight first in the last stand", () => {
  const { sim, open } = match((c) => { for (const b of Object.values(c.bots)) b.tricks = 1; c.modes.clans.teams = 3; });
  const bot = sim.addPlayer("bo", "bo", true), b = newBrain(rngFrom(1)), { w } = sim.cave, plan = () => { b.plan = 0; b.want = 0; return botThink(sim, "bo", bot, b, DT); };
  Object.assign(bot, { inGame: true, team: 1 });
  sim.spawn("bo"); open();
  // Next to a treasure.
  const chest = sim.cave.chests[0], near = [chest - 1, chest + 1, chest - w, chest + w].find((i) => sim.known[1][i] === CELL.FLOOR)!;
  for (const [id, p] of sim.state.players) if (id !== "bo") Object.assign(p, sim.cave.cores[p.team]);
  Object.assign(bot, { x: near % w + 0.5, y: Math.floor(near / w) + 0.5 }); plan();
  expect(sim.known[1][b.path.at(-1)!]).toBe(CELL.CHEST);
  // Next to their core, with somebody around.
  const theirs = sim.cave.cores[2], front = sim.cave.spot(2, 5.5, sim.cave.mid + 0.5);
  sim.state.piles.fill(20); for (const i of sim.cave.chests) sim.known[1][i] = CELL.FLOOR;
  const archer = sim.cave.spot(2, 9.5, sim.cave.mid + 0.5); Object.assign(sim.state.players.get("bob")!, archer, { bow: 1 });
  Object.assign(bot, front, { hp: 60 }); b.ordered = 99; const { act, aim } = plan();
  expect([KINDS[act - 1], Math.hypot(theirs.x - bot.x, theirs.y - bot.y) < 3.2]).toEqual(["barricade", true]);
  expect(Math.cos(aim) * (archer.x - bot.x)).toBeGreaterThan(0); bot.hp = 120;
  // With two other clans in the last stand they wait, and with one they don't.
  const cy = sim.addPlayer("cy", "cy");
  Object.assign(cy, { inGame: true, team: 3 }); sim.spawn("cy");
  sim.state.cores.fill(0); sim.state.safe = 0.9; sim.state.piles.fill(0); sim.state.timer = sim.mode.prepare + sim.mode.fight + 1;
  Object.assign(bot, { x: w / 2, y: sim.cave.h / 2 }); plan();
  expect(b.hold).toBe(true);
  cy.alive = false; plan();
  expect(b.hold).toBe(false);
});
test("bots dig, forge, build and finish whole matches on every difficulty", () => {
  for (const [i, level] of ["easy", "medium", "hard"].entries()) {
    const sim = new BreachSim({ rng: rngFrom(i + 5) });
    sim.setBots(6); sim.setBotLevel(level); sim.setMode("quick"); sim.toLobby(); sim.startMatch();
    let gear = 0, buildings = 0;
    for (let t = 0; t < 400 && sim.state.phase !== "results"; t += DT) {
      sim.tick(DT);
      if (!gear && sim.state.open) { gear = [...sim.state.players.values()].reduce((n, p) => n + GEAR.reduce((m, g) => m + p[g], 0), 0); buildings = sim.cells.filter((c) => teamOf(c) && (c & 15) < 3).length; }
      for (const p of sim.state.players.values()) if (p.alive && !(Number.isFinite(p.x) && passable(sim.at(p.x, p.y)))) throw new Error(`${p.name} is inside a rock at ${p.x}, ${p.y}`);
    }
    expect(sim.state.phase, level).toBe("results");
    expect(gear, level).toBeGreaterThan(6 * 2 + 4);
    expect(buildings, level).toBeGreaterThanOrEqual(0);
  }
}, 60000);

test("a clan whose core breaks comes back at once, a few times more, and no more after that", () => {
  const { sim, ann, bob, run, open } = match();
  open();
  sim.hurt("bob", 999, "ann"); ann.hp = 40; expect(bob.alive).toBe(false);
  (sim as any).hitCore(2, 9999, bob.x, bob.y);
  expect([bob.alive, bob.hp, ann.hp, sim.furious(2), sim.furious(1), sim.state.cores[2]]).toEqual([true, sim.rules.health, 40, true, false, 0]);
  for (let n = sim.rules.lastLives; n > 0; n--) { bob.guard = 0; sim.hurt("bob", 9999, "ann"); run(sim.rules.respawn + 0.1); expect([bob.alive, bob.lives]).toEqual([true, n - 1]); }
  bob.guard = 0; sim.hurt("bob", 9999, "ann"); run(DT * 2);
  expect([ann.alive, bob.alive]).toEqual([true, false]);
});

test("while the wall falls everybody stands still, nobody is hurt, and whoever is close is thrown back", () => {
  const { sim, ann, bob, run } = match(), w = sim.cave.w, y = 12.5;
  for (let x = 14; x < w - 14; x++) if (sim.cells[cell(sim, x, 12)] !== CELL.WALL) (sim as any).set(cell(sim, x, 12), CELL.FLOOR);
  ann.x = w / 2 - 1.5; bob.x = w / 2 + 8.5; ann.y = bob.y = y;
  sim.state.timer = sim.mode.prepare - sim.rules.wallBefore + 0.01;
  run(sim.rules.wallBefore - 0.1, {}, { mx: -1, use: true, aim: Math.PI });
  expect([sim.state.open, bob.x, bob.swings]).toEqual([false, w / 2 + 8.5, 0]);
  run(0.6, {}, { mx: -1 });
  expect(sim.state.open).toBe(true);
  expect(ann.x).toBeLessThan(w / 2 - 2.5);
  expect(bob.x).toBe(w / 2 + 8.5);
  sim.hurt("ann", 50, "bob"); expect(ann.hp).toBe(sim.rules.health);
  run(sim.rules.wallCalm, {}, { mx: -1 });
  sim.hurt("ann", 50, "bob"); expect(ann.hp).toBe(sim.rules.health - 50);
  expect(bob.x).toBeLessThan(w / 2 + 8);
});

test("nobody can stand in an enemy, but you can walk past your own clan", () => {
  const { sim, ann, bob, run, open } = match();
  open(); for (let x = 4; x < 9; x++) (sim as any).set(cell(sim, x, 12), CELL.FLOOR);
  Object.assign(ann, { x: 5.2, y: 12.5 }); Object.assign(bob, { x: 7.4, y: 12.5 });
  run(1.5, { mx: 1 });
  expect(Math.hypot(ann.x - bob.x, ann.y - bob.y)).toBeGreaterThan(sim.rules.bodyWidth - 0.1);
  bob.team = 1; Object.assign(ann, { x: 5.2, y: 12.5 }); Object.assign(bob, { x: 6.6, y: 12.5 });
  run(1, { mx: 1 });
  expect(ann.x).toBeGreaterThan(bob.x);
});

test("a third of a core is worth health and loot, and says so", () => {
  const { sim, fx, ann, open } = match();
  open(); ann.hp = 40; Object.assign(ann, { x: 40.5, y: 12.5 });
  (sim as any).hitCore(2, sim.rules.coreHealth / 3 + 0.1, ann.x + 1, ann.y, "ann");
  expect(fx.filter((f) => f.k === "crack")).toEqual([{ k: "crack", team: 2, left: 2, by: 1 }]);
  expect([ann.hp, sim.state.sacks.size]).toEqual([40 + sim.rules.crackHeal, 1]);
});

test("whoever comes back in the last stand stands in what is left of the cave", () => {
  const { sim, bob, run, open } = match();
  open();
  sim.state.timer = sim.mode.prepare + sim.mode.fight + sim.mode.collapse * 0.5; run(DT * 2);
  sim.hurt("bob", 9999, "ann"); run(sim.rules.standBack + 0.1);
  expect(bob.alive).toBe(true);
  expect(Math.abs(bob.x - sim.cave.w / 2)).toBeLessThan(sim.state.safe * sim.cave.w / 2 + 0.01);
});

test("how to play is complete", () => {
  const { sim } = match();
  expect(JSON.stringify(rulesOf(sim.content, sim.state))).not.toMatch(/undefined|NaN/);
});

test("a clan of twelve has a place for everybody", () => {
  const sim = new BreachSim({ rng: rngFrom(2) });
  sim.setBots(0); sim.toLobby();
  for (let i = 0; i < 12; i++) { sim.addPlayer(`p${i}`, `P${i}`); sim.setProfile(`p${i}`, { team: 1 }); }
  sim.startMatch();
  const all = [...sim.state.players.values()];
  for (const [i, p] of all.entries()) {
    expect(sim.at(p.x, p.y)).toBe(CELL.FLOOR);
    for (const q of all.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(0.8);
  }
});

test("whoever comes back in the same round still has their gear, and in the next one starts again", () => {
  const { sim, ann } = match();
  Object.assign(ann, { pick: 3, bow: 2, bombs: 5, gem: 4 });
  sim.removePlayer("ann");
  expect(sim.addPlayer("ann", "ann")).toMatchObject({ pick: 3, bow: 2, bombs: 5, gem: 4 });
  sim.removePlayer("ann");
  sim.startMatch();
  expect(sim.addPlayer("ann", "ann")).toMatchObject({ pick: 1, bow: 0, gem: 0 });
});

test("a shot gets as far as the first thing that stops it", () => {
  const wall = (x: number) => x >= 5;
  expect(freeWay(1, 1, 0, 9, wall)).toBeCloseTo(4, 0);
  expect(freeWay(1, 1, 0, 3, wall)).toBe(3);
  expect(freeWay(1, 1, Math.PI, 9, wall)).toBe(9);
});

test("only knocked out players can send a ghost, and never through the wall", () => {
  const { sim, ann, bob, fx, run, open } = match();
  const boo = { act: SPIRIT + bob.color };
  const sent = () => fx.filter((f) => f.k === "spirit");
  run(DT, boo); run(DT);
  expect(sent()).toHaveLength(0);
  sim.hurt("ann", 500, "bob");
  run(DT, boo); run(DT);
  expect(sent()).toHaveLength(0);
  open();
  run(DT, boo); run(DT); run(DT, boo);
  expect(sent()).toMatchObject([{ k: "spirit", id: "ann", to: "bob", cheer: false }]);
  expect([bob.hp, bob.kos, ann.alive]).toEqual([sim.rules.health, 1, false]);
  run(3.1); run(DT, boo);
  expect(sent()).toHaveLength(2);
  run(5); run(DT, boo);
  expect(ann.alive).toBe(true);
  expect(sent()).toHaveLength(2);
});

test("a cheer reaches only the sender's clan before the wall falls", () => {
  const { sim, ann, bob, told, run, fx } = match();
  bob.team = ann.team;
  sim.hurt("ann", 500, "");
  run(DT, { act: SPIRIT + bob.color });
  const cheers = told.filter(([, type, data]) => type === "fx" && data[0].k === "spirit");
  expect(cheers.map(([id]) => id)).toEqual(["ann", "bob"]);
  expect(cheers[0][2][0]).toMatchObject({ k: "spirit", id: "ann", to: "bob", cheer: true });
  expect(fx.some((f) => f.k === "spirit")).toBe(false);
});

test("a vanished target does not waste the ghost of a player whose core is gone", () => {
  const { sim, fx, bob, open } = match();
  open();
  sim.hurt("ann", 500, "bob");
  sim.state.cores[1] = 0;
  sim.apply("ann", { ...IDLE, act: SPIRIT + 11 }, DT);
  sim.apply("ann", { ...IDLE, act: SPIRIT + bob.color }, DT);
  expect(fx.filter((f) => f.k === "spirit")).toMatchObject([{ id: "ann", to: "bob", cheer: false }]);
  expect(sim.active(sim.state.players.get("ann")!)).toBe(false);
});

test("a knocked out bot sends just one ghost while it waits", () => {
  const { sim, fx, open, run } = match();
  sim.setBots(1);
  open();
  const id = [...sim.state.players].find(([, p]) => p.bot)![0];
  sim.state.players.get(id)!.guard = 0; sim.hurt(id, 500, "ann");
  run(6);
  expect(fx.filter((f) => f.k === "spirit" && f.id === id)).toHaveLength(1);
});

test("whoever comes back can't be hurt for a moment, until they strike themselves", () => {
  const { sim, bob, run, open } = match();
  open();
  sim.hurt("bob", 999, "ann"); run(sim.rules.respawn + 0.05);
  sim.hurt("bob", 50, "ann");
  expect([bob.alive, bob.hp]).toEqual([true, sim.rules.health]);
  run(DT, {}, { use: true }); sim.hurt("bob", 50, "ann");
  expect(bob.hp).toBe(sim.rules.health - 50);
  sim.hurt("bob", 999, "ann"); run(sim.rules.respawn + sim.rules.guard + 0.1); sim.hurt("bob", 50, "ann");
  expect(bob.hp).toBe(sim.rules.health - 50);
});

test("the forge swaps what you have most of for what you miss, but never for gems", () => {
  expect(pay([20, 0, 0, 0], [6, 3, 0, 0], 3)).toEqual([15, 0, 0, 0]);
  expect(pay([20, 0, 0, 0], [6, 5, 0, 0], 3)).toBeNull();
  expect(pay([20, 1, 9, 0], [6, 3, 0, 0], 3)).toEqual([12, 1, 0, 0]);
  expect(pay([99, 99, 99, 1], [0, 0, 0, 2], 3)).toBeNull();
  expect(pay([20, 0, 0, 0], [6, 3, 0, 0], 0)).toBeNull();
  expect(pay([9, 9, 9, 9], [1, 2, 3, 4], 3)).toEqual([1, 2, 3, 4]);
});

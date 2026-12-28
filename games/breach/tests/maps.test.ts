import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { CELL, buildCave, built, isBuilt, passable, teamOf, type Cave } from "../cave.ts";
import { crack, lode, schedule } from "../events.ts";
import { defaultContent } from "../library.ts";
import { IDLE, pileAt, type Command, type Fx } from "../schema.ts";
import { BreachSim } from "../sim.ts";
import { MATERIALS } from "../spec.ts";

const DT = 1 / 60, LEVELS = Object.entries(defaultContent().levels);
/** A cell without its clan, so that the land of clans can be compared. */
const plain = (c: number) => (teamOf(c) && c !== CELL.UNKNOWN ? 16 + (c & 15) : c);
const each = (cave: Cave, f: (x: number, y: number) => void) => { for (let y = 1; y < cave.lh; y++) for (let x = 1; x < cave.lw; x++) if (cave.index(1, x, y) >= 0) f(x, y); };
/** Every place somebody can get to from here without touching a hazard, by walking and digging. */
function reach(cells: Uint8Array, w: number, start: number, ok: (c: number) => boolean): Set<number> {
  const seen = new Set([start]);
  for (const i of seen) for (const j of [i - 1, i + 1, i - w, i + w]) if (!seen.has(j) && ok(cells[j])) seen.add(j);
  return seen;
}
const diggable = (c: number) => c !== CELL.BEDROCK && c !== CELL.WALL && c !== CELL.HAZARD && !isBuilt(c, "core") && !isBuilt(c, "forge");
function match(level: string, change: (c: ReturnType<typeof defaultContent>) => void = () => {}, seed = 4) {
  const content = defaultContent(), told: [string, string, any][] = [];
  content.modes.clans.countdown = 0;
  change(content);
  const sim = new BreachSim({ content, rng: rngFrom(seed), tell: (...m) => told.push(m) });
  sim.setLevel(level); sim.toLobby();
  for (let t = 1; t <= sim.teams; t++) { sim.addPlayer(`p${t}`, `p${t}`); sim.setProfile(`p${t}`, { team: t }); }
  sim.startMatch();
  const s = sim.state, ann = s.players.get("p1")!, bob = s.players.get("p2")!;
  const run = (secs: number, a: Partial<Command> = {}, b: Partial<Command> = {}) => { for (let t = 0; t < secs - 1e-9; t += DT) { sim.apply("p1", { ...IDLE, ...a }, DT); sim.apply("p2", { ...IDLE, ...b }, DT); sim.tick(DT); } };
  const set = (x: number, y: number, c: number) => (sim as any).set(Math.floor(y) * sim.cave.w + Math.floor(x), c);
  const news = (id: string) => told.filter(([to, type]) => to === id && type === "fx").flatMap(([, , list]) => list as Fx[]);
  return { sim, s, ann, bob, run, set, told, news };
}

test("on every level all clans get the same land", () => {
  for (const [id, level] of LEVELS) for (const teams of [2, 3, 4]) for (let seed = 1; seed <= 12; seed++) {
    const cave = buildCave(level, rngFrom(seed), teams);
    each(cave, (x, y) => { for (let t = 2; t <= teams; t++) if (plain(cave.cells[cave.index(t, x, y)]) !== plain(cave.cells[cave.index(1, x, y)])) throw new Error(`${id} ${teams} ${seed}: ${x}, ${y} of clan ${t}`); });
    for (const k of [CELL.STONE, CELL.WOOD, CELL.IRON, CELL.GEM]) expect(cave.cells.filter((c, i) => c === k && cave.land[i] === 1).length, `${id} ${teams} ${seed}`).toBeGreaterThan(2);
  }
});

test("a level looks like its name", () => {
  const part = (id: string, c: number, teams = 2) => { const { cells, land } = buildCave(defaultContent().levels[id], rngFrom(3), teams), own = cells.filter((_, i) => land[i] === 1); return own.filter((k) => k === c).length / own.length; };
  for (const teams of [2, 4]) {
    expect(part("mountain", CELL.HAZARD, teams)).toBe(0);
    expect(part("lava", CELL.HAZARD, teams)).toBeGreaterThan(0.05);
    for (const id of ["cavern", "honeycomb"]) expect(part(id, CELL.FLOOR, teams)).toBeGreaterThan(part("mountain", CELL.FLOOR, teams) + 0.15);
  }
});

test("nobody is locked in by a hazard or starts close to one", () => {
  for (const [id, level] of LEVELS) for (const teams of [2, 3, 4]) for (let seed = 1; seed <= 25; seed++) {
    const cave = buildCave(level, rngFrom(seed), teams), { cells, land, w, spot, mid, wall } = cave, home = (t: number) => { const s = spot(t, 5.5, mid + 0.5); return Math.floor(s.y) * w + Math.floor(s.x); };
    const own = reach(cells, w, home(1), diggable);
    cells.forEach((c, i) => { if (land[i] === 1 && diggable(c) && !own.has(i)) throw new Error(`${id} ${teams} ${seed}: no way to ${i % w}, ${Math.floor(i / w)}`); });
    for (let t = 1; t <= teams; t++) for (let y = mid - 3; y <= mid + 3; y++) for (let x = 1; x <= 9; x++) expect(cells[cave.index(t, x, y)]).not.toBe(CELL.HAZARD);
    // After the walls fell, there is a dry way from every core to every other.
    const later = cells.slice();
    for (const i of wall) later[i] = CELL.FLOOR;
    const all = reach(later, w, home(1), diggable);
    for (let t = 2; t <= teams; t++) expect(all.has(home(t)), `${id} ${teams} ${seed}`).toBe(true);
    expect(later[Math.floor(cave.h / 2) * w + Math.floor(w / 2)]).not.toBe(CELL.HAZARD);
  }
});

test("a hazard slows and hurts whoever wades through it, and a dash takes you over", () => {
  const { sim, ann, run, set } = match("mountain"), row = 12.5;
  const lay = () => { for (let x = 6; x < 18; x++) for (const y of [11, 12, 13]) set(x, y, x === 8 || x === 9 ? CELL.HAZARD : CELL.FLOOR); Object.assign(ann, { x: 7.6, y: row, hp: 100, alive: true, vx: 0, vy: 0, mx: 0, my: 0, dashCd: 0, dashT: 0 }); };
  lay(); run(1.2, { mx: 1 });
  expect(ann.x).toBeGreaterThan(10);
  expect(ann.hp).toBeGreaterThan(40);
  expect(ann.hp).toBeLessThan(80);
  lay(); run(DT, { mx: 1, dash: true }); run(0.4, { mx: 1 });
  expect(ann.x).toBeGreaterThan(10);
  expect(ann.hp).toBeGreaterThan(95);
  // Standing in it is the end.
  lay(); ann.x = 9; run(100 / sim.rules.hazardDamage + 0.1);
  expect([ann.alive, ann.falls]).toEqual([false, 1]);
});

test("a barricade over a hazard is a bridge for everybody, until a bomb hits it", () => {
  const { sim, s, ann, bob, run, set } = match("mountain");
  MATERIALS.forEach((_, m) => { s.piles[pileAt(1, m)] = 100; });
  Object.assign(ann, { x: 6.5, y: 12.5 });
  set(8, 12, CELL.HAZARD); set(7, 12, CELL.FLOOR);
  expect(sim.buy("p1", ann, "spikes", 8.5, 12.5)).toBe(false);
  expect(sim.buy("p1", ann, "barricade", 8.5, 12.5)).toBe(true);
  const at = 12 * sim.cave.w + 8, bridge = built(1, "bridge");
  expect(sim.cells[at]).toBe(bridge);
  expect([passable(bridge, 1), passable(bridge, 2)]).toEqual([true, true]);
  Object.assign(ann, { x: 8.5 }); run(1);
  expect(ann.hp).toBe(sim.rules.health);
  // A sword or pickaxe leaves it alone.
  s.timer = sim.mode.prepare; run(DT * 2); s.timer = sim.mode.prepare + sim.rules.wallCalm;
  Object.assign(ann, { x: 4.5, y: 14.5 }); Object.assign(bob, { x: 7.5, y: 12.5 });
  run(1, {}, { use: true, aim: 0 });
  expect(sim.cells[at]).toBe(bridge);
  bob.bombs = 1; run(DT, {}, { bomb: true, aim: 0, dist: 1 }); run(2);
  expect(sim.cells[at]).toBe(CELL.HAZARD);
});

test("arrows and bombs go over a hazard, and whoever pushes you in gets the knockout", () => {
  const { sim, s, ann, bob, run, set } = match("mountain");
  s.timer = sim.mode.prepare; run(DT * 2); s.timer = sim.mode.prepare + sim.rules.wallCalm;
  for (let x = 5; x < 16; x++) for (const y of [11, 12, 13]) set(x, y, x > 7 && x < 12 ? CELL.HAZARD : CELL.FLOOR);
  Object.assign(ann, { x: 7.5, y: 12.5, bow: 1, bombs: 1 }); Object.assign(bob, { x: 12.5, y: 12.5 });
  run(0.6, { shoot: true, aim: 0 });
  expect(bob.hp).toBeLessThan(sim.rules.health);
  run(DT, { bomb: true, aim: 0, dist: 3 }); run(2);
  expect(sim.at(10.5, 12.5)).toBe(CELL.HAZARD);
  Object.assign(bob, { x: 9.5, y: 12.5, hp: 20, vx: 0, vy: 0 });
  sim.hurt("p2", 1, "p1", 1, 0);
  run(1);
  expect([bob.alive, ann.kos]).toEqual([false, 1]);
});

test("events come at another moment every round, in time to use them, and can be turned off", () => {
  const at = new Set<string>();
  for (let seed = 1; seed <= 40; seed++) for (const prepare of [90, 180]) {
    const list = schedule("both", prepare, rngFrom(seed));
    expect(list.map((h) => h.what).sort()).toEqual(prepare === 90 ? ["quake", "vein"] : ["quake", "quake", "vein", "vein"]);
    for (const [i, h] of list.entries()) { expect(h.at).toBeGreaterThan(i ? list[i - 1].at : prepare * 0.15); expect(h.at).toBeLessThan(prepare * 0.85); }
    at.add(list[0].at.toFixed(1));
  }
  expect(at.size).toBeGreaterThan(40);
  expect(schedule("off", 180, rngFrom(1))).toEqual([]);
  expect(schedule("vein", 180, rngFrom(1)).every((h) => h.what === "vein")).toBe(true);
});

test("an event is the same for every clan, and opens or breaks nothing it should not", () => {
  for (const [id, level] of LEVELS) for (const teams of [2, 3, 4]) for (let seed = 1; seed <= 12; seed++) {
    const cave = buildCave(level, rngFrom(seed), teams), tunnels = crack(cave, rngFrom(seed)), vein = lode(cave, cave.cells, rngFrom(seed)), why = `${id} ${teams} ${seed}`;
    expect(vein.length, why).toBe(4);
    for (const [x, y] of [...tunnels, ...vein]) for (let t = 1; t <= teams; t++) expect(cave.land[cave.index(t, x, y)], why).toBe(t);
    for (const [x, y] of vein) for (let t = 1; t <= teams; t++) expect([CELL.DIRT, CELL.STONE, CELL.WOOD], why).toContain(cave.cells[cave.index(t, x, y)]);
  }
  for (const [id] of LEVELS) for (const teams of [2, 4]) for (let seed = 1; seed <= 4; seed++) {
    const { sim, run, news, ann } = match(id, (c) => { c.modes.clans.teams = teams; }, seed), { cave } = sim, dug = cave.index(1, 14, 8), before = sim.cells.slice();
    // One clan already dug and built somewhere. That stays.
    const wall = cave.index(1, 9, cave.mid);
    (sim as any).set(wall, built(1, "barricade")); before[wall] = built(1, "barricade"); (sim as any).set(dug, CELL.FLOOR); before[dug] = CELL.FLOOR;
    sim.state.timer = sim.mode.prepare * 0.82; run(DT * 2);
    let opened = 0, gems = 0;
    sim.cells.forEach((c, i) => {
      if (c === before[i]) return;
      expect([CELL.DIRT, CELL.STONE, CELL.WOOD]).toContain(before[i]);
      expect([CELL.FLOOR, CELL.GEM]).toContain(c);
      expect(cave.land[i]).toBeGreaterThan(0);
      if (c === CELL.FLOOR) opened++; else gems++;
    });
    expect(opened, `${id} ${teams} ${seed}`).toBeGreaterThan(4 * teams);
    expect(gems).toBeGreaterThanOrEqual(4 * teams);
    each(cave, (x, y) => { const own = cave.index(1, x, y), other = cave.index(2, x, y); if (own !== dug && own !== wall) expect(plain(sim.cells[own]), `${id} ${teams} ${seed}: ${x}, ${y}`).toBe(plain(sim.cells[other])); });
    // Everybody hears about it, but only about their own land.
    for (let t = 1; t <= teams; t++) {
      const list = news(`p${t}`), places = list.flatMap((f) => (f.k === "quake" ? f.at : f.k === "vein" ? [f.i] : []));
      expect(list.filter((f) => f.k === "quake").length).toBe(2);
      expect(list.filter((f) => f.k === "vein").length).toBe(2);
      expect(places.every((i) => cave.land[i] === t)).toBe(true);
      expect(sim.known[t].every((c, i) => !cave.land[i] || cave.land[i] === t || c === CELL.UNKNOWN)).toBe(true);
      for (const i of sim.bare) if (cave.land[i] === t && sim.cells[i] === CELL.GEM) expect(sim.known[t][i]).toBe(CELL.GEM);
    }
    expect(passable(sim.at(ann.x, ann.y), 1)).toBe(true);
  }
});

test("bots cope with every level, and lava is not what beats them", () => {
  let falls = 0, burnt = 0;
  for (const [id] of LEVELS) for (const teams of [2, 3, 4]) {
    const content = defaultContent();
    content.modes.quick.teams = teams;
    const sim = new BreachSim({ content, rng: rngFrom(teams) }), hurt = sim.hurt.bind(sim);
    sim.hurt = (who, damage, by, kx, ky) => { const p = sim.state.players.get(who)!, was = p.alive, hot = damage === 1 && sim.at(p.x, p.y) === CELL.HAZARD; hurt(who, damage, by, kx, ky); if (was && !p.alive) { falls++; if (hot) burnt++; } };
    sim.setBots(8); sim.setMode("quick"); sim.setLevel(id); sim.toLobby(); sim.startMatch();
    for (let t = 0; t < 300 && sim.state.phase !== "results"; t += DT) {
      sim.tick(DT);
      for (const p of sim.state.players.values()) if (p.alive && !passable(sim.at(p.x, p.y), p.team)) throw new Error(`${p.name} is inside a rock at ${p.x}, ${p.y} on ${id}`);
    }
    expect(sim.state.phase, `${id} ${teams}`).toBe("results");
    expect([...sim.state.players.values()].reduce((n, p) => n + p.kos, 0), `${id} ${teams}`).toBeGreaterThan(3);
  }
  expect(burnt / falls).toBeLessThan(0.15);
}, 90000);

test("twelve people start apart from each other, on dry ground, and all live", () => {
  for (const mode of Object.keys(defaultContent().modes)) for (const [id] of LEVELS) for (const teams of [2, 3, 4]) {
    const content = defaultContent();
    Object.assign(content.modes[mode], { teams, countdown: 0 });
    const sim = new BreachSim({ content, rng: rngFrom(teams) }), why = `${mode} ${id} ${teams}`;
    sim.setMode(mode); sim.setLevel(id); sim.toLobby();
    for (let n = 0; n < 12; n++) sim.addPlayer(`p${n}`, `p${n}`);
    sim.startMatch(); sim.tick(DT);
    const all = [...sim.state.players.values()];
    for (const [n, p] of all.entries()) {
      expect([p.alive, p.hp, sim.at(p.x, p.y)], why).toEqual([true, sim.rules.health, CELL.FLOOR]);
      for (const o of all.slice(n + 1)) expect(Math.hypot(p.x - o.x, p.y - o.y), why).toBeGreaterThanOrEqual(0.8);
    }
  }
});

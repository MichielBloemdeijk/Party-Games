import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { MatchResult } from "../../../core/shared/result.ts";
import { TRICKS, playMatch } from "../arena.ts";
import { TRAILER } from "../country.ts";
import { dockAt, gradeOf, stepRig, tame, type DriveWorld, type Rig } from "../drive.ts";
import { defaultContent } from "../library.ts";
import { deliveryPay, IDLE, NOSE, type Command } from "../schema.ts";
import { TruckSim } from "../sim.ts";
import { driver } from "./driver.ts";
import { C, content, DT, game, onMain, rig } from "./game.ts";

const world: DriveWorld = { rules: content.world.main, country: C, frozen: false, loads: content.loads, gear: content.gear, grip: 1, wind: 0, rope: 0 };
const drive = (p: Rig, seconds: number, input: Partial<Command> | ((t: number) => Partial<Command>), w = world, each?: () => void) => { for (let t = 0; t < seconds - 1e-9; t += DT) { stepRig(p, { ...IDLE, ...(typeof input === "function" ? input(t) : input) }, w, DT); each?.(); } return p; };

// ---------------------------------------------------------------- driving

test("a truck answers at once, is heavy, and gets going in a few seconds", () => {
  const p = onMain();
  drive(p, 0.1, { gas: 1 });
  expect(p.v).toBeGreaterThan(0.8);
  drive(p, 3.4, { gas: 1 });
  expect(p.v).toBeGreaterThan(18);
  // The wheel turns the truck within a tenth of a second.
  const dir = p.dir;
  drive(p, 0.12, { gas: 1, steer: 1 });
  expect(p.dir - dir).toBeGreaterThan(0.01);
  expect(p.yaw).toBeGreaterThan(0.2);
  const v = p.v, q = drive(onMain({ v }), 0.8, { gas: -1 });
  expect(q.v).toBeLessThan(v - 9);
  // With a load everything is slower.
  expect(drive(onMain({ tow: "wheel" }), 2, { gas: 1 }).v).toBeLessThan(drive(onMain(), 2, { gas: 1 }).v - 3);
});

test("whatever you do with the wheel, a trailer never folds too far", () => {
  const rng = rngFrom(3);
  for (const tow of Object.keys(content.loads)) for (let n = 0; n < 6; n++) {
    let steer = 0, gas = 1, most = 0;
    const p = onMain({ tow });
    drive(p, 25, (t) => { if (Math.floor(t * 60) % 40 === 0) { steer = Math.round(rng() * 2 - 1); gas = rng() < 0.6 ? 1 : -1; } return { steer, gas }; }, world, () => { most = Math.max(most, Math.abs(tame(p.dir - p.tail))); });
    expect(most, tow).toBeLessThanOrEqual(content.world.main.fold + 0.02);
    for (const v of [p.x, p.y, p.v, p.dir, p.tail, p.sway]) expect(Number.isFinite(v), tow).toBe(true);
  }
});

test("a trailer follows, and comes in line again when you drive straight on", () => {
  const p = onMain({ tow: "crate" in content.loads ? "crate" : "rockets", v: 9 });
  drive(p, 1, { gas: 0.3, steer: 1 });
  expect(Math.abs(tame(p.dir - p.tail))).toBeGreaterThan(0.15);
  drive(p, 2.5, { gas: 1 });
  expect(Math.abs(tame(p.dir - p.tail))).toBeLessThan(0.06);
});

test("backwards, right is where the tail goes on the screen", () => {
  for (const steer of [1, -1]) {
    // Not in front of a bay, so nothing helps.
    const p = onMain({ tow: "rockets" }), a = p.tail, tail = () => ({ x: p.x - Math.cos(p.tail) * TRAILER.back, y: p.y - Math.sin(p.tail) * TRAILER.back }), from = tail();
    drive(p, 2.2, { gas: -1, steer });
    const to = tail(), right = (to.y - from.y) * Math.cos(a) - (to.x - from.x) * Math.sin(a);
    expect(right * steer).toBeGreaterThan(1.5);
  }
});

test("somebody with a keyboard who follows the arrows parks in every yard, from every side", () => {
  const grades: number[] = [];
  for (const d of C.depots) for (const from of C.depots) {
    if (from === d) continue;
    let { x, y } = C.nodes[from.node], dir = 0;
    for (let i = 0; i < 400; i++) { const g = C.guide(x, y, dir, d.n, 12); x = g.x; y = g.y; dir = Math.atan2(g.dy, g.dx); if (g.left < 110) break; }
    const p = rig({ x, y, dir, tail: dir, v: 12, tow: "giraffe" }), hands = driver(C, d.n);
    let grade = -1;
    for (let t = 0; t < 60 * 40 && grade < 0; t++) { stepRig(p, hands(p), world, DT); const at = dockAt(p, C); if (at && at.depot === d.n && at.deep < 0.75 && Math.abs(at.side) < 3.3) grade = gradeOf(at); }
    expect(grade, `${d.name} from ${from.name}`).toBeGreaterThanOrEqual(0);
    grades.push(grade);
  }
  const middle = grades.sort((a, b) => a - b)[grades.length >> 1];
  expect(middle).toBeGreaterThan(70);
});

test("a straight parking is worth more than a crooked one", () => {
  const at = { depot: 0, n: 0, deep: 0.5, side: 0, turn: 0 };
  expect(gradeOf(at)).toBe(100);
  expect(gradeOf({ ...at, side: 0.3 })).toBeGreaterThan(85);
  expect(gradeOf({ ...at, side: 1.2 })).toBeLessThan(60);
  expect(gradeOf({ ...at, turn: 0.2 })).toBeLessThan(65);
  expect(gradeOf({ ...at, side: 1 })).toBe(gradeOf({ ...at, side: -1 }));
});

// ---------------------------------------------------------------- the country

test("every yard can be reached from everywhere, and no road goes through a building", () => {
  expect(C.depots.length).toBe(7);
  for (const a of C.depots) for (const b of C.depots) expect(C.between(a.n, b.n), `${a.name} to ${b.name}`).toBeLessThan(a === b ? 1 : 1900);
  for (const r of C.roads) for (const q of r.pts) for (const b of C.boxesAt(q.x, q.y)) {
    const c = Math.cos(b.a), s = Math.sin(b.a), u = (q.x - b.x) * c + (q.y - b.y) * s, v = (q.y - b.y) * c - (q.x - b.x) * s;
    expect(Math.abs(u) > b.hx + 2 || Math.abs(v) > b.hy + 2, `${b.kind} at ${b.x.toFixed()} ${b.y.toFixed()}`).toBe(true);
  }
  // Roads for trucks, not for goats.
  for (const r of C.roads) for (let i = 1; i < r.pts.length; i++) { const p = r.pts[i - 1], q = r.pts[i]; expect(Math.abs(q.h - p.h) / Math.hypot(q.x - p.x, q.y - p.y)).toBeLessThan(0.25); }
});

// ---------------------------------------------------------------- jobs

test("everybody starts with a load in reach, and nobody on top of somebody else", () => {
  for (const n of [1, 2, 7, 12]) {
    const g = game(n);
    g.run(0.1);
    const all = [...g.s.players.values()];
    for (const p of all) expect(p.can).toBe("hitch");
    all.forEach((p, i) => all.slice(i + 1).forEach((q) => expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(5)));
  }
});

test("hitch, and back it into a bay: that pays", () => {
  const g = game(1);
  g.run(0.1);
  g.run(0.05, () => ({ hook: true }));
  const p = g.p(0), t = g.s.trailers.get(p.trailer)!, d = C.depots[t.to], k = d.docks[1], at = C.out(d, -23 + TRAILER.back + 7, (k.y - d.y) * Math.cos(d.a) - (k.x - d.x) * Math.sin(d.a));
  expect(t.by).toBe("p0");
  expect(g.saw("hitch").length).toBe(1);
  g.run(1);
  Object.assign(p, { x: at.x, y: at.y, dir: k.a, tail: k.a, v: 0, yaw: 0, tw: 0, ox: 0, oy: 0 });
  g.run(3, () => ({ gas: -1 }));
  expect(p.trailer).toBe("");
  expect(p.loads).toBe(1);
  expect(p.perfects).toBe(1);
  expect(p.kos).toBe(Math.round(t.pay * t.left * content.world.main.flawless * (t.kind === "giraffe" ? content.world.main.asleep : 1)));
});

test("a load can be stolen, but not right after somebody hitched it", () => {
  const g = game(2);
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" }));
  g.run(1);
  const [p, q] = [g.p(0), g.p(1)], load = p.trailer;
  const beside = () => { g.put(0, { v: 0 }); const c = Math.cos(p.dir), s = Math.sin(p.dir); Object.assign(q, { x: p.x - s * 4, y: p.y + c * 4, dir: p.dir, tail: p.dir, v: 0, trailer: "", tow: "" }); };
  p.safe = 3; beside(); g.run(0.1);
  expect(q.can).not.toBe("steal");
  p.safe = 0; beside(); g.run(0.1);
  expect(q.can).toBe("steal");
  g.run(0.05, (id) => ({ hook: id === "p1" }));
  g.run(0.3);
  expect(p.thief).toBe("p1");
  g.run(1.3);
  expect(q.trailer).toBe(load);
  expect(p.trailer).toBe("");
  expect([q.stolen, p.lost]).toEqual([1, 1]);
  // Boosting away is the answer to a thief.
  const h = game(2); h.run(0.05); h.run(0.05, (id) => ({ hook: id === "p0" })); h.run(1);
  // A thief who keeps up, and a victim who needs 0.4 s to notice, by day and in the night.
  for (const weather of ["dusk", "night"]) {
    h.s.weather = weather;
  const [a, b] = [h.p(0), h.p(1)]; h.sim.meta.get("p1")!.tired = 0; h.put(0, { v: 20, tank: 1, u: 0 }); a.safe = 0; Object.assign(b, { x: a.x - Math.sin(a.dir) * -4, y: a.y + Math.cos(a.dir) * -4, dir: a.dir, tail: a.dir, v: 20 });
  h.run(0.02);
  const tugs = h.saw("tug").length, still = () => { Object.assign(b, { x: a.x + Math.sin(a.dir) * 4, y: a.y - Math.cos(a.dir) * 4, dir: a.dir, v: a.v }); };
  h.run(0.05, (id) => ({ gas: 1, hook: id === "p1" }));
  for (let t = 0; t < 1.7; t += DT) { still(); h.run(DT, (id) => ({ gas: 1, boost: id === "p0" && t > 0.4 })); }
  expect(h.saw("tug").length).toBe(tugs + 1);
  expect(h.saw("shake").length).toBeGreaterThan(0);
  expect(b.trailer).toBe(""); expect(a.trailer).not.toBe("");
  }
});

test("a thief gets a head start: a full tank, a short way, and a few seconds before it can be taken back", () => {
  const g = game(2), R = content.world.main;
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" })); g.run(1);
  const [p, q] = [g.p(0), g.p(1)], t = g.s.trailers.get(p.trailer)!, pay = t.pay;
  const beside = (a: number, b: number) => { const [x, y] = [g.p(a), g.p(b)]; g.put(a, { v: 0 }); Object.assign(y, { x: x.x - Math.sin(x.dir) * 4, y: x.y + Math.cos(x.dir) * 4, dir: x.dir, tail: x.dir, v: 0, trailer: "", tow: "" }); };
  p.safe = 0; q.tank = 0.1; beside(0, 1); g.run(0.1); g.run(0.05, (id) => ({ hook: id === "p1" })); g.run(R.stealTime + 0.1);
  expect(q.trailer).not.toBe("");
  expect([q.tank, p.tank]).toEqual([1, 1]);
  // Half of it more, and a quarter at once from whoever is not in front.
  expect(t.pay).toBeGreaterThan(pay * 1.4); expect(q.kos).toBeGreaterThan(pay * 0.2);
  // Of all yards that are open, the least driving.
  const far = g.sim.jobs.open.map((d) => C.guide(q.x, q.y, q.dir, d, 1).left);
  expect(C.guide(q.x, q.y, q.dir, t.to, 1).left).toBeCloseTo(Math.min(...far), 0);
  // Too soon, and then not any more.
  const again = () => { beside(1, 0); g.run(0.05); return p.can; };
  expect(again()).not.toBe("steal");
  g.run(R.stealBack);
  expect(again()).toBe("steal");
});

test("nobody is robbed in the first moments of a shift", () => {
  const g = game(2, (c) => { c.world.main.calm = 16; });
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" }));
  g.run(8);
  expect(g.p(0).safe).toBeGreaterThan(6);
  g.run(8.5);
  expect(g.p(0).safe).toBe(0);
});

test("a load is never worth nothing, whatever happens to it", () => {
  const g = game(1, undefined, 5);
  g.run(0.05); g.run(0.05, () => ({ hook: true }));
  const t = g.s.trailers.get(g.p(0).trailer)!;
  for (let i = 0; i < 40; i++) g.sim.cargo.jolt("p0", g.p(0), 14);
  expect(t.left).toBeGreaterThanOrEqual(0.25);
});

test("a hoot wakes a sleeping giraffe, and one hoot is not enough", () => {
  const g = game(2);
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" }));
  const p = g.p(0), t = g.s.trailers.get(p.trailer)!;
  t.kind = p.tow = "giraffe"; t.mood = 0; t.awake = 0;
  g.put(0, { v: 0 }); const q = g.p(1); g.put(1, { y: p.y + 9, v: 0 }); void q;
  g.run(0.05, (id) => ({ honk: id === "p1" }));
  expect(t.awake).toBe(0);
  g.run(0.8); g.run(0.05, (id) => ({ honk: id === "p1" }));
  expect(t.awake).toBeGreaterThan(0);
  expect(g.saw("wake").length).toBe(1);
  g.run(4.5);
  expect(t.awake).toBe(0);
});

test("whoever is stuck, or in the river, is back on the road within two seconds", () => {
  const g = game(1), p = g.p(0), river = C.rivers[0].pts;
  // Against a building.
  const d = C.depots[2], in1 = C.out(d, -20, 0); Object.assign(p, { x: in1.x, y: in1.y, dir: d.a + Math.PI, tail: d.a + Math.PI, v: 0 });
  g.run(1.9, () => ({ gas: 1 }));
  expect(p.falls).toBe(1);
  expect(C.ground(p.x, p.y).hard).toBe(true);
  // In deep water.
  let wet = river[1]; for (let k = 0; k < 1; k += 0.02) for (let i = 0; i < river.length - 1; i++) { const x = river[i].x + (river[i + 1].x - river[i].x) * k, y = river[i].y + (river[i + 1].y - river[i].y) * k; if (!C.ground(x, y).hard && C.height(x, y) < -1.2) wet = { x, y }; }
  Object.assign(p, { x: wet.x, y: wet.y, v: 0 });
  g.run(1.2);
  expect(p.falls).toBe(2);
  expect(C.ground(p.x, p.y).hard).toBe(true);
});

test("trucks push each other, and nobody ends up inside somebody else", () => {
  const g = game(2), p = g.p(0), q = g.p(1);
  g.put(0, { v: 24 }); g.put(1, { v: 0 }); q.x = p.x + Math.cos(p.dir) * 14; q.y = p.y + Math.sin(p.dir) * 14;
  const from = q.x;
  g.run(1.2, (id) => (id === "p0" ? { gas: 1 } : {}));
  expect(g.saw("bump").length).toBeGreaterThan(0);
  expect(Math.abs(q.x - from)).toBeGreaterThan(3);
  expect(Math.hypot(p.x - q.x, p.y - q.y)).toBeGreaterThan(3);
});

test("nobody waits for a shop where everybody has chosen", () => {
  const g = game(3, (c) => { c.modes.evening.shift = 60; c.modes.evening.rest = 12; c.modes.evening.goldAt = 0; });
  g.run(60.1); expect(g.s.stage).toBe("rest");
  // Everybody first sees how it went.
  g.run(1, () => ({ pick: 1 })); expect(g.s.clock).toBeGreaterThan(9);
  g.run(4); expect(g.s.clock).toBeLessThanOrEqual(2.5); expect(g.s.clock).toBeGreaterThan(0);
  g.run(2.6); expect(g.s.stage).toBe("shift"); expect(g.s.shift).toBe(2);
});

test("the golden load is announced in the last shift, and stands somewhere that everybody can reach", () => {
  const g = game(3, (c) => { c.modes.evening.shifts = 2; c.modes.evening.shift = 60; c.modes.evening.rest = 2; c.modes.evening.goldAt = 12; });
  g.run(62.5); g.run(6);
  expect(g.s.goldIn).toBeGreaterThan(0);
  g.run(9);
  const t = g.s.trailers.get(g.s.gold)!;
  expect(content.loads[t.kind].trick).toBe("gold");
  expect(g.saw("gold").length).toBe(1);
});

test("whoever pulls the golden load earns by the second, and anybody can take it at once", () => {
  const g = game(2, (c) => { c.modes.evening.shifts = 1; c.modes.evening.goldAt = 2; }), R = content.world.main;
  g.run(2.5);
  const t = g.s.trailers.get(g.s.gold)!, p = g.p(0), q = g.p(1);
  g.sim.jobs.hitch("p0", g.s.gold); g.run(0.02);
  expect(p.safe).toBeLessThanOrEqual(R.goldGuard);
  g.put(0, { v: 0 }); const was = p.kos; g.run(3.05);
  expect(p.kos - was).toBe(3 * R.goldTick);
  expect(p.safe).toBe(0);
  Object.assign(q, { x: p.x - Math.sin(p.dir) * 4, y: p.y + Math.cos(p.dir) * 4, dir: p.dir, tail: p.dir, v: 0 });
  const to = t.to; g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p1" })); g.run(R.stealTime + 0.1);
  expect(q.trailer).toBe(g.s.gold);
  // Everybody knows where it goes, whoever has it.
  expect(t.to).toBe(to);
});

test("in the second shift a yard wants one load right now, and pays double when it is in time", () => {
  const g = game(1, (c) => { c.modes.evening.shift = 90; c.modes.evening.rest = 2; }), R = content.world.main;
  g.run(20);
  expect(g.saw("order").length).toBe(0);
  g.run(72.5); g.run(content.modes.evening.orderAt + 1);
  const [f] = g.saw("order"), t = g.s.trailers.get(f.id)!;
  expect(t.rush).toBeGreaterThan(R.orderTime);
  const full = deliveryPay(t, g.s, content).pay, left = t.rush;
  t.rush = 0; expect(full).toBeCloseTo(deliveryPay(t, g.s, content).pay * R.orderPay, -1); t.rush = left;
  g.sim.jobs.hitch("p0", f.id);
  g.sim.jobs.deliver("p0", g.p(0), null);
  expect(g.saw("ordered").length).toBe(1);
  // The next one is too late.
  g.run(content.modes.evening.orderEvery + 1);
  const next = g.saw("order")[1]; expect(next).toBeDefined();
  g.run(80);
  expect(g.saw("late").some((l) => l.id === next.id) || !g.s.trailers.has(next.id)).toBe(true);
});

test("with the nose first into a bay counts too, for a bit less", () => {
  const g = game(1);
  g.run(0.1); g.run(0.05, () => ({ hook: true })); g.run(1);
  const p = g.p(0), t = g.s.trailers.get(p.trailer)!, d = C.depots[t.to], k = d.docks[1], at = C.out(d, 8, (k.y - d.y) * Math.cos(d.a) - (k.x - d.x) * Math.sin(d.a));
  Object.assign(p, { x: at.x, y: at.y, dir: k.a + Math.PI, tail: k.a + Math.PI, v: 0, yaw: 0, tw: 0, ox: 0, oy: 0 });
  const pay = deliveryPay(t, g.s, content).pay;
  g.run(4, () => ({ gas: 0.6 }));
  expect(p.trailer).toBe("");
  expect([p.loads, p.perfects, p.tale.dumps]).toEqual([1, 0, 0]);
  // Whoever drives into the wall breaks something.
  const [f] = g.saw("paid") as { grade: number; left: number }[];
  expect(f.grade).toBe(NOSE); expect(p.kos).toBeCloseTo(pay * f.left * content.world.main.nose, -1);
});

test("shaking the wheel throws a goose out, into the cab of whoever is close", () => {
  const g = game(2), [p, q] = [g.p(0), g.p(1)];
  g.put(0, { v: 0 }); g.put(1, { v: 0 }); q.y = p.y + 8; p.goose = 6;
  g.run(0.5, () => ({ steer: 0.2 }));
  expect(p.goose).toBeGreaterThan(5);
  let n = 0; g.run(1.4, (id) => (id === "p0" ? { steer: Math.floor(n++ / 14) % 2 ? 1 : -1 } : {}));
  expect(p.goose).toBe(0); expect(q.goose).toBeGreaterThan(4);
});

test("a giraffe goes back to sleep sooner when you drive smoothly", () => {
  const time = (steer: (t: number) => number) => {
    const g = game(1); g.run(0.05); g.run(0.05, () => ({ hook: true }));
    const p = g.p(0), t = g.s.trailers.get(p.trailer)!; t.kind = p.tow = "giraffe"; g.put(0, { v: 0 }); t.awake = 6; t.mood = 1;
    let n = 0; for (; t.awake > 0 && n < 900; n++) g.run(DT, () => ({ steer: steer(n * DT) }));
    return n * DT;
  };
  expect(time(() => 0)).toBeLessThan(3);
  expect(time((t) => (Math.floor(t * 0.9) % 2 ? 1 : -1))).toBeGreaterThan(6);
});

// ---------------------------------------------------------------- a match

test("a match is three shifts in at most eight minutes, and the one with the most money wins", () => {
  const c = defaultContent(); c.modes.evening.countdown = 0;
  const stages = new Set<string>(), r = playMatch(c, "evening", 3, Array(6).fill("medium"), (sim) => { stages.add(`${sim.state.shift}${sim.state.stage}`); });
  expect([...stages].filter((s) => s.endsWith("shift"))).toEqual(["1shift", "2shift", "3shift"]);
  expect(r.seconds).toBeLessThan(8 * 60);
  expect(r.places[r.money.indexOf(Math.max(...r.money))]).toBe(1);
  for (const s of r.stats) expect(s.loads).toBeGreaterThan(2);
}, 30_000);

test("the short round for in between ends on its own, too", () => {
  const c = defaultContent(); c.modes.shift.countdown = 0;
  const r = playMatch(c, "shift", 8, Array(4).fill("medium"));
  expect(r.seconds).toBeLessThan(150);
  expect(r.result?.players.length).toBe(4);
}, 30_000);

test("somebody can leave in the middle of everything, and the load stays", () => {
  const g = game(3); g.run(0.05); g.run(0.05, () => ({ hook: true })); g.run(2, () => ({ gas: 1 }));
  const load = g.p(0).trailer;
  g.sim.removePlayer("p0");
  g.run(1);
  expect(g.s.trailers.get(load)?.by).toBe("");
});

test("whoever drives well earns more, and no single trick wins", () => {
  const play = (how: string, games: number) => { let mine = 0, others = 0; for (let i = 0; i < games; i++) { const c = defaultContent(); c.modes.shift.countdown = 0; const r = playMatch(c, "shift", i * 7 + 3, [how, "medium", "medium", "medium", "medium"]); mine += r.money[0]; others += r.money.slice(1).reduce((a, b) => a + b, 0) / 4; } return mine / others; };
  // One round of two minutes is full of luck, so a good number of them: over 64 it is 0.6.
  expect(play("easy", 16)).toBeLessThan(0.8);
  for (const t of Object.keys(TRICKS)) expect(play(t, 6), t).toBeLessThan(1.3);
  // Always the closest load is not enough.
  expect(play("nearest", 16)).toBeLessThan(1);
}, 180_000);

test("one step for twelve trucks is cheap", () => {
  const c = defaultContent(); c.modes.evening.countdown = 0;
  const sim = new TruckSim({ content: c, rng: rngFrom(2) }); sim.toLobby(); sim.setBots(12); sim.startMatch();
  const t = performance.now(); for (let i = 0; i < 1800; i++) sim.tick(DT);
  expect((performance.now() - t) / 1800).toBeLessThan(3);
});
export type { MatchResult };

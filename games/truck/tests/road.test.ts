import { expect, test } from "vitest";
import { coinAt } from "../coins.ts";
import { stepRig, type DriveWorld } from "../drive.ts";
import { deliveryPay, Geese, Hiker, IDLE } from "../schema.ts";
import { C, content, DT, game, onMain, rig } from "./game.ts";

// What makes a road worth driving: yards that want something, thieves, geese, hitchhikers and cameras.
const ahead = (p: { x: number; y: number; dir: number }, far: number, side = 0) => ({ x: p.x + Math.cos(p.dir) * far - Math.sin(p.dir) * side, y: p.y + Math.sin(p.dir) * far + Math.cos(p.dir) * side });

// ---------------------------------------------------------------- what a load pays

test("a yard that nobody goes to pays more and more, and less as soon as somebody sets off for it", () => {
  const g = game(1);
  g.run(0.05);
  const spread = [...g.s.want].sort((a, b) => a - b);
  // Three yards are open, and the others want nothing at all.
  expect(spread.filter((w) => w > 0).length).toBe(3);
  expect(spread[6] / spread[4]).toBeGreaterThan(2.5);
  const poor = g.s.want.indexOf(spread[4]), t = [...g.s.trailers.values()].find((t) => t.to === poor)!, pay = t.pay;
  g.run(110);
  expect(g.s.want[poor]).toBeGreaterThan(spread[4]);
  expect(g.s.want.filter((w) => w > 0).length).toBe(3);
  expect(t.pay).toBeGreaterThan(pay);
  const [k, u] = [...g.s.trailers].find(([, u]) => u.stand >= 0)!, was = g.s.want[u.to], sign = u.pay;
  g.sim.jobs.hitch("p0", k);
  g.run(0.1);
  expect(g.s.want[u.to]).toBeLessThan(was);
  // What the sign said is what you get.
  expect(u.pay).toBe(sign);
});

test("a stolen load is worth more, and whoever was robbed may take it back sooner than others", () => {
  const g = game(3); g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" })); g.run(1);
  const [p, q, r] = [g.p(0), g.p(1), g.p(2)], t = g.s.trailers.get(p.trailer)!, pay = t.pay;
  p.safe = 0; p.tank = 0; g.put(0, { v: 0 }); Object.assign(q, ahead(p, 0, 4), { dir: p.dir, tail: p.dir, v: 0 });
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p1" })); g.run(1.8);
  expect(q.trailer).not.toBe("");
  expect(q.kos).toBeGreaterThan(20);
  expect(t.steals).toBe(1);
  expect(t.pay / pay).toBeGreaterThan(1.15);
  expect(p.tank).toBeGreaterThan(0.9);
  g.run(content.world.main.stealBack);
  for (const [who, side] of [[p, 4], [r, -4]] as const) Object.assign(who, ahead(q, 0, side), { dir: q.dir, tail: q.dir, v: 0 });
  g.run(0.1);
  expect([p.can, r.can]).toEqual(["steal", ""]);
});

test("in the night a thief is faster", () => {
  const g = game(1), day = g.sim.stealTime;
  g.s.weather = "night";
  expect(g.sim.stealTime).toBeLessThan(day * 0.8);
});

test("a storm and the rush hour pay more", () => {
  const g = game(1), at = (w: string) => { g.s.weather = w; return g.sim.jobs.bonus; };
  expect(at("dusk")).toBe(1); expect(at("storm")).toBeGreaterThan(1.1); expect(at("rush")).toBeGreaterThan(at("storm"));
});

test("the value of a load and the parking estimate include the same bonuses as the receipt", () => {
  for (const [kind, woke, value] of [["giraffe", 0, 350], ["giraffe", 1, 250], ["gold", 0, 200], ["jelly", 0, 250]] as const) {
    const g = game(1), p = g.p(0);
    g.s.weather = "rush";
    g.run(0.1);
    g.sim.jobs.hitch("p0", p.what);
    const t = g.sim.trailerOf(p)!;
    Object.assign(t, { kind, woke, pay: 400, left: 0.5 });
    const quote = (grade?: number) => deliveryPay(t, g.s, g.sim.content, grade).pay;
    expect(quote()).toBe(value);
    expect(quote(-1)).toBe(value / 2);
    expect(quote(90)).toBe(Math.round(value * 1.6));
    expect(quote(98)).toBe(quote(90));
    expect(quote(99)).toBe(value * 2);
    g.sim.jobs.deliver("p0", p, { depot: t.to, n: 0, deep: 0, side: 0, turn: 0 });
    expect(p.kos).toBe(quote(100));
    expect(g.saw("paid")[0].n).toBe(value * 2);
  }
});

test("taking back ends it: two people do not rob each other all evening", () => {
  const g = game(2); g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" })); g.run(1);
  const [p, q] = [g.p(0), g.p(1)], t = g.s.trailers.get(p.trailer)!, next = (a: typeof p, b: typeof p, who: string) => { g.put(0, { v: 0 }); Object.assign(b === p ? q : p, ahead(p, 0, 4), { dir: p.dir, tail: p.dir, v: 0 }); void a; g.run(0.05); g.run(0.05, (id) => ({ hook: id === who })); g.run(1.8); };
  p.safe = 0; next(q, p, "p1");
  expect(q.trailer).not.toBe("");
  g.run(content.world.main.stealBack); next(p, q, "p0");
  expect(p.trailer).not.toBe("");
  expect(t.steals).toBe(2);
  // Even now: the first thief has to wait like everybody, and longer than for a load that nobody stole.
  expect(p.safe).toBeGreaterThan(content.world.main.guard);
  g.run(1.4); g.run(0.1);
  expect(q.can).toBe("");
});

// ---------------------------------------------------------------- on the way

/** A row of geese right across the road, `far` metres in front of the first player. */
function geese(g: ReturnType<typeof game>, far: number): Geese {
  const p = g.p(0), q = new Geese(), at = ahead(p, far, 4);
  Object.assign(q, { ...at, dir: p.dir + Math.PI / 2, n: 7, fly: 0 });
  g.s.geese.set("g", q); (g.sim.wayside as any).walk.set("g", 60);
  return q;
}
test("driving through geese costs speed, and one of them may get in and hoot until your giraffe is awake", () => {
  const g = game(1), p = g.p(0);
  g.run(0.05); g.run(0.05, () => ({ hook: true })); g.run(1);
  const t = g.s.trailers.get(p.trailer)!; t.kind = p.tow = "giraffe"; t.mood = 0;
  let got = false;
  for (let i = 0; i < 12 && !got; i++) { g.put(0, { v: 15 }); p.sway = p.swayV = 0; t.awake = t.mood = 0; geese(g, 9); g.run(0.8, () => ({ gas: 1 })); got = p.goose > 0; }
  expect(g.saw("geese").length).toBeGreaterThan(0);
  expect(got).toBe(true);
  g.put(0, { v: 0 }); t.awake = 0; t.mood = 0;
  g.run(5);
  expect(g.saw("honk").length).toBeGreaterThan(2);
  expect(g.saw("wake").length).toBeGreaterThan(0);
  g.run(2);
  expect(p.goose).toBe(0);
});

test("a hoot clears the road of geese", () => {
  const g = game(1); g.run(0.05); g.put(0, { v: 15 });
  geese(g, 25);
  g.run(0.05, () => ({ honk: true })); g.run(1.6, () => ({ gas: 0.5 }));
  expect(g.saw("shoo").length).toBe(1);
  expect(g.saw("geese").length).toBe(0);
  g.run(3);
  expect(g.s.geese.size).toBe(0);
});

test("a hitchhiker gets in when you slow down, and pays in the next yard, less for every bump", () => {
  const g = game(1), p = g.p(0), stand = () => { const h = new Hiker(); Object.assign(h, { ...ahead(p, 12, 6), dir: 0, look: 3 }); g.s.hikers.set("h", h); };
  g.run(0.05); g.put(0, { v: 22 }); stand(); g.run(1, () => ({ gas: 1 }));
  expect(p.guest).toBe(0);
  g.put(0, { v: 7 }); stand(); g.run(2, () => ({ gas: 0.1 }));
  expect(p.guest).toBe(3);
  expect(g.s.hikers.size).toBe(0);
  const was = p.kos;
  g.sim.contacts.crash("p0", 6, p, 0, "");
  const d = C.depots[0], at = C.out(d, 15, 0); Object.assign(p, { ...at, v: 0 }); g.run(0.1);
  expect(p.kos - was).toBe(content.world.main.tip - content.world.main.tipBump);
  expect(p.guest).toBe(0);
});

test("only the fastest past a camera gets money, and the last one to have it gets a prize", () => {
  const g = game(2, (c) => { c.world.main.cams = 3; c.modes.evening.shift = 30; }), R = content.world.main, c = g.s.cams[0];
  g.run(0.05);
  expect(g.s.cams.length).toBe(3);
  const spot = (g.sim.wayside as any).cams[0], pass = (i: number, v: number) => { Object.assign(g.p(i), rig({ x: spot.x - spot.dx * 12, y: spot.y - spot.dy * 12, dir: Math.atan2(spot.dy, spot.dx), v }), { trailer: "", tow: "" }); g.run(1.2); };
  pass(0, 26);
  expect(c.by).toBe("p0"); expect(g.p(0).kos).toBe(R.camPay);
  pass(1, 22.5);
  expect(c.by).toBe("p0"); expect(g.p(1).kos).toBe(0);
  pass(1, 29);
  expect(c.by).toBe("p1"); expect(g.p(1).kos).toBe(R.camPay);
  expect(g.saw("record").at(-1)).toMatchObject({ id: "p1", by: "p0" });
  g.run(30);
  expect(g.p(1).kos).toBe(R.camPay + R.camPrize);
  expect(g.p(0).kos).toBe(R.camPay);
});

test("no road is quiet for long: something always comes your way", () => {
  // Somebody alone in the whole country, with no small cars at all.
  const g = game(1, (c) => { c.world.main.geese = 5; c.world.main.hikers = 5; });
  let longest = 0, quiet = 0, seen = 0;
  for (let n = 0; n < 60 * 100; n++) {
    const p = g.p(0), to = C.guide(p.x, p.y, p.dir, Math.floor(n / 1500) % 2 ? 6 : 0, 14), a = Math.atan2(to.y - p.y, to.x - p.x) - p.dir;
    g.run(DT, () => ({ gas: p.v > 18 ? 0 : 1, steer: Math.max(-1, Math.min(1, Math.atan2(Math.sin(a), Math.cos(a)) * 2)) }));
    const near = [...g.s.geese.values(), ...g.s.hikers.values()].some((o) => Math.hypot(o.x - p.x, o.y - p.y) < 40) || C.ground(p.x, p.y).depot >= 0;
    quiet = near ? 0 : quiet + DT; longest = Math.max(longest, quiet); if (near) seen++;
  }
  expect(seen).toBeGreaterThan(300);
  expect(longest).toBeLessThan(30);
});

// ---------------------------------------------------------------- things to buy, getting stuck, and coming in late

test("things in the shop cost money, and whoever has too little pays all of it", () => {
  const g = game(2, (c) => { c.modes.evening.shift = 20; c.modes.evening.rest = 4; });
  g.p(0).kos = 1000;
  g.run(20.2);
  expect(g.s.stage).toBe("rest"); g.p(1).kos = 7;
  g.run(1, () => ({ pick: 2 }));
  expect([g.p(0).picked, g.p(1).picked]).toEqual([2, 2]);
  g.run(4);
  const id = g.s.shop[1];
  expect(g.p(0).gear).toBe(id);
  expect(g.p(0).kos).toBe(1000 - Math.max(150, content.gear[id].price));
  expect([g.p(1).gear, g.p(1).kos]).toEqual([id, 0]);
});

test("keeping the gear you already have costs nothing, even after changing your mind", () => {
  const g = game(2, (c) => { c.modes.evening.shift = 20; c.modes.evening.rest = 4; });
  g.run(20.2);
  const p = g.p(0), gear = g.s.shop[0];
  p.kos = 1000; p.gear = gear;
  expect(g.sim.priceOf(2, p)).toBeGreaterThan(0);
  g.run(0.5, () => ({ pick: 2 }));
  g.run(0.5, () => ({ pick: 1 }));
  expect(g.sim.priceOf(1, p)).toBe(0);
  g.run(3);
  expect([g.s.shift, p.gear, p.kos]).toEqual([2, gear, 1000]);
});

test("a ship's horn shakes off a thief", () => {
  const g = game(2); g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" })); g.run(1);
  const [p, q] = [g.p(0), g.p(1)]; p.safe = 0;
  g.put(0, { v: 0, gear: "horn" }); Object.assign(q, ahead(p, 0, 4), { dir: p.dir, tail: p.dir, v: 0 });
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p1" })); g.run(0.3);
  expect(p.thief).toBe("p1");
  g.run(0.05, (id) => ({ honk: id === "p0" })); g.run(1.4);
  expect(p.trailer).not.toBe("");
  expect(Math.hypot(q.x - p.x, q.y - p.y)).toBeGreaterThan(4.3);
});

test("a truck that rolls back on a hill gets going again, with every load", () => {
  const world: DriveWorld = { rules: content.world.main, country: C, frozen: false, loads: content.loads, gear: content.gear, grip: 1, wind: 0, rope: 0 };
  // The steepest place of all roads, looking up.
  let best = { x: 0, y: 0, a: 0, k: 0 };
  for (const r of C.roads) for (let i = 1; i < r.pts.length; i++) { const p = r.pts[i - 1], q = r.pts[i], k = (q.h - p.h) / Math.hypot(q.x - p.x, q.y - p.y); if (Math.abs(k) > best.k) best = { x: p.x, y: p.y, k: Math.abs(k), a: Math.atan2(q.dy, q.dx) + (k < 0 ? Math.PI : 0) }; }
  for (const tow of ["", ...Object.keys(content.loads)]) {
    const p = rig({ x: best.x, y: best.y, dir: best.a, tail: best.a, tow, v: -0.05 });
    for (let t = 0; t < 2; t += DT) stepRig(p, { ...IDLE, gas: 1 }, world, DT);
    expect(p.v, tow).toBeGreaterThan(2);
  }
});

test("stuck while parking: in front of the bays again, but not so straight that it helps", () => {
  const g = game(1); g.run(0.05); g.run(0.05, () => ({ hook: true })); g.run(1);
  const p = g.p(0), d = C.depots[g.s.trailers.get(p.trailer)!.to], at = C.out(d, 2, 5);
  Object.assign(p, { ...at, dir: d.a, tail: d.a });
  g.sim.putBack("p0", p);
  expect(C.ground(p.x, p.y).depot).toBe(d.n);
  expect(Math.abs(p.dir - d.a - Math.round((p.dir - d.a) / Math.PI / 2) * Math.PI * 2)).toBeGreaterThan(0.15);
  expect(p.trailer).not.toBe("");
});

test("whoever comes in halfway starts with something, but not in front", () => {
  const g = game(3); g.run(1);
  [900, 500, 700].forEach((n, i) => { g.p(i).kos = n; });
  g.sim.addPlayer("late", "Late"); g.sim.enter("late");
  const p = g.s.players.get("late")!;
  expect(p.kos).toBe(560);
  g.run(0.5);
  expect(p.alive).toBe(true);
  expect(C.ground(p.x, p.y).hard).toBe(true);
  // Going out for a moment does not pay again.
  g.sim.leaveMatch("late"); p.kos = 0; g.sim.enter("late");
  expect(p.kos).toBe(0);
});

test("letting go and hitching again does not make a load safe, and two friends cannot pump one up", () => {
  const g = game(2); g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p0" })); g.run(1);
  const p = g.p(0), q = g.p(1), load = p.trailer, t = g.s.trailers.get(load)!; p.safe = 0; g.put(0, { v: 0 });
  g.sim.jobs.drop("p0"); g.run(0.5);
  expect(p.can).not.toBe("hitch");
  g.run(0.7); g.run(0.05, (id) => ({ hook: id === "p0" }));
  expect(p.trailer).toBe(load); expect(p.safe).toBe(0);
  const steal = (from: string, by: string) => { const at = g.s.players.get(from)!, to = g.s.players.get(by)!; at.safe = 0; Object.assign(g.sim.meta.get(by)!, { tired: 0 }); (g.sim.jobs as any).steal(by, to, from, false); };
  steal("p0", "p1"); const pay = t.pay, both = p.kos + q.kos;
  steal("p1", "p0"); steal("p0", "p1"); steal("p1", "p0");
  expect(t.pay).toBe(pay); expect(p.kos + q.kos).toBe(both);
});

test("a load that is completely ruined bursts: that pays a little, and makes room for a new one", () => {
  const g = game(1); g.run(0.05); g.run(0.05, () => ({ hook: true })); g.run(1);
  const p = g.p(0), t = g.s.trailers.get(p.trailer)!; t.kind = p.tow = "jelly"; g.put(0, { v: 10 });
  // The first time you only get a fright, and a moment to do better. Only once per load.
  g.sim.cargo.lose(t, 1); g.run(0.1);
  expect(p.trailer).not.toBe(""); expect(g.saw("fright").length).toBe(1); expect(g.saw("burst").length).toBe(0); const left = t.left; expect(left).toBeGreaterThan(0.2);
  g.sim.cargo.lose(t, 1); expect(t.left).toBe(left); g.run(content.world.main.fright); g.sim.cargo.lose(t, 1); g.run(0.1);
  expect(p.trailer).toBe(""); expect(g.saw("burst").length).toBe(1); expect(p.kos).toBeGreaterThan(5);
  // A giraffe only gets less, whatever happens.
  const h = game(1); h.run(0.05); h.run(0.05, () => ({ hook: true })); h.run(1);
  const q = h.p(0), u = h.s.trailers.get(q.trailer)!; u.kind = q.tow = "giraffe"; h.sim.cargo.lose(u, 1); h.run(0.1);
  expect(q.trailer).not.toBe(""); expect(u.left).toBeCloseTo(0.6);
});

test("coins lie on the roads, and you get them by driving over them", () => {
  const g = game(1, (c) => { c.world.main.coin = 3; }), p = g.p(0); g.run(0.05);
  expect(g.s.coins.size).toBeGreaterThan(5);
  const [k, c] = [...g.s.coins][0], a = coinAt(C, c, 0), b = coinAt(C, c, 4), dir = Math.atan2(b.y - a.y, b.x - a.x);
  Object.assign(p, rig({ x: a.x - Math.cos(dir) * 8, y: a.y - Math.sin(dir) * 8, dir, tail: dir, v: 14 }));
  g.run(2, () => ({ gas: 0.3 }));
  expect(p.kos).toBe(5 * c.n); expect(g.s.coins.get(k)!.left).toBe(0);
});

test("a late crash does not protect the truck in its next match", () => {
  const g = game(1, (c) => { c.modes.evening.shifts = 1; c.modes.evening.shift = 20; });
  const p = g.p(0), yard = C.depots[2], wall = C.out(yard, -19, 0);
  const crash = () => {
    g.sim.put(p, wall.x, wall.y, yard.a + Math.PI);
    p.v = 18;
    g.run(0.55, () => ({ gas: 1 }));
    expect(p.dents).toBe(1);
  };
  g.run(18);
  crash();
  g.run(2);
  expect(g.s.phase).toBe("results");
  g.sim.toLobby(); g.sim.startMatch();
  expect(p.dents).toBe(0);
  crash();
});

test("a new giraffe in the same trailer has no protection from the last one's nap", () => {
  const g = game(1), p = g.p(0);
  const wake = () => {
    g.run(0.1);
    g.sim.jobs.hitch("p0", p.what);
    const t = g.sim.trailerOf(p)!;
    t.kind = p.tow = "giraffe";
    g.run(1);
    g.run(0.05, () => ({ honk: true }));
    g.run(0.8);
    g.run(0.05, () => ({ honk: true }));
    expect(t.woke).toBe(1);
  };
  g.run(10);
  wake();
  const id = p.trailer;
  g.run(4);
  expect(g.sim.trailerOf(p)!.awake).toBe(0);
  g.sim.toLobby(); g.sim.startMatch();
  wake();
  expect(p.trailer).toBe(id);
});

test("every shift is in another corner, and everybody starts there together in front of a load", () => {
  const g = game(6, (c) => { c.modes.evening.shift = 10; c.modes.evening.rest = 2; });
  g.run(0.05); const was = [...g.sim.jobs.open];
  g.run(12.2);
  expect(g.s.shift).toBe(2);
  expect(g.sim.jobs.open.filter((n) => was.includes(n)).length).toBeLessThan(2);
  for (const p of g.s.players.values()) { expect(p.can).toBe("hitch"); expect(g.sim.jobs.open).toContain(C.ground(p.x, p.y).depot); }
});

test("whoever comes back in the same match has everything again", () => {
  const g = game(3); g.run(1); Object.assign(g.p(0), { gear: "horn", loads: 4, perfects: 2, kos: 700 });
  g.sim.removePlayer("p0"); g.sim.addPlayer("p0", "P0"); g.sim.enter("p0");
  const p = g.p(0); expect([p.gear, p.loads, p.perfects]).toEqual(["horn", 4, 2]);
});
void onMain;

test("whoever was just robbed gets the next load home in peace, and only that one", () => {
  const g = game(2, (c) => { c.world.main.mercy = 20; c.world.main.guard = 5; }), p = g.p(0), q = g.p(1), J = g.sim.jobs as any, free = () => [...g.s.trailers].find(([, t]) => !t.by && t.stand >= 0)![0];
  g.run(0.05); J.hitch("p0", free()); expect(p.safe).toBeCloseTo(5); p.safe = 0;
  J.steal("p1", q, "p0", false); expect(p.trailer).toBe("");
  J.hitch("p0", free()); expect(p.safe).toBeCloseTo(20); J.deliver("p0", p, null);
  J.hitch("p0", free()); expect(p.safe).toBeCloseTo(5);
});

test("the dock helps whoever can not get in: first a bit, then with a rope that does it all, but never perfect", () => {
  const g = game(1), p = g.p(0), J = g.sim.jobs as any; g.run(0.05); J.hitch("p0", [...g.s.trailers].find(([, t]) => t.stand >= 0)![0]); g.run(1);
  const t = g.s.trailers.get(p.trailer)!, d = g.sim.country.depots[t.to], k = d.docks[1], c = Math.cos(k.a), s = Math.sin(k.a), place = (deep: number, side: number, turn: number) => Object.assign(p, { x: k.x + c * (deep + 9.6) - s * side, y: k.y + s * (deep + 9.6) + c * side, dir: k.a + turn, tail: k.a + turn, v: 0, u: 0, yaw: 0, tw: 0, ox: 0, oy: 0 });
  t.kind = p.tow = "piano";
  for (const n of [1, 2]) { place(6, 0, 0); g.run(0.05); place(30, 0, 0); g.run(0.05); expect(t.rope).toBe(n); }
  expect(g.saw("rope").length).toBe(1);
  // Crooked, and with nobody at the wheel.
  place(11, 3.5, 0.35); g.run(8); const paid = g.saw("paid")[0] as { grade: number };
  expect(p.trailer).toBe(""); expect(paid.grade).toBeGreaterThan(20); expect(paid.grade).toBeLessThan(content.world.main.perfectAt);
});

test("boosting out of reach of a thief shakes them off, and rolling away does not", () => {
  for (const boost of [true, false]) {
    const g = game(2), p = g.p(0), q = g.p(1), J = g.sim.jobs as any; g.run(0.05); J.hitch("p0", [...g.s.trailers].find(([, t]) => t.stand >= 0)![0]); g.run(6);
    const near = () => { g.put(0, { v: 10 }); g.put(1, { v: 10 }); q.x = p.x - Math.sin(p.dir) * 4; q.y = p.y + Math.cos(p.dir) * 4; }; near();
    p.safe = 0; g.sim.meta.get("p1")!.tired = 0; g.run(0.05); g.run(0.4, (id) => ({ gas: 1, hook: id === "p1" })); expect(q.tug).toBeGreaterThan(0.1);
    g.run(0.05, (id) => ({ gas: 1, hook: id === "p1", boost: boost && id === "p0" })); Object.assign(q, { x: q.x - Math.cos(p.dir) * 60, y: q.y - Math.sin(p.dir) * 60 }); g.run(0.1, (id) => ({ gas: 1, hook: id === "p1", boost: boost && id === "p0" }));
    expect(g.saw("shake").length).toBe(boost ? 1 : 0); expect(q.tug).toBe(0); expect(p.trailer).not.toBe("");
  }
});

test("with five people two yards are in a hurry at once, and a stolen rush order still goes to the same yard", () => {
  for (const [people, most] of [[4, 1], [5, 2]] as const) {
    const g = game(people, (c) => { c.modes.evening.shift = 90; c.modes.evening.rest = 2; }), rush = () => [...g.s.trailers].filter(([, t]) => t.rush); g.run(92.5);
    let top = 0; for (let i = 0; i < 25; i++) { g.run(1); top = Math.max(top, rush().length); } expect(top).toBe(most);
    if (most < 2) continue;
    const [[id, t], [, o]] = rush(), J = g.sim.jobs as any; expect(t.home).not.toBe(o.home); const to = t.to;
    J.hitch("p0", id); g.p(0).safe = 0; J.steal("p1", g.p(1), "p0", false); expect(g.p(1).trailer).toBe(id); expect(t.to).toBe(to); expect(t.rush).toBeGreaterThan(5);
  }
});

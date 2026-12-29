import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join as path } from "node:path";
import { describe, expect, it } from "vitest";
import { rngFrom as seeded } from "../../../core/shared/random.ts";
import { counted } from "../bridge.ts";
import { enginesOf, entry, furnish, newRoom, refit, shake, trimOf, weightOf, looseOf } from "../build.ts";
import { deckOf, isFree, reach } from "../deck.ts";
import { C, PART_IDS, partOf } from "../parts.ts";
import { perks, TOTAL } from "../perks.ts";
import { UNIT, isSeat, placed, spun } from "../pieces.ts";
import { PLACES } from "../places.ts";
import { IDLE, PERKS, Ship, type Fx, type Order, type Placing } from "../schema.ts";
import { keepIn, type Keep } from "../saves.ts";
import { ShipSim } from "../sim.ts";
import { defaultContent } from "../library.ts";

const DT = 1 / 60;
function game(keep?: Keep) {
  const fx: Fx[] = [], told: [string, string, unknown][] = [], sim = new ShipSim({ rng: seeded(3), emit: (f) => fx.push(f), tell: (...t) => told.push(t), keep });
  sim.startMatch();
  return { sim, fx, told, run: (s: number, cmd = IDLE, id?: string) => { for (let t = 0; t < s; t += DT) { if (id) sim.apply(id, cmd, DT); sim.tick(DT); } } };
}
const join = (sim: ShipSim, id: string, name: string) => { sim.addPlayer(id, name); sim.enter(id); };
const stickAt = (sim: ShipSim, id: string, o: Partial<Extract<Order, { k: "stick" }>> = {}) => {
  const room = [...sim.state.ships.get(sim.state.players.get(id)!.ship)!.rooms.keys()][0];
  sim.meta.get(id)!.orders = 12;
  return sim.order(id, { k: "stick", to: Number(room), art: 1, x: 1400, y: 0, z: 1200, nx: -127, ny: 0, nz: 0, turn: 0, size: 50, ...o });
};
/** Puts somebody next to a piece of their ship. */
const beside = (sim: ShipSim, id: string, what: string, dy = 0.9) => {
  const p = sim.state.players.get(id)!, [uid, q] = [...sim.state.ships.get(p.ship)!.pieces].find(([, r]) => r.what === what && !r.out)!, [x, y] = placed(q, [0, dy, 0]);
  p.x = sim.deck(p.ship)!.ox + x; p.y = y;
  return Number(uid);
};
const act = (sim: ShipSim, id: string, o: Order) => { sim.meta.get(id)!.orders = 12; return sim.order(id, o); };
const straight = (a = 0) => { const [qx, qy, qz, qw] = spun(a).map((v) => Math.round(v * UNIT)); return { qx, qy, qz, qw }; };
const piece = (what: string, x: number, y: number, z: number, o: Partial<Placing> = {}): Order => ({ k: "put", what, out: true, x, y, z, ...straight(), size: 100, flip: false, color: 0, look: 0, ...o });

describe("a ship", () => {
  it("lets you walk to every room, whatever it is made of", () => {
    const rng = seeded(11), rules = defaultContent().world.main;
    let smallest = 100;
    for (let i = 0; i < 300; i++) {
      const ship = new Ship();
      shake(rng, PART_IDS, rules).forEach((q, n) => { ship.rooms.set(`r${n}`, newRoom(q)); furnish(q).forEach((p, m) => ship.pieces.set(`p${n}-${m}`, p)); });
      expect(enginesOf(ship).length).toBeGreaterThan(0);
      expect(weightOf(ship)).toBeLessThan(rules.weight);
      expect(refit(ship)).toBe(true);
      const rooms = [...ship.rooms.values()];
      expect(reach(rooms, deckOf(Object.assign(ship, { slot: 0 })).blocks, entry(ship), 0.34).size).toBe(rooms.length);
      smallest = Math.min(smallest, ...[...ship.pieces.values()].map((p) => p.size));
    }
    expect(smallest).toBeGreaterThanOrEqual(49);
    // Two seconds of work, but longer when all games are tested at once.
  }, 30_000);
  it("keeps to the rules of building", () => {
    const { sim, told } = game();
    join(sim, "ann", "Ann");
    const ship = sim.state.ships.get("ann")!, order = (o: Order) => act(sim, "ann", o);
    expect(order({ k: "add", part: "fan", x: 2, y: 2 })).toBe(false);
    expect(order({ k: "add", part: "fishtank", x: 0, y: 0 })).toBe(false);
    expect(told.at(-1)![2]).toContain("crate");
    expect(order({ k: "add", part: "disco", x: -1, y: 1 })).toBe(true);
    expect(order({ k: "add", part: "chair", x: 0, y: 0 })).toBe(true);
    expect([...ship.pieces.values()].filter((p) => isSeat(p.what)).map((p) => p.what)).toEqual(["chair"]);
    expect(order({ k: "remove", x: 0, y: 0 })).toBe(false);
    // The crate hangs on to the shed and the sheep. Without those it is gone too.
    order({ k: "remove", x: 0, y: 1 });
    expect(counted(ship).length).toBe(6);
    order({ k: "remove", x: 1, y: 0 });
    expect(counted(ship).length).toBe(4);
    for (const p of sim.state.players.values()) if (p.ship === "ann") expect(isFree(deckOf(ship), p.x - sim.deck("ann")!.ox, p.y, 0.3)).toBe(true);
  });
  it("never lets you walk through a wall or a post", () => {
    const { sim, run } = game();
    join(sim, "ann", "Ann");
    const p = sim.state.players.get("ann")!, rng = seeded(5);
    for (let i = 0; i < 60; i++) {
      const a = rng() * 6.28;
      run(0.7, { mx: Math.cos(a), my: Math.sin(a), aim: a, pitch: 0, jump: rng() < 0.3 }, "ann");
      const d = sim.deck("ann")!, x = p.x - d.ox;
      expect(d.rooms.has(`${Math.round(x / C)},${Math.round(p.y / C)}`)).toBe(true);
      expect(d.posts.every(([a2, b]) => Math.hypot(x - a2, p.y - b) > 0.4)).toBe(true);
    }
  });
});

describe("free building", () => {
  const start = () => { const g = game(); join(g.sim, "ann", "Ann"); return { ...g, ship: g.sim.state.ships.get("ann")!, order: (o: Order) => act(g.sim, "ann", o) }; };
  it("puts pieces on each other, at any angle, and what loses its hold falls off", () => {
    const { ship, order, told } = start(), n = ship.pieces.size;
    expect(order(piece("beam", 0, 0, 9000))).toBe(false);
    expect(order(piece("block", 4500, 6000, 3000))).toBe(false);
    expect(told.at(-1)![2]).toBe("It has to touch your ship.");
    expect(order(piece("tube", 0, 3000, 2920, straight(0.7)))).toBe(true);
    expect(order(piece("ball", 0, 3000, 4100, { size: 150, color: 3, look: 3 }))).toBe(true);
    const tube = [...ship.pieces].find(([, p]) => p.what === "tube")![0];
    expect(ship.pieces.size).toBe(n + 2);
    expect(order({ k: "drop", id: Number(tube) })).toBe(true);
    expect(ship.pieces.size).toBe(n);
    // And back again.
    expect(order({ k: "back" })).toBe(true);
    expect(ship.pieces.size).toBe(n + 2);
  });
  it("moves furniture, but never blocks the way to a room", () => {
    const { ship, order, told, sim } = start(), id = Number([...ship.pieces].find(([, p]) => p.what === "bench")![0]);
    expect(order({ k: "set", id, x: -1150, y: 3700, ...straight(Math.PI), size: 90 })).toBe(true);
    expect(ship.pieces.get(String(id))!.auto, String(told.at(-1))).toBe(0);
    // Two huge blocks in the door to the plank room.
    order(piece("block", -1500, -700, 0, { out: false, size: 240 }));
    expect(order(piece("block", -1500, 700, 0, { out: false, size: 240 }))).toBe(false);
    expect(told.some(([, , t]) => String(t).includes("walk to every room"))).toBe(true);
    // On the ceiling it is fine.
    expect(order(piece("table", -3000, 0, 2700, { out: false, qx: UNIT, qw: 0 }))).toBe(true);
    expect(sim.deck("ann")!.blocks.some((b) => b.low > 1.9)).toBe(true);
    // Stickers turn along with what they are on, and undo brings them back.
    sim.order("ann", { k: "stick", to: id, art: 1, x: 0, y: 0, z: 890, nx: 0, ny: 0, nz: 127, turn: 0, size: 40 });
    order({ k: "drop", id });
    expect(ship.stickers.size).toBe(0);
    order({ k: "back" });
    expect(ship.stickers.size).toBe(1);
  });
  it("has limits, and keeps designs", () => {
    const { ship, order, sim } = start();
    order({ k: "keep", n: 1 });
    for (let i = 0; i < 5; i++) order(piece("rocket", 0, -4900, 300 + i));
    let put = 0;
    for (let i = 0; i < 90; i++) if (order(piece("block", ((i % 9) - 4) * 350, 0, 2920))) put++;
    expect(looseOf(ship)).toBeLessThanOrEqual(sim.rules.pieces);
    expect(put).toBeGreaterThan(20);
    expect(enginesOf(ship).length).toBe(3);
    expect(weightOf(ship)).toBeLessThanOrEqual(sim.rules.weight);
    expect(order({ k: "load", n: 0 })).toBe(false);
    expect(order({ k: "load", n: 1 })).toBe(true);
    expect(looseOf(ship)).toBe(18);
    expect([...sim.state.players.values()].filter((p) => p.ship === "ann")).toHaveLength(1);
  });
  it("only pulls a little when it is built crooked", () => {
    const { ship, order, sim } = start(), F = sim.content.flight.main, even = trimOf(ship, F);
    expect(order(piece("rocket", 5200, 3000, 400))).toBe(true);
    const odd = trimOf(ship, F);
    expect(odd.lean).toBeLessThan(even.lean);
    expect(Math.abs(odd.lean)).toBeLessThanOrEqual(F.balance);
    for (const [id, p] of [...ship.pieces]) if (p.out && p.what === "rocket") order({ k: "set", id: Number(id), ...straight(Math.PI) });
    expect(trimOf(ship, F).push).toBeGreaterThanOrEqual(0.35);
  });
  it("gives a small bonus that is never far apart", () => {
    const { sim } = start();
    for (let i = 0; i < 60; i++) {
      act(sim, "ann", { k: "shake" });
      const all = Object.values(perks(sim.state.ships.get("ann")!)), sum = all.reduce((a, b) => a + b, 0);
      expect(sum).toBeGreaterThanOrEqual(6);
      expect(sum).toBeLessThanOrEqual(TOTAL);
    }
  });
});

describe("stickers", () => {
  it("fall off when there are too many, and guests only push out guests", () => {
    const { sim } = game();
    join(sim, "ann", "Ann");
    join(sim, "bob", "Bob");
    const ship = sim.state.ships.get("ann")!, parts = [...ship.rooms.keys()].map(Number);
    expect(sim.state.players.get("bob")!.ship).toBe("ann");
    for (let i = 0; i < 25; i++) stickAt(sim, "ann");
    expect(ship.stickers.size).toBe(20);
    expect(stickAt(sim, "bob")).toBe(false);
    for (let i = 0; i < 45; i++) stickAt(sim, "bob", { to: parts[1 + (i % 5)], x: 0, y: 1400, nx: 0, ny: -127 });
    const by = (id: string) => [...ship.stickers.values()].filter((s) => [...ship.authors][s.by] === id).length;
    expect([by("ann"), by("bob")]).toEqual([20, 30]);
    for (let i = 0; i < 90; i++) stickAt(sim, "ann", { to: parts[1 + (i % 5)], x: 0, y: 1400, nx: 0, ny: -127 });
    expect(ship.stickers.size).toBeLessThanOrEqual(100);
    expect(sim.state.names.get("bob")).toBe("Bob");
    sim.order("ann", { k: "clean" });
    expect(by("bob")).toBe(0);
  });
  it("can be taken off again, ten at most, and only your own", () => {
    const { sim } = game();
    join(sim, "ann", "Ann");
    for (let i = 0; i < 12; i++) stickAt(sim, "ann");
    for (let i = 0; i < 12; i++) { sim.meta.get("ann")!.orders = 12; sim.order("ann", { k: "undo" }); }
    expect(sim.state.ships.get("ann")!.stickers.size).toBe(2);
  });
  it("refuses nonsense", () => {
    const { sim } = game();
    join(sim, "ann", "Ann");
    for (const bad of [null, 3, "stick", [], {}, { k: "stick" }, { k: "stick", part: 1, art: NaN }, { k: "add", part: "__proto__", x: 0, y: 1 }, { k: "use", id: 1e9, n: -1 }, { k: "put", what: "constructor" }, { ...piece("block", 0, 0, 3000), qw: 0 }, { ...piece("block", 0, 0, 3000), size: 9999 }, { k: "set", id: 1 }, { k: "load", n: 9 }, { k: "paint", id: 1, color: 99, look: 0 }, { k: "visit", id: {} }, { k: "hull", side: 7, art: 1 }, { k: "award" }]) expect(sim.order("ann", bad)).toBe(false);
    expect(stickAt(sim, "ann", { art: 20 })).toBe(false);
    expect(stickAt(sim, "ann", { x: 1e6 })).toBe(false);
  });
});

describe("together", () => {
  it("everybody arrives in the fullest ship, until it is full", () => {
    const { sim } = game();
    for (let i = 0; i < 12; i++) join(sim, `p${i}`, `P${i}`);
    const on = [...sim.state.players.values()].map((p) => p.ship);
    expect(on.filter((s) => s === "p0")).toHaveLength(6);
    expect(on.filter((s) => s === "p6")).toHaveLength(6);
    // By hand all twelve can go to one ship.
    for (let i = 0; i < 12; i++) sim.order(`p${i}`, { k: "visit", id: "p3" });
    expect([...sim.state.players.values()].every((p) => p.ship === "p3")).toBe(true);
  });
  it("a ship stays while there is somebody on it", () => {
    const { sim } = game();
    join(sim, "ann", "Ann"); join(sim, "bob", "Bob");
    sim.removePlayer("ann");
    expect(sim.state.ships.has("ann")).toBe(true);
    sim.order("bob", { k: "home" });
    expect(sim.state.ships.has("ann")).toBe(false);
  });
  it("throws things, and the sheep kicks at the fourth time", () => {
    const { sim, run } = game();
    join(sim, "ann", "Ann");
    const p = sim.state.players.get("ann")!, crate = beside(sim, "ann", "crate");
    expect(sim.order("ann", { k: "use", id: crate, n: 0 })).toBe(true);
    const thing = p.holds;
    expect(sim.state.ships.get("ann")!.things.get(thing)!.by).toBe("ann");
    sim.order("ann", { k: "throw" });
    run(3);
    expect(p.holds).toBe("");
    const sheep = beside(sim, "ann", "sheep");
    for (let i = 0; i < 3; i++) sim.order("ann", { k: "use", id: sheep, n: 0 });
    expect(p.vz).toBe(0);
    sim.order("ann", { k: "use", id: sheep, n: 0 });
    expect(p.vz).toBeGreaterThan(2);
  });
});

describe("flying", () => {
  it("goes to every planet by itself, and lets you out and back in", () => {
    const { sim, run } = game();
    join(sim, "ann", "Ann");
    const p = sim.state.players.get("ann")!, ship = sim.state.ships.get("ann")!;
    PLACES.forEach((place, i) => {
      sim.order("ann", { k: "go", to: i + 1 });
      run(25);
      expect(ship.at, place.name).toBe(i + 1);
      expect(sim.order("ann", { k: "out" })).toBe(true);
      expect(p.on).toBe(i + 1);
      run(4, { mx: 1, my: 0, aim: 0, pitch: 0, jump: false }, "ann");
      expect(Math.abs(Math.hypot(p.x, p.y, p.z) - place.r)).toBeLessThan(4);
      expect(sim.order("ann", { k: "in" })).toBe(true);
      expect(p.on).toBe(0);
    });
  });
  it("gets every one of eight parked ships to the campfire, with all their rooms", () => {
    const names = ["ann", "bob", "cat", "dan", "eve", "fay", "gus", "hal"], fire = PLACES.findIndex((p) => /campfire/.test(p.name)) + 1;
    for (const id of names) {
      const { sim, run } = game();
      for (const n of names) { join(sim, n, n); sim.order(n, { k: "home" }); }
      sim.state.players.get(id)!.seat = 1;
      const ship = sim.state.ships.get(id)!, rooms = ship.rooms.size;
      expect(sim.order(id, { k: "go", to: fire })).toBe(true);
      let left = 45; while (!ship.at && left-- > 0) run(1);
      expect(ship.at, id).toBe(fire);
      expect([ship.rooms.size, sim.state.wrecks.size], id).toEqual([rooms, 0]);
    }
  }, 60_000);
  it("only the pilot steers, and the owner can always take over", () => {
    const { sim, run } = game();
    join(sim, "ann", "Ann"); join(sim, "bob", "Bob");
    const ship = sim.state.ships.get("ann")!, go = { mx: 0, my: 1, aim: 0, pitch: 0, jump: false }, y = ship.y;
    run(1, go, "bob");
    expect(ship.y).toBeCloseTo(y, 9);
    const seat = beside(sim, "bob", "bathtub");
    sim.order("bob", { k: "use", id: seat, n: 0 });
    run(1, go, "bob");
    expect(ship.y).toBeGreaterThan(y + 5);
    beside(sim, "ann", "bathtub");
    sim.order("ann", { k: "use", id: seat, n: 0 });
    expect([sim.state.players.get("bob")!.seat, sim.state.players.get("ann")!.seat]).toEqual([0, seat]);
  });
  it("gives a bell on the sheep moon", () => {
    const { sim, run } = game();
    join(sim, "ann", "Ann");
    const p = sim.state.players.get("ann")!;
    sim.order("ann", { k: "go", to: 1 }); run(20); sim.order("ann", { k: "out" });
    const at = PLACES[0].uses[7].at;
    Object.assign(p, { x: at[0] * 13, y: at[1] * 13, z: at[2] * 13 });
    sim.order("ann", { k: "touch", n: 7 });
    expect(p.perks & PERKS.bell).toBeTruthy();
  });
});

it("keeps a ship when its owner comes back before the save timer fires", () => {
  const dir = mkdtempSync(path(tmpdir(), "ship-")), keep = keepIn(dir);
  try {
    const { sim } = game(keep);
    join(sim, "p-1", "Ann");
    expect(act(sim, "p-1", { k: "add", part: "disco", x: -1, y: 1 })).toBe(true);
    sim.removePlayer("p-1");
    join(sim, "p-1", "Ann");
    expect(counted(sim.state.ships.get("p-1")!).map((p) => p.part)).toContain("disco");
  } finally { keep.flush(); rmSync(dir, { recursive: true }); }
});

it("a ship is still there after a restart", () => {
  const dir = mkdtempSync(path(tmpdir(), "ship-"));
  try {
    const keep = keepIn(dir), a = game(keep).sim;
    join(a, "p-1", "Ann"); join(a, "p-2", "Bob");
    a.order("p-1", { k: "add", part: "disco", x: -1, y: 1 });
    stickAt(a, "p-2");
    a.order("p-1", { k: "hull", side: 1, art: 3 });
    act(a, "p-1", piece("eye", 0, 3000, 2920, { color: 5, look: 2 }));
    act(a, "p-1", { k: "keep", n: 2 });
    keep.flush();
    const { sim } = game(keepIn(dir));
    join(sim, "p-1", "Ann");
    const ship = sim.state.ships.get("p-1")!, s = [...ship.stickers.values()][0];
    expect([...ship.pieces.values()].filter((p) => p.what === "eye").map((p) => [p.color, p.look])).toEqual([[5, 2]]);
    expect(act(sim, "p-1", { k: "load", n: 2 })).toBe(true);
    expect(counted(ship).map((p) => p.part)).toEqual(["bathtub", "rocket", "plank", "shed", "sheep", "crate", "disco"]);
    expect([ship.stickers.size, [...ship.authors][s.by], sim.state.names.get("p-2"), [...ship.hull][1]]).toEqual([1, "p-2", "Bob", 3]);
  } finally { rmSync(dir, { recursive: true }); }
});

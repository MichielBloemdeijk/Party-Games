import { describe, expect, it } from "vitest";
import { counted } from "../bridge.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { connected, enginesOf, refit } from "../build.ts";
import { roomAt } from "../deck.ts";
import { isSeat } from "../pieces.ts";
import type { Keep } from "../saves.ts";
import { IDLE, type Command, type Fx, type Order } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / 60;
/** Ann flies, Bob walks around in his own ship and Cy watches. */
function space(keep?: Keep, seed = 5) {
  const told: string[] = [], fx: Fx[] = [], sim = new ShipSim({ rng: rngFrom(seed), keep, emit: (f) => fx.push(f), tell: (id, type, text) => { if (type === "toast") told.push(`${id}: ${text}`); } }), ids = ["ann", "bob", "cy"];
  for (const id of ids) { sim.addPlayer(id, id); sim.enter(id); }
  const p = (id: string) => sim.state.players.get(id)!, s = (id: string) => sim.state.ships.get(id)!, input: Record<string, Partial<Command>> = {};
  const run = (t: number, until = () => false) => { for (let i = 0; i < t && !until(); i += DT) { for (const id of ids) if (sim.state.players.has(id)) sim.apply(id, { ...IDLE, ...input[id] }, DT); sim.tick(DT); } };
  const act = (id: string, o: Order) => { sim.meta.get(id)!.orders = 12; return sim.order(id, o); };
  const sit = (id: string, ship = id) => {
    act(id, { k: "visit", id: ship });
    const [k, q] = [...s(ship).pieces].find(([, q]) => isSeat(q.what) && !q.out)!;
    Object.assign(p(id), { x: sim.deck(ship)!.ox + q.x / 1000, y: q.y / 1000 });
    expect(act(id, { k: "use", id: Number(k), n: 0 })).toBe(true);
  };
  for (const id of ids) act(id, { k: "home" });
  sit("ann");
  /** Ann takes a run and flies into the ship of Bob, from this side. */
  const ram = (from: [number, number] = [-45, 0], far = 1) => {
    const b = s("bob"), a = s("ann");
    Object.assign(b, { x: -110, y: -40, a: 0 }); // not where the ships wait, nothing breaks there
    Object.assign(s("cy"), { x: 130, y: -20 });
    Object.assign(a, { x: b.x + from[0] * far, y: b.y + from[1] * far, a: Math.atan2(-from[0], -from[1]), goes: 0, at: 0 });
    input.ann = { my: 1 };
    fx.length = 0;
    run(6, () => fx.some((f) => f.k === "bump"));
    input.ann = {};
    return fx.some((f) => f.k === "knock");
  };
  const wreck = () => [...sim.state.wrecks.values()][0];
  /** Keeps a ship next to the loose room until it is aboard. */
  const chase = (id: string) => { const w = wreck(); run(9, () => { if (!w.hook) Object.assign(s(id), { x: w.x + 9, y: w.y }); return !sim.state.wrecks.size; }); };
  const loans = (id: string) => [...s(id).rooms.values()].filter((r) => r.loan);
  const plan = (id: string) => [...s(id).rooms.values()].map((r) => `${r.part}${r.x},${r.y}`).sort();
  return { sim, told, fx, p, s, run, act, sit, ram, wreck, chase, loans, plan, input };
}
const memory = (): Keep & { files: Map<string, string> } => { const files = new Map<string, string>(), due = new Map<string, () => unknown>(); return { files, read: (id) => { for (const [k, f] of due) files.set(k, JSON.stringify(f())); due.clear(); return JSON.parse(files.get(id) ?? "null"); }, write: (id, make) => { due.set(id, make); } }; };

describe("stealing a room", () => {
  it("takes a hard bump, a chase and a hook, and the stickers and the name come along", () => {
    const g = space(), room = [...g.s("bob").rooms].find(([, r]) => r.part === "shed")!;
    expect(g.act("bob", { k: "stick", to: Number(room[0]), art: 1, x: 0, y: 0, z: 10, nx: 0, ny: 0, nz: 127, turn: 0, size: 50 })).toBe(true);
    const before = g.plan("bob"), mine = g.plan("ann");
    expect(g.ram()).toBe(true);
    expect(g.wreck().rooms.size).toBe(1);
    expect([...g.wreck().rooms.values()][0]).toMatchObject({ part: "shed", owner: "bob" });
    expect(g.wreck().stickers.size).toBe(1);
    expect(g.plan("bob").length).toBe(before.length - 1);
    g.chase("ann");
    expect(g.loans("ann")).toHaveLength(1);
    const [r] = g.loans("ann"), key = [...g.s("ann").rooms].find(([, q]) => q === r)![0];
    expect([r.part, r.owner]).toEqual(["shed", "bob"]);
    expect([...g.s("ann").stickers.values()].filter((q) => String(q.to) === key).map((q) => g.s("ann").authors[q.by])).toEqual(["bob"]);
    expect(g.told.some((t) => t.startsWith("cy: ann has the shed of bob"))).toBe(true);
    // Bob goes aboard, stands in it and has it back, on the same place.
    g.act("bob", { k: "visit", id: "ann" });
    expect(g.act("bob", { k: "claim" })).toBe(false);
    Object.assign(g.p("bob"), { x: g.sim.deck("ann")!.ox + r.x * 3, y: r.y * 3 });
    expect(g.act("cy", { k: "claim" })).toBe(false);
    expect(g.act("bob", { k: "claim" })).toBe(true);
    // The room is gone from under his feet, and he stands in the next one.
    expect(roomAt(g.sim.deck("ann")!, g.p("bob").x - g.sim.deck("ann")!.ox, g.p("bob").y)).toBeDefined();
    expect(g.plan("bob")).toEqual(before);
    expect(g.plan("ann")).toEqual(mine);
    expect(g.s("bob").stickers.size).toBe(1);
    expect(g.s("ann").stickers.size).toBe(0);
    // Nothing is left to undo, so nobody gets a room twice.
    for (const id of ["ann", "bob"]) { g.act(id, { k: "back" }); expect(g.plan(id)).toEqual(id === "ann" ? mine : before); }
  });
  it("never takes a seat, the last engine or what holds the rest, on any ship from any side", () => {
    let taken = 0;
    for (let i = 0; i < 40; i++) {
      const g = space(undefined, i + 1), rng = rngFrom(i + 50), b = g.s("bob");
      expect(g.act("bob", { k: "shake" })).toBe(true);
      const rooms = b.rooms.size, a = rng() * 6.283;
      if (!g.ram([Math.cos(a) * 45, Math.sin(a) * 45])) { expect(b.rooms.size).toBe(rooms); continue; }
      taken++;
      const list = [...b.rooms.values()];
      expect(list.length).toBe(rooms - 1);
      expect(list.length).toBeGreaterThanOrEqual(4);
      expect(connected(list)).toHaveLength(list.length);
      expect([...b.pieces.values()].filter((q) => isSeat(q.what) && !q.out)).toHaveLength(1);
      expect(enginesOf(b).length).toBeGreaterThan(0);
      expect(refit(b)).toBe(true);
      // Whatever happens next, it ends up somewhere, and in the end at home again.
      g.chase(i % 2 ? "ann" : "cy");
      g.run(26, () => !g.sim.state.wrecks.size);
      const before = g.sim.thief.ledger.loans[0];
      if (before) before.left = 0.4;
      g.run(1.2);
      expect(g.sim.thief.ledger.loans).toEqual([]);
      expect(b.rooms.size).toBe(rooms);
      expect(g.loans("ann").length + g.loans("cy").length + g.loans("bob").length).toBe(0);
    }
    expect(taken).toBeGreaterThan(15);
  }, 60_000);
  it("has a limit, and leaves alone who builds, who landed, who is away and who flies gently", () => {
    const g = space();
    g.act("bob", { k: "calm", on: true });
    expect(g.ram()).toBe(false);
    g.act("bob", { k: "calm", on: false });
    g.s("bob").at = 1;
    expect(g.ram()).toBe(false);
    g.s("bob").at = 0;
    g.act("bob", { k: "visit", id: "cy" });
    expect(g.ram()).toBe(false);
    expect(g.told.at(-1)).toContain("Nobody is aboard");
    g.act("bob", { k: "home" });
    expect(g.ram([-19, 0])).toBe(false);
    expect(counted(g.s("bob")).length).toBe(6);
    expect(g.ram()).toBe(true);
    g.chase("ann");
    // Once per session is enough.
    expect(g.ram()).toBe(false);
    expect(g.told.at(-1)).toContain("has lost enough");
    g.sim.state.session++;
    expect(g.ram()).toBe(true);
  });
  it("lets the owner catch it, snaps the rope with a bump, and brings home what nobody hooks", () => {
    const g = space();
    expect(g.ram()).toBe(true);
    g.sit("bob");
    Object.assign(g.s("ann"), { x: -120, y: -20 });
    g.chase("bob");
    expect(counted(g.s("bob")).length).toBe(6);
    expect(g.sim.thief.ledger.loans).toEqual([]);

    const h = space();
    expect(h.ram()).toBe(true);
    h.sit("bob");
    Object.assign(h.s("bob"), { x: 90, y: 0 });
    const w = h.wreck();
    h.act("ann", { k: "stand" });
    h.run(2.2);
    h.sit("ann");
    Object.assign(h.s("ann"), { x: w.x + 14, y: w.y });
    h.run(0.1);
    expect(w.hook).toBe("ann");
    h.sim.thief.bump("bob", "ann", 14, "bob");
    expect(w.hook).toBe("");
    Object.assign(h.s("ann"), { x: -120, y: -20 });
    h.run(27);
    expect([h.sim.state.wrecks.size, counted(h.s("bob")).length, counted(h.s("ann")).length]).toEqual([0, 6, 6]);
  });
  it("floats to where another ship can hook it, from every side", () => {
    for (let i = 0; i < 12; i++) {
      const g = space(), a = (i / 12) * 6.283;
      if (!g.ram([Math.cos(a) * 45, Math.sin(a) * 45])) continue;
      g.act("ann", { k: "stand" });
      g.run(4);
      const w = g.wreck(), b = g.s("bob"), l = Math.hypot(w.x - b.x, w.y - b.y);
      // A ship stays 17 metres away from another one, so from the other side of the loose room it is close enough.
      expect(l).toBeGreaterThan(17);
      expect(l).toBeLessThan(40);
    }
  });
  it("goes home when the thief folds it up, shakes, or loads a design, and leaves no copy", () => {
    for (const how of ["remove", "shake", "load"] as const) {
      const g = space();
      g.act("ann", { k: "keep", n: 0 });
      g.ram(); g.chase("ann");
      const [r] = g.loans("ann");
      expect(r).toBeDefined();
      expect(g.act("ann", how === "remove" ? { k: "remove", x: r.x, y: r.y } : how === "shake" ? { k: "shake" } : { k: "load", n: 0 })).toBe(true);
      g.run(1);
      expect(counted(g.s("bob")).length).toBe(6);
      expect(g.sim.thief.ledger.loans).toEqual([]);
      g.act("ann", { k: "back" });
      expect(g.loans("ann")).toEqual([]);
    }
  });
  it("waits when there is no place at home any more, and leaves a floor when something hangs on it", () => {
    const g = space();
    g.ram(); g.chase("ann");
    const [r] = g.loans("ann");
    // Ann builds on behind it, and Bob fills his ship.
    const spot = [[1, 0], [-1, 0], [0, 1], [0, -1]].map(([x, y]) => [r.x + x, r.y + y]).find(([x, y]) => Math.abs(x) <= 2 && Math.abs(y) <= 2 && ![...g.s("ann").rooms.values()].some((q) => q.x === x && q.y === y))!;
    expect(g.act("ann", { k: "add", part: "plank", x: spot[0], y: spot[1] })).toBe(true);
    for (let y = -2; y <= 2; y++) for (let x = -2; x <= 2; x++) if (counted(g.s("bob")).length < 10) g.act("bob", { k: "add", part: "plank", x, y });
    expect(counted(g.s("bob")).length).toBe(10);
    const n = g.s("ann").rooms.size;
    g.sim.thief.ledger.loans[0].left = 0.4;
    g.run(1.2);
    expect(g.loans("ann")).toEqual([]);
    expect(connected([...g.s("ann").rooms.values()])).toHaveLength(g.s("ann").rooms.size);
    expect(counted(g.s("ann")).length).toBeGreaterThanOrEqual(n - 1);
    expect(g.told.filter((t) => t.includes("no place for it"))).toHaveLength(1);
    const away = [...g.s("bob").rooms.values()].find((q) => q.part === "plank" && connected([...g.s("bob").rooms.values()].filter((o) => o !== q)).length === 10)!;
    expect(g.act("bob", { k: "remove", x: away.x, y: away.y })).toBe(true);
    g.run(1.2);
    expect([...g.s("bob").rooms.values()].filter((q) => q.part === "shed")).toHaveLength(1);
    expect(g.sim.thief.ledger.loans).toEqual([]);
  });
  it("survives a restart, wherever the room is", () => {
    const keep = memory(), g = space(keep);
    g.ram(); g.chase("ann");
    expect(g.loans("ann")).toHaveLength(1);
    keep.read("ann");
    const h = space(keep);
    expect(h.loans("ann").map((r) => r.owner)).toEqual(["bob"]);
    expect(counted(h.s("bob")).length).toBe(5);
    h.sim.thief.ledger.loans[0].left = 0.4;
    // Ann is not there when it goes home, so her file still has it.
    h.sim.removePlayer("ann");
    h.run(1.2);
    expect(counted(h.s("bob")).length).toBe(6);
    keep.read("ann");
    const i = space(keep);
    expect(i.loans("ann")).toEqual([]);
    expect(counted(i.s("ann")).length).toBe(6);
    // Loose in space when the server stops.
    i.sim.state.session++;
    expect(i.ram()).toBe(true);
    keep.read("ann");
    const j = space(keep);
    j.run(1.2);
    expect(counted(j.s("bob")).length).toBe(6);
  });
});

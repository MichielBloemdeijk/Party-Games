import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import type { PartId } from "../parts.ts";
import { pieceOf, placed } from "../pieces.ts";
import type { Fx } from "../schema.ts";
import { ShipSim } from "../sim.ts";
import { BURST, lastColor } from "../toys.ts";

/** Everybody stands on the ship of Ann, who has every part. */
function ship(people = 3, files = new Map<string, () => unknown>()) {
  const told: [string, string, unknown][] = [], fx: Fx[] = [], keep = { read: (id: string) => (files.has(id) ? JSON.parse(JSON.stringify(files.get(id)!())) : null), write: (id: string, make: () => unknown) => { files.set(id, make); } };
  const sim = new ShipSim({ rng: rngFrom(5), content: defaultContent(), keep, emit: (f) => fx.push(f), tell: (...a) => told.push(a) }), ids = ["ann", "bob", "cy", "dee"].slice(0, people);
  for (const id of ids) { sim.addPlayer(id, id[0].toUpperCase() + id.slice(1)); sim.enter(id); }
  const wait = (s: number) => { for (let i = 0; i < s * 30; i++) sim.tick(1 / 30); }, p = (id: string) => sim.state.players.get(id)!, own = sim.state.ships.get("ann")!;
  for (const id of ids) sim.order(id, { k: "visit", id: "ann" });
  const add = (part: PartId) => { sim.loot.ledger.shared.push(part); wait(1); const ok = sim.order("ann", { k: "add", part, x: 1, y: -1 }); wait(1); return ok; };
  const piece = (what: string) => [...own.pieces].find(([, k]) => k.what === what && !k.out)!;
  /** Puts somebody at a place on a piece. */
  const at = (id: string, what: string, x: number, y: number, z = 0) => { const [a, b] = placed(piece(what)[1], [x, y, 0]); Object.assign(p(id), { x: a + sim.deck("ann")!.ox, y: b, z, vx: 0, vy: 0, vz: 0, ground: true }); };
  const use = (id: string, what: string, n = 0) => { const u = pieceOf(what).uses![n]; at(id, what, u.x, u.y + 0.5); return sim.order(id, { k: "use", id: Number(piece(what)[0]), n }); };
  const walk = (id: string, s: number, mx = 0, my = 0, jump = false) => { let high = 0; for (let i = 0; i < s * 60; i++) { sim.apply(id, { mx, my, aim: 0, pitch: 0, jump }, 1 / 60); high = Math.max(high, p(id).z); } return high; };
  const said = () => fx.flatMap((f) => (f.k === "use" && f.say ? [f.say] : []));
  return { sim, told, fx, wait, p, own, add, piece, at, use, walk, said };
}

describe("a bouncy castle", () => {
  it("throws you back from its walls and up from its floor, and still lets you out", () => {
    const g = ship();
    expect(g.add("castle")).toBe(true);
    const d = g.sim.deck("ann")!;
    Object.assign(g.p("bob"), { x: 3 + d.ox, y: -3, z: 0, vx: 0, vy: 0, vz: 0, ground: true });
    // Straight at the outer wall, over and over.
    let back = 0;
    for (let i = 0; i < 240; i++) { g.walk("bob", 1 / 60, 1, 0); if (g.p("bob").vx < -3) back++; }
    expect(back).toBeGreaterThan(5);
    Object.assign(g.p("bob"), { x: 3.4 + d.ox, y: -2.6, z: 0, vx: 0, vy: 0, vz: 0, ground: true });
    expect(g.walk("bob", 0.8, 0, 0, true)).toBeGreaterThan(1);
    // Up to the room of the sheep.
    Object.assign(g.p("bob"), { x: 3.9 + d.ox, y: -3, z: 0, vx: 0, vy: 0, vz: 0, ground: true });
    g.walk("bob", 3, 0, 1);
    expect(g.p("bob").y).toBeGreaterThan(-1.4);
  });
  it("sends everybody in it up with the rope, and nobody else", () => {
    const g = ship();
    g.add("castle");
    const d = g.sim.deck("ann")!;
    g.at("bob", "castle", 1.2, 1.2); Object.assign(g.p("cy"), { x: d.ox, y: 3, z: 0 });
    expect(g.use("ann", "castle")).toBe(true);
    expect([g.p("ann").vz > 6, g.p("bob").vz > 6, g.p("cy").vz > 6]).toEqual([true, true, false]);
  });
});

describe("the fridge", () => {
  it("has a cake of whoever came last, and it sticks to who you throw it at", () => {
    const g = ship();
    g.add("fridge");
    g.sim.onSay("war", "c1", { k: "chapter", ranking: ["ann", "bob", "cy"] });
    expect(g.sim.state.last).toBe("cy");
    g.use("ann", "fridge");
    expect(g.said().at(-1)).toContain("Cy");
    expect(g.own.things.get(g.p("ann").holds)?.kind).toBe("cake");
    g.at("ann", "fridge", -1.4, 0.9); g.at("bob", "fridge", -0.2, 0.9);
    Object.assign(g.p("ann"), { aim: 0, pitch: 0 });
    g.sim.order("ann", { k: "throw" });
    g.wait(1);
    expect(g.p("bob").paint).toBe(lastColor(g.sim.state, "cy") + 1);
    expect(g.fx.some((f) => f.k === "egg" && f.cake)).toBe(true);
    g.wait(26);
    expect(g.p("bob").paint).toBe(0);
  });
  it("still knows after a restart who came last, also when they are not here", () => {
    const files = new Map<string, () => unknown>(), g = ship(3, files);
    g.sim.onSay("war", "c1", { k: "chapter", ranking: ["ann", "bob", "cy"] });
    const again = ship(2, new Map([...files].map(([k, make]) => { const text = JSON.stringify(make()); return [k, () => JSON.parse(text)]; })));
    expect([again.sim.state.last, again.sim.state.names.get("cy")]).toEqual(["cy", "Cy"]);
  });
  it("is a cake of the owner until somebody came last", () => {
    const g = ship(1);
    g.add("fridge");
    g.use("ann", "fridge");
    expect(g.said().at(-1)).toContain("a cake of Ann");
  });
});

describe("the cuckoo clock", () => {
  it("shouts for somebody who is not here, and tells them when they come", () => {
    const g = ship(2);
    g.add("cuckoo");
    g.use("ann", "cuckoo");
    expect(g.said().at(-1)).toContain("Everybody is here");
    // Eve was only in the war until now.
    g.sim.onSay("war", "c1", { k: "chapter", ranking: ["ann", "bob", "eve"], names: { eve: "Eve", bob: 7 } });
    g.use("ann", "cuckoo");
    expect(g.said().at(-1)).toContain("Eve");
    // By itself too.
    const before = g.said().length;
    g.wait(90);
    expect(g.said().length).toBeGreaterThan(before);
    g.sim.addPlayer("eve", "Eve");
    g.sim.order("eve", { k: "mine" });
    expect(g.told.some(([id, , text]) => id === "eve" && String(text).includes("cuckoo clock"))).toBe(true);
  });
});

describe("the crocodile", () => {
  it("goes flat under whoever sits on it, faster with two, and a friend pumps it up again", () => {
    const g = ship();
    g.add("croc");
    const [, croc] = g.piece("croc");
    g.at("bob", "croc", 0, 0, 0.36);
    g.walk("bob", 0.3);
    expect(g.p("bob").z).toBeCloseTo(0.36, 1);
    for (let i = 0; i < 90; i++) { g.sim.tick(1 / 30); g.walk("bob", 1 / 30); }
    const one = 100 - croc.air;
    expect(one).toBeGreaterThan(20);
    for (let i = 0; i < 330; i++) { g.sim.tick(1 / 30); g.walk("bob", 1 / 30); }
    expect([croc.air, g.said().some((t) => t.includes("flat"))]).toEqual([0, true]);
    // Pumping throws off whoever sits on it.
    g.walk("bob", 0.3);
    g.use("ann", "croc");
    expect([croc.air, g.p("bob").vz > 5]).toEqual([25, true]);
  });
  it("bursts when it is full, and blows away whoever stands behind it", () => {
    const g = ship();
    g.add("croc");
    const [, croc] = g.piece("croc");
    croc.air = BURST;
    g.at("bob", "croc", 1, 0.6);
    g.use("ann", "croc");
    expect([croc.air, g.p("bob").tumble, g.p("ann").tumble]).toEqual([0, true, true]);
    croc.air = 100;
    g.wait(9);
    Object.assign(g.p("ann"), { tumble: false }); Object.assign(g.p("bob"), { tumble: false });
    g.at("bob", "croc", 0.2, -1.2);
    g.use("ann", "croc", 1);
    expect([croc.air, g.p("bob").vy < -3]).toEqual([0, true]);
  });
});

describe("the people cannon", () => {
  it("fires the friend who stands in front of it, but nobody who wants to be left alone", () => {
    const g = ship();
    g.add("cannon");
    g.at("bob", "cannon", 0, 1.2);
    expect(g.use("ann", "cannon")).toBe(true);
    expect([g.p("ann").ship, g.p("bob").ship === "ann"]).toEqual(["ann", false]);
    g.at("cy", "cannon", 0, 1.2);
    g.p("cy").calm = true;
    g.use("ann", "cannon");
    expect([g.p("cy").ship, g.p("ann").ship === "ann"]).toEqual(["ann", false]);
  });
});

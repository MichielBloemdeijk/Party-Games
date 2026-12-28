import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { COPY, MADE, photoOf, printOf } from "../art.ts";
import { defaultContent } from "../library.ts";
import type { PartId } from "../parts.ts";
import { placed, pieceOf } from "../pieces.ts";
import { ShipSim } from "../sim.ts";

/** Ann has every rare part, and stands in front of what she uses. */
function ship(people = 3) {
  const told: [string, string, unknown][] = [], sim = new ShipSim({ rng: rngFrom(5), content: defaultContent(), tell: (...a) => told.push(a) }), ids = ["ann", "bob", "cy", "dee"].slice(0, people);
  for (const id of ids) { sim.addPlayer(id, id); sim.enter(id); sim.order(id, { k: "home" }); }
  const wait = (s: number) => { for (let i = 0; i < s * 30; i++) sim.tick(1 / 30); };
  wait(1);
  for (const id of ids) sim.order(id, { k: "home" });
  const p = (id: string) => sim.state.players.get(id)!;
  const add = (part: PartId) => { (sim as unknown as { loot: { ledger: { shared: string[] } } }).loot.ledger.shared.push(part); wait(1); const ok = sim.order("ann", { k: "add", part, x: 1, y: -1 }); wait(1); return ok; };
  const use = (what: string) => {
    const s = sim.state.ships.get("ann")!, [id, q] = [...s.pieces].find(([, k]) => k.what === what && !k.out)!, u = pieceOf(what).uses![0], [x, y] = placed(q, [u.x, u.y + 0.6, 0]);
    Object.assign(p("ann"), { ship: "ann", x: x + sim.deck("ann")!.ox, y });
    return sim.order("ann", { k: "use", id: Number(id), n: 0 });
  };
  return { sim, told, wait, p, add, use };
}

describe("rare parts", () => {
  it("the phone brings a friend who picks up, and nobody else", () => {
    const g = ship();
    expect(g.add("phonebox")).toBe(true);
    expect(g.use("phonebox")).toBe(true);
    const who = ["bob", "cy"].find((k) => g.p(k).call === "ann")!;
    expect(who).toBeDefined();
    expect(g.p(who).ship).toBe(who);
    expect(g.sim.order(who, { k: "answer" })).toBe(true);
    expect([g.p(who).ship, g.p(who).call]).toEqual(["ann", ""]);
    expect(g.sim.order(who, { k: "answer" })).toBe(false);
    // Whoever does not pick up stays where they are.
    g.use("phonebox");
    g.wait(14);
    expect(["bob", "cy"].map((k) => g.p(k).call)).toEqual(["", ""]);
    expect(g.told.some(([id, , t]) => id === "ann" && String(t).includes("does not pick up"))).toBe(true);
  });
  it("the cannon needs somebody to land on", () => {
    const g = ship();
    g.add("cannon");
    expect(g.use("cannon")).toBe(true);
    expect(["bob", "cy"]).toContain(g.p("ann").ship);
    g.wait(2);
    expect(g.sim.deck(g.p("ann").ship)!.rooms.size).toBeGreaterThan(0);
    expect(g.p("ann").z).toBeLessThan(1);
    const alone = ship(1);
    alone.add("cannon");
    expect(alone.use("cannon")).toBe(false);
    expect(alone.p("ann").ship).toBe("ann");
  });
  it("photos and copies become stickers that you can use, once each", () => {
    const g = ship();
    g.add("booth");
    g.sim.order("bob", { k: "visit", id: "ann" });
    for (let i = 0; i < 12; i++) { g.use("booth"); g.wait(0.3); }
    const mine = g.sim.person("ann").album.filter((a) => a >= COPY);
    expect(new Set(mine)).toEqual(new Set([photoOf(g.p("ann").color, 0), photoOf(g.p("ann").color, 1)]));
    expect(mine).toHaveLength(2);
    expect(g.sim.person("bob").album.filter((a) => a >= COPY)).toHaveLength(2);
    expect(g.sim.person("cy").album.filter((a) => a >= COPY)).toHaveLength(0);
    const c = ship();
    c.add("copier"); c.use("copier"); c.use("copier");
    expect(c.sim.person("ann").album.filter((a) => a >= COPY)).toEqual([printOf(c.p("ann").color)]);
    expect(new Set(MADE).size).toBe(MADE.length);
  });
  it("the washing machine gives somebody else's colour, for a while", () => {
    const g = ship(), own = g.p("ann").color;
    g.add("washer");
    g.use("washer");
    expect(["bob", "cy"].map((k) => g.p(k).color + 1)).toContain(g.p("ann").paint);
    expect(g.p("ann").color).toBe(own);
    g.wait(121);
    expect(g.p("ann").paint).toBe(0);
  });
  it("the gnome never moves while somebody looks", () => {
    const g = ship();
    g.add("gnome");
    const q = () => [...g.sim.state.ships.get("ann")!.pieces.values()].find((k) => k.what === "gnome" && !k.out)!, at = () => `${q().x},${q().y}`, a = g.p("ann"), ox = g.sim.deck("ann")!.ox;
    Object.assign(a, { x: ox, y: 0 });
    const towards = () => Math.atan2(q().y / 1000 - a.y, q().x / 1000 - (a.x - ox));
    for (let i = 0; i < 40; i++) { a.aim = towards(); const was = at(); g.wait(1); expect(at()).toBe(was); }
    const places = new Set<string>();
    for (let i = 0; i < 40; i++) { a.aim = towards() + Math.PI; g.wait(1); places.add(at()); }
    expect(places.size).toBeGreaterThan(3);
  });
});

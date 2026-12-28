import { describe, expect, it } from "vitest";
import { HOMES, RADIUS, placeOf, spotOf, upright } from "../home.ts";
import { ROUND, vanAt } from "../outposts.ts";
import { heightOf } from "../places.ts";
import { unit, type Vec } from "../move.ts";
import { ART, BAG_ART, FREE_ART, FOUND_ART, MADE } from "../art.ts";
import { SMALL, THINGS, type ThingKind } from "../parts.ts";
import { PIECES, UNIT, blocksOf, ballsOf } from "../pieces.ts";
import { Piece, Thing } from "../schema.ts";
import { ShipSim } from "../sim.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { defaultContent } from "../library.ts";
import { roll, rollOf } from "../things.ts";

describe("everything there is to collect and to build with", () => {
  it("has enough of everything for twelve people, and it all fits in one picture", () => {
    expect(new Set(ART).size).toBe(ART.length);
    expect(ART.length + MADE.length).toBeLessThanOrEqual(256);
    expect(BAG_ART.length).toBeGreaterThanOrEqual(60);
    expect(BAG_ART.length + FOUND_ART.length + FREE_ART.length + 13).toBe(ART.length);
    expect(SMALL.length).toBeGreaterThanOrEqual(18);
    expect(Object.values(PIECES).filter((p) => p.shape).length).toBeGreaterThanOrEqual(36);
  });
  it("gives every shape something to bump into, in every direction", () => {
    for (const [what, d] of Object.entries(PIECES)) if (d.shape) for (const [qx, qz] of [[0, 0], [23170, 0], [0, 23170]]) {
      const p = Object.assign(new Piece(), { what, x: 0, y: 0, z: 1000, size: 100, qx, qz, qw: qx || qz ? 23170 : 32767 });
      expect(ballsOf(p).length, what).toBeGreaterThan(0);
      for (const b of blocksOf(p)) { expect(b.h, what).toBeGreaterThan(b.low); expect(Math.hypot(b.x, b.y) + b.r, what).toBeLessThan(2.6); }
    }
  });
  it("lets a tyre roll on and a brick lie where it falls", () => {
    const sim = new ShipSim({ rng: rngFrom(1), content: defaultContent(), emit: () => {}, tell: () => {} });
    sim.addPlayer("ann", "Ann"); sim.enter("ann"); sim.order("ann", { k: "home" });
    const d = sim.deck("ann")!, far = (kind: ThingKind) => { const r = rollOf(-0.9, -1.1, THINGS[kind].r, [0.5, 0, 0]), t = Object.assign(new Thing(), { kind }); for (let i = 0; i < 90; i++) roll(t, r, { ...d, blocks: [] }, [], 1 / 30); return r.x + 0.9; };
    expect(far("brick")).toBeLessThan(0.1);
    expect(far("tyre")).toBeGreaterThan(far("duck") * 1.8);
  });
  it("works on planets too", () => {
    const told: string[] = [], sim = new ShipSim({ rng: rngFrom(3), content: defaultContent(), emit: () => {}, tell: (_id, type, d) => { if (type === "toast") told.push(String(d)); } });
    sim.addPlayer("ann", "Ann"); sim.enter("ann"); sim.order("ann", { k: "home" });
    expect(sim.order("ann", { k: "planet", id: "ann" })).toBe(true);
    const h = sim.state.homes.get("ann")!, u = unit([-0.2, -0.9, -0.4]), l = heightOf(placeOf("ann", h), ...u) * 1000, q = upright(u, [1, 0, 0]).map((v) => Math.round(v * UNIT));
    const put = (what: string) => { sim.meta.get("ann")!.orders = 12; return sim.order("ann", { k: "put", what, x: Math.round(u[0] * l), y: Math.round(u[1] * l), z: Math.round(u[2] * l), qx: q[0], qy: q[1], qz: q[2], qw: q[3], size: 100, flip: false, color: 0, look: 0, out: false, on: 0 } as never); };
    for (const what of ["snout", "chimney", "arch"]) expect(put(what), what).toBe(true);
    // Rare things first have to come out of a crate.
    expect(put("cuckoo")).not.toBe(true);
    for (const what of ["cuckoo", "castle"]) { sim.loot.ledger.shared.push(what); expect(put(what), what).toBe(true); }
    const place = placeOf("ann", h), clock = place.can.find((c) => c.does === "cuckoo")!, p = sim.state.players.get("ann")!, at: Vec = unit([u[0] + 0.08, u[1], u[2]]);
    expect(place.pads!.some((v) => Math.hypot(v[0] - u[0], v[1] - u[1], v[2] - u[2]) < 0.01)).toBe(true);
    Object.assign(p, { x: at[0] * RADIUS, y: at[1] * RADIUS, z: at[2] * RADIUS });
    expect(sim.order("ann", { k: "use", id: clock.piece, n: clock.n })).toBe(true);
    expect(told.some((t) => t.startsWith("CUCKOO!"))).toBe(true);
  });
  it("keeps the moving van away from everybody's planet", () => {
    for (let s = 0; s < ROUND; s += 2) for (let i = 0; i < HOMES; i++) { const [x, y] = vanAt(s), h = spotOf(i); expect(Math.hypot(x - h.x, y - h.y)).toBeGreaterThan(RADIUS + 9); }
  });
});

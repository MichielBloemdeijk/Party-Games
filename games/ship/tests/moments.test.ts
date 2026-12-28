import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { COLORS, FACES, photoOf } from "../art.ts";
import { MOMENTS, type MomentKind } from "../moments.ts";
import { IDLE, type Fx } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / 60, FIRST = photoOf(0, 0), isPhoto = (art: number) => art >= FIRST && art < FIRST + COLORS * FACES;
function aboard(seed: number, ...people: string[]) {
  const fx: Fx[] = [], told: [string, string][] = [];
  const sim = new ShipSim({ rng: rngFrom(seed), emit: (f: Fx) => fx.push(f), tell: (id: string, type: string, d: unknown) => { if (type === "toast") told.push([id, String(d)]); } } as never);
  sim.startMatch();
  for (const id of people) { sim.addPlayer(id, id); sim.enter(id); }
  const ship = sim.state.ships.get(people[0])!, h = {
    sim, fx, told, ship,
    run(s: number, each?: () => void) { for (let t = 0; t < s; t += DT) { each?.(); for (const id of people) sim.apply(id, { ...IDLE }, DT); sim.tick(DT); } },
    begin(k: MomentKind) { h.run(0.2); return sim.moments.start(people[0], ship, undefined, people.map((id) => sim.state.players.get(id)!), k); },
    /** Puts somebody next to it. */
    go(id: string, dx = 0.5) { const p = sim.state.players.get(id)!; p.x = ship.fun.x + sim.deck(people[0])!.ox + dx; p.y = ship.fun.y; p.vx = p.vy = 0; },
    ends: () => fx.filter((f) => f.k === "moment") as (Fx & { k: "moment" })[], book: (id: string) => sim.person(id).album.length,
  };
  return h;
}
describe("small things that happen aboard", () => {
  it("come by themselves, about once a minute, all four of them", () => {
    const h = aboard(3, "ann"), seen = new Set<string>(); h.run(360, () => { if (h.ship.fun.k) seen.add(h.ship.fun.k); });
    expect([...seen].sort()).toEqual([...MOMENTS].sort());
  });
  it("gives a new sticker to whoever opens the parcel", () => {
    const h = aboard(4, "ann"), n = h.book("ann"); expect(h.begin("parcel")).toBe(true); h.run(1); expect(h.ship.fun.k).toBe("parcel"); h.go("ann"); h.run(0.1);
    expect(h.ship.fun.k).toBe(""); expect(h.ends()[0]).toMatchObject({ what: "parcel", does: "done", who: "ann" }); expect(h.book("ann")).toBe(n + 1); expect(h.told.at(-1)![1]).toContain("new sticker");
  });
  it("lets the sheep run away, but never out of the ship, and you can catch it", () => {
    const h = aboard(5, "ann"); h.begin("sheep"); let far = 0; const x = h.ship.fun.x, y = h.ship.fun.y;
    h.run(12, () => { const f = h.ship.fun; if (f.k) far = Math.max(far, Math.hypot(f.x - x, f.y - y)); expect(Number.isFinite(f.x + f.y)).toBe(true); });
    expect(far).toBeGreaterThan(1.5); if (h.ship.fun.k) { h.go("ann"); h.run(0.1); } expect(h.ends()[0]).toMatchObject({ what: "sheep", does: "done" });
  });
  it("hangs a photo of everybody in front of the camera on the wall", () => {
    const h = aboard(6, "ann"), before = [...h.ship.stickers.values()].filter((s) => isPhoto(s.art)).length; h.begin("photo"); const f = h.ship.fun, a = f.a; h.go("ann", Math.cos(a) * 1.2); h.sim.state.players.get("ann")!.y = f.y + Math.sin(a) * 1.2;
    h.run(6.5); expect(h.ends()[0]).toMatchObject({ what: "photo", does: "done", who: "ann" }); const now = [...h.ship.stickers.values()].filter((s) => isPhoto(s.art)); expect(now.length).toBe(before + 1); expect(h.sim.state.names.get(h.ship.authors[now.at(-1)!.by])).toBe("The camera");
  });
  it("goes away when nobody comes, and nobody loses anything", () => {
    const h = aboard(7, "ann"), n = h.book("ann"), p = h.sim.state.players.get("ann")!; h.begin("tea"); const x = h.ship.fun.x; const ox = h.sim.deck("ann")!.ox;
    h.run(30, () => { if (Math.hypot(p.x - ox - x, p.y - h.ship.fun.y) < 1.7 && h.ship.fun.k) p.x = x + ox + 1.8; }); expect(h.ends()[0]).toMatchObject({ what: "tea", does: "gone" }); expect(h.book("ann")).toBe(n);
  });
  it("makes a party of enough of them, with a photo and a new room for everybody", () => {
    const h = aboard(8, "ann", "bob"), { sim } = h, of = sim.rules.party, parties = () => h.fx.filter((f) => f.k === "party") as (Fx & { k: "party" })[]; h.run(0.2); expect(sim.state.eve).toMatchObject({ n: 0, of, left: 0 });
    for (let i = 1; i < of; i++) { sim.evening.star(); expect(sim.state.eve).toMatchObject({ n: i, left: 0 }); expect(sim.loot.ledger.eve).toBe(i); }
    sim.evening.star(); expect(sim.state.eve.left).toBe(sim.rules.partyLasts); expect(sim.loot.ledger.eve).toBe(0);
    let photo = false; h.run(sim.rules.partyLasts - 1, () => { photo ||= h.ship.fun.k === "photo"; expect(["", "photo"]).toContain(h.ship.fun.k); }); expect(photo).toBe(true); expect(sim.state.shared).toHaveLength(0);
    h.run(1.5); expect(sim.state.eve).toMatchObject({ n: 0, left: 0 }); expect(sim.state.shared).toHaveLength(1); expect(parties().map((f) => f.does)).toEqual([...Array(of).fill("star"), "start", "gift"]); expect(parties().at(-1)!.what).toBe(sim.state.shared[0]);
    // The next one counts from the start again, and a photo during the party did not count.
    sim.evening.star(); expect(sim.state.eve.n).toBe(1);
  });
  it("counts what you catch, remembers it, and never breaks on an old save", () => {
    const h = aboard(9, "ann"); h.begin("parcel"); h.run(1); h.go("ann"); h.run(0.1); expect(h.sim.state.eve.n).toBe(1);
    for (const [saved, n] of [[undefined, 0], [3, 3], [99, h.sim.rules.party - 1], ["x", 0], [-4, 0]] as const) { h.sim.evening.load(saved); expect(h.sim.state.eve.n).toBe(n); }
  });
  it("gives a sticker when all rooms are found", () => {
    const h = aboard(10, "ann"), { sim } = h; while (sim.loot.gift()) { /* until nothing is left */ } const n = h.book("ann"); for (let i = 0; i < sim.rules.party; i++) sim.evening.star(); h.run(sim.rules.partyLasts + 1);
    expect(h.book("ann")).toBeGreaterThan(n); expect((h.fx.filter((f) => f.k === "party").at(-1) as Fx & { k: "party" }).what).toBe("");
  });
});

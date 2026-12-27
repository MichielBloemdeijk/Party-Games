import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { FOUND_ART, BAG_ART } from "../art.ts";
import { defaultContent } from "../library.ts";
import { land } from "../move.ts";
import { CAMP, LOST, MUSEUM, TOLL, VAN, WASH } from "../outings.ts";
import { ROUND, vanAt, type OutpostDeed } from "../outposts.ts";
import { PLACES, berth, heightOf } from "../places.ts";
import type { Fx } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const NAMES = { ann: "Ann", bob: "Bob", cy: "Cy" } as const;
function space(files = new Map<string, unknown>()) {
  const told: [string, string, unknown][] = [], fx: Fx[] = [], keep = { read: (id: string) => files.get(id) ?? null, write: (id: string, make: () => unknown) => { files.set(id, structuredClone(make())); } };
  const sim = new ShipSim({ rng: rngFrom(5), content: defaultContent(), keep, emit: (f) => fx.push(f), tell: (...a) => told.push(a) });
  for (const [id, name] of Object.entries(NAMES)) { sim.addPlayer(id, name); sim.enter(id); sim.order(id, { k: "home" }); }
  const p = (id: string) => sim.state.players.get(id)!, own = (id: string) => sim.state.ships.get(id)!, wait = (s: number) => { for (let i = 0; i < s * 30; i++) sim.tick(1 / 30); };
  /** Parks somebody's ship and puts them on the place. */
  const out = (id: string, on: number) => { wait(0.2); const q = PLACES[on - 1]; Object.assign(own(id), { x: q.x, y: q.y - berth(q), at: on, goes: 0 }); expect(sim.order(id, { k: "out" })).toBe(true); };
  /** Walks up to something and uses it. Returns what everybody there reads. */
  const use = (id: string, does: OutpostDeed, n?: number) => {
    wait(0.1);
    const q = PLACES[p(id).on - 1], i = q.uses.findIndex((u) => u.does === does && (n === undefined || (u.n ?? 0) === n)), at = q.uses[i].at, h = heightOf(q, ...at);
    Object.assign(p(id), { x: at[0] * h, y: at[1] * h, z: at[2] * h, vx: 0, vy: 0, vz: 0, ground: true });
    fx.length = 0;
    expect(sim.order(id, { k: "touch", n: i })).toBe(true);
    const f = fx.find((f) => f.k === "touch") as Extract<Fx, { k: "touch" }>;
    return f.say ?? q.uses[i].says[f.v % q.uses[i].says.length];
  };
  const heard = (id: string) => told.filter(([to, k]) => to === id && k === "toast").map(([, , t]) => String(t));
  return { sim, told, fx, p, own, wait, out, use, heard, files };
}

describe("the six small places", () => {
  it("have room to fly between them, also when the van comes by", () => {
    for (const [i, a] of PLACES.entries()) for (const b of PLACES.slice(i + 1)) if (a !== PLACES[VAN - 1] && b !== PLACES[VAN - 1]) expect(Math.hypot(a.x - b.x, a.y - b.y), `${a.name} and ${b.name}`).toBeGreaterThan(berth(a) + berth(b) + 6);
    const van = PLACES[VAN - 1];
    for (let s = 0; s < ROUND; s += 2) {
      const [x, y] = vanAt(s), [nx, ny] = vanAt(s + 0.5);
      expect(Math.hypot(nx - x, ny - y)).toBeLessThan(0.52);
      for (const q of PLACES) if (q !== van) expect(Math.hypot(q.x - x, q.y - y), `the van and ${q.name}`).toBeGreaterThan(q.r + van.r + 8);
    }
  });
  it("can be walked: whoever lands has free ground, and everything is within reach", () => {
    for (const q of PLACES.slice(LOST - 1)) for (const u of q.uses) {
      const block = q.solids.find((s) => Math.acos(Math.min(1, s.at[0] * u.at[0] + s.at[1] * u.at[1] + s.at[2] * u.at[2])) * q.r < s.r);
      expect(block ? block.r + 0.35 : 0, `${q.name}: ${u.label}`).toBeLessThan(2.9);
    }
    const p = { x: 0, y: 0, z: 0 } as never as Parameters<typeof land>[0];
    for (const q of PLACES.slice(LOST - 1)) for (const a of [-0.4, 0, 0.4]) { land(p, q, a); const l = Math.hypot(p.x, p.y, p.z); for (const s of q.solids) expect(Math.acos((p.x * s.at[0] + p.y * s.at[1] + p.z * s.at[2]) / l) * q.r, q.name).toBeGreaterThan(s.r + 0.3); }
  });
  it("hide a sticker each, that is never in a bag", () => {
    const g = space();
    expect(new Set(FOUND_ART).size).toBe(6);
    expect(FOUND_ART.some((a) => a < 0 || BAG_ART.includes(a))).toBe(false);
    for (let on = LOST; on <= CAMP; on++) {
      g.out("ann", on);
      expect(g.use("ann", "find")).toMatch(/^Ann found a sticker/);
      expect(g.use("ann", "find")).not.toMatch(/found/);
      g.sim.order("ann", { k: "in" });
    }
    const album = g.told.filter(([id, k]) => id === "ann" && k === "album").at(-1)![2] as { album: number[] };
    expect(FOUND_ART.every((a) => album.album.includes(a))).toBe(true);
  });
  it("lost property gives you a number, and somebody else is called", () => {
    const g = space();
    g.out("ann", LOST); g.out("bob", LOST);
    expect(g.use("ann", "number")).toBe("Ann has number 4712. It is now number 3.");
    expect(g.use("bob", "ring")).toMatch(/^DING! Ann/);
    expect(g.p("ann").vz).toBeGreaterThan(0);
    expect(g.use("bob", "ring")).toMatch(/^DING/);
    expect(g.sim.state.out.lost.length).toBe(9);
    g.sim.outings.lost("fan", "Bob");
    expect(g.sim.state.out.lost[0].name).toBe("Bob");
    expect(g.use("bob", "form")).not.toMatch(/STAMP/);
  });
  it("the museum has a statue for everybody who wrote a law, also after a restart", () => {
    const files = new Map<string, unknown>(), g = space(files);
    const laws = [{ by: "ann", name: "Ann", color: 2, title: "Nobody may walk" }, { by: "eve", name: "Eve", color: 3, title: "More sheep" }, { by: "ann", name: "Ann", color: 2, title: "Cheese is money" }, { by: 3 }, null];
    g.sim.onSay("war", "c1", { k: "chapter", ranking: ["ann", "bob", "cy"], laws });
    g.sim.onSay("war", "c2", { k: "chapter", ranking: ["ann", "bob", "cy"], laws });
    expect([...g.sim.state.out.statues].map((s) => [s.name, s.laws, s.law])).toEqual([["Ann", 2, "Cheese is money"], ["Eve", 1, "More sheep"]]);
    g.out("bob", MUSEUM);
    expect(g.use("bob", "statue", 0)).toContain("Cheese is money");
    expect(g.use("bob", "statue", 5)).toContain("Reserved");
    expect(g.use("bob", "hat", 0)).toContain("on their head");
    expect(g.heard("ann").at(-1)).toContain("on your statue");
    const again = space(files);
    expect([...again.sim.state.out.statues].map((s) => [s.name, s.hat])).toEqual([["Ann", g.sim.state.out.statues[0].hat], ["Eve", ""]]);
    expect(g.sim.state.out.statues[0].hat).not.toBe("");
  });
  it("the van drives on with everybody on it and every ship at it, and waits for guests", () => {
    const g = space(), o = g.sim.state.out;
    g.out("ann", VAN); g.out("bob", VAN);
    const x = o.vanX, y = o.vanY, sx = g.own("ann").x - x, sy = g.own("ann").y - y;
    g.wait(10);
    expect(Math.hypot(o.vanX - x, o.vanY - y)).toBeGreaterThan(20);
    expect(Math.hypot(g.own("ann").x - o.vanX - sx, g.own("ann").y - o.vanY - sy)).toBeLessThan(0.01);
    expect(g.p("ann").on).toBe(VAN);
    g.use("bob", "wheel");
    expect(o.vanBack).toBe(true);
    expect(g.p("ann").ground).toBe(false);
    // Cy comes after it, from the ground at home.
    expect(g.sim.order("cy", { k: "go", to: VAN })).toBe(true);
    for (let i = 0; i < 60 && g.own("cy").at !== VAN; i++) { g.wait(1); }
    expect(g.own("cy").at).toBe(VAN);
  });
  it("the toll gate counts who flies around it, and a shut gate stops who flies through", () => {
    const g = space(), gate = PLACES[TOLL - 1], s = g.own("ann"), o = g.sim.state.out;
    const pass = (dx: number) => { g.p("ann").seat = 1; Object.assign(s, { x: gate.x + dx, y: gate.y - 30, at: 0, goes: 0, a: 0 }); g.wait(0.1); s.y = gate.y - 1; g.wait(0.1); g.sim["holds"].get("ann")!.motion.vy = 9; g.wait(1); return s.y > gate.y; };
    expect(pass(-40)).toBe(true);
    expect([o.around, g.heard("ann").at(-1)]).toEqual([1, "You flew around the toll gate. Everybody does."]);
    g.wait(13);
    expect(pass(20)).toBe(true);
    expect(g.heard("ann").at(-1)).toBe("The gate opens by itself. You could have paid.");
    g.wait(13);
    g.out("bob", TOLL);
    expect(g.use("bob", "gate")).toMatch(/^Bob shuts/);
    expect(pass(20)).toBe(false);
    expect(g.heard("ann").at(-1)).toMatch(/^BONK. Bob/);
    expect(g.use("bob", "pay")).toContain("Bob");
    g.wait(1);
    expect(pass(20)).toBe(true);
    expect(o.paid).toBe(1);
  });
  it("the car wash cleans every ship, and leaves one advert", () => {
    const g = space();
    g.out("ann", WASH); g.out("bob", WASH);
    const before = g.own("ann").stickers.size;
    expect(g.use("bob", "wash")).toContain("advert");
    expect([g.own("ann").foam, g.own("bob").foam]).toEqual([45, 45]);
    expect(g.own("ann").stickers.size).toBe(before + 1);
    expect(g.use("ann", "wash")).toContain("foaming");
    g.wait(47);
    expect(g.own("ann").foam).toBe(0);
    g.use("ann", "wash");
    expect(g.own("ann").stickers.size).toBe(before + 1);
  });
  it("at the campfire stories are about who is there, and the song goes on with the next singer", () => {
    const g = space();
    g.out("ann", CAMP); g.out("bob", CAMP);
    for (let i = 0; i < 10; i++) { const t = g.use(i % 2 ? "ann" : "bob", "story"); expect(t).toContain("Ann"); expect(t).toContain("Bob"); }
    expect(g.use("ann", "sing")).toBe("Ann: We flew away without a map,");
    expect(g.use("bob", "sing")).toBe("Bob: the sheep is at the wheel,");
    g.use("ann", "wood");
    expect(g.p("bob").ground).toBe(false);
  });
  it("bots come along, and go home when nobody real is left", () => {
    const g = space();
    g.sim.setBots(2);
    g.sim.state.botMode = "walk";
    g.wait(1);
    const bots = [...g.sim.state.players].filter(([, p]) => p.bot);
    expect(bots.length).toBe(2);
    for (const [id] of bots) g.sim.order(id, { k: "visit", id: "ann" });
    g.out("ann", CAMP);
    g.wait(20);
    expect(bots.some(([, p]) => p.on === CAMP)).toBe(true);
    g.wait(40);
    expect(g.fx.some((f) => f.k === "touch" && f.id !== "ann")).toBe(true);
    g.sim.order("ann", { k: "in" });
    g.wait(2);
    expect(bots.every(([, p]) => !p.on)).toBe(true);
  });
});

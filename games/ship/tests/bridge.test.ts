import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { FREE_ART } from "../art.ts";
import { bridgeOf, counted, words } from "../bridge.ts";
import { ensureBridge, newRoom } from "../build.ts";
import { findAim } from "../client/aim.ts";
import { DECO } from "../deco.ts";
import { defaultContent } from "../library.ts";
import { C } from "../parts.ts";
import { PIECES } from "../pieces.ts";
import { Ship } from "../schema.ts";
import { ShipSim } from "../sim.ts";

function world(...who: string[]): { sim: ShipSim; told: string[] } {
  const told: string[] = [], sim = new ShipSim({ rng: rngFrom(5), content: defaultContent(), emit: () => {}, tell: (_id, type, d) => { if (type === "toast") told.push(String(d)); } });
  for (const id of who) { sim.addPlayer(id, id); sim.enter(id); sim.order(id, { k: "home" }); }
  return { sim, told };
}
const WORN = { x: 200, y: 100, z: 0, nx: 100, ny: 20, nz: 0, turn: 0, size: 20, on: 1 };

describe("the bridge", () => {
  it("is on every ship, with a table, a chair and a mirror, and does not count as a room", () => {
    const { sim } = world("ann"), s = sim.state.ships.get("ann")!, r = bridgeOf(s)!;
    expect(r).toBeTruthy();
    expect(counted(s).length).toBe(s.rooms.size - 1);
    const here = [...s.pieces.values()].filter((p) => Math.abs(p.x / 1000 - r.x * C) < C / 2 && Math.abs(p.y / 1000 - r.y * C) < C / 2).map((p) => p.what);
    for (const what of ["holo", "captain", "mirror", "trophies"]) expect(here, what).toContain(what);
  });
  it("lets you use the mirror and cabinet beside the map, even on your turn", () => {
    const { sim } = world("ann"), s = sim.state.ships.get("ann")!, p = sim.state.players.get("ann")!;
    sim.order("ann", { k: "bridge" });
    for (const what of ["mirror", "trophies", "holo"]) {
      const [id, piece] = [...s.pieces].find(([, q]) => q.what === what)!;
      const aim = Math.atan2(piece.y / 1000 - p.y, piece.x / 1000 + s.slot * 100 - p.x);
      for (const turn of [true, false]) {
        const a = findAim(sim.state, s, p, { x: p.x, y: p.y, z: p.z, aim, pitch: -0.05 }, turn);
        expect(a?.order, what).toEqual({ k: "use", id: Number(id), n: 0 });
      }
    }
  });
  it("is added to a ship from before there were bridges, once", () => {
    const s = new Ship(); let n = 0;
    s.rooms.set("1", newRoom({ part: "bathtub", x: 0, y: 0 })); s.rooms.set("2", newRoom({ part: "plank", x: 0, y: 1 }));
    const uid = () => String(10 + n++);
    expect(ensureBridge(s, uid)).toBe(true);
    expect(s.rooms.size).toBe(3);
    ensureBridge(s, uid);
    expect([...s.rooms.values()].filter((r) => r.part === "bridge").length).toBe(1);
  });
  it("can't be folded up, and brings you there from every place", () => {
    const { sim } = world("ann"), s = sim.state.ships.get("ann")!, r = bridgeOf(s)!, p = sim.state.players.get("ann")!;
    expect(sim.order("ann", { k: "remove", x: r.x, y: r.y })).not.toBe(true);
    expect(sim.order("ann", { k: "bridge" })).toBe(true);
    expect(Math.hypot(p.x - s.slot * 100 - r.x * C, p.y - r.y * C)).toBeLessThan(C * 0.75);
  });
});
describe("making it yours", () => {
  it("puts a theme in one room, and only one that exists", () => {
    const { sim } = world("ann"), s = sim.state.ships.get("ann")!, [id, r] = [...s.rooms][0];
    expect(sim.order("ann", { k: "paint", id, color: 0, look: 0, theme: 3 })).toBe(true);
    expect(r.theme).toBe(3);
    sim.meta.get("ann")!.orders = 12;
    expect(sim.order("ann", { k: "paint", id, color: 0, look: 0, theme: 99 })).not.toBe(true);
    expect(r.theme).toBe(3);
  });
  it("knows every decoration as a piece, and cleans up what is written on a sign", () => {
    for (const what of Object.keys(DECO)) expect(PIECES[what], what).toBeTruthy();
    expect(words("  MOON\n\u0007  BAR  ")).toBe("MOON BAR");
    expect([...words("a very long sentence on a small sign")].length).toBeLessThanOrEqual(14);
    expect(words({ no: 1 })).toBe("");
  });
  it("sticks things on people who like it, not on others, and takes them off again", () => {
    const { sim } = world("ann", "bob"), art = FREE_ART[0], ann = sim.state.players.get("ann")!;
    expect(sim.order("bob", { k: "wear", id: "ann", art, ...WORN })).toBe(false);
    sim.order("bob", { k: "visit", id: "ann" });
    const bob = sim.state.players.get("bob")!; Object.assign(bob, { x: ann.x + 1, y: ann.y, z: ann.z });
    expect(sim.order("bob", { k: "wear", id: "ann", art, ...WORN })).toBe(true);
    expect(ann.worn[0].by).toBe("bob"); expect(ann.worn[0].on).toBe(1);
    ann.calm = true; sim.meta.get("bob")!.orders = 12;
    expect(sim.order("bob", { k: "wear", id: "ann", art, ...WORN })).toBe(false);
    // On yourself always works.
    expect(sim.order("ann", { k: "wear", id: "ann", art, ...WORN, on: 0 })).toBe(true);
    expect(sim.order("ann", { k: "wear", id: "ann", art, ...WORN, on: 5 })).toBe(false);
    expect(sim.order("ann", { k: "wipe" })).toBe(true);
    expect(ann.worn.length).toBe(0);
  });
});

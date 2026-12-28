import { describe, expect, it } from "vitest";
import { counted } from "../bridge.ts";
import { rngFrom } from "../../../core/shared/random.ts";
import { roomAt } from "../deck.ts";
import { LIFT, hang } from "../glove.ts";
import { defaultContent } from "../library.ts";
import type { Fx } from "../schema.ts";
import { ShipSim } from "../sim.ts";

/** The ship of Ann, with Bob in her shed: the first ship has it on the left of the seat. */
function ship(files = new Map<string, () => unknown>()) {
  const told: [string, string, unknown][] = [], fx: Fx[] = [], keep = { read: () => null, write: (id: string, make: () => unknown) => { files.set(id, make); } };
  const sim = new ShipSim({ rng: rngFrom(5), content: defaultContent(), keep, emit: (f) => fx.push(f), tell: (...a) => told.push(a) });
  for (const id of ["ann", "bob"]) { sim.addPlayer(id, id === "ann" ? "Ann" : "Bob"); sim.enter(id); }
  const p = (id: string) => sim.state.players.get(id)!, own = sim.state.ships.get("ann")!, d = () => sim.deck("ann")!, wait = (s: number) => { for (let i = 0; i < s * 30; i++) sim.tick(1 / 30); };
  sim.order("bob", { k: "visit", id: "ann" });
  const at = (id: string, x: number, y: number) => Object.assign(p(id), { x: x * 3 + d().ox + 0.9, y: y * 3 + 0.9, z: 0, vx: 0, vy: 0, vz: 0, ground: true });
  const walk = (id: string, s: number, mx: number, my: number) => { for (let i = 0; i < s * 60; i++) sim.apply(id, { mx, my, aim: 0, pitch: 0, jump: false }, 1 / 60); };
  const room = (part: string) => { const r = [...own.rooms.values()].find((r) => r.part === part)!; return [r.x, r.y]; };
  at("ann", 0, 0); at("bob", -1, 0);
  return { sim, told, fx, p, own, d, wait, at, walk, room, files };
}
const move = (x: number, y: number, toX: number, toY: number) => ({ k: "move", x, y, toX, toY });

describe("the glove that takes a whole room", () => {
  it("brings the room, its furniture, its stickers, what lies in it and who is in it", () => {
    const g = ship(), id = [...g.own.rooms].find(([, r]) => r.part === "shed")![0], inside = [...g.own.pieces].filter(([, p]) => p.x < -1500).map(([k, p]) => [k, p.x, p.y] as const);
    expect(inside.length).toBeGreaterThan(1);
    expect(g.sim.order("bob", { k: "stick", to: Number(id), art: 1, x: -1440, y: 0, z: 1500, nx: 127, ny: 0, nz: 0, turn: 0, size: 60 })).toBe(true);
    const lies = [...g.sim.state.ships.get("ann")!.things.values()].filter((t) => t.x < -1.5).length;
    expect(g.sim.order("ann", move(-1, 0, -1, -1))).toBe(true);
    expect([g.own.lift, g.own.liftS, g.room("shed")]).toEqual([Number(id), LIFT[0] * 10, [-1, 0]]);
    expect(g.told.some(([k, , t]) => k === "bob" && t === "Ann moves this room. You are still in it.")).toBe(true);
    g.wait(LIFT[0] / 2);
    // Bob walks around in the air, but not out of the door.
    g.walk("bob", 2, 1, 0);
    expect(roomAt(g.d(), g.p("bob").x - g.d().ox, g.p("bob").y)?.[1].part).toBe("shed");
    g.wait(LIFT[0]);
    expect([g.own.lift, g.room("shed")]).toEqual([0, [-1, -1]]);
    expect(roomAt(g.d(), g.p("bob").x - g.d().ox, g.p("bob").y)?.[1].part).toBe("shed");
    expect(roomAt(g.d(), g.p("ann").x - g.d().ox, g.p("ann").y)?.[1].part).toBe("bathtub");
    // Furniture may shrink a little in its new place, so that everybody can pass.
    for (const [k, x, y] of inside) expect(Math.hypot(g.own.pieces.get(k)!.x - x, g.own.pieces.get(k)!.y - y + 3000)).toBeLessThan(500);
    expect([...g.own.stickers.values()].some((s) => s.to === Number(id))).toBe(true);
    expect([...g.own.things.values()].filter((t) => t.x < -1.5 && t.y < -1.5).length).toBe(lies);
    expect(g.fx.filter((f) => f.k === "thump")).toEqual([{ k: "thump", ship: "ann", x: -1, y: -1 }]);
    // Then the doors are open again: into the room with the engine.
    g.at("bob", -1, -1);
    g.walk("bob", 3, 1, 0);
    expect(roomAt(g.d(), g.p("bob").x - g.d().ox, g.p("bob").y)?.[1].part).toBe("rocket");
    // And back is one undo.
    g.sim.order("ann", { k: "back" });
    expect(g.room("shed")).toEqual([-1, 0]);
  });
  it("is quicker when nobody is in it", () => {
    const g = ship();
    g.at("bob", 0, 1);
    g.sim.order("ann", move(-1, 0, -1, -1));
    expect(g.own.liftS).toBe(LIFT[1] * 10);
    g.wait(LIFT[1] + 0.1);
    expect(g.room("shed")).toEqual([-1, -1]);
  });
  it("only does what a ship can do", () => {
    const g = ship(), why = () => g.told.at(-1)![2];
    expect(g.sim.order("ann", move(-1, 0, 0, 1))).toBe(false);
    expect(why()).toBe("There is a room already.");
    expect(g.sim.order("ann", move(0, 0, 2, 0))).toBe(false);
    expect(why()).toContain("falls in two");
    expect(g.sim.order("ann", move(-1, 0, 2, -2))).toBe(false);
    expect(g.sim.order("ann", move(-1, 0, -3, 0))).toBe(false);
    for (const bad of [move(2, 2, 2, 1), { k: "move" }, { k: "move", x: "a", y: 0, toX: 1, toY: 1 }, move(-1, 0, -1, 0)]) expect(g.sim.order("ann", bad)).toBe(false);
    expect([g.own.lift, counted(g.own).length]).toEqual([0, 6]);
    // Nobody moves the rooms of somebody else.
    g.sim.order("bob", move(-1, 0, -1, -1));
    expect(g.own.lift).toBe(0);
  });
  it("survives everything that can happen in the meantime", () => {
    const g = ship();
    // Somebody leaves the room halfway, for good.
    g.sim.order("ann", move(-1, 0, -1, -1));
    g.wait(1);
    g.sim.removePlayer("bob");
    g.wait(LIFT[0]);
    expect(g.room("shed")).toEqual([-1, -1]);
    // Building goes on at once, and never puts two rooms in one place.
    g.sim.order("ann", move(-1, -1, -1, 1));
    expect(g.sim.order("ann", { k: "add", part: "sheep", x: -1, y: 1 })).toBe(false);
    expect([g.own.lift, g.room("shed")]).toEqual([0, [-1, 1]]);
    // Undo in the air puts it back.
    g.sim.order("ann", move(-1, 1, -1, 0));
    g.sim.order("ann", { k: "back" });
    g.wait(LIFT[0]);
    expect([g.own.lift, g.room("shed")]).toEqual([0, [-1, 1]]);
    // The seat goes too, with whoever sits in it, and the ship keeps flying.
    const seat = Number([...g.own.pieces].find(([, p]) => p.what === "bathtub" && !p.out)![0]);
    g.at("ann", 0, 0);
    expect(g.sim.order("ann", { k: "use", id: seat, n: 0 })).toBe(true);
    g.sim.order("ann", { k: "add", part: "chair", x: 0, y: 0 });
    // The owner leaves while the room is up.
    g.sim.order("ann", move(-1, 1, -1, 0));
    g.sim.removePlayer("ann");
    g.wait(LIFT[0]);
    expect(g.sim.state.ships.has("ann")).toBe(false);
  });
  it("sets off and comes down gently", () => {
    expect([hang(0).up, hang(0).way]).toEqual([0, 0]);
    expect([hang(1).up, hang(1).way]).toEqual([0, 1]);
    // It never slides through the ship.
    for (let t = 0; t <= 1; t += 0.02) if (hang(t).way > 0.02 && hang(t).way < 0.98) expect(hang(t).up).toBeGreaterThan(2.9);
  });
});

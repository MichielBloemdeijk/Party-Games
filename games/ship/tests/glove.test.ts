import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { shake, newRoom, furnish, refit } from "../build.ts";
import { deckOf, isFree } from "../deck.ts";
import { wayOut } from "../glove.ts";
import { PART_IDS } from "../parts.ts";
import { PLACES, heightOf } from "../places.ts";
import { IDLE, type Order } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / 60;
/** Ann and Bob stand opposite each other in the ship of Ann. */
function pair(seed = 5) {
  const told: [string, string, unknown][] = [], sim = new ShipSim({ rng: rngFrom(seed), tell: (...a) => told.push(a) });
  for (const id of ["ann", "bob"]) { sim.addPlayer(id, id); sim.enter(id); }
  const ann = sim.state.players.get("ann")!, bob = sim.state.players.get("bob")!;
  const run = (s: number, o: { ann?: object; bob?: object } = {}) => { for (let t = 0; t < s; t += DT) { sim.apply("ann", { ...IDLE, aim: ann.aim, pitch: ann.pitch, ...o.ann }, DT); sim.apply("bob", { ...IDLE, aim: bob.aim, ...o.bob }, DT); sim.tick(DT); } };
  const act = (id: string, o: Order) => { sim.meta.get(id)!.orders = 12; return sim.order(id, o); };
  act("ann", { k: "home" }); act("bob", { k: "visit", id: "ann" });
  /** Puts Bob in front of Ann, in the sheep-free corner of the plank room. */
  const face = () => { const d = sim.deck("ann")!; Object.assign(ann, { x: d.ox - 0.6, y: 3, z: 0, aim: 0, pitch: 0, on: 0, seat: 0, tumble: false }); Object.assign(bob, { x: d.ox + 1, y: 3, z: 0, vx: 0, vy: 0, vz: 0, on: 0, seat: 0, tumble: false }); };
  face();
  return { sim, ann, bob, run, act, told, face };
}

describe("the giant glove", () => {
  it("grabs somebody, holds them in front of you and throws them", () => {
    const { ann, bob, run, act, sim } = pair();
    expect(act("ann", { k: "glove", id: "bob" })).toBe(true);
    expect([ann.grip, bob.held, ann.glove]).toEqual(["bob", "ann", true]);
    run(0.5, { bob: { mx: 1 }, ann: { aim: 2, pitch: 0 } });
    // Bob can't walk, and hangs where Ann looks.
    expect(Math.atan2(bob.y - ann.y, bob.x - ann.x)).toBeCloseTo(2, 0);
    expect(bob.z).toBeGreaterThan(0.2);
    expect(act("ann", { k: "throw" })).toBe(true);
    expect([ann.grip, bob.held, bob.tumble]).toEqual(["", "", true]);
    run(4);
    expect([bob.tumble, bob.ground]).toEqual([false, true]);
    expect(wayOut(sim.deck("ann")!, bob)).toBe(true);
    // Not again right away.
    expect(act("ann", { k: "glove", id: "bob" })).toBe(true);
    expect(ann.grip).toBe("");
  });
  it("never throws anybody where they can't walk away, in any ship", () => {
    const { sim, ann, bob, run, act } = pair(), rng = rngFrom(17), ship = sim.state.ships.get("ann")!;
    let far = 0;
    for (let i = 0; i < 60; i++) {
      if (i % 3 === 0) {
        ship.rooms.clear(); ship.pieces.clear();
        shake(rng, PART_IDS, sim.rules).forEach((q, n) => { ship.rooms.set(String(900 + n), newRoom(q)); furnish(q).forEach((p, m) => ship.pieces.set(String(2000 + n * 20 + m), p)); });
        refit(ship);
        (sim as unknown as { rebuilt(id: string): void }).rebuilt("ann");
      }
      act("ann", { k: "home" }); act("bob", { k: "visit", id: "ann" });
      const d = deckOf(ship);
      Object.assign(ann, { aim: Math.atan2(bob.y - ann.y, bob.x - ann.x), pitch: -0.2 });
      const glove = sim.glove as unknown as { hands: Map<string, { rest: number; wait: number }> };
      for (const h of glove.hands.values()) h.rest = h.wait = 0;
      act("ann", { k: "glove", id: "bob" });
      expect(ann.grip).toBe("bob");
      run(0.2, { ann: { aim: rng() * 6.28, pitch: rng() * 1.8 - 0.8 } });
      const from = [bob.x, bob.y];
      act("ann", { k: "throw" });
      for (let k = 0; k < 8; k++) { run(1); if (!bob.tumble) break; }
      expect(bob.tumble).toBe(false);
      expect(wayOut(d, bob)).toBe(true);
      far = Math.max(far, Math.hypot(bob.x - from[0], bob.y - from[1]));
    }
    expect(far).toBeGreaterThan(3);
  }, 60_000);
  it("lets go of who wriggles, and by itself", () => {
    const { ann, bob, run, act } = pair();
    act("ann", { k: "glove", id: "bob" });
    for (let i = 0; i < 3; i++) { run(0.1); expect(bob.held).toBe("ann"); run(0.1, { bob: { jump: true } }); }
    expect([bob.held, ann.grip]).toEqual(["", ""]);
    const again = pair();
    again.act("ann", { k: "glove", id: "bob" });
    again.run(5);
    expect([again.bob.held, again.bob.tumble]).toEqual(["", false]);
  });
  it("leaves alone who flies, who builds and who wants that", () => {
    const { sim, ann, bob, act, told, face, run } = pair();
    act("bob", { k: "calm", on: true });
    act("ann", { k: "glove", id: "bob" });
    expect(ann.grip).toBe("");
    expect(told.at(-1)![2]).toContain("left alone");
    run(1); act("bob", { k: "calm", on: false }); act("ann", { k: "calm", on: true });
    act("ann", { k: "glove", id: "bob" });
    expect(ann.grip).toBe("");
    act("ann", { k: "calm", on: false }); run(1); face();
    bob.seat = 1;
    act("ann", { k: "glove", id: "bob" });
    expect(ann.grip).toBe("");
    bob.seat = 0; run(1); face();
    // Going home always works.
    act("ann", { k: "glove", id: "bob" });
    expect(ann.grip).toBe("bob");
    expect(act("bob", { k: "home" })).toBe(true);
    run(0.1);
    expect([bob.ship, bob.held, ann.grip, bob.tumble]).toEqual(["bob", "", "", false]);
    // And so does leaving.
    act("bob", { k: "visit", id: "ann" }); run(9); face();
    act("ann", { k: "glove", id: "bob" });
    expect(ann.grip).toBe("bob");
    sim.removePlayer("ann"); sim.tick(DT);
    expect(bob.held).toBe("");
  });
  it("takes loose things from further away, and not through a wall", () => {
    const { sim, ann, act, run } = pair(), d = sim.deck("ann")!;
    sim.state.players.get("bob")!.y = -3;
    sim.thing("ann", "crab");
    const [id, t] = [...sim.state.ships.get("ann")!.things].at(-1)!, r = (sim as unknown as { holds: Map<string, { rolls: Map<string, { x: number; y: number; z: number }> }> }).holds.get("ann")!.rolls.get(id)!;
    Object.assign(r, { x: 3.6, y: 3.4, z: 0.2 }); Object.assign(t, { x: 3.6, y: 3.4, z: 0.2 });
    ann.x = d.ox - 0.6; ann.y = 3; ann.aim = Math.atan2(0.4, 4.2); ann.pitch = -0.28;
    act("ann", { k: "glove", id });
    expect([ann.holds, ann.glove]).toEqual([id, true]);
    act("ann", { k: "throw" });
    run(0.05);
    expect([ann.holds, ann.glove]).toEqual(["", false]);
    // The square between the shed and the plank room is outside of the ship.
    run(1);
    Object.assign(r, { x: -3, y: 1.2, z: 0.2 }); Object.assign(t, { x: -3, y: 1.2, z: 0.2, by: "" });
    ann.x = d.ox - 1.1; ann.y = 3.6; ann.aim = Math.atan2(-2.4, -1.9); ann.pitch = -0.4;
    act("ann", { k: "glove", id });
    expect(ann.holds).toBe("");
  });
  it("also works on a small planet, where you always come down again", () => {
    const { ann, bob, act, run } = pair();
    for (const [i, place] of PLACES.entries()) {
      Object.assign(ann, { on: i + 1, seat: 0, x: 0, y: 0, z: place.r + 0.5, fx: 1, fy: 0, fz: 0, vx: 0, vy: 0, vz: 0, aim: 0, pitch: 0 });
      const l = place.r + 0.3;
      Object.assign(bob, { on: i + 1, seat: 0, x: Math.sin(2 / l) * l, y: 0, z: Math.cos(2 / l) * l, fx: 1, fy: 0, fz: 0, vx: 0, vy: 0, vz: 0 });
      act("ann", { k: "glove", id: "bob" });
      expect(ann.grip).toBe("bob");
      run(0.3); act("ann", { k: "throw" }); run(0.2);
      expect(bob.tumble).toBe(true);
      run(14);
      expect(bob.tumble).toBe(false);
      const u = Math.hypot(bob.x, bob.y, bob.z), high = u - heightOf(place, bob.x / u, bob.y / u, bob.z / u);
      expect(high).toBeGreaterThan(-0.05);
      expect(isFinite(bob.fx + bob.fy + bob.fz)).toBe(true);
    }
  });
});

import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { BAGS, CRATES, GATHER, SHOW } from "../crates.ts";
import type { About } from "../perks.ts";
import { ShipSim } from "../sim.ts";

/** A folder in memory, and the ship that uses it. Starting again is what a restart of the server does. */
function harbour(seed = 1) {
  const files = new Map<string, () => unknown>(), prizes: [string, number][] = [];
  const keep = { read: (id: string) => (files.has(id) ? JSON.parse(JSON.stringify(files.get(id)!())) : null), write: (id: string, make: () => unknown) => { files.set(id, make); } };
  const h = {
    sim: null as unknown as ShipSim, prizes,
    restart() {
      // Written down first, so that nothing of the old one stays alive.
      for (const [id, make] of [...files]) { const text = JSON.stringify(make()); files.set(id, () => JSON.parse(text)); }
      h.sim = new ShipSim({ rng: rngFrom(seed++), keep, tell: (id, type, d) => { if (type === "prizes") prizes.push([id, (d as unknown[]).length]); } });
      h.sim.toLobby();
    },
    come(...ids: string[]) { for (const id of ids) { h.sim.addPlayer(id, id); h.sim.meta.get(id)!.orders = 12; h.sim.order(id, { k: "mine" }); h.sim.order(id, { k: "board" }); } },
    say: (id: string, ranking: unknown) => h.sim.onSay("war", id, { k: "chapter", ranking }) as { ships: Record<string, About> } | null,
    /** Lets time pass. Returns whose crates were opened. */
    run(seconds: number, until = (): boolean => false) {
      const s = h.sim.state.show, opened: string[] = [];
      let was = "";
      for (let t = 0; t < seconds && !until(); t += 0.1) {
        h.sim.loot.tick(0.1);
        const now = s.step === "crate" ? `${s.n}${s.who}` : "";
        if (now && now !== was) opened.push(s.who);
        was = now;
      }
      return opened;
    },
    crates: (id: string) => h.sim.loot.cratesOf(id), kept: () => Object.values(h.sim.loot.ledger.people).reduce((n, p) => n + (p.kept?.length ?? 0), 0),
  };
  h.restart();
  return h;
}
const ALL = (CRATES + 1) * SHOW + GATHER + 5;

describe("a chapter of the war", () => {
  it("waits until somebody is there, and opens at once when everybody is", () => {
    const h = harbour(), show = h.sim.state.show;
    h.say("c1", ["ann", "bob"]);
    h.run(60);
    expect(show.step).toBe("");
    h.come("ann");
    h.run(GATHER - 2);
    expect(show.step).toBe("");
    h.come("bob");
    h.run(2.5);
    expect([show.step, show.prizes.length]).toEqual(["bags", BAGS * 2]);
    expect(h.run(ALL)[0]).toBe("ann");
    expect([show.step, h.crates("ann") + h.crates("bob"), h.sim.state.session]).toEqual(["", CRATES, 1]);
  });
  it("never opens twice, also not after a restart", () => {
    const h = harbour();
    h.come("ann");
    h.say("c1", ["ann"]); h.say("c1", ["ann"]);
    h.run(ALL);
    h.restart();
    h.come("ann");
    h.say("c1", ["ann"]);
    expect(h.run(ALL)).toEqual([]);
    expect(h.sim.state.session).toBe(1);
  });
  it("keeps bags and crates for people who are not there, and opens those when they come", () => {
    const h = harbour(4);
    h.come("ann");
    h.say("c1", ["bob", "cat", "ann"]);
    const opened = h.run(ALL);
    // The first crate is for the winner, who picks one of three when they are back.
    expect(new Set(opened)).toEqual(new Set(["ann"]));
    expect(h.crates("ann") + h.crates("bob") + h.crates("cat")).toBe(CRATES);
    expect(h.kept()).toBe(CRATES - opened.length);
    h.restart();
    h.come("bob");
    expect(h.prizes).toContainEqual(["bob", BAGS]);
    h.run(3);
    const show = h.sim.state.show;
    expect([show.step, show.who, show.n, show.options.length]).toEqual(["crate", "bob", 0, 3]);
    h.come("cat");
    h.run(ALL);
    expect(h.kept()).toBe(0);
    expect(Object.values(h.sim.loot.ledger.found)).toHaveLength(CRATES);
  });
  it("goes on where it was when the server stops halfway, or when somebody leaves", () => {
    const h = harbour(2);
    h.come("ann", "bob");
    h.say("c1", ["ann", "bob"]);
    h.run(ALL, () => h.sim.state.show.n === 1);
    // Ann is looking at three parts.
    h.restart();
    h.come("ann", "bob");
    h.run(ALL, () => h.sim.state.show.n === 2 && h.sim.state.show.step === "crate");
    h.sim.removePlayer("ann"); h.sim.removePlayer("bob");
    h.run(ALL);
    h.come("ann", "bob");
    h.run(ALL * 2);
    expect([h.kept(), h.crates("ann") + h.crates("bob"), Object.values(h.sim.loot.ledger.found).length, h.sim.state.session]).toEqual([0, CRATES, CRATES, 1]);
  });
  it("opens several chapters after each other", () => {
    const h = harbour(3);
    for (const c of ["c1", "c2", "c3"]) h.say(c, ["ann", "bob"]);
    h.come("ann", "bob");
    h.run(ALL * 3);
    expect([h.sim.state.session, h.crates("ann") + h.crates("bob"), h.sim.loot.ledger.waiting]).toEqual([3, CRATES * 3, []]);
  });
  it("tells what everybody's ship is good for, also of who is not there or never came", () => {
    const h = harbour();
    h.come("ann");
    for (const room of h.sim.state.ships.get("ann")!.rooms.values()) room.color = 7;
    const here = h.say("c1", ["ann", "eve"])!.ships;
    expect(here.ann.paint).toEqual(["#4cc9f0"]);
    expect(here.eve.perks).toEqual(here.ann.perks);
    h.sim.order("ann", { k: "shake" });
    const mine = h.say("c1", ["ann"])!.ships.ann;
    h.sim.removePlayer("ann");
    h.restart();
    expect(h.say("c1", ["ann"])!.ships.ann).toEqual(mine);
  });
  it("ignores nonsense", () => {
    const h = harbour();
    for (const what of [null, 3, {}, { k: "chapter" }, { k: "other", ranking: ["ann"] }]) expect(h.sim.onSay("war", "x", what)).toBe(null);
    expect(h.say("c1", [1, null, {}, ""])).toEqual({ ships: {} });
    expect(h.sim.loot.ledger.waiting).toEqual([]);
  });
  it("takes a visitor out of the menu to their own ship", () => {
    const h = harbour();
    h.come("ann", "bob");
    const { players, phase } = h.sim.state;
    expect([phase, players.get("ann")!.inGame, players.get("ann")!.ship, players.get("bob")!.ship]).toEqual(["playing", true, "ann", "bob"]);
  });
});

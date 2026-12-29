import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import type { Opened, Pile } from "../../../core/shared/loot.ts";
import { BAGS, CRATES } from "../crates.ts";
import type { About } from "../perks.ts";
import { ShipSim } from "../sim.ts";

/** A folder in memory, and the ship that uses it. Starting again is what a restart of the server does. */
function harbour(seed = 1) {
  const files = new Map<string, () => unknown>(), told: [string, Pile][] = [];
  const keep = { read: (id: string) => (files.has(id) ? JSON.parse(JSON.stringify(files.get(id)!())) : null), write: (id: string, make: () => unknown) => { files.set(id, make); } };
  const h = {
    sim: null as unknown as ShipSim, told, keep,
    restart() {
      // Written down first, so that nothing of the old one stays alive.
      for (const [id, make] of [...files]) { const text = JSON.stringify(make()); files.set(id, () => JSON.parse(text)); }
      h.sim = new ShipSim({ rng: rngFrom(seed++), keep, tell: (id, type, d) => { if (type === "loot") told.push([id, d as Pile]); } });
      h.sim.toLobby();
    },
    come(...ids: string[]) { for (const id of ids) { h.sim.addPlayer(id, id); h.sim.meta.get(id)!.orders = 12; h.sim.order(id, { k: "mine" }); h.sim.order(id, { k: "board" }); } },
    say: (id: string, ranking: unknown) => h.sim.onSay("war", id, { k: "chapter", ranking }) as { ships: Record<string, About> } | null,
    /** The front door says that a match is over. The first one won. */
    played: (id: string, ...ids: string[]) => h.sim.onSay("door", id, { k: "played", game: "splat", seconds: 200, players: ids.map((p, i) => ({ id: p, name: p.toUpperCase(), won: !i })) }),
    loot: (id: string, ask: object = {}) => h.sim.onSay("door", "x", { k: "loot", id, ...ask }) as unknown as Opened,
    /** Opens everything, and always takes the first part. */
    open(id: string) { let p = h.loot(id, { open: true }); const got = [...p.got]; while (p.offer.length) { p = h.loot(id, { pick: 0 }); got.push(...p.got); } return got; },
    boxes: (...ids: string[]) => ids.reduce((n, id) => n + h.loot(id).boxes, 0),
  };
  h.restart();
  return h;
}

describe("a chapter of the war", () => {
  it("brings everybody bags and boxes at once, whether they are there or not", () => {
    const h = harbour();
    h.come("ann");
    h.say("c1", ["bob", "ann", "cat"]);
    expect(["ann", "bob", "cat"].map((id) => h.loot(id).bags)).toEqual([BAGS, BAGS, BAGS]);
    expect([h.boxes("ann", "bob", "cat"), h.sim.state.session]).toEqual([CRATES, 1]);
    // The winner picks one of three.
    expect(h.loot("bob", { open: true }).offer).toHaveLength(3);
  });
  it("never counts twice, also not after a restart, and several come after each other", () => {
    const h = harbour();
    h.come("ann");
    h.say("c1", ["ann"]); h.say("c1", ["ann"]);
    h.restart();
    h.say("c1", ["ann"]);
    expect([h.boxes("ann"), h.sim.state.session]).toEqual([CRATES, 1]);
    h.say("c2", ["ann"]); h.say("c3", ["ann"]);
    expect([h.boxes("ann"), h.sim.state.session]).toEqual([CRATES * 3, 3]);
  });
  it("hands out what an older file still kept for a show", () => {
    const h = harbour(3);
    h.come("ann");
    h.keep.write("crates", () => ({ session: 2, found: {}, shared: [], heard: ["war:c1", "war:c2"], people: { ann: { crates: 1, owed: 2 }, bob: { crates: 0, owed: 0 } }, waiting: [["ann", "bob"]], now: { ranking: ["bob", "ann"], n: 2 } }));
    h.restart();
    // Two of the four boxes of the chapter that was going on had been opened, and one chapter still waited.
    expect([h.boxes("ann", "bob"), h.loot("ann").bags, h.loot("bob").bags, h.sim.loot.ledger.waiting, h.sim.loot.ledger.now]).toEqual([CRATES - 2 + CRATES, 2 + BAGS, BAGS, undefined, undefined]);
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
    for (const what of [null, 3, {}, { k: "chapter" }, { k: "loot" }, { k: "loot", id: 3 }, { k: "other", ranking: ["ann"] }]) expect(h.sim.onSay("war", "x", what)).toBe(null);
    expect(h.say("c1", [1, null, {}, ""])).toEqual({ ships: {} });
    expect(h.sim.loot.ledger.session).toBe(0);
  });
  it("takes a visitor out of the menu to their own ship", () => {
    const h = harbour();
    h.come("ann", "bob");
    const { players, phase } = h.sim.state;
    expect([phase, players.get("ann")!.inGame, players.get("ann")!.ship, players.get("bob")!.ship]).toEqual(["playing", true, "ann", "bob"]);
  });
});

describe("a match of another game", () => {
  it("fills your pile while you are away, and you can open it without coming aboard", () => {
    const h = harbour();
    expect(h.played("m1", "ann", "bob")).toBe(true);
    expect([h.loot("ann"), h.loot("bob")]).toMatchObject([{ bags: 1, boxes: 1, got: [], offer: [] }, { bags: 1, boxes: 0 }]);
    const got = h.open("ann");
    expect(got.map((p) => p.kind === "part")).toEqual([false, true]);
    expect(h.loot("ann")).toMatchObject({ bags: 0, boxes: 0, got: [], offer: [] });
    expect([...h.sim.state.players.keys()]).toEqual([]);
    // Everything is there when they come for the first time, also after a restart.
    h.restart(); h.come("ann");
    const { gold } = h.sim.state.ships.get("ann")!, person = h.sim.person("ann");
    expect([...gold]).toContain(got[1].what);
    const { kind, what } = got[0];
    if (kind === "stickers") expect(person.album).toEqual(expect.arrayContaining(what.split(",").map(Number)));
    if (kind === "thing") expect([...h.sim.state.ships.get("ann")!.pieces.values()].some((p) => p.what === what) || person.small.includes(what)).toBe(true);
    if (kind === "gold") expect(person.gold).toContain(what);
  });
  it("keeps the ship of somebody who opens from elsewhere", () => {
    const h = harbour();
    h.come("ann");
    h.sim.order("ann", { k: "shake" });
    const rooms = [...h.sim.state.ships.get("ann")!.rooms.values()].map((r) => `${r.part}${r.x},${r.y}`);
    h.sim.removePlayer("ann"); h.restart();
    for (let i = 0; i < 9; i++) h.played(`m${i}`, "ann", "bob");
    const got = h.open("ann");
    expect(got.length).toBe(18);
    h.restart(); h.come("ann");
    expect([...h.sim.state.ships.get("ann")!.rooms.values()].map((r) => `${r.part}${r.x},${r.y}`)).toEqual(rooms);
    for (const p of got) if (p.kind === "thing") expect(h.sim.person("ann").small).toContain(p.what);
  });
  it("tells whoever is aboard, and counts each match once", () => {
    const h = harbour();
    h.come("ann");
    h.played("m1", "ann"); expect(h.played("m1", "ann")).toBe(false);
    expect(h.told).toEqual([["ann", { bags: 1, boxes: 1, next: 4 }]]);
  });
});

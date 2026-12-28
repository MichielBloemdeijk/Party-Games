import { describe, expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { keepsakes } from "../client/postcards.ts";
import { GARDEN } from "../garden.ts";
import { GROUND, HOME, HOMES, MOST, RADIUS, homeAt, placeOf, plant, seedOf, spotOf, upright } from "../home.ts";
import { TALL, cross, dot, unit, type Vec } from "../move.ts";
import { UNIT, pieceOf } from "../pieces.ts";
import { PLACES, berth, heightOf } from "../places.ts";
import { Home, IDLE, type Fx, type Home as HomeState, type Order } from "../schema.ts";
import { ShipSim } from "../sim.ts";

const DT = 1 / 60;
/** A folder in memory, and the ships and planets in it. */
function space(seed = 1) {
  const files = new Map<string, () => unknown>(), told: [string, string][] = [], fx: Fx[] = [];
  const keep = { read: (id: string) => (files.has(id) ? JSON.parse(JSON.stringify(files.get(id)!())) : null), write: (id: string, make: () => unknown) => { files.set(id, make); } };
  const h = {
    sim: null as unknown as ShipSim, told, fx,
    restart() {
      for (const [id, make] of [...files]) { const text = JSON.stringify(make()); files.set(id, () => JSON.parse(text)); }
      h.sim = new ShipSim({ rng: rngFrom(seed++), keep, emit: (f) => fx.push(f), tell: (id, type, d) => { if (type === "toast") told.push([id, String(d)]); } });
      h.sim.startMatch();
    },
    come(...ids: string[]) { for (const id of ids) { h.sim.addPlayer(id, id); h.sim.enter(id); h.act(id, { k: "mine" }); } },
    act(id: string, o: Order) { h.sim.meta.get(id)!.orders = 12; return h.sim.order(id, o); },
    run(seconds: number) { for (let t = 0; t < seconds; t += DT) { for (const [id, p] of h.sim.state.players) if (!p.bot) h.sim.apply(id, { ...IDLE, aim: p.aim, pitch: p.pitch }, DT); h.sim.tick(DT); } },
    p: (id: string) => h.sim.state.players.get(id)!, home: (id: string) => h.sim.state.homes.get(id)!,
    find: (id: string, what: string) => Number([...h.home(id).pieces].find(([, p]) => p.what === what)![0]),
    /** Puts somebody next to a piece of the planet they are on. */
    beside(id: string, whose: string, what: string) { const q = h.home(whose).pieces.get(String(h.find(whose, what)))!, p = h.p(id), u = unit([q.x + 900, q.y + 300, q.z + 200]), l = heightOf(placeOf(whose, h.home(whose)), ...u); Object.assign(p, { x: u[0] * l, y: u[1] * l, z: u[2] * l, vx: 0, vy: 0, vz: 0, ground: true, tumble: false }); return h.find(whose, what); },
    news: (list: unknown[], names: Record<string, string> = {}) => h.sim.onSay("war", "x", { k: "news", names, list }),
  };
  h.restart();
  return h;
}
const far = (p: { x: number; y: number; z: number }) => Math.hypot(p.x, p.y, p.z);
const law = (n: string, who = "ann", title = "No jumping") => ({ n, k: "law", who: [who], title, text: "On Pluto" });
const at = (u: Vec, l = RADIUS) => { const q = upright(u, [1, 0, 0.2]).map((v) => Math.round(v * UNIT)); return { x: u[0] * l * 1000, y: u[1] * l * 1000, z: u[2] * l * 1000, qx: q[0], qy: q[1], qz: q[2], qw: q[3], size: 100, flip: false, color: 0, look: 0, out: false }; };

describe("a new planet", () => {
  it("follows each visit from the map, even if the ship is already yours", () => {
    const h = space();
    h.come("ann");
    h.news([], { ann: "Ann" });
    for (let i = 0; i < 2; i++) {
      expect(h.act("ann", { k: "board", home: "ann" })).toBe(true);
      expect(h.p("ann").on).toBe(HOME + h.home("ann").slot);
      expect(h.act("ann", { k: "board" })).toBe(true);
      expect([h.p("ann").on, h.p("ann").ship]).toEqual([0, "ann"]);
    }
  });

  it("is nice from the start, and never the same for two people", () => {
    const layouts = new Set<string>();
    for (let i = 0; i < 60; i++) {
      const h = new Home(), seed = seedOf(`somebody ${i}`);
      Object.assign(h, { seed, rev: 1 });
      plant(seed).forEach((p, n) => h.pieces.set(String(n + 1), p));
      const what = [...h.pieces.values()].map((p) => p.what), place = placeOf("x", h);
      for (const must of ["campfire", "mailbox", "flagpole", "pond", "nose", "hut"]) expect(what).toContain(must);
      expect(what.length).toBeGreaterThan(28);
      layouts.add(JSON.stringify([...h.pieces.values()].map((p) => [p.what, p.x])));
      // Everything stands on the ground, straight up.
      for (const p of h.pieces.values()) { const u = unit([p.x, p.y, p.z]); expect(Math.abs(far(p) / 1000 - heightOf(place, ...u))).toBeLessThan(0.01); }
      // Nothing stands in something else, except for people around the fire.
      for (const [n, a] of place.solids.entries()) for (const b of place.solids.slice(n + 1)) if (dot(a.at, b.at) < 0.9995) expect(Math.acos(Math.min(1, dot(a.at, b.at))) * RADIUS, what.join()).toBeGreaterThan(0.2);
      expect(place.can.length).toBeGreaterThan(5);
      expect(place.pads!.length).toBeGreaterThan(1);
    }
    expect(layouts.size).toBe(60);
  });
  it("has room in space, away from the other places and the ships that wait", () => {
    const all = Array.from({ length: HOMES }, (_, i) => spotOf(i));
    for (const [i, a] of all.entries()) {
      for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan((RADIUS + 6.5) * 2);
      for (const p of PLACES) expect(Math.hypot(a.x - p.x, a.y - p.y)).toBeGreaterThan(berth(p) + RADIUS + 6.5);
      for (let s = 0; s < 16; s++) expect(Math.hypot(a.x - ((s % 4) - 1.5) * 26, a.y + Math.floor(s / 4) * 26)).toBeGreaterThan(RADIUS + 17);
      expect(Math.hypot(a.x, a.y - 75) + RADIUS + 6.5).toBeLessThan(225);
    }
  });
  it("gives everybody one, bots too, with their name and colour", () => {
    const h = space();
    h.sim.setBots(2);
    h.come("ann", "bob");
    h.run(1);
    expect(h.sim.state.homes.size).toBe(h.sim.state.players.size);
    expect(new Set([...h.sim.state.homes.values()].map((q) => q.slot)).size).toBe(h.sim.state.homes.size);
    expect([h.home("ann").name, h.home("bob").color]).toEqual(["ann", h.p("bob").color]);
    h.sim.setProfile("ann", { name: "Annie" });
    h.run(1);
    expect(homeAt(h.sim.state, HOME + h.home("ann").slot)!.name).toBe("the planet of Annie");
  });
});

describe("walking on it", () => {
  it("takes one tap to get there and one to get back, from wherever you are", () => {
    const h = space();
    h.come("ann", "bob");
    expect(h.act("ann", { k: "planet", id: "bob" })).toBe(true);
    h.run(3);
    const p = h.p("ann"), place = placeOf("bob", h.home("bob"));
    expect(p.on).toBe(HOME + h.home("bob").slot);
    expect(p.ground).toBe(true);
    expect(far(p)).toBeCloseTo(heightOf(place, ...unit([p.x, p.y, p.z])), 2);
    expect(h.told.some(([id, t]) => id === "bob" && t.includes("ann is on your planet"))).toBe(true);
    h.act("ann", { k: "planet", id: "ann" });
    expect(p.on).toBe(HOME + h.home("ann").slot);
    h.act("ann", { k: "in" });
    expect([p.on, p.ship]).toEqual([0, "ann"]);
    expect(h.act("ann", { k: "planet", id: "nobody" })).toBe(false);
  });
  it("goes all the way around, past everything that stands there", () => {
    const h = space();
    h.come("ann");
    h.act("ann", { k: "planet", id: "ann" });
    h.run(2);
    const p = h.p("ann"), start = unit([p.x, p.y, p.z]), place = placeOf("ann", h.home("ann"));
    let most = 0;
    for (let t = 0; t < 40; t += DT) {
      h.sim.apply("ann", { ...IDLE, mx: 1, my: Math.sin(t) * 0.3 }, DT);
      h.sim.tick(DT);
      const u = unit([p.x, p.y, p.z]);
      most = Math.max(most, Math.acos(dot(u, start)));
      if (p.ground) for (const s of place.solids) if (s.h > 1) expect(Math.acos(Math.min(1, dot(u, s.at))) * RADIUS).toBeGreaterThan(s.r * 0.6);
    }
    expect(most).toBeGreaterThan(2.2);
  });
  it("ships land on it, and everybody steps out", () => {
    const h = space();
    h.come("ann", "bob");
    h.act("bob", { k: "visit", id: "ann" });
    const n = HOME + h.home("ann").slot, ship = h.sim.state.ships.get("ann")!;
    expect(h.act("ann", { k: "go", to: n })).toBe(true);
    for (let t = 0; t < 60 && !ship.at; t++) h.run(1);
    expect(ship.at).toBe(n);
    h.act("ann", { k: "out" }); h.act("bob", { k: "out" });
    expect([h.p("ann").on, h.p("bob").on, h.p("bob").ship]).toEqual([n, n, "ann"]);
    h.act("bob", { k: "in" });
    expect([h.p("bob").on, h.p("bob").ship]).toEqual([0, "ann"]);
  });
});

describe("building on it", () => {
  const spot: Vec = unit([-0.4, -0.7, -0.6]);
  it("puts, moves, takes away and undoes, only on your own", () => {
    const h = space();
    h.come("ann", "bob");
    h.act("ann", { k: "planet", id: "ann" }); h.act("bob", { k: "planet", id: "ann" });
    const all = h.home("ann").pieces, n = all.size, rev = h.home("ann").rev;
    expect(h.act("ann", { k: "put", what: "palm", ...at(spot) })).toBe(true);
    expect([all.size, h.home("ann").rev]).toEqual([n + 1, rev + 1]);
    const key = [...all.keys()].at(-1)!;
    expect(h.act("ann", { k: "set", id: Number(key), size: 180, color: 3 })).toBe(true);
    expect([all.get(key)!.size, all.get(key)!.what, all.get(key)!.color]).toEqual([180, "palm", 3]);
    expect(h.act("bob", { k: "drop", id: Number(key) })).toBe(false);
    expect(h.act("ann", { k: "drop", id: Number(key) })).toBe(true);
    expect(all.has(key)).toBe(false);
    h.act("ann", { k: "back" });
    expect(all.get(key)!.size).toBe(180);
    h.act("ann", { k: "back" }); h.act("ann", { k: "back" });
    expect(all.size).toBe(n);
    // Not in the ground, not far away, no memories and nothing from a crate that you don't have.
    expect(h.act("ann", { k: "put", what: "palm", ...at(spot, 5) })).toBe(false);
    expect(h.act("ann", { k: "put", what: "palm", ...at(spot, 25) })).toBe(false);
    expect(h.act("ann", { k: "put", what: "cup", ...at(spot) })).toBe(false);
    expect(h.act("ann", { k: "put", what: "cannon", ...at(spot) })).toBe(false);
    for (let i = 0; i < 200; i++) h.act("ann", { k: "put", what: "bush", ...at(spot) });
    expect(all.size).toBe(MOST);
  });
  it("a tree does not fit on a ship", () => {
    const h = space();
    h.come("ann");
    for (const what of Object.keys(GARDEN)) expect(h.act("ann", { k: "put", what, out: false, x: 0, y: 0, z: 0, qx: 0, qy: 0, qz: 0, qw: UNIT, size: 100, flip: false, color: 0, look: 0 })).toBe(false);
  });
  it("stickers go on things and on the ground, and the owner can take them off", () => {
    const h = space();
    h.come("ann", "bob");
    h.act("ann", { k: "planet", id: "ann" }); h.act("bob", { k: "planet", id: "ann" });
    const p = h.p("bob"), u = unit([p.x, p.y, p.z]), home = h.home("ann"), ground: Order = { k: "stick", to: GROUND, art: 1, x: u[0] * 1e4, y: u[1] * 1e4, z: u[2] * 1e4, nx: u[0] * 127, ny: u[1] * 127, nz: u[2] * 127, turn: 0, size: 90 };
    expect(h.act("bob", ground)).toBe(true);
    expect(h.act("bob", { ...ground, x: -u[0] * 1e4, y: -u[1] * 1e4, z: -u[2] * 1e4 } as Order)).toBe(false);
    h.beside("ann", "ann", "hut");
    expect(h.act("ann", { ...ground, to: h.find("ann", "hut"), x: 0, y: 1100, z: 1000 } as Order)).toBe(true);
    expect(home.stickers.size).toBe(2);
    h.restart(); h.come("ann");
    expect([...h.home("ann").stickers.values()].map((s) => h.home("ann").authors[s.by]).sort()).toEqual(["ann", "bob"]);
    h.act("ann", { k: "planet", id: "ann" });
    h.act("ann", { k: "clean" });
    expect(h.home("ann").stickers.size).toBe(1);
  });
});

describe("together", () => {
  const party = (...ids: string[]) => { const h = space(); h.come(...ids); for (const id of ids) h.act(id, { k: "planet", id: "ann" }); h.run(2); return h; };
  it("eight people sit around one fire, facing it, and the ninth has to wait", () => {
    const ids = ["ann", "bob", "cat", "dan", "eve", "fay", "gus", "hal", "ivy"], h = party(...ids);
    const got = ids.map((id) => { const fire = h.beside(id, "ann", "campfire"); return h.act(id, { k: "use", id: fire, n: 0 }); });
    expect(got).toEqual([true, true, true, true, true, true, true, true, false]);
    const fire = h.home("ann").pieces.get(String(h.find("ann", "campfire")))!, mid = unit([fire.x, fire.y, fire.z]), sat = ids.slice(0, 8).map((id) => h.p(id));
    for (const [i, p] of sat.entries()) {
      expect(dot([p.fx, p.fy, p.fz], unit([mid[0] - p.x / far(p), mid[1] - p.y / far(p), mid[2] - p.z / far(p)]))).toBeGreaterThan(0.95);
      for (const q of sat.slice(i + 1)) expect(Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z)).toBeGreaterThan(0.9);
    }
    h.act("bob", { k: "stand" });
    expect([h.p("bob").seat, h.act("ivy", { k: "use", id: h.find("ann", "campfire"), n: 0 })]).toEqual([0, true]);
    // The owner takes the fire away while people sit there.
    h.act("ann", { k: "drop", id: h.find("ann", "campfire") });
    expect(ids.every((id) => h.p(id).seat === 0)).toBe(true);
  });
  it("the third tickle throws everybody into the air, and they land again", () => {
    const h = party("ann", "bob"), nose = h.beside("bob", "ann", "nose");
    h.act("ann", { k: "use", id: h.beside("ann", "ann", "campfire"), n: 0 });
    for (let i = 0; i < 3; i++) { expect(h.p("ann").tumble).toBe(false); h.act("bob", { k: "use", id: nose, n: 0 }); }
    expect([h.p("ann").tumble, h.p("bob").tumble, h.p("ann").seat]).toEqual([true, true, 0]);
    h.run(12);
    expect([h.p("ann").tumble, h.p("ann").ground]).toEqual([false, true]);
  });
  it("jumping in the pond throws whoever is close, but not who wants to be left alone", () => {
    const h = party("ann", "bob", "cat");
    for (const id of ["ann", "bob", "cat"]) h.beside(id, "ann", "pond");
    h.act("cat", { k: "calm", on: true });
    h.act("ann", { k: "use", id: h.find("ann", "pond"), n: 0 });
    expect(["ann", "bob", "cat"].map((id) => h.p(id).tumble)).toEqual([true, true, false]);
  });
  it("a guest can raise their flag, and only the owner gets it back", () => {
    const h = party("ann", "bob"), pole = h.beside("bob", "ann", "flagpole");
    h.act("bob", { k: "use", id: pole, n: 0 });
    expect([h.home("ann").flagBy, h.home("ann").flagColor]).toEqual(["bob", h.p("bob").color]);
    h.restart(); h.come("ann"); h.act("ann", { k: "planet", id: "ann" });
    expect(h.told.at(-1)![1]).toContain("flag of bob");
    h.beside("ann", "ann", "flagpole"); h.act("ann", { k: "use", id: h.find("ann", "flagpole"), n: 0 });
    expect(h.home("ann").flagBy).toBe("");
  });
  it("notes wait in the mailbox, a few from everybody", () => {
    const h = party("ann", "bob");
    for (let i = 0; i < 5; i++) expect(h.act("bob", { k: "note", text: `Hello ${i} ${"x".repeat(200)}`, art: 1 })).toBe(true);
    expect(h.act("bob", { k: "note", text: "  ", art: 0 })).toBe(false);
    expect(h.act("bob", { k: "note", text: "", art: 9999 })).toBe(false);
    h.act("ann", { k: "in" });
    h.restart(); h.come("ann");
    const { notes, unread } = h.home("ann");
    expect([notes.length, unread, notes[0].text.length, notes[0].text.slice(0, 7), h.sim.state.names.get("bob")]).toEqual([3, true, 80, "Hello 2", "bob"]);
    h.act("ann", { k: "planet", id: "ann" });
    h.beside("ann", "ann", "mailbox"); h.act("ann", { k: "use", id: h.find("ann", "mailbox"), n: 0 }); h.act("ann", { k: "tear", n: 0 });
    expect([h.home("ann").unread, h.home("ann").notes.length]).toEqual([false, 2]);
  });
  it("only the owner can mark postcards read, and only while visiting home", () => {
    const h = party("ann", "bob");
    const note = { k: "note", text: "“Burglar” I want my planet back!", art: 1 } as const;
    expect(h.act("bob", note)).toBe(true);
    expect(h.act("bob", { k: "readMail" })).toBe(false);
    h.act("ann", { k: "in" });
    expect(h.act("ann", { k: "readMail" })).toBe(false);
    h.restart(); h.come("ann");
    h.act("ann", { k: "planet", id: "ann" });
    expect(h.home("ann").unread).toBe(true);
    expect(h.act("ann", { k: "readMail" })).toBe(true);
    h.restart(); h.come("ann");
    const home = h.home("ann");
    expect(home.unread).toBe(false);
    expect([home.notes[0].by, home.notes[0].text, home.notes[0].art]).toEqual(["bob", note.text, 1]);
  });
});

describe("what wars leave", () => {
  it("shows the real inscriptions after a restart, with one card for a planet taken twice", () => {
    const h = space();
    const flag = { n: "a", k: "planet", who: ["ann"], title: "Bonk", text: "Taken from Ben" };
    h.news([flag, { n: "b", k: "battle", who: ["ann"], title: "Last battle", text: "Won against 7 others" },
      { n: "c", k: "prize", who: ["ann"], title: "Burglar", text: "Took 8 planets", icon: "🥷" },
      law("d"), { ...flag, n: "e", text: "Taken from Pip" }], { ann: "Ann" });
    h.restart(); h.come("bob");
    const cards = keepsakes(h.home("ann"));
    expect(cards.map((c) => c.title)).toEqual(["Last battle", "Burglar", "No jumping", "Bonk"]);
    expect(cards[1].icon).toBe("🥷");
    expect(cards[3]).toMatchObject({ label: "Planet taken ×2", detail: "Taken from Pip" });
    expect(keepsakes(h.home("bob"))).toEqual([]);
  });
  it("puts it down once, also when it is told again after a restart, and for people who never came", () => {
    const h = space();
    const all = [law("w1:1"), { n: "w1:2", k: "planet", who: ["ann", "bob"], title: "Pluto", text: "Taken from Cat" }, { n: "w1:3", k: "war", who: ["ann"], title: "Emperor", text: "" }, { n: "w1:4", k: "battle", who: ["bob"], title: "Last battle", text: "" }, { n: "w1:5", k: "prize", who: ["bob"], title: "Snake", text: "Broke 2 promises.", icon: "🐍" }];
    expect(h.news(all, { ann: "Ann", bob: "Bob" })).toEqual({ ok: true });
    h.news(all);
    const war = (id: string) => [...h.home(id).pieces.values()].filter((p) => pieceOf(p.what).war).map((p) => p.what).sort();
    expect([war("ann"), war("bob")]).toEqual([["colony", "cup", "sign"], ["colony", "prize", "rocketcup"]]);
    h.restart();
    h.news(all);
    h.come("ann");
    expect([war("ann"), war("bob"), h.home("bob").name]).toEqual([["colony", "cup", "sign"], ["colony", "prize", "rocketcup"], "Bob"]);
    expect(h.told.some(([id, t]) => id === "ann" && t.includes("3 things from the war"))).toBe(true);
    expect([...h.home("ann").words.values()].some((w) => w.startsWith("No jumping\nOn Pluto"))).toBe(true);
    // Bob is not here, but Ann can visit his planet.
    expect(h.act("ann", { k: "planet", id: "bob" })).toBe(true);
    // The same planet again is a number on the same flag.
    h.news([{ n: "w2:1", k: "planet", who: ["ann"], title: "Pluto", text: "Taken from Bob" }]);
    expect(war("ann").length).toBe(3);
    expect([...h.home("ann").words.values()].some((w) => w === "Pluto\nTaken from Bob\n2")).toBe(true);
  });
  it("can be moved, but not thrown away, and stands free", () => {
    const h = space();
    h.come("ann"); h.act("ann", { k: "planet", id: "ann" });
    for (let i = 0; i < 40; i++) h.news([law(`${i}`)]);
    const home = h.home("ann"), place = placeOf("ann", home), signs = [...home.pieces].filter(([, p]) => p.what === "sign");
    expect(signs.length).toBe(40);
    for (const [k, p] of signs) for (const [k2, q] of home.pieces) if (k !== k2) expect(Math.acos(Math.min(1, dot(unit([p.x, p.y, p.z]), unit([q.x, q.y, q.z])))) * place.r).toBeGreaterThan(0.8);
    expect(h.act("ann", { k: "drop", id: Number(signs[0][0]) })).toBe(false);
    expect(h.act("ann", { k: "set", id: Number(signs[0][0]), size: 60 })).toBe(true);
    for (let i = 40; i < 90; i++) h.news([law(`${i}`)]);
    expect([...home.pieces.values()].filter((p) => p.what === "sign").length).toBe(48);
    expect(home.words.size).toBe(48);
  });
  it("makes no trouble with nonsense", () => {
    const h = space();
    for (const list of [null, 5, [null, {}, { n: 1 }, { n: "a", k: "toString", who: ["ann"], title: "x" }, { n: "a", k: "law", who: "ann", title: "x" }, { n: "b", k: "law", who: ["ann"], title: "" }]]) h.sim.onSay("war", "1", { k: "news", list });
    expect(h.sim.state.homes.size).toBe(0);
    h.news([], { zed: "Zed" });
    h.come("ann");
    expect([...h.sim.state.homes.keys()].sort()).toEqual(["ann", "zed"]);
    expect(h.sim.onSay("war", "1", { k: "chapter", ranking: ["ann"] })).toHaveProperty("ships.ann");
  });
  it("keeps the planets of people who are here when there are too many", () => {
    const h = space();
    h.news([], Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`a${i}`, `A${i}`]))); h.news([], Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`b${i}`, `B${i}`])));
    h.come("ann", "bob");
    expect(h.sim.state.homes.size).toBe(HOMES);
    expect(h.home("ann") && h.home("bob")).toBeTruthy();
    expect(new Set([...h.sim.state.homes.values()].map((q: HomeState) => q.slot)).size).toBe(HOMES);
  });
});

it("somebody who comes from the map lands on the planet they tapped, and leaving is fine", () => {
  const h = space();
  h.news([], { bob: "Bob" });
  h.sim.toLobby();
  h.sim.addPlayer("ann", "Ann");
  expect(h.act("ann", { k: "board", home: "bob" })).toBe(true);
  expect([h.p("ann").on, h.sim.state.phase]).toEqual([HOME + h.home("bob").slot, "playing"]);
  h.act("ann", { k: "use", id: h.beside("ann", "bob", "campfire"), n: 0 });
  h.sim.removePlayer("ann");
  h.run(1);
  expect(h.home("bob").pieces.size).toBeGreaterThan(20);
  void TALL; void cross;
});

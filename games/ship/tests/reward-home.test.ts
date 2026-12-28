import { expect, it } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { FREE_ART, START_ART } from "../art.ts";
import { prizesOf } from "../client/finds.ts";
import { Home, Piece, Ship, ShipState } from "../schema.ts";
import { ShipSim } from "../sim.ts";

it("keeps all bag prizes in the owner's gallery without needing a live reveal", () => {
  const sim = new ShipSim({ rng: rngFrom(4) });
  sim.addPlayer("ann", "Ann"); sim.enter("ann");
  sim.addPlayer("bob", "Bob"); sim.enter("bob");
  const rewards = Array.from({ length: 8 }, () => sim.loot.bag("ann"));
  expect(sim.state.show.step).toBe("");
  const prizes = prizesOf(sim.state, "ann", sim.person("ann"));
  for (const { kind, what } of rewards) {
    if (kind === "stickers") for (const art of what.split(",")) expect(prizes).toContainEqual({ kind, art: Number(art) });
    if (kind === "thing") expect(prizes).toContainEqual({ kind, thing: what });
    if (kind === "gold") expect(prizes).toContainEqual({ kind, part: what });
  }
  expect(prizesOf(sim.state, "bob", sim.person("bob"))).toEqual([]);
});

it("keeps shared finds and home trophies, excluding free art, photos, other players' wins and automatic gold", () => {
  const state = new ShipState(), home = new Home(), cup = new Piece(), ship = new Ship();
  state.homes.set("ann", home);
  state.ships.set("ann", ship);
  cup.what = "cup"; home.pieces.set("1", cup); home.words.set("1", "War winner\nBoth planets");
  state.found.set("piano", "ann"); state.shared.push("piano");
  state.found.set("bathtub", "ann"); state.found.set("bottle", "bob");
  ship.gold.push("piano", "bathtub");
  const album = { album: [...START_ART, ...FREE_ART, 32000], small: ["unknown"], gold: ["unknown"] };
  expect(prizesOf(state, "ann", album)).toEqual([
    { kind: "part", part: "bathtub" }, { kind: "part", part: "piano" },
    { kind: "war", card: expect.objectContaining({ title: "War winner", detail: "Both planets" }) },
  ]);
  expect(prizesOf(state, "bob", album)).toEqual([{ kind: "part", part: "bottle" }]);
});

it("never starts or switches a derby for a prize visit", () => {
  for (const mode of ["race", "scrap"]) {
    const sim = new ShipSim({ rng: rngFrom(7) });
    sim.toLobby();
    sim.setMode(mode);
    sim.addPlayer("ann", "Ann");
    sim.addPlayer("bob", "Bob");
    sim.order("ann", { k: "board", prizes: true, home: "ann" });
    expect(sim.state.phase).toBe("lobby");
    expect(sim.state.mode).toBe(mode);
    sim.startMatch();
    sim.addPlayer("guest", "Guest");
    sim.order("guest", { k: "board", prizes: true, home: "guest" });
    expect(sim.state.players.get("guest")!.inGame).toBe(false);
  }
});

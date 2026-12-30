import { BUILD, budget, fleetUpkeep, powerCache, powered, sites } from "../rules.ts";
import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { buildHint, energyHint } from "../client/shop.ts";
import { FlareSim } from "../sim.ts";

function shop(mode: string, burning = false) {
  const sim = new FlareSim({ rng: rngFrom(41), emit: () => {} });
  sim.setBots(0); sim.addPlayer("a", "Ada"); sim.addPlayer("b", "Bo");
  if (burning) sim.content.modes[mode].suns = true;
  sim.content.modes[mode].countdown = 0; sim.setMode(mode); sim.startMatch(); sim.tick(1 / 60);
  return { sim, w: sim.worldOf(sim.draftOf("a")!), owner: sim.state.seats.indexOf("a") + 1 };
}

test.each(["suns", "sides", "conquest"])("%s with burning suns only allows the three shop items, even with ample energy", (mode) => {
  const { sim, w, owner } = shop(mode, true), d = sim.draftOf("a")!;
  const at = d.builds.findIndex((v, i) => d.owners[i] === owner && !!(v & BUILD.CORE));
  d.energy = 200;
  for (const what of ["ship2", "ship3", "ship4", "fort", "gate"] as const) {
    expect(sites(w, owner, what, powerCache(w)).size).toBe(0);
    expect(sim.order("a", { k: "build", at, what })).toBe(false);
  }
  expect([d.energy, d.history.length, d.ships[at], d.builds[at]]).toEqual([200, 0, 0, BUILD.CORE]);
  for (const what of ["ship1", "mine", "shield"] as const) {
    expect(sim.order("a", { k: "build", at, what })).toBe(true);
    expect(sim.order("a", { k: "undo" })).toBe(true);
  }
});

test("Last Empire still sells large fleets, fortresses and gates directly", () => {
  const { sim, owner } = shop("conquest"), d = sim.draftOf("a")!;
  const at = d.builds.findIndex((v, i) => d.owners[i] === owner && !!(v & BUILD.CORE));
  d.energy = 200;
  for (const what of ["ship2", "ship3", "ship4", "fort", "gate"] as const) {
    expect(sim.order("a", { k: "build", at, what })).toBe(true);
    expect(sim.order("a", { k: "undo" })).toBe(true);
  }
});

test("ship and mine help follows the rules and the current plan", () => {
  const { w, owner } = shop("conquest");
  w.content.ships.dreadnought.upkeep = 27;
  const ship = buildHint(w, owner, "ship4", false, 0, 7);
  expect(ship.name).toBe("Dreadnought");
  expect(ship.stats).toContain("27 upkeep");
  expect(buildHint(w, owner, "mine", false, 4, 1).stats).toContain("4 built · 1 open site");
  const loss = { income: 9, upkeep: 11, net: -2 };
  expect(energyHint(1, loss, 0, 7).warning).toContain("Short by 1");
  expect(energyHint(2, loss, 0, 7).warning).toBeUndefined();
});

test("Burning Suns charges upkeep for fleets and shields", () => {
  const { w, owner } = shop("suns");
  const fleet = buildHint(w, owner, "ship1", true, 0, 7);
  expect(fleet.name).toBe("Fleet");
  expect(fleet.stats).toContain("1 upkeep");
  expect(buildHint(w, owner, "shield", true, 0, 7).stats).toContain("1 upkeep");
});

test.each(["suns", "sides"])("%s bills the merged fleet once and restores the split on undo", (mode) => {
  const { sim, owner, w } = shop(mode);
  const bill = () => {
    const plan = sim.worldOf(sim.draftOf("a")!);
    return budget(plan, owner, powered(plan, owner)).upkeep;
  };
  const [from, to] = sim.draftOf("a")!.ships.flatMap((n, i) => n && w.board.owner[i] === owner ? [i] : []);
  expect([1, 2, 3, 4].map((n) => fleetUpkeep(w, owner, n))).toEqual([1, 3, 7, 12]);
  expect(bill()).toBe(2);
  expect(sim.order("a", { k: "move", from, to })).toBe(true);
  expect(bill()).toBe(3);
  expect(sim.order("a", { k: "undo" })).toBe(true);
  expect(bill()).toBe(2);
  expect(sim.order("a", { k: "build", at: to, what: "ship1" })).toBe(true);
  expect(bill()).toBe(4);
});

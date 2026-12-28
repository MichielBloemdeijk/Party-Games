import { expect, test } from "vitest";
import { rngFrom } from "../../../core/shared/random.ts";
import { buildHint, energyHint } from "../client/shop.ts";
import { FlareSim } from "../sim.ts";

function shop(mode: string) {
  const sim = new FlareSim({ rng: rngFrom(41), emit: () => {} });
  sim.setBots(0); sim.addPlayer("a", "Ada"); sim.addPlayer("b", "Bo");
  sim.setMode(mode); sim.startMatch(); sim.tick(1 / 60);
  return { w: sim.worldOf(sim.draftOf("a")!), owner: sim.state.seats.indexOf("a") + 1 };
}

test("ship and mine help follows the rules and the current plan", () => {
  const { w, owner } = shop("conquest");
  w.content.ships.dreadnought.upkeep = 27;
  const ship = buildHint(w, owner, "ship4", false, 0, 7);
  expect(ship.name).toBe("Dreadnought");
  expect(ship.stats).toContain("27 upkeep");
  expect(buildHint(w, owner, "mine", false, 4, 1).stats).toContain("4 built · 1 open site");
  const loss = { income: 9, upkeep: 11, net: -2 };
  expect(energyHint(1, loss, 0, 7, false).warning).toContain("Short by 1");
  expect(energyHint(2, loss, 0, 7, false).warning).toBeUndefined();
});

test("Burning Suns describes the zero-upkeep fleet", () => {
  const { w, owner } = shop("suns");
  const fleet = buildHint(w, owner, "ship1", true, 0, 7);
  expect(fleet.name).toBe("Fleet");
  expect(fleet.stats).toContain("0 upkeep");
});

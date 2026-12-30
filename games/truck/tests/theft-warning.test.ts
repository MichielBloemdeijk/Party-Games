import { expect, test } from "vitest";
import { padKeys, resetPad, retype } from "../../../core/client/pad.ts";
import { theftWarning } from "../client/rules.ts";
import { game } from "./game.ts";

test("the theft warning offers the equipped horn only when it can shake off the thief", () => {
  const g = game(2), driver = g.p(0), thief = g.p(1);
  g.run(0.1); g.run(0.05, (id) => ({ hook: id === "p0" })); g.run(1);
  g.put(0, {}); driver.safe = 0; g.put(1, { x: driver.x, y: driver.y + 4 });
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p1" }));
  expect(driver.thief).toBe("p1");
  const warning = (touch = false) => theftWarning(g.sim.content, driver, thief, touch);
  expect(warning()).toContain("Boost!");
  driver.gear = "horn";
  expect(warning()).toContain("Hoot (E)!");
  expect(warning(true)).toBe("is stealing it! Hoot!");
  g.run(0.05, (id) => ({ honk: id === "p0" }));
  expect(driver.thief).toBe("");
  expect(g.saw("shake")).toHaveLength(1);
  // A second attempt can start after 1.5 s, before the special horn recovers.
  g.run(1.6); g.put(1, { x: driver.x, y: driver.y + 4 });
  g.run(0.05); g.run(0.05, (id) => ({ hook: id === "p1" }));
  expect(driver.thief).toBe("p1");
  expect(driver.honkCd).toBe(0);
  expect(warning()).toContain("Boost!");
  g.run(0.6);
  expect(driver.thief).toBe("p1");
  expect(warning()).toContain("Hoot");
});

test("the horn warning respects distance, ordinary hoot cooldown and remapped keys", () => {
  const g = game(2), driver = g.p(0), thief = g.p(1);
  g.put(0, { gear: "horn" }); g.put(1, { x: driver.x, y: driver.y + 16 });
  const warning = () => theftWarning(g.sim.content, driver, thief, false);
  expect(warning()).toContain("Boost!");
  thief.y = driver.y + 15;
  driver.honkCd = 0.1;
  expect(warning()).toContain("Boost!");
  driver.honkCd = 0;
  padKeys("truck", [["Hoot", "KeyE", 2, 4]]);
  try {
    retype("KeyE", "KeyR");
    expect(warning()).toContain("Hoot (R)!");
  } finally { resetPad(); }
});

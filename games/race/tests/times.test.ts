import { expect, test } from "vitest";
import { clockOf, lapsOf } from "../client/hud/times.ts";
import { RaceSim } from "../sim.ts";

test("the clock carries a rounded second into the next minute", () => {
  expect(clockOf(9.3651)).toBe("9.37");
  expect(clockOf(65.1251)).toBe("1:05.13");
  expect(clockOf(59.999)).toBe("1:00.00");
  expect(clockOf(119.999)).toBe("2:00.00");
  expect(clockOf(4.25, true)).toBe("0:04.3");
  expect(clockOf(59.98, true)).toBe("1:00.0");
});

test("Free Driving has no last lap, even on a three-lap track", () => {
  const sim = new RaceSim();
  sim.setMode("free");
  expect(lapsOf(sim.state, sim.content)).toBe(0);
  sim.setMode("quick");
  expect(lapsOf(sim.state, sim.content)).toBe(3);
  sim.mode.winBy = "none";
  expect(lapsOf(sim.state, sim.content)).toBe(0);
});

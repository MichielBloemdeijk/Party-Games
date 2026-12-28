import { expect, test } from "vitest";
import { toWar } from "../core/shared/bridge.ts";

test("the ship mirror passes appearance changes and leaves match settings alone", () => {
  const mirror = (profile: unknown) => toWar({ bridge: "ship", k: "mirror", profile });
  expect(mirror({ color: 0, name: "Nova", skin: "cat" })).toBe(true);
  expect(mirror({ skin: "" })).toBe(true);
  for (const p of [null, [], {}, { color: "red" }, { name: 7 }, { ready: true, name: "Sol" }, { team: 2 }]) {
    expect(mirror(p)).toBe(false);
  }
  for (const k of ["hello", "helm", "map"]) expect(toWar({ bridge: "ship", k })).toBe(true);
  expect(toWar({ bridge: "ship", k: "start" })).toBe(false);
  expect(toWar({ bridge: "war", k: "map" })).toBe(false);
});

import { expect, test } from "vitest";
import { counts, fleet, formation } from "../client/fleets.ts";
import { UNIT_IDS, armyOf, sizeOf } from "../finale.ts";

test("the fleet total and the three columns agree during a fight", () => {
  // A damaged group can still hold a planet even if all three types round to zero.
  expect(counts(armyOf(0.1, 0.2, 0.4))).toEqual(armyOf(0, 0, 1));
  expect(counts(armyOf(1.7, 4.9, 0.8))).toEqual(armyOf(1, 5, 1));
  expect(fleet(armyOf(1.7, 4.9, 0.8))).toEqual({ lead: "tank", total: 7 });
});

test("a small formation keeps its leading ship and never shows more ships than the fleet", () => {
  for (const a of [armyOf(), armyOf(0.4, 0.3, 0.3), armyOf(0, 1, 0), armyOf(8, 8, 8), armyOf(1, 4, 7), armyOf(2, 25, 3)]) {
    const { lead, total } = fleet(a);
    expect(sizeOf(counts(a))).toBe(total);
    for (const limit of [1, 2, 3, 8]) {
      const shown = formation(a, limit).map((i) => UNIT_IDS[i]);
      expect(shown).toHaveLength(Math.min(limit, total));
      if (total) expect(shown[0]).toBe(lead);
      for (const u of shown) expect(a[u]).toBeGreaterThan(0);
    }
  }
});

import { defineStats } from "../../core/shared/stats.ts";
import type { Fx } from "./schema.ts";
import type { PartySim } from "./sim.ts";

/** Losing one of several hearts still leaves somebody in the game. */
export default defineStats<PartySim, Fx>({
  ko: { name: "Knockouts", out: "Times knocked out", on: { out: (f) => f.left === 0 && f } },
  list: {},
});

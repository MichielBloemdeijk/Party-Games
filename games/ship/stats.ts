import { defineStats } from "../../core/shared/stats.ts";
import type { Fx } from "./schema.ts";
import type { ShipSim } from "./sim.ts";

/** In the scrapyard only the last room counts. Decorations and visits never do. */
export default defineStats<ShipSim, Fx>({
  ko: { name: "Ships wrecked", out: "Times wrecked", on: { bare: (f) => f } },
  list: {},
});

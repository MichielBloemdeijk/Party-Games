import { defineStats } from "../../core/shared/stats.ts";
import type { Fx } from "./schema.ts";
import type { TruckSim } from "./sim.ts";

/** What the leaderboards count. */
export default defineStats<TruckSim, Fx>({
  ko: { name: "Loads stolen", out: "Times robbed", on: { steal: (f) => f } },
  list: {
    loads: { name: "Loads parked", on: { paid: (f) => f.grade >= 0 && f.id } },
    perfect: { name: "Perfect parkings", on: { paid: (f, sim) => f.grade >= sim.rules.perfectAt && f.id } },
    most: { name: "Most for one load", unit: " dollars", highest: true, on: { paid: (f) => ({ [f.id]: f.n }) } },
    fast: { name: "Fastest past a camera", unit: " km/h", highest: true, on: { flash: (f) => ({ [f.id]: f.n }) } },
    woke: { name: "Giraffes that woke up", about: "Your own giraffe, on your own trailer", on: { wake: (f) => f.id } },
    swims: { name: "Swims", on: { splash: (f) => f.id } },
    geese: { name: "Drove through geese", on: { geese: (f) => f.id } },
  },
});

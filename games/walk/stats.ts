import { defineStats } from "../../core/shared/stats.ts";
import type { Fx } from "./schema.ts";
import type { BusSim } from "./sim.ts";

/** What the leaderboards count. */
export default defineStats<BusSim, Fx>({
  // Whoever pressed STOP did it. Nobody presses the last stop of a ride.
  ko: { name: "Threw out", out: "Times thrown out", on: { out: (f) => ({ id: f.id, by: f.by || f.took }) } },
  list: {
    stops: { name: "Pressed STOP", on: { ding: (f) => f.id } },
    most: { name: "Most thrown out by one stop", highest: true, on: { stop: (f) => !!f.id && { [f.id]: f.n } } },
    wheel: { name: "Points at the wheel", on: { points: (f) => f.why === "wheel" && { [f.id]: f.n } } },
    drove: { name: "Longest time at the wheel", unit: " s", highest: true, on: { points: (f, sim) => f.why === "wheel" && { [f.id]: sim.meta.get(f.id)?.did.stint ?? 0 } } },
    splats: { name: "Swung against the side", on: { splat: (f) => f.by !== f.id && f.by } },
    holds: { name: "Held on", about: "Stops during which you did not let go", on: { points: (f) => f.why === "stay" && f.id } },
    honks: { name: "Honks", on: { honk: (f) => f.id } },
  },
});

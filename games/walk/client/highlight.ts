import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  // The whole bus is in view. Player positions are local to the moving bus.
  if (f.k === "out") return { id: f.id, by: f.took || f.by, at: "all", title: f.n > 1 ? "Everybody off!" : f.drove ? "Lost the driver!" : "Next stop!", rank: f.n > 1 || f.drove ? 3 : 2 };
  if (f.k === "splat") return { id: f.id, by: f.by, at: "all", title: "Window seat!", rank: 1 };
}

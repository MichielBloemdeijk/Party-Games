import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "out") return { id: f.id, by: f.by, title: f.by ? "Down together!" : "Tied in knots!", rank: 3 };
  if (f.k === "fall") return { id: f.id, title: "End of the rope!", rank: 1 };
}

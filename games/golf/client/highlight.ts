import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

/** What is worth seeing again. */
export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "splash" && f.by) return { id: f.id, by: f.by, at: { x: f.x, y: f.y }, title: "Splash!", rank: 3 };
  if (f.k === "sunk" && f.by) return { id: f.id, by: f.by, title: "What a helpful knock!", rank: 3 };
  if (f.k === "sunk" && f.shots === 1) return { id: f.id, title: "Hole in one!", rank: 3 };
  if (f.k === "sunk" && f.place === 1) return { id: f.id, title: "First one in!", rank: 1 };
}

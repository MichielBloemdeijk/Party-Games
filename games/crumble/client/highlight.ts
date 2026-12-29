import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "down" || f.k === "fall") {
    if (!f.by || f.by === f.id) return { id: f.id, title: f.k === "down" ? "Self-destruct!" : "Mind the gap!", rank: 3 };
    return { id: f.id, by: f.by, title: f.k === "down" ? "Knockout!" : "Over the edge!", rank: 2 };
  }
  if (f.k === "hit" && f.off && f.power >= 5) return { id: f.id, by: f.by, at: f, title: "Going flying!", rank: 3 };
}

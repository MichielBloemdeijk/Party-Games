import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "splash") return { id: f.id, at: f, title: "Going for a swim!", rank: 3 };
  if (f.k === "burst") return { id: f.id, at: f, title: "Lost the load!", rank: 3 };
  if (f.k === "goose") return { id: f.id, at: f, title: "Goose at the wheel!", rank: 3 };
  if ((f.k === "crash" || f.k === "bump") && f.n > 12) return { id: f.id, by: f.by, at: f, title: "Full impact!", rank: 2 };
  if (f.k === "tumble") return { id: f.id, at: f, title: "Cargo overboard!", rank: 1 };
}

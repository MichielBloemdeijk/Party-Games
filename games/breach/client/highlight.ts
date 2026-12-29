import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "ko") return { id: f.id, by: f.by, at: f, title: f.by === f.id ? "Own goal!" : "Knockout!", rank: f.by === f.id ? 3 : 2 };
  if (f.k === "rob") return { id: f.id, at: f, title: "Cart robbery!", rank: 3 };
}

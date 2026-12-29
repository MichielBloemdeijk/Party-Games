import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "fall") return { id: f.id, at: f, title: "Lost a passenger!", rank: 3 };
  if (f.k === "pull") return { id: f.id, at: f, title: "Seat stolen!", rank: 2 };
  if (f.k === "caught") return { id: f.id, at: f, title: "Caught red-handed!", rank: 2 };
  if (f.k === "catch") return { id: f.id, at: f, title: "Safe hands!", rank: 1 };
}

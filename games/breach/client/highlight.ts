import type { Highlight } from "../../../core/client/replay.ts";
import type { BreachState, Fx } from "../schema.ts";

export function highlight(f: Fx, state: BreachState): Highlight | undefined {
  // Cave damage can keep knocking somebody out under a screen full of rubble.
  if (f.k === "ko" && (f.by || state.safe === 1)) return { id: f.id, by: f.by, at: f, title: f.by === f.id ? "Own goal!" : "Knockout!", rank: f.by === f.id ? 3 : 2 };
  if (f.k === "rob") return { id: f.id, at: f, title: "Cart robbery!", rank: 3 };
}

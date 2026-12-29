import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx } from "../schema.ts";

export function highlight(f: Fx): Highlight | undefined {
  if (f.k === "fall") return { id: f.id, title: "Road ends here!", rank: 3 };
  if (f.k === "hit") return { id: f.id, by: f.by, title: f.by === f.id ? "Backfired!" : "Spin out!", rank: f.by === f.id ? 3 : 2 };
  if (f.k === "wall" && f.p > 0.8) return { id: f.id, title: "Into the wall!", rank: 2 };
  if (f.k === "pass" && f.n === 1) return { id: f.of, by: f.id, title: "Takes the lead!", rank: 1 };
}

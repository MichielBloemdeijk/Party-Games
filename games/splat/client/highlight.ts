import type { Highlight } from "../../../core/client/replay.ts";
import { HELPERS } from "../streaks.ts";
import type { Fx, PaintState } from "../schema.ts";

export function highlight(f: Fx, state: PaintState): Highlight | undefined {
  if (f.k === "crash") return { id: f.id, by: f.by, at: f, title: "Chopper down!", rank: 3 };
  if (f.k === "hit" && f.head && !f.air) return { id: f.id, by: f.by, at: f, title: "Bullseye!", rank: 2 };
  if (f.k === "out") {
    const shooter = state.players.get(f.by);
    if (shooter?.alive && f.by !== f.id && !HELPERS.has(f.w) && Math.hypot(shooter.x - f.x, shooter.y - f.y) >= 40)
      return { id: f.id, by: f.by, at: f, title: "Long shot!", rank: 3 };
    if (f.by === f.id) return { id: f.id, at: f, title: "Self-portrait!", rank: 3 };
    return { id: f.id, by: f.by, at: f, title: "Splatted!", rank: 1 };
  }
}

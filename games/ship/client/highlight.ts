import type { Highlight } from "../../../core/client/replay.ts";
import type { Fx, ShipState } from "../schema.ts";

export function highlight(f: Fx, state: ShipState): Highlight | undefined {
  if (state.derby !== "race" && state.derby !== "scrap") return;
  if (f.k === "crash" && f.hard > 20 && f.a) return { id: f.a, by: f.b, at: f, title: "Hull collision!", rank: 2 };
  if (f.k === "off") return { id: f.id, by: f.by, at: f, title: "Room to spare!", rank: 2 };
  if (f.k === "bare") return { id: f.id, by: f.by, at: state.pilots.get(f.id), title: "Just the seat!", rank: 3 };
  if (f.k === "flushed") return { id: f.id, at: state.pilots.get(f.id), title: "Down the drain!", rank: f.place === 1 ? 3 : 1 };
  if (f.k === "item" && f.to.length >= 2) return { id: f.id, at: state.pilots.get(f.id), title: "Chain reaction!", rank: 2 };
}

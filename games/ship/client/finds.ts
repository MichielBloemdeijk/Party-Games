import { isPart, partOf, type PartId } from "../parts.ts";
import type { Ship, ShipState } from "../schema.ts";

/** A moved pilot's seat can be in a different room. The piece is what flies. */
export function aboard(ship: Ship, id: PartId): boolean {
  if (partOf(id).kind === "seat") return [...ship.pieces.values()].some((p) => !p.out && p.what === id);
  return [...ship.rooms.values()].some((r) => !r.owner && r.part === id);
}

/** Keep the winner's choice first, then the other crates, then older finds. Gold paint isn't a find. */
export function finds(state: ShipState, me: string): PartId[] {
  const recent: PartId[] = [], older: PartId[] = [];
  for (const [part, by] of state.found) {
    if (by === me && isPart(part)) (state.shared.includes(part) ? older : recent).push(part);
  }
  return recent.concat(older);
}

import { BAG_ART } from "../art.ts";
import { isPart, partOf, SMALL, type PartId, type ThingKind } from "../parts.ts";
import type { Ship, ShipState } from "../schema.ts";
import { keepsakes, type Keepsake } from "./postcards.ts";
import type { Album } from "./tools.ts";

/** A moved pilot's seat can be in a different room. The piece is what flies. */
export function aboard(ship: Ship, id: PartId): boolean {
  if (partOf(id).kind === "seat") return [...ship.pieces.values()].some((p) => !p.out && p.what === id);
  return [...ship.rooms.values()].some((r) => !r.owner && r.part === id);
}

/** Keep the winner's choice first, then the other boxes, then older finds. Gold paint isn't a find. */
export function finds(state: ShipState, me: string): PartId[] {
  const recent: PartId[] = [], older: PartId[] = [];
  for (const [part, by] of state.found) {
    if (by === me && isPart(part)) (state.shared.includes(part) ? older : recent).push(part);
  }
  return recent.concat(older);
}

export type Reward =
  | { kind: "part" | "gold"; part: PartId }
  | { kind: "stickers"; art: number }
  | { kind: "thing"; thing: ThingKind }
  | { kind: "war"; card: Keepsake };

/** Read the owner's durable inventories, even after the public reveal is gone.
 * Ship.gold also includes loot box wins, and the full album contains free art and photos. */
export function prizesOf(state: ShipState, me: string, album: Album): Reward[] {
  const prizes: Reward[] = finds(state, me).map((part) => ({ kind: "part", part }));
  const home = state.homes.get(me);
  if (home) for (const card of keepsakes(home)) prizes.push({ kind: "war", card });
  for (const part of album.gold) if (isPart(part)) prizes.push({ kind: "gold", part });
  for (const thing of album.small) {
    const kind = SMALL.find((k) => k === thing);
    if (kind) prizes.push({ kind: "thing", thing: kind });
  }
  for (const art of album.album) if (BAG_ART.includes(art)) prizes.push({ kind: "stickers", art });
  return prizes;
}

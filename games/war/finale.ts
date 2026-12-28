import * as shared from "../../core/shared/finale.ts";
import type { Campaign } from "./campaign.ts";
import { homeAt } from "./map.ts";

export { FINALE, UNITS, UNIT_IDS, armyOf, command, sizeOf, type Army, type FinaleState, type Move, type Node, type Unit } from "../../core/shared/finale.ts";

/** Half an army rounds down separately for each type of ship. */
export const canSplit = (army: shared.Army): boolean => shared.UNIT_IDS.some((u) => army[u] >= 2);

/** The last battle, on the map of the war. */
export class Finale extends shared.Finale {
  static from(rng: () => number, war: Campaign, seconds = shared.FINALE.seconds): Finale {
    const { planets, sides, rules } = war.state;
    return new Finale(rng, shared.Finale.state(planets, sides.map((s) => ({ ...homeAt(s.seat, sides.length), fleets: s.fleets.length })), rules.acts, seconds)).begin();
  }
}

import * as shared from "../../core/shared/finale.ts";
import type { Campaign } from "./campaign.ts";
import { homeAt } from "./map.ts";

export { FINALE, UNITS, UNIT_IDS, armyOf, sizeOf, type Army, type FinaleState, type Move, type Node, type Unit } from "../../core/shared/finale.ts";

/** Half an army rounds down separately for each type of ship. */
export const canSplit = (army: shared.Army): boolean => shared.UNIT_IDS.some((u) => army[u] >= 2);

/** The last battle, on the map of the war. */
export class Finale extends shared.Finale {
  /** Read the result before the scoreboard rounds crowns and fleet strength. */
  tiebreak(): "ships" | "draw" | "fraction" | undefined {
    const { winner, crowns } = this.state;
    if (winner < 0 || this.state.swept) return;
    const second = Math.max(...crowns.filter((_, i) => i !== winner));
    const leaders = shared.crownLeaders(crowns);
    if (leaders.length === 1) return Math.round(10 * second) === Math.round(10 * crowns[winner]) ? "fraction" : undefined;
    if (this.state.draw) return "draw";
    if (leaders.every((i) => i === winner || this.units(i) < this.units(winner))) return "ships";
    // A saved battle from before the draw can have equal fleets and crowns.
  }

  static from(rng: () => number, war: Campaign, seconds = shared.FINALE.seconds): Finale {
    const { planets, sides, rules } = war.state;
    return new Finale(rng, shared.Finale.state(planets, sides.map((s, i) => ({ ...homeAt(s.seat, sides.length), fleets: war.strength(i) })), rules.acts, seconds)).begin();
  }
}

/** A stranded general cannot wait for an even bigger fleet once the home ship stops building. */
export function command(f: Finale, side: number, rng: () => number, dt: number, sharp: number): void {
  const s = f.state;
  if (s.phase !== "map") return;
  const from = s.nodes.findIndex((v) => v.home && v.owner === side);
  const home = s.nodes[from], army = home?.armies[side];
  if (!army || shared.sizeOf(army) < shared.FINALE.full || f.held(side)) return shared.command(f, side, rng, dt, sharp);
  // Try the lightest defence we can reach in time, including ongoing fights.
  const speed = Math.min(...shared.UNIT_IDS.filter((u) => army[u] > 0).map((u) => shared.UNITS[u].speed));
  let best = -1, least = Infinity;
  for (const i of home.next) {
    const v = s.nodes[i];
    if (v.gone || v.home) continue;
    const time = Math.max(0.5, Math.hypot(home.x - v.x, home.y - v.y)) / speed;
    if ((v.doomed || s.act === s.acts) && time >= s.left) continue;
    let defence = 0;
    for (const [k, group] of Object.entries(v.armies)) if (+k !== side) {
      defence += shared.sizeOf(group) * (v.building === "fort" && +k === v.owner ? shared.FINALE.fort : 1);
    }
    if (defence < least) { best = i; least = defence; }
  }
  if (best >= 0) f.send(side, from, best);
}

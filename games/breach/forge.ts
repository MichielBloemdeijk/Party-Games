import { pileAt, type BreachState, type Player } from "./schema.ts";
import { MATERIALS, goodOf, isGear, type Content, type Kind, type Material } from "./spec.ts";

/** The materials somebody can use: those of the whole clan, or only their own. In the order of MATERIALS. */
export const pileOf = (c: Content, state: BreachState, p: Player): number[] => MATERIALS.map((m, n) => (c.world.main.materials === "shared" ? state.piles[pileAt(p.team, n)] : p[m]) ?? 0);
export function addTo(c: Content, state: BreachState, p: Player, m: Material, much: number): void {
  if (c.world.main.materials !== "shared") { p[m] = Math.min(9999, p[m] + much); return; }
  const at = pileAt(p.team, MATERIALS.indexOf(m));
  state.piles[at] = Math.min(9999, state.piles[at] + much);
}
/** The next thing of this kind that somebody can get, and what it costs. Gear for the whole clan costs more in a bigger clan. */
export function offer(c: Content, state: BreachState, p: Player, kind: Kind): { name: string; power: number; cost: number[] } | undefined {
  const good = goodOf(c, kind, isGear(kind) ? p[kind] + 1 : 1);
  if (!good) return undefined;
  let crew = 0;
  for (const o of state.players.values()) if (o.inGame && o.team === p.team) crew++;
  const times = isGear(kind) && c.world.main.gear === "shared" ? 1 + c.world.main.sharedPrice * Math.max(0, crew - 1) : 1;
  return { name: good.name, power: good.power, cost: MATERIALS.map((m) => Math.round(good[m] * times)) };
}

import { pileAt, type BreachState, type Player } from "./schema.ts";
import { MATERIALS, goodOf, isGear, type Content, type Kind, type Material } from "./spec.ts";

/** The materials somebody can use: those of the whole clan, or only their own. In the order of MATERIALS. */
export const pileOf = (c: Content, state: BreachState, p: Player): number[] => MATERIALS.map((m, n) => (c.world.main.materials === "shared" ? state.piles[pileAt(p.team, n)] : p[m]) ?? 0);
export function addTo(c: Content, state: BreachState, p: Player, m: Material, much: number): void {
  if (c.world.main.materials !== "shared") { p[m] = Math.min(9999, p[m] + much); return; }
  const at = pileAt(p.team, MATERIALS.indexOf(m));
  state.piles[at] = Math.min(9999, state.piles[at] + much);
}
/**
 * What leaves the pile to get something, or null when it is not enough. The forge swaps: what you miss it takes out of what you have most of,
 * a few for one. So a pile full of wood is never worth nothing. Only gems have to be dug.
 */
export function pay(pile: readonly number[], cost: readonly number[], swap: number): number[] | null {
  const out = cost.map((n, m) => Math.min(n, pile[m]));
  for (let m = 0; m < cost.length; m++) {
    const short = cost[m] - out[m];
    if (!short) continue;
    if (!swap || MATERIALS[m] === "gem") return null;
    for (let left = Math.ceil(short * swap); left > 0;) {
      let most = -1;
      for (let k = 0; k < cost.length; k++) if (MATERIALS[k] !== "gem" && k !== m && pile[k] - out[k] > 0 && (most < 0 || pile[k] - out[k] > pile[most] - out[most])) most = k;
      if (most < 0) return null;
      const n = Math.min(left, pile[most] - out[most]); out[most] += n; left -= n;
    }
  }
  return out;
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

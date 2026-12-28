import { Campaign } from "../campaign.ts";
import type { Mine, Seen } from "../schema.ts";

/** Only your own orders and discoveries are available before the bell. */
export function withOrders(seen: Seen, side: number, mine: Mine): Campaign {
  const { war, choices } = seen, { orders, plan, foe, charm, secrets } = mine;
  const sides = side >= 0 && seen.stage === "choose" ? war.sides.map((s, i) => i === side ? { ...s, orders, plan, foe, charm } : s) : war.sides;
  const planets = secrets ? war.planets.map((p, i) => i in secrets ? { ...p, guest: secrets[i], hidden: false } : p) : war.planets;
  return new Campaign(() => 0, { ...war, sides, planets, choices });
}

/** A target, not a promise. Rivals can send guards and the number playing can change. */
export function target(c: Campaign, side: number, i: number, count: number): string {
  const p = c.state.planets[i];
  if (c.state.sides[side].plan === "dayoff") return "Day off";
  if (p.owner === side) return c.cradled(i) ? "Stay and work" : "Defend";
  if (p.hidden) return "Unexplored";
  if (p.owner >= 0 && c.state.mood === "peace") return "Peace";
  const need = c.needs(side, i, count);
  return need < 1 ? "Too strong" : need >= count ? "Any place" : need === 1 ? "Win the game" : `Top ${need}`;
}

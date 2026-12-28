import { FINALE, sizeOf } from "../finale.ts";
import type { Front } from "../schema.ts";

/** Somebody holds every planet, and `left` seconds from now that ends the act. `wins` in the last one. */
export interface Grip { side: number; left: number; wins: boolean }
/** Only when it comes before the end of the clock. Otherwise the crowns decide, and there is nothing to warn about. */
export function gripOf(front: Front | null): Grip | null {
  if (!front?.grip || front.phase !== "map" || front.pause > 0 || front.grip.left + 0.15 >= front.left) return null;
  return { ...front.grip, wins: front.act >= front.acts };
}

/** What changed between two reports: it begins, somebody took a planet back, or nobody did in time. */
export type Turn = { k: "begins"; grip: Grip } | { k: "broken"; from: number; by: number; planet: number } | { k: "held"; side: number };
export function turnOf(was: Front, now: Front): Turn | null {
  const before = gripOf(was), grip = gripOf(now);
  if (before && (now.act > was.act || now.phase !== "map")) return { k: "held", side: before.side };
  if (before && now.grip?.side !== before.side) {
    const planet = now.nodes.findIndex((v, i) => !v.home && !v.gone && was.nodes[i].owner === before.side && v.owner !== before.side);
    if (planet >= 0) return { k: "broken", from: before.side, by: now.nodes[planet].owner, planet };
  }
  return grip && !before ? { k: "begins", grip } : null;
}

export const planetsOf = (front: Front, side: number): number => front.nodes.reduce((n, v) => n + Number(!v.home && !v.gone && v.owner === side), 0);
/** Without any planet your ships hit harder. */
export const brave = (front: Front | null, side: number): boolean => !!front && side >= 0 && front.phase === "map" && !planetsOf(front, side);

/** Planets that this side can take back at once: next to its ship, and next to fleets that are still out there. */
export function waysBack(front: Front | null, side: number): Set<number> {
  const grip = gripOf(front), out = new Set<number>();
  if (!grip || side < 0 || side === grip.side) return out;
  for (const v of front!.nodes) if (!v.gone && ((v.home && v.owner === side) || sizeOf(v.armies[side]) >= 1)) for (const i of v.next) { const to = front!.nodes[i]; if (!to.gone && !to.home && to.owner === grip.side) out.add(i); }
  return out;
}

/** Crowns that went along with a planet since the last report. */
export interface Loot { planet: number; from: number; to: number; crowns: number }
export function lootOf(was: Front | null, now: Front | null): Loot[] {
  if (!was || !now || was.act !== now.act) return [];
  const crowns = [...was.crowns];
  return now.nodes.flatMap((v, planet) => {
    const from = was.nodes[planet]?.owner ?? -1, to = v.owner;
    if (v.home || v.gone || from < 0 || to < 0 || from === to) return [];
    const n = crowns[from] * FINALE.loot; crowns[from] -= n;
    // Less than a tenth is nothing that you could read.
    return n < 0.095 ? [] : [{ planet, from, to, crowns: Math.round(n * 10) / 10 }];
  });
}

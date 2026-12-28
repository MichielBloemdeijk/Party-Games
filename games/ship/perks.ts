import { enginesOf, weightOf } from "./build.ts";
import { PAINT } from "./pieces.ts";
import type { Ship } from "./schema.ts";

/** What a ship does for its owner outside of this game, in percent. Nothing here uses it: whoever has a use for it calls `perks`. */
export interface Perks { speed: number; attack: number; defence: number; supply: number; mood: number }
/** One of these at most, and all of them together. */
export const MOST = 5, TOTAL = 10;

/**
 * The small bonus that a ship gives. It is never more than TOTAL. A ship that is only beautiful gets the same as a sensible one,
 * because stickers, colours and strange pieces count for the mood as much as an engine counts for speed.
 */
export function perks(ship: Ship): Perks {
  const what = [...ship.pieces.values()].map((p) => p.what), n = (...ids: string[]) => what.filter((w) => ids.includes(w)).length, cap = (v: number) => Math.max(0, Math.min(MOST, Math.floor(v)));
  const looks = ship.stickers.size / 8 + new Set([...ship.pieces.values()].map((p) => `${p.what}${p.color}${p.look}`)).size / 6 + ship.gold.length + n("disco", "piano", "sheep", "plant", "eye", "gnome", "booth", "phonebox", "castle", "cuckoo", "croc");
  const out: Perks = {
    speed: cap(enginesOf(ship).length * 1.5 + n("button", "balloon")),
    attack: cap(n("plunger", "blower", "coop", "cannon") * 2 + n("horn")),
    defence: cap(weightOf(ship) / 300 + n("anchor", "plate") * 0.5),
    supply: cap(n("crate", "trough", "shed", "bench", "fridge") * 1),
    mood: cap(looks),
  };
  // Takes from the highest until it fits, and fills up a poor ship with mood, so that nobody has to build for the numbers.
  const sum = () => Object.values(out).reduce((a, b) => a + b, 0);
  while (sum() > TOTAL) { const most = (Object.keys(out) as (keyof Perks)[]).reduce((a, b) => (out[b] > out[a] ? b : a)); out[most]--; }
  while (sum() < TOTAL * 0.7 && out.mood < MOST) out.mood++;
  return out;
}

/** What other games get to know about a ship: what it does, and the paint that is on it most, at most two colours. */
export interface About { perks: Perks; paint: string[] }
export function about(ship: Ship): About {
  const count = new Map<number, number>(), add = (color: number, n: number) => { if (color) count.set(color, (count.get(color) ?? 0) + n); };
  for (const r of ship.rooms.values()) add(r.color, 5);
  for (const p of ship.pieces.values()) add(p.color, p.out ? 2 : 1);
  return { perks: perks(ship), paint: [...count].sort((a, b) => b[1] - a[1]).slice(0, 2).map(([c]) => PAINT[c]) };
}

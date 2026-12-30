import { placeOf } from "../rules/chairs.ts";
import type { Player } from "../schema.ts";
import type { MiniId } from "../spec.ts";

const hearts = new Set<MiniId>(["rocket", "magnets", "sheep", "airlock", "midnight", "shade", "swapshot"]);

/** The TV only knows public scores. The server settles ties and sends the places at the finish. */
export function standing(p: Player, game: MiniId): number {
  if (p.place) return -p.place;
  if (game === "blanket") return p.alive ? 1 + p.meter : p.score / (p.score + 1);
  if (game === "tiles") return p.score + p.meter / 1000;
  if (game === "walkies") return p.score + (p.lives ? 0.5 : 0);
  if (game === "behind") return Math.round(p.score);
  // The fraction orders ties by beer served, even with custom points per tray.
  if (game === "cheers") return p.score + p.vz / (p.vz + 100);
  if (!hearts.has(game)) return p.score;
  if (game === "shade") return p.lives - p.meter * 0.5;
  return p.lives + p.score / (p.score + 1);
}

export function label(p: Player, game: MiniId, laps: number): string {
  if (hearts.has(game)) return p.lives ? `${p.lives} ♥` : "Out";
  if (game === "blanket") return p.alive && !p.place ? `${Math.max(1, Math.round(p.meter * 37))}°` : `${p.score.toFixed(1)}s`;
  if (game === "chairs") return placeOf(p.tag) ? `${p.vz.toFixed(1)}s` : `L${Math.min(laps, Math.floor(p.score) + 1)}/${laps}`;
  return String(Math.round(p.score));
}

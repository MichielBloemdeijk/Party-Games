import { AROUND, SIZE, isOpen } from "./map.ts";
import { WRECK, isStorm } from "./rules.ts";

/**
 * Storms make systems worthless until a fleet flies in. They drift through space, so they do not need lanes.
 * They never enter a system with a fleet or an improvement, and spread in two ways:
 * - Storms at the edge of space (next to a void, the black hole or the end of the galaxy) spread along that edge.
 * - The others spread to any empty system that already touches two storms.
 */
interface Space { land: ArrayLike<number>; ships: ArrayLike<number>; builds: ArrayLike<number>; wrecks: ArrayLike<number> }

export const atRim = (land: ArrayLike<number>, i: number) => AROUND[i].some((j) => j < 0 || !isOpen(land[j]));
/** The kind of storm that belongs in this place. */
export const stormAt = (land: ArrayLike<number>, i: number) => (atRim(land, i) ? WRECK.RIM : WRECK.STORM);

/** The new storms of this round, as a map from system to kind. `young` storms do not spread yet. */
export function spread(s: Space, young: ReadonlySet<number>, inner: number, rim: number, rng: () => number): Map<number, number> {
  const out = new Map<number, number>();
  for (let i = 0; i < SIZE; i++) {
    if (!isOpen(s.land[i]) || s.ships[i] || s.builds[i] || s.wrecks[i]) continue;
    const near = AROUND[i].filter((j) => j >= 0 && isStorm(s.wrecks[j])), from = (kind: number) => near.some((j) => s.wrecks[j] === kind && !young.has(j));
    if (near.length >= 2 && from(WRECK.STORM) && rng() < inner) out.set(i, WRECK.STORM);
    else if (atRim(s.land, i) && from(WRECK.RIM) && rng() < rim) out.set(i, WRECK.RIM);
  }
  return out;
}

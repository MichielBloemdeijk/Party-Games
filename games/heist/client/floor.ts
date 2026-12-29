import { Ground } from "../ground.ts";
import { readPlace } from "../place.ts";
import type { HeistState } from "../schema.ts";

/** Rebuild the floor plan once per robbery, then update the doors, cars and broken furniture. */
export class FloorPlan {
  ground: Ground | null = null;
  private made = "";
  private open = "";

  build(match: HeistState): Ground | null {
    if (!match.place) return null;
    if (!this.ground || this.made !== match.place) {
      this.made = match.place;
      this.ground = new Ground(readPlace(match.place));
      this.open = "";
    }
    const now = [...match.locks].map((l) => Number(l > 0)).join("") + [...match.cars].map((c) => Number(c.gone)).join("") + match.broken.length;
    if (now !== this.open) {
      this.open = now;
      this.ground.update((n) => match.locks[n] ?? 0, (n) => !!match.cars[n]?.gone, match.broken);
    }
    return this.ground;
  }
}

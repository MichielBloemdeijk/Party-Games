import { byButton, poleNear, polesOf, type Ground, type Mover, type Spot } from "../move.ts";
import { STOP, type BusState, type Player } from "../schema.ts";
import { caseNear } from "../sim.ts";

/** The same suitcase for the white ring and the Grab button. */
export function suitcaseToGrab(state: BusState, self: Player, p: Mover, G: Ground): number {
  if (G.frozen || state.what === STOP || !self.inGame || !self.alive || self.seat || self.bag || p.held || p.stun || p.air || p.dash) return -1;
  if (byButton(p, G) || (p.grip >= G.W.again && poleNear(p, G))) return -1;
  return caseNear(state, p, G.W.reach, self.place > 1);
}

/** Where the practice arrows lead during the bell. */
export function practicePole(poles: string, p: { x: number; y: number }): Spot | null {
  let best: Spot | null = null, near = Infinity;
  for (const pole of polesOf(poles)) {
    const d = Math.hypot(pole[0] - p.x, pole[1] - p.y);
    if (d < near) { best = pole; near = d; }
  }
  return best;
}

import type { Player } from "../schema.ts";
import type { Spot } from "./trucks.ts";

const FIELDS = ["x", "y", "dir", "tail", "ox", "oy", "sway", "v", "steer"] as const;
const copy = (p: Player): Spot => ({ x: p.x, y: p.y, dir: p.dir, tail: p.tail, ox: p.ox, oy: p.oy, sway: p.sway, v: p.v, steer: p.steer, burn: p.burn });

/** Practice has no server, so nothing smooths what you see there. Many screens are faster than the rules: this is where a truck is between the last two steps. */
export class Between {
  private was = new Map<string, Spot>(); private rest = 0; private last = 0;
  /** Call this before every step. */
  keep(players: { forEach(f: (p: Player, id: string) => void): void }, dt: number): void {
    this.rest = Math.max(0, this.rest - dt);
    this.was.clear(); players.forEach((p, id) => this.was.set(id, copy(p)));
  }
  /** Once per picture, before the steps. */
  time(now: number, dt: number): void { this.rest = Math.min(dt, this.rest + (now - this.last) / 1000); this.last = now; }
  at(id: string, p: Player, dt: number): Spot {
    const w = this.was.get(id), to = copy(p), k = Math.max(0, Math.min(1, this.rest / dt));
    // Somebody who was put somewhere else does not fly there.
    if (!w || Math.hypot(to.x - w.x, to.y - w.y) > 3) return to;
    for (const f of FIELDS) to[f] = w[f] + (to[f] - w[f]) * k;
    return to;
  }
}

import { knotOf, type Point } from "../group.ts";
import type { ElasticState } from "../schema.ts";

/** A wide opening shot pulls in on one band. The camera lowers for a rescue. */
export class BandShot {
  x = 0; y = 0; height = 0; back = 0; lift = 0.5; turn = 0;
  private time = 0;

  update(state: Pick<ElasticState, "phase" | "timer">, band: Point[], rescue: boolean, aspect: number, dt: number): void {
    const centre = knotOf(band);
    const reach = Math.max(...band.map((p) => Math.hypot(p.x - centre.x, p.y - centre.y)));
    const wide = Math.max(0.35, Math.min(1, aspect));
    const intro = state.phase === "countdown" ? Math.min(1, state.timer / 3) : 0;
    const tilt = rescue ? 0.58 : state.phase === "results" ? 0.45 : 0.81 + intro * 0.33;
    // At 48 degrees the half-frame is 0.445 times the distance. Leave some room for motion.
    const distance = Math.max((reach + 2.4) / (0.36 * wide), (state.phase === "results" ? 11 : 17) / Math.sqrt(wide)) + intro * 11;
    const x = centre.x * (0.92 - intro * 0.35), y = centre.y * (0.92 - intro * 0.35);
    const pan = this.height ? 1 - Math.exp(-6 * dt) : 1, zoom = this.height ? 1 - Math.exp(-3.2 * dt) : 1;
    this.x += (x - this.x) * pan; this.y += (y - this.y) * pan;
    this.height += (distance * Math.sin(tilt) - this.height) * zoom;
    this.back += (distance * Math.cos(tilt) - this.back) * zoom;
    this.lift += ((rescue ? 0 : 0.5) - this.lift) * zoom;
    this.time += dt;
    this.turn = Math.sin(this.time * 0.23) * 0.38;
  }
}

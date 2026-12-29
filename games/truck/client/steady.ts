import type { Spot } from "./trucks.ts";

/** Metres and radians that may come in one picture by surprise, and seconds in which the rest of a surprise fades away. */
const FREE = 0.12, TURN = 0.05, FADE = 0.05;
const turned = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/**
 * Your own truck, drawn. When somebody bumps you, the server puts you somewhere else, and that came in one jump.
 * Whatever did not come from your own speed is spread over about an eighth of a second here, for the truck and the camera together.
 */
export class Steady {
  private was: Spot | null = null; private x = 0; private y = 0; private dir = 0; private tail = 0;
  readonly at: Spot = { x: 0, y: 0, dir: 0, tail: 0, ox: 0, oy: 0, sway: 0, v: 0, steer: 0, burn: false };
  /** Call once per picture. */
  step(to: Spot, dt: number): Spot {
    const w = this.was;
    if (w) {
      const v = (w.v + to.v) / 2, dx = to.x - w.x - Math.cos(to.dir) * v * dt, dy = to.y - w.y - Math.sin(to.dir) * v * dt, far = Math.hypot(dx, dy), k = Math.exp(-dt / FADE), a = turned(to.dir - w.dir), b = turned(to.tail - w.tail);
      this.x *= k; this.y *= k; this.dir *= k; this.tail *= k;
      // Far away is a new place, not a bump.
      if (far > 7 || Math.abs(a) > 1.2) this.x = this.y = this.dir = this.tail = 0;
      else {
        if (far > FREE) { const m = 1 - FREE / far; this.x -= dx * m; this.y -= dy * m; }
        if (Math.abs(a) > TURN) this.dir -= a - Math.sign(a) * TURN;
        if (Math.abs(b) > TURN * 1.6 && Math.abs(b) < 1) this.tail -= b - Math.sign(b) * TURN * 1.6;
      }
    }
    this.was = { ...to };
    return Object.assign(this.at, to, { x: to.x + this.x, y: to.y + this.y, dir: to.dir + this.dir, tail: to.tail + this.tail });
  }
  cut(): void { this.was = null; this.x = this.y = this.dir = this.tail = 0; }
}

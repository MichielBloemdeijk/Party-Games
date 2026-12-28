import type { Spot } from "./trucks.ts";

/**
 * Other trucks come over the network in small jumps, and at 30 metres per second you would see each of them.
 * So they roll on with their own speed, and are only pulled gently to where the server says that they are.
 */
export class Glide {
  private all = new Map<string, Spot>();
  /** Call once per picture and per truck. */
  step(id: string, to: Spot, dt: number): void {
    const s = this.all.get(id);
    if (!s || Math.hypot(to.x - s.x, to.y - s.y) > 9 || Math.abs(to.dir - s.dir) > 1.5) { this.all.set(id, { ...to }); return; }
    const k = 1 - Math.exp(-9 * dt), q = 1 - Math.exp(-16 * dt), mid = (s.dir + to.dir) / 2, go = to.v * dt;
    s.x += Math.cos(mid) * go; s.y += Math.sin(mid) * go;
    s.x += (to.x - s.x) * k; s.y += (to.y - s.y) * k;
    for (const f of ["dir", "tail", "ox", "oy", "sway", "steer", "v"] as const) s[f] += (to[f] - s[f]) * q;
    s.burn = to.burn;
  }
  get(id: string): Spot | undefined { return this.all.get(id); }
}

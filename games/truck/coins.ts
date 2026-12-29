import type { Country } from "./country.ts";
import { cabAt } from "./drive.ts";
import { Coins } from "./schema.ts";
import type { TruckSim } from "./sim.ts";

/** Coins in a row, and metres between them. */
export const ROW = 5, GAP = 4.5;
/** Metres of road between two rows, and seconds until an empty row is full again. */
const EVERY = 48, BACK = 12;

/** Where coin `i` of a row lies. The same on the server and on every screen. */
export function coinAt(C: Country, c: Coins, i: number): { x: number; y: number; h: number } {
  const r = C.roads[c.road], q = C.at(r, Math.max(1, Math.min(r.len - 1, c.s + (i - (ROW - 1) / 2) * GAP)));
  return { x: q.x - q.dy * c.off, y: q.y + q.dx * c.off, h: q.h };
}

/** Rows of coins on the roads between the open yards, on one side or the other, and money that somebody lost. */
export class Purse {
  private readonly sim: TruckSim;
  private made = 0;
  /** Seconds until a row is full again, or until lost money is gone. */
  private readonly wait = new Map<string, number>();
  constructor(sim: TruckSim) { this.sim = sim; }

  newShift(): void {
    const { state: s, country: C, rules: R, jobs, rng } = this.sim, all: { x: number; y: number }[] = [];
    s.coins.clear(); this.wait.clear();
    if (!R.coin) return;
    for (const a of jobs.open) for (const b of jobs.open) {
      if (a >= b) continue;
      const n = C.nodes[C.depots[a].node]; let { x, y } = n, dir = Math.atan2(C.depots[b].y - y, C.depots[b].x - x), far = 0;
      for (let i = 0; i < 300; i++) {
        const q = C.guide(x, y, dir, b, 6); x = q.x; y = q.y; dir = Math.atan2(q.dy, q.dx);
        if (q.left < 36) break;
        if ((far += 6) < EVERY || C.ground(x, y).depot >= 0 || C.depots.some((d) => Math.hypot(d.x - x, d.y - y) < 38) || all.some((o) => Math.hypot(o.x - x, o.y - y) < 32)) continue;
        far = 0; all.push({ x, y });
        const g = C.nearest(x, y), r = C.roads[g.road], c = new Coins();
        // A bad road has something to make up for.
        Object.assign(c, { road: g.road, s: g.s, off: (rng() < 0.5 ? -1 : 1) * r.half * (0.3 + rng() * 0.25), left: (1 << ROW) - 1, n: R.coin * (r.kind === "dirt" ? 2 : 1) });
        s.coins.set(`c${++this.made}`, c);
      }
    }
  }

  step(dt: number): void {
    const sim = this.sim, s = sim.state, C = sim.country;
    for (const [k, t] of this.wait) {
      if (t > dt) { this.wait.set(k, t - dt); continue; }
      this.wait.delete(k);
      const c = s.coins.get(k);
      if (!c) continue;
      if (c.lost) s.coins.delete(k); else { c.left = (1 << ROW) - 1; c.off = -c.off; }
    }
    const all = sim.people();
    for (const [k, c] of s.coins) {
      if (!c.left) continue;
      const mid = coinAt(C, c, (ROW - 1) / 2);
      for (const [id, p] of all) {
        if (Math.abs(p.x - mid.x) + Math.abs(p.y - mid.y) > 26 || p.back > 1) continue;
        const nose = cabAt(p, 2.4);
        for (let i = 0; i < ROW; i++) {
          if (!(c.left & (1 << i))) continue;
          const q = coinAt(C, c, i);
          if (Math.hypot(q.x - nose.x, q.y - nose.y) > 2.5) continue;
          c.left &= ~(1 << i); sim.jobs.earn(p, c.n); p.tank = Math.min(1, p.tank + 0.02);
          sim.fx("coin", id, q, c.n);
        }
      }
      if (!c.left) { if (c.lost) { s.coins.delete(k); this.wait.delete(k); } else this.wait.set(k, BACK); }
    }
  }
  /** Knocks money out of somebody. It lies on the road in front of them, for whoever is first. */
  spill(x: number, y: number, dir: number, n: number): void {
    const { state: s, country: C } = this.sim, g = C.nearest(x, y), r = C.roads[g.road], q = C.at(r, g.s), way = q.dx * Math.cos(dir) + q.dy * Math.sin(dir) >= 0 ? 1 : -1, c = new Coins(), k = `c${++this.made}`;
    Object.assign(c, { road: g.road, s: Math.max(12, Math.min(r.len - 12, g.s + way * 24)), off: (this.sim.rng() - 0.5) * r.half * 0.8, left: (1 << ROW) - 1, n, lost: true });
    s.coins.set(k, c); this.wait.set(k, 12);
  }
}

import { discs } from "./contacts.ts";
import { shove, tame } from "./drive.ts";
import { Car, type Player } from "./schema.ts";
import type { TruckSim } from "./sim.ts";

/** Where a small car is on its way, and what it is up to. */
interface Trip { road: number; s: number; to: number; end: number; way: number; pace: number; v: number; /** Thrown aside, and how fast that still goes. */ ox: number; oy: number; vx: number; vy: number; spin: number; /** Moves over for a horn. */ aside: number; near: Map<string, { least: number; cool: number }> }
const R = 1.15;

/** The small cars. They only want to go home, they never block anybody for long, and a truck simply bounces them away. */
export class Traffic {
  readonly trips: Trip[] = [];
  private readonly sim: TruckSim;
  constructor(sim: TruckSim) { this.sim = sim; }

  reset(): void { this.trips.length = 0; this.sim.state.cars.clear(); this.fill(); }
  /** As many as there should be now. */
  fill(): void {
    const sim = this.sim, C = sim.country, want = Math.round(sim.rules.cars * (sim.state.weather === "rush" ? 1.7 : 1)), roads = C.roads.filter((r) => r.kind !== "dirt" && r.stops.length > 1);
    while (roads.length && this.trips.length < want) {
      const r = roads[Math.floor(sim.rng() * roads.length)], k = Math.floor(sim.rng() * (r.stops.length - 1)), way = sim.rng() < 0.5 ? 1 : -1, a = r.stops[k], b = r.stops[k + 1];
      this.trips.push({ road: r.n, s: a.s + (b.s - a.s) * sim.rng(), to: way > 0 ? b.node : a.node, end: way > 0 ? b.s : a.s, way, pace: 9 + sim.rng() * 4, v: 9, ox: 0, oy: 0, vx: 0, vy: 0, spin: 0, aside: 0, near: new Map() });
      const c = new Car(); sim.state.cars.push(c); this.place(this.trips.length - 1);
    }
    while (this.trips.length > want) { this.trips.pop(); sim.state.cars.pop(); }
  }
  private place(n: number): void {
    const t = this.trips[n], c = this.sim.state.cars[n], r = this.sim.country.roads[t.road], q = this.sim.country.at(r, t.s), lane = r.half * 0.48 + t.aside * 2.6;
    c.x = q.x - q.dy * t.way * lane + t.ox; c.y = q.y + q.dx * t.way * lane + t.oy;
    const a = Math.atan2(q.dy * t.way, q.dx * t.way);
    c.dir += tame(a - c.dir) * (c.dizzy > 0 ? 0 : 0.2) + t.spin;
  }

  step(dt: number): void {
    const sim = this.sim, C = sim.country, all = sim.people(), sets = all.map(([, p]) => discs(p));
    this.trips.forEach((t, n) => {
      const c = sim.state.cars[n];
      if (!c) return;
      c.dizzy = Math.max(0, c.dizzy - dt); t.aside = Math.max(0, t.aside - dt * 0.4);
      t.ox += t.vx * dt; t.oy += t.vy * dt; const k = Math.exp(-2.6 * dt); t.vx *= k; t.vy *= k; t.spin *= k;
      if (c.dizzy <= 0) { t.spin = 0; const b = Math.exp(-1.4 * dt); t.ox *= b; t.oy *= b; }
      // Does somebody stand in front of it?
      const fx = Math.cos(c.dir), fy = Math.sin(c.dir);
      let room = 99;
      for (const set of sets) for (const d of set) { const dx = d.x - c.x, dy = d.y - c.y, ahead = dx * fx + dy * fy; if (ahead > 0 && ahead < 16 && Math.abs(dy * fx - dx * fy) < 2.6) room = Math.min(room, ahead - 3.5); }
      const want = c.dizzy > 0 ? 0 : Math.min(t.pace, Math.max(0, room) * 1.4);
      t.v += Math.max(-14 * dt, Math.min(5 * dt, want - t.v));
      t.s += t.v * t.way * dt;
      if ((t.end - t.s) * t.way <= 0) this.turn(t);
      this.place(n);
      all.forEach(([id, p], i) => this.meet(n, id, p, sets[i], dt));
    });
    void C;
  }
  /** At a crossing it takes any other road. */
  private turn(t: Trip): void {
    const C = this.sim.country, out = C.nodes[t.to].out.filter((e) => C.roads[e.road].kind !== "dirt"), other = out.filter((e) => e.road !== t.road || Math.sign(e.s1 - e.s0) === t.way), e = (other.length ? other : out)[Math.floor(this.sim.rng() * (other.length || out.length))];
    if (!e) { t.way *= -1; return; }
    const was = C.at(C.roads[t.road], t.s), lane = C.roads[t.road].half * 0.48, x = was.x - was.dy * t.way * lane + t.ox, y = was.y + was.dx * t.way * lane + t.oy;
    t.road = e.road; t.s = e.s0; t.to = e.to; t.end = e.s1; t.way = Math.sign(e.s1 - e.s0) || 1;
    // It cuts the corner instead of jumping to its new lane.
    const now = C.at(C.roads[t.road], t.s), l = C.roads[t.road].half * 0.48;
    t.ox = x - (now.x - now.dy * t.way * l); t.oy = y - (now.y + now.dx * t.way * l);
  }
  private meet(n: number, id: string, p: Player, set: ReturnType<typeof discs>, dt: number): void {
    const sim = this.sim, t = this.trips[n], c = sim.state.cars[n], near = t.near.get(id);
    if (near) near.cool -= dt;
    if (Math.abs(p.x - c.x) + Math.abs(p.y - c.y) > 24) { if (near && near.cool <= 0) t.near.delete(id); return; }
    let gap = 99;
    for (const d of set) {
      const dx = c.x - d.x, dy = c.y - d.y, far = Math.hypot(dx, dy), depth = d.r + R - far;
      gap = Math.min(gap, -depth);
      if (depth <= 0) continue;
      const nx = dx / (far || 1), ny = dy / (far || 1), hard = Math.max(0, d.vx * nx + d.vy * ny + t.v * -(Math.cos(c.dir) * nx + Math.sin(c.dir) * ny));
      t.ox += nx * depth; t.oy += ny * depth;
      if (hard > 2 && c.dizzy < 1.6) {
        t.vx = nx * (4 + hard * 0.9); t.vy = ny * (4 + hard * 0.9); t.spin = (sim.rng() < 0.5 ? -1 : 1) * Math.min(0.24, hard * 0.012); c.dizzy = 2.2; t.v = 0;
        shove(p, d.part, d.at, -nx, -ny, 0, 0, d.vx * 0.86, d.vy * 0.86);
        if (hard > 5) { const m = sim.meta.get(id)!; if (sim.now >= m.bumped) { m.bumped = sim.now + 0.45; sim.cargo.jolt(id, p, hard * 0.32); } }
        sim.fx("boink", id, c, hard);
      }
      t.near.set(id, { least: 99, cool: 3 });
    }
    // A hair between you and a car, at speed.
    const rel = Math.hypot(Math.cos(p.dir) * p.v - Math.cos(c.dir) * t.v, Math.sin(p.dir) * p.v - Math.sin(c.dir) * t.v);
    if (c.dizzy > 0 || p.v < 13 || rel < 11) return;
    if (!near) { if (gap < 1.5) t.near.set(id, { least: gap, cool: 0.3 }); return; }
    if (near.least < 90 && near.cool <= 0) {
      const tips = sim.content.gear[p.gear]?.tips ?? 1, n = sim.rules.shave * tips;
      near.least = 99; near.cool = 3; p.shaves++;
      sim.jobs.earn(p, n); p.tank = Math.min(1, p.tank + sim.rules.boostShave);
      sim.fx("shave", id, c, n);
    }
  }
  /** Whoever hears a horn right behind them gets out of the way. */
  hear(p: Player): void {
    const fx = Math.cos(p.dir), fy = Math.sin(p.dir);
    this.trips.forEach((t, n) => { const c = this.sim.state.cars[n], dx = c.x - p.x, dy = c.y - p.y, ahead = dx * fx + dy * fy; if (ahead > 0 && ahead < 45 && Math.abs(dy * fx - dx * fy) < 8) t.aside = 1; });
  }
}

import { TRAILER } from "./country.ts";
import { BOX, CAB, boxAt, cabAt, shove } from "./drive.ts";
import type { Player } from "./schema.ts";
import type { TruckSim } from "./sim.ts";
import { BLOW_RANGE } from "./spec.ts";

interface Disc { x: number; y: number; r: number; part: 0 | 1; at: number; /** How fast this spot moves. */ vx: number; vy: number }
/** Everything of one truck, as circles. */
export function discs(p: Player): Disc[] {
  const c = Math.cos(p.dir), s = Math.sin(p.dir), vx = c * p.v - s * p.u, vy = s * p.v + c * p.u, tc = Math.cos(p.tail), ts = Math.sin(p.tail);
  const all: Disc[] = CAB.map(([at, r]) => ({ ...cabAt(p, at), r, part: 0, at, vx, vy }));
  // A trailer that is still being pulled in goes through everything, so nobody gets stuck on it.
  if (p.tow && Math.abs(p.ox) + Math.abs(p.oy) < 1) for (const [at, r] of BOX) all.push({ ...boxAt(p, at), r, part: 1, at, vx: vx - ts * p.tw * at, vy: vy + tc * p.tw * at });
  return all;
}

/** Trucks that touch each other, and trailers that stand in the way. */
export class Contacts {
  private readonly sim: TruckSim;
  constructor(sim: TruckSim) { this.sim = sim; }

  /** Something hit something. `by` is who drove into it. */
  crash(id: string, hard: number, at: { x: number; y: number }, _part: number, by: string): void {
    const sim = this.sim, p = sim.state.players.get(id), m = sim.meta.get(id);
    if (!p || !m || p.back > 0 || sim.now < m.bumped) return;
    m.bumped = sim.now + 0.45;
    if (by) { m.hitBy = by; m.hitAt = sim.now; }
    p.dents++;
    if (p.guest) m.tip = Math.max(sim.rules.tipBump, m.tip - sim.rules.tipBump);
    sim.cargo.jolt(id, p, hard);
    sim.fx(by ? "bump" : "crash", id, at, hard, by);
  }

  step(dt: number): void {
    const sim = this.sim, all = sim.people(), R = sim.rules, sets = all.map(([, p]) => discs(p));
    for (const [, p] of all) p.draft = Math.max(0, p.draft - dt * 2.5);
    for (let i = 0; i < all.length; i++) for (let j = 0; j < all.length; j++) if (i !== j) this.follow(all[i][1], all[j][1], dt);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [a, p] = all[i], [b, q] = all[j];
      // Whoever was just put back on the road can't be hit, and hits nobody.
      if (Math.abs(p.x - q.x) + Math.abs(p.y - q.y) > 44 || p.back > 0.3 || q.back > 0.3) continue;
      let hard = 0, at = { x: 0, y: 0 }, pushP = 0, pushQ = 0;
      const mp = this.weight(p, a), mq = this.weight(q, b), sp = mq / (mp + mq);
      for (const d of sets[i]) for (const e of sets[j]) {
        const dx = d.x - e.x, dy = d.y - e.y, far = Math.hypot(dx, dy), depth = d.r + e.r - far;
        if (depth <= 0) continue;
        const nx = far > 1e-4 ? dx / far : 1, ny = far > 1e-4 ? dy / far : 0, into = -((d.vx - e.vx) * nx + (d.vy - e.vy) * ny);
        if (into > hard) { hard = into; at = { x: e.x + nx * e.r, y: e.y + ny * e.r }; pushP = -(d.vx * nx + d.vy * ny); pushQ = e.vx * nx + e.vy * ny; }
        shove(p, d.part, d.at, nx, ny, depth * sp, 0.1, e.vx * sp + d.vx * (1 - sp), e.vy * sp + d.vy * (1 - sp));
        shove(q, e.part, e.at, -nx, -ny, depth * (1 - sp), 0.1, d.vx * (1 - sp) + e.vx * sp, d.vy * (1 - sp) + e.vy * sp);
        if (into > 3) {
          // The slower one flies furthest, because that is what everybody came for.
          const kick = Math.min(7, into * 0.28) * R.bump, gp = sim.content.gear[p.gear]?.bump ?? 1, gq = sim.content.gear[q.gear]?.bump ?? 1;
          this.kick(p, nx, ny, kick * sp * gq); this.kick(q, -nx, -ny, kick * (1 - sp) * gp);
        }
      }
      if (hard > 2) {
        // Whoever pushes a thief away is rid of them.
        if (hard > 3 && p.thief === b && pushP > pushQ) sim.jobs.shake(b); else if (hard > 3 && q.thief === a && pushQ > pushP) sim.jobs.shake(a);
        this.stopped(a, p, b); this.stopped(b, q, a);
        if (hard > 4) { if (!p.tow && q.tow && pushP > pushQ) this.knock(b, q); else if (!q.tow && p.tow && pushQ > pushP) this.knock(a, p); }
      }
      if (hard > 2.5) { this.crash(a, hard * (pushP > pushQ ? 0.6 : 1), at, 0, b); this.crash(b, hard * (pushQ > pushP ? 0.6 : 1), at, 0, a); }
    }
    // Trailers that nobody pulls. The ones in a yard stand on their brakes.
    for (const [tid, t] of sim.state.trailers) {
      if (t.by) continue;
      const l = sim.jobs.loose.get(tid), c = Math.cos(t.a), s = Math.sin(t.a);
      all.forEach(([id, p], n) => {
        if (Math.abs(p.x - t.x) + Math.abs(p.y - t.y) > 34 || (Math.abs(p.ox) + Math.abs(p.oy) > 0)) return;
        for (const d of sets[n]) for (const [at, r] of BOX) {
          const dx = d.x - t.x - c * at, dy = d.y - t.y - s * at, far = Math.hypot(dx, dy), depth = d.r + r - far;
          if (depth <= 0) continue;
          const nx = far > 1e-4 ? dx / far : 1, ny = far > 1e-4 ? dy / far : 0, give = l ? 0.45 : 0, hard = shove(p, d.part, d.at, nx, ny, depth * (1 - give), 0.1);
          if (l) { t.x -= nx * depth * give; t.y -= ny * depth * give; t.a += ((nx * s - ny * c) * depth * give * at) / 30; l.v -= (nx * c + ny * s) * hard * 0.4; }
          if (hard > 3) this.crash(id, hard, { x: d.x - nx * d.r, y: d.y - ny * d.r }, d.part, "");
        }
      });
    }
  }
  private weight(p: Player, id: string): number { return (p.tow ? 1.5 + this.sim.loadDef(p.tow).heavy * 0.5 : 1.35) * (this.blocks(id) ? 3 : 1); }
  /** Stands across the road with a trailer. After a few seconds others can push it away again. */
  private blocks(id: string): boolean { const t = this.sim.meta.get(id)!.across; return t > 0.4 && t < 7; }
  private stopped(id: string, p: Player, by: string): void {
    const sim = this.sim, m = sim.meta.get(id)!;
    if (!this.blocks(id) || m.blocked.includes(by) || m.blocked.length >= 3 || !sim.rules.block) return;
    m.blocked.push(by); sim.jobs.earn(p, sim.rules.block); sim.fx("block", id, p, sim.rules.block, by);
  }
  /** Money falls out of a loaded truck that is rammed by an empty one. */
  private knock(id: string, p: Player): void {
    const sim = this.sim, m = sim.meta.get(id)!;
    if (sim.now < m.knocked || !sim.rules.knock) return;
    m.knocked = sim.now + 5; sim.purse.spill(p.x, p.y, p.dir, sim.rules.knock);
  }
  /** A horn so big that everybody close by slides away. It also shakes off a thief. */
  blow(id: string, p: Player, hard: number): void {
    const sim = this.sim;
    for (const [k, q] of sim.people()) {
      const dx = q.x - p.x, dy = q.y - p.y, far = Math.hypot(dx, dy) || 1;
      if (q === p || far > BLOW_RANGE) continue;
      this.kick(q, dx / far, dy / far, hard * (1.2 - far / BLOW_RANGE));
      const m = sim.meta.get(k)!;
      m.hitBy = id; m.hitAt = sim.now;
      if (p.thief === k) sim.jobs.shake(k);
      sim.fx("bump", k, q, 4, id);
    }
  }
  private kick(p: Player, nx: number, ny: number, n: number): void { const c = Math.cos(p.dir), s = Math.sin(p.dir); p.v += (nx * c + ny * s) * n; p.u += (ny * c - nx * s) * n; }

  /** In the wake of `q`. */
  private follow(p: Player, q: Player, dt: number): void {
    if (p.v < 9 || q.v < 7) return;
    const back = q.tow ? boxAt(q, -TRAILER.back) : q, nose = cabAt(p, 4.6), dx = back.x - nose.x, dy = back.y - nose.y, c = Math.cos(p.dir), s = Math.sin(p.dir), ahead = dx * c + dy * s, side = Math.abs(dy * c - dx * s);
    if (ahead < 0.5 || ahead > 20 || side > 2.4 || Math.cos(p.dir - q.dir) < 0.8) return;
    p.draft = Math.min(1, p.draft + dt * 4.5); p.tank = Math.min(1, p.tank + dt * 0.07);
  }
}

import { TRAILER } from "./country.ts";
import { boxAt, rough } from "./drive.ts";
import { Spill, type Player, type Trailer } from "./schema.ts";
import type { TruckSim } from "./sim.ts";

/** Seconds of panic. It goes faster when you drive smoothly. */
export const WAKE = 6;
/** Seconds of deep sleep after that. */
const NAP = 4;
/** What a load does on the way, and what that costs. */
export class Cargo {
  private readonly sim: TruckSim;
  private spills = 0;
  /** Per trailer: until when it does not fall over again and sleeps through everything, for how long nothing went wrong, when it nearly broke, and where it last left soup. */
  private readonly last = new Map<string, { fell: number; x: number; y: number; kick: number; v: number; nap: number; calm: number; scared: number }>();
  constructor(sim: TruckSim) { this.sim = sim; }

  /** A new match reuses trailer ids, including the first giraffe in practice. */
  reset(): void { this.last.clear(); }

  /** Part of the load is gone. */
  lose(t: Trailer, part: number): void {
    if (part <= 0) return;
    const { sim } = this, { least, bursts } = sim.loadDef(t.kind), p = sim.state.players.get(t.by), l = this.last.get(p?.trailer ?? ""), left = t.left - (bursts && t.left < least + 0.2 ? part / 2 : part);
    if (l) l.calm = 0;
    // The first time that it would break it only just holds, and everybody gets a fright. Then there is a moment to do better.
    if (l?.scared && sim.now < l.scared + sim.rules.fright) return;
    if (bursts && p && l && !l.scared && sim.rules.fright && left <= least) { l.scared = sim.now; t.left = Math.min(t.left, least + 0.1); sim.fx("fright", t.by, boxAt(p, -5), 0, t.kind); return; }
    t.left = Math.max(least, left);
  }

  step(dt: number): void {
    const sim = this.sim, s = sim.state;
    for (const k of this.last.keys()) if (!s.trailers.has(k)) this.last.delete(k);
    for (const [id, p] of sim.people()) {
      const t = sim.trailerOf(p);
      if (!t) continue;
      const K = sim.loadDef(t.kind), g = sim.country.ground(p.x, p.y), bad = rough(g, sim.country) && Math.abs(p.v) > 6, over = Math.abs(p.sway) - 1;
      let l = this.last.get(p.trailer);
      if (!l) this.last.set(p.trailer, (l = { fell: 0, x: p.x, y: p.y, kick: 0, v: p.v, nap: 0, calm: 0, scared: 0 }));
      // One piece at a time, with a moment to do better in between.
      if (over > 0 && K.spill && sim.now > l.fell) { l.fell = sim.now + 2.5; this.lose(t, K.spill * (0.5 + over)); sim.fx("tumble", id, boxAt(p, -5), over); }
      if (bad && K.rough && Math.abs(p.v) > sim.rules.grass) this.lose(t, K.rough * dt);
      // Whoever drives well for a while gets some of it back.
      if (Math.abs(p.sway) < 0.75 && p.v > 8 && (l.calm += dt) > 5 && t.left < 0.97) t.left = Math.min(0.97, t.left + 0.012 * dt);
      if (K.bursts && t.left <= K.least + 0.001) { sim.jobs.burst(id, p, t); continue; }
      if (K.trick === "sleeps") {
        // Rough roads, wild bends and hitting the brakes. Hoots and bumps come from outside.
        const jerk = (p.v - l.v) / dt; l.v = p.v;
        if (t.awake > 0) {
          // Smooth is what sings it to sleep again. Whoever swerves waits until it has had enough.
          t.awake = Math.max(0, t.awake - dt * (Math.abs(p.steer) < 0.3 && jerk > -9 && !bad ? sim.rules.hush : Math.abs(p.steer) > 0.75 ? 0.5 : 1));
          if ((l.kick -= dt) <= 0) { l.kick = 0.35; p.swayV += (sim.rng() - 0.5) * 9; p.tw += (sim.rng() - 0.5) * 1.1; }
          if (t.awake <= 0) { t.mood = 0.1; l.nap = sim.now + NAP; }
        } else if (sim.now > l.nap) {
          const soft = sim.content.gear[p.gear]?.soft ?? 1;
          t.mood = Math.max(0, t.mood + (((over > -0.15 ? 0.8 : 0) + (bad ? 0.22 : 0) + (jerk < -11 ? 1.1 : 0)) * soft - 0.13) * dt);
          if (t.mood >= 1) this.wake(id, p, t);
        }
      }
      if (K.trick === "slick" && Math.abs(p.sway) > 0.8 && Math.abs(p.v) > 5 && Math.hypot(p.x - l.x, p.y - l.y) > 5) { l.x = p.x; l.y = p.y; this.leak(p); }
    }
    for (const [k, q] of s.spills) { q.life -= dt; if (q.life <= 0 || s.spills.size > 40) { s.spills.delete(k); continue; } for (const [id, p] of sim.people()) if (p.slip <= 0 && p.v > 6 && Math.hypot(p.x - q.x, p.y - q.y) < q.r + 0.6) { p.slip = 0.75; sim.fx("slip", id, p); } }
  }

  /** Soup on the road, right behind somebody. */
  leak(p: Player): void {
    const at = boxAt(p, p.tow ? -TRAILER.back : -3), q = new Spill();
    Object.assign(q, { x: at.x, y: at.y, r: 2.2 + this.sim.rng(), life: 14 });
    this.sim.state.spills.set(`s${++this.spills}`, q);
  }

  private wake(id: string, p: Player, t: Trailer): void { if (t.woke && this.sim.gentle) { t.mood = 0.9; return; } t.mood = 1; t.awake = WAKE; p.tale.woken++; this.lose(t, t.woke++ ? 0.05 : 0.1); this.sim.fx("wake", id, boxAt(p, -4)); }

  /** Just fell asleep again, so nothing wakes it for a moment. */
  private naps(p: Player): boolean { return this.sim.now < (this.last.get(p.trailer)?.nap ?? 0); }
  /** Somebody hoots. */
  hear(by: string, from: Player): void {
    const sim = this.sim, far = sim.rules.honkRange;
    for (const [id, p] of sim.people()) {
      const t = sim.trailerOf(p);
      if (!t || t.awake > 0 || sim.loadDef(t.kind).trick !== "sleeps" || this.naps(p)) continue;
      const d = Math.hypot(p.x - from.x, p.y - from.y);
      if (d > far) continue;
      t.mood += 0.72 * (1 - 0.4 * d / Math.max(1, far));
      if (t.mood >= 1) { if (by !== id) { const m = sim.meta.get(id)!; m.hitBy = by; m.hitAt = sim.now; from.tale.woke++; } this.wake(id, p, t); }
    }
  }
  /** The truck or the trailer hits something. */
  jolt(id: string, p: Player, hard: number): void {
    const sim = this.sim, t = sim.trailerOf(p);
    if (!t) return;
    const K = sim.loadDef(t.kind), k = Math.min(1.4, hard / 10) * (sim.content.gear[p.gear]?.soft ?? 1);
    this.lose(t, K.fragile * k);
    p.swayV += (sim.rng() < 0.5 ? -1 : 1) * k * 5;
    if (K.trick === "sleeps" && t.awake <= 0 && !this.naps(p)) { t.mood += 0.25 + k * 0.7; if (t.mood >= 1) this.wake(id, p, t); }
    if (K.trick === "bangs" && hard > 3.5) { p.v += 9; p.yaw += (sim.rng() - 0.5) * 3; p.tank = Math.min(1, p.tank + 0.3); sim.fx("bang", id, boxAt(p, -5), k); }
  }
}

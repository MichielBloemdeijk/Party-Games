import { go, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Player: tag = PLUS or MINUS, meter = seconds until you can flip again.
// Thing "core": the big magnet in the middle. n = PLUS or MINUS, v = seconds until it flips.
export const PLUS = 1, MINUS = 2;

export const magnetMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "open", solids: [...s.things.values()].filter((t) => t.kind === "core") }),
};

/** The same pushes, different pulls. One button flips you, and the floor gets smaller. */
export class Magnets extends Mini {
  private get M() { return this.sim.content.magnets.main; }
  get limit() { return this.M.time + 6; }
  private full = 8;
  private core!: Thing;
  /** Who flung somebody last, for the credit. */
  private flips = new Map<string, number>();
  private flung = new Map<string, { by: string; at: number }>();

  begin(): void {
    this.full = this.s.r = this.sim.fit(this.M.arena);
    this.core = this.sim.add("core", { r: this.M.coreSize, n: PLUS, v: this.M.coreFlip * 1.4 });
  }
  override ready(): void {
    this.sim.giveLives(5, 4, 3);
    this.sim.all().forEach(([, p], i) => { p.tag = i % 2 ? MINUS : PLUS; });
  }
  override blocks() { return [this.core]; }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    p.meter = Math.max(0, p.meter - dt);
    if (!p.tag) p.tag = PLUS;
    if (!pressed.a || p.meter > 0) return;
    p.tag = p.tag === PLUS ? MINUS : PLUS;
    p.meter = this.M.flipPause;
    // Only somebody who waited has a real jolt.
    const charged = Math.min(1, (this.s.timer - (this.flips.get(id) ?? -9)) / Math.max(0.1, this.M.charge)) ** 2;
    this.flips.set(id, this.s.timer);
    this.sim.do("flip", id, p.x, p.y, 0, p.tag);
    if (p.shield > 0) return;
    for (const [o, q] of this.sim.up()) if (o !== id && q.tag === p.tag && q.shield <= 0) this.kick(id, p, o, q, charged);
    const d = Math.hypot(p.x, p.y) || 1;
    if (this.core.n === p.tag && d < this.M.kickRange + this.core.r) this.sim.shove(p, p.x / d, p.y / d, this.M.kick * charged);
  }
  /** Two people who were close and are now the same fly apart. Whoever flips stands firm a bit more. */
  private kick(id: string, p: Player, o: string, q: Player, charged: number): void {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d > this.M.kickRange) return;
    const k = charged * this.M.kick * (1.15 - (d / this.M.kickRange) * 0.6);
    this.sim.shove(q, dx || 0.01, dy, k); this.sim.shove(p, -dx || 0.01, -dy, k * 0.45);
    this.flung.set(o, { by: id, at: this.s.timer });
    this.sim.emit({ k: "hit", id: o, x: q.x, y: q.y, a: Math.atan2(dy, dx), power: 2 * charged });
  }

  /** How hard something of `mine` is pushed away from something of `other`. Negative is pulling. */
  private force(d: number, mine: number, other: number, strength: number): number {
    if (d > this.M.range) return 0;
    return (mine === other ? 1 : -1) * strength * (1 / Math.max(1, d) - 1 / this.M.range) * this.sim.W.push;
  }

  step(dt: number): void {
    const S = this.sim, M = this.M, all = S.up(), c = this.core, now = this.s.timer;
    this.s.r = Math.max(M.smallest, this.full + (M.smallest - this.full) * Math.max(0, (now - M.shrinkFrom) / Math.max(1, M.time - M.shrinkFrom)));
    c.v -= dt;
    if (c.v <= 0) {
      c.n = c.n === PLUS ? MINUS : PLUS;
      c.v = M.coreFlip * (0.75 + this.rng() * 0.6);
      S.do("core", "", 0, 0, 0, c.n);
      for (const [, p] of all) { const d = Math.hypot(p.x, p.y); if (p.tag === c.n && d < M.kickRange + 1 + c.r && p.shield <= 0) { S.shove(p, p.x || 0.01, p.y, M.kick * M.coreKick); p.stun = M.coreStun; } }
    }
    for (let i = 0; i < all.length; i++) {
      const p = all[i][1];
      if (p.shield > 0) continue;
      for (let j = i + 1; j < all.length; j++) {
        const q = all[j][1];
        if (q.shield > 0) continue;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 0.01, f = (this.force(d, p.tag, q.tag, M.strength) * dt) / d;
        p.vx += dx * f; p.vy += dy * f; q.vx -= dx * f; q.vy -= dy * f;
      }
      const d = Math.hypot(p.x, p.y) || 0.01, f = (this.force(Math.max(1, d - c.r), p.tag, c.n, M.strength * M.core) * dt) / d;
      p.vx += p.x * f; p.vy += p.y * f;
    }
    for (const [id, p] of all) {
      const d = Math.hypot(p.x, p.y);
      if (d <= this.s.r) continue;
      if (p.shield > 0) { p.x *= this.s.r / d; p.y *= this.s.r / d; continue; }
      const by = this.flung.get(id), who = by && now - by.at < 2.5 ? by.by : "";
      const w = this.s.players.get(who);
      if (w) w.score++;
      const tag = p.tag;
      S.out(id, who, "down", Math.atan2(p.y, p.x));
      p.tag = tag;
    }
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, M = this.M, clever = this.rng() < skill, others = S.up().filter(([o, q]) => o !== id && q.shield <= 0), d = Math.hypot(p.x, p.y) || 0.01, r = this.s.r, edge = d / r;
    // What would each side do to me, and to the others?
    const good = (tag: number) => {
      let v = 0;
      const c = this.force(Math.max(1, d - this.core.r), tag, this.core.v < 0.7 && clever ? 3 - this.core.n : this.core.n, M.strength * M.core);
      v -= c * (0.3 + edge * edge * 1.4);
      for (const [, q] of others) {
        const dx = p.x - q.x, dy = p.y - q.y, far = Math.hypot(dx, dy) || 0.01, f = this.force(far, tag, q.tag, M.strength), qd = Math.hypot(q.x, q.y);
        // Out of the middle is bad for me, and good when it happens to them.
        v -= ((f * (dx * p.x + dy * p.y)) / (far * d)) * (0.2 + edge * edge * 1.6);
        if (far < M.kickRange && qd > d && qd > r * 0.45) v += (tag === q.tag ? 1 : 0) * M.kick * 1.4 * (qd / r);
        if (far < M.kickRange && qd < d && tag === q.tag && p.tag !== tag) v -= M.kick * edge * 1.5;
      }
      return v;
    };
    if (clever && p.meter <= 0) b.a = good(3 - p.tag) > good(p.tag) + 2.5;
    // Between the others and the middle is the best place.
    const prey = others.map(([, q]) => ({ q, v: Math.hypot(q.x, q.y) / r - Math.hypot(q.x - p.x, q.y - p.y) * 0.12 })).sort((x, y) => y.v - x.v)[0]?.q;
    if (edge > 0.68 || !prey) go(b, p, 0, 0);
    else { const pd = Math.hypot(prey.x, prey.y) || 1, want = Math.max(this.core.r + 1.5, pd - 1.2); go(b, p, (prey.x / pd) * want, (prey.y / pd) * want, 0.85); }
    if (d < this.core.r + 1) { b.mx += (-p.y / d) * 0.7; b.my += (p.x / d) * 0.7; }
  }
}

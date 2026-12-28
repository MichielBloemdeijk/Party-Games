import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Thing "ghost": follows `owner`, who can't see it. n = 1 while it is fleeing. a = direction.
// Player: meter = how close any ghost is, 0..1 (that is what you feel), dashCd = seconds until you can look back again.
export const behindMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "stone") }),
};

/** Everybody has a ghost behind them, and everybody can see it except you. */
export class Behind extends Mini {
  private get B() { return this.sim.content.behind.main; }
  get limit() { return this.B.time; }
  private stones: Thing[] = [];
  /** How often somebody looked back for nothing since the last time it helped. */
  private missed = new Map<string, number>();
  private speed = new Map<Thing, { rest: number; mood: number; v: number }>();

  begin(): void {
    const S = this.sim, r = (this.s.r = S.fit(this.B.arena)), turn = this.rng() * 7;
    for (let i = 0; i < 6; i++) { const a = turn + i * 1.047, d = r * (i % 2 ? 0.62 : 0.4); this.stones.push(S.add("stone", { x: Math.cos(a) * d, y: Math.sin(a) * d, r: 0.55, a: this.rng() * 6 })); }
  }
  override ready(): void {
    this.sim.giveLives(4, 3, 3);
    for (const [id, p] of this.sim.all()) { const g = this.sim.add("ghost", { owner: id, r: 0.5 }); this.place(g, p, 7); this.speed.set(g, { rest: 2 + this.rng() * 3, mood: 0, v: 0 }); }
  }
  override blocks() { return this.stones; }
  /** Somewhere at this distance, but inside. */
  private place(g: Thing, p: Player, far: number): void {
    for (let i = 0; i < 12; i++) { const a = this.rng() * 7; g.x = p.x + Math.cos(a) * far; g.y = p.y + Math.sin(a) * far; if (Math.hypot(g.x, g.y) < this.s.r + 1.5) return; }
  }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.a || p.dashCd > 0 || p.stun > 0) return;
    const B = this.B, mine = [...this.kind("ghost")].map(([, g]) => g).filter((g) => g.owner === id && !g.n).map((g) => ({ g, d: Math.hypot(g.x - p.x, g.y - p.y) })).sort((x, y) => x.d - y.d)[0];
    p.dashCd = B.pause;
    if (mine && mine.d < B.look) {
      // Caught it. Now it needs a while before it dares to come back.
      mine.g.n = 1; p.aim = Math.atan2(mine.g.y - p.y, mine.g.x - p.x); p.score++; this.missed.set(id, 0);
      const m = this.speed.get(mine.g)!; m.rest = B.rest * (0.7 + this.rng() * 0.8) * this.calm; m.mood = 0;
      this.sim.do("gotcha", id, mine.g.x, mine.g.y, p.aim); this.sim.say(mine.g.x, mine.g.y, "Gotcha!", true, id);
      return;
    }
    // Nobody there. That is a bit embarrassing.
    const shy = this.missed.get(id) ?? 0; this.missed.set(id, Math.min(4, shy + 1));
    p.aim += Math.PI; p.stun = B.shame * (1 + shy * 0.45); p.dashCd = Math.max(p.dashCd, p.stun + 0.25); p.vx = p.vy = 0;
    this.sim.do("nothing", id, p.x, p.y); this.sim.say(p.x, p.y, "?", false, id);
  }
  /** Ghosts rest less and less. */
  private get calm(): number { return Math.max(0.15, 1 - this.s.timer / this.B.time); }

  step(dt: number): void {
    const S = this.sim, B = this.B, now = this.s.timer / B.time, ghosts = [...this.kind("ghost")].map(([, g]) => g);
    for (const g of ghosts) {
      const p = this.s.players.get(g.owner), m = this.speed.get(g)!;
      if (!p || p.lives <= 0) { S.remove(g); this.speed.delete(g); continue; }
      const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 0.01;
      if (g.n || !p.alive || p.shield > 0) {
        if (p.alive && d > 7) g.n = 0;
        const k = d < 9 ? B.speed * 1.5 : 0; g.x -= (dx / d) * k * dt; g.y -= (dy / d) * k * dt; g.a = Math.atan2(-dy, -dx);
        if (!p.alive || p.shield > 0) m.rest = Math.max(m.rest, 0.8);
        continue;
      }
      m.rest -= dt; g.a = Math.atan2(dy, dx);
      if (m.rest > 0) {
        // Waiting at a distance, and drifting along.
        const want = B.keep, k = (d - want) * 1.2, side = Math.sin(this.s.timer * 0.7 + g.x) * 1.4;
        const v = Math.max(-B.speed, Math.min(B.speed, k)); g.x += ((dx / d) * v - (dy / d) * side) * dt; g.y += ((dy / d) * v + (dx / d) * side) * dt;
        m.v = 0;
        continue;
      }
      // Coming. Sometimes it stops halfway, so that counting does not help.
      if ((m.mood -= dt) <= 0) { m.mood = 0.5 + this.rng() * 1.1; m.v = this.rng() < 0.25 && d > B.look ? 0.25 : 0.85 + this.rng() * 0.5; }
      const v = B.speed * (1 + now * B.faster) * m.v * this.sim.W.speed / 5.4;
      g.x += (dx / d) * v * dt; g.y += (dy / d) * v * dt;
      if (d < B.touch) {
        const by = ghosts.length;
        S.do("caught", g.owner, p.x, p.y, g.a, by);
        S.out(g.owner, "", "poof");
        m.rest = B.rest * this.calm + 1;
      }
    }
    for (const [, p] of S.up()) p.meter = Math.max(0, ...ghosts.filter((g) => !g.n).map((g) => 1 - Math.max(0, Math.hypot(g.x - p.x, g.y - p.y) - 1) / B.feel));
  }

  /** Bots don't get to know where their own ghost is either. They feel it, and see those of the others. */
  bot(id: string, p: Player, b: Brain, skill: number): void {
    const B = this.B, others = [...this.kind("ghost")].map(([, g]) => g).filter((g) => g.owner !== id && !g.n), near = Math.min(99, ...others.map((g) => Math.hypot(g.x - p.x, g.y - p.y)));
    // Is there something that the visible ghosts do not explain?
    const seen = Math.max(0, 1 - Math.max(0, near - 1) / B.feel), strange = p.meter > seen + 0.03, close = 1 + (1 - p.meter) * B.feel;
    if (strange && p.dashCd <= 0) {
      const good = B.look * (0.55 + 0.4 * skill);
      b.a = close < good ? this.rng() < 0.45 + skill * 0.5 : this.rng() < 0.05 * (1.2 - skill);
    } else if (!strange && this.rng() < 0.01 * (1.3 - skill)) b.a = true;
    if (this.rng() < 0.12 || Math.hypot(b.gx - p.x, b.gy - p.y) < 0.8) { const a = this.rng() * 7, r = Math.sqrt(this.rng()) * this.s.r * 0.8; b.gx = Math.cos(a) * r; b.gy = Math.sin(a) * r; }
    go(b, p, b.gx, b.gy, 0.9);
    // Away from the ghosts of others, because those hide your own.
    for (const g of others) { const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1; if (d < B.feel) { b.mx += (dx / d) * 0.7 * skill; b.my += (dy / d) * 0.7 * skill; } }
    stayIn(b, p, this.s.r);
  }
}

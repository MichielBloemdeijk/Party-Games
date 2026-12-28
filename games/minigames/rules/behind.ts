import { go, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Thing "ghost": follows `owner`, who can't see it. n = 1 while it is fleeing. a = direction. v = 1 when it is coming for you.
// Thing "stone": something of the museum that you can't walk through. n = what it is.
// Thing "gold": v = what it is worth, z = its height while it still flies.
// Thing "call": `owner` shouts to `target` that something is behind them. v = seconds that it still counts.
// Player: meter = how close any ghost is, 0..1 (that is what you feel), dashCd = seconds until you can look back again, barrierCd = until you can shout again.
/** Half the width and half the depth of the hall. */
export const hall = (r: number) => ({ hx: r * 1.22, hy: r * 0.86 });
export const behindMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, ...hall(s.r), edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "stone") }),
};

/** Gold in a haunted museum. Everybody has a ghost behind them, and everybody can see it except you. The others tell you, or say so. */
export class Behind extends Mini {
  private get B() { return this.sim.content.behind.main; }
  get limit() { return this.B.time; }
  private stones: Thing[] = [];
  /** How often somebody looked back for nothing since the last time it helped. */
  private missed = new Map<string, number>();
  private speed = new Map<Thing, { rest: number; mood: number; v: number }>();
  private flying = new Map<Thing, { vx: number; vy: number; vz: number }>();
  private nextGold = 0; private nextGem = 0; private late = false;
  private get size() { return hall(this.s.r); }
  private inside(x: number, y: number, m = 0.8): boolean { const { hx, hy } = this.size; return Math.abs(x) < hx - m && Math.abs(y) < hy - m; }

  begin(): void {
    const S = this.sim; this.s.r = S.fit(this.B.arena);
    const { hx, hy } = this.size, flip = this.rng() < 0.5 ? -1 : 1;
    // One big thing in the middle and smaller ones around it, with room to walk everywhere.
    [[0, 0, 1.1], [-0.56, -0.42, 0.62], [0.56, -0.42, 0.62], [-0.52, 0.46, 0.62], [0.52, 0.46, 0.62], [0.02, -0.0, 0]].forEach(([x, y, r], i) => { if (r) this.stones.push(S.add("stone", { x: x * hx * flip, y: y * hy, r, n: i })); });
    this.nextGold = 0; this.nextGem = this.B.gemFirst;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4, { hx, hy } = this.size; return { x: Math.cos(a) * hx * 0.74, y: Math.sin(a) * hy * 0.72 }; }
  override comeback() { return this.free(3); }
  override ready(): void {
    for (const [id, p] of this.sim.all()) { p.lives = 200; p.barrierCd = 3; const g = this.sim.add("ghost", { owner: id, r: 0.5, n: 0 }); this.place(g, p, 7); this.speed.set(g, { rest: 2.5 + this.rng() * 3, mood: 0, v: 0 }); }
    for (let i = 0; i < this.sim.all().length + 3; i++) this.coin();
  }
  override blocks() { return this.stones; }
  /** Somewhere at this distance, but not far outside. */
  private place(g: Thing, p: Player, far: number): void {
    const { hx, hy } = this.size;
    for (let i = 0; i < 12; i++) { const a = p.aim + Math.PI + (this.rng() - 0.5) * (1.4 + i * 0.4); g.x = p.x + Math.cos(a) * far; g.y = p.y + Math.sin(a) * far; if (Math.abs(g.x) < hx + 1 && Math.abs(g.y) < hy + 1) return; }
  }
  /** A place on the floor with nobody and nothing on it. */
  private free(wide: number): { x: number; y: number } {
    const { hx, hy } = this.size;
    let best = { x: 0, y: hy * 0.7 }, most = -9;
    for (let i = 0; i < 9; i++) {
      const at = { x: (this.rng() * 2 - 1) * (hx - 1), y: (this.rng() * 2 - 1) * (hy - 1) };
      const room = Math.min(wide, ...this.sim.up().map(([, p]) => Math.hypot(p.x - at.x, p.y - at.y)), ...this.stones.map((s) => Math.hypot(s.x - at.x, s.y - at.y) - s.r - 0.3), ...[...this.kind("gold")].map(([, g]) => Math.hypot(g.x - at.x, g.y - at.y) + 0.6));
      if (room > most) { most = room; best = at; }
    }
    return best;
  }

  // ---------------------------------------------------------------- gold

  private coin(): void { this.sim.add("gold", { ...this.free(2.5), v: this.late ? 2 : 1, r: 0.3 }); }
  /** Coins that fly out of somebody. */
  private spill(x: number, y: number, much: number): void {
    const n = Math.min(9, much), turn = this.rng() * 7;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2, v = 3 + this.rng() * 2.2, g = this.sim.add("gold", { x, y, z: 0.9, v: Math.floor(much / n) + (i < much % n ? 1 : 0), r: 0.3 });
      this.flying.set(g, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 5 + this.rng() * 2 });
    }
  }
  private gold(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, n = S.all().length, all = [...this.kind("gold")], up = S.up().map(([id, p]) => ({ id, x: p.x, y: p.y })), reach = S.radius + 0.12;
    if (!this.late && s.timer > B.time - B.late) { this.late = true; S.do("late", "", 0, 0); }
    if ((this.nextGold -= dt) <= 0) { this.nextGold = (B.goldEvery * 6) / Math.max(3, n) * (this.late ? 0.5 : 1); if (all.length < n * 1.5 + 4) this.coin(); }
    if ((this.nextGem -= dt) <= 0) { this.nextGem = B.gemEvery; const at = this.free(3.5); S.add("gold", { ...at, v: B.gem, r: 0.55 }); S.do("gem", "", at.x, at.y); }
    for (const [, g] of all) {
      const f = this.flying.get(g);
      if (f) {
        g.x += f.vx * dt; g.y += f.vy * dt; g.z += f.vz * dt; f.vz -= 18 * dt;
        const { hx, hy } = this.size; if (Math.abs(g.x) > hx - 0.5) { g.x = Math.sign(g.x) * (hx - 0.5); f.vx *= -0.5; } if (Math.abs(g.y) > hy - 0.5) { g.y = Math.sign(g.y) * (hy - 0.5); f.vy *= -0.5; }
        for (const o of this.stones) { const dx = g.x - o.x, dy = g.y - o.y, d = Math.hypot(dx, dy) || 1; if (d < o.r + 0.3) { g.x = o.x + (dx / d) * (o.r + 0.3); g.y = o.y + (dy / d) * (o.r + 0.3); } }
        if (g.z <= 0) { g.z = 0; if (f.vz < -4) { f.vz *= -0.4; f.vx *= 0.5; f.vy *= 0.5; } else this.flying.delete(g); }
        if (f.vz > -2 && this.flying.has(g)) continue;
      }
      const x = g.x, y = g.y, r = g.r + reach;
      for (const { id, x: px, y: py } of up) if (Math.abs(px - x) < r && Math.hypot(px - x, py - y) < r) {
        S.give(id, g.v, g.v > 1 ? `+${g.v}` : ""); S.do(g.v >= B.gem ? "bigcoin" : "coin", id, g.x, g.y, 0, g.v); this.flying.delete(g); S.remove(g); break;
      }
    }
  }

  // ---------------------------------------------------------------- looking back, and shouting

  private mine(id: string): Thing | undefined { for (const [, g] of this.kind("ghost")) if (g.owner === id) return g; }
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    const S = this.sim, B = this.B;
    p.barrierCd = Math.max(0, p.barrierCd - dt);
    if (pressed.b && p.barrierCd <= 0 && p.stun <= 0) this.shout(id, p);
    if (!pressed.a || p.dashCd > 0 || p.stun > 0) return;
    const g = this.mine(id), close = g && !g.n && Math.hypot(g.x - p.x, g.y - p.y) < B.look, call = [...this.kind("call")].map(([, c]) => c).find((c) => c.target === id), who = call && this.s.players.get(call.owner);
    p.dashCd = B.pause;
    if (close) {
      // Caught it. Now it needs a while before it dares to come back.
      g.n = 1; g.v = 0; p.aim = Math.atan2(g.y - p.y, g.x - p.x); this.missed.set(id, 0);
      const m = this.speed.get(g)!; m.rest = B.rest * (0.7 + this.rng() * 0.8) * this.calm; m.mood = 0;
      S.do("gotcha", id, g.x, g.y, p.aim); S.give(id, B.catchGold, `Gotcha! +${B.catchGold}`);
      if (call && who) { S.give(call.owner, B.thanks, `Thanks! +${B.thanks}`); S.do("thanks", call.owner, who.x, who.y); S.remove(call); }
      return;
    }
    // Nobody there. That is a bit embarrassing.
    const shy = this.missed.get(id) ?? 0; this.missed.set(id, Math.min(4, shy + 1));
    p.aim += Math.PI; p.stun = B.shame * (1 + shy * 0.45); p.dashCd = Math.max(p.dashCd, p.stun + 0.25); p.vx = p.vy = 0;
    S.do("nothing", id, p.x, p.y);
    if (call && who) {
      const loot = Math.min(B.fooled, Math.floor(p.score));
      S.give(id, -loot, `Fooled! -${loot}`); S.give(call.owner, Math.max(1, loot), `Haha! +${Math.max(1, loot)}`); S.do("fooled", call.owner, p.x, p.y); S.remove(call);
    } else S.say(p.x, p.y, "?", false, id);
  }
  /** "Behind you!" It may even be true. */
  private shout(id: string, p: Player): void {
    let best: string | undefined, least = 99;
    for (const [other, q] of this.sim.up()) {
      if (other === id || q.shield > 0) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, front = (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / d;
      if (d < this.B.shoutFar && d * (1.6 - front * 0.6) < least) { least = d * (1.6 - front * 0.6); best = other; }
    }
    if (!best) return;
    p.barrierCd = this.B.shoutPause;
    for (const [, c] of [...this.kind("call")]) if (c.target === best || c.owner === id) this.sim.remove(c);
    const q = this.s.players.get(best)!; p.aim = Math.atan2(q.y - p.y, q.x - p.x);
    this.sim.add("call", { owner: id, target: best, v: this.B.callTime }); this.sim.do("shout", id, p.x, p.y, p.aim);
  }
  /** Ghosts stay in the hall too, otherwise nobody can warn you. True when it is at a wall. */
  private wall(g: Thing): boolean { const { hx, hy } = this.size, x = Math.max(-hx, Math.min(hx, g.x)), y = Math.max(-hy, Math.min(hy, g.y)), at = Math.abs(x - g.x) + Math.abs(y - g.y) > 0 || Math.abs(x) === hx || Math.abs(y) === hy; g.x = x; g.y = y; return at; }
  /** Ghosts rest less and less. */
  private get calm(): number { return Math.max(0.15, 1 - this.s.timer / this.B.time); }

  step(dt: number): void {
    const S = this.sim, B = this.B, now = this.s.timer / B.time, ghosts = [...this.kind("ghost")].map(([, g]) => g);
    this.gold(dt);
    for (const [, c] of [...this.kind("call")]) if ((c.v -= dt) <= 0 || !this.s.players.get(c.target)?.alive) S.remove(c);
    for (const g of ghosts) {
      const p = this.s.players.get(g.owner), m = this.speed.get(g)!;
      if (!p || p.lives <= 0) { S.remove(g); this.speed.delete(g); continue; }
      const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 0.01;
      if (g.n || !p.alive || p.shield > 0) {
        if (p.alive && (d > 7 || (d > 4.5 && this.wall(g)))) g.n = 0;
        const k = d < 9 ? B.speed * 1.5 : 0; g.x -= (dx / d) * k * dt; g.y -= (dy / d) * k * dt; g.a = Math.atan2(-dy, -dx); g.v = 0; this.wall(g);
        if (!p.alive || p.shield > 0) m.rest = Math.max(m.rest, 0.8);
        continue;
      }
      m.rest -= dt; g.a = Math.atan2(dy, dx); g.v = m.rest > 0 ? 0 : 1;
      if (m.rest > 0) {
        // Waiting at a distance, behind the back, and drifting along.
        const sway = Math.sin(this.s.timer * 0.7 + g.x) * 0.5, X = p.x - Math.cos(p.aim + sway) * B.keep, Y = p.y - Math.sin(p.aim + sway) * B.keep, ex = X - g.x, ey = Y - g.y, e = Math.hypot(ex, ey) || 0.01, v = Math.min(B.speed, e * 1.2);
        // Around somebody, not through them.
        const side = d < B.keep * 0.7 ? 1 : 0;
        g.x += ((ex / e) * v * (1 - side * 0.6) - (dx / d) * side * v * 0.9) * dt; g.y += ((ey / e) * v * (1 - side * 0.6) - (dy / d) * side * v * 0.9) * dt;
        m.v = 0; this.wall(g);
        continue;
      }
      // Coming. Sometimes it stops halfway, so that counting does not help.
      if ((m.mood -= dt) <= 0) { m.mood = 0.5 + this.rng() * 1.1; m.v = this.rng() < 0.25 && d > B.look ? 0.25 : 0.85 + this.rng() * 0.5; }
      const v = B.speed * (1 + now * B.faster) * m.v * S.W.speed / 5.4;
      g.x += (dx / d) * v * dt; g.y += (dy / d) * v * dt;
      if (d < B.touch) {
        const lost = Math.min(Math.ceil(p.score * B.lose), 24), warned = [...this.kind("call")].some(([, c]) => c.target === g.owner);
        S.do("caught", g.owner, p.x, p.y, g.a, lost);
        S.say(p.x, p.y, warned ? "Told you!" : lost ? `-${lost}` : "Boo!", false, g.owner);
        if (lost) { S.give(g.owner, -lost, ""); this.spill(p.x, p.y, lost); }
        S.out(g.owner, "", "poof");
        m.rest = B.rest * this.calm + 1;
      }
    }
    const near = ghosts.filter((g) => !g.n).map((g) => ({ x: g.x, y: g.y }));
    for (const [, p] of S.up()) { const { x, y } = p; let m = 0; for (const g of near) m = Math.max(m, 1 - Math.max(0, Math.hypot(g.x - x, g.y - y) - 1) / B.feel); p.meter = m; }
  }
  /** Most gold. Nobody goes out. */
  override rank(_id: string, p: Player): number[] { return [Math.round(p.score)]; }

  /** Bots don't get to know where their own ghost is either. They feel it, see those of the others, and hear what people shout. */
  bot(id: string, p: Player, b: Brain, skill: number): void {
    const B = this.B, others = [...this.kind("ghost")].map(([, g]) => g).filter((g) => g.owner !== id && !g.n), near = Math.min(99, ...others.map((g) => Math.hypot(g.x - p.x, g.y - p.y)));
    // Is there something that the visible ghosts do not explain?
    const seen = Math.max(0, 1 - Math.max(0, near - 1) / B.feel), strange = p.meter > seen + 0.03, close = 1 + (1 - p.meter) * B.feel, called = [...this.kind("call")].some(([, c]) => c.target === id && c.v < B.callTime - 0.25);
    if (strange && p.dashCd <= 0) {
      const good = B.look * (0.55 + 0.4 * skill);
      b.a = close < good ? this.rng() < 0.45 + skill * 0.5 : this.rng() < (called ? 0.25 : 0.05) * (1.2 - skill);
    } else if (!strange && this.rng() < (called ? 0.16 : 0.01) * (1.3 - skill)) b.a = true;
    // Say it when it is true. And now and then when it is not.
    if (p.barrierCd <= 0 && !b.a) for (const [other, q] of this.sim.up()) {
      if (other === id || Math.hypot(q.x - p.x, q.y - p.y) > B.shoutFar * 0.8) continue;
      const g = this.mine(other), d = g && !g.n ? Math.hypot(g.x - q.x, g.y - q.y) : 99;
      if (d < B.look ? this.rng() < 0.18 : d < B.keep && this.rng() < 0.018) { b.b = true; b.mx = q.x - p.x; b.my = q.y - p.y; const l = Math.hypot(b.mx, b.my) || 1; b.mx /= l; b.my /= l; return; }
    }
    // To the gold that is worth the walk, and around what stands there.
    let best: Thing | undefined, most = -1;
    for (const [, g] of this.kind("gold")) { const d = Math.hypot(g.x - p.x, g.y - p.y), v = g.v / (1.5 + d) * (1 + (this.rng() - 0.5) * 0.7 * (1.2 - skill)); if (v > most) { most = v; best = g; } }
    if (best) { b.gx = best.x; b.gy = best.y; } else if (Math.hypot(b.gx - p.x, b.gy - p.y) < 0.8) { const at = this.free(3); b.gx = at.x; b.gy = at.y; }
    go(b, p, b.gx, b.gy, 0.82 + skill * 0.15);
    const push = (x: number, y: number, k: number) => { b.mx += x * k; b.my += y * k; };
    for (const o of this.stones) { const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1; if (d < o.r + 1.4 && dx * b.mx + dy * b.my > 0) { const s = Math.sign(dx * b.my - dy * b.mx) || 1; push((-dy / d) * s, (dx / d) * s, 0.9); } }
    // Away from the ghosts of others, because those hide your own.
    for (const g of others) { const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1; if (d < B.feel * 0.6) push(dx / d, dy / d, 0.5 * skill); }
    const l = Math.hypot(b.mx, b.my); if (l > 1) { b.mx /= l; b.my /= l; }
  }
}

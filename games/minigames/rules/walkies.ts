import { go, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Thing "dog": owner = who holds the leash, a = direction, n = 1 while it pulls, target = the sausage it wants.
// Thing "sausage": owner = who threw it, z = height, v = seconds until it is gone.
// Thing "hole": r = size, n = 1 when it is open, v = seconds until then.
export const walkMoves: Moves = { step: walk, ground: (s) => ({ r: s.r, edge: "open" }) };

/** Everybody walks a dog, and dogs want sausages. Also when there is a hole in between. */
export class Walkies extends Mini {
  private get W() { return this.sim.content.walkies.main; }
  get limit() { return this.W.time; }
  private full = 9;
  private nextHole = 0;
  private dogs = new Map<string, Thing>();
  private flying = new Map<Thing, { x: number; y: number; t: number; fx: number; fy: number }>();
  private lured = new Map<string, { by: string; at: number }>();
  private sniff = new Map<string, { x: number; y: number; t: number }>();

  begin(): void {
    this.full = this.s.r = this.sim.fit(this.W.arena);
    this.sim.add("hole", { r: this.W.hole, n: 1 });
    this.nextHole = this.W.holeEvery;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * this.s.r * 0.7, y: Math.sin(a) * this.s.r * 0.7 }; }
  override ready(): void {
    this.sim.giveLives(5, 5, 4);
    for (const [id, p] of this.sim.all()) this.dogs.set(id, this.sim.add("dog", { owner: id, x: p.x * 1.1, y: p.y * 1.1, r: 0.4 }));
  }
  /** Your dog comes along. */
  override moved(id: string, dx: number, dy: number): void { const dog = this.dogs.get(id); if (dog) { dog.x += dx; dog.y += dy; } }
  private holes(): Thing[] { return [...this.kind("hole")].map(([, t]) => t); }
  override blocks() { return this.holes(); }
  /** How far a spot is from the nearest place to fall into. */
  private safe(x: number, y: number): number { return Math.min(this.s.r - Math.hypot(x, y), ...this.holes().map((h) => Math.hypot(x - h.x, y - h.y) - h.r)); }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.a || p.dashCd > 0) return;
    p.dashCd = this.W.pause;
    const t = this.sim.add("sausage", { owner: id, x: p.x, y: p.y, z: 1.2, v: this.W.lasts, r: 0.3 });
    this.flying.set(t, { fx: p.x, fy: p.y, x: p.x + Math.cos(p.aim) * this.W.far, y: p.y + Math.sin(p.aim) * this.W.far, t: 0 });
    this.sim.do("throw", id, p.x, p.y, p.aim);
  }

  /** A ghost drops a crumb. Dogs don't mind who it comes from. */
  override haunt(id: string, p: Player): void { this.sim.add("sausage", { owner: id, x: p.x, y: p.y, z: 0, v: 0.8, r: 0.3 }); this.sim.do("throw", id, p.x, p.y, p.aim); }

  step(dt: number): void {
    const S = this.sim, W = this.W, s = this.s, now = s.timer;
    s.r = this.full * (1 - (1 - W.smallest) * Math.min(1, Math.max(0, now - 15) / Math.max(1, W.time - 25)));
    // More holes, in a place where nobody stands. You see them coming.
    if (now > this.nextHole) {
      this.nextHole += W.holeEvery;
      let best = -1, at = { x: 0, y: 0 };
      for (let i = 0; i < 16; i++) { const a = this.rng() * 7, d = s.r * (0.35 + this.rng() * 0.35), x = Math.cos(a) * d, y = Math.sin(a) * d, free = Math.min(...this.holes().map((h) => Math.hypot(h.x - x, h.y - y) - h.r)); if (free > best) { best = free; at = { x, y }; } }
      if (best > 1.6) S.add("hole", { ...at, r: W.hole * 0.85, n: 0, v: 2.5 });
    }
    for (const h of this.holes()) {
      if (!h.n && (h.v -= dt) <= 0) { h.n = 1; S.do("hole", "", h.x, h.y); }
      if (h.n) h.r = Math.min(W.hole * 1.4, h.r + dt * 0.012);
    }
    const food: { id: string; t: Thing }[] = [];
    for (const [id, t] of [...this.kind("sausage")]) {
      const f = this.flying.get(t);
      if (f) {
        f.t += dt / W.flight;
        const k = Math.min(1, f.t); t.x = f.fx + (f.x - f.fx) * k; t.y = f.fy + (f.y - f.fy) * k; t.z = 1.2 * (1 - k) + Math.sin(k * Math.PI) * 1.6;
        if (k >= 1) this.flying.delete(t);
      } else if ((t.v -= dt) <= 0) { S.remove(t); continue; }
      food.push({ id, t });
    }
    for (const [id, dog] of this.dogs) {
      const p = s.players.get(id);
      if (!p?.inGame || p.lives <= 0) { S.remove(dog); this.dogs.delete(id); continue; }
      if (!p.alive) { dog.n = 0; dog.target = ""; continue; }
      // It wants the nearest sausage, but knows the tricks of its own human.
      const want = p.shield > 0 ? undefined : food.filter((f) => f.t.owner !== id).map((f) => ({ ...f, d: Math.hypot(f.t.x - dog.x, f.t.y - dog.y) })).filter((f) => f.d < W.smell).sort((x, y) => x.d - y.d)[0];
      if (want && dog.target !== want.id) S.do("bark", id, dog.x, dog.y);
      dog.target = want?.id ?? "";
      let tx: number, ty: number, v = W.dog;
      if (want) {
        tx = want.t.x; ty = want.t.y;
        this.lured.set(id, { by: want.t.owner, at: now });
        if (want.d < 0.5 && !this.flying.has(want.t)) { want.t.v -= dt * 1.5; v = 0; }
      } else {
        // Sniffing around
        const o = this.sniff.get(id);
        if (!o || o.t < now) this.sniff.set(id, { x: (this.rng() - 0.5) * 2.6, y: (this.rng() - 0.5) * 2.6, t: now + 0.8 + this.rng() * 1.5 });
        const q = this.sniff.get(id)!; tx = p.x + q.x; ty = p.y + q.y; v = Math.min(W.dog * 0.8, Math.hypot(tx - dog.x, ty - dog.y) * 3);
      }
      const dx = tx - dog.x, dy = ty - dog.y, d = Math.hypot(dx, dy) || 1;
      if (v > 0.3) { dog.x += (dx / d) * Math.min(v * dt, d); dog.y += (dy / d) * Math.min(v * dt, d); dog.a = Math.atan2(dy, dx); }
      // The leash
      const lx = dog.x - p.x, ly = dog.y - p.y, l = Math.hypot(lx, ly) || 1;
      dog.n = 0;
      if (l > W.leash) {
        dog.x = p.x + (lx / l) * W.leash; dog.y = p.y + (ly / l) * W.leash;
        if (want) { dog.n = 1; const k = W.pull * S.W.push * dt; p.vx += (lx / l) * k; p.vy += (ly / l) * k; }
      }
    }
    for (const [id, p] of S.up()) {
      if (p.shield > 0) {
        // Just back: the floor carries you everywhere, except over the edge.
        const d = Math.hypot(p.x, p.y); if (d > s.r - 0.5) { p.x *= (s.r - 0.5) / d; p.y *= (s.r - 0.5) / d; }
        continue;
      }
      const out = Math.hypot(p.x, p.y) > s.r, h = this.holes().find((o) => o.n && Math.hypot(p.x - o.x, p.y - o.y) < o.r - 0.15);
      if (!out && !h) continue;
      const by = this.lured.get(id), who = by && now - by.at < 1.8 ? by.by : "", w = s.players.get(who);
      if (w) w.score++;
      S.out(id, who, "down", h ? Math.atan2(h.y - p.y, h.x - p.x) : Math.atan2(p.y, p.x));
    }
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const W = this.W, S = this.sim, dog = this.dogs.get(id), room = this.safe(p.x, p.y);
    // Is my dog pulling? Then lean the other way.
    if (dog?.target && this.rng() < 0.75 + skill * 0.15) { go(b, p, p.x * 2 - dog.x, p.y * 2 - dog.y); if (room > 4) { b.mx *= 0.4; b.my *= 0.4; } }
    else if (room < 2.2 && this.rng() < 0.8 + skill * 0.15) {
      // Away from the edge, to the best spot around.
      let best = -9, at = { x: 0, y: 0 };
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, x = p.x + Math.cos(a) * 2, y = p.y + Math.sin(a) * 2, v = Math.min(3, this.safe(x, y)); if (v > best) { best = v; at = { x, y }; } }
      go(b, p, at.x, at.y);
    } else {
      if (this.rng() < 0.05 || Math.hypot(b.gx - p.x, b.gy - p.y) < 0.6) for (let i = 0; i < 6; i++) { const a = this.rng() * 7, d = this.s.r * (0.35 + this.rng() * 0.4); b.gx = Math.cos(a) * d; b.gy = Math.sin(a) * d; if (this.safe(b.gx, b.gy) > 1.8) break; }
      go(b, p, b.gx, b.gy, 0.8);
    }
    if (p.dashCd > 0 || (dog?.n && room < 3)) return;
    // Where would a sausage make somebody fall?
    let top = 0, aim = 0;
    // Nobody keeps an eye on more than a few dogs at once.
    const foes = S.up().filter(([o, q]) => o !== id && q.shield <= 0).map((e) => ({ e, d: Math.hypot(e[1].x - p.x, e[1].y - p.y) })).sort((x, y) => x.d - y.d).slice(0, 3).map(({ e }) => e);
    for (let i = 0; i < 3 + Math.round(skill * 6); i++) {
      const a = this.rng() * 6.283, x = p.x + Math.cos(a) * W.far, y = p.y + Math.sin(a) * W.far;
      let v = 0;
      for (const [o, q] of foes) {
        const g = this.dogs.get(o); if (!g || Math.hypot(g.x - x, g.y - y) > W.smell) continue;
        const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy) || 1, end = Math.max(0, d - W.leash);
        for (const k of [0.4, 0.7, 1]) if (this.safe(q.x + (dx / d) * end * k, q.y + (dy / d) * end * k) < 0.2) { v += 1.6 - k; break; }
      }
      if (v > top) { top = v; aim = a; }
    }
    if (top > 0.5 && this.rng() < 0.4 + skill * 0.15) { aim += (this.rng() - 0.5) * (1.3 - skill) * 0.9; b.mx = Math.cos(aim) * 0.3; b.my = Math.sin(aim) * 0.3; b.a = true; }
  }
}

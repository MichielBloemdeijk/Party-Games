import { go, type Brain } from "../bots.ts";
import { walk, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Player: meter = how long you can still dig in your heels, 0..1. tag = FREE, DUG (heels in the ground) or TIRED (let go of the button first).
// Thing "dog": owner = who holds the lead, a = direction, n = 1 while it pulls and 2 while it eats, v = which kind of dog, target = the sausage it wants.
// Thing "sausage": owner = who threw it, z = height, v = seconds until it is gone.
// Thing "feast": the big sausage that every dog wants. n = 1 when it lies there, v = seconds until it is gone.
// Thing "hole": r = size, n = 1 when it is open, v = seconds until then.
export const FREE = 0, DUG = 1, TIRED = 2;
/** How many kinds of dogs there are. They only look and behave different. */
export const BREEDS = 4;

const tune = { hold: 1.3, rest: 3 };
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive || G.frozen) return walk(p, cmd, G, dt);
  if (!cmd.b) p.tag = FREE; else if (p.tag !== TIRED) p.tag = p.meter > 0 && p.stun <= 0 ? DUG : TIRED;
  p.meter = p.tag === DUG ? Math.max(0, p.meter - dt / tune.hold) : Math.min(1, p.meter + dt / tune.rest);
  const pace = p.pace;
  if (p.tag === DUG) { p.pace = 0; p.mx = p.my = 0; }
  walk(p, cmd, G, dt);
  p.pace = pace;
};
export const walkMoves: Moves = {
  step,
  ground(s, c) { const W = c.walkies.main; tune.hold = W.hold; tune.rest = W.rest; return { r: s.r, edge: "open" }; },
};

/** Everybody walks a dog, and dogs want sausages. Also when there is a hole in between. */
export class Walkies extends Mini {
  private get W() { return this.sim.content.walkies.main; }
  get limit() { return this.W.time; }
  private nextHole = 0;
  private nextFeast = 0;
  private dogs = new Map<string, Thing>();
  private flying = new Map<Thing, { x: number; y: number; t: number; fx: number; fy: number }>();
  private lured = new Map<string, { by: string; at: number }>();
  private sniff = new Map<string, { x: number; y: number; t: number }>();
  private bites = new Map<string, number>();
  private tripped = new Map<string, number>();
  private feast: Thing | null = null;

  begin(): void {
    this.s.r = this.sim.fit(this.W.arena);
    const n = Math.max(1, Math.round(this.s.r / 5)), a = this.rng() * 7;
    for (let i = 0; i < n; i++) this.sim.add("hole", { x: n > 1 ? Math.cos(a + (i / n) * 6.283) * this.s.r * 0.3 : 0, y: n > 1 ? Math.sin(a + (i / n) * 6.283) * this.s.r * 0.3 : 0, r: this.W.hole, n: 1, a: this.rng() * 6 });
    this.nextHole = this.W.holeEvery; this.nextFeast = this.W.feastFirst;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * this.s.r * 0.7, y: Math.sin(a) * this.s.r * 0.7 }; }
  override ready(): void {
    const W = this.W; this.sim.giveLives(W.livesFew, W.livesSome, W.livesMany);
    this.sim.all().forEach(([id, p], i) => { p.meter = 1; this.dogs.set(id, this.sim.add("dog", { owner: id, x: p.x * 0.82, y: p.y * 0.82, r: 0.4, v: i % BREEDS, a: Math.atan2(-p.y, -p.x) })); });
  }
  /** Your dog comes along. */
  override moved(id: string, dx: number, dy: number): void { const dog = this.dogs.get(id); if (dog) { dog.x += dx; dog.y += dy; } }
  private holes(): Thing[] { return [...this.kind("hole")].map(([, t]) => t); }
  override blocks() { return this.holes(); }
  /** How far a spot is from the nearest place to fall into. */
  private safe(x: number, y: number): number { return Math.min(this.s.r - Math.hypot(x, y), ...this.holes().map((h) => Math.hypot(x - h.x, y - h.y) - h.r)); }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (pressed.b && p.tag === DUG) this.sim.do("dig", id, p.x, p.y, p.aim);
    if (!pressed.a || p.dashCd > 0 || p.stun > 0) return;
    p.dashCd = this.W.pause;
    const t = this.sim.add("sausage", { owner: id, x: p.x, y: p.y, z: 1.2, v: this.W.lasts, r: 0.3 });
    this.flying.set(t, { fx: p.x, fy: p.y, x: p.x + Math.cos(p.aim) * this.W.far, y: p.y + Math.sin(p.aim) * this.W.far, t: 0 });
    this.sim.do("throw", id, p.x, p.y, p.aim);
  }

  /** A ghost drops a crumb. Dogs don't mind who it comes from. */
  override haunt(id: string, p: Player): void { this.sim.add("sausage", { owner: id, x: p.x, y: p.y, z: 0, v: 0.8, r: 0.3 }); this.sim.do("throw", id, p.x, p.y, p.aim); }

  /** The moles dig, faster and faster. */
  private dig(dt: number, now: number): void {
    const W = this.W, S = this.sim;
    if (now > this.nextHole) {
      this.nextHole = now + W.holeEvery + (W.holeLast - W.holeEvery) * Math.min(1, now / (W.time * 0.75));
      let best = -1, at = { x: 0, y: 0 };
      for (let i = 0; i < 20; i++) { const a = this.rng() * 7, d = this.s.r * (0.15 + this.rng() * 0.68), x = Math.cos(a) * d, y = Math.sin(a) * d, free = Math.min(...this.holes().map((h) => Math.hypot(h.x - x, h.y - y) - h.r)) + this.rng() * 2; if (free > best) { best = free; at = { x, y }; } }
      if (this.holes().length < W.holeMost) S.add("hole", { ...at, r: W.hole * (0.75 + this.rng() * 0.3), n: 0, v: W.dig, a: this.rng() * 6 });
    }
    for (const h of this.holes()) {
      if (!h.n && (h.v -= dt) <= 0) { h.n = 1; S.do("hole", "", h.x, h.y); }
      if (h.n) h.r = Math.min(W.hole * W.holeGrow, h.r + dt * 0.014);
    }
  }

  /** Now and then a sausage falls out of the sky that is as big as a dog. The first dog that eats it gives its human a heart. */
  private bigOne(dt: number, now: number): void {
    const W = this.W, S = this.sim;
    if (!this.feast && now > this.nextFeast) {
      // Close to a hole, but everybody can get there.
      let best = 1e9, at = { x: 0, y: 0 };
      for (let i = 0; i < 24; i++) { const a = this.rng() * 7, d = this.s.r * 0.75 * Math.sqrt(this.rng()), x = Math.cos(a) * d, y = Math.sin(a) * d, k = this.safe(x, y), v = Math.abs(k - 0.8) + this.rng() * 0.4 + (k < 0.4 ? 9 : 0); if (v < best) { best = v; at = { x, y }; } }
      this.feast = S.add("feast", { ...at, z: 16, v: W.feastLasts, r: 0.6, a: this.rng() * 6 }); this.bites.clear();
      S.do("feast", "", at.x, at.y);
    }
    const f = this.feast;
    if (!f) return;
    const before = f.z; f.z = Math.max(0, f.z - (16 / W.feastFall) * dt);
    if (!f.n) { if (f.z <= 0 && before > 0) { f.n = 1; S.do("feastland", "", f.x, f.y); } return; }
    f.v -= dt;
    let winner = "";
    for (const [id, dog] of this.dogs) {
      const p = this.s.players.get(id);
      if (!p?.alive || Math.hypot(dog.x - f.x, dog.y - f.y) > 0.75) continue;
      dog.n = 2;
      const b = (this.bites.get(id) ?? 0) + dt / W.feastEat; this.bites.set(id, b);
      if (b >= 1) winner ||= id;
    }
    if (winner) {
      const p = this.s.players.get(winner)!;
      if (p.lives < W.livesFew) p.lives++;
      p.score += 2; S.say(p.x, p.y, "+♥", true, winner); S.do("feasteaten", winner, f.x, f.y);
    }
    if (winner || f.v <= 0) { S.remove(f); this.feast = null; this.nextFeast = now + W.feastEvery; }
  }

  step(dt: number): void {
    const S = this.sim, W = this.W, s = this.s, now = s.timer;
    this.dig(dt, now);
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
    let feast = "";
    if (this.feast && this.feast.z < 5) for (const [id] of this.kind("feast")) feast = id;
    for (const [id, dog] of this.dogs) {
      const p = s.players.get(id);
      if (!p?.inGame || p.lives <= 0) { S.remove(dog); this.dogs.delete(id); continue; }
      if (!p.alive) { dog.n = 0; dog.target = ""; continue; }
      // It wants the nearest sausage, but knows the tricks of its own human. The big one is for everybody.
      let want: Thing | undefined, wantId = "", far = W.smell;
      if (p.shield <= 0) {
        if (feast) { want = this.feast!; wantId = feast; far = Math.hypot(want.x - dog.x, want.y - dog.y); }
        else for (const f of food) { if (f.t.owner === id) continue; const d = Math.hypot(f.t.x - dog.x, f.t.y - dog.y); if (d < far) { far = d; want = f.t; wantId = f.id; } }
      }
      if (want && dog.target !== wantId) S.do("bark", id, dog.x, dog.y);
      dog.target = wantId;
      let tx: number, ty: number, v = W.dog;
      dog.n = 0;
      if (want) {
        tx = want.x; ty = want.y;
        if (want.owner) this.lured.set(id, { by: want.owner, at: now });
        if (far < 0.55 && !this.flying.has(want)) { if (want !== this.feast) want.v -= dt * 1.5; v = 0; dog.n = 2; }
      } else {
        // Sniffing around
        let q = this.sniff.get(id);
        if (!q || q.t < now) this.sniff.set(id, (q = { x: (this.rng() - 0.5) * 2.6, y: (this.rng() - 0.5) * 2.6, t: now + 0.8 + this.rng() * 1.5 }));
        tx = p.x + q.x; ty = p.y + q.y; v = Math.min(W.dog * 0.8, Math.hypot(tx - dog.x, ty - dog.y) * 3);
      }
      const dx = tx - dog.x, dy = ty - dog.y, d = Math.hypot(dx, dy) || 1;
      if (v > 0.3) { dog.x += (dx / d) * Math.min(v * dt, d); dog.y += (dy / d) * Math.min(v * dt, d); dog.a = Math.atan2(dy, dx); }
      // The lead
      const lx = dog.x - p.x, ly = dog.y - p.y, l = Math.hypot(lx, ly) || 1;
      if (l > W.leash) {
        dog.x = p.x + (lx / l) * W.leash; dog.y = p.y + (ly / l) * W.leash;
        if (want) { dog.n = 1; const k = W.pull * S.W.push * (p.tag === DUG ? W.dug : 1) * dt; p.vx += (lx / l) * k; p.vy += (ly / l) * k; this.trip(id, p, dog, now); }
      }
    }
    this.bigOne(dt, now);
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
      S.do(h ? "fell" : "splash", id, p.x, p.y);
      S.out(id, who, "down", h ? Math.atan2(h.y - p.y, h.x - p.x) : Math.atan2(p.y, p.x));
    }
  }
  /** A dog that pulls makes its lead a trap for everybody else. */
  private trip(id: string, p: Player, dog: Thing, now: number): void {
    const dx = dog.x - p.x, dy = dog.y - p.y, l2 = dx * dx + dy * dy;
    if (l2 < 0.5 || Math.hypot(p.vx, p.vy) < this.W.tripSpeed) return;
    for (const [o, q] of this.sim.up()) {
      if (o === id || q.shield > 0 || q.tag === DUG || (this.tripped.get(o) ?? 0) > now) continue;
      const k = ((q.x - p.x) * dx + (q.y - p.y) * dy) / l2;
      if (k < 0.3 || k > 0.95 || Math.hypot(p.x + dx * k - q.x, p.y + dy * k - q.y) > 0.4) continue;
      this.tripped.set(o, now + 2.5); q.stun = this.W.trip; this.sim.shove(q, dx, dy, 3.5);
      this.sim.do("trip", o, q.x, q.y, Math.atan2(dy, dx));
    }
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const W = this.W, S = this.sim, dog = this.dogs.get(id), room = this.safe(p.x, p.y), f = this.feast;
    // Heels in the ground when it gets close.
    if (dog?.n === 1 && p.meter > 0.15 && this.rng() < 0.35 + skill * 0.55) { const l = Math.hypot(dog.x - p.x, dog.y - p.y) || 1; if (Math.min(this.safe(p.x + ((dog.x - p.x) / l) * 1.3, p.y + ((dog.y - p.y) / l) * 1.3), room) < 0.5) { b.b = true; return; } }
    // The big one: come from the side where there is no hole.
    if (f && this.rng() < 0.6 + skill * 0.35) {
      let best = -9, at = { x: f.x, y: f.y };
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, x = f.x + Math.cos(a) * W.leash * 0.9, y = f.y + Math.sin(a) * W.leash * 0.9, v = Math.min(1.5, this.safe(x, y)) - Math.hypot(x - p.x, y - p.y) * 0.12 - (this.safe((x + p.x) / 2, (y + p.y) / 2) < 0.4 ? 3 : 0); if (v > best) { best = v; at = { x, y }; } }
      go(b, p, at.x, at.y); if (Math.hypot(at.x - p.x, at.y - p.y) < 0.4) b.mx = b.my = 0;
      if (this.safe(p.x + b.mx, p.y + b.my) > 0.3) return;
    }
    // Is my dog pulling? Then lean the other way.
    if (dog?.target && this.rng() < 0.75 + skill * 0.15) { go(b, p, p.x * 2 - dog.x, p.y * 2 - dog.y); if (room > 4) { b.mx *= 0.4; b.my *= 0.4; } }
    else if (room < 1.8 && this.rng() < 0.8 + skill * 0.15) {
      // Away from the edge, to the best spot around.
      let best = -9, at = { x: 0, y: 0 };
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, x = p.x + Math.cos(a) * 1.6, y = p.y + Math.sin(a) * 1.6, v = Math.min(2.5, this.safe(x, y)) - Math.hypot(x, y) * 0.03; if (v > best) { best = v; at = { x, y }; } }
      go(b, p, at.x, at.y);
    } else {
      if (this.rng() < 0.05 || Math.hypot(b.gx - p.x, b.gy - p.y) < 0.6) for (let i = 0; i < 6; i++) { const a = this.rng() * 7, d = this.s.r * (0.2 + this.rng() * 0.6); b.gx = Math.cos(a) * d; b.gy = Math.sin(a) * d; if (this.safe(b.gx, b.gy) > 1.4 && this.safe((b.gx + p.x) / 2, (b.gy + p.y) / 2) > 0.6) break; }
      go(b, p, b.gx, b.gy, 0.8);
      // Around a hole, not through it.
      if (this.safe(p.x + b.mx * 1.2, p.y + b.my * 1.2) < 0.5) { const x = b.mx; b.mx = -b.my; b.my = x; if (this.safe(p.x + b.mx * 1.2, p.y + b.my * 1.2) < 0.5) { b.mx = -b.mx; b.my = -b.my; } }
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

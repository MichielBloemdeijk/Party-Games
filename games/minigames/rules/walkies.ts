import { go, type Brain } from "../bots.ts";
import { walk, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Until `final` people come back, and it is about points: 1 for luring somebody down, 2 for the giant sausage. After that the island falls apart, nobody comes back,
// and everybody who still stands gets a point for each person who falls. state.beat = 1 from then on, state.clock = how big the island is right now.
// Player: meter = how long you can still dig in your heels, 0..1. tag = FREE, DUG (heels in the ground) or TIRED (let go of the button first).
// Thing "dog": owner = who holds the lead, a = direction, z = height while it jumps, n = what it does (below), v = which kind of dog, target = the sausage it wants.
// Thing "sausage": owner = who threw it, z = height, v = seconds until it is gone.
// Thing "feast": the big sausage that every dog wants. n = 1 when it lies there, v = seconds until it is gone.
// Thing "hole": r = size, n = 1 when it is open, v = seconds until then.
export const FREE = 0, DUG = 1, TIRED = 2;
/** What a dog does. ALERT is the moment between smelling something and running, GOOD is when you stopped it in time. */
export const CALM = 0, PULL = 1, EAT = 2, ALERT = 3, GOOD = 4;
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
  ground(s, c) { const W = c.walkies.main; tune.hold = W.hold; tune.rest = W.rest; return { r: s.clock > 0 ? s.clock : s.r, edge: "open" }; },
};
/** What a dog has in its head. */
interface Mind { /** Seconds since it smelled something. */ since: number; /** Until when it listens to nothing but its human. */ calm: number; leap: { x: number; y: number; tx: number; ty: number; t: number; long: number } | null; gone: boolean }

/** Everybody walks a dog, and dogs want sausages. Also when there is a hole in between. */
export class Walkies extends Mini {
  private get W() { return this.sim.content.walkies.main; }
  get limit() { return this.W.time; }
  private nextHole = 0;
  private nextFeast = 0;
  private dogs = new Map<string, Thing>();
  private minds = new Map<string, Mind>();
  private flying = new Map<Thing, { x: number; y: number; t: number; fx: number; fy: number }>();
  private lured = new Map<string, { by: string; at: number }>();
  private sniff = new Map<string, { x: number; y: number; t: number }>();
  private bites = new Map<string, number>();
  private tripped = new Map<string, number>();
  private feast: Thing | null = null;

  begin(): void {
    // Twelve dogs need more room than six.
    this.s.r = this.sim.fit(this.W.arena) * (1 + 0.15 * Math.max(0, Math.min(1, (this.sim.all().length - 5) / 3)));
    this.s.clock = this.s.r; this.s.beat = 0;
    // One small hole in the middle, so that nobody can just stay there. With many people a second one further away.
    const a = this.rng() * 7, n = this.sim.all().length > 6 ? 2 : 1; for (let i = 0; i < n; i++) this.sim.add("hole", { x: Math.cos(a) * this.s.r * (i ? 0.55 : 0.08), y: Math.sin(a) * this.s.r * (i ? 0.55 : 0.08), r: this.W.hole * 0.7, n: 1, a: this.rng() * 6 });
    this.nextHole = this.W.holeFirst; this.nextFeast = this.W.feastFirst;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * this.s.r * 0.66, y: Math.sin(a) * this.s.r * 0.66 }; }
  override ready(): void {
    this.sim.all().forEach(([id, p], i) => { p.meter = 1; p.lives = 1; this.dogs.set(id, this.sim.add("dog", { owner: id, x: p.x * 0.82, y: p.y * 0.82, r: 0.4, v: i % BREEDS, a: Math.atan2(-p.y, -p.x) })); this.minds.set(id, { since: 0, calm: 0, leap: null, gone: false }); });
  }
  /** Points decide, and after that who stood longest. */
  override rank(id: string, p: Player): number[] { return [p.score, this.sim.outAt(id)]; }
  /** Your dog comes along. */
  override moved(id: string, dx: number, dy: number): void { const dog = this.dogs.get(id); if (dog) { dog.x += dx; dog.y += dy; } }
  private holes(): Thing[] { return [...this.kind("hole")].map(([, t]) => t); }
  override blocks() { return this.holes(); }
  /** How far a spot is from the nearest place to fall into. */
  private safe(x: number, y: number): number { return Math.min(this.s.clock - Math.hypot(x, y), ...this.holes().map((h) => Math.hypot(x - h.x, y - h.y) - h.r)); }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (pressed.b && p.tag === DUG) {
      const dog = this.dogs.get(id), m = this.minds.get(id);
      // Right when it starts to run: then it remembers who is the boss, and you may throw at once.
      if (dog && m && dog.target && (dog.n === ALERT || dog.n === PULL) && Math.abs(m.since - this.W.warn) < this.W.catch) { m.calm = this.s.timer + this.W.good; m.leap = null; dog.z = 0; dog.n = GOOD; dog.target = ""; p.dashCd = 0; p.meter = 1; p.vx *= 0.2; p.vy *= 0.2; this.sim.do("good", id, dog.x, dog.y); this.sim.say(p.x, p.y, "Good dog!", true, id); }
      else this.sim.do("dig", id, p.x, p.y, p.aim);
    }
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
    const W = this.W, S = this.sim, last = this.s.beat > 0;
    if (now > this.nextHole && !last) {
      this.nextHole = now + W.holeEvery + (W.holeLast - W.holeEvery) * Math.min(1, now / W.final);
      // Never so close to the water that nobody can walk around it.
      const most = this.s.r - W.hole * W.holeGrow - 1.1; let best = -1, at = { x: 0, y: 0 };
      for (let i = 0; i < 24; i++) { const a = this.rng() * 7, d = most * Math.sqrt(this.rng()), x = Math.cos(a) * d, y = Math.sin(a) * d, free = Math.min(...this.holes().map((h) => Math.hypot(h.x - x, h.y - y) - h.r), 9) + this.rng() * 2; if (free > best) { best = free; at = { x, y }; } }
      if (this.holes().length < Math.min(W.holeMost, this.s.r * 0.95) && best > W.hole * 1.7) S.add("hole", { ...at, r: W.hole * (0.7 + this.rng() * 0.3), n: 0, v: W.dig, a: this.rng() * 6 });
    }
    for (const h of this.holes()) {
      if (!h.n && (h.v -= dt) <= 0) { h.n = 1; S.do("hole", "", h.x, h.y); }
      // At the end the edge comes closer. What would fall apart anyway is filled up in time.
      if (last && Math.hypot(h.x, h.y) + h.r > this.s.clock - 1.3) { h.r -= dt * 1.6; if (h.r < 0.25 || !h.n) S.remove(h); }
      else if (h.n) h.r = Math.min(W.hole * W.holeGrow, h.r + dt * W.holeSpeed);
    }
  }
  /** The last part: the island falls apart, and whoever falls stays away. */
  private shrink(now: number): void {
    const W = this.W, s = this.s;
    if (now < W.final) return;
    if (!s.beat) { s.beat = 1; this.sim.do("final", "", 0, 0); this.nextFeast = Math.min(this.nextFeast, now + 3); }
    const k = Math.min(1, (now - W.final) / Math.max(1, this.limit - W.final)); s.clock = s.r * (1 - (1 - W.small) * k);
  }

  /** Now and then a sausage falls out of the sky that is as big as a dog. The first dog that eats it gives its human two points. */
  private bigOne(dt: number, now: number): void {
    const W = this.W, S = this.sim;
    if (!this.feast && now > this.nextFeast) {
      // Close to a hole, but everybody can get there.
      let best = 1e9, at = { x: 0, y: 0 };
      for (let i = 0; i < 24; i++) { const a = this.rng() * 7, d = (this.s.clock - 1.6) * Math.sqrt(this.rng()), x = Math.cos(a) * d, y = Math.sin(a) * d, k = this.safe(x, y), v = Math.abs(k - 1.3) + this.rng() * 0.4 + (k < 1 ? 9 : 0); if (v < best) { best = v; at = { x, y }; } }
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
      if (!p?.alive || dog.n === GOOD || Math.hypot(dog.x - f.x, dog.y - f.y) > W.seat + 0.35) continue;
      dog.n = EAT; dog.a = Math.atan2(f.y - dog.y, f.x - dog.x);
      const b = (this.bites.get(id) ?? 0) + dt / W.feastEat; this.bites.set(id, b);
      if (b >= 1) winner ||= id;
    }
    if (winner) {
      const p = this.s.players.get(winner)!;
      S.give(winner, W.feastWorth, `+${W.feastWorth}`); S.do("feasteaten", winner, f.x, f.y);
    }
    if (winner || f.v <= 0) { S.remove(f); this.feast = null; this.nextFeast = now + W.feastEvery; }
  }

  /** Where a dog may stand: not in the air, not in the water. */
  private ground(x: number, y: number): { x: number; y: number; h: Thing | null } {
    let hit: Thing | null = null;
    for (const h of this.holes()) { if (!h.n) continue; const dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy) || 1, rim = h.r + 0.3; if (d < rim) { x = h.x + (dx / d) * rim; y = h.y + (dy / d) * rim; hit = h; } }
    const d = Math.hypot(x, y), most = this.s.clock - 0.45; if (d > most) { x *= most / d; y *= most / d; }
    return { x, y, h: hit };
  }
  /** Dogs are not made of air. */
  private bodies(): void {
    const all = [...this.dogs].filter(([id]) => this.s.players.get(id)?.alive);
    for (const [i, [id, d]] of all.entries()) {
      if (this.minds.get(id)!.leap) continue;
      for (let j = i + 1; j < all.length; j++) { const o = all[j][1], dx = o.x - d.x, dy = o.y - d.y, l = Math.hypot(dx, dy) || 0.01, k = (0.95 - l) / 2; if (k <= 0 || o.z > 0) continue; d.x -= (dx / l) * k; d.y -= (dy / l) * k; o.x += (dx / l) * k; o.y += (dy / l) * k; }
      for (const [, p] of this.sim.up()) { const dx = d.x - p.x, dy = d.y - p.y, l = Math.hypot(dx, dy) || 0.01, k = 0.72 - l; if (k > 0) { d.x += (dx / l) * k; d.y += (dy / l) * k; } }
    }
  }

  step(dt: number): void {
    const S = this.sim, W = this.W, s = this.s, now = s.timer;
    this.shrink(now); this.dig(dt, now);
    const food = new Map<string, Thing>(), taken = new Map<string, number>();
    for (const [id, t] of [...this.kind("sausage")]) {
      const f = this.flying.get(t);
      if (f) {
        f.t += dt / W.flight;
        const k = Math.min(1, f.t); t.x = f.fx + (f.x - f.fx) * k; t.y = f.fy + (f.y - f.fy) * k; t.z = 1.2 * (1 - k) + Math.sin(k * Math.PI) * 1.6;
        if (k >= 1) this.flying.delete(t);
      } else if ((t.v -= dt) <= 0) { S.remove(t); continue; }
      food.set(id, t);
    }
    let feast = "";
    if (this.feast && this.feast.z < 5) for (const [id] of this.kind("feast")) feast = id;
    for (const [, d] of this.dogs) if (d.target) taken.set(d.target, (taken.get(d.target) ?? 0) + 1);
    for (const [id, dog] of this.dogs) {
      const p = s.players.get(id), m = this.minds.get(id)!;
      if (!p?.inGame || p.lives <= 0) { S.remove(dog); this.dogs.delete(id); continue; }
      if (!p.alive) { m.gone = true; m.leap = null; dog.z = 0; dog.n = CALM; dog.target = ""; continue; }
      if (m.gone) { m.gone = false; m.calm = now + W.safe; p.shield = Math.max(p.shield, W.safe); p.meter = 1; dog.x = p.x + Math.cos(p.aim) * 0.9; dog.y = p.y + Math.sin(p.aim) * 0.9; }
      const free = m.calm < now && p.shield <= 0;
      // One dog wants one sausage, and keeps wanting it. It knows the tricks of its own human. The big one is for everybody.
      let want: Thing | undefined, wantId = "";
      if (free) {
        const old = dog.target ? food.get(dog.target) : undefined;
        if (feast) { want = this.feast!; wantId = feast; }
        else if (old) { want = old; wantId = dog.target; }
        else { let far = W.smell; for (const [k, t] of food) { if (t.owner === id || (taken.get(k) ?? 0) >= W.dogs) continue; const d = Math.hypot(t.x - dog.x, t.y - dog.y); if (d < far) { far = d; want = t; wantId = k; } } if (want) taken.set(wantId, (taken.get(wantId) ?? 0) + 1); }
      }
      if (want && dog.target !== wantId) { m.since = 0; S.do("bark", id, dog.x, dog.y, 0, want === this.feast ? 1 : 0); }
      dog.target = wantId; m.since += dt;
      if (want?.owner) this.lured.set(id, { by: want.owner, at: now });
      // In the air: from one side to the other, whatever its human thinks about that.
      if (m.leap) {
        const l = m.leap, k = Math.min(1, (l.t += dt) / l.long); dog.x = l.x + (l.tx - l.x) * k; dog.y = l.y + (l.ty - l.y) * k; dog.z = Math.sin(k * Math.PI) * 1.1; dog.n = PULL; if (k >= 1) { m.leap = null; dog.z = 0; }
      } else {
        const warn = !!want && m.since < W.warn, far = want ? Math.hypot(want.x - dog.x, want.y - dog.y) : 0, near = want === this.feast ? W.seat : 0.55;
        let tx = dog.x, ty = dog.y, v = 0;
        dog.n = m.calm > now && !p.shield ? GOOD : warn ? ALERT : CALM;
        if (want) { dog.a = Math.atan2(want.y - dog.y, want.x - dog.x); if (!warn) { if (far > near) { tx = want.x; ty = want.y; v = W.dog; } else if (!this.flying.has(want)) { dog.n = EAT; if (want !== this.feast) want.v -= dt * 1.5; } } }
        else {
          // Sniffing around, or close to its human when it was called to order.
          let q = this.sniff.get(id);
          if (!q || q.t < now) this.sniff.set(id, (q = { x: (this.rng() - 0.5) * 2.6, y: (this.rng() - 0.5) * 2.6, t: now + 0.8 + this.rng() * 1.5 }));
          const by = dog.n === GOOD ? 0.35 : 1; tx = p.x + q.x * by; ty = p.y + q.y * by; v = Math.min(W.dog * 0.8, Math.hypot(tx - dog.x, ty - dog.y) * 3);
        }
        const dx = tx - dog.x, dy = ty - dog.y, d = Math.hypot(dx, dy) || 1;
        if (v > 0.3) {
          const x = dog.x + (dx / d) * Math.min(v * dt, d), y = dog.y + (dy / d) * Math.min(v * dt, d), at = this.ground(x, y);
          if (!want) dog.a = Math.atan2(dy, dx);
          // A hole in the way, and something good behind it: jump. The lead comes too, and so does whoever holds it.
          if (at.h && want && Math.cos(Math.atan2(at.h.y - dog.y, at.h.x - dog.x) - dog.a) > 0.3) {
            const h = at.h, ex = dx / d, ey = dy / d, b = (h.x - dog.x) * ex + (h.y - dog.y) * ey, side = Math.hypot(h.x - dog.x - ex * b, h.y - dog.y - ey * b), long = b + Math.sqrt(Math.max(0, (h.r + 0.45) ** 2 - side * side)), to = { x: dog.x + ex * long, y: dog.y + ey * long }, land = this.ground(to.x, to.y);
            if (Math.hypot(land.x - to.x, land.y - to.y) < 0.1) { m.leap = { x: dog.x, y: dog.y, tx: to.x, ty: to.y, t: 0, long: Math.max(0.22, long / 9.5) }; S.do("leap", id, dog.x, dog.y, dog.a); }
          }
          dog.x = at.x; dog.y = at.y;
        }
      }
      // The lead
      const lx = dog.x - p.x, ly = dog.y - p.y, l = Math.hypot(lx, ly) || 1;
      if (l > W.leash) {
        if (want && dog.n !== ALERT && dog.n !== EAT) { dog.n = PULL; const k = W.pull * S.W.push * (p.tag === DUG ? W.dug : 1) * dt; p.vx += (lx / l) * k; p.vy += (ly / l) * k; this.trip(id, p, dog, now); }
        // A dog on the other side of a hole stays there. Everywhere else the lead is as long as it is.
        if (!m.leap) { const most = l > W.leash + 0.7 && want ? Math.min(l, W.leash + 3) : W.leash, x = p.x + (lx / l) * most, y = p.y + (ly / l) * most, at = this.ground(x, y); const slow = Math.min(1, dt * 14); dog.x += (at.x - dog.x) * (most > W.leash ? slow : 1); dog.y += (at.y - dog.y) * (most > W.leash ? slow : 1); }
      }
    }
    this.bodies();
    this.bigOne(dt, now);
    for (const [id, p] of S.up()) {
      if (p.shield > 0) {
        // Just back: the floor carries you everywhere, except over the edge.
        const d = Math.hypot(p.x, p.y); if (d > s.clock - 0.5) { p.x *= (s.clock - 0.5) / d; p.y *= (s.clock - 0.5) / d; }
        continue;
      }
      const out = Math.hypot(p.x, p.y) > s.clock, h = this.holes().find((o) => o.n && Math.hypot(p.x - o.x, p.y - o.y) < o.r - 0.15);
      if (!out && !h) continue;
      const by = this.lured.get(id), who = by && now - by.at < 1.8 ? by.by : "", w = s.players.get(who);
      if (w?.inGame && w.lives > 0) S.give(who, 1, "Got you! +1");
      S.do(h ? "fell" : "splash", id, p.x, p.y);
      if (!s.beat) p.lives = 2;
      S.out(id, who, "down", h ? Math.atan2(h.y - p.y, h.x - p.x) : Math.atan2(p.y, p.x));
      if (s.beat) for (const [o, q] of S.left()) if (q.alive) S.give(o, 1, "+1");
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
    const W = this.W, S = this.sim, dog = this.dogs.get(id), R = this.s.clock, room = this.safe(p.x, p.y), f = this.feast;
    // Heels in the ground when it gets close.
    // A dog that pricks up its ears: whoever is quick stops it right there.
    if (dog && dog.n === ALERT && this.minds.get(id)!.since > W.warn - 0.12 && this.rng() < 0.1 + skill * 0.28) { b.b = true; return; }
    if (dog?.n === PULL && p.meter > 0.15 && this.rng() < 0.35 + skill * 0.55) { const l = Math.hypot(dog.x - p.x, dog.y - p.y) || 1; if (Math.min(this.safe(p.x + ((dog.x - p.x) / l) * 1.3, p.y + ((dog.y - p.y) / l) * 1.3), room) < 0.5) { b.b = true; return; } }
    // The big one: come from the side where there is no hole.
    if (f && this.rng() < 0.6 + skill * 0.35) {
      let best = -9, at = { x: f.x, y: f.y };
      for (let i = 0; i < 10; i++) { const a = (i / 10) * 6.283, x = f.x + Math.cos(a) * (W.leash + W.seat) * 0.9, y = f.y + Math.sin(a) * (W.leash + W.seat) * 0.9, v = Math.min(1.5, this.safe(x, y)) - Math.hypot(x - p.x, y - p.y) * 0.12 - (this.safe((x + p.x) / 2, (y + p.y) / 2) < 0.4 ? 3 : 0); if (v > best) { best = v; at = { x, y }; } }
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
      if (this.rng() < 0.05 || Math.hypot(b.gx - p.x, b.gy - p.y) < 0.6) {
        // Somewhere with ground around it, and not where everybody stands already.
        let best = -99; const x0 = p.x, y0 = p.y, all = S.up();
        for (let i = 0; i < 8; i++) { const a = this.rng() * 7, d = R * (0.25 + this.rng() * 0.55), x = Math.cos(a) * d, y = Math.sin(a) * d, room = Math.min(3.5, ...all.filter(([o]) => o !== id).map(([, q]) => Math.hypot(q.x - x, q.y - y))), v = room + Math.min(1.4, this.safe(x, y)) * 1.5 + Math.min(0.6, this.safe((x + x0) / 2, (y + y0) / 2)) * 3 - Math.hypot(x - x0, y - y0) * 0.12; if (v > best) { best = v; b.gx = x; b.gy = y; } }
      }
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

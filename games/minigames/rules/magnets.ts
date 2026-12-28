import { go, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Mini, type Moves } from "./mini.ts";

// The floor is made of rings that fall into the machine one by one. state.beat = how many are gone, state.clock = seconds until the next one goes.
// Player: tag = PLUS or MINUS, meter = seconds until you can flip again. While alive, barrierCd = jolt charge (0..1, more with a pad).
// Thing "field": the floor as it was at the start. r = its size.
// Thing "core": the big magnet in the middle. n = PLUS or MINUS, v = seconds until it flips, a = how long it warns before that.
// Whoever stays close to the big one gets bitten: they lose their jolt and are shaken off, harder every time.
// Thing "bumper": throws back whoever touches it, and twice as far when somebody else slung them into it. n = which one.
// Thing "pad": fills your jolt at once, and more than full. n = which one, v = seconds until it works again. Pads stay close to the edge, wherever that is.
// The finale: just before the last ring falls, everybody is pulled to the middle ("gather"). Then the big one turns around like a lighthouse ("last").
// Thing "beam": a = where it points, n = PLUS or MINUS, v = how fast it turns, r = seconds to the next colour change. It blows away whoever is the same, so be the other colour when it comes by.
export const PLUS = 1, MINUS = 2;
/** Half the width of a beam, in radians. */
export const BEAM = 0.17;
/** How far one angle is past another, from -pi to pi. */
export const turned = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
/** How big the floor is after so many rings fell. */
export const ringAt = (full: number, gone: number, M: Content["magnets"]["main"]) => full + (Math.min(full, M.smallest) - full) * Math.min(1, gone / Math.max(1, M.rings));

export const magnetMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "open", solids: [...s.things.values()].filter((t) => t.kind === "core" || t.kind === "bumper") }),
};

/** A pinball machine full of magnets. One button flips you, the big magnet flips everybody, and the floor falls away. */
export class Magnets extends Mini {
  private get M() { return this.sim.content.magnets.main; }
  /** The screen asks this without a round, and then it gets the start of the finale: that is what the clock counts down to. */
  get limit() { return this.M.time + ("up" in this.sim ? this.M.lastMost : 0); }
  private full = 8;
  /** Seconds that the finale lasts already. -1 = it is not there yet. */
  private finale = -1;
  private core!: Thing;
  private bumpers: Thing[] = [];
  /** When somebody flipped last, and who flung somebody, for the credit. */
  private flips = new Map<string, number>();
  private flung = new Map<string, { by: string; at: number }>();
  private bounced = new Map<string, number>();
  private pads: Thing[] = []; private beams: Thing[] = [];
  /** Seconds that somebody is close to the big one, who has more than a full jolt, and who has a plate of armour in the finale. */
  private bites = new Map<string, { n: number; at: number }>(); private close = new Map<string, number>(); private over100 = new Set<string>(); private armour = new Set<string>(); private swept = new Map<string, number>();
  /** Where everybody goes when they are pulled to the middle, and for how many seconds more. */
  private seats = new Map<string, { x: number; y: number }>(); private gather = 0; private third = 0;

  begin(): void {
    const M = this.M, S = this.sim;
    this.full = this.s.r = S.fit(M.arena) * (S.all().length <= 4 ? M.few : 1);
    this.s.beat = 0; this.s.clock = M.shrinkFrom + this.every;
    S.add("field", { r: this.full });
    this.core = S.add("core", { r: M.coreSize, n: PLUS, v: M.coreFirst, a: M.coreWarn });
    this.furnish();
  }
  /** Puts the bumpers where they block the way to the middle and the way out, and the pads between them, close to the edge. */
  private furnish(): void {
    const M = this.M, S = this.sim, R = this.s.r, room = R * 0.6 - M.coreSize - 1.4, turn = Math.PI / 2 + this.s.beat * 0.7;
    for (const t of [...this.bumpers, ...this.pads]) S.remove(t);
    this.bumpers = []; this.pads = [];
    if (this.s.beat >= M.rings - 1) return;
    const n = room > M.bumperSize ? Math.max(2, M.bumpers - this.s.beat) : 0, k = Math.max(2, M.pads - (this.s.beat >> 1));
    for (let i = 0; i < n; i++) { const a = ((i + 0.5) / n) * Math.PI * 2 + turn, r = R * 0.62; this.bumpers.push(S.add("bumper", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: M.bumperSize, n: i })); }
    for (let i = 0; i < k; i++) { const a = (i / k) * Math.PI * 2 + turn, r = R * 0.72; this.pads.push(S.add("pad", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.62, n: i, v: 0 })); }
  }
  /** Seconds between two rings. */
  private get every(): number { return Math.max(1, this.M.time - this.M.shrinkFrom) / Math.max(1, this.M.rings); }
  override ready(): void {
    this.sim.giveLives(5, 4, 3);
    this.sim.all().forEach(([, p], i) => { p.tag = i % 2 ? MINUS : PLUS; p.barrierCd = 1; });
  }
  override blocks() { return [this.core, ...this.bumpers]; }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    p.meter = Math.max(0, p.meter - dt);
    if (!p.tag) p.tag = PLUS;
    if (!pressed.a || p.meter > 0 || this.gather > 0) return;
    p.tag = p.tag === PLUS ? MINUS : PLUS;
    p.meter = this.M.flipPause;
    // Only somebody who waited has a real jolt.
    // While the big one gets ready, it takes the strength out of everybody else.
    const more = this.over100.delete(id) ? this.M.padMore : 1, charged = this.charge(id) ** 2 * (this.core.v < this.core.a ? 0.2 : more) * (this.finale < 0 ? 1 : this.M.lastJolt);
    this.flips.set(id, this.s.timer); p.barrierCd = 0;
    this.sim.do("flip", id, p.x, p.y, charged, p.tag);
    if (p.shield > 0) return;
    for (const [o, q] of this.sim.up()) if (o !== id && q.tag === p.tag && q.shield <= 0) this.kick(id, p, o, q, charged);
  }
  private charge(id: string): number { return Math.min(1, (this.s.timer - (this.flips.get(id) ?? -9)) / Math.max(0.1, this.M.charge)); }
  /** Two people who were close and are now the same fly apart. Whoever flips stands firm a bit more. */
  private kick(id: string, p: Player, o: string, q: Player, charged: number): void {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d > this.M.kickRange) return;
    const edge = Math.min(1, Math.hypot(q.x, q.y) / Math.max(1, this.s.r)), k = charged * this.M.kick * (1.15 - (d / this.M.kickRange) * 0.6) * (1 + this.M.kickEdge * edge * edge);
    this.sim.shove(q, dx || 0.01, dy, k); this.sim.shove(p, -dx || 0.01, -dy, k * 0.35);
    this.flung.set(o, { by: id, at: this.s.timer });
    this.sim.do("sling", o, q.x, q.y, Math.atan2(dy, dx), charged);
    this.sim.emit({ k: "hit", id: o, x: q.x, y: q.y, a: Math.atan2(dy, dx), power: 3 * charged });
  }

  /** How hard something of `mine` is pushed away from something of `other`. Negative is pulling. */
  private force(d: number, mine: number, other: number, strength: number): number {
    if (d > this.M.range) return 0;
    return (mine === other ? 1 : -1) * strength * (1 / Math.max(1, d) - 1 / this.M.range) * this.sim.W.push;
  }
  /** The big one changes sides. Everybody who is the same now is blown away, everybody else is pulled in. */
  private pulse(all: [string, Player][]): void {
    const S = this.sim, M = this.M, c = this.core, late = Math.min(1, this.s.timer / M.time);
    c.n = 3 - c.n;
    c.v = M.coreFlip * (1.1 - 0.45 * late) * (0.85 + this.rng() * 0.35);
    S.do("core", "", 0, 0, 0, c.n);
    for (const [id, p] of all) {
      if (p.shield > 0) continue;
      const d = Math.hypot(p.x, p.y) || 0.01, near = 1 - Math.min(1, (d - c.r) / Math.max(4, this.full));
      if (p.tag === c.n) { const k = M.blast * (0.45 + 0.55 * near); S.shove(p, p.x || 0.01, p.y, k); p.stun = Math.max(p.stun, M.coreStun * near); S.emit({ k: "hit", id, x: p.x, y: p.y, a: Math.atan2(p.y, p.x), power: 1 + 2 * near }); }
      else S.shove(p, -p.x, -p.y, Math.min(M.yank, Math.max(0, d - c.r - 0.6) * 3.4));
    }
  }

  /** The last ring is about to fall: everybody goes to the middle first, so nobody loses a heart to that. */
  private call(): void {
    const S = this.sim, up = S.up(), R = (this.core.r + this.M.smallest) / 2 + 0.1; this.gather = this.M.gather; this.core.v = 99;
    up.map(([id, p]) => ({ id, a: Math.atan2(p.y, p.x) })).sort((x, y) => x.a - y.a).forEach(({ id }, k) => { const a = -Math.PI + ((k + 0.5) / up.length) * Math.PI * 2; this.seats.set(id, { x: Math.cos(a) * R, y: Math.sin(a) * R }); });
    S.do("gather", "", 0, 0, 0, this.gather);
  }
  /** Two hearts at most, and exactly two with a few people. Whoever saved more gets a plate that takes the first blow. Then the big one starts to turn. */
  private last(): void {
    const S = this.sim, M = this.M; this.finale = 0;
    // With two or three people everybody starts it with the same hearts, or it is over in a moment.
    const left = S.left(), few = left.length <= 3, least = few ? Math.min(...left.map(([, p]) => p.lives)) : M.lastLives;
    for (const [id, p] of left) { if (p.lives > least) { this.armour.add(id); S.do("armour", id, p.x, p.y); } p.lives = few ? M.lastLives : Math.min(M.lastLives, p.lives); }
    S.do("last", "", 0, 0);
    this.beams.push(S.add("beam", { a: -Math.PI / 2, n: PLUS, v: 0.01, r: M.beamStep + M.lastCalm }));
  }
  /** First one beam, slow. Then it changes colour on the way. Then a second one, on the other side, with the other colour. And faster all the time. */
  private sweep(dt: number, all: [string, Player][]): void {
    const S = this.sim, M = this.M, now = this.s.timer, f = this.finale - M.lastCalm;
    if (f < 0) return;
    const step = f < M.beamStep ? 0 : f < M.beamStep * 2 ? 1 : 2, speed = Math.min(M.beamFast, M.beam * (1 + f * M.beamMore));
    if (step !== this.third) {
      this.third = step; S.do("step", "", 0, 0, 0, step);
      if (step === 2) this.beams.push(S.add("beam", { a: this.beams[0].a + Math.PI, n: 3 - this.beams[0].n, v: speed }));
    }
    if (step > 0 && (this.change -= dt) <= 0) { this.change = (Math.PI * 2 * (0.55 + this.rng() * 0.7)) / speed; for (const b of this.beams) b.n = 3 - b.n; S.do("turn", "", 0, 0, 0, this.beams[0].n); }
    this.core.n = this.beams[0].n;
    for (const b of this.beams) {
      b.r = step === 0 ? M.beamStep - f : this.change;
      b.v = speed; b.a += speed * dt; if (b.a > Math.PI) b.a -= Math.PI * 2;
      for (const [id, p] of all) {
        const off = turned(Math.atan2(p.y, p.x), b.a); if (Math.abs(off) > BEAM + speed * dt || p.shield > 0 || now - (this.swept.get(id) ?? -9) < 0.45) continue;
        this.swept.set(id, now);
        if (p.tag !== b.n) { S.do("dodge", id, p.x, p.y, 0, b.n); this.flips.set(id, -99); p.meter = 0; continue; }
        const held = this.armour.delete(id); if (held) S.do("clang", id, p.x, p.y);
        S.shove(p, p.x || 0.01, p.y, M.beamPower * (1 + M.beamNear * Math.max(0, 1 - (Math.hypot(p.x, p.y) - this.core.r) / Math.max(1, this.s.r - this.core.r))) * (held ? 0.3 : 1)); p.stun = Math.max(p.stun, held ? 0.15 : 0.5); S.emit({ k: "hit", id, x: p.x, y: p.y, a: Math.atan2(p.y, p.x), power: held ? 1.4 : 2.6 });
      }
    }
  }
  private change = 0; private rush = 1;

  /** The round is decided, but it runs on for a moment. Nothing may happen to the winner anymore. */
  private won = false;
  override over(): boolean {
    if (!super.over()) return false;
    this.won = true; this.core.v = 99; for (const b of this.beams) this.sim.remove(b); this.beams = [];
    for (const [, p] of this.sim.left()) p.vx = p.vy = 0;
    // The winner can be on the way down as well, with a heart left. Then the machine gives them back.
    for (const [, p] of this.sim.left()) if (!p.alive) Object.assign(p, { alive: true, x: 0, y: (this.core.r + this.s.r) / 2, z: 0, vx: 0, vy: 0, mx: 0, my: 0, stun: 0, aim: Math.PI / 2, tag: this.core.n });
    return true;
  }

  step(dt: number): void {
    const S = this.sim, M = this.M, all = S.up(), c = this.core, s = this.s, now = s.timer;
    if (this.won) { for (const [, p] of all) { const d = Math.hypot(p.x, p.y), most = s.r - 0.5; if (d > most) { p.x *= most / d; p.y *= most / d; } } return; }
    // Only a few left: the machine does not wait for its clock.
    const hurry = s.clock > M.ringWarn && S.left().length <= Math.min(3, S.all().length - 1) ? M.hurry * this.rush : 1;
    if (this.gather > 0) {
      this.gather -= dt;
      for (const [id, p] of all) { const at = this.seats.get(id) ?? { x: 0, y: this.core.r + 1 }, k = 1 - Math.exp(-7 * dt); p.x += (at.x - p.x) * k; p.y += (at.y - p.y) * k; p.vx = p.vy = p.mx = p.my = 0; p.stun = 0.12; p.aim = Math.atan2(-p.y, -p.x); p.shield = Math.max(p.shield, 0.4); }
    }
    if (this.gather <= 0 && !this.seats.size && s.beat === M.rings - 1 && s.clock <= M.gather * 0.55) this.call();
    if (this.finale >= 0) this.finale += dt;
    if (s.beat < M.rings && (s.clock = Math.max(0, s.clock - dt * hurry)) <= 0) {
      s.beat++; s.clock = s.beat < M.rings ? this.every : 0; s.r = ringAt(this.full, s.beat, M);
      S.do("ring", "", 0, 0, 0, s.beat);
      if (s.beat >= M.rings) this.last();
      else this.furnish();
    }
    for (const b of this.pads) b.v = Math.max(0, b.v - dt);
    if (this.finale >= 0) this.sweep(dt, all);
    else if (this.gather <= 0) { c.v -= dt; if (c.v <= 0) this.pulse(all); }
    if (this.gather > 0) return;
    for (let i = 0; i < all.length; i++) {
      const p = all[i][1];
      if (p.shield > 0) continue;
      for (let j = i + 1; j < all.length; j++) {
        const q = all[j][1];
        if (q.shield > 0) continue;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 0.01, f = (this.force(d, p.tag, q.tag, M.strength * (this.finale >= 0 ? 0.4 : 1)) * dt) / d;
        p.vx += dx * f; p.vy += dy * f; q.vx -= dx * f; q.vy -= dy * f;
      }
      const d = Math.hypot(p.x, p.y) || 0.01, f = (this.force(Math.max(1, d - c.r), p.tag, c.n, M.strength * M.core * (this.finale >= 0 ? 0.25 : 1)) * dt) / d, id = all[i][0];
      p.vx += p.x * f; p.vy += p.y * f;
      // It does not like to be touched.
      const near = this.finale < 0 && d < c.r + S.radius + M.biteReach && c.v > 0.4, held = Math.max(0, (this.close.get(id) ?? 0) + (near ? dt : -dt * M.calm)); this.close.set(id, held);
      if (near) { this.flips.set(id, Math.min(now, Math.max(this.flips.get(id) ?? -9, now - M.charge) + dt * 3)); this.over100.delete(id); }
      if (held > M.bite) { this.close.set(id, 0); this.flips.set(id, now); const n = Math.max(0, (this.bites.get(id)?.n ?? 0) - (now - (this.bites.get(id)?.at ?? 0)) / M.forgive); this.bites.set(id, { n: n + 1, at: now }); S.shove(p, p.x || 0.01, p.y, M.shake * (0.45 + 0.55 * Math.min(1, s.r / M.arena)) * (1 + Math.max(0, n - M.patience) * M.shakeMore)); p.stun = Math.max(p.stun, 0.35); S.do("bite", id, p.x, p.y, Math.atan2(p.y, p.x)); }
      for (const b of this.pads) if (b.v <= 0 && Math.hypot(p.x - b.x, p.y - b.y) < b.r + 0.25) { b.v = M.padPause; this.flips.set(id, -99); p.meter = 0; this.over100.add(id); S.do("pad", id, b.x, b.y, 0, b.n); }
      for (const b of this.bumpers) {
        const bx = p.x - b.x, by = p.y - b.y;
        if (Math.hypot(bx, by) > b.r + S.radius + 0.07 || now - (this.bounced.get(all[i][0]) ?? -9) < 0.25) continue;
        this.bounced.set(all[i][0], now);
        const by2 = this.flung.get(id), far = by2 && now - by2.at < 1.2; if (far) by2.at = now;
        S.shove(p, bx || 0.01, by, M.bumper * (far ? M.bumperMore : 1));
        S.do("bump", id, b.x, b.y, Math.atan2(by, bx), b.n + (far ? 10 : 0));
      }
    }
    for (const [id, p] of all) {
      // The client must see the drain near the core too, even if no flip event was sent.
      p.barrierCd = this.over100.has(id) ? M.padMore : this.charge(id);
      const d = Math.hypot(p.x, p.y);
      if (d <= s.r) continue;
      if (p.shield > 0) { p.x *= (s.r - 0.3) / d; p.y *= (s.r - 0.3) / d; continue; }
      // Two at once would leave nobody to win.
      if (S.lastOnes()) break;
      // Nobody is out for good while there are two left: that is for the last floor. The machine hurries there now.
      if (this.finale < 0 && p.lives === 1 && S.left().length === 2) { p.lives = 2; this.rush = 2; }
      const by = this.flung.get(id), who = by && now - by.at < 2.5 ? by.by : "";
      const w = s.players.get(who);
      if (w) w.score++;
      const tag = p.tag;
      S.out(id, who, "down", Math.atan2(p.y, p.x));
      p.tag = tag;
    }
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, M = this.M, clever = this.rng() < skill, others = S.up().filter(([o, q]) => o !== id && q.shield <= 0), d = Math.hypot(p.x, p.y) || 0.01, edge = d / this.s.r;
    // As close to the middle as you can be without a bite.
    const home = this.core.r + S.radius + M.biteReach + 0.45;
    if (this.finale >= 0) {
      // Whoever looks at the light turns in time. The others run in front of it, and sooner or later it gets them.
      const a = Math.atan2(p.y, p.x), next = this.beams.map((t) => ({ t, in: (((a - t.a) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) / Math.max(0.1, t.v) })).sort((x, y) => x.in - y.in)[0];
      if (next && next.in < 0.75 && p.tag === next.t.n && p.meter <= 0 && this.rng() < 0.12 + skill * 0.34) b.a = true;
      const R = (this.core.r + this.s.r) / 2 - 0.1, w = a + (clever ? 0.35 : -0.2); go(b, p, Math.cos(w) * R, Math.sin(w) * R, 0.6); return;
    }
    // Before the big one flips, everybody wants to be what it is now.
    if (this.core.v < this.core.a * 0.75) {
      if (clever && p.tag !== this.core.n && p.meter <= 0) b.a = true;
      if (d > home) go(b, p, (p.x / d) * home, (p.y / d) * home);
      return;
    }
    // What would each side do to me, and to the others?
    const good = (tag: number) => {
      let v = -this.force(Math.max(1, d - this.core.r), tag, this.core.n, M.strength * M.core) * (0.3 + edge * edge * 1.4);
      for (const [, q] of others) {
        const dx = p.x - q.x, dy = p.y - q.y, far = Math.hypot(dx, dy) || 0.01, f = this.force(far, tag, q.tag, M.strength), qd = Math.hypot(q.x, q.y);
        // Out of the middle is bad for me, and good when it happens to them.
        v -= ((f * (dx * p.x + dy * p.y)) / (far * d)) * (0.2 + edge * edge * 1.6);
        if (far < M.kickRange && qd > d && qd > this.s.r * 0.45) v += (tag === q.tag ? 1 : 0) * M.kick * 1.4 * (qd / this.s.r);
        if (far < M.kickRange && qd < d && tag === q.tag && p.tag !== tag) v -= M.kick * edge * 1.5;
      }
      return v;
    };
    const full = this.charge(id) > 0.8;
    if (clever && p.meter <= 0 && (full || edge > 0.7)) b.a = good(3 - p.tag) > good(p.tag) + 2.5;
    // Between the others and the middle is the best place, and never on a ring that is about to go.
    const safe = this.s.beat < M.rings && this.s.clock < M.ringWarn ? ringAt(this.full, this.s.beat + 1, M) : this.s.r;
    // Where they are when they look again.
    const ahead = Math.hypot(p.x + (p.vx + p.mx) * 0.45, p.y + (p.vy + p.my) * 0.45);
    const prey = others.map(([, q]) => ({ q, v: Math.hypot(q.x, q.y) / this.s.r - Math.hypot(q.x - p.x, q.y - p.y) * 0.12 })).sort((x, y) => y.v - x.v)[0]?.q;
    const pad = this.charge(id) < 0.6 && clever ? this.pads.filter((t) => t.v <= 0 && Math.hypot(t.x, t.y) < safe - 0.6).map((t) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) })).sort((x, y) => x.d - y.d)[0] : undefined;
    if (pad && pad.d < 4.5) go(b, p, pad.t.x, pad.t.y, pad.d < 1.6 ? 0.5 : 0.9);
    // It growls before it bites.
    else if (clever && (this.close.get(id) ?? 0) > M.bite * 0.5 && d < safe * 0.6) go(b, p, p.x * 2, p.y * 2, 0.8);
    else if (ahead > safe * (0.72 + 0.1 * (1 - skill)) || !prey) go(b, p, (p.x / d) * home, (p.y / d) * home);
    else { const pd = Math.hypot(prey.x, prey.y) || 1, want = Math.max(this.core.r + 1.9, Math.min(safe * 0.68, pd - 1.2)); go(b, p, (prey.x / pd) * want, (prey.y / pd) * want, 0.85); }
    // Around what stands in the way.
    for (const o of [this.core, ...this.bumpers]) { const ox = p.x - o.x, oy = p.y - o.y, od = Math.hypot(ox, oy) || 1; if (od < o.r + 1.1) { b.mx += (-oy / od) * 0.7 + (ox / od) * 0.3; b.my += (ox / od) * 0.7 + (oy / od) * 0.3; } }
  }
}

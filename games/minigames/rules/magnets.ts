import { go, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Mini, type Moves } from "./mini.ts";

// The floor is made of rings that fall into the machine one by one. state.beat = how many are gone, state.clock = seconds until the next one goes.
// Player: tag = PLUS or MINUS, meter = seconds until you can flip again.
// Thing "field": the floor as it was at the start. r = its size.
// Thing "core": the big magnet in the middle. n = PLUS or MINUS, v = seconds until it flips, a = how long it warns before that.
// When the last ring is gone it is the finale ("last"): the big one goes on and on, faster and harder, until one person is left.
// Thing "bumper": throws back whoever touches it. n = which one.
export const PLUS = 1, MINUS = 2;
/** How big the floor is after so many rings fell. */
export const ringAt = (full: number, gone: number, M: Content["magnets"]["main"]) => full + (Math.min(full, M.smallest) - full) * Math.min(1, gone / Math.max(1, M.rings));

export const magnetMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "open", solids: [...s.things.values()].filter((t) => t.kind === "core" || t.kind === "bumper") }),
};

/** A pinball machine full of magnets. One button flips you, the big magnet flips everybody, and the floor falls away. */
export class Magnets extends Mini {
  private get M() { return this.sim.content.magnets.main; }
  get limit() { return this.M.time + this.M.lastMost; }
  private full = 8;
  /** Seconds that the finale lasts already. -1 = it is not there yet. */
  private finale = -1;
  private core!: Thing;
  private bumpers: Thing[] = [];
  /** When somebody flipped last, and who flung somebody, for the credit. */
  private flips = new Map<string, number>();
  private flung = new Map<string, { by: string; at: number }>();
  private bounced = new Map<string, number>();

  begin(): void {
    const M = this.M, S = this.sim;
    this.full = this.s.r = S.fit(M.arena) * (S.all().length <= 4 ? M.few : 1);
    this.s.beat = 0; this.s.clock = M.shrinkFrom + this.every;
    S.add("field", { r: this.full });
    this.core = S.add("core", { r: M.coreSize, n: PLUS, v: M.coreFirst, a: M.coreWarn });
    // They stand where they block the way to the middle, and the way out.
    for (let i = 0; i < M.bumpers; i++) { const a = ((i + 0.5) / M.bumpers) * Math.PI * 2 + Math.PI / 2, r = this.full * 0.62; this.bumpers.push(S.add("bumper", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: M.bumperSize, n: i })); }
  }
  /** Seconds between two rings. */
  private get every(): number { return Math.max(1, this.M.time - this.M.shrinkFrom) / Math.max(1, this.M.rings); }
  override ready(): void {
    this.sim.giveLives(5, 4, 3);
    this.sim.all().forEach(([, p], i) => { p.tag = i % 2 ? MINUS : PLUS; });
  }
  override blocks() { return [this.core, ...this.bumpers]; }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    p.meter = Math.max(0, p.meter - dt);
    if (!p.tag) p.tag = PLUS;
    if (!pressed.a || p.meter > 0) return;
    p.tag = p.tag === PLUS ? MINUS : PLUS;
    p.meter = this.M.flipPause;
    // Only somebody who waited has a real jolt.
    // While the big one gets ready, it takes the strength out of everybody else.
    const charged = this.charge(id) ** 2 * (this.core.v < this.core.a ? (this.finale < 0 ? 0.2 : 0.55) : 1);
    this.flips.set(id, this.s.timer);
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
    const S = this.sim, M = this.M, c = this.core, late = Math.min(1, this.s.timer / M.time), fury = Math.max(0, this.finale);
    c.n = 3 - c.n;
    c.v = M.coreFlip * (1.1 - 0.45 * late) * (0.85 + this.rng() * 0.35);
    if (this.finale >= 0) { c.v = Math.max(M.lastFast, M.lastFlip * 0.86 ** (fury / 2)) * (0.75 + this.rng() * 0.5); c.a = Math.min(M.coreWarn, c.v * 0.7); }
    S.do("core", "", 0, 0, 0, c.n);
    for (const [id, p] of all) {
      if (p.shield > 0) continue;
      const d = Math.hypot(p.x, p.y) || 0.01, near = 1 - Math.min(1, (d - c.r) / Math.max(4, this.full));
      if (p.tag === c.n) { const k = M.blast * (0.45 + 0.55 * near) * (1 + fury * M.lastPower); S.shove(p, p.x || 0.01, p.y, k); p.stun = Math.max(p.stun, M.coreStun * near * (1 + fury * 0.06)); S.emit({ k: "hit", id, x: p.x, y: p.y, a: Math.atan2(p.y, p.x), power: 1 + 2 * near }); }
      else S.shove(p, -p.x, -p.y, Math.min(M.yank, Math.max(0, d - c.r - 0.6) * 3.4));
    }
  }

  /** The last ring is gone. Two hearts at most, and the big one gets its breath back once. */
  private last(): void {
    this.finale = 0; this.core.v = this.M.lastCalm; this.core.a = this.M.coreWarn;
    for (const [, p] of this.sim.left()) p.lives = Math.min(this.M.lastLives, p.lives);
    this.sim.do("last", "", 0, 0);
  }

  /** The round is decided, but it runs on for a moment. Nothing may happen to the winner anymore. */
  private won = false;
  override over(): boolean {
    if (!super.over()) return false;
    this.won = true; this.core.v = 99;
    for (const [, p] of this.sim.left()) p.vx = p.vy = 0;
    // The winner can be on the way down as well, with a heart left. Then the machine gives them back.
    for (const [, p] of this.sim.left()) if (!p.alive) Object.assign(p, { alive: true, x: 0, y: (this.core.r + this.s.r) / 2, z: 0, vx: 0, vy: 0, mx: 0, my: 0, stun: 0, aim: Math.PI / 2, tag: this.core.n });
    return true;
  }

  step(dt: number): void {
    const S = this.sim, M = this.M, all = S.up(), c = this.core, s = this.s, now = s.timer;
    if (this.won) { for (const [, p] of all) { const d = Math.hypot(p.x, p.y), most = s.r - 0.5; if (d > most) { p.x *= most / d; p.y *= most / d; } } return; }
    // Only a few left: the machine does not wait for its clock.
    const hurry = s.clock > M.ringWarn && S.left().length <= Math.min(3, S.all().length - 1) ? M.hurry : 1;
    if (this.finale >= 0) this.finale += dt;
    if (s.beat < M.rings && (s.clock = Math.max(0, s.clock - dt * hurry)) <= 0) {
      s.beat++; s.clock = s.beat < M.rings ? this.every : 0; s.r = ringAt(this.full, s.beat, M);
      S.do("ring", "", 0, 0, 0, s.beat);
      if (s.beat >= M.rings) this.last();
      for (const b of this.bumpers.filter((b) => Math.hypot(b.x, b.y) + b.r * 0.5 > s.r)) { S.remove(b); this.bumpers.splice(this.bumpers.indexOf(b), 1); }
    }
    c.v -= dt;
    if (c.v <= 0) this.pulse(all);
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
      for (const b of this.bumpers) {
        const bx = p.x - b.x, by = p.y - b.y;
        if (Math.hypot(bx, by) > b.r + S.radius + 0.07 || now - (this.bounced.get(all[i][0]) ?? -9) < 0.25) continue;
        this.bounced.set(all[i][0], now);
        S.shove(p, bx || 0.01, by, M.bumper);
        S.do("bump", all[i][0], b.x, b.y, Math.atan2(by, bx), b.n);
      }
    }
    for (const [id, p] of all) {
      const d = Math.hypot(p.x, p.y);
      if (d <= s.r) continue;
      if (p.shield > 0) { p.x *= (s.r - 0.3) / d; p.y *= (s.r - 0.3) / d; continue; }
      // Two at once would leave nobody to win.
      if (S.lastOnes()) break;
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
    // Before the big one flips, everybody wants to be what it is now.
    if (this.core.v < this.core.a * 0.75) {
      if (clever && p.tag !== this.core.n && p.meter <= 0) b.a = true;
      if (edge > 0.35) go(b, p, 0, 0);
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
    const prey = others.map(([, q]) => ({ q, v: Math.hypot(q.x, q.y) / this.s.r - Math.hypot(q.x - p.x, q.y - p.y) * 0.12 })).sort((x, y) => y.v - x.v)[0]?.q;
    if (d > safe * 0.72 || !prey) go(b, p, 0, 0);
    else { const pd = Math.hypot(prey.x, prey.y) || 1, want = Math.max(this.core.r + 1.5, pd - 1.2); go(b, p, (prey.x / pd) * want, (prey.y / pd) * want, 0.85); }
    // Around what stands in the way.
    for (const o of [this.core, ...this.bumpers]) { const ox = p.x - o.x, oy = p.y - o.y, od = Math.hypot(ox, oy) || 1; if (od < o.r + 1.1) { b.mx += (-oy / od) * 0.7 + (ox / od) * 0.3; b.my += (ox / od) * 0.7 + (oy / od) * 0.3; } }
  }
}

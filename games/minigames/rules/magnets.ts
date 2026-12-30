import { go, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, PartyState, Player, Thing } from "../schema.ts";
import type { Content } from "../spec.ts";
import { Mini, type Moves } from "./mini.ts";

// The floor is made of rings that fall into the machine one by one. state.beat = how many are gone, state.clock = seconds until the next one goes.
// Player: tag = PLUS or MINUS, meter = seconds until you can flip again. While alive, barrierCd = jolt charge (0..1, more with a pad).
// Thing "field": the floor as it was at the start. r = its size.
// Thing "core": the big magnet in the middle. n = PLUS or MINUS, v = seconds until it flips, a = how long it warns before that.
// Player: hold = "hot" warns of a hard bounce after repeated contact with the centre.
// A pad fills the ring and boosts the next throw. Bumpers bounce a thrown player farther.
// On the last floor the edge closes continuously. Hearts and the throw rules stay the same.
export const PLUS = 1, MINUS = 2;
/** How big the floor is after so many rings fell. */
export const ringAt = (full: number, gone: number, M: Content["magnets"]["main"]) => full + (Math.min(full, M.smallest) - full) * Math.min(1, gone / Math.max(1, M.rings));

/** The gold arrow and the actual throw always pick the same nearest rival. */
export function magnetTarget(s: PartyState, me: string, range: number): string | undefined {
  const p = s.players.get(me);
  if (s.phase !== "playing" || !p?.alive || !p.inGame || p.shield > 0 || p.barrierCd < 1 || p.meter > 0) return;
  let target: string | undefined;
  for (const [id, q] of s.players) {
    if (!q.inGame || !q.alive || q.tag === p.tag || q.shield > 0) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d > range || !d) continue;
    range = d;
    target = id;
  }
  return target;
}

export const magnetMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "open", solids: [...s.things.values()].filter((t) => t.kind === "core" || t.kind === "bumper") }),
};

export class Magnets extends Mini {
  private get M() { return this.sim.content.magnets.main; }
  /** The public clock counts down to the last floor. The server also allows time for the duel. */
  get limit() { return "up" in this.sim ? (this.lastAt ?? this.M.time) + this.M.lastMost : this.M.time; }
  private full = 8;
  private core!: Thing;
  private bumpers: Thing[] = [];
  private pads: Thing[] = [];
  private flips = new Set<string>();
  private flung = new Map<string, { by: string; at: number; power: number; rebound: boolean }>();
  private bounced = new Map<string, number>();
  private taps = new Map<string, { at: number; count: number }>();
  private gathering = false;
  private lastAt?: number;
  private won = false;
  private get every(): number { return Math.max(1, this.M.time - this.M.shrinkFrom) / Math.max(1, this.M.rings); }

  begin(): void {
    const M = this.M, S = this.sim;
    this.full = this.s.r = S.fit(M.arena) * (S.all().length <= 4 ? M.few : 1);
    this.s.beat = 0; this.s.clock = M.shrinkFrom + this.every;
    S.add("field", { r: this.full });
    this.core = S.add("core", { r: M.coreSize, n: PLUS, v: M.coreFirst, a: M.coreWarn });
    this.furnish();
  }

  /** Start inside the bumpers, with room to approach the other colour. */
  override spot(n: number, of: number) {
    const angle = n * Math.PI * 2 / of + 0.4, r = Math.max(this.core.r + this.sim.radius, this.s.r * 0.46);
    return { x: Math.cos(angle) * r, y: Math.sin(angle) * r };
  }
  override ready(): void {
    this.sim.giveLives(5, 4, 3);
    const all = this.sim.all();
    // Crowded floors can open with a rival already in reach. Give everyone a moment to move first.
    all.forEach(([, p], i) => { p.tag = i % 2 ? MINUS : PLUS; p.barrierCd = all.length > 4 ? this.M.startCharge : 1; });
  }
  override blocks() { return [this.core, ...this.bumpers]; }

  /** Leave a gap between the starting circle and the bumpers. Never drop a new one on somebody. */
  private furnish(): void {
    const M = this.M, S = this.sim, R = this.s.r, turn = Math.PI / 2 + this.s.beat * 0.7;
    for (const t of [...this.bumpers, ...this.pads]) S.remove(t);
    this.bumpers = []; this.pads = [];
    if (this.s.beat >= M.rings - 1) return;
    const n = Math.max(0, M.bumpers - this.s.beat), k = Math.max(0, M.pads - (this.s.beat >> 1));
    for (let i = 0; i < n; i++) {
      const a = ((i + 0.5) / n) * Math.PI * 2 + turn, r = R * 0.75, x = Math.cos(a) * r, y = Math.sin(a) * r;
      const gap = M.bumperSize + S.radius + 0.1;
      if (r - Math.max(this.core.r + S.radius, R * 0.46) < gap) continue;
      if (this.s.beat && S.up().some(([, p]) => Math.hypot(p.x - x, p.y - y) < gap)) continue;
      this.bumpers.push(S.add("bumper", { x, y, r: M.bumperSize, n: i }));
    }
    for (let i = 0; i < k; i++) {
      const a = (i / k) * Math.PI * 2 + turn, r = R * 0.69;
      this.pads.push(S.add("pad", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.62, n: i, v: 0 }));
    }
  }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    p.meter = Math.max(0, p.meter - dt);
    if (pressed.a && p.meter <= 0 && p.shield <= 0 && !this.gathering) this.flips.add(id);
  }

  /** Choose every target before anybody changes colour. Two simultaneous throws can both land. */
  private flip(): void {
    if (!this.flips.size) return;
    const S = this.sim, M = this.M;
    const turns = [...this.flips].map((id) => ({ id, target: magnetTarget(this.s, id, M.kickRange) }));
    this.flips.clear();
    for (const { id, target } of turns) {
      const p = this.s.players.get(id);
      if (!p?.alive || !p.inGame || p.shield > 0) continue;
      const charge = target ? p.barrierCd : 0;
      p.tag = p.tag === PLUS ? MINUS : PLUS;
      p.meter = M.flipPause; p.barrierCd = 0;
      S.do("flip", id, p.x, p.y, charge, p.tag);
      if (!target) continue;
      const q = this.s.players.get(target)!, dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      const edge = Math.min(1, Math.hypot(q.x, q.y) / Math.max(1, this.s.r));
      const power = charge * M.kick * (1.15 - d / M.kickRange * 0.45) * (1 + M.kickEdge * edge * edge);
      S.shove(q, dx, dy, power); S.shove(p, -dx, -dy, power * M.recoil);
      const prior = this.flung.get(target);
      if (!prior || prior.at < this.s.timer || prior.power < power) this.flung.set(target, { by: id, at: this.s.timer, power, rebound: true });
      else if (prior.power === power) prior.by = "";
      S.do("sling", target, q.x, q.y, Math.atan2(dy, dx), charge);
      S.emit({ k: "hit", id: target, x: q.x, y: q.y, a: Math.atan2(dy, dx), power: 3 * charge });
    }
  }

  /** A change of colour at the centre brings people together or nudges them apart. They keep steering. */
  private pulse(all: [string, Player][]): void {
    const M = this.M, c = this.core;
    c.n = 3 - c.n; c.v = M.coreFlip;
    this.sim.do("core", "", 0, 0, 0, c.n);
    for (const [, p] of all) if (p.shield <= 0) this.sim.shove(p, p.x, p.y, p.tag === c.n ? M.blast : -M.yank);
  }
  private force(d: number, mine: number, other: number): number {
    return (mine === other ? 1 : -1) * this.M.strength * Math.max(0, 1 / Math.max(1, d) - 1 / this.M.range) * this.sim.W.push;
  }

  private field(all: [string, Player][], dt: number): void {
    const M = this.M, S = this.sim, c = this.core, now = this.s.timer;
    for (const pad of this.pads) pad.v = Math.max(0, pad.v - dt);
    for (let i = 0; i < all.length; i++) {
      const [id, p] = all[i];
      if (p.barrierCd < 1) p.barrierCd = Math.min(1, p.barrierCd + dt / M.charge);
      if (p.shield > 0) continue;
      if (p.hold && now - (this.taps.get(id)?.at ?? -9) >= M.springCool) p.hold = "";
      for (let j = i + 1; j < all.length; j++) {
        const q = all[j][1];
        if (q.shield > 0) continue;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 0.01;
        const f = this.force(d, p.tag, q.tag) * dt / d;
        p.vx += dx * f; p.vy += dy * f; q.vx -= dx * f; q.vy -= dy * f;
      }
      const d = Math.hypot(p.x, p.y) || 0.01, hit = this.flung.get(id);
      // A charged throw into the core bounces off it. Holding the stick inward cannot absorb the entire hit.
      if (d <= c.r + S.radius + 0.08 && now - (this.bounced.get(id) ?? -9) >= 0.35) {
        this.bounced.set(id, now);
        const thrown = hit?.rebound && now - hit.at < 0.45;
        const last = this.taps.get(id);
        const count = thrown ? 0 : last && now - last.at < M.springCool ? last.count + 1 : 1;
        const hard = thrown || count >= M.springLimit;
        this.taps.set(id, { at: now, count: hard ? 0 : count });
        p.hold = !hard && count >= M.springLimit - 2 ? "hot" : "";
        const soft = Math.min(M.spring, Math.max(0, this.s.r - d) * S.W.decay * 0.7);
        const power = hard ? (thrown ? hit.power : M.kick) * M.coreBounce : soft;
        if (hit) hit.rebound = false;
        S.shove(p, p.x, p.y, power);
        S.do("rebound", id, 0, 0, Math.atan2(p.y, p.x), hard ? 1 : 0);
      }
      if (this.lastAt !== undefined) continue;
      const f = this.force(d - c.r, p.tag, c.n) * M.core * dt / d;
      p.vx += p.x * f; p.vy += p.y * f;
      for (const b of this.pads) if (b.v <= 0 && Math.hypot(p.x - b.x, p.y - b.y) < b.r + 0.25) {
        b.v = M.padPause; p.meter = 0; p.barrierCd = M.padMore; S.do("pad", id, b.x, b.y, 0, b.n);
      }
      for (const b of this.bumpers) {
        const bx = p.x - b.x, by = p.y - b.y;
        if (Math.hypot(bx, by) > b.r + S.radius + 0.07 || now - (this.bounced.get(id) ?? -9) < 0.25) continue;
        this.bounced.set(id, now);
        const thrown = this.flung.get(id), far = thrown && now - thrown.at < M.credit;
        S.shove(p, bx, by, M.bumper * (far ? M.bumperMore : 1));
        S.do("bump", id, b.x, b.y, Math.atan2(by, bx), b.n + (far ? 10 : 0));
      }
    }
  }

  /** The last ring brings people in safely. No life is taken or given back. */
  private floor(all: [string, Player][], dt: number): void {
    const s = this.s, M = this.M, S = this.sim;
    if (this.lastAt !== undefined) {
      const start = ringAt(this.full, M.rings, M), end = Math.min(start, Math.max(M.lastSize, this.core.r + S.radius));
      s.clock = Math.max(0, M.lastMost - (s.timer - this.lastAt));
      s.r = end + (start - end) * s.clock / M.lastMost;
      return;
    }
    const hurry = s.clock > M.ringWarn && S.left().length <= Math.min(3, S.all().length - 1) ? M.hurry : 1;
    s.clock = Math.max(0, s.clock - dt * hurry);
    if (s.beat === M.rings - 1 && s.clock <= M.gather) {
      if (!this.gathering) {
        this.gathering = true; this.core.v = 99;
        this.taps.clear(); this.flung.clear();
        S.do("gather", "", 0, 0, 0, s.clock);
      }
      const radius = (this.core.r + ringAt(this.full, M.rings, M)) / 2;
      for (const [, p] of all) {
        const d = Math.hypot(p.x, p.y) || 1, k = Math.min(1, dt / Math.max(dt, s.clock));
        p.x += (p.x * radius / d - p.x) * k; p.y += (p.y * radius / d - p.y) * k;
        p.hold = "";
        p.vx = p.vy = p.mx = p.my = 0; p.shield = Math.max(p.shield, 0.2); p.meter = 0; p.barrierCd = 1;
      }
    }
    if (s.clock > 0) return;
    s.beat++; s.r = ringAt(this.full, s.beat, M);
    S.do("ring", "", 0, 0, 0, s.beat);
    this.furnish();
    if (s.beat === M.rings) {
      this.lastAt = s.timer; this.gathering = false; s.clock = M.lastMost;
      S.do("last", "", 0, 0);
    } else s.clock = this.every;
  }

  step(dt: number): void {
    if (this.won) return;
    const S = this.sim, M = this.M, all = S.up(), s = this.s;
    this.flip();
    this.floor(all, dt);
    if (this.gathering) return;
    if (this.lastAt === undefined && (this.core.v -= dt) <= 0) this.pulse(all);
    this.field(all, dt);
    // Resolve the whole tick. Simultaneous last falls have the same finish time and use the normal tie rules.
    for (const [id, p] of all) {
      const d = Math.hypot(p.x, p.y);
      if (d <= s.r) continue;
      if (p.shield > 0) { p.x *= (s.r - 0.3) / d; p.y *= (s.r - 0.3) / d; continue; }
      const hit = this.flung.get(id), who = hit && s.timer - hit.at < M.credit ? hit.by : "";
      this.flung.delete(id); this.taps.delete(id);
      const w = s.players.get(who);
      if (w) w.score++;
      const tag = p.tag;
      S.out(id, who, "down", Math.atan2(p.y, p.x));
      // A thrown rival comes back as the other colour, ready for a rematch.
      p.tag = p.lives && who ? 3 - tag : tag;
      if (p.lives) { p.meter = 0; p.barrierCd = 1; }
    }
  }

  override over(): boolean {
    if (!super.over()) return false;
    this.won = true;
    for (const [, p] of this.sim.left()) {
      if (!p.alive) Object.assign(p, { alive: true, x: 0, y: (this.core.r + this.s.r) / 2, z: 0, stun: 0 });
      p.vx = p.vy = p.mx = p.my = 0;
    }
    return true;
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (this.gathering) return;
    const S = this.sim, s = this.s, M = this.M, d = Math.hypot(p.x, p.y) || 1, clever = this.rng() < skill;
    const safe = s.beat < M.rings && s.clock < M.ringWarn ? ringAt(this.full, s.beat + 1, M) : s.r;
    const inside = Math.min(safe * 0.8, this.core.r + S.radius + 0.9), home = Math.max(inside, Math.min(3, safe * 0.55));
    const launch = magnetTarget(s, id, M.kickRange);
    const prey = this.sim.up().filter(([o, q]) => o !== id && q.shield <= 0)
      .sort(([, u], [, v]) => Math.hypot(u.x - p.x, u.y - p.y) - Math.hypot(v.x - p.x, v.y - p.y))[0]?.[1];
    if (clever && p.shield <= 0 && p.meter <= 0 && p.barrierCd >= 1) {
      if (launch) b.a = true;
      else if (prey && prey.tag === p.tag) {
        const far = Math.hypot(prey.x - p.x, prey.y - p.y) > M.kickRange;
        if (far || prey.barrierCd < 0.35 || this.rng() < 0.18 * (1 - skill)) b.a = true;
      }
    }
    const ahead = Math.hypot(p.x + (p.vx + p.mx) * 0.28, p.y + (p.vy + p.my) * 0.28);
    if (ahead > safe * 0.82 && ahead > home) { go(b, p, 0, 0); return; }
    if (!prey || p.hold === "hot" || launch || p.barrierCd < 0.75) {
      go(b, p, p.x / d * home, p.y / d * home, Math.min(1, Math.abs(d - home) * 0.5));
      return;
    }
    // Approach from the inside. Take the short way around the solid centre.
    const a = Math.atan2(p.y, p.x), turn = Math.atan2(prey.y, prey.x) - a;
    const angle = a + Math.max(-1, Math.min(1, Math.atan2(Math.sin(turn), Math.cos(turn))));
    const want = Math.max(inside, Math.min(home, Math.hypot(prey.x, prey.y) - 0.9));
    const x = Math.cos(angle) * want, y = Math.sin(angle) * want;
    go(b, p, x, y, Math.min(0.85, Math.hypot(x - p.x, y - p.y) * 0.65));
  }
}

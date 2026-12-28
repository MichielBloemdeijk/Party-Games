import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// state.beat = COUNTING or FLYING, state.clock = seconds left of that.
// Thing "rocket": a = where it points and flies, owner = who it can't hurt ("" = nobody), n = 1 while it flies, v = how often it still bounces off the fence, target = who is turning it. r = half its width: the giant one is bigger.
// Thing "ball": a snowball of `owner`, flying to a. v = how far it still goes.
// Player: dashCd = seconds until you have another snowball.
/** Half the width of a normal rocket. */
export const SLIM = 0.32;
export const COUNTING = 0, FLYING = 1;
export const midnightMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "rocket" && !t.n) }),
};

/** The lines a rocket is going to fly, from its place to its last bounce: x, y, x, y, ... */
export function path(t: { x: number; y: number; a: number; v: number }, r: number): number[] {
  const out = [t.x, t.y];
  let x = t.x, y = t.y, dx = Math.cos(t.a), dy = Math.sin(t.a);
  for (let i = 0; i <= t.v; i++) {
    const b = x * dx + y * dy, c = x * x + y * y - r * r, far = -b + Math.sqrt(Math.max(0, b * b - c));
    x += dx * far; y += dy * far; out.push(x, y);
    const nx = -x / r, ny = -y / r, k = 2 * (dx * nx + dy * ny);
    dx -= k * nx; dy -= k * ny;
  }
  return out;
}

/** All rockets go off at the same moment. Until then, everybody can turn them. */
export class Midnight extends Mini {
  private get M() { return this.sim.content.midnight.main; }
  get limit() { return this.M.time; }
  private wave = 0;
  /** Which way a turned rocket was hit, so that it spins on for a moment. */
  private spin = new Map<Thing, number>();

  begin(): void { this.s.r = this.sim.fit(this.M.arena) * (1 + Math.max(0, this.sim.all().length - 8) * this.M.crowd); this.s.beat = COUNTING; }
  override ready(): void { this.sim.giveLives(4, 3, 3); this.plant(); }
  private rockets(): Thing[] { return [...this.kind("rocket")].map(([, t]) => t); }
  override blocks() { return this.s.beat === COUNTING ? this.rockets() : []; }
  /** A rocket for everybody who is left, and some that nobody owns. */
  private plant(): void {
    const S = this.sim, left = S.left(), r = this.s.r, put: { x: number; y: number }[] = [];
    for (const t of this.rockets()) S.remove(t);
    this.spin.clear();
    const giant = this.wave % this.M.giantEvery === this.M.giantEvery - 1;
    if (giant) { put.push({ x: 0, y: 0 }); S.add("rocket", { x: 0, y: 0, r: SLIM * this.M.giant, owner: "", v: 0, a: this.rng() * 7 }); }
    // Everybody who is left has one, and there are never more than anybody can keep an eye on.
    const extra = giant ? 0 : Math.max(0, Math.min(this.M.mostRockets - left.length, Math.max(this.M.least - left.length, 0) + Math.floor(this.wave * this.M.more))), calm = left.length > 8 ? 0 : 1;
    for (let i = 0; i < left.length + extra; i++) {
      let best = -1, at = { x: 0, y: 0 };
      for (let k = 0; k < 14; k++) {
        const a = this.rng() * 7, d = Math.sqrt(this.rng()) * r * 0.85, x = Math.cos(a) * d, y = Math.sin(a) * d, free = Math.min(5, ...put.map((o) => Math.hypot(o.x - x, o.y - y)), ...S.up().map(([, p]) => Math.hypot(p.x - x, p.y - y) + 1));
        if (free > best) { best = free; at = { x, y }; }
      }
      put.push(at);
      // Pointing roughly across the field, so that it matters.
      S.add("rocket", { ...at, r: SLIM, owner: left[i]?.[0] ?? "", v: Math.min(this.M.mostBounces, this.M.bounces * calm + Math.floor(this.wave * this.M.moreBounces)), a: Math.atan2(-at.y, -at.x) + (this.rng() - 0.5) * 2.4 });
    }
    this.s.beat = COUNTING;
    this.s.clock = Math.max(this.M.shortest, this.M.count - this.wave * this.M.faster);
    this.wave++;
    S.do("plant", "", 0, 0, giant ? 1 : 0, this.wave);
  }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    p.hold = "";
    if (pressed.b && p.dashCd <= 0 && p.stun <= 0) this.toss(id, p);
    if (!cmd.a || this.s.beat !== COUNTING || p.stun > 0) return;
    let near: Thing | undefined, name = "", d = this.M.reach;
    for (const [tid, t] of this.kind("rocket")) { const e = Math.hypot(t.x - p.x, t.y - p.y) - t.r + SLIM; if (e < d) { d = e; near = t; name = tid; } }
    if (!near) return;
    p.hold = name; near.target = id; p.aim = Math.atan2(near.y - p.y, near.x - p.x);
    // It turns until it points away from you.
    const off = Math.atan2(Math.sin(p.aim - near.a), Math.cos(p.aim - near.a)), most = (this.M.turn * dt * SLIM) / near.r;
    near.a += Math.max(-most, Math.min(most, off));
  }

  /** Throws a snowball, and helps with aiming: it goes to whoever is closest to where you look. */
  private toss(id: string, p: Player): void {
    const M = this.M; let a = p.aim, best = 0.5;
    for (const [other, q] of this.sim.up()) {
      if (other === id) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y), t = d / M.ball, to = Math.atan2(q.y + (q.my + q.vy) * t * 0.6 - p.y, q.x + (q.mx + q.vx) * t * 0.6 - p.x), off = Math.abs(Math.atan2(Math.sin(to - p.aim), Math.cos(to - p.aim)));
      if (d < M.ballFar && off < best) { best = off; a = to; }
    }
    p.dashCd = M.ballPause; p.aim = a;
    this.sim.add("ball", { owner: id, x: p.x + Math.cos(a) * 0.6, y: p.y + Math.sin(a) * 0.6, z: 0.95, a, v: M.ballFar, r: 0.17 });
    this.sim.do("toss", id, p.x, p.y, a);
  }
  private balls(dt: number): void {
    const S = this.sim, M = this.M;
    for (const [, t] of [...this.kind("ball")]) {
      const go = M.ball * dt; t.x += Math.cos(t.a) * go; t.y += Math.sin(t.a) * go; t.v -= go; t.z = 0.95 * Math.min(1, t.v / 2);
      let hit = t.v <= 0 || Math.hypot(t.x, t.y) > this.s.r + 0.3;
      if (!hit) for (const [id, p] of S.up()) {
        if (id === t.owner || p.shield > 0 || Math.hypot(p.x - t.x, p.y - t.y) > S.radius + 0.25) continue;
        S.shove(p, Math.cos(t.a), Math.sin(t.a), M.ballPush); p.stun = Math.max(p.stun, M.ballStun); hit = true; S.do("snowed", id, t.x, t.y, t.a); break;
      }
      if (!hit && this.s.beat === COUNTING) for (const r of this.rockets()) {
        const dx = t.x - r.x, dy = t.y - r.y; if (Math.hypot(dx, dy) > r.r + 0.3) continue;
        // The side that it hits gives way.
        const side = Math.sin(t.a - r.a) * (dx * Math.cos(r.a) + dy * Math.sin(r.a) >= 0 ? 1 : -1);
        this.spin.set(r, ((side >= 0 ? 1 : -1) * M.ballTurn * SLIM) / r.r); hit = true; S.do("clonk", t.owner, t.x, t.y, t.a); break;
      }
      if (hit) { S.do("splat", t.owner, t.x, t.y, t.a); S.remove(t); }
    }
    for (const [r, left] of this.spin) { const k = Math.min(1, dt * 9), by = left * k; if (!r.n) r.a += by; if (Math.abs(left) < 0.02) this.spin.delete(r); else this.spin.set(r, left - by); }
  }

  /** A ghost turns the closest rocket a little. That is enough. */
  override haunt(id: string, p: Player): void {
    const near = this.s.beat === COUNTING ? this.rockets().map((t) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) })).filter((o) => o.d < this.M.reach * 1.5).sort((x, y) => x.d - y.d)[0] : undefined;
    if (!near) return this.sim.boo(id, p);
    near.t.a += (this.rng() < 0.5 ? -1 : 1) * (0.5 + this.rng() * 0.7);
    this.sim.do("nudge", id, near.t.x, near.t.y);
  }
  override haunting(_id: string, p: Player, b: Brain): void {
    const t = this.rockets().sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
    if (t) { go(b, p, t.x, t.y, 0.6); b.a = Math.hypot(t.x - p.x, t.y - p.y) < this.M.reach && this.rng() < 0.12; }
  }

  step(dt: number): void {
    const S = this.sim, M = this.M, s = this.s;
    s.clock -= dt;
    this.balls(dt);
    for (const t of this.rockets()) {
      if (!S.up().some(([id, p]) => id === t.target && p.hold)) t.target = "";
      if (!t.n) continue;
      t.x += Math.cos(t.a) * M.speed * dt; t.y += Math.sin(t.a) * M.speed * dt;
      for (const [id, p] of S.up()) {
        if (id === t.owner || p.shield > 0 || Math.hypot(p.x - t.x, p.y - t.y) > (M.size * t.r) / SLIM + this.sim.radius) continue;
        const w = s.players.get(t.owner); if (w) w.score++;
        S.out(id, t.owner, "up", t.a);
      }
      const d = Math.hypot(t.x, t.y);
      if (d > s.r && t.v > 0) {
        t.v--;
        const nx = -t.x / d, ny = -t.y / d, dx = Math.cos(t.a), dy = Math.sin(t.a), k = 2 * (dx * nx + dy * ny);
        t.x = -nx * s.r; t.y = -ny * s.r; t.a = Math.atan2(dy - k * ny, dx - k * nx);
        S.do("bounce", t.owner, t.x, t.y);
      } else if (d > s.r + 0.8) { S.do("bang", t.owner, t.x, t.y, t.a, t.r > SLIM * 1.3 ? 1 : 0); S.remove(t); }
    }
    if (s.beat === COUNTING && s.clock <= 0) {
      s.beat = FLYING; s.clock = M.pause;
      for (const t of this.rockets()) { t.n = 1; t.target = ""; }
      for (const [, p] of S.up()) p.hold = "";
      S.do("midnight", "", 0, 0);
    } else if (s.beat === FLYING && s.clock <= 0) this.plant();
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, s = this.s, M = this.M, lines = this.rockets().filter((t) => t.owner !== id).map((t) => ({ l: path(t, s.r), wide: M.size * (t.r / SLIM - 1) }));
    // How far a spot is from the closest line of fire.
    const clear = (x: number, y: number) => {
      let best = 9;
      for (const { l, wide } of lines) for (let i = 0; i + 3 < l.length; i += 2) {
        const ax = l[i], ay = l[i + 1], dx = l[i + 2] - ax, dy = l[i + 3] - ay, k = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
        best = Math.min(best, Math.hypot(x - ax - dx * k, y - ay - dy * k) - wide);
      }
      return best;
    };
    const careful = 0.7 + skill * 1.6;
    // A snowball for somebody who thinks that they are safe, or who is in the way.
    if (p.dashCd <= 0 && this.rng() < 0.05 + skill * 0.13) {
      const q = S.up().filter(([o, q]) => o !== id && q.shield <= 0).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).filter((o) => o.d < M.ballFar * 0.75).sort((x, y) => x.d - y.d)[0]?.q;
      if (q && (s.clock < 1.6 || this.rng() < 0.25)) { const d = Math.hypot(q.x - p.x, q.y - p.y) || 1; b.mx = ((q.x - p.x) / d) * 0.5; b.my = ((q.y - p.y) / d) * 0.5; b.b = true; return; }
    }
    if (s.beat === FLYING || s.clock < careful) {
      if (clear(p.x, p.y) > 1.35) { b.mx = b.my = 0; if (s.beat === COUNTING && this.rng() < skill) b.a = true; return; }
      let best = -9, at = { x: 0, y: 0 };
      for (let i = 0; i < 6 + skill * 12; i++) { const a = this.rng() * 7, d = 0.8 + this.rng() * 3, x = p.x + Math.cos(a) * d, y = p.y + Math.sin(a) * d; if (Math.hypot(x, y) > s.r - 0.6) continue; const v = Math.min(2, clear(x, y)) - d * 0.22; if (v > best) { best = v; at = { x, y }; } }
      go(b, p, at.x, at.y); return;
    }
    // Point one at somebody: the own one first, or else one that points at you.
    const foes = S.up().filter(([o]) => o !== id).map(([, q]) => q), prey = foes.sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[Math.floor(this.rng() ** 2 * Math.min(3, foes.length))];
    if (!b.goal || this.rng() < 0.05 || !s.things.has(b.goal)) {
      const near = [...this.kind("rocket")].map(([k, t]) => ({ k, v: Math.hypot(t.x - p.x, t.y - p.y) - (t.owner === id ? 5 : 0) + (t.target && t.target !== id ? 3 : 0) + this.rng() * 3 })).sort((x, y) => x.v - y.v)[0];
      b.goal = near?.k ?? "";
    }
    const t = s.things.get(b.goal);
    if (!t || !prey) return;
    const a = Math.atan2(prey.y - t.y, prey.x - t.x);
    go(b, p, t.x - Math.cos(a) * 1.1, t.y - Math.sin(a) * 1.1, Math.hypot(t.x - Math.cos(a) * 1.1 - p.x, t.y - Math.sin(a) * 1.1 - p.y) < 0.3 ? 0.2 : 1);
    b.a = Math.hypot(t.x - p.x, t.y - p.y) < this.M.reach && this.rng() < 0.5 + skill * 0.5;
    stayIn(b, p, s.r, 1);
  }
}

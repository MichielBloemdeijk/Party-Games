import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// state.beat = how many toasts there were, state.clock = seconds until the next one.
// Player: meter = how full your glass is, 0..1, dashCd = seconds until you can say cheers again, barrierCd = the same for pushing.
// Thing "tap": fills the glass of whoever is closest. owner = who that is. Thing "table": in the way.
export const cheersMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "table" || t.kind === "tap") }),
};

/** Whoever has the fullest glass at a toast gets most. Walking fast spills, and touching glasses makes two of them equal. */
export class Cheers extends Mini {
  private get C() { return this.sim.content.cheers.main; }
  get limit() { return this.C.first + this.C.every * (this.C.toasts - 1) + 2; }
  private things: Thing[] = [];
  private taps: Thing[] = [];
  private done = -1;

  begin(): void {
    const S = this.sim, n = S.all().length, r = (this.s.r = S.fit(this.C.arena)), turn = this.rng() * 7;
    for (let i = 0; i < 4; i++) { const a = turn + i * 1.57; this.things.push(S.add("table", { x: Math.cos(a) * r * 0.52, y: Math.sin(a) * r * 0.52, r: 0.8 })); }
    for (let i = 0; i < Math.max(1, Math.round(n / 5)); i++) this.taps.push(S.add("tap", { r: 0.55 }));
    this.things.push(...this.taps);
    this.move();
    this.s.clock = this.C.first;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * this.s.r * 0.82, y: Math.sin(a) * this.s.r * 0.82 }; }
  override ready(): void { for (const [, p] of this.sim.all()) p.meter = this.C.start; }
  /** Nobody comes back in this game, so these are only the places worth going to. */
  override blocks() { return this.taps; }
  /** Puts the taps somewhere else, far from each other and from the tables. */
  private move(): void {
    const put: Thing[] = this.things.filter((t) => t.kind === "table");
    for (const t of this.taps) {
      let best = -1, at = { x: 0, y: 0 };
      for (let i = 0; i < 24; i++) {
        const a = this.rng() * 7, r = Math.sqrt(this.rng()) * this.s.r * 0.72, x = Math.cos(a) * r, y = Math.sin(a) * r;
        const free = Math.min(...put.map((o) => Math.hypot(o.x - x, o.y - y) * (o.kind === "tap" ? 0.6 : 1)), Math.hypot(t.x - x, t.y - y));
        if (free > best) { best = free; at = { x, y }; }
      }
      t.x = at.x; t.y = at.y; t.owner = ""; put.push(t);
      this.sim.do("tap", "", t.x, t.y);
    }
  }
  private near(id: string, p: Player, reach: number): [string, Player] | undefined {
    return this.sim.up().filter(([o, q]) => o !== id && Math.hypot(q.x - p.x, q.y - p.y) < reach).sort((x, y) => Math.hypot(x[1].x - p.x, x[1].y - p.y) - Math.hypot(y[1].x - p.x, y[1].y - p.y))[0];
  }
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    const S = this.sim, C = this.C;
    p.barrierCd = Math.max(0, p.barrierCd - dt);
    if (p.stun > 0) return;
    if (pressed.a && p.dashCd <= 0) {
      const o = this.near(id, p, C.reach);
      p.dashCd = o ? C.cheersPause : 0.4;
      if (o) {
        const q = o[1], half = (p.meter + q.meter) / 2;
        p.aim = Math.atan2(q.y - p.y, q.x - p.x); q.aim = p.aim + Math.PI;
        p.meter = q.meter = half;
        S.do("cheers", id, (p.x + q.x) / 2, (p.y + q.y) / 2); S.say((p.x + q.x) / 2, (p.y + q.y) / 2, "Cheers!", true);
      }
    } else if (pressed.b && p.barrierCd <= 0) {
      p.barrierCd = C.pushPause;
      let hit = false;
      for (const [o, q] of S.up()) {
        const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
        if (o === id || d > C.reach || (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / (d || 1) < 0.2) continue;
        S.shove(q, dx, dy, C.push); q.stun = 0.25; hit = true;
        S.emit({ k: "hit", id: o, x: q.x, y: q.y, a: Math.atan2(dy, dx), power: 1.4 });
      }
      // Pushing with a glass in your hand is not free.
      p.meter = Math.max(0, p.meter - (hit ? 0.03 : 0.06));
      S.do("push", id, p.x, p.y, p.aim);
    }
  }

  step(dt: number): void {
    const S = this.sim, C = this.C, all = S.up();
    for (const [, p] of all) {
      const over = Math.max(0, Math.hypot(p.mx + p.vx, p.my + p.vy) - C.calm);
      // A glass that is nearly empty does not spill much.
      p.meter = Math.max(0, p.meter - (over * over * C.spill * (0.25 + p.meter) + C.sip) * dt);
    }
    for (const t of this.taps) {
      const first = all.map(([id, p]) => ({ id, p, d: Math.hypot(p.x - t.x, p.y - t.y) })).filter((o) => o.d < t.r + C.tapRange && o.p.stun <= 0).sort((a, b) => a.d - b.d)[0];
      t.owner = first?.id ?? "";
      if (first) first.p.meter = Math.min(1, first.p.meter + C.fill * dt);
    }
    if ((this.s.clock -= dt) > 0 || this.s.beat >= C.toasts) return;
    const last = ++this.s.beat === C.toasts;
    this.s.clock = last ? 0 : C.every;
    S.do("toast", "", 0, 0, 0, this.s.beat);
    for (const [id, p] of all) { S.give(id, Math.round(p.meter * 100) * (last ? 2 : 1)); p.meter *= 1 - C.drink; }
    if (last) this.done = this.s.timer; else this.move();
  }
  override over(): boolean { return this.done >= 0 && this.s.timer > this.done + 1.2; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const C = this.C, S = this.sim, soon = this.s.clock < 2.5, clever = this.rng() < skill, others = S.up().filter(([o]) => o !== id);
    const tap = this.taps.map((t) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) + (t.owner && t.owner !== id ? 2.5 : 0) })).sort((x, y) => x.d - y.d)[0].t, far = Math.hypot(tap.x - p.x, tap.y - p.y);
    const by = others.map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d), one = by[0];
    // Full glasses walk slowly.
    const calm = p.meter > 0.45 ? (C.calm / this.sim.W.speed) * 0.97 : 1;
    if (p.meter < 0.9 && !(soon && p.meter > 0.75)) go(b, p, tap.x, tap.y, far < tap.r + C.tapRange * 0.6 ? 0.1 : calm);
    else if (one && one.d < 3.5) { go(b, p, p.x * 2 - one.q.x, p.y * 2 - one.q.y, calm); stayIn(b, p, this.s.r); }
    if (!one || !clever) return;
    const rich = by.find((o) => o.d < 6 && o.q.meter > p.meter + 0.25);
    // Just before a toast: get to somebody with more.
    if (rich && (soon || p.meter < 0.35) && p.dashCd < 0.5) go(b, p, rich.q.x, rich.q.y);
    if (one.d < C.reach * 0.95) {
      if (one.q.meter > p.meter + 0.15 && p.dashCd <= 0) b.a = true;
      else if (p.barrierCd <= 0 && one.q.meter > 0.3 && (this.taps.some((t) => t.owner === one.o) || (one.q.meter >= p.meter && this.rng() < 0.4))) { p.stun <= 0 && go(b, p, one.q.x, one.q.y, 0.3); b.b = true; }
    }
  }
}

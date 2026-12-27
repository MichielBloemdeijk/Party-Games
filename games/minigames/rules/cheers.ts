import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// state.beat = how many toasts there were, state.clock = seconds until the next one.
// Player: meter = how full your glass is, 0..1, dashCd = seconds until you can say cheers again, barrierCd = the same for pushing.
// hold = "covered" until the toast. tag = points from the last toast, including the final double.
// Thing "tap": fills the glass of whoever is closest. owner = who that is. Thing "table": in the way.
export const cheersMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "table" || t.kind === "tap") }),
};

export const lastCall = (s: Seen, C: Entry<"cheers">) => s.clock > 0 && s.clock <= C.coverTime;
export const toastPoints = (meter: number, last: boolean, share = 1) => Math.round(100 * meter * share) * (last ? 2 : 1);

/** The preview and the clink pick the same open glass, even in a crowd. */
export function partner(s: Seen, p: Player, reach: number): Player | undefined {
  let nearest: Player | undefined;
  for (const q of s.players.values()) {
    if (q === p || !q.inGame || !q.alive || q.hold) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < reach) { nearest = q; reach = d; }
  }
  return nearest;
}

/** Cover the glass for a smaller sure payout, or keep filling and sharing. */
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
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    const S = this.sim, C = this.C;
    p.barrierCd = Math.max(0, p.barrierCd - dt);
    if (this.done >= 0 || p.hold || p.stun > 0) return;
    if (pressed.b && lastCall(this.s, C)) {
      const points = toastPoints(p.meter, this.s.beat + 1 === C.toasts, C.covered);
      if (!points) return;
      p.hold = "covered";
      S.do("cover", id, p.x, p.y, 0, points);
    } else if (pressed.a && p.dashCd <= 0) {
      const q = partner(this.s, p, C.reach);
      if (q) {
        p.dashCd = C.cheersPause;
        const half = (p.meter + q.meter) / 2;
        p.aim = Math.atan2(q.y - p.y, q.x - p.x); q.aim = p.aim + Math.PI;
        p.meter = q.meter = half;
        S.do("cheers", id, (p.x + q.x) / 2, (p.y + q.y) / 2);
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
    if (this.done >= 0) return;
    const S = this.sim, C = this.C, all = S.up();
    const open = all.filter(([, p]) => !p.hold), sip = lastCall(this.s, C) ? 0 : C.sip;
    for (const [, p] of open) {
      const over = Math.max(0, Math.hypot(p.mx + p.vx, p.my + p.vy) - C.calm);
      // A glass that is nearly empty does not spill much.
      p.meter = Math.max(0, p.meter - (over * over * C.spill * (0.25 + p.meter) + sip) * dt);
    }
    // Raising your glass to clink gives the next person a turn at the barrel.
    for (const t of this.taps) {
      let closest = t.r + C.tapRange, owner = "";
      for (const [id, p] of open) {
        if (p.stun > 0 || p.dashCd > 0) continue;
        const d = Math.hypot(p.x - t.x, p.y - t.y);
        if (d < closest) { closest = d; owner = id; }
      }
      t.owner = owner;
      const first = this.s.players.get(owner);
      if (first) first.meter = Math.min(1, first.meter + C.fill * dt);
    }
    if ((this.s.clock -= dt) > 0) return;
    const last = ++this.s.beat === C.toasts;
    this.s.clock = last ? 0 : C.every;
    S.do("toast", "", 0, 0, 0, this.s.beat);
    for (const [id, p] of all) {
      p.tag = toastPoints(p.meter, last, p.hold ? C.covered : 1);
      S.give(id, p.tag, "");
      p.hold = "";
      p.meter *= 1 - C.drink;
    }
    if (last) this.done = this.s.timer; else this.move();
  }
  override over(): boolean { return this.done >= 0 && this.s.timer > this.done + 1.2; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (p.hold || this.done >= 0) return;
    const C = this.C, S = this.sim, soon = lastCall(this.s, C), clever = this.rng() < skill, others = S.up().filter(([o, q]) => o !== id && !q.hold);
    const tap = this.taps.map((t) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) + (t.owner && t.owner !== id ? 2.5 : 0) })).sort((x, y) => x.d - y.d)[0].t, far = Math.hypot(tap.x - p.x, tap.y - p.y);
    const by = others.map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d), one = by[0];
    // Full glasses walk slowly.
    const full = p.meter > 0.45, calm = full ? (C.calm / this.sim.W.speed) * 0.97 : 1;
    if (p.meter < 0.9 && !(soon && p.meter > 0.75)) go(b, p, tap.x, tap.y, far < tap.r + C.tapRange * 0.6 ? 0.1 : calm);
    else if (one && one.d < 3.5) { go(b, p, p.x * 2 - one.q.x, p.y * 2 - one.q.y, calm); stayIn(b, p, this.s.r); }
    if (!one || !clever) return;
    const rich = by.find((o) => o.d < 6 && o.q.meter > p.meter + 0.25);
    // Just before a toast: get to somebody with more.
    if (rich && (soon || p.meter < 0.35) && p.dashCd < 0.5) go(b, p, rich.q.x, rich.q.y);
    if (one.d < C.reach * 0.95) {
      if (one.q.meter > p.meter + 0.15 && p.dashCd <= 0) b.a = true;
      else if (soon) {
        // Keep filling a low glass. Protect a full one if somebody can take more than the lid costs.
        if (full && !this.taps.some((t) => t.owner === id)) {
          b.b = by.some(({ q, d }) => d < C.reach && q.dashCd <= 0 && p.meter * C.covered > (p.meter + q.meter) / 2 && partner(this.s, q, C.reach) === p);
        }
      } else if (p.barrierCd <= 0 && one.q.meter > 0.3 && (this.taps.some((t) => t.owner === one.o) || (one.q.meter >= p.meter && this.rng() < 0.4))) { p.stun <= 0 && go(b, p, one.q.x, one.q.y, 0.3); b.b = true; }
    }
  }
}

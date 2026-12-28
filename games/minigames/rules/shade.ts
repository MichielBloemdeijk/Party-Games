import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// state.clock = the direction in which shadows fall.
// Player: meter = how hot you are, 0..1, tag = 1 in the shade, dashCd = seconds until the next push.
// Thing "cloud": a ghost that gives shade for a moment. r = size, v = seconds left.
// Thing "parasol": r = size, n = 1 when it is about to close, v = seconds until then.
export const shadeMoves: Moves = { step: walk, ground: (s) => ({ r: s.r, edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "parasol").map((t) => ({ x: t.x, y: t.y, r: 0.15 })) }) };
type Tune = Entry<"shade">;

/** How long the shadow of a person is. The sun climbs, so it gets shorter. */
export const shadowLength = (s: Pick<Seen, "timer">, S: Tune) => S.long + (S.short - S.long) * Math.min(1, s.timer / S.time);
/** The middle of the shadow of a parasol. */
export const shadowOf = (t: { x: number; y: number }, s: Pick<Seen, "clock" | "timer">, S: Tune) => { const d = shadowLength(s, S) * 0.75; return { x: t.x + Math.cos(s.clock) * d, y: t.y + Math.sin(s.clock) * d }; };

/** The sun is much too hot. Stand in the shadow of a parasol, or of somebody else. */
export class Shade extends Mini {
  private get S() { return this.sim.content.shade.main; }
  get limit() { return this.S.time; }
  private turn = 1;
  private nextTurn = 0;
  private nextClose = 0;
  private pushed = new Map<string, { by: string; at: number }>();

  begin(): void {
    const S = this.S, n = Math.max(2, Math.ceil(this.sim.all().length * S.parasols));
    this.s.r = this.sim.fit(S.arena);
    this.s.clock = this.rng() * 6.28;
    this.turn = this.rng() < 0.5 ? 1 : -1;
    this.nextTurn = 12 + this.rng() * 8;
    this.nextClose = S.closeEvery;
    for (let i = 0; i < n; i++) { const a = ((i + this.rng() * 0.4) / n) * 6.283, d = this.s.r * (0.3 + this.rng() * 0.3); this.sim.add("parasol", { x: Math.cos(a) * d, y: Math.sin(a) * d, r: S.size }); }
  }
  override ready(): void { this.sim.giveLives(4, 3, 2); }
  private parasols(): [string, Thing][] { return [...this.kind("parasol")]; }
  override blocks() { return this.parasols().map(([, t]) => ({ ...shadowOf(t, this.s, this.S), r: t.r })); }

  /** Is this spot in the shadow of something? `ahead` = seconds from now. */
  private dark(x: number, y: number, id: string, ahead = 0): boolean {
    const S = this.S, s = { timer: this.s.timer, clock: this.s.clock + ahead * S.turn * this.turn }, len = shadowLength(s, S), c = Math.cos(s.clock), n = Math.sin(s.clock);
    for (const [, t] of this.parasols()) { if (t.n && t.v < ahead) continue; const at = shadowOf(t, s, S); if (Math.hypot(x - at.x, y - at.y) < t.r) return true; }
    for (const [, t] of this.kind("cloud")) if (t.v > ahead && Math.hypot(x - t.x, y - t.y) < t.r) return true;
    for (const [o, q] of this.sim.up()) {
      if (o === id) continue;
      const dx = x - q.x, dy = y - q.y, along = dx * c + dy * n;
      if (along > 0.2 && along < len && Math.abs(dy * c - dx * n) < S.wide) return true;
    }
    return false;
  }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.a || p.dashCd > 0 || p.stun > 0) return;
    const S = this.S, sim = this.sim, c = Math.cos(p.aim), n = Math.sin(p.aim);
    p.dashCd = S.pause;
    if (p.shield <= 0) p.meter = Math.min(0.99, p.meter + S.work);
    p.vx += c * S.lunge * sim.W.push; p.vy += n * S.lunge * sim.W.push;
    let hit = false;
    for (const [o, q] of sim.up()) {
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (o === id || q.shield > 0 || d > S.reach || dx * c + dy * n < d * 0.35) continue;
      sim.shove(q, dx || 0.01, dy, S.push); q.stun = 0.3; hit = true;
      this.pushed.set(o, { by: id, at: this.s.timer });
    }
    sim.do(hit ? "push" : "miss", id, p.x, p.y, p.aim);
  }

  /** A ghost can be a cloud for a moment. For a friend, or to see them fight for it. */
  override haunt(id: string, p: Player): void { this.sim.add("cloud", { owner: id, x: p.x, y: p.y, r: this.S.size, v: this.S.cloud }); this.sim.do("cloud", id, p.x, p.y); }

  step(dt: number): void {
    const S = this.S, sim = this.sim, s = this.s, now = s.timer;
    if (now > this.nextTurn) { this.turn *= -1; this.nextTurn = now + 10 + this.rng() * 10; }
    s.clock += this.turn * S.turn * dt;
    if (now > this.nextClose) {
      this.nextClose += S.closeEvery;
      const open = this.parasols().filter(([, t]) => !t.n);
      // With many people, more than one closes, so that the last one always goes in time.
      const many = Math.max(1, Math.ceil(open.length / Math.max(1, (S.lastClose - now) / S.closeEvery + 1)));
      for (let i = 0; i < many && open.length; i++) { const [, t] = open.splice(Math.floor(this.rng() * open.length), 1)[0]; t.n = 1; t.v = 3; }
    }
    for (const [, t] of this.parasols()) if (t.n && (t.v -= dt) <= 0) { sim.do("close", "", t.x, t.y); sim.remove(t); }
    for (const [, t] of [...this.kind("cloud")]) if ((t.v -= dt) <= 0) sim.remove(t);
    const hurry = 1 + (now / S.time) * S.hotter;
    for (const [id, p] of sim.up()) {
      const cool = this.dark(p.x, p.y, id);
      p.tag = cool ? 1 : 0;
      if (p.shield > 0) continue;
      p.meter = Math.max(0, p.meter + (cool ? -dt / S.cool : (dt / S.heat) * hurry));
      if (p.meter < 1) continue;
      p.meter = 0.25;
      const by = this.pushed.get(id), who = by && now - by.at < 3 ? by.by : "", w = s.players.get(who);
      if (w) w.score++;
      sim.out(id, who, "poof");
    }
  }
  override rank(id: string, p: Player): number[] { return [this.sim.outAt(id), p.lives, 1 - p.meter]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.S, sim = this.sim, see = 0.25 + skill * 0.5, here = this.dark(p.x, p.y, id), soon = this.dark(p.x, p.y, id, see), foes = sim.up().filter(([o, q]) => o !== id && q.shield <= 0);
    if (!here || !soon || this.rng() < 0.08) {
      // The best dark spot around. Somebody may already be there.
      let best = -99, at = { x: p.x, y: p.y };
      const look = (x: number, y: number) => {
        if (Math.hypot(x, y) > this.s.r - 0.5) return;
        const v = (this.dark(x, y, id, see) ? 6 : 0) - Math.hypot(x - p.x, y - p.y) * (1 - p.meter * 0.4) - foes.filter(([, q]) => Math.hypot(q.x - x, q.y - y) < 0.8).length * 1.5 + this.rng() * (1.5 - skill);
        if (v > best) { best = v; at = { x, y }; }
      };
      look(p.x, p.y);
      const behind = shadowLength(this.s, S) * 0.55;
      for (const [, q] of foes) if (this.rng() < 0.4 + skill * 0.6) look(q.x + Math.cos(this.s.clock) * behind, q.y + Math.sin(this.s.clock) * behind);
      for (const o of this.blocks()) { const a = this.rng() * 6.283, d = this.rng() * o.r * 0.8; look(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d); }
      for (let i = 0; i < 4 + skill * 6; i++) { const a = this.rng() * 6.283, d = this.rng() * 2.5; look(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); }
      b.gx = at.x; b.gy = at.y;
    }
    if (Math.hypot(b.gx - p.x, b.gy - p.y) > 0.2) go(b, p, b.gx, b.gy);
    stayIn(b, p, this.s.r, 0.6);
    // Push whoever stands nicely in the shade, but not the one whose shadow you need.
    if (p.dashCd > 0) return;
    const c = Math.cos(this.s.clock), n = Math.sin(this.s.clock);
    const near = foes.filter(([, q]) => { const dx = p.x - q.x, dy = p.y - q.y; return q.tag && Math.hypot(dx, dy) < S.reach * 0.9 && !(here && dx * c + dy * n > 0.3 && Math.abs(dy * c - dx * n) < S.wide); }).sort((x, y) => y[1].meter - x[1].meter)[0];
    if (near && p.meter < 0.25 + skill * 0.2 && this.rng() < 0.08 + skill * 0.25) { b.mx = (near[1].x - p.x) * 0.5; b.my = (near[1].y - p.y) * 0.5; b.a = true; }
  }
}

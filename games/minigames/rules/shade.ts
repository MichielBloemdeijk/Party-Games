import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// state.clock = the direction in which shadows fall. The sun stays over the sea, so that is always more or less towards the camera.
// state.beat = what the sun does: CALM, WARN before it jumps, JUMP while it does.
// Player: meter = how hot you are, 0..1, tag = 1 in the shade, dashCd = seconds until the next push.
// Thing "parasol": r = size, n = 1 when it is about to blow away, v = seconds until then.
// Thing "cloud": x and y are its shadow. r = size, v = seconds left, n = 1 when it drifts over by itself, and 0 when a ghost brought it.
// Thing "ice": an ice cream. z = how high it still is, n = 1 on the sand, v = seconds until it lands, and then until it is melted.
export const CALM = 0, WARN = 1, JUMP = 2;
export const shadeMoves: Moves = { step: walk, ground: (s) => ({ r: s.r, edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "parasol").map((t) => ({ x: t.x, y: t.y, r: 0.15 })) }) };
type Tune = Entry<"shade">;
type Spot = { x: number; y: number };

/** The range of directions of a shadow, and how much higher the cloth of a parasol is than a person. */
export const EAST = 0.5, WEST = Math.PI - 0.5, HIGH = 1.36;
/** How long the shadow of a person is. The sun climbs, so it gets shorter. The picture makes its light from the same number, so what you see is what counts. */
export const shadowLength = (s: Pick<Seen, "timer">, S: Tune) => S.long + (S.short - S.long) * Math.min(1, s.timer / S.time);
/** The sun goes mad in the last seconds, and when only two are left. */
export function mad(s: Pick<Seen, "timer" | "players">, S: Tune): boolean {
  if (S.time - s.timer < S.noon) return true;
  let many = 0, up = 0; for (const p of s.players.values()) if (p.inGame) { many++; if (p.alive) up++; }
  return many > 2 && up <= 2;
}
/** The middle of the shadow of a parasol: as wide as the cloth, and further away when the sun is low. */
export const shadowOf = (t: Spot, clock: number, long: number): Spot => ({ x: t.x + Math.cos(clock) * long * HIGH, y: t.y + Math.sin(clock) * long * HIGH });
/** How wide a head is, compared to the body below it. */
export const HEAD = 1.25;
/** Is something at `dx, dy` from somebody's feet inside of their shadow? It is a body with a round head at the end. */
export function behind(dx: number, dy: number, clock: number, long: number, wide: number): boolean {
  const c = Math.cos(clock), n = Math.sin(clock), along = dx * c + dy * n, off = Math.abs(dy * c - dx * n), head = wide * HEAD;
  return (along > 0.15 && along < long - head && off < wide) || Math.hypot(along - long + head, off) < head;
}
/** A cloud is a big ball with a smaller one on each side. */
export const LUMPS = [[0, 1], [-0.95, 0.66], [0.95, 0.66]] as const;
const under = (t: Thing, x: number, y: number) => LUMPS.some(([o, r]) => Math.hypot(x - t.x - o * t.r, y - t.y) < t.r * r);

/** The sun is much too hot. Stand in the shadow of a parasol, or of somebody else. */
export class Shade extends Mini {
  private get S() { return this.sim.content.shade.main; }
  get limit() { return this.S.time; }
  private drift = 1;
  /** When the sun gets ready to jump, and what it is doing now. */
  private nextJump = 0; private wait = 0; private from = 0; private to = 0;
  private nextClose = 0;
  private nextIce = 0;
  private clouds: number[] = [];
  private pushed = new Map<string, { by: string; at: number }>();

  begin(): void {
    const S = this.S, n = Math.max(2, Math.ceil(this.sim.all().length * S.parasols));
    this.s.r = this.sim.fit(S.arena);
    const left = this.rng() < 0.5;
    this.s.clock = left ? EAST + 0.25 : WEST - 0.25;
    this.s.beat = CALM;
    this.drift = left ? 1 : -1;
    this.nextJump = S.jumpEvery * 0.8;
    this.nextClose = S.closeEvery;
    this.nextIce = S.iceFirst;
    this.clouds = [S.time * 0.36, S.time * 0.68];
    // They stand a little away from where their shadows fall, so that those are in the middle.
    const off = shadowOf({ x: 0, y: 0 }, this.s.clock, S.long);
    for (let i = 0; i < n; i++) {
      const a = ((i + this.rng() * 0.4) / n) * 6.283, d = this.s.r * (0.3 + this.rng() * 0.22), x = Math.cos(a) * d * 1.15, y = Math.sin(a) * d - off.y * 0.7, k = Math.min(1, (this.s.r - 1) / Math.hypot(x, y));
      this.sim.add("parasol", { x: x * k, y: y * k, r: S.size });
    }
  }
  override ready(): void { this.sim.giveLives(4, 3, 2); }
  private parasols(): Thing[] { return [...this.kind("parasol")].map(([, t]) => t); }
  private get long(): number { return shadowLength(this.s, this.S) * this.sim.W.size; }
  override blocks() { return this.parasols().map((t) => ({ ...shadowOf(t, this.s.clock, shadowLength(this.s, this.S)), r: t.r })); }

  /** Where shadows will fall, `ahead` seconds from now. */
  private aim(ahead: number): number {
    const s = this.s, S = this.S;
    if (s.beat === CALM) return s.clock + this.drift * S.turn * ahead;
    if (s.beat === WARN) return ahead < this.wait ? s.clock : this.swing((ahead - this.wait) / S.jumpTime);
    return this.swing(1 - (this.wait - ahead) / S.jumpTime);
  }
  /** Slow, fast, slow. */
  private swing(u: number): number { const k = Math.max(0, Math.min(1, u)); return this.from + (this.to - this.from) * k * k * (3 - 2 * k); }

  /** Is this spot in the shadow of something? `ahead` = seconds from now. */
  private dark(x: number, y: number, id: string, ahead = 0): boolean {
    const S = this.S, clock = ahead ? this.aim(ahead) : this.s.clock, top = shadowLength(this.s, S), long = this.long, wide = S.wide * this.sim.W.size;
    for (const t of this.s.things.values()) {
      if (t.kind === "parasol") { if (t.n && t.v < ahead) continue; const at = shadowOf(t, clock, top); if (Math.hypot(x - at.x, y - at.y) < t.r) return true; }
      else if (t.kind === "cloud" && t.v > ahead && under(t, x, y)) return true;
    }
    for (const [o, q] of this.sim.up()) if (o !== id && behind(x - q.x, y - q.y, clock, long, wide)) return true;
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
  override haunt(id: string, p: Player): void { this.sim.add("cloud", { owner: id, x: p.x, y: p.y, r: this.S.size * 0.8, v: this.S.cloud }); this.sim.do("cloud", id, p.x, p.y); }

  /** The sun drifts, gets ready, and jumps to the other side. All shadows swing along. */
  private sun(dt: number): void {
    const S = this.S, s = this.s, now = s.timer;
    if (s.beat === CALM) {
      s.clock += this.drift * S.turn * dt;
      // It stays on its own side until it jumps.
      const side = s.clock - (EAST + WEST) / 2; if (Math.abs(side) > (WEST - EAST) / 2 - 0.1) this.drift = -Math.sign(side); else if (Math.abs(side) < 0.4) this.drift = Math.sign(side) || 1;
      if (mad(s, S)) this.nextJump = Math.min(this.nextJump, now + S.madEvery);
      if (now < this.nextJump || S.time - now < S.jumpWarn + S.jumpTime) return;
      const right = s.clock < (EAST + WEST) / 2, most = right ? WEST - s.clock : s.clock - EAST;
      this.from = s.clock; this.to = s.clock + (right ? 1 : -1) * most * (0.75 + this.rng() * 0.25);
      s.beat = WARN; this.wait = S.jumpWarn;
      this.sim.do("warn", "", 0, 0, this.to);
    } else if ((this.wait -= dt) > 0) { if (s.beat === JUMP) s.clock = this.aim(0); }
    else if (s.beat === WARN) { s.beat = JUMP; this.wait = S.jumpTime; this.sim.do("jump", "", 0, 0, this.to); }
    else {
      s.beat = CALM; s.clock = this.to; this.drift = this.to > (EAST + WEST) / 2 ? -1 : 1;
      // More and more often, and in the last seconds all the time.
      const late = now / S.time; this.nextJump = now + (mad(s, S) ? S.madEvery : S.jumpEvery * (1 - 0.5 * late) * (0.85 + this.rng() * 0.3));
    }
  }
  private parasolsGo(dt: number): void {
    const S = this.S, now = this.s.timer;
    if (now > this.nextClose) {
      this.nextClose += S.closeEvery;
      const open = this.parasols().filter((t) => !t.n);
      // With many people, more than one goes, so that the last one is always gone in time.
      const many = Math.max(1, Math.ceil(open.length / Math.max(1, (S.lastClose - now) / S.closeEvery + 1)));
      for (let i = 0; i < many && open.length; i++) { const [t] = open.splice(Math.floor(this.rng() * open.length), 1); t.n = 1; t.v = 3; }
    }
    for (const t of this.parasols()) if (t.n && (t.v -= dt) <= 0) { this.sim.do("close", "", t.x, t.y, this.s.clock); this.sim.remove(t); }
  }
  private ice(dt: number): void {
    const S = this.S, sim = this.sim, s = this.s, now = s.timer;
    if (now > this.nextIce && S.time - now > 6) {
      this.nextIce = now + S.iceEvery * (0.85 + this.rng() * 0.3);
      for (let n = 0; n < Math.ceil(sim.up().length / 7); n++) {
        // Out in the sun, and rather close to whoever needs it most.
        const hot = sim.up().sort((a, b) => b[1].meter - a[1].meter)[0]?.[1];
        let best = -99, at = { x: 0, y: 0 };
        for (let i = 0; i < 10; i++) {
          const a = this.rng() * 6.283, d = Math.sqrt(this.rng()) * s.r * 0.8, x = Math.cos(a) * d, y = Math.sin(a) * d, near = Math.min(...sim.up().map(([, p]) => Math.hypot(p.x - x, p.y - y)), ...[...this.kind("ice")].map(([, t]) => Math.hypot(t.x - x, t.y - y)));
          const v = Math.min(3, near) * 2 - (this.dark(x, y, "") ? 3 : 0) - (hot ? Math.hypot(hot.x - x, hot.y - y) * 0.35 : 0);
          if (v > best) { best = v; at = { x, y }; }
        }
        sim.add("ice", { ...at, z: 9, r: 0.5, v: S.iceFall }); sim.do("ice", "", at.x, at.y);
      }
    }
    for (const [, t] of [...this.kind("ice")]) {
      t.v -= dt;
      if (!t.n) { t.z = Math.max(0, (t.v / S.iceFall) * 9); if (t.v <= 0) { t.n = 1; t.z = 0; t.v = S.iceMelt; sim.do("land", "", t.x, t.y); } continue; }
      const [id, p] = sim.up().filter(([, q]) => Math.hypot(q.x - t.x, q.y - t.y) < S.iceReach * sim.W.size).sort((a, b) => Math.hypot(a[1].x - t.x, a[1].y - t.y) - Math.hypot(b[1].x - t.x, b[1].y - t.y))[0] ?? [];
      if (id && p) { p.meter = Math.max(0, p.meter - S.iceCool); sim.do("lick", id, t.x, t.y); sim.remove(t); }
      else if (t.v <= 0) sim.remove(t);
    }
  }
  private sky(dt: number): void {
    const S = this.S, s = this.s;
    if (this.clouds.length && s.timer > this.clouds[0]) {
      this.clouds.shift();
      const side = this.rng() < 0.5 ? -1 : 1, far = s.r + S.bigCloud * 2;
      this.sim.add("cloud", { x: side * far, y: (this.rng() - 0.5) * s.r * 0.9, r: S.bigCloud, n: 1, a: side < 0 ? 0 : Math.PI, v: (far * 2) / S.cloudSpeed });
      this.sim.do("big", "", side * far, 0);
    }
    for (const [, t] of [...this.kind("cloud")]) { if (t.n) t.x += Math.cos(t.a) * S.cloudSpeed * dt; if ((t.v -= dt) <= 0) this.sim.remove(t); }
  }

  step(dt: number): void {
    const S = this.S, sim = this.sim, s = this.s, now = s.timer;
    this.sun(dt); this.parasolsGo(dt); this.ice(dt); this.sky(dt);
    const hurry = 1 + (now / S.time) * S.hotter + (mad(s, S) ? S.noonHeat : 0);
    for (const [id, p] of sim.up()) {
      const cool = this.dark(p.x, p.y, id);
      p.tag = cool ? 1 : 0;
      if (p.shield > 0) continue;
      // Pushing is hard work: until you have your breath back, the shade does not help.
      p.meter = Math.max(0, p.meter + (cool ? (p.dashCd > 0 ? 0 : -dt / S.cool) : (dt / S.heat) * hurry));
      if (p.meter < 1) continue;
      p.meter = 0.1;
      const by = this.pushed.get(id), who = by && now - by.at < 3 ? by.by : "", w = s.players.get(who);
      if (w) w.score++;
      sim.out(id, who, "poof");
    }
  }
  override rank(id: string, p: Player): number[] { return [this.sim.outAt(id), p.lives, 1 - p.meter]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.S, sim = this.sim, s = this.s, see = 0.25 + skill * 0.5, foes = sim.up().filter(([o, q]) => o !== id && q.shield <= 0);
    // A clever one sees the sun getting ready, and already runs to where the shade will be.
    const ahead = s.beat === WARN && this.rng() < skill ? this.wait + S.jumpTime * 0.8 : see, here = this.dark(p.x, p.y, id), soon = this.dark(p.x, p.y, id, ahead);
    const ice = [...this.kind("ice")].map(([, t]) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) })).filter(({ t, d }) => t.n ? t.v > d / 5.4 : t.v < 1 + skill).sort((x, y) => x.d - y.d)[0];
    const others = ice ? foes.filter(([, q]) => Math.hypot(q.x - ice.t.x, q.y - ice.t.y) < ice.d - 0.6).length : 0;
    if (ice && p.meter > 0.2 && p.meter * 11 > ice.d + others * 2) { go(b, p, ice.t.x, ice.t.y, ice.d < 0.3 ? 0 : 1); b.gx = ice.t.x; b.gy = ice.t.y; }
    else if (!here || !soon || this.rng() < 0.08) {
      // The best dark spot around. Somebody may already be there.
      let best = -99, at = { x: p.x, y: p.y };
      const clock = this.aim(ahead), look = (x: number, y: number) => {
        if (Math.hypot(x, y) > s.r - 0.5) return;
        const v = (this.dark(x, y, id, ahead) ? 6 : 0) - Math.hypot(x - p.x, y - p.y) * (1 - p.meter * 0.4) - foes.filter(([, q]) => Math.hypot(q.x - x, q.y - y) < 0.8).length * 1.5 + this.rng() * (1.5 - skill);
        if (v > best) { best = v; at = { x, y }; }
      };
      look(p.x, p.y);
      const back = this.long * 0.55;
      for (const [, q] of foes) if (this.rng() < 0.4 + skill * 0.6) look(q.x + Math.cos(clock) * back, q.y + Math.sin(clock) * back);
      for (const t of this.parasols()) { const o = shadowOf(t, clock, shadowLength(s, S)), a = this.rng() * 6.283, d = this.rng() * t.r * 0.8; look(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d); }
      for (const [, t] of this.kind("cloud")) look(t.x + Math.cos(t.a) * (t.n ? 1.5 : 0) + (this.rng() - 0.5) * t.r, t.y + (this.rng() - 0.5) * t.r);
      for (let i = 0; i < 4 + skill * 6; i++) { const a = this.rng() * 6.283, d = this.rng() * 2.5; look(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); }
      b.gx = at.x; b.gy = at.y;
    }
    if (Math.hypot(b.gx - p.x, b.gy - p.y) > 0.2) go(b, p, b.gx, b.gy);
    stayIn(b, p, s.r, 0.6);
    // Push whoever stands nicely in the shade, but not the one whose shadow you need.
    if (p.dashCd > 0) return;
    const near = foes.filter(([, q]) => q.tag && Math.hypot(p.x - q.x, p.y - q.y) < S.reach * 0.9 && !(here && behind(p.x - q.x, p.y - q.y, s.clock, this.long, S.wide))).sort((x, y) => y[1].meter - x[1].meter)[0];
    if (near && p.meter < 0.25 + skill * 0.25 && this.rng() < 0.08 + skill * 0.25) { b.mx = (near[1].x - p.x) * 0.5; b.my = (near[1].y - p.y) * 0.5; b.a = true; }
  }
}

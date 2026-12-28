import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import type { Moves, Seen } from "./mini.ts";
import { Revenge } from "./revenge.ts";

// state.clock = the direction in which shadows fall. The sun stays over the sea, so that is always more or less towards the camera.
// state.beat = what the sun does: CALM, WARN before it jumps, JUMP while it does.
// Player: meter = how hot you are, 0..1, tag = 1 in the shade and 2 in the water, dashCd = seconds until the next push.
// Thing "parasol": r = size, n = STANDS, SHAKES when the wind is about to take it, or FLIES. v = seconds until it is loose, or down again. x and y are where it lands.
//   WALKS = a crab has it on its back. Then v is how long it still waits, and a where it walks.
// Thing "cloud": x and y are its shadow. r = size, v = seconds left, n = 1.
// Thing "ice": an ice cream. z = how high it still is, n = 1 on the sand, v = seconds until it lands, and then until it is melted.
// Thing "wave": y = how far the water is, r = how far it will come, n = COMES, IN or OUT, v = seconds left of that.
// Thing "lens": the burning glass of a ghost. r = size of the hot spot, v = seconds left.
export const CALM = 0, WARN = 1, JUMP = 2;
export const STANDS = 0, SHAKES = 1, FLIES = 2, WALKS = 3;
export const COMES = 0, IN = 1, OUT = 2;
export const shadeMoves: Moves = { step: walk, ground: (s) => ({ r: s.r, edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "parasol" && t.n !== FLIES && t.n !== WALKS).map((t) => ({ x: t.x, y: t.y, r: 0.15 })) }) };
type Tune = Entry<"shade">;
type Spot = { x: number; y: number };

/** The range of directions of a shadow, and how much higher the cloth of a parasol is than a person. */
export const EAST = 0.5, WEST = Math.PI - 0.5, HIGH = 1.36;
/** Where the shade of a parasol may be: always this far from the middle, so that nobody can wait there for all of them. */
const EMPTY = 1.1;
/**
 * How long the shadow of a person is. The sun climbs, so it gets shorter, and at the very end it stands right above: then there is hardly any shade left.
 * The picture makes its light from the same number, so what you see is what counts.
 */
export function shadowLength(s: Pick<Seen, "timer">, S: Tune): number {
  const top = Math.max(0, Math.min(1, (s.timer - S.time + S.zenith) / 2.5));
  return (S.long + (S.short - S.long) * Math.min(1, s.timer / S.time)) * (1 - top) + Math.min(S.short, S.least) * top;
}
/** The sun goes mad in the last seconds, and when only two are left. */
export function mad(s: Pick<Seen, "timer" | "players">, S: Tune): boolean {
  if (S.time - s.timer < S.noon) return true;
  let many = 0, up = 0; for (const p of s.players.values()) if (p.inGame) { many++; if (p.lives > 0) up++; }
  return many > 2 && up <= 2;
}
/** How far the tide is in, 0..1. The sea and the rope come closer in the last seconds. */
export function tide(s: Pick<Seen, "timer">, S: Tune): number { return Math.max(0, Math.min(1, (s.timer - S.time + S.tide) / Math.max(0.1, S.tide - S.zenith))); }
/** How much hotter the last seconds make it, more and more, so that nobody is still standing there when the time is up. */
const oven = (s: Pick<Seen, "timer">, S: Tune) => Math.max(0, s.timer - S.time + S.zenith) * S.oven;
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

/** The same reach, facing and counter window for the push and its mark on the sand. */
export function pushAt(p: Spot & { aim: number }, q: Player, S: Tune): "miss" | "push" | "counter" {
  const x = q.x - p.x, y = q.y - p.y, d = Math.hypot(x, y);
  if (!q.alive || !q.inGame || q.shield > 0 || d > S.reach || x * Math.cos(p.aim) + y * Math.sin(p.aim) < d * 0.35) return "miss";
  return q.dashCd > 0 && q.dashCd > S.pause - S.open ? "counter" : "push";
}

/** The sun is much too hot. Stand in the shadow of a parasol, or of somebody else. */
export class Shade extends Revenge {
  private get S() { return this.sim.content.shade.main; }
  get limit() { return this.S.time; }
  private drift = 1;
  /** When the sun gets ready to jump, and what it is doing now. */
  private nextJump = 0; private wait = 0; private from = 0; private to = 0;
  private nextGust = 0; private nextIce = 0; private first = 0; private full = 0; private crabGo = { x: 0, y: 0 };
  private clouds: number[] = []; private waves: number[] = [];
  /** Who was pushed, by whom, and when it is time to see where they ended up. */
  private pushed = new Map<string, { by: string; at: number; hard: boolean }>();
  /** Until when the shade does not help somebody. */
  private scorched = new Map<string, number>();

  begin(): void {
    const S = this.S; this.first = Math.max(2, Math.ceil(this.sim.all().length * S.parasols));
    this.s.r = this.full = this.sim.fit(S.arena);
    const left = this.rng() < 0.5;
    this.s.clock = left ? EAST + 0.25 : WEST - 0.25;
    this.s.beat = CALM;
    this.drift = left ? 1 : -1;
    this.nextJump = S.jumpFirst; this.nextGust = S.gustFirst; this.nextIce = S.iceFirst;
    this.clouds = [S.time * 0.5, S.time * 0.8]; this.waves = [S.time * S.waveAt, S.time * (S.waveAt + 0.38)];
    for (let i = 0; i < this.first; i++) this.sim.add("parasol", { ...this.free(), r: S.size });
  }
  override ready(): void { this.sim.giveLives(4, 3, 2); }
  private parasols(): Thing[] { return [...this.kind("parasol")].map(([, t]) => t); }
  private get long(): number { return shadowLength(this.s, this.S) * this.sim.W.size; }
  override blocks() { return this.parasols().filter((t) => t.n !== FLIES).map((t) => ({ ...shadowOf(t, this.s.clock, shadowLength(this.s, this.S)), r: t.r })); }
  /** A place for a parasol: its shade falls away from the middle, whichever side the sun is on, inside of the rope and not over that of another one. */
  private free(skip?: Thing): Spot {
    const S = this.S, R = this.s.r, long = shadowLength(this.s, S), sides = [EAST + 0.2, WEST - 0.2], others = this.parasols().filter((t) => t !== skip); let best = -1e9, at = { x: 0, y: 0 };
    for (let i = 0; i < 40; i++) {
      const a = this.rng() * 6.283, d = Math.sqrt(this.rng()) * (R - 0.8), p = { x: Math.cos(a) * d, y: Math.sin(a) * d }; let v = this.rng() * 1.5 - (d < 1.5 ? 2 : 0);
      for (const c of sides) {
        const o = shadowOf(p, c, long), far = Math.hypot(o.x, o.y); v -= Math.max(0, S.size + EMPTY - far) * 9 + Math.max(0, far - R + 0.9) * 7;
        for (const t of others) { const q = shadowOf(t, c, long); v -= Math.max(0, S.size * 2 + 0.6 - Math.hypot(q.x - o.x, q.y - o.y)) * 2; }
      }
      for (const t of others) v -= Math.max(0, 2.2 - Math.hypot(t.x - p.x, t.y - p.y)) * 2;
      // Not where it just was: then nobody has to run.
      if (skip) v -= Math.max(0, R * 0.7 - Math.hypot(skip.x - p.x, skip.y - p.y)) * 1.2;
      if (v > best) { best = v; at = p; }
    }
    return at;
  }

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
      if (t.kind === "parasol") { if (t.n === STANDS || t.n === WALKS || (t.n === SHAKES ? t.v > ahead : ahead >= t.v)) { const at = shadowOf(t, clock, top); if (Math.hypot(x - at.x, y - at.y) < t.r) return true; } }
      else if (t.kind === "cloud" && t.v > ahead && under(t, x, y)) return true;
    }
    for (const [o, q] of this.sim.up()) if (o !== id && behind(x - q.x, y - q.y, clock, long, wide)) return true;
    return false;
  }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.a || p.dashCd > 0 || p.stun > 0) return;
    const S = this.S, sim = this.sim, c = Math.cos(p.aim), n = Math.sin(p.aim);
    p.dashCd = S.pause;
    p.vx += c * S.lunge * sim.W.push; p.vy += n * S.lunge * sim.W.push;
    let hit = false, counter = false;
    for (const [o, q] of sim.up()) {
      if (o === id) continue;
      const hitType = pushAt(p, q, S);
      if (hitType === "miss") continue;
      const dx = q.x - p.x, dy = q.y - p.y, open = hitType === "counter";
      counter ||= open;
      sim.shove(q, dx || 0.01, dy, S.push * (open ? S.counter : 1)); q.stun = open ? 0.55 : 0.3; hit = true;
      this.pushed.set(o, { by: id, at: this.s.timer + (open ? 0.2 : 0), hard: open }); this.mark(o, id);
    }
    if (p.shield <= 0) p.meter = Math.min(0.99, p.meter + S.work);
    // Push nobody, and you fall flat on your face in the hot sand.
    if (!hit) { p.stun = S.stumble; p.vx += c * S.lunge * 0.6 * sim.W.push; p.vy += n * S.lunge * 0.6 * sim.W.push; }
    if (counter) { p.meter = Math.max(0, p.meter - S.work * 2); sim.say(p.x, p.y, "Counter!", true, id); }
    sim.do(counter ? "counter" : hit ? "push" : "miss", id, p.x, p.y, p.aim);
  }
  /** Whoever was pushed out of the shade burns their feet, and that is a relief for whoever did it. */
  private land(): void {
    const S = this.S, now = this.s.timer;
    for (const [id, { by, at, hard }] of this.pushed) {
      if (now - at < 0.4) continue;
      this.pushed.delete(id); const q = this.s.players.get(id), p = this.s.players.get(by);
      if (!q?.alive || q.shield > 0 || q.tag || !p) continue;
      const burn = S.scorch * (hard ? 1.6 : 1); q.meter = Math.min(1.5, q.meter + burn); this.scorched.set(id, now + 1); if (p.alive) p.meter = Math.max(0, p.meter - burn);
      this.sim.do("scorch", id, q.x, q.y);
    }
  }

  /** A ghost has a burning glass. The spot follows the ghost, so whoever stands still gets very hot. */
  override haunt(id: string, p: Player): void {
    const S = this.S; p.barrierCd = S.lens + 1.6;
    this.sim.add("lens", { owner: id, x: p.x, y: p.y, r: S.lensSize, v: S.lens }); this.sim.do("lens", id, p.x, p.y);
  }
  override haunting(id: string, p: Player, b: Brain): void {
    const on = [...this.kind("lens")].some(([, t]) => t.owner === id), near = this.sim.up().filter(([, q]) => q.shield <= 0).map(([, q]) => ({ q, v: Math.hypot(q.x - p.x, q.y - p.y) - q.meter * 5 })).sort((x, y) => x.v - y.v)[0]?.q;
    if (near) { const d = Math.hypot(near.x - p.x, near.y - p.y); go(b, p, near.x + near.mx * 0.3, near.y + near.my * 0.3, Math.min(1, d)); b.a = !on && d < 0.8 && this.rng() < 0.4; }
  }
  private lenses(dt: number): void {
    const S = this.S;
    for (const [, t] of [...this.kind("lens")]) {
      const p = this.s.players.get(t.owner); if ((t.v -= dt) <= 0 || !p?.ghost) { this.sim.remove(t); continue; }
      const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), k = Math.min(1, (S.lensSpeed * dt) / (d || 1)); t.x += dx * k; t.y += dy * k;
      for (const [o, q] of this.sim.up()) if (q.shield <= 0 && Math.hypot(q.x - t.x, q.y - t.y) < t.r + 0.25) { q.meter = Math.min(1, q.meter + dt / S.lensHeat); this.scorched.set(o, this.s.timer + 0.2); this.mark(o, t.owner); }
    }
  }

  /** The sun drifts, gets ready, and jumps to the other side. All shadows swing along. */
  private sun(dt: number): void {
    const S = this.S, s = this.s, now = s.timer;
    if (s.beat === CALM) {
      s.clock += this.drift * S.turn * dt;
      // It stays on its own side until it jumps.
      const side = s.clock - (EAST + WEST) / 2; if (Math.abs(side) > (WEST - EAST) / 2 - 0.1) this.drift = -Math.sign(side); else if (Math.abs(side) < 0.4) this.drift = Math.sign(side) || 1;
      if (mad(s, S)) this.nextJump = Math.min(this.nextJump, now + S.madEvery);
      if (now < this.nextJump || S.time - now < S.zenith + S.jumpWarn * 0.6 + S.jumpTime) return;
      const right = s.clock < (EAST + WEST) / 2, most = right ? WEST - s.clock : s.clock - EAST;
      this.from = s.clock; this.to = s.clock + (right ? 1 : -1) * most * (0.75 + this.rng() * 0.25);
      s.beat = WARN; this.wait = S.jumpWarn * (mad(s, S) ? 0.6 : 1);
      this.sim.do("warn", "", 0, 0, this.to);
    } else if ((this.wait -= dt) > 0) { if (s.beat === JUMP) s.clock = this.aim(0); }
    else if (s.beat === WARN) { s.beat = JUMP; this.wait = S.jumpTime; this.sim.do("jump", "", 0, 0, this.to); }
    else {
      s.beat = CALM; s.clock = this.to; this.drift = this.to > (EAST + WEST) / 2 ? -1 : 1;
      // More and more often, and in the last seconds all the time.
      const late = Math.min(1, now / (S.time - S.noon)); this.nextJump = now + (mad(s, S) ? S.madEvery : (S.jumpEvery + (S.jumpLate - S.jumpEvery) * late) * (0.85 + this.rng() * 0.3) - S.jumpWarn - S.jumpTime);
    }
  }
  /** The wind takes parasols. Most of them land somewhere else, but every time there are fewer. */
  private wind(dt: number): void {
    const S = this.S, now = this.s.timer, all = this.parasols().filter((t) => t.n !== WALKS);
    if (now > this.nextGust) {
      const some = all.filter((t) => t.n === STANDS); this.nextGust = now + S.gustEvery * (0.85 + this.rng() * 0.3);
      for (let i = 0; i < Math.max(1, Math.round(some.length / 3)) && some.length; i++) this.loose(some.splice(Math.floor(this.rng() * some.length), 1)[0], S.shake);
    }
    let many = all.length; const most = Math.ceil(this.first * Math.max(0, 1 - now / S.lastParasol) - 0.01);
    for (const t of all) {
      if (t.n === STANDS || (t.v -= dt) > 0) continue;
      if (t.n === FLIES) { t.n = STANDS; t.v = 0; this.sim.do("plant", "", t.x, t.y); }
      else if (many > most) { many--; this.sim.do("close", "", t.x, t.y, this.s.clock); this.sim.remove(t); }
      else { this.sim.do("lift", "", t.x, t.y, this.s.clock); const to = this.free(t); t.x = to.x; t.y = to.y; t.n = FLIES; t.v = S.fly; }
    }
    // Later on the wind has no time for so many.
    if (many > most) { const t = all.find((o) => o.n === STANDS); if (t && !all.some((o) => o.n === SHAKES)) this.loose(t, S.shake); }
  }
  /** The last seconds: the sea and the rope come closer, and a crab walks off with the only shade that is left. */
  private flood(dt: number): void {
    const S = this.S, s = this.s, sim = this.sim, now = s.timer, was = s.r, k = tide(s, S);
    s.r = this.full * (1 - (1 - S.small) * k);
    if (s.r < was) {
      if (was === this.full) sim.do("tide", "", 0, 0);
      for (const t of this.parasols()) if (t.n === STANDS && Math.hypot(t.x, t.y) > s.r - 0.2) this.loose(t, 0.6);
      for (const [, t] of [...this.kind("ice")]) if (Math.hypot(t.x, t.y) > s.r - 0.2) { if (t.n) sim.remove(t); else { const d = (s.r - 1) / Math.hypot(t.x, t.y); t.x *= d; t.y *= d; } }
    }
    let crab = this.parasols().find((t) => t.n === WALKS);
    if (!crab && S.time - now < S.noon) {
      const a = this.rng() < 0.5 ? 0 : Math.PI; crab = sim.add("parasol", { x: Math.cos(a) * (s.r - 0.6), y: -1, r: S.size * 0.92, n: WALKS, v: 0, a }); this.crabGo = { x: 0, y: -s.r * 0.25 };
      sim.do("crab", "", crab.x, crab.y);
    }
    if (!crab) return;
    const g = this.crabGo, dx = g.x - crab.x, dy = g.y - crab.y, d = Math.hypot(dx, dy), out = Math.hypot(crab.x, crab.y) > s.r - 0.5;
    if ((crab.v -= dt) > 0 && !out) return;
    crab.v = 0;
    if (d > 0.1) { const v = Math.min(d, S.crab * dt); crab.x += (dx / d) * v; crab.y += (dy / d) * v; crab.a = Math.atan2(dy, dx); return; }
    // It rests a moment, and then goes to where its shade is far from where it is now. Both stay inside of the rope.
    crab.v = S.crabRest * (0.7 + this.rng() * 0.6); const long = shadowLength(s, S); let best = -9;
    for (let i = 0; i < 12; i++) {
      const a = this.rng() * 6.283, r = Math.sqrt(this.rng()) * (s.r - 0.8), x = Math.cos(a) * r, y = Math.sin(a) * r, at = shadowOf({ x, y }, s.clock, long), v = Math.min(4, Math.hypot(x - crab.x, y - crab.y)) - Math.max(0, Math.hypot(at.x, at.y) - s.r + 0.8) * 4 + this.rng();
      if (v > best) { best = v; this.crabGo = { x, y }; }
    }
  }
  private loose(t: Thing, seconds: number): void { if (t.n === STANDS) { t.n = SHAKES; t.v = seconds; } }
  private ice(dt: number): void {
    const S = this.S, sim = this.sim, s = this.s, now = s.timer;
    if (now > this.nextIce && S.time - now > 6) {
      this.nextIce = now + S.iceEvery * (0.85 + this.rng() * 0.3);
      for (let n = 0; n < Math.ceil(sim.up().length / 7); n++) {
        // Out in the sun, and rather close to whoever needs it most.
        const hot = sim.up().sort((a, b) => b[1].meter - a[1].meter)[0]?.[1];
        let best = -99, at = { x: 0, y: 0 };
        for (let i = 0; i < 12; i++) {
          const a = this.rng() * 6.283, d = (0.4 + 0.5 * this.rng()) * s.r, x = Math.cos(a) * d, y = Math.sin(a) * d, near = Math.min(...sim.up().map(([, p]) => Math.hypot(p.x - x, p.y - y)), ...[...this.kind("ice")].map(([, t]) => Math.hypot(t.x - x, t.y - y)));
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
  /** A big cloud, along the side and never over the middle. */
  private sky(dt: number): void {
    const S = this.S, s = this.s;
    if (this.clouds.length && s.timer > this.clouds[0]) {
      this.clouds.shift();
      const side = this.rng() < 0.5 ? -1 : 1, far = s.r + S.bigCloud * 2;
      this.sim.add("cloud", { x: side * far, y: (this.rng() < 0.5 ? -1 : 1) * Math.max(S.bigCloud + 0.6, s.r * (0.45 + this.rng() * 0.2)), r: S.bigCloud, n: 1, a: side < 0 ? 0 : Math.PI, v: (far * 2) / S.cloudSpeed });
      this.sim.do("big", "", side * far, 0);
    }
    for (const [, t] of [...this.kind("cloud")]) { if (t.n) t.x += Math.cos(t.a) * S.cloudSpeed * dt; if ((t.v -= dt) <= 0) this.sim.remove(t); }
  }
  /** Once in a while the sea comes all the way up. It cools everybody it reaches, throws them over, and takes the parasols along. */
  private sea(dt: number): void {
    const S = this.S, s = this.s, sim = this.sim, home = -s.r - 1.2;
    if (this.waves.length && s.timer > this.waves[0]) { this.waves.shift(); sim.add("wave", { y: home, r: s.r * S.waveFar, n: COMES, v: S.waveWarn }); sim.do("swell", "", 0, home); }
    for (const [, t] of [...this.kind("wave")]) {
      const was = t.y; t.v -= dt;
      if (t.n === COMES) { if (t.v <= 0) { t.n = IN; t.v = S.waveIn; sim.do("wave", "", 0, home); } continue; }
      const u = Math.max(0, t.v / (t.n === IN ? S.waveIn : S.waveOut)); t.y = home + (t.r - home) * (t.n === IN ? 1 - u * u : u * u * (3 - 2 * u));
      if (t.n === IN) {
        for (const [, p] of sim.up()) if (p.y > was - 0.2 && p.y <= t.y) { p.vy += S.wavePush * sim.W.push; p.stun = Math.max(p.stun, 0.3); p.meter = Math.max(0, p.meter - S.splash); sim.do("splash", "", p.x, p.y); }
        for (const o of this.parasols()) if (o.y > was && o.y <= t.y) this.loose(o, 0.35);
        for (const [, o] of [...this.kind("ice")]) if (o.n && o.y <= t.y) sim.remove(o);
      }
      for (const [, p] of sim.up()) if (p.y < t.y) { p.tag = 2; p.meter = Math.max(0, p.meter - dt / S.waveCool); if (t.n === OUT) p.vy -= S.waveDrag * sim.W.push * dt; }
      if (t.v <= 0) { if (t.n === IN) { t.n = OUT; t.v = S.waveOut; } else sim.remove(t); }
    }
  }

  step(dt: number): void {
    const S = this.S, sim = this.sim, s = this.s, now = s.timer;
    this.flood(dt); this.sun(dt); this.wind(dt); this.ice(dt); this.sky(dt); this.lenses(dt);
    // At the very end the shade hardly helps any more, and then not at all.
    const wild = mad(s, S), fire = oven(s, S), relief = wild ? S.noonCool - fire * 0.12 : 1, hurry = 1 + Math.min(1, now / S.time) * S.hotter + (wild ? S.noonHeat : 0) + fire;
    for (const [id, p] of sim.up()) {
      const cool = this.dark(p.x, p.y, id);
      p.tag = cool ? 1 : 0;
      if (p.shield > 0) continue;
      // Pushing is hard work: until you have your breath back, the shade does not help. Nor does it with burned feet.
      p.meter = Math.max(0, p.meter + (cool ? (p.dashCd > 0 || (this.scorched.get(id) ?? 0) > now ? 0 : (-dt / S.cool) * relief) : (dt / S.heat) * hurry));
    }
    this.sea(dt); this.land();
    // One at a time, whoever is hottest first. So the last two never burn in the same moment.
    // When the hottest are exactly tied, each has the same chance, regardless of join order.
    let worst = "", most = 1, tied = 0;
    for (const [id, p] of sim.up()) {
      if (p.shield > 0 || p.meter < most) continue;
      if (p.meter > most || !tied) { most = p.meter; worst = id; tied = 1; }
      else if (this.rng() < 1 / ++tied) worst = id;
    }
    const p = this.s.players.get(worst); if (p) { p.meter = 0.1; this.scorched.delete(worst); this.lose(worst, this.culprit(worst, 5), "poof"); }
  }
  override rank(id: string, p: Player): number[] { return [p.lives > 0 ? Infinity : this.sim.outAt(id), p.lives, 1 - p.meter]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.S, sim = this.sim, s = this.s, see = 0.25 + skill * 0.5, foes = sim.up().filter(([o, q]) => o !== id && q.shield <= 0);
    const wave = [...this.kind("wave")][0]?.[1], wet = !!wave && wave.n !== OUT, lens = [...this.kind("lens")].find(([, t]) => Math.hypot(t.x - p.x, t.y - p.y) < t.r + 1.2)?.[1];
    // A clever one sees the sun getting ready, and already runs to where the shade will be.
    const ahead = s.beat === WARN && this.rng() < skill ? this.wait + S.jumpTime * 0.8 : see, here = this.dark(p.x, p.y, id), soon = this.dark(p.x, p.y, id, ahead);
    const ice = [...this.kind("ice")].map(([, t]) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) })).filter(({ t, d }) => t.n ? t.v > d / 5.4 : t.v < 1 + skill).sort((x, y) => x.d - y.d)[0];
    const others = ice ? foes.filter(([, q]) => Math.hypot(q.x - ice.t.x, q.y - ice.t.y) < ice.d - 0.6).length : 0;
    if (lens && this.rng() < 0.3 + skill) { go(b, p, lens.x, lens.y, -1); return void stayIn(b, p, s.r, 1.2); }
    if (wet && p.meter > 0.15 && this.rng() < 0.35 + skill) { go(b, p, p.x * 0.9, Math.min(p.y, wave.r - 1.2), p.y < wave.r - 1.4 ? 0.1 : 1); b.gx = p.x; b.gy = p.y; }
    else if (ice && p.meter > 0.2 && p.meter * 11 > ice.d + others * 2) { go(b, p, ice.t.x, ice.t.y, ice.d < 0.3 ? 0 : 1); b.gx = ice.t.x; b.gy = ice.t.y; }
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
      for (const t of this.parasols()) { if (t.n === FLIES && t.v > 0.4 + skill) continue; const o = shadowOf(t, clock, shadowLength(s, S)), a = this.rng() * 6.283, d = this.rng() * t.r * 0.8; look(o.x + Math.cos(a) * d, o.y + Math.sin(a) * d); }
      for (const [, t] of this.kind("cloud")) look(t.x + Math.cos(t.a) * (t.n ? 1.5 : 0) + (this.rng() - 0.5) * t.r, t.y + (this.rng() - 0.5) * t.r);
      for (let i = 0; i < 4 + skill * 6; i++) { const a = this.rng() * 6.283, d = this.rng() * 2.5; look(p.x + Math.cos(a) * d, p.y + Math.sin(a) * d); }
      b.gx = at.x; b.gy = at.y;
    }
    if (!wet && Math.hypot(b.gx - p.x, b.gy - p.y) > 0.2) go(b, p, b.gx, b.gy);
    stayIn(b, p, s.r, 0.6);
    // Push whoever stands nicely in the shade out of it, but not the one whose shadow you need.
    if (p.dashCd > 0) return;
    const near = foes.map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) || 0.01 })).filter(({ q, d }) => d < S.reach * 0.9 && !(here && behind(p.x - q.x, p.y - q.y, s.clock, this.long, S.wide)))
      .filter(({ q, d }) => this.rng() > skill || !this.dark(q.x + ((q.x - p.x) / d) * 2.4, q.y + ((q.y - p.y) / d) * 2.4, "")).sort((x, y) => y.q.meter - x.q.meter)[0];
    // A clever one waits until somebody is off balance.
    const open = near && near.q.dashCd > S.pause - S.open + 0.15;
    if (near && this.rng() < 0.12 + skill * 0.3 + near.q.meter * 0.2 + (open ? skill * 0.4 : 0)) { b.mx = (near.q.x - p.x) / near.d * 0.6; b.my = (near.q.y - p.y) / near.d * 0.6; b.a = true; }
  }
}

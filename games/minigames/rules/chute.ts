import type { Brain } from "../bots.ts";
import { float, stick, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, shuffled, type Moves, type Seen } from "./mini.ts";

// x and y are over the land, z is height.
// state.clock = seconds in this jump, state.beat = the number of this jump, from 0. kindOf() tells which kind it is, state.r = how far you can steer away from the middle.
// Player: tag = WAITING, FALLING, HOLDING somebody, OPEN, LANDED or CRASHED, hold = who you hold, meter = seconds you can still hold on, or under a parachute until you can cut it loose, dashCd = seconds until you can grab again,
// pace = how fast an open parachute comes down, vz = how fast you fall.
// Thing "target": where to land, r = size, z = how high the plane flies in this jump, n = CLOTH, CART (it drives), GOLD or SMALL (hard to hit, and worth the most). Thing "ring": points for whoever goes through first, n = 1 until then.
// Thing "goose": better not hit one, a = direction. Thing "balloon": you bounce off it, r = size.
export const WAITING = 0, FALLING = 1, HOLDING = 2, OPEN = 3, LANDED = 4, CRASHED = 5;
export const CLEAR = 0, WIND = 1, CLOUDS = 2, FAST = 3;
export const CLOTH = 0, CART = 1, GOLD = 2, SMALL = 3;
/** Seconds that somebody who came down needs to get to a spot of their own. */
export const HOP = 0.45;
export const kindOf = (beat: number) => beat % 4;
/** How hard it blows, in metres a second to the side. It comes and goes. */
export const windOf = (s: Pick<Seen, "beat" | "clock">, power: number) => (kindOf(s.beat) === WIND ? power * (0.55 + 0.45 * Math.sin(s.clock * 1.1)) * (Math.floor(s.beat / 4) % 2 ? -1 : 1) : 0);

/** Still too close to the plane to open? */
export const tooSoon = (C: Entry<"chute">, clock: number): boolean => clock < C.wait + C.clear;
/** Whoever opened too early can cut the parachute loose and fall again, as long as there is height for another one. */
export const canCut = (C: Entry<"chute">, p: Pick<Player, "tag" | "z" | "meter">, beat: number): boolean => p.tag === OPEN && p.meter <= 0 && p.z > openingHeight(C, beat) + C.spare;

/** How far a parachute falls while slowing from full speed to a safe landing.
 * Use the same height for the closing circle, the bots and the last possible full score. */
export function openingHeight(C: Entry<"chute">, beat: number): number {
  const fall = C.fall * (kindOf(beat) === FAST ? C.fast : 1);
  if (fall <= C.hard || C.glide >= C.hard) return C.brakeRoom;
  const seconds = Math.log((fall - C.glide) / (C.hard - C.glide)) / C.brake;
  return Math.max(C.brakeRoom, C.glide * seconds + (fall - C.hard) / C.brake);
}

const tune = { fall: 16, brake: 2.4, glide: 3.2, side: 7, wind: 0 };
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  p.stun = Math.max(0, p.stun - dt); p.dashCd = Math.max(0, p.dashCd - dt);
  if (G.frozen || p.tag === WAITING || p.tag >= LANDED || p.tag === HOLDING) return;
  const s = stick(cmd), open = p.tag === OPEN, to = open ? tune.glide * p.pace : tune.fall, free = p.stun <= 0 ? 1 : 0;
  // A parachute needs a moment to slow you down. That is why too late is too late.
  p.vz += (to - p.vz) * (1 - Math.exp(-(open ? tune.brake : 1.6) * dt));
  p.z = Math.max(0, p.z - p.vz * dt);
  const speed = tune.side * (open ? 0.62 : 1) * (G.world.speed / 5.4) * free, k = 1 - Math.exp(-(open ? 3.2 : 4.2) * dt);
  p.mx += (s.x * speed - p.mx) * k; p.my += (s.y * speed - p.my) * k;
  const fade = Math.exp(-2.2 * dt); p.vx *= fade; p.vy *= fade;
  p.x += (p.mx + p.vx + tune.wind * (open ? 1.3 : 1)) * dt; p.y += (p.my + p.vy) * dt;
  const d = Math.hypot(p.x, p.y); if (d > G.r) { p.x *= G.r / d; p.y *= G.r / d; }
  if (s.far > 0.2 && free) p.aim = Math.atan2(s.y, s.x);
};
export const chuteMoves: Moves = {
  step,
  ground(s, c) {
    const C = c.chute.main;
    Object.assign(tune, { fall: C.fall * (kindOf(s.beat) === FAST ? C.fast : 1), brake: C.brake, glide: C.glide, side: C.side, wind: windOf(s, C.wind) });
    return { r: s.r, edge: "open" };
  },
};

/** Open your parachute as late as you dare, and land on the target. You can't while somebody holds you. */
export class Chute extends Mini {
  private get C() { return this.sim.content.chute.main; }
  readonly limit = 92;
  private jump = 0;
  /** Which jump starts from low down. */
  private low = 0;
  private ended = 0;
  /** How high everybody opened, in this jump. */
  private opened = new Map<string, number>();
  /** Who was held by whom, and until when that counts. */
  private held = new Map<string, { by: string; at: number }>();
  private target!: Thing;
  private around = { x: 0, y: 0, a: 0 };
  /** Who stands on the wagon. */
  private riders = new Set<string>();
  /** A small one far from the other. Not in the first jump. */
  private small: Thing | null = null;
  /** Nobody ends up inside somebody else: from where they came down to the nearest free spot. */
  private hops = new Map<string, { x: number; y: number; tx: number; ty: number; t: number }>();
  /** Who already shouted while they were held. */
  private shouted = new Set<string>();
  /** One bounce each, so steering back onto the balloon cannot hold up the jump. */
  private bounced = new Set<string>();
  private flock: { t: Thing; dx: number; dy: number }[] = [];
  private flight = { x: 0, y: 0, a: 0, at: 0 };

  begin(): void { this.low = 1 + Math.floor(this.rng() * 3); this.s.r = 15 + Math.max(0, this.sim.all().length - 6) * 0.7; this.s.beat = 0; this.s.clock = 0; this.target = this.sim.add("target", { r: this.C.target }); }
  /** In rows of four in the back of the plane. */
  override spot(n: number, of: number) { const row = Math.floor(n / 4), here = Math.min(4, of - row * 4); return { x: ((n % 4) - (here - 1) / 2) * 1.45, y: -row * 1.35 + 0.6, aim: Math.PI / 2 }; }
  override ready(): void { this.line(); }
  /** Everybody back in the plane. */
  private line(): void {
    const S = this.sim, C = this.C, all = S.all(), order = shuffled(all.keys(), this.rng), r = this.s.r, kind = kindOf(this.jump), last = this.last();
    // Not always from the same height, so that counting does not help.
    const high = Math.round(C.high * (this.jump === this.low ? C.low : this.jump ? 0.86 + this.rng() * 0.26 : 1));
    this.opened.clear(); this.held.clear(); this.riders.clear(); this.hops.clear(); this.shouted.clear(); this.bounced.clear(); this.ended = 0; this.s.clock = 0;
    all.forEach(([, p], i) => { const at = this.spot(order[i], all.length); Object.assign(p, { x: at.x, y: at.y, z: high, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, tag: WAITING, hold: "", pace: 1, dashCd: 1, aim: Math.PI / 2 }); });
    for (const k of ["ring", "goose", "balloon"]) for (const [, t] of [...this.kind(k)]) S.remove(t);
    this.flock = [];
    // The target is somewhere else every time, and later on it drives.
    const a = this.rng() * 6.283, d = r * (0.3 + this.rng() * 0.35);
    this.around = { x: Math.cos(a) * d, y: Math.sin(a) * d, a: this.rng() * 6 };
    Object.assign(this.target, { z: high, n: last ? GOLD : kind === FAST || kind === WIND ? CART : CLOTH, r: C.target * (last ? 0.8 : 1), x: this.around.x, y: this.around.y }); this.steer(0);
    if (this.small) S.remove(this.small); this.small = this.jump ? S.add("target", { n: SMALL, z: high, r: C.tiny, x: -Math.cos(a + 0.5) * r * 0.72, y: -Math.sin(a + 0.5) * r * 0.72 }) : null;
    // Rings, always fewer than there are people.
    const each = Math.max(1, Math.min(3, Math.round(all.length / 3)));
    for (const [i, h] of [0.76, 0.55, 0.36].entries()) for (let k = 0; k < each; k++) { const b = a + 1.5 + i * 2 + (k / each) * 6.283, e = r * (0.25 + this.rng() * 0.4); S.add("ring", { x: Math.cos(b) * e, y: Math.sin(b) * e, z: high * h + (this.rng() - 0.5) * 5, r: C.ring, n: 1, a: this.rng() * 6 }); }
    if (this.jump % 2 === 0) {
      const h = high * (0.44 + this.rng() * 0.05), b = this.rng() * 6.283; this.flight = { x: 0, y: (this.rng() - 0.5) * 5, a: b, at: C.wait + 0.4 + (high - h) / (C.fall * (kind === FAST ? C.fast : 1)) };
      for (let i = 0; i < 7; i++) { const row = Math.ceil(i / 2), side = i % 2 ? 1 : -1; this.flock.push({ t: S.add("goose", { x: 99, y: 99, z: h + this.rng() * 0.6, r: 0.8, a: b }), dx: -row * 1.7, dy: side * row * 1.7 }); }
    } else { const b = this.rng() * 6.283, e = r * (0.2 + this.rng() * 0.45); S.add("balloon", { x: Math.cos(b) * e, y: Math.sin(b) * e, z: high * (0.42 + this.rng() * 0.22), r: C.balloon, a: b, n: Math.floor(this.rng() * 4) }); }
  }
  private steer(dt: number): void {
    const t = this.target; if (t.n !== CART) return;
    this.around.a += dt * 0.42; const R = 4.6, x = t.x, y = t.y; t.x = this.around.x * 0.6 + Math.cos(this.around.a) * R; t.y = this.around.y * 0.6 + Math.sin(this.around.a) * R; t.a = this.around.a + Math.PI / 2;
    // Whoever landed on it rides along, and whoever it meets has to hop on.
    const cx = t.x + Math.cos(t.a) * (t.r + 1.6), cy = t.y + Math.sin(t.a) * (t.r + 1.6);
    for (const [id, p] of this.sim.up()) if (p.tag >= LANDED && !this.riders.has(id) && p.z <= 0 && (Math.hypot(p.x - t.x, p.y - t.y) < t.r + 0.45 || Math.hypot(p.x - cx, p.y - cy) < 1.3)) { this.riders.add(id); this.settle(id, p); this.sim.do("aboard", id, p.x, p.y); }
    for (const id of this.riders) { const p = this.s.players.get(id); if (p && p.tag >= LANDED) { p.x += t.x - x; p.y += t.y - y; const h = this.hops.get(id); if (h) { h.x += t.x - x; h.tx += t.x - x; h.y += t.y - y; h.ty += t.y - y; } } }
  }
  /** Whoever is down looks for room: around where they came down, and never on somebody else. */
  private settle(id: string, p: Player): void {
    const T = this.target, aboard = this.riders.has(id), others = this.sim.up().filter(([o, q]) => o !== id && q.tag >= LANDED).map(([o, q]) => { const h = this.hops.get(o); return h ? { x: h.tx, y: h.ty } : q; });
    // Crashing onto somebody bowls them over.
    if (p.tag === CRASHED) for (const [o, q] of this.sim.up()) if (o !== id && q.tag === LANDED && Math.hypot(q.x - p.x, q.y - p.y) < 1) this.sim.do("bowl", o, q.x, q.y, Math.atan2(q.y - p.y, q.x - p.x));
    let room = this.C.room; const free = (x: number, y: number) => others.every((q) => Math.hypot(q.x - x, q.y - y) >= room) && (p.tag !== CRASHED || Math.hypot(x - T.x, y - T.y) > T.r * 0.36 + 0.75) && (aboard ? Math.hypot(x - T.x, y - T.y) < T.r - 0.35 : Math.hypot(x, y) < this.s.r);
    // Somebody who is taken along starts to look on the wagon itself.
    const D = Math.hypot(p.x - T.x, p.y - T.y) || 1, k = aboard ? Math.min(1, (T.r - 0.5) / D) : 1, x0 = T.x + (p.x - T.x) * k, y0 = T.y + (p.y - T.y) * k, from = this.rng() * 6;
    let x = x0, y = y0; for (let i = 1; i < 640 && !free(x, y); i++) { if (i === 320) room *= 0.66; const d = 0.24 * Math.sqrt((i % 320) * 2.2), a = from + i * 2.4; x = x0 + Math.cos(a) * d; y = y0 + Math.sin(a) * d; }
    this.hops.set(id, { x: p.x, y: p.y, tx: x, ty: y, t: 0 });
  }
  private hop(dt: number): void {
    for (const [id, h] of this.hops) { const p = this.s.players.get(id); if (!p) continue; h.t = Math.min(1, h.t + dt / HOP); const k = h.t * h.t * (3 - 2 * h.t); p.x = h.x + (h.tx - h.x) * k; p.y = h.y + (h.ty - h.y) * k; if (h.t >= 1) this.hops.delete(id); }
  }
  /** After the last jump: everybody in a row in front of the target, for the photo. */
  private photo(): void {
    const all = this.sim.up().sort((a, b) => b[1].score - a[1].score), each = all.length > 7 ? Math.ceil(all.length / 2) : all.length, y = Math.min(this.s.r - 3, this.target.y + this.target.r + 1.4), x = Math.max(-9, Math.min(9, this.target.x)); this.hops.clear();
    all.forEach(([, p], i) => { const row = Math.floor(i / each), n = i % each, side = n % 2 ? 1 : -1; p.x = x + side * Math.ceil(n / 2) * 1.5 + (row ? 0.75 : 0); p.y = y - row * 1.7; p.z = 0; p.aim = Math.PI / 2; if (p.tag !== CRASHED || !i) p.tag = LANDED; });
  }
  private last(): boolean { return this.jump === this.C.jumps - 1; }
  private holder(id: string): [string, Player] | undefined { return this.sim.up().find(([, q]) => q.tag === HOLDING && q.hold === id); }
  private free(id: string, p: Player): void { if (p.tag === HOLDING) { p.tag = FALLING; this.held.set(p.hold, { by: id, at: this.s.timer }); } p.hold = ""; p.dashCd = this.C.grabPause; }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (p.tag === HOLDING && (!cmd.b || pressed.a)) this.free(id, p);
    if (pressed.a && (p.tag === FALLING || p.tag === OPEN)) {
      const by = this.holder(id);
      if (by) { by[1].meter -= this.C.shake; if (!this.shouted.has(id)) { this.shouted.add(id); this.sim.say(p.x, p.y, "Let go of me!", false, id); } this.sim.do("stuck", id, p.x, p.y); }
      else if (canCut(this.C, p, this.s.beat)) { p.tag = FALLING; this.opened.delete(id); this.sim.do("cut", id, p.x, p.y, 0, p.z); }
      else if (p.tag === FALLING && p.stun <= 0 && !tooSoon(this.C, this.s.clock)) { p.tag = OPEN; p.meter = this.C.loose; this.opened.set(id, p.z); this.sim.do("open", id, p.x, p.y, 0, p.z); }
    } else if (pressed.b && p.tag === FALLING && p.dashCd <= 0 && p.stun <= 0 && !this.holder(id)) {
      const near = this.sim.up().filter(([o, q]) => o !== id && (q.tag === FALLING || q.tag === OPEN) && !this.holder(o) && q.hold !== id).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) })).sort((a, b) => a.d - b.d)[0];
      if (!near || near.d > this.C.reach) { p.dashCd = 0.35; return; }
      p.tag = HOLDING; p.hold = near.o; p.meter = this.C.holdTime; this.shouted.delete(near.o);
      this.sim.do("grab", id, p.x, p.y);
    }
  }
  /** What it is worth to open at this height. */
  worth(z: number): number { return Math.max(1, Math.round(this.C.late * Math.exp(-Math.max(0, z - openingHeight(this.C, this.s.beat)) / this.C.steep))) * (this.last() ? 2 : 1); }

  step(dt: number): void {
    const S = this.sim, C = this.C, all = S.up(), s = this.s, before = s.clock;
    s.clock += dt; this.steer(dt); this.hop(dt);
    if ((before === 0 || before < C.wait) && s.clock >= C.wait) { for (const [, p] of all) if (p.tag === WAITING) p.tag = FALLING; S.do("jump", "", 0, 0, 0, this.jump + 1); }
    const t = s.clock - this.flight.at, F = this.flight, c = Math.cos(F.a), n = Math.sin(F.a);
    for (const g of this.flock) { const far = t * C.goose + g.dx; g.t.x = c * far - n * (g.dy + F.y); g.t.y = n * far + c * (g.dy + F.y); }
    for (const [id, p] of all) {
      if (p.tag === HOLDING) {
        const q = s.players.get(p.hold);
        p.meter -= dt;
        if (!q?.alive || q.tag === LANDED || q.tag === CRASHED || p.meter <= 0) this.free(id, p);
        // By one leg: lower, and a bit behind. That is why it is called that.
        else { const k = Math.min(1, dt * 14); p.x += (q.x + 0.35 - p.x) * k; p.y += (q.y + 0.75 - p.y) * k; p.z += (q.z - 1.25 - p.z) * k; p.z = Math.max(0, p.z); p.vz = q.vz; }
      }
      // Two under one parachute come down too fast.
      p.pace = p.tag === OPEN && this.holder(id) ? C.heavy : 1; if (p.tag === OPEN) p.meter = Math.max(0, p.meter - dt);
      if (p.tag === FALLING || p.tag === OPEN) this.meet(id, p);
      if (p.z > 0.02 || p.tag === WAITING || p.tag >= LANDED) continue;
      const hard = p.vz > C.hard;
      p.z = 0; p.vz = 0; p.mx = p.my = 0; p.vx = p.vy = 0;
      if (hard) {
        const by = this.held.get(id), q = by && s.timer - by.at < 2.2 ? s.players.get(by.by) : undefined;
        p.tag = CRASHED; p.hold = ""; S.do("crash", id, p.x, p.y);
        this.ride(id, p); this.settle(id, p);
        if (q && q.tag !== CRASHED) S.give(by!.by, C.mean * (this.last() ? 2 : 1), "");
      } else { p.tag = LANDED; p.hold = ""; S.do("land", id, p.x, p.y); this.score(id, p); this.settle(id, p); }
    }
    this.rings(all);
    // Parachutes are wide and bounce off each other, and people who fall keep an arm's length between them. Except for whoever holds on to a leg.
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ia, a] = all[i], [ib, b] = all[j]; if (a.tag === WAITING || b.tag === WAITING || a.tag >= LANDED || b.tag >= LANDED || a.z < 0.4 || b.z < 0.4 || a.hold === ib || b.hold === ia) continue;
      const both = a.tag === OPEN && b.tag === OPEN; if (Math.abs(a.z - b.z) > (both ? 2.6 : 1.7)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, k = ((both ? C.wide : C.arm) - d) * C.springy * dt; if (k <= 0) continue; a.vx -= (dx / d) * k; a.vy -= (dy / d) * k; b.vx += (dx / d) * k; b.vy += (dy / d) * k;
    }
    // As soon as nobody falls anymore, it does not matter how long the others hang there.
    const busy = all.some(([, p]) => p.tag === FALLING || p.tag === HOLDING || p.tag === WAITING || (p.tag === OPEN && p.z < C.brakeRoom * 2.4));
    if (!busy && s.clock > C.wait && (this.ended += dt) > C.after) {
      for (const [id, p] of all) if (p.tag === OPEN) { p.tag = LANDED; this.score(id, p); }
      if (++this.jump < C.jumps) { s.beat = this.jump; this.line(); } else this.photo();
    }
  }
  /** On the first tick through a ring, the jumper closest to its centre wins. */
  private rings(all: [string, Player][]): void {
    for (const [, t] of this.kind("ring")) {
      if (!t.n) continue;
      let winner = "", best = Infinity, tied = 0;
      for (const [id, p] of all) {
        if ((p.tag !== FALLING && p.tag !== OPEN) || Math.abs(p.z - t.z) >= 0.9) continue;
        const dx = p.x - t.x, dy = p.y - t.y, d2 = dx * dx + dy * dy;
        if (d2 >= t.r * t.r || d2 > best) continue;
        if (d2 < best) { best = d2; winner = id; tied = 1; }
        else if (this.rng() < 1 / ++tied) winner = id;
      }
      if (!winner) continue;
      t.n = 0;
      this.sim.give(winner, this.C.ringWorth * (this.last() ? 2 : 1), "Ring!");
      this.sim.do("ring", winner, t.x, t.y, 0, t.z);
    }
  }
  /** Geese and the balloon. */
  private meet(id: string, p: Player): void {
    const S = this.sim, C = this.C;
    for (const [, t] of this.s.things) {
      if (t.kind !== "goose" && t.kind !== "balloon") continue;
      const dx = p.x - t.x, dy = p.y - t.y, dz = p.z - t.z, d2 = dx * dx + dy * dy;
      if (t.kind === "goose") { if (p.stun <= 0 && Math.abs(dz) < 1.1 && d2 < 1.3) { p.stun = C.dizzy; p.vx += Math.cos(t.a) * 7; p.vy += Math.sin(t.a) * 7; const by = this.holder(id); if (by) this.free(by[0], by[1]); S.do("goose", id, p.x, p.y, t.a, p.z); } }
      else if (p.vz > 0 && dz > 0 && d2 + dz * dz < (t.r + 0.5) ** 2 && !this.bounced.has(id)) {
        this.bounced.add(id);
        const d = Math.sqrt(d2) || 1; p.vz = -C.bounce; p.vx += (dx / d) * 6; p.vy += (dy / d) * 6; S.do("boing", id, p.x, p.y, 0, p.z);
      }
    }
  }
  /** Late is good, and so is on the target. */
  private score(id: string, p: Player): void {
    const z = this.opened.get(id), t = this.target, u = this.small, C = this.C, d = Math.hypot(p.x - t.x, p.y - t.y), k = this.last() ? 2 : 1; if (z === undefined) return;
    this.opened.delete(id);
    const tiny = !!u && Math.hypot(p.x - u.x, p.y - u.y) < u.r, hit = tiny ? C.tinyWorth : d < t.r * 0.36 ? C.bull : d < t.r ? C.near : 0;
    // How much it was counts up above their head, so no other text.
    this.sim.give(id, this.worth(z) + hit * k, ""); this.ride(id, p);
    if (hit) this.sim.do(hit >= C.bull ? "bull" : "on", id, p.x, p.y);
  }
  private ride(id: string, p: Player): void { const t = this.target; if (t.n === CART && Math.hypot(p.x - t.x, p.y - t.y) < t.r) this.riders.add(id); }
  override get push(): number { return 0; }
  override apart(a: Player, b: Player): boolean { return a.tag !== b.tag || a.tag === WAITING || a.tag === HOLDING || a.tag >= LANDED || super.apart(a, b); }
  override over(): boolean { return super.over() || this.jump >= this.C.jumps; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const C = this.C, kind = kindOf(this.s.beat), fall = C.fall * (kind === FAST ? C.fast : 1), need = openingHeight(C, this.s.beat);
    if (p.tag === WAITING) { b.gx = need + 1.5 + this.rng() ** 1.5 * (30 - skill * 24) * (kind === CLOUDS ? 1.4 : 1) - (this.rng() < (1 - skill) * 0.22 ? 3.5 : 0); b.wait = this.rng() < 0.3 + skill * 0.4 ? 1 : 0; b.gy = need + 3 + this.rng() * 12; b.mood = this.rng(); b.goal = this.rng() < 0.12 + skill * 0.2 ? "small" : ""; return; }
    const others = this.sim.up().filter(([o, q]) => o !== id && (q.tag === FALLING || q.tag === OPEN)).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) })).sort((x, y) => x.d - y.d), near = others[0];
    // Decisions come a few times per second, so look a bit ahead.
    const soon = p.vz * (0.12 + skill * 0.17), T = b.goal === "small" && this.small ? this.small : this.target, to = (x: number, y: number) => { const dx = x - p.x - p.mx * 0.3, dy = y - p.y - p.my * 0.3, d = Math.hypot(dx, dy), k = Math.min(1, d / 1.5) / (d || 1); b.mx = dx * k; b.my = dy * k; };
    if (p.tag === HOLDING) { b.b = p.z > b.gy + soon; b.a = !b.b; return; }
    if (p.tag === OPEN) { b.a = !!this.holder(id) && this.rng() < 0.25 + skill * 0.4; const time = p.z / C.glide; to(T.x + (T.n === CART ? Math.cos(T.a) * 1.9 * Math.min(1.2, time) : 0), T.y + (T.n === CART ? Math.sin(T.a) * 1.9 * Math.min(1.2, time) : 0)); return; }
    if (p.tag !== FALLING) return;
    if (this.holder(id)) { b.a = this.rng() < 0.25 + skill * 0.4; return; }
    if (p.z < b.gx + soon) { b.a = true; return; }
    // A ring that can still be reached, or else the target.
    let ring: Thing | undefined, best = 1e9; for (const [, t] of this.kind("ring")) { const dz = p.z - t.z, d = Math.hypot(t.x - p.x, t.y - p.y); if (t.n && dz > 1 && d < (dz / fall) * C.side * 1.05 && dz + d < best) { best = dz + d; ring = t; } }
    if (b.wait && near && p.z > b.gy + 12 && p.z < this.target.z * 0.62 && near.d < 7) { to(near.q.x, near.q.y); if (near.d < C.reach * 0.95 && this.rng() < 0.35) b.b = true; }
    else if (ring && b.mood < 0.45 + skill * 0.5) to(ring.x, ring.y); else to(T.x + (b.mood - 0.5) * 3, T.y);
    for (const g of this.flock) if (p.z > g.t.z && p.z - g.t.z < 14 && this.rng() < skill) { const w = (p.z - g.t.z) / fall, x = g.t.x + Math.cos(g.t.a) * C.goose * w, y = g.t.y + Math.sin(g.t.a) * C.goose * w; if (Math.hypot(x - p.x, y - p.y) < 1.8) { const k = Math.sign((p.x - x) * -Math.sin(g.t.a) + (p.y - y) * Math.cos(g.t.a)) || 1; b.mx = -Math.sin(g.t.a) * k; b.my = Math.cos(g.t.a) * k; break; } }
  }
}

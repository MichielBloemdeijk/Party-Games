import { go, type Brain } from "../bots.ts";
import { glide, sizeOf, stick, walk, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, shuffled, type Moves, type Seen } from "./mini.ts";

// The door is on the side of -y. state.beat = CLOSED, WARNING or OPEN, state.clock = seconds left of that.
// Player: tag = what you hold on to (nothing, a BAR, SOMEBODY), hold = which one, meter = how much grip is left, 0..1, dashCd = seconds until the next kick.
// Thing "bar": owner = who holds it. n = FOLDING when it sinks into the floor, RISING when the last one comes up. Nobody can hold those.
// With one bar left it is the finale: that door stays open until one person hangs there.
// Thing "junk": flies from the back to the door. It bounces off people and bars, and the big one takes people along on its belly.
// v = seconds before it comes, n = what it is, DUCK is the big one, owner = SHUT when the door closed: then it is harmless, and gone after v seconds.
export const BAR = 1, SOMEBODY = 2;
export const CLOSED = 0, WARNING = 1, OPEN = 2;
export const DUCK = 9, FOLDING = 1, RISING = 2, SHUT = "shut";
/** The room is wider than it is deep. */
export const DEEP = 0.86;
/** How far from the bar you hang in the wind, and how far behind whoever you hold, as many times as you are wide. One body fits in between. */
export const HANG = 2.9, LINK = 3.7;

/** The last door stays open this long, or until one person is left. The wind starts soft there, so that you can still get back to the bar. */
const LAST = 60;
export const lastDoor = (s: { beat: number; clock: number }): boolean => s.beat === OPEN && s.clock > LAST - 40;
const wind = (s: { beat: number; clock: number }): number => (s.beat !== OPEN ? 0 : lastDoor(s) ? Math.min(1, 0.3 + (LAST - s.clock) * 0.05) : 1);

const step: Step = (p, cmd, G, dt) => {
  if (!p.alive || G.frozen || !p.tag) walk(p, cmd, G, dt);
  else {
    // Hanging on: only the kicks still count down. Being pulled along is up to the server.
    p.dashCd = Math.max(0, p.dashCd - dt); p.stun = Math.max(0, p.stun - dt);
    p.mx = p.my = 0;
    p.vx *= 0.8; p.vy *= 0.8;
    glide(p, G.world.decay * 3, dt);
  }
  if (p.alive) walls(p, G);
};
function walls(p: { x: number; y: number; vy: number }, G: Ground): void {
  const r = sizeOf(G.world), X = G.hx! - r, Y = G.hy! - r;
  p.x = Math.max(-X, Math.min(X, p.x));
  if (p.y > Y) p.y = Y;
  if (!G.windY && p.y < -Y && p.y > -Y - 0.8) p.y = -Y;
}
export const airlockMoves: Moves = {
  step,
  ground(s, c) {
    const A = c.airlock.main;
    return { r: s.r, hx: s.r, hy: s.r * DEEP, edge: "open", windY: -A.wind * wind(s) * c.world.main.push };
  },
};

/** Does this chain of people end at a bar? And would it go around in a circle? */
export function chain(s: Seen, id: string, not = ""): "bar" | "loose" | "circle" {
  for (let i = 0, at = id; i < 14; i++) { if (at === not) return "circle"; const p = s.players.get(at); if (!p?.alive) return "loose"; if (p.tag === BAR) return "bar"; if (!p.tag) return "loose"; at = p.hold; }
  return "circle";
}

/** The next handhold, or the nearest safe one to run to. Used for both the thumb guide and the grab. */
export function gripFor(s: Seen, id: string, reach: number, radius: number) {
  const p = s.players.get(id)!;
  let best: { id: string; tag: number; x: number; y: number; near: boolean; secure: boolean } | undefined;
  let priority = Infinity, distance = Infinity;
  const consider = (key: string, q: Thing | Player, tag: number, range: number, secure: boolean) => {
    const d = Math.hypot(q.x - p.x, q.y - p.y), near = d < range;
    if (!near && !secure) return;
    // A solid handhold beats loose feet, even if the feet are closer.
    const rank = near ? tag === BAR ? 0 : secure ? 1 : 2 : 3;
    if (rank > priority || (rank === priority && d >= distance)) return;
    priority = rank; distance = d;
    best = { id: key, tag, x: q.x, y: q.y, near, secure };
  };
  for (const [k, t] of s.things) if (t.kind === "bar" && !t.owner && !t.n) consider(k, t, BAR, reach + radius, true);
  for (const [o, q] of s.players) {
    if (o === id || !q.inGame || !q.alive || q.shield > 0) continue;
    const end = chain(s, o, id);
    if (end !== "circle") consider(o, q, SOMEBODY, reach + radius * 2 + (end === "bar" ? 0.6 : 0), end === "bar");
  }
  return best;
}

/** The door opens, again and again, and there are fewer bars every time. Swing out of the way of what flies past. */
export class Airlock extends Mini {
  private get A() { return this.sim.content.airlock.main; }
  /** The screen asks this without a round, and then it gets the start of the finale: that is what the clock counts down to. */
  get limit() { return "up" in this.sim ? this.A.time : this.A.finaleAt; }
  private bars = new Map<string, Thing>();
  private wave = 0;
  /** The last bar: nobody has a second chance here. */
  private finale = false;
  /** There are only two left and one of them just fell: straight on to the last bar. */
  private hurry = false;
  /** Hearts that somebody saved up to the finale. They are extra grip there. */
  private saved = new Map<string, number>();
  /** Seconds until something else comes flying. */
  private next = 9;
  private bigOne = false;
  /** Seconds since the door opened. */
  private since = 0;
  private swing = new Map<string, number>();
  private last = new Map<string, { by: string; at: number }>();
  /** How fast each thing flies to a side, who it touched when, and who the duck takes along: since when, and how far off its middle. */
  private side = new Map<Thing, number>(); private touched = new Map<string, number>(); private riding = new Map<string, { t: Thing; at: number; off: number }>();
  /** Seconds until the last bar is up, and the bars that sink away meanwhile. */
  private rising = 0; private folding: Thing[] = [];

  begin(): void {
    const S = this.sim, n = S.all().length;
    this.s.r = S.fit(this.A.room);
    this.s.beat = CLOSED; this.s.clock = this.A.calm + 1.5;
    const many = Math.max(5, n + 1), rows = many > 5 ? 3 : 2, Y = this.s.r * DEEP;
    for (let i = 0; i < many; i++) {
      const row = i % rows, inRow = Math.ceil((many - row) / rows), k = Math.floor(i / rows);
      const wide = this.s.r - 1.9, x = ((k + 0.5 + (row % 2 ? 0.2 : -0.2)) / inRow - 0.5) * 2 * wide + (this.rng() - 0.5) * 0.5, y = (row / (rows - 1) - 0.5) * Y * 0.84 + Y * 0.2 + (this.rng() - 0.5) * 0.4;
      const t = S.add("bar", { x, y, r: 0.2 });
      this.bars.set([...this.s.things].at(-1)![0], t);
    }
  }
  override spot(n: number, of: number) { const a = (n / of) * Math.PI * 2 + 0.3; return { x: Math.cos(a) * this.s.r * 0.6, y: Math.sin(a) * this.s.r * DEEP * 0.6 + 0.4 }; }
  override ready(): void { this.sim.giveLives(5, 4, 3); for (const [, p] of this.sim.all()) p.meter = 1; }
  override comeback() { return { x: (this.rng() - 0.5) * this.s.r, y: this.s.r * DEEP * 0.6 }; }

  // Only while the door is shut, and then everybody lets go.
  override fair(): boolean { return this.s.beat === CLOSED && this.s.clock > 1; }
  override moved(id: string): void { this.free(this.s.players.get(id)!); }

  private free(p: Player): void { const t = this.bars.get(p.hold); if (t && p.tag === BAR) t.owner = ""; p.tag = 0; p.hold = ""; }
  /** Everybody who hangs on to this person. */
  private tail(id: string): Player[] { return this.sim.up().filter(([, q]) => q.tag === SOMEBODY && q.hold === id).map(([, q]) => q); }
  private grab(id: string, p: Player): void {
    const target = gripFor(this.s, id, this.A.reach, this.sim.radius);
    if (!target?.near || (p.tag && !target.secure)) return;
    if (target.tag === BAR) this.bars.get(target.id)!.owner = id;
    p.tag = target.tag; p.hold = target.id;
    this.sim.do("grab", id, p.x, p.y, 0, p.tag);
  }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    this.swing.set(id, (this.swing.get(id) ?? 0) + (stick(cmd).x - (this.swing.get(id) ?? 0)) * Math.min(1, dt * 7));
    // A computer player who looks away for a moment does not let go of a button either.
    if (p.tag && ((!cmd.a && !(p.bot && this.s.beat === OPEN)) || p.stun > 0)) this.free(p);
    // Even while dangling from a loose chain, catch a passing bar or a crew member who is safe.
    if (cmd.a && p.stun <= 0 && p.meter > 0 && (!p.tag || chain(this.s, id) === "loose")) this.grab(id, p);
    if (pressed.b && p.dashCd <= 0 && p.stun <= 0) { if (p.tag === SOMEBODY) this.climb(id, p); else this.kick(id, p); }
  }
  private kick(id: string, p: Player): void {
    const A = this.A;
    p.dashCd = A.kickPause;
    if (p.tag) p.meter = Math.max(0.02, p.meter - A.kickCost);
    const near = this.sim.up().filter(([o, q]) => o !== id && q.shield <= 0).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) - (q.hold === id ? 0.7 : 0) })).filter((x) => x.d < A.kickRange).sort((a, b) => a.d - b.d)[0];
    if (near) p.aim = Math.atan2(near.q.y - p.y, near.q.x - p.x);
    this.sim.do("kick", id, p.x, p.y, p.aim, near ? 1 : 0);
    if (!near) return;
    this.free(near.q);
    near.q.stun = A.kickStun; this.last.set(near.o, { by: id, at: this.s.timer });
    this.sim.shove(near.q, near.q.x - p.x || 0.01, near.q.y - p.y, A.kick);
    this.sim.emit({ k: "hit", id: near.o, x: near.q.x, y: near.q.y, a: p.aim, power: 2 });
  }
  /** Over the back of whoever you hold on to, closer to the bar. Then they hang on to you. */
  private climb(id: string, p: Player): void {
    const o = p.hold, q = this.s.players.get(o);
    if (!q?.alive) return;
    for (const [k, r] of this.sim.up()) if (k !== o && r.tag === SOMEBODY && r.hold === id) r.hold = o;
    p.tag = q.tag; p.hold = q.hold;
    if (q.tag === BAR) this.bars.get(q.hold)!.owner = id;
    q.tag = SOMEBODY; q.hold = id;
    [p.x, q.x] = [q.x, p.x]; [p.y, q.y] = [q.y, p.y];
    p.dashCd = this.A.kickPause; q.dashCd = Math.max(q.dashCd, 0.5);
    p.meter = Math.max(0.1, p.meter - this.A.climbCost);
    this.last.set(o, { by: id, at: this.s.timer });
    this.sim.do("climb", id, p.x, p.y, 0, 0);
  }

  /** Whoever held the bar slips off, and the first one behind them gets it. */
  private pass(id: string, p: Player): void {
    const t = p.tag === BAR ? this.bars.get(p.hold) : undefined, bar = p.hold, heir = this.sim.up().filter(([, q]) => q.tag === SOMEBODY && q.hold === id).sort((a, b) => b[1].meter - a[1].meter)[0];
    this.free(p);
    if (!t || !heir) return;
    const [h, q] = heir;
    q.tag = BAR; q.hold = bar; t.owner = h;
    for (const [k, r] of this.sim.up()) if (k !== h && r.tag === SOMEBODY && r.hold === id) r.hold = h;
    this.sim.do("heir", h, q.x, q.y);
  }

  /** Is it time for the last bar? When only a few are left, or when it has been going on for long enough. */
  private ripe(): boolean {
    const n = this.sim.all().length, left = this.sim.left().length;
    return this.hurry || this.s.timer > Math.min(this.A.finaleAt, this.limit * 0.66) || (left <= Math.min(3, n - 1) && this.s.timer > Math.min(this.A.finaleFrom, this.limit * 0.4));
  }
  private lastBar(): void {
    const S = this.sim, list = [...this.bars];
    this.finale = true; this.s.clock = this.A.lastCalm;
    // The one nearest to the middle stays, and moves there.
    list.sort((a, b) => Math.hypot(a[1].x, a[1].y) - Math.hypot(b[1].x, b[1].y));
    for (const [, p] of S.up()) { this.free(p); p.meter = 1; }
    for (const [id, p] of S.left()) { this.saved.set(id, p.lives - 1); p.lives = 1; }
    // All of them fold into the floor. Then one comes up in the light, and until then nobody can hold anything.
    for (const [, t] of list) { t.n = FOLDING; t.owner = ""; this.folding.push(t); }
    this.bars.clear(); this.rising = this.A.lastRise;
    for (const [, t] of [...this.kind("junk")]) S.remove(t);
    this.folding.push(S.add("bar", { x: 0, y: this.s.r * DEEP * 0.3, r: 0.2, n: RISING }));
    S.do("last", "", 0, this.s.r * DEEP * 0.3);
  }
  private rise(dt: number): void {
    if (this.rising <= 0 || (this.rising -= dt) > 0) return;
    for (const t of this.folding) if (t.n === FOLDING) this.sim.remove(t); else { t.n = 0; for (const [k, v] of this.s.things) if (v === t) this.bars.set(k, t); this.sim.do("clang", "", t.x, t.y); }
    this.folding = [];
  }

  /** Something comes loose at the back. Mostly right behind somebody. */
  private throw(): void {
    const S = this.sim, A = this.A, X = this.s.r, up = S.up().filter(([, p]) => p.shield <= 0), big = this.wave >= 3 && !this.bigOne && this.s.clock > 1.8, at = up.length && this.rng() < 0.7 ? up[Math.floor(this.rng() * up.length)][1].x + (this.rng() - 0.5) * 0.8 : (this.rng() - 0.5) * 2 * (X - 1);
    if (big) this.bigOne = true;
    const r = big ? A.duck : A.junk;
    S.add("junk", { x: Math.max(r - X, Math.min(X - r, at)), y: X * DEEP + 2.2, r, v: A.junkWarn * (big ? 1.7 : 1), n: big ? DUCK : Math.floor(this.rng() * 6), z: big ? 0.2 : 0.6 });
    S.do("loose", "", at, X * DEEP, 0, big ? 1 : 0);
  }
  private junk(dt: number): void {
    const S = this.sim, A = this.A, out = -this.s.r * DEEP;
    for (const t of [...this.kind("junk")].map(([, t]) => t)) {
      if ((t.v -= dt) > 0) continue;
      if (t.owner === SHUT) { S.remove(t); this.side.delete(t); continue; }
      const big = t.n === DUCK, most = big ? A.duckSpeed : A.junkSpeed, X = this.s.r - t.r;
      // Faster and faster, like everything that falls.
      t.a = Math.min(most, (t.a || 3) + most * 1.4 * dt); t.y -= t.a * dt;
      let side = this.side.get(t) ?? 0; t.x += side * dt;
      if (t.y > out && Math.abs(t.x) > X) { t.x = Math.sign(t.x) * X; side *= -0.7; }
      if (t.y < out - 9) { S.remove(t); this.side.delete(t); continue; }
      // A bar does not move, so whatever hits it goes around.
      for (const b of this.bars.values()) {
        const dx = t.x - b.x, dy = t.y - b.y, d = Math.hypot(dx, dy);
        if (d > t.r * (big ? 0.75 : 1) + b.r || dy < 0) continue;
        const way = Math.sign(dx || side || 1); side = way * (big ? 2.4 : A.junkSide); t.x += way * (t.r + b.r - Math.min(t.r, Math.abs(dx))) * 0.25; t.a *= big ? 0.6 : 0.35;
        const k = `${b.x}|${t.r}`; if (this.s.timer - (this.touched.get(k) ?? -9) > 0.25) S.do("clank", "", b.x, b.y, Math.atan2(dy, dx), t.n); this.touched.set(k, this.s.timer);
      }
      for (const [id, p] of S.up()) {
        if (p.shield > 0 || this.riding.has(id) || Math.hypot(p.x - t.x, p.y - t.y) > t.r + S.radius * 0.8 || this.s.timer - (this.touched.get(id) ?? -9) < 0.5) continue;
        this.touched.set(id, this.s.timer); const way = Math.sign(p.x - t.x || side || 1), loose = !p.tag;
        S.do("bonk", id, p.x, p.y, Math.atan2(-0.8, way), t.n);
        S.emit({ k: "hit", id, x: p.x, y: p.y, a: -Math.PI / 2, power: big ? 2.4 : 1.4 });
        if (big) { this.pass(id, p); p.meter = Math.max(0.2, p.meter - A.junkCost); p.stun = 0.2; this.riding.set(id, { t, at: 0, off: Math.max(-0.7, Math.min(0.7, p.x - t.x)) }); continue; }
        // The rest bounces off, and costs grip. You only let go when there is not enough left.
        side = -way * A.junkSide; t.a *= 0.45; this.swing.set(id, way * 1.6);
        p.meter = Math.max(0, p.meter - A.junkCost);
        if (loose) { p.stun = A.junkStun; S.shove(p, way, -0.5, A.junkPush); }
      }
      this.side.set(t, side);
    }
    // On the belly of the duck: steer to a side to slip off.
    for (const [id, r] of this.riding) {
      const p = this.s.players.get(id); r.at += dt;
      if (!p?.alive || !this.side.has(r.t) || r.t.owner || r.at > A.ride) { this.riding.delete(id); if (p?.alive) p.stun = 0; continue; }
      if (r.at > 0.1) r.off += (this.swing.get(id) ?? 0) * 9 * dt;
      p.x = r.t.x + r.off; p.y = r.t.y - r.t.r * 0.75; p.vx = p.vy = p.mx = p.my = 0; p.stun = 0.1; p.aim = -Math.PI / 2;
      if (Math.abs(r.off) > r.t.r + 0.1) { this.riding.delete(id); p.stun = 0; this.touched.set(id, this.s.timer); S.shove(p, Math.sign(r.off), 0.9, 7); S.do("offduck", id, p.x, p.y); }
    }
  }
  /** The door is shut: nothing that still flies can hurt anybody. The screen lets it fall, or shoot out just in time. */
  private calm(): void { for (const [, t] of this.kind("junk")) { t.owner = SHUT; t.v = 2.6; } this.riding.clear(); }

  step(dt: number): void {
    const S = this.sim, A = this.A, s = this.s;
    s.clock = Math.max(0, s.clock - dt);
    if (s.clock <= 0) {
      if (s.beat === CLOSED) { s.beat = WARNING; s.clock = A.warning; S.do("warn", "", 0, 0); }
      else if (s.beat === WARNING) { s.beat = OPEN; s.clock = this.finale ? LAST : this.wave ? A.open + Math.min(3, this.wave * 0.4) : A.open * 0.75; this.wave++; this.next = this.finale ? 2 : this.wave > 1 ? 0.3 : 9; this.since = 0; this.bigOne = this.wave % 2 === 1; S.do("open", "", 0, 0, 0, this.wave); }
      else {
        s.beat = CLOSED; s.clock = Math.max(2, A.calm - this.wave * 0.25); S.do("close", "", 0, 0); this.calm();
        if (this.ripe()) this.lastBar();
        else {
          // Fewer bars than people, and fewer and fewer.
          const keep = Math.max(2, Math.min(this.bars.size - 1, S.left().length - Math.floor(this.wave * 0.5))), list = shuffled(this.bars, this.rng);
          for (const [k, t] of list.slice(keep)) { const p = s.players.get(t.owner); if (p) this.free(p); this.bars.delete(k); S.do("snap", "", t.x, t.y); S.remove(t); }
        }
      }
    }
    // The door slams shut as soon as only a few are left, so that they get their finale.
    if (s.beat === OPEN && !this.finale && s.clock > 0.3 && this.ripe()) s.clock = 0.3;
    const windy = s.beat === OPEN, all = S.up();
    this.since += dt;
    if (windy && s.clock > 0.9 && (this.next -= dt) <= 0) { this.next = Math.max(0.35, A.junkEvery - this.wave * 0.15) * (0.7 + this.rng() * 0.6); this.throw(); }
    this.junk(dt); this.rise(dt);
    for (const [id, p] of all) {
      if (!p.alive) continue;
      if (p.tag === BAR && !this.bars.has(p.hold)) p.tag = 0;
      if (p.tag === SOMEBODY && !s.players.get(p.hold)?.alive) p.tag = 0;
      const tail = this.tail(id).length, swing = this.swing.get(id) ?? 0;
      p.pace = 1 - Math.min(0.6, tail * 0.3);
      // The first door is a try. At the last bar it gets heavier and heavier.
      const hard = this.finale ? (0.65 + this.since * A.lastWeight) / (1 + (this.saved.get(id) ?? 0) * A.lastHeart) : this.wave === 1 ? 0.6 : 1;
      if (p.tag) p.meter = Math.max(0, p.meter - dt * (windy ? (hard / A.grip) * (1 + tail * A.weight) : s.beat === CLOSED ? A.tire : 0.05));
      else p.meter = Math.min(1, p.meter + dt / (windy ? A.rest * 2.5 : A.rest));
      if (p.tag && p.meter <= 0) { this.pass(id, p); p.stun = 0.7; p.meter = 0.12; S.say(p.x, p.y, "No grip!", false, id); S.do("slip", id, p.x, p.y); }
      if (p.tag === SOMEBODY) {
        // Swings behind whoever you hold.
        const q = s.players.get(p.hold)!;
        if (windy) { p.y -= A.wind * wind(s) * 0.6 * dt; p.x += swing * A.swing * dt; }
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 0.01, far = S.radius * (windy ? LINK : 2.3);
        if (d > far) { const k = q.tag || windy ? 1 : 0.6; p.x += (q.x + (dx / d) * far - p.x) * k; p.y += (q.y + (dy / d) * far - p.y) * k; p.aim = Math.atan2(-dy, -dx); }
      } else if (p.tag === BAR) {
        const t = this.bars.get(p.hold)!, dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 0.01, far = t.r + S.radius * (windy ? HANG : 1.25);
        // The wind pulls you to the far side of the bar, and the stick swings you to a side.
        const a = Math.atan2(dy, dx), to = -Math.PI / 2 + swing * 1.05, want = windy ? a + Math.atan2(Math.sin(to - a), Math.cos(to - a)) * Math.min(1, dt * 8) : a, l = d + (far - d) * Math.min(1, dt * 12);
        p.x = t.x + Math.cos(want) * l; p.y = t.y + Math.sin(want) * l; p.aim = want + Math.PI;
      }
      // Whoever hangs on to somebody can dangle outside, and is back in when the door shuts.
      if (p.y < -s.r * DEEP - 0.5 && !windy && p.tag) p.y = -s.r * DEEP + 0.5;
      if (p.y < -s.r * DEEP - 0.5 && !(p.tag && chain(this.s, id, "") === "bar")) {
        // The last bar releases every grip. Keep finalists inside until the door opens.
        if (p.shield > 0 || (this.finale && !windy)) { p.y = -s.r * DEEP + 0.6; continue; }
        // Two at once would leave nobody to win.
        if (S.lastOnes()) break;
        const by = this.last.get(id), who = by && s.timer - by.at < 3 ? by.by : "";
        const w = s.players.get(who); if (w && who !== id) w.score++;
        this.free(p);
        // Nobody wins before the last bar: whoever falls when only two are left gets to stand there too.
        if (!this.finale && p.lives === 1 && S.left().length === 2) { p.lives = 2; this.hurry = true; }
        S.out(id, who, "away", -Math.PI / 2 + (this.rng() - 0.5) * 0.5);
        p.meter = 1;
      }
    }
  }
  override over(): boolean {
    if (!super.over()) return false;
    // The round runs on for a moment: with the door shut, nothing can happen to the winner.
    this.s.beat = CLOSED; this.s.clock = 9; this.calm();
    // Whoever is left is pulled back in, because then the door shuts.
    for (const [, p] of this.sim.left()) if (!p.alive) Object.assign(p, { alive: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, mx: 0, my: 0, stun: 0 });
    for (const [, p] of this.sim.up()) { p.y = Math.max(p.y, 3 - this.s.r * DEEP); p.vx = p.vy = p.mx = p.my = p.tag = 0; }
    return true;
  }
  /** Nobody holds on during a shield, so they stay clear of the door. */
  bot(id: string, p: Player, b: Brain, skill: number): void {
    const s = this.s, A = this.A, clever = this.rng() < skill, Y = s.r * DEEP, others = this.sim.up().filter(([o, q]) => o !== id && q.shield <= 0);
    const near = others.map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d), soon = s.beat === WARNING && s.clock < 0.8;
    const last = this.bars.size === 1 && s.beat === OPEN;
    const kickable = near[0] && near[0].d < A.kickRange && p.dashCd <= 0;
    // What comes at me, and which side is free?
    const danger = [...this.kind("junk")].map(([, t]) => t).find((t) => t.owner !== SHUT && t.y > p.y && t.v < 0.6 && Math.abs(t.x - p.x) < t.r + 0.7);
    if (this.riding.has(id)) { b.mx = (this.riding.get(id)!.off || 1) > 0 ? 1 : -1; if (this.rng() > 0.35 + skill * 0.65) b.mx = 0; b.a = true; return; }
    if (p.tag) {
      // Rest while the door is shut, and shake off whoever hangs on to you.
      b.a = s.beat === OPEN || soon;
      if (danger && this.rng() < 0.3 + skill * 0.6) b.mx = danger.x > p.x ? -1 : 1;
      if (p.tag === SOMEBODY) { if (clever && p.dashCd <= 0 && p.meter > 0.4 && this.rng() < 0.22) b.b = true; return; }
      if (kickable && clever && s.beat === OPEN && (this.tail(id).length > 0 || near[0].q.tag === BAR) && this.rng() < 0.35) b.b = true;
      return;
    }
    const bars = [...this.bars.values()].map((t) => ({ t, v: Math.hypot(t.x - p.x, t.y - p.y) + (t.owner ? 2.5 : 0) + others.filter(([, q]) => Math.hypot(q.x - t.x, q.y - t.y) < 1.1).length * 1.2 - t.y * 0.15 })).sort((x, y) => x.v - y.v), to = bars[0]?.t;
    const d = to ? Math.hypot(to.x - p.x, to.y - p.y) : 99;
    if (last && to?.owner && near[0]) { const q = others.map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) - (q.tag ? 1.5 : 0) })).filter((x) => chain(this.s, x.o, id) === "bar").sort((x, y) => x.d - y.d)[0]?.q ?? to; go(b, p, q.x, q.y); }
    else if (to && (s.beat !== OPEN || d < 2.5 || to.y > p.y)) { if (d > 0.75) go(b, p, to.x, to.y); }
    else if (near[0] && s.beat !== CLOSED && chain(this.s, near[0].o, id) !== "circle" && near[0].d < 4) go(b, p, near[0].q.x, near[0].q.y);
    else go(b, p, p.x * 0.7, Y);
    if (s.beat === OPEN && !last && !(d < 1.6)) b.my = Math.max(b.my, 0.75);
    if (danger && clever) b.mx = danger.x > p.x ? -1 : 1;
    // Close your hands when there is something in them that holds.
    const near2 = near.some((x) => x.d < A.reach + this.sim.radius * 2 && chain(this.s, x.o, id) === "bar");
    b.a = (s.beat === OPEN || soon) && (d < A.reach + this.sim.radius || near2 || this.rng() > skill * 1.3);
    // Make room at a bar before the door opens.
    if (kickable && clever && to && Math.hypot(near[0].q.x - to.x, near[0].q.y - to.y) < 1.2 && s.beat !== CLOSED && this.rng() < 0.45) { b.b = true; b.a = false; }
    if (kickable && clever && s.beat === CLOSED && this.rng() < 0.05) b.b = true;
  }
}

import { go, type Brain } from "../bots.ts";
import { sizeOf, walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// The landing goes from -hx to hx and from -hy to hy, with the shaft in the back wall. The lift sticks out of that wall, open on three sides.
// state.beat = WAITING, CALL, UP or DOWN, state.clock = seconds left of that.
// The last ride has one place and no bell: when the time is over nobody gets in any more (FIGHT), and the lift bucks until one is left. state.clock = seconds until it bucks.
// Player: tag = 1 aboard, 2 after jumping. meter = seconds in the air. dashCd = seconds until the next push.
// Thing "lift": x, y = its middle, r = its size, n = how many it carries, v = what this ride is worth, a = the number of this ride, from 1. target = "last" for the last one. owner = who jumped to save it, or who made it too heavy.
// Thing "case": a suitcase, as heavy as somebody. n = 1 in the lift. owner = who touched it last.
export const WAITING = 0, UP = 1, DOWN = 2, CALL = 3, FIGHT = 4;
const GRAVITY = 54;
export const CASE = 0.55;

/** The size of the landing and the lift. The rules, the prediction and the picture all use this. */
export const hall = (r: number) => ({ hx: r * 1.04, hy: r * 0.64 });
export const cab = (t: { r: number }) => ({ hx: t.r * 1.16, hy: t.r * 0.8 });
/** How far somebody is outside of the lift. Less than 0 is inside. */
export function outside(t: { x: number; y: number; r: number }, x: number, y: number): number { const b = cab(t); return Math.max(Math.abs(x - t.x) - b.hx, y - t.y - b.hy); }

/** Who will be thrown out right now. The warning tracks the same edge as the lift. */
export function edgeRider(s: Seen, t: Thing): [string, Player] | undefined {
  let nearest: [string, Player] | undefined, edge = -Infinity;
  for (const [id, p] of s.players) {
    if (!p.inGame || !p.alive || p.tag !== 1) continue;
    const d = outside(t, p.x, p.y);
    if (d > edge) { nearest = [id, p]; edge = d; }
  }
  return nearest;
}

/** One person or bag in front of you. Players win an exact tie. */
export function pushTarget(s: Seen, p: Player, reach: number) {
  let hit: { bag: true; q: Thing } | { bag: false; q: Player; id: string } | undefined;
  const c = Math.cos(p.aim), n = Math.sin(p.aim);
  const nearer = (q: Thing | Player) => {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
    if (d >= reach || dx * c + dy * n <= d * 0.4) return false;
    reach = d; return true;
  };
  for (const [id, q] of s.players) if (p !== q && q.inGame && q.alive && (q.tag === p.tag || s.beat === WAITING) && nearer(q)) hit = { bag: false, q, id };
  if (s.beat === WAITING) for (const q of s.things.values()) if (q.kind === "case" && nearer(q)) hit = { bag: true, q };
  return hit;
}

/** Leave time to board even when the host sets very short rides. */
export const lastCall = (l: Entry<"lift">) => Math.min(l.call, l.wait * 0.4);
/** Jumping only pays when the lift is too heavy, and most for whoever saves it. */
export const jumpPoints = (l: Entry<"lift">, extra: number) => (extra > 0 ? l.exit + (extra === 1 ? l.rescue : 0) : 0);
/** How deep it is, so many seconds after the cable broke. First it hangs there, and everybody knows. */
export const deep = (l: Entry<"lift">, t: number) => -(Math.min(1, Math.max(0, t - l.snap) / l.plunge) ** 2) * l.drop;

export const liftMoves: Moves = {
  step(p, cmd, G, dt) {
    if (p.alive && p.meter > 0) {
      const t = Math.min(dt, p.meter);
      p.x += p.vx * t; p.y += p.vy * t;
      p.z += (p.vz - GRAVITY * t / 2) * t;
      p.vz -= GRAVITY * t;
      p.meter -= t;
      if (!p.meter) p.vx = p.vy = p.vz = p.z = 0;
      return;
    }
    const shut = G.solids?.[0], fight = !!(G as { fight?: boolean }).fight;
    // Whoever is on it goes along.
    if (p.alive && p.tag === 1 && shut && !fight) { p.dashCd = Math.max(0, p.dashCd - dt); p.mx = p.my = p.vx = p.vy = 0; return; }
    walk(p, cmd, shut ? { ...G, solids: undefined } : G, dt);
    if (!shut || !p.alive || p.tag === 1) return;
    // The gates are closed.
    const b = cab(shut), r = sizeOf(G.world), dx = p.x - shut.x, side = b.hx + r - Math.abs(dx), front = shut.y + b.hy + r - p.y;
    if (side <= 0 || front <= 0) return;
    if (front < side) { p.y += front; p.my = Math.max(0, p.my); p.vy = Math.max(0, p.vy); }
    else { const s = Math.sign(dx) || 1; p.x += s * side; p.mx = s * Math.max(0, s * p.mx); p.vx = s * Math.max(0, s * p.vx); }
  },
  ground: (s) => ({ r: s.r, ...hall(s.r), edge: "wall", fight: s.beat === FIGHT, solids: s.beat === WAITING ? undefined : [...s.things.values()].filter((t) => t.kind === "lift") }) as ReturnType<Moves["ground"]>,
};

interface Case { t: Thing; vx: number; vy: number; since: number }

/** The lift carries so many people, and not one more. Get on, get off, or make sure that it is one too many. */
export class Lift extends Mini {
  private get L() { return this.sim.content.lift.main; }
  get limit() { return this.L.rides * (this.L.wait * 1.15 + this.L.ride) + this.L.first + 16; }
  private lift!: Thing;
  private cases: Case[] = [];
  private done = -1;
  private before = 0;
  /** Who got on, in that order. The last one always gets the blame. */
  private queue: string[] = [];
  /** Points from this ride. They all come at the same moment. */
  private owed = new Map<string, number>();
  /** Rides that went well, and when somebody was last in the lift: that decides when points do not. */
  private went = new Map<string, number>(); private lastIn = new Map<string, number>();
  private fell = false;
  private bucks = 0; private reopen = 0;

  begin(): void {
    const n = this.sim.all().length, r = (this.s.r = this.sim.fit(this.L.arena)), size = this.sim.fit(this.L.size) * (n > 8 ? 1.08 : 1);
    this.lift = this.sim.add("lift", { x: 0, y: -hall(r).hy + size * 0.8, r: size });
    const many = n < 3 ? 0 : Math.round(n / this.L.perCase);
    for (let i = 0; i < many; i++) { const t = this.sim.add("case", { r: CASE, a: this.rng() * 6.283 }); this.cases.push({ t, vx: 0, vy: 0, since: 0 }); this.park(i); }
    this.next(n);
    this.s.clock += this.L.first;
  }
  override spot(n: number, of: number) {
    const { hx, hy } = hall(this.s.r), a = ((n + 0.5) / Math.max(1, of)) * Math.PI;
    return { x: Math.cos(a) * hx * 0.8, y: Math.sin(a) * hy * 0.75, aim: -Math.PI / 2 };
  }
  override comeback() { return { x: (this.rng() - 0.5) * this.s.r, y: hall(this.s.r).hy * 0.6 }; }
  /** Back to the corners, on the side of the stairs. */
  private park(i: number): void {
    const { hx, hy } = hall(this.s.r), c = this.cases[i];
    Object.assign(c.t, { x: (i % 2 ? 1 : -1) * hx * (0.62 + 0.2 * (i >> 1)), y: hy * 0.15, n: 0, owner: "", z: 0 }); c.vx = c.vy = 0;
  }

  /** Not when there is no time left to get on, or off. */
  override fair(): boolean { return this.s.beat === WAITING && this.s.clock > 4.2 && !this.lift.target; }
  override movable(p: Player): boolean { return this.s.beat === WAITING || this.s.beat === FIGHT || !p.tag; }
  /** Another ride, with another number of places. The last one has only one. */
  private next(riders: number): void {
    const L = this.L, n = Math.max(2, riders), t = this.lift, last = t.a + 1 >= L.rides;
    t.a++;
    let many = 1;
    // In the first three rides there is at least one with far too few places. Afterwards it can be anything.
    const tight = !this.fell && t.a <= 3;
    if (!last) for (let i = 0; i < 6; i++) { many = Math.max(1, Math.min(n - 1, Math.round(n * (tight ? 0.18 + this.rng() * 0.2 : 0.2 + this.rng() * 0.5)))); if (many !== this.before) break; }
    this.before = t.n = many;
    t.v = last ? L.last : Math.round(2 + 8 / (many + 0.6));
    t.target = last ? "last" : ""; t.owner = "";
    this.queue = [];
    this.s.beat = WAITING; this.s.clock = L.wait * (0.85 + this.rng() * 0.3);
    this.bucks = this.reopen = 0;
    // One place. Then a suitcase is only in the way.
    if (last) { this.s.clock = L.wait; for (const c of this.cases) this.sim.remove(c.t); this.cases = []; }
    this.sim.do("ready", "", t.x, t.y, 0, many);
  }
  private on(): [string, Player][] { return this.sim.up().filter(([, p]) => p.tag === 1); }
  /** What it carries: people and suitcases. */
  private load(): number { return this.on().length + this.cases.filter((c) => c.t.n).length; }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    const t = this.lift;
    if (this.s.beat === CALL && p.tag === 1 && pressed.b) {
      // Out on the side that is closest, or over the gate in front.
      const b = cab(t), dx = p.x - t.x, side = b.hx - Math.abs(dx) < b.hy - (p.y - t.y) - 0.2, s = Math.sign(dx) || 1;
      const land = this.sim.radius * 3, tx = side ? t.x + s * (b.hx + land) : p.x, ty = side ? p.y : t.y + b.hy + land, far = Math.hypot(tx - p.x, ty - p.y);
      const flight = Math.min(this.L.flight, this.L.ride), angle = Math.atan2(ty - p.y, tx - p.x), speed = far / flight;
      const on = this.load(), extra = on - t.n;
      Object.assign(p, { tag: 2, meter: flight, aim: angle, stun: 0, mx: 0, my: 0,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz: GRAVITY * flight / 2 });
      if (extra === 1) t.owner = id;
      this.owed.set(id, jumpPoints(this.L, extra));
      this.sim.do("jump", id, p.x, p.y, angle, on - 1);
      return;
    }
    if (!pressed.a || p.dashCd > 0 || p.stun > 0 || (this.s.beat !== WAITING && this.s.beat !== FIGHT && p.tag)) return;
    const L = this.L, S = this.sim, c = Math.cos(p.aim), n = Math.sin(p.aim);
    p.dashCd = L.pause;
    p.vx += c * L.lunge * S.W.push; p.vy += n * L.lunge * S.W.push;
    const hit = pushTarget(this.s, p, L.reach);
    if (hit?.bag) {
      const x = this.cases.find((o) => o.t === hit.q)!;
      x.vx = c * L.casePush; x.vy = n * L.casePush; x.t.owner = id; S.do("kick", id, x.t.x, x.t.y, p.aim);
    } else if (hit) {
      const dx = hit.q.x - p.x, dy = hit.q.y - p.y;
      S.shove(hit.q, dx || 0.01, dy, L.push); hit.q.stun = 0.35;
      S.emit({ k: "hit", id: hit.id, x: hit.q.x, y: hit.q.y, a: Math.atan2(dy, dx), power: 1.4 });
    }
    // Pushing the air throws you forward yourself.
    else { p.stun = L.stumble; S.shove(p, c, n, L.lunge); }
    S.do(hit ? "push" : "miss", id, p.x, p.y, p.aim);
  }
  /** Suitcases slide, and anybody who walks into one takes it along. */
  private luggage(dt: number): void {
    const S = this.sim, { hx, hy } = hall(this.s.r), shut = this.s.beat !== WAITING, t = this.lift, b = cab(t), slow = Math.exp(-3.2 * dt);
    for (const c of this.cases) {
      const o = c.t;
      if (shut && o.n) { o.z = t.z; continue; }
      c.since += dt;
      for (const [id, p] of S.up()) {
        if (p.meter > 0 || (shut && p.tag === 1)) continue;
        const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 0.01, gap = CASE + S.radius * 0.85 - d;
        if (gap <= 0) continue;
        o.x += (dx / d) * gap * 0.6; o.y += (dy / d) * gap * 0.6; p.x -= (dx / d) * gap * 0.4; p.y -= (dy / d) * gap * 0.4;
        if ((p.mx + p.vx) * dx + (p.my + p.vy) * dy > 0) o.owner = id;
      }
      for (const e of this.cases) if (e !== c) { const dx = o.x - e.t.x, dy = o.y - e.t.y, d = Math.hypot(dx, dy) || 0.01, gap = CASE * 2 - d; if (gap > 0) { o.x += (dx / d) * gap; o.y += (dy / d) * gap; } }
      o.x += c.vx * dt; o.y += c.vy * dt; o.a += (c.vx - c.vy) * dt * 0.35; c.vx *= slow; c.vy *= slow;
      if (Math.abs(o.x) > hx - CASE) { o.x = Math.sign(o.x) * (hx - CASE); c.vx *= -0.5; }
      if (Math.abs(o.y) > hy - CASE) { o.y = Math.sign(o.y) * (hy - CASE); c.vy *= -0.5; }
      if (shut) { if (outside(t, o.x, o.y) < CASE) { if (o.y - t.y - b.hy > -CASE) o.y = t.y + b.hy + CASE; else o.x = t.x + Math.sign(o.x - t.x) * (b.hx + CASE); c.vx = c.vy = 0; } continue; }
      const on = outside(t, o.x, o.y) < 0 ? 1 : 0;
      if (on === o.n) continue;
      o.n = on; c.since = 0;
      S.do(on ? "on" : "off", "", o.x, o.y, 1, this.load());
    }
  }

  /** Points with a number above your head. */
  private pay(id: string, n: number): void { const p = this.s.players.get(id); if (!p || !n) return; this.sim.give(id, n, ""); this.sim.do("pay", id, p.x, p.y, 0, 100 + n); }
  private go(good: boolean): void {
    const S = this.sim, L = this.L, s = this.s, t = this.lift, on = this.on();
    s.beat = good ? UP : DOWN; s.clock = good ? L.ride : L.fall;
    S.do(good ? "up" : "down", "", t.x, t.y, 0, this.load());
    if (!good) { this.fell = true; this.blame(); }
    for (const [id, p] of on) {
      p.vx = p.vy = p.mx = p.my = 0; p.stun = 0; this.lastIn.set(id, s.timer);
      if (good) { this.went.set(id, (this.went.get(id) ?? 0) + 1); this.owed.set(id, t.v); } else { p.falls++; this.owed.set(id, -Math.min(p.score, L.fine)); }
    }
    if (!good && L.safe) for (const [id, p] of S.up()) if (!p.tag) this.owed.set(id, (this.owed.get(id) ?? 0) + L.safe);
    for (const [id, n] of this.owed) this.pay(id, n);
    this.owed.clear();
  }
  /** The last ride. It only leaves with one, and one always leaves. */
  private finale(): void {
    const S = this.sim, L = this.L, s = this.s, t = this.lift, on = this.on();
    if (s.beat === WAITING) {
      if (s.clock > 0) return;
      if (on.length === 1) return this.go(true);
      if (on.length) { s.beat = FIGHT; s.clock = L.buck; S.do("fight", "", t.x, t.y, 0, on.length); return; }
      // Nobody wants it? Then it waits a little, and takes whoever is closest.
      if (this.reopen++ < 1) { s.clock = L.buck * 2; return; }
      const [near] = S.up().sort((a, b) => Math.hypot(a[1].x - t.x, a[1].y - t.y) - Math.hypot(b[1].x - t.x, b[1].y - t.y));
      if (near) { Object.assign(near[1], { x: t.x, y: t.y, vx: 0, vy: 0, mx: 0, my: 0, tag: 1 }); return this.go(true); }
      this.done = s.timer; return;
    }
    if (on.length === 1) return this.go(true);
    if (!on.length) { s.beat = WAITING; s.clock = L.buck * 1.5; return; }
    if (s.clock > 0) return;
    // It bucks: out goes whoever stands closest to the edge, and the others lose their balance.
    s.clock = Math.max(0.6, L.buck * (1 - 0.12 * ++this.bucks));
    const [id, p] = edgeRider(s, t)!, b = cab(t), dx = p.x - t.x, side = b.hx - Math.abs(dx) < b.hy - (p.y - t.y), way = Math.sign(dx) || 1;
    for (const [, q] of on) if (q !== p) { const a = this.rng() * 6.283; S.shove(q, Math.cos(a), Math.sin(a) * 0.5 + 0.4, 5); }
    p.vx = side ? way * L.throw : 0; p.vy = side ? 0 : L.throw; p.x = side ? t.x + way * (b.hx + 0.05) : p.x; p.y = side ? p.y : t.y + b.hy + 0.05; p.stun = 0.8;
    S.do("buck", id, p.x, p.y, Math.atan2(p.vy, p.vx), on.length - 1);
  }

  step(dt: number): void {
    const S = this.sim, L = this.L, s = this.s, t = this.lift;
    s.clock -= dt;
    this.luggage(dt);
    if (s.beat === WAITING || s.beat === FIGHT) {
      for (const [id, p] of S.up()) {
        const on = outside(t, p.x, p.y) < 0 ? 1 : 0;
        if (on === p.tag) continue;
        p.tag = on; if (!on) this.lastIn.set(id, s.timer); this.queue = this.queue.filter((o) => o !== id); if (on) this.queue.push(id);
        S.do(on ? "on" : "off", id, p.x, p.y, 0, this.load());
      }
      if (this.done >= 0) return;
      if (t.target) return this.finale();
      if (s.clock > lastCall(L)) return;
      if (s.clock > 0) {
        s.beat = CALL;
        S.do("call", "", t.x, t.y, 0, this.load());
        return;
      }
    }
    if (s.beat === CALL || s.beat === WAITING) {
      if (s.clock > 0) return;
      return this.go(this.load() <= t.n);
    }
    const k = 1 - Math.max(0, s.clock) / L.ride;
    t.z = s.beat === UP ? k * k * (3 - 2 * k) * L.climb : deep(L, L.fall - s.clock);
    for (const [, p] of this.on()) p.z = t.z;
    if (s.clock > 0) return;
    // Back over the stairs on both sides.
    const { hx, hy } = hall(s.r), on = this.on();
    on.forEach(([id, p], i) => {
      const side = i % 2 ? 1 : -1;
      Object.assign(p, { x: side * (hx - 0.8 - (i >> 2) * 1.1), y: hy * (0.1 + ((i >> 1) % 2) * 0.35), z: 0, vx: 0, vy: 0, mx: 0, my: 0, tag: 0, stun: 0, aim: side > 0 ? Math.PI : 0 });
      S.emit({ k: "back", id, x: p.x, y: p.y });
    });
    this.cases.forEach((c, i) => { if (c.t.n) this.park(i); });
    for (const [, p] of S.up()) if (p.tag === 2) p.tag = 0;
    t.z = 0;
    if (t.a >= L.rides) { this.done = s.timer; s.beat = WAITING; s.clock = 0; } else this.next(S.up().length);
  }
  /** Somebody made it one too many: whoever got on last, or whoever pushed a suitcase in after that. */
  private blame(): void {
    const c = this.cases.filter((o) => o.t.n).sort((a, b) => a.since - b.since)[0], who = c?.t.owner && c.since < this.L.memory ? c.t.owner : this.queue.filter((id) => this.s.players.get(id)?.tag === 1).at(-1) ?? "";
    this.lift.owner = who;
    const p = this.s.players.get(who);
    if (!p) return;
    // Whoever did that from the outside is proud of it.
    if (!p.tag) this.owed.set(who, (this.owed.get(who) ?? 0) + this.L.sabotage);
    this.sim.do("blame", who, p.x, p.y, 0, p.tag ? 1 : 0);
  }
  override over(): boolean { return this.done >= 0; }
  /** When it is a draw: who had the most good rides, and then who was in the lift last. */
  override rank(id: string, p: Player): number[] { return [p.score, this.went.get(id) ?? 0, this.lastIn.get(id) ?? 0]; }
  override apart(a: Player, b: Player): boolean {
    return a.meter > 0 || b.meter > 0 || (a.tag !== b.tag && this.s.beat !== WAITING && this.s.beat !== FIGHT) || super.apart(a, b);
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const L = this.L, t = this.lift, S = this.sim, box = cab(t), front = t.y + box.hy;
    if (this.s.beat === CALL && p.tag === 1) {
      // Decide once. Some riders hold their nerve until the bell.
      if (b.goal && this.s.clock <= b.wait + skill * 0.45) {
        b.goal = "";
        const on = this.load(), extra = on - t.n;
        // It is more tempting to stay when there is little to lose.
        const risk = Math.min(L.fine, p.score) / Math.max(1, L.fine);
        const crowd = extra / on * (0.7 + 0.2 * risk + 0.085 * Math.max(0, on - 4));
        const save = extra === 1 ? skill * L.rescue / Math.max(1, t.v) : 0;
        b.b = extra > 0 && this.rng() < Math.min(0.94, crowd + save) * 0.8;
      }
      return;
    }
    const roam = (speed: number) => { b.mood += (this.rng() - 0.5) * 1.5; b.mx = Math.cos(b.mood) * speed; b.my = Math.sin(b.mood) * speed; const h = hall(this.s.r); if (Math.abs(p.x) > h.hx - 1.5) b.mx = -Math.sign(p.x) * 0.5; if (p.y > h.hy - 1.3) b.my = -0.5; if (p.y < front + 0.5) b.my = 0.5; };
    if (this.s.beat !== WAITING && !(this.s.beat === FIGHT && p.tag)) { b.goal = ""; if (!p.tag) roam(0.4); return; }
    // Every ride another plan: be early, be late, or make it fall.
    if (b.goal !== `${t.a}`) { b.goal = `${t.a}`; const v = this.rng(); b.mood = v < 0.3 ? 0 : v < 0.65 - skill * 0.3 ? 1 : 2; b.wait = 0.2 + this.rng() * 1.3; b.gx = t.x + (this.rng() - 0.5) * 2 * (box.hx + 1.5); b.gy = front + 0.7 + this.rng() * 1.2; }
    const others = S.up().filter(([o]) => o !== id), out = outside(t, p.x, p.y), me = p.tag === 1, on = this.load() - (me ? 1 : 0), left = this.s.clock - lastCall(L);
    const mid = { x: Math.max(t.x - box.hx * 0.6, Math.min(t.x + box.hx * 0.6, p.x)), y: t.y };
    // Counting people who run around is hard.
    const coming = others.filter(([, q]) => !q.tag && outside(t, q.x, q.y) < 1.6 && q.my < -1).length, seen = on + coming * (skill > this.rng() ? 1 : 0) + (this.rng() < (1 - skill) * 0.9 ? (this.rng() < 0.5 ? 1 : -1) : 0), room = t.n - seen;
    const near = others.map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).filter((o) => o.d < L.reach * 0.9).sort((x, y) => x.d - y.d)[0];
    if (t.target) {
      // One place. Come when it is not too early, stand at the back, and throw out whoever stands next to you.
      const foe = others.filter(([, q]) => q.tag === 1 && q.stun <= 0).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d)[0], early = L.wait * (0.25 + b.wait * 0.4);
      if (!me && this.s.clock > early) { if (Math.hypot(b.gx - p.x, b.gy - p.y) > 0.5) go(b, p, b.gx, b.gy, 0.75); return; }
      if (foe && p.dashCd <= 0 && foe.d < 3.2 && this.rng() < 0.12 + skill * 0.5) { go(b, p, foe.q.x, foe.q.y, 0.7); b.a = foe.d < L.reach * 0.85 && foe.q.y > p.y - 1.1; return; }
      go(b, p, t.x + (b.gx - t.x) * 0.15, t.y - (skill > 0.4 ? 0.5 : -0.4), me && Math.hypot(p.x - t.x, p.y - t.y) < 0.7 ? 0 : 1);
      return;
    }
    if (me) {
      const bag = this.cases.find((c) => c.t.n && Math.hypot(c.t.x - p.x, c.t.y - p.y) < 3.4);
      // Somebody who throws everybody off can expect the same.
      if (near && near.q.dashCd > L.pause * 0.3 && p.dashCd <= 0 && this.rng() < 0.2 + skill * 0.4) { go(b, p, near.q.x, near.q.y, 0.4); b.a = true; return; }
      // That suitcase has to go.
      if (bag && room < 1 && this.rng() < 0.4 + skill * 0.5) {
        const y = bag.t.y - 1, ready = p.y < bag.t.y - 0.3 && Math.abs(p.x - bag.t.x) < 0.9;
        go(b, p, bag.t.x, ready ? bag.t.y : y, ready ? 0.6 : 1); if (ready && p.dashCd <= 0) b.a = true; return;
      }
      // Clear a place before the bell. Once it rings you can still jump clear.
      if (room < 1 && near && p.dashCd <= 0 && this.rng() < 0.05 + skill * 0.6 && near.q.y >= p.y - 0.3) { go(b, p, near.q.x, near.q.y, 0.4); b.a = true; return; }
      if (out > -box.hy * 0.5) go(b, p, mid.x, mid.y - 0.4, 0.5);
      return;
    }
    const need = Math.max(0, out) / S.W.speed + 0.25;
    if (left < need + 0.45 || (room >= 1 && (b.mood !== 1 ? left < L.wait * 0.7 : left < need + b.wait))) { go(b, p, mid.x, mid.y); return; }
    // Full. A suitcase on top of that, and it falls.
    const bag = b.mood > 0 && room < 1 && left > 0.7 ? this.cases.filter((c) => !c.t.n).map((c) => ({ c, d: Math.hypot(c.t.x - p.x, c.t.y - p.y) })).sort((x, y) => x.d - y.d)[0] : undefined;
    if (bag && bag.d < 8) {
      const o = bag.c.t, dx = t.x - o.x, dy = t.y - o.y, d = Math.hypot(dx, dy) || 1, bx = o.x - (dx / d) * 1.05, by = o.y - (dy / d) * 1.05, behind = Math.hypot(bx - p.x, by - p.y) < 0.75;
      go(b, p, behind ? o.x : bx, behind ? o.y : by); if (behind && p.dashCd <= 0 && d < L.casePush / 3.2 + box.hy) b.a = true;
      return;
    }
    // Take somebody's place, or wait for it to fall.
    const prey = others.filter(([, q]) => q.tag && q.stun <= 0).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) - (q.score > p.score ? 1 : 0) })).sort((x, y) => x.d - y.d)[0];
    if (prey && b.mood !== 1 && p.dashCd <= 0 && left > 0.9 - skill * 0.3 && (left < 3.5 || skill < this.rng())) { go(b, p, prey.q.x, prey.q.y); b.a = Math.hypot(prey.q.x - p.x, prey.q.y - p.y) < L.reach * 0.85; return; }
    const far = Math.hypot(b.gx - p.x, b.gy - p.y);
    if (far > 0.5) go(b, p, b.gx, b.gy, 0.75);
    // Full? One push from the outside and it is one too many.
    if (near && !near.q.tag && b.mood > 0 && left < 1.6 && room < 1 && near.q.y < p.y && p.dashCd <= 0 && this.rng() < 0.3 + skill * 0.3) { go(b, p, near.q.x, near.q.y, 0.4); b.a = true; }
  }
}

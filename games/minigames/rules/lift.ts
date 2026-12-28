import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves } from "./mini.ts";

// state.beat = WAITING, CALL, UP or DOWN, state.clock = seconds left of that.
// Player: tag = 1 aboard, 2 after jumping. meter = seconds in the air. dashCd = seconds until the next push.
// Thing "lift": r = size, n = how many it carries, v = what this ride is worth, a = the number of this ride, from 1. target = "last" for the last one. owner = who jumped to save it.
export const WAITING = 0, UP = 1, DOWN = 2, CALL = 3;
const GRAVITY = 54;

/** Leave time to board even when the host sets very short rides. */
export const lastCall = (l: Entry<"lift">) => Math.min(l.call, l.wait * 0.4);
export const jumpPoints = (l: Entry<"lift">, extra: number) => l.exit + (extra === 1 ? l.rescue : 0);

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
    // Whoever is on it goes along.
    if (p.alive && p.tag === 1 && G.edge === "wall" && G.solids?.length) { p.dashCd = Math.max(0, p.dashCd - dt); p.mx = p.my = p.vx = p.vy = 0; return; }
    walk(p, cmd, G, dt);
  },
  ground: (s) => ({ r: s.r, edge: "wall", solids: s.beat === WAITING ? [] : [...s.things.values()].filter((t) => t.kind === "lift") }),
};

/** The lift carries so many people, and not one more. Get on, get off, or help somebody to get on. */
export class Lift extends Mini {
  private get L() { return this.sim.content.lift.main; }
  get limit() { return this.L.rides * (this.L.wait + this.L.ride) + this.L.first + 4; }
  private lift!: Thing;
  private done = -1;
  private before = 0;

  begin(): void {
    const n = this.sim.all().length;
    this.s.r = this.sim.fit(this.L.arena);
    this.lift = this.sim.add("lift", { r: this.sim.fit(this.L.size) * (n > 8 ? 1.08 : 1) });
    this.next(n);
    this.s.clock += this.L.first;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * this.s.r * 0.84, y: Math.sin(a) * this.s.r * 0.84 }; }

  /** Not when there is no time left to get on, or off. */
  override fair(): boolean { return this.s.beat === WAITING && this.s.clock > 4.2; }
  override movable(p: Player): boolean { return this.s.beat === WAITING || !p.tag; }
  /** Another ride, with another number of places. The last one has only one. */
  private next(riders: number): void {
    const L = this.L, n = Math.max(2, riders), t = this.lift, last = t.a + 1 >= L.rides;
    t.a++;
    let many = 1;
    if (!last) for (let i = 0; i < 6; i++) { many = Math.max(1, Math.min(n - 1, Math.round(n * (0.2 + this.rng() * 0.5)))); if (many !== this.before) break; }
    this.before = t.n = many;
    t.v = last ? L.last : Math.round(2 + 8 / (many + 0.6));
    t.target = last ? "last" : ""; t.owner = "";
    this.s.beat = WAITING; this.s.clock = L.wait * (0.85 + this.rng() * 0.3);
    this.sim.do("ready", "", 0, 0, 0, many);
  }
  private on(): [string, Player][] { return this.sim.up().filter(([, p]) => p.tag === 1); }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (this.s.beat === CALL && p.tag === 1 && pressed.b) {
      const d = Math.hypot(p.x, p.y), angle = d ? Math.atan2(p.y, p.x) : p.aim;
      const land = Math.min(this.s.r - this.sim.radius, this.lift.r + this.sim.radius * 3);
      const flight = Math.min(this.L.flight, this.L.ride), speed = (land - d) / flight;
      const on = this.on().length, extra = on - this.lift.n;
      Object.assign(p, { tag: 2, meter: flight, aim: angle, stun: 0, mx: 0, my: 0,
        vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed, vz: GRAVITY * flight / 2 });
      if (extra === 1) this.lift.owner = id;
      this.sim.give(id, jumpPoints(this.L, extra));
      this.sim.do("jump", id, p.x, p.y, angle, on - 1);
      return;
    }
    if (!pressed.a || p.dashCd > 0 || p.stun > 0 || (this.s.beat !== WAITING && p.tag)) return;
    const L = this.L, S = this.sim, c = Math.cos(p.aim), n = Math.sin(p.aim);
    p.dashCd = L.pause;
    p.vx += c * L.lunge * S.W.push; p.vy += n * L.lunge * S.W.push;
    // Only the one right in front of you.
    const hit = S.up().filter(([o, q]) => o !== id && (q.tag === p.tag || this.s.beat === WAITING)).map(([o, q]) => { const dx = q.x - p.x, dy = q.y - p.y; return { o, q, dx, dy, d: Math.hypot(dx, dy) }; })
      .filter((h) => h.d < L.reach && h.dx * c + h.dy * n > h.d * 0.4).sort((x, y) => x.d - y.d)[0];
    if (hit) { S.shove(hit.q, hit.dx || 0.01, hit.dy, L.push); hit.q.stun = 0.35; S.emit({ k: "hit", id: hit.o, x: hit.q.x, y: hit.q.y, a: Math.atan2(hit.dy, hit.dx), power: 1.4 }); }
    // Pushing the air throws you forward yourself.
    if (!hit) { p.stun = L.stumble; S.shove(p, c, n, L.lunge); }
    S.do(hit ? "push" : "miss", id, p.x, p.y, p.aim);
  }

  step(dt: number): void {
    const S = this.sim, L = this.L, s = this.s, t = this.lift;
    s.clock -= dt;
    if (s.beat === WAITING) {
      for (const [id, p] of S.up()) {
        const on = Math.hypot(p.x, p.y) < t.r ? 1 : 0;
        if (on !== p.tag) { p.tag = on; S.do(on ? "on" : "off", id, p.x, p.y, 0, this.on().length); }
      }
      if (s.clock > lastCall(L) || this.done >= 0) return;
      if (s.clock > 0) {
        s.beat = CALL;
        S.do("call", "", 0, 0, 0, this.on().length);
        return;
      }
    }
    if (s.beat === CALL || s.beat === WAITING) {
      if (s.clock > 0) return;
      const on = this.on(), good = on.length <= t.n;
      s.beat = good ? UP : DOWN; s.clock = L.ride;
      S.do(good ? "up" : "down", "", 0, 0, 0, on.length);
      for (const [id, p] of on) {
        p.vx = p.vy = p.mx = p.my = 0; p.stun = 0;
        if (good) S.give(id, t.v); else { p.falls++; S.give(id, -Math.min(p.score, L.fine)); }
      }
      if (!good && L.safe) for (const [id, p] of S.up()) if (!p.tag) S.give(id, L.safe);
      return;
    }
    const k = 1 - Math.max(0, s.clock) / L.ride;
    t.z = s.beat === UP ? k * k * 13 : -Math.max(0, k - 0.12) * 17;
    for (const [, p] of this.on()) p.z = t.z;
    if (s.clock > 0) return;
    // Back over the stairs, all around.
    const on = this.on(), turn = this.rng() * 7;
    on.forEach(([id, p], i) => {
      const a = turn + (i / on.length) * 6.283, r = this.s.r * 0.86;
      Object.assign(p, { x: Math.cos(a) * r, y: Math.sin(a) * r, z: 0, vx: 0, vy: 0, mx: 0, my: 0, tag: 0, stun: 0, aim: a + Math.PI });
      S.emit({ k: "back", id, x: p.x, y: p.y });
    });
    for (const [, p] of S.up()) if (p.tag === 2) p.tag = 0;
    t.z = 0;
    if (t.a >= L.rides) { this.done = s.timer; s.beat = WAITING; s.clock = 0; } else this.next(S.up().length);
  }
  override over(): boolean { return this.done >= 0; }
  override rank(_id: string, p: Player): number[] { return [p.score]; }
  override apart(a: Player, b: Player): boolean {
    return a.meter > 0 || b.meter > 0 || (a.tag !== b.tag && this.s.beat !== WAITING) || super.apart(a, b);
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const L = this.L, t = this.lift, S = this.sim;
    if (this.s.beat === CALL && p.tag === 1) {
      // Decide once. Some riders hold their nerve until the bell.
      if (b.goal && this.s.clock <= b.wait + skill * 0.45) {
        b.goal = "";
        const on = this.on().length, extra = on - t.n;
        // It is more tempting to stay when there is little to lose.
        const risk = Math.min(L.fine, p.score) / Math.max(1, L.fine);
        const crowd = extra / on * (0.7 + 0.2 * risk + 0.085 * Math.max(0, on - 4));
        const save = extra === 1 ? skill * L.rescue / Math.max(1, t.v) : 0;
        b.b = extra > 0 && this.rng() < Math.min(0.94, crowd + save);
      }
      return;
    }
    if (this.s.beat !== WAITING) { b.goal = ""; if (!p.tag) { b.mood += (this.rng() - 0.5) * 1.5; b.mx = Math.cos(b.mood) * 0.4; b.my = Math.sin(b.mood) * 0.4; stayIn(b, p, this.s.r, 1.5); } return; }
    // Every ride another plan: be early, be late, or make it fall.
    if (b.goal !== `${t.a}`) { b.goal = `${t.a}`; const v = this.rng(); b.mood = v < 0.3 ? 0 : v < 0.65 - skill * 0.3 ? 1 : 2; b.wait = 0.2 + this.rng() * 1.3; b.gx = this.rng() * 6.283; }
    const others = S.up().filter(([o]) => o !== id), on = others.filter(([, q]) => q.tag).length, left = this.s.clock - lastCall(L), d = Math.hypot(p.x, p.y), me = p.tag === 1;
    // Counting people who run around is hard.
    const coming = others.filter(([, q]) => !q.tag && Math.hypot(q.x, q.y) < t.r + 1.6 && q.mx * q.x + q.my * q.y < -1).length, seen = on + coming * (skill > this.rng() ? 1 : 0) + (this.rng() < (1 - skill) * 0.9 ? (this.rng() < 0.5 ? 1 : -1) : 0), room = t.n - seen;
    const near = others.map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).filter((o) => o.d < L.reach * 0.9).sort((x, y) => x.d - y.d)[0];
    const edge = t.r + 0.9, wait = () => { const a = Math.atan2(p.y, p.x), far = Math.hypot(Math.cos(b.gx) * edge - p.x, Math.sin(b.gx) * edge - p.y); if (far > 0.5) go(b, p, Math.cos(a + 0.4 * Math.sign(Math.sin(b.gx - a))) * edge, Math.sin(a + 0.4 * Math.sign(Math.sin(b.gx - a))) * edge, 0.7); };
    if (me) {
      // Somebody who throws everybody off can expect the same.
      if (near && near.q.dashCd > L.pause * 0.3 && p.dashCd <= 0 && this.rng() < 0.2 + skill * 0.4) { go(b, p, near.q.x, near.q.y, 0.4); b.a = true; return; }
      // Clear a place before the bell. Once it rings you can still jump clear.
      if (room < 1 && near && p.dashCd <= 0 && this.rng() < 0.05 + skill * 0.6 && Math.hypot(near.q.x, near.q.y) >= d - 0.2) {
        go(b, p, near.q.x, near.q.y, 0.4); b.a = true; return;
      }
      if (d > t.r * 0.55) go(b, p, 0, 0, 0.5);
      return;
    }
    const need = (d - t.r) / S.W.speed + 0.25;
    if (left < need + 0.45 || (room >= 1 && (b.mood !== 1 ? left < L.wait * 0.7 : left < need + b.wait))) { go(b, p, 0, 0); if (near && Math.hypot(near.q.x, near.q.y) > d && this.rng() < 0.05) b.a = false; return; }
    // Full. Take somebody's place, or wait for it to fall.
    const prey = others.filter(([, q]) => q.tag && q.stun <= 0).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) - (q.score > p.score ? 1 : 0) })).sort((x, y) => x.d - y.d)[0];
    if (prey && b.mood !== 1 && p.dashCd <= 0 && left > 0.9 - skill * 0.3 && (left < 3.5 || skill < this.rng())) { go(b, p, prey.q.x, prey.q.y); b.a = Math.hypot(prey.q.x - p.x, prey.q.y - p.y) < L.reach * 0.85; return; }
    wait();
    // Full? One push from the outside and it is one too many.
    if (near && !near.q.tag && b.mood > 0 && left < 1.6 && room < 1 && Math.hypot(near.q.x, near.q.y) < d && p.dashCd <= 0 && this.rng() < 0.3 + skill * 0.3) { go(b, p, near.q.x, near.q.y, 0.4); b.a = true; }
  }
}

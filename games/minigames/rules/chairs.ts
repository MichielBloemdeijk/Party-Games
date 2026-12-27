import type { Brain } from "../bots.ts";
import { collide, float, sizeOf, stick, type Ground, type Mover, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Player: tag = which way around (CLOCK or COUNTER), meter = how full the extinguisher is, 0..1, score = laps so far, hold = "done" after the finish.
// state.clock = how many laps. Thing "tank": a full extinguisher to pick up, n = 1 when it is there. Thing "plant": in the way.
export const CLOCK = 1, COUNTER = 2;
export const wayOf = (tag: number) => (tag === COUNTER ? -1 : 1);

// ---- the track goes around the middle, and is the same for the rules and the picture
/** How far the middle of the track is from the middle of the office, in direction t. */
export const track = (r: number, t: number) => r * 0.7 * (1 + 0.15 * Math.cos(2 * t) + 0.1 * Math.cos(3 * t + 1.1));
/** Half the width of the track. */
export const wide = (r: number) => r * 0.155;
/** Which way the track goes in direction t, clockwise on screen. */
export function along(r: number, t: number): number {
  const e = 0.01, a = track(r, t - e), b = track(r, t + e);
  return Math.atan2(b * Math.sin(t + e) - a * Math.sin(t - e), b * Math.cos(t + e) - a * Math.cos(t - e));
}
/** Bounces off the low walls on both sides. */
function walls(p: Mover, G: Ground, bounce: number): void {
  const d = Math.hypot(p.x, p.y) || 0.01, t = Math.atan2(p.y, p.x), way = along(G.r, t), nx = -Math.sin(way), ny = Math.cos(way);
  // How far from the middle line, measured straight across the track.
  const out = Math.sign(nx * p.x + ny * p.y) || 1, slant = Math.abs(nx * (p.x / d) + ny * (p.y / d)), off = (d - track(G.r, t)) * slant, most = wide(G.r) - sizeOf(G.world);
  if (Math.abs(off) <= most) return;
  const side = Math.sign(off) * out, deep = Math.abs(off) - most;
  p.x -= nx * side * deep; p.y -= ny * side * deep;
  const v = (p.vx * nx + p.vy * ny) * side;
  if (v > 0) { p.vx -= nx * side * v * (1 + bounce); p.vy -= ny * side * v * (1 + bounce); }
}

const tune = { thrust: 14, drag: 0.9, burn: 2, refill: 2, turn: 7, feet: 3 };
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  p.stun = Math.max(0, p.stun - dt);
  if (G.frozen) return;
  const s = stick(cmd), W = G.world;
  if (s.far > 0.1) { const off = Math.atan2(Math.sin(Math.atan2(s.y, s.x) - p.aim), Math.cos(Math.atan2(s.y, s.x) - p.aim)), most = tune.turn * dt; p.aim += Math.max(-most, Math.min(most, off)); }
  if (cmd.a && p.meter > 0) {
    p.meter = Math.max(0, p.meter - dt / tune.burn);
    p.vx += Math.cos(p.aim) * tune.thrust * dt; p.vy += Math.sin(p.aim) * tune.thrust * dt;
  } else if (!cmd.a) p.meter = Math.min(1, p.meter + dt / tune.refill);
  // Shuffling with your feet, for when it is empty.
  const most = tune.feet * (W.speed / 5.4) * p.pace, v = p.vx * s.x + p.vy * s.y;
  if (s.far > 0.1 && v < most) { p.vx += s.x * 9 * dt; p.vy += s.y * 9 * dt; }
  const k = Math.exp(-tune.drag * (0.4 + 0.6 * W.grip) * dt);
  p.vx *= k; p.vy *= k;
  p.x += p.vx * dt; p.y += p.vy * dt;
  collide(p, G, 0.5);
  walls(p, G, 0.45);
};
export const chairMoves: Moves = {
  step,
  ground(s, c) {
    const C = c.chairs.main;
    Object.assign(tune, { thrust: C.thrust, drag: C.drag, burn: C.burn, refill: C.refill, turn: C.turn, feet: C.feet });
    return { r: s.r, edge: "open", solids: [...s.things.values()].filter((t) => t.kind === "plant") };
  },
};

/** A race on office chairs. The extinguisher blows you forward, and half of the people go the other way around. */
export class Chairs extends Mini {
  private get C() { return this.sim.content.chairs.main; }
  get limit() { return this.C.time; }
  private at = new Map<string, { t: number; far: number }>();
  private finished = new Map<string, number>();
  private first = Infinity;
  private tanks: { t: Thing; wait: number }[] = [];
  private plants: Thing[] = [];
  private start = -Math.PI / 2;

  begin(): void {
    const S = this.sim, r = (this.s.r = S.fit(this.C.office)), w = wide(r);
    this.s.clock = this.C.laps + (S.all().length < 5 ? 1 : 0);
    const on = (t: number, off: number) => { const d = track(r, t) + off * w; return { x: Math.cos(t) * d, y: Math.sin(t) * d }; };
    for (let i = 0; i < 6; i++) { const t = this.start + ((i + 1) / 7) * Math.PI * 2; this.tanks.push({ t: S.add("tank", { ...on(t, i % 2 ? 0.45 : -0.45), n: 1, r: 0.5 }), wait: 0 }); }
    for (let i = 0; i < 5; i++) { const t = this.start + ((i + 1) / 6) * Math.PI * 2 + 0.12; this.plants.push(S.add("plant", { ...on(t, (this.rng() - 0.5) * 0.7), r: 0.5, n: i })); }
  }
  override spot(n: number, of: number) {
    // Everybody has the same distance to go. The two sides start back to back.
    const way = n % 2 ? -1 : 1, k = Math.floor(n / 2), row = Math.floor(k / 3), lanes = Math.min(3, Math.ceil(of / 2) - row * 3), t = this.start + way * (0.1 + row * 0.13), r = this.s.r, d = track(r, t) + (lanes > 1 ? ((k % 3) / (lanes - 1) - 0.5) * 1.2 : 0) * wide(r);
    return { x: Math.cos(t) * d, y: Math.sin(t) * d, aim: along(r, t) + (way < 0 ? Math.PI : 0) };
  }
  override ready(): void { this.sim.all().forEach(([id, p], i) => { p.tag = i % 2 ? COUNTER : CLOCK; p.meter = 1; this.at.set(id, { t: Math.atan2(p.y, p.x), far: 0 }); }); }
  override blocks() { return this.plants; }

  override get push(): number { return this.C.drag * this.sim.W.push; }
  override act(id: string, p: Player, cmd: Command): void {
    if (!cmd.a || p.meter <= 0) return;
    // The foam blows away whoever is behind you.
    const C = this.C, bx = -Math.cos(p.aim), by = -Math.sin(p.aim);
    for (const [o, q] of this.sim.up()) {
      if (o === id) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01;
      if (d < C.foam && (dx * bx + dy * by) / d > 0.8) { const k = C.foamPush * this.sim.W.push * (1 - (d / C.foam) * 0.6) / 60; q.vx += bx * k; q.vy += by * k; }
    }
  }

  step(dt: number): void {
    const S = this.sim, now = this.s.timer;
    for (const h of this.tanks) {
      if (!h.t.n) { if ((h.wait -= dt) <= 0) h.t.n = 1; continue; }
      const got = S.up().find(([, p]) => Math.hypot(p.x - h.t.x, p.y - h.t.y) < h.t.r + S.radius + 0.15);
      if (!got) continue;
      h.t.n = 0; h.wait = this.C.tankBack;
      got[1].meter = 1;
      S.do("tank", got[0], h.t.x, h.t.y);
    }
    for (const [id, p] of S.up()) {
      const a = this.at.get(id), t = Math.atan2(p.y, p.x);
      if (!a || p.hold) continue;
      const lap = Math.floor(a.far);
      a.far += (Math.atan2(Math.sin(t - a.t), Math.cos(t - a.t)) * wayOf(p.tag)) / (Math.PI * 2);
      a.t = t;
      p.score = Math.max(0, a.far);
      if (a.far >= this.s.clock) {
        p.hold = "done"; p.score = this.s.clock; this.finished.set(id, now); this.first = Math.min(this.first, now);
        S.do("finish", id, p.x, p.y, 0, this.finished.size);
      } else if (Math.floor(a.far) > lap && lap >= 0) S.do("lap", id, p.x, p.y, 0, Math.floor(a.far));
    }
  }
  override over(): boolean { const n = this.sim.all().length; return this.finished.size >= Math.max(1, n - 1) || this.s.timer > this.first + this.C.after; }
  override rank(id: string, p: Player): number[] { const f = this.finished.get(id); return [f === undefined ? 0 : 1e6 - f, p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const r = this.s.r, way = wayOf(p.tag), t = Math.atan2(p.y, p.x), w = wide(r), v = Math.hypot(p.vx, p.vy);
    // Everybody keeps to their own right, unless something is there.
    if (this.rng() < 0.12) b.gx = (this.rng() - 0.3) * way * 0.9;
    const ahead = t + (way * (2.2 + v * 0.42)) / track(r, t);
    let lane = b.gx * w * 0.6;
    const near = (x: number, y: number) => { const dt = Math.atan2(Math.sin(Math.atan2(y, x) - t), Math.cos(Math.atan2(y, x) - t)) * way; return dt > 0 && dt * track(r, t) < 5.5 ? Math.hypot(x, y) - track(r, Math.atan2(y, x)) : null; };
    if (this.rng() < 0.4 + skill * 0.6) {
      const things = [...this.plants, ...this.sim.up().filter(([o, q]) => o !== id && q.tag !== p.tag).map(([, q]) => q)];
      for (const o of things) { const off = near(o.x, o.y); if (off !== null && Math.abs(off - lane) < 1.4) lane = off + (off > 0 ? -1.8 : 1.8); }
      if (p.meter < 0.5) for (const { t: o } of this.tanks) { const off = o.n ? near(o.x, o.y) : null; if (off !== null) { lane = off; break; } }
    }
    const d = track(r, ahead) + Math.max(-w * 0.75, Math.min(w * 0.75, lane)), tx = Math.cos(ahead) * d - p.x, ty = Math.sin(ahead) * d - p.y, l = Math.hypot(tx, ty) || 1;
    // Steer against the drift.
    const mx = (tx / l) * (6 + v) - p.vx * (0.35 + skill * 0.45), my = (ty / l) * (6 + v) - p.vy * (0.35 + skill * 0.45), m = Math.hypot(mx, my) || 1;
    b.mx = mx / m; b.my = my / m;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(b.my, b.mx) - p.aim), Math.cos(Math.atan2(b.my, b.mx) - p.aim)));
    if (p.meter < 0.04) b.mood = 1; else if (p.meter > 0.45 + skill * 0.2) b.mood = 0;
    b.a = !b.mood && off < 0.7 && !p.hold;
  }
}

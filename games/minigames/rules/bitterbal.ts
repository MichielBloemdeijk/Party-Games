import { go, stayIn, type Brain } from "../bots.ts";
import { walk, type Ground, type Step } from "../move.ts";
import { IDLE, type Command, type Player, type Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// Player: tag = what you are doing (REACHING, HOLDING, BURNT, TAKEN), meter = seconds left of that, or until the next bite. hold = the ball it is about.
// Thing "mat": a beer mat on which balls are served. a = 1 for the golden one in the middle, that only gets the last one.
// Thing "ball": n = FLYING, HOT, READY, LOOSE or HELD, v = what is left to eat, a = when it cools while HOT, otherwise what it was worth at most, owner = who has it, target = "last" for the last one. While FLYING, v = seconds until it lands.
// A ball ripens in three steps that you can see: small, golden and ripe. A ball without a mat is a crumb of whoever leads, or a treat from the cook for whoever is last.
// Thing "hand": the guest at the table. n = 1 while it is coming for the spot at (x, y), v = seconds until it is there. target = who it took.
// state.beat = 1 once the last one is served.
export const REACHING = 1, HOLDING = 2, BURNT = 3, TAKEN = 4;
export const FLYING = 1, HOT = 2, READY = 3, LOOSE = 4, HELD = 5;
/** The part of the time in the hands of the guest after which it spits you out. */
export const SPIT = 0.66;
/** Half of the width of a ball that lies on a mat. */
export const BALL = 0.55;
/** What a ball on a mat is worth in each of its three steps. */
export const worthOf = (B: Entry<"bitterbal">, step: number) => [B.young, B.golden, B.most][step];
export const stepOf = (B: Entry<"bitterbal">, v: number) => (v >= B.most ? 2 : v >= B.golden ? 1 : 0);

/** Which snack a press will reach, including one that would burn you. */
export function grabTarget(s: Seen, p: Player, radius: number, reach: number): string {
  let nearest = "", most = BALL + radius + reach;
  for (const [id, t] of s.things) {
    if (t.kind !== "ball" || t.n < HOT || t.n > LOOSE || t.z > 1.2) continue;
    const d = Math.hypot(t.x - p.x, t.y - p.y);
    if (d < most) { nearest = id; most = d; }
  }
  return nearest;
}

type Table = Ground & { B: Entry<"bitterbal">; };
const step: Step = (p, cmd, G, dt) => {
  const { B } = G as Table;
  if (p.alive && !G.frozen) {
    // The guest has you between two fingers. Only the server knows where you go.
    if (p.tag === TAKEN) return;
    if (p.tag && (p.tag !== HOLDING || cmd.a)) p.meter = Math.max(0, p.meter - dt);
    p.pace = p.tag === HOLDING ? (cmd.a ? B.eatPace : B.carryPace) : p.tag === BURNT ? 1.25 : 1;
  }
  walk(p, p.tag === REACHING ? IDLE : cmd, G, dt);
};
export const bitterbalMoves: Moves = {
  step,
  ground: (s, c) => ({ r: s.r, edge: "wall", dash: "b", B: c.bitterbal.main, solids: [...s.things.values()].filter((t) => t.kind === "ball" && (t.n === HOT || t.n === READY)).map((t) => ({ x: t.x, y: t.y, r: BALL * 0.8 })) }) as Omit<Ground, "world" | "frozen">,
};

interface Ball { id: string; t: Thing; mat: Mat | null; wait: number; vx: number; vy: number; vz: number; ripe: number; age: number; step: number; /** 1 when it comes out of the fryer, 0 when you can eat it at once. */ heat: number }
interface Mat { t: Thing; ball: Ball | null; wait: number }

/** The longer it lies there, the more it is worth. Eating takes time, and everybody can knock it out of your hands. */
export class Bitterbal extends Mini {
  private get B() { return this.sim.content.bitterbal.main; }
  get limit() { return this.B.time; }
  private mats: Mat[] = [];
  private balls: Ball[] = [];
  private hand!: Thing;
  private guest = 0;
  private dashing = new Map<string, { cd: number; left: number }>();
  /** How much somebody ate of the ball in their hands. */
  private eaten = new Map<string, number>();
  private flight = new Map<string, { t: number; x1: number; y1: number }>();
  private lastDone = false;
  private treat = 0;

  begin(): void {
    const S = this.sim, B = this.B, many = Math.max(2, Math.round(S.all().length / B.perMat));
    const r = (this.s.r = S.fit(B.arena));
    const mat = (x: number, y: number, size: number, last: number, wait: number) => this.mats.push({ t: S.add("mat", { x, y, r: size, a: last }), ball: null, wait });
    mat(0, 0, 1.25, 1, B.time - B.last);
    for (let i = 0; i < many; i++) { const a = (i / many) * Math.PI * 2 - Math.PI / 2 + 0.5; mat(Math.cos(a) * r * 0.58, Math.sin(a) * r * 0.58, 0.95, 0, 0.2 + i * 0.8); }
    this.hand = S.add("hand", { y: -99 });
    this.guest = B.guest; this.treat = B.treat;
  }
  override spot(n: number, of: number) { const a = ((n + 0.5) / of) * Math.PI * 2, r = this.s.r * 0.86; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; }
  override blocks() { return this.balls.filter(({ t }) => t.n >= HOT && t.n <= LOOSE).map(({ t }) => t); }
  override movable(p: Player): boolean { return p.tag !== TAKEN; }

  private find(id: string): Ball | undefined { return this.balls.find((b) => b.id === id); }
  private serve(m: Mat): void {
    const S = this.sim, last = m.t.a > 0;
    // Things have ids of their own, so ask which one this got.
    const t = S.add("ball", { x: m.t.x, y: m.t.y, r: BALL, n: FLYING, v: this.B.fly, target: last ? "last" : "" }), id = [...this.s.things.keys()].at(-1)!;
    this.balls.push((m.ball = { id, t, mat: m, wait: 0, vx: 0, vy: 0, vz: 0, ripe: 0, age: 0, step: 0, heat: last ? 0 : 1 }));
    if (last) this.s.beat = 1;
    S.do(last ? "last" : "serve", "", t.x, t.y);
  }
  /** Whoever is ahead of everybody else by at least so much. */
  private leader(by = 1): [string, Player] | undefined { const [a, b] = this.sim.all().sort((x, y) => y[1].score - x[1].score); return a && a[1].alive && a[1].score - (b?.[1].score ?? 0) >= by ? a : undefined; }
  /** A ball that is nobody's: it rolls around until somebody picks it up. */
  private spare(x: number, y: number, v: number, wait = 0): Ball {
    const t = this.sim.add("ball", { x, y, r: BALL, n: wait ? FLYING : LOOSE, v: wait || v, a: v }), b: Ball = { id: [...this.s.things.keys()].at(-1)!, t, mat: null, wait: 0, vx: 0, vy: 0, vz: 0, ripe: 0, age: 0, step: 0, heat: 0 };
    this.balls.push(b); return b;
  }
  private gone(b: Ball): void { if (b.mat) { b.mat.ball = null; b.mat.wait = this.B.pause; b.mat = null; } }
  private drop(b: Ball): void { this.gone(b); this.balls.splice(this.balls.indexOf(b), 1); this.sim.remove(b.t); if (b.t.target) this.lastDone = true; }
  /** Seconds for the next bite. Whoever was impatient has to blow on it first, and whoever is far ahead has a full belly. */
  private chew(b: Ball, p: Player): number {
    let next = 0; for (const [, q] of this.sim.all()) if (q !== p && q.score > next) next = q.score;
    const hurry = b.t.target && this.B.time - this.s.timer < this.B.hurry ? 0.5 : 1;
    return this.B.chew * hurry * (1 + b.heat * this.B.blow) * (1 + this.B.fullSlow * Math.max(0, Math.min(1, (p.score - next) / this.B.fullLead)));
  }
  /** It rolls away, for whoever is there first. */
  private loosen(b: Ball, dx: number, dy: number, speed: number): void {
    this.gone(b);
    const d = Math.hypot(dx, dy) || 1;
    b.t.n = LOOSE; b.t.owner = ""; b.t.z = Math.max(b.t.z, 0.6); b.vx = (dx / d) * speed; b.vy = (dy / d) * speed; b.vz = b.t.target ? this.B.pop * 1.25 : this.B.pop;
  }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    const S = this.sim, B = this.B, d = this.dashing.get(id) ?? { cd: 0, left: 0 };
    d.left = p.dashCd > d.cd ? 0.4 : d.left - dt; d.cd = p.dashCd; this.dashing.set(id, d);
    if (p.tag === HOLDING) {
      const b = this.find(p.hold);
      if (!b) { p.tag = 0; p.hold = ""; return; }
      if (!cmd.a || p.meter > 0 || p.stun > 0) return;
      const bite = Math.min(b.t.v, b.t.target ? B.lastBite : B.bite), had = (this.eaten.get(id) ?? 0) + bite;
      S.give(id, bite, ""); b.t.v -= bite; p.meter = this.chew(b, p); this.eaten.set(id, had);
      S.do("bite", id, p.x, p.y, 0, Math.round(had));
      if (b.t.v < 0.5) { this.drop(b); this.done(id, p, had); p.tag = 0; p.hold = ""; S.do("ate", id, p.x, p.y, 0, Math.round(had)); }
      return;
    }
    if (!pressed.a || p.tag || p.stun > 0) return;
    const b = this.find(grabTarget(this.s, p, S.radius, B.reach));
    // A hand in the air takes time too, so timing is better than hammering.
    if (!b) { p.tag = REACHING; p.meter = B.miss; p.hold = ""; return void S.do("miss", id, p.x, p.y); }
    // What rolls around is for whoever is there first.
    const rolls = b.t.n === LOOSE;
    p.tag = REACHING; p.meter = rolls ? B.pick : B.grab; p.hold = b.id;
    p.aim = Math.atan2(b.t.y - p.y, b.t.x - p.x);
    S.do("reach", id, p.x, p.y);
    if (b.t.n === HOT) return void this.burn(id, p, b.t, B.burn);
    // Somebody else has a hand there already. Two hands is nobody's, and a third one runs off with it.
    const hands = S.up().filter(([, q]) => q.tag === REACHING && q.hold === b.id);
    if (hands.length < 2 || rolls) return;
    for (const [o, q] of hands) this.burn(o, q, b.t, B.burn);
    S.do("clash", id, b.t.x, b.t.y);
    const a = this.rng() * 6.283;
    this.loosen(b, Math.cos(a), Math.sin(a), 5);
  }
  /** Shows what somebody got out of it in the end. */
  private done(id: string, p: Player, had: number): void { if (had >= 1) this.sim.do("had", id, p.x, p.y, 0, Math.round(had)); this.eaten.delete(id); }
  private burn(id: string, p: Player, t: Thing, cost: number): void {
    p.tag = BURNT; p.meter = this.B.burnTime; p.stun = 0.45; p.hold = "";
    this.sim.shove(p, p.x - t.x, p.y - t.y, 9);
    this.sim.give(id, -Math.min(p.score, cost), "");
    this.sim.do("burn", id, p.x, p.y);
  }
  private knock(id: string, p: Player, dx: number, dy: number, by: string): void {
    const b = p.tag === HOLDING ? this.find(p.hold) : undefined;
    if (p.tag === HOLDING || p.tag === REACHING) { p.tag = 0; p.meter = 0; p.hold = ""; }
    // Somebody who is ahead always has some crumbs in their pockets.
    if (!b) { const lead = by && p.score >= this.B.crumb && this.leader()?.[0] === id; if (lead) { const c = this.spare(p.x, p.y, this.B.crumb); this.sim.give(id, -this.B.crumb, ""); this.loosen(c, dx, dy, 5); this.sim.do("crumb", id, p.x, p.y, 0, this.B.crumb); } return; }
    this.done(id, p, this.eaten.get(id) ?? 0);
    const side = (this.rng() - 0.5) * 1.6, d = Math.hypot(dx, dy) || 1;
    this.loosen(b, dx / d - (dy / d) * side, dy / d + (dx / d) * side, 6.5);
    this.sim.do("knock", id, p.x, p.y, Math.atan2(dy, dx), Math.round(b.t.v));
    if (by) this.sim.do("tackle", by, p.x, p.y);
  }
  override touch(ida: string, a: Player, idb: string, b: Player): void {
    const fast = (id: string) => (this.dashing.get(id)?.left ?? 0) > 0;
    for (const [id, p, by, q] of [[ida, a, idb, b], [idb, b, ida, a]] as const) {
      if (!fast(by) || fast(id) || p.tag === TAKEN || p.shield > 0) continue;
      this.dashing.get(by)!.left = 0;
      const dx = p.x - q.x || 0.01, dy = p.y - q.y;
      const had = p.tag === HOLDING;
      this.knock(id, p, dx, dy, by);
      this.sim.shove(p, dx, dy, this.B.tackle); p.stun = Math.max(p.stun, had ? this.B.floor : 0.35);
      this.sim.emit({ k: "hit", id, x: p.x, y: p.y, a: Math.atan2(dy, dx), power: 1.8 });
    }
  }

  step(dt: number): void {
    const S = this.sim, B = this.B, now = this.s.timer, ending = now > B.time - B.last;
    for (const m of this.mats) if (!m.ball && (m.wait -= dt) <= 0 && (m.t.a ? !this.s.beat : !ending)) this.serve(m);
    if (!ending && (this.treat -= dt) <= 0) this.cook();
    for (const b of [...this.balls]) {
      const t = b.t, last = t.target !== "";
      if (t.n === FLYING) {
        if ((t.v -= dt) > 0) continue;
        if (!b.mat) { t.v = t.a; b.vz = 5; t.n = LOOSE; S.do("land", "", t.x, t.y); continue; }
        t.n = HOT; b.wait = B.hot * (last ? 1.8 : 0.8 + this.rng() * 0.6); t.v = last ? B.lastWorth : B.young; t.a = now + b.wait; S.do("land", "", t.x, t.y, 0, last ? 1 : 0);
      } else if (t.n === HOT) { if ((b.wait -= dt) <= 0) { t.n = READY; t.a = last ? B.lastWorth : B.most; S.do("cool", "", t.x, t.y, 0, last ? 1 : 0); } }
      else if (t.n === READY) {
        if (last) continue;
        b.age += dt; const step = b.age > B.toGolden + B.toRipe ? 2 : b.age > B.toGolden ? 1 : 0;
        b.heat = [0.8, 0.3, 0][step];
        if (step > b.step) { b.step = step; t.v = Math.max(t.v, worthOf(B, step)); S.do("ripe", "", t.x, t.y, 0, step); }
        if (step === 2) b.ripe += dt;
      } else if (t.n === LOOSE) {
        t.x += b.vx * dt; t.y += b.vy * dt; t.z = Math.max(0, t.z + b.vz * dt); b.vz -= 26 * dt;
        if (t.z <= 0 && b.vz < 0) { b.vz = b.vz < -3 ? -b.vz * 0.45 : 0; if (b.vz) S.do("bounce", "", t.x, t.y); }
        const slow = Math.exp(-(t.z > 0 ? 0.4 : 1.7) * dt), d = Math.hypot(t.x, t.y), far = this.s.r - 0.45; b.vx *= slow; b.vy *= slow;
        if (d > far) { const nx = t.x / d, ny = t.y / d, v = b.vx * nx + b.vy * ny; t.x = nx * far; t.y = ny * far; if (v > 0) { b.vx -= 1.7 * v * nx; b.vy -= 1.7 * v * ny; } }
      } else if (t.n === HELD) { const p = this.s.players.get(t.owner); if (!p?.alive || p.hold !== b.id) this.loosen(b, this.rng() - 0.5, this.rng() - 0.5, 3); else { t.x = p.x; t.y = p.y; t.z = p.z; } }
    }
    for (const [id, p] of S.up()) {
      if (p.tag === REACHING) {
        if (!p.hold) { if (p.meter <= 0) p.tag = 0; continue; }
        const b = this.find(p.hold);
        // A push makes you let go.
        if (!b || b.t.n === HELD || Math.hypot(p.vx, p.vy) > 3) { p.tag = 0; p.meter = 0; p.hold = ""; continue; }
        if (p.meter > 0) continue;
        this.gone(b);
        b.t.n = HELD; b.t.owner = id; b.t.v = Math.round(b.t.v); p.tag = HOLDING; p.meter = this.chew(b, p); this.eaten.set(id, 0); if (b.t.target) p.shield = Math.max(p.shield, B.mercy);
        S.do("take", id, p.x, p.y, 0, b.t.v);
      } else if (p.tag === BURNT && p.meter <= 0) p.tag = 0;
      else if (p.tag === TAKEN) this.fly(id, p, dt);
    }
    this.reachIn(dt, ending);
  }

  /** The cook has a soft spot for whoever is last, and throws them one. */
  private cook(): void {
    const S = this.sim, B = this.B, all = S.up().sort((a, b) => a[1].score - b[1].score), [id, p] = all[0] ?? [];
    this.treat = B.treat * (0.8 + this.rng() * 0.4);
    if (!p || all.length < 2 || all.at(-1)![1].score - p.score < B.crumb) return;
    const far = Math.hypot(p.x, p.y) || 1, k = Math.min(1, (this.s.r * 0.8) / far), side = this.rng() - 0.5;
    this.spare(p.x * k + side, p.y * k + 0.6, B.golden, B.fly); S.do("treat", id, p.x, p.y);
  }

  /** The guest is hungry too. It wants the best one on the table, and it does not look very well. */
  private reachIn(dt: number, ending: boolean): void {
    const S = this.sim, B = this.B, h = this.hand;
    if (!h.n) {
      const lying = this.balls.filter(({ t }) => (t.n === READY || (t.n === LOOSE && t.z <= 0)) && !t.target), ripe = lying.find((b) => b.ripe > B.patience);
      if ((this.guest -= dt) > 0 && !ripe) return;
      // In the end it comes for whoever has the last one.
      const best = ripe ?? lying.sort((x, y) => y.t.v - x.t.v)[0], ahead = !ripe && this.rng() < B.greedy ? this.leader(B.most) : undefined, who = ending ? this.balls.find(({ t }) => t.target && t.n === HELD)?.t : (!ripe && this.rng() < B.greedy && this.balls.find(({ t }) => t.n === HELD && t.v > 2)?.t) || ahead?.[1] || best?.t;
      if (!who || (ending && B.time - this.s.timer < 3)) return;
      this.guest = B.guest * (ending ? 0.5 : 0.8 + this.rng() * 0.4);
      Object.assign(h, { n: 1, x: who.x, y: who.y, v: B.warn, target: "" });
      return void S.do("guest", "", h.x, h.y);
    }
    if (h.n > 1) { if ((h.v -= dt) <= 0) { h.n = 0; h.target = ""; } return; }
    if ((h.v -= dt) > 0) return;
    const ball = this.balls.find(({ t }) => t.n >= HOT && t.n <= LOOSE && !t.target && Math.hypot(t.x - h.x, t.y - h.y) < B.fingers), near = S.up().map(([id, p]) => ({ id, p, d: Math.hypot(p.x - h.x, p.y - h.y) })).filter((o) => o.d < B.fingers + 0.3 && o.p.tag !== TAKEN && o.p.shield <= 0).sort((x, y) => x.d - y.d);
    h.n = 2; h.v = B.air;
    // Whoever stands in the ring goes first. A ball only when it is alone.
    if (ball && !near.length) { S.do("gobble", "", h.x, h.y, 0, Math.round(ball.t.v)); this.drop(ball); }
    else if (near[0]) {
      const { id, p } = near.shift()!, a = this.rng() * 6.283, r = this.s.r * (0.35 + this.rng() * 0.4);
      this.knock(id, p, p.x - h.x || 0.1, p.y - h.y, "");
      Object.assign(p, { tag: TAKEN, meter: B.air, hold: "", stun: 0, vx: 0, vy: 0, mx: 0, my: 0 });
      this.flight.set(id, { t: 0, x1: Math.cos(a) * r, y1: Math.sin(a) * r });
      h.target = id;
      S.do("snatch", id, h.x, h.y);
    } else S.do("snap", "", h.x, h.y);
    for (const o of near) S.shove(o.p, o.p.x - h.x || 0.1, o.p.y - h.y, 9);
  }
  /** To its mouth, chewed on, and spat out somewhere else. Nobody can reach you until you fly back. */
  private fly(id: string, p: Player, dt: number): void {
    const f = this.flight.get(id)!, B = this.B; f.t += dt; p.meter = Math.max(0, B.air - f.t);
    const u = f.t / B.air;
    if (u < SPIT) p.z = 30; else { p.x = f.x1; p.y = f.y1; p.z = 0; }
    if (u < 1) return;
    Object.assign(p, { tag: 0, z: 0, meter: 0, stun: 0.4, shield: 0.8 }); this.flight.delete(id);
    this.sim.do("splat", id, p.x, p.y);
  }
  /** Over as soon as the last one is eaten. */
  override over(): boolean { return super.over() || this.lastDone; }
  /** Only points count, so with a tie nobody has to play for hearts. */
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, B = this.B, clever = this.rng() < skill, others = S.up().filter(([o, q]) => o !== id && q.tag !== TAKEN), far = (q: { x: number; y: number }) => Math.hypot(q.x - p.x, q.y - p.y);
    if (p.tag === TAKEN) return;
    const close = others.map(([o, q]) => ({ o, q, d: far(q) })).sort((x, y) => x.d - y.d);
    // Out of the shadow of the hand.
    const scared = this.hand.n === 1 && far(this.hand) < B.fingers + 0.9 && this.hand.v < 0.5 + skill * 1.1;
    if (p.tag === HOLDING) {
      const ball = this.find(p.hold), left = ball?.t.v ?? 0, hunters = close.filter((o) => o.q.tag !== HOLDING && o.q.tag !== REACHING && o.d < 4.2), one = hunters[0];
      b.mx = b.my = 0;
      for (const o of hunters) { b.mx += (p.x - o.q.x) / (o.d * o.d + 0.1); b.my += (p.y - o.q.y) / (o.d * o.d + 0.1); }
      if (scared) go(b, p, this.hand.x, this.hand.y, -1);
      else { const l = Math.hypot(b.mx, b.my); if (l > 0.01) { b.mx /= l; b.my /= l; } else { b.mx = b.my = 0; } }
      b.a = !scared && (!one || one.d > (ball?.t.target ? 1.1 : 1.5 + skill * 1.2) || left <= B.bite * 1.5 || (!clever && this.rng() < 0.6));
      if (one && one.d < 2 && one.q.dashCd <= 0.3 && p.dashCd <= 0 && this.rng() < skill * 0.35) b.b = true;
      return void stayIn(b, p, this.s.r, 2.4);
    }
    if (scared) { go(b, p, this.hand.x, this.hand.y, -1); return void stayIn(b, p, this.s.r); }
    // Whoever is far ahead gets no rest.
    const first = this.leader(B.golden)?.[0], rich = clever && first && first !== id ? close.find((o) => o.o === first && o.q.tag !== HOLDING && o.d < 2.8) : undefined;
    if (rich && !p.tag && p.dashCd <= 0 && this.rng() < 0.12) { go(b, p, rich.q.x + rich.q.mx * 0.2, rich.q.y + rich.q.my * 0.2); b.b = true; return; }
    const holder = close.filter((o) => o.q.tag === HOLDING).map((o) => ({ ...o, v: this.find(o.q.hold)?.t.v ?? 0 })).filter((o) => o.v >= 2).map((o) => ({ ...o, rich: o.o === first })).sort((x, y) => y.v + (y.rich ? 4 : 0) - x.v - (x.rich ? 4 : 0) - (y.d - x.d) * 0.8)[0];
    // Not with everybody after the same one, while others lie there for nobody.
    const crowd = holder ? others.filter(([, q]) => q !== holder.q && q.tag !== HOLDING && Math.hypot(q.x - holder.q.x, q.y - holder.q.y) < holder.d).length : 0, free = this.balls.filter(({ t }) => t.n === READY && t.v >= B.most && far(t) < 9 && !others.some(([, q]) => Math.hypot(q.x - t.x, q.y - t.y) < 1.8)).sort((x, y) => far(x.t) - x.t.v * 0.5 - far(y.t) + y.t.v * 0.5)[0];
    if (free && !p.tag && (!holder || crowd > 1 || free.t.v > holder.v)) { go(b, p, free.t.x, free.t.y); if (far(free.t) < BALL + S.radius + B.reach * 0.7) b.a = true; return; }
    if (holder && crowd < (holder.rich ? 4 : 3) && p.tag !== BURNT && (holder.d < 4.5 || holder.v >= B.golden)) {
      go(b, p, holder.q.x + holder.q.mx * 0.25, holder.q.y + holder.q.my * 0.25);
      if (holder.d < 2.9 && p.dashCd <= 0 && this.rng() < 0.3 + skill * 0.6) b.b = true;
      return;
    }
    if (p.tag === BURNT) { b.mood += (this.rng() - 0.5) * 1.8; b.mx = Math.cos(b.mood) * 0.6; b.my = Math.sin(b.mood) * 0.6; return void stayIn(b, p, this.s.r); }
    const loose = this.balls.filter((o) => o.t.n === LOOSE && o.t.v >= 1).sort((x, y) => far(x.t) - y.t.v * 0.2 - far(y.t) + x.t.v * 0.2)[0];
    if (loose && far(loose.t) < 8) { go(b, p, loose.t.x, loose.t.y); if (far(loose.t) < BALL + S.radius + B.reach * 0.8 && loose.t.z < 1 && !p.tag) b.a = this.rng() < 0.6 + skill * 0.4; return; }
    const lying = this.balls.filter((o) => o.t.n >= FLYING && o.t.n <= READY);
    if (!lying.length) {
      b.mood += (this.rng() - 0.5) * 1.8;
      if (this.s.timer > B.time - B.last - 4) go(b, p, 0, 0, Math.hypot(p.x, p.y) > 2.6 ? 0.8 : 0); else { b.mx = Math.cos(b.mood) * 0.5; b.my = Math.sin(b.mood) * 0.5; }
      return void stayIn(b, p, this.s.r);
    }
    // The one with the most on it for the fewest hands.
    const worth = ({ id: ball, t }: Ball) => (t.n === FLYING ? B.young : t.v) + 2 - far(t) * 0.45 - others.filter(([, q]) => Math.hypot(q.x - t.x, q.y - t.y) < 2.6).length * 0.7 + (b.goal === ball ? 1.5 : 0);
    const at = lying.sort((x, y) => worth(y) - worth(x))[0], { t } = at;
    if (b.goal !== at.id) { b.goal = at.id; b.wait = this.rng(); b.gx = clever ? (this.rng() < 0.6 ? B.most : B.golden) : [B.young, B.golden, B.golden, B.most][Math.floor(this.rng() * 4)]; }
    const d = far(t), on = d < BALL + S.radius + B.reach * 0.7;
    if (!on) go(b, p, t.x, t.y);
    else { const side = close.find((o) => o.d < 1.1); if (side) go(b, p, side.q.x, side.q.y, -0.25); }
    if (p.tag) return;
    const hand = others.find(([, q]) => q.tag === REACHING && q.hold === at.id), rivals = others.filter(([, q]) => !q.tag && q.stun <= 0 && Math.hypot(q.x - t.x, q.y - t.y) < BALL + 1.6).length;
    if (hand) {
      // Push them away, and otherwise spoil it when they would get a lot.
      const q = hand[1];
      if (clever && far(q) < 3 && p.dashCd <= 0 && this.rng() < 0.6) { go(b, p, q.x, q.y); b.b = true; } else if (on && t.v >= B.most && this.rng() < 0.12) b.a = true;
      return;
    }
    if (on && t.n === READY) b.a = t.target ? this.rng() < 0.25 + skill * 0.3 : t.v >= b.gx || (rivals > 0 && t.v >= B.golden && this.rng() < 0.03 + (1 - skill) * 0.05);
    // Shove a rival away before it gets interesting.
    if (clever && !b.a && t.v > 2 && p.dashCd <= 0 && this.rng() < 0.06) { const q = close.find((o) => o.d < 2 && Math.hypot(o.q.x - t.x, o.q.y - t.y) < BALL + 1.4)?.q; if (q) { go(b, p, q.x, q.y); b.b = true; } }
  }
}

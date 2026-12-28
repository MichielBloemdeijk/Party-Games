import { go, stayIn, type Brain } from "../bots.ts";
import { collide, stick, walk, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Player: tag = what you do with a rocket (TAPED on your back, LIT and about to go, FLYING), meter = seconds left of lighting or flying.
// Thing "rocket": owner = who has it, v = seconds on the fuse, a = how long the fuse was, target = who just passed it on, r = seconds until they can get it back.
export const TAPED = 1, LIT = 2, FLYING = 3;

const fly: Step = (p, cmd, G, dt) => {
  if (!p.alive || p.tag < LIT) return walk(p, cmd, G, dt);
  p.dashCd = Math.max(0, p.dashCd - dt);
  if (G.frozen) return;
  p.meter = Math.max(0, p.meter - dt);
  const R = flight, s = stick(cmd);
  if (s.far > 0.1) {
    // Standing still you can still aim well, in the air you only steer.
    const want = Math.atan2(s.y, s.x), off = Math.atan2(Math.sin(want - p.aim), Math.cos(want - p.aim)), most = (p.tag === LIT ? 9 : R.turn) * dt;
    p.aim += Math.max(-most, Math.min(most, off));
  }
  p.mx = p.my = 0;
  if (p.tag !== FLYING) return;
  p.x += Math.cos(p.aim) * R.speed * dt; p.y += Math.sin(p.aim) * R.speed * dt;
  collide(p, G);
};
/** Set from the settings whenever the ground is made. */
const flight = { speed: 15, turn: 2.6 };

export const rocketMoves: Moves = {
  step: fly,
  ground(s, c) {
    flight.speed = c.rocket.main.flySpeed; flight.turn = c.rocket.main.flyTurn;
    return { r: s.r, edge: "wall", dash: "a", solids: [...s.things.values()].filter((t) => t.kind === "chimney") };
  },
};

/** How big the roof is after `n` rings broke off, for the rules and for the picture. */
export const roofLeft = (full: number, n: number, R: { cracks: number; least: number }): number => full * (1 - (1 - R.least) * (n / Math.max(1, R.cracks)));

/** Pass on the lit rocket on your back, or fly into somebody with it. Every rocket takes exactly one life. */
export class Rocket extends Mini {
  private get R() { return this.sim.content.rocket.main; }
  get limit() { return this.R.time * 1.3; }
  private wait = 0;
  /** How often somebody had a new rocket, so that it is everybody's turn. Whoever has most lives goes first. */
  private turns = new Map<string, number>();
  private chimneys: Thing[] = [];
  /** The size of the roof at the start, how many rings broke off, when the last one did, and how many people were left then. */
  private full = 0; private broken = 0; private cracked = 0; private left = 0;
  /** Two people left with one life each: both get a rocket, and who hits first wins. */
  private get joust(): boolean { const left = this.sim.left(); return left.length === 2 && this.sim.all().length > 2 && left.every(([, p]) => p.lives === 1); }

  override movable(p: Player): boolean { return p.tag < LIT; }
  begin(): void {
    this.s.r = this.sim.fit(this.R.arena);
    const n = this.s.r > 7 ? 4 : 3, off = this.rng() * 7;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2, r = this.s.r * 0.45;
      this.chimneys.push(this.sim.add("chimney", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.75, n: i }));
    }
    this.wait = 0.4; this.full = this.s.r;
  }
  spot(n: number, of: number) {
    const a = (n / of) * Math.PI * 2 + 0.4, r = this.s.r * 0.8;
    return { x: Math.cos(a) * r, y: Math.sin(a) * r };
  }
  ready(): void { this.sim.giveLives(3, 2, 2); }
  override blocks() { return this.chimneys; }

  /** The roof gets smaller in rings. Its size goes down slowly while the ring shakes, so that everybody on it is pushed off it in time. */
  private crack(dt: number): void {
    const R = this.R, to = roofLeft(this.full, this.broken, R), left = this.sim.left().length;
    if (this.s.r > to) { this.s.r = Math.max(to, this.s.r - ((this.full * (1 - R.least)) / Math.max(1, R.cracks) / R.crackTime) * dt); if (this.s.r === to) { this.sim.do("fall", "", 0, 0); this.cracked = this.s.timer; } return; }
    this.left ||= left;
    if (this.broken < R.cracks && (left < this.left || this.s.timer - this.cracked > R.crackEvery)) { this.broken++; this.sim.do("crack", "", 0, 0); }
    this.left = left;
  }
  private rockets(): Thing[] { return [...this.kind("rocket")].map(([, t]) => t); }
  private of(id: string): Thing | undefined { return this.rockets().find((t) => t.owner === id); }

  private hand(): void {
    const S = this.sim, left = S.left(), up = left.filter(([, p]) => p.alive), joust = this.joust, many = joust ? 2 : Math.max(1, Math.min(up.length - 1, Math.ceil(left.length / this.R.perRocket)));
    if (joust && up.length < 2) return;
    if (up.length < 1) return;
    // As many bangs as there are lives to lose, spread over the time that is left.
    const bangs = Math.max(1, Math.ceil((left.reduce((n, [, p]) => n + p.lives, 0) - 1) / many)), fuse = joust ? this.R.joust : Math.max(this.R.fuseMin, Math.min(this.R.fuseMax, (this.R.time - this.s.timer) / bangs - this.R.pause - 1) * (1 - this.broken * this.R.quicker));
    const order = up.map(([id]) => ({ id, n: (this.turns.get(id) ?? 0) + this.rng() * 0.9 - this.s.players.get(id)!.lives * 1.2 })).sort((a, b) => a.n - b.n);
    if (joust) { S.do("joust", "", 0, 0); S.say(0, 0, "DUEL!"); }
    for (const { id } of order.slice(0, many)) {
      this.turns.set(id, (this.turns.get(id) ?? 0) + 1);
      const v = fuse * (0.88 + this.rng() * 0.24), t = S.add("rocket", { owner: id, v, a: v, r: 0 });
      this.take(t, id);
    }
  }
  private take(t: Thing, id: string): void {
    const p = this.s.players.get(id)!;
    t.owner = id;
    p.tag = TAPED; p.meter = 0; p.pace = this.R.carrierSpeed;
    this.sim.do("tape", id, p.x, p.y);
  }
  private free(p: Player): void { p.tag = 0; p.meter = 0; p.pace = 1; }

  override act(_id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (pressed.b && p.tag === TAPED) this.light(_id, p);
  }
  private light(id: string, p: Player): void {
    p.tag = LIT; p.meter = this.R.windup; p.vx = p.vy = 0;
    this.sim.do("light", id, p.x, p.y);
  }

  override touch(ida: string, a: Player, idb: string, b: Player): void { this.pass(ida, a, idb, b); this.pass(idb, b, ida, a); }
  private pass(from: string, p: Player, to: string, q: Player): void {
    if (p.tag !== TAPED || q.tag || q.shield > 0) return;
    const t = this.of(from);
    if (!t || (t.r > 0 && t.target === to)) return;
    this.free(p);
    t.target = from; t.r = this.R.noReturn;
    this.take(t, to);
    this.sim.do("pass", to, q.x, q.y);
  }

  step(dt: number): void {
    const S = this.sim, all = this.rockets();
    this.crack(dt);
    if (!all.length && (this.wait -= dt) <= 0) this.hand();
    for (const t of all) {
      const id = t.owner, p = this.s.players.get(id);
      t.r = Math.max(0, t.r - dt);
      if (!p?.inGame || !p.alive) { this.done(t); continue; }
      t.x = p.x; t.y = p.y;
      if (p.tag === TAPED) {
        t.v = Math.max(0, t.v - dt);
        if (t.v <= 0) this.light(id, p);
      } else if (p.tag === LIT && p.meter <= 0) {
        p.tag = FLYING; p.meter = this.R.flyTime;
        S.do("fly", id, p.x, p.y, p.aim);
      } else if (p.tag === FLYING) {
        const hit = S.up().find(([o, q]) => o !== id && q.shield <= 0 && Math.hypot(q.x - p.x, q.y - p.y) < this.R.hitSize * this.sim.W.size);
        if (hit) {
          // It sticks to whoever you hit, and you drop off.
          this.free(p);
          p.stun = 0.5; p.vx = -Math.cos(p.aim) * 5; p.vy = -Math.sin(p.aim) * 5;
          p.score++;
          this.bang(t, hit[0], id, p.aim);
        } else if (p.meter <= 0) this.bang(t, id, "", p.aim);
      }
    }
  }
  private bang(t: Thing, id: string, by: string, a: number): void {
    const p = this.s.players.get(id)!;
    const other = this.of(id), w = by ? this.s.players.get(by) : undefined, more = !!w && p.lives > w.lives;
    if (other && other !== t) this.done(other);
    this.sim.emit({ k: "boom", x: p.x, y: p.y, r: 2 });
    this.done(t);
    // Whoever is behind takes the heart of somebody who has more.
    if (this.sim.out(id, by, "up", a) && w && more) { w.lives++; this.sim.say(w.x, w.y, "+1 ♥", true, by); }
  }
  private done(t: Thing): void {
    this.sim.remove(t);
    this.wait = this.R.pause;
  }

  bot(_id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, others = S.up().filter(([, q]) => q !== p), clever = this.rng() < skill, joust = others.length === 1 && others[0][1].tag > 0 && p.tag > 0;
    const near = (list: [string, Player][]) => list.map(([id, q]) => ({ id, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d);
    if (p.tag) {
      const t = this.of(_id), prey = near(others.filter(([o, q]) => (joust || !q.tag) && q.shield <= 0 && !(t && t.r > 0 && t.target === o)))[0];
      if (!prey) return void stayIn(b, p, this.s.r);
      if (joust && p.tag === TAPED && prey.q.tag >= LIT && prey.d < 7) {
        // The other one comes flying. Step aside, and shoot back.
        const side = Math.sign(Math.cos(prey.q.aim) * (p.y - prey.q.y) - Math.sin(prey.q.aim) * (p.x - prey.q.x)) || 1;
        b.mx = -Math.sin(prey.q.aim) * side; b.my = Math.cos(prey.q.aim) * side; b.a = clever && prey.q.tag === FLYING; return;
      }
      const lead = clever ? prey.d / (p.tag >= LIT ? this.R.flySpeed : 7) : 0;
      go(b, p, prey.q.x + (prey.q.mx + prey.q.vx) * lead, prey.q.y + (prey.q.my + prey.q.vy) * lead);
      if (p.tag === TAPED) {
        b.a = prey.d < 3 && prey.d > 1 && clever && this.rng() < 0.5;
        // Close by and running out of time: light it.
        b.b = !!t && prey.d < 5.5 && prey.d > 1.6 && t.v < (joust ? 4 : 2.2) && clever && this.rng() < (joust ? 0.12 : 0.35);
      }
      this.around(b, p);
      return;
    }
    const danger = near(others.filter(([, q]) => q.tag))[0];
    if (!danger || danger.d > 6.5) {
      b.mood += (this.rng() - 0.5) * 1.6;
      b.mx = Math.cos(b.mood) * 0.5; b.my = Math.sin(b.mood) * 0.5;
    } else if (danger.q.tag >= LIT) {
      // Get out of the line of a rocket.
      const side = Math.sign(Math.cos(danger.q.aim) * (p.y - danger.q.y) - Math.sin(danger.q.aim) * (p.x - danger.q.x)) || 1;
      b.mx = -Math.sin(danger.q.aim) * side; b.my = Math.cos(danger.q.aim) * side;
      b.a = clever && danger.d < 5 && this.rng() < 0.6;
    } else {
      go(b, p, danger.q.x, danger.q.y, -1);
      b.a = clever && danger.d < 2.2 && this.rng() < 0.45;
    }
    stayIn(b, p, this.s.r, 2.4);
    this.around(b, p);
  }
  /** Walks around the chimneys. */
  private around(b: Brain, p: Player): void {
    for (const c of this.chimneys) {
      const dx = c.x - p.x, dy = c.y - p.y, d = Math.hypot(dx, dy);
      if (d > 2.2 || b.mx * dx + b.my * dy < 0) continue;
      const side = Math.sign(b.my * dx - b.mx * dy) || 1;
      b.mx += (-dy / d) * side * 0.8; b.my += (dx / d) * side * 0.8;
      const l = Math.hypot(b.mx, b.my) || 1;
      b.mx /= l; b.my /= l;
    }
  }
}

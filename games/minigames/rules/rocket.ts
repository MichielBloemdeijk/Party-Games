import { go, stayIn, type Brain } from "../bots.ts";
import { collide, stick, walk, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Moves } from "./mini.ts";
import { Revenge } from "./revenge.ts";

// Player: tag = what you do with a rocket (TAPED on your back, LIT and about to go, FLYING), meter = seconds left of lighting or flying.
// Thing "rocket": owner = who has it, v = seconds on the fuse, a = how long the fuse was, target = who just passed it on, r = seconds until they can get it back.
// Thing "lamp": a searchlight that looks for whoever gets the next rocket. target = who it follows, v = seconds left.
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
export class Rocket extends Revenge {
  private get R() { return this.sim.content.rocket.main; }
  get limit() { return this.R.time; }
  private wait = 0;
  /** How often somebody had a new rocket, so that it is everybody's turn. Whoever has most lives goes first. */
  private turns = new Map<string, number>();
  private chimneys: Thing[] = [];
  /** Two people left with one life each: both get a rocket, and who hits first wins. */
  private get joust(): boolean { const left = this.sim.left(); return left.length === 2 && this.sim.all().length > 2 && left.every(([, p]) => p.lives === 1); }

  /** The last seconds: everybody has a rocket. */
  private get finale(): boolean { return this.limit - this.s.timer < this.R.finale; }
  /** How long somebody has been standing still. */
  private still = new Map<string, number>();
  /** Who got a rocket that was about to go. */
  private late = new Set<string>();
  /** A good dash clears this flight, even if the two keep touching for several ticks. */
  private dodged = new WeakMap<Thing, Set<string>>();
  /** The size of the roof at the start, how many rings broke off, when the last one did, and how many people were left then. */
  private full = 0; private broken = 0; private cracked = 0; private left = 0;

  override movable(p: Player): boolean { return p.tag < LIT; }
  begin(): void {
    this.s.r = this.sim.fit(this.R.arena);
    const n = this.s.r > 7 ? 4 : 3, off = this.rng() * 7;
    for (let i = 0; i < n; i++) {
      const a = off + (i / n) * Math.PI * 2, r = this.s.r * 0.45;
      this.chimneys.push(this.sim.add("chimney", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.75, n: i }));
    }
    this.wait = this.R.pause + 0.3; this.full = this.s.r;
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

  /** Whose turn it is. Whoever stands still goes first. */
  private order(up: [string, Player][]): string[] {
    return up.map(([id, p]) => ({ id, n: (this.turns.get(id) ?? 0) + this.rng() * 0.9 - p.lives * 1.2 - ((this.still.get(id) ?? 0) > this.R.still ? 50 : 0) })).sort((a, b) => a.n - b.n).map((o) => o.id);
  }
  private many(up: number): number { return this.joust || this.finale ? up : Math.max(1, Math.min(up - 1, Math.ceil(this.sim.left().length / this.R.perRocket))); }
  /** The searchlights come on, and run after whoever is next. */
  private search(): void {
    const up = this.sim.up(); if (!up.length || this.joust || this.finale) return;
    for (const id of this.order(up).slice(0, this.many(up.length))) {
      const p = this.s.players.get(id)!, a = this.rng() * 6.283, near = this.R.lampSpeed * this.R.pause * 0.75;
      this.sim.add("lamp", { x: p.x + Math.cos(a) * near, y: p.y + Math.sin(a) * near, target: id, v: this.R.pause, r: 1 });
    }
    this.sim.do("search", "", 0, 0);
  }
  private lamps(dt: number): void {
    for (const [, t] of this.kind("lamp")) {
      t.v = Math.max(0, t.v - dt);
      // It lets go of whoever gets away, for somebody who stands still close by.
      const up = this.sim.up(), lazy = up.find(([o]) => (this.still.get(o) ?? 0) > this.R.still && ![...this.kind("lamp")].some(([, l]) => l.target === o)); if (lazy) t.target = lazy[0];
      const p = this.s.players.get(t.target); if (!p?.alive) continue;
      const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), k = Math.min(1, (this.R.lampSpeed * dt) / (d || 1)); t.x += dx * k; t.y += dy * k;
    }
  }
  private hand(): void {
    const S = this.sim, left = S.left(), up = left.filter(([, p]) => p.alive), joust = this.joust, all = joust || this.finale;
    if ((joust && up.length < 2) || up.length < 1) return;
    const many = this.many(up.length), late = Math.min(1, this.s.timer / this.R.time);
    // As many bangs as there are lives to lose, spread over the time that is left. The first rockets take their time, and the last ones do not.
    const bangs = Math.max(1, Math.ceil((left.reduce((n, [, p]) => n + p.lives, 0) - 1) / many)), fuse = all ? this.R.joust : Math.max(this.R.fuseMin, Math.min(this.R.fuseMax, ((this.R.time - this.s.timer) / bangs - this.R.pause - 1) * (1.2 - 0.45 * late) * (1 - this.broken * this.R.quicker)));
    if (joust) { S.do("joust", "", 0, 0); S.say(0, 0, "DUEL!"); }
    else if (all) { S.do("everybody", "", 0, 0); S.say(0, 0, "Rockets for everybody!"); }
    // Whoever is closest to a searchlight has it.
    const lamps = [...this.kind("lamp")].map(([, t]) => t), who: string[] = [];
    if (all) who.push(...up.map(([id]) => id));
    for (const t of lamps) { const near = up.filter(([id]) => !who.includes(id)).sort((a, b) => Math.hypot(a[1].x - t.x, a[1].y - t.y) - Math.hypot(b[1].x - t.x, b[1].y - t.y))[0]; if (near && who.length < many) who.push(near[0]); S.remove(t); }
    if (!who.length) who.push(...this.order(up).slice(0, many));
    for (const id of who) {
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
    const R = this.R, since = (o: Player) => this.sim.W.dashCooldown - o.dashCd, x = q.x - p.x, y = q.y - p.y, d = Math.hypot(x, y) || 1;
    // Whoever dashes at the last moment slips through, and the other one trips.
    if (q.dashCd > 0 && since(q) < R.slip && since(p) > since(q)) {
      t.target = to; t.r = 0.5; p.stun = Math.max(p.stun, 0.45); this.sim.do("slip", to, q.x, q.y); return;
    }
    const slam = p.dashCd > 0 && since(p) < R.slam;
    this.free(p);
    t.target = from; t.r = this.R.noReturn;
    this.take(t, to); this.mark(to, from); this.late.delete(from);
    if (t.v < this.R.late) { this.late.add(to); this.sim.say(p.x, p.y, "Just in time!", true, from); } else this.late.delete(to);
    if (slam) {
      t.v = Math.min(t.v, Math.max(R.slamLeast, t.v * R.slamFuse)); q.stun = Math.max(q.stun, 0.4);
      this.sim.shove(q, x / d, y / d, R.slamPush); this.sim.do("slam", to, q.x, q.y, Math.atan2(y, x)); this.sim.say(q.x, q.y, "Slam!", true, from);
    }
    this.sim.do("pass", to, q.x, q.y);
  }

  private flightHit(t: Thing, p: Player): string {
    let nearest = this.R.hitSize * this.sim.W.size, hit = "";
    for (const [id, q] of this.sim.up()) {
      if (id === t.owner || q.shield > 0 || this.dodged.get(t)?.has(id)) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y);
      if (d >= nearest) continue;
      if (q.tag < LIT && q.dashCd > 0 && this.sim.W.dashCooldown - q.dashCd < this.R.slip) {
        const clear = this.dodged.get(t) ?? new Set<string>();
        clear.add(id); this.dodged.set(t, clear);
        this.sim.do("slip", id, q.x, q.y);
      } else { nearest = d; hit = id; }
    }
    return hit;
  }

  step(dt: number): void {
    const S = this.sim, all = this.rockets();
    this.crack(dt);
    for (const [id, p] of S.up()) this.still.set(id, p.tag || Math.hypot(p.mx, p.my) > 0.25 ? 0 : (this.still.get(id) ?? 0) + dt);
    if (!all.length) {
      if (this.wait > 0 && this.wait <= this.R.pause && ![...this.kind("lamp")].length) this.search();
      this.lamps(dt);
      if ((this.wait -= dt) <= 0) this.hand();
    }
    for (const t of all) {
      const id = t.owner, p = this.s.players.get(id);
      t.r = Math.max(0, t.r - dt);
      if (!p?.inGame || !p.alive) { this.done(t); continue; }
      t.x = p.x; t.y = p.y;
      if (p.tag === TAPED) {
        t.v = Math.max(0, t.v - dt);
        // Too late to aim: it goes straight up, and you with it.
        if (t.v <= 0) this.bang(t, id, "", p.aim);
      } else if (p.tag === LIT && p.meter <= 0) {
        p.tag = FLYING; p.meter = this.R.flyTime;
        S.do("fly", id, p.x, p.y, p.aim);
      } else if (p.tag === FLYING) {
        const hit = this.flightHit(t, p);
        if (hit) {
          // It sticks to whoever you hit, and you drop off.
          this.free(p);
          p.stun = 0.5; p.vx = -Math.cos(p.aim) * 5; p.vy = -Math.sin(p.aim) * 5; this.still.delete(id);
          this.bang(t, hit, id, p.aim);
        } else if (p.meter <= 0) this.bang(t, id, "", p.aim);
      }
    }
  }
  private bang(t: Thing, id: string, by: string, a: number): void {
    const p = this.s.players.get(id)!, other = this.of(id), who = by || this.culprit(id, this.R.credit), sure = !by && this.late.has(id);
    if (other && other !== t) this.done(other);
    this.sim.emit({ k: "boom", x: p.x, y: p.y, r: 2 });
    this.done(t); this.late.delete(id);
    this.lose(id, who, "up", a, sure);
  }
  private done(t: Thing): void {
    this.sim.remove(t);
    this.wait = this.R.pause;
  }

  /** A ghost goes for whoever has the shortest fuse, and pushes when it is almost too late. */
  override haunting(_id: string, p: Player, b: Brain): void {
    const t = this.rockets().sort((x, y) => x.v - y.v)[0], q = t && this.s.players.get(t.owner);
    if (!q?.alive) { b.mood += (this.rng() - 0.5) * 1.6; b.mx = Math.cos(b.mood) * 0.5; b.my = Math.sin(b.mood) * 0.5; return stayIn(b, p, this.s.r); }
    go(b, p, q.x + q.mx * 0.3, q.y + q.my * 0.3); b.a = t.v < 2.5 && Math.hypot(q.x - p.x, q.y - p.y) < this.sim.W.ghostRange * 0.8 && this.rng() < 0.3;
  }

  bot(_id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, others = S.up().filter(([, q]) => q !== p), clever = this.rng() < skill;
    const near = (list: [string, Player][]) => list.map(([id, q]) => ({ id, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d);
    if (p.tag) {
      // When nobody can take a pass, aim and dodge just like in a duel.
      const shootout = others.every(([, q]) => q.tag > 0);
      const t = this.of(_id), prey = near(others.filter(([o, q]) => (shootout || !q.tag) && q.shield <= 0 && !(t && t.r > 0 && t.target === o)))[0];
      if (!prey) return void stayIn(b, p, this.s.r);
      if (shootout && p.tag === TAPED && prey.q.tag >= LIT && prey.d < 7) {
        // Step aside for an incoming rocket, then shoot back.
        const side = Math.sign(Math.cos(prey.q.aim) * (p.y - prey.q.y) - Math.sin(prey.q.aim) * (p.x - prey.q.x)) || 1;
        b.mx = -Math.sin(prey.q.aim) * side; b.my = Math.cos(prey.q.aim) * side; b.a = clever && prey.q.tag === FLYING; return;
      }
      const lead = clever ? prey.d / (p.tag >= LIT ? this.R.flySpeed : 7) : 0;
      go(b, p, prey.q.x + (prey.q.mx + prey.q.vx) * lead, prey.q.y + (prey.q.my + prey.q.vy) * lead);
      if (p.tag === TAPED) {
        // A dash makes it a slam.
        b.a = prey.d < 2.6 && prey.d > 1 && clever && this.rng() < 0.6;
        // In a crowded finale even an easy bot knows to launch up close. The duel timing staggers their shots.
        const crowded = shootout && others.length > 1;
        b.b = !!t && prey.d < 5.5 && (crowded || (prey.d > 1.6 && clever)) && t.v < (shootout ? 4 : 2.2) && this.rng() < (shootout ? 0.12 : 0.35);
      }
      this.around(b, p);
      return;
    }
    const danger = near(others.filter(([, q]) => q.tag))[0], lamp = [...this.kind("lamp")].map(([, t]) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) })).sort((x, y) => x.d - y.d)[0];
    if (lamp && lamp.d < 4 && clever) { go(b, p, lamp.t.x, lamp.t.y, -1); b.a = lamp.d < 2 && lamp.t.v < 0.6; stayIn(b, p, this.s.r, 2); return void this.around(b, p); }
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
      b.a = clever && danger.d < 1.7 && this.rng() < 0.5;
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

import { lap, onRoad, type Place, type Spot } from "./place.ts";
import { Bit, Car, type Player } from "./schema.ts";
import type { HeistSim } from "./sim.ts";

/** How far behind the middle of a car the first person on the bumper hangs, and how much further the next. */
const BUMPER = 2.45, NEXT = 0.75;
/** Where on the road cars, bins and people are. The outside is positive. */
export const BIN_SIDE = 1.35;
interface Cone { vx: number; vy: number; t: number; by: string }

/** The cars: who sits in them, who hangs on to them, and who is left behind with a box of traffic cones. */
export class Getaway {
  private sim: HeistSim;
  private cones = new Map<string, Cone>();
  private made = 0;
  private hitCd: number[] = [];
  constructor(sim: HeistSim) { this.sim = sim; }

  reset(place: Place): void {
    this.cones.clear();
    this.hitCd = place.cars.map(() => 0);
    place.cars.forEach((c, i) => { const car = new Car(); car.s = c.s; car.seats = Math.max(1, this.sim.crew[i] - 1); this.sim.state.cars.push(car); });
  }
  inside(car: number): [string, Player][] { return [...this.sim.state.players].filter(([, p]) => p.inGame && p.seat === car); }
  hanging(car: number): [string, Player][] { return [...this.sim.state.players].filter(([, p]) => p.inGame && p.bumper === car); }
  /** Who sat down last, because he is the easiest one to pull out. */
  private loose(car: number): [string, Player] | undefined { return this.inside(car).sort((a, b) => this.sim.meta.get(a[0])!.sat - this.sim.meta.get(b[0])!.sat)[0]; }
  belt(car: number): number { const who = this.loose(car); return !who ? 0 : this.sim.meta.get(who[0])!.sat < 3 ? this.sim.rules.freshBelt : this.sim.rules.belt; }

  sit(id: string, p: Player, car: number): void {
    if (this.inside(car).length >= this.sim.state.cars[car - 1].seats) return;
    const c = this.sim.ground.place.cars[car - 1];
    p.seat = car; p.fixed = true; p.x = c.x; p.y = c.y; p.dashCd = Math.min(p.dashCd, 0.8);
    this.sim.meta.get(id)!.sat = 0;
    this.sim.fx("sit", id, p.x, p.y, car);
  }
  leave(id: string, p: Player, a?: number): void {
    const car = p.seat - 1, at = this.sim.ground.near(...xy(this.sim.ground.dock(car, (this.sim.rng() - 0.5) * 2)));
    p.seat = 0; p.fixed = false; p.x = at.x; p.y = at.y;
    if (a === undefined) return;
    p.stun = 0.8; p.vx = Math.cos(a) * 7; p.vy = Math.sin(a) * 7;
  }
  pull(id: string, p: Player, car: number): void {
    const who = this.loose(car), c = this.sim.ground.place.cars[car - 1];
    if (!who) return;
    const away = Math.atan2(p.y - c.y, p.x - c.x);
    this.leave(who[0], who[1], away);
    this.sim.fx("pull", who[0], who[1].x, who[1].y, car, away);
    this.sit(id, p, car);
  }
  /** From a seat: everybody who hangs around the car flies away. */
  kick(id: string, p: Player): void {
    const sim = this.sim;
    if (p.dashCd > 0) return;
    p.dashCd = sim.rules.kickWait;
    sim.fx("kick", id, p.x, p.y, p.seat);
    if (sim.stage === "chase") { for (const [, q] of this.hanging(p.seat)) q.lean += (q.lean >= sim.state.cars[p.seat - 1].side ? 1 : -1) * 0.8; return; }
    const c = sim.ground.place.cars[p.seat - 1];
    for (const [k, q] of sim.people()) if (!q.seat && sim.ground.gap(p.seat - 1, q.x, q.y) < 1.5) sim.shove(k, q, Math.atan2(q.y - c.y, q.x - c.x), 7.5);
  }

  /** The cars with somebody in them leave. Says whether there are any. */
  go(): boolean {
    const sim = this.sim, s = sim.state;
    let any = false;
    for (let i = 0; i < s.cars.length; i++) if (this.inside(i + 1).length) { s.cars[i].gone = any = true; sim.fx("go", String(i + 1), sim.ground.place.cars[i].x, sim.ground.place.cars[i].y); }
    s.bits.forEach((b, k) => { if (b.kind !== "water") s.bits.delete(k); });
    sim.refresh();
    for (const [id, p] of sim.people()) {
      const m = sim.meta.get(id)!;
      m.task = null; p.busy = 0;
      if (p.seat) continue;
      sim.letGo(id, true);
      if (p.cuffs > 0) { p.cuffs = 0; p.fixed = false; }
      p.left = true;
      // Whoever stands close enough grabs the bumper without thinking.
      if (this.behind(p, 3.4) >= 0) this.cling(id, p, 3.4);
    }
    return any;
  }
  private tail(car: number): Spot { return onRoad(this.sim.ground.place, this.sim.state.cars[car].s - BUMPER, this.sim.state.cars[car].side); }
  /** Which car has its bumper within reach? -1 when there is none. */
  behind(p: Player, far = 1.9): number {
    const s = this.sim.state;
    let best = -1;
    for (let i = 0; i < s.cars.length; i++) if (s.cars[i].gone && this.hanging(i + 1).length < this.sim.rules.bumpers) { const t = this.tail(i), d = Math.hypot(t.x - p.x, t.y - p.y); if (d < far) { far = d; best = i; } }
    return best;
  }
  cling(id: string, p: Player, far?: number): void {
    const car = this.behind(p, far);
    if (car < 0) return;
    p.bumper = car + 1; p.fixed = true; p.left = false; p.lean = this.sim.state.cars[car].side;
    this.sim.fx("cling", id, p.x, p.y, car + 1);
  }
  fall(id: string, p: Player): void {
    if (!p.bumper) return;
    const at = this.sim.ground.near(p.x, p.y);
    p.bumper = 0; p.fixed = false; p.left = true; p.x = at.x; p.y = at.y; p.stun = 1; p.vx = p.vy = 0;
    this.sim.fx("fall", id, p.x, p.y);
  }
  throwCone(id: string, p: Player): void {
    if (p.busy > 0 || p.dashCd > this.sim.rules.dashCooldown - 0.2 || !p.left) return;
    const s = this.sim.state;
    // It helps a little with aiming at somebody who drives past.
    let a = p.aim, near = 6.5;
    const aims: Spot[] = [...s.players.values()].filter((q) => q.bumper).map((q) => ({ x: q.x, y: q.y }));
    if (!aims.length) for (let i = 0; i < s.cars.length; i++) if (s.cars[i].gone) aims.push(onRoad(this.sim.ground.place, s.cars[i].s + 1.5, s.cars[i].side));
    for (const t of aims) { const d = Math.hypot(t.x - p.x, t.y - p.y), b = Math.atan2(t.y - p.y, t.x - p.x); if (d < near && Math.cos(b - p.aim) > 0.2) { near = d; a = b; } }
    const last = this.sim.meta.get(id)!;
    if (this.sim.now - last.heaved < this.sim.rules.coneWait) return;
    last.heaved = this.sim.now;
    const b = new Bit(), k = `c${++this.made}`;
    Object.assign(b, { kind: "cone", x: p.x, y: p.y, a, r: 0.4 });
    s.bits.set(k, b);
    this.cones.set(k, { vx: Math.cos(a) * 13, vy: Math.sin(a) * 13, t: 0.6, by: id });
    this.sim.fx("cone", id, p.x, p.y, 0, a);
  }

  step(dt: number): void {
    if (this.sim.stage !== "chase") return;
    const sim = this.sim, s = sim.state, P = sim.ground.place, L = lap(P), R = sim.rules, all = sim.mode.chase, t = all - s.clock, speed = L / (all - 0.8) * Math.min(1, 0.25 + t / 1.6);
    for (let i = 0; i < s.cars.length; i++) {
      const c = s.cars[i];
      if (!c.gone) continue;
      this.hitCd[i] = Math.max(0, this.hitCd[i] - dt);
      // Everybody in the car pulls at the wheel, and whoever drives is nervous.
      const where = onRoad(P, c.s, c.side), out = (id: string) => { const m = sim.meta.get(id)!.cmd; return m.mx * Math.sin(where.a) - m.my * Math.cos(where.a); }, inCar = this.inside(i + 1), steer = inCar.reduce((a, [id]) => a + out(id), 0) / Math.max(1, inCar.length);
      c.side += (Math.max(-0.75, Math.min(0.75, steer * 0.75 + Math.sin(t * 1.3 + i * 2) * 0.3)) - c.side) * Math.min(1, dt * 3);
      const from = c.s;
      c.s += speed * dt;
      for (const [, p] of inCar) Object.assign(p, pose(onRoad(P, c.s, c.side)));
      this.hanging(i + 1).forEach(([id, p], n) => {
        // The bumper swings from side to side. Lean against it.
        const want = c.side + Math.sin(t * 2.3 + i * 1.7 + n) * 1.5 * Math.min(1, t / 2) + out(id) * 1.25;
        p.lean += (Math.max(-1.75, Math.min(1.75, want)) - p.lean) * Math.min(1, dt * 3.4);
        p.back = BUMPER + n * NEXT;
        const at = onRoad(P, c.s - p.back, p.lean);
        p.x = at.x; p.y = at.y; p.aim = at.a;
        P.bins.forEach((b, k) => { if (!s.bins[k] && crosses(b.s, from - p.back, c.s - p.back, L) && Math.abs(p.lean - b.side * BIN_SIDE) < 0.62 && p.bumper) { s.bins[k] = 1; const q = onRoad(P, b.s, b.side * BIN_SIDE); sim.fx("bin", String(k), q.x, q.y, 1, q.a); this.fall(id, p); } });
      });
      P.bins.forEach((b, k) => { if (!s.bins[k] && crosses(b.s, from + 1.8, c.s + 1.8, L) && Math.abs(c.side - b.side * BIN_SIDE) < 1.12) { s.bins[k] = 1; const q = onRoad(P, b.s, b.side * BIN_SIDE); sim.fx("bin", String(k), q.x, q.y, 0, q.a); } });
      // Nobody gets hurt, but it is better to step aside.
      const nose = onRoad(P, c.s + 1.4, c.side);
      for (const [id, p] of sim.people()) if (p.left && !p.stun && Math.hypot(p.x - nose.x, p.y - nose.y) < 1.15) { const side = (p.x - nose.x) * Math.sin(nose.a) - (p.y - nose.y) * Math.cos(nose.a) >= 0 ? 1 : -1; sim.shove(id, p, Math.atan2(-Math.cos(nose.a) * side, Math.sin(nose.a) * side), 11); }
    }
    for (const [k, c] of [...this.cones]) {
      const b = s.bits.get(k);
      if (!b) { this.cones.delete(k); continue; }
      c.t -= dt; b.x += c.vx * dt; b.y += c.vy * dt; b.a += dt * 14;
      const by = s.players.get(c.by), hit = sim.people().find(([id, p]) => p.bumper && id !== c.by && Math.hypot(p.x - b.x, p.y - b.y) < 0.75);
      let done = c.t <= 0 || sim.ground.tall(b.x, b.y);
      if (hit) { done = true; this.fall(...hit); sim.fx("hit", hit[0], b.x, b.y, 2); this.reward(by, b, R.coneScore, c.by); }
      else for (let i = 0; i < s.cars.length; i++) if (s.cars[i].gone) {
        const q = onRoad(P, s.cars[i].s, s.cars[i].side), u = (b.x - q.x) * Math.cos(q.a) + (b.y - q.y) * Math.sin(q.a), v = (b.y - q.y) * Math.cos(q.a) - (b.x - q.x) * Math.sin(q.a);
        if (Math.abs(u) > 2 || Math.abs(v) > 1) continue;
        done = true; s.cars[i].side += (v > 0 ? 1 : -1) * 0.35;
        sim.fx("hit", String(i + 1), b.x, b.y, 3);
        if (this.hitCd[i] <= 0) { this.hitCd[i] = 0.7; this.reward(by, b, R.coneScore / 4, c.by); }
      }
      if (done) { this.cones.delete(k); s.bits.delete(k); }
    }
  }
  private reward(by: Player | undefined, at: Spot, n: number, id: string): void { if (!by) return; by.take += n; this.sim.say(at, `+$${Math.round(n * 10) / 10}k`, true, id); }
}
const xy = (p: Spot): [number, number] => [p.x, p.y];
const pose = (p: Spot & { a: number }) => ({ x: p.x, y: p.y, aim: p.a });
/** Did something on the round pass this point? */
function crosses(at: number, from: number, to: number, all: number): boolean { const d = (((at - from) % all) + all) % all; return d < to - from; }

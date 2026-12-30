import { onRoad, onWay, wayOut, lap, type Place, type Spot } from "./place.ts";
import { Bit, Car, type HeistState, type Player } from "./schema.ts";
import { canBoard, lookout, seatsFor } from "./seats.ts";
import { canOpen, gateTime, inLane, nextGate, NOSE, warningTime } from "./gates.ts";
import type { HeistSim } from "./sim.ts";

/** How far behind the middle of a car the first person on the bumper hangs, and how much further the next. */
const BUMPER = 2.45, NEXT = 0.75;
/** The middle of each half of the road. Cars drive there, and what is in the way stands there. The outside is positive. */
export const HALF = 0.95;
/** How wide a car is for what stands on the road, and how far somebody on a bumper can swing. */
export const HIT = 1.15;
const SWING = 1.5;
/** How far a car drives on after it left town, and where the police closed the road. */
export const BEYOND = 26, BLOCK = 7;
/** Only warn about a bin in this lane, before the car turns off the road. */
export function binAhead(s: HeistState, place: Place, c: Car, lead: number): boolean {
  const size = lap(place), out = c.out || Infinity;
  if (c.s >= out) return false;
  return place.bins.some((bin, i) => {
    const d = ((bin.s - c.s) % size + size) % size;
    return !s.bins[i] && d > NOSE && d < NOSE + c.speed * lead && c.s + d <= out + NOSE && Math.abs(bin.side * HALF - c.side) <= HIT;
  });
}

interface Cone { vx: number; vy: number; t: number; by: string }

/** The cars: who sits in them, who pulls them out, who hangs on, and who is left behind with a box of traffic cones. */
export class Getaway {
  private sim: HeistSim;
  private cones = new Map<string, Cone>();
  private made = 0;
  /** Per car: impact cooldown, time to the next jerk, where it started, where it leaves and protected loot. */
  private cars: { hit: number; jerk: number; from: number; out: number; keep: number; ready: number; driving: number; switchTo: number }[] = [];
  /** What fell out of a car. */
  private fallen = new Set<string>();
  private shortcuts = new Set<string>();
  constructor(sim: HeistSim) { this.sim = sim; }

  reset(place: Place): void {
    this.cones.clear(); this.fallen.clear(); this.shortcuts.clear();
    this.cars = place.cars.map((c) => ({ hit: 0, jerk: 0, from: c.s, out: Infinity, keep: 0, ready: 0, driving: 0, switchTo: 0 }));
    place.cars.forEach((c, i) => {
      const car = new Car(); car.s = c.s; car.seats = seatsFor(this.sim.crew[i]);
      car.duo = this.sim.crew[i] === 2;
      this.sim.state.cars.push(car);
    });
  }
  inside(car: number): [string, Player][] { return [...this.sim.state.players].filter(([, p]) => p.inGame && p.seat === car); }
  hanging(car: number): [string, Player][] { return [...this.sim.state.players].filter(([, p]) => p.inGame && p.bumper === car); }
  pullers(car: number): [string, Player][] {
    const of = (id: string) => this.sim.meta.get(id)!.task;
    return this.sim.people().filter(([id]) => { const t = of(id); return t?.what === "pull" && t.n === car - 1; }).sort((a, b) => of(b[0])!.t - of(a[0])!.t);
  }
  /** The first person in drives. If they leave, the other seat takes over. */
  private driver(car: Car, inside: [string, Player][]): void {
    if (car.duo && !inside.some(([id]) => id === car.driver)) car.driver = inside[0]?.[0] ?? "";
  }

  sit(id: string, p: Player, car: number): void {
    const ride = this.sim.state.cars[car - 1];
    if (!ride || p.seat || !canBoard(this.sim.state, p, car) || this.inside(car).length >= ride.seats) return;
    const c = this.sim.ground.place.cars[car - 1], m = this.sim.meta.get(id)!;
    p.seat = car; p.fixed = true; Object.assign(p, pose(ride.gone ? this.spot(car - 1) : c)); p.dashCd = Math.min(p.dashCd, 0.8);
    p.bumper = 0; p.left = p.shortcut = false; p.guard = 0;
    if (ride.duo && !ride.driver) ride.driver = id;
    p.belt = 1 + (m.gift ? this.sim.rules.beltGift : 0); m.gift = false; m.task = null; p.pulls = p.row = 0;
    this.sim.fx("sit", id, p.x, p.y, car);
  }
  leave(id: string, p: Player, a?: number): void {
    const car = p.seat - 1, at = this.sim.ground.near(...xy(this.sim.ground.dock(car, (this.sim.rng() - 0.5) * 2))), c = this.sim.state.cars[car];
    p.seat = 0; p.belt = 0; p.fixed = false; p.x = at.x; p.y = at.y;
    if (c.driver === id) this.driver(c, this.inside(car + 1));
    if (c.who === id) { c.who = ""; c.tug = 0; }
    if (a === undefined) return;
    p.stun = 0.8; p.vx = Math.cos(a) * 7; p.vy = Math.sin(a) * 7;
  }
  private pull(id: string, p: Player, car: number, who: [string, Player]): void {
    const c = this.sim.ground.place.cars[car - 1], away = Math.atan2(p.y - c.y, p.x - c.x), others = this.pullers(car).slice(1);
    this.leave(who[0], who[1], away);
    this.sim.fx("pull", who[0], who[1].x, who[1].y, car, away);
    this.sit(id, p, car);
    // Everybody who helped lands on his back.
    for (const [k, q] of others) { this.sim.meta.get(k)!.task = null; q.stun = 0.35; q.vx = Math.cos(away) * 3; q.vy = Math.sin(away) * 3; }
  }
  /** A lookout protects the load. A rider on the bumper protects themselves. */
  guard(id: string, p: Player): void {
    const car = p.seat || p.bumper;
    if (!car || p.dashCd > 0 || this.sim.state.cars[car - 1].escaped) return;
    p.guard = this.sim.rules.guardTime;
    p.dashCd = this.sim.rules.guardWait;
    this.sim.fx("guard", id, p.x, p.y, car);
  }
  private blocked(id: string, p: Player): boolean {
    if (p.guard <= 0) return false;
    p.guard = 0;
    this.sim.fx("saved", id, p.x, p.y, p.seat || p.bumper);
    return true;
  }
  defend(id: string, p: Player): void {
    const c = this.sim.state.cars[p.seat - 1];
    if (c.duo) {
      if (!c.gone) return;
      if (lookout(c, id)) return this.guard(id, p);
    }
    this.kick(id, p);
  }
  /** From a seat: everybody who hangs around the car flies away. */
  kick(id: string, p: Player): void {
    const sim = this.sim, s = sim.state, c = s.cars[p.seat - 1];
    if (p.dashCd > 0 || c.escaped || (c.duo && !c.gone)) return;
    p.dashCd = sim.rules.kickWait * (c.gone ? 0.5 : 1);
    if (c.gone) {
      sim.fx("kick", id, p.x, p.y, p.seat);
      for (const [k, q] of this.hanging(p.seat)) {
        if (this.blocked(k, q)) continue;
        q.lean += (q.lean >= c.side ? 1 : -1) * 0.95;
        if (Math.abs(q.lean - c.side) > SWING) this.fall(k, q);
      }
      return;
    }
    const at = sim.ground.place.cars[p.seat - 1], hit = sim.people().filter(([, q]) => !q.seat && q.cuffs <= 0 && sim.ground.gap(p.seat - 1, q.x, q.y) < sim.doorReach);
    sim.fx("kick", id, p.x, p.y, p.seat, hit.length ? Math.atan2(hit[0][1].y - at.y, hit[0][1].x - at.x) : 0);
    c.tug = 0; c.who = "";
    for (const [k, q] of hit) sim.shove(k, q, Math.atan2(q.y - at.y, q.x - at.x), 7.5);
  }

  /** A pair can be on the road while another crew is still fighting at the door. */
  private launch(i: number): void {
    const sim = this.sim, c = sim.state.cars[i];
    if (c.gone) return;
    c.gone = true; c.depart = 0; c.speed = sim.rules.roadSpeed; c.gap = sim.rules.policeGap;
    this.protectLoad(i);
    for (const [, p] of this.inside(i + 1)) p.dashCd = 0;
    sim.fx("go", String(i + 1), sim.ground.place.cars[i].x, sim.ground.place.cars[i].y);
    sim.refresh();
  }

  /** Includes a late bag brought to the pickup bay after the driver has left. */
  protectLoad(i: number): void {
    this.cars[i].keep = Math.max(this.cars[i].keep, Math.ceil(this.sim.stock[i].length / 2));
  }

  pickup(p: Player, i: number): boolean {
    return this.sim.stage === "alarm" && !!this.sim.state.cars[i]?.gone && this.canClimb(p, i);
  }

  /** At the end of boarding, give every moving car a route to the same finish time. */
  go(): boolean {
    const sim = this.sim, s = sim.state, P = sim.ground.place;
    let any = false;
    for (let i = 0; i < s.cars.length; i++) {
      const c = s.cars[i];
      c.who = ""; c.tug = 0;
      if (!c.gone && !this.inside(i + 1).length) continue;
      this.launch(i); any = true;
      const exit = wayOut(P, c.s), distance = sim.mode.chase * sim.rules.roadSpeed;
      const extra = Math.max(0, Math.round((distance - (exit - c.s + BEYOND)) / lap(P)));
      c.out = exit + extra * lap(P);
      this.cars[i].out = c.out;
      c.speed = (c.out - c.s + BEYOND) / (sim.mode.chase - (this.cars[i].driving ? 0 : 0.45));
      if (!c.gate || c.gate > c.out - 3) nextGate(c, P, sim.rules);
    }
    s.bits.forEach((b, k) => { if (b.kind !== "water") s.bits.delete(k); });
    for (const [id, p] of sim.people()) {
      const m = sim.meta.get(id)!;
      m.task = null; p.busy = 0; p.pulls = p.row = 0; p.belt = 0;
      if (p.seat) continue;
      p.dashCd = 0;
      sim.letGo(id, true);
      if (p.cuffs > 0) { p.cuffs = 0; p.fixed = false; }
      p.left = true;
      // Whoever is still deep in the building runs out just in time to see them leave.
      if (this.sim.ground.inside(p.x, p.y)) this.runOut(p);
      // Whoever stands close enough grabs the bumper without thinking.
      if (this.behind(p, 3.4) >= 0) this.cling(id, p, 3.4);
    }
    return any;
  }
  /** Puts somebody next to the road, a bit ahead of the nearest car that leaves. */
  private runOut(p: Player): void {
    const sim = this.sim, cars = sim.state.cars.map((c, i) => ({ c, i })).filter(({ c }) => c.gone).map(({ i }) => ({ i, at: this.spot(i, -7, -3.1) })).sort((a, b) => Math.hypot(a.at.x - p.x, a.at.y - p.y) - Math.hypot(b.at.x - p.x, b.at.y - p.y));
    if (!cars.length) return;
    const { i } = cars[0], to = this.spot(i, -7 - sim.rng() * 3, -3.1), at = sim.ground.near(to.x, to.y), c = sim.ground.place.cars[i];
    p.x = at.x; p.y = at.y; p.vx = p.vy = 0; p.aim = Math.atan2(c.y - at.y, c.x - at.x);
  }
  /** A spot on the way of this car, `back` units behind it. */
  spot(car: number, back = 0, side = this.sim.state.cars[car].side): Spot & { a: number } { return onWay(this.sim.ground.place, this.sim.state.cars[car].s - back, side, this.cars[car].out); }
  /** Which car has its bumper within reach? -1 when there is none. */
  behind(p: Player, far = 1.9): number {
    const s = this.sim.state;
    const home = this.rejoining(p);
    let best = -1;
    for (let i = 0; i < s.cars.length; i++) {
      if (home && i + 1 !== p.team) continue;
      const c = s.cars[i];
      if (!c.gone || c.escaped || (!this.canClimb(p, i) && this.hanging(i + 1).length >= this.sim.rules.bumpers)) continue;
      const t = this.spot(i, BUMPER), d = Math.hypot(t.x - p.x, t.y - p.y);
      if (d < far) { far = d; best = i; }
    }
    return best;
  }
  canClimb(p: Player, car: number): boolean {
    const c = this.sim.state.cars[car];
    return p.team === car + 1 && c.duo && this.inside(car + 1).length < c.seats;
  }
  /** A stranded partner can hold on before the car arrives, without throwing a cone at the driver. */
  rejoining(p: Player): boolean {
    const car = this.sim.state.cars[p.team - 1];
    return p.left && !!car?.gone && !car.escaped && this.canClimb(p, p.team - 1);
  }
  cling(id: string, p: Player, far?: number): void {
    const car = this.behind(p, far);
    if (car < 0) return;
    if (this.canClimb(p, car)) return this.sit(id, p, car + 1);
    p.bumper = car + 1; p.fixed = true; p.left = p.shortcut = false; p.lean = this.sim.state.cars[car].side;
    this.sim.fx("cling", id, p.x, p.y, car + 1);
  }
  fall(id: string, p: Player): void {
    if (!p.bumper) return;
    const P = this.sim.ground.place, at = this.sim.ground.near(Math.max(1.5, Math.min(P.w - 1.5, p.x)), Math.max(1.5, Math.min(P.h - 1.5, p.y)));
    p.bumper = 0; p.fixed = false; p.left = true; p.guard = 0; p.x = at.x; p.y = at.y; p.stun = 1; p.vx = p.vy = 0;
    this.sim.fx("fall", id, p.x, p.y);
  }
  /** Something from the car lands in front of the police. */
  junk(id: string, p: Player): void {
    const m = this.sim.meta.get(id)!, c = this.sim.state.cars[p.seat - 1], R = this.sim.rules;
    if (this.sim.now - m.heaved < R.tossWait) return;
    m.heaved = this.sim.now;
    c.gap = Math.min(R.policeGap + 2, c.gap + R.tossGap);
    this.sim.fx("junk", id, p.x, p.y, p.seat, c.gap);
  }
  switchLane(p: Player): void {
    const i = p.seat - 1, c = this.sim.state.cars[i];
    // Double taps and late inputs should finish lining up, even if the first tap already crossed the centre.
    this.cars[i].switchTo = c.lane || (c.side >= 0 ? -1 : 1);
  }
  openGate(id: string, p: Player): void {
    const c = this.sim.state.cars[p.seat - 1];
    if (!canOpen(c, this.sim.rules) || (c.duo && c.driver === id && this.inside(p.seat).length > 1)) return;
    c.open = true;
    this.sim.fx("gate", id, p.x, p.y, p.seat);
  }

  /** Scale the actual items so the trunk, shared take and carrying credit always agree. */
  private value(i: number, change: number): number {
    const sim = this.sim, before = sim.state.cars[i].total;
    for (const item of sim.stock[i]) item.value *= 1 + change;
    sim.count(i);
    return sim.state.cars[i].total - before;
  }

  private gate(i: number): void {
    const sim = this.sim, c = sim.state.cars[i], R = sim.rules;
    if (!c.gate || c.s + NOSE < c.gate) return;
    const at = this.spot(i, -NOSE), clean = c.open && inLane(c);
    c.passed++;
    let change: number;
    if (clean) {
      c.cleared++;
      c.gap = Math.min(R.policeGap + 2, c.gap + R.tossGap);
      // Bank each payout separately. A bigger haul earns more, but previous gates never compound.
      change = R.gateCash + (c.total - c.gateCash) * R.cleanGate;
      c.gateCash += change;
      sim.count(i);
    } else change = this.value(i, -R.gateLoss);
    sim.fx(clean ? "clear" : inLane(c) ? "closed" : "crash", String(i + 1), at.x, at.y, change, at.a);
    nextGate(c, sim.ground.place, R);
  }
  /** If the road is empty, take a side street to intercept the richest car still in town. */
  shortcut(id: string, p: Player): number {
    const lead = this.sim.rules.shortcut, cars = this.sim.state.cars;
    if (!p.left || p.stun > 0 || !lead || this.shortcuts.has(id)) return -1;
    const home = this.rejoining(p);
    let best = -1;
    for (let i = 0; i < cars.length; i++) {
      const c = cars[i];
      if (!c.gone) continue;
      // When your reserved seat is still on the road, the shortcut takes you to it.
      if (home && p.team !== i + 1) continue;
      const at = this.spot(i);
      if (Math.hypot(at.x - p.x, at.y - p.y) < 10) return -1;
      if (c.s + lead < this.cars[i].out && (best < 0 || c.total > cars[best].total)) best = i;
    }
    return best;
  }
  cutAhead(id: string, p: Player): void {
    const i = this.shortcut(id, p);
    if (i < 0) return;
    this.shortcuts.add(id);
    const to = this.spot(i, -this.sim.rules.shortcut, this.rejoining(p) ? 0 : -2.6), car = this.spot(i);
    const at = this.sim.ground.near(to.x, to.y);
    Object.assign(p, { x: at.x, y: at.y, aim: Math.atan2(car.y - at.y, car.x - at.x), vx: 0, vy: 0, mx: 0, my: 0, dashT: 0, shortcut: false });
    this.sim.fx("shortcut", id, p.x, p.y, i + 1);
  }
  throwCone(id: string, p: Player): void {
    if (p.busy > 0 || p.dashCd > this.sim.rules.dashCooldown - 0.2 || !p.left) return;
    const s = this.sim.state;
    // It helps a little with aiming at somebody who drives past.
    let a = p.aim, near = 6.5;
    const aims: Spot[] = [...s.players.values()].filter((q) => q.bumper).map((q) => ({ x: q.x, y: q.y }));
    for (let i = 0; i < s.cars.length; i++) if (s.cars[i].gone && !s.cars[i].escaped) aims.push(this.spot(i, -1.5));
    for (const t of aims) { const d = Math.hypot(t.x - p.x, t.y - p.y), b = Math.atan2(t.y - p.y, t.x - p.x); if (d < near && Math.cos(b - p.aim) > 0.2) { near = d; a = b; } }
    const last = this.sim.meta.get(id)!;
    if (this.sim.now - last.heaved < this.sim.rules.coneWait) return;
    last.heaved = this.sim.now;
    const b = new Bit(), k = `c${++this.made}`;
    Object.assign(b, { kind: "cone", x: p.x, y: p.y, a, r: 0.4 });
    s.bits.set(k, b);
    const speed = Math.max(13, 1.8 * this.sim.rules.roadSpeed);
    this.cones.set(k, { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed, t: 0.6, by: id });
    this.sim.fx("cone", id, p.x, p.y, 0, a);
  }
  /** The cheapest thing falls out of a car. Somebody who stayed behind can pick it up. The last half stays aboard but can lose value. */
  private spill(car: number): void {
    const sim = this.sim, all = sim.stock[car], P = sim.ground.place;
    if (!all.length) return;
    if (this.inside(car + 1).some(([id, p]) => this.blocked(id, p))) return;
    if (all.length <= this.cars[car].keep) {
      const change = this.value(car, -sim.rules.impactLoss);
      if (change < 0) sim.say(this.spot(car), `-$${Math.round(-change * 10) / 10}k`, false);
      return;
    }
    const i = [...all].sort((a, b) => a.value - b.value)[0], at = this.spot(car, 1.5, sim.state.cars[car].side + (sim.rng() - 0.5) * 1.6);
    all.splice(all.indexOf(i), 1); sim.count(car);
    sim.fx("spill", String(car + 1), at.x, at.y, i.value, Math.max(0, Object.keys(sim.content.loot).indexOf(i.kind)));
    sim.say(at, `-$${Math.round(i.value)}k`, false);
    if (sim.lootDef(i.kind).people <= 1 && at.x > 1.5 && at.y > 1.5 && at.x < P.w - 1.5 && at.y < P.h - 1.5) this.fallen.add(sim.addLoot(i.kind, at.x, at.y, at.a, i.value));
  }

  step(dt: number): void {
    if (this.sim.stage === "alarm") this.fight(dt);
    if (this.sim.stage === "chase" || this.sim.state.cars.some(c => c.gone)) this.chase(dt);
  }

  /** Pulling somebody out: everybody who pulls works on the same person, the one with the loosest belt. */
  private fight(dt: number): void {
    const sim = this.sim, s = sim.state, R = sim.rules;
    for (let i = 0; i < s.cars.length; i++) {
      const c = s.cars[i], my = this.cars[i], inCar = this.inside(i + 1), pull = this.pullers(i + 1);
      if (c.duo) {
        this.driver(c, inCar);
        if (c.gone) continue;
        my.ready = inCar.length === c.seats ? my.ready + dt : 0;
        const alone = inCar.length === 1 && R.pickup > 0;
        c.depart = alone ? Math.max(0, (c.depart || R.pickup) - dt) : 0;
        if ((alone && !c.depart) || (my.ready > 0 && my.ready >= R.boarded)) {
          this.launch(i); nextGate(c, sim.ground.place, R);
        }
        continue;
      }
      for (const [, p] of inCar) p.belt = Math.max(0, p.belt - dt / R.beltTime);
      // If somebody left, the first puller can sit down without pulling at the next passenger.
      if (inCar.length < c.seats) { c.who = ""; c.tug = 0; continue; }
      let who = inCar.find(([id]) => id === c.who);
      // The seat may already have changed hands between two steps.
      if (!who && pull.length) {
        c.tug = 0;
        who = [...inCar].sort((a, b) => a[1].belt - b[1].belt)[0];
      }
      c.who = who?.[0] ?? "";
      if (!who) { c.tug = 0; continue; }
      pull.forEach(([, p], n) => { p.pulls = i + 1; p.row = Math.min(255, n); p.busy = Math.max(0.01, c.tug); });
      if (!pull.length) { c.tug = Math.max(0, c.tug - dt * 0.5); if (!c.tug) c.who = ""; continue; }
      const resistance = sim.meta.get(who[0])!.cmd.a ? 1 - R.brace : 1;
      c.tug += dt * resistance * (1 + R.mate * (pull.length - 1)) / Math.max(0.1, R.belt + (R.freshBelt - R.belt) * who[1].belt);
      if ((my.jerk -= dt) <= 0) { my.jerk = 0.5; sim.fx("tug", who[0], who[1].x, who[1].y, c.tug, pull.length); }
      if (c.tug >= 1) { my.jerk = 0; this.pull(pull[0][0], pull[0][1], i + 1, who); }
    }
  }

  private chase(dt: number): void {
    const sim = this.sim, s = sim.state, P = sim.ground.place, L = lap(P), R = sim.rules;
    for (let i = 0; i < s.cars.length; i++) {
      const c = s.cars[i], my = this.cars[i];
      if (!c.gone) continue;
      const t = my.driving += dt;
      my.hit = Math.max(0, my.hit - dt);
      // The lookout has both hands free to defend the car. Larger crews share the wheel.
      const where = this.spot(i), out = (id: string) => { const m = sim.meta.get(id)!.cmd; return m.mx * Math.sin(where.a) - m.my * Math.cos(where.a); }, inCar = this.inside(i + 1);
      this.driver(c, inCar);
      // A passenger who lets go of the wheel does not weaken the driver.
      let steer = 0, hands = 0;
      for (const [id] of inCar) if (!lookout(c, id)) { const force = out(id); if (Math.abs(force) > 0.12) { steer += force; hands++; } }
      steer /= Math.max(1, hands);
      if (hands || c.side * my.switchTo >= HALF) my.switchTo = 0;
      if (my.switchTo) steer = my.switchTo;
      c.side = Math.max(-HALF, Math.min(HALF, c.side + (Math.abs(steer) > 0.12 ? steer * 4.2 : (c.side >= 0 ? 1 : -1) * 0.9) * dt));
      const from = c.s;
      // The police close the lane you were using. Give both partners a chance to react.
      if (!c.lane && gateTime(c) <= warningTime(R)) c.lane = c.side >= 0 ? -1 : 1;
      c.s += c.speed * Math.min(1, 0.25 + t / 1.6) * dt;
      this.gate(i);
      for (const [, p] of inCar) Object.assign(p, pose(this.spot(i)));
      this.hanging(i + 1).forEach(([id, p], n) => {
        // The bumper swings from side to side. Lean against it.
        const want = c.side + Math.sin(t * 2.3 + i * 1.7 + n) * 1.3 * Math.min(1, t / 2) + out(id) * 1.15;
        p.lean += (Math.max(c.side - SWING, Math.min(c.side + SWING, want)) - p.lean) * Math.min(1, dt * 3.4);
        p.back = BUMPER + n * NEXT;
        const at = this.spot(i, p.back, p.lean);
        p.x = at.x; p.y = at.y; p.aim = at.a;
        P.bins.forEach((b, k) => { if (c.s - p.back < my.out && !s.bins[k] && crosses(b.s, from - p.back, c.s - p.back, L) && Math.abs(p.lean - b.side * HALF) < 0.62 && p.bumper) { this.crash(k, 1); if (!this.blocked(id, p)) this.fall(id, p); } });
      });
      P.bins.forEach((b, k) => {
        if (s.bins[k] || c.s > my.out || !crosses(b.s, from + NOSE, c.s + NOSE, L) || Math.abs(c.side - b.side * HALF) > HIT) return;
        this.crash(k, 0); c.gap -= 1.2;
        if (my.hit <= 0) { my.hit = 0.6; this.spill(i); }
      });
      // A car that nobody took is pushed aside.
      if (sim.stage === "chase") for (let j = 0; j < s.cars.length; j++) if (!s.cars[j].gone && Math.abs(s.cars[j].side) < 0.1 && crosses(this.cars[j].from, from + 3.6, c.s + 3.6, L) && c.s < my.out) { s.cars[j].side = 2.6; const q = onRoad(P, this.cars[j].from); sim.fx("ram", "car", q.x, q.y, 1, q.a); }
      if (from < my.out + BLOCK && c.s >= my.out + BLOCK) { c.escaped = true; const q = this.spot(i); sim.fx("block", String(i + 1), q.x, q.y, 0, q.a); }
      // The police gets closer all the time.
      if (t > 1 && c.s < my.out + BLOCK) c.gap -= R.police * dt;
      if (c.gap < 0.6) { c.gap = R.policeGap * 0.6; const q = this.spot(i, 2.4); sim.fx("hit", String(i + 1), q.x, q.y, 4); this.spill(i); }
      // Nobody gets hurt, but it is better to step aside.
      const nose = this.spot(i, -1.4);
      for (const [id, p] of sim.people()) {
        if (!p.left || p.stun || Math.hypot(p.x - nose.x, p.y - nose.y) >= 1.15) continue;
        if (this.canClimb(p, i) && sim.meta.get(id)?.cmd.a) continue;
        const side = (p.x - nose.x) * Math.sin(nose.a) - (p.y - nose.y) * Math.cos(nose.a) >= 0 ? 1 : -1;
        sim.shove(id, p, Math.atan2(-Math.cos(nose.a) * side, Math.sin(nose.a) * side), 11);
      }
    }
    for (const k of this.fallen) {
      const l = s.loot.get(k), who = l && sim.people().find(([, p]) => p.left && !p.stun && Math.hypot(p.x - l.x, p.y - l.y) < 0.95);
      if (!l || !who) continue;
      this.reward(who[1], l, l.value * R.finders, who[0]); sim.fx("grab", k, l.x, l.y, 1);
      this.fallen.delete(k); s.loot.delete(k); sim.things.delete(k);
    }
    for (const [k, c] of [...this.cones]) {
      const b = s.bits.get(k);
      if (!b) { this.cones.delete(k); continue; }
      c.t -= dt; b.x += c.vx * dt; b.y += c.vy * dt; b.a += dt * 14;
      const by = s.players.get(c.by), hit = sim.people().find(([id, p]) => p.bumper && !s.cars[p.bumper - 1].escaped && id !== c.by && Math.hypot(p.x - b.x, p.y - b.y) < 0.75);
      let done = c.t <= 0 || sim.ground.tall(b.x, b.y);
      if (hit) {
        done = true;
        if (!this.blocked(...hit)) { this.fall(...hit); sim.fx("hit", hit[0], b.x, b.y, 2); this.reward(by, b, R.coneScore, c.by); }
      }
      else for (let i = 0; i < s.cars.length; i++) if (s.cars[i].gone && !s.cars[i].escaped) {
        const q = this.spot(i), u = (b.x - q.x) * Math.cos(q.a) + (b.y - q.y) * Math.sin(q.a), v = (b.y - q.y) * Math.cos(q.a) - (b.x - q.x) * Math.sin(q.a);
        if (Math.abs(u) > 2 || Math.abs(v) > 1) continue;
        done = true; s.cars[i].side += (v > 0 ? 1 : -1) * 0.35; s.cars[i].gap -= 0.7;
        sim.fx("hit", String(i + 1), b.x, b.y, 3);
        if (this.cars[i].hit <= 0) { this.cars[i].hit = 0.7; this.reward(by, b, R.coneScore / 4, c.by); }
      }
      if (done) { this.cones.delete(k); s.bits.delete(k); }
    }
  }
  private crash(k: number, n: number): void { const P = this.sim.ground.place, b = P.bins[k], q = onRoad(P, b.s, b.side * HALF); this.sim.state.bins[k] = 1; this.sim.fx("bin", String(k), q.x, q.y, n, q.a); }
  private reward(by: Player | undefined, at: Spot, n: number, id: string): void { if (!by) return; by.take += n; this.sim.say(at, `+$${Math.round(n * 10) / 10}k`, true, id); }
}
const xy = (p: Spot): [number, number] => [p.x, p.y];
const pose = (p: Spot & { a: number }) => ({ x: p.x, y: p.y, aim: p.a });
/** Did something on the round pass this point? */
function crosses(at: number, from: number, to: number, all: number): boolean { const d = (((at - from) % all) + all) % all; return d < to - from; }

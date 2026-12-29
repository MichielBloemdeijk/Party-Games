import { TRAILER, type Depot } from "./country.ts";
import { boxAt, gradeOf, tame, type Parking } from "./drive.ts";
import { bonusOf, deliveryPay, NOSE, Trailer, type Player } from "./schema.ts";
import type { Meta, TruckSim } from "./sim.ts";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** How a trailer on the road rolls on when nobody pulls it. */
interface Loose { v: number; idle: number }
/** Who pulled a trailer before, who was the last, when they let go, and until when it was safe with them. */
interface Past { ids: Set<string>; last: string; at: number; safe: number }

/** The loads that wait, who has which one, and what they pay. */
export class Jobs {
  /** The yards of this shift, in the order in which people start there. The others are closed. */
  open: number[] = [0];
  private readonly past = new Map<string, Past>();
  readonly loose = new Map<string, Loose>();
  /** Seconds until something new stands on a place, per yard. */
  private wait: number[][] = [];
  private made = 0;
  /** How badly every yard wants something, and what a load would pay when nobody cared. */
  private want: number[] = []; private readonly plain = new Map<string, number>();
  private goldT = 0; private shine = 0;
  /** Seconds until a yard wants something right now, and how long the one that is out still has. */
  private orderT = 0; private order: { id: string; left: number }[] = [];
  private readonly sim: TruckSim;
  constructor(sim: TruckSim) { this.sim = sim; }

  reset(): void {
    this.made = 0; this.open = [];
    this.newShift();
  }
  /** A new corner of the country with new loads. */
  newShift(): void {
    const { state: s, mode, country: C } = this.sim;
    s.trailers.clear(); this.loose.clear(); this.plain.clear(); this.past.clear(); s.gold = "";
    this.open = this.choose();
    this.hunger(true);
    this.wait = C.depots.map((d) => d.stands.map(() => 0));
    for (const n of this.open) C.depots[n].stands.forEach((_, k) => this.bring(C.depots[n], k));
    this.goldT = mode.goldAt && s.shift >= mode.shifts ? Math.min(mode.goldAt, this.sim.long * 0.4) : 0;
    this.orderT = mode.orderAt && (s.shift > 1 || mode.shifts <= 1) ? mode.orderAt : 0; this.order = [];
    s.goldIn = this.shine = 0;
  }

  /** A few yards close to each other, so that everybody meets, and not the same ones as before. */
  private choose(): number[] {
    const { country: C, rng, rules: R } = this.sim, all = C.depots.map((d) => d.n), people = [...this.sim.state.players.values()].filter((p) => p.inGame).length, size = clamp(Math.ceil(people / 2.4), Math.min(R.yards, all.length), Math.max(2, Math.min(5, all.length))), before = this.open, found: { set: number[]; far: number }[] = [];
    const pick = (from: number, set: number[]) => {
      if (set.length === size) { found.push({ set, far: set.reduce((sum, a, i) => sum + set.slice(i + 1).reduce((x, b) => x + C.between(a, b), 0), 0) }); return; }
      for (let i = from; i < all.length; i++) pick(i + 1, [...set, all[i]]);
    };
    pick(0, []);
    const again = Math.max(1, 2 * size - all.length), fresh = found.filter((f) => f.set.filter((n) => before.includes(n)).length <= again);
    const near = (fresh.length ? fresh : found).sort((a, b) => a.far - b.far), set = [...(near[Math.floor(rng() * Math.min(3, near.length))]?.set ?? [0])];
    set.unshift(...set.splice(Math.floor(rng() * set.length), 1));
    return set;
  }

  // ---------------------------------------------------------------- what waits in the yards

  payFor(kind: string, from: number, to: number): number {
    const R = this.sim.rules, K = this.sim.loadDef(kind);
    return Math.round(((R.payBase + R.payMetre * this.sim.country.between(from, to)) * K.worth + (K.trick === "gold" ? R.goldPay : 0)) / 5) * 5;
  }
  /** Yards want things more the longer nobody comes, so the best load is always somewhere else. */
  private hunger(fresh: boolean, dt = 0): void {
    const { state: s, rules: R, country: C, rng } = this.sim, n = this.open.length, low = R.wantLeast, high = R.wantMost;
    if (fresh) {
      const all = this.open.map((_, i) => low + (high - low) * 0.9 * (i / Math.max(1, n - 1)));
      this.want = C.depots.map((d) => (this.open.includes(d.n) ? all.splice(Math.floor(rng() * all.length), 1)[0] : 0));
      s.want.clear(); for (const w of this.want) s.want.push(Math.round(w * 10) / 10);
      return;
    }
    const grow = (0.002 + R.wantGrow * this.sim.people().length) * dt;
    this.want.forEach((w, i) => {
      if (!w) return;
      this.want[i] = w = Math.min(high, w + grow);
      const now = Math.round(w * 10) / 10, was = s.want[i];
      if (Math.abs(now - was) < 0.05) return;
      s.want[i] = now;
      for (const [k, t] of s.trailers) if (t.to === i && t.stand >= 0 && k !== s.gold) t.pay = this.asks(k, i);
      if (now >= high - 0.05 && was < high - 0.05) this.sim.fx("hungry", "", C.depots[i], i);
    });
  }
  private asks(id: string, to: number): number { return Math.round((this.plain.get(id) ?? 0) * this.sim.state.want[to] / 10) * 10; }
  /** A new load. The three in a yard are never the same, and do not all go to the same place. */
  private bring(d: Depot, n: number): void {
    const sim = this.sim, s = sim.state, here = [...s.trailers.values()].filter((t) => t.home === d.n && t.stand >= 0), kinds = Object.entries(sim.content.loads).filter(([k, l]) => l.often > 0 && !here.some((t) => t.kind === k));
    let luck = sim.rng() * kinds.reduce((sum, [, l]) => sum + l.often, 0), kind = kinds[0]?.[0] ?? Object.keys(sim.content.loads)[0];
    for (const [k, l] of kinds) { luck -= l.often; if (luck <= 0) { kind = k; break; } }
    // Two for the closest one and one for another, because a long way needs a good reason.
    const far = (o: number) => sim.country.between(d.n, o) * (1 + 1.2 * here.filter((t) => t.to === o).length) * (0.9 + 0.2 * sim.rng());
    const to = this.open.filter((o) => o !== d.n).map((o) => [far(o), o]).sort((a, b) => a[0] - b[0])[0]?.[1] ?? (d.n + 1) % sim.country.depots.length;
    this.add(kind, d, n, to);
  }
  private add(kind: string, d: Depot, n: number, to: number): string {
    const t = new Trailer(), at = d.stands[n], id = `t${++this.made}`;
    Object.assign(t, { kind, x: at.x, y: at.y, a: at.a, to, pay: this.payFor(kind, d.n, to), home: d.n, stand: n });
    this.plain.set(id, t.pay);
    if (this.sim.loadDef(kind).trick !== "gold") t.pay = this.asks(id, to);
    this.sim.state.trailers.set(id, t);
    return id;
  }
  private takeAway(id: string): void { const t = this.sim.state.trailers.get(id); if (t && t.stand >= 0) this.wait[t.home][t.stand] = 2.5; this.sim.state.trailers.delete(id); this.loose.delete(id); this.plain.delete(id); this.past.delete(id); if (this.sim.state.gold === id) this.sim.state.gold = ""; }

  step(dt: number): void {
    const sim = this.sim, s = sim.state;
    this.hunger(false, dt);
    this.wait.forEach((w, d) => w.forEach((t, n) => { if (t > 0 && (w[n] = t - dt) <= 0) { const D = sim.country.depots[d], at = D.stands[n]; if (sim.people().some(([, p]) => Math.hypot(p.x - at.x + Math.cos(at.a) * 4, p.y - at.y + Math.sin(at.a) * 4) < 8)) w[n] = 0.4; else this.bring(D, n); } }));
    for (const [id, l] of this.loose) {
      const t = s.trailers.get(id);
      if (!t) { this.loose.delete(id); continue; }
      l.v -= clamp(l.v, -5 * dt, 5 * dt); l.idle += dt;
      t.x += Math.cos(t.a) * l.v * dt; t.y += Math.sin(t.a) * l.v * dt;
      const g = sim.country.ground(t.x, t.y), wet = !g.hard && g.h < -0.7;
      if (wet || (l.idle > 35 && id !== s.gold)) {
        sim.fx("gone", id, t);
        if (id === s.gold) { const d = sim.country.depots[t.home]; t.x = d.x; t.y = d.y; t.a = d.a; l.v = l.idle = 0; } else this.takeAway(id);
      }
    }
    // What somebody pulls: a rough idea of where that is, for maps and for whoever wants to steal it.
    for (const [, p] of sim.people()) { const t = sim.trailerOf(p); if (t) { const at = boxAt(p, 0); if (Math.hypot(at.x - t.x, at.y - t.y) > 1.5 || Math.abs(tame(p.tail - t.a)) > 0.1) { t.x = at.x; t.y = at.y; t.a = p.tail; } } }
    this.golden(dt);
    this.orders(dt);
  }

  /** The load that everybody wants. It is announced, and then it stands in one of the open yards. */
  private golden(dt: number): void {
    const sim = this.sim, s = sim.state, kind = Object.entries(sim.content.loads).find(([, l]) => l.trick === "gold")?.[0];
    const has = s.trailers.get(s.gold)?.by, who = has && s.players.get(has);
    if (who && sim.rules.goldTick && (this.shine += dt) >= 1) { this.shine -= 1; this.earn(who, sim.rules.goldTick); sim.fx("shine", has, who, sim.rules.goldTick); }
    if (!this.goldT || s.gold || !kind) return;
    // Only when there is time to bring it.
    if (s.clock < 34) { this.goldT = s.goldIn = 0; return; }
    this.goldT -= dt;
    s.goldIn = this.goldT < 8 ? Math.max(0.01, this.goldT) : 0;
    if (this.goldT > 0) return;
    // Closest to whoever needs it most.
    const mid = sim.ranking().at(-1)?.[1] ?? { x: 0, y: 0 }, yards = this.open.map((k) => sim.country.depots[k]);
    const d = yards.sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y))[0], n = 1, was = [...s.trailers].find(([, t]) => t.home === d.n && t.stand === n);
    if (was) this.takeAway(was[0]);
    this.wait[d.n][n] = 0;
    const to = [...yards].sort((a, b) => sim.country.between(d.n, b.n) - sim.country.between(d.n, a.n))[0];
    s.gold = this.add(kind, d, n, to.n); s.goldIn = 0;
    // As soon as somebody brings it, there is another one.
    this.goldT = 9;
    sim.fx("gold", s.gold, d);
  }

  /** A load that a yard wants right now, or two when there are more people. It pays double for whoever brings it in time, and everybody sees it. */
  private orders(dt: number): void {
    const sim = this.sim, s = sim.state, R = sim.rules, many = sim.people().length >= R.orderTwo;
    for (const o of this.order) {
      const t = s.trailers.get(o.id); if (!t) { o.id = ""; this.orderT = Math.max(this.orderT, sim.mode.orderEvery); continue; }
      o.left -= dt; const now = Math.max(0, Math.ceil(o.left));
      if (t.rush !== now) t.rush = now;
      if (o.left <= 0) { sim.fx("late", o.id, t); o.id = ""; this.orderT = Math.max(this.orderT, sim.mode.orderEvery); }
    }
    this.order = this.order.filter((o) => o.id);
    // Next to the golden load there is only one of these, and only when there are people enough for both.
    const gold = !!s.gold || (this.goldT > 0 && this.goldT < 20), most = (many ? 2 : 1) - (gold ? 1 : 0);
    if (!this.orderT || this.order.length >= most || s.clock < 40) return;
    if ((this.orderT -= dt) > 0) return;
    this.orderT = 0.001;
    // Something that waits, close to whoever needs it most, and not in the yard of the other one.
    const low = sim.ranking().filter(([, p]) => !p.trailer), mid = (low.at(-1) ?? sim.ranking().at(-1))?.[1], at = this.order.map((o) => s.trailers.get(o.id)?.home);
    const all = mid ? [...s.trailers].filter(([k, q]) => q.stand >= 0 && k !== s.gold && !q.rush && !at.includes(q.home)).map(([k, q]) => [k, q, Math.hypot(q.x - mid.x, q.y - mid.y) + 60 * sim.rng()] as const).sort((a, b) => a[2] - b[2])[0] : undefined;
    if (!all) { this.orderT = 2; return; }
    const left = R.orderTime + sim.country.between(all[1].home, all[1].to) / 10; this.order.push({ id: all[0], left }); this.orderT = sim.mode.orderEvery;
    all[1].rush = Math.ceil(left);
    sim.fx("order", all[0], all[1], all[1].rush);
  }

  // ---------------------------------------------------------------- hitching, stealing and leaving

  /** What the button would do now. */
  offer(id: string, p: Player, m: Meta, dt: number): void {
    const sim = this.sim, R = sim.rules, s = sim.state, reach = sim.content.gear[p.gear]?.hook ?? 1;
    p.can = p.what = "";
    const own = sim.trailerOf(p);
    // Not with a thumb on the brake: whoever backs into a bay does not want to throw half of the money away.
    if (own && sim.country.ground(p.x, p.y).depot === own.to) { if (p.v < -0.5 || m.cmd.gas < 0) { p.can = ""; if (m.task?.what === "dump") { m.task = null; p.tug = 0; } return; } p.can = "dump"; }
    let least = R.hook * reach;
    if (!own) for (const [k, t] of s.trailers) {
      const was = this.past.get(k);
      if (t.by || (was && was.last === id && sim.now < was.at + 1)) continue;
      // What is behind you is what you mean.
      const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy) + (dx * Math.cos(p.dir) + dy * Math.sin(p.dir) > 4 ? 2 : 0);
      if (d < least) { least = d; p.can = "hitch"; p.what = k; }
    }
    if (!p.can && sim.now >= m.tired) {
      // Once you are at it, you have to stay next to the hitch.
      const busy = m.task?.what === "steal"; let close = R.stealRange * reach;
      for (const [k, q] of sim.people()) {
        if (q === p || !q.trailer || (q.safe > 0 && !this.angry(id, k)) || q.ox || q.oy) continue;
        const t = s.trailers.get(q.trailer);
        if (!t || sim.country.ground(q.x, q.y).depot === t.to) continue;
        // Anywhere beside the truck or its trailer. Once you are at it, you may hang back a little.
        let d = 99; for (const at of [0, -4, -8]) { const o = boxAt(q, at); d = Math.min(d, Math.hypot(o.x - p.x, o.y - p.y), Math.hypot(o.x - p.x - Math.cos(p.dir) * 3, o.y - p.y - Math.sin(p.dir) * 3)); }
        if (busy && k === m.task!.whom) d -= 2.5;
        if (d < close) { close = d; p.can = own ? "unhook" : "steal"; p.what = k; }
      }
    }
    if (!p.can && own) p.can = "drop";

    // Things that take a moment.
    const task = m.task;
    if (task?.what === "steal") {
      if ((p.can === "steal" || p.can === "unhook") && p.what === task.whom) {
        const q = s.players.get(task.whom)!; q.thief = id;
        // A tug of war: with a burst of power they pull it back, unless the thief has one too.
        task.t += q.burn ? (p.burn ? 0.5 : -R.tugBack) * dt : dt; p.tug = clamp(task.t / sim.stealTime, 0, 1);
        if (task.t < 0) this.shake(id);
        else if (task.t >= sim.stealTime) this.steal(id, p, task.whom, p.can === "unhook");
      } else {
        // Out of reach. Whoever boosted away did that on purpose.
        const q = s.players.get(task.whom); if (q?.burn && q.trailer && task.t > 0.15) this.shake(id); else { if (q?.thief === id) q.thief = ""; m.task = null; p.tug = 0; }
      }
    } else if (task) {
      task.t += dt; p.tug = Math.min(1, task.t / 0.6);
      if (!m.cmd.hook || p.can !== task.what) { m.task = null; p.tug = 0; } else if (task.t >= 0.6) { m.task = null; p.tug = 0; if (task.what === "dump") this.deliver(id, p, null); else this.drop(id); }
    }
    if (p.thief && this.sim.meta.get(p.thief)?.task?.whom !== id) p.thief = "";
  }
  press(id: string, p: Player, m: Meta): void {
    if (p.stun > 0) return;
    if (p.can === "hitch") this.hitch(id, p.what);
    else if (p.can === "steal" || p.can === "unhook") { if (!m.task) { m.task = { what: "steal", whom: p.what, t: 0 }; this.sim.fx("tug", p.what, p, 0, id); } }
    else if ((p.can === "drop" || p.can === "dump") && !m.task) m.task = { what: p.can, whom: "", t: 0 };
  }
  /** A thief loses their grip, and has to catch their breath. */
  shake(id: string): void {
    const m = this.sim.meta.get(id), p = this.sim.state.players.get(id), q = this.sim.state.players.get(m?.task?.whom ?? "");
    if (!m || !p || m.task?.what !== "steal") return;
    this.sim.fx("shake", m.task.whom, q ?? p, 0, id);
    if (q?.thief === id) q.thief = "";
    m.task = null; p.tug = 0; p.can = ""; m.tired = this.sim.now + this.sim.rules.tired;
  }
  hitch(id: string, trailer: string): void {
    const sim = this.sim, s = sim.state, p = s.players.get(id), t = s.trailers.get(trailer);
    if (!p || !t || t.by || p.trailer) return;
    if (t.stand >= 0) { this.wait[t.home][t.stand] = 2.5; t.stand = -1; if (trailer !== s.gold) this.want[t.to] = Math.max(sim.rules.wantLeast, this.want[t.to] - sim.rules.wantDrop); }
    this.loose.delete(trailer);
    // Letting go and hitching again does not make it safe again.
    const was = this.past.get(trailer), guard = was?.last === id ? Math.max(0, was.safe - sim.now) : sim.loadDef(t.kind).trick === "gold" ? sim.rules.goldGuard : sim.rules.guard;
    // Whoever was just robbed gets the next one home in peace.
    const m = sim.meta.get(id)!, mercy = m.sore && trailer !== s.gold ? sim.rules.mercy : 0; m.sore = false;
    this.take(p, id, trailer, t, Math.max(sim.rules.calm - (sim.long - s.clock), guard, mercy));
    sim.fx("hitch", id, p, t.pay);
  }
  private take(p: Player, id: string, trailer: string, t: Trailer, safe: number): void {
    const was = this.past.get(trailer) ?? { ids: new Set<string>(), last: "", at: 0, safe: 0 };
    was.ids.add(id); was.last = id; this.past.set(trailer, was);
    t.by = id; p.trailer = trailer; p.tow = t.kind; p.safe = safe;
    p.tail = p.dir + tame(t.a - p.dir); p.tw = p.sway = p.swayV = 0;
    p.ox = t.x - p.x; p.oy = t.y - p.y;
    if (!p.ox && !p.oy) p.ox = 0.05;
    p.can = ""; p.tug = 0;
  }
  /** Leaves the trailer where it is, rolling on for a moment. */
  drop(id: string): void {
    const sim = this.sim, p = sim.state.players.get(id), t = p && sim.trailerOf(p);
    if (!p || !t) return;
    const at = boxAt(p, 0), was = this.past.get(p.trailer);
    if (was) { was.at = this.sim.now; was.safe = this.sim.now + p.safe; }
    this.loose.set(p.trailer, { v: p.v * Math.cos(p.dir - p.tail), idle: 0 });
    t.by = ""; t.x = at.x; t.y = at.y; t.a = p.tail;
    sim.fx("drop", id, at);
    p.trailer = p.tow = ""; p.grade = 0; p.dock = -1;
  }
  /** Somebody goes away. What they had is for whoever finds it. */
  letGo(id: string): void {
    this.drop(id);
    for (const q of this.sim.state.players.values()) if (q.thief === id) q.thief = "";
  }
  /** Whether this one was robbed by that one a moment ago, and may take it back. */
  angry(id: string, by: string): boolean { const m = this.sim.meta.get(id)!; return m.grudge === by && this.sim.now < m.grudgeTill && this.sim.now > m.grudgeTill - this.sim.rules.revenge + (this.sim.state.players.get(by)?.trailer === this.sim.state.gold ? this.sim.rules.goldGuard : this.sim.rules.stealBack); }
  /** Nobody asks where it came from: the open yard that is the least driving for whoever has it now. */
  private fence(p: Player): number {
    const C = this.sim.country, far = (d: number) => C.guide(p.x, p.y, p.dir, d, 1).left;
    return this.open.map((d) => [far(d), d]).sort((a, b) => a[0] - b[0])[0][1];
  }
  private steal(id: string, p: Player, from: string, only: boolean): void {
    const sim = this.sim, q = sim.state.players.get(from)!, trailer = q.trailer, t = sim.state.trailers.get(trailer);
    sim.meta.get(id)!.task = null; p.tug = 0; q.thief = "";
    if (!t) return;
    this.drop(from);
    q.lost++; sim.meta.get(from)!.sore = true;
    // Angry people are fast, and may take it back at once. After that it is even, or two people would do nothing else.
    const m = sim.meta.get(from)!, mine = sim.meta.get(id)!, back = mine.grudge === from && sim.now < mine.grudgeTill;
    if (!back) { m.grudge = id; m.grudgeTill = sim.now + sim.rules.revenge; q.tank = 1; }
    mine.grudge = ""; mine.sore = false;
    if (only) { sim.fx("unhook", from, q, t.pay, id); return; }
    this.loose.delete(trailer);
    const fresh = !this.past.get(trailer)?.ids.has(id), leads = sim.ranking()[0][0] === from, gold = sim.loadDef(t.kind).trick === "gold";
    this.take(p, id, trailer, t, gold ? sim.rules.goldGuard : sim.rules.guard * (1 + t.steals * sim.rules.stealGuard));
    p.stolen++;
    // Off you go, with a full tank and a short way.
    p.tank = 1; if (sim.rules.fence && !gold && !t.rush) t.to = this.fence(p);
    // Everybody wants what was stolen, and a thief gets something at once. Only the first time, or two friends would hand it to each other all evening.
    if (fresh) {
      const cash = Math.round(t.pay * t.left * sim.rules.stealCash * (leads ? 2 : 1) * (gold ? 0.5 : 1));
      this.earn(p, cash); if (cash) sim.fx("cash", id, p, cash, from);
      if (t.steals < sim.rules.stealMost) t.pay = Math.min(65000, Math.round((t.pay * (1 + sim.rules.stealPay * (gold ? 0.5 : 1))) / 10) * 10);
    }
    t.steals++;
    sim.fx("steal", from, q, t.pay, id);
  }

  // ---------------------------------------------------------------- money

  earn(p: Player, n: number): void { const v = Math.max(0, Math.round(n)); p.kos = Math.min(65000, p.kos + v); p.earned = Math.min(65000, p.earned + v); }
  get bonus(): number { return bonusOf(this.sim.state.weather, this.sim.mode); }
  /** Parked in a bay, or without one just left there. */
  deliver(id: string, p: Player, at: Parking | null, nose = false): void {
    const sim = this.sim, R = sim.rules, t = sim.trailerOf(p), trailer = p.trailer;
    if (!t) return;
    const grade = at ? Math.min(gradeOf(at), t.rope > 1 ? R.perfectAt - 1 : 100) : nose ? NOSE : -1, { pay, park, extra, calm } = deliveryPay(t, sim.state, sim.content, grade);
    this.earn(p, pay);
    p.loads++; p.best = Math.max(p.best, pay);
    if (grade >= R.perfectAt) p.perfects++; else if (grade === -1) p.tale.dumps++;
    const back = boxAt(p, -TRAILER.back / 2);
    sim.emit({ k: "paid", id, x: back.x, y: back.y, n: pay, grade, load: t.kind, depot: t.to, base: t.pay, left: t.left, park, extra, calm });
    if (trailer === sim.state.gold) sim.fx("goldgone", id, p, pay);
    if (t.rush) sim.fx("ordered", trailer, p, pay, id);
    p.trailer = p.tow = p.can = p.what = ""; p.grade = 0; p.dock = -1; p.tug = 0;
    sim.meta.get(id)!.task = null; sim.meta.get(id)!.tries = false;
    // The dock stops you. And lighter at once, so off you go.
    if (at) p.v = Math.max(p.v, -0.4);
    p.tank = Math.min(1, p.tank + (grade >= R.perfectAt ? 0.6 : 0.25));
    this.takeAway(trailer);
  }
  /** Nothing is left of it. Everybody close gets some of it, and whoever had it can get something new at once. */
  burst(id: string, p: Player, t: Trailer): void {
    const sim = this.sim, trailer = p.trailer, pay = Math.round(t.pay * sim.rules.consolation * this.bonus), at = boxAt(p, -5), kind = sim.loadDef(t.kind);
    this.earn(p, pay); sim.fx("burst", id, at, pay, t.kind);
    for (const q of sim.state.players.values()) if (q.thief === id) q.thief = "";
    if (p.thief) this.shake(p.thief);
    if (kind.moves !== "no") for (let i = 0; i < 3; i++) sim.cargo.leak(p);
    p.trailer = p.tow = p.can = p.what = p.thief = ""; p.grade = 0; p.dock = -1; p.tug = 0; p.tank = 1; p.lost++;
    sim.meta.get(id)!.task = null;
    this.takeAway(trailer);
    sim.contacts.blow(id, p, kind.trick === "bangs" ? 8 : 3);
  }
  /** The last whistle: whoever is still on the road gets paid for the way they came. */
  lastPay(): void {
    const sim = this.sim;
    for (const [id, p] of sim.people()) {
      const t = sim.trailerOf(p);
      if (!t) continue;
      const all = Math.max(1, sim.country.between(t.home, t.to)), left = sim.country.guide(p.x, p.y, p.dir, t.to, 1).left, pay = Math.round(t.pay * t.left * this.bonus * sim.rules.dump * clamp(1 - left / all, 0, 1));
      if (pay > 0) { this.earn(p, pay); sim.emit({ k: "paid", id, x: p.x, y: p.y, n: pay, grade: -1, load: t.kind, depot: t.to, base: t.pay, left: t.left, park: sim.rules.dump * clamp(1 - left / all, 0, 1), extra: this.bonus, calm: 1 }); }
    }
  }
}

import { TRAILER, type Depot } from "./country.ts";
import { boxAt, gradeOf, tame, type Parking } from "./drive.ts";
import { bonusOf, Trailer, type Player } from "./schema.ts";
import type { Meta, TruckSim } from "./sim.ts";

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
/** Seconds in which somebody who was robbed may take it back before anybody else can. */
const REVENGE = 12;
/** How a trailer on the road rolls on when nobody pulls it. */
interface Loose { v: number; idle: number }

/** The loads that wait, who has which one, and what they pay. */
export class Jobs {
  /** Yards in the order in which people start there. */
  first: number[] = [0];
  readonly loose = new Map<string, Loose>();
  /** Seconds until something new stands on a place, per yard. */
  private wait: number[][] = [];
  private made = 0;
  /** How badly every yard wants something, and what a load would pay when nobody cared. */
  private want: number[] = []; private readonly plain = new Map<string, number>();
  private goldT = 0;
  private readonly sim: TruckSim;
  constructor(sim: TruckSim) { this.sim = sim; }

  reset(): void {
    const s = this.sim.state, C = this.sim.country, left = C.depots.map((d) => d.n);
    s.trailers.clear(); this.loose.clear(); this.plain.clear(); this.made = 0;
    this.hunger(true);
    this.first = [];
    // The first yard is by luck, and the next ones are close to it, so that everybody meets soon.
    if (left.length) this.first.push(left.splice(Math.floor(this.sim.rng() * left.length), 1)[0]);
    left.sort((a, b) => C.between(this.first[0], a) - C.between(this.first[0], b));
    this.first.push(...left);
    this.wait = C.depots.map((d) => d.stands.map(() => 0));
    for (const d of C.depots) d.stands.forEach((_, n) => this.bring(d, n));
    this.newShift();
  }
  newShift(): void {
    const { state: s, mode } = this.sim;
    this.goldT = mode.goldAt && (s.shift > 1 || mode.shifts <= 1) ? Math.min(mode.goldAt, this.sim.long * 0.4) : 0;
    s.goldIn = 0;
  }

  // ---------------------------------------------------------------- what waits in the yards

  payFor(kind: string, from: number, to: number): number {
    const R = this.sim.rules, K = this.sim.loadDef(kind);
    return Math.round(((R.payBase + R.payMetre * this.sim.country.between(from, to)) * K.worth + (K.trick === "gold" ? R.goldPay : 0)) / 5) * 5;
  }
  /** Yards want things more the longer nobody comes, so the best load is always somewhere else. */
  private hunger(fresh: boolean, dt = 0): void {
    const { state: s, rules: R, country: C, rng } = this.sim, n = C.depots.length, low = R.wantLeast, high = R.wantMost;
    if (fresh) {
      const all = C.depots.map((_, i) => low + (high - low) * 0.9 * (i / Math.max(1, n - 1)));
      this.want = C.depots.map(() => all.splice(Math.floor(rng() * all.length), 1)[0]);
      s.want.clear(); for (const w of this.want) s.want.push(Math.round(w * 10) / 10);
      return;
    }
    const grow = (0.002 + R.wantGrow * this.sim.people().length) * dt;
    this.want.forEach((w, i) => {
      this.want[i] = w = Math.min(high, w + grow);
      const now = Math.round(w * 10) / 10, was = s.want[i];
      if (Math.abs(now - was) < 0.05) return;
      s.want[i] = now;
      for (const [k, t] of s.trailers) if (t.to === i && t.stand >= 0 && k !== s.gold) t.pay = this.asks(k, i);
      if (now >= high - 0.05 && was < high - 0.05) this.sim.fx("hungry", "", C.depots[i], i);
    });
  }
  private asks(id: string, to: number): number { return Math.round((this.plain.get(id) ?? 0) * this.sim.state.want[to] / 10) * 10; }
  /** A new load. The three in a yard are never the same, and do not go to the same place. */
  private bring(d: Depot, n: number): void {
    const sim = this.sim, s = sim.state, here = [...s.trailers.values()].filter((t) => t.home === d.n && t.stand >= 0), kinds = Object.entries(sim.content.loads).filter(([k, l]) => l.often > 0 && !here.some((t) => t.kind === k));
    let luck = sim.rng() * kinds.reduce((sum, [, l]) => sum + l.often, 0), kind = kinds[0]?.[0] ?? Object.keys(sim.content.loads)[0];
    for (const [k, l] of kinds) { luck -= l.often; if (luck <= 0) { kind = k; break; } }
    const near = sim.country.depots.filter((o) => o.n !== d.n && !here.some((t) => t.to === o.n)).sort((a, b) => sim.country.between(d.n, a.n) - sim.country.between(d.n, b.n));
    // The nearest ones most of the time, because a long way needs a good reason.
    const to = near[Math.min(near.length - 1, Math.floor(sim.rng() ** 2.2 * near.length))]?.n ?? (d.n + 1) % sim.country.depots.length;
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
  private takeAway(id: string): void { const t = this.sim.state.trailers.get(id); if (t && t.stand >= 0) this.wait[t.home][t.stand] = 2.5; this.sim.state.trailers.delete(id); this.loose.delete(id); this.plain.delete(id); if (this.sim.state.gold === id) this.sim.state.gold = ""; }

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
      if (wet || (l.idle > 35 && id !== s.gold && !sim.people().some(([, p]) => Math.hypot(p.x - t.x, p.y - t.y) < 60))) {
        sim.fx("gone", id, t);
        if (id === s.gold) { const d = sim.country.depots[t.home]; t.x = d.x; t.y = d.y; t.a = d.a; l.v = l.idle = 0; } else this.takeAway(id);
      }
    }
    // What somebody pulls: a rough idea of where that is, for maps and for whoever wants to steal it.
    for (const [, p] of sim.people()) { const t = sim.trailerOf(p); if (t) { const at = boxAt(p, 0); if (Math.hypot(at.x - t.x, at.y - t.y) > 1.5 || Math.abs(tame(p.tail - t.a)) > 0.1) { t.x = at.x; t.y = at.y; t.a = p.tail; } } }
    this.golden(dt);
  }

  /** The load that everybody wants. It is announced, and then it stands in a yard in the middle of everybody. */
  private golden(dt: number): void {
    const sim = this.sim, s = sim.state, kind = Object.entries(sim.content.loads).find(([, l]) => l.trick === "gold")?.[0];
    if (!this.goldT || s.gold || !kind) return;
    this.goldT -= dt;
    s.goldIn = this.goldT < 8 ? Math.max(0.01, this.goldT) : 0;
    if (this.goldT > 0) return;
    const all = sim.people(), mid = { x: all.reduce((a, [, p]) => a + p.x, 0) / all.length, y: all.reduce((a, [, p]) => a + p.y, 0) / all.length };
    const d = [...sim.country.depots].sort((a, b) => Math.hypot(a.x - mid.x, a.y - mid.y) - Math.hypot(b.x - mid.x, b.y - mid.y))[0], n = 1, was = [...s.trailers].find(([, t]) => t.home === d.n && t.stand === n);
    if (was) this.takeAway(was[0]);
    this.wait[d.n][n] = 0;
    const to = [...sim.country.depots].sort((a, b) => sim.country.between(d.n, b.n) - sim.country.between(d.n, a.n))[Math.floor(sim.rng() * 2)];
    s.gold = this.add(kind, d, n, to.n); s.goldIn = 0;
    // Only when there is time to bring another one.
    this.goldT = s.clock > sim.mode.goldAt + 40 ? sim.mode.goldAt : 0;
    sim.fx("gold", s.gold, d);
  }

  // ---------------------------------------------------------------- hitching, stealing and leaving

  /** What the button would do now. */
  offer(id: string, p: Player, m: Meta, dt: number): void {
    const sim = this.sim, R = sim.rules, s = sim.state, reach = sim.content.gear[p.gear]?.hook ?? 1;
    p.can = p.what = "";
    const own = sim.trailerOf(p);
    if (own && sim.country.ground(p.x, p.y).depot === own.to) p.can = "dump";
    let least = R.hook * reach;
    if (!own) for (const [k, t] of s.trailers) {
      if (t.by) continue;
      // What is behind you is what you mean.
      const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy) + (dx * Math.cos(p.dir) + dy * Math.sin(p.dir) > 4 ? 2 : 0);
      if (d < least) { least = d; p.can = "hitch"; p.what = k; }
    }
    if (!p.can) {
      // Once you are at it, you have to stay next to the hitch.
      const busy = m.task?.what === "steal"; let close = R.stealRange * reach;
      for (const [k, q] of sim.people()) {
        if (q === p || !q.trailer || (q.safe > 0 && !this.angry(id, k)) || q.ox || q.oy) continue;
        const t = s.trailers.get(q.trailer);
        if (!t || sim.country.ground(q.x, q.y).depot === t.to) continue;
        const d = Math.min(Math.hypot(q.x - p.x, q.y - p.y), busy ? 99 : Math.hypot(q.x - p.x - Math.cos(p.dir) * 3, q.y - p.y - Math.sin(p.dir) * 3));
        if (d < close) { close = d; p.can = own ? "unhook" : "steal"; p.what = k; }
      }
    }
    if (!p.can && own) p.can = "drop";

    // Things that take a moment.
    const task = m.task;
    if (task?.what === "steal") {
      if ((p.can === "steal" || p.can === "unhook") && p.what === task.whom) {
        task.t += dt; p.tug = Math.min(1, task.t / sim.stealTime);
        s.players.get(task.whom)!.thief = id;
        if (task.t >= sim.stealTime) this.steal(id, p, task.whom, p.can === "unhook");
      } else { const q = s.players.get(task.whom); if (q?.thief === id) q.thief = ""; m.task = null; p.tug = 0; }
    } else if (task?.what === "drop") {
      task.t += dt; p.tug = Math.min(1, task.t / 0.6);
      if (!m.cmd.hook || p.can !== "drop") { m.task = null; p.tug = 0; } else if (task.t >= 0.6) { m.task = null; p.tug = 0; this.drop(id); }
    }
    if (p.thief && this.sim.meta.get(p.thief)?.task?.whom !== id) p.thief = "";
  }
  press(id: string, p: Player, m: Meta): void {
    if (p.stun > 0) return;
    if (p.can === "hitch") this.hitch(id, p.what);
    else if (p.can === "dump") this.deliver(id, p, null);
    else if (p.can === "steal" || p.can === "unhook") { if (!m.task) { m.task = { what: "steal", whom: p.what, t: 0 }; this.sim.fx("tug", p.what, p, 0, id); } }
    else if (p.can === "drop" && !m.task) m.task = { what: "drop", whom: "", t: 0 };
  }
  hitch(id: string, trailer: string): void {
    const sim = this.sim, s = sim.state, p = s.players.get(id), t = s.trailers.get(trailer);
    if (!p || !t || t.by || p.trailer) return;
    if (t.stand >= 0) { this.wait[t.home][t.stand] = 2.5; t.stand = -1; if (trailer !== s.gold) this.want[t.to] = Math.max(sim.rules.wantLeast, this.want[t.to] - sim.rules.wantDrop); }
    this.loose.delete(trailer);
    this.take(p, id, trailer, t, Math.max(sim.rules.calm - (sim.long - s.clock), sim.loadDef(t.kind).trick === "gold" ? sim.rules.guard / 2 : sim.rules.guard));
    sim.fx("hitch", id, p, t.pay);
  }
  private take(p: Player, id: string, trailer: string, t: Trailer, safe: number): void {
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
    const at = boxAt(p, 0);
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
  angry(id: string, by: string): boolean { const m = this.sim.meta.get(id)!; return m.grudge === by && this.sim.now < m.grudgeTill && this.sim.now > m.grudgeTill - REVENGE + 1.2; }
  private steal(id: string, p: Player, from: string, only: boolean): void {
    const sim = this.sim, q = sim.state.players.get(from)!, trailer = q.trailer, t = sim.state.trailers.get(trailer);
    sim.meta.get(id)!.task = null; p.tug = 0; q.thief = "";
    if (!t) return;
    this.drop(from);
    q.lost++;
    // Angry people are fast, and may take it back at once. After that it is even, or two people would do nothing else.
    const m = sim.meta.get(from)!, mine = sim.meta.get(id)!, back = mine.grudge === from && sim.now < mine.grudgeTill;
    if (!back) { m.grudge = id; m.grudgeTill = sim.now + REVENGE; q.tank = 1; }
    mine.grudge = "";
    if (only) { sim.fx("unhook", from, q, t.pay, id); return; }
    this.loose.delete(trailer);
    this.take(p, id, trailer, t, sim.rules.guard * (sim.loadDef(t.kind).trick === "gold" ? 0.5 : 1) * (1 + t.steals * sim.rules.stealGuard));
    p.stolen++;
    // Everybody wants what was stolen.
    if (t.steals < sim.rules.stealMost) t.pay = Math.min(65000, t.pay + Math.round((t.pay / (1 + t.steals * sim.rules.stealPay)) * sim.rules.stealPay / 10) * 10);
    t.steals++;
    sim.fx("steal", from, q, t.pay, id);
  }

  // ---------------------------------------------------------------- money

  earn(p: Player, n: number): void { const v = Math.max(0, Math.round(n)); p.kos = Math.min(65000, p.kos + v); p.earned = Math.min(65000, p.earned + v); }
  get bonus(): number { return bonusOf(this.sim.state.weather, this.sim.mode); }
  /** Parked in a bay, or without one just left there. */
  deliver(id: string, p: Player, at: Parking | null): void {
    const sim = this.sim, R = sim.rules, t = sim.trailerOf(p), trailer = p.trailer;
    if (!t) return;
    const grade = at ? gradeOf(at) : -1, times = !at ? R.dump : grade >= R.perfectAt ? R.perfect : grade >= R.goodAt ? R.good : R.sloppy, pay = Math.round(t.pay * t.left * times * this.bonus);
    this.earn(p, pay);
    p.loads++; p.best = Math.max(p.best, pay);
    if (grade >= R.perfectAt) p.perfects++; else if (grade < 0) p.tale.dumps++;
    const back = boxAt(p, -TRAILER.back / 2);
    sim.emit({ k: "paid", id, x: back.x, y: back.y, n: pay, grade, load: t.kind, depot: t.to, base: t.pay, left: t.left, park: times, extra: this.bonus });
    if (trailer === sim.state.gold) sim.fx("goldgone", id, p, pay);
    p.trailer = p.tow = p.can = p.what = ""; p.grade = 0; p.dock = -1; p.tug = 0;
    sim.meta.get(id)!.task = null;
    // Lighter at once, so off you go.
    p.tank = Math.min(1, p.tank + (grade >= R.perfectAt ? 0.6 : 0.25));
    this.takeAway(trailer);
  }
  /** The last whistle: whoever is still on the road gets paid for the way they came. */
  lastPay(): void {
    const sim = this.sim;
    for (const [id, p] of sim.people()) {
      const t = sim.trailerOf(p);
      if (!t) continue;
      const all = Math.max(1, sim.country.between(t.home, t.to)), left = sim.country.guide(p.x, p.y, p.dir, t.to, 1).left, pay = Math.round(t.pay * t.left * this.bonus * sim.rules.dump * clamp(1 - left / all, 0, 1));
      if (pay > 0) { this.earn(p, pay); sim.emit({ k: "paid", id, x: p.x, y: p.y, n: pay, grade: -1, load: t.kind, depot: t.to, base: t.pay, left: t.left, park: sim.rules.dump * clamp(1 - left / all, 0, 1), extra: this.bonus }); }
    }
  }
}

import type { Country } from "./country.ts";
import { cabAt } from "./drive.ts";
import { Cam, Geese, GOOSE, Hiker, type Player } from "./schema.ts";
import type { Meta, TruckSim } from "./sim.ts";

const WALK = 2.2, FLY = 3, LOOKS = 8;
/** Where a camera looks at the road: this spot, and the way the road goes there. */
interface Spot { x: number; y: number; dx: number; dy: number; half: number; road: number; s: number }
const spots = new WeakMap<Country, Spot[]>();
/** The best places to go fast, the best one first: long and straight, and far from yards, crossings and each other. */
function fastSpots(C: Country): Spot[] {
  let all = spots.get(C);
  if (all) return all;
  const found: (Spot & { score: number })[] = [];
  for (const r of C.roads) if (r.kind !== "dirt") for (let s = 60; s < r.len - 60; s += 12) {
    const q = C.at(r, s), a = C.at(r, s - 55), b = C.at(r, s + 55), cross = Math.min(...r.stops.map((o) => Math.abs(o.s - s)));
    if (cross < 55 || C.depots.some((d) => Math.hypot(d.x - q.x, d.y - q.y) < 95)) continue;
    found.push({ x: q.x, y: q.y, dx: q.dx, dy: q.dy, half: r.half, road: r.n, s, score: a.dx * b.dx + a.dy * b.dy + (r.kind === "main" ? 0.4 : 0) + Math.min(0.3, cross / 600) });
  }
  found.sort((a, b) => b.score - a.score);
  all = [];
  for (const f of found) if (all.length < 8 && all.every((o) => Math.hypot(o.x - f.x, o.y - f.y) > 170)) all.push(f);
  spots.set(C, all);
  return all;
}

/**
 * What happens beside the road and on it: geese that cross, people with a thumb up, and speed cameras.
 * When nothing happened to somebody for a while, something comes their way, so that no road is ever empty.
 */
export class Wayside {
  private readonly sim: TruckSim;
  private made = 0;
  private cams: Spot[] = [];
  /** Per row of geese: how far it still has to walk. */
  private readonly walk = new Map<string, number>();
  /** On which side of every camera somebody was. */
  private readonly side = new Map<string, number>();
  constructor(sim: TruckSim) { this.sim = sim; }

  reset(): void {
    const { state: s, country: C, rules: R } = this.sim;
    s.cams.clear(); this.made = 0; this.side.clear();
    this.cams = fastSpots(C).slice(0, R.cams);
    for (const q of this.cams) { const c = new Cam(), out = q.half + 1.8; Object.assign(c, { x: q.x - q.dy * out, y: q.y + q.dx * out, dir: Math.atan2(-q.dx, q.dy) }); s.cams.push(c); }
    this.newShift();
  }
  newShift(): void {
    const s = this.sim.state;
    s.geese.clear(); s.hikers.clear(); this.walk.clear();
    for (const c of s.cams) { c.best = 0; c.by = ""; }
    for (let i = 0; i < this.sim.rules.hikers; i++) this.anywhere();
  }
  /** The end of a shift: whoever was the fastest gets a prize, and everybody gets out. */
  close(): void {
    const { state: s, rules: R, jobs } = this.sim;
    for (const c of s.cams) { const p = s.players.get(c.by); if (p?.inGame && R.camPrize) { jobs.earn(p, R.camPrize); this.sim.fx("record", c.by, c, R.camPrize, c.by); } }
    for (const [id, p] of s.players) { if (p.guest) this.arrive(id, p, this.sim.meta.get(id)!); p.goose = 0; }
  }

  step(dt: number): void {
    const sim = this.sim, s = sim.state, all = sim.people();
    for (const [k, g] of s.geese) {
      if (g.fly > 0) { g.fly += dt; if (g.fly > FLY) this.gone(k); continue; }
      g.x += Math.cos(g.dir) * WALK * dt; g.y += Math.sin(g.dir) * WALK * dt;
      const left = this.walk.get(k)! - WALK * dt; this.walk.set(k, left);
      if (left <= 0) { this.gone(k); continue; }
      for (const [id, p] of all) if (p.v > 4 && p.back <= 0 && Math.abs(p.x - g.x) + Math.abs(p.y - g.y) < 34 && this.under(p, g)) { this.plough(id, p, g); break; }
    }
    for (const [k, h] of s.hikers) for (const [id, p] of all) {
      if (p.guest || Math.abs(p.v) > 9 || Math.hypot(p.x - h.x, p.y - h.y) > 9) continue;
      p.guest = h.look; sim.meta.get(id)!.tip = sim.rules.tip;
      s.hikers.delete(k); sim.fx("guest", id, h);
      break;
    }
    if (s.hikers.size < sim.rules.hikers && sim.rng() < dt * 0.3) this.anywhere();
    this.cams.forEach((q, n) => {
      for (const [id, p] of all) {
        const dx = p.x - q.x, dy = p.y - q.y, k = `${n}${id}`;
        if (Math.abs(dx) + Math.abs(dy) > 40) { this.side.delete(k); continue; }
        const along = dx * q.dx + dy * q.dy, was = this.side.get(k);
        this.side.set(k, along);
        if (was !== undefined && was * along < 0 && Math.abs(along) < 6 && Math.abs(dy * q.dx - dx * q.dy) < q.half + 3) this.flash(id, p, n);
      }
    });
  }
  /** Is one of them in front of this truck? */
  private under(p: Player, g: Geese): boolean {
    const c = Math.cos(g.dir), s = Math.sin(g.dir);
    for (const at of [0.8, 3.8]) { const q = cabAt(p, at); for (let i = 0; i < g.n; i++) if (Math.hypot(g.x - c * i * GOOSE - q.x, g.y - s * i * GOOSE - q.y) < 1.9) return true; }
    return false;
  }
  private plough(id: string, p: Player, g: Geese): void {
    const sim = this.sim;
    g.fly = 0.01; p.v *= 0.82;
    sim.fx("geese", id, g, g.n);
    sim.cargo.jolt(id, p, 4);
    // One of them takes it personally.
    if (sim.rules.gooseTime && p.goose <= 0 && sim.rng() < 0.6) { p.goose = sim.rules.gooseTime; sim.meta.get(id)!.quack = 0.9; sim.fx("goose", id, p); }
  }
  private gone(k: string): void { this.sim.state.geese.delete(k); this.walk.delete(k); }
  private flash(id: string, p: Player, n: number): void {
    const sim = this.sim, R = sim.rules, c = sim.state.cams[n], fast = Math.round(Math.abs(p.v) * 3.6);
    if (fast < 40) return;
    sim.fx("flash", id, c, fast);
    if (fast < R.camFrom || fast <= c.best) return;
    const before = c.by;
    c.best = fast; c.by = id;
    if (before !== id) { sim.jobs.earn(p, R.camPay); sim.fx("record", id, c, R.camPay, before); }
  }

  /** What only this truck notices: a goose at the wheel, a guest who wants to get out, and a road that is too quiet. */
  each(id: string, p: Player, m: Meta, dt: number): void {
    const sim = this.sim, R = sim.rules, g = sim.country.ground(p.x, p.y);
    if (p.goose > 0) {
      p.goose = Math.max(0, p.goose - dt);
      this.wag(id, p, m);
      if (p.goose > 0 && (m.quack -= dt) <= 0) { m.quack = 1.4; sim.fx("honk", id, p, 1); sim.cargo.hear(id, p); sim.traffic.hear(p); }
    }
    if (p.guest && g.depot >= 0) this.arrive(id, p, m);
    m.quiet = g.depot >= 0 || sim.people().some(([, q]) => q !== p && Math.abs(q.x - p.x) + Math.abs(q.y - p.y) < 32) ? 0 : m.quiet + dt;
    if (m.quiet < R.quiet || p.v < 8) return;
    m.quiet = this.ahead(p) ? -2 : R.quiet - 0.3;
  }
  /** Left, right, left, right: out it goes, and into the cab of whoever is close. */
  private wag(id: string, p: Player, m: Meta): void {
    const sim = this.sim, way = m.cmd.steer > 0.4 ? 1 : m.cmd.steer < -0.4 ? -1 : 0;
    if (sim.now - m.wagAt > 1.1) m.wags = 0;
    if (!way || way === m.wag) return;
    m.wag = way; m.wagAt = sim.now;
    if (!sim.rules.gooseTurns || ++m.wags < sim.rules.gooseTurns) return;
    m.wags = 0; p.goose = 0;
    const next = sim.people().filter(([k, q]) => k !== id && q.goose <= 0 && Math.hypot(q.x - p.x, q.y - p.y) < 30).sort((a, b) => Math.hypot(a[1].x - p.x, a[1].y - p.y) - Math.hypot(b[1].x - p.x, b[1].y - p.y))[0];
    sim.fx("out", id, p, 0, next?.[0] ?? "");
    if (next) { next[1].goose = sim.rules.gooseTime; sim.meta.get(next[0])!.quack = 0.9; sim.fx("goose", next[0], next[1], 0, id); }
  }
  private arrive(id: string, p: Player, m: Meta): void {
    const pay = Math.round(m.tip * this.sim.jobs.bonus);
    p.guest = 0; this.sim.jobs.earn(p, pay); this.sim.fx("tip", id, p, pay);
  }

  /** Whoever hoots at geese can drive on. */
  hear(id: string, p: Player): void {
    const c = Math.cos(p.dir), s = Math.sin(p.dir);
    for (const g of this.sim.state.geese.values()) {
      const dx = g.x - p.x, dy = g.y - p.y, far = dx * c + dy * s;
      if (g.fly > 0 || far < -2 || far > 38 || Math.abs(dy * c - dx * s) > 12) continue;
      g.fly = 0.01; p.tank = Math.min(1, p.tank + 0.1);
      this.sim.fx("shoo", id, g);
    }
  }

  /** Puts something on the way of somebody who has nothing to do. */
  private ahead(p: Player): boolean {
    const sim = this.sim, C = sim.country, s = sim.state, t = sim.trailerOf(p), depot = t?.to ?? this.towards(p), here = C.nearest(p.x, p.y), r = C.roads[here.road], at = C.at(r, here.s), on = at.dx * Math.cos(p.dir) + at.dy * Math.sin(p.dir) >= 0 ? 1 : -1;
    // Where they probably go, and otherwise simply further along this road.
    for (const far of [100, 120, 80, 140, 65, 160, -90, -120, -60]) {
      const q = far > 0 ? C.guide(p.x, p.y, p.dir, depot, far) : C.at(r, Math.max(0, Math.min(r.len, here.s - far * on))), dx = q.x - p.x, dy = q.y - p.y;
      if (dx * Math.cos(p.dir) + dy * Math.sin(p.dir) < 30 || !this.fits(q.x, q.y)) continue;
      const g = C.nearest(q.x, q.y), way = q.dx * C.at(C.roads[g.road], g.s).dx + q.dy * C.at(C.roads[g.road], g.s).dy >= 0 ? 1 : -1, room = sim.people().length;
      if (!p.guest && s.hikers.size < sim.rules.hikers + room && sim.rules.hikers && sim.rng() < 0.4) { this.hiker(g.road, g.s, way); return true; }
      if (s.geese.size < sim.rules.geese + room && sim.rules.geese) { this.flock(g.road, g.s); return true; }
      return false;
    }
    return false;
  }
  /** Without a load: the yard that is more or less in front of you. */
  private towards(p: Player): number {
    const C = this.sim.country, c = Math.cos(p.dir), s = Math.sin(p.dir);
    return C.depots.reduce((a, b) => { const f = (d: typeof a) => { const dx = d.x - p.x, dy = d.y - p.y; return Math.hypot(dx, dy) * (dx * c + dy * s > 0 ? 1 : 3); }; return f(b) < f(a) ? b : a; }).n;
  }
  /** On a road, not in a yard, on a bridge, in the water, or close to something else. */
  private fits(x: number, y: number): boolean {
    const C = this.sim.country, s = this.sim.state, g = C.ground(x, y);
    return g.road >= 0 && g.off < 0.4 && g.depot < 0 && !g.bridge && !g.ford && C.depots.every((d) => Math.hypot(d.x - x, d.y - y) > 36) && [...s.geese.values(), ...s.hikers.values()].every((o) => Math.hypot(o.x - x, o.y - y) > 28);
  }
  private flock(road: number, at: number): void {
    const sim = this.sim, r = sim.country.roads[road], q = sim.country.at(r, at), way = sim.rng() < 0.5 ? 1 : -1, out = r.half + 1, g = new Geese(), n = 4 + Math.floor(sim.rng() * 4), k = `g${++this.made}`;
    Object.assign(g, { x: q.x + q.dy * way * out, y: q.y - q.dx * way * out, dir: Math.atan2(q.dx * way, -q.dy * way), n, fly: 0 });
    sim.state.geese.set(k, g); this.walk.set(k, 2 * out + n * GOOSE + 2);
  }
  private hiker(road: number, at: number, way: number): void {
    const sim = this.sim, r = sim.country.roads[road], q = sim.country.at(r, at), out = r.half + 1.5, h = new Hiker();
    Object.assign(h, { x: q.x - q.dy * way * out, y: q.y + q.dx * way * out, dir: Math.atan2(-q.dx * way, q.dy * way), look: 1 + Math.floor(sim.rng() * LOOKS) });
    sim.state.hikers.set(`h${++this.made}`, h);
  }
  private anywhere(): void {
    const sim = this.sim, roads = sim.country.roads.filter((r) => r.kind !== "dirt");
    for (let i = 0; i < 8 && roads.length; i++) {
      const r = roads[Math.floor(sim.rng() * roads.length)], s = sim.rng() * r.len, q = sim.country.at(r, s);
      if (this.fits(q.x, q.y)) { this.hiker(r.n, s, sim.rng() < 0.5 ? 1 : -1); return; }
    }
  }
}

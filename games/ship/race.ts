import { COURSES, NARROW, PIPE, RING, beside, courseOf, follow, lidOpen, pointAt, within, type Course, type Cut } from "./course.ts";
import type { Contact, Derby, Fly, RaceRules, Rules } from "./derby.ts";
import { Loose, ON, type Pilot } from "./derbySchema.ts";

/** What is in the boxes. `first` and `last` say how often the first and the last one get it. */
export const ITEMS = {
  soda: { name: "Shaken Soda", about: "A big push", first: 2, last: 4 },
  paper: { name: "Toilet Paper", about: "Stays behind you and wraps up whoever flies into it", first: 5, last: 0.5 },
  duck: { name: "Rubber Duck", about: "Takes the next bad thing for you", first: 4, last: 0.5 },
  horn: { name: "Air Horn", about: "Blows everybody near you away", first: 1.5, last: 2.5 },
  sheep: { name: "Sheep", about: "Lands on whoever is first. It steers too", first: 0, last: 2.5 },
  plunger: { name: "Plunger", about: "Pulls you to the one in front of you", first: 0, last: 3 },
  swap: { name: "Wrong Ship", about: "You and the one in front of you change places", first: 0, last: 1.6 },
  flush: { name: "Big Flush", about: "Everybody in front of you spins", first: 0, last: 1.3 },
} as const;
export type Item = keyof typeof ITEMS;
const LIST = Object.keys(ITEMS) as Item[];

/** What the race knows of somebody. */
interface Run { cut: Cut | null; mark: number; lost: number; since: number; pull: number; /** How often something bad happened to them. */ hurt: number }
/** Space is slow outside of the course, and twice this many metres away the glove brings you back at once. */
const AWAY = 70, ROW = 17, HOOK = 1.9;

export class Race implements Rules {
  readonly course: Course;
  readonly runs = new Map<string, Run>();
  private grid: number[] = [];
  private back = new Map<string, number>();
  private first = 0; // when the first one was there
  private lead = 0; private second = 0;
  private derby: Derby;
  constructor(derby: Derby) {
    this.derby = derby;
    const s = derby.state;
    // Never the same course twice in a row.
    s.course = derby.host.course ?? (s.course + 1 + Math.floor(derby.host.rng() * (COURSES - 1))) % COURSES;
    this.course = courseOf(s.course);
  }
  private get rules(): RaceRules { return this.derby.host.content.race.main; }

  start(): void {
    this.course.boxes.forEach((b, i) => this.derby.state.loose.set(`b${i}`, Object.assign(new Loose(), { kind: "box", x: b.x, y: b.y })));
    this.grid = Array.from({ length: 12 }, (_, i) => i);
    for (let i = 11; i > 0; i--) { const j = Math.floor(this.derby.host.rng() * (i + 1)); [this.grid[i], this.grid[j]] = [this.grid[j], this.grid[i]]; }
  }
  join(id: string, p: Pilot, _f: Fly, late: boolean): void {
    // The front rows fill up first, and who stands where is luck. Whoever comes late starts at the last one who really flies.
    const n = this.derby.state.pilots.size - 1, all = [...this.derby.state.pilots].filter(([k, q]) => q !== p && !q.done && this.derby.flies.get(k)!.quiet < 3).map(([, q]) => q), many = Math.max(1, Math.ceil(this.derby.state.players.size / 4)) * 4;
    const slots = this.grid.filter((k) => k < many), k = slots[n % slots.length] ?? n, at = late && all.length ? Math.max(0, Math.min(...all.map((q) => q.far)) - 15) : -10 - Math.floor(k / 4) * ROW, side = ((k % 4) - 1.5) * ROW, [x, y] = beside(this.course, at, side);
    Object.assign(p, { x, y, a: pointAt(this.course, at).a, far: Math.max(0, at) });
    this.runs.set(id, { cut: null, mark: this.course.rings.findIndex((q) => q.at > at), lost: 0, since: 0, pull: 0, hurt: 0 });
  }
  leave(id: string): void {
    this.runs.delete(id);
    for (const p of this.derby.state.pilots.values()) if (p.hook === id) p.hook = "";
  }
  away(p: Pilot): boolean { return p.done > 0; }
  /** Whoever is behind may fly faster. That keeps everybody close to each other, and the end exciting. */
  speed(id: string, p: Pilot, f: Fly): number {
    if (this.derby.state.phase !== "playing") return 0.3;
    const R = this.rules, run = this.runs.get(id)!, behind = Math.max(0, this.lead - p.far) / R.gap, ahead = p.far === this.lead ? (p.far - this.second) / 90 : 0;
    const off = run.cut || follow(this.course, p.x, p.y, p.far).off < R.wide + 4;
    return (1 + R.catchUp * Math.min(1, behind) ** 0.6 - R.lead * Math.min(1, Math.max(0, ahead))) * (f.boost > 0 ? 1 + R.boost : 1) * (off ? 1 : R.mud);
  }
  *rocks(id: string, p: Pilot, f: Fly): Iterable<{ x: number; y: number; r: number }> {
    if (this.runs.get(id)?.cut?.kind === "pipe") return;
    for (const o of this.course.rocks) if (Math.abs(o.x - p.x) < o.r + f.reach && Math.abs(o.y - p.y) < o.r + f.reach) yield o;
    for (const q of this.course.cuts) if (q.kind === "pipe" && !lidOpen(this.derby.time)) yield { x: q.x + Math.sin(q.a) * 3, y: q.y + Math.cos(q.a) * 3, r: PIPE };
  }
  crash(_a: string, _b: string, _hit: Contact): void {}

  step(dt: number): void {
    const s = this.derby.state, fars = [...s.pilots.values()].filter((p) => !p.done).map((p) => p.far).sort((a, b) => b - a);
    this.lead = fars[0] ?? 0; this.second = fars[1] ?? this.lead;
    for (const [k, t] of this.back) {
      if (t > dt) { this.back.set(k, t - dt); continue; }
      this.back.delete(k);
      const b = s.loose.get(k);
      if (b) b.off = false;
    }
    for (const [id, f] of this.derby.flies) {
      const p = this.derby.pilot(id), run = this.runs.get(id)!;
      if (p.done) continue;
      this.wear(id, "wrapped", ON.paper, p, dt); this.wear(id, "sheep", ON.sheep, p, dt);
      // For people who only have a thumb to steer with.
      if (p.has && (run.since += dt) > this.rules.auto) f.act = true;
      if (p.hook) this.haul(id, p, f, run, dt);
    }
  }
  private left = new Map<string, number>();
  private wear(id: string, what: string, bit: number, p: Pilot, dt: number): void {
    if (!(p.on & bit)) return;
    const t = (this.left.get(id + what) ?? 0) - dt;
    this.left.set(id + what, t);
    if (t <= 0) p.on &= ~bit;
  }
  /** Something bad happens to somebody, unless they have a duck. */
  private hurt(id: string, what: "wrapped" | "sheep" | "spin", by: string): boolean {
    const p = this.derby.pilot(id), f = this.derby.flies.get(id)!, less = p.talent === "mood" ? 0.6 : 1;
    if (p.done) return false;
    if (p.on & ON.duck) { p.on &= ~ON.duck; this.derby.host.emit({ k: "saved", id }); return false; }
    if (what === "spin") { f.spin = this.rules.spin * less; f.boost = 0; }
    else { p.on |= what === "sheep" ? ON.sheep : ON.paper; this.left.set(id + what, this.rules[what] * less); }
    this.runs.get(id)!.hurt++;
    f.by = by; f.ago = 0;
    return true;
  }
  /** A plunger pulls until you are there. */
  private haul(id: string, p: Pilot, f: Fly, run: Run, dt: number): void {
    const to = this.derby.state.pilots.get(p.hook), dx = to ? to.x - p.x : 0, dy = to ? to.y - p.y : 0, d = Math.hypot(dx, dy);
    if (!to || to.done || (run.pull -= dt) < 0 || d < f.reach + 9 || run.cut) { p.hook = ""; return; }
    const pull = 62 * dt;
    p.vx += (dx / d) * pull; p.vy += (dy / d) * pull;
    to.vx -= (dx / d) * pull * 0.25; to.vy -= (dy / d) * pull * 0.25;
    f.boost = Math.max(f.boost, 0.05);
  }

  after(dt: number): void {
    const D = this.derby, c = this.course, R = this.rules;
    for (const [id, f] of D.flies) {
      const p = D.pilot(id), run = this.runs.get(id)!;
      if (p.done) continue;
      this.track(id, p, f, run, dt);
      while (run.mark >= 0 && run.mark < c.rings.length) {
        const g = c.rings[run.mark], along = (p.x - g.x) * Math.sin(g.a) + (p.y - g.y) * Math.cos(g.a);
        if (p.far > g.at + 60) { run.mark++; continue; }
        if (Math.abs(p.far - g.at) > 40 || along < 0) break;
        if (Math.hypot(p.x - g.x, p.y - g.y) < RING + 3) { this.push(p, f, R.ring); D.host.emit({ k: "ring", id }); }
        run.mark++;
      }
      for (const [k, b] of D.state.loose) {
        if (b.off || Math.abs(b.x - p.x) > f.reach + 4 || Math.hypot(b.x - p.x, b.y - p.y) > f.reach * 0.75 + 3.2) continue;
        if (b.kind === "box") {
          b.off = true;
          this.back.set(k, R.boxes);
          // Somebody with full hands still takes it away from the others.
          if (!p.has && !p.done) { p.has = this.draw(p); run.since = 0; D.host.emit({ k: "got", id, what: p.has }); }
        } else if (b.kind === "paper" && !(b.by === id && this.fresh.get(k)! > D.time - 1.2)) {
          D.state.loose.delete(k);
          if (this.hurt(id, "wrapped", b.by)) D.host.emit({ k: "wrap", id });
        }
      }
      if (p.far >= c.long - 8 || Math.hypot(p.x - c.toilet.x, p.y - c.toilet.y) < c.toilet.r * 0.6 && p.far > c.long - 120) {
        // Two at once: the one that is closer was a bit earlier.
        p.done = D.time + Math.hypot(p.x - c.toilet.x, p.y - c.toilet.y) * 1e-4; p.far = c.long; p.has = p.hook = ""; p.on = 0; p.burn = false;
        this.first ||= D.time;
        D.host.emit({ k: "flushed", id, place: [...D.state.pilots.values()].filter((q) => q.done && q.done < p.done).length + 1 });
      }
    }
  }
  private fresh = new Map<string, number>();
  private push(p: Pilot, f: Fly, t: number): void { f.boost = Math.min(3, f.boost + t * (p.talent === "speed" ? 1.3 : 1)); }

  /** Works out how far somebody is, also in a shortcut, and helps whoever got lost. */
  private track(id: string, p: Pilot, f: Fly, run: Run, dt: number): void {
    const c = this.course;
    if (run.cut) {
      const q = run.cut, w = within(q, p.x, p.y);
      if (q.kind === "pipe") {
        // It sucks you through, whatever you do.
        const s = Math.sin(q.a), co = Math.cos(q.a);
        p.vx = s * 60; p.vy = co * 60; p.a = q.a; f.w = 0; f.spin = 0;
        p.x -= co * w.side * Math.min(1, dt * 6); p.y += s * w.side * Math.min(1, dt * 6);
      }
      p.far = Math.max(p.far, q.from + (q.to - q.from) * Math.max(0, Math.min(1, w.along / q.long)));
      if (w.along > q.long) { run.cut = null; p.far = Math.max(p.far, follow(c, p.x, p.y, q.to).at); f.boost = Math.max(f.boost, q.kind === "pipe" ? 0.6 : 0); }
      else if (w.along < -8 || Math.abs(w.side) > NARROW + 9) run.cut = null;
      return;
    }
    const { at, off } = follow(c, p.x, p.y, p.far);
    p.far = at;
    for (const q of c.cuts) {
      const w = within(q, p.x, p.y);
      if (Math.abs(p.far - q.from) > 110 || w.along < 2 || w.along > 22 || Math.abs(w.side) > (q.kind === "pipe" ? PIPE : NARROW + 1)) continue;
      if (q.kind === "pipe" && (!lidOpen(this.derby.time) || p.vx * Math.sin(q.a) + p.vy * Math.cos(q.a) < 5)) continue;
      run.cut = q; p.hook = "";
      if (q.kind === "pipe") this.derby.host.emit({ k: "pipe", id });
      return;
    }
    // Whoever stays beside the course is picked up by the glove, and put back on it. Far away it comes at once.
    run.lost = off > this.rules.wide + 6 ? run.lost + dt : Math.max(0, run.lost - dt * 2);
    if (run.lost < this.rules.back && off < AWAY * 2.2) return;
    const g = pointAt(c, at);
    Object.assign(p, { x: g.x, y: g.y, a: g.a, vx: Math.sin(g.a) * 10, vy: Math.cos(g.a) * 10 });
    run.lost = 0; f.spin = 0;
    this.derby.host.emit({ k: "tow", id });
  }

  private draw(p: Pilot): string {
    const { rng } = this.derby.host, n = this.derby.state.pilots.size, k = n > 1 ? (p.place - 1) / (n - 1) : 0.5, late = this.first > 0;
    const odds = LIST.map((i) => (n < 2 && i !== "soda" && i !== "duck" ? 0 : late && (i === "swap" || i === "flush" || i === "sheep") ? 0 : ITEMS[i].first + (ITEMS[i].last - ITEMS[i].first) * k ** 0.8));
    let v = rng() * odds.reduce((a, b) => a + b, 0);
    return LIST.find((_, i) => (v -= odds[i]) < 0) ?? "soda";
  }
  /** Who flies right in front of somebody. */
  private ahead(id: string): string {
    const me = this.derby.pilot(id);
    return [...this.derby.state.pilots].filter(([k, q]) => k !== id && !q.done && q.far > me.far + 6).sort((a, b) => a[1].far - b[1].far)[0]?.[0] ?? "";
  }
  act(id: string, p: Pilot, f: Fly): void {
    const what = p.has as Item | "", D = this.derby, run = this.runs.get(id)!, to: string[] = [];
    if (!what || run.cut?.kind === "pipe" || f.spin > 0) return;
    const front = this.ahead(id), others = [...D.state.pilots].filter(([k, q]) => k !== id && !q.done);
    p.has = "";
    // Hoarders sometimes have another one in a drawer.
    if (p.talent === "supply" && D.host.rng() < 0.3) { p.has = this.draw(p); run.since = 0; D.host.emit({ k: "got", id, what: p.has }); }
    switch (what) {
      case "soda": this.push(p, f, 1.7); break;
      case "duck": p.on |= ON.duck; break;
      case "paper": {
        const k = `p${D.uid()}`, s = Math.sin(p.a), c = Math.cos(p.a);
        D.state.loose.set(k, Object.assign(new Loose(), { kind: "paper", by: id, x: p.x - s * (f.reach + 4), y: p.y - c * (f.reach + 4) }));
        this.fresh.set(k, D.time);
        break;
      }
      case "horn":
        this.push(p, f, 0.5);
        for (const [k, q] of others) {
          const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1;
          if (d > 48) continue;
          to.push(k);
          if (!this.hurt(k, "spin", id)) continue;
          D.flies.get(k)!.spin = 0.35;
          q.vx += (dx / d) * 30; q.vy += (dy / d) * 30;
        }
        break;
      case "sheep": {
        const best = others.sort((a, b) => b[1].far - a[1].far)[0];
        if (best && (to.push(best[0]), true)) this.hurt(best[0], "sheep", id);
        break;
      }
      case "plunger":
        if (front) { p.hook = front; run.pull = HOOK; to.push(front); } else this.push(p, f, 1);
        break;
      case "swap": {
        const q = front ? D.pilot(front) : undefined, r = this.runs.get(front);
        // Never over half the course, and nobody can change places with somebody in a pipe.
        if (!q || !r || run.cut || r.cut || q.far - p.far > 700) { this.push(p, f, 1.7); break; }
        to.push(front);
        if (q.on & ON.duck) { this.hurt(front, "spin", id); break; }
        for (const k of ["x", "y", "a", "vx", "vy", "far"] as const) { const v = p[k]; p[k] = q[k]; q[k] = v; }
        [run.mark, r.mark] = [r.mark, run.mark];
        break;
      }
      case "flush":
        this.push(p, f, 1);
        for (const [k, q] of others) if (q.far > p.far) { to.push(k); this.hurt(k, "spin", id); }
        break;
    }
    D.host.emit({ k: "item", id, what, to });
  }

  prizes(): Map<string, string> {
    const all = [...this.runs].sort((a, b) => b[1].hurt - a[1].hurt);
    return new Map(all.length > 2 && all[0][1].hurt > Math.max(2, all[1][1].hurt) ? [[all[0][0], "Punching bag"]] : []);
  }
  over(): boolean {
    const all = [...this.derby.state.pilots], left = all.filter(([, p]) => !p.done);
    if (!left.length) return true;
    if (!this.first) return false;
    const late = this.derby.time - this.first, last = Math.max(...all.map(([, p]) => p.done));
    // Nobody has to wait for bots.
    return late > this.rules.late || (this.derby.time - last > 3 && left.every(([id]) => this.derby.flies.get(id)?.mind) && all.some(([id]) => !this.derby.flies.get(id)?.mind));
  }
  score(_id: string, p: Pilot): number[] { return p.done ? [1, -p.done] : [0, Math.round(p.far)]; }
}

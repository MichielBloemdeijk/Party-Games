import { junkOf } from "./course.ts";
import { ROOM_R, out, type Contact, type Derby, type Fly, type Rules, type ScrapRules } from "./derby.ts";
import { Loose, type Pilot } from "./derbySchema.ts";

/** What the scrapyard knows of somebody. */
interface Body { /** What is broken so far, next to what a room can take. */ worn: number; /** What one room can take. */ hp: number; rest: number; /** What a pest got done. */ mean: number; safe: number }
interface Bit { vx: number; vy: number; hot: number }
const GRAB = 5, SPIN_UP = 0.35;
export const NOSE = 0.55;

export class Scrap implements Rules {
  readonly bodies = new Map<string, Body>();
  private bits = new Map<string, Bit>();
  private hits = new Map<string, number>();
  private exits = new Map<string, number>();
  private derby: Derby;
  private rocksHere: { x: number; y: number; r: number }[];
  constructor(derby: Derby) {
    this.derby = derby;
    derby.state.course = derby.host.course ?? Math.floor(derby.host.rng() * 200);
    this.rocksHere = junkOf(derby.state.course);
  }
  private get rules(): ScrapRules { return this.derby.host.content.scrap.main; }
  start(): void { this.derby.state.yard = this.rules.yard + this.rules.perShip * this.derby.state.players.size; }
  private size(): number {
    const R = this.rules, k = Math.max(0, Math.min(1, (this.derby.time - R.shrinkFrom) / Math.max(1, R.shrinkTo - R.shrinkFrom))), from = R.yard + R.perShip * Math.max(2, this.derby.flies.size);
    return from + (Math.min(from, R.small) - from) * k;
  }
  /** Keep the usual start if the whole ship can turn there and fly clear of the junk. */
  private launch(id: string, p: Pilot, f: Fly): void {
    const { state, flies } = this.derby, count = Math.max(2, state.players.size);
    const start = ((state.pilots.size - 1) / count) * Math.PI * 2 + 0.3, avoid = [...this.rocksHere];
    for (const [k, q] of state.pilots) if (k !== id) avoid.push({ x: q.x, y: q.y, r: flies.get(k)!.reach });
    // Look to either side within this pilot's share of the starting circle, then further in.
    // In a crowded custom yard keep the clearest spot even if the full run-up won't fit.
    let best = -Infinity;
    for (let r = state.yard * 0.76; r > 0; r -= ROOM_R) {
      const steps = Math.ceil(Math.PI * r / count / ROOM_R);
      for (let i = 0; i <= 2 * steps; i++) {
        const offset = i % 2 ? -(i + 1) / 2 : i / 2, a = start + offset * Math.PI / (count * steps);
        const x = Math.sin(a) * r, y = Math.cos(a) * r;
        let gap = state.yard - r;
        for (const o of avoid) gap = Math.min(gap, Math.hypot(x - o.x, y - o.y) - o.r);
        if (gap <= best) continue;
        best = gap;
        Object.assign(p, { x, y, a: Math.atan2(-x, -y) });
        if (gap >= f.reach + 3 * ROOM_R) return;
      }
    }
  }
  join(id: string, p: Pilot, f: Fly, late: boolean): void {
    this.launch(id, p, f);
    this.bodies.set(id, { worn: 0, hp: (this.rules.whole * (0.6 + 0.07 * f.rooms.length)) / Math.max(1, f.rooms.length - 1), rest: 0, mean: 0, safe: 1 });
    // Leaving the round concedes the ship. Coming back cannot buy time or repairs.
    const exit = this.exits.get(id);
    if (exit !== undefined || (late && this.derby.time > 20) || f.rooms.length < 2) this.bare(id, "", exit ?? 0);
  }
  leave(id: string, p: Pilot): void {
    if (this.derby.time > 0) this.exits.set(id, p.done || this.derby.time);
    this.bodies.delete(id);
    if (p.has) this.free(p);
  }
  away(): boolean { return false; }
  speed(_id: string, p: Pilot, f: Fly): number { return (p.pest ? 1.3 : 1) * (f.boost > 0 ? 1 + this.rules.ramSpeed : 1); }
  rocks(): Iterable<{ x: number; y: number; r: number }> { return this.rocksHere; }

  step(dt: number): void {
    const s = this.derby.state, R = this.rules, yard = this.size();
    if (Math.abs(s.yard - yard) > 0.1) s.yard = yard;
    for (const [id, b] of this.bodies) {
      const p = this.derby.pilot(id), rest = Math.ceil((b.rest = Math.max(0, b.rest - dt)) * 10);
      b.safe -= dt;
      if (p.rest !== rest) p.rest = rest;
      // In the end everything rusts away, so it never takes too long.
      if (this.derby.time > R.rust && !p.pest) this.damage(id, (R.whole / (R.rustEvery * 7)) * dt, "", p.x, p.y);
    }
    for (const [k, t] of this.hits) if (t < this.derby.time) this.hits.delete(k);
  }
  /** Where the nose of a ship points counts, and how fast it was. */
  crash(a: string, b: string, hit: Contact): void {
    const key = a < b ? `${a} ${b}` : `${b} ${a}`;
    if (this.hits.has(key)) return;
    this.hits.set(key, this.derby.time + SPIN_UP);
    // Take both readings before either ship can lose its nose, mass or last room.
    const noseA = this.nose(a, hit), noseB = this.nose(b, hit);
    const fromA = this.ram(a, b, hit.a, noseA, noseB), fromB = this.ram(b, a, hit.b, noseB, noseA);
    const brokeA = fromA && this.damage(b, fromA, a, hit.x, hit.y, true);
    const brokeB = fromB && this.damage(a, fromB, b, hit.x, hit.y, true);
    if (brokeA) this.mend(a, brokeA);
    if (brokeB) this.mend(b, brokeB);
  }
  private nose(id: string, hit: Contact): boolean {
    const p = this.derby.pilot(id), x = hit.x - p.x, y = hit.y - p.y;
    return x * Math.sin(p.a) + y * Math.cos(p.a) > NOSE * Math.hypot(x, y);
  }
  private ram(by: string, to: string, fast: number, nose: boolean, headOn: boolean): number {
    const p = this.derby.pilot(by), q = this.derby.pilot(to), f = this.derby.flies.get(by)!, R = this.rules, over = fast - R.from;
    if (over <= 0 || q.pest) return 0;
    if (p.pest) { this.bodies.get(by)!.mean += 0.2; return 0; }
    const block = !headOn ? 0 : this.derby.flies.get(to)!.boost > 0 ? R.guard : R.armour;
    return over * (headOn ? 1 - block : R.side) * (nose ? 0.85 : 0.4) * (f.boost > 0 ? 1.25 : 1) * (p.talent === "attack" ? 1.2 : 1) * f.frame.mass ** 0.6;
  }
  /** Breaks something. When a room is worn out, it comes off where it was hit. */
  damage(id: string, much: number, by: string, x: number, y: number, ram = false): number {
    const b = this.bodies.get(id)!, p = this.derby.pilot(id);
    if (p.pest || (by && b.safe > 0)) return 0;
    const before = p.lost.length;
    b.worn += much * this.rules.hurt * (p.talent === "defence" ? 0.9 : p.talent === "mood" ? 0.92 : 1);
    for (let n = 0; b.worn >= b.hp && !p.pest && n < 3; n++) {
      b.worn -= b.hp;
      const r = this.derby.tear(id, x, y);
      if (r) {
        this.junk(id, Number(r.id), r.x, r.y, p, x, y);
        const q = by ? this.derby.state.pilots.get(by) : undefined;
        if (q && q !== p) { if (q.pest && !ram) this.bodies.get(by)!.mean += 2; q.hits++; if (!ram) this.mend(by, 1); }
        this.derby.host.emit({ k: "off", id, room: Number(r.id), by, x: r.x, y: r.y });
      }
      if (this.derby.flies.get(id)!.rooms.length < 2) this.bare(id, by);
    }
    p.worn = p.pest ? 0 : Math.round(Math.min(1, b.worn / b.hp) * 100);
    return p.lost.length - before;
  }
  /** Whoever breaks a room of somebody has time to put a plaster on their own. */
  private mend(id: string, rooms: number): void {
    const p = this.derby.pilot(id), b = this.bodies.get(id)!;
    if (p.pest) return;
    b.worn *= 0.3 ** rooms;
    p.worn = Math.round(Math.min(1, b.worn / b.hp) * 100);
  }
  /** A room that came off flies on by itself. The oldest piece makes room for it. */
  private junk(ship: string, room: number, x: number, y: number, p: Pilot, fx: number, fy: number): void {
    const all = this.derby.state.loose, rng = this.derby.host.rng, dx = x - fx || rng() - 0.5, dy = y - fy || rng() - 0.5, d = Math.hypot(dx, dy) || 1, k = this.derby.uid();
    if (all.size >= this.rules.scraps) { const old = [...all].find(([, q]) => !q.by); if (old) { all.delete(old[0]); this.bits.delete(old[0]); } }
    all.set(k, Object.assign(new Loose(), { kind: "scrap", ship, room, x, y }));
    this.bits.set(k, { vx: p.vx * 0.6 + (dx / d) * 14 + (rng() - 0.5) * 10, vy: p.vy * 0.6 + (dy / d) * 14 + (rng() - 0.5) * 10, hot: 0 });
  }
  /** Only the seat is left. From now on somebody can annoy the others. */
  private bare(id: string, by: string, at = this.derby.time): void {
    const p = this.derby.pilot(id), f = this.derby.flies.get(id)!;
    p.pest = true; p.done = Math.max(0.01, at); p.worn = 0;
    f.rooms = f.rooms.filter((r) => r.seat).map((r) => ({ ...r, x: 0, y: 0 }));
    this.derby.measure(f);
    Object.assign(f.frame, { top: 1, pull: 1.6, turn: 1.7, grip: 1.8, mass: 0.35, lean: 0 });
    this.bodies.get(id)!.rest = 0;
    this.derby.host.emit({ k: "bare", id, by });
  }
  private free(p: Pilot): void { const t = this.derby.state.loose.get(p.has); if (t) t.by = ""; p.has = ""; }

  act(id: string, p: Pilot, f: Fly): void {
    const R = this.rules, b = this.bodies.get(id)!;
    if (b.rest > 0) return;
    if (!p.pest || !p.has) {
      f.boost = p.pest ? 0.35 : R.ram * (p.talent === "speed" ? 1.1 : 1);
      b.rest = p.pest ? 1.2 : R.ramRest * (p.talent === "supply" ? 0.7 : 1);
      this.derby.host.emit({ k: "ram", id });
      return;
    }
    const t = this.derby.state.loose.get(p.has), bit = this.bits.get(p.has);
    b.rest = 0.7;
    if (!t || !bit) { p.has = ""; return; }
    // It flies where they point, and a bit towards whoever is there.
    const aim = Math.hypot(f.x, f.y) > 0.2 ? Math.atan2(f.x, f.y) : p.a;
    let best = aim, off = 0.5;
    for (const q of this.derby.state.pilots.values()) {
      if (q.pest) continue;
      const d = Math.hypot(q.x - p.x, q.y - p.y), l = d / R.throwSpeed, a = Math.atan2(q.x + q.vx * l * 0.8 - p.x, q.y + q.vy * l * 0.8 - p.y), o = Math.abs(Math.atan2(Math.sin(a - aim), Math.cos(a - aim)));
      if (d < 70 && o < off) { off = o; best = a; }
    }
    Object.assign(bit, { vx: Math.sin(best) * R.throwSpeed + p.vx * 0.3, vy: Math.cos(best) * R.throwSpeed + p.vy * 0.3, hot: 1.5 });
    p.has = "";
    this.derby.host.emit({ k: "sling", id });
  }

  after(dt: number): void {
    const D = this.derby, s = D.state, R = this.rules, yard = s.yard;
    // The press pushes everybody back in, and squeezes a bit.
    for (const [id, f] of D.flies) {
      const p = D.pilot(id);
      let deep = 0, hx = 0, hy = 0;
      for (const r of f.rooms) { const [x, y] = out(p, r.x, r.y), q = Math.hypot(x, y) + 1.8 - yard; if (q > deep) { deep = q; hx = x; hy = y; } }
      if (deep > 0) {
        const d = Math.hypot(hx, hy) || 1, nx = hx / d, ny = hy / d, v = p.vx * nx + p.vy * ny;
        p.x -= nx * deep; p.y -= ny * deep;
        if (v > 0) {
          p.vx -= nx * (v * 1.5 + 2); p.vy -= ny * (v * 1.5 + 2);
          if (v > 10) { D.host.emit({ k: "crash", x: hx, y: hy, hard: v, a: id, b: "" }); this.damage(id, (v - 8) * 0.22, f.ago < 2 ? f.by : "", hx, hy); }
        }
        if (D.time > R.shrinkFrom) this.damage(id, dt * 2.5, f.ago < 2 ? f.by : "", hx, hy);
      }
      if (p.pest && !p.has && this.bodies.get(id)!.rest <= 0) {
        // Whatever a pest touches sticks to its glove.
        for (const [k, t] of s.loose) if (!t.by && Math.hypot(t.x - p.x, t.y - p.y) < GRAB) { t.by = id; p.has = k; D.host.emit({ k: "clamp", id }); break; }
      }
    }
    for (const [k, t] of s.loose) {
      const b = this.bits.get(k)!, by = s.pilots.get(t.by);
      if (by?.has === k) { t.x = by.x + Math.sin(by.a) * 3.4; t.y = by.y + Math.cos(by.a) * 3.4; b.vx = by.vx; b.vy = by.vy; continue; }
      const v = Math.hypot(b.vx, b.vy);
      if (v < 0.4 && Math.hypot(t.x, t.y) < yard - 2) { if (t.by) t.by = ""; continue; }
      const drag = Math.exp(-dt * (b.hot > 0 ? 0.25 : 1.1));
      b.vx *= drag; b.vy *= drag;
      let x = t.x + b.vx * dt, y = t.y + b.vy * dt;
      const d = Math.hypot(x, y);
      if (d > yard - 2) { const nx = x / d, ny = y / d, w = b.vx * nx + b.vy * ny; x = nx * (yard - 2); y = ny * (yard - 2); if (w > 0) { b.vx -= 1.6 * w * nx; b.vy -= 1.6 * w * ny; } }
      t.x = x; t.y = y;
      if (b.hot <= 0) continue;
      if ((b.hot -= dt) <= 0) { t.by = ""; continue; }
      for (const [id, f] of D.flies) {
        const q = D.pilot(id);
        if (id === t.by || Math.abs(q.x - x) > f.reach + 1.8 || !f.rooms.some((r) => { const [a, c] = out(q, r.x, r.y); return Math.hypot(a - x, c - y) < 3.4; })) continue;
        const push = 0.28 / f.frame.mass;
        q.vx += b.vx * push; q.vy += b.vy * push;
        f.by = t.by; f.ago = 0;
        const from = this.bodies.get(t.by);
        if (from && !q.pest) from.mean++;
        D.host.emit({ k: "crash", x, y, hard: 14, a: t.by, b: id });
        this.damage(id, R.throwHurt, t.by, x, y);
        b.vx *= -0.3; b.vy *= -0.3; b.hot = 0; t.by = "";
        break;
      }
    }
  }
  prizes(): Map<string, string> {
    const out = new Map<string, string>(), most = (of: (id: string) => number, least: number, name: string) => {
      const all = [...this.bodies.keys()].map((id) => ({ id, v: of(id) })).sort((a, b) => b.v - a.v);
      if (all[0]?.v >= least && all[0].v > (all[1]?.v ?? 0)) out.set(all[0].id, name);
    };
    for (const [id, f] of this.derby.flies) { const p = this.derby.pilot(id); p.points = this.score(id, p, f)[0]; }
    most((id) => this.derby.pilot(id).hits, 2, "Wrecking ball");
    most((id) => (this.derby.pilot(id).pest ? this.bodies.get(id)!.mean : 0), 1, "Worst pest");
    return out;
  }
  over(): boolean {
    const all = [...this.derby.state.pilots.values()], whole = all.filter((p) => !p.pest).length;
    return whole === 0 || (all.length > 1 && whole === 1);
  }
  /** A point for every room you broke, and at the end some for the ships that lasted longest. With equal points, whoever lasted longer is first. */
  score(id: string, p: Pilot, f: Fly): number[] {
    const [whole, how] = this.lasted(id, p, f), { state, host, flies } = this.derby;
    if (!this.over() && state.timer < host.limit) return [p.hits, whole, how];
    const longer = [...state.pilots].filter(([k, q]) => { const [w, h] = this.lasted(k, q, flies.get(k)!); return w > whole || (w === whole && h > how); }).length;
    return [p.hits + Math.max(0, this.rules.lasted - longer), whole, how];
  }
  /** Whether a ship is still whole, and then how much is left of it. Otherwise when it broke. */
  private lasted(id: string, p: Pilot, f: Fly): [number, number] {
    if (p.pest) return [0, p.done];
    const b = this.bodies.get(id)!, whole = f.first * b.hp;
    return [1, Math.round((1 - ((f.first - f.rooms.length + 1) * b.hp + b.worn) / whole) * 1000)];
  }
}

import { go, type Brain } from "../bots.ts";
import { walk, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, shuffled, type Moves } from "./mini.ts";

// Until `final` people come back, and it is about points: 1 for luring somebody down, 2 for the giant sausage. After that the island falls apart, nobody comes back,
// and everybody who still stands gets a point for each person who falls. state.beat = 1 from then on, state.clock = how big the island is right now.
// Player: meter = how long you can still dig in your heels, 0..1. tag = FREE, DUG (heels in the ground) or TIRED (let go of the button first).
// Thing "dog": owner = who holds the lead, a = direction, z = height while it jumps, n = what it does (below), v = which kind of dog, target = the sausage it wants, r = time the pull starts.
// Thing "sausage": owner = who threw it, z = height, v = seconds until it is gone.
// Thing "feast": the big sausage that every dog wants. n = 1 when it lies there, v = seconds until it is gone.
// Thing "hole": r = size, n = 1 when it is open, v = seconds until then.
export const FREE = 0, DUG = 1, TIRED = 2;
/** What a dog does. ALERT is the moment between smelling something and running, GOOD is when you stopped it in time. */
export const CALM = 0, PULL = 1, EAT = 2, ALERT = 3, GOOD = 4;
/** How many kinds of dogs there are. They look different, and one is longer than the other. */
export const BREEDS = 4;
/** From the middle of a dog to its chest and to its hips, where its body has round ends of `THICK`, and to its mouth when it eats. For a corgi, a dalmatian, a dachshund and a poodle. */
export const SHAPES = [{ chest: 0.66, hips: 0.5, mouth: 0.84 }, { chest: 0.82, hips: 0.5, mouth: 0.98 }, { chest: 0.98, hips: 0.62, mouth: 1.15 }, { chest: 0.7, hips: 0.42, mouth: 0.86 }] as const;
export const THICK = 0.33;
/** Around the giant sausage there is room for six: one at each end and two on each side. As [along, across, direction of the dog]. */
export const SEATS = [[-0.52, -0.3, 1], [0.52, 0.3, -1], [0.52, -0.3, 1], [-0.52, 0.3, -1], [1.12, 0, 2], [-1.12, 0, 0]] as const;

const tune = { hold: 1.3, rest: 3 };
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive || G.frozen) return walk(p, cmd, G, dt);
  if (!cmd.b) p.tag = FREE; else if (p.tag !== TIRED) p.tag = p.meter > 0 && p.stun <= 0 ? DUG : TIRED;
  p.meter = p.tag === DUG ? Math.max(0, p.meter - dt / tune.hold) : Math.min(1, p.meter + dt / tune.rest);
  const pace = p.pace;
  if (p.tag === DUG) { p.pace = 0; p.mx = p.my = 0; }
  walk(p, cmd, G, dt);
  p.pace = pace;
};
export const walkMoves: Moves = {
  step,
  ground(s, c) { const W = c.walkies.main; tune.hold = W.hold; tune.rest = W.rest; return { r: s.clock > 0 ? s.clock : s.r, edge: "open" }; },
};
const gap = { x: 0, y: 0 };
/** From one line to another, the shortest way: into `gap`. */
function near(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): void {
  let best = 1e9;
  const from = (x: number, y: number, x1: number, y1: number, x2: number, y2: number, sign: number) => { const ex = x2 - x1, ey = y2 - y1, k = Math.max(0, Math.min(1, ((x - x1) * ex + (y - y1) * ey) / (ex * ex + ey * ey))), gx = x1 + ex * k - x, gy = y1 + ey * k - y, l = gx * gx + gy * gy; if (l < best) { best = l; gap.x = gx * sign; gap.y = gy * sign; } };
  from(ax, ay, cx, cy, dx, dy, 1); from(bx, by, cx, cy, dx, dy, 1); from(cx, cy, ax, ay, bx, by, -1); from(dx, dy, ax, ay, bx, by, -1);
  // Crossed: that is no distance at all.
  const side = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px); if (side(ax, ay, bx, by, cx, cy) * side(ax, ay, bx, by, dx, dy) < 0 && side(cx, cy, dx, dy, ax, ay) * side(cx, cy, dx, dy, bx, by) < 0) gap.x = gap.y = 0;
}
/** What a dog has in its head. */
interface Mind { /** Until when it listens to nothing but its human. */ calm: number; leap: { x: number; y: number; tx: number; ty: number; t: number; long: number } | null; gone: boolean; /** Whose sausages it fell for, and until when it remembers that. */ wise: Map<string, number>; /** Which place it has at the giant sausage, and how long it has been going there. */ seat: number }

/** Everybody walks a dog, and dogs want sausages. Also when there is a hole in between. */
export class Walkies extends Mini {
  private get W() { return this.sim.content.walkies.main; }
  get limit() { return this.W.time; }
  private nextHole = 0;
  private nextFeast = 0;
  private dogs = new Map<string, Thing>();
  private minds = new Map<string, Mind>();
  private flying = new Map<Thing, { x: number; y: number; t: number; fx: number; fy: number; high: number; from: number; long: number }>();
  /** Sausages that no dog has looked at yet. */
  private fresh = new Set<Thing>();
  /** Points that are shown together, so that nobody gets three texts on top of each other. */
  private owed = new Map<string, { n: number; at: number; text: string }>();
  private lured = new Map<string, { by: string; at: number }>();
  private sniff = new Map<string, { x: number; y: number; t: number }>();
  private bites = new Map<string, number>();
  private tripped = new Map<string, number>();
  private feast: Thing | null = null;

  begin(): void {
    // Twelve dogs need more room than six.
    this.s.r = this.sim.fit(this.W.arena) * (1 + this.W.roomy * Math.max(0, Math.min(1, (this.sim.all().length - 5) / 3)));
    this.s.clock = this.s.r; this.s.beat = 0;
    // One small hole in the middle, so that nobody can just stay there. With many people a second one further away.
    const a = this.rng() * 7, n = this.sim.all().length > 6 ? 2 : 1; for (let i = 0; i < n; i++) this.sim.add("hole", { x: Math.cos(a) * this.s.r * (i ? 0.55 : 0.08), y: Math.sin(a) * this.s.r * (i ? 0.55 : 0.08), r: this.W.hole * 0.7, n: 1, a: this.rng() * 6 });
    this.nextHole = this.W.holeFirst; this.nextFeast = this.W.feastFirst;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * this.s.r * 0.66, y: Math.sin(a) * this.s.r * 0.66 }; }
  override ready(): void {
    this.sim.all().forEach(([id, p], i) => { p.meter = 1; p.lives = 1; this.dogs.set(id, this.sim.add("dog", { owner: id, x: p.x * 0.82, y: p.y * 0.82, r: 0, v: i % BREEDS, a: Math.atan2(-p.y, -p.x) })); this.minds.set(id, { calm: 0, leap: null, gone: false, wise: new Map(), seat: -1 }); });
  }
  /** Points decide, and after that who stood longest. */
  override rank(id: string, p: Player): number[] { return [p.score, this.sim.outAt(id)]; }
  /** Your dog comes along. */
  override moved(id: string, dx: number, dy: number): void { const dog = this.dogs.get(id); if (dog) { dog.x += dx; dog.y += dy; } }
  private holes(): Thing[] { return [...this.kind("hole")].map(([, t]) => t); }
  override blocks() { return this.holes(); }
  /** How far a spot is from the nearest place to fall into. */
  private safe(x: number, y: number): number { return Math.min(this.s.clock - Math.hypot(x, y), ...this.holes().map((h) => Math.hypot(x - h.x, y - h.y) - h.r)); }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (pressed.b && p.tag === DUG) {
      const dog = this.dogs.get(id), m = this.minds.get(id);
      // Right when it starts to run: then it remembers who is the boss, and you may throw at once.
      if (dog && m && dog.target && (dog.n === ALERT || dog.n === PULL) && Math.abs(this.s.timer - dog.r) < this.W.catch) { m.calm = this.s.timer + this.W.good; m.leap = null; dog.z = 0; dog.n = GOOD; dog.target = ""; this.lured.delete(id); p.dashCd = 0; p.meter = 1; p.vx *= 0.2; p.vy *= 0.2; this.sim.do("good", id, dog.x, dog.y); this.owe(id, 0, "Good dog!"); }
      else this.sim.do("dig", id, p.x, p.y, p.aim);
    }
    if (!pressed.a || p.dashCd > 0 || p.stun > 0) return;
    p.dashCd = this.W.pause;
    const t = this.sim.add("sausage", { owner: id, x: p.x, y: p.y, z: 1.2, v: this.W.lasts, r: 0.3 });
    this.flying.set(t, { fx: p.x, fy: p.y, x: p.x + Math.cos(p.aim) * this.W.far, y: p.y + Math.sin(p.aim) * this.W.far, t: 0, high: 2.7, from: 1.2, long: this.W.flight });
    this.fresh.add(t);
    this.sim.do("throw", id, p.x, p.y, p.aim);
  }

  /** Points, or only a word. Shown a moment later, all at once. */
  private owe(id: string, n: number, text = ""): void {
    if (n) this.sim.give(id, n, "");
    const o = this.owed.get(id) ?? { n: 0, at: this.s.timer + 0.35, text: "" };
    o.n += n; o.text = text || o.text; this.owed.set(id, o);
  }
  private settle(now: number): void {
    for (const [id, o] of this.owed) { if (o.at > now) continue; const p = this.s.players.get(id); this.owed.delete(id); if (p?.alive) this.sim.say(p.x, p.y, o.n ? `${o.text ? `${o.text} ` : ""}+${o.n}` : o.text, true, id); }
  }
  /** Who is first and who is last right now, when that is clear. */
  private ends(): { first: string; last: Player | undefined } {
    const all = this.sim.left().filter(([, p]) => p.inGame).sort((a, b) => b[1].score - a[1].score), n = all.length;
    return { first: n > 1 && all[0][1].score > all[1][1].score ? all[0][0] : "", last: n > 2 && all[n - 1][1].score < all[0][1].score ? all[n - 1][1] : undefined };
  }

  /** A ghost drops a crumb. Dogs don't mind who it comes from. */
  override haunt(id: string, p: Player): void { this.sim.add("sausage", { owner: id, x: p.x, y: p.y, z: 0, v: 0.8, r: 0.3 }); this.sim.do("throw", id, p.x, p.y, p.aim); }

  /** The moles dig, faster and faster. */
  private dig(dt: number, now: number): void {
    const W = this.W, S = this.sim, last = this.s.beat > 0;
    if (now > this.nextHole && !last) {
      this.nextHole = now + W.holeEvery + (W.holeLast - W.holeEvery) * Math.min(1, now / W.final);
      // Never so close to the water that nobody can walk around it.
      const most = this.s.r - W.hole * W.holeGrow - 1.1; let best = -1, at = { x: 0, y: 0 };
      for (let i = 0; i < 24; i++) { const a = this.rng() * 7, d = most * Math.sqrt(this.rng()), x = Math.cos(a) * d, y = Math.sin(a) * d, free = Math.min(...this.holes().map((h) => Math.hypot(h.x - x, h.y - y) - h.r), 9) + this.rng() * 2; if (free > best) { best = free; at = { x, y }; } }
      if (this.holes().length < Math.min(W.holeMost, this.s.r * 0.95) && best > W.hole * 1.7) S.add("hole", { ...at, r: W.hole * (0.7 + this.rng() * 0.3), n: 0, v: W.dig, a: this.rng() * 6 });
    }
    for (const h of this.holes()) {
      if (!h.n && (h.v -= dt) <= 0) { h.n = 1; S.do("hole", "", h.x, h.y); }
      // At the end the edge comes closer. What would fall apart anyway is filled up in time.
      if (last && Math.hypot(h.x, h.y) + h.r > this.s.clock - 1.3) { h.r -= dt * 1.6; if (h.r < 0.25 || !h.n) S.remove(h); }
      else if (h.n) h.r = Math.min(W.hole * W.holeGrow, h.r + dt * W.holeSpeed);
    }
  }
  /** The last part: the island falls apart, and whoever falls stays away. */
  private shrink(now: number): void {
    const W = this.W, s = this.s;
    if (now < W.final) return;
    if (!s.beat) { s.beat = 1; this.sim.do("final", "", 0, 0); this.nextFeast = Math.min(this.nextFeast, now + 3); }
    const k = Math.min(1, (now - W.final) / Math.max(1, this.limit - W.final)); s.clock = s.r * (1 - (1 - W.small) * k);
  }

  /** Now and then a sausage falls out of the sky that is as big as a dog. The first dog that eats it gives its human two points. */
  private bigOne(dt: number, now: number): void {
    const W = this.W, S = this.sim;
    if (!this.feast && now > this.nextFeast) {
      // Close to a hole, but everybody can get there.
      // And not far from whoever is last.
      const { last } = this.ends(); let best = 1e9, at = { x: 0, y: 0 };
      for (let i = 0; i < 24; i++) { const a = this.rng() * 7, d = Math.max(0, this.s.clock - 2.2) * Math.sqrt(this.rng()), x = Math.cos(a) * d, y = Math.sin(a) * d, k = this.safe(x, y), v = Math.abs(k - 1.9) + this.rng() * 0.4 + (k < 1.4 ? 9 : 0) + (last ? Math.abs(Math.hypot(x - last.x, y - last.y) - 2.5) * 0.12 : 0); if (v < best) { best = v; at = { x, y }; } }
      this.feast = S.add("feast", { ...at, z: 16, v: W.feastLasts, r: 0.6, a: this.rng() * 6 }); this.bites.clear();
      S.do("feast", "", at.x, at.y);
    }
    const f = this.feast;
    if (!f) return;
    const before = f.z; f.z = Math.max(0, f.z - (16 / W.feastFall) * dt);
    if (!f.n) { if (f.z <= 0 && before > 0) { f.n = 1; S.do("feastland", "", f.x, f.y); } return; }
    f.v -= dt;
    let winner = "", finishers = 0;
    for (const [id, dog] of this.dogs) {
      const p = this.s.players.get(id);
      const m = this.minds.get(id)!, seat = m.seat < 0 ? undefined : this.seatAt(f, m.seat, dog.v);
      if (!p?.alive || dog.n === GOOD || !seat || Math.hypot(dog.x - seat.x, dog.y - seat.y) > 0.3) continue;
      dog.n = EAT; dog.a = seat.a;
      const b = (this.bites.get(id) ?? 0) + dt / W.feastEat; this.bites.set(id, b);
      // When several finish on this tick, give each the same chance.
      if (b >= 1 && (++finishers === 1 || this.rng() < 1 / finishers)) winner = id;
    }
    if (winner) {
      this.owe(winner, W.feastWorth, "Yum!"); S.do("feasteaten", winner, f.x, f.y);
    }
    if (winner || f.v <= 0) { S.remove(f); this.feast = null; this.nextFeast = now + W.feastEvery; }
  }

  /** Where a dog of this kind stands when it eats from the giant sausage. */
  private seatAt(f: Thing, seat: number, breed: number): { x: number; y: number; a: number } {
    const [u, v, look] = SEATS[seat], c = Math.cos(f.a), s = Math.sin(f.a), a = f.a + (look * Math.PI) / 2, far = SHAPES[breed % BREEDS].mouth;
    return { x: f.x + c * u - s * v - Math.cos(a) * far, y: f.y + s * u + c * v - Math.sin(a) * far, a };
  }
  /** Dogs keep their places while chasing or eating. The closest dog gets first pick of each opening. */
  private seatDogs(f: Thing, now: number): void {
    const taken = new Set<number>(), waiting: { dog: Thing; mind: Mind }[] = [];
    for (const [id, dog] of this.dogs) {
      const p = this.s.players.get(id), mind = this.minds.get(id)!;
      if (!p?.inGame || !p.alive || p.lives <= 0 || p.shield > 0 || mind.gone || mind.calm >= now) mind.seat = -1;
      else if (mind.seat >= 0) taken.add(mind.seat);
      else waiting.push({ dog, mind });
    }
    if (!waiting.length || taken.size === SEATS.length) return;
    const pairs: { mind: Mind; seat: number; distance: number }[] = [];
    // Break equal distances by chance, as the order in the room would always favor the same dogs.
    for (const { dog, mind } of shuffled(waiting, this.rng)) {
      for (let seat = 0; seat < SEATS.length; seat++) {
        if (taken.has(seat)) continue;
        const q = this.seatAt(f, seat, dog.v);
        const distance = Math.hypot(q.x - dog.x, q.y - dog.y) + (this.safe(q.x, q.y) < 0.3 ? 50 : 0);
        pairs.push({ mind, seat, distance });
      }
    }
    for (const { mind, seat } of pairs.sort((a, b) => a.distance - b.distance)) {
      if (mind.seat >= 0 || taken.has(seat)) continue;
      mind.seat = seat; taken.add(seat);
    }
  }

  /** Where a dog may stand: not in the air, not in the water. */
  private ground(x: number, y: number): { x: number; y: number; h: Thing | null } {
    let hit: Thing | null = null;
    for (const h of this.holes()) { if (!h.n) continue; const dx = x - h.x, dy = y - h.y, d = Math.hypot(dx, dy) || 1, rim = h.r + 0.3; if (d < rim) { x = h.x + (dx / d) * rim; y = h.y + (dy / d) * rim; hit = h; } }
    const d = Math.hypot(x, y), most = this.s.clock - 0.45; if (d > most) { x *= most / d; y *= most / d; }
    return { x, y, h: hit };
  }
  /** Dogs are not made of air: they are as long as they look, and push each other and people aside. */
  private bodies(dt: number): void {
    const all = [...this.dogs].filter(([id]) => this.s.players.get(id)?.alive), most = dt * 5;
    for (const [i, [id, d]] of all.entries()) {
      if (this.minds.get(id)!.leap) continue;
      const D = SHAPES[d.v % BREEDS], c = Math.cos(d.a), s = Math.sin(d.a);
      for (let j = i + 1; j < all.length; j++) {
        const o = all[j][1], O = SHAPES[o.v % BREEDS]; if (this.minds.get(all[j][0])!.leap || Math.hypot(o.x - d.x, o.y - d.y) > 2.7) continue;
        const e = Math.cos(o.a), f = Math.sin(o.a); near(d.x - c * D.hips, d.y - s * D.hips, d.x + c * D.chest, d.y + s * D.chest, o.x - e * O.hips, o.y - f * O.hips, o.x + e * O.chest, o.y + f * O.chest);
        const l = Math.hypot(gap.x, gap.y), k = Math.min(most, (THICK * 2 - l) / 2); if (k <= 0) continue;
        // Exactly on top of each other: apart along the line between the two.
        if (l < 0.02) { gap.x = o.x - d.x || 0.01; gap.y = o.y - d.y; } const n = Math.hypot(gap.x, gap.y) || 1, a = d.n === EAT ? 0.1 : 1, b = o.n === EAT ? 0.1 : 1;
        d.x -= (gap.x / n) * k * a; d.y -= (gap.y / n) * k * a; o.x += (gap.x / n) * k * b; o.y += (gap.y / n) * k * b;
      }
      for (const [, p] of this.sim.up()) {
        const x = d.x - c * D.hips, y = d.y - s * D.hips, long = D.hips + D.chest, u = Math.max(0, Math.min(long, (p.x - x) * c + (p.y - y) * s)), dx = p.x - x - c * u, dy = p.y - y - s * u, l = Math.hypot(dx, dy) || 0.01, k = THICK + this.sim.radius + 0.04 - l; if (k <= 0) continue;
        // People are heavier than dogs, and never pushed into a hole by one. A dog that eats does not move for anybody.
        const px = dx / l, py = dy / l, own = Math.min(k * (d.n === EAT ? 0.9 : 0.35), most); if (this.safe(p.x + px * 0.3, p.y + py * 0.3) > 0.1) { p.x += px * own; p.y += py * own; }
        const back = Math.min(k - own * 0.5, most) * (d.n === EAT ? 0.1 : 1); d.x -= px * back; d.y -= py * back;
      }
      const at = this.ground(d.x, d.y); d.x = at.x; d.y = at.y;
    }
  }
  /** A sausage that comes down on somebody bounces off. */
  private bonk(t: Thing, f: { x: number; y: number }): { x: number; y: number; id: string } | null {
    for (const [id, p] of this.sim.up()) { const dx = t.x - p.x, dy = t.y - p.y, d = Math.hypot(dx, dy); if (id !== t.owner && d < 0.5) { const a = d > 0.05 ? Math.atan2(dy, dx) : Math.atan2(f.y - p.y, f.x - p.x); return { x: p.x + Math.cos(a) * 1.05, y: p.y + Math.sin(a) * 1.05, id }; } }
    for (const [, d] of this.dogs) { const dx = t.x - d.x, dy = t.y - d.y; if (Math.hypot(dx, dy) < 0.55 && this.s.players.get(d.owner)?.alive) { const side = Math.sin(d.a) * dx - Math.cos(d.a) * dy > 0 ? -1 : 1; return { x: d.x - Math.sin(d.a) * side * 0.95, y: d.y + Math.cos(d.a) * side * 0.95, id: "" }; } }
    return null;
  }

  /** A throw attracts the closest free dog to the landing spot. A dog already chasing food stays on it. */
  private scents(food: Map<string, Thing>, first: string, now: number): Map<string, string> {
    const chosen = new Map<string, string>(), taken = new Map<string, number>();
    const pairs: { id: string; key: string; distance: number }[] = [], W = this.W;
    for (const [id, dog] of this.dogs) {
      const p = this.s.players.get(id), m = this.minds.get(id)!;
      if (!p?.alive || !p.inGame || p.shield > 0 || m.gone || m.calm >= now) continue;
      if (food.has(dog.target)) {
        chosen.set(id, dog.target); taken.set(dog.target, (taken.get(dog.target) ?? 0) + 1);
        continue;
      }
      for (const [key, t] of food) {
        if (t.owner === id) continue;
        const aim = this.flying.get(t) ?? t;
        const distance = Math.hypot(aim.x - dog.x, aim.y - dog.y);
        const nose = W.smell * (id === first ? W.greedy : 1) * ((m.wise.get(t.owner) ?? 0) > now ? W.wise : 1);
        if (distance < nose) pairs.push({ id, key, distance });
      }
    }
    for (const { id, key } of pairs.sort((a, b) => a.distance - b.distance)) {
      if (chosen.has(id) || (taken.get(key) ?? 0) >= W.dogs) continue;
      chosen.set(id, key); taken.set(key, (taken.get(key) ?? 0) + 1);
      const t = food.get(key)!; this.fresh.delete(t);
      if (t.owner) this.minds.get(id)!.wise.set(t.owner, now + W.remember);
    }
    return chosen;
  }

  step(dt: number): void {
    const S = this.sim, W = this.W, s = this.s, now = s.timer;
    this.shrink(now); this.dig(dt, now);
    const food = new Map<string, Thing>();
    for (const [id, t] of [...this.kind("sausage")]) {
      const f = this.flying.get(t);
      if (f) {
        f.t += dt / f.long;
        const k = Math.min(1, f.t); t.x = f.fx + (f.x - f.fx) * k; t.y = f.fy + (f.y - f.fy) * k; t.z = f.from * (1 - k) + Math.sin(k * Math.PI) * f.high;
        // High over everybody, and then on the head of whoever stands where it comes down.
        const at = k > 0.6 && t.z < 1.5 && f.high > 1 ? this.bonk(t, f) : null;
        if (at) { this.flying.set(t, { fx: t.x, fy: t.y, x: at.x, y: at.y, t: 0, high: 0.5, from: t.z, long: 0.28 }); S.do("bonk", at.id, t.x, t.y, 0, Math.round(t.z * 10)); }
        else if (k >= 1) this.flying.delete(t);
      } else if ((t.v -= dt) <= 0) {
        S.remove(t);
        // Nobody looked at it. Then the next one takes longer.
        const p = this.fresh.delete(t) ? s.players.get(t.owner) : undefined; if (p?.alive) p.dashCd += W.wasted;
        continue;
      }
      food.set(id, t);
    }
    const { first } = this.ends(); let feast = "";
    if (this.feast && this.feast.z < 5) for (const [id] of this.kind("feast")) feast = id;
    const chosen = !feast && food.size ? this.scents(food, first, now) : null;
    if (feast) this.seatDogs(this.feast!, now);
    for (const [id, dog] of this.dogs) {
      const p = s.players.get(id), m = this.minds.get(id)!;
      if (!p?.inGame || p.lives <= 0) { S.remove(dog); this.dogs.delete(id); continue; }
      if (!p.alive) { m.gone = true; m.seat = -1; m.leap = null; dog.z = 0; dog.n = CALM; dog.target = ""; continue; }
      if (m.gone) { m.gone = false; m.calm = now + W.safe; p.shield = Math.max(p.shield, W.safe); p.meter = 1; dog.x = p.x + Math.cos(p.aim) * 0.9; dog.y = p.y + Math.sin(p.aim) * 0.9; }
      const free = m.calm < now && p.shield <= 0;
      // One dog wants one sausage, and keeps wanting it. It knows the tricks of its own human. The big one is for everybody.
      const wantId = free ? feast || chosen?.get(id) || "" : "", want = feast && free ? this.feast! : food.get(wantId);
      if (want && dog.target !== wantId) { dog.r = now + W.warn; S.do("bark", id, dog.x, dog.y, 0, want === this.feast ? 1 : 0); }
      dog.target = wantId;
      if (!feast) m.seat = -1;
      if (want?.owner) this.lured.set(id, { by: want.owner, at: now });
      // In the air: from one side to the other, whatever its human thinks about that.
      if (m.leap) {
        const l = m.leap, k = Math.min(1, (l.t += dt) / l.long); dog.x = l.x + (l.tx - l.x) * k; dog.y = l.y + (l.ty - l.y) * k; dog.z = Math.sin(k * Math.PI) * 1.1; dog.n = PULL; if (k >= 1) { m.leap = null; dog.z = 0; }
      } else {
        const seat = m.seat >= 0 ? this.seatAt(this.feast!, m.seat, dog.v) : null, warn = !!want && now + dt < dog.r, far = seat ? Math.hypot(seat.x - dog.x, seat.y - dog.y) : want ? Math.hypot(want.x - dog.x, want.y - dog.y) : 0, near = seat ? 0.06 : want === this.feast ? 2.9 : SHAPES[dog.v % BREEDS].mouth - 0.12;
        let tx = dog.x, ty = dog.y, v = 0;
        dog.n = m.calm > now && !p.shield ? GOOD : warn ? ALERT : CALM;
        if (want) { dog.a = seat && far < 0.5 ? seat.a : Math.atan2(want.y - dog.y, want.x - dog.x); if (!warn) { if (far > near) { tx = seat ? seat.x : want.x; ty = seat ? seat.y : want.y; v = seat ? Math.min(W.dog, 1 + far * 6) : W.dog; } else if (want !== this.feast && !this.flying.has(want)) { dog.n = EAT; want.v -= dt * 1.5; } } }
        else {
          // Sniffing around, or close to its human when it was called to order.
          let q = this.sniff.get(id);
          if (!q || q.t < now) { const a = Math.atan2(dog.y - p.y, dog.x - p.x) + (this.rng() - 0.5) * 2.4, l = 1.25 + this.rng() * 0.45; this.sniff.set(id, (q = { x: Math.cos(a) * l, y: Math.sin(a) * l, t: now + 0.8 + this.rng() * 1.5 })); }
          const by = dog.n === GOOD ? 0.75 : 1; tx = p.x + q.x * by; ty = p.y + q.y * by; v = Math.min(W.dog * 0.8, Math.hypot(tx - dog.x, ty - dog.y) * 3);
        }
        const dx = tx - dog.x, dy = ty - dog.y, d = Math.hypot(dx, dy) || 1;
        if (v > 0.3) {
          const x = dog.x + (dx / d) * Math.min(v * dt, d), y = dog.y + (dy / d) * Math.min(v * dt, d), at = this.ground(x, y);
          if (!want) dog.a = Math.atan2(dy, dx);
          // A hole in the way, and something good behind it: jump. The lead comes too, and so does whoever holds it.
          if (at.h && want && Math.cos(Math.atan2(at.h.y - dog.y, at.h.x - dog.x) - dog.a) > 0.3) {
            const h = at.h, ex = dx / d, ey = dy / d, b = (h.x - dog.x) * ex + (h.y - dog.y) * ey, side = Math.hypot(h.x - dog.x - ex * b, h.y - dog.y - ey * b), long = b + Math.sqrt(Math.max(0, (h.r + 0.45) ** 2 - side * side)), to = { x: dog.x + ex * long, y: dog.y + ey * long }, land = this.ground(to.x, to.y);
            if (Math.hypot(land.x - to.x, land.y - to.y) < 0.1) { m.leap = { x: dog.x, y: dog.y, tx: to.x, ty: to.y, t: 0, long: Math.max(0.22, long / 9.5) }; S.do("leap", id, dog.x, dog.y, dog.a); }
          }
          dog.x = at.x; dog.y = at.y;
        }
      }
      // The lead
      const lx = dog.x - p.x, ly = dog.y - p.y, l = Math.hypot(lx, ly) || 1;
      if (l > W.leash) {
        if (want && dog.n !== ALERT && dog.n !== EAT) { dog.n = PULL; const k = W.pull * S.W.push * (p.tag === DUG ? W.dug : 1) * dt; p.vx += (lx / l) * k; p.vy += (ly / l) * k; this.trip(id, p, dog, now); }
        // A dog on the other side of a hole stays there. Everywhere else the lead is as long as it is.
        if (!m.leap) { const most = l > W.leash + 0.7 && want ? Math.min(l, W.leash + 3) : W.leash, x = p.x + (lx / l) * most, y = p.y + (ly / l) * most, at = this.ground(x, y); const slow = Math.min(1, dt * 14); dog.x += (at.x - dog.x) * (most > W.leash ? slow : 1); dog.y += (at.y - dog.y) * (most > W.leash ? slow : 1); }
      }
    }
    this.bodies(dt); this.settle(now);
    this.bigOne(dt, now);
    let falls = 0;
    for (const [id, p] of S.up()) {
      if (p.shield > 0) {
        // Just back: the floor carries you everywhere, except over the edge.
        const d = Math.hypot(p.x, p.y); if (d > s.clock - 0.5) { p.x *= (s.clock - 0.5) / d; p.y *= (s.clock - 0.5) / d; }
        continue;
      }
      const out = Math.hypot(p.x, p.y) > s.clock, h = this.holes().find((o) => o.n && Math.hypot(p.x - o.x, p.y - o.y) < o.r - 0.15);
      if (!out && !h) continue;
      const by = this.lured.get(id), who = by && now - by.at < 1.8 ? by.by : "", w = s.players.get(who);
      if (w?.inGame && (w.lives > 0 || S.outAt(who) === now)) this.owe(who, 1, "Got you!");
      S.do(h ? "fell" : "splash", id, p.x, p.y);
      if (!s.beat) p.lives = 2;
      S.out(id, who, "down", h ? Math.atan2(h.y - p.y, h.x - p.x) : Math.atan2(p.y, p.x));
      falls++;
    }
    // Only those still on the island after all simultaneous falls get survival points.
    if (s.beat && falls) for (const [o, q] of S.left()) if (q.alive) this.owe(o, falls);
  }
  /** A dog that pulls makes its lead a trap for everybody else. */
  private trip(id: string, p: Player, dog: Thing, now: number): void {
    const dx = dog.x - p.x, dy = dog.y - p.y, l2 = dx * dx + dy * dy;
    if (l2 < 0.5 || Math.hypot(p.vx, p.vy) < this.W.tripSpeed) return;
    for (const [o, q] of this.sim.up()) {
      if (o === id || q.shield > 0 || q.tag === DUG || (this.tripped.get(o) ?? 0) > now) continue;
      const k = ((q.x - p.x) * dx + (q.y - p.y) * dy) / l2;
      if (k < 0.3 || k > 0.95 || Math.hypot(p.x + dx * k - q.x, p.y + dy * k - q.y) > 0.4) continue;
      this.tripped.set(o, now + 2.5); q.stun = this.W.trip; this.sim.shove(q, dx, dy, 3.5);
      this.sim.do("trip", o, q.x, q.y, Math.atan2(dy, dx));
    }
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const W = this.W, S = this.sim, dog = this.dogs.get(id), R = this.s.clock, room = this.safe(p.x, p.y), f = this.feast;
    // Heels in the ground when it gets close.
    // A dog that pricks up its ears: whoever is quick stops it right there.
    if (dog && dog.n === ALERT && dog.r - this.s.timer < 0.12 && this.rng() < 0.1 + skill * 0.28) { b.b = true; return; }
    if (dog?.n === PULL && p.meter > 0.15 && this.rng() < 0.35 + skill * 0.55) { const l = Math.hypot(dog.x - p.x, dog.y - p.y) || 1; if (Math.min(this.safe(p.x + ((dog.x - p.x) / l) * 1.3, p.y + ((dog.y - p.y) / l) * 1.3), room) < 0.5) { b.b = true; return; } }
    // The big one: come from the side where there is no hole.
    if (f && this.rng() < 0.6 + skill * 0.35) {
      // Behind the place where my dog eats, on the outside.
      let best = -9, at = { x: f.x, y: f.y }; const mine = this.minds.get(id)!.seat, kind = dog?.v ?? 0, far = SHAPES[kind % BREEDS].hips + W.leash * 0.45;
      for (let i = 0; i < SEATS.length; i++) { const q = this.seatAt(f, i, kind), x = q.x - Math.cos(q.a) * far, y = q.y - Math.sin(q.a) * far, v = Math.min(1.5, this.safe(x, y)) - Math.hypot(x - p.x, y - p.y) * 0.12 - (this.safe((x + p.x) / 2, (y + p.y) / 2) < 0.4 ? 3 : 0) + (i === mine ? 2 : 0); if (v > best) { best = v; at = { x, y }; } }
      go(b, p, at.x, at.y); if (Math.hypot(at.x - p.x, at.y - p.y) < 0.4) b.mx = b.my = 0;
      if (this.safe(p.x + b.mx, p.y + b.my) > 0.3) return;
    }
    // Is my dog pulling? Then lean the other way.
    if (dog?.target && this.rng() < 0.75 + skill * 0.15) { go(b, p, p.x * 2 - dog.x, p.y * 2 - dog.y); if (room > 4) { b.mx *= 0.4; b.my *= 0.4; } }
    else if (room < 1.8 && this.rng() < 0.8 + skill * 0.15) {
      // Away from the edge, to the best spot around.
      let best = -9, at = { x: 0, y: 0 };
      for (let i = 0; i < 8; i++) { const a = (i / 8) * 6.283, x = p.x + Math.cos(a) * 1.6, y = p.y + Math.sin(a) * 1.6, v = Math.min(2.5, this.safe(x, y)) - Math.hypot(x, y) * 0.03; if (v > best) { best = v; at = { x, y }; } }
      go(b, p, at.x, at.y);
    } else {
      if (this.rng() < 0.05 || Math.hypot(b.gx - p.x, b.gy - p.y) < 0.6) {
        // Somewhere with ground around it, and not where everybody stands already.
        let best = -99; const x0 = p.x, y0 = p.y, all = S.up();
        for (let i = 0; i < 8; i++) { const a = this.rng() * 7, d = R * (0.25 + this.rng() * 0.55), x = Math.cos(a) * d, y = Math.sin(a) * d, room = Math.min(3.5, ...all.filter(([o]) => o !== id).map(([, q]) => Math.hypot(q.x - x, q.y - y))), v = room + Math.min(1.4, this.safe(x, y)) * 1.5 + Math.min(0.6, this.safe((x + x0) / 2, (y + y0) / 2)) * 3 - Math.hypot(x - x0, y - y0) * 0.12; if (v > best) { best = v; b.gx = x; b.gy = y; } }
      }
      go(b, p, b.gx, b.gy, 0.8);
      // Around a hole, not through it.
      if (this.safe(p.x + b.mx * 1.2, p.y + b.my * 1.2) < 0.5) { const x = b.mx; b.mx = -b.my; b.my = x; if (this.safe(p.x + b.mx * 1.2, p.y + b.my * 1.2) < 0.5) { b.mx = -b.mx; b.my = -b.my; } }
    }
    if (p.dashCd > 0 || (dog?.n && room < 3)) return;
    // Where would a sausage make somebody fall?
    let top = 0, aim = 0;
    // Nobody keeps an eye on more than a few dogs at once.
    const foes = S.up().filter(([o, q]) => o !== id && q.shield <= 0).map((e) => ({ e, d: Math.hypot(e[1].x - p.x, e[1].y - p.y) })).sort((x, y) => x.d - y.d).slice(0, 3).map(({ e }) => e);
    for (let i = 0; i < 3 + Math.round(skill * 6); i++) {
      const a = this.rng() * 6.283, x = p.x + Math.cos(a) * W.far, y = p.y + Math.sin(a) * W.far;
      let v = 0;
      for (const [o, q] of foes) {
        const g = this.dogs.get(o); if (!g || Math.hypot(g.x - x, g.y - y) > W.smell) continue;
        const dx = x - q.x, dy = y - q.y, d = Math.hypot(dx, dy) || 1, end = Math.max(0, d - W.leash);
        for (const k of [0.4, 0.7, 1]) if (this.safe(q.x + (dx / d) * end * k, q.y + (dy / d) * end * k) < 0.2) { v += 1.6 - k; break; }
      }
      if (v > top) { top = v; aim = a; }
    }
    if (top > 0.5 && this.rng() < 0.4 + skill * 0.15) { aim += (this.rng() - 0.5) * (1.3 - skill) * 0.9; b.mx = Math.cos(aim) * 0.3; b.my = Math.sin(aim) * 0.3; b.a = true; }
  }
}

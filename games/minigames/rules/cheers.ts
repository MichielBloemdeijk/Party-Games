import { go, type Brain } from "../bots.ts";
import { glide, walk, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// A yard of 2 hx by 2 hy, with barrels along its edges.
// state.beat = how many toasts there were. state.clock = seconds until the next one, and below 0 while everybody stands in the middle and drinks: then it counts up to 0.
// Player: meter = how full your glass is, 0..1, dashCd = seconds until you can say cheers again, pace = slower with a hand on your glass.
// hold = "covered" while your hand is on it. tag = points from the last toast, including the final double. The points themselves come at the end of a toast, for everybody at once.
// Thing "tap": a barrel. n = 1 when it is open, and then it fills the glass of whoever is closest to its spout. a = which way its tap points. v = number of glasses vying for it. owner = who gets beer. target = "last" for the big one.
// Thing "table": in the way. Thing "wet": beer on the floor. r = size, v = seconds left, owner = who spilled it.
/** The size of the yard. The rules, the prediction and the picture all use this. */
export const yard = (r: number) => ({ hx: r * 1.24, hy: r * 0.76 });
/** The big barrel and its tap must line up with the one in the garden. */
export const giant = (r: number) => ({ x: 0, y: -yard(r).hy - 1.35, a: Math.PI / 2, r: 1.5 });
/** Even the giant has a normal tap. A wider reach serves the middle seats on a small map. */
export function spout(t: { x: number; y: number; r: number; a: number }): { x: number; y: number; r: number } { const d = t.r + 0.62; return { x: t.x + Math.cos(t.a) * d, y: t.y + Math.sin(t.a) * d, r: 1 }; }
export const toasting = (s: { clock: number }) => s.clock < 0;
/** How long a toast takes. The last one is a party. */
export const toastTime = (C: Entry<"cheers">, beat: number) => C.party * (beat >= C.toasts ? 1.5 : 1);
/** Where the n-th of so many stands then: in a horseshoe that is open to the front, so that you see every face. */
export function horseshoe(n: number, of: number): { x: number; y: number; aim: number } {
  const r = 1.2 + Math.min(12, of) * 0.16, most = Math.min(4.4, ((of - 1) * 1) / r), a = -Math.PI / 2 + (of > 1 ? (n / (of - 1) - 0.5) * most : 0), x = Math.cos(a) * r, y = Math.sin(a) * r + r * 0.35;
  return { x, y, aim: Math.atan2(0.9 - y, -x) };
}
type Garden = Ground & { C: Entry<"cheers">; toast: boolean };
const step: Step = (p, cmd, G, dt) => {
  // Everybody slides to their place in the circle, straight through whatever stands there.
  if ((G as Garden).toast && p.alive) { p.mx = p.my = 0; p.dashCd = Math.max(0, p.dashCd - dt); glide(p, G.world.decay * Math.max(0.15, G.world.grip), dt); return; }
  if (p.alive && !G.frozen) p.pace = cmd.b ? (G as Garden).C.coverPace : 1;
  walk(p, cmd, G, dt);
};
export const cheersMoves: Moves = {
  step,
  ground: (s, c) => ({ r: s.r, ...yard(s.r), edge: "wall", C: c.cheers.main, toast: toasting(s), solids: [...s.things.values()].filter((t) => t.kind === "table" || t.kind === "tap") }) as Omit<Ground, "world" | "frozen">,
};

export const sharedFill = (C: Entry<"cheers">, a: number, b: number) => ((a + b) / 2) * (1 - C.slosh);
export const toastPoints = (C: Entry<"cheers">, meter: number, last: boolean, share = 1, best = false) => (Math.round(C.full * meter * share) + (best ? C.best : 0)) * (last ? 2 : 1);

/** Whose glass you would hit. The preview and the clink pick the same one, even in a crowd. */
export function partner(s: Seen, p: Player, reach: number): Player | undefined {
  let nearest: Player | undefined;
  for (const q of s.players.values()) {
    if (q === p || !q.inGame || !q.alive || q.shield > 0) continue;
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < reach) { nearest = q; reach = d; }
  }
  return nearest;
}

/** Fill your glass, carry it without spilling, and make two glasses equal with a hard clink. A hand on your glass stops a clink, but nobody can toast like that. */
export class Cheers extends Mini {
  private get C() { return this.sim.content.cheers.main; }
  /** Only a net under it: the game counts down to every toast itself. */
  get limit() { return this.C.first + this.C.every * (this.C.toasts - 1) + this.C.party * (this.C.toasts + 0.5) + 5; }
  private taps: Thing[] = [];
  private wet: { t: Thing; age: number; by: string }[] = [];
  private done = -1;
  /** What somebody spilled since their last puddle. */
  private lost = new Map<string, number>();
  /** How long somebody holds a full glass under a tap. */
  private full = new Map<string, number>();
  private firm = new Map<string, number>();
  private lunge = new Map<string, number>();

  begin(): void {
    const S = this.sim, C = this.C, r = (this.s.r = S.fit(C.arena)), { hx, hy } = yard(r);
    // Two round tables, right where you want to run.
    for (const e of [-1, 1]) S.add("table", { x: e * hx * 0.5, y: hy * (0.02 - e * 0.12), r: 0.78, a: e > 0 ? 1 : 0 });
    // Barrels left, right and at the back, and a small one in front. All of their taps point into the yard.
    for (const [x, y, a, size] of [[-hx - 0.5, -hy * 0.12, 0, 0.95], [hx + 0.5, hy * 0.12, Math.PI, 0.95], [-hx * 0.47, -hy - 0.5, Math.PI / 2, 0.95], [hx * 0.47, -hy - 0.5, Math.PI / 2, 0.95], [0, hy + 0.35, -Math.PI / 2, 0.7]]) this.taps.push(S.add("tap", { x, y, a, r: size }));
    this.open();
    this.s.clock = C.first;
  }
  override spot(n: number, of: number) { return horseshoe(n, of); }
  override ready(): void { for (const [, p] of this.sim.all()) p.meter = this.C.start; }
  override blocks() { return this.taps.filter((t) => t.n).map(spout); }
  override fair(): boolean { return this.s.clock > 1.5; }
  override movable(): boolean { return !toasting(this.s); }
  override apart(a: Player, b: Player): boolean { return toasting(this.s) || super.apart(a, b); }
  override comeback() { const { hx, hy } = yard(this.s.r); return { x: (this.rng() - 0.5) * hx, y: (this.rng() - 0.5) * hy }; }
  /** Other barrels are open now. For the last toast there is only one, and it is as big as a house. */
  private open(): void {
    const last = this.s.beat + 1 >= this.C.toasts, many = Math.max(1, Math.round(this.sim.all().length / this.C.perTap)), shut = this.taps.filter((t) => !t.n), previous = this.taps.filter((t) => t.n);
    for (const t of this.taps) { t.n = t.v = 0; t.owner = ""; }
    if (last) { const t = this.sim.add("tap", { ...giant(this.s.r), n: 1, target: "last" }); this.taps.push(t); return void this.sim.do("tap", "", t.x, t.y, 0, 1); }
    // Open the unused taps first. A large party needs some from the previous round too.
    for (let i = 0; i < Math.min(many, this.taps.length); i++) {
      const pool = shut.length ? shut : previous, [t] = pool.splice(Math.floor(this.rng() * pool.length), 1);
      t.n = 1; this.sim.do("tap", "", t.x, t.y);
    }
  }
  private spill(id: string, p: Player, amount: number): void {
    const less = Math.min(p.meter, amount);
    p.meter -= less;
    this.wetten(id, p, less);
  }
  /** Enough drops make a puddle. */
  private wetten(id: string, p: Player, amount: number): void {
    const all = (this.lost.get(id) ?? 0) + amount;
    if (all < this.C.puddle) { this.lost.set(id, all); return; }
    this.lost.set(id, 0);
    if (this.wet.length >= 14) this.dry(this.wet[0]);
    this.wet.push({ t: this.sim.add("wet", { x: p.x, y: p.y, r: Math.min(1.25, 0.55 + all * 1.6), v: this.C.wet, a: this.rng() * 6.283, owner: id }), age: 0, by: id });
  }
  private dry(w: { t: Thing }): void { this.sim.remove(w.t); this.wet.splice(this.wet.indexOf(w as never), 1); }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    const S = this.sim, C = this.C;
    if (this.done >= 0 || toasting(this.s)) return;
    const covered = cmd.b && p.stun <= 0 ? "covered" : "";
    if (covered !== p.hold) { p.hold = covered; S.do(covered ? "cover" : "bare", id, p.x, p.y); }
    const left = (this.lunge.get(id) ?? 0) - dt;
    if (left > -dt * 2 && this.lunge.has(id)) {
      const q = partner(this.s, p, C.touch);
      if (q) { this.lunge.delete(id); this.clink(id, p, q); } else if (left <= 0) { this.lunge.delete(id); this.spill(id, p, C.missSpill * p.meter); p.stun = Math.max(p.stun, C.stumble); S.do("miss", id, p.x, p.y); } else this.lunge.set(id, left);
    }
    if (!pressed.a || covered || p.dashCd > 0 || p.stun > 0) return;
    p.dashCd = C.cheersPause;
    // Nobody drinks with an empty glass.
    if (p.meter < C.least) { p.dashCd *= 0.4; return void S.do("empty", id, p.x, p.y); }
    const q = partner(this.s, p, C.reach);
    if (q) p.aim = Math.atan2(q.y - p.y, q.x - p.x);
    S.do("raise", id, p.x, p.y, p.aim);
    if (q && Math.hypot(q.x - p.x, q.y - p.y) < C.touch) return this.clink(id, p, q);
    // A step towards them. Beer does not like that.
    p.vx += Math.cos(p.aim) * C.lunge * S.W.push; p.vy += Math.sin(p.aim) * C.lunge * S.W.push;
    this.lunge.set(id, 0.3);
  }
  /** A head-on push pins somebody against the barrel. Send them along its rim instead. */
  private clearTap(p: Player, q: Player, tap: Thing): void {
    const C = this.C, x = Math.cos(tap.a), y = Math.sin(tap.a);
    const side = Math.sign((q.y - tap.y) * x - (q.x - tap.x) * y)
      || Math.sign((q.y - p.y) * x - (q.x - p.x) * y) || 1;
    q.vx = q.vy = 0;
    this.sim.shove(q, -side * y, side * x, C.shoulder);
    q.stun = Math.max(q.stun, C.recover);
  }

  /** Run into the person closer to the spout. An empty glass is fine. */
  override touch(ida: string, a: Player, idb: string, b: Player): void {
    const C = this.C;
    for (const t of this.taps) {
      if (!t.n) continue;
      const at = spout(t), da = Math.hypot(a.x - at.x, a.y - at.y), db = Math.hypot(b.x - at.x, b.y - at.y);
      if (Math.min(da, db) >= C.tapRange * at.r || da === db) continue;
      const p = da > db ? a : b, q = da > db ? b : a;
      if (p.hold || p.dashCd > 0 || p.stun > 0 || q.stun > 0 || q.shield > 0) continue;
      const dx = q.x - p.x, dy = q.y - p.y;
      if (p.mx * dx + p.my * dy < Math.hypot(dx, dy) * this.sim.W.speed * C.charge) continue;
      // Cancel the normal bounce so the runner can follow through into the ring.
      p.vx = p.vy = 0;
      this.clearTap(p, q, t);
      this.sim.do("shoulder", q === a ? ida : idb, q.x, q.y, Math.atan2(q.vy, q.vx));
      return;
    }
  }

  private clink(id: string, p: Player, q: Player): void {
    const S = this.sim, C = this.C, dx = q.x - p.x || 0.01, dy = q.y - p.y, other = [...this.s.players].find(([, o]) => o === q)![0], x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
    p.vx = p.vy = 0;
    if (q.hold) {
      // A hand on it: your own beer ends up on the floor, and so do you.
      this.spill(id, p, p.meter * C.blocked);
      S.shove(p, -dx, -dy, C.push); p.stun = C.fall;
      S.do("blocked", other, x, y, Math.atan2(dy, dx));
      return;
    }
    const half = sharedFill(C, p.meter, q.meter), mine = Math.round((half - p.meter) * 100), theirs = Math.round((half - q.meter) * 100);
    p.meter = q.meter = half;
    q.shield = C.again;
    const tap = this.taps.find((t) => {
      if (!t.n) return false;
      const at = spout(t);
      return Math.hypot(q.x - at.x, q.y - at.y) < C.tapRange * at.r;
    });
    if (tap) this.clearTap(p, q, tap);
    else { S.shove(q, dx, dy, C.push); q.stun = Math.max(q.stun, 0.3); S.shove(p, -dx, -dy, 3); }
    // The change for each glass includes the spill. Add 100 so a loss is positive too.
    S.do("cheers", id, x, y, Math.atan2(dy, dx), 100 + mine); S.do("shared", other, q.x, q.y, 0, 100 + theirs);
  }

  step(dt: number): void {
    if (this.done >= 0) return;
    const S = this.sim, C = this.C, all = S.up();
    if (toasting(this.s)) return this.drinking(dt);
    for (const w of [...this.wet]) { w.age += dt; if ((w.t.v -= dt) <= 0) this.dry(w); }
    for (const [id, p] of all) {
      const firm = Math.max(0, (this.firm.get(id) ?? 0) - dt), v = Math.hypot(p.mx + p.vx, p.my + p.vy), over = Math.max(0, v - C.calm);
      this.firm.set(id, firm);
      // A glass that is nearly empty does not spill much.
      if (!p.hold && over) this.spill(id, p, Math.min(8, over) ** 2 * C.spill * (0.25 + p.meter) * dt);
      if (firm > 0 || v < C.slipFrom || p.stun > 0) continue;
      const w = this.wet.find((o) => (o.by !== id || o.age > 1.2) && Math.hypot(o.t.x - p.x, o.t.y - p.y) < o.t.r * 0.85);
      if (!w) continue;
      this.firm.set(id, C.fall + 1.2);
      if (!p.hold) this.spill(id, p, p.meter * C.slipSpill);
      p.stun = C.fall; S.shove(p, p.mx + p.vx, p.my + p.vy, C.slide);
      w.t.v = Math.min(w.t.v, 1.2);
      S.do("slip", id, p.x, p.y, Math.atan2(p.my + p.vy, p.mx + p.vx));
    }
    for (const t of this.taps) {
      const at = spout(t), range = C.tapRange * at.r; let closest = range, owner = "", glasses = 0;
      if (t.n) for (const [id, p] of all) {
        // Whoever waves a glass about does not get it filled.
        if (p.stun > 0 || p.hold || p.dashCd > 0) continue;
        const d = Math.hypot(p.x - at.x, p.y - at.y);
        if (d < range) glasses++;
        if (d < closest) { closest = d; owner = id; }
      }
      t.owner = owner; t.v = glasses;
      const first = this.s.players.get(owner);
      if (!first) continue;
      const more = C.fill * dt * (glasses > 1 ? C.crowded : 1);
      first.meter = Math.min(1, first.meter + more);
      if (first.meter < 1) { this.full.delete(owner); continue; }
      // Too greedy: it foams over, and the floor in front of the barrel is slippery.
      const long = (this.full.get(owner) ?? 0) + dt;
      this.full.set(owner, long);
      if (long < C.foam) continue;
      this.full.delete(owner); this.spill(owner, first, C.foamSpill); first.stun = Math.max(first.stun, C.stumble);
      S.shove(first, first.x - t.x, first.y - t.y, C.push * 0.7);
      S.do("foam", owner, first.x, first.y);
    }
    if ((this.s.clock -= dt) <= 0) this.toast();
  }
  /** The bell. Everybody to the middle, with what is in their glass right now. */
  private toast(): void {
    const S = this.sim, C = this.C, W = S.W, last = ++this.s.beat >= C.toasts, all = S.up(), decay = W.decay * Math.max(0.15, W.grip);
    this.s.clock = -toastTime(C, this.s.beat); this.paid = false; this.lunge.clear();
    // A clink can leave two identical glasses. Joining first is no advantage.
    const most = Math.max(0, ...all.map(([, p]) => p.hold ? 0 : p.meter));
    const fullest = (p: Player) => !p.hold && most > 0.1 && p.meter === most;
    const best = all.filter(([, p]) => fullest(p));
    for (const [, p] of all) p.tag = Math.min(255, toastPoints(C, p.meter, last, p.hold ? C.covered : 1, fullest(p)));
    // Whoever is on the left stays on the left.
    [...all].sort((a, b) => a[1].x - b[1].x).forEach(([, p], i) => { const at = horseshoe(i, all.length); Object.assign(p, { vx: (at.x - p.x) * decay, vy: (at.y - p.y) * decay, mx: 0, my: 0, stun: 0, aim: at.aim, shield: 0 }); });
    for (const t of this.taps) t.owner = "";
    for (const w of [...this.wet]) this.dry(w);
    S.do("toast", best.length === 1 ? best[0][0] : "", 0, 0, 0, this.s.beat);
  }
  private paid = true;
  private drinking(dt: number): void {
    const S = this.sim, C = this.C, s = this.s, all = S.up(), last = s.beat >= C.toasts, whole = toastTime(C, s.beat);
    s.clock = Math.min(-1e-4, s.clock + dt);
    if (!this.paid && whole + s.clock > whole * C.pay) {
      this.paid = true;
      for (const [id, p] of all) { S.give(id, p.tag, ""); p.meter *= 1 - C.drink; }
      S.do("paid", "", 0, 0, 0, s.beat);
    }
    if (s.clock < -1e-3) return;
    for (const [, p] of all) { p.vx = p.vy = 0; p.hold = ""; }
    if (last) { this.done = s.timer; s.clock = 0; return; }
    s.clock = C.every; this.open(); S.do("run", "", 0, 0);
  }
  override over(): boolean { return this.done >= 0 && this.s.timer > this.done + 0.1; }
  /** Only points count, so with a tie nobody has to play for hearts. */
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (this.done >= 0 || toasting(this.s)) return;
    const C = this.C, S = this.sim, clock = this.s.clock, soon = clock < 3, clever = this.rng() < skill;
    const by = S.up().filter(([o]) => o !== id).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d), one = by[0];
    const at = this.taps.filter((t) => t.n).map((t) => { const q = spout(t); return { t, q, d: Math.hypot(q.x - p.x, q.y - p.y) + (t.owner && t.owner !== id ? 2.2 : 0) }; }).sort((x, y) => x.d - y.d)[0], full = p.meter > 0.5, { hx, hy } = yard(this.s.r);
    if (at) {
      const { q } = at, far = Math.hypot(q.x - p.x, q.y - p.y), near = C.tapRange * q.r, slow = p.meter > 1.1 - skill * 0.8 ? (C.calm / S.W.speed) * 0.97 : 1;
      // Charge an occupied tap instead of easing to a walk behind its owner.
      if (at.t.owner && at.t.owner !== id && p.meter < 0.5 && far < C.reach && p.dashCd <= 0) {
        const rival = this.s.players.get(at.t.owner);
        if (rival) { go(b, p, rival.x, rival.y); return; }
      }
      if (p.meter < (skill > 0.8 ? 0.88 : 0.8) && !(soon && p.meter > 0.75)) go(b, p, q.x, q.y, far < 0.3 ? 0.1 : far < near ? Math.min(slow, 0.5) : slow);
      else if (far < near + 0.9) { go(b, p, p.x * 0.2, p.y * 0.2, slow); if (one && one.d < 3) { b.mx += ((p.x - one.q.x) / one.d) * 0.4; b.my += ((p.y - one.q.y) / one.d) * 0.4; } }
      else if (one && one.d < 3.5) { go(b, p, p.x * 2 - one.q.x, p.y * 2 - one.q.y, slow); if (Math.abs(p.x) > hx - 1.2) b.mx = -Math.sign(p.x) * slow * 0.7; if (Math.abs(p.y) > hy - 1.2) b.my = -Math.sign(p.y) * slow * 0.7; }
      // Around a table.
      for (const t of this.s.things.values()) { if (t.kind !== "table") continue; const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 1, to = -(b.mx * dx + b.my * dy) / d; if (d < t.r + 1.3 && to > 0.2) { const side = Math.sign(b.mx * -dy + b.my * dx) || 1; b.mx += (-dy / d) * side * 0.9; b.my += (dx / d) * side * 0.9; } }
    }
    // Around a puddle.
    if (this.rng() < 0.4 + skill) for (const w of this.wet) {
      const dx = p.x - w.t.x, dy = p.y - w.t.y, d = Math.hypot(dx, dy) || 1, to = -(b.mx * dx + b.my * dy) / d;
      if (d > w.t.r + 1.9 || to < 0.3) continue;
      // Past it on the side that is closest, or slowly right through.
      if (d < w.t.r + 0.5) { b.mx *= 0.7; b.my *= 0.7; break; }
      const side = Math.sign(b.mx * -dy + b.my * dx) || 1; b.mx += (-dy / d) * side * 0.9; b.my += (dx / d) * side * 0.9; break;
    }
    if (!one) return;
    // Hand off in time for the toast. Whoever does not pay attention forgets it now and then.
    const danger = by.find((o) => o.d < C.reach + 0.2 && o.q.dashCd <= 0.15 && o.q.meter < p.meter - 0.05 && o.q.meter > C.least * 0.8 && !o.q.hold), late = 0.4 + (1 - skill) * 0.55;
    const filling = this.taps.some((t) => t.owner === id);
    if (danger && p.meter > 0.45 && clock > late && (!filling || clever) && this.rng() < 0.2 + skill * 0.75) { b.b = true; if (!filling) go(b, p, danger.q.x, danger.q.y, -0.6); return; }
    // Get to somebody with more, most of all just before a toast.
    const rich = by.find((o) => o.d < (soon ? 6 : 4) && o.q.meter > p.meter + (skill > 0.7 ? 0.24 : 0.16) && o.q.shield <= 0 && (!o.q.hold || clock < 0.9));
    if (!rich || p.meter < C.least * 0.8 || p.dashCd > 0.3 || (filling && !soon && rich.d > C.reach)) return;
    if (soon || rich.d < C.reach) go(b, p, rich.q.x, rich.q.y);
    if (rich.d < C.reach * 0.95 && partner(this.s, p, C.reach) === rich.q && p.dashCd <= 0 && p.meter >= C.least && !rich.q.hold && this.rng() < 0.35 + skill * 0.6) b.a = true;
  }
}

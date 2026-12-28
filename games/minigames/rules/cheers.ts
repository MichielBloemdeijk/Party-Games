import { go, stayIn, type Brain } from "../bots.ts";
import { walk, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves, type Seen } from "./mini.ts";

// state.beat = how many toasts there were, state.clock = seconds until the next one.
// Player: meter = how full your glass is, 0..1, dashCd = seconds until you can say cheers again, pace = slower with a hand on your glass.
// hold = "covered" while your hand is on it. tag = points from the last toast, including the final double.
// Thing "tap": a barrel. n = 1 when it is open, and then it fills the glass of whoever is closest. a = which way its tap points. owner = who gets beer.
// Thing "table": in the way. Thing "wet": beer on the floor. r = size, v = seconds left, owner = who spilled it.
type Garden = Ground & { C: Entry<"cheers"> };
const step: Step = (p, cmd, G, dt) => {
  if (p.alive && !G.frozen) p.pace = cmd.b ? (G as Garden).C.coverPace : 1;
  walk(p, cmd, G, dt);
};
export const cheersMoves: Moves = {
  step,
  ground: (s, c) => ({ r: s.r, edge: "wall", C: c.cheers.main, solids: [...s.things.values()].filter((t) => t.kind === "table" || t.kind === "tap") }) as Omit<Ground, "world" | "frozen">,
};

export const toastPoints = (meter: number, last: boolean, share = 1) => Math.round(100 * meter * share) * (last ? 2 : 1);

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
  get limit() { return this.C.first + this.C.every * (this.C.toasts - 1) + 8; }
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
    const S = this.sim, C = this.C, n = S.all().length, r = (this.s.r = S.fit(C.arena)), turn = this.rng() * 1.5, tables = n > 7 ? 5 : 4;
    for (let i = 0; i < tables; i++) { const a = turn + (i * 6.283) / tables; S.add("table", { x: Math.cos(a) * r * 0.46, y: Math.sin(a) * r * 0.46, r: 0.85, a: i }); }
    // Barrels at the back and the sides, so that nobody disappears behind one.
    const many = 5;
    for (let i = 0; i < many; i++) { const a = Math.PI - 0.16 + (i / (many - 1)) * (Math.PI + 0.32); this.taps.push(S.add("tap", { x: Math.cos(a) * r * 0.93, y: Math.sin(a) * r * 0.93, r: 0.95, a: a + Math.PI })); }
    this.open();
    this.s.clock = C.first;
  }
  override spot(n: number, of: number) { const a = ((n + 0.5) / Math.max(1, of)) * Math.PI; return { x: Math.cos(a) * this.s.r * 0.75, y: Math.sin(a) * this.s.r * 0.75 }; }
  override ready(): void { for (const [, p] of this.sim.all()) p.meter = this.C.start; }
  override blocks() { return this.taps.filter((t) => t.n); }
  /** Other barrels are open now. There is only one for the last toast. */
  private open(): void {
    const last = this.s.beat + 1 >= this.C.toasts, many = last ? 1 : Math.max(1, Math.round(this.sim.all().length / this.C.perTap)), shut = this.taps.filter((t) => !t.n);
    for (const t of this.taps) { t.n = 0; t.owner = ""; }
    for (let i = 0; i < many && shut.length; i++) {
      const t = last ? this.taps[2] : shut.splice(Math.floor(this.rng() * shut.length), 1)[0];
      // For the last toast somebody rolls it right into the middle.
      if (last) { t.x = t.y = 0; t.a = Math.PI / 2; }
      t.n = 1; this.sim.do("tap", "", t.x, t.y, 0, last ? 1 : 0);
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
    if (this.done >= 0) return;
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
  private clink(id: string, p: Player, q: Player): void {
    const S = this.sim, C = this.C, dx = q.x - p.x || 0.01, dy = q.y - p.y, other = [...this.s.players].find(([, o]) => o === q)![0], x = (p.x + q.x) / 2, y = (p.y + q.y) / 2;
    p.vx = p.vy = 0;
    if (q.hold) {
      // A hand on it: your own beer ends up on the floor, and so do you.
      this.spill(id, p, p.meter * C.blocked);
      S.shove(p, -dx, -dy, C.push); p.stun = C.fall;
      S.do("blocked", other, x, y, Math.atan2(dy, dx)); S.say(q.x, q.y, "Blocked!", true, other);
      return;
    }
    const half = ((p.meter + q.meter) / 2) * (1 - C.slosh), won = Math.round((half - p.meter) * 100);
    p.meter = q.meter = half;
    q.shield = C.again;
    S.shove(q, dx, dy, C.push); q.stun = Math.max(q.stun, 0.3); S.shove(p, -dx, -dy, 3);
    S.do("cheers", id, x, y, Math.atan2(dy, dx), won > 0 ? won : 0);
    if (won) { S.say(p.x, p.y, `${won > 0 ? "+" : ""}${won}`, won > 0, id); S.say(q.x, q.y, `${won > 0 ? "" : "+"}${-won}`, won < 0, other); }
  }

  step(dt: number): void {
    if (this.done >= 0) return;
    const S = this.sim, C = this.C, all = S.up();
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
      S.do("slip", id, p.x, p.y, Math.atan2(p.my + p.vy, p.mx + p.vx)); if (w.by !== id && this.s.players.has(w.by)) S.say(p.x, p.y, "Slipped!", false, id);
    }
    for (const t of this.taps) {
      let closest = t.r + C.tapRange, owner = "";
      if (t.n) for (const [id, p] of all) {
        // Whoever waves a glass about does not get it filled.
        if (p.stun > 0 || p.hold || p.dashCd > C.cheersPause * 0.4) continue;
        const d = Math.hypot(p.x - t.x, p.y - t.y);
        if (d < closest) { closest = d; owner = id; }
      }
      t.owner = owner;
      const first = this.s.players.get(owner);
      if (!first) continue;
      const more = C.fill * dt;
      first.meter = Math.min(1, first.meter + more);
      if (first.meter < 1) { this.full.delete(owner); continue; }
      // Too greedy: it foams over, and the floor in front of the barrel is slippery.
      const long = (this.full.get(owner) ?? 0) + dt;
      this.full.set(owner, long);
      if (long < C.foam) continue;
      this.full.delete(owner); this.spill(owner, first, C.foamSpill); first.stun = Math.max(first.stun, C.stumble);
      S.shove(first, first.x - t.x, first.y - t.y, C.push * 0.7);
      S.do("foam", owner, first.x, first.y); S.say(first.x, first.y, "Too full!", false, owner);
    }
    if ((this.s.clock -= dt) > 0) return;
    const last = ++this.s.beat === C.toasts;
    this.s.clock = last ? 0 : C.every;
    S.do("toast", "", 0, 0, 0, this.s.beat);
    for (const [id, p] of all) {
      p.tag = Math.min(255, toastPoints(p.meter, last, p.hold ? C.covered : 1));
      if (p.hold) S.say(p.x, p.y, "Hand off!", false, id);
      S.give(id, p.tag);
      p.meter *= 1 - C.drink;
    }
    if (last) this.done = this.s.timer; else this.open();
  }
  override over(): boolean { return this.done >= 0 && this.s.timer > this.done + 1.6; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (this.done >= 0) return;
    const C = this.C, S = this.sim, clock = this.s.clock, soon = clock < 3, clever = this.rng() < skill;
    const by = S.up().filter(([o]) => o !== id).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d), one = by[0];
    const at = this.taps.filter((t) => t.n).map((t) => ({ t, d: Math.hypot(t.x - p.x, t.y - p.y) + (t.owner && t.owner !== id ? 2.5 : 0) })).sort((x, y) => x.d - y.d)[0], full = p.meter > 0.5;
    if (at) {
      const { t } = at, far = Math.hypot(t.x - p.x, t.y - p.y), slow = p.meter > 1.1 - skill * 0.8 ? (C.calm / S.W.speed) * 0.97 : 1;
      if (p.meter < (skill > 0.8 ? 0.86 : 0.8) && !(soon && p.meter > 0.7)) go(b, p, t.x * 0.92, t.y * 0.92, far < t.r + C.tapRange * 0.6 ? 0.1 : slow);
      else if (far < t.r + C.tapRange + 0.9) { if (t.x || t.y) go(b, p, 0, 0, slow); else go(b, p, p.x * 3, p.y * 3, slow); if (one && one.d < 3) { b.mx += ((p.x - one.q.x) / one.d) * 0.4; b.my += ((p.y - one.q.y) / one.d) * 0.4; } }
      else if (one && one.d < 3.5) { go(b, p, p.x * 2 - one.q.x, p.y * 2 - one.q.y, slow); stayIn(b, p, this.s.r); }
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
    if (danger && p.meter > 0.45 && clock > late && (!filling || clever) && this.rng() < 0.2 + skill * 0.75) { b.b = true; if (!filling) go(b, p, danger.q.x, danger.q.y, -0.6); return void stayIn(b, p, this.s.r); }
    // Get to somebody with more, most of all just before a toast.
    const rich = by.find((o) => o.d < (soon ? 6 : 4) && o.q.meter > p.meter + (skill > 0.7 ? 0.24 : 0.16) && o.q.shield <= 0 && (!o.q.hold || clock < 0.9));
    if (!rich || p.meter < C.least * 0.8 || p.dashCd > 0.3 || (filling && !soon && rich.d > C.reach)) return;
    if (soon || rich.d < C.reach) go(b, p, rich.q.x, rich.q.y);
    if (rich.d < C.reach * 0.95 && partner(this.s, p, C.reach) === rich.q && p.dashCd <= 0 && p.meter >= C.least && !rich.q.hold && this.rng() < 0.35 + skill * 0.6) b.a = true;
  }
}

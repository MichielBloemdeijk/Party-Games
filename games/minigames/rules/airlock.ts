import { go, type Brain } from "../bots.ts";
import { glide, sizeOf, walk, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// The door is on the side of -y. state.beat = CLOSED, WARNING or OPEN, state.clock = seconds left of that.
// Player: tag = what you hold on to (nothing, a BAR, SOMEBODY), hold = which one, meter = how much grip is left, 0..1, dashCd = seconds until the next kick.
// Thing "bar": owner = who holds it.
export const BAR = 1, SOMEBODY = 2;
export const CLOSED = 0, WARNING = 1, OPEN = 2;
/** The room is wider than it is deep. */
export const DEEP = 0.78;

const step: Step = (p, cmd, G, dt) => {
  if (!p.alive || G.frozen || !p.tag) walk(p, cmd, G, dt);
  else {
    // Hanging on: only the kicks still count down. Being pulled along is up to the server.
    p.dashCd = Math.max(0, p.dashCd - dt); p.stun = Math.max(0, p.stun - dt);
    p.mx = p.my = 0;
    p.vx *= 0.8; p.vy *= 0.8;
    glide(p, G.world.decay * 3, dt);
  }
  if (p.alive) walls(p, G);
};
function walls(p: { x: number; y: number; vy: number }, G: Ground): void {
  const r = sizeOf(G.world), X = G.hx! - r, Y = G.hy! - r;
  p.x = Math.max(-X, Math.min(X, p.x));
  if (p.y > Y) p.y = Y;
  if (!G.windY && p.y < -Y && p.y > -Y - 0.8) p.y = -Y;
}
export const airlockMoves: Moves = {
  step,
  ground(s, c) {
    const A = c.airlock.main;
    return { r: s.r, hx: s.r, hy: s.r * DEEP, edge: "open", windY: s.beat === OPEN ? -A.wind * c.world.main.push : 0 };
  },
};

/** The door opens, again and again, and there are fewer bars every time. */
export class Airlock extends Mini {
  private get A() { return this.sim.content.airlock.main; }
  get limit() { return this.A.time; }
  private bars = new Map<string, Thing>();
  private wave = 0;

  begin(): void {
    const S = this.sim, n = S.all().length;
    this.s.r = S.fit(this.A.room);
    this.s.beat = CLOSED; this.s.clock = this.A.calm + 1.5;
    const many = Math.max(5, n + 1), rows = many > 5 ? 3 : 2, Y = this.s.r * DEEP;
    for (let i = 0; i < many; i++) {
      const row = i % rows, inRow = Math.ceil((many - row) / rows), k = Math.floor(i / rows);
      const x = ((k + 0.5) / inRow - 0.5) * 2 * (this.s.r - 1.3) + (this.rng() - 0.5) * 0.8, y = (row / (rows - 1) - 0.5) * Y * 1.05 + Y * 0.12 + (this.rng() - 0.5) * 0.6;
      const t = S.add("bar", { x, y, r: 0.2 });
      this.bars.set([...this.s.things].at(-1)![0], t);
    }
  }
  override spot(n: number, of: number) { const a = (n / of) * Math.PI * 2 + 0.3; return { x: Math.cos(a) * this.s.r * 0.6, y: Math.sin(a) * this.s.r * DEEP * 0.6 + 0.4 }; }
  override ready(): void { this.sim.giveLives(4, 3, 2); for (const [, p] of this.sim.all()) p.meter = 1; }
  override comeback() { return { x: (this.rng() - 0.5) * this.s.r, y: this.s.r * DEEP * 0.6 }; }

  // Only while the door is shut, and then everybody lets go.
  override fair(): boolean { return this.s.beat === CLOSED && this.s.clock > 1; }
  override moved(id: string): void { this.free(this.s.players.get(id)!); }

  private free(p: Player): void { const t = this.bars.get(p.hold); if (t) t.owner = ""; p.tag = 0; p.hold = ""; }
  /** Everybody who hangs on to this person. */
  private tail(id: string): Player[] { return this.sim.up().filter(([, q]) => q.tag === SOMEBODY && q.hold === id).map(([, q]) => q); }
  /** Does this chain of people end at a bar? And would it go around in a circle? */
  private chain(id: string, not: string): "bar" | "loose" | "circle" {
    for (let i = 0, at = id; i < 14; i++) { if (at === not) return "circle"; const p = this.s.players.get(at); if (!p?.alive) return "loose"; if (p.tag === BAR) return "bar"; if (!p.tag) return "loose"; at = p.hold; }
    return "circle";
  }
  private grab(id: string, p: Player): void {
    const reach = this.A.reach + this.sim.radius;
    let least = reach, bar = "";
    for (const [k, t] of this.bars) { const d = Math.hypot(t.x - p.x, t.y - p.y); if (!t.owner && d < least) { least = d; bar = k; } }
    if (bar) { this.bars.get(bar)!.owner = id; p.tag = BAR; p.hold = bar; }
    else {
      let who = "";
      least = reach + this.sim.radius;
      for (const [o, q] of this.sim.up()) { const d = Math.hypot(q.x - p.x, q.y - p.y) - (this.chain(o, id) === "bar" ? 0.6 : 0); if (o !== id && d < least && q.shield <= 0 && this.chain(o, id) !== "circle") { least = d; who = o; } }
      if (!who) return;
      p.tag = SOMEBODY; p.hold = who;
    }
    this.sim.do("grab", id, p.x, p.y);
  }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (p.tag && (!cmd.a || p.stun > 0)) this.free(p);
    if (!p.tag && cmd.a && p.stun <= 0 && p.meter > 0) this.grab(id, p);
    if (pressed.b && p.dashCd <= 0 && p.stun <= 0) this.kick(id, p);
  }
  private kick(id: string, p: Player): void {
    const A = this.A;
    p.dashCd = A.kickPause;
    if (p.tag) p.meter = Math.max(0.02, p.meter - A.kickCost);
    const near = this.sim.up().filter(([o, q]) => o !== id && q.shield <= 0).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).filter((x) => x.d < A.kickRange).sort((a, b) => a.d - b.d)[0];
    if (near) p.aim = Math.atan2(near.q.y - p.y, near.q.x - p.x);
    this.sim.do("kick", id, p.x, p.y, p.aim, near ? 1 : 0);
    if (!near) return;
    this.free(near.q);
    near.q.stun = A.kickStun; this.last.set(near.o, { by: id, at: this.s.timer });
    this.sim.shove(near.q, near.q.x - p.x || 0.01, near.q.y - p.y, A.kick);
    this.sim.emit({ k: "hit", id: near.o, x: near.q.x, y: near.q.y, a: p.aim, power: 2 });
  }
  private last = new Map<string, { by: string; at: number }>();

  step(dt: number): void {
    const S = this.sim, A = this.A, s = this.s, all = S.up();
    s.clock = Math.max(0, s.clock - dt);
    if (s.clock <= 0) {
      if (s.beat === CLOSED) { s.beat = WARNING; s.clock = A.warning; S.do("warn", "", 0, 0); }
      else if (s.beat === WARNING) { s.beat = OPEN; s.clock = A.open + Math.min(3.5, this.wave * 0.5); this.wave++; S.do("open", "", 0, 0); }
      else {
        s.beat = CLOSED; s.clock = A.calm; S.do("close", "", 0, 0);
        // Fewer bars than people, and fewer and fewer.
        const keep = Math.max(0, Math.min(this.bars.size - 1, S.left().length - Math.floor(this.wave * 0.5)));
        const list = [...this.bars].sort(() => this.rng() - 0.5);
        for (const [k, t] of list.slice(keep)) { const p = s.players.get(t.owner); if (p) this.free(p); this.bars.delete(k); S.do("snap", "", t.x, t.y); S.remove(t); }
      }
    }
    const windy = s.beat === OPEN;
    for (const [id, p] of all) {
      if (p.tag === BAR && !this.bars.has(p.hold)) p.tag = 0;
      if (p.tag === SOMEBODY && !s.players.get(p.hold)?.alive) p.tag = 0;
      const tail = this.tail(id).length;
      p.pace = 1 - Math.min(0.6, tail * 0.3);
      if (p.tag) p.meter = Math.max(0, p.meter - dt * (windy ? (1 / A.grip) * (1 + tail * A.weight) : 0.05));
      else p.meter = Math.min(1, p.meter + dt / (windy ? A.rest * 2.5 : A.rest));
      if (p.tag && p.meter <= 0) { this.free(p); p.stun = 0.7; p.meter = 0.12; S.say(p.x, p.y, "No grip!", false, id); }
      if (p.tag === SOMEBODY) {
        // Swings behind whoever you hold.
        const q = s.players.get(p.hold)!;
        if (windy) p.y -= A.wind * 0.6 * dt;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy) || 0.01, far = S.radius * 2.15;
        if (d > far) { p.x = q.x + (dx / d) * far; p.y = q.y + (dy / d) * far; p.aim = Math.atan2(-dy, -dx); }
      } else if (p.tag === BAR) {
        const t = this.bars.get(p.hold)!, dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy) || 0.01, far = t.r + S.radius + 0.1;
        // The wind pulls you to the far side of the bar.
        const a = Math.atan2(dy, dx), want = windy ? a + Math.atan2(Math.sin(-Math.PI / 2 - a), Math.cos(-Math.PI / 2 - a)) * Math.min(1, dt * 5) : a, l = d + (far - d) * Math.min(1, dt * 12);
        p.x = t.x + Math.cos(want) * l; p.y = t.y + Math.sin(want) * l; p.aim = want + Math.PI;
      }
      if (p.y < -s.r * DEEP - 0.5) {
        if (p.shield > 0) { p.y = -s.r * DEEP + 0.6; continue; }
        const by = this.last.get(id), who = by && s.timer - by.at < 3 ? by.by : "";
        const w = s.players.get(who); if (w && who !== id) w.score++;
        this.free(p);
        S.out(id, who, "away", -Math.PI / 2 + (this.rng() - 0.5) * 0.5);
        p.meter = 1;
      }
    }
  }
  /** Nobody holds on during a shield, so they stay clear of the door. */
  bot(id: string, p: Player, b: Brain, skill: number): void {
    const s = this.s, A = this.A, clever = this.rng() < skill, Y = s.r * DEEP, others = this.sim.up().filter(([o, q]) => o !== id && q.shield <= 0);
    const near = others.map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y) })).sort((x, y) => x.d - y.d), soon = s.beat === WARNING && s.clock < 0.8;
    const kickable = near[0] && near[0].d < A.kickRange && p.dashCd <= 0;
    if (p.tag) {
      // Rest while the door is shut, and shake off whoever hangs on to you.
      b.a = s.beat === OPEN || soon;
      if (kickable && clever && s.beat === OPEN && (this.tail(id).length > 0 || near[0].q.tag === BAR) && this.rng() < 0.35) b.b = true;
      return;
    }
    const bars = [...this.bars.values()].map((t) => ({ t, v: Math.hypot(t.x - p.x, t.y - p.y) + (t.owner ? 2.5 : 0) + others.filter(([, q]) => Math.hypot(q.x - t.x, q.y - t.y) < 1.1).length * 1.2 - t.y * 0.15 })).sort((x, y) => x.v - y.v), to = bars[0]?.t;
    const d = to ? Math.hypot(to.x - p.x, to.y - p.y) : 99;
    if (to && (s.beat !== OPEN || d < 2.5 || to.y > p.y)) { if (d > 0.75) go(b, p, to.x, to.y); }
    else if (near[0] && s.beat !== CLOSED && this.chain(near[0].o, id) !== "circle" && near[0].d < 4) go(b, p, near[0].q.x, near[0].q.y);
    else go(b, p, p.x * 0.7, Y);
    if (s.beat === OPEN && !(d < 1.6)) b.my = Math.max(b.my, 0.75);
    b.a = s.beat === OPEN || soon;
    // Make room at a bar before the door opens.
    if (kickable && clever && to && Math.hypot(near[0].q.x - to.x, near[0].q.y - to.y) < 1.2 && s.beat !== CLOSED && this.rng() < 0.45) { b.b = true; b.a = false; }
    if (kickable && clever && s.beat === CLOSED && this.rng() < 0.05) b.b = true;
  }
}

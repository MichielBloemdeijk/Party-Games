import type { Brain } from "../bots.ts";
import { float, stick, type Step } from "../move.ts";
import type { Command, Player } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Seen from the side: x is left and right, z is height, and y is always 0.
// state.clock = seconds in this jump, state.beat = the number of this jump, from 0. kindOf() tells which kind it is (CLEAR, CLOUDS, FAST), state.r = half the width.
// Player: tag = WAITING, FALLING, HOLDING somebody, OPEN, LANDED or CRASHED, hold = who you hold, meter = seconds you can still hold on, dashCd = seconds until you can grab again,
// pace = how fast an open parachute comes down, vz = how fast you fall.
export const WAITING = 0, FALLING = 1, HOLDING = 2, OPEN = 3, LANDED = 4, CRASHED = 5;
export const CLEAR = 0, CLOUDS = 1, FAST = 2;
export const kindOf = (beat: number) => beat % 3;

const tune = { fall: 16, brake: 2.4, glide: 3.2, side: 7 };
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  p.stun = Math.max(0, p.stun - dt); p.dashCd = Math.max(0, p.dashCd - dt);
  if (G.frozen || p.tag === WAITING || p.tag >= LANDED || p.tag === HOLDING) return;
  const s = stick(cmd), to = p.tag === OPEN ? tune.glide * p.pace : tune.fall * (1 + s.y * 0.28);
  // A parachute needs a moment to slow you down. That is why too late is too late.
  p.vz += (to - p.vz) * (1 - Math.exp(-(p.tag === OPEN ? tune.brake : 1.6) * dt));
  p.z = Math.max(0, p.z - p.vz * dt);
  p.mx += (s.x * tune.side * (p.tag === OPEN ? 0.5 : 1) * (G.world.speed / 5.4) - p.mx) * (1 - Math.exp(-5 * dt));
  p.my = 0; p.vy = 0; p.y = 0;
  p.vx *= Math.exp(-3 * dt);
  p.x = Math.max(-G.r, Math.min(G.r, p.x + (p.mx + p.vx) * dt));
  if (s.far > 0.2) p.aim = s.x < 0 ? Math.PI : 0;
};
export const chuteMoves: Moves = {
  step,
  ground(s, c) {
    const C = c.chute.main;
    Object.assign(tune, { fall: C.fall * (kindOf(s.beat) === FAST ? C.fast : 1), brake: C.brake, glide: C.glide, side: C.side });
    return { r: s.r, edge: "open" };
  },
};

/** Open your parachute as late as you dare. You can't while somebody holds you. */
export class Chute extends Mini {
  private get C() { return this.sim.content.chute.main; }
  readonly limit = 92;
  private jump = 0;
  private ended = 0;
  /** How high everybody opened, in this jump. */
  private opened = new Map<string, number>();

  begin(): void { this.s.r = Math.max(8, this.sim.all().length * 0.75); this.s.beat = 0; this.s.clock = 0; }
  override spot(n: number, of: number) { const w = Math.min(1.5, (this.s.r * 1.9) / Math.max(1, of - 1)); return { x: (n - (of - 1) / 2) * w, y: 0, aim: 0 }; }
  override ready(): void { this.line(); }
  /** Everybody back in the plane. */
  private line(): void {
    const all = this.sim.all(), order = all.map((_, i) => i).sort(() => this.rng() - 0.5);
    this.opened.clear(); this.ended = 0; this.s.clock = 0;
    all.forEach(([, p], i) => { const at = this.spot(order[i], all.length); Object.assign(p, { x: at.x, y: 0, z: this.C.high, vx: 0, vz: 0, mx: 0, tag: WAITING, hold: "", pace: 1, dashCd: 1, aim: 0 }); });
  }
  private last(): boolean { return this.jump === this.C.jumps - 1; }
  private holder(id: string): Player | undefined { return this.sim.up().find(([, q]) => q.tag === HOLDING && q.hold === id)?.[1]; }
  private free(p: Player): void { if (p.tag === HOLDING) p.tag = FALLING; p.hold = ""; p.dashCd = this.C.grabPause; }

  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (p.tag === HOLDING && (!cmd.b || pressed.a)) this.free(p);
    if (pressed.a && p.tag === FALLING) {
      const by = this.holder(id);
      if (by) { by.meter -= 0.25; this.sim.say(p.x, p.y, "Let go of me!", false, id); this.sim.do("stuck", id, p.x, p.z); }
      else { p.tag = OPEN; this.opened.set(id, p.z); this.sim.do("open", id, p.x, p.z); }
    } else if (pressed.b && p.tag === FALLING && p.dashCd <= 0) {
      const near = this.sim.up().filter(([o, q]) => o !== id && (q.tag === FALLING || q.tag === OPEN) && !this.holder(o) && q.hold !== id).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((a, b) => a.d - b.d)[0];
      if (!near || near.d > this.C.reach) return;
      p.tag = HOLDING; p.hold = near.o; p.meter = this.C.holdTime;
      this.sim.do("grab", id, p.x, p.z);
    }
  }
  /** What it is worth to open at this height. */
  worth(z: number): number { return Math.max(1, Math.round(100 * Math.exp(-Math.max(0, z - this.C.brakeRoom) / this.C.steep))) * (this.last() ? 2 : 1); }

  step(dt: number): void {
    const S = this.sim, C = this.C, all = S.up(), s = this.s, before = s.clock;
    s.clock += dt;
    if (before < C.wait && s.clock >= C.wait) { for (const [, p] of all) if (p.tag === WAITING) p.tag = FALLING; S.do("jump", "", 0, 0, 0, this.jump + 1); }
    for (const [id, p] of all) {
      if (p.tag === HOLDING) {
        const q = s.players.get(p.hold);
        p.meter -= dt;
        if (!q?.alive || q.tag === LANDED || q.tag === CRASHED || p.meter <= 0) this.free(p);
        else { p.x += (q.x + (p.x < q.x ? -0.62 : 0.62) - p.x) * Math.min(1, dt * 14); p.z += (q.z + 0.15 - p.z) * Math.min(1, dt * 14); p.vz = q.vz; }
      }
      // Two under one parachute come down too fast.
      p.pace = p.tag === OPEN && this.holder(id) ? C.heavy : 1;
      if (p.z > 0.02 || p.tag === WAITING || p.tag >= LANDED) continue;
      const hard = p.vz > C.hard;
      p.z = 0; p.vz = 0; p.mx = 0; p.vx = 0;
      if (hard) { p.tag = CRASHED; p.hold = ""; S.do("crash", id, p.x, 0); S.say(p.x, 0, "Splat!", false, id); }
      else { p.tag = LANDED; p.hold = ""; S.do("land", id, p.x, 0); this.score(id); }
    }
    // As soon as nobody falls anymore, it does not matter how long the others hang there.
    const busy = all.some(([, p]) => p.tag === FALLING || p.tag === HOLDING || p.tag === WAITING || (p.tag === OPEN && p.z < C.brakeRoom * 1.6 && p.vz > C.glide * 1.6));
    if (!busy && s.clock > C.wait && (this.ended += dt) > C.after) {
      for (const [id, p] of all) if (p.tag === OPEN) { p.tag = LANDED; this.score(id); }
      if (++this.jump < C.jumps) { s.beat = this.jump; this.line(); }
    }
  }
  private score(id: string): void { const z = this.opened.get(id); if (z !== undefined) this.sim.give(id, this.worth(z)); this.opened.delete(id); }
  override get push(): number { return 0; }
  override over(): boolean { return super.over() || this.jump >= this.C.jumps; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const C = this.C, need = C.brakeRoom * (kindOf(this.s.beat) === FAST ? 1.15 : 1);
    if (p.tag === WAITING) { b.gx = need + 1 + this.rng() ** 1.6 * (34 - skill * 30) * (kindOf(this.s.beat) === CLOUDS ? 1.5 : 1) - (this.rng() < (1 - skill) * 0.3 ? 4 : 0); b.wait = this.rng() < 0.3 + skill * 0.4 ? 1 : 0; b.gy = need + 3 + this.rng() * 12; return; }
    const near = this.sim.up().filter(([o, q]) => o !== id && (q.tag === FALLING || q.tag === OPEN)).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.z - p.z) })).sort((x, y) => x.d - y.d)[0];
    // Decisions come a few times per second, so look a bit ahead.
    const soon = p.vz * (0.1 + skill * 0.17);
    if (p.tag === HOLDING) { b.b = p.z > b.gy + soon; b.a = !b.b; return; }
    if (p.tag !== FALLING) return;
    if (p.z < b.gx + soon) { b.a = true; return; }
    if (near && b.wait) {
      b.mx = Math.sign(near.q.x - p.x) * Math.min(1, Math.abs(near.q.x - p.x)); b.my = Math.max(-1, Math.min(1, (p.z - near.q.z) * 0.5));
      if (near.d < C.reach * 0.9 && p.z > b.gy + 14 && p.z < C.high * 0.6 && this.rng() < 0.3) b.b = true;
    } else if (near && near.d < 2.5) b.mx = Math.sign(p.x - near.q.x) || 1;
  }
}

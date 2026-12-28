import type { Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, PartyState, Player } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Everybody walks to -y over rows of tiles. state.beat = the number that decides which tiles are fake for whom, state.r = half the width.
// Player: tag = your number, from 1, meter = the furthest row you reached, hold = "done" after the finish.
// Thing "hole": a tile somebody fell through, for as long as it is open. Thing "size": n = how many rows there are, v = how many people every tile is fake for, a = how many people there are.
export const TILE = 2.1, ACROSS = 5;
/** Everybody waits behind y = 0. Row 0 is the first one that can be fake. */
export const rowAt = (y: number) => Math.floor(-y / TILE), colAt = (x: number) => Math.floor(x / TILE + ACROSS / 2);
export const middle = (row: number, col: number) => ({ x: (col - (ACROSS - 1) / 2) * TILE, y: -(row + 0.5) * TILE });
/** Every fifth row is safe for everybody, to catch your breath. */
export const safeRow = (row: number, rows: number) => row < 0 || row >= rows || row % 5 === 4;

const mix = (a: number) => { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a = Math.imul(a ^ (a >>> 12), 0x297a2d39); return (a ^ (a >>> 15)) >>> 0; };
/** For which numbers (1 to `of`) this tile is fake. The same number of people for every tile, so you can count who is missing. */
export function fakes(seed: number, row: number, col: number, of: number, many: number): number[] {
  const all = Array.from({ length: of }, (_, i) => i + 1);
  // Everybody can always go on: one tile of a row is never fake for the same people as the one next to it.
  for (let i = of - 1, h = mix(seed * 7919 + row * 131 + 17); i > 0; i--) { h = mix(h + i); const j = h % (i + 1); [all[i], all[j]] = [all[j], all[i]]; }
  return Array.from({ length: Math.min(many, of) }, (_, i) => all[(col * many + i) % of]);
}
export const sizeOf = (s: Pick<PartyState, "things">) => { for (const t of s.things.values()) if (t.kind === "size") return t; return undefined; };

export const tileMoves: Moves = {
  step(p, cmd, G, dt) {
    // Falling
    if (p.alive && p.z < 0) { p.vz -= 30 * dt; p.z = Math.max(-14, p.z + p.vz * dt); p.x += p.mx * 0.3 * dt; p.y += p.my * 0.3 * dt; return; }
    walk(p, cmd, G, dt);
    if (!p.alive) return;
    const X = (ACROSS * TILE) / 2 - 0.35;
    p.x = Math.max(-X, Math.min(X, p.x)); p.y = Math.min(4.2, p.y);
  },
  ground: (s) => ({ r: s.r, hx: 40, hy: 400, edge: "open" }),
};

/** Fake tiles that only the others can see. */
export class Tiles extends Mini {
  private get T() { return this.sim.content.tiles.main; }
  get limit() { return this.T.time; }
  private rows = 30;
  private many = 2;
  private done = 0;
  private first = 0;
  private back = new Map<string, number>();
  private people = 1;

  begin(): void {
    const n = this.sim.all().length;
    this.people = Math.max(2, n);
    this.many = Math.max(1, Math.round(n * this.T.fake));
    this.rows = Math.round(this.T.rows / 5) * 5;
    this.s.r = (ACROSS * TILE) / 2; this.s.beat = 1 + Math.floor(this.rng() * 250);
    this.sim.add("size", { n: this.rows, v: this.many, a: this.people });
  }
  override spot(n: number) { return { x: ((n % 6) - 2.5) * 1.5, y: 1 + Math.floor(n / 6) * 1.4, aim: -Math.PI / 2 }; }
  override ready(): void { this.sim.all().forEach(([, p], i) => { p.tag = i + 1; }); }
  // Not while somebody is falling, and not when the first one is almost there.
  override fair(): boolean { return this.sim.all().every(([, p]) => p.meter < this.rows * 0.7); }
  override movable(p: Player): boolean { return p.z >= 0 && !p.hold; }
  private fake(p: Player, row: number, col: number): boolean { return !safeRow(row, this.rows) && fakes(this.s.beat, row, col, this.people, this.many).includes(p.tag); }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.a || p.dashCd > 0 || p.stun > 0 || p.z < 0) return;
    p.dashCd = this.T.pushPause;
    this.sim.do("push", id, p.x, p.y, p.aim);
    for (const [o, q] of this.sim.up()) {
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (o === id || q.z < 0 || q.shield > 0 || d > this.T.reach || (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / (d || 1) < 0.1) continue;
      this.sim.shove(q, dx, dy, this.T.push); q.stun = 0.25;
      this.sim.emit({ k: "hit", id: o, x: q.x, y: q.y, a: Math.atan2(dy, dx), power: 1.4 });
    }
  }

  step(dt: number): void {
    const S = this.sim, now = this.s.timer;
    for (const [, t] of this.s.things) if (t.kind === "hole" && (t.v -= dt) <= 0) S.remove(t);
    for (const [id, p] of S.up()) {
      const row = rowAt(p.y), col = colAt(p.x);
      if (p.z < 0) {
        // Back to the last safe row, after a moment.
        const wait = (this.back.get(id) ?? 0) - dt; this.back.set(id, wait);
        if (wait > 0) continue;
        const to = Math.floor((p.meter + 1) / 5) * 5 - 1, at = to < 0 ? { x: 0, y: 1.2 } : middle(to, 2);
        Object.assign(p, { x: at.x + (this.rng() - 0.5) * 7, y: at.y, z: 0, vz: 0, vx: 0, vy: 0, mx: 0, my: 0, aim: -Math.PI / 2, shield: 0.8, stun: 0 });
        S.emit({ k: "back", id, x: p.x, y: p.y });
        continue;
      }
      if (p.hold) { p.y = Math.min(p.y, -this.rows * TILE - 0.4); continue; }
      if (this.fake(p, row, col) && this.sure(p, row, col)) {
        p.z = -0.05; p.vz = 0; p.falls++; this.back.set(id, this.T.fall);
        const m = middle(row, col), open = [...this.kind("hole")].find(([, t]) => t.x === Math.fround(m.x) && t.y === Math.fround(m.y));
        if (open) open[1].v = 1; else S.add("hole", { x: m.x, y: m.y, v: 1, r: TILE / 2 });
        S.do("fall", id, m.x, m.y);
        continue;
      }
      if (row > p.meter) { p.meter = Math.min(this.rows, row); p.score = Math.max(p.score, p.meter); }
      if (row >= this.rows) {
        p.hold = "done"; p.score = this.rows + 1 + S.all().length - this.done++;
        if (this.done === 1) this.first = now;
        S.do("finish", id, p.x, p.y, 0, this.done); S.say(p.x, p.y, `Number ${this.done}`, true, id);
      }
    }
  }
  /** Only when most of somebody is on the tile, so that nobody falls through a line. */
  private sure(p: Player, row: number, col: number): boolean { const m = middle(row, col); return Math.abs(p.x - m.x) < TILE * 0.42 && Math.abs(p.y - m.y) < TILE * 0.42; }
  override over(): boolean { const n = this.sim.all().length; return this.done > 0 && (this.done >= Math.max(1, n - 1) || this.s.timer > this.first + this.T.after); }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (p.z < 0) return;
    if (p.hold) { b.mx = (this.rng() - 0.5) * 0.5; return; }
    const row = rowAt(p.y), here = colAt(p.x), next = row + 1, key = `${next}`;
    if (b.goal !== key || b.mood < 0) {
      // Look at the next row, and count.
      b.goal = key;
      const ok = [0, 1, 2, 3, 4].filter((c) => !this.fake(p, next, c)).sort((x, y) => Math.abs(x - here) - Math.abs(y - here));
      const right = this.rng() < 0.75 + skill * 0.15;
      b.mood = right && ok.length ? ok[0] : Math.max(0, Math.min(4, here + Math.floor(this.rng() * 3) - 1));
      b.wait = this.s.timer + (safeRow(next, this.rows) ? 0 : this.T.think * (1.35 - skill * 0.45) * (0.5 + this.rng()));
    }
    const to = middle(next, b.mood), near = this.sim.up().find(([o, q]) => o !== id && q.z >= 0 && Math.hypot(q.x - p.x, q.y - p.y) < this.T.reach * 0.8);
    if (near && this.rng() < 0.1 * skill && p.dashCd <= 0) { b.mx = near[1].x - p.x; b.my = near[1].y - p.y; b.a = true; return; }
    const mine = middle(row, here);
    // First sideways on this tile, and only then forward. Sideways to another column only where that is safe.
    if (Math.abs(to.x - p.x) > 0.5 && !safeRow(row, this.rows)) {
      const step = here + Math.sign(b.mood - here);
      if (step !== here && this.fake(p, row, step) && this.rng() < skill) { b.mx = (to.x - p.x) * 0.5; b.my = -1; if (Math.abs(b.mood - here) > 1) b.mood = -1; return; }
    }
    if (this.s.timer < b.wait) { b.mx = (mine.x - p.x) * 0.6; b.my = row < 0 ? 0 : (mine.y - p.y) * 0.6; return; }
    const dx = to.x - p.x; b.mx = Math.max(-1, Math.min(1, dx * 1.6)); b.my = Math.abs(dx) > 0.75 ? 0 : -1;
  }
}

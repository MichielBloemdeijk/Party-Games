import type { Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, PartyState, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Everybody walks to -y over rows of glass. state.beat = the number that decides which glass is fake for whom, state.r = half the width.
// Player: tag = your number, from 1, meter = the furthest row you reached, hold = "done" after the finish, barrierCd = seconds until you can warn again.
// Thing "size": n = how many rows there are, v = for how many people every tile is fake, a = how many people there are, r = how many rows have fallen down from the start.
// Thing "hole": glass that somebody broke. Nobody can stand there while it is open, v = for how many seconds.
// Thing "no": somebody says that a tile is fake. True or not. v = for how many seconds, owner = who says so.
export const TILE = 2.1, ACROSS = 5;
/** Everybody waits behind y = 0. Row 0 is the first one that can be fake. */
export const rowAt = (y: number) => Math.floor(-y / TILE), colAt = (x: number) => Math.floor(x / TILE + ACROSS / 2);
export const middle = (row: number, col: number) => ({ x: (col - (ACROSS - 1) / 2) * TILE, y: -(row + 0.5) * TILE });
/** Every fifth row is safe for everybody, to catch your breath. */
export const safeRow = (row: number, rows: number) => row < 0 || row >= rows || row % 5 === 4;

const mix = (a: number) => { a = Math.imul(a ^ (a >>> 15), 0x2c1b3c6d); a = Math.imul(a ^ (a >>> 12), 0x297a2d39); return (a ^ (a >>> 15)) >>> 0; };
/** In the second half of the bridge every tile is fake for another number of people. Counting does not help there, only the others do. */
export const wild = (row: number, rows: number) => row >= Math.ceil(rows / 10) * 5 && !safeRow(row, rows);
/** For which numbers (1 to `of`) this tile is fake. The same number of people for every tile, so you can count who is missing. Except where it is wild. */
export function fakes(seed: number, row: number, col: number, of: number, many: number, odd = false): number[] {
  const all = Array.from({ length: of }, (_, i) => i + 1);
  // Everybody can always go on: one tile of a row is never fake for the same people as the one next to it.
  for (let i = of - 1, h = mix(seed * 7919 + row * 131 + 17); i > 0; i--) { h = mix(h + i); const j = h % (i + 1); [all[i], all[j]] = [all[j], all[i]]; }
  let from = col * many, count = Math.min(many, of);
  if (odd) {
    // From nobody to one more than usual, and never the same person on two tiles next to each other.
    let before = 0; from = 0;
    for (let c = 0; c <= col; c++) { from += before; count = Math.min(of - before, mix(seed * 31 + row * 977 + c * 57) % (many + 2)); if (c < col) before = count; }
  }
  return Array.from({ length: count }, (_, i) => all[(from + i) % of]);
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

/** Fake tiles that only the others can see, on a bridge that breaks down behind you. */
export class Tiles extends Mini {
  private get T() { return this.sim.content.tiles.main; }
  get limit() { return this.T.time; }
  private rows = 30;
  private many = 2;
  private done = 0;
  private first = 0;
  private back = new Map<string, number>();
  private people = 1;
  private size!: Thing;

  begin(): void {
    const n = this.sim.all().length;
    this.people = Math.max(2, n);
    this.many = Math.max(1, Math.round(n * this.T.fake));
    this.rows = Math.round(this.T.rows / 5) * 5;
    this.s.r = (ACROSS * TILE) / 2;
    // A bridge that everybody can cross, without a corner where you are stuck.
    for (let i = 0; i < 40; i++) {
      this.s.beat = 1 + Math.floor(this.rng() * 250);
      if (Array.from({ length: this.people }, (_, k) => k + 1).every((tag) => { for (let r = -1; r < this.rows - 1; r += 5) if (!this.way({ tag }, r, 2)) return false; return true; })) break;
    }
    this.size = this.sim.add("size", { n: this.rows, v: this.many, a: this.people, r: 0 });
  }
  override spot(n: number) { return { x: ((n % 6) - 2.5) * 1.5, y: 1 + Math.floor(n / 6) * 1.4, aim: -Math.PI / 2 }; }
  override ready(): void { this.sim.all().forEach(([, p], i) => { p.tag = i + 1; }); }
  // Not while somebody is falling, and not when the first one is almost there.
  override fair(): boolean { return this.sim.all().every(([, p]) => p.meter < this.rows * 0.7); }
  override movable(p: Player): boolean { return p.z >= 0 && !p.hold; }
  private fake(p: Pick<Player, "tag">, row: number, col: number): boolean { return !safeRow(row, this.rows) && fakes(this.s.beat, row, col, this.people, this.many, wild(row, this.rows)).includes(p.tag); }
  /** The next tile on the shortest way to a safe row, or null when there is none. Sideways in a safe row is free. */
  private way(p: Pick<Player, "tag">, row: number, col: number, avoid?: (row: number, col: number) => boolean): [number, number] | null {
    const from = new Map<number, number>(), key = (r: number, c: number) => (r + 2) * ACROSS + c, start = key(row, col), queue: [number, number][] = [[row, col]];
    if (safeRow(row, this.rows)) for (let d = 1; d < ACROSS; d++) for (const c of [col - d, col + d]) if (c >= 0 && c < ACROSS) { from.set(key(row, c), start); queue.push([row, c]); }
    from.set(start, start);
    for (let i = 0; i < queue.length; i++) {
      const [r, c] = queue[i];
      if (r > row && safeRow(r, this.rows)) { let k = key(r, c); while (from.get(k) !== start) k = from.get(k)!; return [Math.floor(k / ACROSS) - 2, k % ACROSS]; }
      for (const [a, b] of [[r + 1, c], [r, c - 1], [r, c + 1], [r - 1, c]]) {
        if (a < row - 1 || a < -1 || b < 0 || b >= ACROSS || from.has(key(a, b)) || this.fake(p, a, b) || avoid?.(a, b)) continue;
        from.set(key(a, b), key(r, c)); queue.push([a, b]);
      }
    }
    return null;
  }
  private at(kind: string, row: number, col: number): [string, Thing] | undefined {
    const m = middle(row, col);
    for (const e of this.kind(kind)) if (Math.abs(e[1].x - m.x) + Math.abs(e[1].y - m.y) < 0.1) return e;
    return undefined;
  }
  /** The tile that somebody looks at. */
  private ahead(p: Player): [number, number] { return [rowAt(p.y + Math.sin(p.aim) * TILE), colAt(p.x + Math.cos(p.aim) * TILE)]; }
  private warn(id: string, row: number, col: number): boolean {
    if (safeRow(row, this.rows) || row < this.size.r || col < 0 || col >= ACROSS) return false;
    const m = middle(row, col), old = this.at("no", row, col);
    if (old) this.sim.remove(old[1]);
    this.sim.add("no", { x: m.x, y: m.y, v: this.T.warn, owner: id });
    this.sim.do("no", id, m.x, m.y);
    return true;
  }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (p.stun > 0 || p.z < 0 || p.hold) return;
    if (pressed.b && p.barrierCd <= 0 && this.warn(id, ...this.ahead(p))) p.barrierCd = this.T.warnPause;
    if (!pressed.a || p.dashCd > 0) return;
    p.dashCd = this.T.pushPause;
    this.sim.do("push", id, p.x, p.y, p.aim);
    for (const [o, q] of this.sim.up()) {
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy);
      if (o === id || q.z < 0 || q.shield > 0 || q.hold || d > this.T.reach || (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / (d || 1) < 0.1) continue;
      this.sim.shove(q, dx, dy, this.T.push); q.stun = 0.25;
      this.sim.emit({ k: "hit", id: o, x: q.x, y: q.y, a: Math.atan2(dy, dx), power: 1.4 });
    }
  }

  step(dt: number): void {
    const S = this.sim, now = this.s.timer, size = this.size, was = Math.floor(size.r);
    for (const [, t] of this.s.things) if ((t.kind === "hole" || t.kind === "no") && (t.v -= dt) <= 0) S.remove(t);
    // The bridge falls down behind everybody, faster all the time. The last safe row stays.
    if (now > this.T.breakAfter) size.r = Math.min(this.rows - 1, size.r + (this.T.breakSpeed + (now - this.T.breakAfter) * this.T.breakFaster) * dt);
    if (Math.floor(size.r) > was) S.do("break", "", 0, middle(was, 2).y, 0, was);
    for (const [id, p] of S.up()) {
      p.barrierCd = Math.max(0, p.barrierCd - dt);
      const row = rowAt(p.y), col = colAt(p.x);
      if (p.z < 0) {
        // Back to the last safe row, after a moment. Or to the first one that is still there, so that nobody stays far behind.
        const wait = (this.back.get(id) ?? 0) - dt; this.back.set(id, wait);
        if (wait > 0) continue;
        const own = Math.floor((p.meter + 1) / 5) * 5 - 1, there = size.r > 0 ? Math.floor((size.r + 6.6) / 5) * 5 - 1 : -1, to = Math.min(this.rows - 1, Math.max(own, there)), at = to < 0 ? { x: 0, y: 1.2 } : middle(to, 2);
        Object.assign(p, { x: at.x + (this.rng() - 0.5) * 7, y: at.y, z: 0, vz: 0, vx: 0, vy: 0, mx: 0, my: 0, aim: -Math.PI / 2, shield: 0.8, stun: 0 });
        S.emit({ k: "back", id, x: p.x, y: p.y });
        continue;
      }
      if (p.hold) { p.y = Math.min(p.y, -this.rows * TILE - 0.4); continue; }
      const gone = row >= 0 && row < Math.floor(size.r), open = !gone && row >= 0 && this.sure(p, row, col) ? this.at("hole", row, col) : undefined;
      if (gone || open || (this.fake(p, row, col) && this.sure(p, row, col))) {
        p.z = -0.05; p.vz = 0; p.falls++; this.back.set(id, this.T.fall);
        const m = middle(row, col);
        if (gone || open) S.do("drop", id, p.x, p.y);
        else { S.add("hole", { x: m.x, y: m.y, v: this.T.open, r: TILE / 2 }); S.do("fall", id, m.x, m.y); }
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
  private sure(p: Player, row: number, col: number): boolean { const m = middle(row, col); return Math.abs(p.x - m.x) < TILE * 0.37 && Math.abs(p.y - m.y) < TILE * 0.37; }
  override over(): boolean { const n = this.sim.all().length; return this.done > 0 && (this.done >= Math.max(1, n - 1) || this.s.timer > this.first + this.T.after); }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  /** Computer players shout too. Most of the time it is true. */
  private shout(id: string, p: Player, b: Brain): boolean {
    if (p.barrierCd > 0 || this.rng() > 0.03) return false;
    for (const [o, q] of this.sim.up()) {
      const row = rowAt(q.y) + 1;
      if (o === id || q.bot || q.z < 0 || q.hold || !wild(row, this.rows) || Math.abs(q.y - p.y) > TILE * 3) continue;
      const here = colAt(q.x), lie = this.rng() < this.T.lies, all = [here, here - 1, here + 1].filter((c) => c >= 0 && c < ACROSS && this.fake(q, row, c) !== lie && !this.at("no", row, c));
      if (all.length && this.warn(id, row, all[0])) { p.barrierCd = this.T.warnPause * 1.5; b.wait = Math.max(b.wait, this.s.timer + 0.4); return true; }
    }
    return false;
  }
  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (p.z < 0) return;
    if (p.hold) { b.mx = (this.rng() - 0.5) * 0.5; return; }
    const row = rowAt(p.y), here = Math.max(0, Math.min(ACROSS - 1, colAt(p.x))), key = `${row}:${here}`, hurry = this.size.r > row - 2, odd = wild(row + 1, this.rows);
    this.shout(id, p, b);
    if (!b.goal || ((b.goal !== key || (b.gx === row && b.gy === here)) && (row < 0 || this.sure(p, row, here))) || this.s.timer > b.wait + 2.5) {
      // Look around, and count. Somebody who says no is believed, now and then. Where counting does not help it is a guess more often.
      b.goal = key;
      const way = this.way(p, row, here, (r, c) => !!this.at("hole", r, c) || (r > row && this.at("no", r, c)?.[1].owner !== undefined && this.at("no", r, c)![1].owner !== id && this.rng() < 0.4)) ?? this.way(p, row, here) ?? [row + 1, here];
      const right = this.rng() < (odd ? 0.72 : 0.86) + skill * 0.12;
      [b.gx, b.gy] = right ? way : [row + 1, here];
      b.wait = this.s.timer + (safeRow(b.gx, this.rows) ? 0 : this.T.think * (1.35 - skill * 0.45) * (0.5 + this.rng()) * (hurry ? 0.4 : odd ? 1.3 : 1));
    }
    const near = this.sim.up().find(([o, q]) => o !== id && q.z >= 0 && !q.hold && Math.hypot(q.x - p.x, q.y - p.y) < this.T.reach * 0.8);
    if (near && this.rng() < 0.1 * skill && p.dashCd <= 0) { b.mx = near[1].x - p.x; b.my = near[1].y - p.y; b.a = true; return; }
    // Fingers are late, so look at where you will be.
    const mine = middle(row, here), to = middle(b.gx, b.gy), px = p.x + p.mx * 0.22 + p.vx * 0.15, py = p.y + p.my * 0.22 + p.vy * 0.15;
    if (this.s.timer < b.wait) { b.mx = (mine.x - px) * 0.6; b.my = row < 0 ? 0 : (mine.y - py) * 0.6; return; }
    // Straight over the edge, not over a corner.
    const dx = to.x - px, dy = to.y - py, side = b.gx === row, calm = safeRow(b.gx, this.rows) ? 1 : 0.55 + skill * 0.2;
    b.mx = Math.max(-calm, Math.min(calm, dx * 1.3)); b.my = side ? Math.max(-1, Math.min(1, (mine.y - py) * 1.5)) : Math.abs(dx) > 0.7 ? Math.max(-1, Math.min(1, ((row < 0 ? py : mine.y) - py) * 1.5)) : Math.sign(dy) * calm;
  }
}

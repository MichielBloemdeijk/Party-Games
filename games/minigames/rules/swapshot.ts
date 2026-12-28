import { TILES, tileAt } from "../../../core/shared/hex.ts";
import { go, stayIn, type Brain } from "../bots.ts";
import { stick, walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// The floor is made of hexagons, and state.r says how many of them there are.
// state.beat = TRADE when everybody is about to change places, and state.clock = seconds until that happens, or until the next warning.
// Player: tag = FALLING over a hole, meter = seconds left of that, dashCd = seconds until the next shot, hold = who you are about to change places with.
// In the finale only the stones in the middle are left, and two hearts at most.
// Thing "tile": a tile that is not whole anymore. n = its number in TILES, over 255 goes into v, a = CRACKED or GONE, r = seconds from crack to drop, z = fraction left.
// Whoever swaps out of the air at the very last moment makes everybody stand still for a moment (pace 0), so that everybody sees it.
// SAFE = just swapped by somebody else, and meter is how long nobody can do that again.
export const FALLING = 1, SAFE = 2;
export const CRACKED = 1, GONE = 2;
export const TRADE = 1;
/** The longest you can hang in the air, in seconds. Only for the picture. */
export const LONGEST = 2;
/** Which tiles belong to a floor of this size. */
export const inFloor = (i: number, r: number) => i >= 0 && Math.hypot(TILES[i].x, TILES[i].y) < r - 0.4;
export const numberOf = (t: Thing) => t.n + t.v * 256;

export const swapshotMoves: Moves = {
  step(p, cmd, G, dt) {
    if (!p.alive || p.tag !== FALLING) return walk(p, cmd, G, dt);
    // In the air you can only turn around, and shoot.
    p.dashCd = Math.max(0, p.dashCd - dt);
    if (G.frozen) return;
    const s = stick(cmd);
    if (s.far > 0.1) p.aim = Math.atan2(s.y, s.x);
    if (p.pace <= 0) return;
    p.meter = Math.max(0, p.meter - dt);
    p.z = -1.3 * (1 - Math.min(1, p.meter / LONGEST)) ** 2;
    p.mx = p.my = p.vx = p.vy = 0;
  },
  ground: (s) => ({ r: s.r, edge: "open" }),
};

/** Somebody with fewer hearts than the others gets more help with aiming. */
export function helpFor(p: Player, all: Iterable<[string, Player]>, help: number): number {
  let most = 0; for (const [, q] of all) if (q.inGame) most = Math.max(most, q.lives);
  return help * (1 + 0.4 * Math.min(3, Math.max(0, most - p.lives)));
}
/** Seconds between two shots: with many people everybody shoots less. */
export function pauseOf(all: Iterable<[string, Player]>, pause: number, more: number): number { let n = 0; for (const [, q] of all) if (q.alive) n++; return pause * (1 + more * Math.max(0, n - 4)); }

/** Whoever a shot in this direction hits. It helps you aim a little, and flies past people in the air. */
export function targetOf(id: string, p: { x: number; y: number; aim: number }, all: Iterable<[string, Player]>, range: number, help: number, radius: number): [string, Player] | undefined {
  let best: [string, Player] | undefined, least = Infinity;
  for (const [o, q] of all) {
    if (o === id || !q.alive || !q.inGame || q.tag === FALLING || q.tag === SAFE || q.shield > 0) continue;
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01, turn = Math.atan2(dy, dx) - p.aim, off = Math.abs(Math.atan2(Math.sin(turn), Math.cos(turn)));
    if (d > range || off > help + (radius * 0.8) / d) continue;
    const v = off * 8 + d * 0.25;
    if (v < least) { least = v; best = [o, q]; }
  }
  return best;
}

/** Your gun swaps places with whoever you hit, and the tile they land on cracks. Now and then the crystal swaps everybody at once. */
export class SwapShot extends Mini {
  private get W() { return this.sim.content.swapshot.main; }
  /** The screen asks this without a round, and then it gets the start of the finale: that is what the clock counts down to. */
  get limit() { return "up" in this.sim ? this.W.time + 6 : Math.min(this.W.finaleAt, this.W.time + 6); }
  private whole = new Set<number>();
  private broken = new Map<number, { t: Thing; left: number }>();
  private wear = new Map<number, number>();
  private all = 1;
  private fresh = 0;
  /** Seconds since the finale began, or -1. */
  private finale = -1;
  private hurry = false;
  /** Seconds that everybody still stands still, and when that was for the last time. */
  private hush = 0; private hushed = -99;
  /** Who swapped somebody into the air, and how often this fall was passed on already. */
  private passed = new Map<string, { by: string; at: number; times: number }>();

  begin(): void {
    this.s.r = this.sim.fit(this.W.arena);
    TILES.forEach((_, i) => { if (inFloor(i, this.s.r)) this.whole.add(i); });
    this.all = this.whole.size;
    this.s.beat = 0; this.s.clock = this.W.firstTrade;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4, t = TILES[tileAt(Math.cos(a) * this.s.r * 0.66, Math.sin(a) * this.s.r * 0.66)]; return { x: t.x, y: t.y }; }
  override ready(): void { this.sim.giveLives(4, 3, 3); }
  /** On a whole tile, far from everybody. */
  override comeback() {
    let best = { x: 0, y: 0 }, most = -1;
    for (const i of this.whole) { if (this.finale >= 0 && TILES[i].ring > this.core) continue; const t = TILES[i], free = Math.min(6, ...this.sim.up().map(([, p]) => Math.hypot(p.x - t.x, p.y - t.y))) + this.rng(); if (free > most) { most = free; best = t; } }
    return { x: best.x, y: best.y };
  }
  /** Nobody gets away from a fall by changing places. */
  override movable(p: Player): boolean { return p.tag !== FALLING; }
  override moved(id: string): void { this.passed.delete(id); }
  private solid(i: number): boolean { return this.whole.has(i) || this.broken.get(i)?.t.a === CRACKED; }
  private crack(i: number, left: number): void {
    if (!this.whole.delete(i)) return;
    const t = TILES[i];
    this.broken.set(i, { t: this.sim.add("tile", { x: t.x, y: t.y, n: i % 256, v: Math.floor(i / 256), a: CRACKED, r: left, z: 1 }), left });
    this.sim.do("crack", "", t.x, t.y);
  }

  target(id: string, p: Player): [string, Player] | undefined { return targetOf(id, p, this.sim.up(), this.W.range, helpFor(p, this.s.players, this.W.help), this.sim.radius); }
  override act(id: string, p: Player, cmd: Command, pressed: { a: boolean; b: boolean }): void {
    // In the air you can keep the trigger down and steer onto a target, even during a rescue freeze.
    const up = p.tag === FALLING;
    if (!(up ? cmd.a : pressed.a) || p.dashCd > 0 || this.hush > 0 || this.won) return;
    const S = this.sim, W = this.W, hit = this.target(id, p), close = up && p.meter < W.close;
    if (up && !hit && !pressed.a) return;
    p.dashCd = up ? W.pauseAir : pauseOf(this.s.players, W.pause, W.pauseMore);
    if (!hit) { S.do("shot", id, p.x, p.y, p.aim, W.range); return; }
    const [o, q] = hit, a = Math.atan2(q.y - p.y, q.x - p.x);
    p.aim = a;
    S.do("shot", id, p.x, p.y, a, Math.hypot(q.x - p.x, q.y - p.y));
    [p.x, q.x] = [q.x, p.x]; [p.y, q.y] = [q.y, p.y];
    p.vx = p.vy = q.vx = q.vy = p.mx = p.my = q.mx = q.my = 0;
    if (up) {
      // They get a little more time than you had left, but less and less, so that it always ends.
      const times = (this.passed.get(id)?.times ?? 0) + 1;
      q.tag = FALLING; q.meter = Math.max(p.meter, W.fall * W.again ** times); q.dashCd = Math.min(q.dashCd, 0.15);
      this.passed.set(o, { by: id, at: this.s.timer, times }); this.passed.delete(id);
      p.tag = 0; p.meter = 0; p.z = 0;
    } else {
      if (!this.passed.has(o)) this.passed.set(o, { by: id, at: this.s.timer, times: 0 });
      // The place you leave behind is not a good one.
      this.crack(tileAt(q.x, q.y), this.finale >= 0 ? W.crackLast : W.crackShot);
      q.tag = SAFE; q.meter = W.safe;
    }
    S.do("swap", o, p.x, p.y, a, close ? 2 : up ? 1 : 0);
    if (!close || this.s.timer - this.hushed < W.hushRest) return;
    this.hush = W.hush; this.hushed = this.s.timer;
    for (const [, v] of S.up()) { v.pace = 0; v.mx = v.my = v.vx = v.vy = 0; }
    S.do("save", id, p.x, p.y, 0, W.hush); S.do("saved", o, q.x, q.y);
  }

  /** Everybody gets somebody to change places with, and sees who. So run to the worst tile you can find. */
  private trade(dt: number): void {
    const S = this.sim, W = this.W, s = this.s;
    if ((s.clock -= dt) > 0) {
      if (s.beat === TRADE) for (const [, p] of S.up()) if (p.hold && !s.players.get(p.hold)?.alive) p.hold = "";
      return;
    }
    if (s.beat !== TRADE) {
      const all = S.up().filter(([, p]) => p.shield <= 0 && p.tag !== FALLING).map((v) => ({ v, luck: this.rng() })).sort((a, b) => a.luck - b.luck).map((o) => o.v);
      s.clock = W.trade;
      if (all.length < 2) return;
      s.beat = TRADE; s.clock = W.tradeWarn;
      for (let i = 0; i + 1 < all.length; i += 2) { all[i][1].hold = all[i + 1][0]; all[i + 1][1].hold = all[i][0]; }
      S.do("deal", "", 0, 0);
      return;
    }
    s.beat = 0; s.clock = W.trade * (1 - 0.35 * Math.min(1, s.timer / W.time));
    for (const [id, p] of S.up()) {
      const o = p.hold, q = s.players.get(o);
      p.hold = "";
      if (!o || !q?.alive || q.hold !== id) continue;
      q.hold = "";
      if (p.tag === FALLING || q.tag === FALLING) continue;
      [p.x, q.x] = [q.x, p.x]; [p.y, q.y] = [q.y, p.y];
      p.vx = p.vy = q.vx = q.vy = p.mx = p.my = q.mx = q.my = 0;
      p.tag = q.tag = SAFE; p.meter = q.meter = W.safe;
      this.passed.set(id, { by: o, at: s.timer, times: 0 }); this.passed.set(o, { by: id, at: s.timer, times: 0 });
      S.do("trade", id, p.x, p.y); S.do("trade", o, q.x, q.y);
    }
    S.do("traded", "", 0, 0);
  }

  step(dt: number): void {
    const S = this.sim, W = this.W, now = this.s.timer, late = Math.min(1, now / W.time);
    if (this.won) { for (const [, p] of S.up()) p.pace = 1; for (const [, p] of S.up()) if (!this.solid(tileAt(p.x, p.y))) { const t = this.nearest(p); p.x = t.x; p.y = t.y; p.vx = p.vy = 0; } return; }
    if (this.hush > 0) { if ((this.hush -= dt) <= 0) for (const [, p] of S.up()) p.pace = 1; return; }
    if (this.finale < 0) this.trade(dt);
    if (this.finale >= 0) this.finale += dt; else if (this.ripe()) this.middle();
    // Tiles don't like being stood on.
    for (const [id, p] of S.up()) {
      const i = tileAt(p.x, p.y);
      if (p.tag === SAFE && (p.meter = Math.max(0, p.meter - dt)) <= 0) p.tag = 0;
      if (p.tag === FALLING) {
        if (p.meter > 0) continue;
        // Two at once would leave nobody to win.
        if (S.lastOnes()) break;
        const by = this.passed.get(id), who = by?.by ?? "", w = this.s.players.get(who);
        if (w) w.score++;
        this.passed.delete(id);
        // Nobody wins before the finale: whoever falls when only two are left gets to stand there too.
        if (this.finale < 0 && p.lives === 1 && S.left().length === 2) { p.lives = 2; this.hurry = true; }
        S.out(id, who, "down", p.aim); p.z = 0;
        continue;
      }
      if (this.whole.has(i)) {
        const worn = (this.wear.get(i) ?? 0) + dt; this.wear.set(i, worn);
        if (worn > (this.finale >= 0 ? W.standLast : W.stand * (1 - late * 0.55))) this.crack(i, this.finale >= 0 ? W.crackLast : W.crack);
      }
      const last = this.passed.get(id);
      if (this.solid(i)) { if (last && now - last.at > 2.5) this.passed.delete(id); continue; }
      if (p.shield > 0) { const at = this.nearest(p); p.x = at.x; p.y = at.y; continue; }
      // Whoever is just over the edge does not fall yet.
      const near = this.nearest(p);
      if (Math.hypot(near.x - p.x, near.y - p.y) < 1.22) continue;
      p.tag = FALLING; p.meter = W.fall; p.dashCd = Math.min(p.dashCd, 0.1);
      S.do("fall", id, p.x, p.y);
    }
    for (const b of this.broken.values()) if (b.t.a === CRACKED) {
      b.left -= dt;
      // The cracks race to the rim at the actual speed of this stone, including pauses.
      b.t.z = Math.max(0, Math.ceil(24 * b.left / b.t.r) / 24);
      if (b.left <= 0) { b.t.a = GONE; S.do("drop", "", b.t.x, b.t.y); }
    }
    if (this.finale >= 0) {
      // Everything outside of the middle goes, ring by ring. After that the middle itself, one stone at a time.
      const edge = this.rings - (this.finale - 0.5) / W.wave;
      for (const i of [...this.whole]) if (TILES[i].ring > this.core && TILES[i].ring >= edge) this.crack(i, 0.35 + this.rng() * 0.3);
      if (this.finale > W.lastCalm && (this.fresh -= dt) <= 0 && this.whole.size) { this.fresh = W.lastEvery; const list = [...this.whole].map((i) => ({ i, v: TILES[i].ring + this.rng() })).sort((x, y) => y.v - x.v); this.crack(list[0].i, W.crack * 1.2); }
      return;
    }
    // The floor goes by itself too, from the outside.
    this.fresh -= dt;
    const should = this.all * (1 - (1 - W.least) * Math.max(0, (now - 6) / (W.finaleAt - 6)) ** 1.2);
    if (this.whole.size > should && this.fresh <= 0 && this.whole.size > 1) {
      this.fresh = 0.12;
      const list = [...this.whole], pick = list.map((i) => ({ i, v: Math.hypot(TILES[i].x, TILES[i].y) / this.s.r + this.rng() * 0.8 })).sort((x, y) => y.v - x.v)[0];
      this.crack(pick.i, W.crack * 1.4);
    }
  }
  private rings = 0;
  private ripe(): boolean {
    const n = this.sim.all().length, left = this.sim.left().length, W = this.W;
    return this.hurry || this.s.timer >= Math.min(W.finaleAt, this.limit * 0.62) || (left <= Math.min(3, n - 1) && this.s.timer > Math.min(W.finaleFrom, this.limit * 0.4));
  }
  /** How many rings are left around the stone in the middle. */
  private core = 1;
  /** The stones in the middle rise again, the crystals bring everybody there, and all other stones fall. */
  private middle(): void {
    const S = this.sim, up = S.up(), left = S.left();
    this.finale = 0; this.fresh = 0; this.core = left.length > 2 ? 2 : 1; this.rings = Math.max(2, ...[...this.whole].map((i) => TILES[i].ring));
    const spots: number[] = [];
    TILES.forEach((t, i) => { if (t.ring > this.core) return; const b = this.broken.get(i); if (b) { S.remove(b.t); this.broken.delete(i); } this.whole.add(i); this.wear.set(i, 0); if (t.ring === this.core) spots.push(i); });
    spots.sort((a, b) => Math.atan2(TILES[a].y, TILES[a].x) - Math.atan2(TILES[b].y, TILES[b].x));
    for (const [, p] of left) p.lives = Math.min(2, p.lives);
    S.do("last", "", 0, 0);
    up.map(([id, p]) => ({ id, p, a: Math.atan2(p.y, p.x) })).sort((a, b) => a.a - b.a).forEach(({ id, p }, k) => {
      const t = TILES[spots[Math.floor((k * spots.length) / up.length)]];
      S.do("call", id, p.x, p.y);
      p.x = t.x * 0.85; p.y = t.y * 0.85; p.stun = 0.45; p.z = p.vx = p.vy = p.mx = p.my = p.tag = p.meter = 0; p.hold = ""; p.aim = Math.atan2(-t.y, -t.x); p.dashCd = Math.max(p.dashCd, this.W.lastRun); this.passed.delete(id);
    });
    // No more trades: from here it is only you and them.
    this.s.beat = 0; this.s.clock = 99;
  }
  /** The round is decided, but it runs on for a moment. Nothing may happen to the winner anymore. */
  private won = false;
  override over(): boolean {
    if (!super.over()) return false;
    this.won = true;
    // Nobody wins in the air: whoever is left stands on a stone again.
    for (const [, p] of this.sim.left()) if (!p.alive || p.tag === FALLING || !this.solid(tileAt(p.x, p.y))) { const t = this.nearest(p); Object.assign(p, { alive: true, x: t.x, y: t.y, z: 0, pace: 1, vx: 0, vy: 0, mx: 0, my: 0, stun: 0, tag: 0, meter: 0 }); }
    return true;
  }
  private nearest(p: { x: number; y: number }): { x: number; y: number } {
    let best = { x: 0, y: 0 }, least = Infinity;
    const here = tileAt(p.x, p.y), close = here >= 0 ? TILES[here].neighbors.filter((i) => this.solid(i)) : [];
    for (const i of close.length ? close : [...this.whole]) { const t = TILES[i], d = Math.hypot(t.x - p.x, t.y - p.y); if (d < least) { least = d; best = t; } }
    return best;
  }

  /** The boo of a ghost cracks the tile below it. */
  override haunt(id: string, p: Player): void { this.sim.boo(id, p); const i = tileAt(p.x, p.y); if (i >= 0) this.crack(i, this.W.crack); }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const S = this.sim, foes = S.up().filter(([o, q]) => o !== id && q.tag !== FALLING && q.tag !== SAFE && q.shield <= 0).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).filter((o) => o.d < this.W.range).sort((x, y) => x.d - y.d);
    const shoot = (q: Player) => { const off = (this.rng() - 0.5) * (1.1 - skill * 0.6) * 0.75, a = Math.atan2(q.y - p.y, q.x - p.x) + off; b.mx = Math.cos(a) * 0.3; b.my = Math.sin(a) * 0.3; b.a = true; };
    if (p.tag === FALLING) { if (foes.length && p.dashCd <= 0.1 && this.rng() < 0.6 + skill * 0.25) shoot(foes[Math.floor(this.rng() * Math.min(3, foes.length))].q); return; }
    const here = tileAt(p.x, p.y), safe = this.whole.has(here), wear = (this.wear.get(here) ?? 0) / this.W.stand;
    // About to change places: stand on something bad, and wait for it.
    if (p.hold && this.s.clock < 1.1 && here >= 0) {
      if (!safe) return;
      const bad = this.rng() < skill ? TILES[here].neighbors.find((i) => this.broken.get(i)?.t.a === CRACKED && this.broken.get(i)!.left > this.s.clock + 0.15) : undefined;
      if (bad !== undefined) { b.goal = "go"; b.gx = TILES[bad].x; b.gy = TILES[bad].y; go(b, p, b.gx, b.gy); return; }
    }
    // In the finale only the middle counts.
    const inside = (i: number) => this.finale < 0 || TILES[i].ring <= this.core;
    if (this.finale >= 0) { const to = tileAt(b.gx, b.gy); if (to < 0 || !inside(to) || !this.solid(to)) { b.goal = ""; b.gx = p.x; b.gy = p.y; } }
    // On a bad tile: swap with somebody on a better one, or run.
    if (p.dashCd <= 0 && foes.length && this.rng() < (safe ? 0.015 : 0.12 + skill * 0.25)) { const good = foes.find((o) => this.whole.has(tileAt(o.q.x, o.q.y))); if (good) return shoot(good.q); }
    if (here < 0 || !safe || wear > (this.finale >= 0 ? 0.75 : 0.3) + this.rng() * 0.3 || b.goal === "") {
      let best = -99, to = here;
      // Only over tiles that are next to this one, and not into a corner.
      for (const i of here < 0 ? this.whole : TILES[here].neighbors) {
        if (!this.whole.has(i) || !inside(i) || this.rng() > 0.8 + skill * 0.15) continue;
        const t = TILES[i], v = t.neighbors.filter((k) => this.whole.has(k)).length * 0.7 - Math.hypot(t.x - p.x, t.y - p.y) * 0.6 - ((this.wear.get(i) ?? 0) / this.W.stand) * 2 - S.up().filter(([o, q]) => o !== id && Math.hypot(q.x - t.x, q.y - t.y) < 1).length * 1.5 + this.rng();
        if (v > best) { best = v; to = i; }
      }
      if (to >= 0) { b.goal = "go"; b.gx = TILES[to].x; b.gy = TILES[to].y; }
    }
    if (Math.hypot(b.gx - p.x, b.gy - p.y) > 0.25) go(b, p, b.gx, b.gy, this.finale >= 0 ? 0.7 : 1);
    if (this.finale >= 0) stayIn(b, p, this.core * 1.9 + 0.8, 1);
    // Whoever looks where they walk does not step into a hole.
    const next = tileAt(p.x + b.mx * 1.1, p.y + b.my * 1.1);
    if (here >= 0 && this.solid(here) && !this.solid(next) && this.rng() < 0.5 + skill * 0.5) { const t = TILES[here]; go(b, p, t.x, t.y, Math.min(0.6, Math.hypot(t.x - p.x, t.y - p.y))); }
  }
}

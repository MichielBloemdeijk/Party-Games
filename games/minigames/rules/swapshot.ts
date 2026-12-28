import { TILES, tileAt } from "../../../core/shared/hex.ts";
import { go, type Brain } from "../bots.ts";
import { stick, walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// The floor is made of hexagons, and state.r says how many of them there are.
// state.beat = TRADE when everybody is about to change places, and state.clock = seconds until that happens, or until the next warning.
// Player: tag = FALLING over a hole, meter = seconds left of that, dashCd = seconds until the next shot, hold = who you are about to change places with.
// Thing "tile": a tile that is not whole anymore. n = its number in TILES, over 255 goes into v, a = CRACKED or GONE.
export const FALLING = 1;
export const CRACKED = 1, GONE = 2;
export const TRADE = 1;
/** The longest you can hang in the air, in seconds. Only for the picture. */
export const LONGEST = 1.7;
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
    p.meter = Math.max(0, p.meter - dt);
    p.z = -1.3 * (1 - Math.min(1, p.meter / LONGEST)) ** 2;
    p.mx = p.my = p.vx = p.vy = 0;
  },
  ground: (s) => ({ r: s.r, edge: "open" }),
};

/** Whoever a shot in this direction hits. It helps you aim a little, and flies past people in the air. */
export function targetOf(id: string, p: { x: number; y: number; aim: number }, all: Iterable<[string, Player]>, range: number, help: number, radius: number): [string, Player] | undefined {
  let best: [string, Player] | undefined, least = Infinity;
  for (const [o, q] of all) {
    if (o === id || !q.alive || !q.inGame || q.tag === FALLING || q.shield > 0) continue;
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
  get limit() { return this.W.time + 6; }
  private whole = new Set<number>();
  private broken = new Map<number, { t: Thing; left: number }>();
  private wear = new Map<number, number>();
  private all = 1;
  private fresh = 0;
  /** Who swapped somebody into the air, and how often this fall was passed on already. */
  private passed = new Map<string, { by: string; at: number; times: number }>();

  begin(): void {
    this.s.r = this.sim.fit(this.W.arena);
    TILES.forEach((_, i) => { if (inFloor(i, this.s.r)) this.whole.add(i); });
    this.all = this.whole.size;
    this.s.beat = 0; this.s.clock = this.W.trade;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4, t = TILES[tileAt(Math.cos(a) * this.s.r * 0.66, Math.sin(a) * this.s.r * 0.66)]; return { x: t.x, y: t.y }; }
  override ready(): void { this.sim.giveLives(7, 6, 6); }
  /** On a whole tile, far from everybody. */
  override comeback() {
    let best = { x: 0, y: 0 }, most = -1;
    for (const i of this.whole) { const t = TILES[i], free = Math.min(6, ...this.sim.up().map(([, p]) => Math.hypot(p.x - t.x, p.y - t.y))) + this.rng(); if (free > most) { most = free; best = t; } }
    return { x: best.x, y: best.y };
  }
  /** Nobody gets away from a fall by changing places. */
  override movable(p: Player): boolean { return p.tag !== FALLING; }
  override moved(id: string): void { this.passed.delete(id); }
  private solid(i: number): boolean { return this.whole.has(i) || this.broken.get(i)?.t.a === CRACKED; }
  private crack(i: number, left: number): void {
    if (!this.whole.delete(i)) return;
    const t = TILES[i];
    this.broken.set(i, { t: this.sim.add("tile", { x: t.x, y: t.y, n: i % 256, v: Math.floor(i / 256), a: CRACKED, r: 1 }), left });
    this.sim.do("crack", "", t.x, t.y);
  }

  target(id: string, p: Player): [string, Player] | undefined { return targetOf(id, p, this.sim.up(), this.W.range, this.W.help, this.sim.radius); }
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.a || p.dashCd > 0) return;
    const S = this.sim, W = this.W, hit = this.target(id, p), up = p.tag === FALLING;
    p.dashCd = up ? W.pauseAir : W.pause;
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
      S.say(p.x, p.y, "Phew!", true, id);
    } else {
      if (!this.passed.has(o)) this.passed.set(o, { by: id, at: this.s.timer, times: 0 });
      // The place you leave behind is not a good one.
      this.crack(tileAt(q.x, q.y), W.crackShot);
    }
    S.do("swap", o, p.x, p.y, a, up ? 1 : 0);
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
      this.passed.set(id, { by: o, at: s.timer, times: 0 }); this.passed.set(o, { by: id, at: s.timer, times: 0 });
      S.do("trade", id, p.x, p.y); S.do("trade", o, q.x, q.y);
    }
    S.do("traded", "", 0, 0);
  }

  step(dt: number): void {
    const S = this.sim, W = this.W, now = this.s.timer, late = Math.min(1, now / W.time);
    this.trade(dt);
    // Tiles don't like being stood on.
    for (const [id, p] of S.up()) {
      const i = tileAt(p.x, p.y);
      if (p.tag === FALLING) {
        if (p.meter > 0) continue;
        const by = this.passed.get(id), who = by?.by ?? "", w = this.s.players.get(who);
        if (w) w.score++;
        this.passed.delete(id);
        S.out(id, who, "down", p.aim); p.z = 0;
        continue;
      }
      if (this.whole.has(i)) {
        const worn = (this.wear.get(i) ?? 0) + dt; this.wear.set(i, worn);
        if (worn > W.stand * (1 - late * 0.55)) this.crack(i, W.crack);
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
    for (const [i, b] of this.broken) if (b.t.a === CRACKED && (b.left -= dt) <= 0) { b.t.a = GONE; S.do("drop", "", b.t.x, b.t.y); void i; }
    // The floor goes by itself too, from the outside. At the end only a few tiles are left.
    this.fresh -= dt;
    const should = this.all * (1 - (1 - W.least) * Math.max(0, (now - 4) / (W.time - 12)) ** 1.3);
    if (this.whole.size > should && this.fresh <= 0 && this.whole.size > 1) {
      this.fresh = 0.12;
      const list = [...this.whole], pick = list.map((i) => ({ i, v: Math.hypot(TILES[i].x, TILES[i].y) / this.s.r + this.rng() * 0.8 })).sort((x, y) => y.v - x.v)[0];
      this.crack(pick.i, W.crack * 1.4);
    }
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
    const S = this.sim, foes = S.up().filter(([o, q]) => o !== id && q.tag !== FALLING && q.shield <= 0).map(([, q]) => ({ q, d: Math.hypot(q.x - p.x, q.y - p.y) })).filter((o) => o.d < this.W.range).sort((x, y) => x.d - y.d);
    const shoot = (q: Player) => { const off = (this.rng() - 0.5) * (1.1 - skill * 0.6) * 0.75, a = Math.atan2(q.y - p.y, q.x - p.x) + off; b.mx = Math.cos(a) * 0.3; b.my = Math.sin(a) * 0.3; b.a = true; };
    if (p.tag === FALLING) { if (foes.length && p.dashCd <= 0.1 && this.rng() < 0.6 + skill * 0.25) shoot(foes[Math.floor(this.rng() * Math.min(3, foes.length))].q); return; }
    const here = tileAt(p.x, p.y), safe = this.whole.has(here), wear = (this.wear.get(here) ?? 0) / this.W.stand;
    // About to change places: stand on something bad, and wait for it.
    if (p.hold && this.s.clock < 1.1 && here >= 0) {
      if (!safe) return;
      const bad = this.rng() < skill ? TILES[here].neighbors.find((i) => this.broken.get(i)?.t.a === CRACKED && this.broken.get(i)!.left > this.s.clock + 0.15) : undefined;
      if (bad !== undefined) { b.goal = "go"; b.gx = TILES[bad].x; b.gy = TILES[bad].y; go(b, p, b.gx, b.gy); return; }
    }
    // On a bad tile: swap with somebody on a better one, or run.
    if (p.dashCd <= 0 && foes.length && this.rng() < (safe ? 0.015 : 0.12 + skill * 0.25)) { const good = foes.find((o) => this.whole.has(tileAt(o.q.x, o.q.y))); if (good) return shoot(good.q); }
    if (here < 0 || !safe || wear > 0.3 + this.rng() * 0.3 || b.goal === "") {
      let best = -99, to = here;
      // Only over tiles that are next to this one, and not into a corner.
      for (const i of here < 0 ? this.whole : TILES[here].neighbors) {
        if (!this.whole.has(i) || this.rng() > 0.8 + skill * 0.15) continue;
        const t = TILES[i], v = t.neighbors.filter((k) => this.whole.has(k)).length * 0.7 - Math.hypot(t.x - p.x, t.y - p.y) * 0.6 - ((this.wear.get(i) ?? 0) / this.W.stand) * 2 - S.up().filter(([o, q]) => o !== id && Math.hypot(q.x - t.x, q.y - t.y) < 1).length * 1.5 + this.rng();
        if (v > best) { best = v; to = i; }
      }
      if (to >= 0) { b.goal = "go"; b.gx = TILES[to].x; b.gy = TILES[to].y; }
    }
    if (Math.hypot(b.gx - p.x, b.gy - p.y) > 0.25) go(b, p, b.gx, b.gy);
  }
}

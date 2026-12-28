import { go, type Brain } from "../bots.ts";
import { sizeOf, walk, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Thing "ghost": follows `owner`, who can't see it. n = 1 while it is fleeing. a = direction. v = 1 when it is coming for you.
// Thing "stone": something of the museum that you can't walk through. n = what it is.
// Thing "gold": v = what it is worth, z = its height while it still flies.
// Thing "call": `owner` shouts to `target` that something is behind them. v = seconds that it still counts.
// Thing "chest": in front of the fire, inside a circle of rope. Only gold in there counts. target = whose turn it is, "" = free.
// Player: score = gold in the chest, tag = gold in your bag, plus TURN while you may be inside of the rope, meter = how close YOUR ghost is, 0..1 (that is what you feel), dashCd = seconds until you can look back again, barrierCd = until you can shout again.
/** Half the width and half the depth of the hall. */
export const hall = (r: number) => ({ hx: r * 1.22, hy: r * 0.86 });
/** Added to `tag` of whoever has a turn at the chest. That way the browser knows it too, and can let you in. */
export const TURN = 128;
export const bagOf = (p: { tag: number }): number => p.tag % TURN;
/** How far from the chest the rope hangs. */
export const rope = (r: number): number => 2.3 * Math.min(1, hall(r).hy / 6.2);
/** Walking, but only one at a time gets past the rope. Whoever is inside without a turn is pushed out softly. */
const step: Step = (p, cmd, G, dt) => {
  walk(p, cmd, G, dt); if (!p.alive || p.tag >= TURN) return;
  const c = chest(G.r), x = p.x - c.x, y = p.y - c.y, d = Math.hypot(x, y) || 1, gap = rope(G.r) + sizeOf(G.world) - d; if (gap <= 0) return;
  const by = Math.min(gap, 7 * dt), nx = d < 0.1 ? 0 : x / d, ny = d < 0.1 ? 1 : y / d; p.x += nx * by; p.y += ny * by;
  const on = p.mx * nx + p.my * ny; if (on < 0) { p.mx -= on * nx; p.my -= on * ny; }
};
export const behindMoves: Moves = {
  step,
  ground: (s): Omit<Ground, "world" | "frozen"> => ({ r: s.r, ...hall(s.r), edge: "wall", solids: [...s.things.values()].filter((t) => t.kind === "stone") }),
};

/** Where the chest stands. */
export const chest = (r: number) => ({ x: 0, y: -hall(r).hy + 1.25 });
/**
 * Gold in a haunted museum. What you find goes in your bag, and only what is in the chest counts. One at a time can empty a bag there,
 * inside of the rope, with their back to the room. Nothing is worth waiting for at the chest: gold lies far away from it. And everybody has a ghost behind them, that everybody can see except you. The others tell you, or say so.
 */
export class Behind extends Mini {
  private get B() { return this.sim.content.behind.main; }
  get limit() { return this.B.time; }
  private stones: Thing[] = [];
  /** How often somebody looked back for nothing since the last time it helped. */
  private missed = new Map<string, number>();
  private speed = new Map<Thing, { rest: number; mood: number; v: number; warning: number }>();
  private flying = new Map<Thing, { vx: number; vy: number; vz: number }>();
  /** Coins that somebody dropped do not lie there for ever. */
  private loose = new Map<Thing, number>();
  private bag = new Map<string, number>(); private pour = 0;
  /** How long somebody waits for a turn already, how long they hang around without a reason, and how long the one inside has done nothing. */
  private queue = new Map<string, number>(); private idle = new Map<string, number>(); private lazy = 0;
  private nextGold = 0; private nextGem = 0; private late = false;
  private get size() { return hall(this.s.r); }
  private inside(x: number, y: number, m = 0.8): boolean { const { hx, hy } = this.size; return Math.abs(x) < hx - m && Math.abs(y) < hy - m; }

  begin(): void {
    const S = this.sim; this.s.r = S.fit(this.B.arena);
    const { hx, hy } = this.size, flip = this.rng() < 0.5 ? -1 : 1;
    // One big thing in the middle and smaller ones around it, with room to walk everywhere.
    [[0, 0.16, 1.05], [-0.56, -0.42, 0.62], [0.56, -0.42, 0.62], [-0.52, 0.46, 0.62], [0.52, 0.46, 0.62]].forEach(([x, y, r], i) => { this.stones.push(S.add("stone", { x: x * hx * flip, y: y * hy, r, n: i })); });
    this.nextGold = 0; this.nextGem = this.B.gemFirst;
  }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4, { hx, hy } = this.size; return { x: Math.cos(a) * hx * 0.74, y: Math.sin(a) * hy * 0.72 }; }
  override comeback() { return this.free(3); }
  override ready(): void {
    for (const [id, p] of this.sim.all()) { p.lives = 200; p.barrierCd = 3; const g = this.sim.add("ghost", { owner: id, r: 0.5, n: 0 }); this.place(g, p, 7); this.speed.set(g, { rest: this.B.quiet + this.rng() * 3, mood: 0, v: 0, warning: this.B.warning }); this.bag.set(id, 0); this.missed.set(id, -1); }
    this.box = this.sim.add("chest", { ...chest(this.s.r), r: 0.7, a: -Math.PI / 2 });
    for (let i = 0; i < this.sim.all().length + 3; i++) this.coin();
  }
  override blocks() { return this.stones; }
  /** Somewhere at this distance, but not far outside. */
  private place(g: Thing, p: Player, far: number): void {
    const { hx, hy } = this.size;
    for (let i = 0; i < 12; i++) { const a = p.aim + Math.PI + (this.rng() - 0.5) * (1.4 + i * 0.4); g.x = p.x + Math.cos(a) * far; g.y = p.y + Math.sin(a) * far; if (Math.abs(g.x) < hx + 1 && Math.abs(g.y) < hy + 1) return; }
  }
  /** A place on the floor with nobody and nothing on it. */
  private free(wide: number): { x: number; y: number } {
    const { hx, hy } = this.size;
    let best = { x: 0, y: hy * 0.7 }, most = -9;
    for (let i = 0; i < 9; i++) {
      const at = { x: (this.rng() * 2 - 1) * (hx - 1), y: (this.rng() * 2 - 1) * (hy - 1) };
      const c = chest(this.s.r), room = Math.min(wide, (Math.hypot(c.x - at.x, c.y - at.y) - rope(this.s.r)) * 0.8 - 0.6, ...this.sim.up().map(([, p]) => Math.hypot(p.x - at.x, p.y - at.y)), ...this.stones.map((s) => Math.hypot(s.x - at.x, s.y - at.y) - s.r - 0.3), ...[...this.kind("gold")].map(([, g]) => Math.hypot(g.x - at.x, g.y - at.y) + 0.6));
      if (room > most) { most = room; best = at; }
    }
    return best;
  }

  // ---------------------------------------------------------------- gold

  /** Gold in or out of a bag, with a text that shows it. */
  private put(id: string, n: number, text = ""): void { const p = this.s.players.get(id); if (!p || !n) return; const v = Math.max(0, Math.min(TURN - 1, (this.bag.get(id) ?? 0) + n)); this.bag.set(id, v); this.label(id, p); if (text) this.sim.say(p.x, p.y, text, n > 0, id); }
  /** What the others may know about a bag. */
  private label(id: string, p: Player): void { if (p.alive) p.tag = (this.bag.get(id) ?? 0) + (this.box?.target === id ? TURN : 0); }
  private box: Thing | null = null;
  /** The rope opens for whoever waits longest with gold, and inside of it a bag empties, coin by coin. */
  private bank(dt: number): void {
    const S = this.sim, B = this.B, c = this.box; if (!c) return;
    const R = rope(this.s.r), far = (p: Player) => Math.hypot(p.x - c.x, p.y - c.y), edge = R + S.radius;
    let next = "", long = 0;
    for (const [id, p] of S.up()) {
      const near = far(p) < edge + 0.35, w = near && this.bag.get(id) && p.stun <= 0 ? (this.queue.get(id) ?? 0) + dt : 0; this.queue.set(id, w); if (w > long) { long = w; next = id; }
      // Who stays around here for nothing is what ghosts like best.
      this.idle.set(id, far(p) < edge + 1.6 && c.target !== id && !(w && c.target) ? (this.idle.get(id) ?? 0) + dt : 0);
    }
    const now = this.s.players.get(c.target), was = c.target;
    if (now) { this.lazy = far(now) < R ? 0 : this.lazy + dt; if (!now.alive || !this.bag.get(was) || this.lazy > B.dawdle || far(now) > edge + 1) c.target = ""; }
    if (!c.target && next && !(next === was && this.lazy)) { c.target = next; this.lazy = 0; this.pour = 0.12; S.do("turn", next, c.x, c.y); }
    if (c.target !== was) { this.queue.set(was, 0); for (const id of [was, c.target]) { const p = this.s.players.get(id); if (p) this.label(id, p); } }
    const p = this.s.players.get(c.target); if (!p || far(p) > R || p.stun > 0) return;
    if (Math.hypot(p.mx, p.my) < 0.2) p.aim = Math.atan2(c.y - 0.6 - p.y, c.x - p.x);
    if ((this.pour -= dt) > 0) return; this.pour = 1 / B.pour;
    this.put(c.target, -1); S.give(c.target, 1, ""); S.do("bank", c.target, c.x, c.y, 0, this.bag.get(c.target)!);
  }
  private coin(): void { this.sim.add("gold", { ...this.free(2.5), v: this.late ? 2 : 1, r: 0.3 }); }
  /** Coins that fly out of somebody. */
  private spill(x: number, y: number, much: number): void {
    const n = Math.min(9, much), turn = this.rng() * 7;
    for (let i = 0; i < n; i++) {
      const a = turn + (i / n) * Math.PI * 2, v = 3 + this.rng() * 2.2, g = this.sim.add("gold", { x, y, z: 0.9, v: Math.floor(much / n) + (i < much % n ? 1 : 0), r: 0.3 });
      this.loose.set(g, this.B.loose + this.rng()); this.flying.set(g, { vx: Math.cos(a) * v, vy: Math.sin(a) * v, vz: 5 + this.rng() * 2 });
    }
  }
  private gold(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, n = S.all().length, all = [...this.kind("gold")], up = S.up().map(([id, p]) => ({ id, x: p.x, y: p.y })), reach = S.radius + 0.12;
    if (!this.late && s.timer > B.time - B.late) { this.late = true; S.do("late", "", 0, 0); }
    if ((this.nextGold -= dt) <= 0) { this.nextGold = (B.goldEvery * 6) / Math.max(3, n) * (this.late ? 0.5 : 1); if (all.length < n * B.most + 3) this.coin(); }
    if ((this.nextGem -= dt) <= 0) { this.nextGem = B.gemEvery; const at = this.gift(); S.add("gold", { ...at, v: B.gem, r: 0.55 }); S.do("gem", "", at.x, at.y); }
    for (const [, g] of all) {
      const old = this.loose.get(g); if (old !== undefined) { this.loose.set(g, old - dt); if (old < dt) { this.loose.delete(g); this.flying.delete(g); S.do("fade", "", g.x, g.y); S.remove(g); continue; } }
      const f = this.flying.get(g);
      if (f) {
        g.x += f.vx * dt; g.y += f.vy * dt; g.z += f.vz * dt; f.vz -= 18 * dt;
        const { hx, hy } = this.size; if (Math.abs(g.x) > hx - 0.5) { g.x = Math.sign(g.x) * (hx - 0.5); f.vx *= -0.5; } if (Math.abs(g.y) > hy - 0.5) { g.y = Math.sign(g.y) * (hy - 0.5); f.vy *= -0.5; }
        for (const o of [...this.stones, { ...chest(s.r), r: rope(s.r) + 0.2 }]) { const dx = g.x - o.x, dy = g.y - o.y, d = Math.hypot(dx, dy) || 1; if (d < o.r + 0.3) { g.x = o.x + (dx / d) * (o.r + 0.3); g.y = o.y + (dy / d) * (o.r + 0.3); } }
        if (g.z <= 0) { g.z = 0; if (f.vz < -4) { f.vz *= -0.4; f.vx *= 0.5; f.vy *= 0.5; } else this.flying.delete(g); }
        if (f.vz > -2 && this.flying.has(g)) continue;
      }
      const x = g.x, y = g.y, r = g.r + reach;
      for (const { id, x: px, y: py } of up) if (Math.abs(px - x) < r && Math.hypot(px - x, py - y) < r) {
        this.put(id, g.v, g.v > 1 ? `+${g.v}` : ""); S.do(g.v >= B.gem ? "bigcoin" : "coin", id, g.x, g.y, 0, g.v); this.flying.delete(g); this.loose.delete(g); S.remove(g); break;
      }
    }
  }

  // ---------------------------------------------------------------- looking back, and shouting

  private mine(id: string): Thing | undefined { for (const [, g] of this.kind("ghost")) if (g.owner === id) return g; }
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    const S = this.sim, B = this.B;
    p.barrierCd = Math.max(0, p.barrierCd - dt);
    if (pressed.b && p.barrierCd <= 0 && p.stun <= 0) this.shout(id, p);
    if (!pressed.a || p.dashCd > 0 || p.stun > 0) return;
    const g = this.mine(id), close = g && !g.n && Math.hypot(g.x - p.x, g.y - p.y) < B.look, call = [...this.kind("call")].map(([, c]) => c).find((c) => c.target === id), who = call && this.s.players.get(call.owner);
    p.dashCd = B.pause;
    // A warning lets you surprise a lurking ghost before the lantern feels its chase.
    if (close && (g.v || call)) {
      // Caught it. Now it needs a while before it dares to come back.
      g.n = 1; g.v = 0; p.aim = Math.atan2(g.y - p.y, g.x - p.x); this.missed.set(id, 0);
      const m = this.speed.get(g)!; m.rest = B.rest * (0.7 + this.rng() * 0.8) * this.calm; m.mood = 0; m.warning = B.warning;
      S.do("gotcha", id, g.x, g.y, p.aim); S.say(p.x, p.y, "Gotcha!", true, id);
      // It drops what it wanted to steal with. You still have to go and get that.
      if (B.catchGold) { const { hx, hy } = this.size, x = Math.max(0.6 - hx, Math.min(hx - 0.6, g.x)), y = Math.max(0.6 - hy, Math.min(hy - 0.6, g.y)), c = S.add("gold", { x, y, z: 1, v: B.catchGold * (this.late ? 2 : 1), r: 0.3 }), a = Math.atan2(y - p.y, x - p.x); this.loose.set(c, B.loose); this.flying.set(c, { vx: Math.cos(a) * 3.4, vy: Math.sin(a) * 3.4, vz: 5 }); }
      if (call && who) { this.put(call.owner, B.thanks, `Thanks! +${B.thanks}`); S.do("thanks", call.owner, who.x, who.y); S.remove(call); }
      return;
    }
    // Nobody there. That is a bit embarrassing.
    const shy = this.missed.get(id) ?? 0; this.missed.set(id, Math.min(4, shy + 1));
    // The first time is free.
    p.aim += Math.PI; p.stun = shy < 0 ? 0 : B.shame * (1 + shy * 0.45); p.dashCd = Math.max(p.dashCd, p.stun + 0.25); if (p.stun) p.vx = p.vy = 0;
    S.do("nothing", id, p.x, p.y);
    if (call && who) {
      const loot = Math.min(B.fooled, this.bag.get(id) ?? 0);
      this.put(id, -loot, `Fooled! -${loot}`); this.put(call.owner, Math.max(1, loot), `Haha! +${Math.max(1, loot)}`); S.do("fooled", call.owner, p.x, p.y); S.remove(call);
    } else S.say(p.x, p.y, "?", false, id);
  }
  /** "Behind you!" It may even be true. */
  private shout(id: string, p: Player): void {
    let best: string | undefined, least = 99; const busy = this.box?.target;
    for (const [other, q] of this.sim.up()) {
      if (other === id || q.shield > 0) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, front = (dx * Math.cos(p.aim) + dy * Math.sin(p.aim)) / d;
      // Whoever is at the chest hears you best.
      const far = d * (1.6 - front * 0.6) * (busy === other ? 0.4 : 1); if (d < this.B.shoutFar && far < least) { least = far; best = other; }
    }
    if (!best) return;
    p.barrierCd = this.B.shoutPause;
    for (const [, c] of [...this.kind("call")]) if (c.target === best || c.owner === id) this.sim.remove(c);
    const q = this.s.players.get(best)!; p.aim = Math.atan2(q.y - p.y, q.x - p.x);
    this.sim.add("call", { owner: id, target: best, v: this.B.callTime }); this.sim.do("shout", id, p.x, p.y, p.aim);
  }
  /** Ghosts stay in the hall too, otherwise nobody can warn you. True when it is at a wall. */
  private wall(g: Thing): boolean { const { hx, hy } = this.size, x = Math.max(-hx, Math.min(hx, g.x)), y = Math.max(-hy, Math.min(hy, g.y)), at = Math.abs(x - g.x) + Math.abs(y - g.y) > 0 || Math.abs(x) === hx || Math.abs(y) === hy; g.x = x; g.y = y; return at; }
  /** How much more than the others somebody has, from -1 to 1. Ghosts love gold: they leave the poor alone for longer. */
  private rich(id: string): number {
    const all = this.sim.all(); let sum = 0, mine = 0; for (const [who, p] of all) { const v = p.score + (this.bag.get(who) ?? 0); sum += v; if (who === id) mine = v; }
    const mean = sum / Math.max(1, all.length); return Math.max(-1, Math.min(1, (mine - mean) / Math.max(10, mean)));
  }
  /** Where the next big jewel falls: in the free spot that is best for whoever has least. */
  private gift(): { x: number; y: number } {
    let poor: Player | null = null, least = 9; for (const [id, p] of this.sim.up()) { const v = this.rich(id); if (v < least) { least = v; poor = p; } }
    // Always far from the chest, so that it is a long way back.
    const { hx, hy } = this.size, c = chest(this.s.r); let best = this.free(3), most = -99;
    for (let i = 0; i < 9; i++) { const q = i < 4 ? { x: (i % 2 ? 1 : -1) * (hx - 1.3), y: i < 2 ? hy - 1.2 : -hy * 0.1 } : this.free(3), v = Math.hypot(q.x - c.x, q.y - c.y) - (poor ? Math.hypot(q.x - poor.x, q.y - poor.y) * 0.7 : 0) - ([...this.kind("gold")].some(([, g]) => g.r > 0.45 && Math.hypot(g.x - q.x, g.y - q.y) < 2) ? 9 : 0) + this.rng() * 2; if (v > most) { most = v; best = q; } }
    return best;
  }
  /** Ghosts rest less and less. */
  private get calm(): number { return Math.max(0.35, 1 - (0.7 * this.s.timer) / this.B.time); }

  step(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, now = s.timer / B.time, ghosts = [...this.kind("ghost")].map(([, g]) => g);
    this.gold(dt); this.bank(dt); const busy = this.box?.target;
    for (const [, c] of [...this.kind("call")]) if ((c.v -= dt) <= 0 || !this.s.players.get(c.target)?.alive) S.remove(c);
    for (const g of ghosts) {
      const p = this.s.players.get(g.owner), m = this.speed.get(g)!;
      if (!p || p.lives <= 0) { S.remove(g); this.speed.delete(g); continue; }
      const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 0.01;
      if (g.n || !p.alive || p.shield > 0) {
        // A ghost driven into a wall slides along it. Otherwise a corner can trap it forever.
        const wall = this.wall(g), { hx, hy } = this.size;
        if (p.alive && (d > 7 || (d > Math.min(4.5, hx * 0.9) && wall))) g.n = 0;
        if (g.n && wall) {
          const by = B.speed * 1.5 * dt;
          if (g.x >= hx && g.y < hy) g.y += by;
          else if (g.y >= hy && g.x > -hx) g.x -= by;
          else if (g.x <= -hx && g.y > -hy) g.y -= by;
          else g.x += by;
          this.wall(g); continue;
        }
        // The player can catch it just as their positions coincide.
        const by = d < 9 ? B.speed * 1.5 * dt : 0;
        g.a = dx || dy ? Math.atan2(-dy, -dx) : p.aim;
        g.x += Math.cos(g.a) * by; g.y += Math.sin(g.a) * by; g.v = 0; this.wall(g);
        if (!p.alive || p.shield > 0) m.rest = Math.max(m.rest, 0.8);
        continue;
      }
      // Somebody who counts their gold has their back to the room.
      const lost = (this.idle.get(g.owner) ?? 0) > B.patience ? B.loiter : 1;
      m.rest -= dt * lost * (g.owner === busy ? B.greed : 1) * (1 + B.mercy * Math.min(0, this.rich(g.owner))); this.label(g.owner, p); g.a = Math.atan2(dy, dx); g.v = m.rest > 0 ? 0 : 1;
      if (m.rest > 0) {
        // Waiting at a distance, behind the back, and drifting along.
        const sway = Math.sin(this.s.timer * 0.7 + g.x) * 0.5, X = p.x - Math.cos(p.aim + sway) * B.keep, Y = p.y - Math.sin(p.aim + sway) * B.keep, ex = X - g.x, ey = Y - g.y, e = Math.hypot(ex, ey) || 0.01, v = Math.min(B.speed, e * 1.2);
        // Around somebody, not through them.
        const side = d < B.keep * 0.7 ? 1 : 0;
        g.x += ((ex / e) * v * (1 - side * 0.6) - (dx / d) * side * v * 0.9) * dt; g.y += ((ey / e) * v * (1 - side * 0.6) - (dy / d) * side * v * 0.9) * dt;
        m.v = 0; this.wall(g);
        continue;
      }
      // Coming. Sometimes it stops halfway, so that counting does not help.
      if ((m.mood -= dt) <= 0) { m.mood = 0.5 + this.rng() * 1.1; m.v = this.rng() < 0.25 && d > B.look ? 0.25 : 0.85 + this.rng() * 0.5; }
      // Close by it goes on its toes: that is when you can still turn around.
      const v = B.speed * (1 + now * B.faster) * (d < B.look ? 1 : lost) * m.v * S.W.speed / 5.4 * (d < B.look ? B.toes : 1);
      const advance = Math.min(1, v * dt / d); g.x += dx * advance; g.y += dy * advance;
      // Even at a wall, let the lantern warn the player before a ghost can strike.
      if (d < B.look) m.warning = Math.max(0, m.warning - dt);
      if (d < B.touch && !m.warning) {
        const gold = Math.min(Math.ceil((this.bag.get(g.owner) ?? 0) * B.lose), 24), warned = [...this.kind("call")].some(([, c]) => c.target === g.owner);
        S.do("caught", g.owner, p.x, p.y, g.a, gold);
        S.say(p.x, p.y, warned ? "Told you!" : gold ? `-${gold}` : "Boo!", false, g.owner);
        if (gold) { this.put(g.owner, -gold); this.spill(p.x, p.y, gold); }
        S.out(g.owner, "", "poof");
        m.rest = B.rest * this.calm + 1; m.warning = B.warning;
      }
    }
    // Only your own, and only when it really comes: whoever learns to feel it can trust it.
    for (const [, p] of S.up()) p.meter = 0;
    for (const g of ghosts) { const p = s.players.get(g.owner); if (p?.alive && !g.n && g.v) p.meter = 1 - Math.min(1, Math.max(0, Math.hypot(g.x - p.x, g.y - p.y) - 1) / B.feel); }
  }
  /** Only gold in the chest. Equal at the end: the first one of them who brings something wins. */
  override rank(_id: string, p: Player): number[] { return [Math.round(p.score)]; }

  /** Bots don't get to know where their own ghost is either. They feel it, see those of the others, and hear what people shout. */
  bot(id: string, p: Player, b: Brain, skill: number): void {
    const B = this.B, others = [...this.kind("ghost")].map(([, g]) => g).filter((g) => g.owner !== id && !g.n), close = 1 + (1 - p.meter) * B.feel, called = [...this.kind("call")].some(([, c]) => c.target === id && c.v < B.callTime - 0.25);
    if (p.dashCd <= 0) {
      const good = B.look * (0.5 + 0.42 * skill);
      if (p.meter > 0.02) b.a = close < good ? this.rng() < 0.2 + skill * 0.5 : this.rng() < (called ? 0.25 : 0.04) * (1.2 - skill);
      else if (this.rng() < (called ? 0.15 : 0.006) * (1.3 - skill)) b.a = true;
    }
    // Say it when it is true. And now and then when it is not.
    if (p.barrierCd <= 0 && !b.a) for (const [other, q] of this.sim.up()) {
      if (other === id || Math.hypot(q.x - p.x, q.y - p.y) > B.shoutFar * 0.8) continue;
      const g = this.mine(other), d = g && !g.n ? Math.hypot(g.x - q.x, g.y - q.y) : 99;
      if (d < B.look ? this.rng() < 0.18 : d < B.keep && this.rng() < 0.018) { b.b = true; b.mx = q.x - p.x; b.my = q.y - p.y; const l = Math.hypot(b.mx, b.my) || 1; b.mx /= l; b.my /= l; return; }
    }
    // A full bag has to go to the chest. How full depends on who you are, and at the end everything has to.
    const box = this.box, full = this.bag.get(id) ?? 0, left = B.time - this.s.timer; if (!b.wait) b.wait = 5 + this.rng() * 8;
    if (box && full && (full >= b.wait || left < 7 + (1 - skill) * 2 + full / B.pour || box.target === id)) {
      const mine = box.target === id, R = rope(this.s.r), dx = p.x - box.x, dy = Math.max(0.3, p.y - box.y), d = Math.hypot(dx, dy) || 1, taken = box.target && !mine && left > 6;
      if (mine) { if (full <= 1) b.wait = 5 + this.rng() * 8; if (d < R * 0.75) { b.mx = b.my = 0; return; } b.gx = box.x; b.gy = box.y + 0.8; this.walk(id, p, b, skill, [], 1); return; }
      // The nearest place at the rope, unless there is a row already.
      if (!taken || d > R + 2.2 || full > b.wait + 4) { const at = R + this.sim.radius + 0.1; if (d < at + 0.15) { b.mx = b.my = 0; return; } b.gx = box.x + (dx / d) * at; b.gy = box.y + (dy / d) * at; this.walk(id, p, b, skill, others, Math.min(1, 0.4 + d - at)); return; }
    }
    // To the gold that is worth the walk.
    let best: Thing | undefined, most = -1;
    for (const [, g] of this.kind("gold")) { const d = Math.hypot(g.x - p.x, g.y - p.y), v = g.v / (1.5 + d) * (1 + (this.rng() - 0.5) * 0.7 * (1.2 - skill)); if (v > most) { most = v; best = g; } }
    if (best) { b.gx = best.x; b.gy = best.y; } else if (Math.hypot(b.gx - p.x, b.gy - p.y) < 0.8) { const at = this.free(3); b.gx = at.x; b.gy = at.y; }
    this.walk(id, p, b, skill, others, 0.82 + skill * 0.15);
  }
  /** To b.gx and b.gy, around what stands there. */
  private walk(_id: string, p: Player, b: Brain, skill: number, others: Thing[], pace: number): void {
    const B = this.B; go(b, p, b.gx, b.gy, pace);
    const push = (x: number, y: number, k: number) => { b.mx += x * k; b.my += y * k; };
    for (const o of this.stones) { const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy) || 1; if (d < o.r + 1.4 && dx * b.mx + dy * b.my > 0) { const s = Math.sign(dx * b.my - dy * b.mx) || 1; push((-dy / d) * s, (dx / d) * s, 0.9); } }
    // Away from the ghosts of others, because those hide your own.
    for (const g of others) { const dx = p.x - g.x, dy = p.y - g.y, d = Math.hypot(dx, dy) || 1; if (d < 2) push(dx / d, dy / d, 0.5 * skill); }
    const l = Math.hypot(b.mx, b.my); if (l > 1) { b.mx /= l; b.my /= l; }
  }
}

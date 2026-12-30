import { go, stayIn, type Brain } from "../bots.ts";
import { sizeOf, walk, type Ground } from "../move.ts";
import type { Command, PartyState, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// First everybody walks around and picks somebody. The last part is the finale: two people at a time in a circle in the middle, from the last places up to the first two, and everybody looks.
// state.beat = 1 in the finale, in which everything counts double.
// Thing "spot": a circle for two in the finale. owner and target = who they are, n = which turn it is, a = how many there are, v = seconds left, r = how big, z = 1 when they are done.
// Player: tag = HAND while the hand is out, PULLED just after pulling it back, meter = how long the nose of a liar is, 0..1, dashCd = seconds until the hand can go out again.
// barrierCd = how big the hand is that is out, 0..1. It grows while you hold it up.
// hold = the other one of your pair while two hands go for each other. Without a pair: a raised hand that you could go for, favouring the one in your path.
export const HAND = 1, PULLED = 2;
/** `rope` = how much of your speed the ropes give back. */
type Ring = Ground & { rope?: number };
/** How much of a turn may be left when it is over. */
const DONE = 0.05;
/** How fast somebody has to fly into the ropes to get something back. */
const FAST = 2.5;
export const tooslowMoves: Moves = {
  step(p, cmd, G, dt) {
    const vx = p.vx, vy = p.vy;
    walk(p, cmd, G, dt);
    if (!p.alive || G.hx === undefined || G.hy === undefined) return;
    // The ropes throw you back.
    const r = sizeOf(G.world) + 0.02, back = (G as Ring).rope ?? 0;
    if (Math.abs(p.x) > G.hx - r && vx * p.x > 0 && Math.abs(vx) > FAST) p.vx = -vx * back;
    if (Math.abs(p.y) > G.hy - r && vy * p.y > 0 && Math.abs(vy) > FAST) p.vy = -vy * back;
  },
  ground: (s, c) => ({ r: s.r, hx: s.r, hy: s.r * DEEP, edge: "wall", rope: c.tooslow.main.rope } as Ring),
};
/** The ring is a bit wider than deep. */
export const DEEP = 0.8;

const pair = (a: string, b: string) => a < b ? `${a} ${b}` : `${b} ${a}`;
const facing = (p: Player, x: number, y: number, d: number, least = 0.1) => Math.cos(p.aim) * x + Math.sin(p.aim) * y > d * least;

/** Who has a duel with `id` right now: two raised hands that go for each other. Everybody else has to stay out of it. */
export function rival(s: Pick<PartyState, "players">, id: string): string {
  const p = s.players.get(id), q = p?.tag ? s.players.get(p.hold) : undefined;
  return q?.tag && q.hold === id ? p!.hold : "";
}

/** The two who are in the middle now, with this one among them. */
export function spotOf(s: Pick<PartyState, "things">, id: string): Thing | undefined { for (const t of s.things.values()) if (t.kind === "spot" && (t.owner === id || t.target === id)) return t; return undefined; }
export const otherOf = (t: Pick<Thing, "owner" | "target">, id: string) => t.owner === id ? t.target : t.owner;
/** Who meets who in the finale, as places from the best (0) on. The last ones go first, and the first two are the last. With an odd number of people somebody has to do it twice. */
function turnsOf(n: number, extra = false): [number, number][] {
  if (n < 2) return [];
  const list: [number, number][] = []; if (n % 2) list.push([n - 1, n - 2]); for (let i = n - 1 - (n % 2); i > 0; i -= 2) list.push([i, i - 1]);
  // With two circles, the person playing twice needs separate turns.
  if (n > 8 && n % 2) [list[1], list[2]] = [list[2], list[1]];
  if (!extra) {
    if (n === 3) list.splice(1, 0, [2, 0]);
    if (n === 2) list.push([1, 0], [1, 0]);
  }
  return list;
}

/** Give everybody a high five. Or pull your hand back at the last moment. But whoever does that too often gets a red nose, and everybody may slap that. */
export class TooSlow extends Mini {
  private get T() { return this.sim.content.tooslow.main; }
  get limit() { return this.T.time; }
  /** When somebody put their hand out, or pulled it back. */
  private since = new Map<string, number>();
  /** Who pulled their hand back in the middle of a duel. */
  private dared = new Set<string>();
  /** When two people last had something to do with each other. */
  private met = new Map<string, number>();
  /** Every pair, and since when. */
  private duels = new Map<string, { a: string; b: string; t: number }>();
  /** Whom computer players are going for, so that they don't all take the same one. */
  private goals = new Map<string, string>();

  /** The finale: everybody who still has to come, two by two, and the circles that are there now. */
  private turns: [string, string][] | null = null; private turn = 0; private many = 0;
  private spots: { t: Thing; a: string; b: string; age: number; from: [number, number, number, number] }[] = [];
  private lanes = 1; private extra = false;
  /** When just one person gets two turns, split their double points between them. */
  private twice = "";
  private bonus(id: string): number { return this.turns && this.twice !== id ? 2 : 1; }
  private get long(): number { return this.T.hop + this.T.turn; }

  begin(): void { this.s.r = this.sim.fit(this.T.arena); }
  override act(id: string, p: Player, cmd: Command): void {
    const T = this.T, now = this.s.timer;
    // In the finale only the two in the middle have a hand.
    if (this.turns) { const spot = this.spots.find((q) => q.a === id || q.b === id); if (!spot || spot.age < T.hop || spot.t.z > 0) { if (p.tag) this.drop(p); return; } }
    if (p.stun > 0) { if (p.tag) this.drop(p); return; }
    if (cmd.a && !p.tag && p.dashCd <= 0) { this.dared.delete(id); p.tag = HAND; p.pace = T.pace; p.barrierCd = 0; this.since.set(id, now); this.sim.do("hand", id, p.x, p.y); }
    else if (!cmd.a && p.tag === HAND && now - this.since.get(id)! > T.least) { if (rival(this.s, id) || this.turns) this.dared.add(id); p.tag = PULLED; p.pace = 1; p.dashCd = this.turns ? T.pause * 0.4 : T.pause; this.since.set(id, now); this.sim.do("pull", id, p.x, p.y); }
    if (p.tag === HAND && now - this.since.get(id)! > T.longest) { this.drop(p); p.dashCd = T.pause; }
    if (p.tag === PULLED && now - this.since.get(id)! > T.window) {
      p.tag = 0;
      // Pulling back too early is not clever, only strange. Without anybody in front of you it is nothing.
      if (this.dared.delete(id)) {
        const lost = Math.min(p.score, T.awkward);
        this.sim.give(id, -lost, "");
        this.sim.do("miss", id, p.x, p.y, 0, lost);
      }
    }
  }
  red(p: Player): boolean { return p.meter >= this.T.red; }
  override spot(n: number, of: number) { const a = (n / Math.max(1, of)) * Math.PI * 2 + 0.4; return { x: Math.cos(a) * this.s.r * 0.68, y: Math.sin(a) * this.s.r * DEEP * 0.62 }; }
  private drop(p: Player): void { p.tag = 0; p.pace = 1; p.barrierCd = 0; p.dashCd = Math.max(p.dashCd, 0.3); }

  /** Puts free hands that go for each other in pairs, and lets go of pairs that come to nothing. */
  private match(all: [string, Player][], now: number, dt: number): void {
    const T = this.T, get = (id: string) => this.s.players.get(id);
    for (const [key, d] of this.duels) {
      const a = get(d.a), b = get(d.b); d.t += dt;
      if (!a?.alive || !b?.alive || !a.tag || !b.tag || a.stun > 0 || b.stun > 0 || d.t > T.duel || Math.hypot(a.x - b.x, a.y - b.y) > T.meet * 1.35) { this.duels.delete(key); for (const [p, o] of [[a, d.b], [b, d.a]] as const) if (p?.hold === o) p.hold = ""; }
    }
    const busy = new Set<string>(); for (const d of this.duels.values()) busy.add(d.a).add(d.b);
    const list: { a: string; b: string; d: number }[] = [];
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j]; if (a.tag !== HAND || b.tag !== HAND || busy.has(ida) || busy.has(idb) || a.stun > 0 || b.stun > 0) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01;
      if (d > T.meet || now - (this.met.get(pair(ida, idb)) ?? -99) < T.again || !facing(a, dx, dy, d, 0.3) || !facing(b, -dx, -dy, d, 0.3)) continue;
      // Somebody right in front of you comes before somebody closer to the side.
      list.push({ a: ida, b: idb, d: d + Math.abs(dx * Math.sin(a.aim) - dy * Math.cos(a.aim)) * 0.7 });
    }
    // Two pairs at most, or else it is a heap that nobody can follow.
    for (const e of list.sort((x, y) => x.d - y.d)) { if (busy.has(e.a) || busy.has(e.b) || this.duels.size >= T.most) continue; busy.add(e.a).add(e.b); this.duels.set(pair(e.a, e.b), { a: e.a, b: e.b, t: 0 }); get(e.a)!.hold = e.b; get(e.b)!.hold = e.a; this.sim.do("duel", e.a, 0, 0); }
    for (const [id, p] of all) {
      // A duel is slower, so that there is time to look each other in the eye.
      if (p.tag === HAND) p.pace = busy.has(id) ? T.stare : T.pace;
      if (busy.has(id)) continue; p.hold = ""; if (p.bot || p.stun > 0 || p.dashCd > 0) continue;
      // Nobody yet. Show a hand that is still free.
      let best = Infinity;
      for (const [other, q] of all) {
        if (p === q || q.tag !== HAND || q.stun > 0 || busy.has(other) || now - (this.met.get(pair(id, other)) ?? -99) < T.again) continue;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy); if (!facing(q, dx, dy, d) || (p.tag === HAND && !facing(p, -dx, -dy, d))) continue;
        const far = p.tag === HAND ? d + Math.abs(dx * Math.sin(p.aim) - dy * Math.cos(p.aim)) : d; if (far < best) { best = far; p.hold = other; }
      }
    }
  }
  /** Everybody has some room. Only two hands that want each other come close, and whoever goes for a red nose. */
  private room(all: [string, Player][], dt: number): void {
    const T = this.T;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j]; if (a.stun > 0 || b.stun > 0) continue;
      const ra = rival(this.s, ida), rb = rival(this.s, idb); if (ra === idb) continue;
      if (!ra && !rb && ((a.tag === HAND && b.tag === HAND) || this.red(a) !== this.red(b))) continue;
      if (ra || rb) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, want = T.room; if (d >= want) continue;
      const k = (1 - d / want) * T.shy * dt, x = (dx / d) * k, y = (dy / d) * k;
      a.vx -= x; a.vy -= y; b.vx += x; b.vy += y;
    }
    // Around a pair there is an open circle. The two in it stay where they are, the others give way.
    for (const { a: ida, b: idb } of this.duels.values()) {
      const a = this.s.players.get(ida), b = this.s.players.get(idb); if (!a || !b) continue;
      this.clear((a.x + b.x) / 2, (a.y + b.y) / 2, Math.hypot(a.x - b.x, a.y - b.y) / 2 + T.clear, all, dt, ida, idb);
    }
  }
  /** Everybody else steps out of a circle. In a corner they go around it. */
  private clear(x: number, y: number, r: number, all: [string, Player][], dt: number, ...but: string[]): void {
    const S = this.s.r - 0.5;
    for (const [id, p] of all) {
      if (but.includes(id) || p.stun > 0) continue; const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy) || 0.01; if (d >= r) continue;
      let ux = dx / d, uy = dy / d; if (Math.abs(p.x) > S && ux * p.x > 0) { uy = Math.sign(uy || -y || 1); ux = 0; } if (Math.abs(p.y) > S * DEEP && uy * p.y > 0) { ux = Math.sign(ux || -x || 1); uy = 0; }
      const k = Math.min(1, (r - d) / 0.8 + 0.25) * this.T.stepBack * dt; p.x += ux * k; p.y += uy * k;
    }
  }
  /** A clap, a trick or a slap blows everybody else away. */
  private blow(x: number, y: number, ...but: string[]): void {
    const T = this.T; for (const [id, p] of this.sim.up()) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d > T.wide || but.includes(id) || p.stun > 0) continue; this.sim.shove(p, dx || 0.1, dy, T.blow * (1 - (d / T.wide) * 0.6)); }
  }

  /** The finale. The next two jump into the circle, the rest stands around it. */
  private stage(all: [string, Player][], dt: number): void {
    const T = this.T, s = this.s, S = this.sim, lanes = this.lanes, circle = Math.min(T.circle, s.r * DEEP - 1.7) * (lanes > 1 ? 0.82 : 1);
    for (const q of this.spots) {
      q.age += dt; const a = s.players.get(q.a), b = s.players.get(q.b);
      if (!a?.alive || !b?.alive || q.age >= this.long) { q.t.v = 0; continue; }
      q.t.v = this.long - q.age;
      const k = Math.min(1, q.age / T.hop), e = k * k * (3 - 2 * k); a.hold = q.b; b.hold = q.a;
      [a, b].forEach((p, i) => {
        const side = i ? 1 : -1, x = q.t.x + side * circle * 0.72;
        if (k < 1) { Object.assign(p, { x: q.from[i * 2] + (x - q.from[i * 2]) * e, y: q.from[i * 2 + 1] + (q.t.y - q.from[i * 2 + 1]) * e, z: Math.sin(Math.PI * k) * 1.6, vx: 0, vy: 0, mx: 0, my: 0, stun: 0.04, aim: i ? Math.PI : 0, dashCd: 0 }); if (p.tag) this.drop(p); return; }
        if (p.z) { p.z = 0; p.stun = 0; }
        if (p.tag === HAND) p.pace = T.stare; if (p.stun > 0 || q.t.z) return;
        const dx = p.x - q.t.x, dy = p.y - q.t.y, d = Math.hypot(dx, dy); if (d > circle) { p.x = q.t.x + (dx / d) * circle; p.y = q.t.y + (dy / d) * circle; }
      });
    }
    // Together they begin, and together they are over.
    if (this.spots.every((q) => q.t.v <= 0)) {
      for (const q of this.spots) { S.remove(q.t); for (const id of [q.a, q.b]) { const p = s.players.get(id); if (p) { p.hold = ""; if (p.tag) this.drop(p); } } } this.spots = [];
      const next = this.turns!.splice(0, lanes); if (!next.length) return; this.turn++; s.clock = this.turn;
      next.forEach(([ida, idb], i) => {
        let [a, b] = [s.players.get(ida), s.players.get(idb)]; if (!a?.alive || !b?.alive) return; if (a.x > b.x) { [ida, idb] = [idb, ida]; [a, b] = [b, a]; }
        const x = next.length > 1 ? (i ? 1 : -1) * s.r * 0.47 : 0; for (const p of [a, b]) { p.stun = 0; if (p.tag) this.drop(p); } this.met.delete(pair(ida, idb)); this.dared.delete(ida); this.dared.delete(idb);
        this.spots.push({ t: S.add("spot", { x, y: 0, r: circle, v: this.long, n: this.turn, a: this.many, owner: ida, target: idb }), a: ida, b: idb, age: 0, from: [a.x, a.y, b.x, b.y] });
        S.do("turn", ida, x, 0, ida === this.twice ? 1 : idb === this.twice ? -1 : 0, this.turn);
      });
    }
    for (const [id, p] of all) if (!this.spots.some((q) => q.a === id || q.b === id)) { p.hold = ""; if (p.tag) this.drop(p); }
    for (const q of this.spots) this.clear(q.t.x, q.t.y, circle + 0.9, all, dt, q.a, q.b);
    this.together(all, dt);
  }
  /** The people around it keep some room too. */
  private together(all: [string, Player][], dt: number): void {
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i][1], b = all[j][1]; if (a.hold || b.hold || a.stun > 0 || b.stun > 0) continue; const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, k = (1 - d / 1.5) * this.T.shy * 0.6 * dt; if (k <= 0) continue; a.vx -= (dx / d) * k; a.vy -= (dy / d) * k; b.vx += (dx / d) * k; b.vy += (dy / d) * k; }
  }
  /** Two people in the middle have had their moment. The next ones may come soon. */
  private solved(id: string): void { const q = this.spots.find((o) => o.a === id || o.b === id); if (q && !q.t.z) { q.t.z = 1; q.age = Math.max(q.age, this.long - this.T.after); } }
  private get stop(): number { const m = this.sim.mode.timeLimit; return m > 0 ? Math.min(m, this.T.time) : this.T.time; }

  step(dt: number): void {
    const S = this.sim, T = this.T, s = this.s, now = s.timer, all = S.up();
    for (const [, p] of all) p.barrierCd = p.tag === HAND ? Math.min(1, p.barrierCd + dt / T.grow) : p.tag === PULLED ? p.barrierCd : 0;
    if (!this.turns) {
      const lanes = all.length > 8 ? 2 : 1, rounds = all.length <= 3 ? 3 : Math.ceil(all.length / (2 * lanes));
      if (all.length >= 2 && now > this.stop - rounds * this.long - 0.1) {
        const order = [...all].sort((x, y) => y[1].score - x[1].score);
        this.twice = order.length > 3 && order.length % 2 ? order[order.length - 2][0] : "";
        this.lanes = lanes; this.turns = turnsOf(order.length).map(([i, j]) => [order[i][0], order[j][0]]); this.many = rounds; this.duels.clear(); s.beat = 1; S.do("double", "", 0, 0);
      }
    }
    if (this.turns) this.stage(all, dt); else { this.match(all, now, dt); this.room(all, dt); }
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j];
      if (a.tag !== HAND && b.tag !== HAND) continue;
      // Nobody comes between two people.
      const ra = rival(s, ida), rb = rival(s, idb); if ((ra && ra !== idb) || (rb && rb !== ida)) continue;
      if (this.turns && (a.hold !== idb || spotOf(s, ida)?.z)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, key = pair(ida, idb);
      if (!a.tag || !b.tag) {
        // A red nose can always be slapped. In the finale a full hand can
        // also tag somebody who never answered. A pullback still beats it.
        const [idh, h, idn, n] = a.tag ? [ida, a, idb, b] : [idb, b, ida, a], way = a.tag ? 1 : -1;
        if (n.stun > 0 || d > T.reach + S.radius * 2 || !facing(h, dx * way, dy * way, d)) continue;
        if (!this.red(n)) {
          if (!this.turns || h.barrierCd < 1) continue;
          const won = (T.five + T.big) * this.bonus(idh);
          S.give(idh, won, ""); this.drop(h); this.solved(idh);
          S.do("freeFive", idh, (a.x + b.x) / 2, (a.y + b.y) / 2, 0, won);
          continue;
        }
        this.met.set(key, now);
        const won = T.slap * this.bonus(idh), lost = Math.min(n.score, T.ouch);
        S.give(idh, won, ""); S.give(idn, -lost, "");
        this.drop(h); h.dashCd = T.pause * 0.5;
        n.meter = 0; n.stun = T.fall; this.drop(n); n.vx = n.vy = 0;
        S.shove(n, dx * way, dy * way, T.smack); this.blow(n.x, n.y, idn, idh);
        S.do("slapped", idn, n.x, n.y, Math.atan2(dy * way, dx * way), lost); S.do("slap", idh, n.x, n.y, Math.atan2(dy * way, dx * way), won); this.solved(ida);
        continue;
      }
      if (d > T.reach + S.radius * 2 || now - (this.met.get(key) ?? -99) < T.again) continue;
      // Whoever has a hand out also has to look that way.
      if ((a.tag === HAND && !facing(a, dx, dy, d)) || (b.tag === HAND && !facing(b, -dx, -dy, d))) continue;
      this.met.set(key, now); this.solved(ida);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (a.tag === HAND && b.tag === HAND) {
        // Two big hands make a big clap. Whoever only stands there gets the least.
        const clap = T.five + Math.round(((a.barrierCd + b.barrierCd) / 2) * T.big), points = (p: Player) => (Math.hypot(p.mx, p.my) > 1.5 ? clap : T.five);
        const first = points(a) * this.bonus(ida), second = points(b) * this.bonus(idb);
        S.give(ida, first, ""); S.give(idb, second, "");
        S.shove(a, -dx, -dy, T.bounce); S.shove(b, dx, dy, T.bounce); this.drop(a); this.drop(b); a.dashCd = b.dashCd = T.pause * 0.5; this.blow(mx, my, ida, idb);
        for (const p of [a, b]) p.meter = Math.max(0, p.meter - T.honest);
        S.emit({ k: "greet", kind: "five", id: ida, other: idb, points: first, otherPoints: second, x: mx, y: my });
      } else {
        const [liar, l, fool, f] = a.tag === PULLED ? [ida, a, idb, b] : [idb, b, ida, a];
        const won = (T.trick + Math.round(f.barrierCd * T.greed)) * this.bonus(liar), lost = Math.min(f.score, T.cost);
        S.give(liar, won, ""); S.give(fool, -lost, "");
        this.dared.delete(liar); this.drop(l); l.meter = Math.min(1, l.meter + T.nose);
        // All that swing has to go somewhere.
        f.stun = T.fall; this.drop(f); f.vx = f.vy = 0;
        S.shove(f, l.x - f.x, l.y - f.y, T.swing); this.blow(f.x, f.y, ida, idb);
        S.emit({ k: "greet", kind: "trick", id: liar, other: fool, points: won, otherPoints: -lost, x: f.x, y: f.y, a: Math.atan2(l.y - f.y, l.x - f.x) });
      }
    }
  }
  /** Whoever flies through the ring doesn't take everybody along. */
  override apart(a: Player, b: Player): boolean { return a.stun > 0.3 || b.stun > 0.3; }
  override over(): boolean { return !!this.turns && !this.turns.length && this.spots.every((q) => q.t.v <= DONE); }
  /** The tied leaders get one extra set of duels, then the usual tie rules apply. */
  override again(): boolean {
    if (this.extra || !this.over()) return false;
    const all = this.sim.up().sort((x, y) => y[1].score - x[1].score), first = all.filter(([, p]) => p.score === all[0][1].score);
    if (first.length < 2) return false;
    this.extra = true;
    this.twice = first.length % 2 ? first[first.length - 2][0] : "";
    this.lanes = first.length > 8 ? 2 : 1;
    this.turns = turnsOf(first.length, true).map(([i, j]) => [first[i][0], first[j][0]]);
    this.turn = 0; this.many = Math.ceil(this.turns.length / this.lanes); return true;
  }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const T = this.T, now = this.s.timer, near = this.sim.up().filter(([o]) => o !== id).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y), wait: T.again - (now - (this.met.get(pair(id, o)) ?? -99)) })).filter((o) => o.q.stun <= 0).sort((x, y) => x.d - y.d);
    const touch = T.reach + this.sim.radius * 2;
    if (this.turns) {
      // In the finale: the one across from you, and otherwise look at it from the side.
      const spot = this.spots.find((q) => q.a === id || q.b === id), foe = spot && near.find((o) => o.o === (spot.a === id ? spot.b : spot.a));
      if (!spot || !foe) { const a = p.x || p.y ? Math.atan2(p.y, p.x) : b.mood; b.a = false; go(b, p, Math.cos(a + 0.12) * this.s.r * 0.86, Math.sin(a + 0.12) * this.s.r * DEEP * 0.86, 0.35); return; }
      if (spot.age < T.hop + 0.05) { b.a = false; b.wait = this.rng() < 0.34 + foe.q.meter * 0.5 + skill * 0.1 ? 1 : 0; b.mx = b.my = 0; return; }
      const close = Math.hypot(p.mx - foe.q.mx, p.my - foe.q.my); go(b, p, foe.q.x, foe.q.y, foe.d < touch * 0.7 ? 0.4 : 1);
      if (p.dashCd > 0) { b.a = false; return; }
      // If they keep their hand down, finish growing yours instead of faking.
      b.a = !(foe.q.tag && b.wait && p.tag === HAND && foe.d < touch + close * (0.5 + (1 - skill) * (this.rng() - 0.5) * 0.7)); return;
    }
    // A red nose, and no hand in front of it: go and get it.
    const nose = near.find((o) => this.red(o.q) && o.q.tag !== HAND && o.d < 4 + skill * 4);
    if (nose && p.dashCd < 0.4 && !this.red(p)) { go(b, p, nose.q.x, nose.q.y, 1); b.a = p.dashCd <= 0 && nose.d < 2.6; stayIn(b, p, this.s.r, 0.6); return; }
    // With a red nose yourself: away from everybody, or a hand up.
    if (this.red(p) && near[0] && near[0].d < 3) {
      const q = near[0].q;
      if (p.dashCd > 0 || skill < 0.5) { b.a = false; b.mx = p.x - q.x; b.my = p.y - q.y; const l = Math.hypot(b.mx, b.my) || 1; b.mx /= l; b.my /= l; stayIn(b, p, this.s.r, 1); return; }
      go(b, p, q.x, q.y, 0.7); b.a = true; return;
    }
    // Whoever has a duel is taken, and so is somebody that two others go for already. The closest one is not always the nicest one.
    const mine = rival(this.s, id), chased = new Map<string, number>(); for (const [o, g] of this.goals) if (o !== id) chased.set(g, (chased.get(g) ?? 0) + 1);
    const free = near.filter((o) => o.wait < 0.8 && (!rival(this.s, o.o) || o.o === mine)).map((o) => ({ ...o, cost: o.d + (chased.get(o.o) ?? 0) * 3.5 + (o.q.tag === HAND ? -1 : 0) + (this.goals.get(o.o) === id ? -3 : 0) + (o.o === b.goal ? -2 : 0) })).sort((x, y) => x.cost - y.cost);
    const to = near.find((o) => o.o === mine) ?? free.find((o) => o.o === b.goal && o.d < 7 && now < b.gx + 4) ?? free.find((o) => o.o !== b.goal) ?? free[0];
    this.goals.set(id, to?.o ?? "");
    if (!to) { b.mood += (this.rng() - 0.5) * 1.6; b.mx = Math.cos(b.mood) * 0.6; b.my = Math.sin(b.mood) * 0.6; b.a = false; stayIn(b, p, this.s.r); return; }
    // A new person: be nice, or not. Whoever has a long nose is not trusted, and one more lie would make yours red.
    if (b.goal !== to.o || now > b.gx + 4) { b.goal = to.o; b.gx = now; b.wait = this.rng() < 0.3 + to.q.meter * 0.7 + skill * 0.14 - (p.meter + T.nose >= T.red ? 0.12 : 0) + (Math.hypot(to.q.mx, to.q.my) < 1 ? 0.5 : 0) ? 1 : 0; }
    const speed = Math.hypot(p.mx - to.q.mx, p.my - to.q.my);
    go(b, p, to.q.x, to.q.y, to.d < touch * 0.7 ? 0.4 : 1);
    if (p.dashCd > 0) { b.a = false; return; }
    // The trick is to pull it back just before they are there. People are not that precise.
    const soon = speed * (0.5 + (1 - skill) * (this.rng() - 0.5) * 0.7);
    if (b.wait && p.tag === HAND && to.o === mine && to.d < touch + soon) { b.a = false; return; }
    // Not everybody at the same time.
    const full = !mine && this.duels.size >= T.pairs && !(to.q.tag === HAND && !to.q.bot);
    b.a = !full && (to.d < 4.4 || (p.tag === HAND && to.d < 5.5));
    if (full && to.d < 3) { b.mx *= -0.5; b.my *= -0.5; }
    stayIn(b, p, this.s.r, 1);
  }
}

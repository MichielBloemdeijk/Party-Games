import { go, stayIn, type Brain } from "../bots.ts";
import { sizeOf, walk, type Ground } from "../move.ts";
import type { Command, PartyState, Player } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// state.beat = 1 when everything counts double.
// Player: tag = HAND while the hand is out, PULLED just after pulling it back, meter = how long the nose of a liar is, 0..1, dashCd = seconds until the hand can go out again.
// barrierCd = how big the hand is that is out, 0..1. It grows while you hold it up.
// hold = the other one of your pair while two hands go for each other. Without a pair: a raised hand that you could go for, favouring the one in your path.
export const HAND = 1, PULLED = 2;
/** `rope` = how much of your speed the ropes give back. */
type Ring = Ground & { rope?: number };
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

/** Give everybody a high five. Or pull your hand back at the last moment. But whoever does that too often gets a red nose, and everybody may slap that. */
export class TooSlow extends Mini {
  private get T() { return this.sim.content.tooslow.main; }
  get limit() { return this.T.time; }
  /** When somebody put their hand out, or pulled it back. */
  private since = new Map<string, number>();
  /** Who fooled somebody with the hand that they just pulled back. */
  private fooled = new Set<string>();
  /** Who pulled their hand back in the middle of a duel. */
  private dared = new Set<string>();
  /** When two people last had something to do with each other. */
  private met = new Map<string, number>();
  /** Every pair, and since when. */
  private duels = new Map<string, { a: string; b: string; t: number }>();
  /** Whom computer players are going for, so that they don't all take the same one. */
  private goals = new Map<string, string>();

  begin(): void { this.s.r = this.sim.fit(this.T.arena); }
  override act(id: string, p: Player, cmd: Command): void {
    const T = this.T, now = this.s.timer;
    if (p.stun > 0) { if (p.tag) this.drop(p); return; }
    if (cmd.a && p.tag !== HAND && p.dashCd <= 0) { p.tag = HAND; p.pace = T.pace; p.barrierCd = 0; this.since.set(id, now); this.sim.do("hand", id, p.x, p.y); }
    else if (!cmd.a && p.tag === HAND && now - this.since.get(id)! > T.least) { if (rival(this.s, id)) this.dared.add(id); p.tag = PULLED; p.pace = 1; p.dashCd = T.pause; this.since.set(id, now); this.sim.do("pull", id, p.x, p.y); }
    if (p.tag === HAND && now - this.since.get(id)! > T.longest) { this.drop(p); p.dashCd = T.pause; }
    if (p.tag === PULLED && now - this.since.get(id)! > T.window) {
      p.tag = 0;
      // Pulling back too early is not clever, only strange. Without anybody in front of you it is nothing.
      const dared = this.dared.delete(id);
      if (!this.fooled.delete(id) && dared) {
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
    for (const e of list.sort((x, y) => x.d - y.d)) { if (busy.has(e.a) || busy.has(e.b)) continue; busy.add(e.a).add(e.b); this.duels.set(pair(e.a, e.b), { a: e.a, b: e.b, t: 0 }); get(e.a)!.hold = e.b; get(e.b)!.hold = e.a; this.sim.do("duel", e.a, 0, 0); }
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
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, want = ra || rb ? T.room * 1.7 : T.room; if (d >= want) continue;
      // Whoever has a duel stays where they are. The others give way.
      const k = (1 - d / want) * T.shy * dt, x = (dx / d) * k, y = (dy / d) * k, wa = ra ? 0 : rb ? 2 : 1, wb = rb ? 0 : ra ? 2 : 1;
      a.vx -= x * wa; a.vy -= y * wa; b.vx += x * wb; b.vy += y * wb;
    }
  }
  /** A clap, a trick or a slap blows everybody else away. */
  private blow(x: number, y: number, ...but: string[]): void {
    const T = this.T; for (const [id, p] of this.sim.up()) { const dx = p.x - x, dy = p.y - y, d = Math.hypot(dx, dy); if (d > T.wide || but.includes(id) || p.stun > 0) continue; this.sim.shove(p, dx || 0.1, dy, T.blow * (1 - (d / T.wide) * 0.6)); }
  }

  step(dt: number): void {
    const S = this.sim, T = this.T, s = this.s, now = s.timer, all = S.up();
    for (const [, p] of all) p.barrierCd = p.tag === HAND ? Math.min(1, p.barrierCd + dt / T.grow) : p.tag === PULLED ? p.barrierCd : 0;
    if (!s.beat && now > T.time - T.double) { s.beat = 1; S.do("double", "", 0, 0); }
    const more = s.beat ? 2 : 1;
    this.match(all, now, dt); this.room(all, dt);
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j];
      if (a.tag !== HAND && b.tag !== HAND) continue;
      // Nobody comes between two people.
      const ra = rival(s, ida), rb = rival(s, idb); if ((ra && ra !== idb) || (rb && rb !== ida)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, key = pair(ida, idb);
      if (!a.tag || !b.tag) {
        // A hand and no other hand. Only a red nose gets that one.
        const [idh, h, idn, n] = a.tag ? [ida, a, idb, b] : [idb, b, ida, a], way = a.tag ? 1 : -1;
        if (!this.red(n) || n.stun > 0 || d > T.reach + S.radius * 2 || !facing(h, dx * way, dy * way, d)) continue;
        this.met.set(key, now);
        S.give(idh, T.slap * more, ""); S.give(idn, -Math.min(n.score, T.ouch), "");
        this.drop(h); h.dashCd = T.pause * 0.5;
        n.meter = 0; n.stun = T.fall; this.drop(n); n.vx = n.vy = 0;
        S.shove(n, dx * way, dy * way, T.smack); this.blow(n.x, n.y, idn, idh);
        S.do("slapped", idn, n.x, n.y, Math.atan2(dy * way, dx * way), T.ouch); S.do("slap", idh, n.x, n.y, Math.atan2(dy * way, dx * way), T.slap * more);
        continue;
      }
      if (d > T.reach + S.radius * 2 || now - (this.met.get(key) ?? -99) < T.again) continue;
      // Whoever has a hand out also has to look that way.
      if ((a.tag === HAND && !facing(a, dx, dy, d)) || (b.tag === HAND && !facing(b, -dx, -dy, d))) continue;
      this.met.set(key, now);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (a.tag === HAND && b.tag === HAND) {
        // Two big hands make a big clap. Whoever only stands there gets the least.
        const clap = T.five + Math.round(((a.barrierCd + b.barrierCd) / 2) * T.big), points = (p: Player) => (Math.hypot(p.mx, p.my) > 1.5 ? clap : T.five) * more;
        const first = points(a), second = points(b);
        S.give(ida, first, ""); S.give(idb, second, "");
        S.shove(a, -dx, -dy, T.bounce); S.shove(b, dx, dy, T.bounce); this.drop(a); this.drop(b); a.dashCd = b.dashCd = T.pause * 0.5; this.blow(mx, my, ida, idb);
        for (const p of [a, b]) p.meter = Math.max(0, p.meter - T.honest);
        S.emit({ k: "greet", kind: "five", id: ida, other: idb, points: first, otherPoints: second, x: mx, y: my });
      } else {
        const [liar, l, fool, f] = a.tag === PULLED ? [ida, a, idb, b] : [idb, b, ida, a];
        const won = (T.trick + Math.round(f.barrierCd * T.greed)) * more, lost = Math.min(f.score, T.cost);
        S.give(liar, won, ""); S.give(fool, -lost, "");
        this.fooled.add(liar); l.meter = Math.min(1, l.meter + T.nose);
        // All that swing has to go somewhere.
        f.stun = T.fall; this.drop(f); f.vx = f.vy = 0;
        S.shove(f, l.x - f.x, l.y - f.y, T.swing); this.blow(f.x, f.y, ida, idb);
        S.emit({ k: "greet", kind: "trick", id: liar, other: fool, points: won, otherPoints: -lost, x: f.x, y: f.y, a: Math.atan2(l.y - f.y, l.x - f.x) });
      }
    }
  }
  /** Whoever flies through the ring doesn't take everybody along. */
  override apart(a: Player, b: Player): boolean { return a.stun > 0.3 || b.stun > 0.3; }
  override over(): boolean { return false; }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const T = this.T, now = this.s.timer, near = this.sim.up().filter(([o]) => o !== id).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y), wait: T.again - (now - (this.met.get(pair(id, o)) ?? -99)) })).filter((o) => o.q.stun <= 0).sort((x, y) => x.d - y.d);
    const touch = T.reach + this.sim.radius * 2;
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

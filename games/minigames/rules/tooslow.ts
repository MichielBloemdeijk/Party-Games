import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// state.beat = 1 when everything counts double.
// Player: tag = HAND while the hand is out, PULLED just after pulling it back, meter = how long the nose of a liar is, 0..1, dashCd = seconds until the hand can go out again.
// hold = a raised hand you can still score with, favouring the one in your path.
export const HAND = 1, PULLED = 2;
export const tooslowMoves: Moves = { step: walk, ground: (s) => ({ r: s.r, edge: "wall" }) };

const pair = (a: string, b: string) => a < b ? `${a} ${b}` : `${b} ${a}`;
const facing = (p: Player, x: number, y: number, d: number) => Math.cos(p.aim) * x + Math.sin(p.aim) * y > d * 0.1;

/** Give everybody a high five. Or pull your hand back at the last moment. */
export class TooSlow extends Mini {
  private get T() { return this.sim.content.tooslow.main; }
  get limit() { return this.T.time; }
  /** When somebody put their hand out, or pulled it back. */
  private since = new Map<string, number>();
  /** Who fooled somebody with the hand that they just pulled back. */
  private fooled = new Set<string>();
  /** When two people last had something to do with each other. */
  private met = new Map<string, number>();

  begin(): void { this.s.r = this.sim.fit(this.T.arena); }
  override act(id: string, p: Player, cmd: Command): void {
    const T = this.T, now = this.s.timer;
    if (p.stun > 0) { if (p.tag) this.drop(p); return; }
    if (cmd.a && p.tag !== HAND && p.dashCd <= 0) { p.tag = HAND; p.pace = T.pace; this.since.set(id, now); this.sim.do("hand", id, p.x, p.y); }
    else if (!cmd.a && p.tag === HAND && now - this.since.get(id)! > T.least) { p.tag = PULLED; p.pace = 1; p.dashCd = T.pause; this.since.set(id, now); this.sim.do("pull", id, p.x, p.y); }
    if (p.tag === HAND && now - this.since.get(id)! > T.longest) { this.drop(p); p.dashCd = T.pause; }
    if (p.tag === PULLED && now - this.since.get(id)! > T.window) {
      p.tag = 0;
      // Pulling back all the time is not clever, only strange.
      if (!this.fooled.delete(id) && this.sim.up().some(([o, q]) => o !== id && q.stun <= 0 && Math.hypot(q.x - p.x, q.y - p.y) < 2.6)) {
        const lost = Math.min(p.score, T.awkward);
        this.sim.give(id, -lost, "");
        this.sim.do("miss", id, p.x, p.y, 0, lost);
      }
    }
  }
  private drop(p: Player): void { p.tag = 0; p.pace = 1; p.dashCd = Math.max(p.dashCd, 0.3); }

  step(): void {
    const S = this.sim, T = this.T, s = this.s, now = s.timer, all = S.up();
    if (!s.beat && now > T.time - T.double) { s.beat = 1; S.do("double", "", 0, 0); }
    const more = s.beat ? 2 : 1;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j];
      if (!(a.tag === HAND && b.tag) && !(b.tag === HAND && a.tag)) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 0.01, key = pair(ida, idb);
      if (d > T.reach + S.radius * 2 || now - (this.met.get(key) ?? -99) < T.again) continue;
      // Whoever has a hand out also has to look that way.
      if ((a.tag === HAND && !facing(a, dx, dy, d)) || (b.tag === HAND && !facing(b, -dx, -dy, d))) continue;
      this.met.set(key, now);
      const mx = (a.x + b.x) / 2, my = (a.y + b.y) / 2;
      if (a.tag === HAND && b.tag === HAND) {
        const points = (p: Player) => (Math.hypot(p.mx, p.my) > 1.5 ? T.five : T.lazy) * more;
        const first = points(a), second = points(b);
        S.give(ida, first, ""); S.give(idb, second, "");
        S.shove(a, -dx, -dy, T.bounce); S.shove(b, dx, dy, T.bounce);
        for (const p of [a, b]) p.meter = Math.max(0, p.meter - T.honest);
        S.emit({ k: "greet", kind: "five", id: ida, other: idb, points: first, otherPoints: second, x: mx, y: my });
      } else {
        const [liar, l, fool, f] = a.tag === PULLED ? [ida, a, idb, b] : [idb, b, ida, a];
        const won = T.trick * more, lost = Math.min(f.score, T.cost);
        S.give(liar, won, ""); S.give(fool, -lost, "");
        this.fooled.add(liar); l.meter = Math.min(1, l.meter + T.nose);
        // All that swing has to go somewhere.
        f.stun = T.fall; this.drop(f); f.vx = f.vy = 0;
        S.shove(f, l.x - f.x, l.y - f.y, T.swing);
        S.emit({ k: "greet", kind: "trick", id: liar, other: fool, points: won, otherPoints: -lost, x: f.x, y: f.y, a: Math.atan2(l.y - f.y, l.x - f.x) });
      }
    }

    // Only the server knows which pairs have already scored together.
    for (const [id, p] of all) {
      if (p.bot) continue;
      let hand = "", best = Infinity;
      if (!p.stun && !p.dashCd) for (const [other, q] of all) {
        if (p === q || q.tag !== HAND || q.stun > 0 || now - (this.met.get(pair(id, other)) ?? -99) < T.again) continue;
        const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
        if (!facing(q, dx, dy, d) || (p.tag === HAND && !facing(p, -dx, -dy, d))) continue;
        // Prefer a head-on meeting over a closer hand off to one side.
        const sideways = Math.abs(dx * Math.sin(p.aim) - dy * Math.cos(p.aim));
        const distance = p.tag === HAND ? d + sideways : d;
        if (distance < best) { best = distance; hand = other; }
      }
      p.hold = hand;
    }
  }
  override over(): boolean { return false; }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const T = this.T, now = this.s.timer, near = this.sim.up().filter(([o]) => o !== id).map(([o, q]) => ({ o, q, d: Math.hypot(q.x - p.x, q.y - p.y), wait: T.again - (now - (this.met.get(pair(id, o)) ?? -99)) }))
      .filter((o) => o.wait < 0.8 && o.q.stun <= 0).sort((x, y) => x.d - y.d);
    const to = near.find((o) => o.o === b.goal && o.d < 5 && now < b.gx + 3.5) ?? near.find((o) => o.o !== b.goal) ?? near[0];
    if (!to) { b.mood += (this.rng() - 0.5) * 1.6; b.mx = Math.cos(b.mood) * 0.6; b.my = Math.sin(b.mood) * 0.6; stayIn(b, p, this.s.r); return; }
    // A new person: be nice, or not. Whoever has a long nose is not trusted.
    if (b.goal !== to.o || now > b.gx + 3.5) { b.goal = to.o; b.gx = now; b.wait = this.rng() < 0.12 + to.q.meter * 0.9 + skill * 0.1 + (Math.hypot(to.q.mx, to.q.my) < 1 ? 0.6 : 0) ? 1 : 0; }
    const touch = T.reach + this.sim.radius * 2, speed = Math.hypot(p.mx - to.q.mx, p.my - to.q.my);
    go(b, p, to.q.x, to.q.y, to.d < touch * 0.7 ? 0.4 : 1);
    if (p.dashCd > 0) return;
    // The trick is to pull it back just before they are there. People are not that precise.
    const soon = speed * (0.34 + (1 - skill) * (this.rng() - 0.3) * 0.5);
    if (b.wait && p.tag === HAND && to.q.tag === HAND && to.d < touch + soon) { b.a = false; return; }
    b.a = to.d < 2.8 || (p.tag === HAND && to.d < 4);
    stayIn(b, p, this.s.r, 1);
  }
}

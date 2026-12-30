import { YANK_GAP, hanging, holds, knotOf, matesOf, strandsOf, tension, tied, type Point } from "./group.ts";
import type { Fx, Note, Player } from "./schema.ts";
import type { ElasticSim } from "./sim.ts";

/** Seconds before the same player can be swept or bowled over again. */
const AGAIN = 0.6;
/** Seconds after somebody let go in which the last hit still counts. */
export const CREDIT = 4;

/** What bands do that only the server decides: yanking, sweeping, holding whoever dangles, and points. */
export class Bands {
  private hitAt = new Map<string, number>();
  /** Who pulls whom right now. */
  private pulledBy = new Map<string, string>();
  /** Whose partner's time ran out: they are dragged along. */
  private doomed = new Set<string>();
  /** One rescue per pull, even when two partners land on different ticks. */
  private rescues = new Set<{ id: string; who: Set<string> }>();
  private sim: ElasticSim;
  private emit: (fx: Fx) => void;
  private note: (n: Note) => void;

  constructor(sim: ElasticSim, emit: (fx: Fx) => void, note: (n: Note) => void) { this.sim = sim; this.emit = emit; this.note = note; }

  mates(id: string): [string, Player][] { return matesOf<Player>(this.sim.state.players as never, id, this.sim.groupSize); }
  /** Somebody comes back into the game, or has left it. */
  forget(id: string): void {
    this.doomed.delete(id); this.hitAt.delete(id); this.pulledBy.delete(id);
    for (const pull of this.rescues) {
      pull.who.delete(id);
      if (pull.id === id || !pull.who.size) this.rescues.delete(pull);
    }
  }

  private drag(q: Player, dx: number, dy: number, left: number): void {
    const d = Math.hypot(dx, dy) || 1;
    Object.assign(q, { air: 0, hang: 0, vx: 0, vy: 0, mx: 0, my: 0, yankX: dx / d, yankY: dy / d, yankT: left });
  }

  /** Pulls your group towards you at full speed, also back over the edge. */
  yank(id: string, p: Player): void {
    const { sim } = this, { mode } = sim, to: string[] = [], hangers: string[] = [];
    if (p.dashCd > 0 || !sim.active(p) || this.doomed.has(id)) return;
    for (const [other, q] of this.mates(id)) {
      const dx = p.x - q.x, dy = p.y - q.y, d = Math.hypot(dx, dy);
      if (!tied(q) || (d < YANK_GAP + 0.3 && !hanging(q))) continue;
      if (hanging(q)) hangers.push(other);
      this.drag(q, dx, dy, Math.max(0.05, (d - YANK_GAP) / mode.yankSpeed));
      this.pulledBy.set(other, id);
      to.push(other);
    }
    if (!to.length) return;
    p.dashCd = mode.yankCooldown;
    p.shield = 0;
    // You brace yourself, so that saving somebody does not pull you over the edge as well.
    p.vx *= 0.3; p.vy *= 0.3;
    this.emit({ k: "yank", id, to });
    if (hangers.length) {
      this.note({ k: "attempt", id, who: hangers });
      this.rescues.add({ id, who: new Set(hangers) });
    }
  }

  /** Says whether it did anything. */
  private knock(id: string, dx: number, dy: number, knock: number, by: string): boolean {
    const { sim } = this;
    if (sim.time - (this.hitAt.get(id) ?? -99) < AGAIN || sim.state.players.get(id)!.shield > 0) return false;
    this.hitAt.set(id, sim.time);
    sim.push(id, dx, dy, knock, by);
    return true;
  }

  /** Whoever is being yanked bowls over everybody in the way, and keeps going. */
  bowl(from: string, p: Player, to: string, q: Player): void {
    const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, by = this.pulledBy.get(from) ?? from;
    const hit = this.knock(to, p.yankX * 0.8 + dx / d, p.yankY * 0.8 + dy / d, this.sim.mode.yankKnock, by);
    // Whoever is dragged along into the depth was not yanked by anybody.
    if (hit && !this.doomed.has(from)) this.note({ k: "bowl", id: by, to });
  }

  step(): void {
    const { sim } = this;
    for (const [id, p] of sim.state.players) {
      if (this.doomed.has(id)) { if (p.yankT <= 0 && tied(p)) { p.hang = 0; p.fall = 1e-3; } continue; }
      const mates = this.mates(id);
      if (hanging(p)) { this.hold(p, mates); continue; }
      if (p.yankT > 0) this.follow(p, sim.state.players.get(this.pulledBy.get(id) ?? ""));
      const all = [p, ...mates.map(([, q]) => q).filter(tied)];
      // Every group once. Whoever holds somebody can't sweep.
      if (!tied(p) || mates.some(([other, q]) => tied(q) && other < id) || all.some((q) => q.hang > 0 || q.yankT > 0) || sim.state.phase === "countdown") continue;
      this.sweep(id, all);
    }
    // Contacts can push a partner off the floor even on the last tick of a yank.
    for (const pull of this.rescues) {
      let flying = false;
      for (const id of pull.who) {
        const p = sim.state.players.get(id);
        if (!p || !holds(p) || this.doomed.has(id) || this.pulledBy.get(id) !== pull.id) pull.who.delete(id);
        else if (p.yankT > 0 || !sim.solidAt(p.x, p.y)) flying = true;
      }
      if (flying) continue;
      this.rescues.delete(pull);
      if (pull.who.size) this.emit({ k: "save", id: pull.id, who: [...pull.who] });
    }
  }

  /** Decides whether somebody can keep dangling. */
  private hold(p: Player, mates: [string, Player][]): void {
    const holding = mates.filter(([, q]) => holds(q));
    if (holding.length && p.hang > 2e-3) return;
    // Nobody holds on any more, or the time is up. Then the others go too.
    p.hang = 0; p.fall = 1e-3;
    for (const [id, q] of holding) {
      const dx = p.x - q.x, dy = p.y - q.y;
      this.drag(q, dx, dy, Math.hypot(dx, dy) / this.sim.mode.yankSpeed);
      this.doomed.add(id);
    }
  }

  /** A yank follows the one who pulls, so it always ends next to them. */
  private follow(p: Player, to: Player | undefined): void {
    if (!to || !tied(to)) return;
    const dx = to.x - p.x, dy = to.y - p.y, d = Math.hypot(dx, dy);
    if (d > YANK_GAP) { p.yankX = dx / d; p.yankY = dy / d; p.yankT = Math.max(1e-3, (d - YANK_GAP) / this.sim.mode.yankSpeed); }
    else p.yankT = Math.min(p.yankT, 1e-3);
  }

  /** A tight band knocks away everybody it touches. */
  private sweep(id: string, all: Player[]): void {
    const { sim } = this, { mode } = sim, speed = (p: Player): Point => (p.yankT > 0 ? { x: p.yankX * mode.yankSpeed, y: p.yankY * mode.yankSpeed } : { x: p.mx + p.vx, y: p.my + p.vy });
    for (const s of strandsOf(all, (p) => p)) {
      const tight = tension(s, mode);
      if (tight <= 0) continue;
      const { a, b } = s, bx = b.x - a.x, by = b.y - a.y, len = Math.hypot(bx, by), va = speed(s.from), vb = s.to ? speed(s.to) : knotOf(all.map(speed));
      for (const [other, o] of sim.state.players) {
        if (!sim.active(o) || o.yankT > 0 || sim.sameTeam(all[0], o)) continue;
        const t = ((o.x - a.x) * bx + (o.y - a.y) * by) / (len * len);
        // Not at the people themselves, but a knot counts.
        if (t < 0.08 || t > (s.to ? 0.92 : 1)) continue;
        const ox = o.x - a.x - bx * t, oy = o.y - a.y - by * t, off = Math.hypot(ox, oy);
        if (off > sim.rules.playerRadius + 0.12) continue;
        let nx = -by / len, ny = bx / len;
        const vo = speed(o), vx = va.x + (vb.x - va.x) * t - vo.x, vy = va.y + (vb.y - va.y) * t - vo.y;
        // Away from the band, or along with it when it hits right in the middle.
        if ((off > 0.1 ? nx * ox + ny * oy : nx * vx + ny * vy) < 0) { nx = -nx; ny = -ny; }
        const fast = Math.max(0, Math.min(1, (nx * vx + ny * vy) / 9));
        this.knock(other, nx, ny, mode.sweepKnock * (0.45 + 0.4 * fast + 0.35 * Math.min(1, tight)), id);
      }
    }
  }

  /** Somebody really fell. A group is only knocked off once all of them have, and that is one point. */
  fell(id: string, p: Player): void {
    const { sim } = this, mates = this.mates(id);
    p.falls++;
    this.emit({ k: "fall", id });
    if (!mates.every(([other, q]) => !q.alive || (q.fall > 0 && sim.meta.get(other)!.fell))) return;
    const by = this.blame(id), winner = sim.state.players.get(by);
    if (winner && sim.state.phase === "playing" && !sim.sameTeam(winner, p)) winner.kos++;
    this.emit({ k: "out", id, by });
  }
  /** Whose fault it is when the group of `id` falls now. "" = their own, or somebody who has left. */
  blame(id: string): string {
    const { sim } = this;
    // Dangling takes a while, so the last hit counts for a long time.
    const last = [id, ...this.mates(id).map(([other]) => other)].map((other) => sim.meta.get(other)!).reduce((a, b) => (b.lastHitAt > a.lastHitAt ? b : a));
    return sim.time - last.lastHitAt < sim.mode.hangTime + CREDIT && sim.state.players.has(last.lastHitBy) ? last.lastHitBy : "";
  }
}

import { HEX_FLOOR } from "../../core/shared/floor.ts";
import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { botThink, newBrain } from "./bots.ts";
import { hanging, holds, type Point } from "./group.ts";
import { IDLE, type Command, type ElasticState, type Fx, type Player } from "./schema.ts";
import { ElasticSim } from "./sim.ts";
import type { Content } from "./spec.ts";

// Practice before a match, in two small steps. First the others stand at the edge right in front of you, and your partner mirrors what you do
// on the other side of them: walk apart until the band is tight, and sweep. Then your partner goes over the edge, and waits for your yank.
// After that everybody plays, but softly. See "Practice" in CONTRIBUTING.md.

/** Seconds until a group is back, and how long the others only watch after you did it. */
const BACK = 0.7, BREATH = 3.2;
/** Until you know how it works a sweep throws them further, so that you see them go over the edge. */
const FAR = 1.7;
/** How far the others stand from the edge, how far you are behind them, and how far they are apart. */
const LEDGE = 1.7, BEHIND = 3, ASIDE = 0.75;
/** The camera, next to how far it is in the match. */
const CLOSE = 0.7;
/** This much air behind the edge, or they would land on the other side of a hole. */
const AIR = 4;
/** Your partner stops when you stop, or the band would pull you around. Seconds. */
const ALONG = 0.35;
/** How long after you did something it still counts as yours, and how long somebody may take to go over the edge. */
const YOURS = 0.5, FLIGHT = 3;
/** How long you stand still after your sweep, before your partner goes over the edge. */
const PAUSE = 0.7, RUSH = 6;
/** They are really back when they have stood on the floor for this long after your yank. */
const SAFE = 0.35;
/** This many seconds of walking apart is on purpose. */
const APART = 0.1;

/** A place at the edge. `f` points outwards and `s` along the edge. The two others stand around `x`, `y`. */
interface Place extends Point { f: Point; s: Point }

export class PracticeSim extends ElasticSim {
  private me = "";
  private place: Place | null = null;
  /** When you swept them, and when you could do everything. */
  private sweptAt = Infinity;
  private wokeAt = Infinity;
  /** You pulled your partner up, and how long they stand since then. */
  private pulled = false;
  private stood = 0;
  /** What you pressed last, and when. */
  private last: Command = IDLE;
  private movedAt = -99;

  /** Everybody in their place. `team` is your team in the match, so that you keep your colour. */
  begin(me: string, team: number): void {
    this.me = me; this.place = null; this.wokeAt = this.sweptAt = Infinity; this.pulled = false; this.stood = 0; this.apart = 0;
    this.loadLevel(); this.place = this.findPlace();
    this.startMatch();
    const mine = this.state.players.get(me)!.team, other = team === 1 ? 2 : 1;
    for (const p of this.state.players.values()) p.team = p.team === mine ? team : other;
    for (const id of this.state.players.keys()) this.spawn(id);
    for (const p of this.state.players.values()) p.shield = 0;
  }
  wake(): void {
    this.wokeAt = this.time;
    this.mode.sweepKnock /= FAR; this.mode.yankKnock /= FAR;
    for (const m of this.meta.values()) if (m.brain) m.brain = newBrain();
  }
  /** You swept somebody off, so now somebody has to be saved. */
  sweep(): void { this.sweptAt = Math.min(this.sweptAt, this.time); }
  /** You pulled your partner up. */
  pull(): void { this.pulled = true; this.stood = 0; }
  /** Your partner is back, and stays. */
  get saved(): boolean { return this.pulled && this.stood > SAFE; }
  /** What you learn now: 1 is to sweep, 2 is to save your partner, and after that everybody plays. */
  get step(): 1 | 2 | 3 { return this.wokeAt < Infinity ? 3 : this.sweptAt < Infinity ? 2 : 1; }
  /** The one who goes over the edge in the second step. */
  get partner(): string { return this.bands.mates(this.me)[0]?.[0] ?? ""; }
  /** They hang there until you did it, however long it takes. */
  override tick(dt: number): void {
    super.tick(dt);
    const p = this.state.players.get(this.partner), you = this.state.players.get(this.me);
    if (this.step !== 2 || !p || !you) return;
    if (holds(p) && p.yankT <= 0 && this.active(you)) {
      if (this.pulled) {
        // Back up. They walk to where there is floor all around, so that they do not slip off again right away.
        const to = this.at(0, -BEHIND), dx = to.x - p.x, dy = to.y - p.y, d = Math.hypot(dx, dy) || 1, k = Math.min(1, d) * RUSH * 0.7;
        p.mx = p.my = 0; p.vx = (dx / d) * k; p.vy = (dy / d) * k; this.stood += dt;
      } else if (this.time > this.sweptAt + PAUSE) {
        // They run for it, also when the others on the band hold them back.
        const f = this.place!.f; p.vx = f.x * RUSH; p.vy = f.y * RUSH;
      }
    } else this.stood = 0;
    if (!hanging(p) || !holds(you)) return;
    if (this.pulled && p.yankT <= 0) {
      // You stand right at the edge yourself, so your yank ends in the air. Then they climb the last bit.
      const to = this.at(0, -BEHIND), dx = to.x - p.x, dy = to.y - p.y, d = Math.hypot(dx, dy) || 1; p.x += (dx / d) * RUSH * dt; p.y += (dy / d) * RUSH * dt;
      if (this.solidAt(p.x, p.y)) p.hang = p.air = 0; else p.hang = this.mode.hangTime;
      return;
    }
    // You stand firm meanwhile, or their weight would slowly pull you over as well.
    p.hang = this.mode.hangTime; if (!you.yankT) you.vx = you.vy = 0;
  }
  /** How long you walked away from your partner since you last stood firm. Straight ahead is no way to stretch a band. */
  private apart = 0;
  /** Is what your band hits now really your sweep? Nobody of you is over the edge or on their way back. */
  get sweeps(): boolean { return this.apart > APART && [this.me, ...this.bands.mates(this.me).map(([id]) => id)].every((id) => { const p = this.state.players.get(id)!; return holds(p) && p.yankT <= 0; }); }
  /** Did you do something yourself just now? */
  get busy(): boolean { return this.time - this.movedAt < YOURS; }
  isRival(p: Player): boolean { return p.team !== this.state.players.get(this.me)?.team; }

  private at(s: number, f: number): Point { const P = this.place!; return { x: P.x + P.s.x * s + P.f.x * f, y: P.y + P.s.y * s + P.f.y * f }; }
  /** Where somebody belongs. You are to the left of them on the screen, and your partner to the right. */
  private home(id: string): Point {
    const p = this.state.players.get(id)!, group = [...this.state.players].filter(([, q]) => q.team === p.team), n = group.findIndex(([other]) => other === id);
    if (this.isRival(p)) return n < 2 ? this.at(n ? ASIDE : -ASIDE, 0) : this.at(0, 0.9);
    const mates = group.filter(([other]) => other !== this.me);
    return id === this.me ? this.at(-1.9, -BEHIND) : id === mates[0][0] ? this.at(1.9, -BEHIND) : this.at(0, -BEHIND - 1.6);
  }
  override spawn(id: string): void {
    super.spawn(id);
    if (!this.place) return;
    const p = this.state.players.get(id)!, at = this.home(id);
    if ([...this.state.players.values()].some((q) => q !== p && this.active(q) && Math.hypot(q.x - at.x, q.y - at.y) < 1.1)) return;
    p.x = at.x; p.y = at.y;
    const { f } = this.place, k = this.isRival(p) ? -1 : 1;
    p.aim = Math.atan2(f.y * k, f.x * k);
  }

  override apply(id: string, cmd: Command, dt: number): void {
    if (id === this.me) {
      this.last = cmd; if (cmd.mx || cmd.my || cmd.yank) this.movedAt = this.time;
      const p = this.state.players.get(id)!, S = this.place?.s;
      if (!holds(p) || p.yankT > 0) this.apart = 0; else if (S && Math.abs(cmd.mx * S.x + cmd.my * S.y) > 0.5) this.apart += dt;
    }
    super.apply(id, id === this.me || !this.place ? cmd : this.instead(id, cmd, dt), dt);
  }
  /** What a bot does here in place of what it wanted. */
  private instead(id: string, cmd: Command, dt: number): Command {
    const p = this.state.players.get(id)!, rival = this.isRival(p), stay = { ...IDLE, aim: p.aim };
    // Whoever you swept over the edge really falls, and then they join in.
    if (this.time > this.wokeAt + (rival ? BREATH : 0)) return cmd;
    if (!this.active(p) || this.state.timer < LOOK && !this.last.mx && !this.last.my) return stay;
    if (rival) return this.walkTo(p, this.home(id), 0.5, stay);
    const you = this.state.players.get(this.me)!;
    // If you go over the edge your partner pulls you back, as in the match.
    if (hanging(you)) return cmd;
    if (!this.active(you)) return stay;
    if (this.step === 2) return id === this.partner && this.time > this.sweptAt + PAUSE ? { ...stay, mx: this.place!.f.x, my: this.place!.f.y } : stay;
    if (this.time - this.movedAt > ALONG) return stay;
    return this.walkTo(p, this.beside(id, you), 1, stay);
  }
  private walkTo(p: Player, to: Point, fast: number, stay: Command): Command {
    const dx = to.x - p.x, dy = to.y - p.y, d = Math.hypot(dx, dy), k = d < 0.12 ? 0 : (Math.min(1, d / 0.5) * fast) / d;
    // Never off the floor.
    if (k && !this.safeAt(p.x + (dx / d) * 0.7, p.y + (dy / d) * 0.7)) return stay;
    return { ...stay, mx: dx * k, my: dy * k, aim: k && fast > 0.9 ? Math.atan2(dy, dx) : p.aim };
  }
  /** Your partner is on the other side and as far out as you are. The band hangs loose until you walk away from them: then they help to make it tight. The third one stays behind, so that the bands make a V. */
  private beside(id: string, you: Player): Point {
    const P = this.place!, dx = you.x - P.x, dy = you.y - P.y, s = dx * P.s.x + dy * P.s.y, f = dx * P.f.x + dy * P.f.y, L = this.mode.bandLength;
    const mates = [...this.state.players].filter(([other, q]) => q.team === you.team && other !== this.me);
    if (id !== mates[0][0]) return this.at(0, Math.min(f, 0.4) - 2.4);
    return this.at(-(s > 0 ? 1 : -1) * (this.apart > APART ? Math.max(1.9, Math.min(L * 0.75, L + 1 - Math.abs(s))) : 1.9), Math.min(f, 0.8));
  }

  /** A straight piece of edge with floor in front of it. Upwards on the screen is best, because thumbs cover the lower half. */
  private findPlace(): Place {
    const { tiles } = HEX_FLOOR;
    let most = -Infinity, best: Place = { x: 0, y: 0, f: { x: 0, y: -1 }, s: { x: 1, y: 0 } };
    for (const t of tiles) {
      if (!this.solidAt(t.x, t.y)) continue;
      for (let n = 0; n < 24; n++) {
        const way = (n / 24) * Math.PI * 2, f = { x: Math.cos(way), y: Math.sin(way) }, s = { x: -f.y, y: f.x }, on = (a: number, b: number) => this.solidAt(t.x + f.x * b + s.x * a, t.y + f.y * b + s.y * a);
        let out = 0; while (out < 3 && on(0, out)) out += 0.1;
        if (out >= 3) continue;
        let score = -Math.abs(Math.atan2(Math.cos(way), -Math.sin(way))) * 14;
        // Air behind the edge.
        for (let b = 0.3; b < AIR; b += 0.5) if (on(0, out + b)) { score -= 40; break; }
        // As far to the edge for both of them.
        for (const a of [-ASIDE, ASIDE]) { let far = out - 1.6; while (far < out + 1.6 && on(a, far)) far += 0.1; score -= Math.abs(far - out) * 5; }
        // Floor below everybody's feet.
        for (let a = -3.5; a <= 3.5; a += 0.5) for (let b = -LEDGE - BEHIND - 1.5; b <= -LEDGE; b += 0.5) if (!on(a, out + b)) score -= 2;
        if (score > most) { most = score; best = { x: t.x + f.x * (out - LEDGE), y: t.y + f.y * (out - LEDGE), f, s }; }
      }
    }
    return best;
  }
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: ElasticState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const { name, skin, color, cls, team } = live.players.get(me)!, copy = structuredClone(content), { mode, level } = live, m = copy.modes[mode];
  // Without an end, and the floor stays.
  Object.assign(m, { countdown: 0, timeLimit: 0, koTarget: 1e9, crumbleAfter: 0, respawn: true, sweepKnock: m.sweepKnock * FAR, yankKnock: m.yankKnock * FAR });
  copy.world.main.respawnDelay = BACK;
  // Closer by than in the match, because everything happens in one spot.
  copy.view.main.height *= CLOSE;
  Object.assign(copy.bots.main, { reaction: 0.45, yanks: 0.25, tactics: 0.3 });
  /** Who you hit yourself, and when. */
  const swept = new Map<string, number>();
  /** Your partner was over the edge a moment ago. */
  let low = false;
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      const sim = used ?? new PracticeSim({ content: copy, rng: rngFrom(42), emit });
      if (!used) {
        sim.toLobby();
        sim.setMode(mode); sim.setLevel(level);
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color, cls });
        // Your partner, and one other group.
        sim.setBots(Math.floor(m.groupSize) * 2 - 1);
      }
      sim.begin(me, team); swept.clear(); low = false;
      return sim;
    },
    // Whoever falls is back by themselves, so it never has to begin again.
    over: (sim) => sim.state.phase !== "playing",
    got(sim, fx) {
      if (sim.step === 2) {
        // Only a yank that really brings your partner back.
        const p = sim.state.players.get(sim.partner);
        if (low && fx.some((f) => f.k === "yank" && f.id === me && f.to.includes(sim.partner))) sim.pull();
        low = !!p && hanging(p);
        if (sim.saved) { sim.wake(); return true; }
        return false;
      }
      for (const f of fx) if (f.k === "hit" && sim.busy && sim.sweeps) { const p = sim.state.players.get(f.id), by = sim.state.players.get(f.by); if (p && by && sim.isRival(p) && !sim.isRival(by)) swept.set(f.id, sim.time); }
      for (const [id, at] of swept) {
        const p = sim.state.players.get(id);
        if (p && sim.time - at < FLIGHT && (p.hang > 0 || p.fall > 0)) { sim.sweep(); return false; }
      }
      return false;
    },
  }, show);
}

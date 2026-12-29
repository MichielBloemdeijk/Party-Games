import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { newBrain } from "./bots.ts";
import { ladderOf } from "./goals.ts";
import type { Spot } from "./level.ts";
import { IDLE, type Fx, type PaintState, type Player } from "./schema.ts";
import { PaintSim } from "./sim.ts";
import type { Content } from "./spec.ts";

// Practice before a match: somebody stands in the open right in front of you, and you splat them. After that they shoot back.
// It is in the same place as the match, so nothing has to be built again. See "Practice" in CONTRIBUTING.md.

/** Seconds until you are back, and how long you are safe then. */
const BACK = 0.8, SAFE = 1.5;
/** What a hit on you does here, next to what it does in the match. */
const SOFT = 0.35;
/** How far away the first one stands. */
const NEAR = 6.5, FAR = 9.5;
interface Stand extends Spot { aim: number }

export class PracticeSim extends PaintSim {
  /** You splatted somebody, so from now on the others play too. */
  private awake = false;
  private me = "";
  private stands: Stand[] | null = null;

  /** You, and everybody in front of you. */
  begin(me: string): void {
    this.me = me; this.awake = false;
    // First the field itself, because the match may be somewhere else than the last one.
    this.loadLevel(); this.stands = this.open();
    this.content.world.main.spawnShield = 0;
    this.startMatch();
  }
  wake(): void {
    this.awake = true; this.state.botMode = "fight"; this.content.world.main.spawnShield = SAFE;
    for (const [id, m] of this.meta) if (id !== this.me) m.brain = newBrain();
  }
  override spawn(id: string): void {
    super.spawn(id);
    const at = !this.awake && this.stands?.[this.standOf(id)], p = this.state.players.get(id)!;
    if (at) { p.x = at.x; p.y = at.y; p.aim = p.face = at.aim; }
  }
  private standOf(id: string): number { return id === this.me ? 0 : 1 + [...this.state.players.keys()].filter((k) => k !== this.me).indexOf(id); }

  override hurt(...[id, dx, dy, knock, damage, by, ...rest]: Parameters<PaintSim["hurt"]>): void {
    super.hurt(id, dx, dy, knock, id === this.me && by !== id && !this.mode.oneHit ? damage * SOFT : damage, by, ...rest);
  }

  override tick(dt: number): void {
    // Until you know how it works they only walk up and down a little.
    if (!this.awake && this.me) for (const [id, m] of this.meta) {
      if (id === this.me) continue;
      m.brain = null;
      const p = this.state.players.get(id)!, t = this.time - this.since, side = t > LOOK && p.alive ? Math.cos((t - LOOK) * 1.7 + this.standOf(id)) * 0.35 : 0;
      this.apply(id, { ...IDLE, aim: p.aim, mx: -Math.sin(p.aim) * side, my: Math.cos(p.aim) * side }, dt);
    }
    super.tick(dt);
  }
  private since = 0;
  override loadLevel(): void { super.loadLevel(); this.since = this.time; }

  /** Where you can see somebody well: nothing in between, and room to step aside for both of you. */
  private open(): Stand[] {
    const spots = this.field.open, free = (a: Spot, b: Spot, side = 0) => {
      const d = Math.hypot(b.x - a.x, b.y - a.y) || 1, x = (-(b.y - a.y) / d) * side, y = ((b.x - a.x) / d) * side;
      return [0.35, 1.4].every((z) => this.clear(a.x, a.y, z, b.x + x, b.y + y, z));
    };
    let best: [Spot, Spot] = [spots[0], spots[1] ?? spots[0]], most = -Infinity;
    for (const a of spots) for (const b of spots) {
      const d = Math.hypot(b.x - a.x, b.y - a.y);
      if (d < NEAR || d > FAR || !free(a, b)) continue;
      // Nothing large in the corner of your eye either.
      const way = Math.atan2(b.y - a.y, b.x - a.x), wide = [-0.8, -0.45, 0.45, 0.8].filter((o) => free(a, { x: a.x + Math.cos(way + o) * 5, y: a.y + Math.sin(way + o) * 5 })).length;
      const score = wide * 3 + [-1.6, 1.6].filter((s) => free(a, b, s) && free(b, a, s)).length * 4 - Math.hypot(a.x + b.x, a.y + b.y) * 0.05 - Math.abs(d - 8);
      if (score > most) { most = score; best = [a, b]; }
    }
    const [a, b] = best, look = Math.atan2(b.y - a.y, b.x - a.x), rest: Spot[] = [];
    // The others are further away, one on each side if there is room.
    for (const side of [-1, 1]) {
      let top = -Infinity, pick = b;
      for (const c of spots) {
        const d = Math.hypot(c.x - a.x, c.y - a.y), off = Math.atan2(Math.sin(Math.atan2(c.y - a.y, c.x - a.x) - look), Math.cos(Math.atan2(c.y - a.y, c.x - a.x) - look)) * side;
        if (d < FAR + 1 || Math.hypot(c.x - b.x, c.y - b.y) < 3) continue;
        const score = (free(a, c) ? 20 : 0) - Math.abs(off - 0.4) * 12 - Math.abs(d - 13);
        if (score > top) { top = score; pick = c; }
      }
      rest.push(pick);
    }
    return [{ ...a, aim: look }, ...[b, ...rest].map((s) => ({ ...s, aim: Math.atan2(a.y - s.y, a.x - s.x) }))];
  }
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: PaintState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const { name, skin, color, cls } = live.players.get(me)! as Player, copy = structuredClone(content), { mode, level } = live;
  // Everybody against you, without an end and without rewards. One hit stays one hit, and you hold what the match starts with. One Ball Left would leave you without paint.
  const M = copy.modes[mode], kit = M.goal === "ladder" ? ladderOf(copy)[0] ?? "" : M.goal === "sticks" ? M.kit : "";
  Object.assign(M, { goal: "splats", kit, fill: 0, winBy: "none", teams: 0, countdown: 0, timeLimit: 0, respawn: true, respawnDelay: BACK, streaks: false });
  copy.streaks.main.prizeEvery = 0; copy.abilities.main.on = false;
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      const sim = used ?? new PracticeSim({ content: copy, rng: rngFrom(42), emit });
      if (!used) {
        sim.toLobby();
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color, cls });
        sim.setBots(3); sim.setBotLevel("easy"); sim.state.mode = mode; sim.state.level = level;
      }
      sim.begin(me);
      return sim;
    },
    // You come back by yourself, so it never has to begin again.
    over: (sim) => sim.state.phase !== "playing",
    got(sim, fx) {
      const did = fx.some((f) => f.k === "out" && f.by === me && f.id !== me);
      if (did) sim.wake();
      return did;
    },
  }, show);
}

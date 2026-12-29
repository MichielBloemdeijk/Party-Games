import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { newBrain } from "./bots.ts";
import { seatAt } from "./move.ts";
import { IDLE, type BusState, type Fx } from "./schema.ts";
import { BusSim } from "./sim.ts";
import type { Content } from "./spec.ts";

// Practice before a match: an empty wheel right in front of you, and a bus full of people to throw against the side.
// After that they want the wheel too, and somebody presses STOP. See "Practice" in CONTRIBUTING.md.

/** How far you stand from the wheel. */
const NEAR = 4.2;
/** Seconds before somebody shows you how it goes, how long they drive, and how often they do it. */
const SHOW = 7, DRIVES = 3.4, TIMES = 3;

export class PracticeSim extends BusSim {
  /** You threw somebody, so from now on the others play too. */
  private awake = false;
  private me = "";
  private usual = 1;
  /** Who shows how it goes, since when they drive, and when they may. */
  private guide = ""; private from = 0; private next = SHOW; private shown = 0;

  begin(me: string): void {
    this.me = me; this.awake = false; this.guide = ""; this.from = 0; this.next = LOOK + SHOW; this.shown = 0;
    this.content.bell.main.rest = this.content.bell.main.late = 9999; this.content.bell.main.end = 1;
    // Every swing is a hard one, also when you never drive straight.
    this.usual = this.content.wheel.main.load; this.content.wheel.main.load = 0.4;
    this.startMatch();
    for (const m of this.meta.values()) m.brain = null;
  }
  wake(): void {
    const s = this.state, B = this.content.bell.main;
    this.awake = true; B.rest = B.late = 3.5; this.again(); this.content.wheel.main.load = this.usual; s.since = s.time;
    for (const [id, m] of this.meta) if (id !== this.me) m.brain = newBrain(this.rng);
  }
  /** You in front, and the others in the middle, where a swing takes them all. */
  override spawn(id: string): void {
    super.spawn(id);
    if (this.awake) return;
    const s = this.state, p = s.players.get(id)!, others = [...s.players.keys()].filter((k) => k !== this.me), i = others.indexOf(id);
    if (id === this.me) { p.x = s.long / 2 - 0.85 - NEAR; p.y = 0.2; } else { p.x = -1.2 - i * 1.1; p.y = [-1, 1.1, -0.2][i % 3]; }
    p.aim = 0;
  }
  /** You do nothing: somebody walks to the wheel, swings everybody around, and is thrown out again. Then it is your turn. */
  private demo(): void {
    const s = this.state, me = s.players.get(this.me), w = s.wheels[0]; if (!me || !w) return;
    const [x, y] = seatAt(0, s.long), yours = me.seat > 0 || Math.hypot(me.x - x, me.y - y) < NEAR - 1.4;
    if (!this.guide) { if (yours) this.next = s.time + SHOW; else if (s.time > this.next && this.shown < TIMES) { this.guide = [...s.players.keys()].find((k) => k !== this.me) ?? ""; this.from = 0; } return; }
    if (w.driver === this.guide) this.from ||= s.time;
    if (yours || (this.from && s.time > this.from + DRIVES)) { if (w.driver === this.guide) this.toss(0, ""); this.guide = ""; this.shown++; this.next = s.time + SHOW; }
  }
  private lead(id: string): typeof IDLE {
    const s = this.state, p = s.players.get(id)!, [x, y] = seatAt(0, s.long), dx = x - p.x, dy = y - p.y, d = Math.hypot(dx, dy) || 1;
    return p.seat ? { ...IDLE, my: (s.time - this.from) % 1.5 > 0.8 ? (Math.floor((s.time - this.from) / 1.5) % 2 ? -1 : 1) : 0 } : { ...IDLE, mx: dx / d, my: dy / d };
  }
  override tick(dt: number): void {
    // Without a brain they only stand there, but the bus throws them like everybody else.
    if (!this.awake) for (const id of this.state.players.keys()) if (id !== this.me) this.apply(id, id === this.guide ? this.lead(id) : IDLE, dt);
    if (!this.awake) this.demo();
    super.tick(dt);
    // Nobody waits for you to be ready: only the wheel does.
    if (!this.awake) this.state.since = this.state.time;
  }
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: BusState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const { name, skin, color } = live.players.get(me)!, copy = structuredClone(content), { mode, level, seed } = live;
  Object.assign(copy.modes[mode], { countdown: 0, timeLimit: 3600, rides: 1, longest: 3600, twists: "" });
  // Nothing else in the way: suitcases are for later.
  copy.world.main.cases = 0;
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      const sim = used ?? new PracticeSim({ content: copy, rng: rngFrom(42), emit });
      if (!used) {
        sim.toLobby();
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color });
        sim.setBots(3); sim.setBotLevel("easy"); sim.state.mode = mode; sim.state.level = level;
      }
      sim.begin(me); sim.state.seed = seed;
      return sim;
    },
    // You come back by yourself, so it never has to begin again.
    over: (sim) => sim.state.phase !== "playing",
    got(sim, fx) {
      const did = sim.state.time > LOOK * 0.4 && fx.some((f) => f.k === "splat" && f.by === me && f.id !== me);
      if (did) sim.wake();
      return did;
    },
  }, show);
}

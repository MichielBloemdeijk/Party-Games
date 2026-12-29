import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { cruise, newBrain } from "./bots.ts";
import { put, stageOf } from "./drive.ts";
import { lineAt, lineOf, type Corner } from "./line.ts";
import { IDLE, type Command, type Fx, type Player, type RaceState } from "./schema.ts";
import { RaceSim } from "./sim.ts";
import type { Content } from "./spec.ts";
import { ahead, along, nearest, type Track } from "./track.ts";

// Practice before a race: one corner and the straight after it, on the track of the race. You drift once, that fills your battery, and with that you
// boost past somebody. After that the others drive too. See "Practice" in CONTRIBUTING.md.

/** Metres of road before the corner, and how fast you come. You stand still first, so that you can look. */
const BEFORE = 78, SPEED = 34;
/** Seconds to look when it is not the first time. */
const AGAIN = 1;
/** You get this much more road after the corner. Then you missed it, and it begins again. */
const MISSED = 50, FAR = 420;
/** The battery once you drifted, and seconds of boosting that count. */
const FULL = 100, BOOSTED = 0.35;
/** Where the others are, in metres after the corner. */
const OTHERS = [58, 125, 180];

/** The corner that shows it best: road before it, a straight after it, and not too tight. */
export function schoolOf(t: Track, all: readonly Corner[]): Corner {
  let best = all[0], most = -Infinity;
  all.forEach((c, i) => {
    const end = c.s + c.long, from = all[(i + all.length - 1) % all.length], before = ahead(t, from.s + from.long, c.s), after = ahead(t, end, all[(i + 1) % all.length].s), main = t.paths[0];
    let flat = 0; for (let d = -BEFORE; d < c.long + 60; d += 4) if (main.hole[nearest(main, c.s + d)]) flat++;
    const score = Math.min(before, BEFORE + 10) * 0.9 + Math.min(after, 150) * 0.5 - Math.abs(Math.min(c.angle, 3) - 1.15) * 60 - flat * 200 - Math.max(0, c.tight - 0.032) * 5000;
    if (score > most) { most = score; best = c; }
  });
  return best;
}

export class PracticeSim extends RaceSim {
  /** 1: drift through this corner. 2: boost past somebody. 3: you know it. */
  step: 1 | 2 | 3 = 1;
  corner!: Corner;
  /** Seconds since you stood here, and how long you stand. */
  since = 0; wait = LOOK;
  /** Seconds that you boosted in step 2. */
  boosted = 0;
  /** You had sparks in this try, and the drift is over. Also when a wall ended it: you know how it works. */
  sparked = false; private had = false;
  private me = ""; private set = false;

  /** You before the corner, or behind somebody when you know the corner already. */
  begin(me: string, first: boolean): void {
    this.me = me; this.since = 0; this.boosted = 0; this.sparked = this.had = false; this.wait = first ? LOOK : AGAIN;
    if (first) this.step = 1;
    this.set = false; this.startMatch();
    this.corner = schoolOf(this.track, lineOf(this.track, this.content.drive.main).corners);
    this.set = true;
    for (const id of this.state.players.keys()) this.spawn(id);
    // No lights and no waiting: the race is going on already.
    this.state.stage = "race"; this.state.clock = 9; this.ranks.time = 9;
  }
  wake(): void {
    this.step = 3;
    for (const [id, m] of this.meta) if (id !== this.me) m.brain = newBrain(this.rng);
  }
  get end(): number { return this.corner.s + this.corner.long; }
  /** Metres that you drove since the end of the corner, below 0 before it. */
  get beyond(): number { const p = this.state.players.get(this.me)!; return ahead(this.track, this.end, p.path ? this.end : p.s); }

  override spawn(id: string): void {
    super.spawn(id);
    if (!this.set) return;
    const p = this.state.players.get(id)!, m = this.meta.get(id)!, t = this.track, L = t.length, n = [...this.state.players.keys()].filter((k) => k !== this.me).indexOf(id);
    m.brain = null;
    const s = id === this.me ? (this.step === 1 ? this.corner.s - BEFORE : this.end + 6) : this.end + OTHERS[n % OTHERS.length], half = along(t.paths[0], t.paths[0].half, s) - 2.4;
    put(p, t, s, id === this.me ? Math.max(-half, Math.min(half, lineAt(t, lineOf(t, this.content.drive.main), s))) : (n % 2 ? 1 : -1) * Math.min(half, 2.6));
    p.power = this.step === 1 ? 20 : FULL; p.ghost = 0;
    // Metres since the start line, counted from where you begin: the others are further, also when the line is in between.
    const from = (((this.corner.s - BEFORE) % L) + L) % L;
    this.ranks.add(id, p, from + ahead(t, from, s));
  }

  override apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id);
    if (id === this.me && p) {
      if (this.since < this.wait) { p.steer = 0; return; }
      if (this.since < this.wait + dt && cmd.gas) { p.vx = Math.cos(p.aim) * SPEED; p.vy = Math.sin(p.aim) * SPEED; }
    }
    super.apply(id, cmd, dt);
    if (id === this.me && p?.boosting && this.step === 2) this.boosted += dt;
  }
  override tick(dt: number): void {
    this.since += dt;
    // Until you know how it works they wait for you, and then they drive slowly.
    if (this.step < 3 && this.set) for (const [id, m] of this.meta) if (id !== this.me && !m.brain) { const p = this.state.players.get(id)!; this.apply(id, this.step === 2 && this.since > this.wait ? cruise(this, p) : { ...IDLE, brake: true }, dt); }
    super.tick(dt);
    // Empty before you are past somebody? Then you get another one, because the lesson says to boost.
    if (this.set && this.step === 2) { const p = this.state.players.get(this.me); if (p && p.power < 6 && !this.passed) p.power = FULL; }
    if (this.set && this.step === 1) { if (this.sparks) this.had = true; else if (this.had && !this.state.players.get(this.me)?.drift) this.sparked = true; }
  }
  /** You drifted: the battery is full, and somebody is right in front of you. */
  drifted(): void { this.step = 2; this.boosted = 0; this.since = 99; const p = this.state.players.get(this.me)!; p.power = Math.max(p.power, FULL); }
  /** Somebody is behind you now who was in front. */
  get passed(): boolean { const mine = this.ranks.runs.get(this.me)?.far ?? 0; return [...this.ranks.runs].some(([id, r]) => id !== this.me && r.far < mine - 2); }
  /** What to do now, for the screen. */
  get sparks(): number { const p = this.state.players.get(this.me)!; return p.drift ? stageOf(this.content.drive.main, p.spark) : 0; }
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: RaceState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const { name, skin, color, cls } = live.players.get(me)! as Player, copy = structuredClone(content), { mode, level } = live;
  // One endless race without help for whoever is behind, because everybody is close here.
  Object.assign(copy.modes[mode], { winBy: "none", countdown: 0, timeLimit: 0, races: 1, items: false }); copy.world.main.catchUp = 0; copy.world.main.loneTime = Infinity;
  // A little kinder than the race: the first sparks come sooner, and the tyres hold better.
  copy.drive.main.stage1 *= 0.75; for (const c of Object.values(copy.classes)) c.grip *= 1.22;
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      const sim = used ?? new PracticeSim({ content: copy, rng: rngFrom(42), emit });
      if (!used) {
        sim.toLobby();
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color, cls });
        sim.setBots(3); sim.setBotLevel("easy"); sim.state.mode = mode; sim.state.level = level;
      }
      sim.begin(me, !used);
      return sim;
    },
    over: (sim) => (sim.step === 1 ? sim.beyond > MISSED && sim.beyond < FAR : sim.step === 2 ? sim.beyond > FAR && sim.beyond < FAR + 200 : false),
    got(sim, fx) {
      if (sim.step === 1 && (sim.sparked || fx.some((f) => f.k === "drift" && f.id === me && f.n > 0))) sim.drifted();
      if (sim.step !== 2 || sim.boosted < BOOSTED || !sim.passed) return false;
      sim.wake();
      return true;
    },
  }, show);
}

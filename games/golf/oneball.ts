import { MAX_PLAYERS, NUM_COLORS } from "../../core/shared/config.ts";
import { BOT_NAMES } from "../../core/shared/match.ts";
import { allows, splitsOf } from "../../core/shared/split.ts";
import { lies } from "./ball.ts";
import { outcome, timed, ways } from "./bots.ts";
import type { Hole } from "./course.ts";
import { IDLE, PREDICTED, STAGE, type Command, type GolfState, type Player } from "./schema.ts";
import { GolfSim } from "./sim.ts";
import type { Content } from "./spec.ts";

// One Ball: two people on one ball. One aims and the other sets the power, at the same time. When both have let go it rolls, and then they swap.
// `team` says who belong together. The first of the two has the real ball, and the other one gets a copy of everything about it.

export const PART = { aim: 1, power: 2 } as const;
/** There is always another pair to beat. */
const LEAST = 2;
/** How hard it goes when nobody said how hard, and how much longer the first shot on a hole may take. */
const LAZY = 0.4, FIRST = 3;
/** After this many shots in which somebody did nothing, a bot does their part until they touch the screen. */
const ASLEEP = 2;
/** Two bots take this much longer than one, like people who have to agree. */
const SLOW = 1.35;
/** What both of them have in common. */
const SHARED = [...PREDICTED, "ghost", "came", "got", "firsts", "place", "kos", "falls", "until"] as const;

/** Which turn it is, so that what somebody did for the last shot does not count for the next one. */
export const turnOf = (s: { hole: number }, p: { shots: number }): number => (s.hole * 64 + p.shots) & 255;
/** The way to go, for as long as nobody aims. */
const ahead = (h: Hole, p: Player): number => { const to = ways(h, p).at(-1) ?? h.cup; return Math.atan2(to.y - p.y, to.x - p.x); };
export const paired = (mode?: { teams: number }): boolean => (mode?.teams ?? 0) >= 2;
/** The two on one ball, first the one who has it. */
export function pairOf(s: GolfState, id: string): [string, Player][] {
  const p = s.players.get(id), out: [string, Player][] = []; if (!p?.inGame || !p.team) return p ? [[id, p]] : [];
  for (const one of s.players) if (one[1].inGame && one[1].team === p.team) out.push(one);
  return out;
}

/** What a pair agreed on for the next shot. */
interface Plan { aim: number; aimed: boolean; power: number | null; /** The ball lies still, and the clock runs. */ begun: boolean; /** The first of them let go, so the other has less time left. */ hurried: boolean }
const fresh = (): Plan => ({ aim: 0, aimed: false, power: null, begun: false, hurried: false });

/** How somebody plays their part: a bot, or a person in the simulated matches of arena.ts. The words are those of the bots in spec.ts. */
export interface Manner { think: number; least: number; first: number; timing: number; late: number; tries: number; wobble: number; sloppy: number; spread: number }

/** Plays one half of a pair. It waits until its partner has aimed, and then picks what fits. */
class Mate {
  readonly skill: number; private rng: () => number;
  private wait = -1; private left = 0; private best: { aim: number; power: number; end: number } | null = null;
  /** The aim that it is looking for a power for, and the powers it still has to try. */
  private seen = NaN; private tries: number[] = []; private want = LAZY; private end = Infinity; private look = 0;
  constructor(skill: number, rng: () => number) { this.skill = skill; this.rng = rng; }
  begin(): void { this.wait = -1; this.best = null; this.left = 0; this.seen = NaN; this.tries = []; this.want = LAZY; this.end = Infinity; this.look = 0; }
  private worse(B: Manner): number { return 1 + B.spread * (1 - this.skill * 2); }
  private off(B: Manner): number { return (this.rng() + this.rng() + this.rng() - 1.5) * this.worse(B); }

  /** `quick`: somebody waits for it. */
  aim(sim: GolfSim, p: Player, me: Player, plan: Plan, B: Manner, quick: boolean, dt: number): void {
    if (me.set) return;
    const { rng } = this, h = sim.hole, k = this.worse(B);
    if (this.wait < 0) { this.wait = Math.max(B.least, B.think * (0.4 + k * 0.6) * (0.75 + rng() * 0.5)) * (quick ? 0.7 : 1) + (p.shots ? 0 : B.first); this.left = Math.max(1, Math.round(B.tries / k)); this.best = null; }
    this.wait -= dt;
    if (this.left > 0) {
      const seen = ways(h, p), near = Math.hypot(h.cup.x - p.x, h.cup.y - p.y);
      for (let n = 0; n < 2 && this.left > 0; n++, this.left--) {
        const goal = seen.length ? seen[seen.length - 1 - Math.floor(rng() ** 2 * seen.length)] : null, wild = !goal || rng() < 0.25;
        const aim = wild ? rng() * Math.PI * 2 : Math.atan2(goal.y - p.y, goal.x - p.x) + (rng() - 0.5) * 0.12, power = near < 10 && !wild ? 0.12 + rng() * 0.55 : 0.25 + rng() * 0.75;
        const end = outcome(p, aim, power, h, sim.rules, p.t + Math.max(0, this.wait) + 0.8);
        if (!this.best || end < this.best.end) this.best = { aim, power, end };
      }
      // Its partner sees it think.
      if (this.best && !this.left) { plan.aim = this.best.aim; plan.aimed = true; }
    }
    if (this.wait > 0 || !this.best) return;
    plan.aim = this.best.aim + this.off(B) * B.wobble; plan.aimed = me.set = true;
  }

  /** It already shows how hard it would hit, so its partner sees where the ball goes while they turn. */
  power(sim: GolfSim, p: Player, me: Player, plan: Plan, B: Manner, ready: boolean, dt: number): void {
    if (me.set) return;
    const h = sim.hole; this.look -= dt;
    // The last look is at how they really let go.
    if (this.look <= 0 && !this.tries.length && plan.aimed && !(Math.abs(plan.aim - this.seen) < 0.015)) {
      this.seen = plan.aim; this.end = Infinity; this.look = 0.35;
      const many = Math.max(5, Math.round(B.tries * 0.6)); this.tries = Array.from({ length: many }, (_, i) => 0.06 + 0.94 * ((i + this.rng()) / many) ** 1.4);
      if (ready) this.wait = -1;
    }
    for (let n = 0; n < 2 && this.tries.length; n++) { const power = this.tries.pop()!, end = outcome(p, this.seen, power, h, sim.rules, p.t + Math.max(0.3, this.wait)); if (end < this.end - 0.01) { this.end = end; this.want = power; } }
    if (plan.aimed) plan.power = (plan.power ?? 0) + (this.want - (plan.power ?? 0)) * Math.min(1, dt * 7);
    if (!ready || this.tries.length) return;
    if (this.wait < 0) this.wait = Math.max(0.45, B.think * 0.3 * (0.75 + this.rng() * 0.5)) + (timed(h, p) ? B.timing : 0);
    if ((this.wait -= dt) > 0) return;
    plan.power = Math.min(1, Math.max(0, this.want * (1 + this.off(B) * B.sloppy))); me.set = true;
  }
}

/** Golf, that also knows how to play with pairs. In every other mode it does nothing. */
export class OneBall extends GolfSim {
  private plans = new Map<number, Plan>();
  private mates = new Map<string, Mate>();
  /** For how many shots in a row somebody did nothing. */
  private naps = new Map<string, number>();
  /** How many bots the host asked for, and how many pairs this match began with. 0 in the lobby. */
  private asked = 0; private playing = 0;
  /** People who are played by a program in the simulated matches of arena.ts, and how. */
  readonly manners = new Map<string, Manner>();

  get pairs(): boolean { return paired(this.mode); }
  private get people(): number { let n = 0; for (const p of this.state.players.values()) if (p.inGame && !p.bot) n++; return n; }

  // ---------------------------------------------------------------- who belong together

  override get teams(): number { return this.pairs ? Math.min(MAX_PLAYERS / 2, Math.max(LEAST, this.playing || this.chosen || Math.ceil((this.people + (this.asked ?? 0)) / 2), Math.ceil(this.people / 2))) : super.teams; }
  /** How many pairs the host asked for, or 0. */
  private get chosen(): number { const { split } = this.state; return split >= LEAST && allows(this.mode, split) ? split : 0; }
  override setSplit(split: number, mode?: string): void {
    const playing = this.playing; this.playing = 0;
    super.setSplit(split, mode);
    if (this.state.phase !== "lobby") this.playing ||= playing; else if (this.pairs) this.fill();
  }
  protected override get balls(): Iterable<[string, Player]> {
    if (!this.pairs) return super.balls;
    const seen = new Set<number>();
    return [...this.state.players].filter(([, p]) => p.inGame && !seen.has(p.team) && seen.add(p.team));
  }
  override balanceTeams(): void {
    if (!this.pairs) return super.balanceTeams();
    const n = this.teams, size = Array<number>(n + 1).fill(0), live = this.state.phase !== "lobby", lost: Player[] = [];
    // People choose first, and bots take what is left.
    for (const p of [...this.state.players.values()].filter((q) => q.inGame).sort((a, b) => +a.bot - +b.bot)) if (p.team >= 1 && p.team <= n && (!p.bot || live) && size[p.team] < 2) size[p.team]++; else lost.push(p);
    // Whoever comes alone joins somebody who is alone.
    for (const p of lost) { let best = 0; for (let t = 1; t <= n; t++) if (size[t] < 2 && (!best || (p.bot ? size[t] < size[best] : size[t] > size[best]))) best = t; p.team = best || 1; size[p.team]++; }
  }
  /** Brings or removes bots until everybody has a partner. */
  private fill(): void {
    const n = this.teams, s = this.state; if (s.phase !== "lobby") this.playing = n;
    const count = Math.max(0, n * 2 - this.people), bots = [...s.players].filter(([, p]) => p.bot).map(([id]) => id);
    if (s.players.size - bots.length + count <= MAX_PLAYERS) super.setBots(count);
    else {
      // Whoever only watches counts for the limit of the core, but their place on the ball still has to be taken.
      s.botCount = count;
      while (bots.length > count) this.removePlayer(bots.pop()!);
      for (let i = bots.length; i < count; i++) { const used = new Set([...s.players.values()].map((p) => p.name)); this.addPlayer(`bot${this.nextId++}`, BOT_NAMES.find((name) => !used.has(name)) ?? "Bot", true); }
    }
    this.balanceTeams();
  }
  /** The host changes the number of bots by one, but a pair comes and goes as a whole. */
  override setBots(count: number): void {
    if (!this.pairs) { this.asked = count; return super.setBots(count); }
    const pairs = (count + this.people) / 2, wish = count < this.state.botCount ? Math.floor(pairs) : Math.ceil(pairs);
    // The number of pairs that was chosen moves along.
    if (this.chosen) this.state.split = Math.max(LEAST, Math.min(Math.max(...splitsOf(this.mode)), wish));
    this.asked = Math.max(0, 2 * wish - this.people); this.playing = 0;
    this.fill();
  }
  override setMode(mode: string): void {
    const was = this.pairs; if (!Object.hasOwn(this.content.modes, mode)) return;
    this.playing = 0;
    super.setMode(mode);
    if (was && !this.pairs) super.setBots(this.asked);
  }
  override addPlayer(id: string, name: string, bot = false): Player {
    const p = super.addPlayer(id, name, bot); if (!this.pairs) return p;
    if (!bot && p.color >= NUM_COLORS) { const spare = [...this.state.players.values()].find((q) => q.bot && q.color < NUM_COLORS); if (spare) this.setProfile(id, { color: spare.color }); }
    if (!bot && this.state.phase === "lobby") this.fill();
    return p;
  }
  /** Somebody joins the running match, in the place of a bot. */
  override enter(id: string): void {
    const p = this.state.players.get(id);
    if (this.pairs && p && !p.bot && !p.inGame) {
      // Preferably with who they played with, and otherwise with somebody who plays with a bot.
      const bots = [...this.state.players].filter(([, q]) => q.bot && q.inGame), spare = bots.find(([, q]) => q.team === p.team) ?? bots.find(([o]) => pairOf(this.state, o).some(([, q]) => !q.bot)) ?? bots.at(-1);
      p.kos = 0; p.part = 0; p.set = false;
      if (spare) { p.team = spare[1].team; p.part = spare[1].part; this.removePlayer(spare[0]); } else p.team = 0;
      p.inGame = true;
      this.fill();
    }
    super.enter(id);
  }
  override leaveMatch(id: string): void {
    const p = this.state.players.get(id), was = p?.inGame;
    super.leaveMatch(id);
    if (this.pairs && was && p && !p.inGame) { this.forget(id); if (!p.bot) this.fill(); }
  }
  override removePlayer(id: string): void {
    const p = this.state.players.get(id);
    super.removePlayer(id); this.forget(id);
    // A bot takes their place on the ball. It comes with everything the pair had, see spawn.
    if (this.pairs && p && !p.bot && p.inGame) this.fill();
  }
  private forget(id: string): void { this.mates.delete(id); this.naps.delete(id); }
  override startMatch(again = false): void {
    if (this.pairs) {
      this.playing = 0;
      if (this.state.phase === "lobby") for (const p of this.state.players.values()) p.inGame = true;
      if (this.people) this.fill();
      // The first match starts before this class has its own things.
      this.naps?.clear();
    }
    super.startMatch(again);
    if (this.pairs) this.playing = this.teams;
  }
  override toLobby(): void {
    if (this.pairs) {
      this.playing = 0; this.state.phase = "lobby";
      for (const p of this.state.players.values()) p.inGame = true;
      this.fill();
    }
    super.toLobby();
  }
  override loadLevel(): void {
    super.loadLevel();
    for (const p of this.state.players.values()) { p.part = p.pull = p.until = 0; p.set = false; }
  }

  // ---------------------------------------------------------------- one ball

  override spawn(id: string): void {
    const p = this.state.players.get(id)!, mate = this.pairs ? pairOf(this.state, id).find(([o, q]) => o !== id && q.alive) : undefined;
    if (!mate) { super.spawn(id); if (this.pairs) { this.plans.set(p.team, fresh()); p.set = false; p.pull = p.until = 0; } return; }
    this.copy(mate[0], id); p.alive = true; p.set = false; p.pull = 0;
    this.equip(p, this.meta.get(id)!.nextClass);
  }
  private copy(from: string, to: string): void {
    const a = this.state.players.get(from)! as unknown as Record<string, unknown>, b = this.state.players.get(to)! as unknown as Record<string, unknown>, m = this.meta.get(from)!;
    for (const k of SHARED) if (a[k] !== b[k]) b[k] = a[k];
    Object.assign(this.meta.get(to)!, { by: m.by, at: m.at, solid: m.solid, wasWet: m.wasWet });
  }
  /** Gives the partner of somebody everything that is true about their ball. */
  protected share(id: string): void { if (this.pairs) for (const [o, q] of pairOf(this.state, id)) if (o !== id && q.alive) this.copy(id, o); }

  /** What somebody does with their half. The ball itself only moves in steer. */
  override apply(id: string, cmd: Command, dt: number): void {
    if (!this.pairs) return super.apply(id, cmd, dt);
    const p = this.state.players.get(id), plan = p && this.plans.get(p.team);
    if (!p?.alive || !p.inGame || !plan || p.sunk || this.frozen || cmd.turn !== turnOf(this.state, p)) return;
    if (cmd.hit || cmd.done) {
      this.naps.delete(id); p.set = !!cmd.done;
      if (p.part === PART.power) p.pull = plan.power = cmd.power; else { p.aim = plan.aim = cmd.aim; plan.aimed = true; }
    } else if (!p.set && p.part === PART.power && !this.asleep(id)) { p.pull = 0; plan.power = null; }
  }
  private asleep(id: string): boolean { return (this.naps.get(id) ?? 0) >= ASLEEP; }
  /** Nobody of this pair does anything. For practice. */
  protected holds(_id: string): boolean { return false; }
  /** In practice, the partner can line up a shot but cannot take it for you. */
  protected waitForBoth(_p: Player): boolean { return false; }

  protected override steer(dt: number): void {
    if (!this.pairs) return super.steer(dt);
    for (const [id, p] of this.balls) {
      const two = pairOf(this.state, id), mate = two.find(([o]) => o !== id);
      if (mate && (p.part % 3) + (mate[1].part % 3) !== 3) { p.part = mate[1].part ? 3 - mate[1].part : p.part || PART.aim; mate[1].part = 3 - p.part; }
      const shots = p.shots, cmd = this.frozen || !p.alive || this.holds(id) ? IDLE : this.turn(p, two, dt);
      super.apply(id, cmd, dt);
      if (p.shots > shots || this.frozen) {
        this.plans.set(p.team, fresh()); p.until = 0;
        for (const [o, q] of two) { q.set = false; q.pull = 0; if (p.shots > shots) q.part = 3 - q.part; this.mates.get(o)?.begin(); }
      }
    }
  }
  /** One step of a pair that thinks about its shot. */
  private turn(p: Player, two: [string, Player][], dt: number): Command {
    const s = this.state, plan = this.plans.get(p.team) ?? fresh(), mode = this.mode; this.plans.set(p.team, plan);
    if (!lies(p, this.rules)) { p.until = 0; plan.begun = plan.hurried = false; return IDLE; }
    if (!plan.begun) { plan.begun = true; p.until = this.waitForBoth(p) ? 0 : s.clock + mode.turnTime + (p.shots ? 0 : FIRST); if (!plan.aimed) plan.aim = ahead(this.hole, p); }
    const aims = two.find(([, q]) => q.part === PART.aim), pulls = two.find(([, q]) => q.part === PART.power);
    const auto = (one?: [string, Player]) => !!one && (one[1].bot || this.manners.has(one[0]) || this.asleep(one[0])), alone = two.every(([o, q]) => q.bot && !this.manners.has(o)), kind = (id: string): Manner => this.manners.get(id) ?? (alone ? { ...this.bot, think: this.bot.think * SLOW, least: this.bot.least * SLOW } : this.bot);
    const mind = (id: string) => { let m = this.mates.get(id); if (!m) this.mates.set(id, m = new Mate(this.rng(), () => this.rng())); return m; };
    if (aims && auto(aims)) mind(aims[0]).aim(this, p, aims[1], plan, kind(aims[0]), !!pulls && !auto(pulls), dt);
    if (pulls && auto(pulls)) mind(pulls[0]).power(this, p, pulls[1], plan, kind(pulls[0]), !aims || aims[1].set, dt);
    if (aims) aims[1].aim = plan.aim; if (pulls) pulls[1].pull = plan.power ?? 0;
    const done = [aims, pulls].filter((one) => one?.[1].set), late = p.until > 0 && s.clock >= p.until;
    if (done.length === 1 && !plan.hurried && !auto(done[0])) { plan.hurried = true; p.until = Math.min(p.until, s.clock + mode.turnHurry); }
    if (done.length < 2 && !late) return IDLE;
    for (const [one, did] of [[aims, plan.aimed], [pulls, plan.power !== null]] as const) if (one && !auto(one) && !did) { this.naps.set(one[0], (this.naps.get(one[0]) ?? 0) + 1); this.emit({ k: "slept", id: one[0] }); }
    return { ...IDLE, hit: true, aim: plan.aim, power: plan.power ?? LAZY };
  }

  override tick(dt: number): void {
    const before = this.state.phase;
    super.tick(dt);
    if (!this.pairs) return;
    for (const [id] of this.balls) this.share(id);
    const s = this.state, first = s.phase === "results" && before === "playing" ? [...s.players].find(([, p]) => p.inGame && p.place === 1) : undefined;
    if (first) s.winner = `${pairOf(s, first[0]).map(([, p]) => p.name).join(" and ")} win the match!`;
  }
}

/** Do the two of this pair still have to do something? For the page: what is known of the next shot. */
export function shotOf(s: GolfState, content: Content, id: string): { aim: number; power: number; aims?: [string, Player]; pulls?: [string, Player] } | null {
  const two = pairOf(s, id), p = two[0]?.[1]; if (!p || s.phase !== "playing" || s.stage !== STAGE.play || p.sunk || p.wet > 0 || !lies(p, content.world.main)) return null;
  const aims = two.find(([, q]) => q.part === PART.aim), pulls = two.find(([, q]) => q.part === PART.power);
  return { aim: aims?.[1].aim ?? 0, power: pulls?.[1].pull ?? 0, aims, pulls };
}

/** Whoever this ball is of: one person, or in One Ball the two of them. For what is counted. */
export const both = (sim: { state: GolfState; mode: { teams: number } }, id: string): string[] => (paired(sim.mode) ? pairOf(sim.state, id).map(([one]) => one) : [id]);

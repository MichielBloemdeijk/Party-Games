import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import { Slot } from "../../core/shared/schema.ts";
import { lies, speedOf, stepBall, type Bump } from "./ball.ts";
import { Brain } from "./bots.ts";
import { Goal, Jackpot, fieldOf, openField } from "./jackpot.ts";
import { farFrom, type Hole, type Point } from "./course.ts";
import { defaultContent } from "./library.ts";
import { GolfState, IDLE, Player, STAGE, type Command, type Fx } from "./schema.ts";
import { Sabotage } from "./sabotage.ts";
import type { Content } from "./spec.ts";
import { holeWith } from "./things.ts";
import { spread } from "./tour.ts";
import { GRAB, against, draw, itemOf, padsOf, powerOf, targetOf } from "./powers.ts";

interface PlayerMeta extends MatchMeta { brain: Brain | null; /** Who touched them last, and when. */ by: string; at: number; wasWet: boolean; /** When they became solid. */ solid: number }

/** Points for the first one in, the second one, and so on. Whoever is not in gets nothing. */
export const POINTS = [12, 10, 8, 7, 6, 5, 4, 3, 2, 1, 1, 1];
/** A knock counts as the reason for this many seconds. */
const BLAME = 4;
/** Whoever becomes solid on top of somebody else parts gently from them, for this many seconds. */
const PART = 1, PART_SPEED = 2;

const mapOf = (content: Content, s: { course: string; hole: number }): string => (content.holes[s.course.split(",")[s.hole]] ?? Object.values(content.holes)[0])?.map ?? "";
/** The hole that is being played, with everything that people put on it, for the rules and for every page. Without `things` it is the bare hole. */
export function holeOf(content: Content, s: { course: string; hole: number; things?: string; open?: number }): Hole {
  const map = mapOf(content, s), field = fieldOf(map); if (field) return s.open === undefined ? field.bare : openField(field, s.open);
  return holeWith(map, s.things ?? "");
}

/** The authoritative game. It has no networking or rendering, so tests can run it directly. */
export class GolfSim extends Match<Player, Content, PlayerMeta> {
  readonly state = new GolfState();
  content: Content;
  readonly rng: () => number;
  /** The last hole is over. */
  private finished = false;
  /** The holes of the last match that really began. */
  private lastHoles: string[] = [];
  protected emit: (fx: Fx) => void;
  private sabotage: Sabotage;
  private jackpot: Jackpot;
  /** Which cup of a field everybody plays for who is not a person. */
  readonly goals = new WeakMap<Player, Goal>();
  /** When each present is back. */
  private back: number[] = [];

  readonly law: LawHooks = {
    push: () => 0,
    rank: (id) => { const p = this.state.players.get(id); return p ? [p.kos, p.firsts] : [0]; },
    left: () => (this.state.hole < this.holes - 1 ? Infinity : this.state.left),
    calm: () => this.state.stage === STAGE.play,
    // They keep the place that the water brings them back to: that was a good one, and where the other rolls now may not be.
    free: (id) => { const p = this.state.players.get(id); return !!p && !p.sunk && !p.ghost && p.wet <= 0; },
  };

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; rng?: () => number; tell?: (id: string, type: string, data: unknown) => void } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.sabotage = new Sabotage(() => this.rng(), opts.tell ?? (() => {}));
    this.jackpot = new Jackpot(() => this.rng(), (f) => this.emit(f));
    this.contentChanged();
    this.startMatch();
  }

  get rules() { return this.content.world.main; }
  get hole(): Hole { return holeOf(this.content, this.state); }
  get holes(): number { return this.state.course.split(",").length; }
  /** The fewest strokes win a hole, and not who is in first. */
  get strokes(): boolean { return this.mode.count === "strokes"; }
  /** The field with many cups that is being played, in a mode where those count. */
  private get field() { return this.mode.count === "cups" ? fieldOf(mapOf(this.content, this.state)) : null; }
  /** The hole as this player sees it: on a field the cup is the one that they play for. */
  seen(p: Player): Hole {
    const f = this.field; if (!f) return this.hole;
    let g = this.goals.get(p); if (!g) { const skill = [...this.state.players].find(([, q]) => q === p)?.[0]; this.goals.set(p, (g = new Goal(0.7 + 0.6 * (this.meta.get(skill ?? "")?.brain?.skill ?? 0.5), () => this.rng()))); }
    return openField(f, this.state.open, g.pick(mapOf(this.content, this.state), f, this.state, this.mode, p));
  }
  /** The presents that lie there now, and nothing in a mode without them. */
  get pads(): Point[] { return this.mode.powerUps ? padsOf(this.hole).filter((_, i) => !(this.state.taken & (1 << i))) : []; }
  /** Nobody can hit now. */
  get frozen(): boolean { return this.state.phase !== "playing" || this.state.stage !== STAGE.play; }
  active(p: Player): boolean { return p.alive && p.inGame && !p.sunk && p.wet <= 0; }

  /** Everybody with a ball of their own. In pairs that is one of the two, see oneball.ts. */
  protected get balls(): Iterable<[string, Player]> { return this.state.players; }

  protected newPlayer(): Player { const p = new Player(); p.a = new Slot(); p.b = new Slot(); return p; }
  /** How good the bots are now. */
  get bot() { return this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0]; }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }
  protected newMeta(cls: string, bot: boolean): PlayerMeta { return { respawnIn: 0, nextClass: cls, brain: bot ? new Brain(this.rng()) : null, by: "", at: -99, wasWet: false, solid: -99 }; }

  // ---------------------------------------------------------------- holes

  loadLevel(): void {
    const s = this.state, level = this.content.levels[s.level] ?? Object.values(this.content.levels)[0];
    const all = level.holes.split(",").map((id) => id.trim()).filter((id) => Object.hasOwn(this.content.holes, id) && !fieldOf(this.content.holes[id].map));
    // Whoever deletes all holes in the console can still play one.
    if (!all.length) all.push(Object.keys(this.content.holes)[0]);
    // Any of them, but first those that weren't in the last match. They stay in the order of the course, which ends with the wildest.
    const many = Math.max(1, Math.floor(this.mode.holes)), luck = all.map((id) => ({ id, luck: (level.mixed || all.length > many ? this.rng() : 0) + (this.lastHoles.includes(id) ? 1 : 0) })).sort((a, b) => a.luck - b.luck).map((d) => d.id);
    s.course = (level.mixed ? spread(this.content, luck).slice(0, many) : all.filter((id) => luck.slice(0, many).includes(id))).join(",");
    if (this.mode.count === "cups") {
      const fields = Object.keys(this.content.holes).filter((id) => fieldOf(this.content.holes[id].map));
      if (fields.length) s.course = fields.includes(level.field) ? level.field : fields[Math.floor(this.rng() * fields.length)];
    }
    s.hole = 0; s.open = 0; s.stage = STAGE.look; s.left = 0; s.clock = 0; s.things = ""; s.taken = 0; this.back = [];
    this.finished = false;
    for (const p of s.players.values()) { p.kos = p.falls = p.firsts = p.place = p.came = p.got = p.item = 0; p.alive = false; }
    const field = this.field; if (field) this.jackpot.begin(s, field, this.mode, s.players.size);
  }

  /** The next hole. Whoever has the fewest points stands closest to the cup. */
  /** The longest that one more hole can take, in seconds. */
  private get aHole(): number { const m = this.mode; return m.look + (m.placeTime > 0 ? m.placeTime + m.showTime : 0) + m.holeTime + m.pause; }
  /** How long the last hole can take, so that a round for Party or War ends with an order and not in the middle of it. */
  private get rest(): number { const { timeLimit, pause } = this.mode; return timeLimit > 0 && this.state.hole === this.holes - 1 ? Math.max(5, timeLimit - this.state.timer - pause - 0.5) : Infinity; }
  private nextHole(): void {
    // A round for Party or War can be too short for all of them. Then the last one that fits is the last hole, and counts for more.
    const { timeLimit } = this.mode, st = this.state; if (timeLimit > 0 && st.timer + 2 * this.aHole > timeLimit) st.course = st.course.split(",").slice(0, st.hole + 2).join(",");
    const s = this.state;
    s.hole++; s.stage = STAGE.look; s.left = this.mode.look; s.clock = 0; s.things = ""; s.taken = 0; this.back = [];
    const order = [...s.players].filter(([, p]) => p.inGame).sort(([, a], [, b]) => a.kos - b.kos);
    for (const [, p] of order) p.alive = false;
    for (const [id] of order) this.spawn(id);
    this.emit({ k: "hole", n: s.hole });
  }

  spawn(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!, others = [...this.state.players.values()].filter((q) => q !== p && this.active(q));
    const free = this.hole.tees.filter((t) => others.every((q) => Math.hypot(q.x - t.x, q.y - t.y) > this.rules.radius * 2 + 0.05));
    // On the first hole luck decides who stands in front.
    const at = (this.state.hole ? free[0] : free[Math.floor(this.rng() * Math.min(free.length, 12))]) ?? this.hole.tees[0];
    Object.assign(p, { x: at.x, y: at.y, bx: at.x, by: at.y, vx: 0, vy: 0, t: this.state.clock, shots: 0, wet: 0, sunk: false, came: 0, got: 0, kicks: 0, sticky: 0, heavy: 0, magnet: 0, egg: 0, frost: 0, safe: 0, alive: true });
    m.by = ""; m.at = m.solid = -99; m.wasWet = false; p.ghost = this.mode.ghostShots > 0;
    m.brain?.reset();
    this.equip(p, m.nextClass);
  }

  // ---------------------------------------------------------------- one step

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id), s = this.state;
    if (!p || !p.alive || !p.inGame) return;
    if (this.frozen || Math.abs(p.t - s.clock) > 0.2) p.t = s.clock;
    if (s.stage === STAGE.place && s.phase === "playing") this.sabotage.hear(id, p, cmd);
    const could = !this.frozen && lies(p, this.rules), shots = p.shots, item = p.item, bump: Bump = (what, x, y, speed) => {
      if (what !== "splash" && what !== "sunk") this.emit({ k: what, id, x, y, power: speed / this.rules.maxShot });
    };
    if (cmd.hit && could) this.emit({ k: "hit", id, x: p.x, y: p.y, a: cmd.aim, power: cmd.power });
    if (cmd.use && item && !this.frozen) this.strike(id, p);
    stepBall(p, cmd, this.hole, this.rules, this.frozen, dt, bump);
    if (cmd.use && item && !p.item && !against(powerOf(item))) this.emit({ k: "power", id, to: "", power: item, x: p.x, y: p.y });
    if (p.shots > shots) { p.aim = cmd.aim; const m = this.meta.get(id)!; m.by = ""; m.at = -99; }
  }

  tick(dt: number): void {
    const s = this.state;
    s.clock += dt;
    this.steer(dt);
    if (!this.frozen) {
      for (const [id, p] of this.balls) if (p.ghost && p.shots >= this.mode.ghostShots && lies(p, this.rules)) { p.ghost = false; this.meta.get(id)!.solid = s.clock; }
      this.contacts(dt);
      this.presents();
      this.arrivals();
      const f = this.field; if (f) this.jackpot.step(s, f, this.mode, dt, (id) => this.blamed(id), (id) => { const m = this.meta.get(id)!; m.by = ""; m.at = -99; m.solid = s.clock; });
    }
    this.stepHole(dt);
    this.stepPhase(dt);
  }

  /** What the bots do. */
  protected steer(dt: number): void {
    for (const [id, p] of this.state.players) {
      const brain = this.meta.get(id)?.brain;
      if (brain) this.apply(id, this.frozen || !p.alive ? IDLE : brain.think(this, p, dt), dt);
    }
  }

  /** Uses a power-up on somebody else. With nobody to use it on you keep it. */
  private strike(id: string, p: Player): void {
    const power = powerOf(p.item), s = this.state, hit = power && targetOf(this.hole, this.rules, s.players, p, power); if (!hit) return;
    const [to, q] = hit, time = this.rules.powerTime; p.item = 0;
    // Somebody who sent nothing for a while has an old clock, see apply.
    if (Math.abs(q.t - s.clock) > 0.2) q.t = s.clock;
    // For a moment nobody can do anything to them again.
    q.safe = q.t + (power === "swap" ? 5 : time + 3);
    this.emit({ k: "power", id, to, power: itemOf(power!), x: q.x, y: q.y });
    if (power === "egg") q.egg = q.t + time;
    else if (power === "freeze") q.frost = q.t + time;
    else {
      // Or the other one swaps right back.
      p.safe = Math.max(p.safe, p.t + 5);
      // Both lie still on flat ground, so each of these is a good place for a ball.
      const mine = { x: p.x, y: p.y }, theirs = { x: q.x, y: q.y };
      for (const [b, at] of [[p, theirs], [q, mine]] as const) Object.assign(b, { ...at, bx: at.x, by: at.y, vx: 0, vy: 0, sticky: b.sticky === 1 ? 1 : 0 });
    }
  }
  /** Who rolls over a present, and which are back. */
  private presents(): void {
    const s = this.state; if (!this.mode.powerUps) return;
    // Whoever is the last one on the hole can do nothing with one against others, so a new present replaces it.
    const left = [...s.players.values()].filter((p) => p.inGame && p.alive && !p.sunk).length, room = (p: Player) => !p.item || (left < 2 && against(powerOf(p.item)));
    padsOf(this.hole).forEach((at, i) => {
      if (s.taken & (1 << i)) { if (s.clock < (this.back[i] ?? 0)) return; s.taken &= ~(1 << i); }
      let who: [string, Player] | null = null, least = GRAB;
      for (const one of s.players) { const p = one[1], d = Math.hypot(p.x - at.x, p.y - at.y); if (d < least && room(p) && this.active(p)) { least = d; who = one; } }
      if (!who) return;
      const [id, p] = who, others = [...s.players.values()].filter((q) => q !== p && q.inGame);
      p.item = itemOf(draw(this.rng, others.filter((q) => q.kos > p.kos).length / Math.max(1, others.length), !others.some((q) => !q.sunk)));
      s.taken |= 1 << i; this.back[i] = s.clock + this.rules.presentBack;
      this.emit({ k: "pick", id, power: p.item, x: at.x, y: at.y });
    });
  }

  private contacts(dt: number): void {
    const all = [...this.balls].filter(([, p]) => this.active(p) && !p.ghost), R = this.rules, wide = R.radius * 2;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d >= wide) continue;
      if (this.state.clock - Math.max(this.meta.get(ida)!.solid, this.meta.get(idb)!.solid) < PART && d < wide * 0.75 && Math.hypot(a.vx - b.vx, a.vy - b.vy) < 1) {
        const x = d > 0.01 ? dx / d : 1, y = d > 0.01 ? dy / d : 0, far = PART_SPEED * dt;
        a.x -= x * far; a.y -= y * far; b.x += x * far; b.y += y * far;
        continue;
      }
      const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0, ma = a.heavy > a.t ? R.weight : 1, mb = b.heavy > b.t ? R.weight : 1, la = mb / (ma + mb), lb = ma / (ma + mb), push = wide - d, into = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      a.x -= nx * push * la; a.y -= ny * push * la; b.x += nx * push * lb; b.y += ny * push * lb;
      if (into <= 0) continue;
      const fast = speedOf(a) >= speedOf(b), k = into * (1 + R.knock);
      a.vx -= nx * k * la; a.vy -= ny * k * la; b.vx += nx * k * lb; b.vy += ny * k * lb;
      if (into < 0.8) continue;
      const [by, id] = fast ? [ida, idb] : [idb, ida], m = this.meta.get(id)!;
      m.by = by; m.at = this.state.clock;
      this.emit({ k: "knock", id, by, x: a.x + nx * R.radius, y: a.y + ny * R.radius, power: into / R.maxShot });
    }
  }

  /** Who knocked them just now, or "". */
  private blamed(id: string): string { const m = this.meta.get(id)!; return this.state.clock - m.at < BLAME && this.state.players.has(m.by) ? m.by : ""; }
  /** Who fell into the water, and who is in the cup. */
  private arrivals(): void {
    const s = this.state, many = !!this.field;
    for (const [id, p] of this.balls) {
      const m = this.meta.get(id)!, by = this.blamed(id);
      if (p.wet > 0 && !m.wasWet) { p.falls++; this.emit({ k: "splash", id, by, x: p.x, y: p.y }); }
      m.wasWet = p.wet > 0;
      if (many || !p.sunk || p.came || !p.inGame) continue;
      p.came = 1 + Math.max(0, ...[...s.players.values()].map((q) => q.came));
      if (this.strokes) {
        // The points come when everybody is in. Once most of them are, the others have to hurry.
        const all = [...s.players.values()].filter((q) => q.inGame);
        if (all.filter((q) => q.sunk).length * 4 >= all.length * 3) s.left = Math.min(s.left, this.mode.lastCall);
        this.emit({ k: "sunk", id, by, place: p.came, shots: p.shots, points: 0 });
        continue;
      }
      p.got = (POINTS[p.came - 1] ?? 1) * (s.hole === this.holes - 1 ? this.mode.lastWorth : 1);
      p.kos += p.got;
      if (p.came === 1) { p.firsts++; s.left = Math.min(s.left, this.mode.lastCall); }
      this.emit({ k: "sunk", id, by, place: p.came, shots: p.shots, points: p.got });
    }
  }

  /** Points for the fewest strokes. With just as many, whoever was in first is ahead. */
  private countStrokes(): void {
    const s = this.state, worth = s.hole === this.holes - 1 ? this.mode.lastWorth : 1;
    [...s.players.values()].filter((p) => p.inGame && p.came).sort((a, b) => a.shots - b.shots || a.came - b.came).forEach((p, i) => {
      p.came = i + 1; p.got = (POINTS[i] ?? 1) * worth; p.kos += p.got;
      if (!i) p.firsts++;
    });
  }

  private stepHole(dt: number): void {
    const s = this.state, mode = this.mode;
    if (s.phase !== "playing" || this.finished) return;
    // The card before the match was the time to look at the first hole.
    if (s.stage === STAGE.look && s.hole === 0) s.left = 0;
    s.left = Math.max(0, s.left - dt);
    const all = [...s.players.values()].filter((p) => p.inGame), people = all.filter((p) => !p.bot), many = !!this.field;
    if (s.stage === STAGE.play) {
      if (!many && people.length && people.every((p) => p.sunk)) s.left = Math.min(s.left, mode.botCall);
      if (s.left > 0 && (many || all.some((p) => !p.sunk))) return;
      if (this.strokes) this.countStrokes();
      s.stage = STAGE.over; s.left = mode.pause;
      if (s.hole === this.holes - 1) this.settle();
    } else if (s.stage === STAGE.place) {
      const bare = holeOf(this.content, { course: s.course, hole: s.hole });
      if (!this.sabotage.step(s.players, bare, s.hole, dt) && s.left > 0) return;
      s.things = this.sabotage.reveal(s.players, bare, mapOf(this.content, s));
      s.stage = STAGE.show; s.left = mode.showTime;
    } else if (s.left <= 0) {
      if (s.stage === STAGE.look && mode.placeTime > 0) { s.stage = STAGE.place; s.left = mode.placeTime; this.sabotage.begin(s.players); }
      else if (s.stage === STAGE.look || s.stage === STAGE.show) { s.stage = STAGE.play; s.left = Math.min(mode.holeTime, this.rest); this.lastHoles = s.course.split(","); }
      else if (s.hole < this.holes - 1) this.nextHole();
      else this.finished = true;
    }
  }

  /** The final order: points, then holes won, then who got further on the last hole. */
  private orderNow(): Player[] {
    const all = [...this.balls].map(([, p]) => p).filter((p) => p.inGame), late = new Map(all.map((p) => [p, p.came || 100 + farFrom(this.hole, p.x, p.y)]));
    return all.sort((a, b) => b.kos - a.kos || b.firsts - a.firsts || late.get(a)! - late.get(b)!);
  }
  override liveRanks() {
    const players = super.liveRanks();
    if (this.teams || this.finished) return players;
    const all = this.orderNow();
    for (const p of players) p.place = 1 + all.indexOf(this.state.players.get(p.id)!);
    return players;
  }
  private settle(): void {
    this.orderNow().forEach((p, i) => { p.place = i + 1; });
  }

  protected override forced(): string | undefined {
    // Party and War can ask for a round that is too short for all holes. Then the points so far decide.
    if (!this.finished) return this.mode.timeLimit > 0 && this.state.timer >= this.mode.timeLimit ? undefined : "";
    // Somebody may have left since.
    return [...this.state.players].filter(([, p]) => p.inGame && p.place).sort(([, a], [, b]) => a.place - b.place)[0]?.[0] ?? undefined;
  }
}

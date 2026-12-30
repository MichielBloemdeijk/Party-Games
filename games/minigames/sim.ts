import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import { Match, type MatchMeta } from "../../core/shared/match.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { Slot } from "../../core/shared/schema.ts";
import { human, newBrain, newHands, type Brain, type Hands } from "./bots.ts";
import { defaultContent } from "./library.ts";
import { sizeOf, type Ground } from "./move.ts";
import { MINIS } from "./rules/index.ts";
import { inReach, type Mini } from "./rules/mini.ts";
import { IDLE, PartyState, Player, Thing, mirrored, type Command, type Fx } from "./schema.ts";
import type { Content } from "./spec.ts";

interface PlayerMeta extends MatchMeta {
  brain: Brain | null;
  hands: Hands;
  /** When they lost their last life. Infinity while they are in. */
  outAt: number;
  /** How somebody stood when only the leaders went on. */
  finalRank?: number[];
  /** When their score last changed. Whoever had it first wins from somebody with the same score. */
  scoreAt: number;
  /** Decides when everything else is the same. */
  luck: number;
  a: boolean; b: boolean;
}

/** Above 0 when `a` is better than `b`. The first number counts most. */
const compare = (a: number[], b: number[]): number => { const i = a.findIndex((v, n) => v !== b[n]); return i < 0 ? 0 : a[i] > b[i] ? 1 : -1; };

/** Everything that all minigames share. What makes one special is in rules/. */
export class PartySim extends Match<Player, Content, PlayerMeta> {
  readonly state = new PartyState();
  content: Content;
  readonly emit: (fx: Fx) => void;
  readonly rng: () => number;
  mini!: Mini;
  time = 0;
  private winner: string | null = null;
  /** Until when sudden death lasts, or 0 while there is none. */
  private sudden = 0;
  /** How often the best had to play on for points, and whether the first one to get something then wins at once. */
  private extra = 0; private golden = false;
  private starting = 0;
  /** Joined as a ghost and hasn't earned a heart yet. */
  private watching = new Set<Player>();

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.contentChanged();
    this.startMatch();
  }

  tvCue(): TVCue | undefined {
    // The mini can end earlier than the mode clock, or get an extra turn for a tie.
    if ((this.sudden || this.limit) - this.state.timer <= 15) return "finish";
  }

  get W() { return this.content.world.main; }
  get id() { return this.mode.game; }
  get skill(): number { return (this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0]).skill; }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }
  /** Half the width of a player. */
  get radius(): number { return sizeOf(this.W); }
  active(p: Player): boolean { return p.alive; }
  /** What laws need to know. What is different per minigame is in its rules. */
  readonly law: LawHooks = {
    push: () => this.mini.push,
    rank: (id) => this.mini.rank(id, this.state.players.get(id)!),
    left: () => (this.sudden || this.limit) - this.state.timer,
    calm: () => this.mini.fair(),
    free: (id) => this.mini.movable(this.state.players.get(id)!),
    moved: (id, dx, dy) => this.mini.moved(id, dx, dy),
  };
  outAt(id: string): number { return this.meta.get(id)?.outAt ?? -1; }
  scoreAt(id: string): number { return this.meta.get(id)?.scoreAt ?? 0; }

  /** Computer players do nothing for so many seconds. */
  rest(seconds: number): void { for (const m of this.meta.values()) if (m.brain) { m.brain.next = seconds; m.hands = newHands(); } }

  /** Everybody who takes part, also those who are out. Late ghosts only count in the results. */
  all(withWatchers = false): [string, Player][] { return [...this.state.players].filter(([, p]) => p.inGame && (withWatchers || !this.watching.has(p))); }
  /** Everybody who can still win. */
  left(): [string, Player][] { return this.all().filter(([, p]) => p.lives > 0); }
  /** Everybody who is in the arena right now. */
  up(): [string, Player][] { return this.all().filter(([, p]) => p.alive); }
  /** How big something for six players should be for this many. */
  fit(size: number): number { return size * (this.content.levels[this.state.level]?.size ?? 1) * (0.58 + 0.42 * Math.sqrt(Math.max(2, this.all().length) / 6)); }
  lastOnes(): boolean { return this.left().length <= (this.contestants > 1 ? 1 : 0); }

  protected newPlayer(): Player {
    const p = new Player();
    p.a = new Slot();
    p.b = new Slot();
    return p;
  }
  protected newMeta(cls: string, bot: boolean): PlayerMeta {
    return { respawnIn: 0, nextClass: cls, brain: bot ? newBrain() : null, hands: newHands(), outAt: -1, scoreAt: 0, luck: 0, a: false, b: false };
  }

  // ---------------------------------------------------------------- a round

  loadLevel(): void {
    const s = this.state;
    s.things.clear(); this.watching.clear();
    s.beat = s.clock = 0;
    this.winner = null;
    this.starting = this.sudden = this.extra = 0; this.golden = false;
    this.mini = new MINIS[this.id].rules(this);
    this.mini.begin();
    this.now = this.ground();
  }
  spawn(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!, all = this.all(), n = this.starting++;
    const at = this.mini.spot(n % Math.max(1, all.length), all.length);
    this.put(p, at.x, at.y, at.aim ?? Math.atan2(-at.y, -at.x));
    Object.assign(p, { ghost: false, tag: 0, tray: 0, meter: 0, score: 0, place: 0, lives: 1, hold: "", shield: 0, pace: 1, dashCd: 0 });
    Object.assign(m, { outAt: Infinity, finalRank: undefined, scoreAt: 0, luck: this.rng(), respawnIn: 0 });
    if (m.brain) { Object.assign(m.brain, newBrain()); m.hands = newHands(); }
    this.equip(p, m.nextClass);
    // The last one is here, so the game can hand out its things.
    if (this.starting === all.length) this.mini.ready();
  }
  private put(p: Player, x: number, y: number, aim: number): void {
    Object.assign(p, { x, y, z: 0, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, stun: 0, aim, alive: true });
  }
  /** Set up the arena for the new head count without restarting the countdown or losing ready votes. */
  private regroup(): void {
    this.loadLevel();
    const all = this.all();
    for (const [id] of all) this.spawn(id);
    this.contestants = this.teams ? new Set(all.map(([, p]) => p.team)).size : all.length;
  }
  override enter(id: string): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m) return;
    if (this.state.phase === "countdown" && !p.alive) {
      p.inGame = true;
      this.regroup();
    }
    if (this.state.phase !== "playing") return super.enter(id);
    // Even in a solo round, spawning a newcomer would hand out everybody's starting gear again.
    if (p.alive) return;
    Object.assign(p, { inGame: true, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, lives: 0, score: 0, tag: 0, tray: 0, meter: 0, hold: "", ghost: true });
    this.watching.add(p);
    m.outAt = -1; m.respawnIn = 0; m.finalRank = undefined;
  }
  override leaveMatch(id: string): void {
    const wasIn = this.state.players.get(id)?.inGame;
    super.leaveMatch(id);
    if (wasIn && this.state.phase === "countdown") this.regroup();
  }
  override removePlayer(id: string): void {
    const p = this.state.players.get(id);
    if (p) this.watching.delete(p);
    super.removePlayer(id);
    if (p?.inGame && this.state.phase === "countdown") this.regroup();
  }

  // ---------------------------------------------------------------- what the minigames use

  add(kind: string, values: Partial<Thing> = {}): Thing {
    const t = new Thing();
    Object.assign(t, { kind, ...values });
    this.state.things.set(`t${this.nextId++}`, t);
    return t;
  }
  remove(t: Thing): void { for (const [id, o] of this.state.things) if (o === t) { this.state.things.delete(id); return; } }
  say(x: number, y: number, text: string, good = true, id = ""): void { this.emit({ k: "say", x, y, text, good, id }); }
  do(what: string, id: string, x: number, y: number, a = 0, n = 0): void { this.emit({ k: "do", what, id, x, y, a, n }); }

  /** Points, with a text that shows them. */
  give(id: string, points: number, text = `${points > 0 ? "+" : ""}${Math.round(points)}`): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m || !points) return;
    p.score = Math.max(0, p.score + points);
    m.scoreAt = this.state.timer;
    if (text) this.say(p.x, p.y, text, points > 0, id);
  }
  /** Pushes somebody. A power of 5 is about one unit. */
  shove(p: Player, dx: number, dy: number, power: number): void {
    const d = Math.hypot(dx, dy) || 1, k = (power * this.W.push) / d;
    p.vx += dx * k; p.vy += dy * k;
  }
  /** Somebody loses a life. Returns whether that happened. */
  out(id: string, by = "", how: "up" | "down" | "poof" | "away" = "poof", a = 0): boolean {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m || !p.alive || this.state.phase !== "playing") return false;
    p.alive = false;
    p.falls++;
    p.lives = Math.max(0, p.lives - 1);
    p.hold = "";
    p.tag = 0; p.pace = 1; p.stun = 0;
    this.emit({ k: "out", id, by: by === id ? "" : by, x: p.x, y: p.y, how, a, left: p.lives });
    if (p.lives > 0) m.respawnIn = this.W.respawn;
    else { m.outAt = this.state.timer; p.ghost = true; p.barrierCd = 1; p.z = 0; p.mx = p.my = p.vx = p.vy = 0; }
    return true;
  }
  /** Few players get more lives, so that a round with three is not over at once. */
  giveLives(few: number, some: number, many = 1): void {
    const n = this.all().length;
    for (const [, p] of this.all()) p.lives = n <= 3 ? few : n <= 6 ? some : many;
  }

  /** What movement needs to know, from the same synced state that the browser has. */
  ground(): Ground { return { ...MINIS[this.id].moves.ground(this.state, this.content), world: this.W, frozen: this.frozen }; }
  get frozen(): boolean { return this.state.phase === "countdown" || this.state.phase === "lobby"; }

  // ---------------------------------------------------------------- steps

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m) return;
    const cooling = p.dashCd > 0, c = this.W.mirror && !m.brain ? mirrored(cmd) : cmd, pressed = { a: cmd.a && !m.a, b: cmd.b && !m.b };
    m.a = cmd.a; m.b = cmd.b;
    if (!p.inGame) return;
    MINIS[this.id].moves.step(p, c, this.now, dt);
    if (this.frozen) return;
    if (p.alive && !cooling && p.dashCd > 0) this.emit({ k: "dash", id, x: p.x, y: p.y });
    if (this.state.phase !== "playing") return;
    if (p.alive) this.mini.act(id, p, c, pressed, dt);
    else if (p.ghost) {
      p.barrierCd = Math.max(0, p.barrierCd - dt);
      if (cmd.a && p.barrierCd <= 0 && this.W.ghostPush > 0) { p.barrierCd = this.W.ghostCooldown; this.mini.haunt(id, p); }
    }
  }
  /** A ghost pushes everybody around it. */
  boo(id: string, p: Player): void {
    const targets: string[] = [];
    for (const [other, q] of this.state.players) {
      if (!inReach(p, q, this.W.ghostRange)) continue;
      this.shove(q, q.x - p.x || 0.01, q.y - p.y, this.W.ghostPush);
      targets.push(other);
    }
    this.emit({ k: "boo", id, x: p.x, y: p.y, targets });
  }

  /** The ground of this step. Making it once is enough for everybody. */
  private now!: Ground;
  tick(dt: number): void {
    const s = this.state;
    // Nobody left to finish. A ghost alone cannot win or start the next round.
    if (s.phase === "playing" && !this.all().length) {
      // A borrowed round must answer its caller, even when nobody earned a place.
      if (this.single) this.onResult?.({ mode: s.mode, level: s.level, seconds: this.played, teams: !!this.teams, players: [] });
      return this.toLobby();
    }
    this.time += dt;
    this.now = this.ground();
    for (const [id, p] of s.players) {
      const m = this.meta.get(id)!;
      if (m.brain) this.apply(id, this.think(id, p, m, dt), dt);
      p.shield = Math.max(0, p.shield - dt);
    }
    if (s.phase === "playing") {
      this.bumps();
      this.mini.step(dt);
      for (const [id, p] of s.players) {
        const m = this.meta.get(id)!;
        if (!p.inGame || p.alive || p.lives <= 0 || (m.respawnIn -= dt) > 0) continue;
        this.watching.delete(p); m.outAt = Infinity; m.finalRank = undefined;
        const at = this.mini.comeback();
        this.put(p, at.x, at.y, Math.atan2(-at.y, -at.x));
        p.shield = this.W.shield;
        this.emit({ k: "back", id, x: p.x, y: p.y });
      }
      const left = (this.sudden || this.limit) - s.timer;
      if (this.winner === null && left < 6 && left > 0 && Math.ceil(left) !== Math.ceil(left - dt)) this.do("hurry", "", 0, 0, 0, Math.ceil(left - dt) || 1);
      if (this.winner === null && (this.mini.over() || s.timer + dt >= (this.sudden || this.limit) || (this.golden && this.tied.length < 2)) && !this.playOn()) this.finish();
    }
    const was = s.phase;
    this.stepPhase(dt);
    if (was === "playing" && s.phase === "results" && this.individualWins) {
      const round = this.all(true).filter(([, p]) => p.place === 1).map(([, p]) => p);
      const match = round.filter((p) => this.single || p.wins >= this.mode.winsNeeded);
      const best = match.length ? match : round;
      if (best.length > 1) s.winner = `${best.map((p) => p.name).join(" and ")} win the ${match.length ? "match!" : "round"}`;
    }
    this.now = this.ground();
  }

  private think(id: string, p: Player, m: PlayerMeta, dt: number): Command {
    const s = this.state, b = m.brain!;
    if (s.phase !== "playing" || !p.inGame) return IDLE;
    const B = this.content.bots[s.botLevel] ?? Object.values(this.content.bots)[0];
    return human(m.hands, b, B, dt, this.rng, () => { if (p.alive) this.mini.bot(id, p, b, B.skill); else if (p.ghost) this.mini.haunting(id, p, b); });
  }

  /** Players cannot stand inside each other, and bounce a little. */
  private bumps(): void {
    const all = this.up(), r = this.radius * 2;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
      if (d > r + 0.06 || this.mini.apart(a, b)) continue;
      const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0, push = Math.max(0, Math.min(0.12, (r - d) / 2));
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
      const close = (a.mx + a.vx - b.mx - b.vx) * nx + (a.my + a.vy - b.my - b.vy) * ny;
      if (close > 3.5) {
        // Whoever comes in fastest pushes hardest.
        const k = this.W.bump * Math.min(3, close / 6) * this.W.push;
        a.vx -= nx * k; a.vy -= ny * k; b.vx += nx * k; b.vy += ny * k;
        this.emit({ k: "hit", id: idb, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, a: Math.atan2(ny, nx), power: Math.min(3, close / 6) });
      }
      this.mini.touch(ida, a, idb, b);
    }
  }

  // ---------------------------------------------------------------- the end

  /** The core already credits everyone on a winning team. */
  private get individualWins(): boolean { return !this.teams && this.mode.winBy !== "none"; }

  /** A mode with a time limit ends there, also with a complete order. */
  private get limit(): number { const t = this.mode.timeLimit; return t > 0 ? Math.min(t, this.mini.limit) : this.mini.limit; }

  /** The best first, by what everybody can see. */
  private get standing(): { id: string; p: Player; rank: number[] }[] {
    return this.all(true).map(([id, p]) => {
      const rank = this.watching.has(p) ? [-Infinity] : this.meta.get(id)!.finalRank ?? this.mini.rank(id, p);
      return { id, p, rank };
    }).sort((x, y) => compare(y.rank, x.rank));
  }
  /** Everybody who is first right now. */
  private get tied(): { id: string; p: Player; rank: number[] }[] { const all = this.standing; return all.filter((o) => compare(o.rank, all[0].rank) === 0); }
  /** It is over, but two or more people are first. With lives they play on with one each. With points they get one more turn, or until somebody gets something. The others are out in the order they were in. */
  private playOn(): boolean {
    if (this.W.sudden <= 0) return false;
    const all = this.standing, tied = this.tied, now = this.state.timer;
    if (tied.length < 2 || !tied.every(({ id, p }) => p.lives > 0 && this.outAt(id) === Infinity)) return false;
    const lives = tied.every((o) => o.rank[0] === Infinity);
    if (lives ? this.sudden > 0 : tied[0].p.score <= 0 || this.extra >= 3 || (this.golden && now + 0.1 >= this.sudden)) return false;
    if (!lives) {
      const clock = !this.mini.over();
      if (!this.mini.again()) return false;
      this.golden = clock; this.extra++;
    }
    this.sudden = now + (lives || this.golden ? this.W.sudden : 40);
    for (const { id, p, rank } of all.slice(tied.length)) {
      if (this.outAt(id) !== Infinity) continue;
      // Keep their hearts and score for the order, also when somebody else fell on this very tick.
      const m = this.meta.get(id)!;
      m.finalRank = lives ? [now, ...rank.slice(1)] : rank;
      p.lives = 1;
      if (!this.out(id, "", "poof")) { p.lives = 0; p.ghost = true; m.outAt = now; }
    }
    for (const { p } of tied) p.lives = 1;
    this.do("sudden", "", 0, 0, lives ? 0 : 1, this.sudden - now);
    return true;
  }

  /** Puts everybody in order. From people with the same score the first to have it is in front, and otherwise they share the place, also the first one: nobody likes to lose to a coin. */
  private orderNow() {
    // In Cheers, beer delivered already breaks ties in points. Identical deliveries share the place.
    const all = this.standing.map((o) => ({ ...o, first: this.id !== "cheers" && o.p.score ? -this.scoreAt(o.id) : 0, luck: this.meta.get(o.id)!.luck, place: 0, earlier: false }));
    all.sort((x, y) => compare(y.rank, x.rank) || y.first - x.first || y.luck - x.luck);
    all.forEach((o, i) => {
      const previous = all[i - 1], even = !!previous && compare(o.rank, previous.rank) === 0;
      o.place = even && o.first === previous.first ? previous.place : i + 1;
      if (even && o.first !== previous.first) previous.earlier = true;
    });
    return all;
  }
  override liveRanks() {
    return this.orderNow().map(({ id, place, p }) => ({ id, place, team: 0, score: p.score, falls: p.falls }));
  }
  private finish(): void {
    const all = this.orderNow();
    all.forEach((o) => {
      o.p.place = o.place;
      // People see the same score, so say what decided.
      if (o.earlier) this.do("tie", o.id, 0, 0, 0, 1);
    });
    for (const o of all) if (this.nothing(o.id)) this.do("none", o.id, 0, 0);
    // The core counts by `kos`, so the points of the result go up by at least one per place.
    let kos = -1;
    for (let i = all.length - 1; i >= 0; i--) all[i].p.kos = kos = all[i + 1]?.place === all[i].place ? kos : Math.max(kos + 1, Math.min(60000, Math.round(all[i].p.score)));
    if (!this.individualWins) { this.winner = all[0]?.id ?? ""; return; }
    // The core credits one winner and immediately reports the result. Credit the others first.
    const best = all.filter(({ p }) => p.place === 1).sort((a, b) => b.p.wins - a.p.wins);
    this.winner = best[0]?.id ?? "";
    for (const { p } of best.slice(1)) p.wins++;
  }
  protected override forced(): string | undefined { return this.winner ?? ""; }
  /** Who got no point at all, in a minigame where points decide. */
  protected override result(): MatchResult { const r = super.result(); return { ...r, players: r.players.map((o) => (this.nothing(o.id) ? { ...o, none: true } : o)) }; }
  private nothing(id: string): boolean { const p = this.state.players.get(id); return !!p && p.score <= 0 && this.mini.rank(id, p)[0] === 0; }
}

import { MAX_PLAYERS, NUM_COLORS } from "../../core/shared/config.ts";
import { HEX_FLOOR, TILE, buildFloor } from "../../core/shared/floor.ts";
import { BOT_NAMES, Match, type MatchMeta } from "../../core/shared/match.ts";
import { Slot } from "../../core/shared/schema.ts";
import { Bands } from "./bands.ts";
import { Crumble } from "./crumble.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { holds, type Point } from "./group.ts";
import { allows, splitsOf } from "../../core/shared/split.ts";
import { defaultContent } from "./library.ts";
import { stepPlayer, type MoveWorld } from "./move.ts";
import { ElasticState, Player, type Command, type Fx, type Note } from "./schema.ts";
import type { Content } from "./spec.ts";

interface PlayerMeta extends MatchMeta { lastHitBy: string; lastHitAt: number; fell: boolean; brain: Brain | null }

const { tiles: TILES, at: tileAt } = HEX_FLOOR;
/** Fewer groups than this is no game. */
const LEAST = 2;

/** The authoritative game. It has no networking or rendering, so tests can run it directly. */
export class ElasticSim extends Match<Player, Content, PlayerMeta> {
  readonly state = new ElasticState();
  content: Content;
  time = 0;
  readonly rng: () => number;
  readonly bands: Bands;
  /** How many players the host wants, together with the bots. Bots fill the empty places. */
  private wanted = 0;
  /** How many groups are playing. During a match there are never fewer. */
  private playing = 0;
  private tileAge = Array<number>(TILES.length).fill(0);
  /** Tiles that differ from how the level started. */
  private changed = new Set<number>();
  private crumble!: Crumble;
  private world: MoveWorld;
  private emit: (fx: Fx) => void;
  private note: (n: Note) => void;

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; note?: (n: Note) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.note = opts.note ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    this.bands = new Bands(this, this.emit, this.note);
    const sim = this;
    this.world = {
      get rules() { return sim.rules; },
      get mode() { return sim.mode; },
      get frozen() { return sim.state.phase !== "playing"; },
      solid: (x, y) => sim.solidAt(x, y),
    };
    this.contentChanged();
    this.startMatch();
  }

  // ---------------------------------------------------------------- lookups

  get rules() { return this.content.world.main; }
  solidAt(x: number, y: number): boolean { const i = tileAt(x, y); return i >= 0 && this.state.tiles[i] !== TILE.GONE; }
  /** Is there floor here that will also stay for a while? */
  safeAt(x: number, y: number): boolean { const i = tileAt(x, y); return i >= 0 && this.state.tiles[i] < TILE.FALLING; }
  /** How far a hole in the middle of the level reaches, with floor all around it. 0 without one. */
  get hole(): number { return this.crumble.hole; }
  /** Can it be hit, pushed and targeted? */
  active(p: Player): boolean { return holds(p); }

  // ---------------------------------------------------------------- groups: always full, with bots in the empty places

  /** How many people one band ties together. */
  get groupSize(): number { return Math.floor(this.mode.groupSize); }
  private get inGame(): Player[] { return [...this.state.players.values()].filter((p) => p.inGame); }
  private get people(): number {
    let count = 0;
    for (const p of this.state.players.values()) if (p.inGame && !p.bot) count++;
    return count;
  }
  /** Every Elastic mode has at least two teams, so a hit check never needs to count them. */
  override sameTeam(a: Player, b: Player): boolean { return a.team === b.team; }
  /** How many groups there are now. More people than the host expected still get a place. */
  override get teams(): number {
    const { mode, groupSize } = this, need = Math.ceil(this.people / groupSize);
    if (this.chosen) return Math.max(this.chosen, need);
    const bots = Math.min(Math.floor(mode.botGroups), Math.ceil(this.wanted / groupSize));
    return Math.min(Math.max(LEAST, super.teams), Math.max(LEAST, bots, this.playing, need));
  }
  /** How many groups the host asked for, or 0. */
  private get chosen(): number { const { split } = this.state; return split >= LEAST && allows(this.mode, split) ? split : 0; }
  override setSplit(split: number, mode?: string): void {
    super.setSplit(split, mode);
    if (this.state.phase === "lobby") this.fill();
  }
  override balanceTeams(): void {
    const n = this.teams, size = Array<number>(n + 1).fill(0), live = this.state.phase !== "lobby", lost: Player[] = [];
    const all = [...this.state.players.values()].filter((p) => p.inGame), most = Math.max(this.groupSize, Math.ceil(all.length / n));
    // People choose first, and bots take what is left.
    for (const p of [...all].sort((a, b) => +a.bot - +b.bot)) {
      if (p.team >= 1 && p.team <= n && (!p.bot || live) && size[p.team] < most) size[p.team]++;
      else lost.push(p);
    }
    for (const p of lost) { let best = 1; for (let t = 2; t <= n; t++) if (size[t] < size[best]) best = t; p.team = best; size[best]++; }
  }
  /** Brings or removes bots until every group is full. */
  private fill(): void {
    const n = this.teams;
    if (this.state.phase !== "lobby") this.playing = n;
    const count = Math.max(0, Math.min(MAX_PLAYERS, n * this.groupSize) - this.people);
    const bots = [...this.state.players].filter(([, p]) => p.bot).map(([id]) => id);
    if (this.state.players.size - bots.length + count <= MAX_PLAYERS) super.setBots(count);
    else {
      // The shared cap counts spectators too. On a full court keep the bots already playing
      // (and their points) and fill only the places left by people sitting out.
      this.state.botCount = count;
      while (bots.length > count) this.removePlayer(bots.pop()!);
      for (let i = bots.length; i < count; i++) {
        const used = new Set([...this.state.players.values()].map((p) => p.name));
        this.addPlayer(`bot${this.nextId++}`, BOT_NAMES.find((name) => !used.has(name)) ?? "Bot", true);
      }
    }
    this.balanceTeams();
  }
  /** The host changes the number of bots by one, but groups come and go as a whole. */
  override setBots(count: number): void {
    const groups = (count + this.people) / this.groupSize, wish = count < this.state.botCount ? Math.floor(groups) : Math.ceil(groups);
    // The number of groups that was chosen moves along.
    if (this.chosen) this.state.split = Math.max(LEAST, Math.min(Math.max(...splitsOf(this.mode)), wish));
    this.wanted = Math.max(LEAST, Math.min(Math.floor(this.mode.botGroups), wish)) * this.groupSize;
    this.playing = 0;
    this.fill();
  }
  override addPlayer(id: string, name: string, bot = false): Player {
    const p = super.addPlayer(id, name, bot);
    // A substitute can use its team colour, but a person needs a colour in the wardrobe.
    if (!bot && p.color >= NUM_COLORS) {
      const spare = [...this.state.players.values()].find((q) => q.bot && q.color < NUM_COLORS);
      if (spare) this.setProfile(id, { color: spare.color });
    }
    if (!bot && this.state.phase === "lobby") this.fill();
    return p;
  }
  /** Somebody joins the running match, in the place of a bot. */
  override enter(id: string): void {
    const p = this.state.players.get(id);
    if (p && !p.bot && !p.inGame) {
      // Preferably in the group they were in, and otherwise with somebody who plays with a bot.
      const bots = [...this.state.players].filter(([, q]) => q.bot), spare = bots.find(([, q]) => q.team === p.team) ?? bots.find(([other]) => this.bands.mates(other).some(([, q]) => !q.bot)) ?? bots.at(-1);
      // Points belong to the group, so they stay with the place.
      p.kos = spare?.[1].kos ?? 0;
      if (spare) { p.team = spare[1].team; this.removePlayer(spare[0]); }
      p.inGame = true;
      this.note({ k: "swap", id });
      this.fill();
    }
    super.enter(id);
  }
  override leaveMatch(id: string): void {
    const p = this.state.players.get(id), was = p?.inGame;
    super.leaveMatch(id);
    if (!p || p.inGame) return;
    p.fall = p.hang = 0;
    if (was && !p.bot) this.replace(id, p);
  }
  override removePlayer(id: string): void {
    const p = this.state.players.get(id);
    super.removePlayer(id);
    this.bands.forget(id);
    if (p && !p.bot && p.inGame) this.replace(id, p);
  }
  /** A bot takes the place of somebody who left, and their points. */
  private replace(id: string, p: Player): void {
    this.bands.forget(id);
    this.note({ k: "swap", id });
    const before = new Set(this.state.players.keys());
    this.fill();
    if (this.state.phase === "lobby") return;
    const team = [...this.state.players].filter(([, q]) => q.inGame && q.team === p.team), heir = team.find(([other]) => !before.has(other)) ?? team[0];
    if (heir) heir[1].kos += p.kos;
  }
  override startMatch(again = false): void {
    this.playing = 0;
    // Everybody in the lobby plays along.
    if (this.state.phase === "lobby") for (const p of this.state.players.values()) p.inGame = true;
    if (this.inGame.length) this.fill();
    super.startMatch(again);
    this.playing = this.teams;
  }
  override toLobby(): void {
    this.playing = 0;
    // Before the bots are counted, so that nothing of the last match stays.
    this.state.phase = "lobby";
    // Whoever sat out is back, and then there may be too many bots.
    for (const p of this.state.players.values()) p.inGame = true;
    this.fill();
    super.toLobby();
  }

  /** The size of the groups can be edited too. */
  override contentChanged(): void {
    super.contentChanged();
    if (this.inGame.length) this.fill();
  }

  // ---------------------------------------------------------------- players

  protected newPlayer(): Player {
    const p = new Player();
    // The core gives everybody two weapons. They stay empty here.
    p.a = new Slot();
    p.b = new Slot();
    return p;
  }
  protected newMeta(cls: string, bot: boolean): PlayerMeta { return { lastHitBy: "", lastHitAt: -99, fell: false, respawnIn: 0, nextClass: cls, brain: bot ? newBrain() : null }; }

  spawn(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!, { tiles } = this.state;
    const near = [...this.state.players.values()].filter((q) => q !== p && this.active(q)), others = near.filter((q) => !this.sameTeam(p, q));
    const far = (o: Point, t: Point) => Math.hypot(o.x - t.x, o.y - t.y);
    // Not on a tile that is about to go.
    const crowd = this.inGame.length, soon = (this.state.phase === "playing" ? this.state.timer : 0) + 3, stays = (i: number) => this.crumble.stays(i, soon, this.mode, crowd);
    let best = TILES[0], bestScore = -Infinity;
    TILES.forEach((t, i) => {
      if (tiles[i] >= TILE.FALLING) return;
      let score = Math.min(9, ...others.map((o) => far(o, t))) + this.rng() * 3 + t.neighbors.filter((n) => tiles[n] < TILE.FALLING).length * 2;
      if (near.some((o) => far(o, t) < 1.5)) score -= 30;
      if (!stays(i)) score -= 60;
      if (score > bestScore) { bestScore = score; best = t; }
    });
    // Next to your partner, if they are already there.
    this.bands.forget(id);
    const mate = this.bands.mates(id).map(([, q]) => q).find((q) => this.active(q));
    const beside = mate ? (TILES[tileAt(mate.x, mate.y)]?.neighbors ?? []).filter((i) => tiles[i] < TILE.FALLING && stays(i) && !near.some((o) => far(o, TILES[i]) < 1.2)) : [];
    if (beside.length) best = TILES[beside.reduce((a, b) => (this.crumble.rankOf(b) < this.crumble.rankOf(a) ? b : a))];
    Object.assign(p, { x: best.x, y: best.y, vx: 0, vy: 0, mx: 0, my: 0, yankT: 0, air: 0, hang: 0, fall: 0, alive: true, shield: this.rules.spawnShield });
    p.aim = Math.atan2(-best.y, -best.x);
    m.fell = false;
    m.lastHitBy = "";
    this.equip(p, m.nextClass);
  }

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id);
    if (!p) return;
    stepPlayer(p, cmd, this.world, this.bands.mates(id).map(([, q]) => q), dt);
    if (cmd.yank && !this.world.frozen) this.bands.yank(id, p);
  }

  /** The one way to push anybody. `knock` is the distance in units. */
  push(id: string, dx: number, dy: number, knock: number, by: string): void {
    const p = this.state.players.get(id), m = this.meta.get(id), from = this.state.players.get(by);
    if (!p || !m || !this.active(p) || this.world.frozen || p.shield > 0 || (from && this.sameTeam(from, p))) return;
    const d = Math.hypot(dx, dy) || 1;
    p.vx += (dx / d) * knock * this.rules.knockDecay;
    p.vy += (dy / d) * knock * this.rules.knockDecay;
    m.lastHitBy = by; m.lastHitAt = this.time;
    this.emit({ k: "hit", id, x: p.x, y: p.y, a: Math.atan2(dy, dx), by, power: knock });
  }

  // ---------------------------------------------------------------- the world step

  tick(dt: number): void {
    this.time += dt;
    for (const [id, p] of this.state.players) {
      const brain = this.meta.get(id)?.brain;
      if (brain) this.apply(id, botThink(this, id, p, brain, dt), dt);
    }
    this.stepTiles(dt);
    this.stepContacts();
    if (this.state.phase !== "results") this.bands.step();
    this.stepFalls(dt);
    this.stepPhase(dt);
    if (this.state.phase === "results") this.settle();
  }

  /** The only way to change a tile. */
  setTile(i: number, s: number): void { this.state.tiles[i] = s; this.changed.add(i); this.tileAge[i] = 0; }

  private stepTiles(dt: number): void {
    const { mode } = this, { tiles, timer } = this.state;
    for (const i of this.changed) {
      this.tileAge[i] += dt;
      if (tiles[i] === TILE.FALLING && this.tileAge[i] >= this.rules.tileWarning) this.setTile(i, TILE.GONE);
    }
    if (this.state.phase !== "playing" || mode.crumbleAfter <= 0 || timer < mode.crumbleAfter) return;
    const { order } = this.crumble;
    for (let k = this.crumble.left(timer, mode, this.inGame.length); k < order.length; k++) if (tiles[order[k]] < TILE.FALLING) this.setTile(order[k], TILE.FALLING);
  }

  /** People bumping into each other, or being bowled over. */
  private stepContacts(): void {
    const all = [...this.state.players].filter(([, p]) => this.active(p)), r = this.rules.playerRadius;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [ida, a] = all[i], [idb, b] = all[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), yanked = a.yankT > 0 || b.yankT > 0;
        if (d > r * 2 + (yanked ? 0.15 : 0)) continue;
        if (yanked) {
          if (this.sameTeam(a, b)) continue;
          if (a.yankT > 0) this.bands.bowl(ida, a, idb, b);
          if (b.yankT > 0) this.bands.bowl(idb, b, ida, a);
          continue;
        }
        const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0, push = (r * 2 - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  private stepFalls(dt: number): void {
    for (const [id, p] of this.state.players) {
      const m = this.meta.get(id)!;
      p.shield = Math.max(0, p.shield - dt);
      if (p.alive && p.fall > 0 && !m.fell) { m.fell = true; this.bands.fell(id, p); continue; }
      if (p.alive && p.fall > this.rules.fallTime) { p.alive = false; m.respawnIn = this.rules.respawnDelay; }
      else if (!p.alive && p.inGame && this.mode.respawn) {
        m.respawnIn -= dt;
        // A group comes back together.
        const mates = this.bands.mates(id);
        if (m.respawnIn > 0 || mates.some(([, q]) => q.alive && q.fall > 0)) continue;
        this.spawn(id);
        for (const [other, q] of mates) if (!q.alive) this.spawn(other);
      }
    }
  }

  /** The match is decided: everybody stands still, and whoever has no floor is put back on it. Whoever fell before that still falls. */
  private settle(): void {
    const { tiles } = this.state;
    for (const i of this.changed) if (tiles[i] === TILE.FALLING) this.setTile(i, TILE.CRACKED);
    for (const p of this.state.players.values()) {
      if (!p.alive || p.fall > 0) continue;
      p.yankT = p.vx = p.vy = p.mx = p.my = p.air = p.hang = 0;
      if (this.solidAt(p.x, p.y)) continue;
      const floor = TILES.filter((_, i) => tiles[i] < TILE.FALLING), far = (t: Point) => Math.hypot(t.x - p.x, t.y - p.y);
      const free = floor.filter((t) => ![...this.state.players.values()].some((q) => q !== p && this.active(q) && Math.hypot(q.x - t.x, q.y - t.y) < 1));
      const to = (free.length ? free : floor).sort((a, b) => far(a) - far(b))[0];
      if (to) { p.x = to.x; p.y = to.y; }
    }
  }

  loadLevel(): void {
    const s = this.state;
    const base = buildFloor(this.content.levels[s.level] ?? Object.values(this.content.levels)[0]);
    this.crumble = new Crumble(base, this.rng);
    this.changed.clear();
    base.forEach((v, i) => { if (s.tiles[i] !== v) s.tiles[i] = v; this.tileAge[i] = 0; });
  }
}

import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import type { ClassDef, Content, ObstacleDef, WeaponDef } from "./spec.ts";
import { defaultContent } from "./library.ts";
import { circleHitsWall, obstacleTurn, segmentHitsWall } from "./geometry.ts";
import { MAX_TILES, circleHitsBlock, gridOf, wallBetween, type Grid } from "./grid.ts";
import { FEW, buildLevel, buildObstacles, sized } from "./level.ts";
import { Match, PRACTICE, type MatchMeta } from "../../core/shared/match.ts";
import { solids, stepPlayer, type MoveWorld } from "./move.ts";
import { Barrier, Bomb, Bullet, GameState, Obstacle, Player, TILE, type Command, type Fx } from "./schema.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { BOMB_R, BULLET_R } from "./config.ts";
import { STAR_FALL, doomTimes, isFinale, leaderOf, racePlace, shoved } from "./stakes.ts";
import { Slot } from "../../core/shared/schema.ts";

export type { Profile } from "../../core/shared/match.ts";
interface PlayerMeta extends MatchMeta { lastHitBy: string; lastHitAt: number; fell: boolean; hitAt: number; booedAt: number; rammed: boolean; slamCd: number; brain: Brain | null }
interface BulletMeta { x: number; y: number; left: number; walls: Set<string> }
type Blast = Pick<WeaponDef, "blastRadius" | "knock" | "damage" | "healthDamage" | "wallDamage" | "blastIgnoresWalls" | "tileHits" | "tileSplash" | "tileSplashRadius">;
/** Seconds between the parts of a chain reaction. */
const CHAIN = 0.12;
interface BombMeta { vx: number; vy: number; t: number; flight: number; arc: number }

const blastOf = (o: ObstacleDef): Blast => ({
  blastRadius: o.blastRadius, knock: o.blastKnock, damage: o.blastDamage, healthDamage: o.blastHealthDamage, wallDamage: 200, blastIgnoresWalls: false,
  tileHits: o.blastTileHits, tileSplash: o.blastTileHits, tileSplashRadius: 2.3,
});

/** The authoritative game. It has no networking or rendering, so tests can run it directly. */
export class Sim extends Match<Player, Content, PlayerMeta> {
  readonly state = new GameState();
  content: Content;
  time = 0;
  private bullets = new Map<string, BulletMeta>();
  private bombs = new Map<string, BombMeta>();
  private base: number[] = [];
  private tileAge = Array<number>(MAX_TILES).fill(0);
  /** Tiles that differ from how the level started. Reading all of state.tiles is slow. */
  private changed = new Set<number>();
  /** The tiles of the current level. */
  grid: Grid = gridOf(undefined);
  private world: MoveWorld<Barrier | Obstacle>;
  /** Where obstacles belong, and how long the broken ones have been gone. */
  private places = new Map<number, { kind: string; gone: number }>();
  /** Seconds until the next giant star. */
  private starIn = 0;
  /** When every tile lets go because the edge crumbles. */
  private doom: Float32Array = new Float32Array(0);
  /** How far every tile is from a goal, for the bots. Forgotten as soon as a tile or an obstacle changes. */
  readonly ways = new Map<number, Int16Array>();
  private few = 1;
  private blasts: { t: number; x: number; y: number; blast: Blast; owner: string }[] = [];

  /** Whose input is being applied. */
  private moving = "";
  private emit: (fx: Fx) => void;
  readonly rng: () => number;

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    this.emit = opts.emit ?? (() => {});
    this.rng = opts.rng ?? Math.random;
    const sim = this;
    this.world = {
      get rules() { return sim.rules; },
      get frozen() { return sim.state.phase === "countdown" || sim.state.phase === "lobby"; },
      solid: (x, y) => sim.solidAt(x, y),
      get grid() { return sim.grid; },
      // Air dashes need the live floor. Room walls never change.
      get tiles() { return sim.grid.kind === "hex" ? sim.state.tiles : sim.base; },
      walls: () => solids(sim.state),
      onDashWall: (w) => { if (w instanceof Barrier) sim.breakWall(w); else sim.wear(w as Obstacle, "dash", 1, sim.moving); },
    };
    this.contentChanged();
    this.startMatch();
  }

  // ---------------------------------------------------------------- the first match of an evening

  private waited = 0; private introduced = new Set<string>();
  /** People who were in the lobby together get time to choose a fighter, and see how it works. Once, and again when somebody new is there: then it only waits for them. */
  startMatch(again = false): void {
    super.startMatch(again); const m = this.mode;
    // Whoever practised knows how it works, and chooses a fighter meanwhile.
    if (this.state.practice === PRACTICE.on) for (const [id, p] of this.state.players) if (!p.bot && p.inGame) this.introduced.add(id);
    if (this.state.practice === PRACTICE.on || this.single || this.waited < 1 || this.state.phase !== "countdown" || ![...this.state.players].some(([id, p]) => !p.bot && p.inGame && !this.introduced.has(id))) return;
    this.state.timer = m.countdown + m.pickTime + m.introTime; for (const [id, p] of this.state.players) { p.ready = p.bot || this.introduced.has(id); if (!p.bot && p.inGame) this.introduced.add(id); }
  }
  protected playing(): number { let n = 0; for (const p of this.state.players.values()) if (p.inGame) n++; return n; }
  protected stepPhase(dt: number): void {
    const s = this.state, rest = this.mode.countdown + this.mode.introTime; if (s.phase === "lobby") { this.waited += dt; if (s.few !== this.playing() < FEW && this.content.levels[s.level]?.smallMap) this.toLobby(); }
    if (s.phase === "countdown" && s.practice !== PRACTICE.on && s.timer > rest && [...s.players.values()].every((p) => p.ready || p.bot || !p.inGame)) {
      // The ready buttons were for the fighter picks. Keep the introduction before the shared countdown.
      s.timer = rest;
      for (const p of s.players.values()) p.ready = p.bot;
    }
    super.stepPhase(dt);
  }

  // ---------------------------------------------------------------- lookups

  tvCue(): TVCue | undefined {
    // Even the timing of a knockout can reveal what happened behind a wall.
    if (this.mode.sight) return "quiet";
  }

  get rules() { return this.content.world.main; }
  solidAt(x: number, y: number): boolean {
    const i = this.grid.at(x, y);
    return i >= 0 && this.state.tiles[i] !== TILE.GONE;
  }
  /** The contact of a circle with the walls of the level. */
  block(x: number, y: number, r: number) { return circleHitsBlock(this.grid, this.base, x, y, r); }
  /** The state of one tile, without going through the slow synced list when it never changed. */
  tile(i: number): number { return this.changed.has(i) ? this.state.tiles[i] : this.base[i]; }
  /** Is there a wall of the level between two points? */
  walled(x: number, y: number, tx: number, ty: number): boolean { return wallBetween(this.grid, this.base, x, y, tx, ty); }
  /** How a bot plays. The arena gives every bot its own. */
  skillOf(_p: Player): Content["bots"]["main"] { return this.content.bots.main; }
  /** Modes with health hardly push at all, but a law always does. */
  readonly law: LawHooks = { push: () => this.rules.knockDecay * this.rules.knockScale * Math.max(1, this.mode.knockScale) };
  /** Can it be hit, pushed and targeted? */
  active(p: Player): boolean { return p.alive && p.fall === 0; }

  /** The first obstacle that stops shots between two points. */
  cover(x: number, y: number, tx: number, ty: number): Obstacle | null {
    let best: Obstacle | null = null, near = Infinity;
    for (const o of this.state.obstacles.values()) {
      const d = Math.hypot(o.x - x, o.y - y);
      if (d < near && this.content.obstacles[o.kind]?.blocksShots && segmentHitsWall(x, y, tx, ty, o)) { best = o; near = d; }
    }
    return best;
  }

  // ---------------------------------------------------------------- players

  /** A fighter change must not grant a free reload, bomb or dash during a fight. */
  override setClass(id: string, cls: string): void {
    const p = this.state.players.get(id);
    if (!p?.inGame || this.state.phase !== "playing" || this.mode.winBy !== "kos") return super.setClass(id, cls);
    if (cls === p.cls || !Object.hasOwn(this.content.classes, cls)) return;
    const { dashCd, barrierCd } = p;
    const keep = (slot: Slot) => {
      const { cd, reload, ammo } = slot, capacity = this.content.weapons[slot.weapon]?.magazine;
      return () => {
        slot.cd = cd; slot.reload = reload;
        if (capacity) slot.ammo = Math.floor(slot.ammo * ammo / capacity);
      };
    };
    const primary = keep(p.a), secondary = keep(p.b);
    super.setClass(id, cls);
    primary(); secondary();
    p.dashCd = dashCd; p.barrierCd = barrierCd;
  }

  protected newPlayer(): Player {
    const p = new Player();
    p.a = new Slot();
    p.b = new Slot();
    return p;
  }
  protected newMeta(cls: string, bot: boolean): PlayerMeta {
    return { lastHitBy: "", lastHitAt: -99, fell: false, hitAt: -99, booedAt: -99, rammed: false, slamCd: 0, respawnIn: 0, nextClass: cls, brain: bot ? newBrain() : null };
  }
  override leaveMatch(id: string): void {
    super.leaveMatch(id);
    const p = this.state.players.get(id);
    if (p && !p.inGame) { p.fall = 0; p.ghost = false; p.giant = 0; }
  }
  override enter(id: string): void {
    super.enter(id);
    const p = this.state.players.get(id);
    // Too late for this round, but not too late to haunt it.
    if (p && !p.alive && !p.ghost) { p.x = p.y = 0; this.haunt(p); }
  }

  /** What the number of players decides: when which tile lets go, and how much a hit does. */
  private plan(): void {
    const people = [...this.state.players.values()].filter((p) => p.inGame).length;
    this.few = this.mode.respawn && this.mode.winBy !== "none" ? 1 + this.rules.fewPeople * Math.max(0, 8 - people) : 1;
    this.state.keep = this.mode.crumbleKeep > 0 ? Math.min(250, Math.round(this.mode.crumbleKeep * Math.max(1, people / 8))) : 0;
    // A few people on a large floor hardly meet, so for them it shrinks earlier.
    this.state.edge = this.mode.crumbleAfter * (this.mode.crumbleBy > 0 ? Math.min(1, 0.2 + people / 10) : 1);
    this.doom = doomTimes(this.mode, this.grid.tiles, this.base, this.state.keep, this.state.edge);
  }
  /** Bots come in different hats, as long as there are enough. */
  override addPlayer(id: string, name: string, bot = false): Player {
    const p = super.addPlayer(id, name, bot);
    if (!bot) return p;
    const worn = new Set([...this.state.players.values()].filter((q) => q !== p).map((q) => q.skin)), free = Object.keys(this.content.skins).filter((s) => !worn.has(s));
    if (worn.has(p.skin) && free.length) p.skin = free[Math.floor(this.rng() * free.length)];
    return p;
  }
  /** In Last One Standing a player over the edge can still dash back. Count the fall before announcing a winner. */
  protected override forced(): string | undefined {
    const m = this.mode;
    if (m.winBy === "last" && !m.respawn) {
      for (const [id, p] of this.state.players) if (p.inGame && p.alive && p.fall > 0 && !this.meta.get(id)!.fell) return "";
    }
    if (m.winBy !== "kos" || m.finale <= 0 || m.timeLimit <= 0 || this.teams || this.state.timer < m.timeLimit) return undefined;
    const leaders = [...this.state.players].filter(([, p]) => p.inGame && racePlace(this.state, p) === 1);
    // The usual draw rule shares first place in Party or War, and replays a standalone round.
    return leaders.length === 1 ? leaders[0][0] : undefined;
  }

  protected override result() {
    const result = super.result();
    if (this.mode.winBy === "kos" && this.mode.finale > 0 && !this.teams && (this.single || this.mode.winsNeeded <= 1)) {
      for (const entry of result.players) entry.place = racePlace(this.state, this.state.players.get(entry.id)!);
      result.players.sort((a, b) => a.place - b.place);
    }
    if (this.state.phase === "results" && this.single && this.mode.winBy === "last" && !this.mode.respawn) {
      // Only the simulation knows how long everybody stayed in. Show the same places that Party gets.
      for (const entry of result.players) this.state.players.get(entry.id)!.finalPlace = entry.place;
    }
    return result;
  }

  // ---------------------------------------------------------------- ghosts

  /** Lets somebody who is out until the next round float around. They begin above the floor that is closest by, where the others are, and not in the air below it. */
  private haunt(p: Player): void {
    if (!this.rules.ghosts || this.mode.respawn || !p.inGame || this.state.phase !== "playing") return;
    Object.assign(p, { ghost: true, fall: 0, vx: 0, vy: 0, mx: 0, my: 0, dashT: 0, dashCd: 1 });
    let best = Infinity, x = 0, y = 0;
    this.grid.tiles.forEach((t, i) => { const d = Math.hypot(t.x - p.x, t.y - p.y); if (d < best && this.tile(i) < TILE.FALLING) { best = d; x = t.x; y = t.y; } });
    p.x = x; p.y = y;
  }
  /** Pushes everybody close by away from the ghost. No damage, and no credit if they fall. */
  private boo(id: string, p: Player): void {
    const R = this.rules, to: string[] = [];
    p.dashCd = R.ghostCooldown * R.cooldownScale;
    for (const [oid, o] of this.state.players) {
      const m = this.meta.get(oid)!, dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
      if (!this.active(o) || d > R.ghostRange || !this.canHurt(id, o) || this.time - m.booedAt < R.ghostRest) continue;
      const v = (R.ghostPush * R.knockScale * this.mode.knockScale * R.knockDecay) / this.classOf(o).weight, a = d > 0.05 ? Math.atan2(dy, dx) : p.aim;
      o.vx += Math.cos(a) * v;
      o.vy += Math.sin(a) * v;
      m.booedAt = this.time;
      to.push(oid);
    }
    this.emit({ k: "boo", x: p.x, y: p.y, r: R.ghostRange, id, to });
  }

  spawn(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!;
    const enemies: Player[] = [], mates: Player[] = [];
    for (const q of this.state.players.values()) {
      if (q !== p && this.active(q)) (this.sameTeam(p, q) ? mates : enemies).push(q);
    }
    const taken = new Set([...this.state.obstacles.values()].map((o) => this.grid.at(o.x, o.y))), rooms = this.grid.kind === "square";
    const depth = this.depths();
    let best = this.grid.tiles[0], bestScore = -Infinity;
    this.grid.tiles.forEach((t, i) => {
      const tile = this.tile(i);
      if ((tile !== TILE.SOLID && tile !== TILE.CRACKED) || taken.has(i)) return;
      let enemy = Infinity, mate = Infinity, open = 0;
      for (const o of enemies) enemy = Math.min(enemy, Math.hypot(o.x - t.x, o.y - t.y));
      for (const o of mates) mate = Math.min(mate, Math.hypot(o.x - t.x, o.y - t.y));
      for (const n of t.neighbors) if (this.tile(n) === TILE.SOLID && !taken.has(n)) open++;
      let score = Math.min(rooms ? 18 : 9, enemy) + this.rng() * 3;
      score += open * 1.5;
      // As far from the edge as this floor allows, up to four tiles.
      score += depth[i] * 5;
      if (Math.min(enemy, mate) < 1.5) score -= 30;
      if (rooms) {
        // Out of sight of enemies, and close to teammates.
        for (const o of enemies) if (!this.walled(o.x, o.y, t.x, t.y)) score -= 12;
        if (mates.length) score -= 0.8 * mate;
      }
      if (score > bestScore) { bestScore = score; best = t; }
    });
    Object.assign(p, { x: best.x, y: best.y, vx: 0, vy: 0, mx: 0, my: 0, dashT: 0, air: 0, fall: 0, alive: true, ghost: false, dmg: 0, hp: 1, maxHp: 1, giant: 0, slam: 0, shield: this.mode.spawnShield });
    p.aim = Math.atan2(-best.y, -best.x);
    m.fell = false;
    m.lastHitBy = "";
    m.hitAt = -99;
    m.slamCd = 0;
    this.equip(p, m.nextClass);
    this.fitHealth(p);
  }
  /** How many tiles every tile is away from the nearest hole, up to 4. Tiles that are about to go count as holes. */
  private depths(): Uint8Array {
    const tiles = this.grid.tiles, out = new Uint8Array(tiles.length), hole = (i: number) => this.tile(i) >= TILE.FALLING || (this.state.phase === "playing" && this.doom[i] < this.state.timer + 5);
    let edge = tiles.flatMap((t, i) => (hole(i) ? [] : t.neighbors.length < (this.grid.kind === "hex" ? 6 : 4) || t.neighbors.some(hole) ? [i] : (out[i] = 4, [])));
    for (let d = 1; d < 4 && edge.length; d++) {
      const next: number[] = [];
      for (const i of edge) out[i] = d;
      for (const i of edge) for (const n of tiles[i].neighbors) if (out[n] === 4) { out[n] = d + 1; next.push(n); }
      edge = next;
    }
    return out;
  }
  /** Keeps the share of health when the class, mode or settings change. */
  private fitHealth(p: Player): void {
    const max = this.mode.health * this.classOf(p).health;
    if (max === p.maxHp) return;
    p.hp = p.maxHp > 0 ? (p.hp / p.maxHp) * max : max;
    p.maxHp = max;
  }

  // ---------------------------------------------------------------- one player's input step

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id);
    if (!p) return;
    const wasDashing = p.dashT > 0, C = this.classOf(p);
    const canAct = this.active(p) && !this.world.frozen;
    this.moving = id;
    stepPlayer(p, cmd, C, this.world, dt);
    if (p.ghost && (cmd.a || cmd.dash) && p.dashCd <= 0 && this.state.phase === "playing") this.boo(id, p);
    if (!wasDashing && p.dashT > 0) this.emit({ k: "dash", id, a: Math.atan2(p.dashY, p.dashX) });
    if (!canAct) return;
    // A giant has fists instead of a gun.
    if (p.giant > 0) {
      const m = this.meta.get(id)!;
      m.slamCd = Math.max(0, m.slamCd - dt);
      if ((cmd.a || cmd.b) && p.slam <= 0 && m.slamCd <= 0) { p.slam = Math.max(1e-3, this.rules.slamWindup); m.slamCd = this.rules.slamWindup + this.rules.slamRest; }
      return;
    }

    this.stepSlot(id, p, p.a, C.primary, cmd.a, cmd, dt);
    this.stepSlot(id, p, p.b, C.secondary, cmd.b, cmd, dt);

    p.barrierCd = Math.max(0, p.barrierCd - dt);
    if (cmd.barrier && p.barrierCd <= 0 && this.active(p)) this.placeBarrier(id, p, C);
  }

  private stepSlot(id: string, p: Player, slot: Slot, weapon: string, pressed: boolean, cmd: Command, dt: number): void {
    if (slot.weapon !== weapon) this.load(slot, weapon); // the class was edited live
    // A weapon the new fighter lacks still cools down on the bench.
    slot.cd = Math.max(0, slot.cd - dt);
    const w = this.content.weapons[weapon];
    if (!w) return;
    const scale = this.rules.cooldownScale;
    if (w.magazine > 0) {
      if (slot.ammo > w.magazine) slot.ammo = w.magazine;
      if (slot.reload > 0) {
        slot.reload = Math.max(0, slot.reload - dt);
        if (slot.reload > 0) return;
        slot.ammo = w.magazine;
      } else if (slot.ammo <= 0 || (cmd.reload && slot.ammo < w.magazine)) {
        slot.reload = Math.max(1e-3, w.reload * scale);
        return;
      }
    }
    if (!pressed || slot.cd > 0 || !this.active(p)) return;
    p.shield = 0;
    slot.cd = scale / w.fireRate;
    if (w.magazine > 0) slot.ammo--;
    this.fire(id, p, weapon, w, cmd);
  }

  private fire(id: string, p: Player, weapon: string, w: WeaponDef, cmd: Command): void {
    const n = Math.round(w.pellets);
    for (let i = 0; i < n; i++) {
      const even = n > 1 ? (i / (n - 1) - 0.5) * w.spread : 0;
      const a = cmd.aim + even + (this.rng() - 0.5) * (n > 1 ? w.spread / n : w.spread);
      const c = Math.cos(a), s = Math.sin(a), key = `p${this.nextId++}`;
      if (w.kind === "lob") {
        const dist = Math.max(0.5, Math.min(w.range, cmd.dist || 0.5));
        const b = new Bomb();
        Object.assign(b, { x: p.x, y: p.y, z: 0.8, fuse: w.fuse, weapon, owner: id });
        this.state.bombs.set(key, b);
        this.bombs.set(key, { vx: c * w.speed, vy: s * w.speed, t: 0, flight: dist / w.speed, arc: dist * 0.22 });
      } else {
        const b = new Bullet();
        Object.assign(b, { x: p.x, y: p.y, vx: c * w.speed, vy: s * w.speed, weapon, owner: id });
        this.state.bullets.set(key, b);
        this.bullets.set(key, { x: p.x, y: p.y, left: w.range, walls: new Set() });
      }
    }
    if (w.recoil > 0) {
      const v = w.recoil * this.rules.knockDecay * this.rules.knockScale * this.mode.knockScale;
      p.vx -= Math.cos(cmd.aim) * v;
      p.vy -= Math.sin(cmd.aim) * v;
    }
    this.emit(w.kind === "lob" ? { k: "throw", id } : { k: "shot", x: p.x, y: p.y, a: cmd.aim, id, w: weapon });
  }

  private placeBarrier(id: string, p: Player, C: ClassDef): void {
    if (C.barrierMax < 1) return;
    const x = p.x + Math.cos(p.aim) * C.barrierDistance, y = p.y + Math.sin(p.aim) * C.barrierDistance;
    const wall = { x, y, a: p.aim, len: C.barrierLength };
    if (this.rules.barriersNeedFloor && !this.solidAt(x, y)) return;
    if (this.block(x, y, 0.05) || this.walled(p.x, p.y, x, y)) return;
    for (const o of this.state.obstacles.values()) if (Math.hypot(o.x - x, o.y - y) < o.r) return;
    for (const q of this.state.players.values()) {
      if (this.active(q) && circleHitsWall(q.x, q.y, this.rules.playerRadius, wall)) return;
    }
    const mine = [...this.state.barriers].filter(([, b]) => b.owner === id);
    if (mine.length >= Math.floor(C.barrierMax)) this.state.barriers.delete(mine[0][0]);
    const b = new Barrier();
    Object.assign(b, { ...wall, hp: C.barrierHealth, maxHp: C.barrierHealth, life: C.barrierLife, owner: id });
    this.state.barriers.set(`w${this.nextId++}`, b);
    p.barrierCd = C.barrierCooldown * this.rules.cooldownScale;
    this.emit({ k: "wall", x, y, a: p.aim });
  }

  // ---------------------------------------------------------------- damage

  /** The one way to hurt or push anybody. `knock` is the distance in units at 0% damage. */
  hurt(id: string, dx: number, dy: number, knock: number, damage: number, by: string, src: "gun" | "dash" | "blast", healthDamage = 0): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m || !this.active(p) || this.world.frozen || !this.canHurt(by, p) || p.shield > 0) return;
    if (p.giant > 0 && src !== "blast" && !((this.state.players.get(by)?.giant ?? 0) > 0)) return this.emit({ k: "shrug", id, x: p.x, y: p.y, a: Math.atan2(dy, dx) });
    const R = this.rules, d = Math.hypot(dx, dy) || 1;
    const power = (knock * R.knockScale * this.mode.knockScale * shoved(p.dmg, R.damageToKnock) * (isFinale(this.mode, this.state.timer) ? R.finaleKnock : 1)) / (this.classOf(p).weight * (p.giant > 0 ? R.giantWeight : 1));
    p.vx += (dx / d) * power * R.knockDecay;
    p.vy += (dy / d) * power * R.knockDecay;
    if (p.maxHp <= 0) p.dmg = Math.min(999, p.dmg + damage * R.damageScale * this.few);
    if (by !== id) { m.lastHitBy = by; m.lastHitAt = this.time; }
    const a = Math.atan2(dy, dx), lost = p.maxHp > 0 ? Math.min(p.hp, healthDamage * R.damageScale * (by === id ? this.mode.selfDamage : 1)) : 0;
    m.hitAt = this.time;
    // Where all the pushing so far ends.
    const off = p.maxHp <= 0 && power > 0.7 && !this.solidAt(p.x + p.vx / R.knockDecay, p.y + p.vy / R.knockDecay);
    this.emit({ k: "hit", x: p.x, y: p.y, a, id, by, power: Math.max(power, lost / 25), src, ...(off ? { off } : {}) });
    if (p.maxHp <= 0) return;
    p.hp -= lost;
    // During the results everybody can still shoot, but nobody drops out any more.
    if (p.hp > 1e-3) return;
    if (this.state.phase !== "playing") { p.hp = 1; return; }
    this.emit({ k: "down", id, by, a });
    this.out(id, p, m);
  }

  explode(x: number, y: number, w: Blast, owner: string): void {
    this.emit({ k: "boom", x, y, r: w.blastRadius });
    // Barriers shield whatever is behind them, even from the blast that destroys them.
    const walls = [...this.state.barriers.values()], obstacles = [...this.state.obstacles.values()];
    const cover = [...walls, ...obstacles.filter((o) => this.content.obstacles[o.kind]?.blocksBlasts)];
    const shielded = (tx: number, ty: number, self?: Obstacle) => !w.blastIgnoresWalls && cover.some((b) => b !== self && segmentHitsWall(x, y, tx, ty, b));
    for (const [id, p] of this.state.players) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d > w.blastRadius + this.rules.playerRadius || shielded(p.x, p.y) || this.walled(x, y, p.x, p.y)) continue;
      const k = 1 - 0.6 * Math.max(0, Math.min(1, (d - 0.8) / Math.max(0.1, w.blastRadius)));
      const dead = d < 1e-6;
      this.hurt(id, dead ? 1 : p.x - x, dead ? 0 : p.y - y, w.knock * k, w.damage * k, owner, "blast", w.healthDamage * k);
    }
    const { tiles } = this.grid, center = this.grid.at(x, y);
    const cx = center >= 0 ? tiles[center].x : x, cy = center >= 0 ? tiles[center].y : y;
    if (this.mode.breaksFloor) tiles.forEach((t, i) => {
      const hits = i === center ? w.tileHits : Math.hypot(t.x - cx, t.y - cy) <= w.tileSplashRadius ? w.tileSplash : 0;
      if (hits >= 1 && (i === center || !shielded(t.x, t.y))) this.hitTile(i, Math.floor(hits));
    });
    for (const b of walls) if (circleHitsWall(x, y, w.blastRadius, b)) this.hitWall(b, w.wallDamage, x, y);
    for (const o of obstacles) if (circleHitsWall(x, y, w.blastRadius, o) && !shielded(o.x, o.y, o) && !this.walled(x, y, o.x, o.y)) this.wear(o, "blast", 1, owner, x, y);
  }

  private hitWall(b: Barrier, damage: number, x: number, y: number): void {
    b.hp -= damage;
    if (b.hp <= 0) this.breakWall(b);
    else this.emit({ k: "chip", x, y, a: b.a });
  }
  private breakWall(b: Barrier): void {
    for (const [id, w] of this.state.barriers) {
      if (w !== b) continue;
      this.state.barriers.delete(id);
      this.emit({ k: "break", x: b.x, y: b.y, a: b.a });
      return;
    }
  }

  /** Damages an obstacle, if this kind of hit can break it. */
  private wear(o: Obstacle, how: "blast" | "shot" | "dash", amount: number, by: string, x = o.x, y = o.y): void {
    const def = this.content.obstacles[o.kind];
    if (!def || o.hp <= 0) return;
    const needed = { blast: def.bombsToBreak, shot: def.shotsToBreak, dash: def.dashesToBreak }[how];
    if (needed > 0) o.hp -= amount / needed;
    if (o.hp > 1e-4) {
      // Loose fittings come off even when the obstacle itself withstands this kind of hit.
      const p = how === "dash" ? this.state.players.get(by) : undefined, turn = obstacleTurn(def.look, o.x, o.y);
      const side = ((p?.x ?? x) - o.x) * Math.cos(turn) - ((p?.y ?? y) - o.y) * Math.sin(turn);
      o.chipped |= side < 0 ? 1 : 2;
      if (needed > 0 || how === "shot") this.emit({ k: "chip", x: how === "shot" ? x : o.x, y: how === "shot" ? y : o.y, a: 0 });
      return;
    }
    o.hp = 0;
    for (const [id, v] of this.state.obstacles) if (v === o) this.removeObstacle(id);
    this.emit({ k: "smash", x: o.x, y: o.y, kind: o.kind, chipped: o.chipped });
    if (def.blastRadius > 0) this.blasts.push({ t: CHAIN, x: o.x, y: o.y, blast: blastOf(def), owner: by });
  }

  hitTile(i: number, hits: number): void {
    const s = this.state.tiles[i];
    if (s >= TILE.FALLING) return;
    this.setTile(i, Math.min(TILE.FALLING, s + hits));
  }
  /** The only way to change a tile. */
  setTile(i: number, s: number): void {
    this.ways.clear();
    this.state.tiles[i] = s;
    this.changed.add(i);
    this.tileAge[i] = 0;
  }

  // ---------------------------------------------------------------- the world step

  tick(dt: number): void {
    this.time += dt;
    for (const [id, p] of this.state.players) {
      const brain = this.meta.get(id)?.brain;
      if (brain) this.apply(id, botThink(this, id, p, brain, dt), dt);
    }
    this.stepBullets(dt);
    this.stepBombs(dt);
    this.stepBarriers(dt);
    this.stepObstacles(dt);
    this.stepTiles(dt);
    this.stepStar(dt);
    this.stepContacts();
    this.stepFalls(dt);
    this.stepPhase(dt);
  }

  private stepBullets(dt: number): void {
    for (const [key, b] of [...this.state.bullets]) {
      const m = this.bullets.get(key)!, w = this.content.weapons[b.weapon];
      if (!w || !this.flyBullet(b, m, w, dt)) {
        this.state.bullets.delete(key);
        this.bullets.delete(key);
      }
    }
  }

  private flyBullet(b: Bullet, m: BulletMeta, w: WeaponDef, dt: number): boolean {
    const speed = Math.hypot(b.vx, b.vy), dist = Math.min(speed * dt, m.left), r = BULLET_R * w.size;
    const steps = Math.max(1, Math.ceil(dist / 0.25)), ux = b.vx / speed, uy = b.vy / speed;
    for (let i = 0; i < steps; i++) {
      const px = m.x, py = m.y;
      m.x += (ux * dist) / steps;
      m.y += (uy * dist) / steps;
      const block = this.block(m.x, m.y, r);
      if (block) {
        if (w.blastRadius > 0) this.explode(px, py, w, b.owner);
        else this.emit({ k: "chip", x: px, y: py, a: Math.atan2(block.ny, block.nx) });
        return false;
      }
      for (const [wid, wall] of this.state.barriers) {
        if (m.walls.has(wid) || !circleHitsWall(m.x, m.y, r, wall)) continue;
        m.walls.add(wid);
        if (w.blastRadius > 0 && !w.passWalls) { this.explode(px, py, w, b.owner); return false; }
        this.hitWall(wall, w.wallDamage, m.x, m.y);
        if (!w.passWalls) return false;
      }
      for (const o of this.state.obstacles.values()) {
        if (!this.content.obstacles[o.kind]?.blocksShots || !circleHitsWall(m.x, m.y, r, o)) continue;
        if (w.blastRadius > 0) this.explode(px, py, w, b.owner);
        else this.wear(o, "shot", w.wallDamage, b.owner, px, py);
        return false;
      }
      for (const [id, p] of this.state.players) {
        if (id === b.owner || !this.active(p) || !this.canHurt(b.owner, p) || Math.hypot(p.x - m.x, p.y - m.y) > r + this.rules.playerRadius) continue;
        if (w.blastRadius > 0) this.explode(px, py, w, b.owner);
        else {
          const push = this.mode.winBy === "kos" && !this.mode.health ? w.knock * w.racePower : w.knock;
          this.hurt(id, b.vx, b.vy, push, w.damage, b.owner, "gun", w.healthDamage);
        }
        return false;
      }
    }
    m.left -= dist;
    if (m.left > 1e-6) return true;
    if (w.blastRadius > 0) this.explode(m.x, m.y, w, b.owner);
    return false;
  }

  private stepBombs(dt: number): void {
    for (const [key, b] of [...this.state.bombs]) {
      const m = this.bombs.get(key)!, w = this.content.weapons[b.weapon];
      const remove = () => { this.state.bombs.delete(key); this.bombs.delete(key); };
      if (!w) { remove(); continue; }
      if (m.t < m.flight) {
        const step = Math.min(dt, m.flight - m.t);
        m.t += dt;
        b.x += m.vx * step;
        b.y += m.vy * step;
        const u = Math.min(1, m.t / m.flight);
        b.z = 0.8 * (1 - u) + 4 * m.arc * u * (1 - u);
        if (!w.passWalls) {
          for (const wall of this.state.barriers.values()) {
            const hit = circleHitsWall(b.x, b.y, BOMB_R, wall);
            if (!hit) continue;
            b.x += hit.nx * hit.depth;
            b.y += hit.ny * hit.depth;
            m.t = m.flight;
            b.z = 0;
          }
        }
        const block = this.block(b.x, b.y, BOMB_R);
        if (block) {
          b.x += block.nx * block.depth;
          b.y += block.ny * block.depth;
          m.t = m.flight;
          b.z = 0;
        }
        // Obstacles have a height, so a high throw goes over them.
        for (const o of this.state.obstacles.values()) {
          const hit = b.z < (this.content.obstacles[o.kind]?.height ?? 0) && circleHitsWall(b.x, b.y, BOMB_R, o);
          if (!hit) continue;
          b.x += hit.nx * hit.depth;
          b.y += hit.ny * hit.depth;
          m.t = m.flight;
          b.z = 0;
        }
      }
      if (m.t >= m.flight && !this.solidAt(b.x, b.y)) {
        this.emit({ k: "fizzle", x: b.x, y: b.y });
        remove();
        continue;
      }
      b.fuse -= dt;
      if (b.fuse <= 0 && m.t >= m.flight) {
        remove();
        this.explode(b.x, b.y, w, b.owner);
      }
    }
  }

  private stepBarriers(dt: number): void {
    for (const b of [...this.state.barriers.values()]) {
      b.life -= dt;
      if (b.life <= 0 || (this.rules.barriersNeedFloor && !this.solidAt(b.x, b.y))) this.breakWall(b);
    }
  }

  private stepObstacles(dt: number): void {
    for (const b of [...this.blasts]) {
      b.t -= dt;
      if (b.t > 0) continue;
      this.blasts.splice(this.blasts.indexOf(b), 1);
      this.explode(b.x, b.y, b.blast, b.owner);
    }
    const standing = new Set<number>();
    for (const [id, o] of [...this.state.obstacles]) {
      if (this.solidAt(o.x, o.y)) standing.add(this.grid.at(o.x, o.y));
      else this.removeObstacle(id); // falls with its tile
    }
    const wait = this.mode.obstacleRegrow;
    for (const [i, place] of this.places) {
      if (standing.has(i)) { place.gone = 0; continue; }
      place.gone += dt;
      if (wait <= 0 || place.gone < wait || this.state.tiles[i] >= TILE.FALLING) continue;
      const t = this.grid.tiles[i], r = (this.content.obstacles[place.kind]?.size ?? 1) + this.rules.playerRadius;
      if ([...this.state.players.values()].some((p) => this.active(p) && Math.hypot(p.x - t.x, p.y - t.y) < r)) continue;
      this.addObstacle(i, place.kind);
    }
  }
  private removeObstacle(id: string): void { this.state.obstacles.delete(id); this.ways.clear(); }
  private addObstacle(i: number, kind: string): void {
    this.ways.clear();
    const def = this.content.obstacles[kind];
    if (!def) return;
    const o = new Obstacle();
    Object.assign(o, { x: this.grid.tiles[i].x, y: this.grid.tiles[i].y, r: def.size, kind, hp: 1 });
    this.state.obstacles.set(`o${this.nextId++}`, o);
  }
  override contentChanged(): void {
    super.contentChanged();
    if (this.base.length) this.plan();
    for (const [id, o] of [...this.state.obstacles]) {
      const def = this.content.obstacles[o.kind];
      if (def) o.r = def.size; else this.removeObstacle(id);
    }
  }

  private stepTiles(dt: number): void {
    const mode = this.mode, tiles = this.state.tiles, now = this.state.phase === "playing" ? this.state.timer : -1, back = mode.finaleRegrow > 0 && isFinale(mode, now) ? mode.finaleRegrow : mode.tileRegrow;
    for (const i of [...this.changed]) {
      const s = tiles[i];
      if (s === this.base[i]) { this.changed.delete(i); continue; }
      this.tileAge[i] += dt;
      if (s === TILE.FALLING && this.tileAge[i] >= this.rules.tileWarning) this.setTile(i, TILE.GONE);
      else if (s !== TILE.FALLING && back > 0 && this.tileAge[i] >= back && this.doom[i] > now && (mode.crumbleAfter <= 0 || this.state.phase !== "results")) this.setTile(i, this.base[i]);
    }
    if (mode.crumbleAfter <= 0 || now < this.state.edge) return;
    for (let i = 0; i < this.doom.length; i++) if (this.doom[i] <= now && this.tile(i) < TILE.FALLING) this.hitTile(i, 2);
  }

  /** Will this place go down within so many seconds, because the edge crumbles? */
  doomed(x: number, y: number, soon: number): boolean {
    const i = this.grid.at(x, y);
    return i < 0 || (this.state.phase === "playing" && this.doom[i] <= this.state.timer + soon);
  }

  /** Now and then a star falls out of the sky. Whoever gets it is a giant for a while. */
  private stepStar(dt: number): void {
    const s = this.state, R = this.rules;
    for (const [id, p] of s.players) {
      if (p.giant > 0) {
        p.giant = Math.max(0, p.giant - dt);
        // Where a giant lands after a dash, the floor cracks.
        const m = this.meta.get(id)!, now = p.dashT > 0;
        if (m.rammed && !now && this.active(p)) this.stomp(id, p, 1.6);
        m.rammed = now;
        if (!this.active(p) || p.giant <= 0) { p.slam = 0; continue; }
        if (p.slam > 0 && (p.slam -= dt) <= 0) { p.slam = 0; this.slam(id, p); }
        this.trample(id, p);
      }
    }
    if (this.mode.starEvery <= 0 || s.phase !== "playing" || R.giantTime <= 0) { s.star = 0; return; }
    if (s.star === 0) {
      this.starIn -= dt;
      // Not when there is no time left to enjoy it.
      if (this.starIn > 0 || (this.mode.timeLimit > 0 && this.mode.timeLimit - s.timer < R.giantTime + STAR_FALL)) return;
      let best = -1, score = -Infinity;
      const taken = new Set([...s.obstacles.values()].map((o) => this.grid.at(o.x, o.y)));
      this.grid.tiles.forEach((t, i) => { if (this.tile(i) !== TILE.SOLID || taken.has(i) || this.doomed(t.x, t.y, 9)) return; const v = this.rng() * 5 - Math.hypot(t.x, t.y) - 4 * t.neighbors.filter((n) => taken.has(n) || this.tile(n) >= TILE.FALLING).length; if (v > score) { score = v; best = i; } });
      this.starIn = this.mode.starEvery;
      if (best < 0) return;
      s.starX = this.grid.tiles[best].x; s.starY = this.grid.tiles[best].y; s.star = -STAR_FALL;
      this.emit({ k: "star", x: s.starX, y: s.starY });
      return;
    }
    if (s.star < 0) { s.star = s.star + dt >= 0 ? 1 : s.star + dt; return; }
    if (!this.solidAt(s.starX, s.starY)) { s.star = 0; return; }
    for (const [id, p] of s.players) {
      if (!this.active(p) || Math.hypot(p.x - s.starX, p.y - s.starY) > R.playerRadius + 0.7) continue;
      p.giant = R.giantTime; p.dmg = Math.max(0, p.dmg - 40); p.dashCd = 0; s.star = 0;
      this.emit({ k: "giant", id });
      return;
    }
  }
  /** Both fists on the floor: everybody around flies, and the floor cracks. On a cracked tile the giant goes down with it. */
  private slam(id: string, p: Player): void {
    const R = this.rules, here = this.grid.at(p.x, p.y);
    for (const [oid, o] of this.state.players) {
      const dx = o.x - p.x, dy = o.y - p.y, d = Math.hypot(dx, dy);
      if (oid !== id && d <= R.slamReach) this.hurt(oid, dx, dy, R.slamKnock * (1.2 - 0.5 * (d / R.slamReach)), R.slamDamage, id, "blast");
    }
    for (const o of [...this.state.obstacles.values()]) if (Math.hypot(o.x - p.x, o.y - p.y) < R.slamReach * 0.8) this.crush(o, id);
    if (here >= 0 && this.mode.breaksFloor && this.tile(here) < TILE.FALLING) this.hitTile(here, 1);
    this.stomp(id, p, R.slamReach);
  }
  /** Nothing on the floor stops a giant. */
  private trample(id: string, p: Player): void {
    const r = this.rules.playerRadius * 1.9;
    for (const b of [...this.state.barriers.values()]) if (circleHitsWall(p.x, p.y, r, b)) this.breakWall(b);
    for (const o of [...this.state.obstacles.values()]) if (Math.hypot(o.x - p.x, o.y - p.y) < r + o.r) this.crush(o, id);
  }
  private crush(o: Obstacle, by: string): void {
    const def = this.content.obstacles[o.kind];
    for (const [id, v] of this.state.obstacles) if (v === o) this.removeObstacle(id);
    this.emit({ k: "smash", x: o.x, y: o.y, kind: o.kind, chipped: o.chipped });
    if (def?.blastRadius > 0) this.blasts.push({ t: CHAIN, x: o.x, y: o.y, blast: blastOf(def), owner: by });
  }
  private stomp(id: string, p: Player, r: number): void {
    const i = this.grid.at(p.x, p.y);
    if (i >= 0 && this.mode.breaksFloor) for (const n of this.grid.tiles[i].neighbors) if (n >= 0 && this.state.tiles[n] === TILE.SOLID) this.hitTile(n, 1);
    this.emit({ k: "stomp", x: p.x, y: p.y, id, r });
  }

  /** Dash hits, and players bumping into each other. */
  private stepContacts(): void {
    const all = [...this.state.players].filter(([, p]) => this.active(p));
    const r = this.rules.playerRadius;
    for (let i = 0; i < all.length; i++) {
      for (let j = i + 1; j < all.length; j++) {
        const [ida, a] = all[i], [idb, b] = all[j];
        const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
        const dashing = a.dashT > 0 || b.dashT > 0;
        const giant = (a.dashT > 0 && a.giant > 0) || (b.dashT > 0 && b.giant > 0);
        if (d > r * 2 + (giant ? 0.6 : dashing ? 0.15 : 0)) continue;
        if (dashing) {
          // Dash straight through teammates.
          if (this.sameTeam(a, b) && !this.mode.friendlyFire) continue;
          const hits: [string, Player, string][] = [];
          if (a.dashT > 0) hits.push([ida, a, idb]);
          if (b.dashT > 0) hits.push([idb, b, ida]);
          for (const [from, p, to] of hits) {
            const C = this.classOf(p);
            p.dashT = 0;
            p.mx = p.my = 0;
            p.shield = 0;
            this.hurt(to, p.dashX, p.dashY, C.dashKnock * (p.giant > 0 ? this.rules.giantKnock : 1), C.dashDamage, from, "dash", C.dashHealthDamage);
          }
          continue;
        }
        const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0, push = (r * 2 - d) / 2;
        a.x -= nx * push; a.y -= ny * push;
        b.x += nx * push; b.y += ny * push;
      }
    }
  }

  private score(p: Player, by: string): void {
    if (this.state.phase !== "playing") return;
    p.falls++;
    const killer = this.state.players.get(by);
    if (!killer || this.sameTeam(killer, p)) return;
    const crown = leaderOf(this.state, this.mode) !== "" && this.state.players.get(leaderOf(this.state, this.mode)) === p, n = (1 + (crown ? this.mode.crown : 0)) * (isFinale(this.mode, this.state.timer) ? 2 : 1);
    killer.kos += n;
    if (n > 1) this.emit({ k: "bonus", id: by, of: [...this.state.players].find(([, q]) => q === p)![0], n, crown });
  }
  private leave(p: Player, m: PlayerMeta): void {
    p.alive = false;
    m.respawnIn = this.rules.respawnDelay + this.mode.respawnWait + (isFinale(this.mode, this.state.timer) ? this.mode.finaleWait : 0);
    this.haunt(p);
  }
  /** No health left. Blowing yourself up counts for whoever hit you last. */
  private out(id: string, p: Player, m: PlayerMeta): void {
    this.score(p, this.time - m.lastHitAt < 5 ? m.lastHitBy : "");
    Object.assign(p, { hp: 0, vx: 0, vy: 0, mx: 0, my: 0, dashT: 0 });
    this.leave(p, m);
  }

  private stepFalls(dt: number): void {
    for (const [id, p] of this.state.players) {
      const m = this.meta.get(id)!;
      if (p.ghost && !this.rules.ghosts) p.ghost = false;
      if (this.state.phase !== "countdown") p.shield = Math.max(0, p.shield - dt);
      this.fitHealth(p);
      if (this.active(p) && p.hp < p.maxHp && this.time - m.hitAt > this.mode.regenDelay) p.hp = Math.min(p.maxHp, p.hp + this.mode.regenRate * dt);
      if (p.alive && p.fall > Math.min(this.rules.edgeSave, this.rules.fallTime) && !m.fell) {
        m.fell = true;
        const by = this.time - m.lastHitAt < 5 ? m.lastHitBy : "";
        this.score(p, by);
        this.emit({ k: "fall", id, by });
      }
      if (p.alive && p.fall > this.rules.fallTime) this.leave(p, m);
      else if (!p.alive && p.inGame && this.mode.respawn) {
        m.respawnIn -= dt;
        if (m.respawnIn <= 0) this.spawn(id);
      }
    }
  }

  // ---------------------------------------------------------------- the level

  /** Does a mode suit a level? Without health, nobody would ever be knocked out between four walls. */
  protected override fits(mode: string, level: string): boolean {
    const on = this.content.modes[mode]?.playedOn;
    return on === "any" || on === this.content.levels[level]?.grid;
  }
  /** The host picks a mode or a level, and the other one follows when they don't go together. */
  override setMode(mode: string): void {
    if (Object.hasOwn(this.content.modes, mode) && !this.fits(mode, this.state.level)) this.state.level = Object.keys(this.content.levels).find((l) => this.fits(mode, l)) ?? this.state.level;
    super.setMode(mode);
  }
  override setLevel(level: string): void {
    if (Object.hasOwn(this.content.levels, level) && !this.fits(this.state.mode, level)) {
      const now = this.mode, like = Object.entries(this.content.modes).filter(([id]) => this.fits(id, level))
        .map(([id, m]) => ({ id, alike: +(m.winBy === now.winBy) * 2 + +(m.teams >= 2 === now.teams >= 2) })).sort((a, b) => b.alike - a.alike)[0];
      if (like) { this.state.level = level; return super.setMode(like.id); }
    }
    super.setLevel(level);
  }

  loadLevel(): void {
    const s = this.state;
    s.few = this.playing() < FEW;
    const level = sized(this.content.levels[s.level] ?? Object.values(this.content.levels)[0], s.few);
    this.grid = gridOf(level);
    this.base = buildLevel(level);
    this.changed.clear();
    while (this.base.length < MAX_TILES) this.base.push(TILE.GONE);
    this.base.forEach((v, i) => { if (s.tiles[i] !== v) s.tiles[i] = v; this.tileAge[i] = 0; });
    this.plan();
    s.star = 0; this.starIn = this.mode.starEvery * 0.6;
    s.bullets.clear(); this.bullets.clear();
    s.bombs.clear(); this.bombs.clear();
    s.barriers.clear();
    s.obstacles.clear(); this.ways.clear();
    this.blasts = [];
    this.places.clear();
    for (const [i, kind] of buildObstacles(level, this.content.obstacles)) { this.places.set(i, { kind, gone: 0 }); this.addObstacle(i, kind); }
    for (const p of s.players.values()) { p.ghost = false; p.finalPlace = undefined; }
  }
}

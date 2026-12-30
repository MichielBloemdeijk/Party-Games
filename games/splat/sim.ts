import type { TVCue } from "../../core/shared/game.ts";
import type { LawHooks } from "../../core/shared/lawbook.ts";
import { BOT_NAMES, Match, type MatchMeta } from "../../core/shared/match.ts";
import type { MatchResult } from "../../core/shared/result.ts";
import { Abilities, onSoap } from "./abilities.ts";
import { Scenery } from "./scenery.ts";
import { botThink, newBrain, type Brain } from "./bots.ts";
import { Goals, classFor, comesBack, pointsOf, refills } from "./goals.ts";
import { defaultContent } from "./library.ts";
import { fieldOf, homesOf, type Field, type Spot } from "./level.ts";
import { falloff, fly, launch, wallAhead } from "./grenades.ts";
import { BALL_R, GRENADE_R, bodyOf, bunkerSolid, eyeOf, floorAt, heliSolid, placedSolids, stepPlayer, tallness, HELI_R, HELI_TALL, type BunkerSolid, type MoveWorld } from "./move.ts";
import { Ball, Bunker, Grenade, IDLE, PaintState, Player, type Command, type Fx } from "./schema.ts";
import type { Noise } from "./senses.ts";
import { castRay, pushOut, passes, rayHit } from "./solids.ts";
import { terrainOf } from "./terrain.ts";
import { STYLES, styleOf, type Style } from "./tactics.ts";
import { REACH, solidsNear, squareOf, wallBetween } from "./squares.ts";
import { NUKE_SHOW, Rewards, magazineOf, overtime } from "./streaks.ts";
import { SKIP, type ClassDef, type Content, type WeaponDef } from "./spec.ts";
import { Slot } from "../../core/shared/schema.ts";

export { BALL_R, GRENADE_R };
/** Hits above this share of a player's height count as the helmet. */
const HEAD = 0.76;

/** From more players than this on, everything that is not about people gets a bit less precise. */
export const CROWDED = 16;
/** For big battles, after the usual names. */
const CROWD_NAMES = ["Dot", "Smudge", "Blot", "Drip", "Dab", "Swirl", "Speck", "Dribble", "Ochre", "Teal", "Umber", "Coral", "Mint", "Plum", "Rusty", "Sunny", "Inky", "Chalk", "Crayon", "Pastel", "Glitter", "Gloss", "Matte", "Primer", "Roller", "Easel", "Canvas", "Fresco", "Doodle", "Scribble", "Stencil", "Sketch", "Pixel", "Marble", "Velvet", "Bubbles", "Pickle", "Noodle", "Waffle", "Biscuit"];

interface PlayerMeta extends MatchMeta { lastHit: number; brain: Brain | null }

/** The authoritative 3D paintball game. It has no networking or rendering, so tests can run it directly. */
export class PaintSim extends Match<Player, Content, PlayerMeta> {
  readonly state = new PaintState();
  content: Content;
  time = 0;
  field!: Field;
  private scenery = new Scenery(this);
  private left = new Map<string, number>();
  private throws = new Map<string, { vx: number; vy: number; vz: number }>();
  /** Who still holds the second button since the last step. */
  private holding = new Set<string>();
  /** A finger still on Faster or the heli gun must not fire the marker on landing. */
  private airTrigger = new WeakSet<Player>();
  private shapes: BunkerSolid[] | null = null;
  private world: MoveWorld;
  readonly emit: (fx: Fx) => void;
  readonly rewards = new Rewards(this);
  readonly goals = new Goals(this);
  readonly abilities = new Abilities(this);
  readonly rng: () => number;

  constructor(opts: { content?: Content; emit?: (fx: Fx) => void; note?: (fx: Fx) => void; rng?: () => number } = {}) {
    super();
    this.content = opts.content ?? defaultContent();
    const out = opts.emit ?? (() => {}), note = opts.note ?? (() => {});
    // What happens while a round is skipped still counts, but nobody wants to see and hear all of it at once.
    this.emit = (f) => { this.listen(f); (this.state.skip === "on" ? note : out)(f); };
    this.rng = opts.rng ?? Math.random;
    const sim = this;
    this.world = {
      get rules() { return sim.rules; },
      get frozen() { return sim.frozen; },
      get tricks() { return sim.content.abilities.main; },
      slick: (x, y, z) => sim.state.things.size > 0 && onSoap(sim.state.things.values(), x, y, z),
      get hx() { return sim.field.hx; },
      get hy() { return sim.field.hy; },
      solids: () => sim.solids(),
      near: (x, y) => sim.near(x, y),
      onDashWall: (id) => { sim.breakBunker(id); sim.rewards.breakTurret(id); },
    };
    this.contentChanged();
    this.startMatch();
  }

  tvCue(): TVCue | undefined {
    if (this.state.nukeBy) return "finish";
  }

  get rules() { return this.content.world.main; }
  /** How good a bot is. For now all bots are equally good. */
  skillOf(_p: Player) { return this.content.bots[this.state.botLevel] ?? Object.values(this.content.bots)[0]; }
  /** How a bot plays its class. With an empty gun that stays empty, only a dash is left. */
  styleOf(p: Player): Style { return !p.a.ammo && !refills(this.content, p) ? STYLES.melee : styleOf(this.content, this.classOf(p)); }
  override classOf(p: Player): ClassDef { return classFor(this.content, p); }
  setBotLevel(id: string): void { if (Object.hasOwn(this.content.bots, id)) this.state.botLevel = id; }
  get frozen(): boolean { return this.state.phase === "countdown" || this.state.phase === "lobby"; }
  readonly law: LawHooks = { push: () => this.rules.knockDecay * Math.min(2, this.rules.knockScale) };
  active(p: Player): boolean { return p.alive; }
  /** The level and all placed bunkers. */
  solids(): BunkerSolid[] {
    return (this.shapes ??= [...this.field.solids, ...placedSolids(this.state)]);
  }
  solidsChanged(): void { this.shapes = null; this.close.clear(); }
  private close = new Map<number, BunkerSolid[]>();
  /** Only the solids within REACH of a point, in the same order. */
  near(x: number, y: number): BunkerSolid[] {
    const at = squareOf(this.field, x, y);
    let list = this.close.get(at);
    if (!list) this.close.set(at, (list = [...solidsNear(this.field, at), ...this.solids().slice(this.field.solids.length)]));
    return list;
  }
  /** Is there nothing between two points? */
  clear(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    if (wallBetween(this.field, ax, ay, az, bx, by, bz)) return false;
    const all = this.solids(), dx = bx - ax, dy = by - ay, dz = bz - az;
    // Whatever players put down comes after the field itself.
    for (let i = this.field.solids.length; i < all.length; i++) if (rayHit(all[i], ax, ay, az, dx, dy, dz)) return false;
    return true;
  }

  // ---------------------------------------------------------------- players

  protected newPlayer(): Player {
    const p = new Player();
    p.a = new Slot();
    p.b = new Slot();
    return p;
  }
  protected newMeta(cls: string, bot: boolean): PlayerMeta {
    return { lastHit: -99, respawnIn: 0, nextClass: cls, brain: bot ? newBrain() : null };
  }
  protected override equip(p: Player, cls: string): void {
    super.equip(p, cls);
    // Changing class halfway a fight must not heal you.
    const max = this.rules.health * this.classOf(p).health;
    p.hp = p.maxHp > 0 ? (p.hp / p.maxHp) * max : max;
    p.maxHp = max;
  }

  /** Switching live keeps the fraction of paint left, rounded down, and all outstanding waits.
   * In elimination the shared rules already defer changes until the next round. */
  override setClass(id: string, cls: string): void {
    const p = this.state.players.get(id);
    if (!p?.alive || !p.inGame || this.state.phase !== "playing" || this.mode.winBy === "last") return super.setClass(id, cls);
    if (p.cls === cls || !Object.hasOwn(this.content.classes, cls)) return;
    // Not while your hands are full: that is for your next life.
    if (p.ride) { this.meta.get(id)!.nextClass = cls; return; }
    const capacity = (slot: Slot) => {
      const w = this.content.weapons[slot.weapon];
      return slot === p.a && w ? magazineOf(p, w, this.content.weapons[p.b.weapon], this.content.streaks.main) : w?.magazine ?? 0;
    };
    const { dashCd, barrierCd } = p;
    const waits = [p.a, p.b].map((slot) => ({ slot, ammo: slot.ammo, size: capacity(slot), cd: slot.cd, reload: slot.reload }));
    super.setClass(id, cls);
    p.dashCd = dashCd;
    p.barrierCd = barrierCd;
    for (const { slot, ammo, size, cd, reload } of waits) {
      slot.cd = cd;
      slot.reload = reload;
      if (size) slot.ammo = Math.floor(ammo * capacity(slot) / size);
    }
  }

  /** Gives somebody everything of their kit or class again. */
  outfit(p: Player): void { this.equip(p, p.cls); }
  /** Fills the first weapon, after its magazine became bigger. */
  fill(p: Player): void {
    const w = this.content.weapons[p.a.weapon];
    if (w) { p.a.ammo = magazineOf(p, w, this.content.weapons[p.b.weapon], this.content.streaks.main); p.a.reload = 0; }
  }

  spawn(id: string): void {
    const p = this.state.players.get(id)!, m = this.meta.get(id)!, spot = this.first(id) ?? this.place(p);
    Object.assign(p, { x: spot.x, y: spot.y, z: 0, vx: 0, vy: 0, vz: 0, mx: 0, my: 0, duck: 0, zoom: 0, lean: 0, air: 0, slide: 0, pitch: 0, dashT: 0, ride: 0, alive: true, hp: 1, maxHp: 1, shield: this.rules.spawnShield, born: (p.born + 1) % 256 });
    p.aim = p.face = this.outlook(spot);
    this.airTrigger.delete(p);
    Rewards.lose(p); Abilities.lose(p); p.ability = 0;
    m.lastHit = -99;
    if (m.brain) Object.assign(m.brain, newBrain(), { gaze: p.aim });
    p.kit = this.goals.kitFor(p);
    this.equip(p, m.nextClass);
  }

  // ---------------------------------------------------------------- many players

  /** Bots that only came for a big battle. They are never in the lobby. */
  private crowd = new Set<string>();
  private get extras(): number {
    if (!this.mode.fill || !this.goals.on) return 0;
    const f = fieldOf(this.content.levels[this.state.level] ?? Object.values(this.content.levels)[0]), room = Math.floor(f.open.length / this.content.goals.main.roomEach);
    const others = [...this.state.players.values()].filter((p) => p.inGame).length - this.crowd.size;
    return Math.max(0, Math.min(this.mode.fill, Math.max(12, room)) - others);
  }
  private gather(): void {
    const want = this.extras;
    // Whoever leaves comes from the biggest side.
    while (this.crowd.size > want) {
      const size = (t: number) => [...this.state.players.values()].filter((p) => p.inGame && p.team === t).length, id = [...this.crowd].reduce((a, b) => (size(this.state.players.get(b)!.team) > size(this.state.players.get(a)!.team) ? b : a));
      this.crowd.delete(id); super.removePlayer(id);
    }
    while (this.crowd.size < want) {
      const id = `crowd${this.nextId++}`, used = new Set([...this.state.players.values()].map((p) => p.name));
      this.crowd.add(id);
      super.addPlayer(id, [...BOT_NAMES, ...CROWD_NAMES].find((n) => !used.has(n)) ?? `Bot ${this.crowd.size}`, true);
    }
  }
  private dismiss(): void { for (const id of this.crowd) super.removePlayer(id); this.crowd.clear(); }
  override startMatch(): void { this.goals.on = true; if (this.state.phase === "lobby") for (const p of this.state.players.values()) p.inGame = true; this.goals.restore(); this.dismiss(); /* The very first match has no field yet to put them on. */ if (this.field) this.gather(); super.startMatch(); }
  override toLobby(): void { this.goals.on = false; this.goals.restore(); this.dismiss(); super.toLobby(); }
  override setBots(count: number): void { const live = this.goals.on && this.crowd.size > 0; if (live) this.dismiss(); super.setBots(count); if (live) this.gather(); }
  protected override teamHomes(level: string): number { const l = this.content.levels[level]; return l ? homesOf(l) : 0; }
  override setLevel(level: string): void { super.setLevel(level); if (this.goals.on && this.state.phase !== "lobby") this.gather(); }
  override enter(id: string): void {
    const p = this.state.players.get(id), late = !!p && !p.inGame;
    if (p && late) { p.inGame = true; this.goals.join(id, p); if (this.crowd.size) this.gather(); }
    super.enter(id);
  }
  override leaveMatch(id: string): void { super.leaveMatch(id); if (this.crowd.size) this.gather(); }
  override removePlayer(id: string): void { this.crowd.delete(id); super.removePlayer(id); if (this.crowd.size) this.gather(); }
  protected override result(): MatchResult { return this.goals.rank(super.result()); }

  /** Where everybody starts when a round begins. Empty as soon as they stand there. */
  private plan: Map<string, Spot> | null = null;
  private first(id: string): Spot | undefined {
    if (!this.plan) return undefined;
    // Teams start at home, everyone for themselves is spread out all at once.
    if (!this.plan.size && !this.goals.atHome) this.plan = this.scatter([...this.state.players].filter(([, p]) => p.inGame && !p.alive).map(([k]) => k));
    const spot = this.plan.get(id);
    this.plan.delete(id);
    if (!this.plan.size) this.plan = null;
    return spot;
  }
  /** Open ground, but no corners of small rooms: from there you see nothing but a wall. */
  private static wide = new WeakMap<object, Spot[]>();
  private roomy(): Spot[] {
    const f = this.field, sight = (s: Spot, a: number) => (castRay(f.solids, s.x, s.y, 1.4, Math.cos(a) * 7, Math.sin(a) * 7, 0)?.t ?? 1) >= 1;
    let wide = PaintSim.wide.get(f);
    if (!wide) PaintSim.wide.set(f, (wide = f.open.filter((s) => { let row = 0; for (let i = 0; i < 26; i++) { row = sight(s, i * 0.24) ? row + 1 : 0; if (row > 2) return true; } return false; })));
    const all = this.solids(), free = wide.filter((s) => !all.some((o) => o.z0 < 1.6 && pushOut(o, s.x, s.y, 0.5)));
    return free.length ? free : [{ x: 0, y: 0 }];
  }
  /** As far from each other as they can be, and where nobody sees anybody. */
  private scatter(ids: string[]): Map<string, Spot> {
    const spots = this.roomy(), n = Math.min(ids.length, spots.length), seen = new Map<number, boolean>(), N = spots.length;
    const sees = (a: number, b: number) => { const k = a < b ? a * N + b : b * N + a; let v = seen.get(k); if (v === undefined) seen.set(k, (v = this.clear(spots[a].x, spots[a].y, 1.4, spots[b].x, spots[b].y, 1.4))); return v; };
    // In plain sight counts as much closer than it is.
    const gap = (a: number, b: number) => Math.hypot(spots[a].x - spots[b].x, spots[a].y - spots[b].y) * (sees(a, b) ? 0.3 : 1);
    let best: number[] = [], most = -Infinity;
    for (let round = 0; round < 12; round++) {
      const picked = [Math.floor(this.rng() * N)], near = spots.map((_, i) => gap(i, picked[0]));
      while (picked.length < n) {
        let next = 0;
        for (let i = 1; i < N; i++) if (near[i] > near[next]) next = i;
        picked.push(next);
        for (let i = 0; i < N; i++) near[i] = Math.min(near[i], gap(i, next));
      }
      let least = Infinity, pairs = 0;
      for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { least = Math.min(least, gap(picked[i], picked[j])); if (sees(picked[i], picked[j])) pairs++; }
      least -= pairs * 2;
      if (least > most) { most = least; best = picked; }
    }
    for (let i = best.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [best[i], best[j]] = [best[j], best[i]]; }
    return new Map(best.map((spot, i) => [ids[i], spots[spot]]));
  }
  /** Where to come back in the middle of a fight. */
  private place(p: Player): Spot {
    const f = this.field, live = [...this.state.players.values()].filter((q) => q !== p && q.alive), foes = live.filter((q) => !this.sameTeam(p, q)), home = this.goals.bases(p) ?? (this.goals.atHome ? f.starts[p.team] ?? [] : []);
    const spots = home.length ? home : this.roomy(), taken = (s: Spot) => live.some((q) => Math.hypot(q.x - s.x, q.y - s.y) < 1.2), all = this.solids();
    let best = spots[0], bestScore = -Infinity;
    for (const s of spots) {
      // Far from everybody who can hurt you, never close, and only in plain sight when there is no other place.
      const far = Math.min(26, ...foes.map((q) => Math.hypot(q.x - s.x, q.y - s.y)));
      let score = this.rng() * 5 - (taken(s) ? 90 : 0) + (foes.length ? far - Math.max(0, 11 - far) * 3 : 0);
      for (const q of foes) {
        const facing = Math.cos(Math.atan2(s.y - q.y, s.x - q.x) - q.aim) > 0.3;
        if (this.clear(s.x, s.y, 1.4, q.x, q.y, q.z + 1.4)) score -= facing ? 45 : 32;
        // Neither where they are in a moment, nor right around the corner from them.
        else if (this.clear(s.x, s.y, 1.4, q.x + q.mx, q.y + q.my, q.z + 1.4)) score -= 14;
        else score -= [[3, 0], [-3, 0], [0, 3], [0, -3]].filter(([x, y]) => this.clear(s.x + x, s.y + y, 1.4, q.x, q.y, q.z + 1.4)).length * (facing ? 3.5 : 2);
      }
      if (home.length && all.some((o) => o.z0 < 1.6 && pushOut(o, s.x, s.y, 0.5))) score -= 100;
      if (score > bestScore) { bestScore = score; best = s; }
    }
    // A big team does not fit at home, so the rest starts right next to it.
    if (taken(best)) best = f.open.filter((s) => !taken(s)).sort((a, b) => Math.hypot(a.x - best.x, a.y - best.y) - Math.hypot(b.x - best.x, b.y - best.y))[0] ?? best;
    return best;
  }

  /** The way to look at the start of a life: to the middle, but never with your nose against a wall. */
  private outlook(s: Spot): number {
    const home = Math.abs(s.x) + Math.abs(s.y) < 1 ? 0 : Math.atan2(-s.y, -s.x), solids = this.solids();
    let best = home, most = -Infinity;
    for (let i = -7; i <= 8; i++) {
      // Three lines, because one can slip through between two walls.
      const a = home + i * 0.4, open = Math.min(...[-0.12, 0, 0.12].map((o) => 14 * Math.min(1, castRay(solids, s.x, s.y, 1.3, Math.cos(a + o) * 14, Math.sin(a + o) * 14, 0)?.t ?? 1))), view = open - Math.abs(i) * 0.9 - (open < 7 ? 20 + (7 - open) * 4 : 0);
      if (view > most) { most = view; best = a; }
    }
    return best;
  }

  // ---------------------------------------------------------------- one player's input step

  apply(id: string, cmd: Command, dt: number): void {
    const p = this.state.players.get(id);
    if (!p) return;
    if (cmd.skip) this.skipRound(p);
    const C = this.classOf(p), dashing = p.dashT > 0, canAct = p.alive && !this.frozen;
    stepPlayer(p, cmd, C, this.world, dt);
    if (!canAct) return;
    if (!dashing && p.dashT > 0) this.emit({ k: "dash", id });
    p.shield = Math.max(0, p.shield - dt);
    // The last inputs from the air can still arrive after impact. Bots choose their shots directly.
    if (!cmd.a) this.airTrigger.delete(p);
    else if (p.ride && !p.bot) this.airTrigger.add(p);
    // Whoever steers something has no hands for anything else, but waiting goes on.
    if (p.ride) { this.rewards.steer(id, p, cmd, dt); cmd = IDLE; }
    this.stepSlot(id, p, p.a, C.primary, cmd.a && !this.airTrigger.has(p), cmd, dt);
    this.stepSlot(id, p, p.b, C.secondary, cmd.b, cmd, dt);
    if (cmd.b) this.holding.add(id); else this.holding.delete(id);
    if (cmd.use) this.rewards.use(id, p, cmd.use);
    if (cmd.ability) this.abilities.use(id, p);
    p.barrierCd = Math.max(0, p.barrierCd - dt);
    if (cmd.barrier && p.barrierCd <= 0) this.placeBunker(id, p, C);
  }

  private stepSlot(id: string, p: Player, slot: Slot, weapon: string, pressed: boolean, cmd: Command, dt: number): void {
    if (slot.weapon !== weapon) this.load(slot, weapon);
    const w = this.content.weapons[weapon];
    slot.cd = Math.max(0, slot.cd - dt);
    if (!w) return;
    const fills = slot !== p.a || refills(this.content, p);
    if (!fills && slot.ammo <= 0) return;
    const scale = this.rules.cooldownScale, S = this.content.streaks.main, first = slot === p.a, size = first ? magazineOf(p, w, this.content.weapons[p.b.weapon], S) : w.magazine;
    if (w.magazine > 0 && fills) {
      if (slot.ammo > size) slot.ammo = size;
      if (slot.reload > 0) {
        slot.reload = Math.max(0, slot.reload - dt);
        if (slot.reload > 0) return;
        slot.ammo = size;
      } else if (slot.ammo <= 0 || (cmd.reload && slot.ammo < size)) {
        slot.reload = Math.max(1e-3, w.reload * scale * (p.boost ? S.goldReload : 1));
        return;
      }
    }
    if (!pressed) return;
    const full = scale / (w.fireRate * (this.mode.oneHit ? w.oneHitRate : 1) * (first && p.gold ? S.goldRate : 1));
    if (slot.cd > 0) {
      // An extra grenade skips the waiting, but not within the same press.
      if (first || !p.extra || this.holding.has(id)) return;
      p.extra--;
    }
    slot.cd = full;
    if (w.magazine > 0) slot.ammo--;
    p.shield = p.barrel = 0;
    this.fire(id, p, weapon, w);
  }

  private fire(id: string, p: Player, weapon: string, w: WeaponDef): void {
    const eye = eyeOf(p), spread = w.spread * (1 - (1 - this.rules.zoomSpread) * p.zoom);
    for (let i = 0; i < Math.round(w.pellets); i++) {
      const turn = this.rng() * Math.PI * 2, off = Math.sqrt(this.rng()) * spread;
      const yaw = p.aim + (Math.cos(turn) * off) / Math.max(0.2, Math.cos(p.pitch)), pitch = p.pitch + Math.sin(turn) * off;
      if (w.kind === "lob") {
        const b = new Grenade();
        Object.assign(b, { ...eye, fuse: w.fuse, weapon, owner: id });
        const key = `p${this.nextId++}`;
        this.state.bombs.set(key, b);
        this.throws.set(key, launch(w, yaw, pitch));
      } else this.shoot(id, weapon, w, eye.x, eye.y, eye.z, yaw, pitch, 0);
    }
    this.emit(w.kind === "lob" ? { k: "throw", id } : { k: "shot", id, w: weapon });
  }

  /** Sends one paintball on its way. */
  shoot(owner: string, weapon: string, w: WeaponDef, x: number, y: number, z: number, yaw: number, pitch: number, spread = w.spread): void {
    if (spread > 0) { yaw += (this.rng() - 0.5) * 2 * spread; pitch += (this.rng() - 0.5) * 2 * spread; }
    const flat = Math.cos(pitch) * w.speed, vz = Math.sin(pitch) * w.speed, key = `p${this.nextId++}`, b = new Ball();
    Object.assign(b, { x, y, z, vx: Math.cos(yaw) * flat, vy: Math.sin(yaw) * flat, vz, weapon, owner });
    this.state.bullets.set(key, b);
    this.left.set(key, w.range);
    this.flight.set(key, { x, y, z, vz });
  }
  clearShots(): void {
    this.state.bullets.clear(); this.left.clear(); this.flight.clear();
    this.state.bombs.clear(); this.throws.clear();
  }

  /** The point under somebody's crosshair, on a wall, the ground or an enemy. */
  lookingAt(id: string, p: Player, far: number): { x: number; y: number } {
    const eye = eyeOf(p), flat = Math.cos(p.pitch) * far, d = [Math.cos(p.aim) * flat, Math.sin(p.aim) * flat, Math.sin(p.pitch) * far] as const;
    const wall = castRay(this.solids(), eye.x, eye.y, eye.z, ...d)?.t, who = this.playerOnLine(eye, ...d, 0.3, id, wall ?? 1);
    // Looking at the sky means somewhere in front of you.
    const t = who?.t ?? wall ?? 25 / far;
    return { x: eye.x + d[0] * t, y: eye.y + d[1] * t };
  }

  /** Where something that you put down in front of you can stand, or null when there is no room. */
  placeInFront(p: Player, distance: number, shapeAt: (x: number, y: number, z: number) => BunkerSolid): { x: number; y: number; z: number } | null {
    const x = p.x + Math.cos(p.aim) * distance, y = p.y + Math.sin(p.aim) * distance;
    if (Math.abs(x) > this.field.hx - 0.3 || Math.abs(y) > this.field.hy - 0.3) return null;
    const z = floorAt(this.solids(), x, y, p.z, 0.1, 0.6), shape = shapeAt(x, y, z);
    // It needs floor to stand on, and no wall or player in the way.
    if (p.z - z > 1 || this.solids().some((s) => s.z0 < z + 0.8 && s.z1 > z + 0.6 && pushOut(s, x, y, 0.25))) return null;
    for (const q of this.state.players.values()) if (q.alive && q.z < shape.z1 && q.z + tallness(q) > shape.z0 && pushOut(shape, q.x, q.y, this.rules.playerRadius)) return null;
    return { x, y, z };
  }

  private placeBunker(id: string, p: Player, C: ClassDef): void {
    if (C.barrierMax < 1) return;
    const size = { a: p.aim, len: C.barrierLength, tall: C.barrierHeight }, at = this.placeInFront(p, C.barrierDistance, (x, y, z) => bunkerSolid({ x, y, z, ...size }));
    if (!at) return;
    const { x, y, z } = at, b = { ...at, ...size };
    const mine = [...this.state.barriers].filter(([, o]) => o.owner === id);
    if (mine.length >= Math.floor(C.barrierMax)) this.state.barriers.delete(mine[0][0]);
    const made = new Bunker();
    Object.assign(made, { ...b, hp: C.barrierHealth, maxHp: C.barrierHealth, life: C.barrierLife, owner: id });
    this.state.barriers.set(`w${this.nextId++}`, made);
    this.solidsChanged();
    p.barrierCd = C.barrierCooldown * this.rules.cooldownScale;
    this.emit({ k: "wall", x, y, z });
  }

  // ---------------------------------------------------------------- damage

  /** The one way to hurt anybody. (dx, dy) is the direction of the push. */
  hurt(id: string, dx: number, dy: number, knock: number, damage: number, by: string, weapon: string, at?: { x: number; y: number; z: number }, head = false): void {
    const p = this.state.players.get(id), m = this.meta.get(id);
    if (!p || !m || !p.alive || this.state.phase !== "playing" || !this.canHurt(by, p) || this.goals.peace) return;
    if (p.shield > 0) {
      if (by !== id) this.emit({ k: "blocked", id, by });
      return;
    }
    const R = this.rules, d = Math.hypot(dx, dy) || 1, push = knock * R.knockScale * R.knockDecay;
    p.barrel = 0;
    p.vx += (dx / d) * push; p.vy += (dy / d) * push;
    const full = damage * R.damageScale * (head ? R.headshot : 1), hit = this.mode.oneHit && full > 0 ? p.hp : full;
    p.hp = Math.max(0, p.hp - hit);
    m.lastHit = this.time;
    if (by === id) p.own += Math.round(hit);
    const spot = at ?? { x: p.x, y: p.y, z: p.z + 1 };
    this.emit({ k: "hit", x: spot.x, y: spot.y, z: spot.z, a: Math.atan2(dy, dx), id, by, damage: hit, head });
    if (p.hp > 0) return;
    p.alive = false;
    p.falls++;
    m.respawnIn = this.mode.respawnDelay || R.respawnDelay;
    const killer = this.state.players.get(by), enemy = killer && !this.sameTeam(killer, p) ? killer : null, streak = p.streak;
    Rewards.lose(p);
    if (enemy) { enemy.kos++; enemy.far = Math.max(enemy.far, Math.round(Math.hypot(enemy.x - p.x, enemy.y - p.y))); }
    this.emit({ k: "out", x: p.x, y: p.y, z: p.z + 0.8, id, by, w: weapon });
    if (enemy) this.rewards.scored(by, enemy, streak, weapon, id);
    this.rewards.out(id, p);
    this.abilities.out(p);
    this.goals.out(id, p, by, enemy, weapon);
  }

  explode(x: number, y: number, z: number, weapon: string, w: WeaponDef, owner: string): void {
    this.emit({ k: "boom", x, y, z, r: w.blastRadius, by: owner });
    this.scenery.blast(x, y, z, w.blastRadius);
    for (const [id, p] of this.state.players) {
      // You can dance in your own rain.
      if (!p.alive || (weapon === "rain" && id === owner)) continue;
      const tall = tallness(p), head = eyeOf(p), mid = p.z + tall * 0.55, d = Math.hypot(Math.hypot(p.x - x, p.y - y), Math.max(p.z - z, z - p.z - tall, 0));
      if (d > w.blastRadius + this.rules.playerRadius || !(this.clear(x, y, z, p.x, p.y, mid) || this.clear(x, y, z, head.x, head.y, p.z + tall)) || this.abilities.apart(x, y, z, p.x, p.y, mid)) continue;
      const k = falloff(d, w);
      this.hurt(id, p.x - x || 1e-6, p.y - y, w.knock * k, w.damage * k, owner, weapon);
    }
    for (const [id, h] of [...this.state.helis]) {
      const d = Math.hypot(Math.max(0, Math.hypot(h.x - x, h.y - y) - HELI_R), Math.max(h.z - z, z - h.z - HELI_TALL, 0)), mid = { x: h.x, y: h.y, z: h.z + HELI_TALL / 2 };
      if (d < w.blastRadius && this.clear(x, y, z, mid.x, mid.y, mid.z)) this.rewards.hitHeli(id, w.damage * falloff(d, w), owner, mid, Math.atan2(h.y - y, h.x - x));
    }
    for (const [id, b] of [...this.state.barriers]) if (pushOut(bunkerSolid(b), x, y, w.blastRadius) && Math.abs(b.z + b.tall / 2 - z) < w.blastRadius + b.tall / 2) this.hitBunker(id, w.wallDamage);
    for (const [id, t] of [...this.state.turrets]) if (Math.hypot(t.x - x, t.y - y, t.z + 0.5 - z) < w.blastRadius + 0.5) this.rewards.hitTurret(id, w.damage, owner);
  }

  private hitBunker(id: string, damage: number): void {
    const b = this.state.barriers.get(id);
    if (b && (b.hp -= damage) <= 0) this.breakBunker(id);
  }
  breakBunker(id: string): void {
    const b = this.state.barriers.get(id);
    if (!b) return;
    this.state.barriers.delete(id);
    this.solidsChanged();
    this.emit({ k: "break", x: b.x, y: b.y, z: b.z + b.tall / 2 });
  }

  // ---------------------------------------------------------------- the world step

  /** What bots can hear, or feel. It only stays for a moment. */
  readonly noises: Noise[] = [];
  private noise = 0;
  private listen(f: Fx): void {
    // Who leaves the most paint behind.
    if (f.k === "splat" || f.k === "boom") { const p = this.state.phase === "playing" ? this.state.players.get(f.by) : undefined; if (p) p.painted += f.k === "boom" ? 8 : 1; return; }
    if (f.k === "hit") { if (f.by !== f.id) this.noises.push({ n: this.noise++, t: this.time, k: "hit", by: f.by, to: f.id, x: f.x, y: f.y, z: f.z, a: f.a }); return; }
    // The gun of a helicopter is not where whoever shoots it stands.
    if ((f.k !== "shot" || f.w === "heli") && f.k !== "throw" && f.k !== "dash") return;
    const p = this.state.players.get(f.id);
    if (p) this.noises.push({ n: this.noise++, t: this.time, k: f.k, by: f.id, to: "", x: p.x, y: p.y, z: p.z, a: 0 });
  }

  tick(dt: number): void {
    this.step(dt);
    for (let i = 1; i < SKIP.speed && this.state.skip === "on"; i++) this.step(dt);
  }

  private turn = 0;
  private step(dt: number): void {
    this.time += dt;
    while (this.noises.length && (this.noises[0].t < this.time - 0.15 || this.noises.length > 80)) this.noises.shift();
    // In a big battle bots think half as often, taking turns. In between they go on with what they were doing.
    const rest = this.state.players.size > CROWDED ? 1 : 0;
    // Getting to know a big field takes a moment, so that is done before the start.
    if (rest && this.state.phase === "countdown") terrainOf(this.field);
    let turn = (this.turn = (this.turn + 1) % 2);
    for (const [id, p] of this.state.players) {
      const brain = this.meta.get(id)?.brain;
      if (!brain) continue;
      const waits = rest && (turn = 1 - turn) && brain.cmd;
      if (waits) Object.assign(brain.cmd, { jump: false, dash: false, use: 0, ability: false, barrier: false, b: false });
      this.apply(id, waits ? brain.cmd : botThink(this, id, p, brain, dt * (1 + rest)), dt);
    }
    for (const [key, b] of [...this.state.bullets]) if (!this.flyBall(key, b, dt)) { this.state.bullets.delete(key); this.left.delete(key); this.flight.delete(key); }
    for (const [key, b] of [...this.state.bombs]) if (!this.flyGrenade(key, b, dt)) { this.state.bombs.delete(key); this.throws.delete(key); }
    for (const [id, b] of [...this.state.barriers]) if ((b.life -= dt) <= 0) this.breakBunker(id);
    this.stepContacts();
    this.rewards.tick(dt);
    this.goals.tick(dt);
    this.abilities.tick(dt);
    for (const [id, p] of this.state.players) {
      const m = this.meta.get(id)!, R = this.rules;
      if (!p.alive) {
        if (p.inGame && comesBack(this.mode, p) && (m.respawnIn -= dt) <= 0) this.spawn(id);
      } else if (R.regenRate > 0 && p.hp < p.maxHp && this.time - m.lastHit > R.regenDelay) p.hp = Math.min(p.maxHp, p.hp + R.regenRate * dt);
    }
    const phase = this.state.phase;
    this.stepPhase(dt);
    // As long as the nuke takes to watch, instead of the usual time for the end.
    if (phase === "playing" && this.state.phase === "results" && this.state.nukeBy) this.state.timer = NUKE_SHOW;
    this.stepSkip(dt);
  }

  // ---------------------------------------------------------------- skipping what is left of a round

  /** Seconds that the bots played since somebody pressed the button. */
  private skipped = 0;
  /**
   * Is everybody who plays out until the next round, so that only bots go on? Watching from the menu is not playing. Somebody who lost
   * the connection plays until the room gives up on them. A round for another game is never skipped.
   */
  private onlyBots(): boolean {
    if (this.state.phase !== "playing" || (this.mode.respawn && this.mode.goal !== "lastball") || this.mode.winBy === "none" || this.single) return false;
    let people = 0;
    for (const p of this.state.players.values()) if (p.inGame && !p.bot) { if (p.alive || comesBack(this.mode, p)) return false; people++; }
    return people > 0;
  }
  /** Anybody who is out may do this, because nobody else is playing. */
  private skipRound(p: Player): void {
    if (this.state.skip !== "on" && p.inGame && !p.bot && this.onlyBots()) this.state.skip = "on";
  }
  private stepSkip(dt: number): void {
    const s = this.state, on = s.skip === "on", next = !this.onlyBots() ? "" : on ? "on" : "can";
    this.skipped = next === "on" ? this.skipped + dt : 0;
    if (s.skip !== next) s.skip = next;
  }
  /** At the skip limit a surviving team keeps the splats of everyone who played for it. */
  private ahead(): string {
    const eligible = new Map<string | number, string>(), last = this.mode.winBy === "last" && !this.mode.respawn;
    for (const [id, p] of this.state.players) if (p.inGame && (!last || p.alive)) eligible.set(this.teams ? p.team : id, id);
    const [a, b] = [...pointsOf(this.state, this.mode)].filter(([side]) => eligible.has(side)).sort((x, y) => y[1] - x[1]);
    return !a || a[1] === b?.[1] ? "nobody" : eligible.get(a[0])!;
  }

  protected override forced(): string | undefined { return this.rewards.forced() ?? this.goals.forced() ?? (this.skipped >= SKIP.longest ? this.ahead() : undefined) ?? (overtime(this.state, this.mode, this.single) ? "" : undefined); }

  /** The synced position of a paintball stays at its start, so the current one is kept here. */
  private flight = new Map<string, { x: number; y: number; z: number; vz: number }>();

  /** The first player on a line, or their helicopter. */
  playerOnLine(o: { x: number; y: number; z: number }, dx: number, dy: number, dz: number, pad: number, owner: string, before: number) {
    let found: { id: string; t: number; heli?: boolean } | null = null;
    for (const [id, p] of this.state.players) {
      if (id === owner || !p.alive || !this.canHurt(owner, p)) continue;
      if (passes(o.x - p.x, o.y - p.y, dx, dy, this.rules.playerRadius + Math.abs(p.lean) + pad + 1e-6)) continue;
      for (const part of bodyOf(p, this.rules.playerRadius)) {
        const hit = rayHit(part, o.x, o.y, o.z, dx, dy, dz, pad);
        if (hit && hit.t < (found?.t ?? before)) found = { id, t: hit.t };
      }
    }
    for (const [id, h] of this.state.helis) {
      const p = this.state.players.get(id), hit = p && id !== owner && this.canHurt(owner, p) ? rayHit(heliSolid(h), o.x, o.y, o.z, dx, dy, dz, pad) : null;
      if (hit && hit.t < (found?.t ?? before)) found = { id, t: hit.t, heli: true };
    }
    return found;
  }

  private flyBall(key: string, b: Ball, dt: number): boolean {
    const w = this.content.weapons[b.weapon], m = this.flight.get(key);
    if (!w || !m) return false;
    const g = w.drop * this.rules.ballDrop, dx = b.vx * dt, dy = b.vy * dt, dz = m.vz * dt - (g * dt * dt) / 2, r = BALL_R * w.size;
    const wall = castRay(Math.hypot(dx, dy) + r < REACH ? this.near(m.x, m.y) : this.solids(), m.x, m.y, m.z, dx, dy, dz, r), who = this.playerOnLine(m, dx, dy, dz, r, b.owner, wall?.t ?? 1.0001);
    const t = who?.t ?? wall?.t ?? 1, at = { x: m.x + dx * t, y: m.y + dy * t, z: m.z + dz * t };
    const skin = this.state.things.size ? this.abilities.onLine(m, dx, dy, dz, t, b.owner) : null;
    if (skin) {
      const spot = { x: m.x + dx * skin.t, y: m.y + dy * skin.t, z: m.z + dz * skin.t }, back = Math.max(0, skin.t - 0.1 / (Math.hypot(dx, dy, dz) || 1));
      if (w.blastRadius > 0) this.explode(m.x + dx * back, m.y + dy * back, m.z + dz * back, b.weapon, w, b.owner);
      this.abilities.shot(skin.key, w.damage, b.owner, spot);
      return false;
    }
    this.scenery.cross(m.x, m.y, m.z, at);
    if (who && !who.heli && this.state.players.get(who.id)!.mirror > 0) { this.mirror(who.id, b, w, at); return false; }
    if (!who && wall?.solid?.look === "crate") this.scenery.wood(wall.solid, wall, at);
    if (who || wall) {
      if (w.blastRadius > 0) {
        // Step back a little, so the burst is not inside the wall.
        const back = Math.min(1, 0.1 / (Math.hypot(dx, dy, dz) || 1));
        if (wall && !who) this.emit({ k: "splat", ...at, nx: wall.nx, ny: wall.ny, nz: wall.nz, by: b.owner, s: w.size });
        this.explode(at.x - dx * back, at.y - dy * back, at.z - dz * back, b.weapon, w, b.owner);
      } else if (who?.heli) this.rewards.hitHeli(who.id, w.damage, b.owner, at, Math.atan2(b.vy, b.vx));
      else if (who) {
        const p = this.state.players.get(who.id)!;
        this.hurt(who.id, b.vx, b.vy, w.knock, w.damage, b.owner, b.weapon, at, at.z > p.z + tallness(p) * HEAD);
      } else if (wall) {
        this.emit({ k: "splat", x: at.x - wall.nx * r, y: at.y - wall.ny * r, z: at.z - wall.nz * r, nx: wall.nx, ny: wall.ny, nz: wall.nz, by: b.owner, s: w.size });
        if (wall.solid?.id) { this.hitBunker(wall.solid.id, w.wallDamage); this.rewards.hitTurret(wall.solid.id, w.damage, b.owner); }
      }
      return false;
    }
    Object.assign(m, at);
    m.vz -= g * dt;
    const left = this.left.get(key)! - Math.hypot(dx, dy, dz);
    this.left.set(key, left);
    if (left > 0 && Math.abs(m.x) < this.field.hx + 1 && Math.abs(m.y) < this.field.hy + 1) return true;
    if (w.blastRadius > 0) this.explode(m.x, m.y, m.z, b.weapon, w, b.owner);
    return false;
  }

  /** Paint goes back to whoever shot it, and now it belongs to whoever holds the mirror. */
  private mirror(id: string, b: Ball, w: WeaponDef, at: { x: number; y: number; z: number }): void {
    const from = this.state.players.get(b.owner), to = from?.alive && !from.ride ? { x: from.x, y: from.y, z: from.z + tallness(from) * 0.65 } : { x: at.x - b.vx, y: at.y - b.vy, z: at.z }, d = Math.hypot(to.x - at.x, to.y - at.y), fly = d / w.speed;
    this.shoot(id, b.weapon, w, at.x, at.y, at.z, Math.atan2(to.y - at.y, to.x - at.x), Math.atan2(to.z - at.z + (w.drop * this.rules.ballDrop * fly * fly) / 2, d), 0.02);
    this.emit({ k: "mirrored", id, ...at });
  }
  /** A leaf blower turns everything around that flies in front of it. From then on it belongs to whoever blows. */
  blowShots(id: string, hit: (x: number, y: number, z: number) => boolean, vx: number, vy: number): void {
    for (const [key, b] of this.state.bombs) { const v = this.throws.get(key); if (v && b.owner !== id && hit(b.x, b.y, b.z)) { Object.assign(v, { vx, vy, vz: 4 }); b.owner = id; } }
    for (const [key, b] of [...this.state.bullets]) {
      const m = this.flight.get(key), w = this.content.weapons[b.weapon];
      if (!m || !w || b.owner === id || !hit(m.x, m.y, m.z)) continue;
      this.state.bullets.delete(key); this.left.delete(key); this.flight.delete(key);
      this.shoot(id, b.weapon, w, m.x, m.y, m.z, Math.atan2(vy, vx), 0.05, 0.12);
    }
  }

  private flyGrenade(key: string, b: Grenade, dt: number): boolean {
    const w = this.content.weapons[b.weapon], v = this.throws.get(key);
    if (!w || !v) return false;
    b.fuse -= dt;
    const wall = wallAhead(this.near(b.x, b.y), b, v, dt), who = this.playerOnLine(b, v.vx * dt, v.vy * dt, v.vz * dt, GRENADE_R, b.owner, wall?.t ?? 1.0001);
    const skin = this.state.things.size ? this.abilities.onLine(b, v.vx * dt, v.vy * dt, v.vz * dt, 1.0001, b.owner) : null;
    if (skin && this.state.things.get(skin.key)?.kind === "bubble" && b.fuse > 0) { v.vx *= -0.5; v.vy *= -0.5; this.emit({ k: "plop", x: b.x, y: b.y, z: b.z, by: b.owner }); return true; }
    if (who || skin || b.fuse <= 0) { this.explode(b.x, b.y, b.z, b.weapon, w, b.owner); return false; }
    const { x, y, z } = b;
    if (fly(b, v, w, wall, this.field, dt) > 3) this.emit({ k: "bounce", x: b.x, y: b.y, z: b.z });
    this.scenery.cross(x, y, z, b);
    return true;
  }

  /** Dash hits, and players bumping into each other. */
  private stepContacts(): void {
    const all = [...this.state.players].filter(([, p]) => p.alive), r = this.rules.playerRadius;
    for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
      const [ida, a] = all[i], [idb, b] = all[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), dashing = a.dashT > 0 || b.dashT > 0;
      if (d > r * 2 + (dashing ? 0.2 : 0) || a.z > b.z + tallness(b) || b.z > a.z + tallness(a)) continue;
      if (dashing) {
        if (this.sameTeam(a, b) && !this.mode.friendlyFire) continue;
        const hits: [string, Player, string][] = [];
        if (a.dashT > 0) hits.push([ida, a, idb]);
        if (b.dashT > 0) hits.push([idb, b, ida]);
        // A dash only counts as attacking on contact. Drop both shields before a head-on hit.
        for (const [, p] of hits) p.shield = 0;
        for (const [from, p, to] of hits) {
          const C = this.classOf(p);
          p.dashT = p.mx = p.my = 0;
          this.hurt(to, p.dashX, p.dashY, C.dashKnock, C.dashDamage, from, "");
        }
        continue;
      }
      const nx = d > 1e-6 ? dx / d : 1, ny = d > 1e-6 ? dy / d : 0, push = Math.min(0.1, (r * 2 - d) / 2);
      a.x -= nx * push; a.y -= ny * push;
      b.x += nx * push; b.y += ny * push;
    }
  }

  // ---------------------------------------------------------------- the level

  loadLevel(): void {
    const s = this.state;
    this.field = fieldOf(this.content.levels[s.level] ?? Object.values(this.content.levels)[0]);
    this.clearShots();
    this.scenery.reset();
    s.barriers.clear();
    this.solidsChanged();
    this.rewards.clear(true);
    this.goals.reset();
    this.abilities.clear();
    s.skip = "";
    this.skipped = 0;
    this.plan = new Map();
    for (const p of s.players.values()) p.painted = p.far = p.own = 0;
  }
}

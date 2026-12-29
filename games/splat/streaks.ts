import { pointsOf } from "./goals.ts";
import { HELI_EYE, HELI_TALL, RIDE, floorAt, tallness, turretSolid } from "./move.ts";
import { Crate, Heli, Missile, Strike, Turret, type Command, type PaintState, type Player } from "./schema.ts";
import { cellAt, covered, findPath, nodeAt, nodeSpot } from "./level.ts";
import type { PaintSim } from "./sim.ts";
import { castRay, pushOut } from "./solids.ts";
import { ROUND_OVERTIME, type Entry, type WeaponDef } from "./spec.ts";

/** Rewards that you keep until you use them. The place in this list is the bit in `player.held`, and one less than the number in `cmd.use`. */
export const HELD = ["drop", "sentry", "strike", "missile", "heli"] as const;
export type Reward = "uav" | (typeof HELD)[number] | "rain" | "gold" | "nuke";
export const REWARD_NAMES: Record<Reward, string> = { uav: "UAV", drop: "Paint Drop", sentry: "Sentry", strike: "Airstrike", missile: "Missile Strike", rain: "Paint Rain", heli: "Heli", gold: "Golden Marker", nuke: "Nuke" };
type Settings = Entry<"streaks">;
/** Its bit in `player.held`, or 0 for what works right away. */
export const bitOf = (r: Reward): number => { const i = HELD.indexOf(r as (typeof HELD)[number]); return i < 0 ? 0 : 1 << i; };
/** What you get at which streak, lowest first. */
export const ladder = (S: Settings): { at: number; reward: Reward }[] =>
  (Object.keys(REWARD_NAMES) as Reward[]).map((reward) => ({ at: S[`${reward}At`], reward })).filter((r) => r.at > 0).sort((a, b) => a.at - b.at);
/** Time is up, but nobody is ahead: they go on until somebody is, for a while. */
export function overtime(s: PaintState, mode: Entry<"modes"> | undefined, single = false): boolean {
  if (s.phase !== "playing" || mode?.winBy !== "kos" || !(mode.timeLimit > 0) || s.timer < mode.timeLimit || s.timer >= mode.timeLimit + (single ? Math.min(mode.overtime, ROUND_OVERTIME) : mode.overtime)) return false;
  const all = [...pointsOf(s, mode).values()], best = Math.max(...all); return all.filter((n) => n === best).length > 1;
}
/** These are a reward already, so what they hit scores points but does not make your streak longer. */
export const HELPERS = new Set(["sentry", "strike", "missile", "rain", "heli", "duck", "boulder", "potato"]);
const SLOPE = /[<>^v]/;
export const TURRET_EYE = 0.85;

/** Give the button that called the heli a second before offering the way out. */
export const canExitHeli = (h: Heli | undefined, S: Settings): boolean => !!h && h.left < S.heliTime - 1;

/** A missile always goes down, at least this steep. */
export const MISSILE_PITCH = { flat: -0.35, steep: -1.5 };

/** How much fits in the first weapon. The marker from the middle gives more to classes that have no grenade to add. */
export const magazineOf = (p: { boost: boolean }, w: WeaponDef, second: WeaponDef | undefined, S: Settings): number =>
  p.boost && w.magazine > 0 && second?.kind !== "lob" ? Math.min(255, Math.round(w.magazine * S.goldMagazine)) : w.magazine;

/** Kill streaks: counting them, and everything you get for them. */
export class Rewards {
  private sim: PaintSim;
  private rains: { owner: string; left: number; next: number }[] = [];
  /** Balloons that still have to fall, and when a turret may shoot again. */
  private balloons = new Map<string, number>();
  private wait = new Map<string, number>();
  private nextId = 1;
  private nextPrize = 0;
  /** When the gun of a helicopter may shoot again. */
  private guns = new Map<string, number>();
  private aims = new Map<string, { aim: number; pitch: number }>();
  constructor(sim: PaintSim) { this.sim = sim; }

  private get S(): Settings { return this.sim.content.streaks.main; }
  /** The crown, the golden marker and extra points are about splats, so they are only there when those decide who wins. */
  private get plain(): boolean { return this.sim.mode.goal === "splats"; }
  get on(): boolean { return this.S.on && this.sim.mode.streaks; }

  /** Somebody was just splatted by an enemy. */
  scored(by: string, killer: Player, ended: number, weapon: string, victim = ""): void {
    if (!this.on) return;
    const S = this.S;
    if (victim && victim === this.sim.state.leader && S.crownBonus > 0 && this.plain) {
      killer.kos += Math.round(S.crownBonus);
      this.sim.emit({ k: "crown", id: by, from: victim });
    }
    if (this.plain && S.shutdownAt > 0 && ended >= S.shutdownAt) {
      killer.kos += Math.round(S.shutdownBonus);
      this.sim.emit({ k: "shutdown", id: by, n: ended, bonus: Math.round(S.shutdownBonus) });
    }
    if (HELPERS.has(weapon) || !killer.alive) return;
    const n = ++killer.streak, nukes = S.nukeAt > 0 && this.sim.mode.goal !== "battle" && (!killer.bot || S.botNukes);
    for (const { at, reward } of ladder(S)) if (at === n && (reward !== "nuke" || nukes)) this.earn(by, killer, reward);
    if (n % 5 === 0 || (nukes && n === S.nukeAt - 2)) this.sim.emit({ k: "streak", id: by, n, left: nukes && n < S.nukeAt ? S.nukeAt - n : 0 });
  }

  private earn(id: string, p: Player, reward: Reward): void {
    const S = this.S, s = this.sim.state, held = HELD.indexOf(reward as (typeof HELD)[number]);
    if (reward === "nuke") {
      if (s.nukeBy) return;
      s.nukeBy = id;
      s.nukeT = 0;
    } else if (held >= 0) p.held |= 1 << held;
    else if (reward === "uav") p.uav = S.uavTime;
    else if (reward === "gold") p.gold = true;
    else this.rains.push({ owner: id, left: S.rainTime, next: 0 });
    this.sim.emit({ k: held >= 0 ? "earned" : "called", id, r: reward });
  }

  /** Somebody who is ahead of everybody wears the crown. */
  private crown(): void {
    const s = this.sim.state, from = this.S.crownFrom;
    let top = "", most = 0, even = false;
    if (this.on && this.plain && from > 0 && this.sim.mode.winBy === "kos") for (const [id, p] of s.players) if (p.inGame && p.kos >= from && p.kos >= most) { even = p.kos === most; most = p.kos; top = id; }
    // With the same score, whoever had it keeps it.
    if (even && top) { const had = s.players.get(s.leader); top = had && had.kos === most ? s.leader : ""; }
    if (s.leader !== top) s.leader = top;
  }

  /** Now and then a golden marker lands in the middle, for whoever gets there first. */
  private prize(dt: number): void {
    const S = this.S;
    if (!S.prizeEvery || !this.on || !this.plain || this.sim.mode.winBy !== "kos" || (this.nextPrize -= dt) > 0) return;
    this.nextPrize = S.prizeEvery;
    if ([...this.sim.state.crates.values()].some((c) => !c.owner)) return;
    const c = new Crate(), at = this.middle();
    Object.assign(c, { ...at, fall: S.prizeFall, life: S.prizeLife, owner: "" });
    this.sim.state.crates.set(`c${this.nextId++}`, c);
    this.sim.emit({ k: "prize", ...at });
  }
  /** The place closest to the middle where everybody can walk to. */
  private middle(): { x: number; y: number; z: number } {
    const f = this.sim.field, from = f.open[0], spots = f.links.map((l, i) => ({ i, n: l.length, ...nodeSpot(f, i) })).filter((o) => o.n > 1 && !SLOPE.test(cellAt(f, o.i))).sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
    const best = spots.slice(0, 40).find((o) => from && findPath(f, nodeAt(f, from.x, from.y, 0), o.i)) ?? { x: 0, y: 0 };
    // Below a roof it lies on the ground: not every roof has a way up.
    const under = "i" in best && best.i < f.cols * f.rows && covered(f, best.i);
    return { x: best.x, y: best.y, z: under ? 0 : floorAt(this.sim.solids(), best.x, best.y, 99, 0.4, 0) };
  }

  /** Uses a reward that you kept. `n` is its place in HELD plus one. */
  use(id: string, p: Player, n: number): void {
    const bit = 1 << (n - 1), reward = HELD[n - 1];
    if (!reward || !(p.held & bit) || this.sim.state.phase !== "playing") return;
    const why = this[reward](id, p);
    if (why !== true) { this.sim.emit({ k: "denied", id, why: why || "" }); return; }
    p.held &= ~bit;
    this.sim.emit({ k: "called", id, r: reward });
  }

  /** The crate lands next to you, on something you can walk to. */
  private drop(id: string, p: Player): boolean {
    const { field: f } = this.sim, solids = this.sim.solids();
    let at = { x: p.x, y: p.y, z: floorAt(solids, p.x, p.y, p.z, 0.3, 0.4) };
    for (const turn of [0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, 3.14]) {
      const x = p.x + Math.cos(p.aim + turn) * 2.5, y = p.y + Math.sin(p.aim + turn) * 2.5, z = floorAt(solids, x, y, 99, 0.5, 0);
      if (Math.abs(x) > f.hx - 0.7 || Math.abs(y) > f.hy - 0.7 || Math.abs(z - p.z) > 1.3 || !this.sim.clear(p.x, p.y, p.z + 1.45, x, y, z + 1.45)) continue;
      at = { x, y, z };
      break;
    }
    const c = new Crate();
    Object.assign(c, { ...at, fall: this.S.dropFall, life: this.S.dropLife, hold: this.S.dropHold, owner: id });
    this.sim.state.crates.set(`c${this.nextId++}`, c);
    return true;
  }

  private sentry(id: string, p: Player): boolean {
    const at = this.sim.placeInFront(p, 1.4, (x, y, z) => turretSolid({ x, y, z }));
    if (!at) return false;
    const t = new Turret();
    Object.assign(t, { ...at, aim: p.aim, hp: this.S.sentryHealth, maxHp: this.S.sentryHealth, life: this.S.sentryTime, owner: id });
    this.sim.state.turrets.set(`t${this.nextId++}`, t);
    this.sim.solidsChanged();
    return true;
  }

  /** Falls in a line along where you look, over the point under your crosshair. */
  private strike(id: string, p: Player): boolean {
    const f = this.sim.field, at = this.sim.lookingAt(id, p, 70);
    // Close by, the line starts in front of your feet instead of on your head.
    const ahead = Math.max(0, this.S.strikeLength / 2 + 5 - Math.hypot(at.x - p.x, at.y - p.y));
    const s = new Strike(), x = Math.max(-f.hx, Math.min(f.hx, at.x + Math.cos(p.aim) * ahead)), y = Math.max(-f.hy, Math.min(f.hy, at.y + Math.sin(p.aim) * ahead)), key = `s${this.nextId++}`;
    Object.assign(s, { x, y, a: p.aim, len: this.S.strikeLength, wide: this.width, t: this.S.strikeDelay, owner: id });
    this.sim.state.strikes.set(key, s);
    this.balloons.set(key, 0);
    return true;
  }
  /** One balloon is enough to take you out in realistic modes, so the airstrike is narrower there. */
  private get width(): number { return this.sim.mode.oneHit ? this.S.strikeWidth * 0.4 : this.S.strikeWidth; }

  /** The strip where balloons land. Also tells bots what to run from. */
  static inStrike(s: Strike, x: number, y: number, extra: number): boolean {
    const dx = x - s.x, dy = y - s.y, along = dx * Math.cos(s.a) + dy * Math.sin(s.a), across = -dx * Math.sin(s.a) + dy * Math.cos(s.a);
    return Math.abs(along) < s.len / 2 + extra && Math.abs(across) < s.wide / 2 + extra;
  }

  // ---------------------------------------------------------------- a missile or a helicopter, while your body stays behind

  /** It starts high above you, a bit behind, so that you see the field in front of you. */
  private missile(id: string, p: Player): boolean {
    const f = this.sim.field, m = new Missile(), pitch = -1.15, S = this.S, back = Math.min(S.missileHeight / Math.tan(-pitch), 14);
    Object.assign(m, { x: Math.max(-f.hx, Math.min(f.hx, p.x - Math.cos(p.aim) * back)), y: Math.max(-f.hy, Math.min(f.hy, p.y - Math.sin(p.aim) * back)), z: S.missileHeight, aim: p.aim, pitch, fast: false });
    this.sim.state.missiles.set(id, m);
    this.aims.set(id, { aim: m.aim, pitch });
    p.ride = RIDE.missile;
    return true;
  }
  /** Is there room in the sky for one more? */
  get sky(): boolean { return this.sim.state.helis.size < Math.round(this.S.heliMost); }
  carries(id: string): boolean { return [...this.sim.state.flags.values()].some((f) => f.by === id); }
  private heli(id: string, p: Player): true | "flag" | "sky" {
    if (this.carries(id)) return "flag";
    if (!this.sky) return "sky";
    const { S, sim } = this, f = sim.field, all = [...sim.state.helis.values()], foes = [...sim.state.players].filter(([o, q]) => o !== id && q.inGame && !sim.sameTeam(p, q)).length, health = Math.round(S.heliHealth + S.heliCrowd * Math.max(0, foes - 5));
    // It starts where it comes closest to you, or right across from another one. They go equally fast, so they never meet.
    const h = new Heli(), turn = all.length ? all[0].turn + (Math.PI * 2 * all.length) / (all.length + 1) : Math.atan2(p.y / f.hy, p.x / f.hx), at = this.circle(turn);
    Object.assign(h, { ...at, z: S.heliHeight + 6, turn, aim: Math.atan2(-at.y, -at.x), pitch: -0.75, hp: health, maxHp: health, left: S.heliTime });
    sim.state.helis.set(id, h);
    p.ride = RIDE.heli;
    return true;
  }
  /** Where a helicopter is on its way around the field. */
  private circle(turn: number): { x: number; y: number } { const f = this.sim.field, k = this.S.heliCircle; return { x: Math.cos(turn) * f.hx * k, y: Math.sin(turn) * f.hy * k }; }
  private stepHeli(h: Heli, dt: number): void {
    const { S, sim: { field: f } } = this, bend = Math.hypot(Math.sin(h.turn) * f.hx, Math.cos(h.turn) * f.hy) * S.heliCircle;
    if (bend > 0.1) h.turn = (h.turn + (S.heliSpeed * dt) / bend) % (Math.PI * 2);
    const { x, y } = this.circle(h.turn);
    h.mx = (x - h.x) / dt; h.my = (y - h.y) / dt; h.x = x; h.y = y;
    h.z += Math.max(-9 * dt, Math.min(9 * dt, S.heliHeight - h.z));
  }
  /** Whoever was in it only has their own body to look after again. */
  private endHeli(id: string): void {
    const s = this.sim.state, p = s.players.get(id);
    s.helis.delete(id); this.guns.delete(id);
    if (p?.ride === RIDE.heli) p.ride = RIDE.none;
  }
  /** It takes more than one hit, in every mode. Shooting it down does nothing to whoever called it. `a` is the way the paint flies. */
  hitHeli(id: string, damage: number, by: string, at: { x: number; y: number; z: number }, a: number): void {
    const { sim } = this, h = sim.state.helis.get(id), p = sim.state.players.get(id), from = sim.state.players.get(by);
    if (!h || !p || by === id || sim.state.phase !== "playing" || sim.goals.peace || (from && sim.sameTeam(from, p) && !sim.mode.friendlyFire)) return;
    const hit = damage * sim.rules.damageScale;
    h.hp = Math.max(0, h.hp - hit);
    sim.emit({ k: "hit", x: at.x, y: at.y, z: at.z, a, id, by, damage: hit, head: false, air: true });
    if (h.hp > 0) return;
    sim.emit({ k: "crash", id, by, x: h.x, y: h.y, z: h.z + 1 });
    this.endHeli(id);
  }
  /** What the hands of somebody do who steers something. */
  steer(id: string, p: Player, cmd: Command, dt: number): void {
    if (p.ride === RIDE.missile) {
      const m = this.sim.state.missiles.get(id);
      if (!m) return;
      this.aims.set(id, { aim: cmd.aim, pitch: Math.max(MISSILE_PITCH.steep, Math.min(MISSILE_PITCH.flat, cmd.pitch)) });
      m.fast = cmd.a;
      return;
    }
    const { sim, S } = this, h = sim.state.helis.get(id), w = sim.content.weapons.heli, wait = Math.max(0, (this.guns.get(id) ?? 0) - dt);
    if (!h) return;
    this.guns.set(id, wait);
    h.aim = cmd.aim; h.pitch = Math.max(-1.55, Math.min(1.55, cmd.pitch));
    if (cmd.use === HELD.indexOf("heli") + 1 && canExitHeli(h, S)) return this.endHeli(id);
    if (!cmd.a || wait > 0 || !w) return;
    // One hit takes you out in realistic modes, so it shoots slowly there, just like a sentry.
    this.guns.set(id, 1 / (w.fireRate * (sim.mode.oneHit ? 0.3 : 1)));
    sim.shoot(id, "heli", w, h.x, h.y, h.z + HELI_EYE, h.aim, h.pitch, w.spread * (cmd.zoom ? sim.rules.zoomSpread : 1));
    sim.emit({ k: "shot", id, w: "heli" });
  }
  /** Somebody is out. A helicopter leaves, but a missile goes on without them. */
  out(id: string, p: Player): void { this.endHeli(id); p.ride = RIDE.none; }
  /** Everybody has their hands free again. */
  private landAll(): void {
    const s = this.sim.state;
    for (const p of s.players.values()) if (p.ride) p.ride = RIDE.none;
    this.guns.clear(); this.aims.clear(); s.missiles.clear(); s.helis.clear();
  }
  private stepMissile(id: string, m: Missile, dt: number): void {
    const { sim, S } = this, f = sim.field, w = sim.content.weapons.missile, want = this.aims.get(id) ?? m, step = S.missileTurn * dt, turn = Math.atan2(Math.sin(want.aim - m.aim), Math.cos(want.aim - m.aim));
    m.pitch += Math.max(-step, Math.min(step, want.pitch - m.pitch));
    // Pointing down, a small push turns it a lot.
    const around = step / Math.max(0.2, Math.cos(m.pitch));
    m.aim += Math.max(-around, Math.min(around, turn));
    const go = S.missileSpeed * (m.fast ? S.missileBoost : 1) * dt, flat = Math.cos(m.pitch) * go, x = Math.max(-f.hx, Math.min(f.hx, m.x + Math.cos(m.aim) * flat)), y = Math.max(-f.hy, Math.min(f.hy, m.y + Math.sin(m.aim) * flat)), dx = x - m.x, dy = y - m.y, dz = Math.sin(m.pitch) * go;
    const wall = castRay(sim.solids(), m.x, m.y, m.z, dx, dy, dz, 0.2), who = sim.playerOnLine(m, dx, dy, dz, 0.2, id, wall?.t ?? 1.0001), t = who?.t ?? wall?.t;
    if (t === undefined) { m.x = x; m.y = y; m.z += dz; return; }
    this.endMissile(id);
    // A little back, so that it is not inside what it hit.
    const k = Math.max(0, t - 0.15 / go);
    if (w) sim.explode(m.x + dx * k, m.y + dy * k, m.z + dz * k, "missile", sim.mode.oneHit ? { ...w, blastRadius: w.blastRadius * 0.6 } : w, id);
  }
  private endMissile(id: string): void {
    const s = this.sim.state, p = s.players.get(id);
    s.missiles.delete(id); this.aims.delete(id);
    if (p?.ride === RIDE.missile) p.ride = RIDE.none;
  }

  /** Removes everything. With `held`, also what players still had. */
  clear(held: boolean): void {
    const s = this.sim.state;
    this.rains = [];
    this.balloons.clear(); this.wait.clear(); this.landAll();
    s.turrets.clear(); s.crates.clear(); s.strikes.clear();
    this.sim.solidsChanged();
    if (!held) return;
    this.nextPrize = this.S.prizeEvery * 0.7; s.leader = "";
    s.nukeBy = ""; s.nukeT = 0;
    for (const p of s.players.values()) { p.held = p.streak = p.uav = 0; p.boost = p.gold = false; }
  }
  /** Being splatted costs you your streak, but not what you still have to use. */
  static lose(p: Player): void { p.streak = p.extra = 0; p.boost = p.gold = false; }

  tick(dt: number): void {
    const s = this.sim.state;
    for (const p of s.players.values()) if (p.uav > 0) p.uav = Math.max(0, p.uav - dt);
    if (s.nukeBy) this.stepNuke(dt);
    if (s.phase !== "playing") { if (s.helis.size || s.missiles.size) this.landAll(); return; }
    this.crown(); this.prize(dt);
    const gone = (owner: string) => !s.players.get(owner)?.inGame;
    for (const [key, c] of [...s.crates]) this.stepCrate(key, c, dt);
    for (const [key, t] of [...s.turrets]) if (gone(t.owner) || (t.life -= dt) <= 0) this.breakTurret(key); else this.stepTurret(key, t, dt);
    for (const [key, a] of [...s.strikes]) this.stepStrike(key, a, dt);
    for (const [id, m] of [...s.missiles]) if (gone(id)) this.endMissile(id); else this.stepMissile(id, m, dt);
    for (const [id, h] of [...s.helis]) if (gone(id) || (h.left -= dt) <= 0) this.endHeli(id); else this.stepHeli(h, dt);
    this.rains = this.rains.filter((r) => !gone(r.owner) && this.stepRain(r, dt));
  }

  private stepCrate(key: string, c: Crate, dt: number): void {
    const s = this.sim.state;
    if (c.fall > 0) { c.fall = Math.max(0, c.fall - dt); return; }
    if ((c.life -= dt) <= 0) { s.crates.delete(key); return; }
    // On a busy field somebody else would always be first. When its owner has left, it is for everybody.
    c.hold = s.players.get(c.owner)?.inGame ? Math.max(0, c.hold - dt) : 0;
    for (const [id, p] of s.players) {
      if (!p.alive || (c.hold > 0 && id !== c.owner) || Math.hypot(p.x - c.x, p.y - c.y) > 1.1 || Math.abs(p.z - c.z) > 1.3) continue;
      if (!c.owner) {
        p.gold = p.boost = true;
        p.extra = this.sim.content.weapons[p.b.weapon]?.kind === "lob" ? 1 : 0;
      }
      this.sim.fill(p);
      s.crates.delete(key);
      this.sim.emit({ k: "pickup", id, x: c.x, y: c.y, z: c.z, by: c.owner });
      if (c.owner) this.earn(id, p, this.surprise(p));
      return;
    }
  }
  /** What is in a crate: any other kill streak but the nuke, and nothing that they have already. The lower ones a bit more often. */
  private surprise(p: Player): Reward {
    const all = ladder(this.S).map((r) => r.reward).filter((r) => r !== "drop" && r !== "nuke"), chance = all.map((_, i) => this.S.dropOdds ** i);
    const left = all.map((r, i) => ({ r, c: chance[i] })).filter(({ r }) => !(p.held & bitOf(r)) && !(r === "gold" && p.gold));
    let roll = this.sim.rng() * left.reduce((n, o) => n + o.c, 0);
    return (left.find((o) => (roll -= o.c) < 0) ?? left.at(-1))?.r ?? "uav";
  }

  private stepTurret(key: string, t: Turret, dt: number): void {
    const { sim, S } = this, w = sim.content.weapons.sentry, owner = sim.state.players.get(t.owner)!, z = t.z + TURRET_EYE;
    const wait = Math.max(0, (this.wait.get(key) ?? 0.6) - dt);
    this.wait.set(key, wait);
    if (!w) return;
    let best: Player | Heli | null = null, up = 0, dist = Math.min(S.sentryRange, w.range);
    const check = (o: Player | Heli, mid: number) => { const d = Math.hypot(o.x - t.x, o.y - t.y); if (d < dist && this.sees(key, t.x, t.y, z, o.x, o.y, o.z + mid)) { best = o; dist = d; up = o.z + mid; } };
    for (const p of sim.state.players.values()) if (p.alive && p.shield <= 0 && !sim.sameTeam(owner, p)) check(p, tallness(p) * 0.6);
    for (const [id, h] of sim.state.helis) { const p = sim.state.players.get(id); if (p && !sim.sameTeam(owner, p)) check(h, HELI_TALL * 0.6); }
    const to = best as Player | Heli | null;
    if (!to) return;
    const fly = dist / w.speed, x = to.x + to.mx * fly * 0.7 - t.x, y = to.y + to.my * fly * 0.7 - t.y;
    up += (w.drop * sim.rules.ballDrop * fly * fly) / 2 - z;
    const want = Math.atan2(y, x), turn = Math.atan2(Math.sin(want - t.aim), Math.cos(want - t.aim)), step = S.sentryTurn * dt;
    t.aim += Math.max(-step, Math.min(step, turn));
    t.pitch = Math.atan2(up, Math.hypot(x, y));
    if (Math.abs(turn) > 0.12 || wait > 0) return;
    // One hit takes you out in realistic modes, so it shoots slowly and wildly there.
    this.wait.set(key, 1 / (w.fireRate * (sim.mode.oneHit ? 0.2 : 1)));
    sim.shoot(t.owner, "sentry", w, t.x + Math.cos(t.aim) * 0.6, t.y + Math.sin(t.aim) * 0.6, z, t.aim, t.pitch, w.spread * (sim.mode.oneHit ? 3 : 1));
    sim.emit({ k: "turret", x: t.x, y: t.y, z });
  }
  /** Its own shape does not block its view. */
  private sees(key: string, x: number, y: number, z: number, tx: number, ty: number, tz: number): boolean {
    return !castRay(this.sim.solids().filter((o) => o.id !== key), x, y, z, tx - x, ty - y, tz - z);
  }
  hitTurret(key: string, damage: number, by: string): void {
    const t = this.sim.state.turrets.get(key), from = this.sim.state.players.get(by), owner = t && this.sim.state.players.get(t.owner);
    if (!t || (from && owner && this.sim.sameTeam(from, owner) && !this.sim.mode.friendlyFire)) return;
    if ((t.hp -= damage) <= 0) this.breakTurret(key);
  }
  breakTurret(key: string): void {
    const t = this.sim.state.turrets.get(key);
    if (!t) return;
    this.sim.state.turrets.delete(key);
    this.wait.delete(key);
    this.sim.solidsChanged();
    this.sim.emit({ k: "break", x: t.x, y: t.y, z: t.z + 0.6 });
  }

  /** Lets paint fall from the sky. What is above you protects you. */
  private fall(owner: string, weapon: string, x: number, y: number): void {
    const f = this.sim.field, w = this.sim.content.weapons[weapon];
    if (w && Math.abs(x) < f.hx && Math.abs(y) < f.hy) this.sim.shoot(owner, weapon, w, x, y, 24, 0, -Math.PI / 2);
  }
  private stepStrike(key: string, a: Strike, dt: number): void {
    a.t -= dt;
    if (a.t > 0) return;
    const { S, sim } = this, total = Math.round(S.strikeBalloons), done = this.balloons.get(key) ?? total, due = Math.min(total, Math.ceil((-a.t / 1.2) * total));
    for (let i = done; i < due; i++) {
      const u = (total > 1 ? i / (total - 1) - 0.5 : 0) * a.len, v = (sim.rng() - 0.5) * a.wide;
      this.fall(a.owner, "strike", a.x + Math.cos(a.a) * u - Math.sin(a.a) * v, a.y + Math.sin(a.a) * u + Math.cos(a.a) * v);
    }
    this.balloons.set(key, due);
    // Stay until the last one has landed, so that the warning does too.
    if (a.t < -2.2) { sim.state.strikes.delete(key); this.balloons.delete(key); }
  }
  private stepRain(r: { owner: string; left: number; next: number }, dt: number): boolean {
    const { sim, S } = this, f = sim.field, owner = sim.state.players.get(r.owner)!;
    r.left -= dt;
    for (r.next -= dt; r.next <= 0; r.next += 1 / (S.rainRate * (sim.mode.oneHit ? 0.5 : 1))) {
      const foes = [...sim.state.players.values()].filter((p) => p.alive && !sim.sameTeam(owner, p)), near = foes.length && sim.rng() < 0.4 ? foes[Math.floor(sim.rng() * foes.length)] : null;
      this.fall(r.owner, "rain", near ? near.x + (sim.rng() - 0.5) * 9 : (sim.rng() * 2 - 1) * f.hx, near ? near.y + (sim.rng() - 0.5) * 9 : (sim.rng() * 2 - 1) * f.hy);
    }
    return r.left > 0;
  }

  // ---------------------------------------------------------------- the nuke

  /** Until it lands nobody else can win any more. See Match.forced. */
  forced(): string | undefined {
    const s = this.sim.state;
    return !s.nukeBy ? undefined : s.nukeT < this.S.nukeDelay ? "" : s.nukeBy;
  }
  private stepNuke(dt: number): void {
    const s = this.sim.state, before = s.nukeT, delay = this.S.nukeDelay;
    // Whoever called it has left before it landed.
    if (before < delay && !s.players.get(s.nukeBy)?.inGame) { s.nukeBy = ""; s.nukeT = 0; return; }
    s.nukeT += dt;
    if (before < delay && s.nukeT >= delay) this.blast();
    // Free play has no winner, so it just goes on.
    if (this.sim.mode.winBy === "none" && s.nukeT > delay + NUKE_SHOW) { s.nukeBy = ""; s.nukeT = 0; }
  }
  private blast(): void {
    const { sim } = this, s = sim.state, winner = s.players.get(s.nukeBy)!;
    this.clear(false);
    sim.clearShots();
    if (!winner.alive) sim.spawn(s.nukeBy);
    for (const p of s.players.values()) {
      if (!p.alive || sim.sameTeam(winner, p)) continue;
      const d = Math.hypot(p.x, p.y) || 1;
      Object.assign(p, { vx: (p.x / d) * 24, vy: (p.y / d) * 24, vz: 15 + sim.rng() * 5, air: 0.1 });
    }
    sim.emit({ k: "nuke", id: s.nukeBy });
  }
}
/** Seconds that everybody watches the cloud and the winner. */
export const NUKE_SHOW = 9;

import { hasZones, reachable } from "./goals.ts";
import { findPath, nodeAt, nodeSpot, type Spot } from "./level.ts";
import { eyeOf, floorAt, tallness } from "./move.ts";
import { Loot, Thing, type PaintState, type Player } from "./schema.ts";
import type { PaintSim } from "./sim.ts";
import { castRay, pushOut } from "./solids.ts";
import type { Entry } from "./spec.ts";

// Abilities that lie on the field, for whoever picks them up. The host can switch them on in every mode.
// You see what lies there, you hold one at a time, and you have to use it before you can take another.

/** The place in this list plus one is the number in `player.ability` and `loot.what`. */
export const ABILITIES = ["spring", "swap", "hook", "blower", "duck", "boulder", "bubble", "mirror", "barrel", "potato", "soap", "face"] as const;
export type Ability = (typeof ABILITIES)[number];
export const ABILITY_NAMES: Record<Ability, string> = {
  spring: "Spring Shoes", swap: "Swap", hook: "Grappling Hook", blower: "Leaf Blower", duck: "Rubber Duck", boulder: "Giant Paintball",
  bubble: "Bubble", mirror: "Mirror", barrel: "Barrel", potato: "Hot Potato", soap: "Soap", face: "Paint Face",
};
/** What it does, in a few words for the screen. */
export const ABILITY_HINTS: Record<Ability, string> = {
  spring: "Jump onto the roofs", swap: "Aim at somebody and trade places", hook: "Aim at a wall and fly there", blower: "Blow everything away", duck: "It walks to the nearest rival", boulder: "Rolls over everybody",
  bubble: "No paint gets in or out", mirror: "Paint bounces back", barrel: "Stand still and nobody knows", potato: "Aim at somebody and stick it on them", soap: "Aim at the ground: nobody can stop there", face: "Paint for everybody who looks at you",
};
export const numberOf = (a: Ability): number => ABILITIES.indexOf(a) + 1;
export const abilityOf = (n: number): Ability | undefined => ABILITIES[n - 1];
type Settings = Entry<"abilities">;

/** Is this place on a puddle of soap? The browser asks this too, for its prediction. */
export function onSoap(things: Iterable<Pick<Thing, "kind" | "x" | "y" | "z" | "r">>, x: number, y: number, z: number): boolean {
  for (const t of things) if (t.kind === "soap" && Math.abs(z - t.z) < 0.5 && Math.hypot(x - t.x, y - t.y) < t.r) return true;
  return false;
}
/** How far in front of a player a thing appears, and how close you have to be to take one. */
const AHEAD = 1.6, REACH = 1.1;
const DUCK_R = 0.35;

interface Extra { vx: number; vy: number; path: number[]; look: number; hp: number; trail: number; safe: number; hit: Map<string, number>; giver: string }

export class Abilities {
  private sim: PaintSim;
  private spots: { x: number; y: number; z: number; wait: number; key: string }[] = [];
  /** What comes next: all twelve come by before one comes twice. */
  private bag: number[] = [];
  private extra = new Map<string, Extra>();
  private nextId = 1;
  constructor(sim: PaintSim) { this.sim = sim; }

  private get A(): Settings { return this.sim.content.abilities.main; }
  private get s(): PaintState { return this.sim.state; }
  get on(): boolean { return this.A.on; }
  private foe(a: Player, b: Player): boolean { return a !== b && (!this.sim.sameTeam(a, b) || this.sim.mode.friendlyFire); }

  /** A new round, on a new field. */
  clear(): void {
    this.s.loot.clear(); this.s.things.clear(); this.extra.clear(); this.spots = []; this.bag = [];
    for (const p of this.s.players.values()) { p.ability = 0; Abilities.lose(p); }
  }
  /** What somebody was doing with an ability is over. */
  static lose(p: Player): void { p.spring = p.hookT = p.mirror = p.barrel = p.blow = p.blind = 0; }

  // ---------------------------------------------------------------- what lies on the field

  /** Spread over the field, the first one in the middle, and not on top of a checkpoint or a flag. */
  private lay(): void {
    const f = this.sim.field, all = reachable(f), taken: Spot[] = [...(hasZones(this.sim.mode) ? this.s.zones.values() : []), ...this.s.flags.values()];
    const good = all.filter((s) => Math.abs(s.x) < f.hx - 1.5 && Math.abs(s.y) < f.hy - 1.5 && !taken.some((o) => Math.hypot(o.x - s.x, o.y - s.y) < 4)), from = good.length ? good : all;
    if (!from.length) return;
    const n = Math.min(from.length, Math.max(this.A.spots, Math.round(f.open.length / Math.max(1, this.A.roomEach)))), picked = [from.reduce((a, b) => (Math.hypot(b.x, b.y) < Math.hypot(a.x, a.y) ? b : a))], near = from.map((s) => Math.hypot(s.x - picked[0].x, s.y - picked[0].y));
    while (picked.length < n) {
      let next = 0;
      for (let i = 1; i < from.length; i++) if (near[i] > near[next]) next = i;
      if (near[next] < 3) break;
      picked.push(from[next]);
      from.forEach((s, i) => { near[i] = Math.min(near[i], Math.hypot(s.x - from[next].x, s.y - from[next].y)); });
    }
    this.spots = picked.map((s) => ({ ...s, wait: 0, key: "" }));
  }
  private draw(): number {
    if (!this.bag.length) {
      this.bag = ABILITIES.map((_, i) => i + 1);
      for (let i = this.bag.length - 1; i > 0; i--) { const j = Math.floor(this.sim.rng() * (i + 1)); [this.bag[i], this.bag[j]] = [this.bag[j], this.bag[i]]; }
    }
    return this.bag.pop()!;
  }
  private put(at: { x: number; y: number; z: number }, what: number, left: number): string {
    const l = new Loot(), key = `l${this.nextId++}`;
    Object.assign(l, { x: at.x, y: at.y, z: at.z, what, left });
    this.s.loot.set(key, l);
    return key;
  }
  private stepLoot(dt: number): void {
    if (!this.spots.length) this.lay();
    for (const o of this.spots) if (o.key && !this.s.loot.has(o.key)) { o.key = ""; o.wait = this.A.every; } else if (!o.key && (o.wait -= dt) <= 0) o.key = this.put(o, this.draw(), 0);
    for (const [key, l] of [...this.s.loot]) {
      if (l.left > 0 && (l.left -= dt) <= 0) { this.s.loot.delete(key); continue; }
      for (const [id, p] of this.s.players) {
        if (!p.alive || !p.inGame || p.ability || p.ride || Math.hypot(p.x - l.x, p.y - l.y) > REACH || Math.abs(p.z - l.z) > 1.3) continue;
        p.ability = l.what;
        this.s.loot.delete(key);
        this.sim.emit({ k: "took", id, what: l.what, x: l.x, y: l.y, z: l.z });
        break;
      }
    }
  }
  /** Somebody is out: what they still had is for whoever comes by. */
  out(p: Player): void {
    if (this.on && p.ability) this.put({ x: p.x, y: p.y, z: floorAt(this.sim.solids(), p.x, p.y, p.z, 0.2, 0.4) }, p.ability, this.A.dropLife);
    p.ability = 0;
    Abilities.lose(p);
  }

  // ---------------------------------------------------------------- using one

  use(id: string, p: Player): void {
    const what = abilityOf(p.ability);
    if (!what || !this.on || p.ride || this.s.phase !== "playing") return;
    const at = { x: p.x, y: p.y, z: p.z }, done = this[what](id, p);
    if (!done) { this.sim.emit({ k: "nope", id, what: p.ability }); return; }
    this.sim.emit({ k: "trick", id, what: p.ability, ...at, to: typeof done === "string" ? done : "" });
    p.ability = 0;
    // Whatever you do as a barrel gives you away.
    if (what !== "barrel") p.barrel = 0;
  }

  /** The rival closest to the middle of your view, in plain sight. A thumb is not a mouse, so a bit next to them is fine. */
  target(p: Player, far: number): [string, Player] | null {
    const eye = eyeOf(p); let best: [string, Player] | null = null, least = this.A.aimHelp;
    for (const [id, q] of this.s.players) {
      if (!q.alive || !q.inGame || !this.foe(p, q) || q.shield > 0 || q.ride) continue;
      const dx = q.x - eye.x, dy = q.y - eye.y, d = Math.hypot(dx, dy), mid = q.z + tallness(q) * 0.6;
      if (d > far) continue;
      const side = Math.atan2(Math.sin(Math.atan2(dy, dx) - p.aim), Math.cos(Math.atan2(dy, dx) - p.aim)), up = Math.atan2(mid - eye.z, d) - p.pitch, off = Math.hypot(side, up * 0.7);
      if (off < least && this.sim.clear(eye.x, eye.y, eye.z, q.x, q.y, mid)) { least = off; best = [id, q]; }
    }
    return best;
  }
  private make(kind: Thing["kind"], owner: string, at: { x: number; y: number; z: number }, more: Partial<Thing>, extra: Partial<Extra> = {}): Thing {
    const t = new Thing(), key = `t${this.nextId++}`;
    Object.assign(t, { kind, owner, x: at.x, y: at.y, z: at.z, ...more });
    this.s.things.set(key, t);
    this.extra.set(key, { vx: 0, vy: 0, path: [], look: 0, hp: 0, trail: 0, safe: 0, hit: new Map(), giver: owner, ...extra });
    return t;
  }

  private spring(_id: string, p: Player): boolean { p.spring = this.A.springTime; return true; }
  private mirror(_id: string, p: Player): boolean { p.mirror = this.A.mirrorTime; return true; }
  private barrel(_id: string, p: Player): boolean { if (this.sim.rewards.carries(_id)) return false; p.barrel = this.A.barrelTime; return true; }
  private blower(_id: string, p: Player): boolean { p.blow = this.A.blowTime; return true; }

  private swap(id: string, p: Player): string | false {
    const to = this.target(p, this.A.swapRange), R = this.sim.rewards;
    // A flag has to be carried.
    if (!to || R.carries(id) || R.carries(to[0])) return false;
    const q = to[1], here = { x: p.x, y: p.y, z: p.z, air: p.air }, still = { vx: 0, vy: 0, vz: 0, mx: 0, my: 0, dashT: 0, slide: 0, hookT: 0, lean: 0 };
    Object.assign(p, { x: q.x, y: q.y, z: q.z, air: q.air }, still);
    Object.assign(q, here, still);
    return to[0];
  }
  private hook(_id: string, p: Player): boolean {
    const eye = eyeOf(p), far = this.A.hookRange, flat = Math.cos(p.pitch) * far, d = [Math.cos(p.aim) * flat, Math.sin(p.aim) * flat, Math.sin(p.pitch) * far] as const, hit = castRay(this.sim.solids(), eye.x, eye.y, eye.z, ...d);
    if (!hit?.solid || hit.t * far < 2) return false;
    Object.assign(p, { hookX: eye.x + d[0] * hit.t, hookY: eye.y + d[1] * hit.t, hookZ: Math.max(0, eye.z + d[2] * hit.t - 0.6), hookT: (hit.t * far) / this.A.hookSpeed + 0.35, dashT: 0, slide: 0 });
    return true;
  }
  /** Room for something round in front of somebody, or right where they stand. */
  private front(p: Player, r: number): { x: number; y: number; z: number } {
    const f = this.sim.field, near = this.sim.solids();
    for (const ahead of [AHEAD, 0.8]) {
      const x = p.x + Math.cos(p.aim) * ahead, y = p.y + Math.sin(p.aim) * ahead;
      if (Math.abs(x) < f.hx - r && Math.abs(y) < f.hy - r && !near.some((s) => s.z1 > p.z + 0.4 && s.z0 < p.z + r * 2 && pushOut(s, x, y, r))) return { x, y, z: floorAt(near, x, y, p.z, 0.2, 0.4) };
    }
    return { x: p.x, y: p.y, z: p.z };
  }
  private duck(id: string, p: Player): boolean { this.make("duck", id, this.front(p, DUCK_R), { r: DUCK_R, aim: p.aim, left: this.A.duckTime }, { hp: this.A.duckHealth }); return true; }
  private boulder(id: string, p: Player): boolean {
    const v = this.A.boulderSpeed, r = this.A.boulderSize;
    this.make("boulder", id, this.front(p, r * 0.8), { r, aim: p.aim, left: this.A.boulderTime }, { vx: Math.cos(p.aim) * v, vy: Math.sin(p.aim) * v, safe: 0.9 });
    return true;
  }
  private bubble(id: string, p: Player): boolean { this.make("bubble", id, p, { r: this.A.bubbleSize, left: this.A.bubbleTime }); return true; }
  private soap(id: string, p: Player): boolean {
    const eye = eyeOf(p), at = this.sim.lookingAt(id, p, 40), d = Math.hypot(at.x - eye.x, at.y - eye.y), k = Math.min(1, this.A.soapRange / Math.max(0.1, d)), f = this.sim.field;
    const x = Math.max(-f.hx + 1, Math.min(f.hx - 1, eye.x + (at.x - eye.x) * k)), y = Math.max(-f.hy + 1, Math.min(f.hy - 1, eye.y + (at.y - eye.y) * k));
    this.make("soap", id, { x, y, z: floorAt(this.sim.solids(), x, y, p.z + 1, 0.1, 0.4) }, { r: this.A.soapSize, left: this.A.soapTime });
    return true;
  }
  private potato(id: string, p: Player): string | false {
    const to = this.target(p, this.A.potatoRange);
    if (!to || [...this.s.things.values()].some((t) => t.kind === "potato" && t.on === to[0])) return false;
    this.make("potato", id, to[1], { r: 0.3, on: to[0], left: this.A.potatoTime }, { safe: 1 });
    return to[0];
  }
  private face(_id: string, p: Player): boolean {
    const eye = eyeOf(p); let n = 0;
    for (const q of this.s.players.values()) {
      if (!q.alive || !this.foe(p, q) || q.shield > 0) continue;
      const e = eyeOf(q), d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d > this.A.faceRange || Math.cos(Math.atan2(p.y - q.y, p.x - q.x) - q.aim) < 0.55 || !this.sim.clear(e.x, e.y, e.z, eye.x, eye.y, eye.z)) continue;
      q.blind = this.A.faceTime; n++;
    }
    // Nobody saw it, so you keep it for a better moment.
    return n > 0;
  }

  // ---------------------------------------------------------------- while it goes on

  tick(dt: number): void {
    if (!this.on) { if (this.s.loot.size || this.s.things.size || this.spots.length) this.clear(); return; }
    if (this.s.phase !== "playing") { if (this.s.things.size) { this.s.things.clear(); this.extra.clear(); } return; }
    for (const p of this.s.players.values()) {
      if (p.mirror > 0) p.mirror = Math.max(0, p.mirror - dt);
      if (p.barrel > 0) p.barrel = p.dashT > 0 ? 0 : Math.max(0, p.barrel - dt);
      if (p.blind > 0) p.blind = Math.max(0, p.blind - dt);
      if (p.blow > 0) { p.blow = p.alive ? Math.max(0, p.blow - dt) : 0; this.wind(p); }
    }
    this.stepLoot(dt);
    for (const [key, t] of [...this.s.things]) {
      const e = this.extra.get(key);
      if (!e || !this.s.players.get(t.owner)?.inGame) { this.remove(key); continue; }
      t.left -= dt;
      if (e.safe > 0) e.safe -= dt;
      if (t.kind === "duck") this.stepDuck(key, t, e, dt);
      else if (t.kind === "boulder") this.stepBoulder(key, t, e, dt);
      else if (t.kind === "potato") this.stepPotato(key, t, e);
      else if (t.left <= 0) this.remove(key);
    }
  }
  private remove(key: string): void { this.s.things.delete(key); this.extra.delete(key); }
  private burst(key: string, t: Thing, weapon: string, z: number): void {
    const w = this.sim.content.weapons[weapon];
    this.remove(key);
    if (w) this.sim.explode(t.x, t.y, z, weapon, w, t.owner);
  }

  /** In front of a leaf blower, and nothing in between. */
  private blown(p: Player, x: number, y: number, z: number): boolean {
    const eye = eyeOf(p), dx = x - eye.x, dy = y - eye.y, d = Math.hypot(dx, dy);
    return d < this.A.blowRange && (d < 0.6 || Math.cos(Math.atan2(dy, dx) - p.aim) > 0.8) && Math.abs(z - eye.z) < 3 && this.sim.clear(eye.x, eye.y, eye.z, x, y, z);
  }
  private wind(p: Player): void {
    const id = [...this.s.players].find(([, q]) => q === p)![0], c = Math.cos(p.aim), n = Math.sin(p.aim), force = this.A.blowForce;
    for (const q of this.s.players.values()) {
      if (!q.alive || q.ride || !this.foe(p, q) || q.shield > 0 || !this.blown(p, q.x, q.y, q.z + 0.9)) continue;
      const now = q.vx * c + q.vy * n;
      if (now < force) { q.vx += c * (force - now); q.vy += n * (force - now); }
      // Just off the ground, so that nobody can hold on.
      if (q.air === 0) { q.vz = 3; q.air = 0.1; }
    }
    this.sim.blowShots(id, (x, y, z) => this.blown(p, x, y, z), c * 18, n * 18);
    for (const [key, t] of this.s.things) {
      const e = this.extra.get(key);
      if (!e || (t.kind !== "duck" && t.kind !== "boulder") || !this.blown(p, t.x, t.y, t.z + t.r)) continue;
      if (t.kind === "boulder") { e.vx = c * this.A.boulderSpeed * 1.2; e.vy = n * this.A.boulderSpeed * 1.2; t.aim = p.aim; e.safe = 0.9; } else { e.vx = c * 11; e.vy = n * 11; }
      // Now it is yours.
      t.owner = id;
    }
  }

  private stepDuck(key: string, t: Thing, e: Extra, dt: number): void {
    const { sim } = this, f = sim.field, owner = this.s.players.get(t.owner)!, solids = sim.solids();
    let to: Player | null = null, d = Infinity;
    for (const q of this.s.players.values()) if (q.alive && q.inGame && this.foe(owner, q) && q.shield <= 0) { const far = Math.hypot(q.x - t.x, q.y - t.y) + Math.abs(q.z - t.z) * 2; if (far < d) { d = far; to = q; } }
    if (t.left <= 0 || (to && Math.hypot(to.x - t.x, to.y - t.y) < 1 && Math.abs(to.z - t.z) < 1.3)) return this.burst(key, t, "duck", t.z + 0.4);
    let mx = e.vx, my = e.vy;
    const slow = Math.exp(-4 * dt); e.vx *= slow; e.vy *= slow;
    if (to && Math.hypot(e.vx, e.vy) < 2) {
      if ((e.look -= dt) <= 0) { e.look = 0.5; e.path = findPath(f, nodeAt(f, t.x, t.y, t.z), nodeAt(f, to.x, to.y, to.z))?.map((l) => l.to) ?? []; }
      while (e.path.length && Math.hypot(nodeSpot(f, e.path[0]).x - t.x, nodeSpot(f, e.path[0]).y - t.y) < 0.4) e.path.shift();
      const next = e.path.length ? nodeSpot(f, e.path[0]) : to, x = next.x - t.x, y = next.y - t.y, l = Math.hypot(x, y) || 1;
      mx += (x / l) * this.A.duckSpeed; my += (y / l) * this.A.duckSpeed;
      t.aim = Math.atan2(y, x);
    }
    t.x = Math.max(-f.hx + 0.4, Math.min(f.hx - 0.4, t.x + mx * dt)); t.y = Math.max(-f.hy + 0.4, Math.min(f.hy - 0.4, t.y + my * dt));
    // It flaps up one level, like a player who jumps, and is stopped by the rest.
    const step = e.path.length ? 2.1 : 0.4;
    for (const s of solids) { if (s.kind === "ramp" || s.z1 <= t.z + step || s.z0 >= t.z + 0.7) continue; const hit = pushOut(s, t.x, t.y, DUCK_R); if (hit) { t.x += hit.nx * hit.depth; t.y += hit.ny * hit.depth; } }
    const floor = floorAt(solids, t.x, t.y, t.z, 0.2, step);
    t.z = floor > t.z ? Math.min(floor, t.z + 8 * dt) : Math.max(floor, t.z - 10 * dt);
  }

  private stepBoulder(key: string, t: Thing, e: Extra, dt: number): void {
    const { sim } = this, f = sim.field, solids = sim.solids();
    if (t.left <= 0) return this.burst(key, t, "boulder", t.z + t.r);
    t.x += e.vx * dt; t.y += e.vy * dt;
    const bounce = (nx: number, ny: number, depth: number) => { t.x += nx * depth; t.y += ny * depth; const v = e.vx * nx + e.vy * ny; if (v < 0) { e.vx -= 2 * v * nx; e.vy -= 2 * v * ny; sim.emit({ k: "bounce", x: t.x, y: t.y, z: t.z + t.r }); } };
    if (Math.abs(t.x) > f.hx - t.r) bounce(-Math.sign(t.x), 0, Math.abs(t.x) - f.hx + t.r);
    if (Math.abs(t.y) > f.hy - t.r) bounce(0, -Math.sign(t.y), Math.abs(t.y) - f.hy + t.r);
    for (const s of solids) {
      if (s.kind === "ramp" || s.z1 <= t.z + 0.45 || s.z0 >= t.z + t.r * 1.8) continue;
      const hit = pushOut(s, t.x, t.y, t.r * 0.85);
      if (!hit) continue;
      // What players put down is no match for it.
      if (s.id) { sim.breakBunker(s.id); sim.rewards.breakTurret(s.id); } else bounce(hit.nx, hit.ny, hit.depth);
    }
    const floor = floorAt(solids, t.x, t.y, t.z, 0.3, 0.6);
    t.z = floor > t.z ? floor : Math.max(floor, t.z - 9 * dt);
    t.aim = Math.atan2(e.vy, e.vx);
    if ((e.trail -= dt) <= 0) { e.trail = 0.12; if (t.z - floor < 0.1) sim.emit({ k: "splat", x: t.x, y: t.y, z: floor, nx: 0, ny: 0, nz: 1, by: t.owner, s: 3 }); }
    const owner = this.s.players.get(t.owner)!;
    for (const [id, p] of this.s.players) {
      if (!p.alive || (id === t.owner ? e.safe > 0 : !this.foe(owner, p)) || (e.hit.get(id) ?? -9) > sim.time - 0.7) continue;
      if (Math.hypot(p.x - t.x, p.y - t.y) > t.r + sim.rules.playerRadius || p.z > t.z + t.r * 1.8 || p.z + tallness(p) < t.z) continue;
      e.hit.set(id, sim.time);
      sim.hurt(id, e.vx, e.vy, 3, sim.content.weapons.boulder?.damage ?? 0, t.owner, "boulder");
    }
  }

  private stepPotato(key: string, t: Thing, e: Extra): void {
    const p = this.s.players.get(t.on);
    if (!p?.alive || !p.inGame) return this.remove(key);
    Object.assign(t, { x: p.x, y: p.y, z: p.z });
    if (t.left <= 0) {
      this.remove(key);
      // Whoever holds it is out. Whoever stands close gets some too.
      this.sim.hurt(t.on, Math.cos(p.aim), Math.sin(p.aim), 0, 9999, t.owner, "potato");
      const w = this.sim.content.weapons.potato;
      if (w) this.sim.explode(p.x, p.y, p.z + 0.9, "potato", w, t.owner);
      return;
    }
    if (e.safe > 0) return;
    for (const [id, q] of this.s.players) {
      if (q === p || !q.alive || !q.inGame || q.shield > 0 || q.ride || !this.foe(p, q) || Math.hypot(q.x - p.x, q.y - p.y) > this.A.potatoReach || Math.abs(q.z - p.z) > 1.4) continue;
      // Whoever passed it on last gets the splat.
      t.owner = t.on; t.on = id; e.safe = this.A.potatoWait;
      this.sim.emit({ k: "passed", id, by: t.owner, x: q.x, y: q.y, z: q.z });
      return;
    }
  }

  // ---------------------------------------------------------------- what the rest of the rules asks

  private inside(t: Thing, x: number, y: number, z: number): boolean { return Math.hypot(x - t.x, y - t.y, z - t.z) < t.r; }
  /** Is one of these in a bubble that the other is not in? Then nothing gets from one to the other. */
  apart(ax: number, ay: number, az: number, bx: number, by: number, bz: number): boolean {
    for (const t of this.s.things.values()) if (t.kind === "bubble" && this.inside(t, ax, ay, az) !== this.inside(t, bx, by, bz)) return true;
    return false;
  }
  /** The skin of a bubble, a duck or a big paintball on a line, before `before`. */
  onLine(o: { x: number; y: number; z: number }, dx: number, dy: number, dz: number, before: number, by: string): { key: string; t: number } | null {
    let best: { key: string; t: number } | null = null;
    const from = this.s.players.get(by);
    for (const [key, t] of this.s.things) {
      if (t.kind !== "bubble" && t.kind !== "duck") continue;
      const owner = this.s.players.get(t.owner);
      if (t.kind === "duck" && (t.owner === by || (from && owner && !this.foe(from, owner)))) continue;
      const r = t.kind === "duck" ? 0.5 : t.r, px = o.x - t.x, py = o.y - t.y, pz = o.z - t.z - (t.kind === "duck" ? 0.35 : 0), a = dx * dx + dy * dy + dz * dz, b = px * dx + py * dy + pz * dz, c = px * px + py * py + pz * pz - r * r, D = b * b - a * c;
      if (D <= 0 || a < 1e-12) continue;
      const q = Math.sqrt(D), at = c > 0 ? (-b - q) / a : (-b + q) / a;
      if (at >= 0 && at <= 1 && at < (best?.t ?? before)) best = { key, t: at };
    }
    return best;
  }
  /** Paint landed on one of those. */
  shot(key: string, damage: number, by: string, at: { x: number; y: number; z: number }): void {
    const t = this.s.things.get(key), e = this.extra.get(key);
    if (!t || !e) return;
    this.sim.emit({ k: "plop", x: at.x, y: at.y, z: at.z, by });
    if (t.kind === "duck" && (e.hp -= damage) <= 0) this.burst(key, t, "duck", t.z + 0.4);
  }

  /** Something to aim an ability at, or to run from, for a bot. */
  carrying(id: string): Thing | undefined { for (const t of this.s.things.values()) if (t.kind === "potato" && t.on === id) return t; return undefined; }
}

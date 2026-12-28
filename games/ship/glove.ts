import { moveRoom, whyStay } from "./build.ts";
import { ceiling, isFree, keep, parted, reach, roomAt, type Deck } from "./deck.ts";
import { C } from "./parts.ts";
import { EYE, R, TALL, cross, dot, plus, unit, type Vec } from "./move.ts";
import { placeAt } from "./home.ts";
import { heightOf } from "./places.ts";
import type { Fx, Player, Ship, ShipState } from "./schema.ts";
import type { Entry } from "./spec.ts";

// The giant glove grabs what lies loose and whoever stands around, and throws it. The browser uses `pick` too, to show what you would grab.

type Walker = Pick<Player, "x" | "y" | "z" | "on" | "fx" | "fy" | "fz">;
/** Something the glove could take. */
export interface Prey { id: string; who: boolean; name: string }
/** How far in front of you it hangs. */
export const HANG = 1.95;
/** Seconds in which the spring pulls somebody in. */
const REEL = 0.22;
/** So many jumps get you loose. */
export const WRIGGLE = 3;

/** Which way is up, where aim 0 points to and what is to the side of that. On a ship and on a planet. */
export function frameOf(p: Walker): { up: Vec; ahead: Vec; side: Vec } {
  if (!p.on) return { up: [0, 0, 1], ahead: [1, 0, 0], side: [0, 1, 0] };
  const up = unit([p.x, p.y, p.z]), f: Vec = [p.fx, p.fy, p.fz], ahead = unit(plus(f, up, -dot(f, up)));
  return { up, ahead, side: cross(up, ahead) };
}
/** Where somebody looks. */
export function seeOf(p: Walker, aim: number, pitch: number): Vec {
  const { up, ahead, side } = frameOf(p), c = Math.cos(pitch);
  return plus(plus(plus([0, 0, 0], ahead, Math.cos(aim) * c), side, Math.sin(aim) * c), up, Math.sin(pitch));
}
const lift = (p: Walker, h: number): Vec => plus([p.x, p.y, p.z], frameOf(p).up, h);
/** Is there no wall in between? */
function clear(d: Deck, a: Vec, b: Vec): boolean {
  if (parted(d, a[0] - d.ox, a[1], b[0] - d.ox, b[1])) return false;
  const n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 0.25);
  for (let i = 1; i < n; i++) if (!roomAt(d, a[0] - d.ox + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n)) return false;
  return true;
}
/** What the glove of somebody takes when they use it now: whatever is closest to where they look. `slack` is for what moved in the meantime. */
export function pick(state: ShipState, me: string, at: Walker & { aim: number; pitch: number }, d: Deck | null, far: number, slack = 0, only?: string): Prey | null {
  const self = state.players.get(me)!, ship = state.ships.get(self.ship), eye = lift(at, EYE), see = seeOf(at, at.aim, at.pitch);
  let best: Prey | null = null, score = 1e9;
  const test = (to: Vec, prey: Prey) => {
    if (only !== undefined && prey.id !== only) return;
    const v = plus(to, eye, -1), l = Math.hypot(...v), along = dot(v, see), off = Math.hypot(...plus(v, see, -along)), s = off + l * 0.12;
    if (along < -0.2 || l > far + slack || off > 0.85 + slack || s >= score || (d && !at.on && !clear(d, eye, to))) return;
    score = s; best = prey;
  };
  for (const [id, q] of state.players) if (id !== me && q.alive && q.on === at.on && (at.on || q.ship === self.ship)) test(lift(q, 0.8), { id, who: true, name: q.name });
  if (!at.on && ship && d) for (const [id, t] of ship.things) if (!t.by) test([t.x + d.ox, t.y, t.z], { id, who: false, name: t.kind });
  return best;
}

export interface GloveHost {
  readonly state: ShipState; readonly rules: Entry<"glove">;
  deck(ship: string): Deck | null; ship(id: string): Ship | undefined;
  say(id: string, text: string): void; emit(fx: Fx): void;
  /** Loose things: into somebody's hands, and out of them again. */
  take(id: string, p: Player, thing: string): void; drop(p: Player, speed?: number): void;
  /** Puts somebody on the closest free place. */
  settle(p: Player, d: Deck): void;
}
interface Hand { wait: number; /** Seconds until whoever it took is all the way in. */ reel: number; left: number; rest: number; jumps: number; pressed: boolean; hit: Set<string> }

export class Glove {
  private hands = new Map<string, Hand>();
  private host: GloveHost;
  constructor(host: GloveHost) { this.host = host; }
  private hand(id: string): Hand {
    let h = this.hands.get(id);
    if (!h) this.hands.set(id, (h = { wait: 0, reel: 0, left: 0, rest: 0, jumps: 0, pressed: false, hit: new Set() }));
    return h;
  }
  forget(id: string): void { this.free(id); this.hands.delete(id); }

  /** Grabs, or throws what it has. `want` is what somebody saw in front of them. */
  use(id: string, want: unknown): boolean {
    const { state, rules: S } = this.host, p = state.players.get(id)!, h = this.hand(id);
    if (p.grip || p.holds) return this.throw(id);
    if (p.seat || p.tumble || h.wait > 0) return false;
    h.wait = S.wait;
    const prey = typeof want === "string" ? pick(state, id, p, this.host.deck(p.ship), S.reach, 1, want) : null, no = (text: string) => { this.host.say(id, text); return false; };
    if (!prey) { this.host.emit({ k: "glove", id, to: "" }); return true; }
    if (!prey.who) this.host.take(id, p, prey.id);
    else {
      const q = state.players.get(prey.id)!;
      if (p.calm) return no("You are left alone, so you leave others alone too. The menu has the switch.");
      if (q.calm) return no(`${q.name} is busy, or wants to be left alone.`);
      if (q.seat) return no(`${q.name} is sitting down.`);
      if (q.held) return no("Somebody else has them already.");
      if (q.tumble || this.hand(prey.id).rest > 0) return no(`${q.name} has only just landed.`);
      if (state.show.step) return no("Not while the crates are open.");
      this.free(prey.id);
      if (q.holds) this.host.drop(q);
      Object.assign(q, { held: id, dance: false, ground: false });
      p.grip = prey.id;
      h.left = S.hold;
      h.reel = REEL;
      Object.assign(this.hand(prey.id), { jumps: 0, pressed: true });
      Object.assign(q, { vx: 0, vy: 0, vz: 0 });
    }
    p.glove = true;
    this.host.emit({ k: "glove", id, to: prey.id });
    return true;
  }
  throw(id: string): boolean {
    const { state, rules: S } = this.host, p = state.players.get(id)!, q = state.players.get(p.grip);
    this.hand(id).wait = S.wait;
    if (!q) { if (!p.holds) return false; this.host.drop(p, S.things); this.host.emit({ k: "throw", id }); return true; }
    this.let(p, q);
    this.fly(q, plus(plus([0, 0, 0], seeOf(p, p.aim, p.pitch), S.people), frameOf(p).up, 2.6));
    this.host.emit({ k: "hurled", id: this.idOf(q), by: id });
    return true;
  }
  private idOf(q: Player): string { for (const [id, p] of this.host.state.players) if (p === q) return id; return ""; }
  private let(p: Player, q: Player): void {
    p.grip = ""; p.glove = false; q.held = "";
    const h = this.hand(this.idOf(q));
    h.rest = this.host.rules.rest;
    h.hit.clear();
  }
  /** Sends somebody through the air. They bounce, and stand up where they come to rest. */
  private fly(q: Player, v: Vec): void {
    const { up, ahead, side } = frameOf(q);
    Object.assign(q, { vx: Math.fround(dot(v, ahead)), vy: Math.fround(dot(v, side)), vz: Math.fround(dot(v, up)), tumble: true, ground: false });
  }
  /** Lets go of whoever this person holds, and gets them out of the glove of somebody else. */
  free(id: string): void {
    const { players } = this.host.state, p = players.get(id), q = p && players.get(p.grip), by = p && players.get(p.held);
    if (p && q) { this.let(p, q); this.fly(q, [0, 0, 0]); }
    if (p && by) { this.let(by, p); this.fly(p, [0, 0, 0]); }
    if (p) p.grip = p.held = "";
  }
  /** Somebody in a glove kicks to get out. */
  jump(id: string, on: boolean): void {
    const h = this.hand(id), p = this.host.state.players.get(id)!, by = p.held;
    if (on && !h.pressed && ++h.jumps >= WRIGGLE) {
      this.free(id);
      this.fly(p, plus([0, 0, 0], frameOf(p).up, 3.4));
      this.hand(by).wait = 1.5;
      this.host.say(by, `${p.name} wriggles out of your glove.`);
      this.host.emit({ k: "loose", id });
    }
    h.pressed = on;
  }
  /** Keeps somebody in front of the glove. */
  private carry(p: Player, q: Player, dt: number): void {
    const see = seeOf(p, p.aim, p.pitch), { up } = frameOf(p);
    let to: Vec;
    if (p.on) {
      const v = plus(plus([p.x, p.y, p.z], see, HANG), up, 0.7), u = unit(v), l = Math.max(Math.hypot(...v), heightOf(placeAt(this.host.state, p.on)!, ...u) + 0.2);
      to = [u[0] * l, u[1] * l, u[2] * l];
    } else {
      const d = this.host.deck(p.ship)!, flat = Math.max(0.35, Math.cos(p.pitch));
      let x = p.x - d.ox, y = p.y;
      // Never through a wall, also not with your nose against it.
      for (let l = HANG; l > 0.1; l -= 0.2) {
        const a = p.x - d.ox + Math.cos(p.aim) * flat * l, b = p.y + Math.sin(p.aim) * flat * l;
        if (!roomAt(d, a, b)) continue;
        [x, y] = keep(d, a, b, R);
        break;
      }
      to = [x + d.ox, y, Math.max(0.05, Math.min(ceiling(d, x, y) - TALL, p.z + 0.45 + Math.sin(p.pitch) * HANG))];
    }
    const h = this.hand(q.held), k = h.reel > dt ? dt / h.reel : 1;
    h.reel -= dt;
    to = plus([q.x, q.y, q.z], plus(to, [q.x, q.y, q.z], -1), k);
    Object.assign(q, { x: Math.fround(to[0]), y: Math.fround(to[1]), z: Math.fround(to[2]), vx: 0, vy: 0, vz: 0, ground: false });
  }
  /** After a throw you can always walk away from where you are. */
  landed(p: Player): void {
    const d = p.on ? null : this.host.deck(p.ship);
    if (d && !wayOut(d, p)) this.host.settle(p, d);
  }
  tick(dt: number): void {
    const { players } = this.host.state;
    for (const [id, h] of this.hands) { h.wait = Math.max(0, h.wait - dt); h.rest = Math.max(0, h.rest - dt); if (!players.has(id)) this.hands.delete(id); }
    for (const [id, p] of players) {
      if (p.glove && !p.grip && !p.holds) p.glove = false;
      const q = players.get(p.grip);
      if (q) { if (!p.alive || !q.alive || q.held !== id || q.on !== p.on || (!p.on && q.ship !== p.ship) || (this.hand(id).left -= dt) <= 0) this.free(id); else this.carry(p, q, dt); }
      else if (p.grip) p.grip = "";
      if (p.held && !players.has(p.held)) p.held = "";
      if (p.tumble && !p.on && Math.hypot(p.vx, p.vy) > 3) this.bowl(id, p);
    }
  }
  /** Whoever flies into somebody knocks them aside. */
  private bowl(id: string, p: Player): void {
    const { hit } = this.hand(id);
    for (const [k, q] of this.host.state.players) {
      if (k === id || hit.has(k) || !q.alive || q.on || q.ship !== p.ship || q.seat || q.held || q.tumble || q.calm || Math.hypot(q.x - p.x, q.y - p.y) > 0.7 || Math.abs(q.z - p.z) > 1.3) continue;
      hit.add(k);
      Object.assign(q, { vx: Math.fround(p.vx * 0.7), vy: Math.fround(p.vy * 0.7), vz: 2.6, ground: false });
      p.vx = Math.fround(p.vx * 0.6); p.vy = Math.fround(p.vy * 0.6);
      this.host.emit({ k: "bonk", id: k });
    }
  }
}
/** Can somebody walk from here to every room? Standing on top of something is fine, because you can step off. */
export function wayOut(d: Deck, p: { x: number; y: number; z: number }): boolean {
  const x = p.x - d.ox, rooms = [...d.rooms.values()].map(([, r]) => r);
  // Whoever stands on something can step off it. An inflatable that is still filling up is a little lower than it should be.
  const on = p.z > 0.28;
  return (on || isFree(d, x, p.y, R - 0.02)) && reach(rooms, d.blocks, [x, p.y], R, on ? 20 : 3).size === rooms.length;
}

// ---------------------------------------------------------------- the glove that takes a whole room

/** Seconds that a room hangs in the air, with people in it and without. */
export const LIFT = [3, 2.6] as const;
/** How high it goes, in metres. */
const TOP = 5.4;
const ease = (k: number): number => { const v = Math.max(0, Math.min(1, k)); return v * v * (3 - 2 * v); };
/** Where a room hangs after part `t` (0 to 1) of its trip: how far it is on its way, how high, and how much it swings. `grip` is how closed the glove is. */
export function hang(t: number): { way: number; up: number; swing: number; grip: number } {
  const up = ease((t - 0.18) / 0.27) * TOP * (1 - ease((t - 0.72) / 0.26)), air = Math.min(1, up / 1.5);
  return { way: ease((t - 0.38) / 0.4), up, swing: Math.sin(t * 20) * 0.1 * air, grip: ease(t / 0.18) };
}
export interface CraneHost {
  readonly state: ShipState;
  deck(ship: string): Deck | null; say(id: string, text: string): void; emit(fx: Fx): void;
  /** Changes a ship, or says why not. With `dry` it only tries. */
  change(id: string, change: (s: Ship) => string | null, dry?: boolean): boolean;
  /** The loose things on a ship. */
  things(id: string): Iterable<{ x: number; y: number }>;
}
/** Lifts a room out of a ship with everybody in it, and puts it down somewhere else. Until then the rules leave it where it is, so nothing goes wrong when somebody leaves halfway. */
export class Crane {
  private up = new Map<string, number>();
  private host: CraneHost;
  constructor(host: CraneHost) { this.host = host; }
  private inside(id: string, room: { x: number; y: number }): Player[] {
    const d = this.host.deck(id);
    return d ? [...this.host.state.players.values()].filter((p) => p.alive && !p.on && p.ship === id && Math.round((p.x - d.ox) / C) === room.x && Math.round(p.y / C) === room.y) : [];
  }
  start(id: string, o: { x?: unknown; y?: unknown; toX?: unknown; toY?: unknown }): boolean {
    const s = this.host.state.ships.get(id), [x, y, toX, toY] = [o.x, o.y, o.toX, o.toY].map(Number);
    if (!s || ![x, y, toX, toY].every(Number.isInteger)) return false;
    this.finish(id);
    const hit = [...s.rooms].find(([, r]) => r.x === x && r.y === y);
    if (!hit || (x === toX && y === toY) || !this.host.change(id, () => this.shift(s, hit[0], toX, toY), true)) return false;
    const room = s.rooms.get(hit[0])!, riders = this.inside(id, room), by = this.host.state.players.get(id)?.name ?? "Somebody";
    Object.assign(s, { lift: Number(hit[0]), liftX: toX, liftY: toY, liftS: Math.round(LIFT[riders.length ? 0 : 1] * 10) });
    this.up.set(id, s.liftS / 10);
    for (const [k, p] of this.host.state.players) if (riders.includes(p)) this.host.say(k, k === id ? "Hold on to something!" : `${by} moves this room. You are still in it.`);
    return true;
  }
  private shift(s: Ship, room: string, x: number, y: number): string {
    const r = s.rooms.get(room);
    if (!r) return "That room is gone.";
    const why = whyStay(s, r, x, y);
    if (!why) moveRoom(s, r, x, y);
    return why;
  }
  /** Is there a room in the air? Then it goes back to where it was. */
  stop(id: string): boolean {
    const s = this.host.state.ships.get(id);
    if (!this.up.delete(id) || !s) return false;
    Object.assign(s, { lift: 0, liftS: 0 });
    return true;
  }
  /** Puts it down right now. */
  finish(id: string): void {
    const s = this.host.state.ships.get(id), room = String(s?.lift), to = { x: s?.liftX ?? 0, y: s?.liftY ?? 0 }, r = s?.rooms.get(room);
    if (!this.stop(id) || !s || !r) return;
    const from = { x: r.x, y: r.y }, riders = this.inside(id, from), loose = [...this.host.things(id)].filter((t) => Math.round(t.x / C) === from.x && Math.round(t.y / C) === from.y), dx = (to.x - from.x) * C, dy = (to.y - from.y) * C;
    const go = (k: number) => { for (const t of [...riders, ...loose]) { t.x = Math.fround(t.x + dx * k); t.y = Math.fround(t.y + dy * k); } };
    // Everybody goes along first, because building looks for a place for whoever stands in nothing.
    go(1);
    if (!this.host.change(id, () => this.shift(s, room, to.x, to.y))) { go(-1); return; }
    for (const p of riders) if (!p.seat && !p.held) { p.vz = 3.4; p.ground = false; }
    this.host.emit({ k: "thump", ship: id, x: to.x, y: to.y });
  }
  tick(dt: number): void {
    for (const [id, left] of [...this.up]) {
      if (!this.host.state.ships.get(id)?.rooms.has(String(this.host.state.ships.get(id)!.lift))) { this.stop(id); this.up.delete(id); } else if (left <= dt) this.finish(id); else this.up.set(id, left - dt);
    }
  }
}

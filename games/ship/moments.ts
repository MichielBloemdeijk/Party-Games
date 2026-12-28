import { BAG_ART, artName, photoOf, FACES } from "./art.ts";
import { SIDES, roomAt, spots, type Deck } from "./deck.ts";
import { stepPlayer, type MoveWorld } from "./move.ts";
import { C } from "./parts.ts";
import { Player, type Fx, type Ship, type ShipState } from "./schema.ts";
import type { Rules } from "./spec.ts";

// Small things that happen in a ship by themselves, about once a minute, for everybody who is aboard: a parcel, a sheep on the run, tea, and a photo.
// Nobody loses anything by letting one go by. Whoever joins in gets a sticker that is not in their book yet.

export const MOMENTS = ["parcel", "sheep", "tea", "photo"] as const;
export type MomentKind = (typeof MOMENTS)[number];
/** How long each one waits for you, and how close you have to come. */
const LASTS: Record<MomentKind, number> = { parcel: 50, sheep: 45, tea: 28, photo: 32 }, CLOSE: Record<MomentKind, number> = { parcel: 0.95, sheep: 0.85, tea: 1.55, photo: 2.4 };
/** The first one comes soon after you are home, so that you know that they exist. */
const SOON = 0.45, POSE = 5, POUR = 2.5, SCARED = 2.8;

export interface MomentHost {
  readonly state: ShipState; readonly rng: () => number; readonly rules: Rules;
  deck(id: string): Deck | null; say(id: string, text: string): void; emit(fx: Fx): void;
  has(id: string, art: number): boolean; made(id: string, art: number): boolean;
  /** Hangs a picture on this wall. */
  /** People caught one. */
  star(): void; readonly party: boolean;
  hang(ship: string, art: number, room: number, dx: number, dy: number, side: number): void;
}
interface Run { wait: number; bag: MomentKind[]; left: number; held: number; sheep: Player | null; way: number; turn: number; stuck: number }

export class Moments {
  private runs = new Map<string, Run>();
  private host: MomentHost;
  constructor(host: MomentHost) { this.host = host; }

  tick(dt: number): void {
    const { state, rules } = this.host;
    for (const [id, ship] of state.ships) {
      const crew = [...state.players].filter(([, p]) => p.alive && p.ship === id && !p.on), people = crew.filter(([, p]) => !p.bot);
      let r = this.runs.get(id);
      if (!people.length || rules.moments <= 0) { if (ship.fun.k) this.end(ship); if (r) this.runs.delete(id); continue; }
      if (!r) this.runs.set(id, (r = { wait: rules.moments * SOON, bag: [], left: 0, held: 0, sheep: null, way: 0, turn: 0, stuck: 0 }));
      if (!ship.fun.k) { if (!ship.lift && !this.host.party && (r.wait -= dt) <= 0) this.start(id, ship, r, people.map(([, p]) => p)); continue; }
      this.run(id, ship, r, crew, dt);
    }
    for (const id of this.runs.keys()) if (!state.ships.has(id)) this.runs.delete(id);
  }
  /** Starts one of them now. Without a kind it is the next one out of the bag, so that all four come by. */
  start(id: string, ship: Ship, r = this.runs.get(id)!, people: Player[] = [], kind?: MomentKind): boolean {
    const d = this.host.deck(id), rng = this.host.rng;
    r.wait = this.host.rules.moments;
    if (!d) return false;
    if (!r.bag.length) { r.bag = [...MOMENTS]; for (let i = r.bag.length - 1; i > 0; i--) { const j = Math.floor(rng() * (i + 1)); [r.bag[i], r.bag[j]] = [r.bag[j], r.bag[i]]; } }
    const k = kind ?? r.bag.pop()!, far = ([x, y]: [number, number]) => Math.min(9, ...people.map((p) => Math.hypot(p.x - d.ox - x, p.y - y))), free = spots(d, k === "tea" ? 0.62 : 0.45), all = free.length ? free : spots(d);
    if (!all.length) return false;
    // Not on top of anybody, and not at the other end of the ship.
    const best = all.filter((s) => far(s) > 1.8 && far(s) < 6.5), [x, y] = (best.length ? best : all)[Math.floor(rng() * (best.length || all.length))], room = roomAt(d, x, y)?.[1];
    // A camera and a tea table look to the middle of their room.
    Object.assign(ship.fun, { k, x: Math.fround(x), y: Math.fround(y), a: Math.fround(room ? Math.atan2(room.y * C - y, room.x * C - x) : 0), left: LASTS[k], n: 0 });
    Object.assign(r, { left: LASTS[k], held: 0, stuck: 0, way: rng() * 6.28, turn: 0, sheep: null });
    if (k === "sheep") r.sheep = Object.assign(new Player(), { alive: true, ship: id, x: Math.fround(x + d.ox), y: Math.fround(y), ground: true });
    return true;
  }
  /** The camera comes to every ship with people in it, and whatever was going on there stops. */
  camera(): void { for (const [id, ship] of this.host.state.ships) { const people = [...this.host.state.players.values()].filter((p) => p.alive && p.ship === id && !p.on && !p.bot), r = this.runs.get(id); if (people.length && r && !ship.lift) this.start(id, ship, r, people, "photo"); } }
  private end(ship: Ship): void { ship.fun.k = ""; }

  private run(id: string, ship: Ship, r: Run, crew: [string, Player][], dt: number): void {
    const fun = ship.fun, k = fun.k as MomentKind, d = this.host.deck(id), people = crew.filter(([, p]) => !p.bot);
    r.left -= dt;
    fun.left = Math.max(0, Math.ceil(r.left));
    if (!d) return this.end(ship);
    if (r.sheep) this.flee(r, d, crew.map(([, p]) => p), fun, dt);
    const close = crew.filter(([, p]) => !p.tumble && !p.held && p.z < 1 && Math.hypot(p.x - d.ox - fun.x, p.y - fun.y) < CLOSE[k]), mine = close.filter(([, p]) => !p.bot);
    const n = Math.min(12, close.length);
    if (fun.n !== n) fun.n = n;
    if (k === "parcel" || k === "sheep") {
      if (mine.length) { this.done(id, ship, k, mine.slice(0, 1), close[0][1].name); return; }
      if (r.left <= 0) this.gone(id, ship, k);
      return;
    }
    // Tea waits until everybody is there. The camera counts down from the moment that somebody stands in front of it.
    if (k === "photo" && mine.length && r.left > POSE) { r.left = POSE; fun.left = POSE; }
    if (k === "photo" && !mine.length && r.left <= POSE && r.held) { r.left = POSE + 6; r.held = 0; }
    if (mine.length) r.held += dt; else if (k === "tea") r.held = 0;
    if (k === "tea" && r.held > POUR && mine.length === people.length) r.left = 0;
    if (r.left > 0) return;
    if (mine.length) this.done(id, ship, k, mine, "", close); else this.gone(id, ship, k);
  }
  private gone(id: string, ship: Ship, k: MomentKind): void { this.host.emit({ k: "moment", ship: id, what: k, does: "gone", x: ship.fun.x, y: ship.fun.y, who: "" }); this.end(ship); }

  /** It worked: a sticker for everybody who was in it. */
  private done(id: string, ship: Ship, k: MomentKind, who: [string, Player][], name: string, all = who): void {
    const { rng } = this.host, fun = ship.fun;
    if (k === "photo") this.photo(id, ship, all.map(([, p]) => p));
    this.host.star();
    this.host.emit({ k: "moment", ship: id, what: k, does: "done", x: fun.x, y: fun.y, who: all.map(([p]) => p).join() });
    for (const [p] of who) {
      const left = BAG_ART.filter((a) => !this.host.has(p, a)), art = left[Math.floor(rng() * left.length)];
      const start = k === "parcel" ? "In the parcel" : k === "sheep" ? "Caught! In its wool" : k === "tea" ? (who.length > 1 ? `Tea for ${who.length}. With it` : "A nice cup of tea. With it") : "Click! With it";
      if (art && this.host.made(p, art)) this.host.say(p, `${start}: a new sticker, ${artName(art).toLowerCase()}. ${BAG_ART.length - left.length + 1} of ${BAG_ART.length}.`);
      else this.host.say(p, k === "photo" ? "Click! The photo hangs on the wall." : k === "tea" ? "A nice cup of tea." : "Your sticker book is full. Well done!");
    }
    if (k === "sheep" || k === "parcel") for (const [p, q] of this.host.state.players) if (q.ship === id && !q.bot && !who.some(([w]) => w === p)) this.host.say(p, k === "sheep" ? `${name} caught the sheep!` : `${name} opened the parcel.`);
    this.end(ship);
  }
  /** Everybody who stood in front of it, next to each other on the closest wall. */
  private photo(id: string, ship: Ship, who: Player[]): void {
    const fun = ship.fun, rooms = [...ship.rooms], here = rooms.sort((a, b) => Math.hypot(a[1].x * C - fun.x, a[1].y * C - fun.y) - Math.hypot(b[1].x * C - fun.x, b[1].y * C - fun.y));
    for (const [key, r] of here) {
      const wall = SIDES.filter(([dx, dy]) => !rooms.some(([, q]) => q.x === r.x + dx && q.y === r.y + dy)).sort((a, b) => b[0] * Math.cos(fun.a) + b[1] * Math.sin(fun.a) - a[0] * Math.cos(fun.a) - a[1] * Math.sin(fun.a))[0];
      if (!wall) continue;
      who.slice(0, 4).forEach((p, i) => this.host.hang(id, photoOf(p.paint ? p.paint - 1 : p.color, Math.floor(this.host.rng() * FACES)), Number(key), wall[0], wall[1], (i - (Math.min(4, who.length) - 1) / 2) * 0.42));
      return;
    }
  }

  /** The sheep runs from whoever is close, and looks around when nobody is. A little slower than people, or you would never have it. */
  private flee(r: Run, d: Deck, crew: Player[], fun: Ship["fun"], dt: number): void {
    const s = r.sheep!, rng = this.host.rng, world: MoveWorld = { rules: this.host.rules, frozen: false, deck: d, perks: 0, held: false } as MoveWorld;
    let near = 99, ax = 0, ay = 0;
    for (const p of crew) { const dx = s.x - p.x, dy = s.y - p.y, l = Math.hypot(dx, dy); if (l < near) { near = l; ax = dx / (l || 1); ay = dy / (l || 1); } }
    const scared = near < SCARED;
    if ((r.turn -= dt) < 0) { r.turn = scared ? 0.3 : 1 + rng() * 1.6; r.way = scared ? Math.atan2(ay, ax) + (rng() - 0.5) * 1.5 : r.way + (rng() - 0.5) * 2.6; }
    const fast = scared ? 0.86 : 0.34, ox = s.x, oy = s.y;
    stepPlayer(s, { mx: Math.cos(r.way) * fast, my: Math.sin(r.way) * fast, aim: r.way, pitch: 0, jump: scared && rng() < dt * 1.4 } as never, world, dt);
    // Against a wall or a table it turns away, to the side where there is room.
    if (Math.hypot(s.x - ox, s.y - oy) < fast * this.host.rules.speed * dt * 0.45) { if ((r.stuck += dt) > 0.12) { r.stuck = 0; r.way += (rng() < 0.5 ? 1 : -1) * (1 + rng() * 1.6); r.turn = 0.35 + rng() * 0.3; } } else r.stuck = 0;
    fun.x = Math.fround(s.x - d.ox); fun.y = Math.fround(s.y); fun.z = Math.fround(s.z); fun.a = Math.fround(r.way);
  }
}

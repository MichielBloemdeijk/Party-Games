import type { Deck } from "./deck.ts";
import type { ThingKind } from "./parts.ts";
import { blocksOf, placed, type Deed } from "./pieces.ts";
import type { Fx, Piece, Player, Ship, ShipState } from "./schema.ts";
import { wake, type Roll } from "./things.ts";

// What the bouncy castle, the fridge, the cuckoo clock, the crocodile and the cannon do to other people. How the castle bounces is in move.ts.

export interface ToyHost {
  readonly state: ShipState; readonly rng: () => number;
  deck(ship: string): Deck | null; say(id: string, text: string): void; emit(fx: Fx): void;
  give(id: string, p: Player, kind: ThingKind): void; rolls(ship: string): Iterable<Roll>;
  /** Lets somebody walk around in the colour of somebody else. */
  dye(id: string, color: number, seconds: number): void;
  /** Everybody who ever played, also in another game, and what they are called. */
  known(): string[]; nameOf(id: string): string;
  here(): string[];
}
/** What `use` needs to know. */
export interface Used { id: string; p: Player; piece: Piece; aboard: Player[]; times: number }

/** Air in the crocodile, in percent. It takes a bit more than it should. */
export const FULL = 100, BURST = 130;
const PUMP = 25, LEAK = 11, CAKE = 25, SHOUT = 80;
/** The colour of whoever came last, also when they are not here. */
export const lastColor = (state: ShipState, id: string): number => state.players.get(id)?.color ?? [...id].reduce((n, c) => (n * 31 + c.charCodeAt(0)) % 997, 7) % 12;
/** How high something is that goes flat, from 0 to 1. */
export const puff = (air: number): number => 0.2 + 0.8 * Math.min(1.2, air / FULL);

export class Toys {
  private host: ToyHost;
  private beat = 0;
  private shout = 0;
  /** How often a clock called for somebody who was not there. */
  private calls = new Map<string, number>();
  constructor(host: ToyHost) { this.host = host; }

  nameOf(id: string): string { return this.host.nameOf(id); }
  /** Whoever came last in the newest chapter gets the cake. */
  last(id: string | undefined): void {
    if (!id) return;
    const { state } = this.host;
    state.last = id;
    if (!state.names.get(id)) state.names.set(id, this.host.nameOf(id));
  }
  /** Tells somebody who just came in what they missed. */
  came(id: string): void {
    const n = this.calls.get(id);
    this.calls.delete(id);
    if (n) this.host.say(id, `A cuckoo clock has called your name ${n === 1 ? "once" : `${n} times`}. You are late.`);
  }

  /** Returns what everybody aboard gets to read. */
  use(does: Deed, u: Used): string | undefined {
    const { host } = this, { piece, p } = u;
    if (does === "cake") {
      host.give(u.id, p, "cake");
      const who = host.state.last || p.ship, name = host.nameOf(who);
      return host.state.last ? `A cake for ${name}. Congratulations on the last place!` : `Nobody came last yet, so it is a cake of ${name}.`;
    }
    if (does === "cuckoo") return this.cuckoo(p.ship);
    if (does === "rope") {
      const d = host.deck(p.ship)!, x = Math.round(piece.x / 3000), y = Math.round(piece.y / 3000);
      for (const q of u.aboard) if (!q.seat && !q.held && Math.round((q.x - d.ox) / 3) === x && Math.round(q.y / 3) === y) Object.assign(q, { vz: 8.4, ground: false });
      return ["Everybody up!", "Hold on to your lunch.", "Shoes off! Too late."][u.times % 3];
    }
    if (does === "pump") {
      const on = this.riders(piece, p.ship, u.aboard);
      if (piece.air >= BURST) return this.bang(piece, p.ship, u.aboard);
      piece.air = Math.min(BURST, piece.air + PUMP);
      for (const q of on) Object.assign(q, { vz: 6.2, ground: false });
      return on.length ? "It grows. Whoever sat on it does not sit any more." : piece.air > FULL ? "It is quite full now. It looks worried." : "Pffft. It grows.";
    }
    if (does === "plug") {
      if (piece.air < 15) return "Nothing comes out. It is flat already.";
      const at = placed(piece, [0, -1.2, 0]), front = placed(piece, [0, 0, 0]), l = Math.hypot(at[0] - front[0], at[1] - front[1]) || 1, d = host.deck(p.ship)!;
      const wind: [number, number] = [(at[0] - front[0]) / l, (at[1] - front[1]) / l], k = piece.air / FULL;
      const hit = (x: number, y: number) => { const dx = x - front[0], dy = y - front[1]; return dx * wind[0] + dy * wind[1] > 0 && Math.hypot(dx, dy) < 4; };
      for (const q of u.aboard) if (!q.seat && !q.held && hit(q.x - d.ox, q.y)) Object.assign(q, { vx: Math.fround(wind[0] * 8 * k), vy: Math.fround(wind[1] * 8 * k), vz: 3, ground: false });
      for (const r of host.rolls(p.ship)) if (hit(r.x, r.y)) wake(r, wind[0] * 9 * k, wind[1] * 9 * k, 3);
      piece.air = 0;
      return "PFFFFFFRRRT! Never stand behind a crocodile.";
    }
    return undefined;
  }
  private bang(piece: Piece, ship: string, aboard: Player[]): string {
    const d = this.host.deck(ship)!;
    piece.air = 0;
    for (const q of aboard) {
      const dx = q.x - d.ox - piece.x / 1000, dy = q.y - piece.y / 1000, l = Math.hypot(dx, dy) || 1;
      if (l < 3.2 && !q.seat && !q.held && !q.calm) Object.assign(q, { vx: Math.fround((dx / l) * 6), vy: Math.fround((dy / l) * 6), vz: 4.5, tumble: true, ground: false });
    }
    return "BANG! It was full. Everybody could see that it was full.";
  }
  /** Who stands or sits on it now. */
  private riders(piece: Piece, ship: string, aboard: Iterable<Player>): Player[] {
    const d = this.host.deck(ship)!, blocks = blocksOf(piece), k = puff(piece.air);
    return [...aboard].filter((q) => !q.seat && blocks.some((b) => Math.hypot(q.x - d.ox - b.x, q.y - b.y) < b.r + 0.12 && Math.abs(q.z - (b.low + (b.h - b.low) * k)) < 0.12));
  }
  /** On a planet there is no ship to be on. */
  cuckoo(ship = ""): string {
    const { host } = this, here = host.here(), away = host.known().filter((id) => !here.includes(id) && host.nameOf(id)), any = <T>(a: T[]) => a[Math.floor(host.rng() * a.length)];
    if (away.length) { const id = any(away), name = host.nameOf(id); this.calls.set(id, (this.calls.get(id) ?? 0) + 1); return any([`CUCKOO! ${name}! Where are you?`, `CUCKOO! Has anybody seen ${name}?`, `CUCKOO! ${name} is late. Again.`]); }
    const far = here.map((id) => host.state.players.get(id)!).filter((p) => ship && (p.ship !== ship || p.on));
    return far.length ? `CUCKOO! ${any(far).name} is on the wrong ship!` : "CUCKOO! Everybody is here. It sounds disappointed.";
  }
  /** Who stands in front of the barrel. A friend can fire you, and you can also climb in yourself. */
  aimed(piece: Piece, ship: string, id: string): string {
    const d = this.host.deck(ship)!, [x, y] = placed(piece, [0, 1.25, 0]);
    let best = id, far = 1.05;
    for (const [k, q] of this.host.state.players) { const l = Math.hypot(q.x - d.ox - x, q.y - y); if (k !== id && q.alive && q.ship === ship && !q.on && !q.seat && !q.held && !q.calm && l < far) { far = l; best = k; } }
    return best;
  }
  /** Cake in somebody's face. They look like whoever came last. */
  splat(who: Player | undefined, ship: string): void {
    const id = who && [...this.host.state.players].find(([, p]) => p === who)?.[0], last = this.host.state.last || ship;
    if (!id) return;
    this.host.dye(id, lastColor(this.host.state, last), CAKE);
    this.host.say(id, id === last ? "Your own face, in your own face." : `Cake! You look just like ${this.host.nameOf(last)} now.`);
  }

  tick(dt: number): void {
    if ((this.shout += dt) > SHOUT) { this.shout = 0; this.strike(); }
    if ((this.beat += dt) < 0.25) return;
    const s = this.beat;
    this.beat = 0;
    for (const [id, ship] of this.host.state.ships) for (const [key, q] of ship.pieces) {
      if (q.what !== "croc" || q.out || !q.air) continue;
      const crew = [...this.host.state.players.values()].filter((p) => p.alive && p.ship === id && !p.on), on = this.riders(q, id, crew);
      if (!on.length) continue;
      q.air = Math.max(0, Math.round(q.air - LEAK * s * (0.6 + on.length * 0.4)));
      if (!q.air) this.host.emit({ k: "use", ship: id, piece: Number(key), n: 9, id: "", v: 0, say: `It is flat. It looks at ${on[0].name}.` });
    }
  }
  /** The clocks also call by themselves, but only when there is somebody to call for and somebody to hear it. */
  private strike(): void {
    const { host } = this, here = host.here(), missing = host.known().some((id) => !here.includes(id) && host.nameOf(id));
    if (missing) for (const [id, ship] of host.state.ships) if (here.some((k) => { const p = host.state.players.get(k)!; return p.alive && p.ship === id && !p.on; })) this.clock(id, ship);
  }
  private clock(id: string, ship: Ship): void {
    const hit = [...ship.pieces].find(([, q]) => q.what === "cuckoo" && !q.out);
    if (hit) this.host.emit({ k: "use", ship: id, piece: Number(hit[0]), n: 0, id: "", v: 0, say: this.cuckoo(id) });
  }
}

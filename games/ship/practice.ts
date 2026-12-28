import { NUM_COLORS } from "../../core/shared/config.ts";
import { BOT_NAMES } from "../../core/shared/match.ts";
import { Lesson, LOOK, type Playable } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { beside, courseOf, pointAt } from "./course.ts";
import { Derby, ROOM_R, out, type DerbyHost } from "./derby.ts";
import { newMind } from "./derbyBots.ts";
import { type DerbyFx } from "./derbySchema.ts";
import type { DerbyKind } from "./derbySpec.ts";
import { Race } from "./race.ts";
import { Scrap } from "./scrap.ts";
import { Piece, Player, Room, Ship, ShipState, Sticker, type Command } from "./schema.ts";
import { PRACTICE, type Content } from "./spec.ts";

// Practice before a race or the scrapyard: your own ship, with one ring or one rival close by. The others only join in once you did it.
// It has the rules of the derby and nothing else: no crates, no planets, and no ships that are kept. See "Practice" in CONTRIBUTING.md.

export const RIVALS = ["rival1", "rival2"] as const;

export class PracticeSim implements Playable, DerbyHost {
  readonly state = new ShipState();
  readonly derby: Derby;
  readonly frozen = false; readonly limit = Infinity; readonly single = true;
  readonly content: Content; readonly rng: () => number; readonly kind: DerbyKind; readonly course: number;
  readonly emit: (f: DerbyFx) => void;
  /** They did it, so from now on the others play too. */
  done = false;
  private me = "";
  private quiet = 0; private ended = 0;
  constructor(o: { content: Content; rng: () => number; emit: (f: DerbyFx) => void; kind: DerbyKind; course: number }) {
    this.content = o.content; this.rng = o.rng; this.emit = o.emit; this.kind = o.kind; this.course = o.course;
    this.derby = new Derby(this);
  }
  again(): void {} quit(): void {}

  /** Who is there: you in your own ship, and two others. */
  invite(me: string, name: string, look: { skin: string; color: number }, ship: Ship | undefined): void {
    this.me = me;
    const add = (id: string, name: string, color: number, skin: string, ship: Ship) => {
      const p = new Player();
      Object.assign(p, { name, color, skin, ship: id, inGame: true, alive: true, bot: id !== me });
      this.state.players.set(id, p); this.state.ships.set(id, ship);
    };
    add(me, name, look.color, look.skin, ship ?? this.derby.lend());
    RIVALS.forEach((id, i) => add(id, BOT_NAMES[i], (look.color + 4 + i * 3) % NUM_COLORS, "", this.derby.lend()));
  }
  begin(): void {
    const { state: s, derby: d } = this;
    s.phase = "playing"; s.timer = 0; this.quiet = LOOK; this.ended = 0;
    d.begin();
    for (const id of s.players.keys()) d.join(id);
    for (const f of d.flies.values()) f.mind = null;
    if (d.rules instanceof Race) this.line(d.rules);
    else if (d.rules instanceof Scrap) this.yard(d.rules);
  }
  private put(id: string, x: number, y: number, a: number): void { Object.assign(this.derby.pilot(id), { x, y, a, vx: 0, vy: 0 }); }

  // ---------------------------------------------------------------- the race

  /** The ring that comes first, and what you see of it. */
  get ring(): { x: number; y: number; at: number } { return courseOf(this.course).rings[0]; }
  /** You stand on one side of the road and the ring on the other, so flying straight on is not enough. */
  private line(r: Race): void {
    const P = PRACTICE.race, c = r.course, ring = c.rings[0], mid = pointAt(c, ring.at), side = (ring.x - mid.x) * Math.cos(mid.a) - (ring.y - mid.y) * Math.sin(mid.a) > 0 ? -1 : 1;
    const place = (id: string, at: number, off: number) => { const [x, y] = beside(c, at, off); this.put(id, x, y, pointAt(c, at).a); this.derby.pilot(id).far = Math.max(0, at); r.runs.get(id)!.mark = 0; };
    place(this.me, ring.at - P.before, side * P.side);
    RIVALS.forEach((id, i) => place(id, ring.at - P.before - P.behind * (1 + i * 0.35), (i ? -side : side) * P.side));
  }

  // ---------------------------------------------------------------- the scrapyard

  private readonly homes: [number, number][] = [[0, PRACTICE.scrap.apart / 2], [-PRACTICE.scrap.apart, PRACTICE.scrap.apart / 4]];
  /** One rival in front of you with its side towards you, and another one further away. */
  private yard(r: Scrap): void {
    const P = PRACTICE.scrap;
    this.put(this.me, 0, -P.apart / 2, 0);
    RIVALS.forEach((id, i) => this.put(id, ...this.homes[i], i ? 2.4 : Math.PI / 2));
    for (const [id, b] of r.bodies) b.hp = id === this.me ? b.hp * P.tough : P.weak;
  }

  /** Whoever is pushed against somebody has no room for a run-up. Here the button works anyway, or it would look broken. */
  private shove(r: Scrap): void {
    const d = this.derby, me = d.pilot(this.me), f = d.flies.get(this.me)!;
    if (f.boost <= 0) return;
    for (const id of RIVALS) {
      const p = d.pilot(id);
      if (p.lost.length) continue;
      for (const a of f.rooms) for (const b of d.flies.get(id)!.rooms) {
        const [ax, ay] = out(me, a.x, a.y), [bx, by] = out(p, b.x, b.y);
        if (Math.hypot(ax - bx, ay - by) < ROOM_R * 2 + PRACTICE.scrap.touch) { r.damage(id, PRACTICE.scrap.weak, this.me, (ax + bx) / 2, (ay + by) / 2, true); return; }
      }
    }
  }

  // ---------------------------------------------------------------- every step

  apply(id: string, cmd: Command): void { this.derby.steer(id, cmd); }
  tick(dt: number): void {
    const { derby: d, state: s } = this, me = d.pilot(this.me);
    s.timer += dt;
    if (this.done && (this.quiet -= dt) < 0) this.wake();
    // Until then nothing breaks before you pressed the button, because that is what it is for. A bit too early is fine.
    if (d.rules instanceof Scrap && !this.done) RIVALS.forEach((id, i) => {
      (d.rules as Scrap).bodies.get(id)!.safe = me.rest > 0 ? 0 : 1;
      const p = d.pilot(id), [x, y] = this.homes[i], far = Math.hypot(x - p.x, y - p.y), much = far > PRACTICE.scrap.stray ? 0.5 / far : 0;
      Object.assign(d.flies.get(id)!, { x: (x - p.x) * much, y: (y - p.y) * much });
    });
    d.tick(dt);
    if (d.rules instanceof Scrap && !this.done) this.shove(d.rules);
    if (d.rules instanceof Race && !this.done && me.far > this.ring.at + PRACTICE.race.missed) { this.line(d.rules); this.emit({ k: "tow", id: this.me }); }
    this.ended = d.rules!.over() || me.pest || me.done ? this.ended + dt : 0;
  }
  /** A moment to enjoy it is over, or everything began again. */
  get over(): boolean { return this.ended > PRACTICE.again; }
  private wake(): void { for (const id of RIVALS) { const f = this.derby.flies.get(id)!; f.mind ??= { ...newMind(this.rng), skill: PRACTICE.skill }; } }
}

/** Practice of the race or the scrapyard that `live` is about to be. It never touches that. */
export function lessonOf(live: ShipState, content: Content, me: string, show: (f: DerbyFx) => void): Lesson<PracticeSim, DerbyFx> {
  const { name, skin, color } = live.players.get(me)!, kind = live.derby as DerbyKind, copy = structuredClone(content), ship = live.loaners.get(me) ?? live.ships.get(me);
  // The press waits, nothing rusts, and a soft hit counts too.
  Object.assign(copy.scrap.main, { shrinkFrom: 1e6, shrinkTo: 2e6, rust: 1e6, from: PRACTICE.scrap.from });
  return new Lesson<PracticeSim, DerbyFx>(me, {
    start(emit, used) {
      const sim = used ?? new PracticeSim({ content: copy, rng: rngFrom(42), emit, kind, course: live.course });
      if (!used) sim.invite(me, name, { skin, color }, ship && copyOf(ship));
      sim.begin();
      return sim;
    },
    over: (sim) => sim.over,
    got(sim, fx) {
      const did = fx.some((f) => (kind === "race" ? f.k === "ring" && f.id === me : f.k === "off" && f.by === me));
      if (did) sim.done = true;
      return did;
    },
  }, show);
}
/** The same ship once more, because a ship can only be part of one game. The one on the screen comes from the network, so only what it says is copied. */
function copyOf(s: Ship): Ship {
  const c = new Ship();
  for (const [k, r] of s.rooms) c.rooms.set(k, Object.assign(new Room(), r.toJSON()));
  for (const [k, p] of s.pieces) c.pieces.set(k, Object.assign(new Piece(), p.toJSON()));
  for (const [k, q] of s.stickers) c.stickers.set(k, Object.assign(new Sticker(), q.toJSON()));
  c.authors.push(...s.authors); c.gold.push(...s.gold); c.hull.push(...s.hull); c.color = s.color;
  return c;
}

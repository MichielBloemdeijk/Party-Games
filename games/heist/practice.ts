import { Lesson, LOOK } from "../../core/shared/practice.ts";
import { rngFrom } from "../../core/shared/random.ts";
import { fits, type Body } from "./body.ts";
import { canOpen, inLane } from "./gates.ts";
import { binAhead } from "./getaway.ts";
import { dock, type Spot } from "./place.ts";
import { IDLE, type Command, type Fx, type HeistState, type Player } from "./schema.ts";
import { lookout, seatsFor } from "./seats.ts";
import { HeistSim, type Opts } from "./sim.ts";
import type { Content } from "./spec.ts";

// Practice before a match: something heavy stands on the pavement, a few steps from the car of your crew.
// Bring it to the car together. Pairs can try both jobs on the road. Bigger crews can practise taking and keeping a seat.
// It is the same building and the same car as in the match. See "Practice" in CONTRIBUTING.md.

/** Seconds from the loot in the car to the alarm, and from your seat to the car that leaves. */
const HUSH = 0.8, BELT = 1.3;
/** Time to practise steering or guarding, and on a second try to hold your seat. */
const AWAY = 8, DEFEND = 4;
/** Seconds after the alarm that the first of your crew sits, and that the last one does, once you know how it works. */
const FIRST = 0.9, RACE = 3.6;
/** Everybody has a seat and you do not: seconds to pull somebody out before it begins again. */
const LATE = 9;
/** How far from the middle of the car the loot stands. The first one that fits is taken. */
const FAR = [6.2, 6.6, 5.7, 7.2, 5.2, 4.7];

/** And how far towards the building from where you get in. On the road, because lamps and plants stand on the pavement. */
const ASIDE = [-1.9, -1.4, -0.9, 0, 0.5];

/** What you have to do now. */
export type Step = "grab" | "carry" | "seat" | "pull" | "defend" | "drive" | "lookout";
export interface Next { what: Step; x: number; y: number; near: boolean; seats: number; duo: boolean; /** The thing you have to grab. */ id?: string }

export class PracticeSim extends HeistSim {
  private me = ""; private team = 1; private prop = "";
  /** Two seats can mean a pair or a crew of three. Keep the actual crew sizes. */
  private readonly crews: number[];
  private lines = { loot: { x: 0, y: 0 }, way: { x: 1, y: 0 }, out: { x: 0, y: 1 } };
  /** You brought something to the car yourself, and after that you took a seat. */
  private brave = false; private sat = false; private got = false;
  private retry = false; private partnerFirst = false;
  private since = 0; private hush = 0; private bell = 0; private belt = 0; private gone = 0;
  private taps = new Map<string, boolean>();

  constructor(opts: Opts & { crews: number[] }) { super(opts); this.crews = opts.crews; }

  begin(me: string, team: number): void {
    this.me = me; this.team = team; this.brave = this.sat = false;
    this.retry = this.got;
    this.partnerFirst = this.retry && !this.partnerFirst;
    this.state.botMode = "still";
    this.since = this.hush = this.bell = this.belt = this.gone = 0;
    this.taps.clear();
    this.startMatch();
  }
  get you(): Player { return this.state.players.get(this.me)!; }
  private get mates(): [string, Player][] { return [...this.state.players].filter(([id]) => id !== this.me); }
  private get car() { return this.state.cars[this.team - 1]; }
  private free(): number { return this.car.seats - this.getaway.inside(this.team).length; }

  /** Don't cover a pair's first steering cue with the success banner. */
  learn(): boolean { return (this.got ||= this.brave && this.sat && (!this.car.duo || this.car.cleared > 0)); }
  get done(): boolean { return this.state.phase !== "playing" || this.gone > AWAY || (this.got && !this.you.seat && this.bell > LATE + RACE); }

  /** What to do now, where that is, and whether the button does it from here. */
  get todo(): Next | null {
    const p = this.you, ride = this.state.cars[(p.seat || this.team) - 1], { seats, duo } = ride, c = this.ground.place.cars[this.team - 1], l = this.state.loot.get(this.prop);
    if (this.stage === "quiet") return p.hold ? { what: "carry", x: c.x, y: c.y, near: false, seats, duo } : l ? { what: "grab", x: l.x, y: l.y, near: this.offer(this.me, p).what === "grab", seats, duo, id: this.prop } : null;
    if (this.stage === "chase" && p.seat && !ride.escaped) {
      const partner = lookout(ride, this.me);
      return { what: partner ? "lookout" : "drive", x: p.x, y: p.y, near: partner, seats, duo };
    }
    if (this.stage !== "alarm") return null;
    if (p.seat) return this.contest && !this.free() ? { what: "defend", x: c.x, y: c.y, near: true, seats, duo } : null;
    const what = this.offer(this.me, p).what;
    return { what: this.free() > 0 ? "seat" : "pull", x: c.x, y: c.y, near: what === "sit" || what === "pull", seats, duo };
  }

  protected override deal(playing: [string, Player][]): void { for (const [, p] of playing) p.team = this.team; }
  override loadLevel(): void {
    super.loadLevel();
    if (!this.me) return;
    this.sizes();
    // Nobody is on guard outside.
    this.ground.place.cameras = []; this.ground.place.lasers = [];
    const defs = Object.entries(this.content.loot), two = this.content.loot.piano?.people === 2 ? "piano" : (defs.find(([, d]) => d.people === 2) ?? defs.find(([, d]) => d.people > 1) ?? defs[0])[0];
    const c = this.ground.place.cars[this.team - 1], flat = c.side % 2 === 0, def = this.lootDef(two), mid = dock(c), size = Math.hypot(mid.x - c.x, mid.y - c.y), out = { x: (mid.x - c.x) / size, y: (mid.y - c.y) / size };
    let best: typeof this.lines | null = null;
    for (const far of FAR) for (const side of [1, -1]) for (const off of ASIDE) {
      if (best) break;
      const way = flat ? { x: -side, y: 0 } : { x: 0, y: -side }, loot = { x: mid.x - way.x * far + out.x * off, y: mid.y - way.y * far + out.y * off };
      if (this.room(loot, way, def.long / 2, def.wide / 2, far)) best = { loot, way, out };
    }
    this.lines = best ?? { loot: this.ground.near(mid.x, mid.y), way: { x: -out.x, y: -out.y }, out };
    const { loot, way } = this.lines;
    this.prop = this.addLoot(two, loot.x, loot.y, Math.atan2(way.y, way.x), def.value);
  }
  /** Is there room for it here, for you behind it, and all the way to the car? */
  private room(at: Spot, way: Spot, long: number, wide: number, far: number): boolean {
    const g = this.ground, b: Body = { ...at, a: Math.atan2(way.y, way.x), vx: 0, vy: 0, w: 0, long: long + 0.1, wide: wide + 0.15 };
    if (!g.clear(at.x - way.x * (long + 0.8), at.y - way.y * (long + 0.8), 0.4)) return false;
    for (let d = 0; d < far - 2 - long; d += 0.5) { b.x = at.x + way.x * d; b.y = at.y + way.y * d; if (!fits(b, g.solid)) return false; }
    // Next to the car of somebody else you would not know which one is yours.
    return g.place.cars.every((_, i) => i === this.team - 1 || g.gap(i, at.x, at.y) > 2.5);
  }
  private get contest(): boolean { return this.retry && this.crews[this.team - 1] > 2; }
  private sizes(): void {
    this.state.cars.forEach((c, i) => { c.duo = this.crews[i] === 2; c.seats = seatsFor(this.crews[i]); });
  }

  override spawn(id: string): void {
    super.spawn(id);
    if (!this.me) return;
    const p = this.state.players.get(id)!, l = this.lines, d = this.lootDef(this.state.loot.get(this.prop)!.kind), n = this.mates.findIndex(([k]) => k === id), c = this.ground.place.cars[this.team - 1];
    // The camera looks from below. So on a street that goes up and down you stand on both sides of it, and otherwise you are behind it and he is above it. The others wait at the car.
    const tall = Math.abs(l.way.y) > 0.5, back = id === this.me && !tall ? d.long / 2 + 0.75 : 0, side = (d.wide / 2 + 0.75) * (n === 0 ? (!tall && l.out.y > 0 ? -1 : 1) : tall && n < 0 ? -1 : 0);
    const wish = n > 0 ? { x: dock(c).x + l.way.x * n * 1.1, y: dock(c).y + l.way.y * n * 1.1 } : { x: l.loot.x - l.way.x * back + l.out.x * side, y: l.loot.y - l.way.y * back + l.out.y * side };
    const at = this.ground.near(wish.x, wish.y), to = n > 0 ? this.you : l.loot;
    p.x = at.x; p.y = at.y; p.aim = Math.atan2(to.y - at.y, to.x - at.x);
  }

  /** Nobody hears you here, so there is no hurry. */
  override noise(): void {}
  override stow(car: number, id: string): void {
    if (this.you?.hold === id) this.brave = true;
    super.stow(car, id);
    if (this.me && id === this.prop) this.hush = HUSH;
  }
  override alarm(): void {
    super.alarm(); this.sizes(); this.bell = 0;
    // Let the player drive first. On the next try the partner takes the wheel.
    if (this.car.duo && this.partnerFirst) this.getaway.sit(...this.mates[0], this.team);
  }

  override tick(dt: number): void {
    this.since += dt;
    const on = this.me && this.state.phase === "playing";
    if (on && this.since > LOOK) for (const [i, [id, p]] of this.mates.entries()) this.apply(id, this.think(i, id, p), dt);
    super.tick(dt);
    if (!on) return;
    if (this.hush > 0 && (this.hush -= dt) <= 0 && this.stage === "quiet") this.alarm();
    if (this.stage === "alarm") {
      this.bell += dt;
      if (this.you.seat && this.brave) this.sat = true;
      this.belt = this.you.seat ? this.belt + dt : 0;
      // The helper may be far away, or you may have taken a rival’s car. Keep the lesson moving.
      if (this.belt > (this.contest ? DEFEND : BELT) && (!this.free() || this.belt > BELT * 4)) {
        this.state.stage = "chase"; this.state.clock = this.mode.chase; this.getaway.go();
      }
    } else if (this.stage === "chase") {
      this.gone += dt;
    }
  }
  /** Your crew helps with what you do, and never does it for you. */
  private think(i: number, id: string, p: Player): Command {
    const cmd = { ...IDLE }, c = this.ground.place.cars[this.team - 1], tap = (on: boolean) => { const was = this.taps.get(id); this.taps.set(id, on && !was); return on && !was; };
    const go = (x: number, y: number, stop: number) => { const d = Math.hypot(x - p.x, y - p.y); if (d > stop) { cmd.mx = (x - p.x) / d; cmd.my = (y - p.y) / d; } };
    // Both lessons use the real controls. The partner demonstrates the other half every time.
    if (p.seat && this.car.duo && this.car.gone) {
      if (lookout(this.car, id)) {
        cmd.c = canOpen(this.car, this.rules);
        cmd.a = tap(this.car.gap < 4);
        cmd.b = p.dashCd <= 0 && binAhead(this.state, this.ground.place, this.car, 0.6);
      } else if (this.car.lane && !inLane(this.car)) {
        const a = this.getaway.spot(this.team - 1).a;
        cmd.mx = Math.sin(a) * this.car.lane;
        cmd.my = -Math.cos(a) * this.car.lane;
      }
      return cmd;
    }
    if (this.stage === "quiet") {
      const l = this.state.loot.get(this.prop), mine = this.you.hold === this.prop;
      if (i > 0 || !l) return cmd;
      // On the other side of it, the same way as you.
      if (p.hold) { const m = this.meta.get(this.me)!.cmd; if (mine) { cmd.mx = m.mx; cmd.my = m.my; } else cmd.a = tap(true); }
      else if (mine) { if (this.offer(id, p).what === "grab") cmd.a = tap(true); else { go(l.x, l.y, 0.2); tap(false); } }
      return cmd;
    }
    if (this.stage !== "alarm" || p.seat) return cmd;
    if (this.car.duo) {
      if (this.you.seat) { if (this.offer(id, p).what === "sit") cmd.a = tap(true); else go(c.x, c.y, 0.2); }
      return cmd;
    }
    // Give the player time to learn before adding a rival. They now have a chance to defend a seat, too.
    if (this.contest && this.you.seat && !this.free()) {
      if (this.offer(id, p).what === "pull") cmd.a = this.belt > BELT;
      else go(c.x, c.y, 0.2);
      return cmd;
    }
    const spare = this.mates.filter(([, q]) => q.seat).length < this.car.seats - 1, when = i === this.mates.length - 1 && this.mates.length > 1 ? FIRST : FIRST + i * 0.5;
    if ((spare && this.bell > when) || (this.contest && this.bell > RACE)) { if (this.offer(id, p).what === "sit") cmd.a = tap(true); else { go(c.x, c.y, 0.2); tap(false); } }
    // Whoever has no seat comes running, and is too late.
    else if (this.you.seat) { const at = dock(c, i ? 0.6 : -0.6); go(at.x, at.y, 0.3); }
    return cmd;
  }
}

/** Practice of the match that `live` is about to be. It never touches that. */
export function lessonOf(live: HeistState, content: Content, me: string, show: (f: Fx) => void): Lesson<PracticeSim, Fx> {
  const { name, skin, color, team } = live.players.get(me)!, copy = structuredClone(content), { mode, level, place } = live;
  const crews = [...live.cars].map((_, i) => Math.max(1, [...live.players.values()].filter((p) => p.inGame && p.team === i + 1).length));
  // The key spots belong to the cars, not the building plan. Reuse the positions, never the collected flags.
  const keys = [...live.cars].map(({ keyX, keyY }) => ({ keyX, keyY }));
  const mine = Math.max(1, Math.min(crews.length, team));
  // Only you decide when something happens.
  Object.assign(copy.modes[mode], { countdown: 0, quiet: 600, getaway: 300, chase: Math.max(8, copy.modes[mode].chase), timeLimit: 0 });
  Object.assign(copy.world.main, { slowAt: 0, bumpers: 0, pickup: 0 });
  let rng = rngFrom(42);
  return new Lesson<PracticeSim, Fx>(me, {
    start(emit, used) {
      rng = rngFrom(42);
      const sim = used ?? new PracticeSim({ content: copy, rng: () => rng(), emit, place, crews });
      if (!used) {
        sim.toLobby();
        sim.state.mode = mode; sim.state.level = level; sim.state.botMode = "still";
        sim.addPlayer(me, name); sim.setProfile(me, { skin, color, team });
        // Even a solo player needs a partner for the piano.
        sim.setBots(Math.max(1, crews[mine - 1] - 1)); sim.setBotLevel("easy");
      }
      sim.begin(me, mine);
      sim.state.cars.forEach((car, i) => Object.assign(car, keys[i]));
      return sim;
    },
    over: (sim) => sim.done,
    got: (sim) => sim.learn(),
  }, show);
}

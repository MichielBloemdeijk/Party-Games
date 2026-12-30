import type { Brain } from "../bots.ts";
import { float, stick, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, shuffled, type Moves } from "./mini.ts";

// Everybody lies next to each other: x is the place in the bed. state.beat = DARK, CREAK or LIGHT, state.clock = seconds left of that.
// Player: tag = REST, LEFT or RIGHT (where you pull from) or YELP (sitting up straight, for as long as `stun` lasts),
// meter = how warm you are, vz = how much strength you have left, both 0..1. dashCd = seconds until your feet are cold enough again.
// Player: score = how warm in percent, and once it is over for somebody the seconds that they lasted.
// Thing "cover": the piece of blanket of `owner`. z = time of their last tap, v = how much of them it covers, 0..1. n = how many good taps in a row, up to 3, or SLIP while it slides off somebody who does nothing.
// For the left one of two who pull at each other, a = who is winning: -1 is them, 1 is the other one.
// Thing "guest": grandmother. x = where she stands along the bed, n = 1 while she walks there with a torch. Then only who is in its light is seen.
// Thing "cat": lies on `target`, the coldest one, and keeps whoever that is warm. n = 1 while it jumps.
export const REST = 0, LEFT = 1, RIGHT = 2, YELP = 3;
export const DARK = 0, CREAK = 1, LIGHT = 2;
export const WIDE = 1.3, SLIP = 9;

const tune = { tire: 2.6, rest: 1.8 };
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  // Whoever is scared by a ghost lets go for a moment.
  if (Math.hypot(p.vx, p.vy) > 1) p.stun = Math.max(p.stun, 0.7);
  p.vx = p.vy = p.mx = p.my = 0;
  if (G.frozen) { p.tag = REST; return; }
  const s = stick(cmd);
  if (Math.abs(s.x) > 0.25) p.aim = s.x < 0 ? Math.PI : 0;
  // At either end there is only one neighbour, for both pulling and cold feet.
  const side = Math.cos(p.aim) < 0 ? -1 : 1;
  if (G.people && !G.people.some((q) => q.alive && (q.x - p.x) * side > 0) && G.people.some((q) => q.alive && (q.x - p.x) * side < 0)) p.aim = side < 0 ? 0 : Math.PI;
  // After letting go you need some strength before you can pull again.
  const pull = cmd.a && p.stun <= 0 && p.vz > (p.tag === LEFT || p.tag === RIGHT ? 0 : 0.2);
  p.stun = Math.max(0, p.stun - dt); p.dashCd = Math.max(0, p.dashCd - dt);
  p.tag = p.stun > 0 ? YELP : pull ? (Math.cos(p.aim) < 0 ? LEFT : RIGHT) : REST;
  p.vz = Math.max(0, Math.min(1, p.vz + (pull ? -dt / tune.tire : dt / tune.rest)));
};
export const blanketMoves: Moves = {
  step,
  ground(s, c) { Object.assign(tune, { tire: c.blanket.main.tire, rest: c.blanket.main.rest }); return { r: s.r, edge: "open", people: [...s.players.values()].filter((p) => p.inGame) }; },
};

/** Everybody in one bed, and the blanket is too small. Don't get caught pulling. */
export class Blanket extends Mini {
  private get B() { return this.sim.content.blanket.main; }
  get limit() { return this.B.time + 12; }
  private order: string[] = [];
  private covers = new Map<string, Thing>();
  private caught = new Set<string>();
  private since = 0;
  /** The last tap of everybody: when, how well timed, and to which side. */
  private taps = new Map<string, { at: number; good: number; tag: number; row: number }>();
  /** Two who pull at each other, by the left one. */
  private tugs = new Map<string, number>();
  private guest!: Thing; private visit = 0; private way = 1;
  /** Seconds that everybody lies still already, and until they can feel cold feet again. */
  private calm = new Map<string, number>(); private slack = new Map<string, number>(); private numb = new Map<string, number>();
  private cat: Thing | null = null; private catFor = 0;

  begin(): void { this.s.r = Math.max(3, (this.sim.all().length * WIDE) / 2 + 0.8); this.s.beat = DARK; this.s.clock = this.B.dark; }
  override spot(n: number, of: number) { return { x: (n - (of - 1) / 2) * WIDE, y: 0, aim: 0 }; }
  override ready(): void {
    const all = this.sim.all();
    this.order = shuffled(all, this.rng).map(([id]) => id);
    for (const [id, p] of all) { p.meter = this.B.start; p.vz = 1; p.dashCd = this.B.feetPause * 0.6; this.covers.set(id, this.sim.add("cover", { owner: id, v: this.B.cover })); }
    this.guest = this.sim.add("guest"); this.places(1);
  }
  /** Whoever is left lies together in the middle. */
  private places(k: number): void {
    this.order = this.order.filter((id) => this.s.players.get(id)?.alive);
    this.order.forEach((id, i) => { const p = this.s.players.get(id)!; p.x += ((i - (this.order.length - 1) / 2) * WIDE - p.x) * k; p.y = 0; });
  }

  /** Is this place in the light of the visit? */
  seen(x: number, extra = 0): boolean { return this.s.beat === LIGHT && (!this.guest.n || Math.abs(x - this.guest.x) < this.B.torch + extra); }

  /** Cold feet against whoever lies next to you. They sit up and let go, and that is a bad moment when the door opens. The colder you are, the better it works. */
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (pressed.a && p.tag !== YELP && p.vz > 0.06) {
      // A tap in a steady rhythm pulls best. Hammering at the button does very little.
      const R = this.B.rhythm, t = this.taps.get(id), since = this.s.timer - (t?.at ?? -9), good = Math.min(1, since / R) ** 2, tag = Math.cos(p.aim) < 0 ? LEFT : RIGHT;
      // Again and again at the right moment, to the same side: every pull is bigger than the last one.
      const row = t && t.tag === tag && since > R * 0.72 && since < R * 1.55 ? Math.min(3, t.row + 1) : 0;
      this.covers.get(id)!.z = this.s.timer;
      this.taps.set(id, { at: this.s.timer, good, tag, row }); if (row) this.sim.do("heave", id, p.x, 0, tag === LEFT ? Math.PI : 0, row); p.vz = Math.max(0, p.vz - 0.07); this.fresh.add(id);
    }
    if (!pressed.b || p.dashCd > 0 || p.stun > 0) return;
    const S = this.sim, B = this.B, dir = Math.cos(p.aim) < 0 ? -1 : 1, i = this.order.indexOf(id), at = this.order[i + dir] ? dir : -dir, other = this.order[i + at], q = this.s.players.get(other ?? "");
    p.dashCd = B.feetPause;
    if (this.since > B.grace && this.seen(p.x)) this.catch(id, p);
    if (!q || (this.numb.get(other) ?? 0) > 0) { S.do("feet", id, p.x, p.y, at < 0 ? Math.PI : 0, 0); return; }
    const cold = 1 - p.meter, warmth = Math.min(q.meter - 0.02, B.feetWarm * (0.6 + cold)), mine = this.covers.get(id)!, his = this.covers.get(other)!, take = Math.min(his.v, 1 - mine.v, B.feetTake);
    q.stun = Math.max(q.stun, B.yelp * (0.75 + cold * 0.6)); q.tag = YELP; this.numb.set(other, B.feetPause * 0.7);
    if (warmth > 0) { q.meter -= warmth; p.meter = Math.min(1, p.meter + warmth); }
    mine.v += take; his.v -= take;
    S.do("feet", id, q.x, q.y, at < 0 ? Math.PI : 0, 1);
  }

  private fresh = new Set<string>();
  /** Who has let go already, and only seems to hold on. Nobody is caught for that. */
  private late = new Set<string>();

  /** A ghost can make the door creak. Whoever believes it lets go. */
  private lied = -9;
  override haunt(id: string, p: Player): void {
    if (this.s.beat !== DARK || this.s.timer < this.lied + 4) return this.sim.boo(id, p);
    this.lied = this.s.timer;
    this.sim.do("lie", id, p.x, p.y);
  }
  private catch(id: string, p: Player): void {
    if (this.caught.has(id)) return;
    this.caught.add(id);
    p.meter -= this.B.caught; p.stun = Math.max(0.9, this.s.clock); p.tag = YELP;
    const c = this.covers.get(id)!; c.v *= 0.4;
    this.sim.do("caught", id, p.x, p.y);
  }

  /** The door: a creak, light, and dark again. Sometimes it opens once more right after closing, for whoever was too happy. Later she walks along the bed. */
  private twice = false;
  private visits(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, g = this.guest, late = Math.min(1, s.timer / B.time);
    s.clock -= dt; this.since += dt;
    if (s.beat === LIGHT && g.n) {
      // From the door to one end, all the way to the other, and back.
      const far = ((this.order.length - 1) / 2) * WIDE + 0.5, k = Math.max(0, Math.min(1, this.since / B.walk)) * 4; g.x = this.way * far * (k < 1 ? k : k < 3 ? 2 - k : k - 4);
    }
    if (s.clock > 0) return;
    s.beat = s.beat === DARK ? CREAK : s.beat === CREAK ? LIGHT : DARK;
    if (s.beat === DARK) { this.twice = !this.twice && !g.n && this.visit > 1 && this.rng() < B.again; g.n = 0; g.x = 0; }
    if (s.beat === LIGHT) { this.visit++; this.way = this.rng() < 0.5 ? -1 : 1; g.x = 0; g.n = s.timer > B.walkFrom && !this.twice && this.order.length > 2 ? 1 : 0; }
    if (s.beat === CREAK) for (const id of this.order) this.nerve.set(id, this.rng());
    const dark = B.dark + (B.darkEnd - B.dark) * late;
    s.clock = s.beat === DARK ? (this.twice ? 0.8 + this.rng() * 0.5 : dark * (0.65 + this.rng() * 0.7)) : s.beat === CREAK ? B.creak * (this.twice ? 0.65 : 0.7 + this.rng() * 0.7) : g.n ? B.walk : B.light * (0.8 + this.rng() * 0.4);
    this.since = 0; this.caught.clear();
    S.do(s.beat === CREAK ? "creak" : s.beat === LIGHT ? "light" : "dark", "", 0, 0, 0, g.n);
  }
  /** Only for bots: how long everybody dares to go on after the creak. */
  private nerve = new Map<string, number>();

  /** The cat knows who needs it: it lies down on the coldest one. */
  private pet(dt: number): void {
    const S = this.sim, B = this.B, s = this.s;
    if (!this.cat) { if (s.timer > B.catFrom && this.order.length > 1) { this.cat = S.add("cat", { x: -s.r - 3, y: 1, z: 0, n: 1 }); S.do("cat", "", -s.r, 0); } return; }
    const c = this.cat, host = s.players.get(c.target);
    this.catFor += dt;
    if (host?.alive && !c.n) {
      c.x = host.x; c.v = Math.min(1, c.v + dt * 0.5);
      host.meter = Math.min(1, host.meter + B.catWarm * dt);
      // Until somebody makes them jump, or they are warm enough.
      if (host.tag === YELP || host.meter > B.catEnough || this.catFor > B.catStay) { c.target = ""; S.do("meow", "", c.x, 0); } else return;
    }
    if (!s.players.get(c.target)?.alive) {
      // Not somebody who does nothing at all: nobody gets a cat for sleeping.
      const best = this.order.filter((id) => id !== c.owner).map((id) => ({ id, v: s.players.get(id)!.meter + ((this.slack.get(id) ?? 0) > B.slack ? 2 : 0) })).sort((a, b) => a.v - b.v)[0];
      c.target = c.owner = best?.id ?? this.order[0] ?? ""; c.n = 1; this.catFor = 0;
    }
    const to = s.players.get(c.target); if (!to) return;
    const d = to.x - c.x; c.x += Math.sign(d) * Math.min(Math.abs(d), dt * 5.5);
    if (Math.abs(d) < 0.05) { c.n = 0; c.v = 0; this.catFor = 0; S.do("purr", c.target, c.x, 0); }
  }

  /** Two who pull at each other: whoever taps best wins a big piece, and the other one is pulled up straight. */
  private tug(dt: number): void {
    const S = this.sim, B = this.B, ids = this.order;
    for (let i = 0; i < ids.length; i++) {
      const id = ids[i], c = this.covers.get(id)!, other = ids[i + 1], p = this.s.players.get(id)!, q = this.s.players.get(other ?? "");
      let v = this.tugs.get(id) ?? 0;
      if (q && p.tag === RIGHT && q.tag === LEFT) {
        // -1 is won by the left one.
        v += (q.vz - p.vz) * 0.35 * dt; if (this.fresh.has(id)) v -= B.tug * this.taps.get(id)!.good * (1 + B.row * this.taps.get(id)!.row); if (this.fresh.has(other)) v += B.tug * this.taps.get(other)!.good * (1 + B.row * this.taps.get(other)!.row);
        if (Math.abs(v) >= 1) {
          const [win, lose] = v < 0 ? [id, other] : [other, id], a = this.covers.get(win)!, b = this.covers.get(lose)!, take = Math.min(b.v, 1 - a.v, B.tugWin), l = this.s.players.get(lose)!;
          a.v += take; b.v -= take; l.stun = Math.max(l.stun, B.tugLoss); l.tag = YELP; S.do("won", win, l.x, 0, v < 0 ? 0 : Math.PI); v = 0; S.say(this.s.players.get(win)!.x, 0, "Mine!", true, win);
        }
      } else v *= Math.max(0, 1 - dt * 4);
      this.tugs.set(id, v); c.a = Math.abs(v) < 0.01 ? 0 : v;
    }
  }

  /** A loose end slides back towards the next person if they keep pulling.
   * With three in bed, the middle one has two loose ends to tuck in. */
  private tuck(dt: number, inside: string, ...ends: string[]): void {
    const B = this.B, tap = this.taps.get(inside);
    if (!tap || (this.slack.get(inside) ?? 0) >= B.slack) return;
    const near = this.covers.get(inside)!;
    if (near.v >= 1) return;
    const share = Math.min((1 - near.v) / ends.length, B.edgeSlip * dt, B.pull * tap.good * dt);
    for (const id of ends) {
      const end = this.covers.get(id)!, take = Math.min(end.v, share);
      end.v -= take; near.v += take;
    }
  }

  step(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, now = s.timer;
    this.places(Math.min(1, dt * 6));
    for (const [id, c] of this.covers) if (!s.players.get(id)?.alive) { S.remove(c); this.covers.delete(id); }
    const ids = this.order, n = ids.length, of = (i: number) => this.covers.get(ids[i])!;
    // Between two taps your hands stay on it, long enough for the rhythm that pulls best.
    this.late.clear();
    for (const id of ids) { const p = s.players.get(id)!, t = this.taps.get(id), ago = t ? now - t.at : 9; if (p.tag === REST && p.stun <= 0 && t && ago < this.B.rhythm * 1.3) { p.tag = t.tag; if (ago > this.B.rhythm * 0.5) this.late.add(id); } }
    for (const id of ids) { this.calm.set(id, s.players.get(id)!.tag === REST ? (this.calm.get(id) ?? 0) + dt : 0); this.numb.set(id, Math.max(0, (this.numb.get(id) ?? 0) - dt)); }
    // A blanket that nobody holds slides off, to both sides. Only in the dark: in the light nobody can do anything about it.
    for (let i = 0; i < n; i++) {
      const id = ids[i], p = s.players.get(id)!, held = p.tag === LEFT || p.tag === RIGHT, k = held ? 0 : (this.slack.get(id) ?? 0) + (s.beat === DARK && p.stun <= 0 ? dt : 0), c = of(i), t = this.taps.get(id); this.slack.set(id, k);
      const slips = s.beat === DARK && p.stun <= 0 && k > B.slack && n > 1; c.n = slips ? SLIP : held && t && now - t.at < B.rhythm * 1.6 ? t.row : 0; if (!slips) continue;
      const near = [i - 1, i + 1].filter((j) => j >= 0 && j < n && of(j).v < 1), take = Math.min(c.v, B.slip * dt); c.v -= take; for (const j of near) of(j).v += take / near.length;
    }
    // Somebody comes to see whether everybody sleeps.
    this.visits(dt); this.pet(dt);
    if (s.beat === LIGHT && this.since > B.grace) for (const id of ids) { const p = s.players.get(id)!; if (p.tag !== REST && !this.late.has(id) && this.seen(p.x)) this.catch(id, p); }
    this.tug(dt);
    // Pulling: from the nearest one on that side who still has something. During the creak it goes much faster, for whoever dares.
    const greed = s.beat === CREAK ? B.greed : 1;
    for (let i = 0; i < n; i++) {
      const id = ids[i], p = s.players.get(id)!, dir = p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0;
      if (!dir) continue;
      let j = i + dir;
      while (j >= 0 && j < n && of(j).v <= 0.01) j += dir;
      if (j < 0 || j >= n) continue;
      const q = s.players.get(ids[j])!; if (Math.abs(j - i) === 1 && q.tag === (dir > 0 ? LEFT : RIGHT)) continue;
      const heave = this.fresh.has(id) ? B.heave * this.taps.get(id)!.good * (1 + B.row * this.taps.get(id)!.row) : 0;
      const take = Math.min(of(j).v, 1 - of(i).v, (B.pull * (0.5 + 0.5 * p.vz) * dt + heave) * greed * (q.tag === YELP ? 1.6 : 1));
      of(i).v += take; of(j).v -= take;
    }
    if (n === 3) this.tuck(dt, ids[1], ids[0], ids[2]);
    else if (n > 3) {
      this.tuck(dt, ids[1], ids[0]);
      this.tuck(dt, ids[n - 2], ids[n - 1]);
    }
    this.fresh.clear();
    // The blanket stays too small, also when somebody leaves.
    const want = n * (B.cover + (B.coverEnd - B.cover) * Math.min(1, now / B.time)), has = ids.reduce((a, _, i) => a + of(i).v, 0);
    for (let i = 0; i < n; i++) of(i).v = Math.max(0, Math.min(1, of(i).v + ((want - has) / n) * Math.min(1, dt * 2)));
    // Getting colder goes faster when there are more people left than there should be by now, and when the window blows open.
    const total = Math.max(2, S.all().length), planned = 1 + (total - 1) * (1 - Math.min(1, now / B.time) ** B.late), hurry = Math.max(0.3, Math.min(5, 1 + (n - planned) * (total > 4 ? 0.8 : 1.6))) * (now > B.storm ? B.stormCold : 1) * Math.min(1, B.mild + (1 - B.mild) * now / Math.max(0.1, B.learn));
    if (now > B.storm && now - dt <= B.storm) S.do("storm", "", 0, 0);
    for (const id of ids) {
      const p = s.players.get(id)!, v = this.covers.get(id)!.v;
      p.meter = Math.min(1, p.meter + (v > B.need ? (v - B.need) * B.warm : (v - B.need) * B.cold * hurry) * dt);
      p.score = Math.max(0, p.meter * 100);
      if (p.meter > 0) continue;
      p.meter = 0; p.score = now; S.out(id, "", "poof");
    }
    // At the end everybody counts in seconds.
    if (S.lastOnes() || now + dt >= this.limit) for (const [, p] of S.up()) p.score = now;
  }
  override get push(): number { return 0; }
  override rank(id: string, p: Player): number[] { return [this.sim.outAt(id), p.meter, 0]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const i = this.order.indexOf(id), v = (j: number) => (j < 0 || j >= this.order.length ? -1 : this.covers.get(this.order[j])?.v ?? -1), mine = v(i), s = this.s, tapped = b.goal === "tap"; b.goal = "";
    // The meanest moment for cold feet is when the door creaks. But then your own hands have to be still too.
    if (s.beat === CREAK && p.dashCd <= 0 && this.rng() < 0.12 + skill * 0.22) { b.mx = this.rng() < 0.5 ? -1 : 1; b.b = true; b.wait = 0; return; }
    // It pays to go on for a moment after the creak. How long is a gamble.
    if (s.beat === CREAK && this.since > (this.nerve.get(id) ?? 0) * this.B.creak * (1.1 - skill * 0.45)) return;
    // The torch is only dangerous where it shines, and where it is going.
    if (s.beat === LIGHT && (!this.guest.n || this.seen(p.x, 0.9 + (1 - skill) * (this.rng() - 0.3)) || this.since < 0.35)) return;
    // Is that the door, or a ghost?
    if (s.timer - this.lied < 1 && this.rng() < 0.6) return;
    // Falling asleep, instead of paying attention.
    if (this.rng() > 0.4 + skill * 0.6) return;
    const left = v(i - 1), right = v(i + 1), pulled = (j: number, t: number) => s.players.get(this.order[j] ?? "")?.tag === t;
    // A warm cat is worth lying still for.
    if (this.cat?.target === id && !this.cat.n && mine > 0.3 && this.rng() < skill) return;
    const fight = pulled(i - 1, RIGHT) ? -1 : pulled(i + 1, LEFT) ? 1 : 0;
    if (b.mood === 0 && p.vz > 0.5 + this.rng() * 0.4 && mine < 0.97) b.mood = 1;
    if (p.vz < 0.08 || mine > 0.99) b.mood = 0;
    // Pull back against whoever pulls at you, or else from whoever has most.
    const side = fight || (left + (this.rng() - 0.5) * (1.2 - skill) > right ? -1 : 1);
    b.mx = side; b.a = b.mood === 1 && !(tapped && this.rng() < 0.3 + skill * 0.6); if (b.a) b.goal = "tap";
    if (p.dashCd <= 0 && (mine < 0.35 || fight) && this.rng() < 0.04 + skill * 0.06) b.b = true;
  }
}

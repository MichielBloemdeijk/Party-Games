import type { Brain } from "../bots.ts";
import { float, stick, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Everybody lies next to each other: x is the place in the bed. state.beat = DARK, CREAK or LIGHT, state.clock = seconds left of that.
// Player: tag = REST, LEFT or RIGHT (where you pull from) or YELP (sitting up straight, for as long as `stun` lasts),
// meter = how warm you are, vz = how much strength you have left, both 0..1. dashCd = seconds until your feet are cold enough again.
// Thing "cover": the piece of blanket of `owner`. v = how much of them it covers, 0..1.
// Thing "cat": lies on `target`, and keeps whoever that is warm. n = 1 while it jumps.
export const REST = 0, LEFT = 1, RIGHT = 2, YELP = 3;
export const DARK = 0, CREAK = 1, LIGHT = 2;
export const WIDE = 1.3;

const tune = { tire: 2.6, rest: 1.8 };
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  // Whoever is scared by a ghost lets go for a moment.
  if (Math.hypot(p.vx, p.vy) > 1) p.stun = Math.max(p.stun, 0.7);
  p.vx = p.vy = p.mx = p.my = 0;
  if (G.frozen) { p.tag = REST; return; }
  const s = stick(cmd);
  if (Math.abs(s.x) > 0.25) p.aim = s.x < 0 ? Math.PI : 0;
  // After letting go you need some strength before you can pull again.
  const pull = cmd.a && p.stun <= 0 && p.vz > (p.tag === LEFT || p.tag === RIGHT ? 0 : 0.2);
  p.stun = Math.max(0, p.stun - dt); p.dashCd = Math.max(0, p.dashCd - dt);
  p.tag = p.stun > 0 ? YELP : pull ? (Math.cos(p.aim) < 0 ? LEFT : RIGHT) : REST;
  p.vz = Math.max(0, Math.min(1, p.vz + (pull ? -dt / tune.tire : dt / tune.rest)));
};
export const blanketMoves: Moves = {
  step,
  ground(s, c) { Object.assign(tune, { tire: c.blanket.main.tire, rest: c.blanket.main.rest }); return { r: s.r, edge: "open" }; },
};

/** Everybody in one bed, and the blanket is too small. Don't get caught pulling. */
export class Blanket extends Mini {
  private get B() { return this.sim.content.blanket.main; }
  get limit() { return this.B.time + 12; }
  private order: string[] = [];
  private covers = new Map<string, Thing>();
  private caught = new Set<string>();
  private since = 0;
  /** Seconds that everybody lies still already, and until they can feel cold feet again. */
  private calm = new Map<string, number>(); private numb = new Map<string, number>();
  private cat: Thing | null = null; private catFor = 0;

  begin(): void { this.s.r = Math.max(3, (this.sim.all().length * WIDE) / 2 + 0.8); this.s.beat = DARK; this.s.clock = this.B.dark; }
  override spot(n: number, of: number) { return { x: (n - (of - 1) / 2) * WIDE, y: 0, aim: 0 }; }
  override ready(): void {
    const all = this.sim.all(), at = all.map((_, i) => i).sort(() => this.rng() - 0.5);
    this.order = at.map((i) => all[i][0]);
    for (const [id, p] of all) { p.meter = 1; p.vz = 1; p.dashCd = this.B.feetPause * 0.6; this.covers.set(id, this.sim.add("cover", { owner: id, v: this.B.cover })); }
    this.places(1);
  }
  /** Whoever is left lies together in the middle. */
  private places(k: number): void {
    this.order = this.order.filter((id) => this.s.players.get(id)?.alive);
    this.order.forEach((id, i) => { const p = this.s.players.get(id)!; p.x += ((i - (this.order.length - 1) / 2) * WIDE - p.x) * k; p.y = 0; });
  }

  /** Cold feet against whoever lies next to you. They sit up and let go, and that is a bad moment when the door opens. The colder you are, the better it works. */
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (!pressed.b || p.dashCd > 0 || p.stun > 0) return;
    const S = this.sim, B = this.B, dir = Math.cos(p.aim) < 0 ? -1 : 1, i = this.order.indexOf(id), at = this.order[i + dir] ? dir : -dir, other = this.order[i + at], q = this.s.players.get(other ?? "");
    p.dashCd = B.feetPause;
    if (this.s.beat === LIGHT && this.since > B.grace) this.catch(id, p);
    if (!q || (this.numb.get(other) ?? 0) > 0) { S.do("feet", id, p.x, p.y, at < 0 ? Math.PI : 0, 0); return; }
    const cold = 1 - p.meter, warmth = Math.min(q.meter - 0.02, B.feetWarm * (0.6 + cold)), mine = this.covers.get(id)!, his = this.covers.get(other)!, take = Math.min(his.v, 1 - mine.v, B.feetTake);
    q.stun = Math.max(q.stun, B.yelp * (0.75 + cold * 0.6)); q.tag = YELP; this.numb.set(other, B.feetPause * 0.7);
    if (warmth > 0) { q.meter -= warmth; p.meter = Math.min(1, p.meter + warmth); }
    mine.v += take; his.v -= take;
    S.do("feet", id, q.x, q.y, at < 0 ? Math.PI : 0, 1); S.say(q.x, q.y, "Cold feet!", false, other);
  }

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
    this.sim.do("caught", id, p.x, p.y); this.sim.say(p.x, p.y, "Caught!", false, id);
  }

  /** The door: a creak, light, and dark again. Sometimes it opens once more right after closing, for whoever was too happy. */
  private again = false;
  private visits(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, late = Math.min(1, s.timer / B.time);
    s.clock -= dt; this.since += dt;
    if (s.clock > 0) return;
    s.beat = s.beat === DARK ? CREAK : s.beat === CREAK ? LIGHT : DARK;
    if (s.beat === DARK) this.again = !this.again && s.timer > 12 && this.rng() < B.again;
    s.clock = s.beat === DARK ? (this.again ? 0.8 + this.rng() * 0.5 : B.dark * (0.6 + this.rng() * 0.8)) : s.beat === CREAK ? B.creak * (this.again ? 0.7 : 0.8 + this.rng() * 0.5) * (1 - 0.2 * late) : B.light * (0.8 + this.rng() * 0.4);
    this.since = 0; this.caught.clear();
    S.do(s.beat === CREAK ? "creak" : s.beat === LIGHT ? "light" : "dark", "", 0, 0);
  }

  /** The cat lies down on whoever lies still. */
  private pet(dt: number): void {
    const S = this.sim, B = this.B, s = this.s;
    if (!this.cat) { if (s.timer > B.catFrom && this.order.length > 1) { this.cat = S.add("cat", { x: -s.r - 3, y: 1, z: 0, n: 1 }); S.do("cat", "", -s.r, 0); } return; }
    const c = this.cat, host = s.players.get(c.target);
    this.catFor += dt;
    if (host?.alive && !c.n) {
      c.x = host.x; c.v = Math.min(1, c.v + dt * 0.5);
      if (host.tag === REST) host.meter = Math.min(1, host.meter + B.catWarm * dt);
      // Whoever moves too much loses it.
      const still = this.calm.get(c.target) ?? 0;
      if ((still < 0.02 && this.catFor > 0.8 && this.rng() < dt * 5) || host.tag === YELP || this.catFor > B.catStay) { c.target = ""; S.do("meow", "", c.x, 0); } else return;
    }
    if (!s.players.get(c.target)?.alive) {
      // The calmest one, and rather somebody who needs it.
      const best = this.order.filter((id) => id !== c.owner).map((id) => ({ id, v: Math.min(4, this.calm.get(id) ?? 0) + (1 - s.players.get(id)!.meter) * 5 })).sort((a, b) => b.v - a.v)[0];
      c.target = c.owner = best?.id ?? this.order[0] ?? ""; c.n = 1; this.catFor = 0;
    }
    const to = s.players.get(c.target); if (!to) return;
    const d = to.x - c.x; c.x += Math.sign(d) * Math.min(Math.abs(d), dt * 5.5);
    if (Math.abs(d) < 0.05) { c.n = 0; c.v = 0; this.catFor = 0; S.do("purr", c.target, c.x, 0); }
  }

  step(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, now = s.timer;
    this.places(Math.min(1, dt * 6));
    for (const [id, c] of this.covers) if (!s.players.get(id)?.alive) { S.remove(c); this.covers.delete(id); }
    const ids = this.order, n = ids.length, of = (i: number) => this.covers.get(ids[i])!;
    for (const id of ids) { this.calm.set(id, s.players.get(id)!.tag === REST ? (this.calm.get(id) ?? 0) + dt : 0); this.numb.set(id, Math.max(0, (this.numb.get(id) ?? 0) - dt)); }
    // Somebody comes to see whether everybody sleeps.
    this.visits(dt); this.pet(dt);
    if (s.beat === LIGHT && this.since > B.grace) for (const id of ids) { const p = s.players.get(id)!; if (p.tag !== REST) this.catch(id, p); }
    // Pulling: from the nearest one on that side who still has something.
    for (let i = 0; i < n; i++) {
      const p = s.players.get(ids[i])!, dir = p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0;
      if (!dir) continue;
      let j = i + dir;
      while (j >= 0 && j < n && of(j).v <= 0.01) j += dir;
      if (j < 0 || j >= n) continue;
      const q = s.players.get(ids[j])!, holds = q.tag === (dir > 0 ? LEFT : RIGHT) ? 0.35 : q.tag === YELP ? 1.6 : 1;
      const take = Math.min(of(j).v, 1 - of(i).v, B.pull * (0.55 + 0.45 * p.vz) * holds * dt);
      of(i).v += take; of(j).v -= take;
    }
    // The blanket stays too small, also when somebody leaves.
    const want = n * (B.cover + (B.coverEnd - B.cover) * Math.min(1, now / B.time)), has = ids.reduce((a, _, i) => a + of(i).v, 0);
    for (let i = 0; i < n; i++) of(i).v = Math.max(0, Math.min(1, of(i).v + ((want - has) / n) * Math.min(1, dt * 2)));
    // Getting colder goes faster when there are more people left than there should be by now, and when the window blows open.
    const total = Math.max(2, S.all().length), planned = 1 + (total - 1) * (1 - Math.min(1, now / B.time) ** B.late), hurry = Math.max(0.4, Math.min(5, 1 + (n - planned) * (total > 4 ? 0.8 : 1.6))) * (now > B.storm ? B.stormCold : 1);
    if (now > B.storm && now - dt <= B.storm) S.do("storm", "", 0, 0);
    for (const id of ids) {
      const p = s.players.get(id)!, v = this.covers.get(id)!.v;
      p.meter = Math.min(1, p.meter + (v > B.need ? (v - B.need) * B.warm : (v - B.need) * B.cold * hurry) * dt);
      p.score = Math.max(0, p.meter * 100);
      if (p.meter <= 0) { p.meter = 0; S.out(id, "", "poof"); }
    }
  }
  override get push(): number { return 0; }
  override rank(id: string, p: Player): number[] { return [this.sim.outAt(id), p.meter, 0]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const i = this.order.indexOf(id), v = (j: number) => (j < 0 || j >= this.order.length ? -1 : this.covers.get(this.order[j])?.v ?? -1), mine = v(i), s = this.s;
    // wait: how long the reaction to a creak still takes
    if (s.beat === DARK) b.wait = this.rng() < 0.03 + (1 - skill) * 0.5 ? 2 : 0;
    // The meanest moment for cold feet is when the door creaks. But then your own hands have to be still too.
    else if (s.beat === CREAK && p.dashCd <= 0 && this.rng() < 0.12 + skill * 0.22) { b.mx = this.rng() < 0.5 ? -1 : 1; b.b = true; b.wait = 0; return; }
    else if (s.beat === LIGHT || b.wait <= 0 || this.rng() < skill * 0.5) { b.wait = 0; return; }
    // Is that the door, or a ghost?
    if (s.timer - this.lied < 1 && this.rng() < 0.6) { b.a = false; return; }
    // Falling asleep, instead of paying attention.
    if (this.rng() > 0.35 + skill * 0.65) { b.a = false; return; }
    const left = v(i - 1), right = v(i + 1), pulled = (j: number, t: number) => s.players.get(this.order[j] ?? "")?.tag === t;
    // A warm cat is worth lying still for.
    if (this.cat?.target === id && !this.cat.n && mine > 0.3 && this.rng() < skill) return;
    if (b.mood === 0 && p.vz > 0.5 + this.rng() * 0.4 && mine < 0.97) b.mood = 1;
    if (p.vz < 0.08 || mine > 0.99) b.mood = 0;
    // Pull back against whoever pulls at you, or else from whoever has most.
    const side = pulled(i - 1, RIGHT) ? -1 : pulled(i + 1, LEFT) ? 1 : left + (this.rng() - 0.5) * (1.2 - skill) > right ? -1 : 1;
    b.mx = side; b.a = b.mood === 1 && (s.clock > 0 || this.rng() > skill);
    if (p.dashCd <= 0 && (mine < 0.35 || pulled(i + side, side < 0 ? RIGHT : LEFT)) && this.rng() < 0.04 + skill * 0.06) b.b = true;
  }
}

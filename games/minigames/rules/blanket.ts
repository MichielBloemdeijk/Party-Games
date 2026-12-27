import type { Brain } from "../bots.ts";
import { float, stick, type Step } from "../move.ts";
import type { Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Everybody lies next to each other: x is the place in the bed. state.beat = DARK, CREAK or LIGHT, state.clock = seconds left of that.
// Player: tag = REST, LEFT or RIGHT (where you pull from), meter = how warm you are, vz = how much strength you have left, both 0..1.
// Thing "cover": the piece of blanket of `owner`. v = how much of them it covers, 0..1.
export const REST = 0, LEFT = 1, RIGHT = 2;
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
  const pull = cmd.a && p.stun <= 0 && p.vz > (p.tag ? 0 : 0.2);
  p.stun = Math.max(0, p.stun - dt);
  p.tag = pull ? (Math.cos(p.aim) < 0 ? LEFT : RIGHT) : REST;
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

  begin(): void { this.s.r = Math.max(3, (this.sim.all().length * WIDE) / 2 + 0.8); this.s.beat = DARK; this.s.clock = this.B.dark; }
  override spot(n: number, of: number) { return { x: (n - (of - 1) / 2) * WIDE, y: 0, aim: 0 }; }
  override ready(): void {
    const all = this.sim.all(), at = all.map((_, i) => i).sort(() => this.rng() - 0.5);
    this.order = at.map((i) => all[i][0]);
    for (const [id, p] of all) { p.meter = 1; p.vz = 1; this.covers.set(id, this.sim.add("cover", { owner: id, v: this.B.cover })); }
    this.places(1);
  }
  /** Whoever is left lies together in the middle. */
  private places(k: number): void {
    this.order = this.order.filter((id) => this.s.players.get(id)?.alive);
    this.order.forEach((id, i) => { const p = this.s.players.get(id)!; p.x += ((i - (this.order.length - 1) / 2) * WIDE - p.x) * k; p.y = 0; });
  }

  /** A ghost can make the door creak. Whoever believes it lets go. */
  private lied = -9;
  override haunt(id: string, p: Player): void {
    if (this.s.beat !== DARK || this.s.timer < this.lied + 4) return this.sim.boo(id, p);
    this.lied = this.s.timer;
    this.sim.do("lie", id, p.x, p.y);
  }

  step(dt: number): void {
    const S = this.sim, B = this.B, s = this.s, now = s.timer;
    this.places(Math.min(1, dt * 6));
    for (const [id, c] of this.covers) if (!s.players.get(id)?.alive) { S.remove(c); this.covers.delete(id); }
    const ids = this.order, n = ids.length, of = (i: number) => this.covers.get(ids[i])!;
    // Somebody comes to see whether everybody sleeps.
    s.clock -= dt; this.since += dt;
    if (s.clock <= 0) {
      s.beat = s.beat === DARK ? CREAK : s.beat === CREAK ? LIGHT : DARK;
      s.clock = s.beat === DARK ? B.dark * (0.6 + this.rng() * 0.8) : s.beat === CREAK ? B.creak * (0.8 + this.rng() * 0.5) : B.light;
      this.since = 0; this.caught.clear();
      S.do(s.beat === CREAK ? "creak" : s.beat === LIGHT ? "light" : "dark", "", 0, 0);
    }
    if (s.beat === LIGHT && this.since > B.grace) for (const id of ids) {
      const p = s.players.get(id)!;
      if (!p.tag || this.caught.has(id)) continue;
      this.caught.add(id);
      p.meter -= B.caught; p.stun = B.light; p.tag = REST;
      const c = this.covers.get(id)!; c.v *= 0.4;
      S.do("caught", id, p.x, p.y); S.say(p.x, p.y, "Caught!", false, id);
    }
    // Pulling: from the nearest one on that side who still has something.
    for (let i = 0; i < n; i++) {
      const p = s.players.get(ids[i])!, dir = p.tag === LEFT ? -1 : p.tag === RIGHT ? 1 : 0;
      if (!dir) continue;
      let j = i + dir;
      while (j >= 0 && j < n && of(j).v <= 0.01) j += dir;
      if (j < 0 || j >= n) continue;
      const q = s.players.get(ids[j])!, holds = q.tag === (dir > 0 ? LEFT : RIGHT) ? 0.35 : 1;
      const take = Math.min(of(j).v, 1 - of(i).v, B.pull * (0.55 + 0.45 * p.vz) * holds * dt);
      of(i).v += take; of(j).v -= take;
    }
    // The blanket stays too small, also when somebody leaves.
    const want = n * (B.cover + (B.coverEnd - B.cover) * Math.min(1, now / B.time)), has = ids.reduce((a, _, i) => a + of(i).v, 0);
    for (let i = 0; i < n; i++) of(i).v = Math.max(0, Math.min(1, of(i).v + ((want - has) / n) * Math.min(1, dt * 2)));
    // Getting colder goes faster when there are more people left than there should be by now.
    const total = Math.max(2, S.all().length), planned = 1 + (total - 1) * (1 - Math.min(1, now / B.time) ** B.late), hurry = Math.max(0.4, Math.min(5, 1 + (n - planned) * (total > 4 ? 0.8 : 1.6)));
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
    const i = this.order.indexOf(id), v = (j: number) => (j < 0 || j >= this.order.length ? -1 : this.covers.get(this.order[j])?.v ?? -1), mine = v(i);
    // wait: how long the reaction to a creak still takes
    if (this.s.beat === DARK) b.wait = this.rng() < 0.03 + (1 - skill) * 0.5 ? 2 : 0;
    else if (this.s.beat === LIGHT || b.wait <= 0 || this.rng() < skill * 0.5) { b.wait = 0; return; }
    // Is that the door, or a ghost?
    if (this.s.timer - this.lied < 1 && this.rng() < 0.6) { b.a = false; return; }
    // Falling asleep, instead of paying attention.
    if (this.rng() > 0.35 + skill * 0.65) { b.a = false; return; }
    const left = v(i - 1), right = v(i + 1), pulled = (j: number, t: number) => this.s.players.get(this.order[j] ?? "")?.tag === t;
    if (b.mood === 0 && p.vz > 0.5 + this.rng() * 0.4 && mine < 0.97) b.mood = 1;
    if (p.vz < 0.08 || mine > 0.99) b.mood = 0;
    // Pull back against whoever pulls at you, or else from whoever has most.
    const side = pulled(i - 1, RIGHT) ? -1 : pulled(i + 1, LEFT) ? 1 : left + (this.rng() - 0.5) * (1.2 - skill) > right ? -1 : 1;
    b.mx = side; b.a = b.mood === 1 && (this.s.clock > 0 || this.rng() > skill);
  }
}

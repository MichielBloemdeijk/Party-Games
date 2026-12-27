import type { Brain } from "../bots.ts";
import { float, sizeOf, stick, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Seen from the side: x is left and right, z is height, and y is always 0. state.r = half the width.
// state.beat = how many photos there are, state.clock = seconds until the next one, or below 0 while everybody looks at the last one.
// Player: tag = your number, from 1, hold = whom you stand on ("floor" or "box" too, "" in the air), dashCd = seconds until the next push, meter = how many stand on you.
// Thing "frame": what is in the picture, x and r. Thing "box": something to climb on, z = how high it is.
/** How tall somebody is for whoever stands on them, at normal size. */
export const TALL = 1.32;
const GRAVITY = 27;

/** The highest thing below your feet, and who that is. */
function below(p: { x: number; z: number; tag: number }, G: Ground, drop = 0.12): { top: number; on: NonNullable<Ground["people"]>[number] | null; box: boolean } {
  const r = sizeOf(G.world), tall = TALL * G.world.size;
  let top = 0, on = null, box = false;
  for (const b of G.solids ?? []) if (Math.abs(b.x - p.x) < b.r + r * 0.6 && b.y <= p.z + drop && b.y > top) { top = b.y; box = true; }
  for (const q of G.people ?? []) if (q.alive && q.tag !== p.tag && Math.abs(q.x - p.x) < r * 1.5 && q.z + tall <= p.z + drop && q.z + tall > top) { top = q.z + tall; on = q; box = false; }
  return { top, on, box };
}
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  p.stun = Math.max(0, p.stun - dt); p.dashCd = Math.max(0, p.dashCd - dt); p.y = 0; p.my = p.vy = 0;
  if (G.frozen || G.still) { p.mx = 0; return; }
  const W = G.world, s = stick(cmd), free = p.stun <= 0, r = sizeOf(W), under = below(p, G), down = p.z <= under.top + 0.02 && p.vz <= 0;
  if (free && Math.abs(s.x) > 0.2) p.aim = s.x < 0 ? Math.PI : 0;
  const most = W.accel * (down ? W.grip : 0.45) * dt, want = (free ? s.x : 0) * W.speed * p.pace - p.mx;
  p.mx += Math.max(-most, Math.min(most, want));
  // Standing on somebody means going where they go. Unless they are pushed away from under you.
  const ride = down && under.on && Math.abs(under.on.vx) < 3 ? under.on.mx : 0;
  p.x += (p.mx + ride + p.vx) * dt; p.vx *= Math.exp(-W.decay * dt);
  if (down && free && cmd.a) p.vz = 9.3 * Math.sqrt(Math.max(0.8, W.size)) * (p.meter ? 0.72 : 1);
  if (!down || p.vz > 0) {
    p.vz -= GRAVITY * dt;
    const next = p.z + p.vz * dt;
    p.z = p.vz <= 0 && next <= under.top ? under.top : next;
    if (p.z === under.top && p.vz <= 0) p.vz = 0;
  } else { p.z = under.top; p.vz = 0; }
  p.x = Math.max(r - G.r, Math.min(G.r - r, p.x));
};
export const photoMoves: Moves = {
  step,
  ground: (s) => ({ r: s.r, edge: "open", still: s.clock < 0, people: [...s.players.values()].filter((p) => p.inGame), solids: [...s.things.values()].filter((t) => t.kind === "box").map((t) => ({ x: t.x, y: t.z, r: t.r })) }),
};

/** The highest head in the picture gets most. There is nothing to climb on, except each other. */
export class Photo extends Mini {
  private get P() { return this.sim.content.photo.main; }
  get limit() { return this.P.first + this.P.every * this.P.photos + this.P.look * this.P.photos + 2; }
  private frame!: Thing;
  private box!: Thing;
  private done = -1;

  begin(): void {
    this.s.r = Math.max(6.5, this.sim.fit(this.P.stage));
    this.frame = this.sim.add("frame", { r: this.P.frame * Math.max(0.85, this.s.r / this.P.stage) });
    this.box = this.sim.add("box", { r: 0.7, z: 0.85 });
    this.s.clock = this.P.first; this.aim();
  }
  override spot(n: number, of: number) { return { x: (n - (of - 1) / 2) * Math.min(1.6, (this.s.r * 1.8) / Math.max(1, of - 1)), y: 0, aim: 0 }; }
  override ready(): void { this.sim.all().forEach(([, p], i) => { p.tag = i + 1; p.hold = "floor"; }); }
  /** Sliding here only stops by itself, not by walking. */
  override get push(): number { return this.sim.W.decay * this.sim.W.push; }
  /** Not when there is no time left to get back into the picture. */
  override fair(): boolean { return this.s.clock > 4.2; }
  /** Where the next picture is. Everybody can see that, and run. */
  private aim(): void {
    const most = this.s.r - this.frame.r, last = this.s.beat >= this.P.photos - 1, was = this.frame.x;
    for (let i = 0; i < 12; i++) { this.frame.x = last ? 0 : (this.rng() * 2 - 1) * most; if (Math.abs(this.frame.x - was) > most * 0.5) break; }
    this.frame.n = last ? 1 : 0;
    this.box.x = Math.max(1 - this.s.r, Math.min(this.s.r - 1, this.frame.x + (this.rng() * 2 - 1) * this.frame.r * 0.7));
    this.sim.do("aim", "", this.frame.x, 0);
  }
  /** What a head at this height is worth. */
  worth(z: number): number { return Math.round(this.P.low + (z / (TALL * this.sim.W.size)) * this.P.head); }
  private inside(p: Player): boolean { return Math.abs(p.x - this.frame.x) < this.frame.r; }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (this.s.clock < 0 || !pressed.b || p.dashCd > 0 || p.stun > 0) return;
    const P = this.P, S = this.sim, side = Math.cos(p.aim) < 0 ? -1 : 1;
    p.dashCd = P.pause;
    let hit = false;
    for (const [o, q] of S.up()) {
      const dx = (q.x - p.x) * side;
      if (o === id || dx < -0.2 || dx > P.reach || Math.abs(q.z - p.z) > 1.1) continue;
      q.vx += side * P.push * S.W.push; q.vz = 3; q.z += 0.02; q.stun = 0.35; hit = true;
      S.emit({ k: "hit", id: o, x: q.x, y: q.z, a: side < 0 ? Math.PI : 0, power: 1.5 });
    }
    S.do(hit ? "push" : "miss", id, p.x, p.z, p.aim);
  }
  /** People on top of each other don't bump, only next to each other. */
  override apart(a: Player, b: Player): boolean { return Math.abs(a.z - b.z) > TALL * this.sim.W.size * 0.8 || this.s.clock < 0; }

  step(dt: number): void {
    const S = this.sim, P = this.P, s = this.s, all = S.up(), G = S.ground();
    // Who stands on whom, and who has to carry that.
    for (const [, p] of all) { p.y = 0; p.meter = 0; }
    for (const [id, p] of all) {
      const u = below(p, G), was = p.hold;
      p.hold = p.z > u.top + 0.03 || p.vz > 0 ? "" : u.on ? all.find(([, q]) => q.tag === u.on!.tag)?.[0] ?? "floor" : u.box ? "box" : "floor";
      if (p.hold.length && was !== p.hold && s.players.has(p.hold)) S.do("step", id, p.x, p.z);
    }
    for (const [, p] of all) { const q = s.players.get(p.hold); if (q) q.meter++; }
    for (const [id, p] of all) {
      p.pace = p.meter ? Math.max(0.4, 1 - p.meter * 0.3) : 1;
      // Whoever jumps with somebody on their head throws them off.
      if (p.vz > 4 && p.meter) for (const [, q] of all) if (q.hold === id) { q.vz = 6.5; q.vx += (this.rng() < 0.5 ? -1 : 1) * 4; q.z += 0.03; q.hold = ""; }
    }
    const before = s.clock;
    s.clock -= dt;
    for (const n of [3, 2, 1]) if (before > n && s.clock <= n) S.do("tick", "", 0, 0, 0, n);
    if (before > 0 && s.clock <= 0) this.flash(all);
    if (s.clock < -P.look) {
      if (s.beat >= P.photos) { this.done = s.timer; s.clock = 9; } else { s.clock = P.every; this.aim(); }
    }
  }
  private flash(all: [string, Player][]): void {
    const S = this.sim, P = this.P, last = this.frame.n === 1, more = last ? 2 : 1, good = all.filter(([, p]) => this.inside(p) && p.hold);
    this.s.clock = -0.001;
    const top = [...good].sort((x, y) => y[1].z - x[1].z)[0], alone = top && top[1].z > 0.5 && good.filter(([, p]) => p.z > top[1].z - 0.3).length === 1;
    for (const [id, p] of all) {
      if (!this.inside(p)) continue;
      // In the air is blurry.
      if (!p.hold) { S.say(p.x, p.z, "Blurry!", false, id); continue; }
      const crown = alone && id === top[0];
      const won = (this.worth(p.z) + (crown ? P.top : 0)) * more;
      S.give(id, won, ""); S.say(p.x, p.z, `+${won}`, true, id);
      if (crown) S.do("top", id, p.x, p.z);
    }
    this.s.beat++;
    S.do("flash", alone ? top[0] : "", this.frame.x, 0, 0, this.s.beat);
  }
  override over(): boolean { return this.done >= 0; }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const s = this.s, S = this.sim, tall = TALL * S.W.size, F = this.frame, air = p.hold === "", others = S.up().filter(([o]) => o !== id).map(([o, q]) => ({ o, q, dx: q.x - p.x, d: Math.abs(q.x - p.x) }));
    if (s.clock < 0) return;
    const inside = Math.abs(p.x - F.x) < F.r * 0.8, high = p.z > tall * 0.6;
    // Going up: onto somebody whose head can be reached from here, best close by and in the picture.
    if (this.rng() < 0.12 || !b.goal) {
      const steps = [...others.filter(({ q, o }) => p.hold !== o && q.hold !== id && q.z + tall > p.z + 0.4 && q.z + tall - p.z < 1.5 && Math.abs(q.x - F.x) < F.r).map((o) => ({ o: o.o, v: o.q.z * (0.5 + skill) - o.d * 0.5 + this.rng() * 2 })), ...(p.z < 0.4 ? [{ o: "box", v: 0.6 - Math.abs(this.box.x - p.x) * 0.5 + this.rng() }] : [])].sort((x, y) => y.v - x.v);
      b.goal = this.rng() < 0.35 + skill * 0.6 ? steps[0]?.o ?? "" : "";
    }
    const to = b.goal === "box" ? this.box.x : s.players.get(b.goal)?.x, dx = (to ?? F.x + Math.sin(p.tag * 2.4) * F.r * 0.6) - p.x;
    // Up here and nearly time: stand still.
    if (high && inside && s.clock < 1.6 + this.rng() * 0.8) { const q = s.players.get(p.hold); if (q) b.mx = Math.max(-0.5, Math.min(0.5, (q.x - p.x) * 2)); return; }
    b.mx = Math.max(-1, Math.min(1, dx * 1.6));
    // A jump takes time, and in the air you are blurry. Not everybody thinks of that.
    const late = 0.75 + skill * 0.75;
    const near = others.filter(({ q, d }) => d < this.P.reach && Math.abs(q.z - p.z) < 1).sort((x, y) => x.d - y.d)[0];
    if (to !== undefined && !air && Math.abs(dx) < 1.7 && Math.abs(dx) > 0.2 && s.clock > late && this.rng() < 0.4 + skill * 0.4) b.a = true;
    // Somebody on your head, or somebody higher next to you: that can't be.
    if (p.meter > 0 && s.clock > late && this.rng() < 0.02 + skill * 0.1) b.a = true;
    if (near && p.dashCd <= 0 && (high || near.q.meter > 0) && this.rng() < (s.clock < 2.5 ? 0.06 + skill * 0.2 : 0.04)) { b.mx = Math.sign(near.dx) * 0.5; b.b = true; b.a = false; }
  }
}

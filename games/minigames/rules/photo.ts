import type { Brain } from "../bots.ts";
import { float, sizeOf, stick, type Ground, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import type { Entry } from "../spec.ts";
import { Mini, type Moves } from "./mini.ts";

// Seen from the side: x is left and right, z is height, and y is always 0. state.r = half the width.
// state.beat = how many photos there are, state.clock = seconds until the next one, or below 0 while everybody looks at the last one, and from ALBUM down while they look at all of them.
// Player: tag = your number, from 1, hold = whom you stand on ("floor" or "box" too, "" in the air), dashCd = seconds until the next push, meter = how many stand on you.
// Thing "frame": what is in the picture, x and r. v = what the photographer wants, one of WISHES. n = 1 when it counts double. owner = who was the best at the flash.
// Thing "box": something to climb on, z = how high it is.
/** How tall somebody is for whoever stands on them, at normal size. */
export const TALL = 1.32;
const GRAVITY = 27;
/** What the photographer can want. */
export const CLIMB = 0, JUMP = 1, ALONE = 2, MIDDLE = 3, HIDE = 4;
/** The clock starts here when all photos are taken and the album opens. */
export const ALBUM = -50;

export const inFrame = (p: Pick<Player, "x">, f: Pick<Thing, "x" | "r">) => Math.abs(p.x - f.x) < f.r;

/** What everybody would get if the picture was taken right now, and who is the best. The viewfinder and the shutter both use this. */
export function judge(players: Iterable<[string, Player]>, f: Thing, P: Entry<"photo">, size: number): { points: Map<string, number>; top: string } {
  const points = new Map<string, number>(), inside: [string, Player][] = [], standing = new Map<string, Player>();
  for (const e of players) if (e[1].inGame && e[1].alive) { points.set(e[0], 0); standing.set(...e); if (inFrame(e[1], f)) inside.push(e); }
  let top = "";
  if (f.v === CLIMB || f.v === JUMP) {
    // Highest wins, but only when it is clear who that is.
    let high = 0, second = 0;
    for (const [id, p] of inside) if (f.v === JUMP ? !p.hold : p.hold) { if (p.z > high) { second = high; high = p.z; top = id; } else second = Math.max(second, p.z); }
    if (high < 0.5 || high - second < (f.v === JUMP ? 0.08 : 0.3)) top = "";
    for (const [id, p] of inside) if (f.v === JUMP ? !p.hold : p.hold) points.set(id, (f.v === JUMP ? P.air : Math.round(P.low + (p.z / (TALL * size)) * P.head)) + (id === top ? P.top : 0));
    // Whoever carries a tower earned something as well: everybody above counts for everybody below.
    if (f.v === CLIMB) for (const [, p] of inside) for (let on = standing.get(p.hold), k = 0; on && k < 12; on = standing.get(on.hold), k++) for (const [id, q] of inside) if (q === on) points.set(id, points.get(id)! + P.carry);
  } else if (f.v === HIDE) {
    // The only picture that you don't want to be in.
    for (const id of points.keys()) if (!inside.some(([o]) => o === id)) points.set(id, P.hide);
  } else if (f.v === ALONE) {
    for (const [id] of inside) points.set(id, Math.max(1, Math.round(P.pot / inside.length)));
    if (inside.length === 1) top = inside[0][0];
  } else {
    // Rank by distance, keeping a dead heat together even across the centre line.
    const distance = (p: Player) => Math.abs(p.x - f.x);
    inside.sort(([, a], [, b]) => distance(a) - distance(b));
    let rank = 0;
    for (const [i, [id, p]] of inside.entries()) {
      if (distance(p) - distance(inside[rank][1]) > P.tie) rank = i;
      points.set(id, Math.max(1, P.middle - rank * 2));
      if (!i) top = id;
      else if (!rank) top = "";
    }
  }
  if (f.n) for (const [id, n] of points) points.set(id, n * 2);
  return { points, top };
}

/** The highest thing below your feet, and who that is. */
function below(p: { x: number; z: number; tag: number }, G: Ground, drop = 0.12): { top: number; on: NonNullable<Ground["people"]>[number] | null; box: boolean } {
  const r = sizeOf(G.world), tall = TALL * G.world.size;
  let top = 0, on = null, box = false;
  for (const b of G.solids ?? []) if (Math.abs(b.x - p.x) < b.r + r * 0.6 && b.y <= p.z + drop && b.y > top) { top = b.y; box = true; }
  for (const q of G.people ?? []) if (q.alive && q.tag !== p.tag && Math.abs(q.x - p.x) < r * 1.5 && q.z + tall <= p.z + drop && q.z + tall > top) { top = q.z + tall; on = q; box = false; }
  return { top, on, box };
}
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) {
    if (p.ghost) { float(p, cmd, G, dt); p.y = p.my = 0; }
    return;
  }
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

/** A photographer who wants something else in every picture: climb, jump, be alone, be in the middle, or not be there at all. */
export class Photo extends Mini {
  private get P() { return this.sim.content.photo.main; }
  get limit() { return this.P.first + this.P.every * this.P.photos + this.P.look * this.P.photos + this.P.album + 2; }
  private frame!: Thing;
  private box!: Thing;
  private done = -1;
  private wishes: number[] = [];
  private slide = 0;

  begin(): void {
    this.s.r = Math.max(6.5, this.sim.fit(this.P.stage));
    this.frame = this.sim.add("frame", { r: this.wide });
    this.box = this.sim.add("box", { r: 0.7, z: 0.85 });
    // It starts and ends with a tower. In between everything comes by before anything comes back.
    while (this.wishes.length < Math.max(0, this.P.photos - 2)) {
      const all = [JUMP, ALONE, MIDDLE, HIDE]; for (let i = all.length - 1; i > 0; i--) { const j = Math.floor(this.rng() * (i + 1)); [all[i], all[j]] = [all[j], all[i]]; }
      if (all[0] === this.wishes.at(-1)) all.push(all.shift()!);
      this.wishes.push(...all);
    }
    this.wishes = [CLIMB, ...this.wishes.slice(0, Math.max(0, this.P.photos - 2)), CLIMB];
    this.s.clock = this.P.first; this.aim();
  }
  private get wide(): number { return this.P.frame * Math.max(0.85, this.s.r / this.P.stage); }
  override spot(n: number, of: number) { return { x: (n - (of - 1) / 2) * Math.min(1.6, (this.s.r * 1.8) / Math.max(1, of - 1)), y: 0, aim: 0 }; }
  override ready(): void { this.sim.all().forEach(([, p], i) => { p.tag = i + 1; p.hold = "floor"; }); }
  /** Sliding here only stops by itself, not by walking. */
  override get push(): number { return this.sim.W.decay * this.sim.W.push; }
  /** Not when there is no time left to get back into the picture. */
  override fair(): boolean { return this.s.clock > 4.2; }
  override movable(): boolean { return this.s.clock > 0; }
  /** Where the next picture is, and what it has to be. Everybody can see that, and run. */
  private aim(): void {
    const f = this.frame, wish = this.wishes[Math.min(this.s.beat, this.wishes.length - 1)], last = this.s.beat >= this.P.photos - 1, was = f.x;
    f.owner = ""; f.v = wish; f.n = last ? 1 : 0; f.r = wish === HIDE ? this.s.r - this.P.free * Math.max(1, this.s.r / this.P.stage) : this.wide * (wish === ALONE ? this.P.small : 1);
    const most = this.s.r - f.r;
    for (let i = 0; i < 12; i++) { f.x = last || wish === HIDE ? 0 : (this.rng() * 2 - 1) * most; if (Math.abs(f.x - was) > most * 0.5) break; }
    this.slide = wish === MIDDLE ? (this.rng() < 0.5 ? -1 : 1) : 0;
    this.box.x = Math.max(1 - this.s.r, Math.min(this.s.r - 1, f.x + (this.rng() * 2 - 1) * f.r * 0.7));
    this.sim.do("aim", "", f.x, 0, 0, wish);
  }
  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }): void {
    if (this.s.clock <= 0 || !pressed.b || p.stun > 0 || p.dashCd > 0) return;
    const P = this.P, S = this.sim, side = Math.cos(p.aim) < 0 ? -1 : 1;
    p.dashCd = P.pause;
    let hit = false;
    for (const [o, q] of S.up()) {
      const dx = (q.x - p.x) * side;
      if (o === id || dx < -0.2 || dx > P.reach || Math.abs(q.z - p.z) > 1.1) continue;
      q.vx += side * P.push * S.W.push * (this.frame.v === ALONE || this.frame.v === HIDE ? P.wild : 1); q.vz = 3; q.z += 0.02; q.stun = 0.35; hit = true;
      S.emit({ k: "hit", id: o, x: q.x, y: q.z, a: side < 0 ? Math.PI : 0, power: 1.5 });
    }
    S.do(hit ? "push" : "miss", id, p.x, p.z, p.aim);
  }
  /** People on top of each other don't bump, only next to each other. */
  override apart(a: Player, b: Player): boolean { return Math.abs(a.z - b.z) > TALL * this.sim.W.size * 0.8 || this.s.clock < 0; }

  step(dt: number): void {
    const S = this.sim, P = this.P, s = this.s, all = S.up(), G = S.ground(), f = this.frame;
    if (s.clock < 0) {
      s.clock -= dt;
      if (s.clock < -P.look) {
        if (s.beat > P.photos || (s.clock <= ALBUM ? s.clock < ALBUM - P.album : s.beat >= P.photos && P.album <= 0)) this.done = s.timer;
        else if (s.clock <= ALBUM) return;
        else if (s.beat >= P.photos) { s.clock = ALBUM; S.do("album", "", 0, 0); } else { s.clock = P.every; this.aim(); }
      }
      return;
    }
    // This one is not easy to stay in the middle of.
    if (this.slide) { f.x += this.slide * P.slide * dt; const most = s.r - f.r; if (Math.abs(f.x) > most) { f.x = Math.sign(f.x) * most; this.slide = -Math.sign(f.x); } }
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
    if (before > 0 && s.clock <= 0) this.flash();
  }
  private flash(): void {
    const S = this.sim, { points, top } = judge(this.s.players, this.frame, this.P, S.W.size);
    this.frame.owner = top;
    this.s.clock = -0.001;
    for (const [id, n] of points) if (n) S.give(id, n, "");
    const best = this.s.players.get(top);
    if (best) S.do("top", top, best.x, best.z);
    this.s.beat++;
    S.do("flash", top, this.frame.x, 0, 0, this.s.beat);
  }
  override over(): boolean { return this.done >= 0; }
  /** One more photo for whoever is level. */
  override again(): boolean { if (this.s.beat !== this.P.photos || !this.over()) return false; this.done = -1; this.s.clock = this.P.every; this.aim(); return true; }
  override rank(_id: string, p: Player): number[] { return [p.score]; }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const s = this.s, S = this.sim, tall = TALL * S.W.size, F = this.frame, P = this.P;
    if (s.clock < 0) { b.goal = ""; b.wait = 0; return; }
    const air = p.hold === "", others = S.up().filter(([o]) => o !== id).map(([o, q]) => ({ o, q, dx: q.x - p.x, d: Math.abs(q.x - p.x) }));
    const near = others.filter(({ q, d }) => d < P.reach && Math.abs(q.z - p.z) < 1).sort((x, y) => x.d - y.d)[0];
    const shove = (way: number) => { b.mx = Math.sign(way) * 0.5; b.b = true; b.a = false; };
    if (F.v === HIDE) {
      // Out of the picture, on the side that is closest or that looks empty. And whoever stands more to the middle has to go in.
      if (!b.wait) { const at = p.x + (this.rng() - 0.5) * 6 * (1.2 - skill); b.wait = at < F.x ? -1 : 1; }
      const side = b.wait < 0 ? -1 : 1, spot = F.x + side * (s.r - 0.6 - (p.tag % 3) * 0.35), dx = spot - p.x, out = Math.abs(p.x - F.x) > F.r;
      b.mx = Math.max(-1, Math.min(1, dx * 2));
      if (near && p.dashCd <= 0 && near.dx * side < 0 && Math.abs(near.q.x - F.x) > F.r - 1.2 && this.rng() < (s.clock < 2.5 ? 0.05 + skill * 0.2 : 0.03)) shove(near.dx);
      else if (!air && !out && near && near.dx * dx > 0 && this.rng() < 0.05 + skill * 0.1) b.a = true;
      return;
    }
    if (F.v !== CLIMB) {
      // Everybody has their own place in the picture. Or wants the one in the middle.
      const spot = F.v === JUMP ? F.x + Math.sin(p.tag * 2.4) * F.r * 0.6 : F.x + Math.sin(p.tag * 2.4) * F.r * (1 - skill) * 0.5, dx = spot - p.x;
      b.mx = Math.max(-1, Math.min(1, dx * 2));
      if (F.v === JUMP) {
        // In the air at the flash, not before and not after. That is difficult.
        if (!b.wait) b.wait = 0.36 + (this.rng() - 0.42) * (1.15 - skill) * 0.75;
        if (!air && s.clock < b.wait && s.clock > b.wait - 0.12) b.a = true;
        if (near && s.clock > 1.2 && p.dashCd <= 0 && this.rng() < 0.02 + skill * 0.03) shove(near.dx);
        return;
      }
      if (near && p.dashCd <= 0 && Math.abs(p.x - F.x) < F.r * 1.3 && this.rng() < (s.clock < (F.v === ALONE ? 3.5 : 2) ? 0.05 + skill * (F.v === ALONE ? 0.25 : 0.14) : F.v === ALONE ? 0.05 : 0.02)) shove(near.dx);
      // Over somebody who is in the way.
      else if (!air && Math.abs(dx) > 0.7 && near && near.dx * dx > 0 && this.rng() < 0.06) b.a = true;
      return;
    }
    const inside = Math.abs(p.x - F.x) < F.r * 0.8, high = p.z > tall * 0.6;
    // Carrying somebody is worth something too. The kind ones stay.
    if (!b.wait) b.wait = this.rng() < 0.55 ? 1 : -1;
    // Going up: onto somebody whose head can be reached from here, best close by and in the picture.
    if (this.rng() < 0.12 || !b.goal) {
      const steps = [...others.filter(({ q, o }) => p.hold !== o && q.hold !== id && q.z + tall > p.z + 0.4 && q.z + tall - p.z < 1.5 && Math.abs(q.x - F.x) < F.r).map((o) => ({ o: o.o, v: o.q.z * (0.5 + skill) - o.d * 0.5 + this.rng() * 2 })), ...(p.z < 0.4 ? [{ o: "box", v: 0.6 - Math.abs(this.box.x - p.x) * 0.5 + this.rng() }] : [])].sort((x, y) => y.v - x.v);
      b.goal = this.rng() < 0.35 + skill * 0.6 ? steps[0]?.o ?? "" : "";
    }
    const to = b.goal === "box" ? this.box.x : s.players.get(b.goal)?.x, dx = (to ?? F.x + Math.sin(p.tag * 2.4) * F.r * 0.6) - p.x;
    // Up here and nearly time: stand still.
    if (high && inside && s.clock < 1.6 + this.rng() * 0.8) { const q = s.players.get(p.hold); if (q) b.mx = Math.max(-0.5, Math.min(0.5, (q.x - p.x) * 2)); return; }
    if (p.meter && b.wait > 0 && inside) { b.mx = 0; return; }
    b.mx = Math.max(-1, Math.min(1, dx * 1.6));
    // A jump takes time, and in the air you are blurry. Not everybody thinks of that.
    const late = 0.75 + skill * 0.75;
    if (to !== undefined && !air && Math.abs(dx) < 1.7 && Math.abs(dx) > 0.2 && s.clock > late && this.rng() < 0.4 + skill * 0.4) b.a = true;
    // Somebody on your head: that can't be. Or somebody higher next to you.
    if (p.meter > 0 && b.wait < 0 && s.clock > late && this.rng() < 0.02 + skill * 0.06) b.a = true;
    if (near && p.dashCd <= 0 && (high || near.q.meter > 0) && this.rng() < (s.clock < 2.5 ? 0.06 + skill * 0.16 : 0.03)) shove(near.dx);
  }
}

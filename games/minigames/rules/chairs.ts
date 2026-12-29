import type { Brain } from "../bots.ts";
import { collide, float, sizeOf, stick, type Round, type Step } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { course, cutAt, DOORS, gap, inCut, nearest, spotOn, stand, type Near, type Side } from "./course.ts";
import { Mini, shuffled, type Moves } from "./mini.ts";

// Player: tag = which way around (CLOCK or COUNTER), meter = how full the extinguisher is, 0..1, dashCd = seconds of turbo that are left,
// score = laps so far, vz = how much harder it blows because you are behind somebody.
// After the finish: hold = "done", tag has 4 times their place added, vz = at what time. Then you sit next to the line, and spray at whoever still has to come.
// state.clock = how many laps. state.beat = 1 (JAM) once somebody is in the second lap: the copiers go wild and throw paper on the track.
// state.beat = 2 (ALARM) once somebody is in the last lap: the fire alarm goes off, it rains, and the doors of the short cut stay open.
// Thing "tank": a full extinguisher to pick up, n = 1 when it is there. Thing "plant": in the way, n = what it is.
// Thing "flag": somebody finished, v = when it is over for the others.
// Thing "stack": paper, n = 1 until somebody drives into it. Thing "foam": slippery and slow, r = size, owner = who sprayed it.
export const CLOCK = 1, COUNTER = 2, JAM = 1, ALARM = 2;
export const wayOf = (tag: number) => (tag % 4 === COUNTER ? -1 : 1);
/** Which place somebody finished in, 0 = not yet. It is in the tag, because the browser has to know it to predict where you go. */
export const placeOf = (tag: number) => Math.floor(tag / 4);

const at: Near = { u: 0, off: 0, dx: 1, dy: 0, w: 1 };
const tune = { thrust: 14, drag: 0.9, burn: 2, refill: 2, turn: 7, gripTurn: 2.6, feet: 3, cough: 0.3, puff: 0.1, foamDrag: 2, foamTurn: 0.4, turbo: 1.5, spin: 9, foams: [] as Round[], open: false };
/** Are the doors of the short cut open? Everybody can count along: they open and close with the clock. */
export const cutOpen = (timer: number, beat: number, open: number, every: number): boolean => beat >= ALARM || (timer + every - 3.5) % every < open;
const side: Side = { m: 0, off: 0, dx: 1, dy: 0 };
/** Bounces off the low walls on both sides. Returns how hard. `inside` = you were already past the doors of the short cut. */
function walls(p: { x: number; y: number; vx: number; vy: number }, r: number, size: number, bounce: number, inside: boolean): number {
  const c = course(r), n = nearest(c, p.x, p.y, at), most = n.w - size; if (Math.abs(n.off) <= most) return 0;
  let s = Math.sign(n.off), nx = -n.dy * s, ny = n.dx * s, deep = Math.abs(n.off) - most;
  const q = inCut(c, p.x, p.y, side);
  if (q && q.m > 0.1 && q.m < c.cut.long - 0.1) {
    const wide = Math.abs(q.off) - (c.cut.w - size), a = c.cut.a - size, b = c.cut.b + size;
    if (wide < deep) {
      // The doors are closed, and you come from outside.
      if (!tune.open && !inside && q.m > a && q.m < b) { const first = q.m - a < b - q.m; s = first ? 1 : -1; nx = q.dx * s; ny = q.dy * s; deep = first ? q.m - a : b - q.m; if (wide > 0) { p.x += q.dy * Math.sign(q.off) * wide; p.y -= q.dx * Math.sign(q.off) * wide; } }
      else { if (wide <= 0) return 0; s = Math.sign(q.off); nx = -q.dy * s; ny = q.dx * s; deep = wide; }
    }
  }
  p.x -= nx * deep; p.y -= ny * deep;
  const v = p.vx * nx + p.vy * ny; if (v > 0) { p.vx -= nx * v * (1 + bounce); p.vy -= ny * v * (1 + bounce); }
  return v;
}
const step: Step = (p, cmd, G, dt) => {
  if (!p.alive) { if (p.ghost) float(p, cmd, G, dt); return; }
  p.stun = Math.max(0, p.stun - dt); p.dashCd = Math.max(0, p.dashCd - dt);
  if (G.frozen) return;
  const done = placeOf(p.tag);
  if (done) {
    const q = stand(course(G.r), done), k = 1 - Math.exp(-4 * dt), s = stick(cmd); p.x += (q.x - p.x) * k; p.y += (q.y - p.y) * k; p.vx = p.vy = p.stun = p.dashCd = 0;
    const to = s.far > 0.1 ? Math.atan2(s.y, s.x) : -Math.PI / 2, off = Math.atan2(Math.sin(to - p.aim), Math.cos(to - p.aim)), most = tune.turn * dt; if (s.far > 0.1 || !cmd.a) p.aim += Math.max(-most, Math.min(most, off));
    p.meter = cmd.a ? Math.max(0, p.meter - dt / tune.burn) : Math.min(1, Math.max(0, p.meter) + dt / tune.refill); return;
  }
  const s = stick(cmd), W = G.world, turbo = p.dashCd > 0, free = p.stun <= 0; let wet = false;
  const px = p.x, py = p.y; if (!turbo) for (const f of tune.foams) if ((px - f.x) ** 2 + (py - f.y) ** 2 < f.r * f.r) { wet = true; break; }
  if (free && s.far > 0.1) { const off = Math.atan2(Math.sin(Math.atan2(s.y, s.x) - p.aim), Math.cos(Math.atan2(s.y, s.x) - p.aim)), most = tune.turn * (wet ? tune.foamTurn : 1) * dt; p.aim += Math.max(-most, Math.min(most, off)); }
  if (free && (turbo || (cmd.a && p.meter > 0))) {
    if (!turbo && (p.meter -= dt / tune.burn) <= 0) p.meter = -tune.cough;
    const k = tune.thrust * (turbo ? tune.turbo : 1) * (1 + p.vz) * dt; p.vx += Math.cos(p.aim) * k; p.vy += Math.sin(p.aim) * k;
  } else if (!cmd.a) p.meter = Math.min(1, Math.max(0, p.meter) + dt / tune.refill);
  // Still pressing on an empty one: now and then it coughs.
  else if (p.meter <= 0 && (p.meter += (dt / tune.refill) * 0.5) > 0) p.meter = tune.puff;
  // Shuffling with your feet, for when it is empty.
  const most = tune.feet * (W.speed / 5.4) * p.pace, v = p.vx * s.x + p.vy * s.y;
  // Feet down in a turn: take off the sideways speed, but keep rolling in the direction you chose.
  if (free && !turbo && !cmd.a && s.far > 0.1) {
    const brake = 1 - Math.exp(-tune.gripTurn * s.far * (wet ? tune.foamTurn : 1) * W.grip * dt);
    const along = Math.max(0, v) / (s.far * s.far);
    p.vx -= (p.vx - s.x * along) * brake; p.vy -= (p.vy - s.y * along) * brake;
  }
  if (free && s.far > 0.1 && v < most) { p.vx += s.x * 9 * dt; p.vy += s.y * 9 * dt; }
  const k = Math.exp(-tune.drag * (wet ? tune.foamDrag : 1) * (0.4 + 0.6 * W.grip) * dt);
  p.vx *= k; p.vy *= k;
  const was = inCut(course(G.r), p.x, p.y, side), q = course(G.r).cut, size = sizeOf(W), inside = !!was && was.m > q.a - size && was.m < q.b + size && Math.abs(was.off) < q.w;
  p.x += p.vx * dt; p.y += p.vy * dt;
  const before = Math.hypot(p.vx, p.vy), hit = collide(p, G, 0.5), hard = walls(p, G.r, size, 0.45, inside);
  // Straight into something: you spin around, and that takes a moment.
  if (free && !turbo && (hard > tune.spin || (hit && before - Math.hypot(p.vx, p.vy) > tune.spin * 0.45))) p.stun = 0.5;
};
const seen = { things: null as unknown, timer: -1, size: -1 }; let solids: Thing[] = [];
export const chairMoves: Moves = {
  step,
  ground(s, c) {
    const C = c.chairs.main;
    // Everybody asks for this in every tick, and what lies around stays the same within one.
    if (seen.things !== s.things || seen.timer !== s.timer || seen.size !== s.things.size) { seen.things = s.things; seen.timer = s.timer; seen.size = s.things.size; solids = []; tune.foams.length = 0; for (const t of s.things.values()) if (t.kind === "plant") solids.push(t); else if (t.kind === "foam") tune.foams.push({ x: t.x, y: t.y, r: t.r }); }
    Object.assign(tune, { thrust: C.thrust, drag: C.drag * (s.beat >= ALARM ? C.wetDrag : 1), burn: C.burn, refill: C.refill, turn: C.turn * (s.beat >= ALARM ? C.wetTurn : 1), feet: C.feet, gripTurn: C.gripTurn, cough: C.cough, puff: C.puff, foamDrag: C.foamDrag, foamTurn: C.foamTurn, turbo: C.turbo, spin: C.spin, open: cutOpen(s.timer, s.beat, C.cutOpen, C.cutEvery) });
    return { r: s.r, edge: "open", solids };
  },
};

/** A race on office chairs. The extinguisher blows you forward, and half of the people go the other way around. */
export class Chairs extends Mini {
  private get C() { return this.sim.content.chairs.main; }
  get limit() { return this.C.time; }
  private at = new Map<string, { u: number; far: number; cut?: boolean }>();
  /** Of computer players: do they take the short cut this lap? */
  private daring = new Map<string, { lap: number; yes: boolean }>();
  private finished = new Map<string, number>();
  private first = Infinity;
  private tanks: { t: Thing; wait: number }[] = [];
  private stacks: { t: Thing; wait: number }[] = [];
  private plants: Thing[] = [];
  /** Who starts where. The middle lane and one of the two ways are a bit better, so they are not always for the same people. */
  private order: number[] = [];
  /** Paper that the copiers throw out in the second lap. */
  private jams: { t: Thing; wait: number; from: Thing }[] = [];
  /** `left` = seconds until it is gone. Only what you see is in the state, because that goes to everybody. */
  private foams: { t: Thing; x: number; y: number; r: number; left: number }[] = [];
  private spray = new Map<string, number>();
  /** How fast everybody went before the bumps of this tick. */
  private was = new Map<string, { x: number; y: number }>();
  /** Per two people who come at each other: did they get closer, and when did they last touch? */
  private pairs = new Map<string, { near: boolean; hit: number }>();
  private get course() { return course(this.s.r); }

  begin(): void {
    const S = this.sim; this.s.r = S.fit(this.C.office);
    this.order = shuffled(S.all().keys(), this.rng);
    // The plants help one of the two ways, so they are the other way round in half of the rounds.
    const side = this.rng() < 0.5 ? 1 : -1;
    const c = this.course; this.s.clock = this.C.laps + (S.all().length < 3 ? 1 : 0);
    const on = (u: number, off: number, room = 0) => { const p = spotOn(c, u, 0); off *= 1 - room / p.w; return { x: p.x - p.dy * off * p.w, y: p.y + p.dx * off * p.w }; };
    // On the middle line, where you meet the others.
    for (const u of [0.12, 0.31, 0.43, 0.57, 0.69, 0.88]) this.tanks.push({ t: S.add("tank", { ...on(u, (this.rng() - 0.5) * 0.3), n: 1, r: 0.55 }), wait: 0 });
    for (const [i, u] of [0.075, 0.17, 0.375, 0.625, 0.84, 0.925].entries()) this.plants.push(S.add("plant", { ...on(u + (this.rng() - 0.5) * 0.02, i % 2 ? side : -side, 0.55), r: 0.5, n: i % 3, a: this.rng() * 6 }));
    for (const u of [0.15, 0.27, 0.345, 0.46, 0.54, 0.655, 0.74, 0.86]) this.stacks.push({ t: S.add("stack", { ...on(u + (this.rng() - 0.5) * 0.02, (this.rng() < 0.5 ? 1 : -1) * (0.25 + this.rng() * 0.5)), r: 0.4, n: 1, a: this.rng() * 6 }), wait: 0 });
    // Around the two copiers, on the half of the track where they stand.
    for (const [i, u] of [0.375, 0.925].entries()) for (let k = 0; k < 4; k++) { const q = nearest(c, this.plants[i * 3 + 2].x, this.plants[i * 3 + 2].y), off = Math.sign(q.off) * (0.12 + this.rng() * 0.62); this.jams.push({ t: S.add("stack", { ...on(u + ((k - 1.5) * 1.9 + Math.sign(k - 1.5) * 0.9) / c.long, off), r: 0.4, n: 0, a: this.rng() * 6 }), wait: 0.4 + k * 0.7 + i * 0.35, from: this.plants[i * 3 + 2] }); }
  }
  override spot(n: number, of: number) {
    // The two sides start back to back across the line.
    n = this.order[n] ?? n;
    const way = n % 2 ? -1 : 1, k = Math.floor(n / 2), row = Math.floor(k / 3), lanes = Math.min(3, Math.ceil(of / 2) - row * 3), p = spotOn(this.course, (way * (1.4 + row * 1.7)) / this.course.long, lanes > 1 ? ((k % 3) / (lanes - 1) - 0.5) * 3.4 : 0);
    return { x: p.x, y: p.y, aim: Math.atan2(p.dy * way, p.dx * way) };
  }
  override ready(): void { this.sim.all().forEach(([id, p], i) => { p.tag = (this.order[i] ?? i) % 2 ? COUNTER : CLOCK; p.meter = 1; const u = nearest(this.course, p.x, p.y).u; this.at.set(id, { u, far: gap(0, u) * wayOf(p.tag) }); }); }
  override comeback() { const p = spotOn(this.course, this.rng()); return { x: p.x, y: p.y }; }
  override blocks() { return this.plants; }
  override get push(): number { return this.C.drag * this.sim.W.push; }

  override act(id: string, p: Player, cmd: Command, _pressed: { a: boolean; b: boolean }, dt: number): void {
    if (p.stun > 0 || (p.dashCd <= 0 && (!cmd.a || p.meter <= 0))) return;
    // The foam blows away whoever is behind you, and stays on the floor.
    if (p.hold) return this.fromTheSide(id, p, dt);
    const C = this.C, bx = -Math.cos(p.aim), by = -Math.sin(p.aim), left = (this.spray.get(id) ?? 0) - dt;
    for (const [o, q] of this.sim.up()) {
      if (o === id) continue;
      const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01;
      if (d < C.foam && (dx * bx + dy * by) / d > 0.8) { const k = C.foamPush * this.sim.W.push * (1 - (d / C.foam) * 0.6) * dt; q.vx += bx * k; q.vy += by * k; }
    }
    this.spray.set(id, left);
    if (left > 0) return;
    this.spray.set(id, C.foamEvery); this.puddle(id, p.x + bx * 1.35 + (this.rng() - 0.5) * 0.5, p.y + by * 1.35 + (this.rng() - 0.5) * 0.5);
  }
  /** Foam on the track, and never through the wall. */
  private puddle(id: string, x: number, y: number): void {
    const C = this.C, n = nearest(this.course, x, y), most = n.w - C.foamSize * 0.85, cut = inCut(this.course, x, y), q = this.course.cut;
    if (cut && Math.abs(n.off) > n.w && cut.m > 1 && cut.m < q.long - 1 && Math.abs(cut.off) < q.w + 0.5) { const by = Math.max(0, Math.abs(cut.off) - 0.6) * Math.sign(cut.off); x += cut.dy * by; y -= cut.dx * by; return this.pour(id, x, y); }
    if (Math.abs(n.off) > n.w + 0.6) return;
    if (Math.abs(n.off) > most) { const by = Math.sign(n.off) * (Math.abs(n.off) - most); x += n.dy * by; y -= n.dx * by; }
    this.pour(id, x, y);
  }
  private pour(id: string, x: number, y: number): void {
    const C = this.C;
    if (!C.foamMost) return;
    while (this.foams.length >= C.foamMost) this.sim.remove(this.foams.shift()!.t);
    this.foams.push({ t: this.sim.add("foam", { x, y, r: 0.3, owner: id, a: this.rng() * 6 }), x, y, r: 0.3, left: C.foamLasts });
  }

  /** Whoever is in already, makes it hard for the others. */
  private fromTheSide(id: string, p: Player, dt: number): void {
    const C = this.C, bx = Math.cos(p.aim), by = Math.sin(p.aim), left = (this.spray.get(id) ?? 0) - dt;
    for (const [o, q] of this.sim.up()) { if (o === id || q.hold) continue; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 0.01; if (d < C.side && (dx * bx + dy * by) / d > 0.86) { const k = C.foamPush * 0.5 * this.sim.W.push * dt; q.vx += bx * k; q.vy += by * k; } }
    this.spray.set(id, left); if (left > 0) return;
    this.spray.set(id, C.foamEvery * 1.8); const far = 2 + this.rng() * (C.side - 2.6); this.puddle(id, p.x + bx * far, p.y + by * far);
  }

  /** Who comes in fastest has right of way. */
  override touch(ida: string, a: Player, idb: string, b: Player): void {
    const key = ida < idb ? `${ida} ${idb}` : `${idb} ${ida}`, pair = this.pairs.get(key), now = this.s.timer; if (pair) pair.hit = now;
    const va = this.was.get(ida), vb = this.was.get(idb); if (!va || !vb) return;
    const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, fa = (va.x * dx + va.y * dy) / d, fb = -(vb.x * dx + vb.y * dy) / d;
    if (fa + fb < this.C.crash || a.stun > 0 || b.stun > 0) return;
    const wins = (p: Player, f: number) => (p.dashCd > 0 ? 100 : 0) + f, first = wins(a, fa) >= wins(b, fb), [w, idl, l] = first ? [a, idb, b] as const : [b, ida, a] as const, far = Math.abs(wins(a, fa) - wins(b, fb));
    l.stun = this.C.crashStun; if (far < 1.5) w.stun = l.stun = this.C.crashStun * 0.7;
    this.sim.do("crash", idl, (a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(l.y - w.y, l.x - w.x), Math.min(9, Math.round((fa + fb) / 2)));
  }

  step(dt: number): void {
    const S = this.sim, C = this.C, c = this.course, now = this.s.timer, up = S.up(), where = up.map(([, p]) => ({ x: p.x, y: p.y }));
    for (let k = this.foams.length - 1; k >= 0; k--) {
      const f = this.foams[k], r = (f.left -= dt) < 0.7 ? Math.max(0.1, f.r - dt * 1.2) : Math.min(C.foamSize, f.r + dt * 2.2);
      if (r !== f.r) f.t.r = f.r = r;
      // Wheels wipe it off the floor.
      for (let i = 0; i < up.length; i++) if ((where[i].x - f.x) ** 2 + (where[i].y - f.y) ** 2 < r * r && !(f.left > C.foamLasts - 0.5 && f.t.owner === up[i][0])) f.left -= dt * 5;
      if (f.left <= 0) { S.remove(f.t); this.foams.splice(k, 1); }
    }
    const lead = Math.max(0, ...up.map(([, p]) => p.score)), last = Math.min(lead, ...up.map(([, p]) => p.score));
    for (const h of this.tanks) {
      if (!h.t.n) { if ((h.wait -= dt) <= 0) h.t.n = 1; continue; }
      const got = up.find(([, p]) => Math.hypot(p.x - h.t.x, p.y - h.t.y) < h.t.r + S.radius + 0.15);
      if (!got) continue;
      h.t.n = 0; h.wait = C.tankBack;
      // More for whoever is behind.
      got[1].meter = 1; got[1].dashCd = C.turboTime * (0.75 + 0.75 * (lead > last ? (lead - got[1].score) / (lead - last) : 0.3));
      S.do("tank", got[0], h.t.x, h.t.y);
    }
    for (const h of this.stacks) {
      if (!h.t.n) { if ((h.wait -= dt) <= 0 && !up.some(([, p]) => Math.hypot(p.x - h.t.x, p.y - h.t.y) < 3)) h.t.n = 1; continue; }
      const got = up.find(([, p]) => Math.hypot(p.x - h.t.x, p.y - h.t.y) < h.t.r + S.radius);
      if (!got) continue;
      const p = got[1]; h.t.n = 0; h.wait = 9; S.do("papers", got[0], h.t.x, h.t.y, Math.atan2(p.vy, p.vx), Math.round(Math.hypot(p.vx, p.vy)));
      if (p.dashCd <= 0) { p.vx *= C.paper; p.vy *= C.paper; }
    }
    // A copier that went wild throws out one pile after the other.
    for (const h of this.jams) {
      if (h.t.n) { const got = up.find(([, p]) => Math.hypot(p.x - h.t.x, p.y - h.t.y) < h.t.r + S.radius); if (got) { const p = got[1]; h.t.n = 0; h.wait = C.jamEvery; S.do("papers", got[0], h.t.x, h.t.y, Math.atan2(p.vy, p.vx), Math.round(Math.hypot(p.vx, p.vy))); if (p.dashCd <= 0) { p.vx *= C.paper; p.vy *= C.paper; } } continue; }
      if (this.s.beat !== JAM || (h.wait -= dt) > 0 || up.some(([, p]) => Math.hypot(p.x - h.t.x, p.y - h.t.y) < 2)) continue;
      h.t.n = 1; S.do("jam", "", h.from.x, h.from.y, Math.atan2(h.t.y - h.from.y, h.t.x - h.from.x), Math.round(Math.hypot(h.t.x - h.from.x, h.t.y - h.from.y) * 10));
    }
    this.meet(up, now); this.pull(up, lead, dt);
    const crossings: { id: string; p: Player; time: number }[] = [];
    for (const [id, p] of up) {
      this.was.set(id, { x: p.vx, y: p.vy });
      const a = this.at.get(id); if (!a || p.hold) continue;
      const u = nearest(c, p.x, p.y).u, lap = Math.floor(a.far), q = inCut(c, p.x, p.y, side), into = !!q && Math.abs(q.off) < c.cut.w && q.m > c.cut.a && q.m < c.cut.b;
      if (into !== !!a.cut) { a.cut = into; S.do(into ? "in" : "outof", id, p.x, p.y); }
      const advance = gap(a.u, u) * wayOf(p.tag);
      a.far += advance; a.u = u; p.score = Math.max(0, a.far);
      if (a.far >= this.s.clock) {
        // A photo finish: compare when each chair crossed the stripe within this step.
        crossings.push({ id, p, time: now - dt * (a.far - this.s.clock) / advance });
      } else if (Math.floor(a.far) > lap && lap >= 0) {
        S.do("lap", id, p.x, p.y, 0, Math.floor(a.far));
        if (Math.floor(a.far) >= this.s.clock - 1) { if (this.s.beat < ALARM) { this.s.beat = ALARM; S.do("alarm", id, p.x, p.y); } }
        else if (this.s.beat < JAM) { this.s.beat = JAM; S.do("jams", id, p.x, p.y); }
      }
    }
    for (const { id, p, time } of crossings.sort((a, b) => a.time - b.time)) {
      if (!this.finished.size) { const q = spotOn(c, 0); this.first = time; S.add("flag", { x: q.x, y: q.y, v: time + C.after }); }
      this.finished.set(id, time);
      p.hold = "done"; p.score = this.s.clock + 0.0001 * (50 - this.finished.size); p.tag += 4 * this.finished.size; p.vz = time; p.meter = 1; p.stun = p.dashCd = 0;
      S.do("finish", id, p.x, p.y, time - this.first, this.finished.size);
    }
  }
  /** Whoever is behind gets help, and right behind somebody else there is less wind. The one in front refills slower. */
  private pull(up: [string, Player][], lead: number, dt: number): void {
    const C = this.C, long = this.course.long;
    for (const [id, p] of up) {
      if (p.hold) continue;
      const v = Math.hypot(p.vx, p.vy); let slip = 0;
      if (v > 4) for (const [o, q] of up) { if (o === id || q.tag !== p.tag || q.hold) continue; const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy); if (d < C.slipFar && d > 0.6 && (dx * p.vx + dy * p.vy) / d / v > 0.9) { slip = 1; break; } }
      const want = Math.min(1, ((lead - p.score) * long) / C.behindFar) * C.behind + slip * C.slip; p.vz += (want - p.vz) * Math.min(1, dt * 5);
      if (p.score >= lead && up.length > 1 && p.meter > 0 && p.meter < 1 && this.idle.get(id) !== undefined && p.meter > this.idle.get(id)!) p.meter = Math.max(this.idle.get(id)!, p.meter - (dt / C.refill) * (1 - 1 / C.leadRefill));
      this.idle.set(id, p.meter);
    }
  }
  /** Computer players: for how many decisions they did not get anywhere. */
  private stuck = new Map<string, number>();
  private said = new Map<string, number>();
  private idle = new Map<string, number>();
  /** Is this in a doorway? */
  private door(x: number, y: number): boolean { const u = nearest(this.course, x, y).u; return DOORS.some((d) => Math.abs(gap(u, d.u)) * this.course.long < 3); }
  /** Passing somebody who comes the other way, as close as you dare, fills your extinguisher. */
  private meet(up: [string, Player][], now: number): void {
    const C = this.C;
    for (let i = 0; i < up.length; i++) for (let j = i + 1; j < up.length; j++) {
      const [ida, a] = up[i], [idb, b] = up[j]; if (a.tag === b.tag || a.hold || b.hold) continue;
      const dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy), key = ida < idb ? `${ida} ${idb}` : `${idb} ${ida}`; let pair = this.pairs.get(key); if (!pair) this.pairs.set(key, (pair = { near: false, hit: -9 }));
      const fast = Math.hypot(b.vx - a.vx, b.vy - a.vy), closer = (b.vx - a.vx) * dx + (b.vy - a.vy) * dy < 0;
      if (pair.near && !closer && d < C.close && fast > C.closeSpeed && now - pair.hit > 0.4) { const tight = this.door((a.x + b.x) / 2, (a.y + b.y) / 2); for (const [id, p] of [[ida, a], [idb, b]] as const) { p.meter = tight ? 1 : Math.min(1, Math.max(0, p.meter) + C.closeFill); if (tight) p.dashCd = Math.max(p.dashCd, C.doorBoost); this.sim.do("close", id, p.x, p.y, 0, tight ? 1 : 0); if (now - (this.said.get(id) ?? -9) > 1.2) { this.said.set(id, now); this.sim.say(p.x, p.y, tight ? "Tight!" : "Close!", true, id); } } }
      pair.near = closer;
    }
  }
  override over(): boolean { const n = this.sim.all().length; return this.finished.size >= n || this.s.timer > this.first + this.C.after; }
  override rank(id: string, p: Player): number[] { const f = this.finished.get(id); return f === undefined ? [0, p.score] : [1, -f]; }

  /** Where to steer for the short cut, or null: not now, or not at all. */
  private through(id: string, p: Player, u: number, way: number, v: number, skill: number): { x: number; y: number } | null {
    const c = this.course, q = c.cut, C = this.C, at = inCut(c, p.x, p.y), m = at && Math.abs(at.off) < q.w + 0.3 ? at.m : -1, past = way > 0 ? m > q.a - 0.8 : m >= 0 && m < q.b + 0.8;
    if (m >= 0 && past && (way > 0 ? m < q.long - 1.5 : m > 1.5) && m > q.a - 1 && m < q.b + 1) return cutAt(c, m + way * (2.2 + v * 0.3), way * 0.45);
    // How far is it to the mouth, and will the doors be open then?
    const far = gap(u, way > 0 ? q.from : q.to) * way * c.long; if (far > 5 || far < -5.5) return null;
    const lap = Math.floor(p.score + 0.3); let d = this.daring.get(id); if (!d || d.lap !== lap) this.daring.set(id, (d = { lap, yes: this.rng() < 0.25 + skill * 0.6 }));
    if (!d.yes) return null;
    const when = this.s.timer + Math.max(0, far + 6) / Math.max(5, v); if (!cutOpen(when, this.s.beat, C.cutOpen, C.cutEvery)) return null;
    const on = m >= 0 ? m : way > 0 ? 0 : q.long; return cutAt(c, way > 0 ? on + 3 + v * 0.3 : on - 3 - v * 0.3, way * 0.3);
  }
  /** Where along the course something lies. It never moves, so that is only looked up once. */
  private lies(t: Thing): { u: number; off: number } { let n = this.lie.get(t); if (!n) this.lie.set(t, (n = nearest(this.course, t.x, t.y))); return n; }
  private lie = new WeakMap<Thing, { u: number; off: number }>();
  bot(id: string, p: Player, b: Brain, skill: number): void {
    if (p.hold) {
      // Wait for somebody to come by.
      const next = this.sim.up().filter(([, q]) => !q.hold && Math.hypot(q.x - p.x, q.y - p.y) < this.C.side + 1.5).sort(([, x], [, y]) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0]?.[1];
      b.mx = next ? next.x + next.vx * 0.2 - p.x : 0; b.my = next ? next.y + next.vy * 0.2 - p.y : 0; const l = Math.hypot(b.mx, b.my) || 1; b.mx /= l; b.my /= l; b.a = !!next && this.rng() < 0.75; return;
    }
    const c = this.course, way = wayOf(p.tag), here = nearest(c, p.x, p.y), v = Math.hypot(p.vx, p.vy), long = c.long;
    // Everybody keeps to their own right, unless something is there.
    if (this.rng() < 0.12) b.gx = (this.rng() - 0.25) * way * 0.8;
    const u = here.u + (way * (2.4 + v * 0.4)) / long, to = spotOn(c, u); const e = spotOn(c, here.u + (way * 4) / long), f = spotOn(c, here.u + (way * 13) / long), bend = Math.max(-1, Math.min(1, (e.dx * f.dy - e.dy * f.dx) * 1.5)) * way;
    // Through the inside of the bend, as far as they know how.
    let lane = (b.gx * 0.6 * (1 - skill * 0.6) + bend * skill * 0.62) * to.w, most = to.w * 0.72;
    const ahead = (n: { u: number; off: number }, far: number) => { const d = gap(here.u, n.u) * way * long; return d > 0 && d < far ? n.off : null; };
    if (this.rng() < 0.4 + skill * 0.6) {
      const dodge = (n: { u: number; off: number }, far: number, room: number) => { const off = ahead(n, far); if (off !== null && Math.abs(off - lane) < room) lane = off + (off > lane || (off === lane && off > 0) ? -room : room); };
      for (const f of this.foams) if (this.rng() < skill) dodge(this.lies(f.t), 4, 1.2);
      for (const { t } of this.stacks) if (t.n) dodge(this.lies(t), 5, 1.2);
      for (const o of this.plants) dodge(this.lies(o), 6, 1.7);
      if (p.dashCd <= 0) for (const [o, q] of this.sim.up()) if (o !== id && q.tag !== p.tag) dodge(nearest(c, q.x, q.y), 6.5, 1.5);
      if (p.dashCd <= 0) for (const { t } of this.tanks) { const off = t.n ? ahead(this.lies(t), 7) : null; if (off !== null && this.rng() < 0.4 + skill * 0.5) { lane = off; most = to.w; break; } }
    }
    lane = Math.max(-most, Math.min(most, lane));
    let tx = to.x - to.dy * lane - p.x, ty = to.y + to.dx * lane - p.y;
    const cut = this.through(id, p, here.u, way, v, skill); if (cut) { tx = cut.x - p.x; ty = cut.y - p.y; }
    const l = Math.hypot(tx, ty) || 1, k = 0.35 + skill * 0.45;
    // Stuck behind something? Then back to the middle first.
    const slow = v < 0.8 && this.s.timer > 1.5 ? (this.stuck.get(id) ?? 0) + 1 : Math.max(0, (this.stuck.get(id) ?? 0) - 1); this.stuck.set(id, slow > 6 ? 14 : slow);
    // Steer against the drift.
    const free = slow > 6 ? Math.sign(here.off) * 9 : 0, mx = (tx / l) * (6 + v) - p.vx * k + here.dy * free, my = (ty / l) * (6 + v) - p.vy * k - here.dx * free, m = Math.hypot(mx, my) || 1;
    b.mx = mx / m; b.my = my / m;
    const off = Math.abs(Math.atan2(Math.sin(Math.atan2(b.my, b.mx) - p.aim), Math.cos(Math.atan2(b.my, b.mx) - p.aim)));
    if (p.meter < 0.04) b.mood = 1; else if (p.meter > 0.45 + skill * 0.2) b.mood = 0;
    b.a = !b.mood && off < 0.7 && !p.hold;
  }
}

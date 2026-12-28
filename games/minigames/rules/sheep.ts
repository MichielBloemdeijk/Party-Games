import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, Player, Thing } from "../schema.ts";
import { Mini, type Moves } from "./mini.ts";

// Player: meter = seconds until you can shout again.
// Thing "sheep": a = where it looks, target = who it stares at, n = what it does (CALM, SCARED and about to shoot, EMPTY and reloading), v = seconds left of that, owner = who scared it.
// Thing "bale": stops people and shots.
export const CALM = 0, SCARED = 1, EMPTY = 2;

export const sheepMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "wall", dash: "b", solids: [...s.things.values()].filter((t) => t.kind === "bale") }),
};
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** The sheep have the shotguns. Scare one from behind, and it shoots whoever it is staring at. */
export class Sheep extends Mini {
  private get C() { return this.sim.content.sheep.main; }
  get limit() { return this.C.time; }
  private bales: Thing[] = [];
  /** Where each sheep strolls to, and when it panics by itself. */
  private minds = new Map<Thing, { x: number; y: number; stroll: number; vx: number; vy: number }>();
  private panic = 0; private full = 0; private salvo = 0; private stormy = -1;

  begin(): void {
    const S = this.sim, n = S.all().length;
    this.s.r = S.fit(this.C.arena);
    const off = this.rng() * 7, bales = Math.max(3, Math.round(this.s.r / 2.4));
    for (let i = 0; i < bales; i++) { const a = off + (i / bales) * Math.PI * 2, r = this.s.r * (i % 2 ? 0.36 : 0.62); this.bales.push(S.add("bale", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.8, a: this.rng() * 3 })); }
    for (let i = 0; i < Math.round(4 + n * this.C.perPlayer); i++) {
      const a = this.rng() * 7, r = this.s.r * 0.75 * Math.sqrt(this.rng()), t = S.add("sheep", { x: Math.cos(a) * r, y: Math.sin(a) * r, a: this.rng() * 7, r: 0.62 });
      this.minds.set(t, { x: t.x, y: t.y, stroll: this.rng() * 3, vx: 0, vy: 0 });
    }
    this.panic = this.C.panicFrom; this.full = this.s.r;
  }
  override spot(n: number, of: number) { const a = (n / of) * Math.PI * 2 + 0.4, r = this.s.r * 0.86; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; }
  override ready(): void { this.sim.giveLives(4, 3, 3); }
  override blocks() { return this.bales; }
  private get flock(): Thing[] { return [...this.minds.keys()]; }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    p.meter = Math.max(0, p.meter - dt);
    if (!pressed.a || p.meter > 0) return;
    p.meter = this.C.shoutPause;
    this.sim.do("shout", id, p.x, p.y);
    for (const t of this.flock) if (t.n === CALM && Math.hypot(t.x - p.x, t.y - p.y) < this.C.shout) this.scare(t, id);
  }
  /** A ghost scares the closest sheep, from whatever side. */
  override haunt(id: string, p: Player): void {
    const near = this.flock.filter((t) => t.n === CALM && Math.hypot(t.x - p.x, t.y - p.y) < this.C.shout * 1.2).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
    if (!near) return this.sim.boo(id, p);
    this.sim.do("shout", id, p.x, p.y); this.scare(near, id);
  }
  private scare(t: Thing, by: string): void {
    t.n = SCARED; t.v = this.C.fright; t.owner = by;
    this.sim.do("scared", by, t.x, t.y);
  }

  step(dt: number): void {
    const S = this.sim, C = this.C, all = S.up();
    for (const [t, m] of this.minds) {
      t.v = Math.max(0, t.v - dt);
      this.stare(t, all, dt);
      this.stroll(t, m, all, dt);
      if (t.n === SCARED && t.v <= 0) this.shoot(t, m, all);
      else if (t.n === EMPTY && t.v <= 0) t.n = CALM;
    }
    const many = S.all().length;
    if (this.stormy < 0 && (this.s.timer > C.storm || (many > 3 && S.left().length <= many / 2))) { this.stormy = this.s.timer; this.salvo = this.stormy + 1.5; S.do("close", "", 0, 0); }
    if (this.stormy >= 0) this.storm();
    // Later on they get nervous, and shoot without any help.
    else if (this.s.timer > this.panic) {
      const ready = this.flock.filter((t) => t.n === CALM && t.target);
      if (ready.length) this.scare(ready[Math.floor(this.rng() * ready.length)], "");
      const late = (this.s.timer - C.panicFrom) / Math.max(1, C.time - C.panicFrom);
      // With two people left it is a storm.
      this.panic = this.s.timer + C.panicPause * (S.all().length > 2 && S.left().length <= 2 ? 0.22 : Math.max(0.12, 1 - late * 1.1)) * (6 / Math.max(4, this.flock.length));
    }
  }
  /** The fence closes in with everything in it, and all sheep raise their guns together. */
  private storm(): void {
    const C = this.C, r = this.full * (1 - (1 - C.least) * Math.min(1, (this.s.timer - this.stormy) / C.closing)), most = r - 1.9;
    this.s.r = r;
    for (const b of this.bales) { const d = Math.hypot(b.x, b.y); if (d > most) { b.x *= most / d; b.y *= most / d; } }
    if (this.s.timer < this.salvo) return;
    this.salvo = this.s.timer + C.salvo; this.sim.do("salvo", "", 0, 0);
    for (const t of this.flock) if (t.n === CALM) { this.scare(t, ""); t.v = C.salvoAim + this.rng() * 0.3; }
  }
  /** Looks at whoever is closest in front of it, and turns along with them. What happens behind its back it does not see. */
  private stare(t: Thing, all: [string, Player][], dt: number): void {
    const C = this.C;
    let best = "", least = Infinity, to = 0;
    for (const [id, p] of all) {
      const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), off = Math.abs(turn(t.a, Math.atan2(dy, dx)));
      if (off > C.sight || d > C.range) continue;
      const v = d * (id === t.target ? 0.7 : 1) + off * 1.5;
      if (v < least) { least = v; best = id; to = Math.atan2(dy, dx); }
    }
    if (t.n !== SCARED || !t.target) t.target = best;
    else { const p = this.s.players.get(t.target); if (p?.alive) to = Math.atan2(p.y - t.y, p.x - t.x); else { t.target = best; } }
    if (!t.target) { t.a += Math.sin(this.s.timer * 0.7 + t.x) * 0.8 * dt; return; }
    const most = (t.n === SCARED ? C.turn * 0.35 : C.turn) * dt;
    t.a += Math.max(-most, Math.min(most, turn(t.a, to)));
  }
  private stroll(t: Thing, m: { x: number; y: number; stroll: number; vx: number; vy: number }, all: [string, Player][], dt: number): void {
    if ((m.stroll -= dt) <= 0) { m.stroll = 2 + this.rng() * 4; const a = this.rng() * 7, r = this.s.r * 0.8 * Math.sqrt(this.rng()); m.x = Math.cos(a) * r; m.y = Math.sin(a) * r; }
    const dx = m.x - t.x, dy = m.y - t.y, d = Math.hypot(dx, dy);
    if (t.n === CALM && d > 0.5) { t.x += (dx / d) * this.C.walk * dt; t.y += (dy / d) * this.C.walk * dt; }
    t.x += m.vx * dt; t.y += m.vy * dt; m.vx *= Math.exp(-4 * dt); m.vy *= Math.exp(-4 * dt);
    const away = (x: number, y: number, r: number) => { const ax = t.x - x, ay = t.y - y, far = Math.hypot(ax, ay) || 0.01; if (far < r) { t.x += (ax / far) * (r - far) * 0.5; t.y += (ay / far) * (r - far) * 0.5; } };
    for (const [, p] of all) away(p.x, p.y, t.r + this.sim.radius);
    for (const o of this.minds.keys()) if (o !== t) away(o.x, o.y, t.r * 2);
    for (const b of this.bales) away(b.x, b.y, t.r + b.r);
    const far = Math.hypot(t.x, t.y), most = this.s.r - t.r;
    if (far > most) { t.x *= most / far; t.y *= most / far; }
  }
  private shoot(t: Thing, m: { vx: number; vy: number }, all: [string, Player][]): void {
    const C = this.C, S = this.sim, cx = Math.cos(t.a), cy = Math.sin(t.a);
    let far = C.range, hit = "", wool: Thing | null = null;
    const along = (x: number, y: number, r: number) => { const dx = x - t.x, dy = y - t.y, l = dx * cx + dy * cy, side = Math.abs(dx * cy - dy * cx); return l > 0.2 && side < r ? l : Infinity; };
    for (const b of this.bales) far = Math.min(far, along(b.x, b.y, b.r));
    for (const o of this.minds.keys()) { const l = o === t ? Infinity : along(o.x, o.y, o.r); if (l < far) { far = l; wool = o; } }
    for (const [id, p] of all) { if (p.shield > 0) continue; const l = along(p.x, p.y, S.radius + C.spread * Math.hypot(p.x - t.x, p.y - t.y) + 0.08); if (l < far) { far = l; hit = id; wool = null; } }
    S.do("shot", t.owner, t.x, t.y, t.a, far);
    m.vx = -cx * 7; m.vy = -cy * 7;
    t.n = EMPTY; t.v = C.reload * (0.8 + this.rng() * 0.4);
    const by = this.s.players.get(t.owner);
    if (hit) {
      const q = this.s.players.get(hit)!, more = !!by && hit !== t.owner && q.lives > by.lives;
      if (by && hit !== t.owner) by.score++;
      // Whoever is behind takes the heart of somebody who has more.
      if (S.out(hit, t.owner, "away", t.a) && by && more && by.inGame && by.lives > 0) { by.lives++; S.say(by.x, by.y, "+1 ♥", true, t.owner); }
    } else if (wool) { const w = this.minds.get(wool)!; w.vx += cx * 4; w.vy += cy * 4; }
    // Wool stops everything, but whoever is hit gets a fright, and so does the next one that hears it from close by. So it goes on and on.
    for (const o of this.minds.keys()) if (o !== t && o.n === CALM && (o === wool || Math.hypot(o.x - t.x, o.y - t.y) < C.hears)) { this.scare(o, t.owner); o.v = C.chain; S.do("chain", t.owner, o.x, o.y); }
    t.owner = "";
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const C = this.C, clever = this.rng() < skill, flock = this.flock;
    // Somebody is about to shoot me: out of the line.
    const danger = flock.filter((t) => t.n === SCARED && t.target === id)[0];
    if (danger && clever) {
      const side = Math.sign(Math.cos(danger.a) * (p.y - danger.y) - Math.sin(danger.a) * (p.x - danger.x)) || 1;
      b.mx = -Math.sin(danger.a) * side; b.my = Math.cos(danger.a) * side; b.b = this.rng() < 0.7;
      return void stayIn(b, p, this.s.r, 1.5);
    }
    const loaded = flock.filter((t) => t.n === CALM), close = loaded.filter((t) => Math.hypot(t.x - p.x, t.y - p.y) < C.shout * 0.95);
    if (p.meter <= 0 && close.length && close.some((t) => t.target && t.target !== id) && (!clever || !close.some((t) => t.target === id)) && this.rng() < 0.3 + skill * 0.5) b.a = true;
    // Sneak up on a sheep from behind, best on one that stares at somebody else.
    const worth = (t: Thing) => Math.hypot(t.x - p.x, t.y - p.y) + (t.target && t.target !== id ? 0 : 3) + (b.goal === t.target ? 0 : 0.4);
    const to = loaded.sort((x, y) => worth(x) - worth(y))[0];
    if (to) {
      b.goal = to.target;
      const bx = to.x - Math.cos(to.a) * 1.5, by = to.y - Math.sin(to.a) * 1.5, off = turn(to.a, Math.atan2(p.y - to.y, p.x - to.x));
      if (Math.abs(off) > 1.7) go(b, p, bx, by, Math.hypot(bx - p.x, by - p.y) < 0.4 ? 0 : 1);
      // In front of it: around it, not through it.
      else { const side = Math.sign(off) || 1, a = to.a + off + side * 0.9, d = Math.max(2, Math.hypot(p.x - to.x, p.y - to.y)); go(b, p, to.x + Math.cos(a) * d, to.y + Math.sin(a) * d); }
    } else { b.mood += (this.rng() - 0.5) * 1.5; b.mx = Math.cos(b.mood) * 0.7; b.my = Math.sin(b.mood) * 0.7; }
    stayIn(b, p, this.s.r, 1.6);
  }
}

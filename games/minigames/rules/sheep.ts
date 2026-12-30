import { go, stayIn, type Brain } from "../bots.ts";
import { walk } from "../move.ts";
import type { Command, PartyState, Player, Thing } from "../schema.ts";
import type { Moves } from "./mini.ts";
import { Revenge } from "./revenge.ts";

// Player: meter = seconds until you can shout again.
// Thing "sheep": a = where it looks, target = who it stares at, n = what it does (EATS and sees nobody, CALM, SCARED and about to shoot, EMPTY and reloading), v = seconds left of that, owner = who scared it.
// Thing "bale": stops people and shots.
export const CALM = 0, SCARED = 1, EMPTY = 2, EATS = 3;

export const sheepMoves: Moves = {
  step: walk,
  ground: (s) => ({ r: s.r, edge: "wall", dash: "b", solids: [...s.things.values()].filter((t) => t.kind === "bale") }),
};
const turn = (from: number, to: number) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

/** A shout inside this angle draws fire. Use the same angle for the warning. */
export const inFront = (t: Thing, p: Player, face: number) => Math.abs(turn(t.a, Math.atan2(p.y - t.y, p.x - t.x))) < face;

/** The gun sight and the shot both stop at the first bale, sheep or unshielded player. */
export function shotLine(s: PartyState, t: Thing, radius: number, range: number, spread: number) {
  const cx = Math.cos(t.a), cy = Math.sin(t.a);
  let far = range, hit = "", wool: Thing | null = null;
  const along = (x: number, y: number, r: number) => {
    const dx = x - t.x, dy = y - t.y, l = dx * cx + dy * cy;
    return l > 0.2 && Math.abs(dx * cy - dy * cx) < r ? l : Infinity;
  };
  for (const o of s.things.values()) {
    if (o === t || (o.kind !== "bale" && o.kind !== "sheep")) continue;
    const l = along(o.x, o.y, o.r);
    if (l < far) { far = l; wool = o.kind === "sheep" ? o : null; }
  }
  for (const [id, p] of s.players) {
    if (!p.inGame || !p.alive || p.shield > 0) continue;
    const l = along(p.x, p.y, radius + spread * Math.hypot(p.x - t.x, p.y - t.y) + 0.08);
    if (l < far) { far = l; hit = id; wool = null; }
  }
  return { far, hit, wool };
}

/** The sheep have the shotguns. Scare one from behind, and it shoots whoever it is staring at. Shout in the last blink before a shot, and it turns right around, away from you. */
export class Sheep extends Revenge {
  private get C() { return this.sim.content.sheep.main; }
  get limit() { return this.C.time; }
  private bales: Thing[] = [];
  /** Where each sheep strolls to, and when it panics by itself. */
  private minds = new Map<Thing, { x: number; y: number; stroll: number; vx: number; vy: number }>();
  private panic = 0; private more = 0; private full = 0; private salvo = 0; private stormy = -1;
  /** When a sheep last heard each player, and when it can fire at a quiet player again. */
  private loud = new Map<string, number>(); private next = new Map<string, number>();
  /** Who a sheep glares at, and until when: whoever shouted for nothing, or made another one shoot. */
  private glare = new Map<Thing, { id: string; until: number }>();
  private quiet(id: string): boolean { return this.s.timer - (this.loud.get(id) ?? this.C.calm) > this.C.quiet; }

  begin(): void {
    const S = this.sim, n = S.all().length;
    this.s.r = S.fit(this.C.arena);
    const off = this.rng() * 7, bales = Math.max(3, Math.round(this.s.r / 2.4));
    for (let i = 0; i < bales; i++) { const a = off + (i / bales) * Math.PI * 2, r = this.s.r * (i % 2 ? 0.36 : 0.62); this.bales.push(S.add("bale", { x: Math.cos(a) * r, y: Math.sin(a) * r, r: 0.8, a: this.rng() * 3 })); }
    for (let i = 0; i < Math.round(3 + n * this.C.perPlayer); i++) { const a = this.rng() * 7, r = this.s.r * 0.75 * Math.sqrt(this.rng()); this.join(Math.cos(a) * r, Math.sin(a) * r, this.rng() * 7); }
    this.panic = this.C.panicFrom; this.more = this.C.more; this.full = this.s.r;
  }
  private join(x: number, y: number, a: number, speed = 0): void {
    const t = this.sim.add("sheep", { x, y, a, r: 0.62, n: EATS });
    this.minds.set(t, { x, y, stroll: this.rng() * 3, vx: Math.cos(a) * speed, vy: Math.sin(a) * speed });
  }
  override spot(n: number, of: number) { const a = (n / of) * Math.PI * 2 + 0.4, r = this.s.r * 0.86; return { x: Math.cos(a) * r, y: Math.sin(a) * r }; }
  override ready(): void { this.sim.giveLives(4, 3, 3); }
  override blocks() { return this.bales; }
  private get flock(): Thing[] { return [...this.minds.keys()]; }

  override act(id: string, p: Player, _cmd: Command, pressed: { a: boolean; b: boolean }, dt: number): void {
    p.meter = Math.max(0, p.meter - dt);
    if (!pressed.a || p.meter > 0 || this.s.timer < this.C.calm) return;
    p.meter = this.C.shoutPause;
    // One that is eating only looks up.
    let seen = false, heard = 0;
    for (const t of this.flock) {
      if (Math.hypot(t.x - p.x, t.y - p.y) >= this.C.shout) continue;
      if (t.n === EATS) { this.wake(t); heard++; }
      else if (t.n === SCARED && t.v <= this.C.blink) { this.flip(t, id, p); heard++; }
      // From behind it shoots at what it was staring at. But if it sees who shouts, it is them.
      else if (t.n === CALM) { if (inFront(t, p, this.C.face)) { t.target = id; seen = true; } this.scare(t, id); heard++; }
    }
    if (seen) this.sim.do("seen", id, p.x, p.y);
    if (heard) return this.registerShout(id, p);
    // A shout for nobody: out of breath, and the nearest one wonders what that was.
    p.stun = Math.max(p.stun, this.C.breath); const near = this.closest(p, this.C.range);
    if (near) this.look(near, id, 1.6); this.sim.do("nobody", id, p.x, p.y);
  }
  /** The on-screen warning uses this same event to restart the quiet timer. */
  private registerShout(id: string, p: Player): void {
    this.loud.set(id, this.s.timer);
    this.sim.do("shout", id, p.x, p.y);
  }
  private closest(p: { x: number; y: number }, within: number): Thing | undefined { return this.flock.filter((t) => t.n === CALM && Math.hypot(t.x - p.x, t.y - p.y) < within).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0]; }
  private look(t: Thing, id: string, seconds: number): void { this.glare.set(t, { id, until: this.s.timer + seconds }); t.target = id; }
  /** It jumps right around and shoots away from whoever shouted. If that hits somebody, it is always worth a heart. */
  private flip(t: Thing, id: string, p: Player): void {
    const away = Math.atan2(t.y - p.y, t.x - p.x); let to = away, least = this.C.lucky;
    for (const [o, q] of this.sim.up()) { const a = Math.atan2(q.y - t.y, q.x - t.x), off = Math.abs(turn(away, a)); if (o !== id && q.shield <= 0 && off < least) { least = off; to = a; } }
    t.a = to; t.n = SCARED; t.v = 0.16; t.owner = id; t.target = ""; this.sure.set(t, id); this.sim.do("flip", id, t.x, t.y, to);
  }
  private sure = new Map<Thing, string>();
  /** A ghost scares the closest sheep, from whatever side. */
  override haunt(id: string, p: Player): void {
    const near = this.closest(p, this.C.shout * 1.2);
    if (!near) return super.haunt(id, p);
    p.barrierCd = this.sim.W.ghostCooldown * 0.7; this.registerShout(id, p); this.scare(near, id);
  }
  /** A ghost looks for a sheep that has somebody in sight. */
  override haunting(_id: string, p: Player, b: Brain): void {
    const t = this.flock.filter((o) => o.n === CALM && this.s.players.get(o.target)?.alive).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
    if (!t) { b.mood += (this.rng() - 0.5) * 1.6; b.mx = Math.cos(b.mood) * 0.5; b.my = Math.sin(b.mood) * 0.5; return stayIn(b, p, this.s.r); }
    go(b, p, t.x, t.y); const q = this.s.players.get(t.target)!; b.a = Math.hypot(t.x - p.x, t.y - p.y) < 1.2 && Math.abs(turn(t.a, Math.atan2(q.y - t.y, q.x - t.x))) < 0.2 && this.rng() < 0.3;
  }
  private wake(t: Thing): void { t.n = CALM; this.sim.do("wake", "", t.x, t.y); }
  private scare(t: Thing, by: string): void {
    t.n = SCARED; t.v = this.C.fright; t.owner = by;
    this.sim.do("scared", by, t.x, t.y);
  }

  step(dt: number): void {
    const S = this.sim, C = this.C, all = S.up(), now = this.s.timer, storm = C.time - now < C.storm;
    // One by one they stop eating, and new ones come over the fence.
    if (now > C.calm) {
      const eat = this.flock.filter((t) => t.n === EATS), up = this.minds.size * Math.min(1, storm ? 1 : C.awake + ((1 - C.awake) * (now - C.calm)) / Math.max(1, C.allAwake - C.calm));
      if (eat.length && this.minds.size - eat.length < Math.floor(up)) this.wake(eat[0]);
    }
    if (now > this.more && C.time - now > 8) {
      this.more = now + C.more;
      for (let i = 0; i < Math.max(1, Math.round(S.all().length / 6)); i++) { const a = this.rng() * 6.283, r = this.s.r - 0.7; this.join(Math.cos(a) * r, Math.sin(a) * r, a + Math.PI, 11); S.do("hop", "", Math.cos(a) * r, Math.sin(a) * r, a + Math.PI); }
    }
    // They do not trust whoever is quiet: the one that has them in sight shoots.
    for (const [id, p] of all) {
      if (!this.quiet(id) || p.shield > 0 || now < (this.next.get(id) ?? 0)) continue;
      const t = this.flock.filter((o) => o.n === CALM && o.target === id && Math.abs(turn(o.a, Math.atan2(p.y - o.y, p.x - o.x))) < 0.25).sort((x, y) => Math.hypot(x.x - p.x, x.y - p.y) - Math.hypot(y.x - p.x, y.y - p.y))[0];
      if (!t) continue;
      if (!this.next.has(id)) S.do("quiet", id, p.x, p.y);
      this.next.set(id, now + C.quietPause); this.scare(t, "");
    }
    for (const [t, m] of this.minds) {
      t.v = Math.max(0, t.v - dt);
      if (t.n !== EATS) this.stare(t, all, dt);
      this.stroll(t, m, all, dt);
      if (t.n === SCARED && t.v <= 0) this.shoot(t, m);
      else if (t.n === EMPTY && t.v <= 0) t.n = CALM;
      else if (t.n === EATS) t.target = "";
    }
    const many = S.all().length;
    if (this.stormy < 0 && (storm || (many > 3 && S.left().length <= many / 2))) { this.stormy = this.s.timer; this.salvo = this.stormy + 1.5; S.do("close", "", 0, 0); }
    if (this.stormy >= 0) this.storm();
    // Later on they get nervous, and shoot without any help.
    else if (this.s.timer > this.panic) {
      const ready = this.flock.filter((t) => t.n === CALM && t.target);
      if (ready.length) this.scare(ready[Math.floor(this.rng() * ready.length)], "");
      const late = (this.s.timer - C.panicFrom) / Math.max(1, C.time - C.panicFrom);
      // With two people left it is a storm.
      this.panic = this.s.timer + C.panicPause * (storm || (S.all().length > 2 && S.left().length <= 2) ? 0.22 : Math.max(0.12, 1 - late * 1.1)) * (6 / Math.max(4, this.flock.length));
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
    // A dodge during the lock works even if you were the one who shouted.
    if (t.n === SCARED && (this.sure.has(t) || t.v <= C.fixed)) return;
    let best = "", least = Infinity, to = 0;
    for (const [id, p] of all) {
      const dx = p.x - t.x, dy = p.y - t.y, d = Math.hypot(dx, dy), off = Math.abs(turn(t.a, Math.atan2(dy, dx)));
      const sly = this.quiet(id);
      if ((off > C.sight && !sly) || d > C.range) continue;
      const v = (d * (id === t.target ? 0.7 : 1) + off * 1.5) * (sly ? 0.4 : 1);
      if (v < least) { least = v; best = id; to = Math.atan2(dy, dx); }
    }
    const g = this.glare.get(t), who = g && this.s.timer < g.until ? this.s.players.get(g.id) : undefined;
    if (who?.alive && t.n === CALM) { t.target = g!.id; to = Math.atan2(who.y - t.y, who.x - t.x); }
    else if (t.n !== SCARED || !t.target) t.target = best;
    else { const p = this.s.players.get(t.target); if (p?.alive) to = Math.atan2(p.y - t.y, p.x - t.x); else { t.target = best; } }
    if (!t.target) { t.a += Math.sin(this.s.timer * 0.7 + t.x) * 0.8 * dt; return; }
    const most = (t.n !== SCARED ? C.turn * (who ? 2.4 : 1) : t.owner && t.owner === t.target ? C.turn * 1.6 : C.follow) * dt;
    t.a += Math.max(-most, Math.min(most, turn(t.a, to)));
  }
  private stroll(t: Thing, m: { x: number; y: number; stroll: number; vx: number; vy: number }, all: [string, Player][], dt: number): void {
    if ((m.stroll -= dt) <= 0) { m.stroll = 2 + this.rng() * 4; const a = this.rng() * 7, r = this.s.r * 0.8 * Math.sqrt(this.rng()); m.x = Math.cos(a) * r; m.y = Math.sin(a) * r; }
    const dx = m.x - t.x, dy = m.y - t.y, d = Math.hypot(dx, dy);
    if ((t.n === CALM || t.n === EATS) && d > 0.5) { t.x += (dx / d) * this.C.walk * dt; t.y += (dy / d) * this.C.walk * dt; }
    t.x += m.vx * dt; t.y += m.vy * dt; m.vx *= Math.exp(-4 * dt); m.vy *= Math.exp(-4 * dt);
    const away = (x: number, y: number, r: number) => { const ax = t.x - x, ay = t.y - y, far = Math.hypot(ax, ay) || 0.01; if (far < r) { t.x += (ax / far) * (r - far) * 0.5; t.y += (ay / far) * (r - far) * 0.5; } };
    for (const [, p] of all) away(p.x, p.y, t.r + this.sim.radius);
    for (const o of this.minds.keys()) if (o !== t) away(o.x, o.y, this.C.body * 2);
    for (let i = 0; i < 2; i++) for (const b of this.bales) away(b.x, b.y, this.C.body + b.r + 0.1);
    const far = Math.hypot(t.x, t.y), most = this.s.r - t.r;
    if (far > most) { t.x *= most / far; t.y *= most / far; }
  }
  private shoot(t: Thing, m: { vx: number; vy: number }): void {
    const C = this.C, S = this.sim, cx = Math.cos(t.a), cy = Math.sin(t.a);
    const { far, hit, wool } = shotLine(this.s, t, S.radius, C.range, C.spread);
    S.do("shot", t.owner, t.x, t.y, t.a, far);
    m.vx = -cx * 7; m.vy = -cy * 7;
    t.n = EMPTY; t.v = C.reload * (0.8 + this.rng() * 0.4);
    if (hit) {
      // The one that shot was scared by a person, or a ghost pushed somebody in front of it.
      this.lose(hit, t.owner || this.culprit(hit, 3), "away", t.a, this.sure.has(t));
    } else if (wool) { const w = this.minds.get(wool)!; w.vx += cx * 4; w.vy += cy * 4; }
    // Wool stops everything, but whoever is hit gets a fright, and so does the next one that hears it from close by. So it goes on and on.
    for (const o of this.minds.keys()) if (o !== t && (o.n === CALM || o === wool) && o.n !== SCARED && o.n !== EMPTY && (o === wool || Math.hypot(o.x - t.x, o.y - t.y) < C.hears)) { this.scare(o, t.owner); o.v = C.chain; S.do("chain", t.owner, o.x, o.y); }
    // And all others that are close look at whoever did this.
    const who = this.s.players.get(t.owner); if (who?.alive) for (const o of this.minds.keys()) if (o !== t && o.n === CALM && Math.hypot(o.x - t.x, o.y - t.y) < C.turns) this.look(o, t.owner, C.angry);
    t.owner = ""; this.sure.delete(t);
  }

  bot(id: string, p: Player, b: Brain, skill: number): void {
    const C = this.C, clever = this.rng() < skill, flock = this.flock;
    // Somebody is about to shoot me: out of the line.
    const danger = flock.filter((t) => t.n === SCARED && t.target === id)[0];
    if (danger && p.meter <= 0 && Math.hypot(danger.x - p.x, danger.y - p.y) < C.shout * 0.95 && danger.v < C.blink + 0.12 && this.rng() < skill * 0.7) { b.a = true; return; }
    if (danger && clever) {
      const side = Math.sign(Math.cos(danger.a) * (p.y - danger.y) - Math.sin(danger.a) * (p.x - danger.x)) || 1;
      b.mx = -Math.sin(danger.a) * side; b.my = Math.cos(danger.a) * side; b.b = this.rng() < 0.7;
      return void stayIn(b, p, this.s.r, 1.5);
    }
    const loaded = flock.filter((t) => t.n === CALM), close = loaded.filter((t) => Math.hypot(t.x - p.x, t.y - p.y) < C.shout * 0.95);
    if (p.meter <= 0 && close.length && close.some((t) => t.target && t.target !== id) && (!clever || !close.some((t) => t.target === id || inFront(t, p, this.C.face))) && this.rng() < 0.3 + skill * 0.5) b.a = true;
    // Too quiet for too long: shout, even when it is for nothing.
    if (p.meter <= 0 && this.s.timer - (this.loud.get(id) ?? C.calm) > C.quiet - 0.5 - skill && clever && close.length && !close.some((t) => t.target === id)) b.a = true;
    // Sneak up on a sheep from behind, best on one that stares at somebody else.
    const worth = (t: Thing) => Math.hypot(t.x - p.x, t.y - p.y) + (t.target && t.target !== id ? 0 : 3) + (b.goal === t.target ? 0 : 0.4);
    const to = loaded.sort((x, y) => worth(x) - worth(y))[0];
    if (to) {
      b.goal = to.target;
      const bx = to.x - Math.cos(to.a) * 1.5, by = to.y - Math.sin(to.a) * 1.5, off = turn(to.a, Math.atan2(p.y - to.y, p.x - to.x));
      if (Math.abs(off) > 1.7) {
        // Behind it, but never on one spot: whoever stands still is easy to hit.
        if (Math.hypot(bx - p.x, by - p.y) < 0.6) { if (this.rng() < 0.12) b.mood = -Math.sign(b.mood) || 1; const w = to.a + (Math.sign(b.mood) || 1) * 1.57; b.mx = Math.cos(w); b.my = Math.sin(w); } else go(b, p, bx, by);
      }
      // In front of it: around it, not through it.
      else { const side = Math.sign(off) || 1, a = to.a + off + side * 0.9, d = Math.max(2, Math.hypot(p.x - to.x, p.y - to.y)); go(b, p, to.x + Math.cos(a) * d, to.y + Math.sin(a) * d); }
    } else { b.mood += (this.rng() - 0.5) * 1.5; b.mx = Math.cos(b.mood) * 0.7; b.my = Math.sin(b.mood) * 0.7; }
    stayIn(b, p, this.s.r, 1.6);
  }
}

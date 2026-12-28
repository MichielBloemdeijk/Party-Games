import * as THREE from "three";
import { parts, unpack, type Fight, type Film, type Flight } from "../film.ts";
import { BUILD, WRECK } from "../rules.ts";
import { SIZE, isOpen } from "../map.ts";
import type { Content } from "../spec.ts";
import { fireOf } from "../suns.ts";
import type { Arrow } from "./arrows.ts";
import { FIRE, WHITE } from "./effects.ts";
import type { Fleet } from "./fleets.ts";
import { X, Z, clamp, ease, mix } from "./look.ts";
import type { ToneName } from "./sounds.ts";
import type { FlareView, Seen, Shot } from "./view.ts";

export interface Known { land: number[]; lanes: number[]; suns: number[] }
export interface Stage {
  view: FlareView; color(o: number): THREE.Color; content(): Content; me(): number; name(o: number): string; reach(left: number): number; tone(name: ToneName, gain: number): void; dirty(): void;
  /** A word in the middle of the screen. */ call(text: string, small: string, color: string, seconds: number): void;
  /** Who fights whom, below the picture. Null takes it away. */ versus(f: Fight | null): void;
  verdict(f: Fight): void;
  /** Where the camera goes when the film is over. */ home(): Shot;
}
type Act = { k: "reveal" | "fly" | "burst" | "end"; from: number; to: number } | { k: "fight"; from: number; to: number; fight: Fight };
interface Mover { f: Fleet; flight: Flight; x: number; y: number; z: number; tx: number; ty: number; tz: number; from: number; long: number; /** It waits here until its battle is shown. */ fight: Fight | null; gone: boolean; bow: number }
interface Fighter { f: Fleet; at: number; by: number; left: number; flight: Flight | null; dead: boolean; side: number }

/** Plays a round back: all plans at once, the best battles from close by, and the sun that bursts. */
export class Replay {
  film: Film | null = null;
  land: number[] = []; lanes: number[] = []; suns: number[] = [];
  seen: Seen & { owners: number[]; ships: number[]; builds: number[]; wrecks: number[]; done: number[] } = { owners: [], ships: [], builds: [], wrecks: [], done: [] };
  arrows: Arrow[] = [];
  heat = new Float32Array(SIZE);
  private s: Stage; private t = 0; private acts: Act[] = []; private act = -1;
  private movers: Mover[] = []; private fighters: Fighter[] = []; private nextShot = 0; private done = false;
  private home: Shot = { x: 0, z: 0, d: 20 }; private waves: { at: number; reach: number; hit: Set<number> }[] = []; private stageOf: "calm" | "shrink" | "blast" = "calm";
  private fight: Fight | null = null; private launched = new Set<Flight>(); private spin = 1;

  constructor(s: Stage) { this.s = s; }
  get active(): boolean { return !!this.film; }
  /** Seconds of the film, for the pictures of the screen. */
  get part(): string { return this.acts[this.act]?.k ?? ""; }

  start(film: Film, known: Known): void {
    const c = this.s.content(), P = parts(film, c), me = this.s.me(), { view } = this.s, b = film.before;
    this.film = film; this.t = 0; this.act = -1; this.movers = []; this.fighters = []; this.waves = []; this.stageOf = "calm"; this.fight = null; this.launched.clear();
    this.land = known.land.slice(); this.lanes = known.lanes.slice(); this.suns = known.suns.slice();
    this.seen = { owners: unpack(b.owners), ships: unpack(b.ships), builds: unpack(b.builds), wrecks: unpack(b.wrecks), done: Array(SIZE).fill(0) };
    this.home = this.s.home();
    // Your own battles first, and then the biggest of the others.
    const mine = (f: Fight) => f.holder === me || f.sides.some((x) => x.by === me), best = [...film.fights].sort((x, y) => Number(mine(y)) - Number(mine(x)) || y.score - x.score).slice(0, P.fights);
    // The best one last.
    best.reverse();
    let t = P.reveal; this.acts = [{ k: "reveal", from: 0, to: t }, { k: "fly", from: t, to: (t += P.fly) }];
    for (const fight of best) this.acts.push({ k: "fight", from: t, to: (t += P.fight), fight });
    if (P.burst) this.acts.push({ k: "burst", from: t, to: (t += P.burst) });
    this.acts.push({ k: "end", from: t, to: t + P.end });
    this.s.dirty();
  }
  skip(): void { if (this.film) this.finish(); }
  private finish(): void {
    this.film = null; this.arrows = []; this.s.view.flying = []; this.s.versus(null); this.s.view.speed = 7; this.s.view.stars.scale.fill(1);
    this.s.view.fields.shock(0, 0, 0, 0, 0); this.s.view.fields.shock(1, 0, 0, 0, 0); this.s.view.deep.flash(0, 0, 0, 1);
    this.s.view.goal = { ...this.home }; this.s.dirty();
  }

  // ---------------------------------------------------------------- the parts

  private enter(a: Act): void {
    const { view, tone } = this.s, f = this.film!, me = this.s.me(), { seen } = this;
    view.speed = 3.2;
    if (a.k === "reveal") {
      const near = f.flights.filter((x) => x.by === me), all = (near.length ? [...near, ...f.flights.filter((x) => near.some((n) => Math.hypot(X(n.to) - X(x.to), Z(n.to) - Z(x.to)) < 5))] : f.flights).flatMap((x) => [x.from, x.to]);
      const own = seen.owners.flatMap((o, i) => (o === me ? [i] : []));
      view.shot({ ...view.frame([...all, ...own]), steep: 0.6 });
      this.arrows = f.flights.filter((x) => x.from !== x.to).map((x) => ({ from: x.from, to: x.to, owner: x.by, on: x.by === me ? 1 : 0, attack: x.claim && seen.owners[x.to] > 0, jump: x.jump }));
      tone("reveal", 0.5);
    }
    if (a.k === "fly") {
      const fights = f.fights, shown = this.acts.flatMap((x) => (x.k === "fight" ? [x.fight] : []));
      for (const x of f.flights) if (x.from !== x.to) {
        const own = view.shipAt(x.from), size = 1, fight = x.claim ? fights.find((g) => g.sides.some((y) => y.by === x.by && y.from === x.from) && (g.at === x.to || g.between === x.to)) ?? null : null, col = Math.atan2(X(x.to) - X(x.from), Z(x.to) - Z(x.from)), wait = Math.random() * 0.12;
        const start = own && !x.jump ? { x: own.x, y: own.y, z: own.z } : { x: X(x.from) + 0.1, y: 0.62, z: Z(x.from) + 0.6 }, stop = fight ? 0.52 : 1, end = { x: X(x.to) + 0.1, z: Z(x.to) + 0.6 };
        if (this.launched.has(x)) continue;
        this.launched.add(x);
        const m: Mover = { f: { x: start.x, y: start.y, z: start.z, face: own?.face ?? col, bank: 0, pitch: 0, strength: x.strength, owner: x.by, size, burn: 0.4, stretch: 0, lampX: X(x.from), lampZ: Z(x.from), marks: 2, seed: x.from * 1.7 }, flight: x, ...start, tx: mix(start.x, end.x, stop), ty: 0.62, tz: mix(start.z, end.z, stop), from: this.t + 0.12 + wait, long: (this.acts[1].to - this.acts[1].from) * 0.78 - wait, fight: fight && shown.includes(fight) ? fight : null, gone: false, bow: (x.from % 2 ? 1 : -1) * 0.12 };
        if (x.jump) { m.x = m.tx; m.z = m.tz; m.f.size = 0; }
        this.movers.push(m);
        if (!x.fresh && !x.jump) seen.ships[x.from] = 0;
        view.effects.flash(3, start.x, start.y, start.z, this.s.color(x.by), 1.3, 0.5);
      }
      tone("jump", 0.6);
      // What people built, and the cards that they played.
      const after = unpack(f.after.builds), ships = unpack(f.after.ships), owners = unpack(f.after.owners);
      for (let i = 0; i < SIZE; i++) if (seen.owners[i] && owners[i] === seen.owners[i]) {
        const fresh = after[i] & ~seen.builds[i];
        if (fresh) { seen.builds[i] |= fresh; view.effects.ring(X(i), Z(i), this.s.color(owners[i]), 1.2, 0.6); }
        if (ships[i] > seen.ships[i] && !f.flights.some((x) => x.to === i || x.from === i)) seen.ships[i] = ships[i];
      }
      for (const [i, o] of f.settled) { seen.owners[i] = o; view.effects.ring(X(i), Z(i), this.s.color(o), 1.6, 0.9); }
      this.s.dirty();
    }
    if (a.k === "fight") this.openFight(a.fight);
    if (a.k === "burst") {
      const own = f.bursts.map((b) => ({ b, v: b.burnt.filter((i) => seen.owners[i] === me).length * 10 + b.burnt.filter((i) => seen.owners[i]).length - Math.hypot(X(b.at) - this.home.x, Z(b.at) - this.home.z) * 0.05 })).sort((x, y) => y.v - x.v)[0].b;
      view.speed = 3.6; view.shot({ x: X(own.at), z: Z(own.at) + 0.3, y: 0.3, d: (5.5 + own.reach * 2.6) * clamp(1.1 / view.camera.aspect, 1, 1.6), steep: 0.4, turn: 0.22 });
      this.waves = f.bursts.map((b) => ({ at: b.at, reach: b.reach, hit: new Set() }));
      tone("charge", 0.8);
    }
    if (a.k === "end") {
      const a1 = f.after; view.speed = 3.4; view.shot(this.home);
      this.land = this.land.map((v, i) => (f.bursts.some((b) => b.at === i) ? 0 : v));
      Object.assign(this.seen, { owners: unpack(a1.owners), ships: unpack(a1.ships), builds: unpack(a1.builds), wrecks: unpack(a1.wrecks) });
      this.arrows = []; view.flying = []; this.movers = []; this.s.versus(null);
      for (const x of f.falls) if (x.to >= 0) { view.effects.ring(X(x.to), Z(x.to), this.s.color(x.of), 2.4, 1); view.effects.flash(3, X(x.to), 0.4, Z(x.to), this.s.color(x.of), 2, 0.6); }
      this.s.dirty();
    }
  }
  private leave(a: Act): void {
    if (a.k === "fight" && !this.done) this.decide(a.fight);
    if (a.k === "fight") { for (const x of this.fighters) if (!x.dead) this.rest(x); this.fighters = []; this.s.versus(null); }
    if (a.k === "fly") for (const m of this.movers) if (!m.gone && !m.fight) this.arrive(m);
  }

  // ---------------------------------------------------------------- flying

  private arrive(m: Mover): void {
    const { view, tone } = this.s, x = m.flight, { seen } = this, c = this.s.color(x.by), i = x.to;
    m.gone = true;
    // A battle that nobody looks at is over in one blow.
    if (x.claim && !x.won) { view.effects.boom(m.f.x, m.f.y, m.f.z, c, 0.5 + x.strength * 0.15); if (x.left) { const back = seen.owners[x.from] === x.by ? x.from : -1; if (back >= 0) { view.settle(back, m.f); seen.ships[back] = x.left; } } this.s.dirty(); return; }
    if (seen.owners[i] !== x.by) {
      const fight = this.film!.fights.find((g) => g.at === i);
      if (fight) view.effects.boom(X(i), 0.5, Z(i), FIRE, 0.7);
      seen.owners[i] = x.by; seen.builds[i] &= ~BUILD.CORE; seen.wrecks[i] = 0; view.effects.ring(X(i), Z(i), c, 1.5, 0.7); tone("take", 0.22);
      seen.ships[i] = x.left;
    } else seen.ships[i] = Math.min(4, seen.ships[i] + x.left);
    view.settle(i, m.f);
    this.s.dirty();
  }
  private fly(dt: number): void {
    const { view } = this.s;
    for (const m of this.movers) {
      if (m.gone) continue;
      const u = clamp((this.t - m.from) / m.long), e = u < 0.5 ? 4 * u * u * u : 1 - (2 - 2 * u) ** 3 / 2, f = m.f, dx = m.tx - m.x, dz = m.tz - m.z, l = Math.hypot(dx, dz) || 1, b = Math.sin(e * Math.PI) * m.bow * l, x = m.x + dx * e - (dz / l) * b, z = m.z + dz * e + (dx / l) * b;
      const want = l > 0.3 ? Math.atan2(x - f.x, z - f.z) : f.face, moving = Math.hypot(x - f.x, z - f.z) > 0.0005, turn = moving ? Math.atan2(Math.sin(want - f.face), Math.cos(want - f.face)) : 0, v = Math.hypot(x - f.x, z - f.z) / Math.max(0.001, dt);
      f.face += turn * (1 - Math.exp(-dt * 12)); f.bank = mix(f.bank, clamp(-turn * 1.4 + m.bow * 2 * Math.cos(e * Math.PI) * Number(moving), -0.8, 0.8), 1 - Math.exp(-dt * 9));
      f.x = x; f.z = z; f.y = mix(m.y, m.ty, e) + Math.sin(e * Math.PI) * 0.35; f.pitch = Math.cos(e * Math.PI) * 0.18 * Number(moving);
      f.burn = 0.4 + clamp(v * 0.22, 0, 1.6); f.stretch = clamp((v - 4) * 0.07, 0, 0.9); f.marks = v > 3 ? 1 : 2;
      f.lampX = u < 0.5 ? X(m.flight.from) : X(m.flight.to); f.lampZ = u < 0.5 ? Z(m.flight.from) : Z(m.flight.to);
      if (m.flight.jump && u > 0.1) { if (!f.size) { view.effects.flash(3, m.tx, 0.62, m.tz, this.s.color(f.owner), 3, 0.7); view.effects.ring(m.tx, m.tz, this.s.color(f.owner), 2, 0.8); this.s.tone("jump", 0.6); } f.size = ease((u - 0.1) * 5); }
      if (u >= 1 && !m.fight) this.arrive(m);
    }
  }

  // ---------------------------------------------------------------- fighting

  private spot(g: Fight): [number, number] { return g.between >= 0 ? [(X(g.at) + X(g.between)) / 2, (Z(g.at) + Z(g.between)) / 2] : [X(g.at), Z(g.at)]; }
  private openFight(g: Fight): void {
    const { view } = this.s, [x, z] = this.spot(g), f = this.film!;
    this.fight = g; this.done = false; this.nextShot = this.t + 0.3; this.fighters = [];
    this.spin = (g.at + f.round) % 2 ? 1 : -1;
    g.sides.forEach((s, n) => {
      const m = this.movers.find((y) => !y.gone && y.flight.by === s.by && y.flight.from === s.from && y.fight === g);
      if (m) m.gone = true;
      const from = s.from >= 0 ? s.from : g.at, at = Math.atan2(X(from) - x, Z(from) - z) + (from === g.at ? n * 2 : 0), ship = m?.f ?? { x: x + Math.sin(at) * 2, y: 0.7, z: z + Math.cos(at) * 2, face: at + Math.PI, bank: 0, pitch: 0, strength: s.strength, owner: s.by, size: 1, burn: 1, stretch: 0, lampX: x, lampZ: z, marks: 2, seed: n * 3.1 };
      this.fighters.push({ f: ship, at, by: s.by, left: s.left, flight: m?.flight ?? null, dead: false, side: 1 });
    });
    // They face each other, whatever side they came from, so that you see both.
    const first = this.fighters[0].at; if (this.fighters[1]) this.fighters[1].at = first + Math.PI; if (this.fighters[2]) this.fighters[2].at = first + Math.PI / 2 * this.spin;
    if (g.guard) {
      const old = view.shipAt(g.at); this.seen.ships[g.at] = 0;
      this.fighters.push({ f: { x: old?.x ?? x, y: old?.y ?? 0.6, z: old?.z ?? z, face: old?.face ?? 0, bank: 0, pitch: 0, strength: g.guard, owner: g.holder, size: 1, burn: 0.6, stretch: 0, lampX: x, lampZ: z, marks: 2, seed: 9 }, at: first + (this.fighters.length > 1 ? -Math.PI / 2 * this.spin : Math.PI), by: g.holder, left: g.winner === g.holder ? g.guard : 0, flight: null, dead: false, side: 0 });
    }
    view.speed = 3.6;
    // From the side of the attack, so that both are in the picture, and never through the black hole.
    const back = 5, side = (v: number) => Math.atan2(Math.sin(v), Math.cos(v)), clear = (v: number) => { let near = 99; for (let k = 0.3; k <= 1; k += 0.1) near = Math.min(near, Math.hypot(x + Math.sin(v) * back * k, z + Math.cos(v) * back * k)); return near - view.holeSize * 1.6; };
    const ways = (view.camera.aspect < 0.8 ? [0.2, 0.8, 0.28, 0.72, 0.14] : [0.5, 0.35, 0.65, 0.2, 0.8]).flatMap((k) => [first + Math.PI * k, first - Math.PI * k]).map(side), good = ways.map((v, n) => ({ v, cost: Math.abs(v) * 0.5 + Math.floor(n / 2) * 0.25 + Math.max(0, 1 - clear(v)) * 5 })).sort((p, q) => p.cost - q.cost)[0].v;
    // One fleet against planets: look between the two.
    const off = this.fighters.length < 2 ? 0.7 : 0;
    view.shot({ x: x + Math.sin(first) * off, z: z + Math.cos(first) * off, y: view.camera.aspect < 0.8 ? 0.75 : 1.15, d: (4 + Math.min(1.4, (this.fighters.length - 2) * 0.6)) * clamp(1.25 / view.camera.aspect, 1, 2.15), steep: 0.27, turn: good });
    this.s.versus(g); this.s.tone("jump", 0.5);
    this.s.dirty();
  }
  private brawl(a: Extract<Act, { k: "fight" }>, dt: number): void {
    const { view, tone } = this.s, e = view.effects, g = a.fight, u = (this.t - a.from) / (a.to - a.from), [cx, cz] = this.spot(g), k = 1 - Math.exp(-dt * 5), T = this.t - a.from;
    this.fighters.forEach((w, n) => {
      if (w.dead) return;
      const f = w.f, r = (this.fighters.length > 1 ? 0.98 : 1.1) - 0.16 * Math.sin(T * 2.4 + n * 2), ang = w.at + this.spin * (T * 0.22 - 0.3 + 0.12 * Math.sin(T * 1.7 + n)), won = this.done && w.left > 0;
      let gx = cx + Math.sin(ang) * r, gz = cz + Math.cos(ang) * r, gy = 0.95 + 0.18 * Math.sin(T * 1.9 + n * 1.3), face = Math.atan2(cx - f.x, cz - f.z) - this.spin * 0.45;
      if (won && w.by === g.winner) { gx = X(g.at) + 0.1; gz = Z(g.at) + 0.6; gy = 0.62; face = Math.atan2(gx - f.x, gz - f.z); }
      else if (won && w.flight) { gx = X(w.flight.from) + 0.1; gz = Z(w.flight.from) + 0.6; face = Math.atan2(gx - f.x, gz - f.z); }
      const turn = Math.atan2(Math.sin(face - f.face), Math.cos(face - f.face)); f.face += turn * k; f.bank = mix(f.bank, clamp(this.spin * 0.4 - turn * 0.7, -0.9, 0.9), k);
      f.x = mix(f.x, gx, k * 0.9); f.z = mix(f.z, gz, k * 0.9); f.y = mix(f.y, gy, k); f.burn = mix(f.burn, 0.9, k); f.stretch = mix(f.stretch, 0, k); f.pitch = 0; f.size = mix(f.size, this.done && w.left ? 1 : 1.35, k); f.lampX = cx; f.lampZ = cz;
    });
    if (!this.done && this.t > this.nextShot && u < 0.6) {
      this.nextShot = this.t + 0.1 + Math.random() * 0.08;
      const guns = this.fighters.filter((w) => !w.dead), w = guns[Math.floor(Math.random() * (guns.length + (g.guard || g.between >= 0 ? 0 : 1)))];
      const foes = guns.filter((x) => x.by !== w?.by), foe = foes[Math.floor(Math.random() * foes.length)], c = this.s.color(w ? w.by : g.holder), near = () => (Math.random() - 0.5) * 0.4;
      // Without a fleet the planets shoot back.
      const x0 = w ? w.f.x + near() * 0.8 : X(g.at) + near(), y0 = w ? w.f.y : 0.35, z0 = w ? w.f.z + near() * 0.8 : Z(g.at) + near(), tx = (foe ? foe.f.x : X(g.at)) + near(), ty = foe ? foe.f.y + near() * 0.4 : 0.3, tz = (foe ? foe.f.z : Z(g.at)) + near();
      const shield = g.shield && (!foe || foe.by === g.holder), l = Math.hypot(tx - x0, tz - z0) || 1, sx = (tz - z0) / l, sz = -(tx - x0) / l, two = 1 + Math.min(2, w?.f.strength ?? 1);
      e.flash(0, x0, y0, z0, c, 0.5, 0.16);
      // A salvo: shots next to each other.
      for (let q = 0; q < two; q++) {
        const o = (q - (two - 1) / 2) * 0.13, last = q === 0;
        e.shot(x0 + sx * o, y0, z0 + sz * o, tx + sx * o, ty, tz + sz * o, c, 0.1 + 0.015 * (w?.f.strength ?? 1), () => {
          e.burst(tx + sx * o, ty, tz + sz * o, FIRE, 6, 1.5, 0.9);
          if (!last) return;
          if (shield) e.flash(2, X(g.at), 0.35, Z(g.at), this.s.color(g.holder), 1.15, 0.45); else { e.flash(2, tx, ty, tz, c, 0.6, 0.32); e.flash(0, tx, ty, tz, FIRE, 0.7, 0.2); }
          view.jolt(0.14);
        });
      }
      if (Math.random() < 0.7) tone("laser", 0.12 + Math.random() * 0.08);
    }
    if (!this.done && u > 0.62) this.decide(g);
  }
  /** The blow that ends it. */
  private decide(g: Fight): void {
    const { view, tone } = this.s, e = view.effects, { seen } = this;
    this.done = true;
    let lost = 0;
    for (const w of this.fighters) if (!w.left) {
      w.dead = true; lost += w.f.strength;
      const c = this.s.color(w.by), n = w.f.strength;
      e.boom(w.f.x, w.f.y, w.f.z, c, 0.8 + n * 0.22);
      for (let i = 1; i < n + 1; i++) setTimeout(() => { if (this.film) e.boom(w.f.x + (Math.random() - 0.5) * 0.9, w.f.y + Math.random() * 0.3, w.f.z + (Math.random() - 0.5) * 0.9, c, 0.55); }, i * 110);
    }
    if (g.capital && g.winner !== g.holder) { e.flash(0, X(g.at), 0.4, Z(g.at), WHITE, 4, 0.7); e.boom(X(g.at), 0.5, Z(g.at), this.s.color(g.holder), 2); e.ring(X(g.at), Z(g.at), FIRE, 5, 1.2); tone("fall", 0.9); view.jolt(1); }
    tone("boom", 0.4 + lost * 0.08); view.jolt(0.45 + lost * 0.08);
    if (seen.owners[g.at] !== g.winner) { seen.owners[g.at] = g.winner; seen.builds[g.at] &= ~BUILD.CORE; e.ring(X(g.at), Z(g.at), this.s.color(g.winner), 2.1, 0.9); }
    this.s.verdict(g); this.s.dirty();
  }
  private rest(w: Fighter): void {
    const { seen } = this, i = w.by === this.fight?.winner ? this.fight.at : w.flight?.from ?? -1;
    w.dead = true;
    if (i < 0 || seen.owners[i] !== w.by || seen.ships[i]) return;
    seen.ships[i] = w.left; this.s.view.settle(i, w.f); this.s.dirty();
  }

  // ---------------------------------------------------------------- the burst

  /** Who pays for it, in a few words. */
  private toll(f: Film): string {
    const me = this.s.me(), { seen } = this, lost = new Map<number, number>(), many = (n: number) => `${n} ${n === 1 ? "system" : "systems"}`;
    for (const b of f.bursts) for (const i of b.burnt) if (seen.owners[i]) lost.set(seen.owners[i], (lost.get(seen.owners[i]) ?? 0) + 1);
    if (lost.get(me)) return `You lose ${many(lost.get(me)!)}`;
    if (f.bursts.some((b) => b.safe.some((i) => seen.owners[i] === me))) return "Your shield holds";
    const most = [...lost].sort((x, y) => y[1] - x[1])[0];
    return most ? `${this.s.name(most[0])} loses ${many(most[1])}` : "";
  }

  private nova(a: Act): void {
    const { view, tone } = this.s, e = view.effects, f0 = this.film!, u = (this.t - a.from), long = a.to - a.from, squeeze = long * 0.34, go = this.stageOf, { seen } = this;
    if (u < squeeze) {
      const k = u / squeeze;
      if (go === "calm") { this.stageOf = "shrink"; this.s.dirty(); }
      for (const w of this.waves) {
        view.stars.scale[w.at] = k < 0.72 ? 1 + 0.55 * ease(k / 0.72) + 0.05 * Math.sin(this.t * 43) * k : mix(1.55, 0.16, ease((k - 0.72) / 0.24));
        // Everything is pulled in.
        for (let i = 0; i < 2; i++) { const ang = Math.random() * 7, r = 2.4 + Math.random() * w.reach; e.spark(X(w.at) + Math.cos(ang) * r, 0.2 + Math.random() * 0.6, Z(w.at) + Math.sin(ang) * r, FIRE, -Math.cos(ang) * r * 2.4 + Math.sin(ang) * 1.5, 0, -Math.sin(ang) * r * 2.4 - Math.cos(ang) * 1.5, 0.45, 0.09 + 0.08 * k, 0.2); }
      }
      view.jolt(0.22 + 0.3 * k);
      return;
    }
    if (go !== "blast") {
      this.stageOf = "blast";
      view.speed = 5;
      for (const w of this.waves) {
        const x = X(w.at), z = Z(w.at);
        this.land[w.at] = 0; seen.owners[w.at] = seen.ships[w.at] = seen.builds[w.at] = seen.wrecks[w.at] = 0; view.stars.scale[w.at] = 1; w.hit.add(w.at);
        e.flash(0, x, 0.4, z, WHITE, 7 + w.reach * 2.5, 0.75); e.flash(1, x, 0.4, z, FIRE, 2.6 + w.reach, 1.9); e.ring(x, z, WHITE, 5 + w.reach * 2.4, 1.1); e.ring(x, z, FIRE, 4 + w.reach * 2, 1.7, 0.4); e.burst(x, 0.5, z, FIRE, 190, 8, 1.9); e.burst(x, 0.5, z, WHITE, 70, 12, 1.3);
      }
      view.goal.d *= 1.75; view.goal.steep = 0.52; this.s.call("The sun bursts!", this.toll(f0), "#ff8a35", 2.2); view.jolt(1.5); tone("blast", 1); navigator.vibrate?.(180);
      this.s.dirty();
    }
    const b = u - squeeze, f = this.film!;
    this.waves.forEach((w, n) => {
      const r = b * 3.1, most = w.reach * 2 + 1.1, p = clamp(1 - (r - most) / 1.6) * clamp(1.5 - b * 0.35);
      if (n < 2) view.fields.shock(n as 0 | 1, X(w.at), Z(w.at), r, r < most + 2 ? p * 1.5 : 0);
      const x = f.bursts[n];
      for (const i of [...x.burnt, ...x.safe]) {
        if (w.hit.has(i) || Math.hypot(X(i) - X(w.at), Z(i) - Z(w.at)) > r) continue;
        w.hit.add(i);
        if (x.safe.includes(i)) { e.flash(2, X(i), 0.35, Z(i), this.s.color(seen.owners[i]), 1.2, 0.8); tone("shield", 0.35); continue; }
        if (!isOpen(this.land[i])) continue;
        if (seen.ships[i]) e.boom(X(i) + 0.1, 0.6, Z(i) + 0.6, this.s.color(seen.owners[i]), 0.9 + seen.ships[i] * 0.2);
        else if (seen.owners[i]) e.boom(X(i), 0.4, Z(i), this.s.color(seen.owners[i]), 0.7);
        else e.flash(1, X(i), 0.3, Z(i), FIRE, 0.7, 0.8);
        const dx = X(i) - X(w.at), dz = Z(i) - Z(w.at), l = Math.hypot(dx, dz) || 1;
        for (let q = 0; q < 14; q++) { const v = 2 + Math.random() * 4; e.spark(X(i) + (Math.random() - 0.5), 0.3, Z(i) + (Math.random() - 0.5), FIRE, (dx / l) * v + (Math.random() - 0.5) * 2, Math.random() * 1.2, (dz / l) * v + (Math.random() - 0.5) * 2, 0.7 + Math.random() * 0.8, 0.13, 1.6); }
        seen.owners[i] = seen.ships[i] = seen.builds[i] = 0; seen.wrecks[i] = WRECK.EMBER; tone("boom", 0.3); this.s.dirty();
      }
    });
    view.deep.flash(X(this.waves[0].at), Z(this.waves[0].at), 3.2 * Math.exp(-b * 1.1), 5);
  }

  // ---------------------------------------------------------------- every frame

  render(dt: number): void {
    const f = this.film;
    if (!f) return;
    this.t += dt;
    while (this.act + 1 < this.acts.length && this.t >= this.acts[this.act + 1].from) {
      if (this.act >= 0) this.leave(this.acts[this.act]);
      this.enter(this.acts[++this.act]);
    }
    const a = this.acts[this.act], u = (this.t - a.from) / Math.max(0.01, a.to - a.from), { view } = this.s;
    if (a.k === "reveal") this.arrows.forEach((x, n) => { x.on = x.owner === this.s.me() ? 1 : ease(u * 2.2 - (n % 7) * 0.1); });
    else this.arrows.forEach((x) => { x.fade = Math.max(0, (x.fade ?? 1) - dt * 1.9); });
    if (a.k !== "reveal" && this.arrows.length && this.arrows.every((x) => !x.fade)) this.arrows = [];
    this.fly(dt);
    if (a.k === "fight") this.brawl(a, dt);
    if (a.k === "burst") this.nova(a);
    // Fleets that wait for their battle fly in circles.
    view.flying = [...this.movers.filter((m) => !m.gone).map((m) => m.f), ...this.fighters.filter((w) => !w.dead).map((w) => w.f)];
    if (a.k === "end" && u >= 1) this.finish();
  }
  /** The place that has all the light, or -1. */
  get spotlight(): number[] { const a = this.acts[this.act]; if (a?.k === "burst" && this.stageOf !== "blast") return this.waves.flatMap((w) => [w.at]); return a?.k === "fight" ? [a.fight.at, ...(a.fight.between >= 0 ? [a.fight.between] : [])] : []; }
  /** How far every sun has swollen, and what will burn. */
  fire(): Map<number, number> { return this.stageOf === "blast" ? fireOf(this.suns.map((v, i) => (this.film?.bursts.some((b) => b.at === i) ? 0 : v)), this.s.reach) : fireOf(this.suns, this.s.reach); }
}
export const heatOf = (left: number, fuse: number): number => (left ? clamp(1 - (left - 1) / Math.max(1, fuse), 0.3, 1) : 0);

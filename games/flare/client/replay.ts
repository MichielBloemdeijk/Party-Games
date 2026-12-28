import * as THREE from "three";
import { parts, sunCards, unpack, type Fight, type Film, type Flight } from "../film.ts";
import { BUILD, WRECK } from "../rules.ts";
import { SIZE, isOpen } from "../map.ts";
import type { Content } from "../spec.ts";
import { DOUBT, fireOf } from "../suns.ts";
import type { Arrow } from "./arrows.ts";
import { HULL, KILL, clockOf, lens, pose, staging, trail, type Actor, type Party, type Pose, type Stage as Set, type V3 } from "./choreo.ts";
import { FIRE, WHITE } from "./effects.ts";
import { ENGINES } from "./art.ts";
import { BITS, type Fleet } from "./fleets.ts";
import { X, Z, aim, clamp, clock, ease, mix } from "./look.ts";
import type { ToneName } from "./sounds.ts";
import type { FlareView, Seen, Shot } from "./view.ts";

export interface Known { land: number[]; lanes: number[]; suns: number[]; /** Suns that are cold. */ calm: number[] }
export interface Stage {
  view: FlareView; color(o: number): THREE.Color; content(): Content; me(): number; name(o: number): string; reach(left: number): number; tone(name: ToneName, gain: number, speed?: number): void; dirty(): void;
  /** A word in the middle of the screen. */ call(text: string, small: string, color: string, seconds: number): void;
  /** Who fights whom, below the picture. Null takes it away. */ versus(f: Fight | null, /** Who is on the left, and so on. */ order?: readonly number[]): void;
  verdict(f: Fight, draw: boolean): void;
  /** What a burst costs you, one by one. Below 0 takes it away. */ toll(lost: number, text: string, others?: readonly [owner: number, lost: number][]): void;
  /** These systems burnt, and a sun is gone. */ burnt(at: number, tiles: readonly number[]): void;
  /** Where the camera goes when the film is over. */ home(): Shot;
}
type Act = { k: "reveal" | "fly" | "card" | "burst" | "end"; from: number; to: number } | { k: "fight"; from: number; to: number; fight: Fight; /** Its battle, and what still has to be worked out of it. */ set?: Set; work: Generator<void, Set>; order: number[] };
interface Mover { f: Fleet; flight: Flight; x: number; y: number; z: number; tx: number; ty: number; tz: number; from: number; long: number; /** It waits here until its battle is shown. */ fight: Fight | null; gone: boolean; bow: number }
/** A ship on the stage of a battle. */
interface Player { a: Actor; q: Pose; f: Fleet; seen: boolean }
/** A part of a ship that broke. */
interface Bit { f: Fleet; vx: number; vy: number; vz: number; a: number; b: number; c: number; born: number; smoke: number; size: number }

/** Plays a round back: all plans at once, the best battles from close by, and the sun that bursts. */
export class Replay {
  film: Film | null = null;
  land: number[] = []; lanes: number[] = []; suns: number[] = []; calm: number[] = [];
  seen: Seen & { owners: number[]; ships: number[]; builds: number[]; wrecks: number[]; done: number[] } = { owners: [], ships: [], builds: [], wrecks: [], done: [] };
  arrows: Arrow[] = [];
  heat = new Float32Array(SIZE);
  private s: Stage; private t = 0; private acts: Act[] = []; private act = -1;
  private movers: Mover[] = []; private players: Player[] = []; private bits: Bit[] = []; private set: Set | null = null; private shots = 0; private done = false;
  private home: Shot = { x: 0, z: 0, d: 20 }; private waves: { at: number; reach: number; plan: { i: number; t: number }[]; next: number; end: number }[] = []; private lost = 0; private told = false; private slow = 0;
  /** Suns that are cold at this moment. */
  frost: ReadonlySet<number> = new Set();
  private stageOf: "calm" | "shrink" | "blast" = "calm";
  private fight: Fight | null = null; private launched = new Set<Flight>(); private spin = 1;

  constructor(s: Stage) { this.s = s; }
  get active(): boolean { return !!this.film; }
  /** Seconds of the film, for the pictures of the screen. */
  get part(): string { return this.acts[this.act]?.k ?? ""; }

  start(film: Film, known: Known): void {
    const c = this.s.content(), me = this.s.me(), P = parts(film, c, me), { view } = this.s, b = film.before;
    this.film = film; this.t = 0; this.act = -1; this.movers = []; this.players = []; this.bits = []; this.set = null; this.waves = []; this.lost = 0; this.told = false; this.frost = new Set(known.calm.flatMap((v, i) => (v ? [i] : []))); this.stageOf = "calm"; this.fight = null; this.launched.clear();
    this.land = known.land.slice(); this.lanes = known.lanes.slice(); this.suns = known.suns.slice(); this.calm = known.calm.slice();
    this.seen = { owners: unpack(b.owners), ships: unpack(b.ships), builds: unpack(b.builds), wrecks: unpack(b.wrecks), done: Array(SIZE).fill(0) };
    this.home = this.s.home();
    let t = P.reveal; this.acts = [{ k: "reveal", from: 0, to: t }, { k: "fly", from: t, to: (t += P.fly) }];
    for (const { fight, long } of P.fights) { const [parties, order] = this.cast(fight); this.acts.push({ k: "fight", from: t, to: (t += long), fight, order, work: staging(parties, view.camera.aspect, long, fight.at + film.round) }); }
    if (P.card) this.acts.push({ k: "card", from: t, to: (t += P.card) });
    if (P.burst) this.acts.push({ k: "burst", from: t, to: (t += P.burst) });
    this.acts.push({ k: "end", from: t, to: t + P.end });
    this.s.dirty();
  }
  skip(): void { if (this.film) this.finish(); }
  private finish(): void {
    for (const b of this.film!.bursts) this.s.burnt(b.at, [b.at, ...b.burnt]);
    this.film = null; this.arrows = []; this.s.view.flying = []; this.s.view.stars.set = null; this.s.view.stars.station = null; this.s.view.eye = null; this.set = null; this.s.view.effects.wind.set(0, 0, 0); this.s.view.trails.clear(); this.s.view.trails.done(); this.players = []; this.bits = []; this.s.versus(null); this.s.toll(-1, ""); this.s.view.wall.clear(); this.s.view.wall.done(); this.s.view.speed = 7; this.s.view.stars.scale.fill(1);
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
    if (a.k === "fight") this.openFight(a);
    if (a.k === "card") this.openCard();
    if (a.k === "burst") {
      const own = f.bursts.map((b) => ({ b, v: b.burnt.filter((i) => seen.owners[i] === me).length * 10 + b.burnt.filter((i) => seen.owners[i]).length - Math.hypot(X(b.at) - this.home.x, Z(b.at) - this.home.z) * 0.05 })).sort((x, y) => y.v - x.v)[0].b;
      view.speed = 3.6; view.shot({ x: X(own.at), z: Z(own.at) + 0.3, y: 0.3, d: (5.2 + own.reach * 2.4) * clamp(1.1 / view.camera.aspect, 1, 1.6), steep: 0.36, turn: 0.22 });
      this.sum = this.toll(f);
      this.waves = f.bursts.map((b) => ({ at: b.at, reach: b.reach, ...this.plan(b) }));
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
    if (a.k === "fight") { if (!this.done) this.decide(a.fight); this.rest(a.fight); const { view } = this.s; view.stars.set = null; view.eye = null; view.effects.clear(); view.effects.wind.set(0, 0, 0); view.trails.clear(); view.trails.done(); this.players = []; this.bits = []; this.queue = []; this.set = null; this.s.versus(null);
      // Back at the map: close to where it happened, and then up.
      view.shot({ x: X(a.fight.at), z: Z(a.fight.at) + 0.4, d: 8.5, steep: 0.5 }, true); view.shot({ ...this.home }); }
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

  // The stage hangs above the star they fight for, turned by `way`.
  private ox = 0; private oy = 0; private oz = 0; private way = 0; private queue: { t: number; f: () => void }[] = []; private clockT = 0; private flow = { x: 0, y: 0, z: 0 };
  /** Who is in a battle. Whoever attacks is on the left, except when that is somebody else and you are the other one. */
  private cast(g: Fight): [Party[], number[]] {
    const p: Party[] = g.sides.slice(0, 3).map((s) => ({ by: s.by, strength: s.strength, left: s.left, back: s.left > 0 && s.by !== g.winner, station: false }));
    if (g.holder && p.length < 3) p.push({ by: g.holder, strength: g.guard || Math.max(1, g.wall), left: g.winner === g.holder ? g.guard || 1 : 0, back: false, station: !g.guard });
    if (p.length === 2 && p[1].by === this.s.me()) p.reverse();
    return [p, p.map((x) => x.by)];
  }
  /** A place of the stage in the galaxy. */
  private put(x: number, y: number, z: number, o: { x: number; y: number; z: number }): void { const s = Math.sin(this.way), c = Math.cos(this.way); o.x = this.ox + x * c + z * s; o.y = this.oy + y; o.z = this.oz - x * s + z * c; }
  /** Works on the battles that are still to come, for a few milliseconds. */
  private prepare(): void { const until = performance.now() + 4; for (const a of this.acts) if (a.k === "fight" && !a.set) for (;;) { const r = a.work.next(); if (r.done) { a.set = r.value; break; } if (performance.now() > until) return; } }
  private openFight(a: Extract<Act, { k: "fight" }>): void {
    const { view } = this.s, g = a.fight, x = X(g.at), z = Z(g.at); while (!a.set) { const r = a.work.next(); if (r.done) a.set = r.value; }
    const s = (this.set = a.set), sun = s.star; this.fight = g; this.done = false; this.shots = 0; this.bits = []; this.queue = []; this.clockT = s.start;
    for (const m of this.movers) if (!m.gone && m.fight === g) m.gone = true;
    // The black hole should not be right behind the ships, so of all ways to turn the stage we take the one that keeps it to the side.
    const spot = (w: number) => { this.way = w; this.ox = this.oy = this.oz = 0; const o = { x: 0, y: 0, z: 0 }; this.put(...sun.at, o); this.ox = x - o.x; this.oy = 0.05 - o.y; this.oz = z - o.z; };
    let best = 0, most = -9; for (let k = 0; k < 8; k++) {
      const w = ((k + (g.at % 8) / 8) / 8) * Math.PI * 2 - Math.PI, p = { x: 0, y: 0, z: 0 }, q = { x: 0, y: 0, z: 0 }; spot(w); let least = 9;
      for (const c of s.cuts) { const l = lens(s, Math.min(c.from + 0.5, s.end)); this.put(...l.eye, p); this.put(...l.at, q); const d = Math.atan2(q.x - p.x, q.z - p.z) - Math.atan2(-p.x, -p.z); least = Math.min(least, Math.abs(Math.atan2(Math.sin(d), Math.cos(d)))); } if (Math.min(least, 0.8) > most + 0.01) { most = Math.min(least, 0.8); best = w; }
    }
    spot(best);
    const f = { x: 0, y: 0, z: 0 }, n = Math.sin(best), c = Math.cos(best); this.put(...s.drift, f); this.flow = { x: this.ox - f.x, y: this.oy - f.y, z: this.oz - f.z };
    view.effects.clear(); view.effects.wind.set(this.flow.x, this.flow.y, this.flow.z); view.stars.set = { at: g.at, x, y: 0.05, z, r: sun.r, ax: n, az: c, spin: sun.spin, since: clock.value, clear: Math.max(8, sun.r + 3) };
    this.players = s.actors.map((p, i) => ({ a: p, seen: false, q: pose(s, i, s.start), f: { x: 0, y: -99, z: 0, face: 0, bank: 0, pitch: 0, strength: 1, owner: s.parties[p.side].by, size: p.size, burn: 1, stretch: 0, lampX: x, lampZ: z, lampY: 0.05, marks: 0, seed: p.n + p.side * 3.1, only: p.kind, hurt: 0 } }));
    this.look(s.start); this.s.versus(g, a.order); this.s.tone("jump", 0.5); this.s.dirty();
  }
  /** Points the camera at the battle. */
  private look(t: number): void { const l = lens(this.set!, t), { o, o2 } = this; this.put(...l.eye, o); this.put(...l.at, o2); this.s.view.eye = { x: o.x, y: o.y, z: o.z, tx: o2.x, ty: o2.y, tz: o2.z, roll: l.roll }; }
  private o = { x: 0, y: 0, z: 0 }; private o2 = { x: 0, y: 0, z: 0 };
  /** Somewhere on the hull of a ship. */
  private hull(i: number, spread: number, o: { x: number; y: number; z: number }): void {
    const { q, a } = this.players[i], [w, , up, back, front] = HULL[a.kind], s = a.size, r = () => (Math.random() - 0.5) * 2 * spread, k = mix(-back * 0.6, front * 0.5, 0.5 + r() * 0.5) * s;
    this.put(q.x + q.dx * k + r() * w * s * 0.5, q.y + q.dy * k + up * s * (0.3 + r() * 0.4), q.z + q.dz * k + r() * w * s * 0.5, o);
  }
  private brawl(a: Extract<Act, { k: "fight" }>, dt: number): void {
    const { view, tone } = this.s, e = view.effects, g = a.fight, T = this.t - a.from, s = this.set!, t = clockOf(s, T), { o, o2 } = this, step = Math.max(0, t - this.clockT), c = Math.cos(this.way), n = Math.sin(this.way);
    this.clockT = t; this.look(t); view.trails.clear();
    this.players.forEach((p, i) => {
      const was = p.seen, q = pose(s, i, t, p.q), f = p.f, col = this.s.color(f.owner), [w, , , back] = HULL[p.a.kind]; p.seen = q.on;
      if (!p.a.kind) { if (q.on) { this.put(q.x, q.y, q.z, f); view.stars.station = { x: f.x, y: f.y, z: f.z, size: p.a.size, owner: f.owner, shield: g.shield || g.wall > 1 }; } else view.stars.station = null; return; }
      if (!q.on) { if (was && !p.a.lead) { e.boom(f.x, f.y, f.z, col, 0.75 * p.a.size + 0.2); this.wreck(f, p.a.kind); tone("boom", 0.25); } return; }
      this.put(q.x, q.y, q.z, f);
      const [face, pitch] = aim(q.dx * c + q.dz * n, q.dy, -q.dx * n + q.dz * c); f.face = face; f.pitch = pitch; f.bank = q.bank; f.burn = q.burn; f.stretch = q.stretch;
      if (!was && s.start < 0.4 && s.drift[0] < 5) e.flash(3, f.x, f.y, f.z, col, 1.4 * p.a.size + 0.6, 0.4);
      // A ribbon of light after every engine. It bends with the flight.
      const E = ENGINES[p.a.kind], side = Math.max(...E.map((x) => Math.abs(x[0]))), long = 0.3 + 0.12 * q.burn; for (const k of side > 0.05 ? [-1, 1] : [0]) {
        const line: V3[] = Array.from({ length: 14 }, (_, m) => trail(s, i, t, (m / 13) * long)), rx = q.dz, rz = -q.dx; view.trails.add(line.map((v) => { const x = { x: 0, y: 0, z: 0 }; this.put(v[0] - q.dx * back * p.a.size + rx * side * k * p.a.size, v[1] - q.dy * back * p.a.size, v[2] - q.dz * back * p.a.size + rz * side * k * p.a.size, x); return x; }), col, (p.a.lead ? 0.1 : 0.06) * (0.6 + w * p.a.size), 0.9 * Math.min(1, q.burn));
      }
      // A ship that is losing burns before it goes.
      const left = s.parties[p.a.side].left, hurt = p.a.dies < 90 ? clamp((t - p.a.dies + (p.a.lead ? 1.6 : 0.7)) / 1.4) : left < s.parties[p.a.side].strength && p.a.lead ? 0.55 * clamp((t - 1.5) / 1.4) : 0; f.hurt = hurt;
      if (hurt && Math.random() < dt * (p.a.lead ? 34 : 14) * hurt) { this.hull(i, 0.7, o); if (Math.random() < 0.6) e.flash(4, o.x, o.y, o.z, WHITE, (0.3 + 0.35 * hurt) * p.a.size, 0.8); e.spark(o.x, o.y, o.z, FIRE, (Math.random() - 0.5) * 0.8, 0.4 + Math.random() * 0.5, (Math.random() - 0.5) * 0.8, 0.5, 0.1); }
    });
    while (this.shots < s.guns.length && s.guns[this.shots].t <= t) {
      const m = s.guns[this.shots++], p = this.players[m.actor], aimed = this.players[m.to], from = p.a, q = p.q, col = this.s.color(p.f.owner), foe = s.parties[aimed.a.side], nose = HULL[from.kind][4] * from.size * 0.95, big = m.look !== "tracer", last = m.last;
      if (!q.on || m.t < s.start || !aimed.q.on) continue;
      // Big ships shoot from their decks, small ones from their nose.
      if (from.kind === 0) this.put(q.x + (Math.random() - 0.5), q.y + 0.5, q.z + (Math.random() - 0.5), o); else if (from.kind > 2) { this.hull(m.actor, 0.8, o); o.y += 0.1; } else { const k = (this.shots % 2 ? 1 : -1) * 0.16 * from.size; this.put(q.x + q.dx * nose + q.dz * k, q.y + q.dy * nose, q.z + q.dz * nose - q.dx * k, o); }
      this.hull(m.to, big ? 0.6 : 0.9, o2); if (m.miss) { const r = 0.5 + aimed.a.size * 0.5; o2.x += (Math.random() - 0.5) * r; o2.y += (Math.random() < 0.5 ? -1 : 1) * r; o2.z += (Math.random() - 0.5) * r; const k = 2.4; o2.x = o.x + (o2.x - o.x) * k; o2.y = o.y + (o2.y - o.y) * k; o2.z = o.z + (o2.z - o.z) * k; }
      const station = !aimed.a.kind, dome = 0.62 * aimed.a.size; if (station && foe.left > 0 && !m.miss) { const f = aimed.f, d = Math.hypot(o.x - f.x, o.y - f.y, o.z - f.z), k = dome / Math.max(dome, d); o2.x = f.x + (o.x - f.x) * k; o2.y = Math.max(f.y - 0.3, f.y + (o.y - f.y) * k * 0.8); o2.z = f.z + (o.z - f.z) * k; }
      const x1 = o2.x, y1 = o2.y, z1 = o2.z, hold = aimed.a.lead && (!last || foe.left > 0), size = aimed.a.size * (HULL[aimed.a.kind][3] + HULL[aimed.a.kind][4]) * 0.5;
      const land = () => {
        if (this.set !== s || m.miss) return;
        // Its shield lights up where it is hit, as long as it still has one.
        if (hold) e.flash(2, x1, y1, z1, this.s.color(foe.by), big ? 0.35 + size * 0.4 : 0.36, big ? 0.5 : 0.28);
        e.flash(0, x1, y1, z1, FIRE, big ? 0.8 : 0.32, 0.16); e.burst(x1, y1, z1, FIRE, big ? 12 : 3, big ? 2.6 : 1.4, big ? 0.7 : 0.5);
        if (big) { view.jolt(last ? 0.5 : 0.2); tone("clash", last ? 0.5 : 0.2); }
      };
      e.flash(0, o.x, o.y, o.z, col, big ? 0.6 : 0.24, 0.12);
      if (m.look === "beam") e.shot(o.x, o.y, o.z, x1, y1, z1, col, last ? 0.42 : 0.26, land, 90, 1); else e.shot(o.x, o.y, o.z, x1, y1, z1, col, big ? (last ? 0.3 : 0.2) : 0.055, land, big ? 26 : 32, big ? 0.16 : 0.2);
      tone("laser", big ? 0.2 : 0.07 + Math.random() * 0.04);
    }
    for (let i = this.queue.length - 1; i >= 0; i--) if (this.queue[i].t <= t) this.queue.splice(i, 1)[0].f();
    if (!this.done && t >= KILL) this.decide(g);
    this.drift(step); { const v = view.eye!; view.trails.fly(v, this.flow, t); }
    e.wind.set(this.flow.x, this.flow.y, this.flow.z).multiplyScalar(dt ? step / dt : 0);
  }
  /** A ship breaks in three, and the parts are gone from where it was before you can blink. They never stay in line. */
  private wreck(f: Fleet, kind: number, vx = 0, vz = 0): void {
    const s = Math.sin(f.face), c = Math.cos(f.face), long = (HULL[kind][3] + HULL[kind][4]) * f.size, v = long * 1.5 + 0.8, up = Math.random() < 0.5 ? 1 : -1;
    for (let part = 0; part < 3; part++) {
      if (this.bits.length > 70) return;
      const along = BITS[kind][part] * f.size, r = () => Math.random() - 0.5, away = [-0.75, 0.15, 0.8][part], side = [0.75, -0.85, 0.5][part] * up, high = [0.55, -0.5, 0.7][part] * up;
      this.bits.push({ f: { ...f, only: kind, part, marks: 0, stretch: 0, x: f.x + s * along, y: f.y + Math.sin(f.pitch) * along, z: f.z + c * along }, vx: (s * away + c * side) * v + vx, vy: (high + r() * 0.3) * v, vz: (c * away - s * side) * v + vz, a: r() * 7, b: (3 + r() * 3) * (part - 1 || 0.6), c: r() * 9, born: clock.value, smoke: 0, size: f.size });
    }
    // And small pieces everywhere.
    for (let i = 0; i < 3 + kind * 2 && this.bits.length < 70; i++) { const a = Math.random() * 7, u = Math.random() * 2 - 1, q = Math.sqrt(1 - u * u), w = v * (0.6 + Math.random()); this.bits.push({ f: { ...f, only: 1 + (i % 2), part: i % 3, marks: 0, stretch: 0, size: 0.1 }, vx: Math.cos(a) * q * w + vx, vy: u * w * 0.8, vz: Math.sin(a) * q * w + vz, a: Math.random() * 14 - 7, b: Math.random() * 14 - 7, c: Math.random() * 14 - 7, born: clock.value, smoke: i % 3 ? 99999 : 0, size: (0.1 + Math.random() * 0.16) * f.size }); }
  }
  private drift(dt: number): void {
    const e = this.s.view.effects, T = clock.value, w = this.set ? this.flow : STILL;
    for (let i = this.bits.length - 1; i >= 0; i--) {
      const b = this.bits[i], f = b.f, age = T - b.born, k = Math.exp(-dt * 0.7);
      if (age > 2.6) { this.bits.splice(i, 1); continue; }
      // The wind of the flight takes them along little by little.
      const drag = 0.45 * clamp(age * 1.5); b.vx *= k; b.vy *= k; b.vz *= k; f.x += (b.vx + w.x * drag) * dt; f.y += (b.vy + w.y * drag) * dt; f.z += (b.vz + w.z * drag) * dt; f.face += b.a * dt; f.pitch += b.b * dt; f.bank += b.c * dt; f.size = b.size * clamp((2.6 - age) * 1.6);
      if (T > b.smoke && age < 1.7) { b.smoke = T + 0.06 + Math.random() * 0.05; e.flash(age < 0.7 && Math.random() < 0.55 ? 1 : 4, f.x, f.y, f.z, FIRE, b.size * (0.34 + Math.random() * 0.24), 0.7); if (Math.random() < 0.5) e.spark(f.x, f.y, f.z, FIRE, (Math.random() - 0.5) * 0.7, Math.random() * 0.5, (Math.random() - 0.5) * 0.7, 0.6, 0.08); }
    }
  }
  /** The blow that ends it: one explosion after another along the hull, and then it breaks. */
  private decide(g: Fight): void {
    const { view, tone } = this.s, e = view.effects, { seen } = this, s = this.set;
    this.done = true;
    let lost = 0;
    if (s) for (const p of this.players) if (p.a.lead && p.a.dies < 90) {
      const f = p.f, c = this.s.color(f.owner), n = s.parties[p.a.side].strength, long = (HULL[p.a.kind][3] + HULL[p.a.kind][4]) * p.a.size, big = 0.45 + long * 0.34, { x, y, z } = f, fx = Math.sin(f.face), fz = Math.cos(f.face); lost += n;
      e.flash(0, x, y, z, WHITE, 1.7 * big, 0.3); e.flash(1, x, y, z, FIRE, 0.85 * big, 1.2); e.burst(x, y, z, FIRE, 50, 5 * big, 0.9); e.burst(x, y, z, c, 24, 3.4 * big, 0.8); e.burst(x, y, z, WHITE, 24, 8 * big, 0.6);
      for (let i = 0; i < 2 + p.a.kind; i++) this.queue.push({ t: this.clockT + 0.05 + i * 0.09, f: () => { const k = (Math.random() - 0.5) * long * 0.9, w = this.set ? this.flow : STILL, u = this.clockT - KILL, X0 = x + fx * k + w.x * u * 0.5 + (Math.random() - 0.5) * big, Y0 = y + (Math.random() - 0.5) * big * 0.8 + w.y * u * 0.5, Z0 = z + fz * k + w.z * u * 0.5 + (Math.random() - 0.5) * big; e.flash(0, X0, Y0, Z0, FIRE, 0.8 * big, 0.2); e.flash(1, X0, Y0, Z0, FIRE, (0.3 + Math.random() * 0.25) * big, 0.9 + Math.random() * 0.5); e.burst(X0, Y0, Z0, FIRE, 14, 4 * big, 0.7); } });
      if (p.a.kind) this.wreck(f, p.a.kind);
    }
    if (g.capital && g.winner !== g.holder) { tone("fall", 0.9); view.jolt(1); }
    tone("boom", 0.45 + lost * 0.08); view.jolt(0.7 + lost * 0.08);
    if (seen.owners[g.at] !== g.winner) { seen.owners[g.at] = g.winner; seen.builds[g.at] &= ~BUILD.CORE; }
    this.s.verdict(g, !!s?.draw); this.s.dirty();
  }
  /** Whoever is left goes back to the map. */
  private rest(g: Fight): void {
    const { seen } = this, { view } = this.s; view.stars.station = null; seen.ships[g.at] = 0;
    const back = (i: number, by: number, n: number) => { if (i < 0 || n <= 0 || seen.owners[i] !== by || seen.ships[i]) return; seen.ships[i] = n; view.settle(i, { x: X(i) + 0.1, y: 1.1, z: Z(i) + 0.6, face: 0, bank: 0, pitch: 0, strength: n, owner: by, size: 0, burn: 1, stretch: 0, lampX: X(i), lampZ: Z(i), marks: 0, seed: i }); };
    for (const s of g.sides) back(s.by === g.winner ? g.at : s.from, s.by, s.left);
    if (g.winner === g.holder) back(g.at, g.holder, g.guard);
    this.s.dirty();
  }

  // ---------------------------------------------------------------- the cards that change a sun

  private openCard(): void {
    const { view, tone } = this.s, me = this.s.me(), cards = sunCards(this.film!), fuse = Math.round(this.s.content().nova.main.fuse) + 1, e = view.effects, frost = new Set(this.frost);
    for (const c of cards) {
      const x = X(c.at), z = Z(c.at);
      if (c.id === "cool") {
        this.suns[c.at] = 0; frost.add(c.at);
        // Cold falls onto it from all sides, and then it is white.
        for (let i = 0; i < 60; i++) { const a = Math.random() * 7, r = 1.4 + Math.random() * 1.6; e.spark(x + Math.cos(a) * r, 0.2 + Math.random() * 1.4, z + Math.sin(a) * r, ICE, -Math.cos(a) * r * 2.6, -0.6, -Math.sin(a) * r * 2.6, 0.55, 0.12, 0.8); }
        e.flash(0, x, 0.3, z, ICE, 3.4, 0.8); e.ring(x, z, ICE, 3.2, 1); e.ring(x, z, WHITE, 1.8, 0.7);
      } else if (!this.suns[c.at] && !frost.has(c.at)) { this.suns[c.at] = fuse; e.flash(0, x, 0.3, z, FIRE, 3.4, 0.7); e.flash(1, x, 0.3, z, FIRE, 1.3, 1); e.ring(x, z, FIRE, 3.4, 1); e.burst(x, 0.4, z, FIRE, 60, 4); }
    }
    this.frost = frost;
    const own = (at: number) => Number(this.seen.owners[at] === me), best = [...cards].sort((p, q) => Number(q.by === me) - Number(p.by === me) || own(q.at) - own(p.at))[0], cool = best.id === "cool";
    view.speed = 6; view.shot({ x: X(best.at), z: Z(best.at), y: 0.3, d: 6.4 * clamp(1.1 / view.camera.aspect, 1, 1.5), steep: 0.38, turn: 0.12 });
    this.s.call(cool ? "Sun cooled!" : "Sun lit!", best.by === me ? "" : this.s.name(best.by), cool ? "#8fd8ff" : "#ff8a35", 1); tone(cool ? "shield" : "charge", cool ? 0.7 : 0.35); this.s.dirty();
  }

  // ---------------------------------------------------------------- the burst

  /** Who pays for it: a few words about you, and everybody else with how many stars they lose. */
  private toll(f: Film): string {
    const me = this.s.me(), { seen } = this, lost = new Map<number, number>();
    for (const b of f.bursts) for (const i of [b.at, ...b.burnt]) if (seen.owners[i]) lost.set(seen.owners[i], (lost.get(seen.owners[i]) ?? 0) + 1);
    this.losers = [...lost].filter(([o]) => o !== me).sort((x, y) => y[1] - x[1]).slice(0, 4);
    const own = lost.get(me); if (own) return `You lose ${own} ${own === 1 ? "star" : "stars"}`;
    return f.bursts.some((b) => b.safe.some((i) => seen.owners[i] === me)) ? "Your shield holds" : "";
  }
  private losers: [number, number][] = [];

  /** When the fire gets to every system: one ring after the other, and around each ring one by one. */
  private plan(b: { at: number; burnt: number[]; safe: number[] }): { plan: { i: number; t: number }[]; next: number; end: number } {
    const far = (i: number) => Math.hypot(X(i) - X(b.at), Z(i) - Z(b.at)), all = [...b.burnt, ...b.safe].map((i) => ({ i, d: far(i), a: Math.atan2(Z(i) - Z(b.at), X(i) - X(b.at)) })).sort((x, y) => x.d - y.d || x.a - y.a), plan: { i: number; t: number }[] = [];
    let t = 0.14, d = 0; all.forEach((x) => { if (x.d > d + 0.9) { if (d) t += 0.3; d = x.d; } else t += all.length > 8 ? 0.075 : 0.13; plan.push({ i: x.i, t }); });
    return { plan, next: 0, end: t + 0.3 };
  }
  /** How far the wall of fire is: it jumps from ring to ring, and creeps in between. */
  private front(w: { at: number; plan: { i: number; t: number }[]; reach: number; end: number }, b: number): number {
    const far = (i: number) => Math.hypot(X(i) - X(w.at), Z(i) - Z(w.at)); let r = 0.3, from = 0, at = -1;
    for (const p of w.plan) { const d = far(p.i); if (d > at + 0.9) { if (p.t - 0.14 > b) break; if (at >= 0) r = at - 0.15 + 0.35 * clamp((p.t - from) * 2); from = p.t - 0.14; at = d; } }
    if (at < 0) return r + b * 3;
    r = mix(r, at - 0.15, 1 - (1 - clamp((b - from) / 0.2)) ** 3) + 0.35 * clamp((b - from - 0.2) * 1.6);
    return b > w.end ? r + (b - w.end) * 2.6 : r;
  }
  private nova(a: Act, dt: number): void {
    const { view, tone } = this.s, e = view.effects, f = this.film!, u = this.t - a.from, long = a.to - a.from, squeeze = long * 0.35, go = this.stageOf, { seen } = this, me = this.s.me();
    if (u < squeeze) {
      const k = u / squeeze;
      if (go === "calm") {
        this.stageOf = "shrink"; this.s.dirty();
        // Now everybody sees which of the flickering suns it is. The others go out with a puff.
        this.suns.forEach((v, i) => { if (v === DOUBT && !this.waves.some((w) => w.at === i)) { this.suns[i] = 0; e.flash(4, X(i), 0.5, Z(i), WHITE, 1.4, 1.2); e.ring(X(i), Z(i), ICE, 2, 0.8); } });
      }
      for (const w of this.waves) {
        view.stars.scale[w.at] = k < 0.72 ? 1 + 0.55 * ease(k / 0.72) + 0.05 * Math.sin(this.t * 43) * k : mix(1.55, 0.16, ease((k - 0.72) / 0.24));
        // Everything is pulled in.
        for (let i = 0; i < 2; i++) { const ang = Math.random() * 7, r = 2.4 + Math.random() * w.reach; e.spark(X(w.at) + Math.cos(ang) * r, 0.2 + Math.random() * 0.6, Z(w.at) + Math.sin(ang) * r, FIRE, -Math.cos(ang) * r * 2.4 + Math.sin(ang) * 1.5, 0, -Math.sin(ang) * r * 2.4 - Math.cos(ang) * 1.5, 0.45, 0.09 + 0.08 * k, 0.2); }
      }
      view.jolt(0.22 + 0.3 * k);
      return;
    }
    if (go !== "blast") {
      this.stageOf = "blast"; this.lost = 0; this.told = false;
      view.speed = 4.2;
      for (const w of this.waves) {
        const x = X(w.at), z = Z(w.at);
        if (seen.owners[w.at] === me) this.lost++;
        this.land[w.at] = 0; seen.owners[w.at] = seen.ships[w.at] = seen.builds[w.at] = seen.wrecks[w.at] = 0; view.stars.scale[w.at] = 1;
        this.s.burnt(w.at, [w.at]);
        e.flash(0, x, 0.4, z, WHITE, 6 + w.reach * 2, 0.6); e.flash(1, x, 0.5, z, FIRE, 1.9 + w.reach * 0.5, 1.6); e.ring(x, z, WHITE, 5 + w.reach * 2.4, 1.1); e.burst(x, 0.5, z, FIRE, 150, 8, 1.9); e.burst(x, 0.5, z, WHITE, 60, 12, 1.3);
      }
      view.goal.d *= 1.42; view.goal.steep = 0.4; view.jolt(1.5); tone("blast", 1); navigator.vibrate?.(180);
      this.s.dirty();
    }
    const b = u - squeeze; let over = true, mine = false;
    view.wall.clear(); const fires: (() => void)[] = [];
    this.waves.forEach((w, n) => {
      const r = this.front(w, b), left = clamp(1 - (b - w.end) * 1.25), x0 = X(w.at), z0 = Z(w.at);
      if (n < 2) view.fields.shock(n as 0 | 1, x0, z0, r, left * 1.3);
      const holds = f.bursts[n].safe.map((i) => ({ x: X(i), z: Z(i), r: 1.12 })), high = 1.25 + 0.32 * w.reach; view.wall.add(x0, z0, r, high, left, n * 0.31 + 0.1, holds, true); fires.push(() => view.wall.add(x0, z0, r, high, left, n * 0.31 + 0.1, holds, false));
      // Where it runs into a dome, sparks fly off.
      if (left > 0.3) for (const d of holds) if (Math.abs(Math.hypot(d.x - x0, d.z - z0) - r) < 1.1) for (let q = 0; q < 3; q++) { const g = Math.atan2(z0 - d.z, x0 - d.x) + (Math.random() - 0.5) * 2.4, up = Math.random() * 1.3, k = Math.cos(up); e.spark(d.x + Math.cos(g) * k, Math.sin(up), d.z + Math.sin(g) * k, q ? FIRE : ICE, Math.cos(g) * 3 + Math.random() - 0.5, 1 + Math.random() * 2, Math.sin(g) * 3 + Math.random() - 0.5, 0.4 + Math.random() * 0.3, 0.09, 1.5); }
      if (left > 0.25) for (let q = 0; q < 3; q++) { const g = Math.random() * 7; e.spark(x0 + Math.cos(g) * r, Math.random() * 1.4, z0 + Math.sin(g) * r, FIRE, Math.cos(g) * 2.4, 1 + Math.random() * 1.6, Math.sin(g) * 2.4, 0.7 + Math.random() * 0.5, 0.12, 1.2); }
      const x = f.bursts[n];
      if (w.next < w.plan.length || b < w.end * 0.75) over = false;
      while (w.next < w.plan.length && w.plan[w.next].t <= b) {
        const { i } = w.plan[w.next++], X0 = X(i), Z0 = Z(i), who = seen.owners[i], c = this.s.color(who);
        if (x.safe.includes(i)) {
          // The dome holds: it shines blue, and the fire goes around it.
          view.stars.held.set(i, clock.value); e.ring(X0, Z0, ICE, 1.7, 0.7); e.burst(X0, 0.7, Z0, ICE, 18, 3, 0.8); tone("shield", 0.45); continue;
        }
        if (!isOpen(this.land[i]) || view.stars.struck.has(i)) continue;
        const dx = X0 - x0, dz = Z0 - z0, l = Math.hypot(dx, dz) || 1;
        view.stars.struck.set(i, { at: clock.value, x: x0, z: z0 }); e.flash(0, X0, 0.3, Z0, WHITE, 1.7, 0.3); e.flash(1, X0, 0.4, Z0, FIRE, 0.8, 1); e.flash(4, X0, 0.8, Z0, FIRE, 1, 1.5);
        if (seen.ships[i]) { const s = seen.ships[i], ship = view.shipAt(i), kind = Math.min(4, s); this.wreck({ x: ship?.x ?? X0, y: ship?.y ?? 0.6, z: ship?.z ?? Z0 + 0.6, face: ship?.face ?? 0, bank: 0, pitch: 0, strength: s, owner: who, size: 0.75, burn: 0, stretch: 0, lampX: x0, lampZ: z0, marks: 0, seed: i }, kind, (dx / l) * 3.2, (dz / l) * 3.2); e.boom(X0 + 0.1, 0.6, Z0 + 0.6, c, 0.8 + s * 0.15); }
        else if (seen.builds[i]) e.boom(X0, 0.4, Z0, c, 0.7);
        for (let q = 0; q < 12; q++) { const v = 2 + Math.random() * 4; e.spark(X0 + (Math.random() - 0.5), 0.3, Z0 + (Math.random() - 0.5), FIRE, (dx / l) * v + (Math.random() - 0.5) * 2, Math.random() * 2, (dz / l) * v + (Math.random() - 0.5) * 2, 0.7 + Math.random() * 0.8, 0.13, 1.6); }
        if (who === me) { this.lost++; mine = true; }
        seen.owners[i] = seen.ships[i] = seen.builds[i] = 0; seen.wrecks[i] = WRECK.EMBER; this.s.burnt(w.at, [i]); tone("boom", 0.3); view.jolt(0.4); this.s.dirty();
      }
    });
    for (const go2 of fires) go2();
    view.wall.done(); this.drift(dt);
    if (this.lost && !this.told) this.s.toll(this.lost, "");
    if (mine) { tone("count", 0.35 + this.lost * 0.03, 1 + this.lost * 0.09); }
    // The words come when the fire has passed.
    if (over && !this.told) { this.told = true; this.s.toll(this.lost, this.sum, this.losers); }
    view.deep.flash(X(this.waves[0].at), Z(this.waves[0].at), 2.2 * Math.exp(-b * 1.1), 5);
  }
  private sum = "";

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
    this.fly(dt); this.prepare();
    if (a.k === "fight") { this.brawl(a, dt); view.trails.done(); }
    if (a.k === "burst") this.nova(a, dt);
    view.flying = [...this.movers.filter((m) => !m.gone).map((m) => m.f), ...this.players.filter((p) => p.seen && p.a.kind).map((p) => p.f), ...this.bits.map((b) => b.f)];
    if (a.k === "end" && u >= 1) this.finish();
  }
  /** The place that has all the light, or -1. */
  get spotlight(): number[] { const a = this.acts[this.act]; if (a?.k === "burst" && this.stageOf !== "blast") return this.waves.flatMap((w) => [w.at]); return a?.k === "fight" ? [a.fight.at] : a?.k === "card" ? sunCards(this.film!).map((c) => c.at) : []; }
  /** How far every sun has swollen, and what will burn. */
  fire(): Map<number, number> { return this.stageOf === "blast" ? fireOf(this.suns.map((v, i) => (this.film?.bursts.some((b) => b.at === i) ? 0 : v)), this.s.reach) : fireOf(this.suns, this.s.reach); }
}
export const heatOf = (left: number, fuse: number): number => (left === DOUBT ? 0.62 : left ? clamp(1 - (left - 1) / Math.max(1, fuse), 0.3, 1) : 0);
const ICE = new THREE.Color("#9fe4ff"), STILL = { x: 0, y: 0, z: 0 };

import type { MatchResult } from "../../core/shared/result.ts";
import { FIRST_SHIP, connected, furnish, newRoom, shake, trimOf, weightOf } from "./build.ts";
import { ON, Pilot, type DerbyFx } from "./derbySchema.ts";
import type { DerbyKind, RACE_FIELDS, SCRAP_FIELDS } from "./derbySpec.ts";
import { flyBot, newMind, type Mind } from "./derbyBots.ts";
import { C, PART_IDS, partOf } from "./parts.ts";
import { counted } from "./bridge.ts";
import { isFixed, isSeat } from "./pieces.ts";
import { perks, type Perks } from "./perks.ts";
import { Race } from "./race.ts";
import { Scrap } from "./scrap.ts";
import { Ship, type Command, type Piece, type Room, type ShipState } from "./schema.ts";
import type { Content } from "./spec.ts";
import type { EntryOf } from "../../core/shared/fields.ts";

/** What the race and the scrapyard need from the game around them. */
export interface DerbyHost {
  readonly state: ShipState; readonly content: Content; readonly rng: () => number; readonly kind: DerbyKind; readonly frozen: boolean; readonly limit: number;
  /** A round of the war. */
  readonly single: boolean;
  /** Which course or yard. Left out, luck decides. */
  readonly course?: number;
  emit(f: DerbyFx): void;
  /** Starts again, or goes back to walking around. */
  again(): void; quit(): void;
}
/** A room of a ship, seen from the middle of all its rooms. */
export interface Spot { id: string; x: number; y: number; seat: boolean }
/** What the way a ship is built does here. 1 is a normal ship. */
export interface Frame { top: number; pull: number; turn: number; grip: number; mass: number; lean: number }
/** Everything about somebody that only the rules need. */
export interface Fly {
  rooms: Spot[]; first: number; frame: Frame; reach: number;
  w: number; x: number; y: number; act: boolean; down: boolean; quiet: number;
  boost: number; spin: number; mind: Mind | null;
  /** Who bumped into them last, and how long ago. */
  by: string; ago: number;
}
export interface Rules {
  start(): void;
  join(id: string, p: Pilot, f: Fly, late: boolean): void;
  leave(id: string, p: Pilot): void;
  /** Before everybody moves. */
  step(dt: number): void;
  /** How fast somebody may fly now, next to what their ship can do. */
  speed(id: string, p: Pilot, f: Fly): number;
  /** Not in the way of anybody. */
  away(p: Pilot, f: Fly): boolean;
  rocks(id: string, p: Pilot, f: Fly): Iterable<{ x: number; y: number; r: number }>;
  crash(a: string, b: string, hit: Contact): void;
  /** After everybody has moved. */
  after(dt: number): void;
  /** The button. */
  act(id: string, p: Pilot, f: Fly): void;
  over(): boolean;
  /** Titles for the end. */
  prizes(): Map<string, string>;
  /** Better is higher, compared one by one. */
  score(id: string, p: Pilot, f: Fly): number[];
}
export interface Contact { x: number; y: number; nx: number; ny: number; /** How fast each of them flew into it. */ a: number; b: number }
export type RaceRules = EntryOf<typeof RACE_FIELDS>;
export type ScrapRules = EntryOf<typeof SCRAP_FIELDS>;

/** Rooms are round here, so ships of any shape can bump into each other. */
export const ROOM_R = 1.8;
export const turnTo = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const limit = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));

/** The middle of the rooms that are left. Drawing uses this too. */
export function middle(rooms: Iterable<{ x: number; y: number }>): [number, number] {
  let x = 0, y = 0, n = 0;
  for (const r of rooms) { x += r.x * C; y += r.y * C; n++; }
  return n ? [x / n, y / n] : [0, 0];
}
/** The room that the seat is in. */
export function seatRoom(s: Ship): string {
  const p = [...s.pieces.values()].find((q) => !q.out && isSeat(q.what)), all = [...s.rooms];
  return (p && all.find(([, r]) => r.x === Math.round(p.x / 1000 / C) && r.y === Math.round(p.y / 1000 / C))?.[0]) ?? all.find(([, r]) => partOf(r.part).kind === "seat")?.[0] ?? all[0]?.[0] ?? "";
}
/** The room that a piece belongs to: the closest one. */
export function roomOf(rooms: Iterable<[string, Room]>, p: Piece): string {
  let best = "", d = Infinity;
  for (const [id, r] of rooms) { const l = Math.hypot(p.x / 1000 - r.x * C, p.y / 1000 - r.y * C); if (l < d) { d = l; best = id; } }
  return best;
}
/** From a place on a ship to a place in space. */
export const out = (p: { x: number; y: number; a: number }, x: number, y: number): [number, number] => { const c = Math.cos(p.a), s = Math.sin(p.a); return [p.x + x * c + y * s, p.y - x * s + y * c]; };

/** How a ship flies here, by its engines, weight, size and balance. Every advantage costs something, so no ship is simply the best. */
export function frameOf(s: Ship, content: Content, matters: number): Frame {
  const t = trimOf(s, content.flight.main), heavy = weightOf(s) / 830, wide = counted(s).length / 6.5, push = t.engines ? t.push * (1 + 0.13 * (t.engines - 1)) : 0.72, k = (v: number, lo: number, hi: number) => limit(v, lo, hi) ** matters;
  return { top: k(1 + 0.05 * (push - 1.03) + 0.095 * (heavy - 1) + 0.03 * (wide - 1), 0.93, 1.09), pull: k(push / 1.03, 0.75, 1.3), turn: k(heavy ** -0.2 * wide ** -0.3, 0.75, 1.5), grip: k(heavy ** -0.5, 0.6, 1.8), mass: limit(heavy, 0.4, 2) ** 0.8, lean: t.lean * matters };
}
export const TALENTS = {
  speed: ["Rocket", "Boosts last longer"], attack: ["Bully", "Bumps hurt more"], defence: ["Brick", "Hard to push around"], supply: ["Hoarder", "Gets more out of everything"], mood: ["Darling", "Too pretty to pick on"],
} as const satisfies Record<keyof Perks, readonly [string, string]>;
export type Talent = keyof typeof TALENTS;
/** What usual ships have of everything. A talent is what somebody has more of. */
const USUAL: Perks = { speed: 2.3, attack: 1.3, defence: 2.1, supply: 1.9, mood: 2.4 };
export function talentOf(s: Ship): Talent {
  const p = perks(s);
  return (Object.keys(USUAL) as Talent[]).reduce((a, b) => (p[b] - USUAL[b] > p[a] - USUAL[a] ? b : a));
}
/** Somebody who never built anything has the ship that everybody starts with. */
export function untouched(s: Ship): boolean {
  return counted(s).length === FIRST_SHIP.length && s.stickers.size === 0 && [...s.pieces.values()].filter((p) => !isFixed(p.what)).length === FIRST_SHIP.reduce((n, q) => n + partOf(q.part).set.length + (partOf(q.part).roof ? 1 : 0), 0)
    && counted(s).every((r) => !r.color && !r.look && FIRST_SHIP.some((q) => q.part === r.part && q.x === r.x && q.y === r.y));
}

/** Everything that the race and the scrapyard share: whose ship flies, how it steers, what bumps into what, and who came where. */
export class Derby {
  readonly flies = new Map<string, Fly>();
  readonly host: DerbyHost;
  rules: Rules | null = null;
  /** Seconds since the start, also after it is over. */
  time = 0;
  private lent = new Map<string, Ship>();
  private final: string[][] | null = null;
  private next = 1;
  constructor(host: DerbyHost) { this.host = host; }

  get state(): ShipState { return this.host.state; }
  get on(): boolean { return this.rules !== null; }
  get base(): RaceRules | ScrapRules { return this.host.kind === "scrap" ? this.host.content.scrap.main : this.host.content.race.main; }
  shipOf(id: string): Ship | undefined { return this.state.loaners.get(id) ?? this.state.ships.get(id); }
  pilot(id: string): Pilot { return this.state.pilots.get(id)!; }
  uid(): string { return String(this.next++); }

  /** Clears everything for a new match. */
  begin(): void {
    const s = this.state, kind = this.host.kind;
    this.flies.clear(); s.pilots.clear(); s.loose.clear(); s.loaners.clear();
    this.final = null; this.time = 0; this.next = 1;
    s.derby = kind;
    this.rules = kind === "race" ? new Race(this) : kind === "scrap" ? new Scrap(this) : null;
    this.rules?.start();
  }
  join(id: string): void {
    if (!this.rules || this.final) return;
    this.leave(id);
    const own = this.state.ships.get(id), bot = this.state.players.get(id)?.bot ?? false;
    if (!own) return;
    if (!bot && untouched(own)) {
      if (!this.lent.has(id)) this.lent.set(id, this.lend());
      this.state.loaners.set(id, this.lent.get(id)!);
    }
    const ship = this.shipOf(id)!, p = new Pilot(), seat = seatRoom(ship), [mx, my] = middle(ship.rooms.values());
    p.talent = talentOf(ship);
    const f: Fly = { rooms: [...ship.rooms].map(([k, r]) => ({ id: k, x: r.x * C - mx, y: r.y * C - my, seat: k === seat })), first: ship.rooms.size - 1, frame: frameOf(ship, this.host.content, this.base.build), reach: 0, w: 0, x: 0, y: 0, act: false, down: false, quiet: 0, boost: 0, spin: 0, mind: bot ? newMind(this.host.rng) : null, by: "", ago: 9 };
    this.measure(f);
    this.state.pilots.set(id, p);
    this.flies.set(id, f);
    this.rules.join(id, p, f, this.state.phase === "playing" && this.time > 0);
  }
  leave(id: string): void {
    const p = this.state.pilots.get(id);
    if (!p) return;
    this.rules?.leave(id, p);
    this.state.pilots.delete(id); this.flies.delete(id); this.state.loaners.delete(id);
  }
  measure(f: Fly): void { f.reach = f.rooms.reduce((n, r) => Math.max(n, Math.hypot(r.x, r.y)), 0) + ROOM_R; }
  /** A good ship for whoever has none. */
  lend(): Ship {
    const { rng, content } = this.host, may = PART_IDS.filter((p) => !partOf(p).rare);
    let best: Ship | null = null, score = -Infinity;
    for (let i = 0; i < 6; i++) {
      const s = new Ship();
      let n = 1;
      for (const q of shake(rng, may, content.world.main)) { s.rooms.set(String(n++), newRoom(q)); for (const p of furnish(q)) s.pieces.set(String(n++), p); }
      const t = trimOf(s, content.flight.main), good = Math.min(2, t.engines) + t.push - Math.abs(t.lean) * 6;
      if (good > score) { score = good; best = s; }
    }
    return best!;
  }

  /** What somebody presses. `mx` and `my` are where they want to go, and `jump` is the button. */
  steer(id: string, cmd: Command): void {
    const f = this.flies.get(id);
    if (!f) return;
    const l = Math.max(1, Math.hypot(cmd.mx, cmd.my));
    f.x = cmd.mx / l; f.y = cmd.my / l;
    if (cmd.jump && !f.down) f.act = true;
    f.down = cmd.jump;
  }
  /** While this goes on nobody builds, so that every ship stays what it is. */
  may(k: string): boolean { return !this.rules || this.state.phase === "lobby" || ["mine", "board", "calm", "award"].includes(k); }
  order(id: string, k: "again" | "ships"): boolean {
    const all = this.state.players, player = all.get(id);
    if (!this.rules || this.state.phase !== "results" || !player?.inGame) return false;
    const host = player.host || this.state.openAdmin;
    // A host who came back after the finish can take everyone home without a pilot on stage.
    if (k === "ships") { if (host) this.host.quit(); return host; }
    const p = this.state.pilots.get(id);
    if (!p) return false;
    p.again = true;
    const people = [...this.state.pilots].filter(([k]) => !all.get(k)?.bot);
    // The host decides alone, and otherwise more than half of the people.
    if (host || people.filter(([, q]) => q.again).length * 2 > people.length) this.host.again();
    return true;
  }

  tick(dt: number): void {
    const R = this.rules, s = this.state;
    if (!R || s.phase === "lobby") return;
    const live = s.phase === "playing";
    if (live) this.time += dt;
    for (const [id, f] of this.flies) {
      const p = this.pilot(id);
      f.boost = Math.max(0, f.boost - dt); f.spin = Math.max(0, f.spin - dt); f.ago += dt;
      f.quiet = Math.hypot(f.x, f.y) > 0.15 || f.act ? 0 : f.quiet + dt;
      if (f.mind) flyBot(this, id, p, f, dt);
    }
    if (this.host.frozen) { for (const f of this.flies.values()) f.act = false; return; }
    if (live) R.step(dt);
    for (const [id, f] of this.flies) {
      const p = this.pilot(id);
      if (f.act && live) R.act(id, p, f);
      f.act = false;
      if (R.away(p, f)) continue;
      this.glide(p, f, R.speed(id, p, f), dt);
      for (const o of R.rocks(id, p, f)) this.bounce(p, f, o);
    }
    const all = [...this.flies].map(([id, f]) => ({ id, f, p: this.pilot(id) })).filter(({ p, f }) => !R.away(p, f));
    all.forEach((a, i) => { for (const b of all.slice(i + 1)) if (Math.abs(a.p.x - b.p.x) < a.f.reach + b.f.reach && Math.hypot(a.p.x - b.p.x, a.p.y - b.p.y) < a.f.reach + b.f.reach) this.bump(a, b, live); });
    if (live) { R.after(dt); this.rank(); }
    for (const [id, f] of this.flies) { const p = s.pilots.get(id)!; if (Number.isNaN(p.x + p.y + p.a)) throw new Error(`${id} is nowhere`); p.on = (p.on & ~(ON.spin | ON.boost)) | (f.spin > 0 ? ON.spin : 0) | (f.boost > 0 ? ON.boost : 0); }
  }

  /** Turns to where somebody points, and flies on with some drift. */
  private glide(p: Pilot, f: Fly, may: number, dt: number): void {
    const B = this.base, F = f.frame, much = Math.min(1, Math.hypot(f.x, f.y)), top = B.speed * F.top * may, pull = B.pull * F.pull, wool = p.on & ON.sheep ? Math.sin(this.time * 4.4) * 0.75 : 0;
    let push = 0;
    if (f.spin > 0) f.w = 10;
    else if (much > 0.15) {
      // Uneven thrust helps one turn and resists the other, but never spoils a straight run.
      const off = turnTo(Math.atan2(f.x, f.y) + wool - p.a), turn = limit(off * 5, -1, 1);
      const w = turn * B.turn * F.turn * (1 + turn * F.lean * 0.28);
      f.w += (w - f.w) * Math.min(1, dt * 9);
      push = much * Math.max(0.12, Math.cos(off));
    } else f.w *= Math.exp(-6 * dt);
    if (f.boost > 0 && f.spin <= 0) push = 1;
    p.burn = push > 0.3;
    p.a = turnTo(p.a + f.w * dt);
    const s = Math.sin(p.a), c = Math.cos(p.a), drag = pull / B.speed, fast = (p.vx * s + p.vy * c) * Math.exp(-drag * dt) + push * top * (1 - Math.exp(-drag * dt)), side = (p.vx * c - p.vy * s) * Math.exp(-2.1 * F.grip * dt);
    p.vx = fast * s + side * c; p.vy = fast * c - side * s;
    p.x += p.vx * dt; p.y += p.vy * dt;
  }
  /** Keeps a ship out of something round that never moves. */
  private bounce(p: Pilot, f: Fly, o: { x: number; y: number; r: number }): void {
    if (Math.abs(p.x - o.x) > f.reach + o.r || Math.abs(p.y - o.y) > f.reach + o.r) return;
    let deep = 0, nx = 0, ny = 0;
    for (const r of f.rooms) {
      const [x, y] = out(p, r.x, r.y), dx = x - o.x, dy = y - o.y, d = Math.hypot(dx, dy) || 0.01, q = o.r + ROOM_R - d;
      if (q > deep) { deep = q; nx = dx / d; ny = dy / d; }
    }
    if (!deep) return;
    const v = p.vx * nx + p.vy * ny;
    p.x += nx * deep; p.y += ny * deep;
    if (v >= 0) return;
    p.vx -= 1.45 * v * nx; p.vy -= 1.45 * v * ny;
    if (v < -9) { this.host.emit({ k: "crash", x: p.x - nx * f.reach * 0.7, y: p.y - ny * f.reach * 0.7, hard: -v, a: "", b: "" }); }
  }
  private bump(a: { id: string; p: Pilot; f: Fly }, b: { id: string; p: Pilot; f: Fly }, live: boolean): void {
    let deep = 0, nx = 0, ny = 0, x = 0, y = 0;
    const theirs = b.f.rooms.map((r) => out(b.p, r.x, r.y));
    for (const r of a.f.rooms) {
      const [ax, ay] = out(a.p, r.x, r.y);
      for (const [bx, by] of theirs) {
        const dx = bx - ax, dy = by - ay, d = Math.hypot(dx, dy) || 0.01, q = ROOM_R * 2 - d;
        if (q > deep) { deep = q; nx = dx / d; ny = dy / d; x = (ax + bx) / 2; y = (ay + by) / 2; }
      }
    }
    if (!deep) return;
    // The way from one middle to the other is steadier than that between two rooms.
    const mx = b.p.x - a.p.x, my = b.p.y - a.p.y, ml = Math.hypot(mx, my) || 1;
    nx += (mx / ml) * 0.6; ny += (my / ml) * 0.6;
    const nl = Math.hypot(nx, ny) || 1;
    nx /= nl; ny /= nl;
    const ma = a.f.frame.mass, mb = b.f.frame.mass, all = ma + mb, va = a.p.vx * nx + a.p.vy * ny, vb = b.p.vx * nx + b.p.vy * ny, hard = va - vb;
    a.p.x -= nx * deep * (mb / all); a.p.y -= ny * deep * (mb / all);
    b.p.x += nx * deep * (ma / all); b.p.y += ny * deep * (ma / all);
    if (hard <= 0) return;
    const j = (1.7 * hard * ma * mb) / all, soft = (q: Pilot, by: Pilot) => (q.talent === "defence" ? 0.6 : 1) * (by.talent === "attack" ? 1.35 : 1);
    const ka = (j / ma) * soft(a.p, b.p), kb = (j / mb) * soft(b.p, a.p);
    a.p.vx -= nx * ka; a.p.vy -= ny * ka; b.p.vx += nx * kb; b.p.vy += ny * kb;
    if (hard < 5) return;
    if (live) {
      a.f.by = b.id; b.f.by = a.id; a.f.ago = b.f.ago = 0;
      this.rules!.crash(a.id, b.id, { x, y, nx, ny, a: Math.max(0, va), b: Math.max(0, -vb) });
    }
    this.host.emit({ k: "crash", x, y, hard, a: a.id, b: b.id });
  }

  // ---------------------------------------------------------------- who came where

  /** Everybody in order, and whoever did equally well together. */
  standings(): string[][] {
    const R = this.rules!, list = [...this.flies].map(([id, f]) => ({ id, v: R.score(id, this.pilot(id), f) })), cmp = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return b[i] - a[i]; return 0; };
    list.sort((a, b) => cmp(a.v, b.v));
    const rows: { ids: string[]; v: number[] }[] = [];
    for (const { id, v } of list) { const last = rows.at(-1); if (last && !cmp(last.v, v)) last.ids.push(id); else rows.push({ ids: [id], v }); }
    return rows.map((r) => r.ids);
  }
  private rank(): void {
    let n = 1;
    for (const row of this.standings()) { for (const id of row) { const p = this.pilot(id); if (p.place !== n) p.place = n; } n += row.length; }
  }
  /** For Match.forced(): "" while it goes on, then who won. Nobody wins a draw. */
  verdict(): string {
    if (!this.final) {
      if (!this.flies.size || (!this.rules!.over() && this.state.timer < this.host.limit)) return "";
      this.rank();
      this.final = this.standings();
      const prizes = this.rules!.prizes();
      for (const [id, p] of this.state.pilots) { p.prize = prizes.get(id) ?? ""; const q = this.state.players.get(id); if (q) q.kos = Math.max(0, this.flies.size - p.place); }
    }
    const best = this.final[0] ?? [];
    return best.length === 1 ? best[0] : "nobody";
  }
  /** Puts the places in the result. Whoever has no ship in here comes last. */
  places(r: MatchResult): MatchResult {
    if (!this.on || !this.final || r.teams) return r;
    const place = new Map<string, number>();
    let n = 1;
    for (const row of this.final) { for (const id of row) place.set(id, n); n += row.length; }
    return { ...r, players: r.players.map((p) => ({ ...p, place: place.get(p.id) ?? n })).sort((a, b) => a.place - b.place) };
  }

  /** Takes a room off a ship, and moves its middle. Rooms further out go first, so what is left stays together. */
  tear(id: string, x: number, y: number): Spot | null {
    const f = this.flies.get(id)!, p = this.pilot(id), all = this.shipOf(id)!, seat = f.rooms.find((r) => r.seat)!, whole = f.rooms.filter((r) => !r.seat);
    const grid = f.rooms.map((r) => ({ r, x: all.rooms.get(r.id)?.x ?? 0, y: all.rooms.get(r.id)?.y ?? 0 })), home = grid.find((g) => g.r === seat);
    const ends = whole.filter((r) => connected(grid.filter((g) => g.r !== r), home).length === grid.length - 1), from = ends.length ? ends : whole;
    if (!from.length) return null;
    const far = (r: Spot) => { const [a, b] = out(p, r.x, r.y); return Math.hypot(a - x, b - y); }, hit = from.reduce((a, b) => (far(b) < far(a) ? b : a));
    const [hx, hy] = out(p, hit.x, hit.y);
    f.rooms = f.rooms.filter((r) => r !== hit);
    const mx = f.rooms.reduce((n, r) => n + r.x, 0) / f.rooms.length, my = f.rooms.reduce((n, r) => n + r.y, 0) / f.rooms.length;
    [p.x, p.y] = out(p, mx, my);
    for (const r of f.rooms) { r.x -= mx; r.y -= my; }
    p.lost.push(Number(hit.id));
    this.measure(f);
    this.reframe(id);
    return { ...hit, x: hx, y: hy };
  }
  /** What is left of a ship flies in its own way. */
  reframe(id: string): void {
    const s = this.shipOf(id)!, f = this.flies.get(id)!, there = new Set(f.rooms.map((r) => r.id)), rooms = new Map([...s.rooms].filter(([k]) => there.has(k)));
    const pieces = new Map([...s.pieces].filter(([, p]) => there.has(roomOf(s.rooms, p))));
    f.frame = frameOf({ rooms, pieces } as unknown as Ship, this.host.content, this.base.build);
  }
}

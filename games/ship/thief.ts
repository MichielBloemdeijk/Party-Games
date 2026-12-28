import { adrift, connected, enginesOf, looseOf, newRoom, plainPiece, weightOf } from "./build.ts";
import { GRID, SIDES, roomAt, type Deck } from "./deck.ts";
import { C, partOf } from "./parts.ts";
import { counted, isBridge } from "./bridge.ts";
import { isSeat } from "./pieces.ts";
import { PLACES } from "./places.ts";
import { Piece, Ship, Sticker, type Fx, type Placing, type Player, type Room, type ShipState } from "./schema.ts";
import type { Entry, Rules } from "./spec.ts";
import { authorOf, plain, type StickerData } from "./stickers.ts";

// Stealing a room: fly hard into somebody's ship, and the closest room that they can do without comes loose. Whoever hooks it first has it.
// The owner never really loses it. The room is only lent, with everything in it kept in a box here, and it always comes home.

/** A room with everything in it, and where it was. Stickers are on number 0, the room itself, or on a piece from 1. */
export interface Box { part: string; color: number; look: number; theme?: number; x: number; y: number; pieces: (Placing & { auto: number; on: boolean })[]; stickers: (StickerData & { who: string })[] }
/** `thief` is "" while the room floats in space or waits for a place at home. */
export interface Loan { id: number; owner: string; name: string; bot: boolean; thief: string; left: number; box: Box }
export interface Stolen { next: number; session: number; age: number; by: Record<string, number>; of: Record<string, number>; loans: Loan[] }
export const newStolen = (): Stolen => ({ next: 1, session: 0, age: 0, by: {}, of: {}, loans: [] });

export interface ThiefHost {
  readonly state: ShipState; readonly rules: Rules; readonly steal: Entry<"steal">; readonly rng: () => number;
  uid(): string; say(id: string, text: string): void; emit(fx: Fx): void; save(): void; lost(part: string, name: string): void;
  deck(ship: string): Deck | null;
  /** Changes a ship by the rules of building, without a word, and with nothing to undo afterwards. */
  change(id: string, change: (s: Ship) => string | null): boolean;
  /** Nothing to undo any more on this ship. */
  forget(id: string): void;
}
/** It moves away from (x, y), where its ship was, and a bit around it to this side, for at most `out` seconds. */
interface Float { side: number; x: number; y: number; out: number; vx: number; vy: number; free: number; left: number; loan: Loan }

/** So close to a ship, a room on a rope is aboard. */
const DOCK = 7, SLIDE = 9, CLEAR = 22, OUT = 4;
const squareOf = (p: { x: number; y: number }): string => `${Math.round(p.x / 1000 / C)},${Math.round(p.y / 1000 / C)}`;
const seatOf = (s: Ship): Piece | undefined => [...s.pieces.values()].find((p) => !p.out && isSeat(p.what));
const nameOf = (box: Box): string => partOf(box.part).name.toLowerCase();
/** From space to the floor plan of a ship, and back. */
const toShip = (s: Ship, x: number, y: number): [number, number] => { const c = Math.cos(s.a), n = Math.sin(s.a), dx = x - s.x, dy = y - s.y; return [dx * c - dy * n, dx * n + dy * c]; };
const toSpace = (s: Ship, x: number, y: number): [number, number] => { const c = Math.cos(s.a), n = Math.sin(s.a); return [s.x + x * c + y * n, s.y - x * n + y * c]; };

/** Puts what is in a box on a ship, at a square of its floor plan. */
function unpack(s: Ship, box: Box, x: number, y: number, uid: () => string): Room {
  const room = newRoom({ part: box.part, x, y }), ids = [uid()], dx = (x - box.x) * C * 1000, dy = (y - box.y) * C * 1000;
  room.color = box.color; room.look = box.look; room.theme = box.theme ?? 0;
  s.rooms.set(ids[0], room);
  for (const q of box.pieces) { const p = Object.assign(new Piece(), q), id = uid(); p.x += dx; p.y += dy; ids.push(id); s.pieces.set(id, p); }
  for (const { who, ...q } of box.stickers) if (ids[q.to]) s.stickers.set(uid(), Object.assign(new Sticker(), q, { to: Number(ids[q.to]), by: authorOf(s, who) }));
  return room;
}

export class Thief {
  ledger: Stolen = newStolen();
  private floats = new Map<string, Float>();
  private host: ThiefHost;
  private beat = 0;
  /** Who has heard already that their room does not fit. */
  private told = new Set<number>();
  constructor(host: ThiefHost) { this.host = host; }

  loanOf(id: number): Loan | undefined { return this.ledger.loans.find((l) => l.id === id); }
  private who(id: string): string { return this.host.state.players.get(id)?.name || this.host.state.names.get(id) || "somebody"; }
  private crew(ship: string): [string, Player][] { return [...this.host.state.players].filter(([, p]) => p.alive && p.ship === ship && !p.on); }
  private tellAll(text: string): void { for (const [id, p] of this.host.state.players) if (!p.bot) this.host.say(id, text); }

  // ---------------------------------------------------------------- knocking it off

  /** One ship flew into another at this speed. `pilot` is who steers it. */
  bump(from: string, into: string, speed: number, pilot: string): void {
    const { state, steal: S } = this.host;
    if (!S.on) return;
    if (speed < S.speed) { if (speed > S.speed * 0.6 && !this.why(from, into)) this.host.say(pilot, "Harder! Take a longer run, and a room comes off."); return; }
    // A good bump also breaks the rope of whoever is pulling something in.
    for (const [k, w] of state.wrecks) if (w.hook === into) { w.hook = ""; const f = this.floats.get(k)!; f.free = S.free; this.host.emit({ k: "snap", id: k }); this.host.say(pilot, "Their rope snaps!"); return; }
    const why = this.why(from, into);
    if (why) { this.host.say(pilot, why); return; }
    const a = state.ships.get(from)!, b = state.ships.get(into)!, at = toShip(b, a.x, a.y), far = (r: Room) => Math.hypot(r.x * C - at[0], r.y * C - at[1]);
    for (const [key, r] of [...b.rooms].sort((p, q) => far(p[1]) - far(q[1]))) {
      const box = this.fits(a, r) ? this.cut(into, key) : null;
      if (box) { this.float(from, into, box); return; }
    }
    this.host.say(pilot, "They can't do without any of these rooms.");
  }
  /** Why nobody can steal here, or "". */
  private why(from: string, into: string): string {
    const { state, steal: S, rules: R } = this.host, a = state.ships.get(from)!, b = state.ships.get(into)!, thief = state.players.get(from), owner = state.players.get(into);
    this.renew();
    if (!thief || !owner || state.phase !== "playing" || state.show.step) return "Nothing comes loose now.";
    if (thief.calm) return "You are left alone, so you leave others alone too.";
    if (owner.calm) return `${owner.name} is building, or wants to be left alone.`;
    if (b.at) return "A ship that has landed is safe.";
    if (!this.crew(into).length) return "Nobody is aboard there. That would be too easy.";
    if ((this.ledger.of[into] ?? 0) >= S.perShip) return `${owner.name} has lost enough for now.`;
    if ((this.ledger.by[from] ?? 0) >= S.perThief) return "You have stolen enough for now.";
    if (counted(a).length >= R.rooms) return "Your ship is full. Fold up a room first.";
    return "";
  }
  /** Is there still place on this ship for a room like that? */
  private fits(a: Ship, r: Room): boolean {
    const R = this.host.rules, def = partOf(r.part);
    return !isBridge(r) && counted(a).length < R.rooms && looseOf(a) + def.set.length < R.pieces && weightOf(a) + 60 < R.weight && (def.kind !== "engine" || enginesOf(a).length < R.engines);
  }
  /** Takes a room out of a ship, unless the ship needs it. */
  private cut(id: string, key: string): Box | null {
    const s = this.host.state.ships.get(id)!, r = s.rooms.get(key)!, seat = seatOf(s), at = `${r.x},${r.y}`, rest = [...s.rooms.values()].filter((q) => q !== r);
    if (r.loan || isBridge(r) || !seat || squareOf(seat) === at || rest.filter((q) => !isBridge(q)).length < this.host.steal.rest) return null;
    const home = rest.find((q) => `${q.x},${q.y}` === squareOf(seat));
    if (!home || connected(rest, home).length < rest.length) return null;
    const stickers = [...s.stickers].sort((a, b) => Number(a[0]) - Number(b[0])).map(([, q]) => ({ ...plain(q), who: s.authors[q.by] ?? id })), took: [string, Piece][] = [];
    const ok = this.host.change(id, () => {
      const take = (k: string) => { took.push([k, s.pieces.get(k)!]); s.pieces.delete(k); };
      s.rooms.delete(key);
      for (const [k, p] of [...s.pieces]) if (squareOf(p) === at) take(k);
      // What stood on it on the outside comes along.
      for (const k of adrift(s)) take(k);
      return enginesOf(s).length ? "" : null;
    });
    if (!ok) return null;
    const ids = [key, ...took.map(([k]) => k)];
    return { part: r.part, color: r.color, look: r.look, ...(r.theme ? { theme: r.theme } : {}), x: r.x, y: r.y, pieces: took.map(([, p]) => ({ ...plainPiece(p), auto: p.auto, on: p.on })), stickers: stickers.flatMap((q) => { const to = ids.indexOf(String(q.to)); return to < 0 ? [] : [{ ...q, to }]; }) };
  }
  private float(from: string, into: string, box: Box): void {
    const { state, steal: S } = this.host, owner = state.players.get(into)!, b = state.ships.get(into)!, a = state.ships.get(from)!, w = new Ship();
    const loan: Loan = { id: this.ledger.next++, owner: into, name: owner.name, bot: owner.bot, thief: "", left: S.keep, box };
    this.ledger.loans.push(loan);
    this.host.lost(box.part, owner.name);
    this.ledger.of[into] = (this.ledger.of[into] ?? 0) + 1;
    w.hull.push(0, 0);
    Object.assign(unpack(w, box, 0, 0, this.host.uid), { loan: loan.id, owner: into });
    state.names.set(into, owner.name);
    [w.x, w.y] = toSpace(b, box.x * C, box.y * C);
    w.a = b.a; w.color = b.color;
    // It slides away between the two, to the side where it was.
    const dx = a.x - b.x, dy = a.y - b.y, l = Math.hypot(dx, dy) || 1, side = (w.x - b.x) * -dy + (w.y - b.y) * dx >= 0 ? 1 : -1;
    const key = this.host.uid();
    this.floats.set(key, { side, x: b.x, y: b.y, out: OUT, vx: ((-dy / l) * side + (dx / l) * 0.4) * SLIDE, vy: ((dx / l) * side + (dy / l) * 0.4) * SLIDE, free: S.free, left: S.loose, loan });
    state.wrecks.set(key, w);
    this.host.emit({ k: "knock", ship: into, by: from, id: key });
    for (const [id] of this.crew(into)) this.host.say(id, `${this.who(from)} knocked ${id === into ? "your" : `the`} ${nameOf(box)} off! Fly into it before somebody hooks it.`);
    for (const [id] of this.crew(from)) this.host.say(id, `The ${nameOf(box)} of ${owner.name} comes loose. Fly close to it!`);
    this.host.save();
  }

  // ---------------------------------------------------------------- in space

  tick(dt: number): void {
    const { state, steal: S } = this.host;
    this.ledger.age += dt;
    for (const [key, f] of [...this.floats]) {
      const w = state.wrecks.get(key)!, far = (s: Ship) => Math.hypot(s.x - w.x, s.y - w.y), drag = Math.exp(-0.9 * dt);
      f.free = Math.max(0, f.free - dt);
      f.vx *= drag; f.vy *= drag;
      // Two ships never come close, so it first floats to where others can get at it.
      const gap = Math.hypot(w.x - f.x, w.y - f.y) || 1;
      if ((f.out -= dt) > 0 && gap < CLEAR) { const k = Math.min(1, dt * 5), ux = (w.x - f.x) / gap, uy = (w.y - f.y) / gap; f.vx += ((ux * 0.7 - uy * f.side * 0.7) * SLIDE - f.vx) * k; f.vy += ((uy * 0.7 + ux * f.side * 0.7) * SLIDE - f.vy) * k; }
      for (const p of PLACES) { const dx = w.x - p.x, dy = w.y - p.y, l = Math.hypot(dx, dy) || 1, min = p.r + 5; if (l < min) { w.x = p.x + (dx / l) * min; w.y = p.y + (dy / l) * min; } }
      w.x += f.vx * dt; w.y += f.vy * dt; w.a += dt * 0.5;
      const to = state.ships.get(w.hook);
      if (to) {
        const l = far(to), step = Math.min(l, S.pull * dt);
        w.x += ((to.x - w.x) / (l || 1)) * step; w.y += ((to.y - w.y) / (l || 1)) * step;
        if (l > S.hook * 2.2) w.hook = "";
        else if (l < DOCK) this.dock(key, f, w, w.hook);
        continue;
      }
      w.hook = "";
      if ((f.left -= dt) <= 0) { this.sink(key); this.home(f.loan, "drifted back by itself"); continue; }
      if (f.free) continue;
      const near = [...state.ships].filter(([id, s]) => far(s) < S.hook && !s.at && this.crew(id).some(([, p]) => p.seat && !p.bot && isSeat(s.pieces.get(String(p.seat))?.what ?? "")) && (id === f.loan.owner || !this.barred(id, s, f.loan))).sort((p, q) => far(p[1]) - far(q[1]))[0];
      if (near) { w.hook = near[0]; this.host.emit({ k: "hook", id: key, ship: near[0] }); }
    }
    if ((this.beat += dt) < 0.5) return;
    this.beat = 0;
    for (const l of [...this.ledger.loans]) {
      if ([...this.floats.values()].some((f) => f.loan === l)) continue;
      if (!l.thief) { if (!state.players.get(l.owner)?.calm) this.settle(l); continue; }
      l.left -= 0.5;
      const ship = state.ships.get(l.thief);
      if (l.left <= 0) this.home(l, "came home by itself");
      // Folded up, shaken or replaced by a design: then it goes home too.
      else if (ship && ![...ship.rooms.values()].some((r) => r.loan === l.id)) this.home(l, "is back");
    }
  }
  /** Who can't take this room. */
  private barred(id: string, s: Ship, l: Loan): boolean {
    const p = this.host.state.players.get(id);
    this.renew();
    return !p || p.calm || (this.ledger.by[id] ?? 0) >= this.host.steal.perThief || !this.fits(s, { part: l.box.part } as Room);
  }
  private sink(key: string): void { this.floats.delete(key); this.host.state.wrecks.delete(key); }
  private dock(key: string, f: Float, w: Ship, id: string): void {
    const l = f.loan, at = toShip(this.host.state.ships.get(id)!, w.x, w.y);
    this.sink(key);
    if (id === l.owner) { this.home(l, "is caught, and back where it was"); return; }
    if (!this.build(id, l, [at[0] / C, at[1] / C])) { this.host.say(id, `There is no place on your ship for a ${nameOf(l.box)}.`); this.home(l, "did not fit on another ship, so it is back"); return; }
    l.thief = id;
    this.ledger.by[id] = (this.ledger.by[id] ?? 0) + 1;
    this.tellAll(`${this.who(id)} has the ${nameOf(l.box)} of ${l.name} now.`);
    this.host.say(l.owner, `Go aboard and stand in it to take it back. In ${Math.round(l.left / 60)} minutes it comes home by itself.`);
    this.host.save();
  }
  /** Puts a room on a ship, on the free square closest to `at` where it fits. */
  private build(id: string, l: Loan, at: [number, number]): boolean {
    const s = this.host.state.ships.get(id)!, mine = id === l.owner, taken = new Set([...s.rooms.values()].map((r) => `${r.x},${r.y}`)), free = new Map<string, [number, number]>();
    if (counted(s).length >= this.host.rules.rooms) return false;
    for (const r of s.rooms.values()) for (const [dx, dy] of SIDES) { const x = r.x + dx, y = r.y + dy; if (Math.abs(x) <= GRID && Math.abs(y) <= GRID && !taken.has(`${x},${y}`)) free.set(`${x},${y}`, [x, y]); }
    for (const [x, y] of [...free.values()].sort((p, q) => Math.hypot(p[0] - at[0], p[1] - at[1]) - Math.hypot(q[0] - at[0], q[1] - at[1]))) {
      const n = l.box.pieces.length;
      if (this.host.change(id, (q) => {
        const had = q.pieces.size, room = unpack(q, l.box, x, y, this.host.uid);
        if (!mine) Object.assign(room, { loan: l.id, owner: l.owner });
        return adrift(q).length || q.pieces.size !== had + n ? null : "";
      })) { this.host.emit({ k: "built", ship: id, x, y }); return true; }
    }
    return false;
  }

  // ---------------------------------------------------------------- going home

  /** Somebody stands in a stolen room and wants it back, or gives it back. */
  claim(id: string, p: Player): boolean {
    const d = this.host.deck(p.ship), r = d && !p.on ? roomAt(d, p.x - d.ox, p.y) : undefined, l = r && this.loanOf((r[1] as Room).loan);
    if (!l || (id !== l.owner && id !== p.ship)) return false;
    this.home(l, id === l.owner ? "is yours again" : `is back. ${this.who(id)} gave it back`);
    return true;
  }
  home(l: Loan, how: string): void {
    const ship = this.host.state.ships.get(l.thief);
    if (ship) { this.collect(l, ship); this.purge(l.thief, l.id); this.host.forget(l.thief); this.host.say(l.thief, `The ${nameOf(l.box)} of ${l.name} goes home.`); }
    l.thief = "";
    this.settle(l, how);
    this.host.save();
  }
  /** Stickers that were stuck on the walls in the meantime come along. */
  private collect(l: Loan, ship: Ship): void {
    const id = [...ship.rooms].find(([, r]) => r.loan === l.id)?.[0], had = new Set(l.box.stickers.filter((q) => q.to === 0).map((q) => `${q.art},${q.x},${q.y},${q.z}`));
    for (const q of ship.stickers.values()) if (String(q.to) === id && !had.has(`${q.art},${q.x},${q.y},${q.z}`)) l.box.stickers.push({ ...plain(q), to: 0, who: ship.authors[q.by] ?? "" });
  }
  /** Back on the ship of the owner, as soon as they are here and there is a place. */
  private settle(l: Loan, how = "is back"): void {
    const { state } = this.host, drop = () => { this.ledger.loans = this.ledger.loans.filter((q) => q !== l); this.told.delete(l.id); this.host.save(); };
    if (!state.ships.has(l.owner)) { if (l.bot) drop(); return; }
    if (this.build(l.owner, l, [l.box.x, l.box.y])) { drop(); this.host.say(l.owner, `Your ${nameOf(l.box)} ${how}.`); }
    else if (!this.told.has(l.id)) { this.told.add(l.id); this.host.say(l.owner, `Your ${nameOf(l.box)} is back, but there is no place for it. Fold up a room, and it docks by itself.`); }
  }
  /** Takes a stolen room off the ship of the thief. When other rooms hang on it, or the seat is in it, an empty room stays. */
  private purge(id: string, loan: number): void {
    const s = this.host.state.ships.get(id)!, hit = [...s.rooms].find(([, r]) => r.loan === loan);
    if (!hit) return;
    const [key, r] = hit, at = `${r.x},${r.y}`, seat = seatOf(s), rest = [...s.rooms.values()].filter((q) => q !== r), home = rest.find((q) => seat && `${q.x},${q.y}` === squareOf(seat)), needed = !home || connected(rest, home).length < rest.length;
    const ok = this.host.change(id, () => {
      for (const [k, p] of [...s.pieces]) if (p !== seat && squareOf(p) === at) s.pieces.delete(k);
      if (needed) Object.assign(r, { part: "plank", loan: 0, owner: "" }); else s.rooms.delete(key);
      return "";
    });
    if (!ok) Object.assign(r, { loan: 0, owner: "" });
  }
  /** A ship comes in from its file: what went home in the meantime is not on it any more. */
  arrived(id: string): void {
    for (const r of [...this.host.state.ships.get(id)!.rooms.values()]) {
      if (!r.loan) continue;
      const l = this.loanOf(r.loan);
      if (l?.thief === id) this.host.state.names.set((r.owner = l.owner), l.name); else this.purge(id, r.loan);
    }
  }
  /** Everybody may steal and lose again after the crates, or after some hours. */
  private renew(): void {
    const L = this.ledger;
    if (L.session === this.host.state.session && L.age < this.host.steal.again) return;
    Object.assign(L, { session: this.host.state.session, age: 0, by: {}, of: {} });
  }
}

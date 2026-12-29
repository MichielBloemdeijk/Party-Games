import { Lamps } from "../../../core/client/light.ts";
import { CELL } from "../level.ts";
import { roomsOf, type Rooms } from "../rooms.ts";
import type { Solid } from "../solids.ts";
import { FLOOR, bevel, puck } from "./bits.ts";
import type { Builder, Stuff } from "./builder.ts";
import type { Sign } from "./signs.ts";

// Houses with rooms, in every place. Each house has its own colour outside and each room its own inside, so that you always know
// where you are. The rules know nothing of this: everything stays within the shapes that they stop paint with.

/** How far the tops of a wall, of the frame around a door and of the strip on a wall stay below a roof. Two faces at the same height flicker. */
const BODY = 0.036, POST = 0.024, CAP = 0.012;

export interface House { wall: string; trim: string; roof: string }
export interface Look { wall: string; low: string; floor: string; on: Stuff }
export interface Style {
  /** What the walls are made of outside, inside, and at the foot. */
  outside: Stuff; inside: Stuff; foot: string;
  top: Stuff; ceiling: string;
  houses: House[]; rooms: Look[];
  /** Walls that belong to no house. */
  plain: House;
  /** The foot of walls that belong to no house, from left to right over the field. Then you see on which side you are. */
  bands?: string[];
  /** Do rooms without a roof get a floor too? */
  yards?: boolean;
  signs: Sign[]; art: Sign[];
}

const shift = <T>(list: readonly T[], i: number): T => list[i % list.length];

export class Interiors {
  readonly rooms: Rooms;
  private b: Builder; private o: Style;
  constructor(b: Builder, o: Style) { this.b = b; this.o = o; this.rooms = roomsOf(b.f); }

  houseAt(x: number, z: number): number { return this.rooms.house(x, z); }
  /** Is this under a roof, and not under a bridge? */
  under(x: number, z: number): boolean { return this.rooms.house(x, z) >= 0; }
  look(room: number): Look { return shift(this.o.rooms, room); }
  /** The house that a wall belongs to. */
  private home(s: Solid): House { const i = this.near(s); return i < 0 ? this.o.plain : shift(this.o.houses, i); }
  private near(s: Solid): number { for (const [x, z] of [[0, 0], [1.4, 0], [-1.4, 0], [0, 1.4], [0, -1.4]]) { const h = this.rooms.house(s.x + x, s.y + z); if (h >= 0) return h; } return -1; }

  /** Draws whatever has to do with a house. False when it is something else. */
  draw(s: Solid): boolean {
    const high = s.z1 - s.z0;
    if (s.kind === "box" && s.look === "accent" && s.z0 > 1 && this.under(s.x + 0.1, s.y + 0.1)) { this.roof(s); return true; }
    if (s.kind === "box" && s.w < 0.5) { this.wall(s); return true; }
    const near = this.near(s);
    if (near < 0) return false;
    const inside = this.under(s.x, s.y);
    if (s.look === "crate" && inside) { this.cupboard(s); return true; }
    if (s.kind === "can" && s.look === "accent" && high < 2 && inside) { this.table(s); return true; }
    if (s.look === "block" && s.w < 2.1 && s.d < 2.1 && high > 3 && high < 4) { this.chimney(s); return true; }
    return false;
  }

  /** Which room is behind each side of a wall, in pieces along it. */
  private sides(s: Solid, side: number): { from: number; to: number; room: number; roofed: boolean }[] {
    const n = Math.max(1, Math.round(s.d / 0.5)), out: { from: number; to: number; room: number; roofed: boolean }[] = [];
    for (let i = 0; i < n; i++) {
      const v = ((i + 0.5) / n - 0.5) * s.d, x = s.x + side * 1.2 * s.c - v * s.n, z = s.y + side * 1.2 * s.n + v * s.c, room = this.rooms.at(x, z), roofed = room >= 0 && this.rooms.list[room].roofed, last = out[out.length - 1], from = (i / n - 0.5) * s.d, to = ((i + 1) / n - 0.5) * s.d;
      if (last?.room === room) last.to = to; else out.push({ from, to, room, roofed });
    }
    return out;
  }
  private wall(s: Solid): void {
    const { b, o } = this, high = s.z1 - s.z0, h = this.home(s), post = s.d < 0.35 || (s.z0 > 1.5 && high < 0.3);
    // Around a door or a window there is a frame.
    if (post) { b.on("paint", s, bevel(s.w + 0.02, high - POST, s.d, 0.02), 0, s.z0 + (high - POST) / 2, 0, h.trim); return; }
    const low = s.z1 > 0.9 && s.z1 < 1.1, tall = s.z1 > 2.3;
    // An end that stands in the middle of another wall would shine through it.
    const free = (e: number) => { const m = Math.abs(s.n) > 0.5 ? s.x - e * (s.d / 2) * s.n + b.f.hx : s.y + e * (s.d / 2) * s.c + b.f.hy, off = Math.abs(m - Math.round(m / CELL) * CELL); return off > 0.1 ? 0.045 : 0; }, a0 = free(-1), a1 = free(1);
    for (const side of [-1, 1]) for (const p of this.sides(s, side)) {
      if (p.from < -s.d / 2 + 0.01) p.from += a0; if (p.to > s.d / 2 - 0.01) p.to -= a1;
      const band = o.bands && o.bands[Math.min(o.bands.length - 1, Math.floor(((s.x + b.f.hx) / (b.f.hx * 2)) * o.bands.length))], long = p.to - p.from, v = (p.from + p.to) / 2, u = side * 0.095, room = p.room >= 0 && (p.roofed || o.yards) ? this.look(p.room) : null;
      const put = (name: Stuff, y0: number, y1: number, color: string, out: number) => { const a = Math.max(s.z0, y0), z = Math.min(s.z1 - (low || tall ? BODY : 0), y1); if (z - a > 0.02) b.on(name, s, bevel(0.17 + out, z - a, long - (out ? 0.016 : 0), 0.006), u + (side * out) / 2, (a + z) / 2, v, color); };
      if (room) {
        put(o.inside, 0.9, s.z1, room.wall, 0); put(o.inside, 0, 0.9, room.low, 0); put("paint", 0, 0.12, h.trim, 0.018); put("paint", 0.88, 0.95, h.trim, 0.018);
        if (high > 1.9 && long > 1.8 && b.rnd() < 0.4) b.sign(s, side > 0 ? 0 : 2, b.pick(o.art), -side * v, 1.52, 0.75);
      } else {
        put(o.outside, 0, s.z1, h.wall, 0); if (band) { put("paint", 0, 0.9, band, 0.004); put("paint", 0.88, 0.95, "#fff3dc", 0.012); } put("stone", 0, band ? 0.12 : 0.3, o.foot, 0.02);
        if (high > 1.9 && long > 3.4 && b.rnd() < 0.55) b.sign(s, side > 0 ? 0 : 2, b.pick(o.signs), -side * v, 1.5, 0.55, h.trim);
        if (high > 1.9 && long > 1.8) b.sign(s, side > 0 ? 0 : 2, "leak", -side * v + long * 0.2, s.z1 - 0.4, 0.8, "#8a6a52");
      }
    }
    if (low) b.on("paint", s, bevel(s.w, 0.07, s.d - a0 - a1, 0.02), 0, s.z1 - CAP - 0.035, (a0 - a1) / 2, h.trim);
    else if (tall) b.on("concrete", s, bevel(s.w, 0.1, s.d - a0 - a1, 0.02), 0, s.z1 - CAP - 0.05, (a0 - a1) / 2, h.trim);
  }
  private roof(s: Solid): void {
    const { b, o } = this, h = shift(o.houses, this.rooms.house(s.x + 0.1, s.y + 0.1)), along = s.w >= s.d;
    b.on(o.top, s, bevel(s.w, 0.12, s.d, 0.006), 0, s.z1 - 0.06, 0, h.roof); b.on("ceiling", s, bevel(s.w, 0.1, s.d, 0.004), 0, s.z0 + 0.13, 0, o.ceiling);
    const W = along ? s.w : s.d, D = along ? s.d : s.w, n = Math.round(W / CELL);
    if (D > 2.1) for (let i = 0; i < n; i++) b.on("wood", s, bevel(along ? 0.16 : D, 0.09, along ? D : 0.16, 0.01), along ? ((i + 0.5) / n - 0.5) * W : 0, s.z0 + 0.045, along ? 0 : ((i + 0.5) / n - 0.5) * W, "#94663f");
    // An edge, but only where the house ends.
    for (const [du, dv, l] of [[1, 0, s.d], [-1, 0, s.d], [0, 1, s.w], [0, -1, s.w]]) for (let i = 0; i < Math.round(l / CELL); i++) {
      const p = (i + 0.5) * CELL - l / 2, U = du ? (du * s.w) / 2 : p, V = du ? p : (dv * s.d) / 2;
      if (this.under(s.x + U + du, s.y + V + dv)) continue;
      b.on("paint", s, bevel(du ? 0.16 : CELL, 0.33, du ? CELL : 0.16, 0.01), U - du * 0.06, s.z0 + 0.155, V - dv * 0.06, h.trim);
    }
  }
  /** A chimney that comes out of the roof, with a fire below. */
  private chimney(s: Solid): void {
    const { b } = this, high = s.z1 - s.z0;
    b.on("brick", s, bevel(s.w - 0.06, high - 0.2, s.d - 0.06, 0.02), 0, (high - 0.2) / 2, 0, "#b5705a"); b.on("stone", s, bevel(s.w, 0.22, s.d, 0.04), 0, s.z1 - 0.11, 0, "#cfc3b2"); b.on("stone", s, bevel(s.w, 0.14, s.d, 0.03), 0, 0.07, 0, "#cfc3b2"); b.on("wood", s, bevel(s.w, 0.12, s.d, 0.03), 0, 1.22, 0, "#94663f");
    for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const U = a * (s.w / 2 - 0.03), V = c * (s.d / 2 - 0.03); b.on("paint", s, bevel(a ? 0.03 : 1, 0.76, c ? 0.03 : 1, 0.01), U, 0.53, V, "#2b2430"); b.on("light", s, bevel(a ? 0.04 : 0.5, 0.16, c ? 0.04 : 0.5, 0.01), U, 0.26, V, "#ff8a3a"); }
  }
  private cupboard(s: Solid): void {
    const { b } = this, w = s.w, h = s.z1, kind = Math.floor(b.rnd() * 3);
    if (kind === 0) {
      // A stove.
      b.on("paint", s, bevel(w - 0.04, h - 0.06, w - 0.04, 0.04), 0, (h - 0.06) / 2, 0, "#eef0ea"); b.on("steel", s, bevel(w, 0.08, w, 0.02), 0, h - 0.04, 0, "#59607a");
      for (const a of [-1, 1]) for (const c of [-1, 1]) b.on("paint", s, puck(0.22, 0.02, 0.005, 16), a * 0.32, h - 0.004, c * 0.32, "#2b2f42");
      for (const [a, c] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const U = a * (w / 2 - 0.02), V = c * (w / 2 - 0.02); b.on("shiny", s, bevel(a ? 0.03 : 0.9, 0.5, c ? 0.03 : 0.9, 0.01), U, 0.42, V, "#3a4668"); b.on("steel", s, bevel(a ? 0.04 : 1, 0.05, c ? 0.04 : 1, 0.01), U, 0.78, V, "#c9ccd8"); }
      return;
    }
    // Drawers with knobs, in wood or painted.
    const c = kind === 1 ? "#b9834f" : b.pick(["#5f8f98", "#b5594a", "#7f9a62"]), stuff: Stuff = kind === 1 ? "wood" : "paint";
    b.on(stuff, s, bevel(w - 0.06, h - 0.08, w - 0.06, 0.03), 0, (h - 0.08) / 2, 0, b.tone(c, -0.08)); b.on("wood", s, bevel(w, 0.08, w, 0.02), 0, h - 0.04, 0, "#d3a56c");
    for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) for (let i = 0; i < 3; i++) {
      const y = 0.2 + i * 0.32, U = a * (w / 2 - 0.02), V = e * (w / 2 - 0.02);
      b.on(stuff, s, bevel(a ? 0.03 : w - 0.2, 0.28, e ? 0.03 : w - 0.2, 0.01), U, y, V, c);
      b.on("shiny", s, bevel(a ? 0.05 : 0.22, 0.05, e ? 0.05 : 0.22, 0.01), a * (w / 2 - 0.02), y, e * (w / 2 - 0.02), "#ffd35a");
    }
  }
  /** A round table with a cloth. */
  private table(s: Solid): void {
    const { b } = this, r = s.w / 2, h = s.z1, c = b.pick(["#d9604c", "#4f8fa0", "#e0ad3e"]);
    b.on("plaster", s, puck(r - 0.05, h - 0.02, 0.03, 26, r - 0.01), 0, h / 2 - 0.01, 0, "#f4ead6"); b.on("plaster", s, puck(r, 0.3, 0.04, 26), 0, h - 0.15, 0, c); b.on("paint", s, puck(0.3, 0.02, 0.005, 18), 0, h - 0.004, 0.3, "#ffffff"); b.on("paint", s, puck(0.3, 0.02, 0.005, 18), 0, h - 0.004, -0.3, "#ffffff");
  }

  /** Floors and lamps, once for the whole field. */
  floors(): void {
    const { b, o } = this, { f } = b;
    // In squares of one metre: a wall stands in the middle of two, and both sides have a floor of their own.
    for (let z = -f.hy; z < f.hy; z++) {
      let from = 0, was = -1;
      for (let x = -f.hx; x <= f.hx; x++) {
        const room = x < f.hx ? this.rooms.at(x + 0.5, z + 0.5) : -1, now = room >= 0 && (o.yards || this.under(x + 0.5, z + 0.5)) ? room : -1;
        if (now === was) continue;
        if (was >= 0) { const l = this.look(was); b.floor(l.on, from, z, x, z + 1, l.floor, FLOOR, 0.02); }
        from = x; was = now;
      }
    }
    const lit = this.rooms.list.filter((r) => r.roofed), lamps = new Lamps(Math.max(1, lit.length * 2));
    for (const r of lit) {
      // The lamp hangs over a square of the room, not over a wall in the middle of it.
      const spots = r.cells.map((n) => ({ x: ((n % f.cols) + 0.5) * CELL - f.hx, z: (Math.floor(n / f.cols) + 0.5) * CELL - f.hy })).filter((p) => this.under(p.x, p.z)), first = spots.reduce((a, p) => (Math.hypot(p.x - r.x, p.z - r.y) < Math.hypot(a.x - r.x, a.z - r.y) ? p : a), spots[0]);
      if (!first) continue;
      const far = spots.reduce((a, p) => (Math.hypot(p.x - first.x, p.z - first.z) > Math.hypot(a.x - first.x, a.z - first.z) ? p : a), first), all = Math.hypot(far.x - first.x, far.z - first.z) > 7 ? [first, far] : [first];
      for (const p of all) { b.can("light", p.x, 2.16, p.z, 0.22, 0.08, "#ffe2a8", 14); lamps.add({ x: p.x, y: 2.1, z: p.z, color: "#ffd48a", size: 0.9, pool: 3, power: 0.55, floor: 0.02 }); }
    }
    b.root.add(lamps.obj);
  }
}

/** Rooms of a house where people live. */
export const HOME: Look[] = [
  { wall: "#efe2c4", low: "#7fa08a", floor: "#c99a66", on: "wood" }, { wall: "#e7b9a2", low: "#a85a4a", floor: "#d9cbb4", on: "tiles" },
  { wall: "#bcd3da", low: "#4f7f96", floor: "#b9834f", on: "wood" }, { wall: "#f0d48a", low: "#b98a3a", floor: "#c5d0cc", on: "tiles" },
  { wall: "#d3c4de", low: "#7a6296", floor: "#cfa070", on: "wood" }, { wall: "#cbdcae", low: "#6f8f4a", floor: "#e0c9a8", on: "tiles" },
];

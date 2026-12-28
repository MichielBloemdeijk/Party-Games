import { el, setText } from "../../../core/client/dom.ts";

type Spot = { x: number; y: number };
interface Box { left: number; right: number; top: number; bottom: number }
interface Pointer { root: HTMLElement; tip: HTMLElement; icon: HTMLElement; word: HTMLElement; key: string; x: number; y: number; to: Spot; how: "over" | "edge" | "feet"; at: number }
/** Everything on the screen that an arrow has to stay away from. */
const PANELS = "#small, #chips, .gh-menu, .gh-board .gh-row:not(.away), .gh-left, .gh-feed .gh-news, .gh-calls .gh-call, .gh-act, .gh-clock, .gh-line, .crest, .stick, #touch .act";
/** How many blocks around your own dwarf stay free, and how many blocks from the place itself an arrow is no use any more. */
const ROOM = 1.6, THERE = 2.3;

/**
 * Arrows to where you have to be, on top of everything else. Each finds the free spot closest to the straight line to its place:
 * never on a panel, a button or your own dwarf. When there is no room at all, a small wedge at your feet points the way.
 */
export class Pointers {
  readonly root = el("div", { id: "pointers" });
  private list: Pointer[] = []; private boxes: Box[] = []; private taken: { k: number; x: number; y: number }[] = [];
  private me: Spot | null = null; private block = 60; private size = 1; private reach = 50; private t = 0; private dt = 0; private looked = -1; private turn = 0;
  constructor() { document.getElementById("hud")!.after(this.root); }

  /** Every frame, before the arrows. `me` is your own dwarf on the screen, and `block` how large a block is there. */
  begin(me: Spot | null, block: number, dt: number, fight = false): void {
    this.me = me; this.block = block; this.t += dt; this.dt = dt; this.turn++;
    const small = Math.min(innerWidth, innerHeight) < 500, unit = Math.max(0.8, Math.min(2, Math.min(innerWidth, innerHeight) / 720));
    this.size = small ? 0.62 : 1; this.reach = 60 * unit * this.size; this.root.classList.toggle("tiny", small);
    // Asking where things are makes the browser do its layout, so not every frame.
    if (this.t - this.looked > 0.16) {
      this.looked = this.t; this.boxes = [];
      for (const e of document.querySelectorAll<HTMLElement>(PANELS)) { const r = e.getBoundingClientRect(); if (r.width > 2 && r.height > 2) this.boxes.push(r); }
      // News comes in at any moment, so its place stays free during the fight.
      const feed = fight && document.querySelector(".gh-feed"); if (feed) { const r = feed.getBoundingClientRect(), wide = (small ? 150 : 215 * unit), high = (small ? 112 : 150 * unit), right = r.left > innerWidth / 2; this.boxes.push({ left: right ? r.right - wide : r.left, right: right ? r.right : r.left + wide, top: r.top, bottom: r.top + high }); }
    }
  }
  private free(k: number, x: number, y: number): boolean {
    const R = this.reach, me = this.me!;
    if (x < R + 2 || y < R + 2 || x > innerWidth - R - 2 || y > innerHeight - R - 2 || Math.hypot(x - me.x, y - me.y) < this.block * ROOM + R * 0.5) return false;
    for (const b of this.boxes) if (x > b.left - R - 3 && x < b.right + R + 3 && y > b.top - R - 3 && y < b.bottom + R + 3) return false;
    for (const o of this.taken) if (o.k !== k && Math.hypot(o.x - x, o.y - y) < R * 2.1) return false;
    return true;
  }
  private place(k: number, p: Pointer, s: Spot): void {
    const me = this.me!, R = this.reach, over = s.y - R - 10;
    if (this.free(k, s.x, over)) { p.how = "over"; p.to.x = s.x; p.to.y = over; return; }
    const a = Math.atan2(s.y - me.y, s.x - me.x); let best = Infinity;
    for (let n = 0; n <= 24; n++) {
      // Straight at it first, and then more and more to the sides.
      const off = (n % 2 ? 1 : -1) * Math.ceil(n / 2) * 7.5, side = Math.abs(off) * 1.5; if (side >= best) break;
      const c = Math.cos(a + off * Math.PI / 180), d = Math.sin(a + off * Math.PI / 180);
      const far = Math.min(c > 0 ? (innerWidth - me.x) / c : c < 0 ? -me.x / c : Infinity, d > 0 ? (innerHeight - me.y) / d : d < 0 ? -me.y / d : Infinity);
      for (let l = far - R; l > this.block * ROOM; l -= 7) if (this.free(k, me.x + c * l, me.y + d * l)) { const cost = side + (far - R - l) / far * 26; if (cost < best) { best = cost; p.how = "edge"; p.to.x = me.x + c * l; p.to.y = me.y + d * l; } break; }
    }
    if (best === Infinity) p.how = "feet";
  }
  /** `s` is where the place itself is on the screen, `big` 0..1 how much it stands large in the middle. */
  point(k: number, s: Spot | null, icon: string, word: string, color: string, big = 0): void {
    let p = this.list[k]; const me = this.me, on = !!s && !!me && Math.hypot(s.x - me.x, s.y - me.y) > this.block * THERE;
    if (!p) { if (!on) return; const tip = el("u"), i = el("i"), w = el("b"); p = this.list[k] = { root: el("div", { className: "arrow" }, tip, i, w), tip, icon: i, word: w, key: "", x: NaN, y: 0, to: { x: 0, y: 0 }, how: "edge", at: -1 }; p.root.hidden = true; this.root.append(p.root); }
    if (p.root.hidden === on) { p.root.hidden = !on; if (!on) { p.x = NaN; p.at = -1; } }
    const old = this.taken.findIndex((o) => o.k === k); if (!on) { if (old >= 0) this.taken.splice(old, 1); return; }
    const key = `${icon.length} ${word} ${color}`;
    if (key !== p.key) { p.key = key; p.icon.innerHTML = icon; setText(p.word, word); p.root.style.setProperty("--c", color); }
    if (this.t - p.at > 0.1) { p.at = this.t; this.place(k, p, s!); }
    else if (p.how === "over") { p.to.x = s!.x; p.to.y = s!.y - this.reach - 10; }
    const a = Math.atan2(s!.y - me!.y, s!.x - me!.x), feet = p.how === "feet";
    if (feet) { p.to.x = me!.x + Math.cos(a) * this.block * 1.05; p.to.y = me!.y + this.block * 0.35 + Math.sin(a) * this.block * 0.8; if (old >= 0) this.taken.splice(old, 1); }
    else if (old >= 0) { this.taken[old].x = p.to.x; this.taken[old].y = p.to.y; } else this.taken.push({ k, x: p.to.x, y: p.to.y });
    const e = Number.isNaN(p.x) ? 1 : 1 - Math.exp(-this.dt * 14); if (Number.isNaN(p.x)) { p.x = p.to.x; p.y = p.to.y; } p.x += (p.to.x - p.x) * e; p.y += (p.to.y - p.y) * e;
    p.root.classList.toggle("feet", feet && big < 0.05);
    const hop = Math.sin(this.t * 6) * 3, turn = p.how === "over" ? Math.PI / 2 : Math.atan2(s!.y - p.y, s!.x - p.x), R = this.reach * (1 + big * 1.1);
    const X = p.x + (Math.max(R, Math.min(innerWidth - R, me!.x + Math.cos(a) * this.block * 2.7)) - p.x) * big + Math.cos(turn) * hop, Y = p.y + (Math.max(R, Math.min(innerHeight - R, me!.y + Math.sin(a) * this.block * 2.7)) - p.y) * big + Math.sin(turn) * hop;
    p.root.style.transform = `translate(${X.toFixed(1)}px, ${Y.toFixed(1)}px) scale(${(this.size * (1 + big * 1.1)).toFixed(3)})`; p.tip.style.transform = `rotate(${turn.toFixed(3)}rad)`;
  }
}

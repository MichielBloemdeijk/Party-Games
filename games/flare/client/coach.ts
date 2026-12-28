import { el } from "../../../core/client/dom.ts";
import { save, saved } from "../../../core/client/session.ts";

/** What the first turn looks like now. Places are systems. */
export interface Lesson { planning: boolean; suns: boolean; round: number; /** A fleet of yours that can still move, or -1. */ fleet: number; selected: number; /** The best place for it to go. */ goal: number; moved: boolean; canBuy: boolean; bought: boolean; chosen: boolean; site: number; hand: boolean; sun: number; left: number }
interface Point { x: number; y: number }

/**
 * Shows somebody new what to do, one thing at a time. It is gone as soon as they did it, and never comes back.
 * The words stand outside your empire, and an arrow goes from there to what they are about.
 */
export class Coach {
  private text_ = el("b"); private hand = el("i"); private arrow = el("u"); private box = el("div", { id: "coach", hidden: true }, this.arrow, this.hand, this.text_);
  private stage = Number(saved("flare-coach")) || 0; private began = false; private text = ""; private until = 0;
  /** Where the words stand now, seen from what they are about. */
  private spot: Point = { x: 0, y: -110 }; private think = 0; private x = 0; private y = 0;
  constructor() { document.body.append(this.box); }
  private keep(n: number): void { this.stage = n; save("flare-coach", String(n)); }
  /** `project` says where a system is on the screen, and `avoid` what the words may not cover. */
  update(l: Lesson, project: (i: number) => Point, avoid: () => Point[]): void {
    let text = "", at: Point | null = null, hot = false, button = false;
    const tap = document.body.classList.contains("touch") ? "Tap" : "Click";
    const push = (q: string) => { const r = document.querySelector(q)?.getBoundingClientRect(); button = true; return r && r.width ? { x: r.left + r.width / 2, y: r.top } : null; };
    if (l.suns && !l.hand && this.stage < 1) {
      if (l.planning) {
        this.began = true;
        if (l.chosen && !l.bought && l.site >= 0) { text = "Put it here"; at = project(l.site); }
        else if (!l.moved && l.selected >= 0 && l.goal >= 0) { text = "Now pick a star"; at = project(l.goal); }
        else if (!l.moved && l.fleet >= 0) { text = `${tap} your fleet`; at = project(l.fleet); }
        else if (!l.bought && l.canBuy) { text = "Buy a new fleet"; at = push("#bar .item.ship1"); }
        else if (l.fleet >= 0 && l.selected < 0) { text = "This one can move too"; at = project(l.fleet); }
        else if (l.fleet < 0) { text = "Now all move at once!"; at = push("#bar .end"); }
      } else if (this.began) this.keep(1);
    } else if (l.suns && l.planning && l.sun >= 0 && this.stage < 2) {
      if (!this.until) this.until = performance.now() + 9000;
      if (performance.now() > this.until || l.moved) this.keep(2);
      else { text = `Bursts in ${l.left} ${l.left === 1 ? "round" : "rounds"}! All inside the line burns`; at = project(l.sun); hot = true; }
    }
    this.box.hidden = !text || !at;
    if (!text || !at) return;
    const fresh = text !== this.text, now = performance.now();
    if (fresh) { this.text = text; this.text_.textContent = text; this.box.className = hot ? "hot" : ""; this.box.style.animation = "none"; void this.box.offsetWidth; this.box.style.animation = ""; }
    const w = this.text_.offsetWidth / 2, h = this.text_.offsetHeight / 2;
    if (button) this.spot = { x: 0, y: Math.min(0, document.getElementById("bar")!.getBoundingClientRect().top - at.y) - h - 52 };
    else if (fresh || now > this.think) { this.think = now + 700; this.spot = this.best(at, w, h, avoid(), fresh); }
    const x = Math.max(w + 8, Math.min(innerWidth - w - 8, at.x + this.spot.x)), y = at.y + this.spot.y;
    if (fresh) { this.x = x; this.y = y; } else { this.x += (x - this.x) * 0.2; this.y += (y - this.y) * 0.2; }
    // The arrow goes from the edge of the box to just before the place.
    const dx = at.x - this.x, dy = at.y - this.y, far = Math.hypot(dx, dy) || 1, edge = Math.min(w / Math.max(0.01, Math.abs(dx / far)), h / Math.max(0.01, Math.abs(dy / far))), gap = button ? 8 : 24, long = Math.max(0, far - edge - gap);
    this.text_.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px) translate(-50%, -50%)`;
    this.arrow.style.transform = `translate(${(this.x + (dx / far) * edge).toFixed(1)}px, ${(this.y + (dy / far) * edge).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`; this.arrow.style.width = `${long.toFixed(0)}px`;
    this.hand.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`; this.hand.hidden = button;
  }
  /** The emptiest place around it. It only goes somewhere else when that is much better. */
  private best(at: Point, w: number, h: number, avoid: readonly Point[], fresh: boolean): Point {
    const bar = document.getElementById("bar")!.getBoundingClientRect(), low = bar.height ? bar.top : innerHeight, apart = avoid.reduce((n, p) => avoid.reduce((m, q) => (p === q ? m : Math.min(m, Math.max(14, Math.hypot(p.x - q.x, p.y - q.y)))), n), 200) * 0.55, score = (s: Point): number => {
      const x = at.x + s.x, y = at.y + s.y, l = Math.hypot(s.x, s.y); let n = l * 0.012;
      if (x < w + 8 || x > innerWidth - w - 8 || y < h + 120 || y > low - h - 8 || x > innerWidth - 180 - w && y < 260) n += 60;
      for (const p of avoid) {
        if (Math.abs(p.x - x) < w + apart && Math.abs(p.y - y) < h + apart * 0.85) n += 6;
        // Neither may the arrow go across another fleet.
        const u = Math.max(0, Math.min(1, ((p.x - at.x) * s.x + (p.y - at.y) * s.y) / (l * l))), away = Math.hypot(p.x - at.x - s.x * u, p.y - at.y - s.y * u);
        if (away < 26 && u > 0.2) n += 2;
      }
      return n;
    };
    let best = this.spot, least = fresh ? 1e9 : score(this.spot) - 4;
    const big = Math.max(1, innerHeight / 700); for (const r of [100 * big, 140 * big, 190 * big, 250 * big, 320 * big]) for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, s = { x: Math.sin(a) * (r + w * 0.55), y: -Math.cos(a) * r }, n = score(s); if (n < least) { least = n; best = s; } }
    return best;
  }
}

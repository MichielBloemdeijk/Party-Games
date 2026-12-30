import "./practice.css";
import { el } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";
import { padOn } from "../../../core/client/pad.ts";
import { save, saved } from "../../../core/client/session.ts";

/** What the first turn looks like now. Places are systems. */
export interface Lesson { /** Before the match, in the small window. */ practice: boolean; got: boolean; /** How somebody wins this match, in a few words. */ win: string; planning: boolean; suns: boolean; round: number; /** A fleet of yours that can still move, or -1. */ fleet: number; selected: number; /** The best place for it to go. */ goal: number; moved: boolean; canBuy: boolean; bought: boolean; chosen: boolean; site: number; /** The best place is a star that nobody has. */ gains: boolean; /** Your only fleet flew to a star that you had already. */ wasted: boolean; hand: boolean; sun: number; left: number }
interface Point { x: number; y: number; /** How bad it is to cover this. */ w?: number }

/** Somebody who learned in practice how a fleet flies. */
const KNOWS = 0.5;

/**
 * Shows somebody new what to do, one thing at a time. It is gone as soon as they did it, and never comes back.
 * The words stand outside your empire, and an arrow goes from there to what they are about.
 */
export class Coach {
  /** When the last words of practice go away. */
  private done = 0;
  private text_ = el("b"); private hand = el("i"); private arrow = el("u"); private box = el("div", { id: "coach", hidden: true }, this.arrow, this.hand, this.text_);
  private stage = Number(saved("flare-coach")) || 0; private began = false; private text = ""; private until = 0;
  /** Where the words stand now, seen from what they are about. */
  private spot: Point = { x: 0, y: -110 }; private think = 0; private x = 0; private y = 0;
  constructor() { document.body.append(this.box); }
  private keep(n: number): void { this.stage = n; save("flare-coach", String(n)); }
  /** While it explains something, nothing else says anything. */
  get speaks(): boolean { return !this.box.hidden; }
  /** `project` says where a system is on the screen, and `avoid` what the words may not cover. */
  update(l: Lesson, project: (i: number) => Point, avoid: () => Point[], fly: (i: number) => void): void {
    let text = "", at: Point | null = null, hot = false, button = false, beside: Point | null = null;
    const tap = padOn() ? "Pick" : document.body.classList.contains("touch") ? "Tap" : "Click";
    const push = (q: string) => { const r = document.querySelector(q)?.getBoundingClientRect(); if (!r?.width) return null; button = true; beside = r.top > this.low + 30 ? { x: r.right, y: r.top + r.height / 2 } : null; return beside ? pointed({ clientX: beside.x, clientY: beside.y }) : pointed({ clientX: r.left + r.width / 2, clientY: r.top }); };
    if (l.practice) {
      if (l.got && l.planning) { this.done ||= performance.now() + 5500; const left = this.done - performance.now(); if (left > 0 && left < 3700) { text = `Yours! ${l.win}`; at = project(l.goal); } }
      else if (!l.got && l.planning) {
        this.done = 0;
        if (l.moved) { text = "Now press Done"; at = push("#bar .end"); }
        else if (l.selected >= 0) { text = "Now this star"; at = project(l.goal); }
        else if (l.fleet >= 0) { text = `${tap} your fleet`; at = project(l.fleet); }
      }
      // Who did it here only has to hear the rest in the match.
      if (l.got && this.stage < KNOWS) this.keep(KNOWS);
    } else if (l.suns && !l.hand && this.stage < 1) {
      if (l.planning) {
        this.began = true;
        if (l.chosen && !l.bought && l.site >= 0) { text = l.gains ? "Put it on a free star: +1" : "Put it here"; at = project(l.site); }
        else if (l.wasted && !l.bought && !l.chosen) { text = "That star was yours already. Go back"; at = push("#bar .undo"); }
        else if (!l.moved && l.selected >= 0 && l.goal >= 0 && this.stage < KNOWS) { text = l.gains ? "Take a free star: +1" : "Now pick a star"; at = project(l.goal); }
        else if (!l.moved && l.fleet >= 0 && this.stage < KNOWS) { text = `${tap} your fleet`; at = project(l.fleet); }
        else if (!l.bought && l.canBuy) { text = "Buy a new fleet"; at = push("#bar .item.ship1"); }
        else if (l.fleet >= 0 && l.selected < 0) { text = "This one can move too"; at = project(l.fleet); }
        else if (l.fleet < 0) { text = "Now all move at once!"; at = push("#bar .end"); }
      } else if (this.began) this.keep(1);
    } else if (l.suns && l.planning && l.sun >= 0 && this.stage < 2) {
      // A sun that you cannot see: the camera goes there first, and comes back.
      if (!this.until) { this.until = performance.now() + 7000; const q = project(l.sun); if (q.x < 90 || q.x > innerWidth - 90 || q.y < 130 || q.y > innerHeight - 190) { this.until = performance.now() + 3200; fly(l.sun); } }
      if (performance.now() > this.until || l.moved) this.keep(2);
      else { text = `Bursts in ${l.left} ${l.left === 1 ? "round" : "rounds"}! Leave this star. Shield nearby stars.`; at = project(l.sun); hot = true; }
    }
    this.box.hidden = !text || !at;
    if (!text || !at) return;
    const fresh = text !== this.text, now = performance.now();
    if (fresh) { this.text = text; this.text_.textContent = text; this.box.className = hot ? "hot" : ""; this.box.style.animation = "none"; void this.box.offsetWidth; this.box.style.animation = ""; }
    const w = this.text_.offsetWidth / 2, h = this.text_.offsetHeight / 2;
    // On an upright phone the wallet is above the shop, so there the words stand beside the button.
    if (beside) this.spot = { x: w + 34, y: 0 };
    else if (button) this.spot = { x: 0, y: Math.min(0, this.low - at.y) - h - 52 };
    else if (fresh || now > this.think) { this.think = now + 700; this.spot = this.best(at, w, h, hot ? [...avoid(), { x: at.x, y: at.y - 58, w: 5 }] : avoid(), fresh); }
    const x = Math.max(w + 8, Math.min(innerWidth - w - 8, at.x + this.spot.x)), y = at.y + this.spot.y;
    if (fresh) { this.x = x; this.y = y; } else { this.x += (x - this.x) * 0.2; this.y += (y - this.y) * 0.2; }
    // The arrow goes from the edge of the box to just before the place.
    const dx = at.x - this.x, dy = at.y - this.y, far = Math.hypot(dx, dy) || 1, edge = Math.min(w / Math.max(0.01, Math.abs(dx / far)), h / Math.max(0.01, Math.abs(dy / far))), gap = button ? 8 : 24, long = Math.max(0, far - edge - gap);
    this.text_.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px) translate(-50%, -50%)`;
    this.arrow.style.transform = `translate(${(this.x + (dx / far) * edge).toFixed(1)}px, ${(this.y + (dy / far) * edge).toFixed(1)}px) rotate(${Math.atan2(dy, dx).toFixed(3)}rad)`; this.arrow.style.width = `${long.toFixed(0)}px`;
    this.hand.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px)`; this.hand.hidden = button;
  }
  /** Where the buttons begin. */
  private get low(): number { const r = document.getElementById("bar")!.getBoundingClientRect(); return r.height ? pointed({ clientX: 0, clientY: r.top }).y : innerHeight; }
  /** The best place close to it: never over a fleet or a Capital, and if it can be not over your own stars either. */
  private best(at: Point, w: number, h: number, avoid: readonly Point[], fresh: boolean): Point {
    const { low } = this, score = (s: Point): number => {
      const x = at.x + s.x, y = at.y + s.y, l = Math.hypot(s.x, s.y); let n = Math.max(0, l - h) * 0.02;
      if (x < w + 8 || x > innerWidth - w - 8 || y < h + 105 || y > low - h - 8 || x > innerWidth - 180 - w && y < 260) n += 60;
      for (const p of avoid) {
        const k = p.w ?? 1, near = Math.max(0, Math.abs(p.x - x) - w - 12 * k, Math.abs(p.y - y) - h - 12 * k); if (near < 16) n += (1 - near / 16) * 3 * k;
        // Neither may the arrow go across another fleet.
        const u = Math.max(0, Math.min(1, ((p.x - at.x) * s.x + (p.y - at.y) * s.y) / (l * l))), away = Math.hypot(p.x - at.x - s.x * u, p.y - at.y - s.y * u);
        if (away < 26 && u > 0.2) n += k;
      }
      return n;
    };
    let best = this.spot, least = fresh ? 1e9 : score(this.spot) - 3;
    // How far the edge of the words is from what they are about.
    for (const gap of [46, 62, 80, 100]) for (let k = 0; k < 16; k++) { const a = (k * Math.PI) / 8, sx = Math.sin(a), cy = -Math.cos(a), edge = Math.min(w / Math.max(0.01, Math.abs(sx)), h / Math.max(0.01, Math.abs(cy))) + gap, s = { x: sx * edge, y: cy * edge }, n = score(s); if (n < least) { least = n; best = s; } }
    return best;
  }
}

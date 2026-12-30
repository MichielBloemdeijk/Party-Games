import { pushed } from "./pad.ts";

/**
 * How a controller goes through a window: to the nearest button on a side, over a slider, and through everything that is longer than the screen.
 * The right stick always scrolls. The left stick and the arrows do it where there is nothing to choose on that side, or only far away.
 * steer.ts and pad-pointer.ts call this for whatever window is on top, so a new window has it by itself.
 */
export type Way = "up" | "down" | "left" | "right";
type Side = "x" | "y";
/** Everything that somebody can choose. */
export const OK = "button:not(:disabled), a[href], input, select, summary, [tabindex]:not([tabindex='-1'])";
export const shown = (e: Element): boolean => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).pointerEvents !== "none"; };
const sideOf = (way: Way): Side => (way === "left" || way === "right" ? "x" : "y"), ahead = (way: Way): 1 | -1 => (way === "down" || way === "right" ? 1 : -1);
/** The arrows of a controller scroll as fast as a stick that is pushed this far. */
export const ARROW = 0.75;

/** The nearest one on that side of `now`. */
export function nearest(way: Way, now: Element, all: Iterable<HTMLElement>): HTMLElement | null {
  const a = now.getBoundingClientRect(), x = a.left + a.width / 2, y = a.top + a.height / 2; let best: HTMLElement | null = null, least = 1e9;
  for (const e of all) {
    if (e === now) continue;
    const b = e.getBoundingClientRect(), dx = b.left + b.width / 2 - x, dy = b.top + b.height / 2 - y, [on, off] = way === "left" ? [-dx, dy] : way === "right" ? [dx, dy] : way === "up" ? [-dy, dx] : [dy, dx];
    if (on < 6) continue;
    // Sideways it has to be on the same height, or the eye does not follow.
    const over = way === "left" || way === "right" ? Math.max(0, Math.max(a.top, b.top) - Math.min(a.bottom, b.bottom)) : Math.max(0, Math.max(a.left, b.left) - Math.min(a.right, b.right)), far = on + Math.abs(off) * 0.6 + over * 4;
    if (far < least) { least = far; best = e; }
  }
  return best;
}

/** On a slider left and right change it, as the arrow keys do. A twentieth at a time, or it takes for ever. With fewer than 45 places it goes through all of them. */
export function slide(bar: Element | null, way: Way): boolean {
  if (!bar || sideOf(way) === "y") return false;
  // One that a page drew itself listens to the keys.
  if (bar.role === "slider") { const key = way === "right" ? "ArrowRight" : "ArrowLeft"; bar.dispatchEvent(new KeyboardEvent("keydown", { key, code: key, cancelable: true })); return true; }
  if (!(bar instanceof HTMLInputElement) || bar.type !== "range" || bar.disabled) return false;
  const low = Number(bar.min || 0), high = Number(bar.max || 100), step = Number(bar.step) || 0, one = step && (high - low) / step < 45 ? step : Math.max(step, (high - low) / 20);
  bar.value = String(Number(bar.value) + ahead(way) * one);
  for (const type of ["input", "change"]) bar.dispatchEvent(new Event(type, { bubbles: true }));
  return true;
}

/** It is longer than what you see of it, and people may push it. */
function scrolls(e: Element, side: Side): boolean {
  if (side === "y" ? e.scrollHeight <= e.clientHeight + 4 : e.scrollWidth <= e.clientWidth + 4) return false;
  const s = getComputedStyle(e); return /auto|scroll/.test(side === "y" ? s.overflowY : s.overflowX) && shown(e);
}
const around = (e: Element | null, root: Element, side: Side): HTMLElement | null => { for (; e && root.contains(e); e = e.parentElement) if (e instanceof HTMLElement && scrolls(e, side)) return e; return null; };
/** What a stick pushes: the part with the chosen button in it, or else the largest. A menu of buttons gives way to what is next to it, because the buttons themselves already go through that. */
export function part(root: HTMLElement, now: Element | null, side: Side): HTMLElement | null {
  const own = now && root.contains(now) ? around(now, root, side) : null;
  if (own && !own.matches("nav")) return own;
  let best: HTMLElement | null = null, most = 0;
  for (const e of [root, ...root.querySelectorAll<HTMLElement>("*")]) {
    if (e === own || (side === "y" ? e.scrollHeight <= e.clientHeight + 4 : e.scrollWidth <= e.clientWidth + 4)) continue;
    const size = e.clientWidth * e.clientHeight; if (size > most && scrolls(e, side)) { most = size; best = e; }
  }
  return best ?? own;
}
/** There is more on that side. */
const more = (e: HTMLElement, way: Way, than = 1): boolean => (way === "up" ? e.scrollTop : way === "left" ? e.scrollLeft : way === "down" ? e.scrollHeight - e.clientHeight - e.scrollTop : e.scrollWidth - e.clientWidth - e.scrollLeft) > than;
/** Where it is along that side, as what is before and after it. */
const span = (e: Element, side: Side): [number, number] => { const b = e.getBoundingClientRect(); return side === "y" ? [b.top, b.bottom] : [b.left, b.right]; };

export class PadScroll {
  /** The button that was chosen when a stick moved the page under it. It can be out of sight now. */
  private left: Element | null = null;
  private roll: { box: HTMLElement; way: Way; until: number } | null = null;
  /** What the right stick pushes, found once in a while because looking for it takes time. */
  private held: Record<Side, HTMLElement | null> = { x: null, y: null }; private looked = 0; private from: Element | null = null;
  /** Less than a whole pixel waits here, or a small push would do nothing on a fast screen. */
  private rest: Record<Side, number> = { x: 0, y: 0 };

  /** `much` goes from -1 to 1, and `dt` is in seconds, so it goes as fast on every screen. */
  private push(box: HTMLElement, side: Side, much: number, dt: number): void {
    const size = side === "y" ? box.clientHeight : box.clientWidth;
    this.rest[side] += Math.sign(much) * Math.abs(much) ** 1.5 * (500 + size * 1.5) * dt;
    const whole = Math.trunc(this.rest[side]); if (!whole) return;
    this.rest[side] -= whole; box.scrollBy({ [side === "y" ? "top" : "left"]: whole, behavior: "instant" });
  }
  /** The right stick, every frame. */
  look(root: HTMLElement, stick: { x: number; y: number } | null, now: Element | null, time: number, dt: number): void {
    if (!stick) { this.looked = 0; if (!this.roll) this.rest = { x: 0, y: 0 }; return; }
    if (time - this.looked > 400 || this.from !== now || !root.contains(this.held.y ?? this.held.x)) { this.looked = time; this.from = now; this.held = { x: part(root, now, "x"), y: part(root, now, "y") }; }
    // Nobody pushes a stick quite straight.
    const across = Math.abs(stick.x) > Math.abs(stick.y);
    for (const side of ["x", "y"] as const) { const box = this.held[side]; if (box && (across === (side === "x") || Math.abs(stick[side]) > 0.5)) { this.push(box, side, stick[side], dt); this.left = now; } }
  }
  /** One press of the left stick or the arrows. Gives what is chosen next, or null when it scrolls or there is nothing on that side. */
  step(root: HTMLElement, way: Way, now: HTMLElement, all: HTMLElement[], time: number, find: (from: HTMLElement) => HTMLElement | null = (from) => nearest(way, from, all)): HTMLElement | null {
    const side = sideOf(way), on = ahead(way), own = around(now, root, side), box = own && (own !== now || more(own, way)) ? own : part(root, now, side); let to = find(now);
    this.roll = null;
    if (!box) return this.go(to);
    const [low, high] = span(box, side), size = high - low, seen = (e: Element) => { const [a, b] = span(e, side), m = (a + b) / 2; return m > low && m < high; };
    const inside = box !== now && box.contains(now), lost = inside && this.left === now && !seen(now);
    if (lost) {
      // It goes on with what somebody sees now, and not with what they left behind.
      const [a] = span(now, side), here = all.filter((e) => e !== now && box.contains(e) && seen(e)).sort((p, q) => Math.abs(span(p, side)[0] - a) - Math.abs(span(q, side)[0] - a))[0];
      if (here) return this.go(here);
      if ((a < low ? -1 : 1) === on) to = now;
    }
    // From the chosen button, or from the edge of what you see.
    if (more(box, way) && (!to || (to !== box && box.contains(to)))) {
      const [a, b] = to ? span(to, side) : [0, 0], [c, d] = inside && !lost ? span(now, side) : [low, high], far = !to ? 1e9 : on > 0 ? a - (inside && !lost ? d : high) : (inside && !lost ? c : low) - b;
      if (far > size * 0.6) { this.roll = { box, way, until: time + 160 }; this.left = now; return null; }
    }
    // First everything in here, and only then to what is around it.
    else if (inside && to && !box.contains(to) && more(box, way, 24)) { this.roll = { box, way, until: time + 160 }; this.left = now; return null; }
    return this.go(to);
  }
  private go(to: HTMLElement | null): HTMLElement | null { if (to) this.left = null; return to; }
  /** Goes on scrolling while somebody holds that way. `much` is how far the stick is pushed. */
  hold(way: Way | null, much: number, time: number, dt: number): void {
    const r = this.roll; if (!r) return;
    if (way !== r.way && time > r.until) { this.roll = null; return; }
    this.push(r.box, sideOf(r.way), ahead(r.way) * (way === r.way ? much : ARROW), dt);
  }
  stop(): void { this.roll = null; this.left = null; this.looked = 0; this.rest = { x: 0, y: 0 }; }
}
/** How far the left stick goes that way, or what the arrows count for. */
export const muchOf = (way: Way | null, x: number, y: number): number => { const s = way && pushed(x, y), v = !s ? 0 : sideOf(way!) === "x" ? s.x : s.y; return Math.abs(v) > 0.3 ? Math.abs(v) : ARROW; };

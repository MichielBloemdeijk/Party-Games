import { el } from "./dom.ts";
import { frame } from "./frame.ts";
import { ARROW, muchOf, OK, PadScroll, shown, slide, type Way } from "./pad-scroll.ts";
import { aimStick, findPad, menuButtons, padOn, stick } from "./pad.ts";

/**
 * A controller in a game that you play by pointing: a map with things to choose on it, and buttons around that.
 *
 * The left stick moves a ring over the screen. It slows down near something that you can choose, and lands on it when you let go.
 * The right stick moves the map, and so does the ring at the edge of the screen. The arrows go through the buttons, and the left stick goes back to the map.
 * The game hears the clicks of a mouse on its canvas, so it has no other rules for a controller. It puts these keys in its padKeys():
 * "MouseLeft" chooses, "MouseRight" goes back, and "Minus" and "Equal" zoom for as long as somebody holds them.
 */
export interface Spot { id: string | number; x: number; y: number; /** From how many pixels away it draws the ring. */ pull?: number }
export interface Pointing {
  canvas: HTMLCanvasElement;
  /** Somebody can use the map or the buttons around it now. Not while the menu or another game is over it. */
  on(): boolean;
  /** There is something to do on the map itself. */
  map(): boolean;
  /** Everything on the map that somebody can choose, where it is in the window. */
  spots(): Spot[];
  drag(x0: number, y0: number, x1: number, y1: number): void;
  zoom(by: number, x: number, y: number): void;
  /** Where the buttons around the map are. */
  hud: string;
  /** A window of the game that is open over the map. Until it closes only its buttons count. */
  window?(): HTMLElement | null;
  /** The left stick steers something now, like a ship. Only the arrows still go through the buttons, and the rest of the controller is for the game. */
  busy?(): boolean;
  /** Closes or lets go of one thing. */
  back(): void;
  /** A button was pressed that needs a place on the map now. */
  aiming(): boolean;
}
/** The buttons that every game with a ring has, for its padKeys(). Yes and back are where they are in the menu, so ask again on "pad-on". */
export function pointKeys(): [what: string, key: string, button: number][] {
  const pad = findPad(), [ok, back] = pad ? menuButtons(pad) : [0, 1];
  return [["Choose", "MouseLeft", ok], ["Back", "MouseRight", back], ["Zoom out", "Minus", 6], ["Zoom in", "Equal", 7]];
}
const WAYS: Record<string, Way> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };
const EDGE = 22;
const middle = (r: DOMRect) => ({ x: r.left + r.width / 2, y: r.top + r.height / 2 });

export class PadPointer {
  /** Where the ring is in the window, and on what. */
  x = -1; y = -1; held: Spot["id"] | null = null;
  /** The button that is chosen, or null on the map. */
  chosen: HTMLElement | null = null;
  /** The arrows chose that button, so the ring waits. */
  private arrows = false;
  private at = { x: 0, y: 0 }; private way: Way | null = null; private again = 0; private zooming = 0; private last = performance.now();
  private inside: HTMLElement | null = null; private since = 0; private told = { x: -1, y: -1 }; private over = false;
  private readonly ring = el("div", { id: "pad-ring", hidden: true }, el("i"));
  private readonly n: Pointing;

  constructor(n: Pointing) {
    this.n = n;
    const style = el("style"); style.textContent = `
      #pad-ring { position: fixed; left: 0; top: 0; z-index: 60; pointer-events: none; }
      #pad-ring i { position: absolute; left: -17px; top: -17px; width: 34px; height: 34px; box-sizing: border-box; border: 4px solid #fff; border-radius: 50%; box-shadow: 0 0 0 3px #0b1030, inset 0 0 0 3px #0b1030; transition: scale .12s; }
      #pad-ring i::after { content: ""; position: absolute; inset: 0; margin: auto; width: 6px; height: 6px; border-radius: 50%; background: #fff; box-shadow: 0 0 0 2px #0b1030; }
      #pad-ring.on i { scale: 1.35; border-color: #ffd23f; } #pad-ring.on i::after { opacity: 0; } #pad-ring.button i { scale: .55; }
      body.pad canvas { cursor: none !important; }`;
    document.head.append(style); document.body.append(this.ring);
    addEventListener("keydown", (e) => this.key(e, true), true);
    addEventListener("keyup", (e) => this.key(e, false), true);
    const loop = (now: number) => { requestAnimationFrame(loop); const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now; this.frame(now, dt); };
    requestAnimationFrame(loop);
  }

  /** Puts the ring on something, for example on the fleet that a button chose. */
  to(id: Spot["id"]): void { this.map(); this.held = id; const s = this.n.spots().find((o) => o.id === id); if (s) { this.x = s.x; this.y = s.y; } }
  /** Back from the buttons to the map. */
  map(): void { this.arrows = false; this.pick(null); }

  // ---------------------------------------------------------------- the buttons of the controller

  private key(e: KeyboardEvent, down: boolean): void {
    // These come from pad.ts. Keys that somebody really presses go to the game as always.
    if (e.isTrusted || !padOn() || (e.target as Element).role === "slider") return;
    if (!down) { if (WAYS[e.code] === this.way) this.way = null; if (e.code === "Minus" || e.code === "Equal") this.zooming = 0; return; }
    if (!this.n.on()) return;
    const way = WAYS[e.code], busy = !!this.n.busy?.() && !this.root();
    if (busy && !way && e.code !== "MouseRight" && !(e.code === "MouseLeft" && this.chosen)) return;
    if (way) { this.way = way; this.again = performance.now() + 380; this.move(way); }
    else if (e.code === "MouseLeft") this.choose();
    else if (e.code === "MouseRight") { if (!this.root() && this.arrows) { this.map(); if (!this.n.aiming()) return e.stopImmediatePropagation(); } this.n.back(); }
    else if (e.code === "Minus" || e.code === "Equal") this.zooming = e.code === "Minus" ? 1 : -1;
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
  }
  private choose(): void {
    // A window that comes by itself does not get the press that was meant for the map.
    if (this.root() && performance.now() - this.since < 350) return;
    if (this.chosen) { this.chosen.click?.(); if (!this.root() && this.n.aiming()) this.map(); return; }
    if (this.root() || !this.n.map() || this.arrows) return;
    this.tell("pointermove"); this.tell("pointerdown"); this.tell("pointerup");
  }
  private tell(type: string): void {
    const at = { clientX: this.x + (frame.on ? frame.x : 0), clientY: this.y + (frame.on ? frame.y : 0) };
    this.n.canvas.dispatchEvent(new PointerEvent(type, { ...at, pointerId: 77, pointerType: "mouse", isPrimary: true, bubbles: type !== "pointerleave", cancelable: true, button: type === "pointermove" ? -1 : 0, buttons: type === "pointerdown" ? 1 : 0 }));
  }

  // ---------------------------------------------------------------- the buttons on the screen

  private root(): HTMLElement | null { return this.n.window?.() ?? null; }
  private all(): HTMLElement[] {
    const root = this.root(), from = root ? [root] : [...document.querySelectorAll<HTMLElement>(this.n.hud)];
    return [...new Set(from.flatMap((r) => [...r.querySelectorAll<HTMLElement>(OK)]))].filter(shown);
  }
  private pick(e: HTMLElement | null): void {
    if (this.chosen && this.chosen !== e && document.activeElement === this.chosen) this.chosen.blur();
    this.chosen = e; if (!e) return;
    document.body.classList.add("steered"); this.at = middle(e.getBoundingClientRect());
    if (document.activeElement !== e) e.focus({ preventScroll: true });
  }
  /** To the nearest button on that side: from the chosen one, or from the ring. */
  private move(way: Way): void {
    if (this.root() && slide(this.chosen, way)) return;
    const all = this.all(), root = this.root(), find = (): HTMLElement | null => this.near(way, all), best = root ? this.scroll.step(root, way, this.chosen ?? root, all, performance.now(), find) : find();
    if (!best) return;
    this.arrows = true; this.pick(best);
    best.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  private near(way: Way, all: HTMLElement[]): HTMLElement | null {
    const now = this.chosen, r = now?.getBoundingClientRect() ?? new DOMRect(this.x + (frame.on ? frame.x : 0), this.y + (frame.on ? frame.y : 0), 0, 0), a = middle(r), flat = way === "left" || way === "right"; let best: HTMLElement | null = null, least = 1e9;
    for (const e of all) {
      if (e === now) continue;
      const b = e.getBoundingClientRect(), c = middle(b), dx = c.x - a.x, dy = c.y - a.y, on = way === "left" ? -dx : way === "right" ? dx : way === "up" ? -dy : dy, off = Math.abs(flat ? dy : dx);
      if (on < 6) continue;
      const gap = Math.max(0, flat ? Math.max(r.top, b.top) - Math.min(r.bottom, b.bottom) : Math.max(r.left, b.left) - Math.min(r.right, b.right)), far = on + off * 0.6 + gap * (now ? 4 : 1);
      if (far < least) { least = far; best = e; }
    }
    // The first press always chooses something, also when nothing is on that side.
    return best ?? (now ? null : all[0] ?? null);
  }
  /** The game builds its buttons again all the time. Whoever was on one stays on the one that is there now. */
  private keep(): void {
    const old = this.chosen, root = this.root();
    if (old?.isConnected && !(old as HTMLButtonElement).disabled && shown(old) && (!root || root.contains(old))) { this.at = middle(old.getBoundingClientRect()); if (document.activeElement !== old) old.focus({ preventScroll: true }); return; }
    const all = this.all(), label = old?.ariaLabel || old?.textContent; let best: HTMLElement | null = null, least = root ? 1e9 : 150;
    if (old) for (const e of all) { const c = middle(e.getBoundingClientRect()), d = Math.hypot(c.x - this.at.x, c.y - this.at.y) - ((e.ariaLabel || e.textContent) === label ? 120 : 0); if (d < least) { least = d; best = e; } }
    if (!best && root) best = all.find((e) => !e.matches("input")) ?? null;
    if (best) this.arrows = true; else this.arrows = false;
    this.pick(best);
  }

  // ---------------------------------------------------------------- every frame

  private frame(now: number, dt: number): void {
    const { n } = this, on = padOn() && n.on(), root = on ? this.root() : null;
    if (root !== this.inside) { this.inside = root; this.since = now; if (root && !root.contains(this.chosen)) this.chosen = null; else if (!root) this.map(); }
    if (!on) { if (this.over) this.leave(); this.ring.hidden = true; this.way = null; this.zooming = 0; this.chosen = null; this.arrows = false; return; }
    const s = stick(), a = aimStick();
    if (root) {
      this.leave(); this.ring.hidden = true; this.keep();
      // In a window the stick does the same as the arrows, and the other one scrolls.
      const way: Way | null = !s || Math.hypot(s.x, s.y) < 0.5 ? null : Math.abs(s.x) > Math.abs(s.y) ? (s.x < 0 ? "left" : "right") : s.y < 0 ? "up" : "down";
      if (way && way !== this.tilt) { this.move(way); this.again = now + 380; }
      this.tilt = way;
      this.scroll.look(root, a, this.chosen, now, dt);
    } else { this.tilt = null; this.scroll.stop(); }
    const held = this.way ?? this.tilt;
    if (held && now > this.again) { this.move(held); this.again = now + 130; }
    if (root) { this.scroll.hold(held, this.way ? ARROW : muchOf(held, s?.x ?? 0, s?.y ?? 0), now, dt); return; }

    if (n.busy?.()) { this.leave(); this.ring.hidden = true; if (this.arrows) this.keep(); return; }

    const W = innerWidth, H = innerHeight, fast = Math.min(W, H) * 1.05;
    if (this.x < 0) { this.x = W / 2; this.y = H / 2; }
    const pan = (x: number, y: number) => n.drag(W / 2, H / 2, W / 2 - x, H / 2 - y);
    if (a) pan(a.x * fast * dt, a.y * fast * dt);
    if (this.zooming) n.zoom(Math.exp(this.zooming * 1.5 * dt), this.x, this.y);
    if (s && this.arrows) this.map();
    if (this.arrows) { this.keep(); if (this.arrows) { this.leave(); this.ring.hidden = true; return; } }
    if (!n.map() && !s) { this.leave(); this.ring.hidden = true; if (this.chosen) this.pick(null); return; }

    const spots = n.map() ? n.spots() : [], far = (o: Spot) => Math.hypot(o.x - this.x, o.y - this.y) / (o.pull ?? 34);
    let near: Spot | null = null, best = 1; for (const o of spots) { const d = far(o); if (d < best) { best = d; near = o; } }
    if (s) {
      // Soft in the middle of the stick, and slower where there is something to choose.
      const m = Math.hypot(s.x, s.y), go = (fast * m ** 0.7 * (near && best < 0.6 && m < 0.95 ? 0.5 : 1)) * dt, x = this.x + s.x * go, y = this.y + s.y * go;
      this.x = Math.max(EDGE, Math.min(W - EDGE, x)); this.y = Math.max(EDGE, Math.min(H - EDGE, y)); this.held = near?.id ?? null;
      if (x !== this.x || y !== this.y) pan(x - this.x, y - this.y);
    } else if (!a) {
      // It stays on what it is on, also when the camera moves.
      const o = spots.find((q) => q.id === this.held) ?? near, k = 1 - Math.exp(-dt * 16);
      this.held = o?.id ?? null;
      if (o) { this.x += (o.x - this.x) * k; this.y += (o.y - this.y) * k; }
      this.x = Math.max(EDGE, Math.min(W - EDGE, this.x)); this.y = Math.max(EDGE, Math.min(H - EDGE, this.y));
    } else this.held = near?.id ?? null;
    const under = document.elementFromPoint(this.x + (frame.on ? frame.x : 0), this.y + (frame.on ? frame.y : 0))?.closest<HTMLElement>(OK) ?? null;
    this.pick(under && under.closest(n.hud) && shown(under) ? under : null);
    this.ring.hidden = false; this.ring.className = this.chosen ? "button" : this.held !== null ? "on" : "";
    this.ring.style.transform = `translate(${this.x.toFixed(1)}px, ${this.y.toFixed(1)}px)`;
    if (this.chosen) this.leave();
    else if (!this.over || Math.hypot(this.x - this.told.x, this.y - this.told.y) > 0.5) { this.over = true; this.told = { x: this.x, y: this.y }; this.tell("pointermove"); }
  }
  private tilt: Way | null = null; private scroll = new PadScroll();
  /** The map no longer has something under the ring. */
  private leave(): void { if (this.over) { this.over = false; this.tell("pointerleave"); } }
}

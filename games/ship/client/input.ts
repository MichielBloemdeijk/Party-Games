import { el } from "../../../core/client/dom.ts";
import { buzz } from "../../../core/client/feel.ts";
import { stick } from "../../../core/client/pad.ts";

/** Keyboard, mouse and touch. While you walk the mouse is caught and turns you. While you build it is free, and dragging turns you. */
const BINDS: Record<string, string> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right", Space: "jump",
};
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("textarea, select") || t.matches("input:not([type=range]):not([type=checkbox]):not([type=color])"));

/** Which way you look. Shared by mouse and touch. */
export class Looker {
  yaw = Math.PI / 2;
  pitch = 0;
  sensitivity = 1;
  turn(dx: number, dy: number, speed = 0.0022): void {
    const k = speed * this.sensitivity;
    this.yaw = Math.atan2(Math.sin(this.yaw + dx * k), Math.cos(this.yaw + dx * k));
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * k));
  }
}
/** What wants the pointer while you build. Places are in pixels. */
export interface Hands {
  /** Is the pointer free, so that you can point at things? */
  readonly free: boolean;
  /** Looking around turns the ship instead of you, and there is nothing to walk on. */
  readonly round: boolean;
  /** Returns true to keep this finger for itself, to drag something. */
  grab(x: number, y: number): boolean;
  drag(x: number, y: number): void;
  /** A finger that stays where it is. Returns true to take what is there. */
  pick(x: number, y: number): boolean;
  /** Two fingers: how much further apart, and how far round. Returns false when there is nothing to turn. */
  squeeze(k: number, turn: number): boolean;
  drop(): void;
  tap(x: number, y: number): void;
  hover(x: number, y: number): void;
  /** Turns whatever is looked at. */
  turn(dx: number, dy: number, speed: number): void;
  /** Closer is less than 1. */
  zoom(k: number): void;
  wheel(d: number, shift: boolean): void;
}
/** How far a finger may move before it is no tap any more. */
const STILL = 9, QUICK = 400;

export class Controls {
  onKey: (code: string) => void = () => {};
  onLock: (on: boolean) => void = () => {};
  /** Pressing the mouse button while it is caught. */
  onUse: (button: number) => void = () => {};
  /** The cross and the lowest button of a controller may do something else than walk and jump. Returns true when they did. */
  onPad: (code: string) => boolean = () => false;
  private held = new Set<string>();
  private tapped = new Set<string>();
  private canvas: HTMLElement;
  private asked = -1e9;
  private press: { x: number; y: number; at: number; kept: boolean; moved: boolean } | null = null;

  constructor(canvas: HTMLElement, look: Looker, hands: Hands) {
    this.canvas = canvas;
    addEventListener("keydown", (e) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = BINDS[e.code];
      if (/^(Arrow|Space)/.test(e.code) && !e.repeat && this.onPad(e.code)) { e.preventDefault(); return; }
      if (a) { e.preventDefault(); if (!e.repeat) { this.held.add(a); this.tapped.add(a); } } else if (!e.repeat || /Bracket|Minus|Equal/.test(e.code)) { if (e.code === "Tab") e.preventDefault(); this.onKey(e.code); }
    });
    addEventListener("keyup", (e) => this.held.delete(BINDS[e.code]));
    addEventListener("blur", () => { this.held.clear(); this.tapped.clear(); });
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      (document.activeElement as HTMLElement | null)?.blur();
      e.preventDefault();
      if (hands.free) { canvas.setPointerCapture(e.pointerId); this.press = { x: e.clientX, y: e.clientY, at: performance.now(), moved: false, kept: e.button === 0 && hands.grab(e.clientX, e.clientY) }; return; }
      if (!this.locked) this.lock(); else this.onUse(e.button);
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "touch") return;
      if (this.locked) { if (Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) look.turn(e.movementX, e.movementY); return; }
      if (!hands.free) return;
      const p = this.press;
      if (!p) { if (e.target === canvas) hands.hover(e.clientX, e.clientY); return; }
      if (Math.hypot(e.clientX - p.x, e.clientY - p.y) > STILL / 2) p.moved = true;
      if (!p.moved) return;
      if (p.kept) hands.drag(e.clientX, e.clientY); else hands.turn(e.movementX, e.movementY, 0.005);
    });
    addEventListener("pointerup", (e) => {
      const p = this.press;
      if (!p || e.pointerType === "touch") return;
      this.press = null;
      if (p.kept) hands.drop();
      if (!p.moved && e.button === 0) hands.tap(e.clientX, e.clientY);
    });
    addEventListener("wheel", (e) => { if (hands.free && e.target === canvas) hands.wheel(Math.sign(e.deltaY || e.deltaX), e.shiftKey); }, { passive: true });
    addEventListener("contextmenu", (e) => { if (e.target === canvas) e.preventDefault(); });
    document.addEventListener("pointerlockchange", () => { if (!this.locked) { this.held.clear(); this.tapped.clear(); } this.onLock(this.locked); });
  }
  get locked(): boolean { return document.pointerLockElement === this.canvas; }
  /** Only works during a click or key press. */
  lock(): void {
    // One click can ask twice. The second time would let go of the mouse for a moment, as if somebody pressed Escape.
    if (this.locked || performance.now() - this.asked < 400) return;
    this.asked = performance.now();
    // Browsers refuse for a second after Escape. The player can then simply click again.
    try { (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not supported */ }
  }
  unlock(): void { if (this.locked) document.exitPointerLock(); }
  /** Forward and right, each -1..1. */
  axis(): { f: number; r: number } {
    const pad = stick(); if (pad) return { f: -pad.y, r: pad.x };
    const h = (k: string) => (this.down(k) ? 1 : 0), f = h("up") - h("down"), r = h("right") - h("left"), d = Math.hypot(f, r) || 1;
    return { f: f / d, r: r / d };
  }
  down(a: string): boolean { return this.held.has(a) || this.tapped.has(a); }
  used(): void { this.tapped.clear(); }
}

const REACH = 56, NAMES = { jump: "Jump", use: "Use", throw: "Throw" } as const;
type Action = keyof typeof NAMES;
/** The left thumb walks, and dragging on the rest of the screen looks around. A short tap points at something. */
export class Touch {
  active = false;
  onAct: (a: "use" | "throw") => void = () => {};
  /** A short tap while you walk around. */
  onTap: (x: number, y: number) => void = () => {};
  private root = document.getElementById("touch")!;
  private base = el("div", { className: "stick left" }, el("i"));
  private buttons = {} as Record<Action, HTMLElement>;
  private move: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private fingers = new Map<number, { x: number; y: number; ox: number; oy: number; at: number; kept: boolean; moved: boolean }>();
  private held = new Map<number, Action>();
  private tapped = new Set<string>();
  private onChange: (on: boolean) => void;
  /** This device is made for fingers. A stray mouse event changes nothing here, only a real keyboard does. */
  private phone = matchMedia("(pointer: coarse)").matches;

  constructor(look: Looker, hands: Hands, onChange: (on: boolean) => void) {
    this.onChange = onChange;
    this.root.append(this.base);
    for (const k of Object.keys(NAMES) as Action[]) {
      const b = (this.buttons[k] = el("div", { className: `act ${k}` }, el("span", {}, NAMES[k])));
      this.root.append(b);
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        this.by(e.pointerType);
        this.tapped.add(k);
        if (k !== "jump") this.onAct(k);
        b.classList.add("down");
        this.held.set(e.pointerId, k);
      });
    }
    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (e.pointerType === "mouse") return;
      const f = { x: e.clientX, y: e.clientY, ox: e.clientX, oy: e.clientY, at: performance.now(), moved: false, kept: hands.free && hands.grab(e.clientX, e.clientY) };
      if (!f.kept && !hands.round && !this.move && e.clientX < innerWidth * 0.42 && e.clientY > innerHeight * 0.4) this.move = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      this.fingers.set(e.pointerId, f);
      // Long enough on one spot takes what is there.
      if (hands.free && !f.kept) setTimeout(() => {
        if (this.fingers.get(e.pointerId) !== f || f.moved || this.fingers.size > 1 || !hands.pick(f.x, f.y)) return;
        f.kept = true;
        if (this.move?.id === e.pointerId) this.move = null;
        buzz(12);
      }, QUICK);
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { if (Math.hypot(e.movementX, e.movementY) > 2) this.by("mouse"); return; }
      const f = this.fingers.get(e.pointerId);
      if (!f) return;
      const dx = e.clientX - f.x, dy = e.clientY - f.y, two = hands.free && this.fingers.size === 2 ? [...this.fingers.entries()].find(([id]) => id !== e.pointerId)?.[1] : undefined;
      const before = two ? Math.hypot(f.x - two.x, f.y - two.y) : 0, was = two ? Math.atan2(f.y - two.y, f.x - two.x) : 0;
      f.x = e.clientX; f.y = e.clientY;
      if (Math.hypot(f.x - f.ox, f.y - f.oy) > STILL) f.moved = true;
      if (two && f.moved) {
        const now = Math.atan2(f.y - two.y, f.x - two.x), walks = this.move && [...this.fingers].some(([id, q]) => id === this.move!.id && q.moved);
        if (!walks && hands.squeeze(Math.hypot(f.x - two.x, f.y - two.y) / Math.max(20, before), Math.atan2(Math.sin(now - was), Math.cos(now - was)))) { this.move = null; two.moved = true; return; }
      }
      if (this.move?.id === e.pointerId) { if (f.moved) { this.move.x = (f.x - this.move.ox) / REACH; this.move.y = (f.y - this.move.oy) / REACH; } return; }
      if (two && hands.round && !f.kept && !two.kept) { hands.zoom(before / Math.max(20, Math.hypot(f.x - two.x, f.y - two.y))); f.moved = two.moved = true; return; }
      if (f.kept) { if (f.moved) hands.drag(f.x, f.y); } else if (hands.free) hands.turn(dx, dy, 0.006); else look.turn(dx, dy, 0.006);
    });
    const end = (e: PointerEvent) => {
      const f = this.fingers.get(e.pointerId), k = this.held.get(e.pointerId);
      if (this.move?.id === e.pointerId) this.move = null;
      this.fingers.delete(e.pointerId);
      if (k) { this.held.delete(e.pointerId); this.buttons[k].classList.remove("down"); }
      if (!f) return;
      if (f.kept) hands.drop();
      if (e.type === "pointerup" && !f.moved && performance.now() - f.at < QUICK) { if (hands.free) hands.tap(f.x, f.y); else this.onTap(f.x, f.y); }
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("pointerdown", (e) => this.by(e.pointerType), true);
    addEventListener("keydown", (e) => { if (/^(Key[WASD]|Arrow)/.test(e.code) && !typing(e.target)) this.set(false); });
    addEventListener("pad-on", () => this.set(false));
    if (this.phone) this.set(true);
  }
  private by(pointer: string): void { if (pointer !== "mouse") this.set(true); else if (!this.phone) this.set(false); }
  private set(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.move = null; this.fingers.clear(); this.held.clear(); this.tapped.clear();
    document.body.classList.toggle("touch", on);
    this.onChange(on);
  }
  axis(): { f: number; r: number } {
    if (!this.move) return { f: 0, r: 0 };
    const d = Math.hypot(this.move.x, this.move.y);
    return d < 0.18 ? { f: 0, r: 0 } : { f: -this.move.y / Math.max(1, d), r: this.move.x / Math.max(1, d) };
  }
  down(k: string): boolean { return this.tapped.has(k) || [...this.held.values()].includes(k as Action); }
  used(): void { this.tapped.clear(); }

  update(visible: boolean, now: { walks: boolean; jump: string; use: boolean; throw: string }): void {
    this.root.hidden = !this.active || !visible;
    if (this.root.hidden) return;
    const m = this.move, knob = this.base.firstElementChild as HTMLElement, d = m ? Math.max(1, Math.hypot(m.x, m.y)) : 1;
    this.base.hidden = !now.walks;
    this.base.classList.toggle("live", !!m);
    this.base.style.translate = m ? `${m.ox - this.base.offsetLeft - 62}px ${m.oy - this.base.offsetTop - 62}px` : "";
    knob.style.translate = m ? `${(m.x / d) * REACH}px ${(m.y / d) * REACH}px` : "";
    this.buttons.jump.hidden = !now.jump;
    if (this.buttons.jump.textContent !== now.jump) this.buttons.jump.firstElementChild!.textContent = now.jump;
    this.buttons.use.hidden = !now.use;
    this.buttons.throw.hidden = !now.throw;
    if (now.throw && this.buttons.throw.textContent !== now.throw) this.buttons.throw.firstElementChild!.textContent = now.throw;
  }
}

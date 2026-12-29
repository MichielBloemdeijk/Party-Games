import { aimStick, padKeys, padOn, stick } from "../../../core/client/pad.ts";

/** Keyboard, mouse look and controller. Quick taps are remembered until a game step has used them. */
const BINDS: Record<string, string> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "jump", ShiftLeft: "dash", KeyE: "barrier", KeyQ: "b", KeyR: "reload",
  KeyZ: "use1", KeyX: "use2", KeyG: "use3", KeyB: "use4", KeyN: "use5", KeyY: "trick",
  // The best one that you have. A controller has no room for five.
  KeyU: "use", MouseLeft: "a", MouseRight: "zoom",
};
padKeys("splat", [["Shoot", "MouseLeft", 7], ["Aim", "MouseRight", 6], ["Jump", "Space", 0], ["Crouch, slide", "KeyC", 1], ["Reload", "KeyR", 2], ["Use what you earned", "KeyU", 3], ["Grenade, lean left", "KeyQ", 4], ["Bunker, lean right", "KeyE", 5], ["Dash", "ShiftLeft", 10], ["Use what you found", "KeyY", 11]]);
/** Radians per second with the right stick all the way, and how much slower up and down is. */
const STICK = 3.6, FLAT = 0.6;
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("textarea, select") || t.matches("input:not([type=range]):not([type=checkbox]):not([type=color])"));
const BUTTONS = ["a", "barrier", "zoom"];
/** While you aim, these keys lean instead. */
const LEANS: Record<string, string> = { KeyQ: "leanL", KeyE: "leanR" };

/** Which way you look. Shared by mouse, touch and controller. */
export class Looker {
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  zoom = 1;
  /** Looking is slower while you aim, on top of what the zoom does. */
  aimSpeed = 0.75;
  /** 0 .. 1 */
  aiming = 0;
  turn(dx: number, dy: number, speed = 0.0022): void {
    const k = ((speed * this.sensitivity) / this.zoom) * (1 + (this.aimSpeed - 1) * this.aiming);
    this.yaw = Math.atan2(Math.sin(this.yaw + dx * k), Math.cos(this.yaw + dx * k));
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * k));
  }
  /** Looks around with the right stick. A small push is much slower, to aim well. */
  stick(dt: number): void {
    const s = aimStick(); if (!s) return;
    const k = Math.hypot(s.x, s.y) ** 0.8;
    this.turn(s.x * k, s.y * k * FLAT, STICK * dt);
  }
}

export class Controls {
  onKey: (code: string) => void = () => {};
  /** The mouse was caught by the game, or let go. */
  onLock: (on: boolean) => void = () => {};
  private held = new Set<string>();
  private tapped = new Set<string>();
  private canvas: HTMLElement;
  /** Which key crouches. C always does. */
  crouchKey: "Ctrl" | "C" = "Ctrl";
  private ctrl = false;
  /** Press once to crouch and again to stand, instead of holding the key. */
  toggleCrouch = false;
  private crouched = false;

  constructor(canvas: HTMLElement, look: Looker) {
    this.canvas = canvas;
    const press = (a: string) => {
      if (this.switches && a === "duck") { this.crouched = !this.crouched; return; }
      if (a === "jump" || a === "dash") this.crouched = false;
      // Holding a reward key must not use the next one too.
      if (!a.startsWith("use") && a !== "trick") this.held.add(a);
      this.tapped.add(a);
    };
    const action = (code: string) => code === "KeyC" || (this.crouchKey === "Ctrl" && code.startsWith("Control")) ? "duck" : this.held.has("zoom") && LEANS[code] || BINDS[code];
    addEventListener("keydown", (e) => {
      // What a controller sends knows nothing about Ctrl.
      if (e.isTrusted) this.ctrl = e.ctrlKey;
      // While you crouch with Ctrl the other keys keep working. In the menu, Ctrl does what it always does.
      const crouching = e.ctrlKey && this.crouchKey === "Ctrl" && this.locked;
      if (typing(e.target) || (e.ctrlKey && !crouching) || e.metaKey || e.altKey) return;
      if (crouching) e.preventDefault();
      // The cross of a controller. You walk with the stick, so this can choose what you are.
      if (!e.isTrusted && e.code.startsWith("Arrow")) { this.onKey(e.code); return; }
      const a = action(e.code);
      if (a) { e.preventDefault(); if (!e.repeat) press(a); } else if (!e.repeat) this.onKey(e.code);
    });
    addEventListener("keyup", (e) => { if (e.isTrusted) this.ctrl = e.ctrlKey; const a = action(e.code); if (a) this.held.delete(a); if (a === "duck" && !this.switches) this.crouched = false; this.held.delete(LEANS[e.code]); this.held.delete(BINDS[e.code]); });
    addEventListener("blur", () => { this.ctrl = false; this.release(); });
    // Ctrl and W closes the tab, and a page cannot stop that. It can make the browser ask first.
    addEventListener("beforeunload", (e) => { if (this.ctrl && this.locked) e.preventDefault(); });
    // Ctrl and the mouse wheel would zoom the page.
    addEventListener("wheel", (e) => { if (e.ctrlKey && this.locked) e.preventDefault(); }, { passive: false });
    // Pointer events only report the first button down and the last one up.
    // Suppress touch-generated mouse clicks, then track each mouse button independently.
    canvas.addEventListener("pointerdown", (e) => { if (e.pointerType === "touch") e.preventDefault(); });
    canvas.addEventListener("mousedown", (e) => {
      if (!BUTTONS[e.button]) return;
      (document.activeElement as HTMLElement | null)?.blur();
      e.preventDefault();
      // The first click only catches the mouse.
      if (!this.locked) this.lock();
      else press(BUTTONS[e.button]);
    });
    addEventListener("mouseup", (e) => this.held.delete(BUTTONS[e.button]));
    addEventListener("contextmenu", (e) => { if (e.target === canvas) e.preventDefault(); });
    let justLocked = false;
    addEventListener("mousemove", (e) => {
      if (!this.locked) return;
      // Ignore a cursor warp on capture only. Slow frames can combine many real movements.
      const warp = justLocked && (Math.abs(e.movementX) >= 400 || Math.abs(e.movementY) >= 400);
      justLocked = false;
      if (!warp) look.turn(e.movementX, e.movementY);
    });
    document.addEventListener("pointerlockchange", () => {
      justLocked = this.locked;
      if (!this.locked) this.release();
      this.onLock(this.locked);
    });
  }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }
  /** Only works during a click or key press. */
  lock(): void {
    // Browsers refuse for a second after Escape. The player can then simply click again.
    try { (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not supported */ }
  }
  unlock(): void { if (this.locked) document.exitPointerLock(); }
  private release(): void { this.held.clear(); this.tapped.clear(); }

  /** With a controller you press once to crouch, as on a phone: your thumb has to go back to the stick. */
  private get switches(): boolean { return this.toggleCrouch || padOn(); }

  /** Forward and right, each -1..1. */
  axis(): { f: number; r: number } {
    const s = stick(); if (s) return { f: -s.y, r: s.x };
    const h = (k: string) => (this.down(k) ? 1 : 0), f = h("up") - h("down"), r = h("right") - h("left"), d = Math.hypot(f, r) || 1;
    return { f: f / d, r: r / d };
  }
  stand(): void { this.crouched = false; }
  /** -1 left, 1 right. Only while aiming. */
  lean(): number { return this.held.has("zoom") ? Number(this.held.has("leanR")) - Number(this.held.has("leanL")) : 0; }
  down(a: string): boolean { return (a === "duck" && this.crouched) || this.held.has(a) || this.tapped.has(a); }
  /** Call after each step. */
  used(): void { this.tapped.clear(); }
}

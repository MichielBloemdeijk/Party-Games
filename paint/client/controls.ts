/** Keyboard and mouse look. Quick taps are remembered until a game step has used them. */
const BINDS: Record<string, string> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "jump", ShiftLeft: "dash", KeyC: "duck", KeyE: "barrier", KeyQ: "b", KeyR: "reload",
};
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("textarea, select") || t.matches("input:not([type=range]):not([type=checkbox]):not([type=color])"));
const BUTTONS = ["a", "barrier", "b"];

/** Which way you look. Shared by mouse and touch. */
export class Looker {
  yaw = 0;
  pitch = 0;
  sensitivity = 1;
  zoom = 1;
  turn(dx: number, dy: number, speed = 0.0022): void {
    const k = (speed * this.sensitivity) / this.zoom;
    this.yaw = Math.atan2(Math.sin(this.yaw + dx * k), Math.cos(this.yaw + dx * k));
    this.pitch = Math.max(-1.5, Math.min(1.5, this.pitch - dy * k));
  }
}

export class Controls {
  onKey: (code: string) => void = () => {};
  /** The mouse was caught by the game, or let go. */
  onLock: (on: boolean) => void = () => {};
  private held = new Set<string>();
  private tapped = new Set<string>();
  private canvas: HTMLElement;
  /** Press once to crouch and again to stand, instead of holding the key. */
  toggleCrouch = false;
  private crouched = false;

  constructor(canvas: HTMLElement, look: Looker) {
    this.canvas = canvas;
    const press = (a: string) => {
      if (this.toggleCrouch && a === "duck") { this.crouched = !this.crouched; return; }
      if (a === "jump" || a === "dash") this.crouched = false;
      this.held.add(a); this.tapped.add(a);
    };
    addEventListener("keydown", (e) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const a = BINDS[e.code];
      if (a) { e.preventDefault(); if (!e.repeat) press(a); } else if (!e.repeat) this.onKey(e.code);
    });
    addEventListener("keyup", (e) => { const a = BINDS[e.code]; if (a) this.held.delete(a); });
    addEventListener("blur", () => this.release());
    canvas.addEventListener("pointerdown", (e) => {
      if (e.pointerType === "touch") return;
      (document.activeElement as HTMLElement | null)?.blur();
      e.preventDefault();
      // The first click only catches the mouse.
      if (!this.locked) this.lock();
      else press(BUTTONS[e.button] ?? "");
    });
    addEventListener("pointerup", (e) => this.held.delete(BUTTONS[e.button] ?? ""));
    addEventListener("contextmenu", (e) => { if (e.target === canvas) e.preventDefault(); });
    addEventListener("mousemove", (e) => {
      // Some browsers report a huge jump right after catching the mouse.
      if (this.locked && Math.abs(e.movementX) < 400 && Math.abs(e.movementY) < 400) look.turn(e.movementX, e.movementY);
    });
    document.addEventListener("pointerlockchange", () => { if (!this.locked) this.release(); this.onLock(this.locked); });
  }

  get locked(): boolean { return document.pointerLockElement === this.canvas; }
  /** Only works during a click or key press. */
  lock(): void {
    // Browsers refuse for a second after Escape. The player can then simply click again.
    try { (this.canvas.requestPointerLock() as unknown as Promise<void> | undefined)?.catch?.(() => {}); } catch { /* not supported */ }
  }
  unlock(): void { if (this.locked) document.exitPointerLock(); }
  private release(): void { this.held.clear(); this.tapped.clear(); }

  /** Forward and right, each -1..1. */
  axis(): { f: number; r: number } {
    const h = (k: string) => (this.down(k) ? 1 : 0), f = h("up") - h("down"), r = h("right") - h("left"), d = Math.hypot(f, r) || 1;
    return { f: f / d, r: r / d };
  }
  stand(): void { this.crouched = false; }
  down(a: string): boolean { return (a === "duck" && this.crouched) || this.held.has(a) || this.tapped.has(a); }
  /** Call after each step. */
  used(): void { this.tapped.clear(); }
}

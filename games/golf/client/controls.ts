import { pointed } from "../../../core/client/frame.ts";

/** A pull shorter than this part of a full one is no shot, so that you can change your mind. */
const NOTHING = 0.07;
/** Let go while the ball still rolls, and the shot waits this long for it, in ms. */
const PATIENCE = 350;

export interface Pull { aim: number; power: number }

/** Pull back anywhere and let go, with a finger or the mouse. */
export class Controls {
  onKey: (code: string) => void = () => {};
  /** Somebody plays with a finger. */
  touch = false;
  onTouch: (on: boolean) => void = () => {};
  /** How many pixels a full shot takes. */
  full = 200;
  private pointer: number | null = null;
  private from = { x: 0, y: 0 }; private to = { x: 0, y: 0 };
  private shot: (Pull & { until: number }) | null = null;
  private canvas: HTMLElement;

  constructor(canvas: HTMLElement) {
    this.canvas = canvas;
    canvas.addEventListener("pointerdown", (e) => {
      (document.activeElement as HTMLElement | null)?.blur();
      e.preventDefault();
      // The right button, or a second finger, takes it back.
      if (this.pointer !== null || e.button > 0) { this.reset(); return; }
      this.pointer = e.pointerId; this.from = this.to = pointed(e);
      canvas.classList.add("pulling");
    });
    addEventListener("pointermove", (e) => { if (e.pointerId === this.pointer) this.to = pointed(e); });
    addEventListener("pointerup", (e) => {
      if (e.pointerId !== this.pointer) return;
      this.to = pointed(e);
      const pull = this.pull;
      this.reset();
      if (pull) this.shot = { ...pull, until: performance.now() + PATIENCE };
    });
    addEventListener("pointercancel", (e) => { if (e.pointerId === this.pointer) this.reset(); });
    addEventListener("blur", () => this.reset());
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("pointerdown", (e) => this.set(e.pointerType !== "mouse"), true);
    addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement).matches?.("input:not([type=range]):not([type=checkbox]):not([type=color]), textarea, select") || e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
      this.onKey(e.code);
    });
  }
  /** Phones start with the large buttons and names. Call it once everything is there. */
  begin(): void { if (matchMedia("(pointer: coarse)").matches) this.set(true); }
  private set(on: boolean): void {
    if (on === this.touch) return;
    this.touch = on;
    document.body.classList.toggle("touch", on);
    this.onTouch(on);
  }
  /** The shot that you would make by letting go now. */
  get pull(): Pull | null {
    if (this.pointer === null) return null;
    const x = this.from.x - this.to.x, y = this.from.y - this.to.y, power = Math.min(1, Math.hypot(x, y) / Math.max(1, this.full));
    return power < NOTHING ? null : { aim: Math.atan2(y, x), power: (power - NOTHING) / (1 - NOTHING) };
  }
  /** The shot you let go of, once the ball can be hit. */
  take(ready: boolean): Pull | null {
    const s = this.shot;
    if (!s) return null;
    if (performance.now() > s.until) { this.shot = null; return null; }
    if (!ready) return null;
    this.shot = null;
    return s;
  }
  reset(): void { this.pointer = null; this.shot = null; this.canvas.classList.remove("pulling"); }
}

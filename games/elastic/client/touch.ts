import { el } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";

interface Vec { x: number; y: number }
interface Thumb extends Vec { id: number; ox: number; oy: number }

/** Pixels from the middle to the edge of the stick. */
const REACH = 56;
const DEAD = 0.18;
/** How long a tap is remembered in ms, so that tapping just before the yank is ready still works. */
const HOLD = 180;

/**
 * One stick and one button, for phones and tablets. They come when the screen is touched, and go when a mouse or the
 * keyboard is used. The left thumb walks. A tap anywhere on the right is a yank, so nobody has to look for the button.
 */
export class Touch {
  active = false;
  private root = document.getElementById("touch")!;
  private walk: Thumb | null = null;
  private until = 0;
  private pulls = new Set<number>();
  private knob = el("i");
  private base = el("div", { className: "stick left" }, this.knob);
  private button = el("div", { className: "act yank" }, el("span", {}, "Yank"));
  private onChange: (on: boolean) => void;

  constructor(onChange: (on: boolean) => void) {
    this.onChange = onChange;
    this.root.append(this.base, this.button);
    // On a hybrid device the first touch after using the keyboard lands on the canvas.
    const start = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      const pressed = this.button.contains(e.target as Node);
      // Right away, not when the thumb lets go.
      if (pressed || pointed(e).x >= innerWidth / 2) { this.pulls.add(e.pointerId); this.until = performance.now() + HOLD; this.button.classList.add("down"); }
      else this.walk ??= { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
    };
    this.root.addEventListener("pointerdown", start);
    document.getElementById("game")!.addEventListener("pointerdown", start);
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { if (e.movementX || e.movementY) this.set(false); return; }
      if (this.walk?.id !== e.pointerId) return;
      this.walk.x = (e.clientX - this.walk.ox) / REACH;
      this.walk.y = (e.clientY - this.walk.oy) / REACH;
    });
    const end = (e: PointerEvent) => {
      if (this.walk?.id === e.pointerId) this.walk = null;
      if (this.pulls.delete(e.pointerId) && !this.pulls.size) {
        this.button.classList.remove("down");
        if (e.type === "pointercancel") this.until = 0;
      }
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("pointerdown", (e) => this.set(e.pointerType !== "mouse"), true);
    addEventListener("keydown", (e) => { if (/^(Key[WASD]|Arrow)/.test(e.code) && !(e.target as HTMLElement).matches?.("input, textarea")) this.set(false); });
    addEventListener("blur", () => this.release());
    addEventListener("pad-on", () => this.set(false));
    if (matchMedia("(pointer: coarse)").matches) this.set(true);
  }
  private set(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.release();
    document.body.classList.toggle("touch", on);
    this.onChange(on);
  }
  /** Lets go of everything. */
  release(): void { this.walk = null; this.pulls.clear(); this.until = 0; this.button.classList.remove("down"); }

  axis(): Vec {
    const w = this.walk, d = w ? Math.hypot(w.x, w.y) : 0;
    return !w || d < DEAD ? { x: 0, y: 0 } : { x: w.x / Math.max(1, d), y: w.y / Math.max(1, d) };
  }
  /** Hold to pull as soon as the band recharges, just like holding Space. */
  get yank(): boolean { return this.pulls.size > 0 || performance.now() < this.until; }
  /** Call when the server confirms the yank, so one tap never yanks twice. */
  done(): void { this.until = 0; }

  /** Call once per frame. `ready` is how far the yank has recharged, from 0 to 1. */
  update(visible: boolean, ready: number): void {
    this.root.hidden = !this.active || !visible;
    if (this.root.hidden) { if (this.pulls.size || this.walk || this.until) this.release(); return; }
    const { base, walk } = this, at = this.axis(), from = walk && pointed({ clientX: walk.ox, clientY: walk.oy });
    base.classList.toggle("live", !!walk);
    base.style.translate = from ? `${from.x - base.offsetLeft - base.offsetWidth / 2}px ${from.y - base.offsetTop - base.offsetHeight / 2}px` : "";
    this.knob.style.translate = `${at.x * REACH}px ${at.y * REACH}px`;
    this.button.style.setProperty("--ready", `${Math.round(ready * 100)}%`);
    this.button.classList.toggle("wait", ready < 1);
  }
}

import { pointed } from "../../../core/client/frame.ts";
import { padKeys, stick } from "../../../core/client/pad.ts";

/** A controller, with the buttons counted by place: 0 is the lowest of the four. The stick is the finger that pulls. */
padKeys("golf", [["Putt", "Space", 0, 7], ["Use a present", "KeyE", 2], ["Turn it", "KeyR", 1, 3], ["Another thing", "KeyC", 4, 5]]);
const WAYS: Record<string, [x: number, y: number]> = { KeyW: [0, -1], ArrowUp: [0, -1], KeyS: [0, 1], ArrowDown: [0, 1], KeyA: [-1, 0], ArrowLeft: [-1, 0], KeyD: [1, 0], ArrowRight: [1, 0] };
/** With the keys: how fast the line turns and the power changes, per second. The first moment goes slower, for the last little bit. */
const TURN = 2.2, POWER = 0.75, SLOW = 0.25;

/** A pull shorter than this part of a full one is no shot, so that you can change your mind. */
const NOTHING = 0.07;
/** Let go while the ball still rolls, and the shot waits this long for it, in ms. */
const PATIENCE = 900;

export interface Pull { aim: number; power: number }

/** Pull back anywhere and let go, with a finger or the mouse. Or pull with a stick or the keys, and press a button. */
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
  private held = new Set<string>(); private since = 0;
  /** What the keys chose. */
  private keys: Pull | null = null;
  /** The stick after a shot: it only pulls again once it has been in the middle. */
  private spent = false;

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
    addEventListener("blur", () => { this.held.clear(); this.reset(); });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    addEventListener("pointerdown", (e) => this.set(e.pointerType !== "mouse"), true);
    addEventListener("keydown", (e) => {
      if ((e.target as HTMLElement).matches?.("input:not([type=range]):not([type=checkbox]):not([type=color]), textarea, select") || e.ctrlKey || e.metaKey || e.altKey) return;
      if (WAYS[e.code]) { e.preventDefault(); if (!this.held.size) this.since = performance.now(); this.held.add(e.code); return; }
      if (e.repeat) return;
      this.onKey(e.code);
    });
    addEventListener("keyup", (e) => { this.held.delete(e.code); });
    addEventListener("pad-on", () => this.set(false));
  }
  /** Phones start with the large buttons and names. Call it once everything is there. */
  begin(): void { if (matchMedia("(pointer: coarse)").matches) this.set(true); }
  private set(on: boolean): void {
    if (on === this.touch) return;
    this.touch = on;
    document.body.classList.toggle("touch", on);
    this.onTouch(on);
  }
  /** Where the stick or the keys point, at most 1 long. */
  way(): { x: number; y: number } | null {
    const pad = stick(); if (pad) return pad;
    let x = 0, y = 0; for (const k of this.held) { x += WAYS[k][0]; y += WAYS[k][1]; }
    const d = Math.hypot(x, y); return d ? { x: x / d, y: y / d } : null;
  }
  /** Call it every frame. The keys turn the line and change the power, and it stays like that until you putt. `aim`: where the line starts. */
  tick(dt: number, aim: number): void {
    const pad = stick(); if (!pad) this.spent = false; else { this.keys = null; return; }
    if (this.pointer !== null) { this.keys = null; return; }
    const way = this.way(); if (!way) return;
    this.keys ??= { aim, power: 0.4 };
    const k = dt * (performance.now() - this.since < 250 ? SLOW : 1);
    this.keys.aim += Math.sign(way.x) * TURN * k; this.keys.power = Math.min(1, Math.max(0.03, this.keys.power - Math.sign(way.y) * POWER * k));
  }
  /** Hits as hard as you pull now. With a finger or the mouse, letting go does that. */
  putt(): void {
    const pull = this.pointer === null ? this.pull : null; if (!pull) return;
    this.keys = null; this.spent = true; this.shot = { ...pull, until: performance.now() + PATIENCE };
  }
  /** The shot that you would make by letting go now. */
  get pull(): Pull | null {
    if (this.pointer === null) {
      const pad = this.spent ? null : stick(); if (!pad) return this.keys;
      // Softer in the middle, so that a short putt is not a matter of a hair.
      return { aim: Math.atan2(-pad.y, -pad.x), power: Math.hypot(pad.x, pad.y) ** 1.4 };
    }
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
  reset(): void { this.pointer = null; this.shot = this.keys = null; this.canvas.classList.remove("pulling"); }
}

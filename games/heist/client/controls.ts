import { el } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";
import { padKeys, stick } from "../../../core/client/pad.ts";

const KEYS: Record<string, string> = {
  KeyW: "up", ArrowUp: "up", KeyS: "down", ArrowDown: "down", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "a", KeyJ: "a", KeyE: "a", Enter: "a", ShiftLeft: "b", ShiftRight: "b", KeyK: "b", KeyQ: "c", KeyL: "c",
};
/** A controller, with the buttons counted by place: 0 is the lowest of the four. */
padKeys("heist", [["Grab, get in, switch", "Space", 0, 7], ["Dash, throw, guard", "ShiftLeft", 1, 6], ["Whistle, exit, open", "KeyQ", 2], ["Floor plan", "KeyM", 3], ["Car contents", "KeyI", 4]]);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("textarea, select") || t.matches("input:not([type=range]):not([type=checkbox]):not([type=color])"));
const ACTS = ["a", "b", "c"] as const, BUTTONS = ["a", "c", "b"] as const;
type Act = (typeof ACTS)[number];
export type Three<T> = [T, T, T];
const REACH = 52, DEAD = 0.16;

/**
 * One stick and three buttons: keyboard, mouse buttons, or touch. The stick starts wherever the left thumb lands.
 * The touch buttons appear when the screen is touched, and disappear when a keyboard is used.
 */
export class Controls {
  touching = false;
  onKey: (code: string) => void = () => {};
  private held = new Set<string>();
  private mouse = new Set<Act>();
  private tapped = new Set<string>();
  private root = document.getElementById("touch")!;
  private knob = el("i");
  private base = el("div", { className: "stick left" }, this.knob);
  private acts = { a: el("div", { className: "act one" }, el("span")), b: el("div", { className: "act two" }, el("span")), c: el("div", { className: "act three" }, el("span")) };
  private fingers = new Map<number, Act>();
  private stick: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private onChange: (touch: boolean) => void;

  constructor(canvas: HTMLElement, onChange: (touch: boolean) => void) {
    this.onChange = onChange;
    this.root.append(this.base, this.acts.a, this.acts.b, this.acts.c);
    const press = (k: string) => { this.held.add(k); this.tapped.add(k); };
    addEventListener("keydown", (e) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.code];
      if (!k) { if (!e.repeat) this.onKey(e.code); return; }
      if ((e.target as HTMLElement).matches?.("button") && e.code === "Enter") return;
      e.preventDefault();
      if (e.repeat) return;
      this.setTouch(false);
      press(k);
    });
    addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (k) this.held.delete(k); });
    addEventListener("blur", () => this.reset());
    screen.orientation?.addEventListener("change", () => this.reset());
    // Pointer events only report the first button down and the last one up. A kick must work while bracing.
    const mouseDown = (e: MouseEvent) => {
      const k = BUTTONS[e.button];
      if (!k || (e.target !== canvas && e.target !== this.root)) return;
      (document.activeElement as HTMLElement | null)?.blur();
      this.setTouch(false);
      this.mouse.add(k);
      this.tapped.add(k);
      e.preventDefault();
    };
    for (const surface of [canvas, this.root]) {
      // Stop a tap on a touchscreen from also sending a mouse click.
      surface.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") e.preventDefault(); });
      surface.addEventListener("mousedown", mouseDown);
    }
    addEventListener("mouseup", (e) => this.mouse.delete(BUTTONS[e.button]));
    addEventListener("contextmenu", (e) => { if (e.target === canvas || this.root.contains(e.target as Node)) e.preventDefault(); });

    for (const k of ACTS) this.acts[k].addEventListener("pointerdown", (e) => {
      e.stopPropagation(); e.preventDefault();
      this.fingers.set(e.pointerId, k);
      this.acts[k].classList.add("down");
      press(k);
    });
    // Also when there is nothing to steer yet: a thumb that waits for the start works from the first moment.
    addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      this.setTouch(true);
      const t = e.target as HTMLElement, at = pointed(e);
      if (!this.stick && at.x < innerWidth * 0.6 && !t.closest?.("button, a, input, select, #menu, #help, #admin, .act, .hs-trunk")) this.stick = { id: e.pointerId, ox: at.x, oy: at.y, x: 0, y: 0 };
    }, true);
    addEventListener("pointermove", (e) => {
      const s = this.stick;
      if (s?.id !== e.pointerId) return;
      const at = pointed(e); s.x = (at.x - s.ox) / REACH; s.y = (at.y - s.oy) / REACH;
      // The stick comes along when the thumb goes further, so turning around stays quick.
      const d = Math.hypot(s.x, s.y);
      if (d > 1.25) { const k = (d - 1.25) * REACH; s.ox += (s.x / d) * k; s.oy += (s.y / d) * k; }
    });
    const end = (e: PointerEvent) => {
      if (e.type === "pointercancel" && e.pointerType === "mouse") this.mouse.clear();
      if (this.stick?.id === e.pointerId) this.stick = null;
      const k = this.fingers.get(e.pointerId);
      if (!k) return;
      this.fingers.delete(e.pointerId);
      if ([...this.fingers.values()].includes(k)) return;
      this.held.delete(k);
      this.acts[k].classList.remove("down");
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("pad-on", () => this.setTouch(false));
    if (matchMedia("(pointer: coarse)").matches) this.setTouch(true);
  }

  /** Lets go of everything. */
  reset(): void {
    this.held.clear(); this.mouse.clear(); this.tapped.clear(); this.fingers.clear(); this.stick = null;
    for (const k of ACTS) this.acts[k].classList.remove("down");
  }

  private setTouch(on: boolean): void {
    if (on === this.touching) return;
    this.touching = on;
    this.reset();
    document.body.classList.toggle("touch", on);
    this.onChange(on);
  }

  axis(): { x: number; y: number } {
    const pad = stick(); if (pad) return pad;
    if (this.stick) {
      const { x, y } = this.stick, d = Math.hypot(x, y);
      return d < DEAD ? { x: 0, y: 0 } : { x: x / Math.max(1, d), y: y / Math.max(1, d) };
    }
    const h = (k: string) => (this.held.has(k) || this.tapped.has(k) ? 1 : 0), x = h("right") - h("left"), y = h("down") - h("up"), d = Math.hypot(x, y) || 1;
    return { x: x / d, y: y / d };
  }
  down(k: Act): boolean { return this.held.has(k) || this.mouse.has(k) || this.tapped.has(k); }
  /** Call after each step, so that a quick tap counts once. */
  used(): void { this.tapped.clear(); }

  /** Shows the buttons with what they do right now. */
  show(visible: boolean, labels: Three<string>, ready: Three<number>, road: number | null, canMove: boolean): void {
    this.root.hidden = !this.touching || !visible;
    if (this.root.hidden) return;
    const s = this.stick, d = s ? Math.max(1, Math.hypot(s.x, s.y)) : 1;
    this.base.hidden = !canMove;
    this.base.classList.toggle("live", !!s);
    this.base.classList.toggle("steer", road !== null);
    if (road !== null) this.base.style.setProperty("--road", `${road}rad`);
    this.acts.a.classList.toggle("idle", ready[0] === 0 && (labels[0] === "Get in" || labels[0] === "Zip in" || labels[0] === "Grab" || labels[0] === "Pull"));
    this.base.style.translate = s ? `${s.ox - this.base.offsetLeft - 62}px ${s.oy - this.base.offsetTop - 62}px` : "";
    this.knob.style.translate = s ? `${(s.x / d) * REACH}px ${(s.y / d) * REACH}px` : "";
    ACTS.forEach((k, i) => {
      const b = this.acts[k], r = Math.max(0, Math.min(1, ready[i]));
      b.hidden = !labels[i];
      if (b.textContent !== labels[i]) b.firstElementChild!.textContent = labels[i];
      b.style.setProperty("--ready", `${Math.round(r * 100)}%`);
      b.classList.toggle("wait", r < 1);
    });
  }
}

import { el } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";
import { padKeys, stick } from "../../../core/client/pad.ts";

const KEYS: Record<string, string> = {
  KeyW: "gas", ArrowUp: "gas", KeyS: "back", ArrowDown: "back", KeyA: "left", ArrowLeft: "left", KeyD: "right", ArrowRight: "right",
  Space: "hook", KeyJ: "hook", KeyE: "honk", KeyK: "honk", ShiftLeft: "boost", ShiftRight: "boost", KeyL: "boost",
};
/** A controller, with the buttons counted by place: 0 is the lowest of the four. */
padKeys("truck", [["Gas", "KeyW", 7], ["Brake, go back", "KeyS", 6], ["Hitch, steal", "Space", 0], ["Boost", "ShiftLeft", 1, 5], ["Hoot", "KeyE", 2, 4]]);
const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.matches("textarea, select") || t.matches("input:not([type=range]):not([type=checkbox]):not([type=color])"));
const ACTS = ["hook", "back", "boost", "honk"] as const;
export type Act = (typeof ACTS)[number];
/** How far a thumb goes for the sharpest bend, in pixels. */
const REACH = 58, DEAD = 0.08;

/**
 * Keys, or thumbs. On a phone the left thumb is the wheel: as long as it is down the truck drives, and pulling it far down brakes and goes backwards.
 * On the right are four big buttons.
 */
export class Controls {
  touching = false;
  onKey: (code: string) => void = () => {};
  readonly buttons = Object.fromEntries(ACTS.map((k) => [k, el("div", { className: `act ${k}` }, el("span"))])) as unknown as Record<Act, HTMLElement>;
  private held = new Set<string>(); private tapped = new Set<string>();
  private root = document.getElementById("touch")!;
  private knob = el("i"); private base = el("div", { className: "stick wheel" }, this.knob);
  private fingers = new Map<number, Act>();
  private thumb: { id: number; ox: number; oy: number; x: number; y: number } | null = null;

  constructor(canvas: HTMLElement) {
    this.root.append(this.base, ...ACTS.map((k) => this.buttons[k]));
    const press = (k: string) => { this.held.add(k); this.tapped.add(k); };
    addEventListener("keydown", (e) => {
      if (typing(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
      const k = KEYS[e.code];
      if (!k) { if (!e.repeat) this.onKey(e.code); return; }
      if (e.code === "Space" && (e.target as HTMLElement).matches?.("button")) return;
      e.preventDefault();
      if (e.repeat) return;
      this.setTouch(false); press(k);
    });
    addEventListener("keyup", (e) => { const k = KEYS[e.code]; if (k) this.held.delete(k); });
    addEventListener("blur", () => this.reset());
    screen.orientation?.addEventListener("change", () => this.reset());
    canvas.addEventListener("pointerdown", (e) => { if (e.pointerType !== "mouse") return; (document.activeElement as HTMLElement | null)?.blur(); this.setTouch(false); this.tapped.add("honk"); e.preventDefault(); });
    addEventListener("contextmenu", (e) => { if (e.target === canvas || this.root.contains(e.target as Node)) e.preventDefault(); });
    for (const k of ACTS) this.buttons[k].addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); this.fingers.set(e.pointerId, k); this.buttons[k].classList.add("down"); press(k); });
    this.root.addEventListener("pointerdown", (e) => e.preventDefault());
    addEventListener("pointerdown", (e) => {
      if (e.pointerType === "mouse") return;
      this.setTouch(true);
      // During practice the game is a window in the middle, so count from its corner.
      const t = e.target as HTMLElement, at = pointed(e);
      if (!this.thumb && at.x >= 0 && at.x < innerWidth * 0.55 && at.y >= 0 && at.y <= innerHeight && !t.closest?.("button, a, input, select, #menu, #help, #admin, .act")) this.thumb = { id: e.pointerId, ox: at.x, oy: at.y, x: 0, y: 0 };
    }, true);
    addEventListener("pointermove", (e) => {
      const s = this.thumb;
      if (s?.id !== e.pointerId) return;
      const at = pointed(e);
      s.x = (at.x - s.ox) / REACH; s.y = (at.y - s.oy) / REACH;
      // The wheel comes along sideways, so that steering the other way works at once.
      if (Math.abs(s.x) > 1.15) s.ox = at.x - Math.sign(s.x) * 1.15 * REACH;
      if (s.y < -0.6) s.oy = at.y + 0.6 * REACH;
    });
    const end = (e: PointerEvent) => {
      if (this.thumb?.id === e.pointerId) this.thumb = null;
      const k = this.fingers.get(e.pointerId);
      if (!k) return;
      this.fingers.delete(e.pointerId);
      if ([...this.fingers.values()].includes(k)) return;
      this.held.delete(k); this.buttons[k].classList.remove("down");
    };
    addEventListener("pointerup", end); addEventListener("pointercancel", end);
    addEventListener("pad-on", () => this.setTouch(false));
    if (matchMedia("(pointer: coarse)").matches) this.setTouch(true);
  }
  private reset(): void { this.held.clear(); this.tapped.clear(); this.fingers.clear(); this.thumb = null; for (const k of ACTS) this.buttons[k].classList.remove("down"); }
  private setTouch(on: boolean): void { if (on === this.touching) return; this.touching = on; this.reset(); document.body.classList.toggle("touch", on); }

  down(k: string): boolean { return this.held.has(k) || this.tapped.has(k); }
  /** -1 is left. A thumb is precise in the middle and quick at the end. */
  get steer(): number {
    const pad = stick(); if (pad) return pad.x;
    if (this.thumb) { const x = Math.max(-1, Math.min(1, this.thumb.x)), a = Math.max(0, Math.abs(x) - DEAD) / (1 - DEAD); return Math.sign(x) * (a * 0.6 + a * a * 0.4); }
    return (this.down("right") ? 1 : 0) - (this.down("left") ? 1 : 0);
  }
  get gas(): number {
    if (this.down("back") || (this.thumb && this.thumb.y > 0.95)) return -1;
    // Like a thumb: the stick of a controller drives by itself, and backwards when somebody pulls it down.
    const pad = stick(); if (pad) return pad.y > 0.7 ? -1 : 1;
    return this.down("gas") || this.thumb || (this.touching && this.down("boost")) ? 1 : 0;
  }
  /** Call after each step, so that a quick tap counts once. */
  used(): void { this.tapped.clear(); }
  show(visible: boolean): void {
    this.root.hidden = !this.touching || !visible;
    if (this.root.hidden) return;
    const s = this.thumb;
    this.base.classList.toggle("on", !!s); this.base.classList.toggle("back", !!s && s.y > 0.95);
    this.base.style.translate = s ? `${s.ox}px ${s.oy}px` : ""; this.knob.style.translate = s ? `${Math.max(-1.15, Math.min(1.15, s.x)) * REACH}px ${Math.max(0, Math.min(1.1, s.y)) * REACH * 0.7}px` : "";
  }
}

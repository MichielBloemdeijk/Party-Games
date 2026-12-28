import { el } from "../../../../core/client/dom.ts";
import { pointed } from "../../../../core/client/frame.ts";

/** Pixels that the left thumb moves for a full turn of the wheel. */
const REACH = 54;
const DEAD = 0.1;
/** Pull the left thumb down this far to brake. */
const BRAKE = 1.05;
type Name = "drift" | "boost" | "item";

/** For phones and tablets, upright and sideways: the left thumb steers, and pulls down to brake. Three buttons are on the right. It comes when the screen is touched, and goes when a mouse or the keyboard is used. */
export class Touch {
  active = false;
  private root = document.getElementById("touch")!;
  private wheel: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private down = new Map<number, Name>(); private tapped = new Set<Name>();
  private knob = el("i"); private base = el("div", { className: "stick left" }, this.knob);
  readonly buttons: Record<Name, HTMLElement> = { drift: el("div", { className: "act race-drift" }, el("span", {}, "Drift")), boost: el("div", { className: "act race-boost" }, el("span", {}, "Boost")), item: el("div", { className: "act race-item" }, el("span", {}, "Item")) };
  private onChange: (on: boolean) => void;

  constructor(onChange: (on: boolean) => void) {
    this.onChange = onChange;
    this.root.append(this.base, ...Object.values(this.buttons));
    const start = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur();
      const name = this.at(e.clientX, e.clientY);
      if (name) this.press(e.pointerId, name);
      else { const { x, y } = pointed(e); if (x < innerWidth * 0.5) this.wheel ??= { id: e.pointerId, ox: x, oy: y, x: 0, y: 0 }; }
    };
    this.root.addEventListener("pointerdown", start);
    document.getElementById("game")!.addEventListener("pointerdown", start);
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { if (e.movementX || e.movementY) this.set(false); return; }
      const w = this.wheel;
      if (w?.id === e.pointerId) {
        // The middle comes along when the thumb goes too far, so turning back is always at once.
        const { x, y } = pointed(e), dx = x - w.ox; if (Math.abs(dx) > REACH * 1.25) w.ox = x - Math.sign(dx) * REACH * 1.25;
        w.x = (x - w.ox) / REACH; w.y = (y - w.oy) / REACH;
        return;
      }
      // Slide from one button to the next without lifting the thumb.
      const was = this.down.get(e.pointerId); if (!was) return;
      const now = this.at(e.clientX, e.clientY); if (now && now !== was) this.press(e.pointerId, now);
    });
    const end = (e: PointerEvent) => { if (this.wheel?.id === e.pointerId) this.wheel = null; if (this.down.delete(e.pointerId)) this.paint(); };
    addEventListener("pointerup", end); addEventListener("pointercancel", end);
    addEventListener("pointerdown", (e) => this.set(e.pointerType !== "mouse"), true);
    addEventListener("keydown", (e) => { if (/^(Key[WASD]|Arrow)/.test(e.code) && !(e.target as HTMLElement).matches?.("input, textarea")) this.set(false); });
    addEventListener("blur", () => this.release());
    if (matchMedia("(pointer: coarse)").matches) this.set(true);
  }
  /** The button at this place, also a little next to it. */
  private at(x: number, y: number): Name | null {
    let best: Name | null = null, least = 1.28;
    for (const [n, b] of Object.entries(this.buttons) as [Name, HTMLElement][]) { const r = b.getBoundingClientRect(), d = Math.hypot(x - r.x - r.width / 2, y - r.y - r.height / 2) / (r.width / 2 || 1); if (d < least) { least = d; best = n; } }
    return best;
  }
  private press(id: number, n: Name): void { this.down.set(id, n); this.tapped.add(n); this.paint(); }
  private paint(): void { const on = new Set(this.down.values()); for (const [n, b] of Object.entries(this.buttons)) b.classList.toggle("down", on.has(n as Name)); }
  private set(on: boolean): void { if (on === this.active) return; this.active = on; this.release(); document.body.classList.toggle("touch", on); this.onChange(on); }
  private release(): void { this.wheel = null; this.down.clear(); this.tapped.clear(); this.paint(); }

  get steer(): number { const x = this.wheel?.x ?? 0, a = Math.abs(x); return a < DEAD ? 0 : Math.sign(x) * Math.min(1, ((a - DEAD) / (1 - DEAD)) ** 1.25); }
  get brake(): boolean { return (this.wheel?.y ?? 0) > BRAKE; }
  held(n: Name): boolean { return this.tapped.has(n) || [...this.down.values()].includes(n); }
  /** Call after each step. */
  used(): void { this.tapped.clear(); }

  /** Call once per frame. `battery` is 0..1. */
  update(visible: boolean, battery: number, item: boolean): void {
    this.root.hidden = !this.active || !visible;
    if (this.root.hidden) { if (this.wheel || this.down.size) this.release(); return; }
    const { base, wheel: w } = this;
    base.classList.toggle("live", !!w); base.classList.toggle("brake", this.brake);
    base.style.translate = w ? `${w.ox - base.offsetLeft - base.offsetWidth / 2}px ${w.oy - base.offsetTop - base.offsetHeight / 2}px` : "";
    this.knob.style.translate = w ? `${Math.max(-1, Math.min(1, w.x)) * REACH}px ${Math.max(-0.3, Math.min(1, w.y)) * REACH}px` : "";
    this.buttons.boost.style.setProperty("--ready", `${Math.round(battery * 100)}%`);
    this.buttons.item.classList.toggle("wait", !item);
  }
}

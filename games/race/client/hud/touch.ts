import { el } from "../../../../core/client/dom.ts";
import { frame, pointed, screenSize } from "../../../../core/client/frame.ts";

/** Pixels that the left thumb moves for a full turn of the wheel. */
const REACH = 54;
const DEAD = 0.1;
/** Pull the left thumb down this far to brake. */
const BRAKE = 1.05;
/** Where the thumb goes down has to leave this many pixels below it, or there is nothing left to pull. */
const ROOM = 78;
type Name = "drift" | "boost" | "item";

/** For phones and tablets, upright and sideways: the left thumb steers, and pulls down to brake. Three buttons are on the right. It comes when the screen is touched, and goes when a mouse or the keyboard is used. */
export class Touch {
  active = false;
  private root = document.getElementById("touch")!;
  private wheel: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private down = new Map<number, Name>(); private tapped = new Set<Name>();
  private knob = el("i"); private base = el("div", { className: "stick left" }, this.knob, el("b", { className: "race-pull" }, "Brake"));
  readonly buttons: Record<Name, HTMLElement> = { drift: el("div", { className: "act race-drift" }, el("span", {}, "Drift")), boost: el("div", { className: "act race-boost" }, el("span", {}, "Boost")), item: el("div", { className: "act race-item" }, el("span", {}, "Item")) };
  private onChange: (on: boolean) => void;
  /** Where the buttons and the middle of the stick are, in pixels of the screen. Only measured when that can have changed. */
  private spots: { n: Name; x: number; y: number; r: number }[] = []; private home = { x: 0, y: 0 }; private stale = true;
  /** What is on the page now, so that nothing is written twice. */
  private wrote: Record<string, string> = {};

  constructor(onChange: (on: boolean) => void) {
    this.onChange = onChange;
    this.root.append(this.base, ...Object.values(this.buttons));
    const start = (e: PointerEvent) => {
      if (e.pointerType === "mouse") return;
      e.preventDefault(); (document.activeElement as HTMLElement | null)?.blur();
      const name = this.at(e.clientX, e.clientY);
      if (name) this.press(e.pointerId, name);
      else if (e.clientX < screenSize().w * 0.5) this.grip(e);
    };
    this.root.addEventListener("pointerdown", start);
    document.getElementById("game")!.addEventListener("pointerdown", start);
    // In practice the game is a small window, and the thumb rests on the panel next to it.
    document.addEventListener("pointerdown", (e) => {
      if (!frame.on || e.pointerType === "mouse" || this.root.hidden || e.clientX > screenSize().w * 0.5 || (e.target as HTMLElement).closest?.("body, button, a, input, select, textarea")) return;
      e.preventDefault(); this.grip(e);
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { if (e.movementX || e.movementY) this.set(false); return; }
      const w = this.wheel;
      // The screen turned: the thumb is somewhere else now, and that is the new middle.
      if (w?.id === e.pointerId && this.turned) { this.turned = false; this.wheel = null; this.grip(e); return; }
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
    addEventListener("resize", () => { this.stale = true; const wide = innerWidth > innerHeight; if (wide !== this.wide) { this.wide = wide; this.turned = !!this.wheel; if (this.wheel) this.wheel.x = this.wheel.y = 0; this.down.clear(); this.paint(); } });
    addEventListener("pad-on", () => this.set(false));
    if (matchMedia("(pointer: coarse)").matches) this.set(true);
  }
  /** The button at this place, also a little next to it. */
  private at(x: number, y: number): Name | null {
    let best: Name | null = null, least = 1.28;
    this.stale = true; this.measure();
    for (const b of this.spots) { const d = Math.hypot(x - b.x, y - b.y) / (b.r || 1); if (d < least) { least = d; best = b.n; } }
    return best;
  }
  private wide = innerWidth > innerHeight; private turned = false;
  private measure(): void {
    if (!this.stale) return; this.stale = false;
    this.spots = (Object.entries(this.buttons) as [Name, HTMLElement][]).map(([n, b]) => { const r = b.getBoundingClientRect(); return { n, x: r.x + r.width / 2, y: r.y + r.height / 2, r: r.width / 2 }; });
    const { base } = this; this.home = { x: base.offsetLeft + base.offsetWidth / 2, y: base.offsetTop + base.offsetHeight / 2 };
  }
  /** The left thumb takes the wheel. */
  private grip(e: PointerEvent): void {
    const { x, y } = pointed(e), low = (frame.on ? screenSize().h - frame.y : innerHeight) - ROOM;
    this.wheel ??= { id: e.pointerId, ox: x, oy: Math.min(y, low), x: 0, y: 0 };
  }
  /** Writes a style, when it is another one than before. */
  private style(e: HTMLElement, key: string, name: string, value: string): void { if (this.wrote[key] !== value) { this.wrote[key] = value; e.style.setProperty(name, value); } }
  private press(id: number, n: Name): void { this.down.set(id, n); this.tapped.add(n); this.paint(); }
  private paint(): void { const on = new Set(this.down.values()); for (const [n, b] of Object.entries(this.buttons)) b.classList.toggle("down", on.has(n as Name)); }
  private set(on: boolean): void { if (on === this.active) return; this.active = on; this.release(); document.body.classList.toggle("touch", on); this.onChange(on); }
  private release(): void { this.wheel = null; this.down.clear(); this.tapped.clear(); this.paint(); }

  /** A thumb on the wheel takes priority, also when the thumb is centred for braking. */
  steering(tilt: number): number { return this.wheel ? this.steer : tilt; }
  get steer(): number { const x = this.wheel?.x ?? 0, a = Math.abs(x); return a < DEAD ? 0 : Math.sign(x) * Math.min(1, ((a - DEAD) / (1 - DEAD)) ** 1.25); }
  get brake(): boolean { return (this.wheel?.y ?? 0) > BRAKE; }
  held(n: Name): boolean { return this.tapped.has(n) || [...this.down.values()].includes(n); }
  /** Call after each step. */
  used(): void { this.tapped.clear(); }
  /** Says below the stick that you can pull it, for who does not know yet. */
  teach(on: boolean): void { this.base.classList.toggle("teach", on); }

  /** Call once per frame. `ready`: there is enough in the battery to boost. How much there is, the bar around your car says. */
  update(visible: boolean, ready: boolean, item: boolean, tilt: number): void {
    const hide = !this.active || !visible; if (this.root.hidden !== hide) { this.root.hidden = hide; this.stale = true; }
    if (this.root.hidden) { if (this.wheel || this.down.size) this.release(); return; }
    this.measure();
    const { base, wheel: w } = this;
    base.classList.toggle("live", !!w); base.classList.toggle("brake", this.brake);
    // The window of the practice has little room, so there the stick stays inside it.
    const ox = w ? (frame.on ? Math.max(48, w.ox) : w.ox) : 0, oy = w ? (frame.on ? Math.min(innerHeight - 60, w.oy) : w.oy) : 0;
    this.style(base, "base", "translate", w ? `${Math.round(ox - this.home.x)}px ${Math.round(oy - this.home.y)}px` : "none");
    this.style(this.knob, "knob", "translate", w ? `${Math.round(Math.max(-1, Math.min(1, w.x)) * REACH)}px ${Math.round(Math.max(-0.3, Math.min(1, w.y)) * REACH)}px` : tilt ? `${Math.round(tilt * REACH)}px 0` : "none");
    this.style(this.buttons.boost, "ready", "--ready", ready ? "100%" : "0%");
    this.buttons.item.classList.toggle("wait", !item);
  }
}

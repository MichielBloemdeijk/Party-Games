import type { Heli, Player } from "../schema.ts";
import { ABILITY_NAMES, abilityOf } from "../abilities.ts";
import { classFor, refills } from "../goals.ts";
import { RIDE } from "../move.ts";
import { HELD, REWARD_NAMES, canExitHeli, magazineOf } from "../streaks.ts";
import type { Content } from "../spec.ts";
import { autoGun } from "./assist.ts";
import type { Looker } from "./controls.ts";
import { el } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";
import { sign, type Sign } from "../../../core/client/game-signs.ts";
import { SIGN } from "./gifts.ts";
import { TRICK } from "./tricks.ts";

/** The biggest reward that somebody kept, as a number for `cmd.use`. */
export const best = (held: number): number => (held ? 32 - Math.clz32(held) : 0);
/** Somebody who sits low. */
const LOW = '<circle cx="14.500" cy="6" r="4"/><path d="M13 11c-4.500-1-8.500 1-9 6l-.5 4h4l.6-3.500 4.400 1.200V21h7.500v-3h-4v-3l-1-4z"/>';
const SIGNS: Partial<Record<Action, string>> = { a: "shoot", jump: "jump", duck: LOW, dash: "dash", b: "bomb", zoom: "aim", barrier: "cover", reload: "turn", use: "star" };
const REACH = 56, NAMES = { a: "Shoot", jump: "Jump", duck: "Crouch", dash: "Dash", b: "", zoom: "Aim", leanL: "◀ Lean", leanR: "Lean ▶", barrier: "Bunker", reload: "Reload", use: "", trick: "" } as const;
type Action = keyof typeof NAMES;

/**
 * Touch controls: left thumb moves, dragging anywhere on the right looks around. Drag on the big button to keep looking while aiming or shooting.
 * They appear when the screen is touched and disappear when a mouse or keyboard is used.
 */
export class Touch {
  active = false;
  aimOnly = false;
  private root = document.getElementById("touch")!;
  private base = el("div", { className: "stick left" }, el("i"));
  private buttons = {} as Record<Action, HTMLElement>;
  private move: { id: number; ox: number; oy: number; x: number; y: number } | null = null;
  private looks = new Map<number, { x: number; y: number }>();
  private held = new Map<number, Action>();
  private tapped = new Set<string>();
  private crouched = false;
  private zoomed = false;
  private onChange: (on: boolean) => void;

  constructor(look: Looker, onChange: (on: boolean) => void) {
    this.onChange = onChange;
    this.root.append(this.base);
    for (const k of Object.keys(NAMES) as Action[]) {
      const b = (this.buttons[k] = el("div", { className: `act ${k}` }, el("span", {}, NAMES[k]), ...(SIGNS[k] ? [sign(SIGNS[k])] : [])));
      this.root.append(b);
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        this.set(e.pointerType !== "mouse");
        this.tapped.add(k);
        if (k === "jump" || k === "dash") this.crouched = false;
        if (k === "duck") this.crouched = !this.crouched;
        if (k === "zoom") this.zoomed = !this.zoomed;
        b.classList.add("down");
        this.held.set(e.pointerId, k);
        this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
      });
    }
    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (pointed(e).x < innerWidth * 0.42 && !this.move) this.move = { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0 };
      else this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { if (e.movementX || e.movementY) this.set(false); return; }
      if (this.move?.id === e.pointerId) { this.move.x = (e.clientX - this.move.ox) / REACH; this.move.y = (e.clientY - this.move.oy) / REACH; }
      const l = this.looks.get(e.pointerId);
      if (l) { look.turn(e.clientX - l.x, e.clientY - l.y, 0.006); l.x = e.clientX; l.y = e.clientY; }
    });
    const end = (e: PointerEvent) => {
      if (this.move?.id === e.pointerId) this.move = null;
      this.looks.delete(e.pointerId);
      const k = this.held.get(e.pointerId);
      if (k) { this.held.delete(e.pointerId); this.buttons[k].classList.remove("down"); }
    };
    addEventListener("pointerup", end);
    addEventListener("pointercancel", end);
    addEventListener("pointerdown", (e) => this.set(e.pointerType !== "mouse"), true);
    addEventListener("keydown", (e) => { if (/^(Key[WASD]|Arrow)/.test(e.code) && !(e.target as HTMLElement).matches?.("input, textarea")) this.set(false); });
    addEventListener("pad-on", () => this.set(false));
    if (matchMedia("(pointer: coarse)").matches) this.set(true);
  }

  private set(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.move = null; this.looks.clear(); this.held.clear(); this.tapped.clear(); this.crouched = this.zoomed = false;
    document.body.classList.toggle("touch", on);
    this.onChange(on);
  }

  get looking(): boolean {
    for (const id of this.looks.keys()) {
      const k = this.held.get(id);
      if (!k || k === "a" || k === "zoom") return true;
    }
    return false;
  }

  axis(): { f: number; r: number } {
    if (!this.move) return { f: 0, r: 0 };
    const d = Math.hypot(this.move.x, this.move.y);
    return d < 0.18 ? { f: 0, r: 0 } : { f: -this.move.y / Math.max(1, d), r: this.move.x / Math.max(1, d) };
  }
  down(k: string): boolean {
    if (k === "a" && this.aimOnly) return false;
    if (k === "duck") return this.crouched;
    if (k === "zoom") return this.zoomed;
    // The next reward or "Get out" takes over the same button. It needs a new tap.
    if (k === "use" || k === "trick") return this.tapped.has(k);
    return this.tapped.has(k) || [...this.held.values()].includes(k as Action);
  }
  stand(): void { this.crouched = this.zoomed = false; }
  lean(): number { return this.zoomed ? Number(this.down("leanR")) - Number(this.down("leanL")) : 0; }
  used(): void { this.tapped.clear(); }

  update(self: Player, content: Content, visible: boolean, showFire = false, flight?: Heli): void {
    this.root.hidden = !this.active || !visible;
    if (this.root.hidden) return;
    const C = classFor(content, self), w = content.weapons[self.a.weapon], second = content.weapons[self.b.weapon], cd = content.world.main.cooldownScale, m = this.move;
    const knob = this.base.firstElementChild as HTMLElement, d = m ? Math.max(1, Math.hypot(m.x, m.y)) : 1;
    this.base.classList.toggle("live", !!m);
    // The thumb can start anywhere on the left. Keep the indicator clear of the buttons.
    const travel = 28;
    knob.style.translate = m ? `${(m.x / d) * travel}px ${(m.y / d) * travel}px` : "";
    const size = w?.magazine ? magazineOf(self, w, second, content.streaks.main) : 0, canReload = !!size && refills(content, self);
    this.aimOnly = !showFire && !self.ride && autoGun(w) && w.zoom > 1;
    const { aimOnly } = this;
    const ammo = self.a.reload > 0 ? "…" : String(self.a.ammo), fill = size ? self.a.ammo / size : 1;
    this.buttons.zoom.classList.toggle("primary", aimOnly);
    this.show("a", aimOnly ? "" : size ? ammo : "Shoot", fill);
    const low = !!size && self.a.ammo <= size / 4;
    this.buttons.a.classList.toggle("low", low);
    this.buttons.zoom.classList.toggle("low", aimOnly && low);
    this.buttons.reload.hidden = !canReload;
    this.buttons.reload.classList.toggle("needed", canReload && self.a.reload <= 0 && low);
    this.buttons.dash.classList.toggle("needed", !!size && !canReload && !self.a.ammo && self.dashCd <= 0);
    this.show("b", second ? second.name.split(" ").pop()! : "", second && !self.extra ? 1 - self.b.cd / Math.max(0.01, cd / second.fireRate) : 1);
    this.show("barrier", C?.barrierMax ? "Bunker" : "", 1 - self.barrierCd / Math.max(0.01, (C?.barrierCooldown ?? 1) * cd));
    this.show("dash", "Dash", 1 - self.dashCd / Math.max(0.01, (C?.dashCooldown ?? 1) * cd));
    // With something to steer there is less to do: go faster or shoot, aim, and get out.
    this.draw(self.ride === RIDE.missile ? "launch" : "shoot");
    if (self.ride) {
      const heli = self.ride === RIDE.heli; this.buttons.a.classList.remove("low"); this.buttons.reload.hidden = true;
      this.show("a", heli ? "Shoot" : "Faster", 1); if (heli) this.gives("heli"); this.show("use", heli && canExitHeli(flight, content.streaks.main) ? "Get out" : "", 1); this.show("zoom", heli ? (this.zoomed ? "Lower" : "Aim") : "", 1);
      for (const k of ["b", "barrier", "dash", "jump", "duck", "leanL", "leanR", "trick"] as const) this.show(k, "", 1);
      return;
    }
    this.show("jump", "Jump", 1);
    const trick = abilityOf(self.ability);
    if (trick && this.trick !== trick) { this.trick = trick; const b = this.buttons.trick, s = sign(TRICK[trick]); if (b.childElementCount > 1) b.lastElementChild!.replaceWith(s); else b.append(s); }
    this.show("trick", trick ? ABILITY_NAMES[trick].split(" ").pop()! : "", 1);
    if (self.held) this.gives(HELD[best(self.held) - 1]);
    this.show("use", self.held ? REWARD_NAMES[HELD[best(self.held) - 1]] : "", 1);
    const zoom = this.zoomed ? "Lower" : "Aim";
    this.show("zoom", aimOnly && size ? zoom + " " + ammo : (w?.zoom ?? 1) > 1 ? zoom : "", aimOnly ? fill : 1);
    for (const [k, name] of [["leanL", "◀ Lean"], ["leanR", "Lean ▶"]] as const) this.show(k, this.zoomed && content.world.main.leanDistance ? name : "", 1);
    this.show("duck", this.crouched ? "Stand" : "Crouch", 1);
  }
  /** The picture on the big button. */
  private draw(name: "shoot" | "launch"): void {
    if (this.drawn === name) return;
    this.drawn = name; this.buttons.a.lastElementChild!.replaceWith(sign(name));
  }
  private drawn = "shoot";
  /** The button for what you earned looks like what it gives. */
  private gives(r: (typeof HELD)[number]): void {
    if (this.gift === r) return;
    this.gift = r; const b = this.buttons.use, s = sign(SIGN[r] as Sign); if (b.childElementCount > 1) b.lastElementChild!.replaceWith(s); else b.append(s);
  }
  private gift = ""; private trick = "";
  private show(k: Action, name: string, ready: number): void {
    const b = this.buttons[k], r = Math.max(0, Math.min(1, ready));
    b.hidden = !name;
    if (b.firstElementChild!.textContent !== name) b.firstElementChild!.textContent = name;
    b.style.setProperty("--ready", `${Math.round(r * 100)}%`);
    b.classList.toggle("wait", r < 1);
  }
}

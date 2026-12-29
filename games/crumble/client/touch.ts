import type { Content } from "../spec.ts";
import type { GameState, Player } from "../schema.ts";
import { el } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";

interface Vec { x: number; y: number }
interface Stick { id: number; ox: number; oy: number; x: number; y: number; t: number; moved: boolean }
type Button = "b" | "barrier" | "dash";
type Action = "a" | Button;
const BUTTONS = ["b", "barrier", "dash"] as const;

const REACH = 56; // px from the centre to full tilt
const DEAD = 0.18;
const FIRE_AT = 0.4;
const DRAG_AT = 0.35; // buttons need a clear drag, so a sloppy tap stays a tap
const HOLD = 180; // ms a press is remembered, so tapping slightly before a cooldown ends still works

/**
 * Twin-stick controls. They appear when the screen is touched and disappear when a mouse or keyboard is used.
 * Left thumb moves. Right thumb aims and shoots. Buttons pick a direction themselves when tapped, or can be dragged to choose one.
 */
export class Touch {
  active = false;
  /** What each held button would do right now, relative to the player. Dash and barrier are directions, b is a landing point. */
  held: Partial<Record<Button, Vec>> = {};
  private root = document.getElementById("touch")!;
  private move: Stick | null = null;
  private aim: Stick | null = null;
  private drags: Partial<Record<Button, Stick>> = {};
  private wait: Record<Button, number> = { b: 0, barrier: 0, dash: 0 };
  private facing: Vec = { x: 1, y: 0 };
  private shots = new Map<Action, { aim: Vec; until: number }>();
  private bases: Record<"move" | "aim", { base: HTMLElement; knob: HTMLElement }>;
  private buttons = {} as Record<"b" | "barrier" | "dash", HTMLElement>;
  private range = 8;
  private near: Vec | null = null;
  private rescue = false;
  private onChange: (on: boolean) => void;

  constructor(onChange: (on: boolean) => void) {
    this.onChange = onChange;
    const stick = (side: string) => {
      const knob = el("i"), base = el("div", { className: `stick ${side}` }, knob);
      this.root.append(base);
      return { base, knob };
    };
    this.bases = { move: stick("left"), aim: stick("right") };
    for (const k of BUTTONS) {
      const b = el("div", { className: `act ${k}` }, el("span"));
      this.buttons[k] = b;
      this.root.append(b);
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation();
        e.preventDefault();
        this.enable(e);
        // In the air every frame counts. A thumb can stay down until safely back.
        if (k === "dash" && this.rescue) { this.fire(k, this.unit(this.vec(this.move) ?? this.facing)); return; }
        b.classList.add("down");
        this.drags[k] ??= this.start(e);
      });
    }

    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      this.enable(e);
      const left = pointed(e).x < innerWidth / 2;
      if (left && !this.move) this.move = this.start(e);
      else if (!left && !this.aim) this.aim = this.start(e);
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { if (e.movementX || e.movementY) this.set(false); return; }
      for (const s of [this.move, this.aim, ...Object.values(this.drags)]) {
        if (s?.id !== e.pointerId) continue;
        s.x = (e.clientX - s.ox) / REACH;
        s.y = (e.clientY - s.oy) / REACH;
        if (Math.hypot(s.x, s.y) > (s === this.move || s === this.aim ? DEAD : DRAG_AT)) s.moved = true;
      }
    });
    const end = (e: PointerEvent, cancelled: boolean) => {
      if (this.move?.id === e.pointerId) this.move = null;
      if (this.aim?.id === e.pointerId) {
        // A quick tap shoots at the nearest enemy.
        if (!cancelled && !this.aim.moved && performance.now() - this.aim.t < 250) this.fire("a", this.near ?? this.ahead(), 130);
        this.aim = null;
      }
      for (const k of BUTTONS) {
        const s = this.drags[k];
        if (s?.id !== e.pointerId) continue;
        const v = this.choice(k, s);
        delete this.drags[k];
        this.buttons[k].classList.remove("down");
        if (!cancelled && v && this.wait[k] * 1000 < HOLD) this.fire(k, v);
      }
    };
    addEventListener("pointerup", (e) => end(e, false));
    addEventListener("pointercancel", (e) => end(e, true));
    addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") this.set(false); else this.enable(e); }, true);
    addEventListener("keydown", (e) => { if (/^(Key[WASD]|Arrow)/.test(e.code) && !(e.target as HTMLElement).matches?.("input, textarea")) this.set(false); });
    addEventListener("pad-on", () => this.set(false));
    addEventListener("blur", () => this.release());
    if (matchMedia("(pointer: coarse)").matches) this.set(true);
  }

  private enable(e: PointerEvent): void { if (e.pointerType !== "mouse") this.set(true); }
  private set(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.release();
    document.body.classList.toggle("touch", on);
    this.onChange(on);
  }
  /** Lets go of everything. */
  release(): void { this.move = this.aim = null; this.drags = {}; this.held = {}; this.shots.clear(); for (const b of Object.values(this.buttons)) b.classList.remove("down"); }
  private start(e: PointerEvent): Stick { return { id: e.pointerId, ox: e.clientX, oy: e.clientY, x: 0, y: 0, t: performance.now(), moved: false }; }
  private vec(s: Stick | null): Vec | null {
    if (!s) return null;
    const d = Math.hypot(s.x, s.y);
    if (d < DEAD) return null;
    return { x: s.x / Math.max(1, d), y: s.y / Math.max(1, d) };
  }
  /** Turns a stick position into a point within the weapon's range. */
  private far(v: Vec): Vec { return { x: v.x * this.range, y: v.y * this.range }; }
  private ahead(): Vec { return { x: this.facing.x * 5, y: this.facing.y * 5 }; }
  /** Where a held button points: the drag, or a sensible default until it is dragged. Null means dragged back to cancel. */
  private choice(k: Button, s: Stick): Vec | null {
    const v = this.vec(s);
    if (s.moved) return v && (k === "b" ? this.far(v) : this.unit(v));
    if (k === "dash") return this.unit(this.vec(this.move) ?? this.facing);
    if (k === "b") return this.near ?? this.ahead();
    return this.unit(this.vec(this.aim) ?? this.near ?? this.facing);
  }
  private unit(v: Vec): Vec { const d = Math.hypot(v.x, v.y) || 1; return { x: v.x / d, y: v.y / d }; }

  private fire(k: Action, aim: Vec, ms = HOLD): void { this.shots.set(k, { aim, until: performance.now() + ms }); }

  /** A dash goes the way you move, so a dash button briefly takes over the movement. */
  axis(): Vec { return this.shots.get("dash")?.aim ?? this.vec(this.move) ?? { x: 0, y: 0 }; }

  /** Call once per frame, before the steps. Returns the aim point relative to the player. */
  update(state: GameState, content: Content, self: Player, at: Vec, enemies: Player[], visible: boolean): Vec {
    this.root.hidden = !this.active || !visible;
    if (!visible) this.release();
    this.rescue = self.alive && self.air > 0 && self.dashCd <= 0 && self.fall < content.world.main.edgeSave;
    this.root.classList.toggle("learn", state.phase === "playing" && state.timer < 9 && !self.ghost && self.giant <= 0);
    const second = content.weapons[self.b?.weapon ?? ""], C = content.classes[self.cls], cd = content.world.main.cooldownScale;
    this.range = second?.range ?? 8;

    let best = 16;
    this.near = null;
    for (const p of enemies) {
      const d = Math.hypot(p.x - at.x, p.y - at.y);
      if (d < best && d > 0.01) { best = d; this.near = { x: p.x - at.x, y: p.y - at.y }; }
    }
    const aim = this.vec(this.aim), move = this.vec(this.move);
    if (self.barrierCd > this.wait.barrier) this.done("barrier");
    this.wait = { b: self.b?.cd ?? 0, barrier: self.barrierCd, dash: self.dashCd };

    const v = aim ?? move;
    if (v) { const d = Math.hypot(v.x, v.y); this.facing = { x: v.x / d, y: v.y / d }; }
    this.held = {};
    for (const k of BUTTONS) { const s = this.drags[k], c = s && this.choice(k, s); if (c) this.held[k] = c; }

    if (!this.root.hidden) {
      for (const [k, s] of [["move", this.move], ["aim", this.aim]] as const) {
        const { base, knob } = this.bases[k], p = this.vec(s) ?? { x: 0, y: 0 };
        base.classList.toggle("live", !!s);
        const o = s && pointed({ clientX: s.ox, clientY: s.oy });
        base.style.translate = o ? `${o.x - base.offsetLeft - base.offsetWidth / 2}px ${o.y - base.offsetTop - base.offsetHeight / 2}px` : "";
        knob.style.translate = `${p.x * REACH}px ${p.y * REACH}px`;
      }
      const gun = content.weapons[self.a?.weapon ?? ""];
      this.text(this.bases.aim.knob, self.giant > 0 ? "Slam" : self.ghost || !gun?.magazine ? "" : self.a.reload > 0 ? "…" : String(self.a.ammo));
      this.button("b", self.ghost || self.giant > 0 ? "" : second?.name ?? "", second ? (second.magazine > 0 ? (self.b.reload > 0 ? 1 - self.b.reload / Math.max(0.01, second.reload * cd) : 1) : 1 - self.b.cd / Math.max(0.01, cd / second.fireRate)) : 0);
      this.button("barrier", C?.barrierMax && !self.ghost && self.giant <= 0 ? "Wall" : "", 1 - self.barrierCd / Math.max(0.01, (C?.barrierCooldown ?? 1) * cd));
      this.button("dash", self.ghost ? "Boo!" : "Dash", 1 - self.dashCd / Math.max(0.01, (self.ghost ? content.world.main.ghostCooldown : C?.dashCooldown ?? 1) * cd));
    }

    const shot = this.aimed();
    if (shot) { const v = this.shots.get(shot)!.aim; return shot === "barrier" ? { x: v.x * 5, y: v.y * 5 } : v; }
    if (aim) return { x: aim.x * 9, y: aim.y * 9 };
    return (this.drags.b?.moved && this.held.b) || this.ahead();
  }

  /** Only one action can use the aim at a time. The others wait their turn. */
  private aimed(): Action | undefined { return (["b", "barrier", "a"] as const).find((k) => this.shots.has(k)); }

  down(k: string): boolean {
    const first = this.aimed();
    if (k !== "dash" && first && first !== k) return false;
    const s = this.shots.get(k as Action);
    if (s) {
      if (performance.now() > s.until) { this.shots.delete(k as Action); return false; }
      return true;
    }
    const v = k === "a" ? this.vec(this.aim) : null;
    return !!v && Math.hypot(v.x, v.y) > FIRE_AT;
  }
  /** Call when the server confirms an action, so one tap never fires twice. */
  done(k: Action): void { this.shots.delete(k); }

  private text(e: Element, t: string): void { if (e.textContent !== t) e.textContent = t; }
  private button(k: "b" | "barrier" | "dash", name: string, ready: number): void {
    const b = this.buttons[k], r = Math.max(0, Math.min(1, ready));
    b.hidden = !name;
    this.text(b.firstElementChild!, name);
    b.style.setProperty("--ready", `${Math.round(r * 100)}%`);
    b.classList.toggle("wait", r < 1);
  }
}

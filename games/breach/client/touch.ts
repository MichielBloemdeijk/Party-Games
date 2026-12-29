import { el, setText } from "../../../core/client/dom.ts";
import { pointed } from "../../../core/client/frame.ts";

interface Vec { x: number; y: number }
interface Thumb { id: number; ox: number; oy: number; x: number; y: number; at: number; moved: boolean }
type Button = "dash" | "shoot" | "bomb";
const BUTTONS = ["dash", "shoot", "bomb"] as const;

/** Pixels from the middle to the edge of a stick. */
const REACH = 52;
const DEAD = 0.18, DIG_AT = 0.45, DRAG_AT = 0.35;
/** How long a tap is held down for the server, in ms. */
const HOLD = 180;
/** A dragged shot this close to somebody, in radians, goes right at them. A thumb is less precise than a mouse. */
const SNAP = 0.2;

export interface Around {
  /** Everybody you can hit and see, relative to you. */
  enemies: Vec[];
  /** Who of them an arrow or a bomb gets to from here. */
  targets: Record<"shoot" | "bomb", Vec[]>;
  /** Something is being placed: the buttons then place it and stop. */
  building: boolean; reach: number;
  bow: boolean; bombs: number; flying: number; throwing: number; dashing: number;
  words: Record<Button, string>;
}

const size = (v: Vec) => Math.hypot(v.x, v.y);
const unit = (v: Vec): Vec => { const d = size(v) || 1; return { x: v.x / d, y: v.y / d }; };
const times = (v: Vec, n: number): Vec => ({ x: v.x * n, y: v.y * n });

/**
 * Two sticks and four buttons, for phones and tablets. They come when the screen is touched, and go when a mouse is used.
 * The left thumb walks. The right one aims, and digs and fights when it goes further. A button that is tapped picks
 * the closest enemy, and one that is dragged goes where you drag it.
 */
export class Touch {
  active = false;
  /** Where the button that is being dragged goes, relative to you. Null when nothing is dragged, or it would be cancelled. */
  aiming: { what: "shoot" | "bomb"; to: Vec } | null = null;
  /** A tap on the map, for placing a building there. */
  onTap: (x: number, y: number) => void = () => {};
  onPlace: () => void = () => {};
  onStop: () => void = () => {};
  onMake: () => void = () => {};
  private root = document.getElementById("touch")!;
  private walk: Thumb | null = null;
  private aim: Thumb | null = null;
  private drags: Partial<Record<Button, Thumb>> = {};
  private shots = new Map<Button | "use", { to: Vec; until: number; dragged?: boolean }>();
  private facing: Vec = { x: 1, y: 0 };
  private around: Around = { enemies: [], targets: { shoot: [], bomb: [] }, building: false, reach: 3, bow: false, bombs: 0, flying: 9, throwing: 7, dashing: 0, words: { dash: "", shoot: "", bomb: "" } };
  private sticks = { walk: this.stick("left"), aim: this.stick("right") };
  private buttons = { dash: this.act("dash"), shoot: this.act("shoot"), bomb: this.act("bomb") };

  private make = this.act("make" as Button);
  /** What the button of the forge says. */
  makes(word: string): void { setText(this.make.firstElementChild!, word); this.make.hidden = !word || this.around.building; }

  constructor() {
    this.make.addEventListener("pointerdown", (e) => { e.stopPropagation(); e.preventDefault(); this.release(); this.onMake(); });
    for (const k of BUTTONS) {
      const b = this.buttons[k];
      b.addEventListener("pointerdown", (e) => {
        e.stopPropagation(); e.preventDefault();
        b.classList.add("down");
        if (this.around.building && k !== "dash") { if (k === "shoot") this.onPlace(); else this.onStop(); return; }
        this.drags[k] ??= this.start(e);
      });
    }
    this.root.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      (document.activeElement as HTMLElement | null)?.blur();
      if (pointed(e).x < innerWidth / 2) this.walk ??= this.start(e); else this.aim ??= this.start(e);
    });
    addEventListener("pointermove", (e) => {
      if (e.pointerType === "mouse") { if (e.movementX || e.movementY) this.set(false); return; }
      for (const s of [this.walk, this.aim, ...Object.values(this.drags)]) {
        if (s?.id !== e.pointerId) continue;
        const at = pointed(e); s.x = (at.x - s.ox) / REACH; s.y = (at.y - s.oy) / REACH;
        if (size(s) > (s === this.walk || s === this.aim ? DEAD : DRAG_AT)) s.moved = true;
      }
    });
    addEventListener("pointerup", (e) => this.end(e, false));
    addEventListener("pointercancel", (e) => this.end(e, true));
    addEventListener("pointerdown", (e) => this.set(e.pointerType !== "mouse"), true);
    addEventListener("blur", () => this.release());
    addEventListener("pad-on", () => this.set(false));
    if (matchMedia("(pointer: coarse)").matches) this.set(true);
  }
  private stick(side: string): { base: HTMLElement; knob: HTMLElement } {
    const knob = el("i"), base = el("div", { className: `stick ${side}` }, knob);
    this.root.append(base);
    return { base, knob };
  }
  private act(k: Button): HTMLElement { const b = el("div", { className: `act ${k}` }, el("span")); this.root.append(b); return b; }
  private set(on: boolean): void {
    if (on === this.active) return;
    this.active = on;
    this.release();
    document.body.classList.toggle("touch", on);
  }
  /** Lets go of everything. */
  release(): void { this.walk = this.aim = null; this.drags = {}; this.shots.clear(); for (const b of Object.values(this.buttons)) b.classList.remove("down"); }
  private start(e: PointerEvent): Thumb { const at = pointed(e); return { id: e.pointerId, ox: at.x, oy: at.y, x: 0, y: 0, at: performance.now(), moved: false }; }
  private end(e: PointerEvent, cancelled: boolean): void {
    for (const k of BUTTONS) {
      const s = this.drags[k];
      if (s?.id !== e.pointerId) continue;
      const to = this.target(k, s);
      delete this.drags[k];
      if (!cancelled && to) this.shots.set(k, { to, until: performance.now() + HOLD, dragged: s.moved });
    }
    for (const b of Object.values(this.buttons)) b.classList.remove("down");
    for (const which of ["walk", "aim"] as const) {
      const s = this[which];
      if (s?.id !== e.pointerId) continue;
      this[which] = null;
      if (cancelled || s.moved || performance.now() - s.at > 250) continue;
      if (this.around.building) { const at = pointed(e); this.onTap(at.x, at.y); }
      else if (which === "aim") this.shots.set("use", { to: this.closest(this.around.enemies, 3) ?? this.ahead(), until: performance.now() + HOLD });
    }
  }

  private lean(s: Thumb | null): Vec | null { const d = s ? size(s) : 0; return s && d >= DEAD ? { x: s.x / Math.max(1, d), y: s.y / Math.max(1, d) } : null; }
  private ahead(): Vec { return times(this.facing, 5); }
  private closest(who: Vec[], within = Infinity): Vec | null {
    let best: Vec | null = null;
    for (const e of who) if (size(e) < (best ? size(best) : within) && size(e) > 0.01) best = e;
    return best;
  }
  /** Where a button goes. Null when it was dragged and brought back, which cancels it. */
  private target(k: Button, s: Thumb): Vec | null {
    const v = this.lean(s);
    if (k === "dash") return s.moved ? v && unit(v) : unit(this.lean(this.walk) ?? this.facing);
    if (!s.moved) return this.closest(this.around.targets[k]) ?? this.ahead();
    if (!v) return null;
    if (k === "bomb") return times(v, this.around.throwing);
    return this.near(v) ?? times(unit(v), this.around.flying);
  }
  /** Whoever an arrow can hit close to this way. */
  near(v: Vec): Vec | undefined {
    const way = Math.atan2(v.y, v.x), off = (e: Vec) => { const d = Math.atan2(e.y, e.x) - way; return Math.abs(Math.atan2(Math.sin(d), Math.cos(d))); };
    return this.around.targets.shoot.filter((e) => off(e) < SNAP).sort((a, b) => off(a) - off(b))[0];
  }
  /** Only one of these can aim at a time. */
  private first(): "shoot" | "bomb" | "use" | undefined { return (["shoot", "bomb", "use"] as const).find((k) => this.shots.has(k)); }

  /** Which way to walk. A dash goes the way you walk, so it takes over for a moment. */
  axis(): Vec { return this.shots.get("dash")?.to ?? this.lean(this.walk) ?? { x: 0, y: 0 }; }
  /** Where the thumbs want to go, also with a dash that was dragged there. Nowhere when a dash was only tapped. */
  heading(): Vec { const dash = this.shots.get("dash"); return (dash?.dragged ? dash.to : this.lean(this.walk)) ?? { x: 0, y: 0 }; }
  /** The same as a tap on the button for it. */
  dash(): void { this.shots.set("dash", { to: unit(this.lean(this.walk) ?? this.facing), until: performance.now() + HOLD }); }
  down(k: string): boolean {
    const shot = this.shots.get(k as Button), first = this.first();
    if (k !== "dash" && first && first !== k) return false;
    if (shot) return true;
    const v = k === "use" ? this.lean(this.aim) : null;
    return !!v && size(v) > DIG_AT;
  }
  /** Once per frame. Gives the point you aim at, relative to you. */
  update(around: Around, visible: boolean): Vec {
    this.around = around;
    this.root.hidden = !this.active || !visible;
    if (this.root.hidden) this.release();
    for (const [k, s] of this.shots) if (performance.now() > s.until) this.shots.delete(k);
    const aim = this.lean(this.aim), way = aim ?? this.lean(this.walk);
    if (way) this.facing = unit(way);
    for (const [k, s] of [["walk", this.walk], ["aim", this.aim]] as const) {
      const { base, knob } = this.sticks[k], p = this.lean(s) ?? { x: 0, y: 0 };
      base.classList.toggle("live", !!s);
      // It comes to your thumb, but never over the buttons.
      let dx = s ? s.ox - base.offsetLeft - base.offsetWidth / 2 : 0, dy = s ? s.oy - base.offsetTop - base.offsetHeight / 2 : 0;
      if (innerWidth < innerHeight) dy = Math.max(-12, dy); else dx = k === "walk" ? Math.min(4, dx) : Math.max(-4, dx);
      base.style.translate = s ? `${dx}px ${dy}px` : "";
      knob.style.translate = `${p.x * REACH * 0.56}px ${p.y * REACH * 0.56}px`;
    }
    const { building, bow, bombs, words } = around;
    this.button("dash", words.dash, 1 - around.dashing);
    this.button("shoot", building ? "Place" : bow ? words.shoot : "");
    this.button("bomb", building ? "Stop" : bombs ? `×${bombs}` : "");

    const shot = this.first(), dragged = (["shoot", "bomb"] as const).find((k) => this.drags[k]?.moved);
    const to = dragged ? this.target(dragged, this.drags[dragged]!) : null;
    this.aiming = dragged && to ? { what: dragged, to } : null;
    if (shot) return this.shots.get(shot)!.to;
    if (dragged) return to ?? this.ahead();
    // The block right in front of you, or further for who pushes further.
    if (building) return aim ? times(aim, around.reach) : times(this.facing, 1.2);
    return this.ahead();
  }
  private button(k: Button, text: string, ready = 1): void {
    const b = this.buttons[k];
    b.hidden = !text;
    setText(b.firstElementChild!, text);
    b.style.setProperty("--ready", `${Math.round(Math.max(0, Math.min(1, ready)) * 100)}%`);
    b.classList.toggle("wait", ready < 1);
  }
}

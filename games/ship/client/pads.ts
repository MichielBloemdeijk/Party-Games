import { aimStick, findPad, menuButtons, padKeys, padOn, stick } from "../../../core/client/pad.ts";
import { steer } from "../../../core/client/steer.ts";
import type { Looker } from "./input.ts";
import type { Tools } from "./tools.ts";

/**
 * A controller aboard. There are far more things to do than buttons, so only what you do all the time has one, and the rest is on the screen:
 * "Left click" goes to the buttons there, and then the stick chooses one. The round menu and the panels work the same way.
 * While you build the dot in the middle is your hand. From outside there is nothing to walk on, and the left stick moves that dot.
 */
padKeys("ship", [["Jump, ram, use a box", "Space", 0], ["Use", "KeyE", 2], ["Glove, put down, ram", "KeyF", 7], ["Round menu", "KeyC", 3], ["Stand up, go back", "KeyQ", 1], ["Buttons on the screen", "MouseLeft", 4], ["Undo", "KeyZ", 5], ["Take away", "Delete", 6]]);

/** While you build, the lowest and the right button are yes and back, the same way around as in the menu of this controller. */
export function yesAndBack(): [yes: "Space" | "Q", back: "Space" | "Q"] { const pad = findPad(); return pad && menuButtons(pad)[0] === 0 ? ["Space", "Q"] : ["Q", "Space"]; }
/** A window or a row of buttons that the stick goes through. `first` are the buttons to begin with, the best one first. */
export interface Place { root: HTMLElement; first: string; back(): void; /** They come in one by one, so wait for them. */ waits?: boolean }
/** How fast you look around, in radians per second, and how fast the dot goes, in screens per second. */
const YAW = 2.9, PITCH = 1.9, DOT = 0.75;
const ALL = "button:not(:disabled), a[href], input, select, summary";
const shown = (e: HTMLElement): boolean => { const b = e.getBoundingClientRect(); return b.width > 2 && b.height > 2 && e.checkVisibility({ visibilityProperty: true }) && getComputedStyle(e).pointerEvents !== "none"; };
const nameOf = (e: HTMLElement): string => e.ariaLabel || e.textContent || "";
/** Slow for a small push, and quick at the end. */
const gentle = (s: { x: number; y: number }): { x: number; y: number } => { const k = Math.hypot(s.x, s.y) ** 0.8; return { x: s.x * k, y: s.y * k }; };

export class Pads {
  /** The stick goes through the buttons on the screen now. */
  private picks = false;
  private dot = { x: 0.5, y: 0.5 };
  private cross = document.getElementById("cross")!;
  /** What was chosen last, to find it again after a window drew itself anew. */
  private last: { root: HTMLElement; e: HTMLElement; name: string; n: number } | null = null;
  /** The cross of the controller, and when it does its thing again. */
  private held = new Map<string, number>();
  private mode = "";
  private look: Looker; private tools: Tools; private over: () => Place | null | undefined;

  /** `over` gives the window that is open, undefined when there is none, and null when something else reads the controller. */
  constructor(look: Looker, tools: Tools, over: () => Place | null | undefined) {
    this.look = look; this.tools = tools; this.over = over;
    steer({
      root: () => this.place()?.root ?? null,
      first: () => { const p = this.place(); return p && this.first(p, this.all(p)); },
      back: () => this.place()?.back(),
      turn: (d) => { if (this.tools.pop.page) this.tools.pop.turn(d); },
    });
    addEventListener("keyup", (e) => this.held.delete(e.code));
    // Around the ship one choice is enough. While you build you often need the next button too.
    addEventListener("click", () => { if (this.picks && !this.tools.mode) this.picks = false; });
  }
  /** To the buttons on the screen. */
  pick(): void { this.picks = true; this.last = null; }
  private place(): Place | null {
    if (!padOn()) return null;
    const over = this.over(); if (over !== undefined) return over;
    const back = () => { this.picks = false; };
    return !this.picks ? null : this.tools.mode ? { root: document.getElementById("tray")!, first: ".r, button", back } : { root: document.body, first: "#turn, #way, #acts button, #loot, #bar button", back };
  }
  /** The stick is busy with buttons, so nobody walks. */
  get busy(): boolean { return !!this.place(); }
  private all(p: Place): HTMLElement[] { return [...p.root.querySelectorAll<HTMLElement>(ALL)].filter(shown); }
  private first(p: Place, all: HTMLElement[]): HTMLElement | null { for (const s of p.first.split(", ")) { const e = all.find((q) => q.matches(s)); if (e) return e; } return p.waits ? null : all[0] ?? null; }
  /** Always one button that is chosen. Windows here often draw all their buttons again. */
  private keep(): void {
    const p = this.place(), now = document.activeElement as HTMLElement | null, was = this.last;
    if (!p) { if (was) { if (now === was.e) now.blur(); this.last = null; } return; }
    if (now && now !== p.root && now !== document.body && p.root.contains(now) && now.checkVisibility({ visibilityProperty: true })) {
      if (was?.e !== now) this.last = { root: p.root, e: now, name: nameOf(now), n: this.all(p).indexOf(now) };
      return;
    }
    const all = this.all(p), same = was?.root === p.root ? all[was.n] && nameOf(all[was.n]) === was.name ? all[was.n] : all.find((e) => nameOf(e) === was.name) : null, e = same ?? this.first(p, all);
    if (!e) return;
    document.body.classList.add("steered");
    e.focus({ preventScroll: true }); e.scrollIntoView({ block: "nearest", inline: "nearest" });
  }
  /** The trigger, while you build: puts down, chooses, or picks up what is at the dot. */
  pull(): void { const t = this.tools; if (!t.paper && !t.pop.page) t.pull(this.dot.x * innerWidth, this.dot.y * innerHeight); }
  /** Yes or back, while you build. Returns false when this key means something else now. */
  answer(code: string): boolean {
    const t = this.tools; if (!padOn() || !t.free || (code !== "Space" && code !== "KeyQ")) return false;
    if (code.replace("Key", "") === yesAndBack()[0]) this.pull(); else t.back();
    return true;
  }
  /** The cross turns and stretches what you hold, and from outside it zooms. Returns false when it may walk. */
  arrow(code: string, again = false): boolean {
    const t = this.tools, side = code === "ArrowRight" ? 1 : code === "ArrowLeft" ? -1 : 0, up = code === "ArrowUp" ? 1 : code === "ArrowDown" ? -1 : 0;
    if (!padOn() || !t.free || t.paper || (!side && !up) || (!t.holds && !t.round)) return false;
    if (t.holds) t.nudge(side, up, again); else if (up) t.zoom(up > 0 ? 0.94 : 1 / 0.94);
    if (!again) this.held.set(code, performance.now() + 330);
    return true;
  }
  /** Call every frame. `still` is when nobody may look around. */
  update(dt: number, still: boolean): void {
    const t = this.tools, now = performance.now();
    if (t.pop.page || (this.picks && this.mode !== t.mode)) this.picks = false;
    this.mode = t.mode;
    this.keep();
    const free = padOn() && !still && !this.busy, hand = free && t.free && !t.paper;
    const a = free ? aimStick() : null;
    if (a) { const { x, y } = gentle(a); if (t.round) t.turn(-x * YAW * dt, y * PITCH * dt, 1); else this.look.turn(x * YAW * dt, y * PITCH * dt, 1); }
    if (!t.round) this.dot.x = this.dot.y = 0.5;
    else if (hand) { const s = stick(); if (s) { const { x, y } = gentle(s), k = (DOT * dt * innerHeight) / innerWidth; this.dot.x = Math.max(0.02, Math.min(0.98, this.dot.x + x * k)); this.dot.y = Math.max(0.03, Math.min(0.97, this.dot.y + y * DOT * dt)); } }
    const at = padOn() && t.round ? { left: `${this.dot.x * 100}%`, top: `${this.dot.y * 100}%` } : { left: "", top: "" };
    if (this.cross.style.left !== at.left || this.cross.style.top !== at.top) Object.assign(this.cross.style, at);
    if (padOn() && t.free && !t.paper) { t.hover(this.dot.x * innerWidth, this.dot.y * innerHeight); if (t.carries) t.drag(this.dot.x * innerWidth, this.dot.y * innerHeight); }
    if (!hand) { this.held.clear(); return; }
    for (const [code, when] of this.held) if (now > when) { this.held.set(code, now + 80); this.arrow(code, true); }
  }
}

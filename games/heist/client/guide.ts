import { el, setText } from "../../../core/client/dom.ts";
import { again } from "../../../core/client/game-bits.ts";

/** How close it may come to the edge of the window, in pixels. */
const EDGE = 10;
/** The top of the window belongs to the title of the practice. */
const TOP = 56;

/** In practice: a balloon that points at the next thing to do, with the button for it. */
export class Guide {
  private icon = el("i"); private word = el("b"); private hint = el("small"); private box = el("div", { className: "box" }, this.icon, el("span", {}, this.word, this.hint)); private tip = el("u");
  private root = el("div", { id: "guide", hidden: true }, this.tip, this.box);
  private key = ""; private w = 0; private h = 0;
  constructor() { document.getElementById("hud")!.after(this.root); }

  /** `at` is what it points at, in the window, and `lift` how far above that it hangs in a window of 720 pixels high. */
  show(at: { x: number; y: number } | null, lift: number, icon: string, word: string, hint: string, color: string): void {
    if (this.root.hidden !== !at) { this.root.hidden = !at; this.key = ""; }
    if (!at) return;
    const key = [icon.length, word, hint, color, innerWidth].join(), u = Math.max(0.8, Math.min(2, Math.min(innerWidth, innerHeight) / 720));
    if (key !== this.key) { this.key = key; this.icon.innerHTML = `<svg viewBox="0 0 24 24">${icon}</svg>`; setText(this.word, word); setText(this.hint, hint); this.root.style.setProperty("--c", color); again(this.box, "new"); this.w = this.box.offsetWidth; this.h = this.box.offsetHeight; }
    const hop = Math.abs(Math.sin(performance.now() / 250)) * 5, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
    // Above it, and next to the edge when it is outside of the window.
    const x = clamp(at.x, this.w / 2 + EDGE, innerWidth - this.w / 2 - EDGE), y = clamp(at.y - lift * u - this.h / 2 - hop, this.h / 2 + TOP * u, innerHeight - this.h / 2 - EDGE - 14);
    this.box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    const side = Math.abs(at.x - x) > this.w / 2 + 6, to = Math.sign(at.x - x), tx = side ? x + to * (this.w / 2 - 2) : clamp(at.x, x - this.w / 2 + 20, x + this.w / 2 - 20), ty = side ? y : y + this.h / 2 - 2, long = side ? 18 * u : Math.max(14 * u, Math.min(110 * u, at.y - hop - ty));
    this.tip.style.height = `${long.toFixed(1)}px`; this.tip.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${side ? -90 * to : 0}deg)`;
  }
}

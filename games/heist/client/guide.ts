import { el, setText } from "../../../core/client/dom.ts";
import { again } from "../../../core/client/game-bits.ts";

/** How close it may come to the edge of the window, in pixels. */
const EDGE = 10;
/** The top of the window belongs to the title of the practice. */
const TOP = 56;
/** What the thumbs need on a phone: this much of the left, the right and the bottom. */
const LEFT = 170, RIGHT = 220, LOW = 176;

/** In practice: a balloon that points at the next thing to do, with the button for it. */
export class Guide {
  private icon = el("i"); private word = el("b"); private hint = el("small"); private box = el("div", { className: "box" }, this.icon, el("span", {}, this.word, this.hint)); private tip = el("u");
  private root = el("div", { id: "guide", hidden: true }, this.tip, this.box);
  private key = ""; private w = 0; private h = 0;
  constructor() { document.getElementById("hud")!.after(this.root); }

  /**
   * `at` is what it points at, in the window, and `lift` how far above that it hangs in a window of 720 pixels high.
   * `me` is your own head: the balloon goes to the other side of what it is about, so that you always see who you are.
   */
  show(at: { x: number; y: number } | null, lift: number, icon: string, word: string, hint: string, color: string, me?: { x: number; y: number }, touch = false): void {
    if (this.root.hidden !== !at) { this.root.hidden = !at; this.key = ""; }
    if (!at) return;
    const key = [icon.length, word, hint, color, innerWidth].join(), u = Math.max(0.8, Math.min(2, Math.min(innerWidth, innerHeight) / 720));
    if (key !== this.key) { this.key = key; this.icon.innerHTML = `<svg viewBox="0 0 24 24">${icon}</svg>`; setText(this.word, word); setText(this.hint, hint); this.root.style.setProperty("--c", color); again(this.box, "new"); this.w = this.box.offsetWidth; this.h = this.box.offsetHeight; }
    const hop = Math.abs(Math.sin(performance.now() / 250)) * 5, clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(Math.max(a, b), v));
    // Above it, and next to the edge when it is outside of the window.
    const wide = this.w / 2 + EDGE, high = this.h / 2, left = (v: number) => clamp(v, wide, innerWidth - wide);
    let x = left(at.x), low = innerHeight - high - EDGE - 14;
    const over = (y: number) => !!me && Math.abs(x - me.x) < this.w / 2 + 34 * u && y + high > me.y - 58 * u && y - high < me.y + 46 * u;
    const up = () => clamp(at.y - lift * u - high - hop, high + TOP * u, low);
    // Beside it, as high as the thing itself, when there is room for that.
    const aside = at.x + (me && at.x > me.x ? 1 : -1) * (this.w / 2 + 62 * u); let beside = false;
    if (me && over(up())) { x = left(aside); beside = x === aside; }
    if (me && !beside && over(up())) x = left(me.x + (me.x > innerWidth / 2 ? -1 : 1) * (this.w / 2 + 40 * u));
    // Never over the stick and the buttons: that is where the thumb has to go now.
    if (touch && (x - wide < LEFT || x + wide > innerWidth - RIGHT)) low = innerHeight - LOW - high;
    const y = beside ? clamp(at.y + 40 * u, high + TOP * u, low) : up();
    this.box.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) translate(-50%, -50%)`;
    const side = Math.abs(at.x - x) > this.w / 2 + 6, to = Math.sign(at.x - x), tx = side ? x + to * (this.w / 2 - 2) : clamp(at.x, x - this.w / 2 + 20, x + this.w / 2 - 20), ty = side ? y : y + this.h / 2 - 2, long = beside ? (22 + Math.abs(Math.sin(performance.now() / 250)) * 6) * u : side ? 18 * u : Math.max(14 * u, Math.min(110 * u, at.y - hop - ty));
    this.tip.style.height = `${long.toFixed(1)}px`; this.tip.style.transform = `translate(${tx.toFixed(1)}px, ${ty.toFixed(1)}px) rotate(${side ? -90 * to : 0}deg)`;
  }
}

import { $, el, setText } from "../../../core/client/dom.ts";
import "./practice.css";

/** Says on the map what to do now, the first time: a few words with an arrow, and a ring around the thing to tap. */
export class Coach {
  private words = el("b");
  private arrow = el("i");
  private box = el("p", { className: "coach", hidden: true }, this.words, this.arrow);
  private ring = el("i", { className: "coach-ring", hidden: true });
  private w = 0;
  constructor() { $("labels").after(this.ring, this.box); }
  /** `at` is the middle of the thing on the screen, and how big it is. Null when there is nothing to say. */
  show(text: string, at: { x: number; y: number; r: number } | null): void {
    const { box, ring } = this, gone = !at || !text;
    if (box.hidden !== gone) box.hidden = ring.hidden = gone;
    if (gone) { setText(this.words, ""); return; }
    if (this.words.textContent !== text) {
      setText(this.words, text); this.w = box.offsetWidth;
      box.style.animation = "none"; void box.offsetWidth; box.style.animation = "";
    }
    // It never leaves the picture, but the arrow keeps pointing at the right thing.
    const half = this.w / 2 + 8, x = Math.max(half, Math.min(innerWidth - half, at!.x)), r = Math.max(24, at!.r * 1.55);
    box.style.left = `${x.toFixed(1)}px`; box.style.top = `${(at!.y - r - 12).toFixed(1)}px`;
    this.arrow.style.left = `calc(50% + ${(at!.x - x).toFixed(1)}px)`;
    ring.style.left = `${at!.x.toFixed(1)}px`; ring.style.top = `${at!.y.toFixed(1)}px`; ring.style.width = ring.style.height = `${(r * 2).toFixed(0)}px`;
  }
}

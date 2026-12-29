import { $, el, setText } from "../../../core/client/dom.ts";
import "./practice.css";

/** Says on the map what to do now, the first time: a few words with an arrow, and a ring around the thing to tap. */
export class Coach {
  private words = el("b");
  private arrow = el("i");
  private box = el("p", { className: "coach", hidden: true }, this.words, this.arrow);
  private ring = el("i", { className: "coach-ring", hidden: true });
  private w = 0; private h = 0; private top = 0;
  constructor() { $("labels").after(this.ring, this.box); }
  /** `at` is the middle of the thing on the screen, and how big it is. Null when there is nothing to say. `clear` is something that the words may not cover. */
  show(text: string, at: { x: number; y: number; r: number } | null, clear?: { x: number; y: number }): void {
    const { box, ring } = this, gone = !at || !text;
    if (box.hidden !== gone) box.hidden = ring.hidden = gone;
    if (gone) { setText(this.words, ""); return; }
    if (this.words.textContent !== text) {
      setText(this.words, text); this.w = box.offsetWidth; this.h = box.offsetHeight;
      this.top = document.querySelector("#bar")?.getBoundingClientRect().bottom ?? 0;
      box.style.animation = "none"; void box.offsetWidth; box.style.animation = "";
    }
    // It never leaves the picture, but the arrow keeps pointing at the right thing.
    const half = this.w / 2 + 8, x = Math.max(half, Math.min(innerWidth - half, at!.x)), r = Math.max(24, at!.r * 1.55);
    // Close to the top bar there is no room above it, so there the words hang below. The same when they would cover where the ships come from.
    const under = at!.y - r - 12 - this.h < this.top - 6 || (!!clear && Math.abs(clear.x - x) < this.w / 2 + 20 && clear.y < at!.y && clear.y > at!.y - r - this.h - 50);
    box.classList.toggle("under", under);
    box.style.left = `${x.toFixed(1)}px`; box.style.top = `${(under ? at!.y + r + 14 + this.h : at!.y - r - 12).toFixed(1)}px`;
    this.arrow.style.left = `calc(50% + ${(at!.x - x).toFixed(1)}px)`;
    ring.style.left = `${at!.x.toFixed(1)}px`; ring.style.top = `${at!.y.toFixed(1)}px`; ring.style.width = ring.style.height = `${(r * 2).toFixed(0)}px`;
  }
}

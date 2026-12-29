import { el } from "../../../../core/client/dom.ts";
import { again, head, type Someone } from "../../../../core/client/game-bits.ts";

// What just happened between you and somebody else: their face, and a few words. One at a time, for about a second.

export type Mood = "good" | "bad" | "ouch";
export class Moment {
  readonly root = el("div", { className: "race-moment" });
  private left = 0; private rank = 0;
  get on(): boolean { return this.left > 0; }
  /** `rank`: a more important one takes the place of what is there. `ouch` is a face that something just hit. */
  show(who: Pick<Someone, "color" | "skin"> | undefined, text: string, mood: Mood, seconds = 1.1, rank = 1): void {
    if (!who || (this.left > 0.25 && rank < this.rank)) return;
    this.root.replaceChildren(head(who), el("b", {}, text)); this.root.style.setProperty("--c", who.color); this.root.dataset.mood = mood; this.left = seconds; this.rank = rank; again(this.root, "in"); this.root.classList.add("on");
  }
  clear(): void { this.left = 0; this.root.classList.remove("on"); }
  update(dt: number): void { if (this.left > 0 && (this.left -= dt) <= 0) this.clear(); }
}

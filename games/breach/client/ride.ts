import { el, setText } from "../../../core/client/dom.ts";
import { hint } from "../../../core/client/pad.ts";
import { sign } from "../../../core/client/game-signs.ts";

/** Pops up above the mine cart when a dash takes you in, with the key for it. On a phone it is a button. */
export class RideSign {
  private word = el("b"); private key = el("kbd", { className: "gh-key" });
  private root = el("div", { id: "ride", hidden: true }, el("div", {}, this.key, sign("dash"), this.word));
  constructor(go: () => void) {
    document.getElementById("hud")!.after(this.root);
    this.root.addEventListener("pointerdown", (e) => { e.preventDefault(); go(); });
  }
  /** `at` is the top of the cart in the window. */
  show(at: { x: number; y: number } | null, word: string): void {
    if (this.root.hidden !== !at) this.root.hidden = !at;
    if (!at) return;
    setText(this.word, word); setText(this.key, hint("Space"));
    // Above the tag that says how full it is.
    this.root.style.transform = `translate(${at.x.toFixed(1)}px, ${at.y.toFixed(1)}px) translate(-50%, calc(-100% - 16 * var(--u)))`;
  }
}

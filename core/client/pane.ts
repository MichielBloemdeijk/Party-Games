import { el } from "./dom.ts";

/** A window over the game. Escape closes it, and only it. */
export class Pane {
  protected box: HTMLElement;
  constructor(id: string) {
    this.box = el("div", { id, className: "pane", hidden: true });
    document.body.append(this.box);
    // Before the keys of the game itself.
    addEventListener("keydown", (e) => {
      if (e.code === "Escape" && !e.repeat && !this.box.hidden) { this.toggle(false); e.stopImmediatePropagation(); }
    }, true);
  }
  toggle(on = this.box.hidden): void { this.box.hidden = !on; }
  protected fill(...parts: Node[]): void {
    this.box.replaceChildren(...parts, el("button", { className: "close", onclick: () => this.toggle(false) }, "Got it"));
  }
}

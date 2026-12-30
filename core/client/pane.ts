import { el } from "./dom.ts";
import { icon } from "./wardrobe.ts";

const CROSS = '<path d="M4.500 1L12 8.500 19.500 1 23 4.500 15.500 12 23 19.500 19.500 23 12 15.500 4.500 23 1 19.500 8.500 12 1 4.500z"/>';

/** A window over the game. Escape closes it, and only it. */
export class Pane {
  /** Other windows that belong with this one, as tabs under its title. */
  static tabs?: (now: Pane) => Node[];
  protected box: HTMLElement;
  private sheet = el("div", { className: "sheet" });
  constructor(readonly id: string) {
    this.box = el("div", { id, className: "pane", hidden: true });
    document.body.append(this.box);
    // Before the keys of the game itself.
    addEventListener("keydown", (e) => {
      if (e.code === "Escape" && !e.repeat && !this.box.hidden) { this.toggle(false); e.stopImmediatePropagation(); }
    }, true);
  }
  /** The page hears "layer", for the back button of the browser (back.ts). */
  focusTab(): void { this.box.querySelector<HTMLElement>(".kinds-of .on")?.focus({ preventScroll: true }); }
  toggle(on = this.box.hidden): void { this.box.hidden = !on; dispatchEvent(new Event("layer")); }
  /** A title with what there is to choose, which stay where they are, and below them the part that scrolls. */
  protected fill(title: string, tools: Node[], parts: Node[]): void {
    const row = Pane.tabs?.(this) ?? [];
    const at = this.sheet.scrollTop;
    this.sheet.replaceChildren(...parts);
    this.box.replaceChildren(el("header", {}, el("h1", {}, title), ...row, ...tools, el("button", { className: "candy round close", ariaLabel: "Close", tip: "Close", onclick: () => this.toggle(false) }, icon(CROSS))), this.sheet);
    this.sheet.scrollTop = at;
  }
}

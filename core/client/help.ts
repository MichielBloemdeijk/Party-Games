import { joinNow } from "./games.ts";
import { el } from "./dom.ts";
import { save, saved } from "./session.ts";

/** One part of the rules: a heading with a list below it. Items are HTML. */
export type HelpPart = [title: string, items: readonly string[]];

/**
 * A window that explains the game. H and the buttons open and close it, and it opens by itself the first time
 * somebody visits the game. The game brings the text, and can change it at any time.
 */
export class Help {
  private box = el("div", { id: "help", hidden: true });
  private key = "";

  constructor(game: string) {
    document.body.append(this.box);
    // Not in a round of the war or on a visit: there is a clock, and it would cover the game.
    if (!document.body.classList.contains("round") && !saved(`${game}-help`)) {
      save(`${game}-help`, "seen");
      if (!joinNow) this.toggle(true);
    }
    // Before the keys of the game itself, so that Escape only closes this window.
    addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
      if (e.code === "KeyH") this.toggle();
      else if (e.code === "Escape" && !this.box.hidden) { this.toggle(false); e.stopImmediatePropagation(); }
    }, true);
  }
  toggle(on = this.box.hidden): void { this.box.hidden = !on; }
  /** A button that opens it, for the menu or the screen. */
  button(): HTMLButtonElement {
    return el("button", { onclick: (e: Event) => { this.toggle(); (e.currentTarget as HTMLElement).blur(); } }, "How to play", el("span", { className: "key" }, " (H)"));
  }
  set(parts: readonly HelpPart[]): void {
    const key = JSON.stringify(parts);
    if (key === this.key) return;
    this.key = key;
    this.box.replaceChildren(...parts.flatMap(([title, items]) => [el("h2", {}, title), el("ul", {}, ...items.map((t) => el("li", { innerHTML: t })))]), el("button", { className: "close", onclick: () => this.toggle(false) }, "Got it"));
  }
}

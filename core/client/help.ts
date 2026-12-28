import { joinNow } from "./games.ts";
import { el } from "./dom.ts";
import { Pane } from "./pane.ts";
import { save, saved } from "./session.ts";

/** One part of the rules: a heading with a list below it. Items are HTML. */
export type HelpPart = [title: string, items: readonly string[]];

/**
 * A window that explains the game. H and the buttons open and close it, and it opens by itself the first time
 * somebody visits the game. The game brings the text, and can change it at any time.
 */
export class Help extends Pane {
  private key = "";

  constructor(game: string) {
    super("help");
    // Not in a round of the war or on a visit: there is a clock, and it would cover the game.
    if (!document.body.classList.contains("round") && !saved(`${game}-help`)) {
      save(`${game}-help`, "seen");
      if (!joinNow) this.toggle(true);
    }
    addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
      if (e.code === "KeyH") this.toggle();
    }, true);
  }
  /** A button that opens it, for the menu or the screen. */
  button(): HTMLButtonElement {
    return el("button", { onclick: (e: Event) => { this.toggle(); (e.currentTarget as HTMLElement).blur(); } }, "How to play", el("span", { className: "key" }, " (H)"));
  }
  set(parts: readonly HelpPart[]): void {
    const key = JSON.stringify(parts);
    if (key === this.key) return;
    this.key = key;
    this.fill(...parts.flatMap(([title, items]) => [el("h2", {}, title), el("ul", {}, ...items.map((t) => el("li", { innerHTML: t })))]));
  }
}

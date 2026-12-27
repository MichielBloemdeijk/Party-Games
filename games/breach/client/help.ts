import { el } from "../../../core/client/dom.ts";
import { save, saved } from "../../../core/client/session.ts";

/** One part of the rules: a heading with a list below it. Items may contain <b>. */
export type HelpPart = [title: string, items: readonly string[]];

/**
 * A window that explains the game. H and the buttons open and close it, and it opens by itself the first time
 * somebody visits the game. The game brings the text, and can change it at any time.
 */
export class Help {
  private box = el("div", { id: "help", hidden: true });
  private buttons: HTMLButtonElement[] = [];
  private label = "How to play";
  private key = "";

  constructor(game: string) {
    document.body.append(this.box);
    if (!saved(`${game}-help`)) { save(`${game}-help`, "seen"); this.toggle(true); }
    // Before the keys of the game itself, so that Escape only closes this window.
    addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
      if (e.code === "KeyH") this.toggle();
      else if (e.code === "Escape" && !this.box.hidden) { this.toggle(false); e.stopImmediatePropagation(); }
    }, true);
  }
  toggle(on = this.box.hidden): void { this.box.hidden = !on; }
  private text(): string { return matchMedia("(pointer: coarse)").matches ? this.label : `${this.label} (H)`; }
  /** A button that opens it, for the menu or the screen. */
  button(): HTMLButtonElement {
    const b = el("button", { onclick: () => { this.toggle(); b.blur(); } }, this.text());
    this.buttons.push(b);
    return b;
  }
  set(parts: readonly HelpPart[], label = "How to play", close = "Got it"): void {
    const key = JSON.stringify([parts, label, close]);
    if (key === this.key) return;
    this.key = key;
    this.label = label;
    for (const b of this.buttons) b.textContent = this.text();
    this.box.replaceChildren(...parts.flatMap(([title, items]) => [el("h2", {}, title), el("ul", {}, ...items.map((t) => el("li", { innerHTML: t })))]), el("button", { className: "close", onclick: () => this.toggle(false) }, close));
  }
}

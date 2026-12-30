import { el } from "./dom.ts";
import { Pane } from "./pane.ts";
import { save, saved } from "./session.ts";

/** One part of the rules: a heading with a list below it. Items are HTML. */
export type HelpPart = [title: string, items: readonly string[]];

/**
 * A window that explains the game. H and the buttons open and close it. It never opens by itself.
 * The game brings the text, and can change it at any time.
 */
export class Help extends Pane {
  private key = "";
  private page = 0; private seen: () => void;
  private pages: HTMLElement[] = [];

  constructor(game: string) {
    super("help");
    // It never opens by itself: the lobby is full of friends. The question mark there waves at whoever is new.
    this.seen = () => { if (!saved(`${game}-help`)) save(`${game}-help`, "seen"); };
    addEventListener("keydown", (e) => {
      if (e.repeat || e.ctrlKey || e.metaKey || (e.target as HTMLElement).matches?.("input, textarea, select")) return;
      if (e.code === "KeyH") this.toggle();
      else if (!this.box.hidden && (e.code === "ArrowRight" || e.code === "ArrowLeft") && this.pages.length > 1) { this.turn(this.page + (e.code === "ArrowRight" ? 1 : -1)); e.stopImmediatePropagation(); }
    }, true);
  }
  toggle(on = this.box.hidden): void { if (on && this.box.hidden) { this.turn(0); this.seen(); } this.box.hidden = !on; }
  /** Goes to one of the cards. */
  private turn(n: number): void {
    this.page = Math.max(0, Math.min(this.pages.length - 1, n)); this.pages.forEach((p, i) => { p.hidden = i !== this.page; });
    this.box.querySelectorAll<HTMLElement>(".turn button").forEach((b, i) => { b.classList.toggle("on", i === this.page); });
    const next = this.box.querySelector<HTMLButtonElement>(".next"); if (!next) return;
    const had = document.activeElement === next; next.hidden = this.page === this.pages.length - 1;
    // On the last card Next is gone, and with a controller the choice goes to the button that closes.
    if (had && next.hidden && document.body.classList.contains("pad")) this.box.querySelector<HTMLElement>(".close")?.focus({ preventScroll: true });
  }
  /** A button that opens it, for the menu or the screen. */
  button(): HTMLButtonElement {
    return el("button", { onclick: (e: Event) => { this.toggle(); (e.currentTarget as HTMLElement).blur(); } }, "How to play", el("span", { className: "key" }, " (H)"));
  }
  set(parts: readonly HelpPart[]): void {
    const key = JSON.stringify(parts);
    if (key === this.key) return;
    this.key = key;
    this.pages = parts.map(([title, items]) => el("div", { className: "page" }, el("h2", {}, title), el("ul", {}, ...items.map((t) => el("li", { innerHTML: t })))));
    const many = this.pages.length > 1;
    this.box.replaceChildren(...this.pages, el("div", { className: "foot" },
      ...(many ? [el("div", { className: "turn pad-tabs" }, ...parts.map(([title], i) => el("button", { ariaLabel: title, tip: title, onclick: () => this.turn(i) }))), el("button", { className: "candy next", onclick: () => this.turn(this.page + 1) }, "Next")] : []),
      el("button", { className: "candy gold close", onclick: () => this.toggle(false) }, "Got it")));
    this.turn(this.page);
  }
}

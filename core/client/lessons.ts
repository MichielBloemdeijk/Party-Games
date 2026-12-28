import type { Practised } from "../shared/result.ts";
import { el } from "./dom.ts";
import { GAMES } from "./games.ts";
import { Pane } from "./pane.ts";
import { playerCode } from "./player.ts";
import { icon } from "./wardrobe.ts";

const TICK = '<path d="M9.300 20.500L1.800 13l3.500-3.500 4 4L18.700 4l3.500 3.500z"/>';
export const WHEN = { first: "First time", always: "Always", never: "Never" } as const;
const SAYS: Record<string, string> = {
  first: "Before a match, whoever never practised that game can try it in a small window. The others can play along, or press ready.",
  always: "Everybody practises before every match.",
  never: "Nobody practises. There is only a card that explains the game.",
};

/** What you practised already, when that happens, and a way to do it again. The button for it is next to the leaderboards. */
export class Lessons extends Pane {
  readonly button = el("button", { onclick: () => { this.toggle(); this.button.blur(); if (!this.box.hidden) void this.refresh(); } }, "Practice");
  private readonly game: string;
  constructor(game = "") { super("lessons"); this.game = game; this.fill("Practice", [], []); }

  private async refresh(change: { again?: string; when?: string } = {}): Promise<void> {
    let all: Practised;
    try { all = await (await fetch("/practised", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ code: playerCode, ...change }), signal: AbortSignal.timeout(4000) })).json(); }
    catch { this.fill("Practice", [], [el("p", {}, "The games do not answer now. Try again in a moment.")]); return; }
    // The game you are in comes first, and then those that are in the menu, in the same order.
    const order = Object.keys(GAMES), list = Object.entries(all.games).filter(([id, kinds]) => kinds.length && !GAMES[id]?.hidden)
      .sort(([a], [b]) => Number(b === this.game) - Number(a === this.game) || (order.indexOf(a) + 99) % 99 - (order.indexOf(b) + 99) % 99);
    const some = list.some(([, kinds]) => kinds.some((k) => k.done));
    this.fill("Practice", [], [
      el("section", { className: "when" }, el("h2", {}, "Practise before a match"),
        all.yours ? el("div", { className: "seg" }, ...Object.entries(WHEN).map(([id, name]) => el("button", { className: "candy small" + (id === all.when ? " on" : ""), ariaPressed: String(id === all.when), onclick: () => void this.refresh({ when: id }) }, name)))
          : el("b", {}, WHEN[all.when as keyof typeof WHEN] ?? ""),
        el("p", {}, SAYS[all.when] ?? "", ...(all.yours ? [] : [" The host can change this in the lobby, under Settings."]))),
      el("h2", {}, "What you did already", ...(some ? [el("button", { className: "candy small", onclick: () => void this.refresh({ again: "*" }) }, "Everything again")] : [])),
      el("ul", { className: "lessons" }, ...list.map(([id, kinds]) => this.row(id, kinds))),
    ]);
  }
  private row(id: string, kinds: Practised["games"][string]): HTMLElement {
    const g = GAMES[id], done = kinds.filter((k) => k.done).length, all = done === kinds.length, many = kinds.length > 1;
    return el("li", { className: all ? "got" : done ? "some" : "" },
      ...(g ? [el("img", { src: g.image, alt: "", loading: "lazy" })] : []),
      el("div", {}, el("b", {}, g?.name ?? kinds[0].name), el("span", {}, all && !many ? "Practised" : !done ? "Not yet" : `${done} of ${kinds.length} practised`),
        ...(many ? [el("small", {}, ...kinds.map((k) => el("em", { className: k.done ? "on" : "" }, k.name)))] : [])),
      ...(all ? [el("i", { className: "tick" }, icon(TICK))] : []),
      ...(done ? [el("button", { className: "candy small", ariaLabel: `Practise ${g?.name ?? kinds[0].name} again`, onclick: () => void this.refresh({ again: id }) }, "Again")] : []));
  }
}

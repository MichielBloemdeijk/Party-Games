import { CUPS, cupOf } from "../../cups.ts";
import type { Content } from "../../spec.ts";
import { el } from "../../../../core/client/dom.ts";

// The menu knows nothing about cups. It does show a line about the place that is chosen, and every card has the name of its level, so that is where they go.

let from: Content | null = null, made: Content | null = null;
/** The content for the menu, in which every level says to which cup it belongs. */
export function withCups(c: Content): Content {
  if (from === c) return made!;
  const levels = Object.fromEntries(Object.entries(c.levels).map(([id, l]) => {
    const cup = cupOf(id), others = cup?.tracks.filter((o) => o !== id && c.levels[o]).map((o) => c.levels[o].name) ?? [];
    return [id, cup ? { ...l, about: `${cup.name}. A Grand Prix starts here${others.length ? `, and also goes to ${new Intl.ListFormat("en-GB").format(others)}` : ""}.` } : l];
  }));
  from = c; return (made = { ...c, levels });
}
/** A sign with the name of the cup on the card of every track. */
export function cupSigns(): void {
  document.head.append(el("style", {}, Object.values(CUPS).map((c) => `${c.tracks.map((id) => `.picker .wall[data-step="place"] .pic[data-id="${id}"]`).join(", ")} { --cup: ${c.color}; --cup-name: ${JSON.stringify(c.name)}; }`).join("\n")));
}

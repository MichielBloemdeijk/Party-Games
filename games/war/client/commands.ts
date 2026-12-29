import { el } from "../../../core/client/dom.ts";
import { canSplit, sizeOf, type Army } from "../finale.ts";
import type { Front } from "../schema.ts";

export const builds = ["Q", "W", "E"] as const;
export const digits = "1234567890";

/** Start at home, then visit each fleet in map order. Changing army sizes must not reorder the cycle. */
export function cycle(front: Front, side: number, selected: number, direction: number, bases = false): number {
  const choices: number[] = [];
  front.nodes.forEach((v, i) => {
    if (v.gone || (bases ? v.owner !== side : sizeOf(v.armies[side]) < 1)) return;
    if (v.home) choices.unshift(i); else choices.push(i);
  });
  const at = choices.indexOf(selected);
  if (!choices.length) return -1;
  if (at < 0) return direction > 0 ? choices[0] : choices[choices.length - 1];
  return choices[(at + direction + choices.length) % choices.length];
}

/** Pick once, on selection. A subsequent casualty must never silently turn a half order into all. */
export const initialShare = (army?: Army) => army && !canSplit(army) ? 1 : 0.5;

export function cap(key: string) {
  return el("kbd", { className: "order-key", ariaHidden: "true" }, key);
}

export function tagged(button: HTMLButtonElement, key: string) {
  button.setAttribute("aria-keyshortcuts", key === "Esc" ? "Escape" : key);
  button.append(cap(key));
  return button;
}

/** What to do first in a battle, as one order: take the free planet next to you, and then bring the big fleet. Null once you know how it goes. A fleet that you picked yourself comes first. */
export function firstOrders(front: Front, side: number, sent: number, picked = -1): { from: number; to: number; text: string } | null {
  if (side < 0 || sent > 1 || front.act > 1 || front.pause > 0 || front.phase !== "map") return null;
  const { nodes } = front, ships = (i: number) => sizeOf(nodes[i]?.armies[side]);
  const ways = (i: number, own: boolean) => nodes[i].next.filter((k) => { const v = nodes[k]; return !v.home && !v.gone && (own ? v.owner === side : v.owner < 0 && !Object.values(v.armies).some(sizeOf)); }).sort((a, b) => Number(nodes[a].doomed) - Number(nodes[b].doomed));
  const order = (i: number, own: boolean) => { const to = ways(i, own)[0]; return to === undefined ? null : { from: i, to, text: own ? "Bring your fleet here" : "Take this one, it is free" }; };
  if (ships(picked) >= 1) return order(picked, false) ?? order(picked, true);
  const fleets = nodes.map((_, i) => i).filter((i) => ships(i) >= 1).sort((a, b) => ships(b) - ships(a));
  if (!sent) for (const i of fleets) { const free = order(i, false); if (free) return free; }
  const home = fleets.find((i) => nodes[i].home);
  return sent && home !== undefined ? order(home, true) : null;
}

const groups = [
  ["Command the map", [
    ["Enter", "Ready between acts"], ["Space", "Next fleet · Shift + Space goes back"], ["R", "Select your home ship"],
    ["B", "Next base, even when empty"], ["S / A", "Choose half / all"], ["1–9, 0", "Launch to the matching number"],
    [builds.join(" "), "Build darts / tanks / bombers"], ["F", "Find a fleet in danger"], ["Esc", "Clear selection, then menu"],
  ]],
  ["Look around", [
    ["[ / ]", "Inspect previous / next place"], ["C", "Whole map"], ["I / L", "My territory / leader’s territory"], ["Arrows", "Pan the map"],
    ["+ / −", "Zoom in / out"], ["Z / X", "Rotate left / right"], ["H", "Game rules"], ["K", "Show or hide these keys"],
  ]],
  ["Flying", [
    ["V", "Fly / return to map"], ["W A S D", "Steer · double tap A or D to roll"], ["Shift", "Boost while held"], ["E / Q", "Honk / wave"],
    ["1–3", "Use the numbered action nearby"], ["Enter", "Use the main action"],
  ]],
] as const;

/** A modal keeps an order from leaking through to a battle that is still running. */
export function keyGuide() {
  const box = el("dialog", { id: "battle-keys", ariaLabel: "Battle controls" });
  box.append(el("header", {}, el("h2", {}, "Battle controls"), el("span", {}, "The battle keeps running")),
    el("div", {}, ...groups.map(([name, rows]) => el("section", {}, el("h3", {}, name),
      ...rows.map(([key, text]) => el("p", {}, cap(key), text))))),
    el("button", { onclick: () => box.close() }, "Back to battle", cap("Esc")));
  document.body.append(box);
  return box;
}

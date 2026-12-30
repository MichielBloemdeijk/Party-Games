import { el } from "../../../core/client/dom.ts";
import { hint, padOn, walkHint } from "../../../core/client/pad.ts";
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

/** "Tap" for a finger, "Click" for a mouse, and "Pick" for a controller. */
export const tapWord = () => (padOn() ? "Pick" : document.body.classList.contains("touch") ? "Tap" : "Click");
/** A text about tapping, for whoever plays with a controller. */
export const picks = (text: string) => (padOn() ? text.replace(/\bTap\b/g, "Pick").replace(/\btap\b/g, "pick") : text);

/** With a controller it has the name of the button that does the same. A key without one stays away. */
export function cap(key: string) {
  const e = el("kbd", { className: "order-key", ariaHidden: "true" }, key);
  if (padOn()) { const name = key === "Enter" ? hint("Space") : hint(key); if (name === key || key === "P") e.style.display = "none"; else e.textContent = name; }
  return e;
}

export function tagged(button: HTMLButtonElement, key: string) {
  button.setAttribute("aria-keyshortcuts", key === "Esc" ? "Escape" : key);
  button.append(cap(key));
  return button;
}

/** Take a free planet and bring the fleet from home, in either order. A fleet you picked yourself comes first. */
export function firstOrders(front: Front, side: number, sent: number, picked = -1, lastLaunch = -1): { from: number; to: number; text: string } | null {
  if (side < 0 || sent > 1 || front.act > 1 || front.pause > 0 || front.phase !== "map") return null;
  const { nodes } = front, ships = (i: number) => sizeOf(nodes[i]?.armies[side]);
  const order = (from: number, own: boolean) => {
    const ways = nodes[from].next.filter((k) => {
      const v = nodes[k];
      return !v.home && !v.gone && (own ? v.owner === side : v.owner < 0 && !Object.values(v.armies).some(sizeOf));
    }).sort((a, b) => Number(nodes[a].doomed) - Number(nodes[b].doomed));
    if (!ways.length) return null;
    if (own) return { from, to: ways[0], text: "Bring your fleet here" };
    const clear = ways.find((k) => !front.moves.some((m) => m.to === k));
    return { from, to: clear ?? ways[0], text: clear === undefined ? "Ships are heading here too" : "Take this one, it is free" };
  };
  if (ships(picked) >= 1) return order(picked, false) ?? order(picked, true);
  const fleets = nodes.map((_, i) => i).filter((i) => ships(i) >= 1).sort((a, b) => ships(b) - ships(a));
  if (!sent || nodes[lastLaunch]?.home) {
    for (const i of fleets) { const free = order(i, false); if (free) return free; }
    return null;
  }
  const home = fleets.find((i) => nodes[i].home);
  return home === undefined ? null : order(home, true);
}

/** The same for a controller. */
const padGroups = () => [
  ["Command the map", [
    ["Left stick", "Move the ring"], [hint("Left click"), "Choose what the ring is on"], [hint("Right click"), "Let go, or one step back"], [hint("Space"), "Next fleet, or the big button"],
    [hint(","), "Half / all of the ships"], [hint("R"), "Your home ship"], [hint("F"), "Find a fleet in danger"], ["Arrows", "Go through the buttons, also to build other ships"],
  ]],
  ["Look around", [["Right stick", "Move the map"], [`${hint("-")} / ${hint("=")}`, "Zoom out / in"], [hint("C"), "Whole map"]]],
  ["Flying", [
    [hint("V"), "Fly / return to map"], ["Left stick", "Steer"], [hint("="), "Boost while held"], [hint("R"), "Roll"], [`${hint(",")} / ${hint("F")}`, "Honk / wave"],
    [hint("Left click"), "Use the main action nearby"], ["Arrows", "Go through all actions nearby"],
  ]],
] as const;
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
    ["V", "Fly / return to map"], [walkHint(), "Steer · double tap A or D to roll"], ["Shift", "Boost while held"], ["E / Q", "Honk / wave"],
    ["1–3", "Use the numbered action nearby"], ["Enter", "Use the main action"],
  ]],
] as const;

/** A modal keeps an order from leaking through to a battle that is still running. */
export function keyGuide() {
  const box = el("dialog", { id: "battle-keys", ariaLabel: "Battle controls" });
  const plain = (key: string) => el("kbd", { className: "order-key", ariaHidden: "true" }, key);
  const fill = () => box.replaceChildren(el("header", {}, el("h2", {}, "Battle controls"), el("span", {}, "The battle keeps running")),
    el("div", {}, ...(padOn() ? padGroups() : groups).map(([name, rows]) => el("section", {}, el("h3", {}, name),
      ...rows.map(([key, text]) => el("p", {}, plain(key), text))))),
    el("button", { onclick: () => box.close() }, "Back to battle", plain(padOn() ? hint("Right click") : "Esc")));
  fill(); document.body.append(box);
  return Object.assign(box, { open_: () => { fill(); box.showModal(); } });
}
